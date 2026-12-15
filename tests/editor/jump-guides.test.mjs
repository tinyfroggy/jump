// Jump guides (editor/rooms/jump-guides.js): the arcs must match the real game.
// Gap and ledge facts are the sandbox ones (js/levels/test-room.js: a running
// jump clears about 4 tiles; a running double jump falls short of a 9-tile gap),
// and the last test runs the same starts through the real simulation
// (tests/support/harness.mjs makeSim) and expects agreement within one tile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGuideGrid, canStandOn, guideMoves } from '../../editor/rooms/jump-guides.js';
import { makeSim, defineLevel, TILE } from '../support/helpers.mjs';

// A bordered room: solid border, floor from floorRow down, optional gap in the
// floor (cols a..b-1 open from floorRow to the row above the bottom border).
function roomRows({ cols = 90, rows = 40, floorRow = 20, gap = null, extra = null } = {}) {
  const out = [];
  for (let r = 0; r < rows; r++) {
    let row = '';
    for (let c = 0; c < cols; c++) {
      let ch = (r === 0 || r === rows - 1 || c === 0 || c === cols - 1 || r >= floorRow) ? '#' : '.';
      if (gap && r >= floorRow && r < rows - 1 && c >= gap[0] && c < gap[1]) ch = '.';
      if (extra) ch = extra(c, r, ch) ?? ch;
      row += ch;
    }
    out.push(row);
  }
  return out;
}
const move = (gm, kind, dir) => gm.moves.find(m => m.kind === kind && m.dir === dir);

test('jump guide: only standable tiles start a guide (floor and plank yes, air and blocked no)', () => {
  const flat = buildGuideGrid(roomRows({}));
  assert.equal(canStandOn(flat, 10, 20), true, 'rock floor');
  assert.equal(canStandOn(flat, 10, 19), false, 'plain air');
  const plank = buildGuideGrid(roomRows({ extra: (c, r, ch) => (r === 17 && c >= 8 && c <= 12 ? '=' : ch) }));
  assert.equal(canStandOn(plank, 10, 17), true, 'plank top');
  const blocked = buildGuideGrid(roomRows({ extra: (c, r, ch) => (r === 19 && c === 10 ? '#' : ch) }));
  assert.equal(canStandOn(blocked, 10, 20), false, 'no headroom for the hero');
  assert.equal(guideMoves(flat, 10, 19), null, 'hovering air draws nothing');
});

test('jump guide: a standing jump rises about 3 tiles and lands back on the same tile', () => {
  const gm = guideMoves(buildGuideGrid(roomRows({})), 10, 20);
  const jump = move(gm, 'jump', 0);
  const rise = (gm.start.y - jump.apexBottom) / TILE;
  assert.ok(rise > 2.5 && rise < 3.5, `standing jump rises ${rise.toFixed(2)} tiles`);
  assert.deepEqual([jump.landing.c, jump.landing.r], [10, 20]);
});

test('jump guide: a running jump clears a 4-tile gap; a running double jump falls short of 9', () => {
  const four = guideMoves(buildGuideGrid(roomRows({ gap: [21, 25] })), 20, 20);
  const runFour = move(four, 'run', 1);
  assert.ok(runFour.landing.c >= 25 && runFour.landing.r === 20, `4-tile gap: landed ${runFour.landing.c},${runFour.landing.r}`);
  const nine = guideMoves(buildGuideGrid(roomRows({ gap: [21, 30] })), 20, 20);
  for (const kind of ['run', 'double']) {
    const m = move(nine, kind, 1);
    assert.ok(m.landing.r > 20, `9-tile gap: ${kind} lands in the pit at row ${m.landing.r}, not on the far floor`);
  }
});

test('jump guide: double jump cannot climb a 7-tile ledge but can climb 5', () => {
  const ledge = topRow => guideMoves(buildGuideGrid(roomRows({
    extra: (c, r, ch) => (c >= 26 && r >= topRow && r < 20 ? '#' : ch),
  })), 22, 20);
  const seven = move(ledge(13), 'double', 1);
  assert.ok(seven.landing.r > 13, `7-tile ledge: double jump lands at row ${seven.landing.r}, below the top`);
  const five = move(ledge(15), 'double', 1);
  assert.ok(five.landing.r === 15 && five.landing.c >= 26, `5-tile ledge: double jump lands on top at ${five.landing.c},${five.landing.r}`);
});

test('jump guide: the sword dash (the hero starts with the sword) out-jumps a running jump', () => {
  const gm = guideMoves(buildGuideGrid(roomRows({})), 10, 20);
  const run = move(gm, 'run', 1), dash = move(gm, 'dash', 1);
  assert.ok(dash.landing.x > run.landing.x + 2 * TILE, `dash lands ${(dash.landing.x - run.landing.x) / TILE} tiles past the running jump`);
  assert.ok(dash.landing.r === 20 && gm.moves.some(m => m.kind === 'dash' && m.dir === -1), 'dash arcs both ways');
});

test('jump guide: arcs stop at solid rock but pass up through planks', () => {
  const wall = guideMoves(buildGuideGrid(roomRows({
    extra: (c, r, ch) => (c === 26 && r >= 10 && r < 20 ? '#' : ch),
  })), 22, 20);
  const run = move(wall, 'run', 1);
  assert.ok(Math.max(...run.points.map(p => p.x)) < 26 * TILE, 'running jump never enters the wall column');
  const lowCeil = guideMoves(buildGuideGrid(roomRows({
    extra: (c, r, ch) => (c >= 8 && c <= 14 && r === 17 ? '#' : ch),
  })), 10, 20);
  const capped = (20 * TILE - move(lowCeil, 'jump', 0).apexBottom) / TILE;
  assert.ok(capped < 1.5, `low ceiling caps the jump at ${capped.toFixed(2)} tiles`);
  const plank = guideMoves(buildGuideGrid(roomRows({
    extra: (c, r, ch) => (r === 18 && c >= 18 && c <= 24 ? '=' : ch),
  })), 21, 20);
  const through = move(plank, 'jump', 0);
  assert.ok(through.apexBottom < 18 * TILE, 'feet pass above the plank from below');
  assert.deepEqual([through.landing.c, through.landing.r], [21, 18], 'and land on the plank coming down');
});

// ---- agreement with the real game simulation ---------------------------------

const HROWS = 40, HCOLS = 120, HFLOOR = 36;
defineLevel('jg_flat', {
  cols: HCOLS, rows: HROWS,
  solids: [[0, 0, HCOLS - 1, 0], [0, 0, 0, HROWS - 1], [HCOLS - 1, 0, HCOLS - 1, HROWS - 1], [0, HFLOOR, HCOLS - 1, HROWS - 1]],
  spawn: { x: 20 * TILE, bottom: HFLOOR * TILE },
});

// The same move in the real game: run up to the guide's start spot (or just
// stand there), jump held, double jump on the first falling step, sword dash
// 18 steps after take-off. Returns the landing centre and the apex rise.
function harnessMove(kind, startCx) {
  const s = makeSim('jg_flat');
  s.place(kind === 'stand' ? startCx : startCx - 6 * TILE, HFLOOR * TILE);
  s.settle();
  if (kind === 'stand') s.input.hold('jump');
  else {
    s.input.hold('right');
    s.until(t => t.p.x + t.p.w / 2 >= startCx, 300);
    s.input.hold('jump');
  }
  let apex = Infinity, wasAir = false, doubled = false, landed = null;
  for (let t = 0; t < 720; t++) {
    if (kind === 'double' && !doubled && t > 0 && s.p.vy > 0 && !s.p.grounded) { doubled = true; s.input.tap('jump'); }
    if (kind === 'dash' && t === 18) { s.aim(1, 0); s.input.tap('sword'); }
    s.step(1);
    apex = Math.min(apex, s.p.y + s.p.h);
    if (!s.p.grounded) wasAir = true;
    if (t > 2 && s.p.grounded && wasAir) { landed = { x: s.p.x + s.p.w / 2, bottom: s.p.y + s.p.h }; break; }
  }
  assert.ok(landed, `${kind}: hero landed`);
  return { landCol: landed.x / TILE, landRow: landed.bottom / TILE, rise: (HFLOOR * TILE - apex) / TILE };
}

test('jump guide: lands where the real game lands, within one tile (stand, run, double, dash)', () => {
  const rows = roomRows({ cols: HCOLS, rows: HROWS, floorRow: HFLOOR });
  const gm = guideMoves(buildGuideGrid(rows), 20, HFLOOR);
  const cases = [
    ['stand', move(gm, 'jump', 0)],
    ['run', move(gm, 'run', 1)],
    ['double', move(gm, 'double', 1)],
    ['dash', move(gm, 'dash', 1)],
  ];
  for (const [kind, m] of cases) {
    const h = harnessMove(kind, gm.start.x);
    const landColDiff = Math.abs(h.landCol - m.landing.x / TILE);
    const riseDiff = Math.abs(h.rise - (gm.start.y - m.apexBottom) / TILE);
    assert.ok(landColDiff <= 1, `${kind}: game lands at col ${h.landCol.toFixed(2)}, guide at ${(m.landing.x / TILE).toFixed(2)}`);
    assert.ok(Math.abs(h.landRow - m.landing.r) <= 1, `${kind}: game lands on row ${h.landRow.toFixed(2)}, guide row ${m.landing.r}`);
    assert.ok(riseDiff <= 1, `${kind}: game rises ${h.rise.toFixed(2)} tiles, guide ${((gm.start.y - m.apexBottom) / TILE).toFixed(2)}`);
  }
});
