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
