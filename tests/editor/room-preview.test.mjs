// The room editor's picture pickers (editor/rooms/room-preview.js): district cards, thumbnail colours,
// the room-browser search and the new-room size preview.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICT_PREVIEWS, thumbColor, filterRooms, sortRoomIds, clampScreens, screenSize, thumbHash } from '../../editor/rooms/room-preview.js';

test('the district cards are the three districts with their representative rooms', () => {
  assert.deepEqual(DISTRICT_PREVIEWS.map(d => [d.district, d.name, d.desc, d.like]), [
    ['A', 'The Intake', 'cold iron, daylight', 'A2'],
    ['B', 'The Vertebrae', 'furnace, bone', 'B2'],
    ['C', 'The Registry', 'paper, membrane', 'C5'],
  ]);
});

test('thumbnails paint rock and air per district, hazards always in the threat colour', () => {
  assert.notEqual(thumbColor('#', 'A'), thumbColor('#', 'B'));
  assert.notEqual(thumbColor('#', 'B'), thumbColor('#', 'C'));
  assert.notEqual(thumbColor('.', 'A'), thumbColor('.', 'C'));
  for (const d of ['A', 'B', 'C']) {
    assert.equal(thumbColor('^', d), '#e0614b');
    assert.equal(thumbColor('~', d), '#ff6a20');
    assert.notEqual(thumbColor('=', d), thumbColor('#', d));
    assert.notEqual(thumbColor('G', d), thumbColor('#', d));
    assert.notEqual(thumbColor('c', d), thumbColor('.', d));
    assert.equal(thumbColor(undefined, d), thumbColor('.', d));
  }
  assert.equal(thumbColor('#', 'Z'), thumbColor('#', 'A')); // an unknown district falls back to A
});

test('the room browser search matches id, name and district, word by word', () => {
  const rooms = [
    { id: 'A2', name: 'Sorting Floor', district: 'A' },
    { id: 'B2', name: 'Long Gallery', district: 'B' },
    { id: 'C5', name: 'Ledger Stacks', district: 'C' },
    { id: 'A10', name: 'New Room', district: 'A' },
  ];
  assert.deepEqual(filterRooms(rooms, '').map(r => r.id), ['A2', 'B2', 'C5', 'A10']);
  assert.deepEqual(filterRooms(rooms, 'a2').map(r => r.id), ['A2']); // case-insensitive id
  assert.deepEqual(filterRooms(rooms, 'SORTING').map(r => r.id), ['A2']); // name
  assert.deepEqual(filterRooms(rooms, 'registry').map(r => r.id), ['C5']); // district name
  assert.deepEqual(filterRooms(rooms, 'a new').map(r => r.id), ['A10']); // every word must match
  assert.deepEqual(filterRooms(rooms, 'zzz'), []);
});

test('rooms sort by district then number, and new-room sizes clamp to 1-6 screens', () => {
  assert.deepEqual(sortRoomIds(['A10', 'B1', 'A2', 'C3', 'A1']), ['A1', 'A2', 'A10', 'B1', 'C3']);
  assert.equal(clampScreens(0), 1);
  assert.equal(clampScreens(9), 6);
  assert.equal(clampScreens('x'), 1);
  assert.equal(clampScreens('x', 3), 3);
  assert.deepEqual(screenSize(2, 1), { w: 2, h: 1, cols: 60, rows: 17, text: '2 × 1 screens (60 × 17 tiles)' });
  assert.equal(screenSize(9, 0).text, '6 × 1 screens (180 × 17 tiles)');
});

test('a thumbnail fingerprint changes when the map changes', () => {
  assert.equal(thumbHash(['##', '.#']), thumbHash(['##', '.#']));
  assert.notEqual(thumbHash(['##', '.#']), thumbHash(['##', '#.']));
  assert.notEqual(thumbHash([]), thumbHash(['.']));
});
