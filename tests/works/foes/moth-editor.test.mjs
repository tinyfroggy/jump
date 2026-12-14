import test from 'node:test';
import assert from 'node:assert/strict';
import { GLYPHS, FOE_KINDS } from '../../../editor/shared/common.js';
import { AIR_BODIES, checkAirBodies } from '../../../tools/works/custom-apply.mjs';
import { MAPS } from '../../../js/works/room-maps.js';

const gridOf = rows => ({ w: rows[0].length, h: rows.length, at: (c, r) => rows[r][c] });

test('the editors list the Ink Nautilus as an aerial foe with a reskin slot', () => {
  assert.equal(FOE_KINDS.wk_moth, 'Ink Nautilus');
  assert.equal(GLYPHS.M.group, 'foe');
  assert.equal(GLYPHS.M.sprite, 'wk_moth');
  assert.equal(GLYPHS.M.air, true);
});

test('the shipped map has one Ledger Moth in C2 at col 20 row 11 in open air', () => {
  const hits = [];
  for (const [id, rows] of Object.entries(MAPS)) {
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] === 'M') hits.push([id, c, r]);
    });
  }
  assert.deepEqual(hits, [['C2', 20, 11]]);
  const errors = [];
  checkAirBodies({ C2: gridOf(MAPS.C2) }, errors);
  assert.deepEqual(errors, []);
});

test('checkAirBodies accepts open air and refuses solid rock inside the 26 x 26 body', () => {
  assert.deepEqual(AIR_BODIES.M, [26, 26]);
  const open = [
    '#######',
    '#.....#',
    '#..M..#',
    '#.....#',
    '#######',
  ];
  const e1 = []; checkAirBodies({ T1: gridOf(open) }, e1);
  assert.deepEqual(e1, []);

  const blocked = [
    '#######',
    '#..#..#',
    '#..M..#',
    '#.....#',
    '#######',
  ];
  const e2 = []; checkAirBodies({ T2: gridOf(blocked) }, e2);
  assert.ok(e2.length > 0 && /T2: M at 3,2/.test(e2[0]));
});
