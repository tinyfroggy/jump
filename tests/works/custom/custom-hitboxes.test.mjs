// Editor-made (custom) foes' combat shapes (js/entities/hitboxes.js custom provider): blank or
// fully transparent frames must have no hurt/attack box (never the movement-box fallback), and
// every visible pixel of a drawing must be covered by a bounded number of rectangles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineCustomFoeShapes, hurtBoxes, attackBoxes, pointInBoxes } from '../../../js/entities/hitboxes.js';

const world = { player: null, t: 0 };
const enemy = (kind, dir = 1) => ({ kind, x: 100, y: 200, w: 10, h: 10, dir });

test('custom hitboxes: a blank or alpha-zero frame has no hurtbox or attack box', () => {
  const sprite = {
    palette: { '.': null, b: '#ff000000', a: '#ffca42' },
    frames: [
      ['....', '....', '....'], // transparent frame
      ['bbbb', 'bbbb', 'bbbb'], // palette colour with alpha 00: invisible
      ['aaaa', 'aaaa', 'aaaa'], // visible frame
    ],
    fps: 6,
  };
  let frame = 0;
  defineCustomFoeShapes('r2_blank_frame', { sprite, size: 2, air: false, frame: () => frame, threat: () => true });
  const e = enemy('r2_blank_frame');

  for (const blank of [0, 1]) {
    frame = blank;
    assert.deepEqual(hurtBoxes(e, world), [], `frame ${blank} is invisible: no hurtbox`);
    assert.deepEqual(attackBoxes(e, world), [], `frame ${blank} is invisible: no attack box`);
  }
  frame = 2;
  const hurt = hurtBoxes(e, world), atk = attackBoxes(e, world);
  assert.ok(hurt.length > 0, 'the visible frame has fitted hurtboxes');
  assert.ok(atk.length > 0, 'the visible frame has contact shapes');
  assert.equal(hurt[0].w, 8, 'the visible frame keeps its scaled drawing width');
  assert.equal(hurt[0].h, 6, 'the visible frame keeps its scaled drawing height');
});

test('custom hitboxes: an all-transparent or alpha-zero sprite is not a movement-box fallback', () => {
  const rows = Array.from({ length: 5 }, () => '....');
  const sprite = { palette: { '.': null, b: '#ff000000' }, frames: [rows], fps: 6 };
  defineCustomFoeShapes('r2_fully_blank', { sprite, size: 3, air: false, frame: () => 0, threat: () => true });
  const e = enemy('r2_fully_blank');
  assert.deepEqual(hurtBoxes(e, world), [], 'an all-transparent drawing has no hurtbox');
  assert.deepEqual(attackBoxes(e, world), [], 'an all-transparent drawing has no attack box');

  const alphaZero = { palette: { b: '#ff000000' }, frames: [rows.map(r => r.replaceAll('.', 'b'))], fps: 6 };
  defineCustomFoeShapes('r2_alpha_zero', { sprite: alphaZero, size: 1, air: false, frame: () => 0, threat: () => true });
  const e2 = enemy('r2_alpha_zero');
  assert.deepEqual(hurtBoxes(e2, world), [], 'alpha-00 pixels are not visible');
  assert.deepEqual(attackBoxes(e2, world), [], 'alpha-00 pixels are not an attack shape');
});

// World centre of mask cell (x, y) for an unflipped ground sprite at e with size `size`.
function cellCenter(e, sprite, size, x, y) {
  const imgW = sprite.frames[0][0].length * size, imgH = sprite.frames[0].length * size;
  const ax = Math.round(e.x + e.w / 2), ay = Math.round(e.y + e.h - imgH / 2 + 1);
  return { x: ax - imgW / 2 + (x + 0.5) * size, y: ay - imgH / 2 + (y + 0.5) * size };
}

test('custom hitboxes: every visible pixel is covered (9 isolated pixels)', () => {
  const rows = Array.from({ length: 16 }, () => '................');
  const pixels = [];
  for (let i = 0; i < 9; i++) {
    const x = (i % 3) * 6, y = Math.floor(i / 3) * 6;
    rows[y] = rows[y].slice(0, x) + 'a' + rows[y].slice(x + 1);
    pixels.push([x, y]);
  }
  const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
  defineCustomFoeShapes('r2_nine_pixels', { sprite, size: 1, air: false, frame: () => 0, threat: () => true });
  const e = enemy('r2_nine_pixels');
  const boxes = hurtBoxes(e, world);
  assert.ok(boxes.length <= 16, `rectangle count stays bounded (got ${boxes.length})`);
  for (const [x, y] of pixels) {
    const c = cellCenter(e, sprite, 1, x, y);
    assert.ok(pointInBoxes(boxes, c.x, c.y, 0), `visible pixel (${x},${y}) is inside a hurtbox`);
  }
});

test('custom hitboxes: a detailed shape merges leftover pixels instead of dropping them', () => {
  // 25 isolated pixels need more than the old 8-rectangle cap: every one must still be covered
  // and the rectangle count must stay bounded.
  const rows = Array.from({ length: 25 }, () => '.........................');
  const pixels = [];
  for (let gy = 0; gy < 5; gy++) for (let gx = 0; gx < 5; gx++) {
    const x = gx * 5, y = gy * 5;
    rows[y] = rows[y].slice(0, x) + 'a' + rows[y].slice(x + 1);
    pixels.push([x, y]);
  }
  const sprite = { palette: { '.': null, a: '#ffca42' }, frames: [rows], fps: 6 };
  defineCustomFoeShapes('r2_25_pixels', { sprite, size: 2, air: false, frame: () => 0, threat: () => true });
  const e = enemy('r2_25_pixels');
  const boxes = hurtBoxes(e, world);
  assert.ok(boxes.length > 0 && boxes.length <= 16, `rectangle count stays bounded (got ${boxes.length})`);
  for (const [x, y] of pixels) {
    const c = cellCenter(e, sprite, 2, x, y);
    assert.ok(pointInBoxes(boxes, c.x, c.y, 0), `visible pixel (${x},${y}) is inside a hurtbox`);
  }
});
