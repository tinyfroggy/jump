// Adding a friend's editor work to yours (editor/shared/merge.js): nothing of yours is lost, clashing names
// are renamed on their side and every reference follows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeWork } from '../../editor/shared/merge.js';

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
  assert.equal(keep.data.scenery.A1, undefined); // the whole room stays yours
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

test('their removed list never deletes anything of yours', () => {
  const { data } = mergeWork(base(), { removed: { sprites: ['tree'], rooms: ['A9'] } }, { shipped: [] });
  assert.ok(data.sprites.tree);
  assert.ok(data.rooms.A9);
  assert.equal(data.removed, undefined);
});
