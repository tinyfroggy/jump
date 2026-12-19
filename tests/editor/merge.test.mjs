// Adding a friend's editor work to yours (editor/shared/merge.js): nothing of yours is lost, clashing names
// are renamed on their side and every reference follows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeWork } from '../../editor/shared/merge.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const art = c => ({ palette: { '.': null, a: c }, frames: [['aa', 'aa']], fps: 6 });
const base = () => ({
  version: 1,
  rooms: { A9: { name: 'Mine', rects: [[7, 10, 1, 1]], map: ['#1#'] } },
  overrides: { A1: { map: ['mine'] } },
  doors: [['A9', 'A7', {}]],
  foes: { 1: { name: 'Bob', base: 'crawler', hp: 3, sprite: 'tree' } },
  sprites: { tree: art('#111111') },
  scenery: { A9: { items: [{ art: 'tree', layer: 'back', x: 0, y: 0 }], tiles: {} } },
  blocks: {}, reskins: {},
});

test('new things of theirs are added, identical ones are not doubled', () => {
  const theirs = { sprites: { tree: art('#111111'), rock: art('#222222') }, foes: { 2: { name: 'Ann', base: 'sentry', hp: 2, sprite: 'rock' } }, doors: [['A9', 'A7', {}]] };
  const { data, notes, conflicts } = mergeWork(base(), theirs, { shipped: ['A1', 'A7'] });
  assert.deepEqual(Object.keys(data.sprites).sort(), ['rock', 'tree']);
  assert.equal(data.foes[2].name, 'Ann');
  assert.equal(data.foes[1].name, 'Bob');
  assert.equal(data.doors.length, 1);
  assert.deepEqual(notes, []);
  assert.deepEqual(conflicts, []);
});

test('a drawing name used for different art is renamed on their side, with every reference', () => {
  const theirs = {
    sprites: { tree: art('#ff0000') },
    foes: { 2: { name: 'Ann', base: 'sentry', hp: 2, sprite: 'tree' } },
    blocks: { tree: { art: 'tree', base: '#' } },
    reskins: { wk_eye: 'tree' },
    scenery: { A2: { items: [{ art: 'tree', layer: 'front', x: 1, y: 1 }], tiles: { '3,4': 'tree' } } },
  };
  const { data } = mergeWork(base(), theirs, { shipped: ['A1', 'A2', 'A7'] });
  assert.equal(data.sprites.tree.palette.a, '#111111');
  assert.equal(data.sprites.tree_2.palette.a, '#ff0000');
  assert.equal(data.foes[2].sprite, 'tree_2');
  assert.deepEqual(data.blocks.tree_2, { art: 'tree_2', base: '#' });
  assert.equal(data.reskins.wk_eye, 'tree_2');
  assert.equal(data.scenery.A2.items[0].art, 'tree_2');
  assert.equal(data.scenery.A2.tiles['3,4'], 'tree_2');
  assert.equal(data.scenery.A9.items[0].art, 'tree');
});

test('an enemy digit used for a different enemy moves to a free digit, in their maps too', () => {
  const theirs = { foes: { 1: { name: 'Cat', base: 'pod', hp: 4, sprite: 'tree' } }, rooms: { B9: { name: 'Theirs', rects: [[20, 20, 1, 1]], map: ['1.1'] } } };
  const { data } = mergeWork(base(), theirs, { shipped: [] });
  assert.equal(data.foes[1].name, 'Bob');
  assert.equal(data.foes[2].name, 'Cat');
  assert.deepEqual(data.rooms.B9.map, ['2.2']);
  assert.deepEqual(data.rooms.A9.map, ['#1#']);
});

test('their new room with your room id somewhere else becomes the next free id; doors and art follow', () => {
  const theirs = {
    rooms: { A9: { name: 'Theirs', rects: [[30, 2, 1, 1]], map: ['...'] } },
    doors: [['A9', 'A3', {}]],
    scenery: { A9: { items: [{ art: 'tree', layer: 'back', x: 5, y: 5 }], tiles: {} } },
  };
  const { data, notes } = mergeWork(base(), theirs, { shipped: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'] });
  assert.equal(data.rooms.A9.name, 'Mine');
  assert.equal(data.rooms.A10.name, 'Theirs');
  assert.deepEqual(data.doors, [['A9', 'A7', {}], ['A10', 'A3', {}]]);
  assert.equal(data.scenery.A10.items[0].x, 5);
  assert.equal(data.scenery.A9.items[0].x, 0);
  assert.match(notes.join(), /A9.*A10/);
});

test('a room you both changed is a conflict: yours by default, theirs when asked', () => {
  const theirs = { overrides: { A1: { map: ['theirs'] } }, scenery: { A1: { items: [], tiles: {}, hideWall: true } } };
  const keep = mergeWork(base(), theirs, { shipped: ['A1'] });
  assert.deepEqual(keep.conflicts, ['A1']);
  assert.deepEqual(keep.data.overrides.A1.map, ['mine']);
  // ROOMDATA-5: a room is merged part by part. Only the tiles clash (both of you repainted A1),
  // so your tiles stay; you had no art layers in A1, so theirs are added instead of thrown away.
  assert.equal(keep.data.scenery.A1.hideWall, true);
  assert.match(keep.notes.join('\n'), /room A1: you both changed its tiles, so yours is kept; added from theirs: art layers/);
  const art = mergeWork(base(), { scenery: { A2: { items: [], tiles: {}, hideSky: true } } }, { shipped: ['A2'] });
  assert.deepEqual(art.conflicts, []);
  assert.equal(art.data.scenery.A2.hideSky, true);
  const take = mergeWork(base(), theirs, { shipped: ['A1'], takeTheirs: true });
  assert.deepEqual(take.data.overrides.A1.map, ['theirs']);
  assert.equal(take.data.scenery.A1.hideWall, true);
});

test('a clashing 32-character drawing name is renamed within the limit instead of looping', () => {
  const long = 'x'.repeat(32);
  const mine = base(); mine.sprites = { [long]: art('#111111') };
  const { data } = mergeWork(mine, { sprites: { [long]: art('#ff0000') } }, { shipped: [] });
  assert.equal(data.sprites[long].palette.a, '#111111', 'mine kept');
  const renamed = 'x'.repeat(30) + '_2';
  assert.equal(renamed.length, 32);
  assert.equal(data.sprites[renamed].palette.a, '#ff0000', 'theirs renamed with the suffix inside 32 chars');
});

test('a clashing 31-character drawing name skips taken suffixes', () => {
  const name = 'y'.repeat(31), taken = 'y'.repeat(30) + '_2';
  const mine = base(); mine.sprites = { [name]: art('#111111'), [taken]: art('#222222') };
  const { data } = mergeWork(mine, { sprites: { [name]: art('#ff0000') } }, { shipped: [] });
  assert.equal(data.sprites['y'.repeat(30) + '_3'].palette.a, '#ff0000');
});

test('renaming past _9 shrinks the stem so _10 still fits in 32 chars', () => {
  const name = 'z'.repeat(30);
  const mine = base(); mine.sprites = { [name]: art('#111111') };
  // Candidates for i=2..9 are the 30-char stem + suffix (32 chars); _10 needs a shorter stem.
  for (let i = 2; i <= 9; i++) mine.sprites[name + `_${i}`] = art('#222222');
  const { data } = mergeWork(mine, { sprites: { [name]: art('#ff0000') } }, { shipped: [] });
  const renamed = 'z'.repeat(29) + '_10';
  assert.equal(renamed.length, 32);
  assert.equal(data.sprites[renamed].palette.a, '#ff0000');
});

test('merging the same work twice is a no-op the second time (E4)', () => {
  const theirs = {
    sprites: { tree: art('#ff0000') },
    foes: { 1: { name: 'Cat', base: 'pod', hp: 4, sprite: 'tree' } },
    blocks: { tree: { art: 'tree', base: '~' } },
    rooms: { A9: { name: 'Theirs', rects: [[30, 2, 1, 1]], map: ['1.1'] } },
    doors: [['A9', 'A3', {}]],
    scenery: { A9: { items: [{ art: 'tree', layer: 'back', x: 5, y: 5 }], tiles: { '1,1': 'tree' } } },
  };
  const shipped = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'];
  const once = mergeWork(base(), theirs, { shipped });
  // The first merge renames every clashing thing on their side:
  assert.deepEqual(Object.keys(once.data.sprites).sort(), ['tree', 'tree_2']);
  assert.equal(once.data.foes[2].name, 'Cat');
  assert.deepEqual(once.data.blocks.tree_2, { art: 'tree_2', base: '~' });
  assert.equal(once.data.rooms.A10.name, 'Theirs');
  assert.equal(once.data.scenery.A10.tiles['1,1'], 'tree_2');
  // Merging the identical work again recognises all of it under those renamed names:
  const twice = mergeWork(once.data, theirs, { shipped });
  assert.deepEqual(twice.data, once.data, 'second identical merge changes nothing');
  assert.deepEqual(twice.notes, []);
  assert.deepEqual(twice.conflicts, []);
});

test('a renamed drawing landing on an existing block name does not substitute that block (E7)', () => {
  const mine = base();
  mine.sprites = { rock: art('#222222'), tree: art('#111111') };
  mine.blocks = { rock_2: { art: 'tree', base: '#' } };
  const theirs = {
    sprites: { rock: art('#333333') },
    blocks: { rock: { art: 'rock', base: '~' } },
    scenery: { A2: { items: [], tiles: { '1,1': 'rock' } } },
  };
  const { data } = mergeWork(mine, theirs, { shipped: ['A2'] });
  assert.deepEqual(data.blocks.rock_2, { art: 'tree', base: '#' }, "mine's block kept under its own name");
  const tileBlock = data.blocks[data.scenery.A2.tiles['1,1']];
  assert.equal(tileBlock.base, '~', "their room tile still uses their block, not mine's");
  assert.equal(data.sprites[tileBlock.art].palette.a, '#333333', "and their block shows their drawing");
});

test('a block name clash of its own renames their block and their tiles follow (E7)', () => {
  const mine = base();
  mine.sprites.stone = art('#999999');
  mine.blocks = { stone: { art: 'tree', base: '#' } };
  const theirs = {
    sprites: { pine: art('#333333') },
    blocks: { stone: { art: 'pine', base: '~' } },
    scenery: { A2: { items: [], tiles: { '1,1': 'stone' } } },
  };
  const { data } = mergeWork(mine, theirs, { shipped: ['A2'] });
  assert.deepEqual(data.blocks.stone, { art: 'tree', base: '#' }, "mine's block kept");
  const tileBlock = data.blocks[data.scenery.A2.tiles['1,1']];
  assert.deepEqual(tileBlock, { art: 'pine', base: '~' }, 'their tile follows their renamed block');
});

test('renaming a room on a clash also moves its overrides key (E12)', () => {
  const theirs = {
    rooms: { A9: { name: 'Theirs', rects: [[30, 2, 1, 1]], map: ['...'] } },
    overrides: { A9: { map: ['ovr'] } },
    scenery: { A9: { items: [], tiles: {} } },
  };
  const { data } = mergeWork(base(), theirs, { shipped: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'] });
  assert.equal(data.rooms.A10.name, 'Theirs');
  assert.deepEqual(data.overrides.A10, { map: ['ovr'] }, "their override follows their room to A10");
  assert.equal(data.overrides.A9, undefined, "and does not land on mine's A9");
  assert.deepEqual(data.overrides.A1, { map: ['mine'] });
});

test('re-merging recognises a renamed drawing by its suffix sequence, block included (E4)', () => {
  // Theirs has the same red drawing as both tree and tree_2, and a block on tree_2 using tree.
  // Mine has a different tree_2. First merge puts their tree_2 drawing at tree_3 (and the block
  // with it); the second merge must find it there, not at the other identical red drawing (tree).
  const mine = base(); mine.sprites = { tree_2: art('#111111') }; delete mine.sprites.tree;
  const red = art('#ff0000');
  const theirs = { sprites: { tree: red, tree_2: red }, blocks: { tree_2: { art: 'tree', base: '#' } } };
  const once = mergeWork(mine, theirs, { shipped: [] });
  assert.deepEqual(once.data.blocks, { tree_3: { art: 'tree', base: '#' } });
  const twice = mergeWork(once.data, theirs, { shipped: [] });
  assert.deepEqual(twice.data, once.data);
});

test('re-merging recognises blocks and foes by their drawing content, not only its name (E4)', () => {
  // Theirs has the same red drawing as tree and tree_2. First merge renames their tree to
  // tree_3 (tree_2 is already their own drawing), so their block and foe point at tree_3.
  // On a re-merge tree is recognised under tree_2 instead -- identical drawing, different name --
  // which must not duplicate the block or the foe under the other name.
  const mine = base(); mine.sprites = { tree: art('#111111') };
  const red = art('#ff0000');
  const theirs = {
    sprites: { tree: red, tree_2: red },
    blocks: { tree: { art: 'tree', base: '#' } },
    foes: { 1: { name: 'Cat', base: 'pod', hp: 4, sprite: 'tree' } },
  };
  const once = mergeWork(mine, theirs, { shipped: [] });
  assert.deepEqual(once.data.blocks, { tree_3: { art: 'tree_3', base: '#' } });
  assert.equal(once.data.foes[2].sprite, 'tree_3');
  const twice = mergeWork(once.data, theirs, { shipped: [] });
  assert.deepEqual(twice.data, once.data);
});

test('E2-1: two of their blocks landing on one name keep both blocks and their own tiles', () => {
  const mine = {
    version: 1, rooms: {}, overrides: {}, doors: [], foes: {},
    sprites: { tree: art('#ff0000'), rock: art('#111111'), pine: art('#ff0000') },
    scenery: {}, blocks: { tree_2: { art: 'rock', base: '#' } }, reskins: {},
  };
  const theirs = {
    version: 1, rooms: {}, overrides: {}, doors: [], foes: {},
    sprites: { rock: art('#ff0000'), pine: art('#00ff00') },
    blocks: { tree: { art: 'rock', base: '~' }, rock: { art: 'pine', base: '~' } },
    scenery: { A2: { items: [], tiles: { '1,1': 'tree', '2,2': 'rock' } } }, reskins: {},
  };
  const once = mergeWork(mine, theirs, { shipped: ['A2'] });
  // Their "tree" block (red art) and their "rock" block (green art) both survive.
  const byArtColour = Object.values(once.data.blocks).map(b => [b.art, once.data.sprites[b.art]?.palette.a, b.base]).sort();
  assert.ok(byArtColour.some(([a, c, base]) => c === '#ff0000' && base === '~'), `their tree block kept: ${JSON.stringify(once.data.blocks)}`);
  assert.ok(byArtColour.some(([a, c, base]) => c === '#00ff00' && base === '~'), `their rock block kept: ${JSON.stringify(once.data.blocks)}`);
  assert.equal(once.data.blocks[once.data.scenery.A2.tiles['1,1']].art, 'tree', 'tile 1,1 uses their tree block (red art)');
  assert.notEqual(once.data.scenery.A2.tiles['1,1'], once.data.scenery.A2.tiles['2,2'], 'the two tiles do not collapse onto one block');
  assert.equal(once.data.sprites[once.data.blocks[once.data.scenery.A2.tiles['2,2']].art].palette.a, '#00ff00');
  const twice = mergeWork(once.data, theirs, { shipped: ['A2'] });
  assert.deepEqual(twice.data, once.data, 'second identical merge changes nothing');
  assert.deepEqual(twice.conflicts, []);
});

test('E2-5: a room is recognised by rects only on the same map (world)', () => {
  const X = [[7, 10, 1, 1]], Y = [[30, 2, 1, 1]];
  const mine = {
    version: 1, overrides: {}, doors: [], foes: {}, sprites: {}, blocks: {}, reskins: {}, scenery: {},
    rooms: {
      A10: { name: 'MineMain', rects: X, map: ['#.#'] },
      B9: { name: 'MineCave', rects: Y, world: 'cave', start: true, worldName: 'Cave', map: ['#P#'] },
    },
  };
  const theirs = {
    version: 1, overrides: {}, foes: {}, sprites: {}, blocks: {}, reskins: {}, scenery: {},
    rooms: {
      B9: { name: 'MineCave', rects: Y, world: 'cave', start: true, worldName: 'Cave', map: ['#P#'] },
      A10: { name: 'TheirMain', rects: Y, map: ['...'] },
    },
    doors: [['A10', 'A3', {}]],
  };
  const shipped = ['A1', 'A2', 'A3'];
  const once = mergeWork(mine, theirs, { shipped });
  assert.ok(Object.values(once.data.rooms).some(r => r.name === 'TheirMain'), `their main room kept: ${Object.keys(once.data.rooms)}`);
  assert.equal(once.data.rooms.B9.name, 'MineCave', 'the cave start room is untouched');
  assert.equal(once.data.rooms.B9.world, 'cave');
  assert.deepEqual(once.conflicts, []);
  assert.ok(!once.data.doors.some(([a, b]) => a === 'B9' && b === 'A3'), `no cross-world door invented: ${JSON.stringify(once.data.doors)}`);
  const theirId = Object.keys(once.data.rooms).find(id => once.data.rooms[id].name === 'TheirMain');
  assert.ok(once.data.doors.some(([a, b]) => a === theirId && b === 'A3'), 'their door follows their room');
  const take = mergeWork(mine, theirs, { shipped, takeTheirs: true });
  assert.equal(take.data.rooms.B9.name, 'MineCave', 'takeTheirs does not overwrite the cave start room with a main-map room');
  // Re-merging the same file recognises their renamed room (same world), not the cave room sharing its cells.
  const twice = mergeWork(once.data, theirs, { shipped });
  assert.deepEqual(twice.data, once.data, 'second identical merge changes nothing');
  assert.deepEqual(twice.notes, []);
  assert.deepEqual(twice.conflicts, []);
});

test('E2-4: malformed entries are left out with a note instead of crashing the merge', () => {
  const clash = { sprites: { tree: art('#ff0000') } };
  let r = mergeWork(base(), { ...clash, blocks: { ghost: null } }, { shipped: [] });
  assert.ok(!Object.hasOwn(r.data.blocks, 'ghost'), 'null block not added');
  assert.match(r.notes.join('\n'), /ghost/);
  r = mergeWork(base(), { ...clash, scenery: { A2: null } }, { shipped: ['A2'] });
  assert.equal(r.data.scenery.A2, undefined, 'null scenery not added');
  assert.match(r.notes.join('\n'), /A2/);
  r = mergeWork(base(), { rooms: { A9: null } }, { shipped: [] });
  assert.equal(r.data.rooms.A9.name, 'Mine', 'null room does not crash or replace mine');
  r = mergeWork(base(), {
    foes: { 1: { name: 'Cat', base: 'pod', hp: 4, sprite: 'tree' } },
    rooms: { B9: { name: 'T', rects: [[20, 20, 1, 1]], map: [123] } },
  }, { shipped: [] });
  assert.ok(r.data.rooms.B9, 'a non-text map row does not crash the foe remap');
  for (const bad of [null, 5, 'str', [1, 2]]) {
    const out = mergeWork(base(), bad, { shipped: [] });
    assert.equal(out.data.rooms.A9.name, 'Mine', `theirs=${JSON.stringify(bad)} merges as empty`);
  }
  r = mergeWork(base(), { doors: [null, ['A9'], ['A9', 'A3', {}]] }, { shipped: [] });
  assert.deepEqual(r.data.doors, [['A9', 'A7', {}], ['A9', 'A3', {}]], 'broken doors are left out, good ones kept');
  assert.match(r.notes.join('\n'), /door/i);
});

test('E2-6/D2-5: constructor is a safe drawing name, __proto__ ids are left out', () => {
  // A drawing actually called "constructor" (legal in the Art editor) must not be renamed
  // just because every plain object inherits one.
  const r = mergeWork(base(), {
    sprites: { constructor: art('#ff0000') },
    blocks: { constructor: { art: 'constructor', base: '#' } },
    foes: { 2: { name: 'Ann', base: 'sentry', hp: 2, sprite: 'constructor' } },
    scenery: { A2: { items: [{ art: 'constructor', layer: 'back', x: 0, y: 0 }], tiles: { '1,1': 'constructor' } } },
  }, { shipped: ['A2'] });
  assert.ok(Object.hasOwn(r.data.sprites, 'constructor'), 'constructor drawing kept under its own name');
  assert.equal(r.data.sprites.constructor.palette.a, '#ff0000');
  assert.deepEqual(r.data.blocks.constructor, { art: 'constructor', base: '#' });
  assert.equal(r.data.foes[2].sprite, 'constructor');
  assert.equal(r.data.scenery.A2.tiles['1,1'], 'constructor', 'tile value stays a name, not the inherited function');
  assert.equal(JSON.parse(JSON.stringify(r.data)).scenery.A2.tiles['1,1'], 'constructor', 'and survives saving as JSON');
  assert.ok(!r.notes.some(n => n.includes('constructor')), `no spurious rename note: ${r.notes}`);

  const proto = JSON.parse('{"sprites":{"__proto__":{"palette":{".":null,"a":"#f00"},"frames":[["aa"]],"fps":6}}}');
  const p = mergeWork(base(), proto, { shipped: [] });
  assert.deepEqual(Object.keys(p.data.sprites), ['tree'], '__proto__ drawing is not added');
  assert.equal(Object.getPrototypeOf(p.data.sprites), Object.prototype, 'the sprite map prototype is untouched');
  assert.match(p.notes.join('\n'), /__proto__/);

  const badRooms = JSON.parse('{"rooms":{"__proto__":{"name":"P","rects":[[0,0,1,1]],"map":["#"]},"constructor":{"name":"C","rects":[[1,0,1,1]],"map":["#"]}}}');
  const br = mergeWork(base(), badRooms, { shipped: [] });
  assert.ok(!Object.hasOwn(br.data.rooms, '__proto__'), '__proto__ room id left out');
  assert.ok(!Object.hasOwn(br.data.rooms, 'constructor'), 'constructor room id left out (not a room id)');
  assert.match(br.notes.join('\n'), /__proto__/);
});

test('E2-3/D2-5: the merge tool rejects non-editor JSON and unwraps a shared map (dry runs)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jump-merge-cli-'));
  const dataFile = join(ROOT, 'js/works/custom-data.js');
  const before = readFileSync(dataFile, 'utf8');
  const run = text => {
    const f = join(dir, `in-${Math.random().toString(36).slice(2)}.json`);
    writeFileSync(f, text);
    return spawnSync(process.execPath, ['tools/works/merge-editor-data.mjs', f, '--dry-run'], { cwd: ROOT, encoding: 'utf8' });
  };
  try {
    const random = run('{"foo":123,"bar":[1,2,3]}');
    assert.notEqual(random.status, 0, `unrelated JSON refused: ${random.stdout} ${random.stderr}`);
    assert.match(`${random.stdout}${random.stderr}`, /not editor data|no editor work/i);
    const arrayRooms = run('{"rooms":[]}');
    assert.notEqual(arrayRooms.status, 0, 'wrong-typed section refused');
    assert.match(`${arrayRooms.stdout}${arrayRooms.stderr}`, /rooms/);
    const proto = run('{"rooms":{"__proto__":{"name":"P","rects":[[0,0,1,1]],"map":["#"]}}}');
    assert.notEqual(proto.status, 0, '__proto__ room refused');
    assert.match(`${proto.stdout}${proto.stderr}`, /__proto__/);
    // A shared-map wrapper is unwrapped like Home does: its clashing drawing is renamed on their side.
    const mineData = JSON.parse(before.slice(before.indexOf('{'), before.lastIndexOf('}') + 1));
    const clashName = Object.keys(mineData.sprites || {})[0];
    assert.ok(clashName, 'the shipped custom data has a drawing to clash with');
    const wrapper = JSON.stringify({
      kind: 'jump-shared-map', format: 1, header: { name: 'F', roomCount: 0 },
      data: { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: { [clashName]: art(mineData.sprites[clashName].palette?.a === '#ff0000' ? '#00ff00' : '#ff0000') }, scenery: {}, blocks: {}, reskins: {} },
    });
    const wrapped = run(wrapper);
    assert.equal(wrapped.status, 0, `wrapper accepted: ${wrapped.stdout} ${wrapped.stderr}`);
    assert.match(wrapped.stdout, new RegExp(`drawing ${clashName.replace(/[.*+?^${'{}'}()|[\]\\]/g, '\\$&')} \\(theirs\\) is now `));
    assert.equal(readFileSync(dataFile, 'utf8'), before, 'dry runs never write');
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); }
});

test('their removed list never deletes anything of yours', () => {
  const { data } = mergeWork(base(), { removed: { sprites: ['tree'], rooms: ['A9'] } }, { shipped: [] });
  assert.ok(data.sprites.tree);
  assert.ok(data.rooms.A9);
  assert.equal(data.removed, undefined);
});

test('NEW-rooms-data-1: their art layers painting your block keep its name when their drawing of that name is renamed', () => {
  // Theirs paints mine's block `tree` (theirs has no block of that name) and has its own,
  // different drawing `tree`, which is renamed tree_2. The tile names a block, not a drawing:
  // it must stay `tree`, the block that exists, not follow to a block tree_2 nobody has.
  const mine = base(); mine.blocks = { tree: { art: 'tree', base: '#' } };
  const theirs = { sprites: { tree: art('#ff0000') }, scenery: { A1: { items: [{ art: 'tree', layer: 'back', x: 0, y: 0 }], tiles: { '1,1': 'tree' } } } };
  const { data } = mergeWork(mine, theirs, { shipped: ['A1'] });
  assert.equal(data.scenery.A1.items[0].art, 'tree_2', 'the picture follows their drawing');
  assert.equal(data.scenery.A1.tiles['1,1'], 'tree', 'the tile still names your block');
  for (const b of Object.values(data.scenery.A1.tiles)) assert.ok(Object.hasOwn(data.blocks, b), `block ${b} exists`);
  // Their own block of that name still follows its rename.
  const theirs2 = { sprites: { tree: art('#ff0000') }, blocks: { tree: { art: 'tree', base: '=' } }, scenery: { A1: { items: [], tiles: { '1,1': 'tree' } } } };
  const m2 = mergeWork(mine, theirs2, { shipped: ['A1'] });
  const t = m2.data.scenery.A1.tiles['1,1'];
  assert.notEqual(t, 'tree'); assert.deepEqual(m2.data.blocks[t], { art: 'tree_2', base: '=' });
});

// --- ROOMDATA-5: a room conflict keeps their parts that do not clash ---------------------------
test('ROOMDATA-5: a clash in one part of a room keeps their other parts (tiles vs art layers)', () => {
  // The auditor's minimal case: only the art layers of A9 clash, and you have no room A9 at all:
  // their room A9 itself must come through, not be thrown away with the art layers.
  const mine = { scenery: { A9: { items: [{ layer: 'back', x: 0, y: 0 }], tiles: {} } } };
  const theirs = { rooms: { A9: { name: 'Theirs', rects: [[30, 2, 1, 1]], map: ['#.#'] } }, scenery: { A9: { items: [{ layer: 'back', x: 5, y: 5 }], tiles: {} } } };
  const m = mergeWork(mine, theirs, { shipped: [] });
  assert.deepEqual(m.conflicts, ['A9']);
  assert.equal(m.data.rooms.A9.name, 'Theirs', 'their room is added');
  assert.equal(m.data.scenery.A9.items[0].x, 0, 'the clashing pictures stay yours');
});

test('ROOMDATA-5: the same new room changed on both sides merges part by part', () => {
  const mine = {
    rooms: { A9: { name: 'Same', rects: [[7, 10, 1, 1]], map: ['#1#'] } },
    scenery: { A9: { items: [], tiles: { '0,0': 'brick' }, hideSky: true } },
    blocks: { brick: { art: 'tree', base: '#' } }, sprites: { tree: art('#111111') },
  };
  const theirs = {
    rooms: { A9: { name: 'Same', rects: [[7, 10, 1, 1]], map: ['#.#'], music: 'rest' } },
    scenery: { A9: { items: [{ art: 'tree', layer: 'back', x: 3, y: 4 }], tiles: { '2,0': 'brick' }, hideSky: true } },
    blocks: { brick: { art: 'tree', base: '#' } }, sprites: { tree: art('#111111') },
  };
  const m = mergeWork(mine, theirs, { shipped: [] });
  assert.deepEqual(m.conflicts, ['A9'], 'the tiles and the painted blocks clash');
  const r = m.data.rooms.A9, sc = m.data.scenery.A9;
  assert.deepEqual(r.map, ['#1#'], 'your tiles kept');
  assert.equal(r.music, 'rest', 'their sound added: you had none');
  assert.deepEqual(sc.tiles, { '0,0': 'brick' }, 'your painted blocks kept');
  assert.deepEqual(sc.items, [{ art: 'tree', layer: 'back', x: 3, y: 4 }], 'their pictures added: you had none');
  assert.equal(sc.hideSky, true);
  assert.match(m.notes.join('\n'), /room A9: you both changed its tiles and painted blocks, so yours are kept; added from theirs: sound and pictures/);
  // Merging again changes nothing.
  assert.deepEqual(mergeWork(m.data, theirs, { shipped: [] }).data, m.data);
  // With takeTheirs the whole room is theirs (E7-4), parts and all.
  const t = mergeWork(mine, theirs, { shipped: [], takeTheirs: true });
  assert.deepEqual(t.data.rooms.A9, theirs.rooms.A9);
  assert.deepEqual(t.data.scenery.A9, theirs.scenery.A9);
});

test('ROOMDATA-5: parts only you have are never touched, and a part only they lack is no clash', () => {
  const mine = { overrides: { A1: { map: ['mine'] } }, scenery: { A1: { items: [{ art: 'tree', layer: 'front', x: 1, y: 1 }], tiles: {}, sky: ['#000000', '#111111'] } }, sprites: { tree: art('#111111') } };
  const theirs = { scenery: { A1: { items: [], tiles: {}, sky: ['#000000', '#111111'] } } };
  const m = mergeWork(mine, theirs, { shipped: ['A1'] });
  assert.deepEqual(m.conflicts, []);
  assert.deepEqual(m.data.scenery.A1, mine.scenery.A1);
  assert.deepEqual(m.data.overrides.A1, mine.overrides.A1);
  // Their different sky is a real clash on the look: yours kept, listed.
  const m2 = mergeWork(mine, { scenery: { A1: { items: [], tiles: {}, sky: ['#ffffff'] } } }, { shipped: ['A1'] });
  assert.deepEqual(m2.conflicts, ['A1']);
  assert.deepEqual(m2.data.scenery.A1.sky, ['#000000', '#111111']);
});
