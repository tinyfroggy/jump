// ROOMDATA-4: gallery room composition is deterministic: the only cells with no safe standing
// tile are the listed known-compose exceptions, never a changing set of problems.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM_ORDER } from '../../js/works/rooms.js';
import { MAPS } from '../../js/works/room-maps.js';
import { FOE_OF } from '../../js/works/foes/roles.js';
import { GLYPHS } from '../../editor/shared/common.js';
import { cellsOf, composeCell, FOE, KNOWN_NO_SPOT } from '../../tools/works/gallery-rooms.mjs';

test('gallery rooms: the no-safe-spot cells are exactly the known compose exceptions (ROOMDATA-4)', () => {
  const actual = new Set();
  for (const id of ROOM_ORDER) {
    for (const cell of cellsOf(id).map(c => composeCell(id, c))) {
      if (!cell.spot) actual.add(`${id}:${cell.gx},${cell.gy}`);
    }
  }
  assert.deepEqual([...actual].sort(), [...KNOWN_NO_SPOT].sort(),
    'every no-stand-spot cell must be listed in KNOWN_NO_SPOT with a reason');
});

test('gallery rooms: the FOE set is the game foe registry, and no composed spot sits beside a foe (R-DEVX-1)', () => {
  // Not a hand-kept list: every registered foe glyph, built-in or editor-made, is a placement
  // hazard; a new foe joins FOE_OF and is avoided without editing gallery-rooms.mjs.
  for (const glyph of Object.keys(FOE_OF)) assert.ok(FOE.has(glyph), `FOE_OF glyph '${glyph}' is in FOE`);
  for (const [glyph, g] of Object.entries(GLYPHS)) {
    if (g.group === 'foe') assert.ok(FOE.has(glyph), `foe glyph '${glyph}' is in FOE`);
  }
  // No chosen standing spot is within the 6-tile no-foe square around any foe glyph in the map.
  const bad = [];
  for (const id of ROOM_ORDER) {
    const map = MAPS[id];
    for (const cell of cellsOf(id)) {
      const placed = composeCell(id, cell);
      if (!placed.spot) continue;
      const { c, r } = placed.spot;
      for (let dr = -5; dr <= 5; dr++) for (let dc = -5; dc <= 5; dc++) {
        const ch = map[r + dr]?.[c + dc];
        if (ch && FOE_OF[ch] && FOE.has(ch)) bad.push(`${id} cell ${cell.gx},${cell.gy}: hero spot ${c},${r} near foe '${ch}' at ${c + dc},${r + dr}`);
      }
    }
  }
  assert.deepEqual(bad, [], 'gallery room spots must stay clear of every game foe');
});
