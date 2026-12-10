import { unlockAudio } from './audio.js';

const PAD = { dead: 0.3, menuDead: 0.6, aimDead: 0.35 };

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
};
for (let i = 1; i <= 9; i++) BINDINGS[`slot${i}`] = [`Digit${i}`];

const BLOCKED_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

export class Input {
  constructor(canvas) {
    this.down = new Set();
    this.justPressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.wheel = 0;
    this.mouseMoved = false;
    this.padActive = false;
    this.padAim = null;

    addEventListener('keydown', e => {
      this.press(e.code);
      if (BLOCKED_KEYS.has(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    addEventListener('gamepadconnected', () => { this.padActive = true; });
    addEventListener('mouseup', e => this.down.delete(`Mouse${e.button}`));
    canvas.addEventListener('mousemove', e => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      this.mouseMoved = true;
      this.padActive = false;
    });
    canvas.addEventListener('mousedown', e => {
      unlockAudio();
      this.press(`Mouse${e.button}`);
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      this.wheel += Math.sign(e.deltaY);
    }, { passive: false });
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

  poll() {
    this.padAim = null;
    const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    const gp = pads.find(p => p && p.connected);
    if (!gp) return;
    const now = new Set();
    for (const [i, code] of Object.entries(PAD_BUTTONS)) {
      const b = gp.buttons[i];
      if (b && (b.pressed || b.value > 0.5)) now.add(code);
    }
    const lx = gp.axes[0] || 0, ly = gp.axes[1] || 0;
    if (lx < -PAD.dead) now.add('PadStickLeft');
    if (lx > PAD.dead) now.add('PadStickRight');
    if (ly < -PAD.menuDead) now.add('PadStickUp');
    if (ly > PAD.menuDead) now.add('PadStickDown');
    for (const code of PAD_CODES) {
      if (now.has(code)) this.press(code);
      else this.down.delete(code);
    }
    const rx = gp.axes[2] || 0, ry = gp.axes[3] || 0, len = Math.hypot(rx, ry);
    if (len > PAD.aimDead) this.padAim = { x: rx / len, y: ry / len };
    if (now.size || this.padAim) this.padActive = true;
  }

  endStep() {
    this.justPressed.clear();
    this.mouseMoved = false;
  }
}
