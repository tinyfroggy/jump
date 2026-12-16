// Room editor unsaved-changes rules (ROOMDATA-2).
// The pure helper is editor/rooms/room-edits.js; rooms.js wires it into commit, undo and save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setOverrideMap, sameMapRows, roomDataSnapshot, roomContentDirty } from '../../editor/rooms/room-edits.js';

const SHIPPED = ['###', '#.#', '###'];
const PAINTED = ['###', '#..', '###'];
const gridOf = rows => rows.map(l => [...l]);
const data = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });

test('ROOMDATA-2: painting a shipped room stores the override; painting it back drops it', () => {
  const d = data();
  const saved = roomDataSnapshot(d);
  const cur = { id: 'A1', isNew: false, grid: gridOf(PAINTED) };

  // The painted grid counts as unsaved even before pointer-up commits it.
  assert.equal(roomContentDirty(saved, d, cur, { A1: SHIPPED }), true);
  setOverrideMap(d.overrides, 'A1', PAINTED, SHIPPED);
  assert.deepEqual(d.overrides.A1, { map: PAINTED });
  assert.notEqual(roomDataSnapshot(d), saved);

  // Undo back to the shipped map: no override at all, and the content matches the saved data.
  cur.grid = gridOf(SHIPPED);
  setOverrideMap(d.overrides, 'A1', SHIPPED, SHIPPED);
  assert.deepEqual(d.overrides, {}, 'a redundant override is deleted, not rewritten');
  assert.equal(roomContentDirty(saved, d, cur, { A1: SHIPPED }), false);
});

test('ROOMDATA-2: a params-only override survives when the map returns to the shipped map', () => {
  for (const params of [{ S: ['a sign'] }, { j: [{ to: 'A7' }], g: ['pistol'] }]) {
    const d = data();
    d.overrides.A1 = { map: PAINTED, params };
    setOverrideMap(d.overrides, 'A1', SHIPPED, SHIPPED);
    assert.deepEqual(d.overrides.A1, { params }, 'the map claim is removed; the settings stay');
    assert.equal(Object.hasOwn(d.overrides.A1, 'map'), false);
    // Painting again adds the map back beside the settings, and another undo leaves only them.
    setOverrideMap(d.overrides, 'A1', PAINTED, SHIPPED);
    assert.deepEqual(d.overrides.A1, { params, map: PAINTED });
    setOverrideMap(d.overrides, 'A1', SHIPPED, SHIPPED);
    assert.deepEqual(d.overrides.A1, { params });
  }
  // A params-only entry is already at the shipped map: commit leaves it alone.
  const d = data();
  d.overrides.A1 = { params: { S: ['hi'] } };
  setOverrideMap(d.overrides, 'A1', SHIPPED, SHIPPED);
  assert.deepEqual(d.overrides.A1, { params: { S: ['hi'] } });
  assert.equal(roomContentDirty(roomDataSnapshot(d), d, { id: 'A1', isNew: false, grid: gridOf(SHIPPED) }, { A1: SHIPPED }), false);
});

test('ROOMDATA-2: undo to an older saved override is still unsaved; differing maps and key order compare correctly', () => {
  const d = data();
  d.overrides.A1 = { map: PAINTED };
  const savedWithOverride = roomDataSnapshot(d);
  const cur = { id: 'A1', isNew: false, grid: gridOf(SHIPPED) };
  setOverrideMap(d.overrides, 'A1', SHIPPED, SHIPPED);
  assert.deepEqual(d.overrides, {});
  assert.equal(roomContentDirty(savedWithOverride, d, cur, { A1: SHIPPED }), true, 'removing a saved override still needs a save');

  const a = { ...data(), rooms: { A9: { name: 'x', map: ['...'] } }, doors: [['A9', 'A7', {}]] };
  const b = { ...data(), doors: [['A9', 'A7', {}]], rooms: { A9: { map: ['...'], name: 'x' } } };
  assert.equal(roomDataSnapshot(a), roomDataSnapshot(b), 'object key order is not a change');
  b.rooms.A9.map = ['#..'];
  assert.notEqual(roomDataSnapshot(a), roomDataSnapshot(b), 'a map tile change is');
  assert.equal(sameMapRows(['ab', 'cd'], ['ab', 'cd']), true);
  assert.equal(sameMapRows(['ab', 'cd'], ['ab', 'ce']), false);
});

test('ROOMDATA-2: the Room editor wires the helper into commit, undo, revert and save', () => {
  const src = readFileSync(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  assert.match(src, /from '\.\/room-edits\.js'/);
  assert.match(src, /function commit\(\)[\s\S]*setOverrideMap\(data\.overrides, cur\.id, map, MAPS\[cur\.id\]/, 'commit drops a redundant override');
  assert.match(src, /function setDirty\(v\) \{\s*if \(v\) v = roomContentDirty\(savedSnapshot, data, cur, MAPS\)/, 'dirty compares content with the last save');
  assert.match(src, /savedSnapshot = roomSnapshot\(\);/, 'boot records the saved snapshot');
  assert.match(src, /savedSnapshot = sentSnapshot;/, 'a successful save records what was sent');
  const restore = src.slice(src.indexOf('function restore(from, to)'), src.indexOf('function setTile('));
  assert.doesNotMatch(restore, /setDirty\(true\)/, 'undo recomputes dirty in commit instead of forcing unsaved');
  const revert = src.slice(src.indexOf('function revert(id)'), src.indexOf('// --- save, validate'));
  assert.match(revert, /openRoom\(id\);\s*setDirty\(true\);/, 'revert recomputes dirty once the shipped map is open');
});
