// The Unending Works: every table that lists rooms agrees on which rooms exist.
//
// A new room is registered in several places (rooms.js META, layout.js RECTS, room-maps.js MAPS and
// DOOR_TABLE, art/rooms/index.js ROOM_ART, audio/ambience.js ROOMS). This test catches a room that
// is missing from one of them, or left behind in one after it was removed. It never needs editing
// when a room is added: the lists are compared with each other, not with a number.
// See AGENTS.md › Tests that grow with the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { ROOMS, ROOM_ORDER, WORLDS, DOOR_TABLE, DOORS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { MAPS } from '../../../js/works/room-maps.js';
import { ROOM_ART } from '../../../js/works/art/rooms/index.js';
import { ROOM_IDS as AMBIENCE_ROOMS } from '../../../js/works/audio/ambience.js';

const sorted = list => [...list].sort();

test('registry: every room table lists the same rooms', () => {
  const rooms = sorted(ROOM_ORDER);
  assert.deepEqual(sorted(Object.keys(MAPS)), rooms, 'room-maps.js MAPS (regenerate with tools/works/author-works.mjs)');
  // DOOR_TABLE lists only rooms that have a door: a duplicated editor room starts with
  // none (it is placed and connected later), so a doorless room of your own is absent by
  // design. Every shipped room must be present, every entry must name a real room with a
  // door back (doors.test.mjs pins the pairing), and no table entry may name a non-room.
  const shipped = ROOM_ORDER.filter(id => !ROOMS[id].custom);
  for (const id of shipped) assert.ok((DOOR_TABLE[id] || []).length > 0, `${id}: a shipped room in DOOR_TABLE`);
  const doorless = ROOM_ORDER.filter(id => !(DOOR_TABLE[id] || []).length);
  assert.deepEqual(doorless.filter(id => !ROOMS[id].custom), [], `only your own rooms may be doorless (doorless: ${doorless.join(', ')})`);
  for (const id of Object.keys(DOOR_TABLE)) assert.ok(ROOM_ORDER.includes(id), `${id}: DOOR_TABLE names a real room`);
  assert.deepEqual(sorted(Object.keys(DOOR_TABLE)), sorted([...new Set(DOORS.flat())]), 'DOOR_TABLE lists exactly the rooms the DOORS contract connects');
  assert.deepEqual(sorted(Object.keys(ROOM_ART)), rooms, 'art/rooms/index.js ROOM_ART');
  assert.deepEqual(sorted(AMBIENCE_ROOMS), rooms, 'audio/ambience.js ROOMS');
  for (const id of ROOM_ORDER) {
    assert.ok(RECTS[id] && RECTS[id].length, `${id}: a place on the world map (layout.js RECTS)`);
    assert.ok(ROOMS[id].name, `${id}: a name (rooms.js META)`);
    assert.ok(ROOMS[id].map && ROOMS[id].map.length, `${id}: a map`);
  }
  assert.deepEqual(sorted(Object.values(WORLDS).flatMap(w => w.rooms)), rooms, 'every room is in exactly one map (WORLDS)');
});

test('registry: no shipped room is lost', () => {
  // A floor, not an exact count: adding rooms never touches it. Lower it only when a room is
  // removed on purpose, and say so in the PR.
  assert.ok(ROOM_ORDER.length >= 27, `${ROOM_ORDER.length} rooms`);
  for (const id of ['A1', 'B6', 'C8']) assert.ok(ROOM_ORDER.includes(id), `${id} (start, boss arenas) is still in the game`);
});
