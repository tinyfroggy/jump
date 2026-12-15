// Synthetic gamepad + mouse environment for driving the real Input class in Node.
// This is MOCKED input: it validates the software pipeline, not a physical controller.
import './harness.mjs'; // installs the browser stubs (localStorage, document, ...)
import { Input } from '../../js/core/input.js';

const handlers = { window: {}, canvas: {} };
if (!globalThis.__padEnvInstalled) {
  globalThis.__padEnvInstalled = true;
  globalThis.addEventListener = (type, fn) => { handlers.window[type] = fn; };
}

export function fakePad({ mapping = 'standard', axes = 4, id = 'Synthetic Pad (mock)' } = {}) {
  return {
    id, index: 0, connected: true, mapping, timestamp: 0,
    axes: Array.from({ length: axes }, (_, i) => (mapping !== 'standard' && (i === 2 || i === 5) ? -1 : 0)),
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
}

// Creates an Input bound to a fake pad and a fake clock. `env.pad = null` unplugs it.
export function padInput(padOpts, stickCfg) {
  const env = { pad: fakePad(padOpts), t: 0 };
  Object.defineProperty(globalThis.navigator, 'getGamepads', {
    configurable: true, writable: true, value: () => [env.pad],
  });
  const canvas = { addEventListener: (type, fn) => { handlers.canvas[type] = fn; } };
  const input = new Input(canvas, { now: () => env.t, stickCfg });
  env.input = input;
  env.mouse = (x, y) => handlers.canvas.mousemove({ clientX: x, clientY: y });
  env.click = () => handlers.canvas.mousedown({ button: 0 });
  env.stick = (x, y) => {
    const l = env.pad.mapping === 'standard' || env.pad.axes.length < 6 ? [2, 3] : [3, 4];
    env.pad.axes[l[0]] = x;
    env.pad.axes[l[1]] = y;
    env.pad.timestamp = env.t;
  };
  env.stickDeg = (deg, mag = 1) => env.stick(Math.cos(deg * Math.PI / 180) * mag, Math.sin(deg * Math.PI / 180) * mag);
  env.button = (i, on) => { env.pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
  env.left = (x, y = 0) => { env.pad.axes[0] = x; env.pad.axes[1] = y; };
  env.poll = (ms = 8) => { env.t += ms; input.poll(); };
  return env;
}

export const angOf = v => Math.atan2(v.y, v.x) * 180 / Math.PI;
export const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
