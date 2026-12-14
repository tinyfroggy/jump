import test from 'node:test';
import assert from 'node:assert/strict';
import { GLYPHS, FOE_KINDS } from '../../../editor/shared/common.js';
import { GROUND_BODIES, checkGroundBodies } from '../../../tools/works/custom-apply.mjs';
import { MAPS } from '../../../js/works/room-maps.js';

const gridOf = rows => ({ w: rows[0].length, h: rows.length, at: (c, r) => rows[r][c] });

test('the editors list the Ink Reaver as a grounded foe with a reskin slot', () => {
  assert.equal(FOE_KINDS.wk_reaver, 'Ink Reaver');
  assert.equal(GLYPHS.R.group, 'foe');
  assert.equal(GLYPHS.R.sprite, 'wk_reaver');
  assert.ok(!GLYPHS.R.air);
});

test('the shipped map has one Ink Reaver in C5 at col 42 row 11 on solid stone', () => {
  const hits = [];
  for (const [id, rows] of Object.entries(MAPS)) {
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] === 'R') hits.push([id, c, r]);
    });
  }
  assert.deepEqual(hits, [['C5', 42, 11]]);
  const errors = [];
  checkGroundBodies({ C5: gridOf(MAPS.C5) }, errors);
  assert.deepEqual(errors, []);
});

test('checkGroundBodies accepts solid floor and refuses missing floor or solid rock inside 26 x 38', () => {
  assert.deepEqual(GROUND_BODIES.R, [26, 38]);
  const open = [
    '#######',
    '#.....#',
    '#.....#',
    '#..R..#',
    '#######',
  ];
  const e1 = []; checkGroundBodies({ T1: gridOf(open) }, e1);
  assert.deepEqual(e1, []);

  const blocked = [
    '#######',
    '#..#..#',
    '#.....#',
    '#..R..#',
    '#######',
  ];
  const e2 = []; checkGroundBodies({ T2: gridOf(blocked) }, e2);
  assert.ok(e2.length > 0 && /T2: R at 3,3/.test(e2[0]));
});
