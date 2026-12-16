// R2-5: resizing the window must reuse the fractional-scale upscale canvas when its size
// already matches, instead of allocating a fresh multi-megabyte canvas on every resize event.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs'; // headless document/localStorage fakes
import { Screen } from '../../js/render/screen.js';

function fakeScreen() {
  globalThis.innerWidth = 1000;
  globalThis.innerHeight = 563;
  globalThis.devicePixelRatio = 1;
  globalThis.addEventListener = () => {};
  const canvas = { width: 0, height: 0, style: {}, getContext: () => ({}) };
  return new Screen(canvas);
}

test('R2-5: resize reuses the upscale canvas at the same size, rebuilds only on a size change', () => {
  const s = fakeScreen();
  assert.ok(s.up, 'fractional scale creates an upscale canvas');
  const up1 = s.up, w1 = up1.width, h1 = up1.height;
  s.resize();
  assert.equal(s.up, up1, 'same-size resize reuses the upscale canvas');
  globalThis.innerWidth = 1003; // still the same whole-number upscale (k = 3)
  globalThis.innerHeight = 564;
  s.resize();
  assert.equal(s.up, up1, 'a resize that keeps the upscale size reuses the canvas');
  assert.equal(s.up.width, w1); assert.equal(s.up.height, h1);
  globalThis.innerWidth = 500; // fit drops to ~1.04, k = 2: a different upscale size
  globalThis.innerHeight = 300;
  s.resize();
  assert.notEqual(s.up, up1, 'a different upscale size builds a new canvas');
  assert.equal(s.up.width, 960); assert.equal(s.up.height, 540);
});

// B6-1: a devicePixelRatio change with no resize event (mixed-DPI monitor move, browser
// zoom / device emulation) must not leave the canvas buffer, scale and mouse mapping
// sized for the old DPR. sync() runs every rendered frame, so it must notice.
test('B6-1: sync() picks up a DPR change that arrives without a resize event', () => {
  globalThis.innerWidth = 960;
  globalThis.innerHeight = 540;
  globalThis.devicePixelRatio = 1;
  globalThis.addEventListener = () => {};
  delete globalThis.matchMedia;
  const canvas = { width: 0, height: 0, style: {}, getContext: () => ({}) };
  const s = new Screen(canvas);
  assert.equal(canvas.width, 960); assert.equal(canvas.height, 540);
  assert.equal(s.scale, 2);

  globalThis.devicePixelRatio = 2; // no resize event, no resize() call: Chromium emulation path
  s.sync();
  assert.equal(canvas.width, 1920, 'canvas buffer follows the new DPR');
  assert.equal(canvas.height, 1080);
  assert.equal(s.scale, 4, 'scale recomputed for the new DPR');
  const centre = s.toWorld(480, 270, { x: 0, y: 0 }); // CSS px at the window centre
  assert.equal(centre.x, 240, 'window centre still maps to view centre at DPR 2');
  assert.equal(centre.y, 135);

  globalThis.devicePixelRatio = 0.5;
  s.sync();
  assert.equal(canvas.width, 480, 'canvas buffer shrinks back at DPR 0.5');
  assert.equal(canvas.height, 270);
  assert.equal(s.scale, 1);
  const centre2 = s.toWorld(480, 270, { x: 0, y: 0 });
  assert.equal(centre2.x, 240, 'window centre still maps to view centre at DPR 0.5');
  assert.equal(centre2.y, 135);
});

// B6-1: the proactive path — a resolution matchMedia change resizes immediately, the
// way a window resize does, so even the first frame after the change is correct.
test('B6-1: a resolution matchMedia change resizes the screen (no resize event needed)', () => {
  globalThis.innerWidth = 960;
  globalThis.innerHeight = 540;
  globalThis.devicePixelRatio = 1;
  globalThis.addEventListener = () => {};
  const listeners = [];
  globalThis.matchMedia = () => ({
    matches: true,
    addEventListener: (ev, fn) => listeners.push(fn),
    removeEventListener: () => {},
  });
  const canvas = { width: 0, height: 0, style: {}, getContext: () => ({}) };
  const s = new Screen(canvas);
  assert.equal(canvas.width, 960);
  assert.ok(listeners.length > 0, 'Screen watches resolution changes for DPR changes');

  globalThis.devicePixelRatio = 2;
  for (const fn of listeners.splice(0)) fn(); // the browser fires this; no resize event follows
  assert.equal(canvas.width, 1920, 'matchMedia change resized the canvas buffer');
  assert.equal(canvas.height, 1080);
  assert.equal(s.scale, 4);
  assert.ok(listeners.length > 0, 'the watcher re-arms for the next DPR change');
  delete globalThis.matchMedia;
});
