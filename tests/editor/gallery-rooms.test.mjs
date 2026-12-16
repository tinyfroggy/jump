// ROOMDATA-4: gallery room composition is deterministic: the only cells with no safe standing
// tile are the listed known-compose exceptions, never a changing set of problems.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM_ORDER } from '../../js/works/rooms.js';
import { cellsOf, composeCell, KNOWN_NO_SPOT } from '../../tools/works/gallery-rooms.mjs';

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
