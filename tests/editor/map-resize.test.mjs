// The Room editor's world-map dragging: resizing a new room by whole screens
// (editor/rooms/room-resize.js) and the map view maths (editor/rooms/map-view.js). Plain data in, plain data
// out, like editor/rooms/room-move.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RECTS, CW, CH } from '../../js/works/world/layout.js';
import { resizeMap, resizeRoom, resizeWhy, cutOffContent, outsideScenery } from '../../editor/rooms/room-resize.js';
import { fitView, zoomView, cellAt, toWorld, toScreen } from '../../editor/rooms/map-view.js';

const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
// A new room's default map of w x h screens, as createRoom makes it, plus the given tiles.
function blank(w = 1, h = 1, extra = []) {
  const cols = w * CW, rows = h * CH;
  const g = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (r === 0 || c === 0 || c === cols - 1 || r >= rows - 2 ? '#' : '.')));
  for (const { c, r, ch } of extra) g[r][c] = ch;
  return g.map(l => l.join(''));
}
const at = (map, c, r) => map[r][c];

test('map resize: growing right adds a screen with rock edges, air inside and the two-row ground', () => {
  const map = blank(1, 1, [{ c: 8, r: 10, ch: '=' }, { c: 29, r: 5, ch: '#' }]);
  const out = resizeMap(map, 2 * CW, CH);
  assert.equal(out.length, CH);
  assert.ok(out.every(l => l.length === 2 * CW));
  assert.equal(at(out, 8, 10), '=', 'the old tiles stay put');
  assert.equal(at(out, CW - 1, 5), '.', 'the old right wall is inside now');
  assert.equal(at(out, CW - 1, 0), '#', 'except the top border, which continues');
  assert.equal(at(out, CW - 1, CH - 1), '#', 'and the ground rows, which run on');
  assert.equal(at(out, 2 * CW - 1, 5), '#', 'the new right edge is rock');
  assert.equal(at(out, CW + 10, 0), '#', 'the top border runs across the new screen');
  assert.equal(at(out, CW + 10, 5), '.', 'air inside the new screen');
  assert.equal(at(out, CW + 10, CH - 1), '#', 'two-row ground along the new bottom');
  assert.equal(at(out, CW + 10, CH - 2), '#');
  assert.equal(at(out, CW + 10, CH - 3), '.');
});

test('map resize: growing down moves the ground to the new bottom and keeps the side walls', () => {
  const out = resizeMap(blank(), CW, 2 * CH);
  assert.equal(out.length, 2 * CH);
  assert.ok(out.every(l => l.length === CW));
  assert.equal(at(out, 10, CH - 1), '.', 'the old ground row is inside now');
  assert.equal(at(out, 10, CH - 2), '.', 'and the row above it');
  assert.equal(at(out, 0, CH - 1), '#', 'the left wall runs down through it');
  assert.equal(at(out, CW - 1, CH - 2), '#', 'and the right wall');
  assert.equal(at(out, 0, CH + 5), '#');
  assert.equal(at(out, CW - 1, CH + 5), '#');
  assert.equal(at(out, 10, CH + 5), '.', 'air inside the new screen');
  assert.equal(at(out, 10, 2 * CH - 1), '#', 'two-row ground along the new bottom edge');
  assert.equal(at(out, 10, 2 * CH - 2), '#');
  assert.equal(at(out, 10, 2 * CH - 3), '.');
});

test('map resize: growing both ways, and shrinking cuts and re-rocks the new edges', () => {
  const grown = resizeMap(blank(), 2 * CW, 2 * CH);
  assert.equal(grown.length, 2 * CH);
  assert.equal(at(grown, CW + 5, CH + 5), '.', 'the new bottom-right screen is hollow');
  assert.equal(at(grown, 2 * CW - 1, 2 * CH - 1), '#');
  assert.equal(at(grown, 2 * CW - 1, CH + 5), '#', 'the right wall runs the full new height');

  const two = blank(2, 2, [{ c: 5, r: 5, ch: 'c' }, { c: CW - 1, r: 5, ch: '=' }, { c: CW + 9, r: 5, ch: 'c' }]);
  const cut = resizeMap(two, CW, CH);
  assert.equal(cut.length, CH);
  assert.ok(cut.every(l => l.length === CW));
  assert.equal(at(cut, 5, 5), 'c', 'kept tiles stay');
  assert.equal(at(cut, CW - 1, 5), '=', 'a placed tile on the new edge is kept, not painted over');
  assert.equal(at(cut, CW - 1, 6), '#', 'plain air on the new right edge becomes rock');
  assert.equal(at(cut, 10, CH - 1), '#', 'plain air on the new ground becomes rock');
  assert.equal(at(cut, 10, CH - 3), '.', 'the inside is untouched');
});

test('map resize: only rock and air can be cut off without asking', () => {
  const map = blank(2, 1, [{ c: CW + 3, r: 4, ch: '=' }, { c: CW + 8, r: 6, ch: 'c' }, { c: 4, r: 4, ch: '=' }]);
  assert.deepEqual(cutOffContent(map, CW, CH), [{ c: CW + 3, r: 4, ch: '=' }, { c: CW + 8, r: 6, ch: 'c' }], 'kept tiles do not count');
  assert.deepEqual(cutOffContent(blank(2, 2), CW, CH), [], 'a plain default room cuts clean');
  assert.deepEqual(cutOffContent(blank(2, 2), 2 * CW, CH), []);
  const sc = { tiles: { '5,5': 'brick', '40,5': 'brick' }, items: [{ x: 10, y: 10 }, { x: 40 * 16, y: 10 }] };
  assert.deepEqual(outsideScenery(sc, CW, CH), { tiles: 1, items: 1 });
});

test('map resize: doors are kept while their wall stands and dropped when it goes', () => {
  // A9 (1x2) beside the taller A10 on its right; a door with a chosen cell, offset and size.
  const data = {
    ...EMPTY,
    rooms: {
      A9: { name: 'Tall', rects: [[0, 20, 1, 2]], map: blank(1, 2), params: {} },
      A10: { name: 'Next', rects: [[1, 20, 1, 2]], map: blank(1, 2), params: {} },
    },
    doors: [['A9', 'A10', { cell: 1, off: 3, size: 3 }]],
  };
  // Shrinking the height loses the lower row: the wall still stands (shorter), so the door is
  // kept but starts again at the default place; its size is kept.
  const r = resizeRoom(data, RECTS, 'A9', 1, 1);
  assert.deepEqual(r, { ok: true, dropped: [], kept: ['A10'], cutOff: [], removedScenery: { tiles: 0, items: 0, moved: 0, reanchored: 0 }, droppedParams: {}, droppedFoeTunings: {}, droppedEntries: [], droppedTraps: 0, movedItems: 0, reanchoredItems: 0, oldW: 1, oldH: 2 });
  assert.deepEqual(data.rooms.A9.rects, [[0, 20, 1, 1]]);
  assert.equal(data.rooms.A9.map.length, CH);
  assert.deepEqual(data.doors, [['A9', 'A10', { size: 3 }]]);
});

test('map resize: a door on a wall that moves away is dropped, and growing into a room is refused', () => {
  const data = {
    ...EMPTY,
    rooms: {
      A9: { name: 'Wide', rects: [[0, 20, 2, 1]], map: blank(2, 1), params: {} },
      A10: { name: 'Next', rects: [[2, 20, 1, 1]], map: blank(), params: {} },
    },
    doors: [['A9', 'A10', {}]],
  };
  const r = resizeRoom(data, RECTS, 'A9', 1, 1);
  assert.deepEqual([r.dropped, r.kept], [['A10'], []]);
  assert.deepEqual(data.doors, []);
  assert.deepEqual(data.rooms.A9.rects, [[0, 20, 1, 1]]);
  assert.equal(data.rooms.A9.map.length, CH);
  assert.ok(data.rooms.A9.map.every(l => l.length === CW));
  // Growing right into A10 is refused and changes nothing (growing up to it is fine: a door can join them).
  assert.equal(resizeWhy(data, RECTS, 'A9', 2, 1), null);
  assert.match(resizeWhy(data, RECTS, 'A9', 3, 1) || '', /overlap A10/);
  const refused = resizeRoom(data, RECTS, 'A9', 3, 1);
  assert.equal(refused.ok, false);
  assert.deepEqual(data.rooms.A9.rects, [[0, 20, 1, 1]], 'a refused resize changes nothing');
  // Only new rooms, only 1 to 6 screens.
  assert.match(resizeRoom(data, RECTS, 'A1', 1, 1).why, /Only your new rooms/);
  assert.equal(resizeRoom(data, RECTS, 'A9', 7, 1).ok, false);
  assert.equal(resizeRoom(data, RECTS, 'A9', 0, 1).ok, false);
  assert.equal(resizeRoom(data, RECTS, 'A9', 1.5, 1).ok, false);
});

test('map resize: pictures and block skins in the cut-off part go, the rest stays', () => {
  const data = {
    ...EMPTY,
    rooms: { A9: { name: 'Wide', rects: [[0, 20, 2, 1]], map: blank(2, 1, [{ c: CW + 2, r: 5, ch: 'c' }]), params: {} } },
    scenery: { A9: { items: [{ art: 'pic', layer: 'back', x: 10, y: 10 }, { art: 'pic', layer: 'back', x: CW * 16 + 8, y: 10 }], tiles: { '5,5': 'brick', '45,5': 'brick' } } },
  };
  const r = resizeRoom(data, RECTS, 'A9', 1, 1);
  assert.equal(r.ok, true);
  assert.deepEqual(r.cutOff, [{ c: CW + 2, r: 5, ch: 'c' }]);
  assert.deepEqual(r.removedScenery, { tiles: 1, items: 1, moved: 0, reanchored: 0 });
  assert.deepEqual(data.scenery.A9.tiles, { '5,5': 'brick' });
  assert.equal(data.scenery.A9.items.length, 1);
});

test('map resize V1-backdrops-1: fitted and repeatY pictures are never pruned while visible; a cut-off plain picture is not clamped back in', () => {
  const sizeOf = () => ({ w: 20, h: 10 });
  const roomWith = (items, sw = 2, sh = 1) => ({
    ...EMPTY,
    rooms: { A9: { name: 'Wide', rects: [[0, 20, sw, sh]], map: blank(sw, sh), params: {} } },
    scenery: { A9: { items } },
  });
  // Grow height 1->2: a tile picture anchored past the old bottom corner (its copies fill the
  // room) and a stretch picture anchored outside both survive; nothing is lost on a grow.
  let data = roomWith([
    { art: 'pic', layer: 'back', fit: 'tile', x: 10, y: 284, depth: 1 },
    { art: 'pic', layer: 'sky', fit: 'stretch', x: 900, y: 900, depth: 0.2 },
    { art: 'pic', layer: 'back', fit: 'cover', x: 1416, y: 10, depth: 1 },
  ]);
  let r = resizeRoom(data, RECTS, 'A9', 2, 2, { sizeOf });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.removedScenery.items, 0, 'growth loses no room-filling picture');
  assert.equal(data.scenery.A9.items.length, 3);
  // Shrink width 2->1: fit pictures survive again; a plain picture whose translated rect left
  // the retained room is pruned (confirm-counted), NOT clamped back into it; a repeatY-only
  // picture in a retained column survives, one anchored in the cut column goes.
  data = roomWith([
    { art: 'pic', layer: 'back', fit: 'tile', x: 900, y: 10, depth: 1 },
    { art: 'pic', layer: 'back', x: 600, y: 10, depth: 1 },
    { art: 'pic', layer: 'front', x: 100, y: 900, depth: 1, repeatY: 80 },
    { art: 'pic', layer: 'front', x: 900, y: 10, depth: 1, repeatY: 80 },
    { art: 'pic', layer: 'back', x: 100, y: 10, depth: 1 },
  ]);
  r = resizeRoom(data, RECTS, 'A9', 1, 1, { sizeOf });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.removedScenery.items, 2, 'only the cut-off plain and cut-column repeatY pictures go');
  assert.deepEqual(data.scenery.A9.items.map(i => i.fit || i.repeatY || 'once'), ['tile', 80, 'once']);
  assert.equal(data.scenery.A9.items[1].x, 100, 'the kept repeatY picture stays in its column');
});

test('map view: fit centres, zoom holds the cursor point, cells follow the view', () => {
  const v = fitView(20, 10, 200, 200);
  assert.equal(v.s, 10);
  assert.deepEqual([v.x, v.y], [0, 50]);
  const before = toWorld(v, 150, 120);
  const z = zoomView(v, 2, 150, 120);
  assert.equal(z.s, 20);
  assert.deepEqual(toWorld(z, 150, 120), before, 'the world under the cursor does not move');
  assert.deepEqual(toScreen(z, ...before), [150, 120]);
  assert.deepEqual(cellAt(z, 150, 120), [Math.floor(before[0]), Math.floor(before[1])]);
  const out = zoomView(v, 0.0001, 100, 100);
  assert.ok(out.s >= 4, 'zooming out stops at the smallest readable cell');
  const inn = zoomView(v, 1000, 100, 100);
  assert.ok(inn.s <= 96, 'zooming in stops too');
});

// V6-rooms-4: a new one-screen room was mostly resize grip, so dragging it often resized it.
test('V6-rooms-4: the middle of a new room is never a resize grip, at any zoom, and its edges still are', async () => {
  const { gripUnder } = await import('../../editor/rooms/map-view.js');
  for (const s of [4, 7, 12, 19.5, 40, 96]) {
    const view = { s, x: 30, y: 30 };
    const small = { rects: [[5, 5, 1, 1]], isNew: true };
    const left = { rects: [[3, 5, 2, 1]], isNew: true }; // its right grip reaches over `small`
    for (const rooms of [[small], [left, small], [small, left]]) {
      for (const fx of [0.3, 0.5, 0.7]) {
        for (const fy of [0.3, 0.5, 0.7]) {
          assert.equal(gripUnder(view, rooms, 30 + (5 + fx) * s, 30 + (5 + fy) * s), null, `middle (${fx}, ${fy}) at cell size ${s}`);
        }
      }
    }
    const at = (wx, wy, dx = 0, dy = 0) => gripUnder(view, [small], 30 + wx * s + dx, 30 + wy * s + dy)?.edge ?? null;
    assert.equal(at(6, 5.5), 'r', `right edge at ${s}`);
    assert.equal(at(5.5, 6), 'b', `bottom edge at ${s}`);
    assert.equal(at(6, 6), 'rb', `corner at ${s}`);
    assert.equal(at(6, 5.5, 6), 'r', `just outside the right edge at ${s}`);
    assert.equal(at(6, 5.5, Math.max(7, s * 0.45) + 1), null, `well outside at ${s}`);
  }
  // Only your new rooms have grips.
  assert.equal(gripUnder({ s: 20, x: 0, y: 0 }, [{ rects: [[0, 0, 2, 2]], isNew: false }], 40, 20), null);
});

test('V6-rooms-4: the world map presses and hovers by the same grip rule', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../../editor/rooms/world-map.js', import.meta.url), 'utf8');
  assert.match(src, /gripUnder\(view, env\.rooms\(\), px, py\)/);
  assert.doesNotMatch(src, /edgeOf/);
});
