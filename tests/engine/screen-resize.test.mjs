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
