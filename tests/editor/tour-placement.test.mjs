// BEG-15: the first-visit tour bubble must not cover the thing it points at, and step 1 must
// highlight the Rock brush its text talks about (it used to outline the first brush, Air).
// Placement is the pure bubbleSpot() in editor/rooms/tour.js; checked here over seeded-random
// target rects so the rule is exercised across the window, not at one lucky position.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOUR_STEPS, bubbleSpot } from '../../editor/rooms/tour.js';

// Deterministic pseudo-random stream (no Math.random: the test must replay identically).
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

test('BEG-15: step 1 highlights the rock brush, and every step still names a real control', () => {
  assert.match(TOUR_STEPS[0].selector, /data-ch="#"/, 'rock brush (glyph #), not the first brush in the list');
  assert.match(TOUR_STEPS[0].text, /rock \(highlighted here\)/);
  for (const step of TOUR_STEPS) assert.ok(step.selector.startsWith('#') && step.title && step.text, `${step.title} complete`);
});

test('BEG-15: the bubble stays on screen and off the target across the window', () => {
  const rand = rng(20261218);
  const VW = 1280, VH = 800, BW = 304, BH = 168;
  for (let i = 0; i < 600; i++) {
    const tw = 28 + Math.floor(rand() * 380), th = 20 + Math.floor(rand() * 240);
    const left = Math.floor(rand() * (VW - tw)), top = Math.floor(rand() * (VH - th));
    const rect = { left, top, right: left + tw, bottom: top + th };
    const { x, y, overlap } = bubbleSpot(BW, BH, rect, VW, VH);
    assert.ok(x >= 8 && y >= 8 && x + BW <= VW - 8 + 1 && y + BH <= VH - 8 + 1,
      `on screen: x=${x} y=${y} target=${JSON.stringify(rect)}`);
    assert.equal(overlap, 0, `bubble clear of the target: x=${x} y=${y} target=${JSON.stringify(rect)}`);
  }
});

test('BEG-15: even a target filling most of the window gets the least-covering spot', () => {
  const rect = { left: 90, top: 60, right: 1190, bottom: 740 };
  const { x, y, overlap } = bubbleSpot(304, 168, rect, 1280, 800);
  assert.ok(x >= 8 && y >= 8 && x + 304 <= 1280 - 8 + 1 && y + 168 <= 800 - 8 + 1, 'still on screen');
  // The best possible here still overlaps (the window is mostly target); it must hug an edge,
  // which the margin strip (86px) cannot do fully — assert only that it chose an edge spot.
  assert.ok(x < 200 || y < 200 || x > 800 || y > 500, `edge spot chosen (x=${x}, y=${y})`);
  assert.ok(overlap > 0);
});

test('V1-studio-5: the bubble hides while a modal dialog is open (Make-a-level arrival)', () => {
  const src = readFileSync(new URL('../../editor/rooms/tour.js', import.meta.url), 'utf8');
  assert.match(src, /dlg\.open/, 'placement checks for an open modal');
  assert.match(src, /visibility = 'hidden'/, 'the bubble hides instead of dimming behind the backdrop');
  assert.match(src, /MutationObserver/, 'dialog open changes re-place the bubble (no open event exists)');
  assert.match(src, /attributeFilter: \['open'\]/, 'watches the open attribute');
});

test('BEG-15: a tiny window still gets a clamped on-screen bubble', () => {
  const { x, y } = bubbleSpot(304, 168, { left: 40, top: 30, right: 120, bottom: 90 }, 360, 240);
  assert.ok(x >= 8 && y >= 8 && x <= 360 - 304 - 8 + 1 && y <= 240 - 168 - 8 + 1, `x=${x} y=${y}`);
});
