// B2-2: windows smaller than the 480x270 view must be scaled down in 'fill' mode,
// not cropped at scale 1. Integer scaling above 1 and 'pixel' mode stay unchanged, and
// screen.toWorld stays exact at every size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resetStorage } from '../../support/harness.mjs';
import { SETTINGS } from '../../../js/core/settings.js';
import { Screen } from '../../../js/render/screen.js';
import { VIEW_W, VIEW_H } from '../../../js/config.js';

globalThis.devicePixelRatio = 1;
globalThis.addEventListener = () => {};
const noopCtx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });

function makeScreen(w, h, mode) {
  globalThis.innerWidth = w;
  globalThis.innerHeight = h;
  SETTINGS.scaling = mode;
  const canvas = { width: 0, height: 0, getContext: () => noopCtx };
  return new Screen(canvas);
}
function resizeTo(screen, w, h, mode) {
  globalThis.innerWidth = w;
  globalThis.innerHeight = h;
  SETTINGS.scaling = mode;
  screen.resize();
  return screen;
}
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('B2-2: fill mode scales down fractionally below 1 instead of cropping (320x240)', () => {
  const s = makeScreen(320, 240, 'fill');
  assert.ok(near(s.scale, 320 / VIEW_W), `scale ${s.scale} should be ${320 / VIEW_W}`);
  assert.ok(s.offX >= 0 && s.offY >= 0, `offsets ${s.offX},${s.offY} must not crop`);
  assert.ok(VIEW_W * s.scale <= 320 + 1e-9, 'whole view fits horizontally');
  assert.ok(VIEW_H * s.scale <= 240 + 1e-9, 'whole view fits vertically');
  // toWorld stays exact: window centre maps to view centre.
  const cam = { x: 100, y: 50 };
  const centre = s.toWorld(320 / 2, 240 / 2, cam);
  assert.ok(near(centre.x, cam.x + VIEW_W / 2), `centre x ${centre.x}`);
  assert.ok(near(centre.y, cam.y + VIEW_H / 2), `centre y ${centre.y}`);
});

test('B2-2: fill scaling above 1 is unchanged (integer snap and fractional fit)', () => {
  const s = makeScreen(480, 270, 'fill');
  assert.equal(s.scale, 1);
  resizeTo(s, 960, 540, 'fill');
  assert.equal(s.scale, 2, 'exact 2x stays 2');
  resizeTo(s, 1000, 600, 'fill');
  assert.ok(near(s.scale, 1000 / VIEW_W), `fractional fit above 1 kept: ${s.scale}`);
  resizeTo(s, 1444, 810, 'fill'); // fit 3.0083: within 0.01 of 3, snaps to whole
  assert.equal(s.scale, 3, 'near-integer fit above 1 still snaps to the whole number');
});

test('B2-2: pixel mode keeps whole-pixel scaling (including the >=1 floor)', () => {
  const s = makeScreen(320, 240, 'pixel');
  assert.equal(s.scale, 1, 'pixel mode never scales fractionally');
  resizeTo(s, 1000, 600, 'pixel');
  assert.equal(s.scale, 2, 'pixel mode floors to a whole number');
  SETTINGS.scaling = 'fill';
  resetStorage();
});
