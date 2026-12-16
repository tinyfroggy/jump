// The Ossuary Mimic (y): a grounded foe with a 32 x 32 body standing on its glyph's row. The editors list it
// as a foe with a reskin slot, the author tool judges it with checkGroundBodies, and the shipped map holds
// one, on the rock floor of B7.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkGroundBodies, GROUND_BODIES, allowedGlyphs } from '../../../tools/works/custom-apply.mjs';
import { GLYPHS, FOE_KINDS } from '../../../editor/shared/common.js';
import { MAPS } from '../../../js/works/room-maps.js';

function grid(w, h, put = {}) {
  const rows = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const [key, ch] of Object.entries(put)) { const [c, r] = key.split(',').map(Number); rows[r][c] = ch; }
  return { w, h, at: (c, r) => { if (c < 0 || c >= w || r < 0 || r >= h) throw new Error(`read outside ${c},${r}`); return rows[r][c]; } };
}
const floor = (w, r) => Object.fromEntries(Array.from({ length: w }, (_, c) => [`${c},${r}`, '#']));
const check = R => { const errors = []; checkGroundBodies(R, errors); return errors; };

test('the editors list the Ossuary Mimic as a ground foe with a reskin slot; the other foes are untouched', () => {
  assert.deepEqual(GROUND_BODIES.y, [32, 32]);
  assert.deepEqual(GROUND_BODIES.b, [24, 40]);
  assert.deepEqual(GROUND_BODIES.d, [30, 22]);
  assert.equal(GLYPHS.y.group, 'foe');
  assert.equal(GLYPHS.y.sprite, 'wk_mimic');
  assert.ok(!GLYPHS.y.air, 'it stands on the floor');
  assert.equal(FOE_KINDS.wk_mimic, 'Ossuary Mimic');
  assert.ok(allowedGlyphs().has('y'), 'a painted room may hold y');
  assert.ok(GLYPHS.Y && !GLYPHS.Y.sprite, 'the reinforced wall Y is a different glyph');
  assert.ok(GLYPHS.b && GLYPHS.d && FOE_KINDS.wk_cantor && FOE_KINDS.wk_hound, 'the cantor and hound are still there');
});

test('the shipped map has exactly one mimic: B7 col 33 row 15, on rock and clear of the door gap', () => {
  const found = [];
  for (const [id, rows] of Object.entries(MAPS)) rows.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 'y') found.push(`${id}:${c},${r}`); }));
  assert.deepEqual(found, ['B7:33,15']);
  assert.equal(MAPS.B7[16].slice(32, 35), '###', 'rock under the whole 32 px body (cols 32-34)');
  const errors = check(Object.fromEntries(Object.entries(MAPS).map(([id, rows]) => [id, { w: rows[0].length, h: rows.length, at: (c, r) => rows[r][c] }])));
  assert.deepEqual(errors, [], 'every shipped grounded body is valid');
});

test('a mimic with open air for its 2 x 2 tile body on a floor or plank is valid', () => {
  // glyph 4,6: body x 56..88 -> cols 3-5, y 80..112 -> rows 5-6
  assert.deepEqual(check({ T1: grid(9, 8, { '4,6': 'y', ...floor(9, 7) }) }), []);
  assert.deepEqual(check({ T1: grid(9, 8, { '4,6': 'y', '4,7': '=' }) }), []);
});

test('rock in the body box, no floor, a low ceiling or the room edge is refused', () => {
  const blocked = check({ T1: grid(9, 8, { '4,6': 'y', ...floor(9, 7), '5,5': '#' }) });
  assert.equal(blocked.length, 1);
  assert.match(blocked[0], /^T1: y at 4,6 needs 32 x 32 px of open air; 5,5 is '#'/);
  const bare = check({ T1: grid(9, 8, { '4,6': 'y' }) });
  assert.equal(bare.length, 1);
  assert.match(bare[0], /^T1: y at 4,6 needs floor under it; 4,7 is '\.'/);
  assert.match(check({ T1: grid(9, 2, { '4,0': 'y', ...floor(9, 1) }) })[0], /is outside the room/);
  assert.match(check({ T1: grid(9, 8, { '0,6': 'y', ...floor(9, 7) }) })[0], /is outside the room/);
});
