// The Censer Warden (x): a grounded foe with a 26 x 38 body standing on its glyph's row.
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

test('the editors list the Censer Warden as a ground foe with a reskin slot', () => {
  assert.deepEqual(GROUND_BODIES.x, [26, 38]);
  assert.equal(GLYPHS.x.group, 'foe');
  assert.equal(GLYPHS.x.sprite, 'wk_censer');
  assert.ok(!GLYPHS.x.air, 'it stands on the floor');
  assert.equal(FOE_KINDS.wk_censer, 'Censer Warden');
  assert.ok(allowedGlyphs().has('x'), 'a painted room may hold x');
  assert.ok(GLYPHS.X && !GLYPHS.X.sprite, 'breakable wall X is a separate glyph');
});

test('the shipped map has one Censer Warden in B8 at col 24 row 15 on solid rock', () => {
  const found = [];
  for (const [id, rows] of Object.entries(MAPS)) rows.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === 'x') found.push(`${id}:${c},${r}`); }));
  assert.deepEqual(found, ['B8:24,15']);
  assert.equal(MAPS.B8[16].slice(23, 26), '###', 'rock under the whole body');
  const errors = check(Object.fromEntries(Object.entries(MAPS).map(([id, rows]) => [id, { w: rows[0].length, h: rows.length, at: (c, r) => rows[r][c] }])));
  assert.deepEqual(errors, [], 'every shipped grounded body is valid');
});

test('checkGroundBodies accepts valid Censer Warden placement and refuses blocked or unsupported tiles', () => {
  assert.deepEqual(check({ T1: grid(9, 8, { '4,6': 'x', ...floor(9, 7) }) }), []);
  assert.deepEqual(check({ T1: grid(9, 8, { '4,6': 'x', '4,7': '=' }) }), []);
  const blocked = check({ T1: grid(9, 8, { '4,6': 'x', ...floor(9, 7), '4,4': '#' }) });
  assert.equal(blocked.length, 1);
  assert.match(blocked[0], /^T1: x at 4,6 needs 26 x 38 px of open air/);
  const bare = check({ T1: grid(9, 8, { '4,6': 'x' }) });
  assert.equal(bare.length, 1);
  assert.match(bare[0], /^T1: x at 4,6 needs floor under it/);
});
