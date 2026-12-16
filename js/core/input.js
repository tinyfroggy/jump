import { sget, sset, sremove } from './storage.js';
import { unlockAudio } from './audio.js';
import { STICK_DEFAULTS, STICK_LEGACY, createStick, feedStick, padLayout, LAYOUT_OVERRIDES, sanitizeStickCfg } from './stick.js';

const PAD = { dead: 0.3, menuDead: 0.6, triggerPress: 0.3 };
// Mouse must travel this many CSS px within MOUSE_WINDOW ms to take aim back from the
// pad, so a nudged desk or sensor jitter never steals aim from the stick.
export const MOUSE_INTENT = { px: 8, windowMs: 250 };
// If the right stick was resting OUTSIDE its deadzone when the mouse took aim, it must move
// this far (raw axis units) from that point before it takes aim back. A worn pad stuck at
// e.g. 0.5 then can't pin aim away from the mouse. A centred stick behaves as before.
export const STICK_INTENT = 0.25;
const STICK_KEY = 'jump.stick';

function loadStickCfg() {
  try {
    const saved = JSON.parse(sget(STICK_KEY) || 'null');
    if (saved) return sanitizeStickCfg(saved); // range-checked field by field (S2-9)
  } catch {
    // storage unavailable or corrupt: defaults
  }
  return { ...STICK_DEFAULTS };
}

const PAD_BUTTONS = {
  0: 'PadA', 1: 'PadB', 2: 'PadX', 3: 'PadY', 4: 'PadLB', 5: 'PadRB', 6: 'PadLT', 7: 'PadRT',
  8: 'PadBack', 9: 'PadStart', 12: 'PadUp', 13: 'PadDown', 14: 'PadLeft', 15: 'PadRight',
};
const PAD_CODES = [...Object.values(PAD_BUTTONS), 'PadStickLeft', 'PadStickRight', 'PadStickUp', 'PadStickDown'];

const BINDINGS = {
  left: ['KeyA', 'ArrowLeft', 'PadLeft', 'PadStickLeft'],
  right: ['KeyD', 'ArrowRight', 'PadRight', 'PadStickRight'],
  jump: ['Space', 'KeyW', 'ArrowUp', 'PadA'],
  fire: ['Mouse0', 'KeyF', 'KeyJ', 'PadRT', 'PadX'],
  sword: ['ShiftLeft', 'ShiftRight', 'PadLT'],
  release: ['Mouse2', 'PadB'], // hook weapon release; The Unending Works: the Hook ability
  interact: ['KeyS', 'ArrowDown', 'PadDown'], // The Unending Works only: rest, talk, levers, lifts
  map: ['KeyM', 'PadUp'], // The Unending Works only: the explored map (dev KeyM is off in the Works)
  prev: ['KeyQ', 'PadLB'],
  next: ['KeyE', 'PadRB', 'PadY'],
  reset: ['KeyR'],
  help: ['KeyH', 'PadBack'],
  menu: ['Escape', 'Tab', 'PadStart'],
  up: ['KeyW', 'ArrowUp', 'PadUp', 'PadStickUp'],
  down: ['KeyS', 'ArrowDown', 'PadDown', 'PadStickDown'],
  menuLeft: ['KeyA', 'ArrowLeft', 'PadLeft', 'PadStickLeft'],
  menuRight: ['KeyD', 'ArrowRight', 'PadRight', 'PadStickRight'],
  confirm: ['Enter', 'Space', 'PadA'],
  back: ['Escape', 'Backspace', 'PadB'],
  click: ['Mouse0'],
  // Development tools (only active while the debug overlay is open).
  debug: ['Backquote'],
  devHitboxes: ['KeyB'],
  devRefill: ['KeyG'],
  devTurrets: ['KeyT'],
  devTargets: ['KeyY'],
  devCooldownMode: ['KeyC'],
  devMomentumMode: ['KeyM'],
  devStationPrev: ['BracketLeft'],
  devStationNext: ['BracketRight'],
  devMgMode: ['KeyN'],
  devCameraMode: ['KeyV'],
  devHudMode: ['KeyU'],
  devSwitchMode: ['KeyO'],
  devPadPage: ['KeyP'],
  devPadDeadDown: ['Minus'],
  devPadDeadUp: ['Equal'],
  devPadHyst: ['KeyK'],
  devPadLayout: ['KeyX'],
  devPadLegacy: ['KeyL'],
  devPadReset: ['Digit0'],
};
for (let i = 1; i <= 9; i++) BINDINGS[`slot${i}`] = [`Digit${i}`];

// --- Remapping (M4 Settings > Controls) -----------------------------------------------------------
// Gameplay actions the player can rebind: three keyboard slots and two controller-button slots each.
// Mouse buttons and the left stick stay as they are (mouse aim / fire, stick movement). Menu
// navigation (arrows, Enter, Escape, D-pad, A/B, Start) is never remapped, so a bad binding can
// always be undone from the menu.
export const REMAPPABLE = ['left', 'right', 'jump', 'fire', 'sword', 'release', 'prev', 'next', 'reset', 'interact', 'map'];
export const ACTION_LABELS = {
  left: 'Move left', right: 'Move right', jump: 'Jump', fire: 'Fire weapon', sword: 'Sword dash',
  release: 'Hook / release hook', interact: 'Interact (Works)', map: 'Map (Works)', prev: 'Previous weapon', next: 'Next weapon', reset: 'Restart (sandbox)',
};
// Keys that can never be bound to gameplay: menu / debug keys and the weapon-slot digits.
export const RESERVED_KEYS = new Set(['Escape', 'Tab', 'Backquote', 'Enter', ...Array.from({ length: 9 }, (_, i) => `Digit${i + 1}`)]);
export const RESERVED_PAD = new Set(['PadStart', 'PadBack']);
const isPadCode = c => c.startsWith('Pad');
const isMouseCode = c => c.startsWith('Mouse');
const isStickCode = c => c.startsWith('PadStick');
export const DEFAULT_BINDINGS = Object.freeze(Object.fromEntries(REMAPPABLE.map(a => [a, Object.freeze([...BINDINGS[a]])])));

// { keys: [k0, k1|null], pad: [p0|null, p1|null] } for an action (current bindings).
export function bindingOf(action) {
  const list = BINDINGS[action];
  const keys = list.filter(c => !isPadCode(c) && !isMouseCode(c)), pad = list.filter(c => isPadCode(c) && !isStickCode(c));
  return { keys: [keys[0] || null, keys[1] || null, keys[2] || null], pad: [pad[0] || null, pad[1] || null], mouse: list.filter(isMouseCode), stick: list.filter(isStickCode) };
}

function setAction(action, b) {
  BINDINGS[action] = [...b.keys.filter(Boolean), ...b.mouse, ...b.pad.filter(Boolean), ...b.stick];
}

// Binds code to (action, device 'keys'|'pad', slot 0|1). A code already used by another
// remappable action is swapped onto that action's slot (conflict resolution), so no key ever
// does two gameplay things. Returns { ok, swappedWith?, reason? }.
export function rebind(action, device, slot, code) {
  if (!REMAPPABLE.includes(action) || !code) return { ok: false, reason: 'unknown' };
  if (device === 'keys' && (isPadCode(code) || isMouseCode(code) || RESERVED_KEYS.has(code))) return { ok: false, reason: 'reserved' };
  if (device === 'pad' && (!isPadCode(code) || isStickCode(code) || RESERVED_PAD.has(code))) return { ok: false, reason: 'reserved' };
  const mine = bindingOf(action), old = mine[device][slot];
  if (old === code) return { ok: true };
  let swappedWith = null;
  for (const other of REMAPPABLE) {
    const b = bindingOf(other);
    const i = b[device].indexOf(code);
    if (i < 0) continue;
    if (other === action) { b[device][i] = old; mine[device][i] = old; continue; }
    b[device][i] = old;
    setAction(other, b);
    swappedWith = other;
  }
  mine[device][slot] = code;
  setAction(action, mine);
  return { ok: true, swappedWith };
}

// Saved form: { action: { keys:[..], pad:[..] } } for actions that differ from the defaults.
export function exportBindings() {
  const out = {};
  for (const a of REMAPPABLE) {
    const now = [...BINDINGS[a]].sort().join(','), def = [...DEFAULT_BINDINGS[a]].sort().join(',');
    if (now !== def) { const b = bindingOf(a); out[a] = { keys: b.keys, pad: b.pad }; }
  }
  return out;
}

// Applies a saved form, ignoring anything invalid (unknown actions, reserved or duplicate codes).
export function applyBindings(saved) {
  resetBindings();
  if (!saved || typeof saved !== 'object') return;
  for (const a of REMAPPABLE) {
    const s = saved[a];
    if (!s || !Array.isArray(s.keys) || !Array.isArray(s.pad)) continue;
    const b = bindingOf(a);
    const okKey = c => typeof c === 'string' && !isPadCode(c) && !isMouseCode(c) && !RESERVED_KEYS.has(c) && c.length < 32;
    const okPad = c => typeof c === 'string' && PAD_CODES.includes(c) && !isStickCode(c) && !RESERVED_PAD.has(c);
    b.keys = [0, 1, 2].map(i => (s.keys[i] === null || okKey(s.keys[i]) ? s.keys[i] ?? null : b.keys[i]));
    b.pad = [0, 1].map(i => (s.pad[i] === null || okPad(s.pad[i]) ? s.pad[i] ?? null : b.pad[i]));
    setAction(a, b);
  }
  // Duplicates across actions (a hand-edited save): drop the later ones.
  const seen = new Set();
  for (const a of REMAPPABLE) {
    const b = bindingOf(a);
    let dup = false;
    for (const dev of ['keys', 'pad']) b[dev] = b[dev].map(c => (c && seen.has(c) ? ((dup = true), null) : (c && seen.add(c), c)));
    if (dup) setAction(a, b);
  }
}

export function resetBindings() {
  for (const a of REMAPPABLE) BINDINGS[a] = [...DEFAULT_BINDINGS[a]];
}

// Display names for codes.
const PAD_NAMES = { PadA: 'A', PadB: 'B', PadX: 'X', PadY: 'Y', PadLB: 'LB', PadRB: 'RB', PadLT: 'LT', PadRT: 'RT', PadBack: 'View', PadStart: 'Menu', PadUp: 'D-pad up', PadDown: 'D-pad down', PadLeft: 'D-pad left', PadRight: 'D-pad right' };
export function codeName(code) {
  if (!code) return '—';
  if (PAD_NAMES[code]) return PAD_NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Arrow')) return { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' }[code];
  if (code === 'Mouse0') return 'Left click';
  if (code === 'Mouse2') return 'Right click';
  return code.replace(/Left$/, ' L').replace(/Right$/, ' R');
}

const BLOCKED_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export class Input {
  constructor(canvas, opts = {}) {
    this.down = new Set();
    this.justPressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.wheel = 0;
    this.mouseMoved = false;
    // Which device owns aim: 'mouse' or 'pad'. Only deliberate input switches it.
    this.aimDevice = 'mouse';
    this.stick = createStick(opts.stickCfg || loadStickCfg());
    this.layoutOverride = 0; // index into LAYOUT_OVERRIDES (0 = auto)
    this.pad = null; // last sample, for diagnostics
    this.mouseTravel = 0;
    this.mouseTravelT = 0;
    this.lastMouse = null;
    this.switches = 0; // aim-device switches (diagnostics)
    this.stickRef = { x: 0, y: 0 }; // stick position when the mouse last took aim
    this.now = opts.now || (() => performance.now());

    addEventListener('keydown', e => {
      // Ctrl/Meta/Alt combos belong to the browser (Ctrl+S save page, Ctrl+F find):
      // leave them to it instead of also acting on the unmodified code (B5-1).
      // Shift alone is exempt — ShiftLeft/ShiftRight are the sword binding.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      unlockAudio(); // M4: a key press is a user gesture too (keyboard / pad players get sound)
      this.press(e.code);
      if (BLOCKED_KEYS.has(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.clearHeld());
    // A tab switch hides the document without blurring the window, and the keyup / mouseup
    // goes to the other tab: drop held keys and mouse buttons here too, or the hero keeps
    // running / firing on return. Gamepad codes need nothing: poll() re-derives them.
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.clearHeld(); });
    }
    addEventListener('mouseup', e => this.down.delete(`Mouse${e.button}`));
    canvas.addEventListener('mousemove', e => this.mouseMove(e.clientX, e.clientY));
    canvas.addEventListener('mousedown', e => {
      unlockAudio();
      this.press(`Mouse${e.button}`);
      this.setAimDevice('mouse'); // a click is always deliberate
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      this.wheel += Math.sign(e.deltaY);
    }, { passive: false });
  }

  // Back-compat: UI text and tools read/write padActive.
  get padActive() { return this.aimDevice === 'pad'; }
  set padActive(v) { this.setAimDevice(v ? 'pad' : 'mouse'); }

  // Aim direction from the stick while the pad owns aim (null before the stick was ever used).
  get padAim() { return this.aimDevice === 'pad' ? this.stick.dir : null; }

  setAimDevice(d) {
    if (this.aimDevice !== d) this.switches++;
    if (d === 'mouse' && this.aimDevice !== 'mouse') this.stickRef = { x: this.stick.raw.x, y: this.stick.raw.y };
    this.aimDevice = d;
    this.mouseTravel = 0;
  }

  mouseMove(x, y) {
    const t = this.now();
    if (this.stick.cfg.legacy) this.setAimDevice('mouse'); // pre-M2: any mousemove took aim
    else if (this.lastMouse && this.aimDevice === 'pad') {
      if (t - this.mouseTravelT > MOUSE_INTENT.windowMs) this.mouseTravel = 0;
      if (this.mouseTravel === 0) this.mouseTravelT = t;
      this.mouseTravel += Math.hypot(x - this.lastMouse.x, y - this.lastMouse.y);
      if (this.mouseTravel >= MOUSE_INTENT.px) this.setAimDevice('mouse');
    }
    this.lastMouse = { x, y };
    this.mouseX = x;
    this.mouseY = y;
    this.mouseMoved = true;
  }

  press(code) {
    if (!this.down.has(code)) { this.justPressed.add(code); this.lastPress = code; }
    this.down.add(code);
  }

  // Forget every held key / mouse button (window blur, tab hidden). A pad button still
  // physically held is re-added by the next poll(), so pad state needs nothing here.
  // Also drop not-yet-consumed presses/wheel/mouse-move (B3-2): justPressed is normally
  // cleared per step, but no steps run while hidden, so a press made just before the
  // blur/hide would otherwise fire however long later the player returns.
  clearHeld() {
    this.down.clear();
    this.justPressed.clear();
    this.wheel = 0;
    this.mouseMoved = false;
  }

  held(action) {
    return BINDINGS[action].some(code => this.down.has(code));
  }

  pressed(action) {
    return BINDINGS[action].some(code => this.justPressed.has(code));
  }

  takeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }

  setStickCfg(cfg) {
    const clean = sanitizeStickCfg(cfg);
    this.stick.cfg = clean;
    try {
      if (clean.legacy) return;
      sset(STICK_KEY, JSON.stringify(clean));
    } catch {
      // not persisted
    }
  }

  resetStickCfg() {
    this.layoutOverride = 0;
    this.stick.cfg = { ...STICK_DEFAULTS };
    sremove(STICK_KEY);
  }

  toggleLegacy() {
    this.setStickCfg(this.stick.cfg.legacy ? loadStickCfg() : STICK_LEGACY);
  }

  poll() {
    // B7-1 / B6-2: sample every pad property inside the try. A pad object from
    // the host may throw from any accessor (connected, axes, buttons, button
    // pressed/value, id, ...), from an array element, or from an axis value's
    // coercion; poll() runs before the simulation step, so letting any of
    // those escape would abort the step every frame and freeze keyboard
    // control too. On any throw the pad degrades to "no pad" for this poll
    // (as when getGamepads itself throws); the next poll retries, so replacing
    // the pad recovers play without a reload. Nothing from the host object is
    // read after sampling: processing below works only on the plain snapshot.
    let sample = null;
    try {
      const pads = navigator.getGamepads ? [...(navigator.getGamepads() || [])] : [];
      const gp = pads.find(p => p && p.connected);
      if (gp) {
        // B6-2: a non-conforming pad may report axes/buttons missing or as a non-iterable
        // object. Treat anything that is not an array as empty (like short axes/buttons,
        // already harmless): the pad then just contributes no codes, and codes from an
        // earlier healthy pad are cleared below.
        const rawAxes = Array.isArray(gp.axes) ? gp.axes : [];
        const rawButtons = Array.isArray(gp.buttons) ? gp.buttons : [];
        // Coerce each axis to a number once, here (`v || 0` matches the reads
        // below): a throwing valueOf then degrades instead of escaping later.
        const axes = [];
        for (let i = 0; i < rawAxes.length; i++) {
          const v = rawAxes[i] || 0;
          axes.push(typeof v === 'number' ? v : Number(v));
        }
        // Only the indices PAD_BUTTONS uses are read, with the same
        // pressed-then-value short-circuit as before.
        const buttonDown = [];
        for (const i of Object.keys(PAD_BUTTONS)) {
          const b = rawButtons[i];
          buttonDown[i] = !!(b && (b.pressed || b.value > 0.5));
        }
        sample = { axes, buttonDown, id: gp.id, mapping: gp.mapping, index: gp.index, timestamp: gp.timestamp };
      }
    } catch { sample = null; }
    if (!sample) {
      // No usable pad (B3-1: unplugged/died mid-hold, getGamepads threw/empty, or
      // sampling threw above): drop every pad code previously added to
      // down/justPressed, or it stays stuck forever until a pad is reconnected.
      // Last stick aim is kept (see controller tests).
      for (const code of PAD_CODES) { this.down.delete(code); this.justPressed.delete(code); }
      this.pad = null; return;
    }
    const { axes } = sample;
    const t = this.now();
    const legacy = this.stick.cfg.legacy;
    const layout = legacy ? padLayout(null) : padLayout({ mapping: sample.mapping, axes }, LAYOUT_OVERRIDES[this.layoutOverride]);
    const now = new Set();
    for (const [i, code] of Object.entries(PAD_BUTTONS)) {
      if (sample.buttonDown[i]) now.add(code);
    }
    if (layout.triggers) {
      // Analog triggers reported as axes resting at -1 (0 before first use on some browsers).
      if ((axes[layout.triggers[0]] ?? -1) > PAD.triggerPress) now.add('PadLT');
      if ((axes[layout.triggers[1]] ?? -1) > PAD.triggerPress) now.add('PadRT');
    }
    const lx = axes[0] || 0, ly = axes[1] || 0;
    if (lx < -PAD.dead) now.add('PadStickLeft');
    if (lx > PAD.dead) now.add('PadStickRight');
    if (ly < -PAD.menuDead) now.add('PadStickUp');
    if (ly > PAD.menuDead) now.add('PadStickDown');
    let fresh = false;
    for (const code of PAD_CODES) {
      if (now.has(code)) {
        if (!this.down.has(code)) fresh = true;
        this.press(code);
      } else this.down.delete(code);
    }
    if (fresh) unlockAudio(); // MV-04: a pad press wakes audio too (where the browser allows it)
    const rx = axes[layout.rx] || 0, ry = axes[layout.ry] || 0;
    const aiming = feedStick(this.stick, rx, ry, t);
    // Only deliberate pad input takes aim: a new press, or the stick leaving its deadzone
    // (if it was stuck outside it when the mouse took over: moving STICK_INTENT away).
    // Held buttons, drift inside the deadzone and a stick stuck outside it never do.
    const ref = this.stickRef;
    const moved = Math.hypot(ref.x, ref.y) <= this.stick.cfg.deadzone
      || Math.hypot(rx - ref.x, ry - ref.y) >= STICK_INTENT;
    if (legacy ? (now.size || aiming) : (fresh || (aiming && moved))) this.setAimDevice('pad');
    this.pad = {
      t, id: sample.id, mapping: sample.mapping || '(none)', index: sample.index, timestamp: sample.timestamp,
      axes: [...axes], layout, buttons: [...now],
    };
  }

  endStep() {
    this.justPressed.clear();
    this.mouseMoved = false;
  }
}
