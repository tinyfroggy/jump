// Campaign 7 editor findings E7-1..E7-6 (editor-qa7): merge self-doors, drawing rename
// blocks, deeply nested shared files, whole-room take-theirs, Home wording, Replace import.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeWork } from '../../editor/shared/merge.js';
import * as L from '../../editor/art/art-logic.js';
import { parseShareFile, validateShareData, stripPersonal } from '../../editor/shared/share.js';
import { RECTS } from '../../js/works/world/layout.js';

const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const empty = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });
const srcOf = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const borderedMap = ch => {
  const rows = Array.from({ length: 17 }, () => '.'.repeat(30).split(''));
  for (let c = 0; c < 30; c++) { rows[0][c] = '#'; rows[16][c] = '#'; }
  for (let r = 0; r < 17; r++) { rows[r][0] = '#'; rows[r][29] = '#'; }
  if (ch) rows[5][5] = ch;
  return rows.map(r => r.join(''));
};

// --- E7-1: a door whose ends collapse onto one room in a merge is dropped, with a note -----
test('E7-1: merging never creates a self-door', () => {
  const map30 = Array(17).fill('#'.repeat(30));
  // Fictional ids no copy holds: RECTS carries a copy's own rooms, so a hard-coded A9/B9
  // could be real rooms here whose rects would (correctly) fail the shared-wall check.
  const freeIds = ['A', 'B', 'C'].flatMap(L => Array.from({ length: 91 }, (_, i) => `${L}${i + 9}`)).filter(id => !RECTS[id]);
  const [mineId, theirsId] = freeIds;
  assert.ok(mineId && theirsId, 'two free room ids exist for the fictional rooms');
  const mine = empty();
  mine.rooms = { [mineId]: { name: 'Mine', rects: [[20, 20, 1, 1]], map: map30 } };
  const theirs = { ...empty(),
    rooms: { [theirsId]: { name: 'TheirsSamePlace', rects: [[20, 20, 1, 1]], map: map30 } },
    doors: [[theirsId, mineId, {}]] };
  // Their file is valid on its own (the recipient's room is known, theirs sits on its place).
  assert.deepEqual(validateShareData(theirs, { shippedRooms: ['A1', 'A2', 'A3'], knownRooms: ['A1', 'A2', 'A3', mineId] }), []);
  const m = mergeWork(mine, theirs, { shipped: ['A1', 'A2', 'A3'] });
  assert.ok(!m.data.doors.some(([a, b]) => a === b), `no self-door in merged data: ${JSON.stringify(m.data.doors)}`);
  assert.deepEqual(validateShareData(m.data, { shippedRooms: ['A1', 'A2', 'A3'], knownRooms: ['A1', 'A2', 'A3', mineId] })
    .filter(e => /door/i.test(e)), [], 'merged data passes the door checks');
  assert.match(m.notes.join('\n'), /door/i, 'the dropped door is named in the notes');
});

// --- E7-2: renaming a drawing must not rewrite or overwrite a same-named block -------------
test('E7-2: a block that only shares the drawing name keeps its art and its name', () => {
  const data = { sprites: { tree: art('#111111'), pine: art('#222222') }, foes: {},
    blocks: { tree: { art: 'pine', base: '~' } }, reskins: {},
    scenery: { A9: { items: [{ art: 'tree', layer: 'back', x: 0, y: 0 }], tiles: { '1,1': 'tree' } } } };
  L.applyDrawingRename(data, 'tree', 'oak');
  assert.deepEqual(data.blocks.tree, { art: 'pine', base: '~' }, 'the block keeps its own art and name');
  assert.ok(!Object.hasOwn(data.blocks, 'oak'), 'no block is invented at the drawing new name');
  assert.equal(data.scenery.A9.items[0].art, 'oak', 'scenery pictures using the drawing follow');
  assert.equal(data.scenery.A9.tiles['1,1'], 'tree', 'scenery tiles naming the kept block stay');
});

test('E7-2: renaming onto an existing block name never overwrites that block', () => {
  const data = { sprites: { tree: art('#111111'), pine: art('#222222') }, foes: {},
    blocks: { tree: { art: 'tree', base: '#' }, branch: { art: 'pine', base: '~' } }, reskins: {}, scenery: {} };
  L.applyDrawingRename(data, 'tree', 'branch');
  assert.deepEqual(data.blocks.branch, { art: 'pine', base: '~' }, 'the existing branch block survives');
  assert.equal(data.blocks.tree?.art, 'branch', 'the renamed drawing block keeps its own place under its old name');
  assert.equal(data.blocks.tree?.base, '#');
});

test('E7-2: a same-name block that uses the drawing still follows the rename (E4-9)', () => {
  const data = { sprites: { tree: art('#111111') }, foes: {},
    blocks: { tree: { art: 'tree', base: '#' }, stone: { art: 'tree', base: '~' } }, reskins: {},
    scenery: { A9: { items: [], tiles: { '1,1': 'tree', '2,2': 'stone' } } } };
  L.applyDrawingRename(data, 'tree', 'oak');
  assert.deepEqual(data.blocks.oak, { art: 'oak', base: '#' }, 'same-name block renamed');
  assert.ok(!Object.hasOwn(data.blocks, 'tree'));
  assert.equal(data.blocks.stone.art, 'oak', 'other blocks using the drawing follow');
  assert.equal(data.scenery.A9.tiles['1,1'], 'oak', 'tiles naming the moved block follow');
});

// --- E7-3: a deeply nested shared file is refused, never thrown ---------------------------
test('E7-3: parseShareFile refuses deeply nested JSON instead of throwing', () => {
  let deep = { x: 1 };
  for (let i = 0; i < 12000; i++) deep = { a: deep };
  const payload = JSON.stringify({ version: 1, sprites: { tree: { palette: { '.': null, a: '#111111' }, frames: [['aa']], deep } } });
  let r;
  assert.doesNotThrow(() => { r = parseShareFile(payload); }, 'parseShareFile honours its never-throws contract');
  assert.equal(r.ok, false);
  assert.match(r.errors.join('\n'), /nested|deep|too/i);
  const data = { version: 1, sprites: { tree: { palette: { '.': null, a: '#111111' }, frames: [['aa']], deep } } };
  assert.match(validateShareData(data).join('\n'), /nested|deep|too/i, 'the validator names the depth problem');
  let stripped;
  assert.doesNotThrow(() => { stripped = stripPersonal(data); });
  assert.equal(typeof stripped, 'object', 'stripPersonal survives deep input');
  // An ordinary file still opens.
  const good = parseShareFile(JSON.stringify({ version: 1, sprites: { tree: art('#111111') } }));
  assert.equal(good.ok, true, `ordinary file still opens: ${good.errors}`);
});

// --- E7-4: taking their whole room drops your parts they do not have -----------------------
test('E7-4: take-theirs takes the whole room, not a mix of parts', () => {
  const mine = empty();
  mine.overrides = { A1: { map: ['mine-map'] } };
  mine.scenery = { A1: { items: [], tiles: {}, hideWall: true } };
  const theirs = { overrides: { A1: { map: ['their-map'] } } };
  const take = mergeWork(mine, theirs, { shipped: ['A1'], takeTheirs: true });
  assert.deepEqual(take.conflicts, ['A1']);
  assert.deepEqual(take.data.overrides.A1.map, ['their-map']);
  assert.equal(take.data.scenery.A1, undefined, "your art layers do not stay on their room");

  // Converse: their scenery only, your override goes.
  const mine2 = empty();
  mine2.overrides = { A1: { map: ['mine-map'] } };
  mine2.scenery = { A1: { items: [], tiles: {}, hideSky: true } };
  const theirs2 = { scenery: { A1: { items: [], tiles: {}, hideWall: true } } };
  const take2 = mergeWork(mine2, theirs2, { shipped: ['A1'], takeTheirs: true });
  assert.deepEqual(take2.conflicts, ['A1']);
  assert.equal(take2.data.scenery.A1.hideWall, true);
  assert.equal(take2.data.overrides.A1, undefined, "your tiles do not stay under their art layers");

  // Keeping yours keeps the whole room yours, including parts theirs lacks.
  const keep = mergeWork(mine, theirs, { shipped: ['A1'] });
  assert.deepEqual(keep.data.overrides.A1.map, ['mine-map']);
  assert.equal(keep.data.scenery.A1.hideWall, true);
});

// --- E7-5: Home says whose version was kept only when yours was kept -----------------------
test('E7-5: Home success message matches the version the user chose', () => {
  const src = srcOf('editor/home/home.js');
  assert.doesNotMatch(src, /conflicts\.length\) notes\.push\(`Rooms you both changed[^`]*kept yours\./,
    'Home no longer claims yours was kept unconditionally');
  assert.match(src, /tookTheirs|tookShared|usedTheirs/, 'Home remembers the choice');
  assert.match(src, /shared file's version/, 'the shared-version wording exists');
});

// --- E7-6: Replace refuses (at preview) rooms that need the file's own drawings/foes ------
test('E7-6: room replacement checks references against your own drawings and enemies', async () => {
  const { roomReplacementErrors } = await import('../../editor/shared/share.js');
  assert.equal(typeof roomReplacementErrors, 'function', 'share.js exports the replacement check');
  const file = { ...empty(),
    rooms: { A9: { name: 'Friend room', rects: [[60, 60, 1, 1]], map: borderedMap('1') } },
    foes: { 1: { name: 'FriendFoe', base: 'crawler', hp: 3, sprite: 'frienddraw' } },
    sprites: { frienddraw: art('#abcdef') },
    scenery: { A9: { items: [{ art: 'frienddraw', layer: 'back', x: 1, y: 1 }], tiles: {} } } };
  const shipped = ['A1', 'A2', 'A3'];
  // The file is fine as a whole-file import...
  assert.deepEqual(validateShareData(file, { shippedRooms: shipped, knownRooms: shipped }), []);
  // ...but Replace does not import its drawings/enemies, so it must be refused up front
  // when you do not already have them.
  const noRefs = roomReplacementErrors(empty(), structuredClone(file), { shippedRooms: shipped });
  assert.match(noRefs.join('\n'), /frienddraw/, `missing drawing named: ${noRefs}`);
  // With a different enemy 1 of your own, the tile would silently spawn yours: also refused.
  const mine = { ...empty(),
    foes: { 1: { name: 'MineFoe', base: 'crawler', hp: 3, sprite: 'frienddraw' } },
    sprites: { frienddraw: art('#abcdef') } };
  const wrongFoe = roomReplacementErrors(mine, structuredClone(file), { shippedRooms: shipped });
  assert.match(wrongFoe.join('\n'), /enemy 1|FriendFoe/i, `substituting foe named: ${wrongFoe}`);
  // Once your enemy 1 and drawing match the file's, Replace is fine.
  const imported = { ...empty(),
    foes: { 1: { name: 'FriendFoe', base: 'crawler', hp: 3, sprite: 'frienddraw' } },
    sprites: { frienddraw: art('#abcdef') } };
  assert.deepEqual(roomReplacementErrors(imported, structuredClone(file), { shippedRooms: shipped }), []);
  // A room using only your own enemy (the file defines none) replaces cleanly.
  const ownFoeFile = { ...empty(), rooms: { A9: { name: 'R', rects: [[60, 60, 1, 1]], map: borderedMap('1') } } };
  assert.deepEqual(roomReplacementErrors(imported, ownFoeFile, { shippedRooms: shipped }), []);
  // The Room editor uses the check before it lets Replace swap anything.
  const rooms = srcOf('editor/rooms/rooms.js');
  assert.match(rooms, /roomReplacementErrors/, 'rooms.js checks the replacement');
});
