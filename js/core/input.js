import { unlockAudio } from './audio.js';
import { STICK_DEFAULTS, STICK_LEGACY, createStick, feedStick, padLayout, LAYOUT_OVERRIDES } from './stick.js';

const PAD = { dead: 0.3, menuDead: 0.6, triggerPress: 0.3 };
// Mouse must travel this many CSS px within MOUSE_WINDOW ms to take aim back from the
// pad, so a nudged desk or sensor jitter never steals aim from the stick.
export const MOUSE_INTENT = { px: 8, windowMs: 250 };
const STICK_KEY = 'jump.stick';

function loadStickCfg() {
  try {
    const saved = JSON.parse(localStorage.getItem(STICK_KEY) || 'null');
    if (saved && typeof saved.deadzone === 'number') return { ...STICK_DEFAULTS, ...saved };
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
  release: ['Mouse2', 'PadB'],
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
    this.now = opts.now || (() => performance.now());

    addEventListener('keydown', e => {
      this.press(e.code);
      if (BLOCKED_KEYS.has(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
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
    if (!this.down.has(code)) this.justPressed.add(code);
    this.down.add(code);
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
    this.stick.cfg = { ...cfg };
    try {
      if (cfg.legacy) return;
      localStorage.setItem(STICK_KEY, JSON.stringify(cfg));
    } catch {
      // not persisted
    }
  }

  resetStickCfg() {
    this.layoutOverride = 0;
    this.stick.cfg = { ...STICK_DEFAULTS };
    try { localStorage.removeItem(STICK_KEY); } catch { /* ignore */ }
  }

  toggleLegacy() {
    this.setStickCfg(this.stick.cfg.legacy ? loadStickCfg() : STICK_LEGACY);
  }

  poll() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    const gp = pads.find(p => p && p.connected);
    if (!gp) { this.pad = null; return; }
    const t = this.now();
    const legacy = this.stick.cfg.legacy;
    const layout = legacy ? padLayout(null) : padLayout(gp, LAYOUT_OVERRIDES[this.layoutOverride]);
    const now = new Set();
    for (const [i, code] of Object.entries(PAD_BUTTONS)) {
      const b = gp.buttons[i];
      if (b && (b.pressed || b.value > 0.5)) now.add(code);
    }
    if (layout.triggers) {
      // Analog triggers reported as axes resting at -1 (0 before first use on some browsers).
      if ((gp.axes[layout.triggers[0]] ?? -1) > PAD.triggerPress) now.add('PadLT');
      if ((gp.axes[layout.triggers[1]] ?? -1) > PAD.triggerPress) now.add('PadRT');
    }
    const lx = gp.axes[0] || 0, ly = gp.axes[1] || 0;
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
    const rx = gp.axes[layout.rx] || 0, ry = gp.axes[layout.ry] || 0;
    const aiming = feedStick(this.stick, rx, ry, t);
    // Only deliberate pad input takes aim: a new press or the stick leaving its deadzone.
    // Held buttons and drift inside the deadzone never do.
    if (legacy ? (now.size || aiming) : (fresh || aiming)) this.setAimDevice('pad');
    this.pad = {
      t, id: gp.id, mapping: gp.mapping || '(none)', index: gp.index, timestamp: gp.timestamp,
      axes: [...gp.axes], layout, buttons: [...now],
    };
  }

  endStep() {
    this.justPressed.clear();
    this.mouseMoved = false;
  }
}
