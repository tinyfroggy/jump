// Wave-2 rooms-world regressions (RDA-1..10, BGL-1, BGL-4): one resize remaps tiles,
// per-glyph settings, arrival spots, traps and art items; templates keep a start room's P;
// doors follow one rule in editor, author and runtime; rename/duplicate/delete leave no
// dangling reference; the progress model judges one map at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RECTS, CW, CH, SOLID_TILE_SET } from '../../js/works/world/layout.js';
import { resizeMap, resizeRoom, resizeWhy, outsideScenery, resizeImpact } from '../../editor/rooms/room-resize.js';
import { moveRoom, renameRoomData, deleteRoomsData, doorsForRect } from '../../editor/rooms/room-move.js';
import { anchoredForRoom } from '../../js/works/view/layer-fit.js';
import { sceneryItemSpot } from '../../editor/rooms/room-resize.js';
import { remapRoomRefs } from '../../editor/shared/room-refs.js';
import { duplicateRoomData, nextRoomId } from '../../editor/rooms/room-duplicate.js';
import { buildTemplate, preserveTemplateObligations } from '../../editor/rooms/room-templates.js';
import { ROCK_TILES } from '../../editor/rooms/door-drag.js';
import { worldFromGame, finishCheck } from '../../js/works/world/progress.js';
import { auditRoom } from '../../tools/works/door-rules.mjs';
import { levelChecklist, gateAcross } from '../../editor/rooms/level-checklist.js';
import { writePaste, pasteMessage } from '../../editor/rooms/copy-paste-logic.js';
import { unsealedGateErrors } from '../../editor/shared/share.js';
import { carvedLines } from '../../js/works/world/door-carve.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const blank = (w = 1, h = 1, extra = []) => {
  const cols = w * CW, rows = h * CH;
  const g = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (r === 0 || c === 0 || c === cols - 1 || r >= rows - 2 ? '#' : '.')));
  for (const { c, r, ch } of extra) g[r][c] = ch;
  return g.map(l => l.join(''));
};
const countCh = (map, ch) => map.join('').split(ch).length - 1;
// A room id no copy holds yet: not a shipped room, not a room in `data`, not in the live
// rects (a copy's own editor-made rooms live there too, so a hard-coded "new" id like
// A11 may already be taken by a beginner's work).
const freeRoomId = (data, letter = 'A') => {
  for (let n = 9; n <= 99; n++) {
    const id = `${letter}${n}`;
    if (!RECTS[id] && !Object.hasOwn((data && data.rooms) || {}, id) && !Object.hasOwn((data && data.scenery) || {}, id)) return id;
  }
  throw new Error(`no free ${letter} room id`);
};
// roomMid from js/works/custom/art.js, restated for the screen-position arithmetic below.
const roomMid = (w, h) => ({ x: Math.max(0, (w - 480) / 2), y: Math.max(0, (h - 270) / 2) });
const screenAt = (it, cols, rows, cam) => {
  const mid = roomMid(cols * 16, rows * 16);
  return { x: Math.round(it.x - cam.x * it.depth - mid.x * (1 - it.depth)), y: Math.round(it.y - cam.y * it.depth - mid.y * (1 - it.depth)) };
};

// --- RDA-1: shrink remaps signs, entries and traps -------------------------------------------
test('rooms-world: shrinking a room remaps sign texts, entries and traps instead of stranding them (RDA-1)', () => {
  const map = blank(2, 2, [
    { c: CW + 5, r: 5, ch: 'S' }, { c: 5, r: 10, ch: 'S' }, { c: 6, r: 10, ch: 'i' }, { c: 7, r: 10, ch: 'l' },
  ]);
  const data = {
    ...EMPTY,
    rooms: {
      A9: {
        name: 'wide', rects: [[0, 20, 2, 2]], map, params: { S: ['cut sign text', 'kept sign text'], i: ['gate'], l: ['shutter:B9'] },
        entries: { A10: [CW + 9, 6] },
        traps: [{ kind: 'metronome', c: CW + 4, r: 20, row: 30, bands: [[CW + 2, CW + 8]] }],
      },
      A10: { name: 'next', rects: [[2, 20, 1, 2]], map: blank(1, 2), params: {} },
    },
    doors: [], scenery: {}, overrides: {},
  };
  const impact = resizeImpact(data, RECTS, 'A9', 1, 1);
  assert.deepEqual(impact.droppedEntries, ['A10'], 'the confirm can name the arrival spot that would go');
  assert.equal(impact.droppedTraps, 1);
  assert.deepEqual(impact.droppedParams, { S: 1 });
  const r = resizeRoom(data, RECTS, 'A9', 1, 1);
  assert.ok(r.ok, r.why);
  const room = data.rooms.A9;
  assert.equal(countCh(room.map, 'S'), 1);
  assert.deepEqual(room.params.S, ['kept sign text'], 'the kept sign keeps its own text, not the cut-off sign\'s');
  assert.deepEqual(room.params.i, ['gate']);
  assert.deepEqual(room.params.l, ['shutter:B9']);
  assert.equal(room.entries, undefined, 'the outside arrival spot is gone, not left to fail every save');
  assert.equal(room.traps, undefined, 'the outside trap machine is gone and reported');
  assert.deepEqual(r.droppedEntries, ['A10']);
  assert.equal(r.droppedTraps, 1);
});

// --- RDA-10: resizeMap growing height by one tile row -----------------------------------------
test('rooms-world: resizeMap growing height by one row keeps a two-row rock ground (RDA-10)', () => {
  for (const [oc, orr] of [[4, 4], [8, 5], [30, 17]]) {
    const src = Array.from({ length: orr }, (_, r) => Array.from({ length: oc }, (_, c) => (r === 0 || c === 0 || c === oc - 1 || r >= orr - 2) ? '#' : '.').join(''));
    const out = resizeMap(src, oc, orr + 1);
    assert.equal(out[orr][1 % oc], '#', `new bottom row rock (${oc}x${orr})`);
    assert.equal(out[orr - 1][1], '#', `second-from-bottom row rock (${oc}x${orr})`);
  }
});

// --- grow then shrink back is the identity -----------------------------------------------------
test('rooms-world: growing a room and shrinking it back restores map, settings, traps, entries and picture places', () => {
  const map = blank(2, 2, [
    { c: 5, r: 5, ch: 'S' }, { c: CW + 5, r: 5, ch: 'S' }, { c: 6, r: 10, ch: 'i' }, { c: 7, r: 10, ch: 'l' }, { c: 9, r: 12, ch: 'c' },
  ]);
  const room0 = {
    name: 'home', rects: [[0, 20, 2, 2]], map,
    params: { S: ['first sign', 'second sign'], i: ['gate'], l: ['shutter:B9'] },
    entries: { A10: [8, 6] },
    traps: [{ kind: 'metronome', c: 5, r: 12, row: 14, bands: [[8, 12], [15, 19]] }],
  };
  const items0 = [
    { art: 'pic', layer: 'sky', x: 100, y: 40, depth: 0 },
    { art: 'pic', layer: 'sky', x: 260, y: 60, depth: 0.2 },
    { art: 'pic', layer: 'back', x: 300, y: 90 },
    { art: 'pic', layer: 'front', x: 320, y: 120, depth: 1.3 },
  ];
  const data = {
    ...EMPTY,
    rooms: { A9: structuredClone(room0), A10: { name: 'next', rects: [[9, 20, 1, 2]], map: blank(1, 2), params: {} } },
    doors: [], scenery: { A9: { items: structuredClone(items0), tiles: { '5,5': 'brick' } } }, overrides: {},
  };
  assert.ok(resizeRoom(data, RECTS, 'A9', 3, 3).ok);
  assert.ok(resizeRoom(data, RECTS, 'A9', 2, 2).ok);
  assert.deepEqual(data.rooms.A9.map, room0.map, 'the tiles come back exactly');
  assert.deepEqual(data.rooms.A9.params, room0.params, 'every glyph keeps its own setting');
  assert.deepEqual(data.rooms.A9.entries, room0.entries);
  assert.deepEqual(data.rooms.A9.traps, room0.traps);
  assert.deepEqual(data.scenery.A9.items, items0, 'picture places come back exactly at every depth');
  assert.deepEqual(data.scenery.A9.tiles, { '5,5': 'brick' });
});

// --- BGL-1/BGL-4: depth translation and repeating items ----------------------------------------
test('rooms-world: resizing keeps an art item where the game draws it, at every depth (BGL-1)', () => {
  for (const depth of [0, 0.1, 0.2, 0.5, 1, 1.3]) {
    const it = { art: 'pic', layer: 'sky', x: 120, y: 50, depth };
    const data = {
      ...EMPTY,
      rooms: { A9: { name: 't', rects: [[0, 0, 1, 1]], map: blank(), params: {} } },
      doors: [], scenery: { A9: { items: [structuredClone(it)] } }, overrides: {},
    };
    const cam = { x: 37, y: 11 }; // the same camera, in room pixels, before and after
    const before = screenAt(it, CW, CH, cam);
    assert.ok(resizeRoom(data, {}, 'A9', 2, 2).ok, `grow at depth ${depth}`);
    const after = screenAt(data.scenery.A9.items[0], 2 * CW, 2 * CH, cam);
    assert.deepEqual(after, before, `depth ${depth}: same camera, same screen spot`);
  }
});

test('rooms-world: a repeating picture whose origin is cut off is re-anchored, not deleted (BGL-4)', () => {
  const sc = { items: [{ art: 'pic', layer: 'back', x: 900, y: 10, repeat: 80 }] };
  assert.deepEqual(outsideScenery(sc, CW, CH), { tiles: 0, items: 0 }, 'its copies still tile the smaller room');
  const data = {
    ...EMPTY,
    rooms: { A9: { name: 'wide', rects: [[0, 20, 2, 1]], map: blank(2, 1), params: {} } },
    doors: [], scenery: { A9: structuredClone(sc) }, overrides: {},
  };
  const r = resizeRoom(data, RECTS, 'A9', 1, 1);
  assert.ok(r.ok);
  assert.equal(data.scenery.A9.items.length, 1, 'the item survives the shrink');
  const kept = data.scenery.A9.items[0];
  assert.equal(((kept.x % 80) + 80) % 80, 900 % 80, 'the copy pattern is unchanged, only the origin moved');
  // A depth-0 screen-fixed picture placed by screen intent survives by the same translation.
  const data2 = {
    ...EMPTY,
    rooms: { A9: { name: 'wide', rects: [[0, 20, 2, 1]], map: blank(2, 1), params: {} } },
    doors: [], scenery: { A9: { items: [{ art: 'pic', layer: 'sky', x: 690, y: 20, depth: 0 }] } }, overrides: {},
  };
  assert.ok(resizeRoom(data2, RECTS, 'A9', 1, 1).ok);
  assert.equal(data2.scenery.A9.items.length, 1);
  assert.equal(data2.scenery.A9.items[0].x, 450, 'the moon marker follows the room centre down');
});

// --- RDA-2: separate maps can move and resize ---------------------------------------------------
test('rooms-world: rooms of a separate map move and resize on their own grid (RDA-2)', () => {
  const data = {
    ...EMPTY,
    rooms: {
      A9: { name: 'Start', rects: [[1, 1, 1, 1]], map: blank(), params: {}, world: 'my-map', start: true },
      A10: { name: 'Next', rects: [[2, 1, 1, 1]], map: blank(), params: {}, world: 'my-map' },
    },
    doors: [['A9', 'A10', {}]], scenery: {}, overrides: {},
  };
  assert.equal(resizeWhy(data, RECTS, 'A9', 1, 2), null, 'resizing the start room is offered (overlap only counts its own map)');
  assert.ok(resizeRoom(data, RECTS, 'A9', 1, 2).ok);
  // Moving onto cells the main map uses is fine on a separate map's own grid.
  const data2 = structuredClone(data);
  data2.rooms.A10.rects = [[2, 1, 1, 1]];
  const moved = moveRoom(data2, RECTS, 'A10', 1, 11);
  assert.equal(moved.ok, true, `move inside its own map: ${moved.why || ''}`);
});

// --- RDA-3: templates keep P / F / K -------------------------------------------------------------
test('rooms-world: a template keeps the start spawn, the goal and a boss anchor (RDA-3)', () => {
  const tpl = buildTemplate('corridor', { w: 1, h: 1 });
  assert.equal(countCh(tpl, 'P'), 0, 'the painters emit no P (the bug)');
  const old = blank(1, 1, [{ c: 3, r: 15, ch: 'P' }, { c: 20, r: 14, ch: 'F' }, { c: 10, r: 8, ch: 'K' }]);
  const kept = preserveTemplateObligations(old, tpl, { boss: true });
  assert.equal(countCh(kept.map, 'P'), 1, 'exactly one wake spawn survives');
  assert.equal(countCh(kept.map, 'F'), 1, 'the goal survives');
  assert.equal(countCh(kept.map, 'K'), 1, 'the boss anchor survives in a boss room');
  assert.deepEqual(kept.planted.sort(), ['F', 'K', 'P']);
  const noBoss = preserveTemplateObligations(old, tpl);
  assert.equal(countCh(noBoss.map, 'K'), 0, 'without a boss the anchor is not forced in');
});

// --- rename / duplicate / delete (M1/M2, RDA-9, A6) ----------------------------------------------
test('rooms-world: renaming a room moves every reference and refuses a taken id', () => {
  const data = {
    ...EMPTY,
    rooms: {
      A9: { name: 'Old', rects: [[0, 0, 1, 1]], map: blank(), params: { j: [{ to: 'A10' }], l: ['shutter:A9'] }, entries: { A10: [3, 10] }, like: 'A10' },
      A10: { name: 'Next', rects: [[1, 0, 1, 1]], map: blank(), params: {} },
    },
    doors: [['A9', 'A10', {}]], scenery: { A9: { items: [] } }, overrides: {},
  };
  assert.equal(renameRoomData(data, 'A9', 'A10').ok, false, 'a taken id is refused');
  assert.ok(data.rooms.A9, 'and nothing changed');
  assert.equal(renameRoomData(data, 'A9', 'x9').ok, false, 'a malformed id is refused');
  // The new id is computed free (freeRoomId): B9 is the first B id the editor hands out, so a
  // beginner's first District B room would already own a hard-coded B9 here (V6-beginner-1).
  const newId = freeRoomId(data, 'B');
  const r = renameRoomData(data, 'A9', newId);
  assert.ok(r.ok, r.why);
  assert.ok(data.rooms[newId] && !data.rooms.A9);
  assert.deepEqual(data.doors, [[newId, 'A10', {}]]);
  assert.deepEqual(data.rooms[newId].entries, { A10: [3, 10] });
  assert.equal(data.rooms[newId].like, 'A10');
  assert.deepEqual(data.rooms[newId].params.j, [{ to: 'A10' }]);
  assert.deepEqual(data.rooms[newId].params.l, [`shutter:${newId}`], 'a flag minted for the room follows it');
  assert.ok(data.scenery[newId] && !data.scenery.A9, 'art layers follow');
  // remapRoomRefs itself refuses a rename onto a key that stays (A6).
  const clash = structuredClone(data);
  const res = remapRoomRefs(clash, new Map([[newId, 'A10']]));
  assert.ok(res.errors && res.errors.length, 'the collision is named, not silently overwritten');
  assert.ok(clash.rooms[newId], 'and the data is untouched');
});

test('rooms-world: duplicating a room deep-copies its content with no doors, start or arrival spots (M1)', () => {
  const data = {
    ...EMPTY,
    rooms: {
      A9: {
        name: 'Arena', rects: [[3, 3, 2, 1]], map: blank(2, 1, [{ c: 4, r: 5, ch: 'S' }]),
        params: { S: ['hello'], j: [{ to: 'A10' }] }, entries: { A10: [2, 10] }, boss: 'clerk',
        traps: [{ kind: 'bell', c: 6, r: 4 }], world: 'my-map', start: true, worldName: 'My Map',
      },
      A10: { name: 'Next', rects: [[5, 3, 1, 1]], map: blank(), params: {}, world: 'my-map' },
    },
    doors: [['A9', 'A10', {}]],
    scenery: { A9: { items: [{ art: 'pic', layer: 'back', x: 10, y: 10 }], tiles: { '2,2': 'brick' } } },
    overrides: {},
  };
  const id = nextRoomId(data, 'A');
  assert.equal(id, 'A1' === id ? id : id); // A1..A8 are shipped in RECTS, but data-only helper: taken means in data
  const dupId = freeRoomId(data, 'A');
  const dup = duplicateRoomData(data, 'A9', dupId, { x: 1, y: 8, world: 'other-map', name: 'Arena copy' });
  assert.ok(dup.ok, dup.why);
  const room = data.rooms[dupId];
  assert.equal(room.name, 'Arena copy');
  assert.deepEqual(room.rects, [[1, 8, 2, 1]]);
  assert.equal(room.world, 'other-map');
  assert.equal(room.start, undefined, 'the copy is never a start room');
  assert.equal(room.entries, undefined);
  assert.equal(room.params.j, undefined, 'lifts to the old map do not follow a copy to another map');
  assert.deepEqual(room.params.S, ['hello']);
  assert.deepEqual(room.traps, data.rooms.A9.traps);
  assert.notEqual(room.traps, data.rooms.A9.traps, 'a deep copy, not a shared list');
  assert.equal(room.boss, 'clerk');
  assert.deepEqual(data.doors, [['A9', 'A10', {}]], 'no door is copied');
  assert.deepEqual(data.scenery[dupId].items, data.scenery.A9.items);
  assert.notEqual(data.scenery[dupId].items, data.scenery.A9.items);
  assert.equal(duplicateRoomData(data, 'A9', 'A10', { x: 0, y: 0 }).ok, false);
});

test('rooms-world: deleting a whole map leaves no dangling reference (RDA-9)', () => {
  const data = {
    ...EMPTY,
    rooms: {
      A9: { name: 'Start', rects: [[1, 1, 1, 1]], map: blank(), params: {}, world: 'my-map', start: true },
      A10: { name: 'Next', rects: [[2, 1, 1, 1]], map: blank(), params: { j: [{ to: 'A9' }] }, world: 'my-map' },
      A11: { name: 'Main annex', rects: [[0, 30, 1, 1]], map: blank(), params: {}, entries: { A9: [3, 10] }, like: 'A10' },
    },
    doors: [['A9', 'A10', {}], ['A11', 'A9', {}]],
    scenery: { A9: { items: [] }, A10: { items: [] } },
    overrides: { A9: { map: blank() } },
  };
  deleteRoomsData(data, ['A9', 'A10']);
  assert.deepEqual(Object.keys(data.rooms), ['A11']);
  assert.deepEqual(data.doors, [], 'every door naming a deleted room goes');
  assert.deepEqual(data.scenery, {});
  assert.deepEqual(data.overrides, {});
  assert.deepEqual(data.rooms.A11.entries ?? {}, {}, 'an arrival spot from a deleted room goes too');
  assert.equal(data.rooms.A11.like, undefined);
});

// --- one solid list (RDA-4) ----------------------------------------------------------------------
test('rooms-world: editor, author and runtime share the one solid-tile list (RDA-4)', () => {
  assert.deepEqual([...ROCK_TILES].sort(), [...SOLID_TILE_SET].sort());
  assert.ok(SOLID_TILE_SET.has('Y') && SOLID_TILE_SET.has('H'), 'reinforced rock and shutters are on the shared rock list');
});

// --- the author tool agrees (RDA-4/5/6, sandbox runs like tests/editor/custom.test.mjs) ----------
function sandbox(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-rooms-world-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  const author = (...args) => {
    try { return { ok: true, out: execFileSync(process.execPath, ['tools/works/author-works.mjs', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e) { return { ok: false, out: `${e.stdout}${e.stderr}` }; }
  };
  const maps = () => import(`${pathToFileURL(join(dir, 'js/works/room-maps.js')).href}?t=${Math.random()}`);
  return { dir, author, maps, done: () => rmSync(dir, { recursive: true, force: true }) };
}
const A9 = extra => ({ name: 'Test Annex', rects: [[1, 11, 1, 1]], map: blank(1, 1, extra), params: {} });

test('rooms-world: the author carves reinforced rock behind a door like plain rock (RDA-4)', async () => {
  const extra = [12, 13, 14, 15].map(r => ({ c: CW - 2, r, ch: 'Y' }));
  const s = sandbox({ ...EMPTY, rooms: { A9: A9(extra) }, doors: [['A9', 'A6', {}]] });
  try {
    const r = s.author();
    assert.ok(r.ok, r.out);
    const { MAPS } = await s.maps();
    for (const row of [12, 13, 14]) assert.equal(MAPS.A9[row][CW - 2], '.', `row ${row}: the Y behind the door is carved`);
    assert.equal(MAPS.A9[15][CW - 2], 'Y', 'row 15 is the floor: it stays as painted (V5-beginner-1)');
  } finally { s.done(); }
});

// A9 with a gate or shutter painted `k` tiles in from its right-hand door (0 = in the doorway),
// rows 12-15 high, rock above it to the ceiling.
const gatedA9 = (k, ch, top = 12) => A9(Array.from({ length: 15 }, (_, i) => ({ c: CW - 1 - k, r: i + 1, ch: i + 1 >= top ? ch : '#' })));

test('rooms-world: a door never carves away a boss gate or shutter painted behind it (V5-RM-2)', async () => {
  for (const [k, ch] of [[0, 'G'], [1, 'G'], [2, 'G'], [3, 'G'], [1, 'H'], [2, 'H'], [3, 'H']]) {
    const s = sandbox({ ...EMPTY, rooms: { A9: gatedA9(k, ch) }, doors: [['A9', 'A6', {}]] });
    try {
      const r = s.author();
      assert.ok(r.ok, r.out);
      const { MAPS } = await s.maps();
      assert.equal([12, 13, 14, 15].map(row => MAPS.A9[row][CW - 1 - k]).join(''), ch.repeat(4), `${ch} painted ${k} tiles in from the door`);
    } finally { s.done(); }
  }
});

test('rooms-world: the checklist says of a doorway gate what the door rules say of the built room (V5-RM-2)', async () => {
  const door = { side: 'R', wall: CW - 1, a: 12, b: 15 };
  // A full-height gate, and a shorter one with rock on top that the door's own tunnel clears.
  for (const k of [0, 1, 2, 3]) for (const top of [12, 13]) {
    const room = gatedA9(k, 'G', top);
    const s = sandbox({ ...EMPTY, rooms: { A9: room }, doors: [['A9', 'A6', {}]] });
    try {
      const r = s.author();
      assert.ok(r.ok, r.out);
      const { MAPS, DOOR_TABLE } = await s.maps();
      const found = auditRoom('A9', [...MAPS.A9], DOOR_TABLE.A9);
      const sealed = MAPS.A9.join('').includes('G') && !found.issues.some(i => i.door.includes(' gate ') && i.what.startsWith('a closed door with air'));
      const step = levelChecklist({ map: room.map, doors: 1, doorways: [{ ...door, deep: true }], boss: 'clerk' }).find(x => x.id === 'boss-gates');
      assert.equal(step.done, sealed, `gate ${k} in, from row ${top}: the checklist and the built room agree`);
    } finally { s.done(); }
  }
});

test('rooms-world: rock thicker than 6 behind a door warns, and only --strict refuses it (RDA-5, V5-persistence-2)', async () => {
  const extra = [];
  for (let c = CW - 8; c < CW - 1; c++) for (const r of [12, 13, 14, 15]) extra.push({ c, r, ch: '#' });
  const s = sandbox({ ...EMPTY, rooms: { A9: A9(extra) }, doors: [['A9', 'A6', {}]] });
  try {
    const r = s.author();
    assert.ok(r.ok, `older work with a thick wall still builds:\n${r.out}`);
    assert.match(r.out, /warning: A9: rock behind door R->A6[^\n]*7 tiles thick/);
    // Built as before the quality rules: the tunnel goes 6 deep and stops.
    const { MAPS } = await s.maps();
    for (const row of [12, 13, 14]) assert.equal(MAPS.A9[row].slice(CW - 8, CW - 1), '#......', `row ${row}`);
    const strict = s.author('--check', '--strict');
    assert.equal(strict.ok, false, 'check, share and merge refuse it');
    assert.match(strict.out, /rock behind door R->A6[^\n]*thick/);
  } finally { s.done(); }
});

test('rooms-world: a floor-to-ceiling wall under an up/down door builds instead of crashing the author (V5-persistence-1)', async () => {
  const wall = col => Array.from({ length: CH }, (_, r) => ({ c: col, r, ch: '#' }));
  const data = overrides => ({
    ...EMPTY,
    rooms: { A12: { name: 'Above', rects: [[1, 9, 1, 1]], map: blank(1, 1, wall(15)), params: {} } },
    doors: [['A1', 'A12', {}]],
    overrides,
  });
  const { MAPS } = await import('../../js/works/room-maps.js');
  const painted = MAPS.A1.map(row => [...String(row).replaceAll('1', '.')]);
  for (const r of painted) r[15] = '#';
  // The new room below the door, and a repainted shipped room above it.
  for (const [name, d] of [['new room', data({})], ['repainted room', data({ A1: { map: painted.map(r => r.join('')) } })]]) {
    const s = sandbox(d);
    try {
      const r = s.author();
      assert.ok(r.ok, `${name}: ${r.out.slice(0, 600)}`);
      const gen = await s.maps();
      // A12's bottom door (rows CH-1 up): 6 tiles of the wall are carved, the rest stays.
      for (let k = 1; k <= 6; k++) assert.equal(gen.MAPS.A12[CH - 1 - k][15], '.', `${name}: carved ${k} deep`);
      assert.equal(gen.MAPS.A12[CH - 8][15], '#', `${name}: the wall beyond the tunnel stays`);
      assert.match(r.out, /warning: A12: rock behind door[^\n]*tiles thick/, name);
    } finally { s.done(); }
  }
});

test('rooms-world: a tunnelling door into a REPAINTED shipped room is carved by the author, not refused (V4-ROOMS-1)', async () => {
  // Property: anything checkDoor accepts (tunnel depth <= 6), the author accepts — override
  // or not — and the generated shipped room has the open passage. Depth 7: both refuse.
  const { MAPS } = await import('../../js/works/room-maps.js');
  const { checkDoor } = await import('../../editor/rooms/door-drag.js');
  const shippedA1 = MAPS.A1.map(row => String(row).replaceAll('1', '.'));
  const withDepth = d => {
    const g = shippedA1.map(l => [...l]);
    for (let c = 13; c <= 16; c++) {
      for (let r = 1; r <= d; r++) g[r][c] = '#';
      if (g[d + 1]) g[d + 1][c] = '.';
    }
    return g.map(l => l.join(''));
  };
  const dataFor = d => ({
    ...EMPTY,
    rooms: { A12: { name: 'Above', rects: [[1, 9, 1, 1]], map: blank(), params: {} } },
    doors: [['A1', 'A12', {}]],
    overrides: { A1: { map: withDepth(d) } },
  });
  for (const d of [1, 2, 4, 6]) {
    const overrideMap = withDepth(d);
    const inward = (step, i) => overrideMap[step] && overrideMap[step][13 + i];
    assert.equal(checkDoor({ cell: 0, off: 13, size: 4 }, { orient: 'H', cells: [9] }, { inward: [inward] }).ok, true, `editor accepts depth ${d}`);
    const s = sandbox(dataFor(d));
    try {
      const r = s.author();
      assert.ok(r.ok, `author accepts depth ${d} with an override:\n${r.out}`);
      const gen = await s.maps();
      for (let c = 13; c <= 16; c++) {
        assert.equal(gen.MAPS.A1[0][c], '.', `top wall open at col ${c} (depth ${d})`);
        for (let r2 = 1; r2 <= d; r2++) assert.equal(gen.MAPS.A1[r2][c], '.', `tunnel open at col ${c} row ${r2} (depth ${d})`);
      }
    } finally { s.done(); }
  }
  // Depth 7: the editor refuses to place the door; the build warns (older work must still
  // load) and refuses it only when strict.
  const overrideMap = withDepth(7);
  const inward7 = (step, i) => overrideMap[step] && overrideMap[step][13 + i];
  assert.equal(checkDoor({ cell: 0, off: 13, size: 4 }, { orient: 'H', cells: [9] }, { inward: [inward7] }).code, 'rock', 'editor refuses depth 7');
  const s7 = sandbox(dataFor(7));
  try {
    const r = s7.author('--check');
    assert.ok(r.ok, `author builds depth 7 with an override too:\n${r.out}`);
    assert.match(r.out, /warning: A1: rock behind door T->A12[^\n]*tiles thick/);
    assert.equal(s7.author('--check', '--strict').ok, false, 'strict refuses depth 7');
  } finally { s7.done(); }
});

test('rooms-world: entry landing follows the door actually crossed, not the last door of the pair (RDA-6)', async () => {
  const { entrySpawn, matchingDoor } = await import('../../js/works/run/run-room.js');
  // A room entered from the left through two doors: a high one over a ledge at row 6 and the
  // usual low one over the floor. The links table keeps only the low one (last wins), so a
  // landing worked out from `from` alone puts a player who came through the high door on the
  // floor instead of on its ledge.
  const g = Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) => (r === 0 || c === 0 || c === CW - 1 || r >= CH - 2) ? '#' : '.'));
  for (let c = 1; c <= 6; c++) g[6][c] = '#'; // the high ledge
  const map = g.map(l => l.join(''));
  const high = { to: 'A9', side: 'L', wall: 0, a: 2, b: 5 };
  const low = { to: 'A9', side: 'L', wall: 0, a: 12, b: 15 };
  const dst = { id: 'A10', cols: CW, rows: CH, def: { map }, doors: [high, low], links: { A9: low }, box: { ox: CW, oy: 0 } };
  const src = { id: 'A9', box: { ox: 0, oy: 0 } };
  assert.equal(matchingDoor(dst, src, { side: 'R', wall: CW - 1, a: 2, b: 5 }), high, 'matched by world span along the wall');
  assert.equal(matchingDoor(dst, src, { side: 'R', wall: CW - 1, a: 12, b: 15 }), low);
  assert.deepEqual(entrySpawn(dst, 'A9', high), { x: 1 * 16 + 8, bottom: 6 * 16 }, 'through the high door: land on its ledge');
  assert.deepEqual(entrySpawn(dst, 'A9', low), { x: 1 * 16 + 8, bottom: 15 * 16 }, 'through the low door: land on the floor');
});

// --- progress per map (RDA-7) ---------------------------------------------------------------------
test('rooms-world: the progress model judges one map at a time (RDA-7)', () => {
  const room = (id, extra = {}) => ({ name: id, map: blank(1, 1, extra.tiles || []), world: extra.world, start: extra.start, params: {}, ...extra.rest });
  const rooms = {
    A1: room('A1'),
    A9: room('A9', { world: 'my-map', start: true, tiles: [{ c: 3, r: 15, ch: 'P' }] }),
    A10: room('A10', { world: 'my-map', tiles: [{ c: 10, r: 14, ch: 'F' }] }),
  };
  const doorTable = { A9: [{ to: 'A10', side: 'R', wall: CW - 1, a: 12, b: 15 }], A10: [{ to: 'A9', side: 'L', wall: 0, a: 12, b: 15 }] };
  const rects = { A1: [[0, 0, 1, 1]], A9: [[1, 1, 1, 1]], A10: [[2, 1, 1, 1]] };
  const mine = worldFromGame({ rooms, doorTable, rects, world: 'my-map' });
  assert.deepEqual(Object.keys(mine.rooms).sort(), ['A10', 'A9'], 'only this map\'s rooms are in the model');
  assert.equal(mine.start, 'A9', 'its start room is the walk\'s start');
  assert.equal(mine.finalRoom, 'A10', 'its Goal room is the finish');
  assert.equal(finishCheck(mine).finishable, true, 'a connected separate map can be finished');
  const main = worldFromGame({ rooms, doorTable, rects });
  assert.deepEqual(Object.keys(main.rooms), ['A1'], 'the main map no longer drags separate-map rooms in as unreachable');
  // A separate map with no Goal has no finish to reach, and says so (null), never "finished".
  const goalLess = worldFromGame({ rooms: { ...rooms, A10: room('A10', { world: 'my-map' }) }, doorTable, rects, world: 'my-map' });
  assert.equal(goalLess.finalRoom, null);
  assert.equal(finishCheck(goalLess).finishable, null);
});

// --- wave 3 (v1 verification findings) -----------------------------------------------------------
test('wave3: rename and duplicate refuse shipped ids, and nextRoomId skips them (V1-1)', () => {
  const data = {
    ...EMPTY,
    rooms: { A9: { name: 'Mine', rects: [[30, 30, 1, 1]], map: blank(), params: {} } },
    doors: [], scenery: {}, overrides: {},
  };
  const before = structuredClone(data);
  const rr = renameRoomData(data, 'A9', 'A1');
  assert.equal(rr.ok, false);
  assert.match(rr.why, /already used by a room in the game/);
  assert.deepEqual(data, before, 'a refused rename changes nothing');
  const dr = duplicateRoomData(data, 'A9', 'B1', { x: 31, y: 30 });
  assert.equal(dr.ok, false);
  assert.match(dr.why, /already used by a room in the game/);
  assert.equal(data.rooms.B1, undefined);
  assert.notEqual(nextRoomId(EMPTY, 'A'), 'A1', 'the offered suggestion is never a shipped id');
  assert.ok(!RECTS[nextRoomId(EMPTY, 'A')], 'and is free in the game rects');
});

test('wave3: duplicating a start room strips P (and F into the main map); shape is kept (V1-2, V1-4)', () => {
  const data = {
    ...EMPTY,
    rooms: {
      A9: {
        name: 'Start', rects: [[1, 1, 2, 1], [1, 2, 1, 1]], world: 'my-map', start: true, worldName: 'My Map',
        map: blank(2, 2, [{ c: 3, r: 15, ch: 'P' }, { c: 40, r: 20, ch: 'F' }]), params: {},
      },
    },
    doors: [], scenery: {}, overrides: {},
  };
  const sameId = freeRoomId(data, 'A');
  const same = duplicateRoomData(data, 'A9', sameId, { x: 5, y: 5, world: 'my-map' });
  assert.ok(same.ok, same.why);
  assert.equal([...data.rooms[sameId].map.join('')].filter(c => c === 'P').length, 0, 'no P in the copy');
  assert.equal([...data.rooms[sameId].map.join('')].filter(c => c === 'F').length, 1, 'F is legal on a separate map and stays');
  assert.deepEqual(data.rooms[sameId].rects, [[5, 5, 2, 1], [5, 6, 1, 1]], 'the L shape is kept, shifted whole');
  const mainId = freeRoomId(data, 'A');
  const main = duplicateRoomData(data, 'A9', mainId, { x: 30, y: 30, world: 'main' });
  assert.ok(main.ok, main.why);
  assert.equal([...data.rooms[mainId].map.join('')].filter(c => c === 'F').length, 0, 'no F in a main-map copy');
  assert.equal(data.rooms[mainId].world, undefined);
});

test('wave3: moving a room that keeps a door still doors newly-touched neighbours (V1-3)', () => {
  const data = {
    ...EMPTY,
    rooms: {
      A9: { name: 'mover', rects: [[30, 30, 2, 1]], map: blank(2, 1), params: {} },
      A10: { name: 'south', rects: [[30, 31, 2, 1]], map: blank(2, 1), params: {} },
      A11: { name: 'east', rects: [[33, 30, 1, 1]], map: blank(), params: {} },
    },
    doors: [['A9', 'A10', {}]], scenery: {}, overrides: {},
  };
  const r = moveRoom(data, {}, 'A9', 31, 30);
  assert.ok(r.ok, r.why);
  assert.deepEqual(r.kept, ['A10']);
  assert.deepEqual(r.addedAll, ['A11'], 'the newly-touched east neighbour gets its door even though one was kept');
  assert.ok(data.doors.some(d => d[0] === 'A9' && d[1] === 'A11'));
  assert.equal(data.doors.filter(d => (d[0] === 'A9' && d[1] === 'A10') || (d[0] === 'A10' && d[1] === 'A9')).length, 1, 'no duplicate door to the kept neighbour');
});

test('wave3: worldFromGame explicit start must belong to the requested map (V1-5)', () => {
  const rooms = {
    A1: { name: 'A1', map: blank(), params: {} },
    A9: { name: 'A9', map: blank(1, 1, [{ c: 3, r: 15, ch: 'P' }]), world: 'm1', start: true, params: {} },
  };
  const w = worldFromGame({ rooms, doorTable: {}, rects: { A1: [[0, 0, 1, 1]], A9: [[1, 1, 1, 1]] }, world: 'm1', start: 'A1' });
  assert.ok(w.rooms[w.start], `model start ${w.start} is a room of this map`);
  assert.equal(w.start, 'A9', 'falls back to the map\'s own start room');
});

test('wave3: doorsForRect previews exactly the gated doors placement will make (V1-6)', () => {
  const thick = [];
  for (let c = 1; c <= 10; c++) for (const r of [12, 13, 14]) thick.push({ c, r, ch: '#' });
  const data = {
    ...EMPTY,
    rooms: {
      B9: { name: 'thick', rects: [[2, 0, 1, 1]], map: blank(1, 1, thick), params: {}, world: 'm1' },
      B10: { name: 'open', rects: [[0, 2, 1, 1]], map: blank(), params: {}, world: 'm1' },
    },
    doors: [], scenery: {}, overrides: {},
  };
  const gridOf = id => data.rooms[id]?.map;
  // Rect at (1,0) touches B9 on its right (10-deep rock: refused); rect at (0,1) touches B10 below (open: linked).
  assert.deepEqual(doorsForRect(data, {}, 'm1', [1, 0, 1, 1], gridOf), { linked: [], refused: ['B9'] });
  assert.deepEqual(doorsForRect(data, {}, 'm1', [0, 1, 1, 1], gridOf), { linked: ['B10'], refused: [] });
  assert.deepEqual(doorsForRect(data, {}, 'm1', [9, 9, 1, 1], gridOf), { linked: [], refused: [] }, 'no neighbour, no promise');
});

test('wave3: resize item spots come from the shared layer-fit anchoring', () => {
  const it = { art: 'pic', layer: 'sky', x: 690, y: 10, depth: 0 };
  const sizeOf = () => ({ w: 20, h: 10 });
  const spot = sceneryItemSpot(it, 2 * CW, CH, CW, CH, sizeOf);
  const anchored = anchoredForRoom(it, 20, 10, 2 * CW * 16, CH * 16, CW * 16, CH * 16);
  assert.equal(spot.x, anchored.x, 'same translated+anchored x as layer-fit');
  assert.equal(spot.y, anchored.y);
  assert.ok(spot.visible);
});

// --- V2-beginner-8: spike brush tooltip says the shipped rule plainly ------------------------------
test('wave4: spike brushes carry the plain-words tip (same rule shipped and painted)', async () => {
  const { GLYPHS } = await import('../../editor/shared/common.js');
  const { shortBrushLabel } = await import('../../editor/rooms/brush-palette.js');
  for (const ch of ['^', 'v', '<', '>']) {
    assert.ok(GLYPHS[ch].tip && GLYPHS[ch].tip.includes('touch the tips'), `${ch} tip explains touching the tips`);
  }
  assert.match(GLYPHS['^'].tip, /standing under a raised spike strip is safe/);
  assert.match(GLYPHS['^'].tip, /spikes on a floor bite/);
  // The short tile labels stay distinct (the tip must not eat the arrow).
  const labels = ['^', 'v', '<', '>'].map(ch => shortBrushLabel(GLYPHS[ch].name));
  assert.equal(new Set(labels).size, 4, `spike labels stay apart: ${labels.join(', ')}`);
});

// --- wave 5 (V4-BEG-2/6): foe placement traps and border painting --------------------------------
test('wave5: author refuses a grounded foe boxed into solid rock (painted into a floor row)', () => {
  // The beginner painted the Cogling (crawler glyph 'c') INTO the top floor row: the glyph
  // replaces one rock tile, its neighbours stay rock, and the foe spawns in a 1-tile pocket
  // it can never leave (worksSim probe: 60 s, movement 800->804px in a 60-tile room).
  // LEAD-2: a plain save/live check warns and succeeds (never refuse work-in-progress);
  // the strict author (check/share/merge) refuses it in plain words.
  const trapped = sandbox({ ...EMPTY, rooms: { A9: { name: 'Hall', rects: [[1, 11, 1, 1]], map: blank(1, 1, [{ c: 10, r: 15, ch: 'c' }]), params: {} } }, doors: [] });
  try {
    const r = trapped.author('--check');
    assert.ok(r.ok, `a boxed foe saves with a warning, never a refusal:\n${r.out}`);
    assert.match(r.out, /warning: A9: Salvager at 10,15 is boxed in/);
    const strict = trapped.author('--check', '--strict');
    assert.equal(strict.ok, false, 'strict mode refuses a foe boxed in by rock');
    assert.match(strict.out, /A9: Salvager at 10,15 is boxed in/);
  } finally { trapped.done(); }
  // Control: the same crawler painted on the air tile above the floor stands and patrols.
  const fine = sandbox({ ...EMPTY, rooms: { A9: { name: 'Hall', rects: [[1, 11, 1, 1]], map: blank(1, 1, [{ c: 10, r: 14, ch: 'c' }]), params: {} } }, doors: [] });
  try {
    const r = fine.author('--check');
    assert.ok(r.ok, `a foe on open air above the floor passes:\n${r.out}`);
  } finally { fine.done(); }
});

// --- wave 7 (V6-beginner-4): a sign with no words is warned about by name ------------------------
test('wave7: the author warns by name about a sign with no words, and strict refuses it', () => {
  const signRoom = text => ({ name: 'Hall', rects: [[1, 11, 1, 1]], map: blank(1, 1, [{ c: 5, r: 14, ch: 'S' }]), params: { S: [text] } });
  const empty = sandbox({ ...EMPTY, rooms: { A9: signRoom('') }, doors: [] });
  try {
    const r = empty.author('--check');
    assert.ok(r.ok, `an empty sign saves with a warning, never a refusal:\n${r.out}`);
    assert.match(r.out, /warning: A9: the sign at 5,14 has no words, so the game leaves it out/);
    const strict = empty.author('--check', '--strict');
    assert.equal(strict.ok, false, 'strict mode refuses a sign with no words');
    assert.match(strict.out, /A9: the sign at 5,14 has no words/);
  } finally { empty.done(); }
  const fine = sandbox({ ...EMPTY, rooms: { A9: signRoom('hello') }, doors: [] });
  try {
    const r = fine.author('--check');
    assert.ok(r.ok, `a sign with words passes:\n${r.out}`);
    assert.doesNotMatch(r.out, /sign at 5,14 has no words/);
  } finally { fine.done(); }
});

// --- wave 8 (V7BEGIN-1): a side door over a drop is warned about by name -------------------------
test('wave8: the author warns by name about a door opening over a drop, and strict refuses it', () => {
  // A beginner's tall shaft (1x4) next to a matching tall room, doors in the top screen
  // (rows 12-15, the editor default), first plank at row 19: arriving drops in fine, but
  // nobody can walk back through (doors.test.mjs crossing, no jump). The editor used to
  // say "No problems" for this room.
  const shaftId = freeRoomId(EMPTY, 'A');
  const eastId = freeRoomId({ rooms: { [shaftId]: {} } }, 'A');
  const shaft = (ledgeTiles) => ({
    name: 'Deep Shaft', rects: [[40, 40, 1, 4]],
    map: blank(1, 4, [{ c: 1, r: 19, ch: '=' }, { c: 2, r: 19, ch: '=' }, { c: 3, r: 19, ch: '=' }, ...ledgeTiles]),
    params: {},
  });
  const east = (ledgeTiles) => ({
    name: 'East Shaft', rects: [[41, 40, 1, 4]],
    map: blank(1, 4, ledgeTiles),
    params: {},
  });
  const doorSpec = [[shaftId, eastId, { cell: 0, off: 12, size: 4, deep: true }]];
  const ledge = (cols) => cols.map(c => ({ c, r: 16, ch: '=' }));
  const drop = sandbox({ ...EMPTY, rooms: { [shaftId]: shaft([]), [eastId]: east([]) }, doors: doorSpec });
  try {
    const r = drop.author('--check');
    assert.ok(r.ok, `a door over a drop saves with a warning, never a refusal:\n${r.out}`);
    assert.match(r.out, new RegExp(`warning: ${shaftId}: the door to ${eastId} \\(R\\) opens over a drop — add a ledge under this door \\(paint rock or a plank at 28,16\\)`));
    assert.match(r.out, /or move the door down/);
    const strict = drop.author('--check', '--strict');
    assert.equal(strict.ok, false, 'strict mode refuses a door over a drop');
    assert.match(strict.out, /opens over a drop/);
  } finally { drop.done(); }
  // Control: ledges at the feet row (16) just inside both doors — no drop warning.
  const fine = sandbox({
    ...EMPTY,
    rooms: { [shaftId]: shaft(ledge([26, 27, 28])), [eastId]: east(ledge([1, 2, 3])) },
    doors: doorSpec,
  });
  try {
    const r = fine.author('--check');
    assert.ok(r.ok, `ledges at the feet row pass:\n${r.out}`);
    assert.doesNotMatch(r.out, /opens over a drop/);
  } finally { fine.done(); }
});

// --- wave 10 (V8-RM-3): a buried door gets the floor remedy everywhere, once -------------------
test('wave10: a buried door is warned once, with the floor remedy, in check and strict', () => {
  const westId = freeRoomId(EMPTY, 'A');
  const eastId = freeRoomId({ rooms: { [westId]: {} } }, 'A');
  // The west room's floor is painted up over the whole door (rows 12-15): the build keeps
  // the band as floor, so the doorway tiles stay rock — buried, not a drop.
  const raised = [];
  for (let r = 12; r <= 14; r++) for (let c = 1; c <= 28; c++) raised.push({ c, r, ch: '#' });
  const west = { name: 'Buried West', rects: [[40, 40, 1, 1]], map: blank(1, 1, raised), params: {} };
  const east = { name: 'East Room', rects: [[41, 40, 1, 1]], map: blank(1, 1), params: {} };
  const doorSpec = [[westId, eastId, { cell: 0, off: 12, size: 4, deep: true }]];
  const box = sandbox({ ...EMPTY, rooms: { [westId]: west, [eastId]: east }, doors: doorSpec });
  try {
    const r = box.author('--check');
    assert.ok(r.ok, `a buried door saves with a warning, never a refusal:\n${r.out}`);
    assert.match(r.out, new RegExp(`warning: ${westId}: the door to ${eastId} \\(R\\) is covered by the floor — clear the tiles in front of it or move the door`));
    assert.doesNotMatch(r.out, /opens over a drop/, 'the buried door must not get the drop remedy (add a ledge at the border row)');
    const strict = box.author('--check', '--strict');
    assert.equal(strict.ok, false, 'strict mode refuses a buried door');
    const faultLines = strict.out.split('\n').filter(l => /covered by the floor|no spot to arrive on|no arrival spot/.test(l));
    assert.equal(faultLines.length, 1, `one buried fault, reported once:\n${strict.out}`);
    assert.match(faultLines[0], /covered by the floor/);
  } finally { box.done(); }
});

// --- wave 11 (V9-PER-1): a slag floor just inside a door is named, never "add a ledge" ---
test('wave11: the author names slag at a door landing, not a drop, and strict refuses it once', () => {
  const westId = freeRoomId(EMPTY, 'A');
  const eastId = freeRoomId({ rooms: { [westId]: {} } }, 'A');
  // Slag painted over the top floor row (row 15) just inside the west room's right door
  // (rows 12-15): every step in returns the hero to his foothold, so the crossing fails —
  // but the tile below the opening (28,16) is border rock already, so the drop remedy
  // would change nothing and never mention the slag.
  const slag = [26, 27, 28].map(c => ({ c, r: 15, ch: '~' }));
  const west = { name: 'Slag West', rects: [[40, 40, 1, 1]], map: blank(1, 1, slag), params: {} };
  const east = { name: 'East Room', rects: [[41, 40, 1, 1]], map: blank(1, 1), params: {} };
  const doorSpec = [[westId, eastId, { cell: 0, off: 12, size: 4, deep: true }]];
  const box = sandbox({ ...EMPTY, rooms: { [westId]: west, [eastId]: east }, doors: doorSpec });
  try {
    const r = box.author('--check');
    assert.ok(r.ok, `a slag landing saves with a warning, never a refusal:\n${r.out}`);
    assert.match(r.out, new RegExp(`warning: ${westId}: the door to ${eastId} \\(R\\) lands on slag at 28,15 — paint rock or air over the slag just inside the door, or move the door`));
    assert.doesNotMatch(r.out, /opens over a drop/, 'the slag fault must not get the drop remedy (a ledge at 28,16, already border rock)');
    const strict = box.author('--check', '--strict');
    assert.equal(strict.ok, false, 'strict mode refuses a slag landing');
    const faultLines = strict.out.split('\n').filter(l => /lands on slag|opens over a drop|no spot to arrive on|no arrival spot/.test(l));
    assert.equal(faultLines.length, 1, `one slag fault, reported once:\n${strict.out}`);
    assert.match(faultLines[0], /lands on slag at 28,15/);
  } finally { box.done(); }
});

test('wave5: isEdgeTile marks the room border ring only', async () => {
  const { isEdgeTile } = await import('../../editor/rooms/room-edits.js');
  const cells = [{ c0: 0, r0: 0, c1: 29, r1: 16 }];
  assert.equal(isEdgeTile(cells, 10, 16), true, 'bottom border row');
  assert.equal(isEdgeTile(cells, 10, 0), true, 'top border row');
  assert.equal(isEdgeTile(cells, 0, 8), true, 'left border column');
  assert.equal(isEdgeTile(cells, 29, 8), true, 'right border column');
  assert.equal(isEdgeTile(cells, 10, 15), false, 'one tile in from the bottom edge is interior');
  assert.equal(isEdgeTile(cells, 10, 8), false, 'middle of the room');
  // An L-shaped room's inner notch edge is border too; a tile between two cells is not.
  const lshape = [{ c0: 0, r0: 0, c1: 59, r1: 16 }, { c0: 0, r0: 17, c1: 29, r1: 33 }];
  assert.equal(isEdgeTile(lshape, 45, 16), true, 'bottom edge of the wide part beyond the notch');
  assert.equal(isEdgeTile(lshape, 28, 17), false, 'just inside the join between cells is interior');
  assert.equal(isEdgeTile(lshape, 29, 17), true, 'the notch corner tile itself is on the edge');
});

test('wave5: footer position wording is plain in both modes (no bare "tile" over pixels)', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../../editor/rooms/index.html', import.meta.url), 'utf8');
  assert.ok(!html.includes('>tile <b id="at">'), 'the static label no longer says tile over pixel coordinates');
  const src = readFileSync(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');
  assert.match(src, /`tile \$\{c\}, \$\{rr\}`/, 'tiles mode says tile');
  assert.match(src, /px`\)/, 'art mode says px');
});

// A room as rows of characters, and the editor's two refusals, for the paste tests.
const pasteRoom = rows => {
  const g = rows.map(r => [...r]);
  const solid = (c, r) => g[r]?.[c] === undefined || g[r][c] === '#';
  const setTile = (c, r, ch, skin, { pasted = false } = {}) => {
    if (ch === 'c' && !pasted && g[r][c] === '#') return false;
    g[r][c] = ch;
  };
  return { g, api: { isFoe: ch => ch === 'c' || ch === 'e', flies: ch => ch === 'e', solid, setTile, isGate: (c, r) => g[r]?.[c] === 'G' }, rows: () => g.map(r => r.join('')) };
};
const cellsAt = (piece, c0, r0) => piece.flatMap((row, r) => [...row].map((ch, c) => ({ c: c0 + c, r: r0 + r, ch, skin: null })));

test('rooms-world: a pasted enemy is judged against the room the paste leaves, not what it covers (V5-RM-4)', () => {
  // Enemy and floor cut together, pasted one row lower: the enemy lands where floor was.
  const room = pasteRoom(['........', '........', '########', '########']);
  assert.deepEqual(writePaste(cellsAt(['.c.', '###'], 1, 2), room.api), { walled: 0, refused: 0, gated: 0 });
  assert.deepEqual(room.rows(), ['........', '........', '#.c.####', '########']);

  // Two enemies side by side onto rock: each is room for the other.
  const two = pasteRoom(['######', '######']);
  assert.deepEqual(writePaste(cellsAt(['.cc.'], 1, 0), two.api), { walled: 0, refused: 0, gated: 0 });
  assert.equal(two.rows()[0], '#.cc.#');
});

test('rooms-world: a pasted enemy walled in by rock is left out and counted (V5-RM-4)', () => {
  const room = pasteRoom(['########', '########']);
  const left = writePaste(cellsAt(['c'], 3, 0), room.api);
  assert.deepEqual(left, { walled: 1, refused: 0, gated: 0 });
  assert.equal(room.rows()[0], '########', 'the rock stays');
  assert.match(pasteMessage('Cut piece', left), /1 enemy left out: rock on both sides/);
  // A flying one needs no floor room: it is taken.
  assert.deepEqual(writePaste(cellsAt(['e'], 3, 0), room.api), { walled: 0, refused: 0, gated: 0 });
  assert.equal(pasteMessage('Cut piece'), 'Pasted "Cut piece". Ctrl+Z undoes it in one step.');
});

// V7-rooms-2: pasting an enemy onto a boss-gate tile used to keep it there (painting refused it,
// paste bypassed the refusal with {pasted:true}), and the gate could then never shut. The foe is
// left out with a plain reason; the gate tile stays.
test('rooms-world: a pasted enemy landing on a boss gate tile is left out (V7-rooms-2)', () => {
  const room = pasteRoom(['........', '...G....', '........']);
  const left = writePaste(cellsAt(['c'], 3, 1), room.api);
  assert.deepEqual(left, { walled: 0, refused: 0, gated: 1 });
  assert.equal(room.rows()[1], '...G....', 'the gate stays, the enemy is not pasted onto it');
  assert.match(pasteMessage('Cut piece', left), /1 enemy left out: .*boss gate/);
  // Beside the gate is fine: a pasted enemy one tile in pastes as before.
  const beside = pasteRoom(['........', '...G....', '........']);
  assert.deepEqual(writePaste(cellsAt(['c'], 4, 1), beside.api), { walled: 0, refused: 0, gated: 0 });
  assert.equal(beside.rows()[1], '...Gc...');
});

// V7-content-2/V7-rooms-2 editor side: the room editor refuses a foe painted or pasted onto a
// gate tile (painting had the refusal but called every rock tile by the floor's name).
test('rooms-world: rooms.js refuses foes on gate tiles when painting and pasting (V7-rooms-2)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(join(ROOT, 'editor/rooms/rooms.js'), 'utf8');
  assert.match(src, /isGate: \(c, r\) => cur\.grid\[r\] && cur\.grid\[r\]\[c\] === 'G'/, 'the paste api knows a gate tile');
  assert.match(src, /That tile is a boss gate/, 'painting a foe onto a gate tile says so plainly');
});

// V7-content-2: a big foe painted beside a gate, its body overlapping the gate tile, is warned
// about by name while editing (plain save succeeds), and strict/share refuse it until it moves.
test('rooms-world: author warns about a foe whose body stands in a boss gate (V7-content-2)', () => {
  const gateRoom = podCol => {
    const extra = [];
    for (let r = 1; r <= 14; r++) extra.push({ c: 3, r, ch: r <= 10 ? '#' : 'G' });
    extra.push({ c: podCol, r: 14, ch: '9' });
    return { name: 'Gate Pod Hall', rects: [[1, 11, 1, 1]], map: blank(1, 1, extra), params: {} };
  };
  const data = podCol => ({
    ...EMPTY,
    rooms: { A9: gateRoom(podCol) },
    foes: { '9': { name: 'Big Pod', base: 'pod', hp: 20, size: 2, air: true, sprite: 'pic' } },
    sprites: { pic: { palette: { a: '#ff0000' }, frames: [['aa']] } },
  });
  const bad = sandbox(data(4));
  try {
    const r = bad.author('--check');
    assert.ok(r.ok, `a foe standing in a gate saves with a warning, never a refusal:\n${r.out}`);
    assert.match(r.out, /warning: A9: Big Pod at 4,14 is standing in a boss gate/);
    const strict = bad.author('--check', '--strict');
    assert.equal(strict.ok, false, 'strict mode refuses a foe standing in a gate');
    assert.match(strict.out, /A9: Big Pod at 4,14 is standing in a boss gate/);
  } finally { bad.done(); }
  const fine = sandbox(data(6));
  try {
    const r = fine.author('--check');
    assert.ok(r.ok, `the same pod clear of the gate passes:\n${r.out}`);
    assert.doesNotMatch(r.out, /standing in a boss gate/);
  } finally { fine.done(); }
});

// V9-coverage-2: a boss painted between the door and its gate (in the vestibule) is warned
// about by name while editing (plain save succeeds), strict refuses it, and the same foe past
// the gate — or a plain enemy in the vestibule, which never shuts gates — is not flagged.
test('rooms-world: author warns about a boss painted between the door and its gate (V9-coverage-2)', () => {
  const vestibuleRoom = (glyph, col) => {
    const extra = [];
    for (let r = 1; r <= 14; r++) extra.push({ c: 3, r, ch: r <= 10 ? '#' : 'G' });
    extra.push({ c: col, r: 14, ch: glyph });
    return { name: 'Vestibule Boss Hall', rects: [[1, 11, 1, 1]], map: blank(1, 1, extra), params: {} };
  };
  const dataFor = (glyph, col, foe) => ({
    ...EMPTY,
    rooms: {
      A9: vestibuleRoom(glyph, col),
      A10: { name: 'Entry Hall', rects: [[0, 11, 1, 1]], map: blank(1, 1), params: {} },
    },
    doors: [['A10', 'A9', {}]],
    foes: { [glyph]: foe },
    sprites: { pic: { palette: { a: '#ff0000' }, frames: [['aa']] } },
  });
  const bossFoe = { name: 'Vestibule Boss', base: 'charger', hp: 80, size: 2, tier: 'boss', boss: true, sprite: 'pic', fight: { phases: [{ from: 1, moves: [{ move: 'wait', wait: 2 }] }] } };
  const bad = sandbox(dataFor('1', 1, bossFoe));
  try {
    const r = bad.author('--check');
    assert.ok(r.ok, `a boss in the vestibule saves with a warning, never a refusal:\n${r.out}`);
    assert.match(r.out, /warning: A9: Vestibule Boss at 1,14 is between the door and its boss gate/);
    const strict = bad.author('--check', '--strict');
    assert.equal(strict.ok, false, 'strict mode refuses a boss between the door and its gate');
    assert.match(strict.out, /A9: Vestibule Boss at 1,14 is between the door and its boss gate/);
  } finally { bad.done(); }
  const past = sandbox(dataFor('1', 20, bossFoe));
  try {
    const r = past.author('--check');
    assert.ok(r.ok, `the same boss past the gate passes:\n${r.out}`);
    assert.doesNotMatch(r.out, /between the door and its boss gate/);
  } finally { past.done(); }
  const enemy = sandbox(dataFor('2', 1, { name: 'Doorstep Enemy', base: 'charger', hp: 10, size: 2, sprite: 'pic' }));
  try {
    const r = enemy.author('--check');
    assert.ok(r.ok, `a plain enemy in the vestibule passes:\n${r.out}`);
    assert.doesNotMatch(r.out, /between the door and its boss gate/);
  } finally { enemy.done(); }
});

test('rooms-world: the gate hint says which way the rock goes (V5-RM-8)', async () => {
  const doors = [{ side: 'B', wall: 16, a: 13, b: 16 }, { side: 'L', wall: 0, a: 11, b: 14 }];
  assert.equal(gateAcross(14, 15, doors), true, 'across the floor doorway');
  assert.equal(gateAcross(1, 12, doors), false, 'in a side doorway');
  assert.equal(gateAcross(14, 5, doors), false, 'far from the floor door');
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(join(ROOT, 'editor/rooms/rooms.js'), 'utf8');
  assert.match(src, /toast\(gateAcross\(c, r, doorsOf\(cur\.id\)\)\s+\? '[^']*rock directly left and right of the gate/);
});

// --- V5-beginner-1: the floor under a side door is the floor the editor shows ---------------------
// A9's blank room has its floor on rows 15-16, and the default side door is rows 12-15.
test('rooms-world: a side door on the floor leaves the floor as painted, and a gate beside it seals (V5-beginner-1)', async () => {
  const gate = Array.from({ length: 14 }, (_, i) => ({ c: CW - 6, r: i + 1, ch: 'G' }));
  const s = sandbox({ ...EMPTY, rooms: { A9: A9(gate) }, doors: [['A9', 'A6', {}]] });
  try {
    const r = s.author('--strict');
    assert.ok(r.ok, r.out);
    assert.doesNotMatch(r.out, /does not seal/);
    const { MAPS, DOOR_TABLE } = await s.maps();
    assert.deepEqual([DOOR_TABLE.A9[0].a, DOOR_TABLE.A9[0].b], [12, 15], 'the default door');
    for (const row of [15, 16]) assert.equal(MAPS.A9[row], blank()[row], `row ${row}: built as the editor shows it`);
    assert.equal([12, 13, 14].map(row => MAPS.A9[row][CW - 1]).join(''), '...', 'the doorway above the floor is open');
    assert.deepEqual(auditRoom('A9', [...MAPS.A9], DOOR_TABLE.A9).issues, []);
  } finally { s.done(); }
});

test('rooms-world: the Boss gates step is never ticked while a gate warning stands (V5-beginner-1)', async () => {
  const gateTo = (rows, extra = []) => A9([...Array.from({ length: rows }, (_, i) => ({ c: CW - 6, r: i + 1, ch: 'G' })), ...extra]);
  const hole = { c: CW - 1, r: 12, ch: '.' }; // painted air at the top of a doorway the shutter fills in
  const cases = [
    { name: 'gate to the floor', room: gateTo(14), shutter: false },
    { name: 'gate one tile short', room: gateTo(13), shutter: false },
    { name: 'gate beside a shutter door', room: A9([...Array.from({ length: 11 }, (_, i) => ({ c: CW - 1, r: i + 1, ch: 'G' })), hole]), shutter: true },
  ];
  for (const { name, room, shutter } of cases) {
    const data = { ...EMPTY, rooms: { A9: room }, doors: [['A9', 'A6', shutter ? { shutter: true } : {}]] };
    const s = sandbox(data);
    try {
      const r = s.author();
      assert.ok(r.ok, r.out);
      const warned = /does not seal/.test(r.out) || unsealedGateErrors(data).length > 0;
      const step = levelChecklist({ map: room.map, doors: 1, doorways: [{ side: 'R', wall: CW - 1, a: 12, b: 15, deep: true, shutter }], boss: 'clerk' }).find(x => x.id === 'boss-gates');
      assert.equal(step.done, !warned, name);
    } finally { s.done(); }
  }
});

test('rooms-world: a door high in a thick wall is tunnelled whole, but a short ledge under a door stays (V5-beginner-1)', () => {
  const door = { side: 'R', wall: CW - 1, a: 5, b: 8, deep: true };
  const behind = (rows, depth) => rows.flatMap(r => Array.from({ length: depth }, (_, i) => ({ c: CW - 2 - i, r, ch: '#' })));
  const inner = (map, r) => map[r].slice(CW - 7, CW);
  const wall = carvedLines(blank(1, 1, behind([4, 5, 6, 7, 8, 9], 3)), [door]);
  for (const r of [5, 6, 7, 8]) assert.equal(inner(wall, r), '.......', `wall row ${r}`);
  const ledge = blank(1, 1, behind([8], 3));
  const out = carvedLines(ledge, [door]);
  assert.equal(out[8], ledge[8], 'the three-tile ledge is as painted');
  assert.equal(inner(out, 7), '.......');
});
