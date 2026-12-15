// The Spindle Weaver (s): an aerial foe with a 24 x 32 body centred on its glyph's tile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAirBodies, AIR_BODIES, allowedGlyphs } from '../../../tools/works/custom-apply.mjs';
import { GLYPHS, FOE_KINDS } from '../../../editor/shared/common.js';
import { MAPS } from '../../../js/works/room-maps.js';

function grid(w, h, put = {}) {
  const rows = Array.from({ length: h }, () => Array(w).fill('.'));
  for (const [key, ch] of Object.entries(put)) { const [c, r] = key.split(',').map(Number); rows[r][c] = ch; }
  return { w, h, at: (c, r) => { if (c < 0 || c >= w || r < 0 || r >= h) throw new Error(`read outside ${c},${r}`); return rows[r][c]; } };
}
const check = R => { const errors = []; checkAirBodies(R, errors); return errors; };

test('the editors list the Spindle Weaver as an aerial foe with a reskin slot', () => {
  assert.deepEqual(AIR_BODIES.s, [24, 32]);
  assert.equal(GLYPHS.s.group, 'foe');
  assert.equal(GLYPHS.s.sprite, 'wk_spindle');
  assert.ok(GLYPHS.s.air, 'it floats in the air');
  assert.equal(FOE_KINDS.wk_spindle, 'Spindle Weaver');
  assert.ok(allowedGlyphs().has('s'), 'a painted room may hold s');
  assert.ok(GLYPHS.S && !GLYPHS.S.sprite, 'Sign S is a different glyph');
});

test('the shipped map has one Spindle Weaver in B3 at col 20 row 7 in open air', () => {
  const found = [];
  for (const [id, rows] of Object.entries(MAPS)) rows.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 's') found.push(`${id}:${c},${r}`); }));
  assert.deepEqual(found, ['B3:20,7']);
  const errors = check(Object.fromEntries(Object.entries(MAPS).map(([id, rows]) => [id, { w: rows[0].length, h: rows.length, at: (c, r) => rows[r][c] }])));
  assert.deepEqual(errors, [], 'every shipped aerial body is valid');
});

test('checkAirBodies accepts open air and refuses solid rock inside the 24 x 32 body', () => {
  assert.deepEqual(check({ T1: grid(9, 8, { '4,4': 's' }) }), []);
  const blocked = check({ T1: grid(9, 8, { '4,4': 's', '5,3': '#' }) });
  assert.equal(blocked.length, 1);
  assert.match(blocked[0], /^T1: s at 4,4 needs 24 x 32 px of open air/);
});
