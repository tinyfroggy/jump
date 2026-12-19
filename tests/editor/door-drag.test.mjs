// The room editor's draggable doors (editor/rooms/door-drag.js): the pure geometry must agree with
// the game build (tools/works/author-works.mjs) on real rooms. Author cases run the author
// tool in a throwaway copy, as tests/editor/custom.test.mjs does, so the repo is never touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  MIN_SIZE, MAX_SIZE, DEFAULT_SIZE, TUNNEL_DEPTH,
  normalizeDoor, checkDoor, alongToCell, doorWorldSpan, tunnelDepth, doorSpotText, doorRefusalText,
  doorFrameRect, doorHandleRect, doorXRect, doorLabelPos,
} from '../../editor/rooms/door-drag.js';
import { RECTS, CW, CH } from '../../js/works/world/layout.js';
import { DOOR_TABLE } from '../../js/works/room-maps.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };

// The shared wall of two rooms, as in editor/rooms/rooms.js and tools/works/author-works.mjs.
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
function sharedWall(a, b, rects = RECTS, orient) {
  for (const ra of rects[a]) for (const rb of rects[b]) {
    const [ax, ay, aw, ah] = ra, [bx, by, bw, bh] = rb;
    if (orient !== 'H' && (ax + aw === bx || bx + bw === ax)) {
      const y0 = Math.max(ay, by), y1 = Math.min(ay + ah, by + bh);
      if (y1 > y0) return { orient: 'V', line: ax + aw === bx ? bx : ax, aLeft: ax + aw === bx, cells: range(y0, y1) };
    }
    if (orient !== 'V' && (ay + ah === by || by + bh === ay)) {
      const x0 = Math.max(ax, bx), x1 = Math.min(ax + aw, bx + bw);
      if (x1 > x0) return { orient: 'H', line: ay + ah === by ? by : ay, aTop: ay + ah === by, cells: range(x0, x1) };
    }
  }
  return null;
}
const boxOf = id => {
  const rs = RECTS[id];
  return { x: Math.min(...rs.map(r => r[0])), y: Math.min(...rs.map(r => r[1])) };
};
// A shipped door entry read back as {cell, off, size} in door-drag.js terms.
function shippedAsDoor(id, d) {
  const w = sharedWall(id, d.to, RECTS, d.side === 'L' || d.side === 'R' ? 'V' : 'H'), b = boxOf(id);
  const origin = w.orient === 'V' ? b.y * CH : b.x * CW;
  const co = alongToCell(origin + d.a, w);
  assert.ok(co, `${id}->${d.to} starts on the shared wall`);
  return { w, door: { cell: co.cell, off: co.off, size: d.b - d.a + 1 } };
}

test('door-drag: the shipped doors of real rooms read back inside the editor limits', () => {
  // Every door the build ships must be a door the canvas logic accepts: size 2..8 (one ships
  // at 3), off at least 1 with a tile to spare, in a real cell of the shared wall.
  const picks = [['A1', 'A2'], ['A2', 'A6'], ['A6', 'A8'], ['C1', 'C4'], ['C2', 'C3'], ['B7', 'B8'], ['B8', 'C5'], ['B1', 'B2'], ['A3', 'A5']];
  for (const [id, to] of picks) {
    const d = DOOR_TABLE[id].find(x => x.to === to);
    assert.ok(d, `${id}->${to} ships`);
    const { door } = shippedAsDoor(id, d);
    assert.ok(door.size >= MIN_SIZE && door.size <= MAX_SIZE, `${id}->${to} size ${door.size}`);
    assert.ok(door.off >= 1, `${id}->${to} off ${door.off}`);
    assert.equal(checkDoor(door, sharedWall(id, to)).ok, true, `${id}->${to} ${JSON.stringify(door)}`);
  }
  // The authored extremes: C1-C4 ships at off 1, C2-C3 at size 3, A6-A8 in the second cell.
  assert.equal(shippedAsDoor('C1', DOOR_TABLE.C1.find(x => x.to === 'C4')).door.off, 1);
  assert.equal(shippedAsDoor('C2', DOOR_TABLE.C2.find(x => x.to === 'C3')).door.size, 3);
  assert.equal(shippedAsDoor('A6', DOOR_TABLE.A6.find(x => x.to === 'A8')).door.cell, 1);
  // And every shipped door in the game satisfies the same limits.
  for (const id of Object.keys(DOOR_TABLE)) for (const d of DOOR_TABLE[id]) {
    const { w, door } = shippedAsDoor(id, d);
    assert.equal(checkDoor(door, w).ok, true, `${id}->${d.to}`);
  }
});

test('door-drag: defaults and clamping match the build and the Doors panel', () => {
  const vWall = { orient: 'V', cells: [10] };
  const hWall = { orient: 'H', cells: [2, 3] };
  assert.deepEqual(normalizeDoor({}, vWall), { cell: 0, off: CH - 5, size: DEFAULT_SIZE }, 'vertical: last cell, off 12');
  assert.deepEqual(normalizeDoor({}, hWall), { cell: 0, off: 13, size: DEFAULT_SIZE }, 'horizontal: first cell, off 13');
  assert.deepEqual(normalizeDoor({ size: 1, off: 0 }, hWall), { cell: 0, off: 1, size: MIN_SIZE }, 'size and off clamp up');
  assert.deepEqual(normalizeDoor({ size: 99, off: 99, cell: 9 }, hWall), { cell: 1, off: CW - MAX_SIZE - 1, size: MAX_SIZE }, 'size, off and cell clamp down');
  assert.deepEqual(normalizeDoor({ size: 8, off: 12 }, vWall), { cell: 0, off: CH - 8 - 1, size: 8 }, 'a wide vertical door leaves a tile at each end');
});

test('door-drag: world tiles along a wall convert to cell and offset and back', () => {
  const w = { orient: 'V', cells: range(0, 10) }; // a wall ten screens tall
  for (const world of [0, 16, 17, 40, 169]) {
    const co = alongToCell(world, w);
    const back = doorWorldSpan({ cell: co.cell, off: co.off, size: 1 }, w).start;
    assert.equal(back, world, `world row ${world}`);
  }
  assert.equal(alongToCell(170, w), null, 'past the last screen');
  assert.equal(alongToCell(-1, w), null, 'before the first screen');
  const h = sharedWall('A6', 'A8');
  assert.deepEqual(alongToCell(2 * CW + 17, h), { cell: 0, off: 17 });
  assert.deepEqual(alongToCell(3 * CW + 3, h), { cell: 1, off: 3 });
});

test('door-drag: checkDoor refuses the edges, overlaps and uncarvable rock', () => {
  const w = { orient: 'V', cells: [11] }; // one screen tall, 17 tiles
  const air = () => '.';
  const ok = (door, opts = {}) => checkDoor(door, w, { inward: [air], ...opts });
  assert.equal(ok({ cell: 0, off: 1, size: 2 }).ok, true, 'smallest door at the very top');
  assert.equal(ok({ cell: 0, off: CH - 2 - 1, size: 2 }).ok, true, 'smallest door at the very bottom');
  assert.equal(ok({ cell: 0, off: 0, size: 4 }).code, 'off', 'touching the cell edge');
  assert.equal(ok({ cell: 0, off: CH - 4, size: 4 }).code, 'off', 'overrunning the cell end');
  assert.equal(ok({ cell: 0, off: 5, size: 1 }).code, 'size');
  assert.equal(ok({ cell: 0, off: 5, size: 9 }).code, 'size');
  assert.equal(ok({ cell: 1, off: 5, size: 4 }).code, 'cell');
  assert.equal(ok({ cell: 0, off: 5, size: 4 }, { others: [{ cell: 0, off: 8, size: 4 }] }).code, 'overlap', 'sharing one tile');
  assert.equal(ok({ cell: 0, off: 5, size: 4 }, { others: [{ cell: 0, off: 9, size: 4 }] }).ok, true, 'touching end to end is fine');
  // Rock behind the wall: the build tunnels up to 6 tiles on each side.
  const rock = depth => (step) => (step <= depth ? '#' : '.');
  assert.equal(ok({ cell: 0, off: 5, size: 3 }, { inward: [rock(6)] }).ok, true, 'six tiles of rock can be tunnelled');
  assert.equal(ok({ cell: 0, off: 5, size: 3 }, { inward: [rock(7)] }).code, 'rock', 'seven tiles cannot');
  assert.equal(ok({ cell: 0, off: 5, size: 3 }, { inward: [(s, i) => (i === 2 && s === 1 ? '%' : '.')] }).ok, true, 'crumble counts as rock, one tile deep is fine');
  assert.equal(ok({ cell: 0, off: 5, size: 3 }, { inward: [() => undefined] }).code, 'edge', 'no tiles behind the wall');
  assert.deepEqual(tunnelDepth(rock(3), 0), { depth: 3, edge: false });
});

test('door-drag: every refusal names the spot and the fix (V3-coverage-3)', () => {
  const w = { orient: 'V', cells: [11, 12] }; // two screens along the wall
  const air = () => '.';
  const rock = depth => (step) => (step <= depth ? '#' : '.');
  const spot = doorSpotText({ room: 'C4', side: 'R', to: 'A9', a: 12, b: 15 });
  assert.equal(spot, 'the right edge of C4, rows 12–15 (door to A9)');
  assert.equal(doorSpotText({ room: 'C4', side: 'T', a: 13, b: 13 }), 'the top edge of C4, column 13');
  const say = (res, s = spot) => doorRefusalText(res, s);
  // size: says how wide it is and what range is allowed
  let r = checkDoor({ cell: 0, off: 5, size: 9 }, w, { inward: [air] });
  assert.equal(r.code, 'size');
  assert.match(say(r), /C4.*rows 12–15.*9 tiles.*2 to 8/);
  // cell: says which screen was asked for and how many the wall has
  r = checkDoor({ cell: 5, off: 5, size: 4 }, w, { inward: [air] });
  assert.equal(r.code, 'cell');
  assert.match(say(r), /Screen 6 has no shared wall for a door \(the rooms touch along 2 screens\)/, 'the cell refusal names the screen asked for and how many the wall has');
  // off (too close to the near edge / past the far edge): names the edge, screen and move needed
  r = checkDoor({ cell: 1, off: 0, size: 4 }, w, { inward: [air] });
  assert.equal(r.code, 'off');
  assert.match(say(r), /top edge of screen 2.*move it down/);
  r = checkDoor({ cell: 0, off: CH - 4, size: 4 }, w, { inward: [air] });
  assert.equal(r.code, 'off');
  assert.match(say(r), /bottom edge of screen 1.*move it up/);
  // overlap: says another door is there and how to free the spot
  r = checkDoor({ cell: 0, off: 5, size: 4 }, w, { others: [{ cell: 0, off: 8, size: 4 }], inward: [air] });
  assert.equal(r.code, 'overlap');
  assert.match(say(r), /Another door is already there, overlapping this spot — drag that door aside/, 'the overlap refusal names the spot and the fix');
  // edge: no room behind the opening, and the remedy
  r = checkDoor({ cell: 0, off: 5, size: 3 }, w, { inward: [() => undefined] });
  assert.equal(r.code, 'edge');
  assert.match(say(r), /no room behind.*pick a spot with room behind/);
  // rock: says how thick, at what height, and the clear-or-pick-another remedy
  r = checkDoor({ cell: 0, off: 5, size: 3 }, w, { inward: [rock(9)] });
  assert.equal(r.code, 'rock');
  assert.equal(r.depth, 9);
  assert.match(say(r), /right edge of C4, rows 12–15.*Rock behind the wall is too thick.*9 tiles.*Clear.*rock.*or pick a thinner/);
  // Thickness past the old 64-step cap is stated truly, not capped (V4-ROOMS-2).
  for (const d of [65, 140]) {
    const deep = checkDoor({ cell: 0, off: 5, size: 3 }, w, { inward: [rock(d)] });
    assert.equal(deep.code, 'rock');
    assert.equal(deep.depth, d, `depth ${d} counted in full`);
    assert.match(deep.reason, new RegExp(`${d} tiles at this height`), `reason states ${d} tiles`);
  }
  // horizontal wall: rock wording says "at this column"
  const wh = { orient: 'H', cells: [5] };
  r = checkDoor({ cell: 0, off: 13, size: 4 }, wh, { inward: [rock(8)] });
  assert.equal(r.code, 'rock');
  assert.match(say(r, doorSpotText({ room: 'C4', side: 'B', to: 'A9', a: 13, b: 16 })), /bottom edge of C4, columns 13–16.*8 tiles at this column/);
  // ok results have no refusal text
  assert.equal(doorRefusalText({ ok: true }, spot), '');
});

test('door-drag: frame, handles, x and label sit where the pointer expects them', () => {
  const right = { side: 'R', wall: 29, a: 5, b: 8 };
  assert.deepEqual(doorFrameRect(right), { vert: true, x0: 28, y0: 5, x1: 30, y1: 9 }, 'frame is the wall tile plus one inside');
  assert.deepEqual(doorFrameRect({ side: 'L', wall: 0, a: 5, b: 8 }), { vert: true, x0: 0, y0: 5, x1: 2, y1: 9 });
  assert.deepEqual(doorFrameRect({ side: 'T', wall: 0, a: 13, b: 16 }), { vert: false, x0: 13, y0: 0, x1: 17, y1: 2 });
  assert.deepEqual(doorFrameRect({ side: 'B', wall: 16, a: 13, b: 16 }), { vert: false, x0: 13, y0: 15, x1: 17, y1: 17 });
  const ha = doorHandleRect(right, 'a', 0.5);
  assert.equal((ha.y0 + ha.y1) / 2, 5.5, 'first handle centres on the first opening tile');
  assert.equal((doorHandleRect(right, 'b', 0.5).y0 + doorHandleRect(right, 'b', 0.5).y1) / 2, 8.5);
  const xr = doorXRect(right, 0.4);
  assert.ok(xr.y1 <= 5, 'the x box is clear of the opening');
  assert.deepEqual(doorLabelPos(right), { x: 29 - 1.7, y: 7 }, 'label inside the room, centred on the opening');
});

// --- the author tool in a sandbox --------------------------------------------------------------
function sandbox(data) {
  const dir = mkdtempSync(join(tmpdir(), 'jump-doors-'));
  cpSync(join(ROOT, 'js'), join(dir, 'js'), { recursive: true });
  cpSync(join(ROOT, 'tools'), join(dir, 'tools'), { recursive: true });
  writeFileSync(join(dir, 'js/works/custom-data.js'), `export default ${JSON.stringify(data)};\n`);
  const author = (...args) => {
    try { return { ok: true, out: execFileSync(process.execPath, ['tools/works/author-works.mjs', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }) }; }
    catch (e) { return { ok: false, out: `${e.stdout}${e.stderr}` }; }
  };
  const maps = () => import(`${pathToFileURL(join(dir, 'js/works/room-maps.js')).href}?t=${Math.random()}`);
  return { dir, author, maps, done: () => rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) };
}
// A room of `cellsW` x `cellsH` screens: rock border and floor, air inside, plus extra tiles.
function roomMap(cellsW, cellsH, extra = []) {
  const cols = cellsW * CW, rows = cellsH * CH;
  const g = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (r === 0 || c === 0 || c === cols - 1 || r >= rows - 2 ? '#' : '.')));
  for (const { c, r, ch } of extra) g[r][c] = ch;
  return g.map(l => l.join(''));
}

test('door-drag: doors the canvas accepts are carved by the build where it predicts (A9 beside A6)', async () => {
  // A9 at [1,11] sits left of A6: a vertical wall, one screen tall. Two doors to the same
  // neighbour in one cell, at canvas limits (off 1 and a size-2 door), plus rock behind one.
  const rects = { ...RECTS, A9: [[1, 11, 1, 1]] };
  const w = sharedWall('A9', 'A6', rects);
  assert.deepEqual(w.cells, [11]);
  const d1 = { cell: 0, off: 1, size: 3 };
  const d2 = { cell: 0, off: CH - 2 - 1, size: 2 };
  assert.equal(checkDoor(d1, w).ok, true);
  assert.equal(checkDoor(d2, w, { others: [d1] }).ok, true);
  // three tiles of rock behind the first door: inside A9 the wall is column 29, inward is left
  const rockBehind = [];
  for (let r = 1; r <= 3; r++) for (let c = 26; c <= 28; c++) rockBehind.push({ c, r, ch: '#' });
  const data = {
    ...EMPTY,
    rooms: { A9: { name: 'Test Annex', rects: [[1, 11, 1, 1]], map: roomMap(1, 1, rockBehind), params: {} } },
    doors: [['A9', 'A6', d1], ['A9', 'A6', d2]],
  };
  const s = sandbox(data);
  try {
    const r = s.author();
    assert.ok(r.ok, r.out);
    const { MAPS, DOOR_TABLE } = await s.maps();
    const got = DOOR_TABLE.A9.filter(x => x.to === 'A6').map(x => shippedAsDoorInto(rects, 'A9', x));
    assert.equal(got.length, 2, 'both doors exist in the built game');
    assert.deepEqual(got.sort((p, q) => p.off - q.off), [d1, d2], 'and they are the two canvas predicted');
    for (const [cand, entry] of [[d1, DOOR_TABLE.A9.find(x => x.a === 1)], [d2, DOOR_TABLE.A9.find(x => x.b === CH - 2)]]) {
      assert.ok(entry, `built door for ${JSON.stringify(cand)}`);
      const span = doorWorldSpan(cand, w);
      assert.equal(entry.a, span.start - 11 * CH, 'top row matches the canvas prediction');
      assert.equal(entry.b, span.end - 11 * CH);
      // The bottom row of a door that stands on the floor (rows 15-16) stays floor (V5-beginner-1);
      // the door with a wall as thick at its bottom row as above is tunnelled whole.
      for (let k = entry.a; k <= entry.b; k++) assert.equal(MAPS.A9[k][entry.wall], k >= CH - 2 ? '#' : '.', `opening row ${k}`);
    }
    for (let r2 = 1; r2 <= 3; r2++) assert.equal(MAPS.A9[r2][28], '.', 'the build tunnelled the rock behind the door');
  } finally { s.done(); }
});

// shippedAsDoor against a rect set that includes new rooms (the helper above uses RECTS only).
function shippedAsDoorInto(rects, id, d) {
  const w = sharedWall(id, d.to, rects);
  const rs = rects[id];
  const bx = Math.min(...rs.map(r => r[0])), by = Math.min(...rs.map(r => r[1]));
  const origin = w.orient === 'V' ? by * CH : bx * CW;
  const co = alongToCell(origin + d.a, w);
  return { cell: co.cell, off: co.off, size: d.b - d.a + 1 };
}

test('door-drag: a second door in the next screen along the wall (B9 above B6)', async () => {
  // B9 at [0,0] 2 wide above B6: a horizontal wall two screens long. The build supports a
  // door in each screen (opts.cell), which is how several doors to one neighbour work.
  const rects = { ...RECTS, B9: [[0, 0, 2, 1]] };
  const w = sharedWall('B9', 'B6', rects);
  assert.deepEqual(w.cells, [0, 1]);
  const d1 = { cell: 0, off: 20, size: DEFAULT_SIZE };
  const d2 = { cell: 1, off: 5, size: 3 };
  assert.equal(checkDoor(d1, w).ok, true);
  assert.equal(checkDoor(d2, w, { others: [d1] }).ok, true);
  const data = {
    ...EMPTY,
    rooms: { B9: { name: 'Test Deck', rects: [[0, 0, 2, 1]], map: roomMap(2, 1), params: {} } },
    doors: [['B9', 'B6', d1], ['B9', 'B6', d2]],
  };
  const s = sandbox(data);
  try {
    const r = s.author();
    assert.ok(r.ok, r.out);
    const { MAPS, DOOR_TABLE } = await s.maps();
    for (const cand of [d1, d2]) {
      const span = doorWorldSpan(cand, w);
      const entry = DOOR_TABLE.B9.find(x => x.to === 'B6' && x.a === span.start);
      assert.ok(entry, `built door ${JSON.stringify(cand)}`);
      assert.equal(entry.b, span.end);
      assert.equal(entry.side, 'B');
      for (let c = entry.a; c <= entry.b; c++) assert.equal(MAPS.B9[entry.wall][c], '.', 'opening is open');
    }
  } finally { s.done(); }
});

test('door-drag: the build refuses what the canvas refuses (door past the cell end)', async () => {
  const rects = { ...RECTS, A9: [[1, 11, 1, 1]] };
  const w = sharedWall('A9', 'A6', rects);
  const bad = { cell: 0, off: CH - 2, size: 4 }; // runs two tiles past the screen, into rock outside A6
  assert.equal(checkDoor(bad, w).ok, false, 'the canvas refuses it');
  const s = sandbox({
    ...EMPTY,
    rooms: { A9: { name: 'Test Annex', rects: [[1, 11, 1, 1]], map: roomMap(1, 1), params: {} } },
    doors: [['A9', 'A6', bad]],
  });
  try {
    const r = s.author('--check');
    assert.equal(r.ok, false, `the build refuses it too: ${r.out}`);
    assert.equal(readFileSync(join(s.dir, 'js/works/room-maps.js'), 'utf8'), readFileSync(join(ROOT, 'js/works/room-maps.js'), 'utf8'), 'nothing was written');
  } finally { s.done(); }
});

test('door-drag: rock deeper than the tunnel is refused on the canvas (the build would carve a dead pocket)', async () => {
  // The author tool tunnels 6 tiles and then only checks the first tile inside, so a door
  // behind 7+ tiles of rock would be built as a pocket that goes nowhere. The canvas refuses
  // it ahead of time; a door behind exactly 6 tiles is accepted by both and carved through.
  assert.equal(tunnelDepth(s => (s <= TUNNEL_DEPTH + 1 ? '#' : '.'), 0).depth, TUNNEL_DEPTH + 1);
  const w = { orient: 'V', cells: [11] };
  assert.equal(checkDoor({ cell: 0, off: 5, size: 3 }, w, { inward: [s => (s <= 6 ? '#' : '.')] }).ok, true);
  assert.equal(checkDoor({ cell: 0, off: 5, size: 3 }, w, { inward: [s => (s <= 7 ? '#' : '.')] }).code, 'rock');
});
