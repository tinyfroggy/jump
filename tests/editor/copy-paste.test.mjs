// Room editor copy/paste and saved pieces (editor/rooms/copy-paste-logic.js): copying a rectangle with
// its block skins, flipping pieces (spikes turn with them), clipping a paste to the room and to
// the cells a paste may touch, and the starter-piece / localStorage round-trip.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PIECES_KEY, starterPieces, copyRect, copyRects, cellsOfRects, flipH, flipV, pasteCells,
  memoryStorage, loadPieces, savePieces, serializePieces, parsePieces, normalizePieces,
} from '../../editor/rooms/copy-paste-logic.js';

const grid = ['#=^..', '#<v~#', '..rA#'];

test('copyRect takes the rectangle (either way round) and carries block skins relative to it', () => {
  const p = copyRect(grid, { c0: 2, r0: 2, c1: 1, r1: 0 }, { '2,1': 'door_block', '4,2': 'away' });
  assert.deepEqual(p.rows, ['=^', '<v', '.r']);
  assert.equal(p.w, 2); assert.equal(p.h, 3);
  // the skin at grid (2,1) is row 1, column 1 of the piece; the one outside the rect is dropped
  assert.deepEqual(p.tiles, { '1,1': 'door_block' });
  const fromArrays = copyRect([[...'=^'], [...'<v']], { c0: 0, r0: 0, c1: 1, r1: 1 });
  assert.deepEqual(fromArrays.rows, ['=^', '<v']);
});

test('flipping sideways mirrors the piece and turns left spikes into right spikes', () => {
  const p = copyRect(grid, { c0: 0, r0: 0, c1: 4, r1: 2 }, { '0,0': 'a', '4,2': 'b' });
  const f = flipH(p);
  assert.deepEqual(f.rows, ['..^=#', '#~v>#', '#Ar..']);
  assert.deepEqual(f.tiles, { '4,0': 'a', '0,2': 'b' });
  assert.deepEqual(flipH(f).rows, p.rows); // flipping twice is the original
});

test('flipping up and down mirrors the piece and turns up spikes into down spikes', () => {
  const p = copyRect(grid, { c0: 0, r0: 0, c1: 4, r1: 2 }, { '0,0': 'a', '4,2': 'b' });
  const f = flipV(p);
  assert.deepEqual(f.rows, ['..rA#', '#<^~#', '#=v..']);
  assert.deepEqual(f.tiles, { '0,2': 'a', '4,0': 'b' });
  assert.deepEqual(flipV(f).rows, p.rows);
});

test('pasteCells clips to the room and to the cells a paste may touch, carrying skins', () => {
  const p = copyRect(grid, { c0: 0, r0: 0, c1: 2, r1: 1 }, { '1,0': 'plank_block' });
  // top-left hanging off the room's left edge: that column falls away
  const left = pasteCells(p, -1, 0, () => true, { w: 5, h: 3 });
  assert.deepEqual(left.map(({ c, r }) => [c, r]), [[0, 0], [1, 0], [0, 1], [1, 1]]);
  assert.equal(left[0].skin, 'plank_block');
  assert.equal(left[0].ch, '=');
  // a door / rock-border cell in the middle is skipped, the rest still lands
  const blocked = pasteCells(p, 1, 1, (c, r) => !(c === 2 && r === 1), { w: 5, h: 3 });
  assert.deepEqual(blocked.map(({ c, r }) => [c, r]), [[1, 1], [3, 1], [1, 2], [2, 2], [3, 2]]);
  assert.equal(blocked.some(x => x.c === 2 && x.r === 1), false);
  // completely outside: nothing fits
  assert.deepEqual(pasteCells(p, 9, 9, () => true, { w: 5, h: 3 }), []);
});

test('copyRects copies several areas as one bounding piece with air between them (RUX-12)', () => {
  const p = copyRects(grid, [
    { c0: 0, r0: 0, c1: 1, r1: 0 },
    { c0: 3, r0: 2, c1: 4, r1: 2 },
  ], { '0,0': 'a', '2,1': 'gap_skin', '4,2': 'b' });
  assert.deepEqual(p.rows, ['#=...', '.....', '...A#']);
  assert.equal(p.w, 5); assert.equal(p.h, 3);
  assert.deepEqual(p.tiles, { '0,0': 'a', '4,2': 'b' }, 'skins only inside a selected area');
  assert.equal(copyRects(grid, []), null);
  assert.deepEqual(cellsOfRects([{ c0: 1, r0: 0, c1: 2, r1: 1 }, { c0: 2, r0: 1, c1: 2, r1: 1 }]),
    [[1, 0], [2, 0], [1, 1], [2, 1]], 'overlapping areas cover each cell once');
});

test('starter pieces are the four useful ones, with the tiles they are named for', () => {
  const s = starterPieces();
  assert.equal(s.length, 4);
  const byName = Object.fromEntries(s.map(p => [p.name, p.rows.join('\n')]));
  assert.match(byName['3-plank staircase'], /=/);
  assert.match(byName['Spike pit with a plank'], /\^/);
  assert.match(byName['Spike pit with a plank'], /=/);
  assert.match(byName['Rest alcove'], /r/);
  assert.match(byName['Hook-anchor swing gap'], /A/);
  for (const p of s) assert.ok(p.rows.every(r => r.length === p.w));
});

test('piece storage round-trips: seed once, save, load; a deleted starter stays deleted', () => {
  const store = memoryStorage();
  const seeded = loadPieces(store);
  assert.equal(seeded.length, 4);
  assert.ok(store.getItem(PIECES_KEY));
  const mine = [...seeded, { name: 'My nook', rows: ['.#.', '.r#'], tiles: { '1,0': 'rock_block' } }];
  const saved = savePieces(store, mine);
  assert.deepEqual(loadPieces(store), saved);
  assert.equal(loadPieces(store).find(p => p.name === 'My nook').tiles['1,0'], 'rock_block');
  savePieces(store, []);
  assert.deepEqual(loadPieces(store), []); // empty is a choice, not a first run
});

test('export/import: serialize and parse round-trip, clashing ids are made unique, junk is refused', () => {
  const pieces = normalizePieces([
    { id: 'nook', name: 'Nook', rows: ['#='] },
    { id: 'nook', name: 'Other nook', rows: ['^v'] },
    { name: 'Broken', rows: [] },
  ]);
  assert.equal(pieces.length, 2);
  assert.notEqual(pieces[0].id, pieces[1].id);
  assert.deepEqual(parsePieces(serializePieces(pieces)), pieces);
  assert.deepEqual(parsePieces(JSON.stringify([{ name: 'Bare', rows: ['..'] }])).map(p => p.name), ['Bare']);
  assert.throws(() => parsePieces('not json'), /not a pieces file/);
  assert.throws(() => parsePieces('{"hello":1}'), /does not hold/);
  assert.throws(() => parsePieces('[{"rows":[]}]'), /does not hold/);
});
