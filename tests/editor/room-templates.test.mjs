// Room editor templates (editor/rooms/room-templates.js): every template, at several room sizes,
// keeps an unbroken rock border apart from the given door spans, has a floor under each
// door, uses only known glyphs, and leaves a tile route between its doors.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, buildTemplate, hasDoorRoute } from '../../editor/rooms/room-templates.js';
import { GLYPHS } from '../../editor/shared/common.js';

const CW = 30, CH = 17;
const BLOCKED = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H', '^', 'v', '<', '>', '~']);
const SIZES = [[1, 1], [2, 1], [1, 2], [3, 2], [6, 1], [1, 6]];

// Door spans like the editor's defaults: side doors near the floor of the bottom screen,
// top/bottom doors at a fixed offset in the first/last screen.
function doorsFor(w, h, kind) {
  const cols = w * CW, rows = h * CH, aSide = (h - 1) * CH + (CH - 5);
  const L = { side: 'L', wall: 0, a: aSide, b: aSide + 3 };
  const R = { side: 'R', wall: cols - 1, a: aSide, b: aSide + 3 };
  const T = { side: 'T', wall: 0, a: 13, b: 16 };
  const B = { side: 'B', wall: rows - 1, a: 13, b: 16 };
  const raised = y => [
    { side: 'L', wall: 0, a: y, b: y + 3 },
    { side: 'R', wall: cols - 1, a: y, b: y + 3 },
  ];
  return { LR: [L, R], TB: [T, B], LT: [L, T], RB: [R, B], raised: raised(6) }[kind];
}
const SCENARIOS = ['LR', 'TB', 'LT', 'RB', 'raised'];

const isDoorTile = (doors, c, r) => doors.some(d =>
  (d.side === 'L' || d.side === 'R') ? c === d.wall && r >= d.a && r <= d.b : r === d.wall && c >= d.a && c <= d.b);

function checkBorder(map, cells, doors) {
  const rows = map.length, cols = map[0].length;
  const own = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && cells.some(k => c >= k.c0 && c <= k.c1 && r >= k.r0 && r <= k.r1);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!own(c, r)) { assert.equal(map[r][c], '#', `rock outside the room's cells at ${c},${r}`); continue; }
    const ring = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => !own(c + dc, r + dr));
    if (!ring) continue;
    if (isDoorTile(doors, c, r)) assert.equal(map[r][c], '.', `door span open at ${c},${r}`);
    else assert.equal(map[r][c], '#', `rock border at ${c},${r}`);
  }
}

// A floor under each door, in the sense the builder promises (see finishDoors):
// side doors have a solid landing strip below the opening; a top door has a solid step
// below it with clear air in between; a bottom door opens in a solid floor slab.
function checkFloor(map, d) {
  const mid = Math.floor((d.a + d.b) / 2);
  if (d.side === 'L') {
    assert.equal(map[d.b + 1][d.wall], '#', 'floor below the door tile');
    for (let c = d.wall + 1; c <= d.wall + 3; c++) assert.equal(map[d.b + 1][c], '#', `landing floor at ${c},${d.b + 1}`);
    for (let r = d.a; r <= d.b; r++) assert.equal(map[r][d.wall + 1], '.', `clear entry at ${d.wall + 1},${r}`);
  } else if (d.side === 'R') {
    assert.equal(map[d.b + 1][d.wall], '#', 'floor below the door tile');
    for (let c = d.wall - 3; c <= d.wall - 1; c++) assert.equal(map[d.b + 1][c], '#', `landing floor at ${c},${d.b + 1}`);
    for (let r = d.a; r <= d.b; r++) assert.equal(map[r][d.wall - 1], '.', `clear entry at ${d.wall - 1},${r}`);
  } else if (d.side === 'T') {
    assert.equal(map[d.wall + 1][mid], '.', 'clear air below a top door');
    let r = d.wall + 1;
    while (r < map.length && map[r][mid] === '.') r++;
    assert.ok(r < map.length, 'a floor exists below a top door');
    assert.equal(map[r][mid], '#', 'the floor below a top door is rock');
  } else {
    assert.equal(map[d.wall][d.a - 1], '#', 'floor slab beside a bottom door');
    assert.equal(map[d.wall][d.b + 1], '#', 'floor slab beside a bottom door');
    for (let r = d.wall - 3; r < d.wall; r++) for (let c = d.a; c <= d.b; c++)
      assert.equal(map[r][c], '.', `clear air above a bottom door at ${c},${r}`);
  }
}

function insideTile(d) {
  const mid = Math.floor((d.a + d.b) / 2);
  if (d.side === 'L') return [d.wall + 1, mid];
  if (d.side === 'R') return [d.wall - 1, mid];
  if (d.side === 'T') return [mid, d.wall + 1];
  return [mid, d.wall - 1];
}

function checkRoute(map, doors) {
  const rows = map.length, cols = map[0].length;
  const open = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && !BLOCKED.has(map[r][c]);
  const starts = doors.map(insideTile);
  for (const [c, r] of starts) assert.ok(open(c, r), `door inside tile open at ${c},${r}`);
  const seen = new Set([starts[0].join(',')]), queue = [starts[0]];
  while (queue.length) {
    const [c, r] = queue.pop();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr, key = `${nc},${nr}`;
      if (open(nc, nr) && !seen.has(key)) { seen.add(key); queue.push([nc, nr]); }
    }
  }
  for (const [c, r] of starts) assert.ok(seen.has(`${c},${r}`), `route to door inside tile ${c},${r}`);
}

function checkTemplate(id, w, h, kind, cells = null, doors = null) {
  const cols = w * CW, rows = h * CH;
  const useCells = cells || [{ c0: 0, r0: 0, c1: cols - 1, r1: rows - 1 }];
  const useDoors = doors || doorsFor(w, h, kind);
  const map = buildTemplate(id, { cols, rows, cells: useCells, doors: useDoors });
  const where = `${id} at ${w}x${h}, doors ${kind}`;
  assert.equal(map.length, rows, `${where}: row count`);
  for (const [r, line] of map.entries()) assert.equal(line.length, cols, `${where}: width of row ${r}`);
  for (const line of map) for (const ch of line) assert.ok(ch in GLYPHS, `${where}: known glyph '${ch}'`);
  checkBorder(map, useCells, useDoors);
  for (const d of useDoors) checkFloor(map, d);
  checkRoute(map, useDoors);
  assert.ok(hasDoorRoute(map, useDoors), `${where}: exported route helper agrees`);
  return map;
}

test('room templates: at least the six named shapes, each with its own painter', () => {
  const ids = TEMPLATES.map(t => t.id);
  for (const want of ['corridor', 'tall-shaft', 'boss-arena', 'hub', 'hook-climb', 'hazard-run'])
    assert.ok(ids.includes(want), `template '${want}' exists`);
  assert.ok(new Set(ids).size === ids.length, 'template ids are unique');
  for (const t of TEMPLATES) {
    assert.ok(t.name && t.desc, `${t.id} has a plain name and description`);
    assert.doesNotThrow(() => buildTemplate(t.id, { w: 1, h: 1 }), `${t.id} builds`);
  }
  assert.throws(() => buildTemplate('nope', { w: 1, h: 1 }), /unknown room template/);
});

for (const t of TEMPLATES) {
  test(`room templates: ${t.name} keeps its border, floors and route`, () => {
    for (const [w, h] of SIZES) for (const kind of SCENARIOS) checkTemplate(t.id, w, h, kind);
  });
}

test('room templates: the climb has hook rings, the hazard run has spikes and slag, the shaft climbs', () => {
  const flat = buildTemplate('hook-climb', { w: 2, h: 1, doors: doorsFor(2, 1, 'LR') });
  const text = flat.join('\n');
  assert.ok(text.includes('A'), 'hook rings placed');
  assert.ok(text.includes('^'), 'pit spikes placed');
  const hazard = buildTemplate('hazard-run', { w: 2, h: 1, doors: doorsFor(2, 1, 'LR') }).join('\n');
  assert.ok(hazard.includes('^') && hazard.includes('~') && hazard.includes('v'), 'spikes, slag and ceiling spikes placed');
  const shaft = buildTemplate('tall-shaft', { w: 1, h: 2, doors: doorsFor(1, 2, 'TB') }).join('\n');
  assert.ok(shaft.includes('='), 'shaft planks placed');
});

test("room templates: an L-shaped room keeps rock outside its cells and a route along its floor", () => {
  // A tall left leg with a foot along the bottom right (cols/rows in tiles).
  const cells = [{ c0: 0, r0: 0, c1: 29, r1: 33 }, { c0: 30, r0: 17, c1: 59, r1: 33 }];
  const doors = [
    { side: 'L', wall: 0, a: 29, b: 32 },
    { side: 'R', wall: 59, a: 29, b: 32 },
  ];
  for (const t of TEMPLATES) checkTemplate(t.id, 2, 2, 'L-shaped', cells, doors);
});

test('room templates: no doors still builds a bordered room', () => {
  for (const t of TEMPLATES) {
    const map = buildTemplate(t.id, { w: 1, h: 1 });
    checkBorder(map, [{ c0: 0, r0: 0, c1: 29, r1: 16 }], []);
  }
});
