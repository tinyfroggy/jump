// V8-RM-1: the editor's door-landing judge (doorLanding in js/works/world/door-carve.js,
// used by the checklist tick and the author's strict refusal) must agree with the real
// crossing doors.test.mjs drives: hero placed just inside a side-door opening, held toward
// the door, no jump, 240 steps. The judge used to diverge on crumble, spike and slag
// landings (35 editor-refuses-but-game-crosses and 10 editor-ticks-but-game-refuses in the
// verifier's 300-trial sweep; 3 clean-tile cases all tracing to '%' crumble cracking under
// side contact). This is that sweep as a regression test: the same seeded generator, the
// same real crossing, asserting agreement on every trial.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { ROOMS, DOOR_TABLE } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { carvedLines, doorLanding, landingHazard } from '../../../js/works/world/door-carve.js';

const COLS = 12, ROWS = 11, T = 16;
let n = 0;

function blankGrid() {
  const grid = [];
  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) row.push(r === 0 || r === ROWS - 1 || c === 0 || c === COLS - 1 ? '#' : '.');
    grid.push(row);
  }
  return grid;
}

// The real crossing, doors.test.mjs style: devEnterRoom(world, room, d.to) — entrySpawn's
// door landing scan wins over the room's P (V9-RM-1) — then place just inside, hold toward
// the door, step.
function crossed(carved, door) {
  const A = `ZW10A${n}`, B = `ZW10B${n}`; n++;
  const cols = carved[0].length, rows = carved.length;
  const other = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) row.push(r === 0 || r === rows - 1 || c === 0 || c === cols - 1 ? '#' : '.');
    other.push(row);
  }
  for (let r = door.a; r <= door.b; r++) other[r][door.side === 'L' ? cols - 1 : 0] = '.';
  const omap = other.map(r => r.join(''));
  ROOMS[B] = { name: B, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: carved };
  ROOMS[A] = { name: A, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: omap };
  const opp = door.side === 'L' ? 'R' : 'L';
  DOOR_TABLE[B] = [{ to: A, side: door.side, wall: door.wall, a: door.a, b: door.b, deep: door.deep }];
  DOOR_TABLE[A] = [{ to: B, side: opp, wall: opp === 'L' ? 0 : cols - 1, a: door.a, b: door.b, deep: door.deep }];
  RECTS[B] = [[95000 + n * 2, 40, 1, 1]];
  RECTS[A] = [[95000 + n * 2 + (door.side === 'L' ? -1 : 1), 40, 1, 1]];
  const ic = door.wall + (door.side === 'L' ? 1 : -1);
  const sim = worksSim(B);
  works.devEnterRoom(sim.world, B, A, {});
  sim.run.dev = false;
  sim.place(ic * T + T / 2, (door.b + 1) * T);
  const key = door.side === 'L' ? 'left' : 'right';
  sim.input.hold(key);
  let ok = false;
  for (let i = 0; i < 240; i++) { sim.step(1); if (sim.run.roomId === A) { ok = true; break; } }
  sim.input.release(key);
  return ok;
}

function judge(painted, door) {
  const carved = carvedLines(painted, [door]);
  return { carved, predicted: doorLanding(carved, door), crossed: crossed(carved, door) };
}

test('V8-RM-1: a spike just below the opening still lands (the verifier minimal case)', () => {
  const grid = blankGrid();
  grid[7][1] = '^';
  const door = { side: 'L', wall: 0, a: 3, b: 6, deep: false, shutter: false };
  const { painted } = { painted: grid.map(r => r.join('')) };
  const { predicted, crossed: didCross } = judge(painted, door);
  assert.equal(didCross, true, 'the real hero wall-slides down, takes the spike knockback and drift-crosses');
  assert.equal(predicted, true, 'doorLanding agrees: the spike below the opening is a landing');
});

test('V8-RM-1: a crumble plug at the body row cracks under side contact and opens', () => {
  // The clean-tile sweep cases: the push-out leaves the hero standing beside a '%' in his
  // walk path; pressed against it, touch starts the crack and in 0.45s the way opens.
  for (const [name, carvedRows, door] of [
    ['right door, % plug beside the inside tile',
      ['#.....==Y%A#', '#.....YX.%=#', '#.......X.#.', '#.....=..=G.', '#.....=.%=%.', '#.......==%.', '#.....=%GXY#', '#.....%.%Y##'],
      { side: 'R', wall: 11, a: 3, b: 6, deep: false, shutter: false }],
  ]) {
    // carvedRows are rows 1..8 of the 12x11 room (row 0 and the bottom row are the border).
    assert.equal(carvedRows.length, 8);
    const painted = ['############', ...carvedRows, '#..........#', '############'];
    void name;
    const { predicted, crossed: didCross } = judge(painted, door);
    assert.equal(predicted, didCross, `${name}: judge and crossing agree`);
    assert.equal(didCross, true, `${name}: the real hero crosses once the crumble cracks`);
  }
});

// V9-RM-1: a room with a P wake tile (repainted A1, a separate map's start room) — the
// game's hazard-return spot is the door's own landing scan (entrySpawn, tried first by
// devEnterRoom with the door's neighbour as key, exactly as doors.test crosses), NOT the
// P tile. The old P-first judge refused this working door: slag returns the hero to the
// scan spot inside the opening and he crosses; sent back to P far left, he never does.
// Span 2 is the shrunk tear case; span 3 is a legal door (doors.test requires >= 3).
test('V9-RM-1: a P room side door lands by the door scan, not by P (spans 2 and 3)', () => {
  const painted = ["##############", "#P...........#", "#............#", "#...........~#", "#............#", "#...........##", "#............#", "#............#", "#...........~#", "#............#", "#...........##", "#............#", "##############"];
  for (const b of [5, 6]) {
    const door = { side: 'R', wall: 13, a: 4, b, deep: false, shutter: false };
    const { predicted, crossed: didCross } = judge(painted, door);
    assert.equal(didCross, true, `span ${b - 3}: the real hero crosses (slag return to the scan spot, then through)`);
    assert.equal(predicted, true, `span ${b - 3}: doorLanding agrees in a P room`);
  }
});

// V9-COV-1: with TWO wake-spawn P tiles, the game's spawn is the LAST P in reading
// order (parseRoom overwrites on every P) — the judge's scan-null fallback must keep
// the same one (one shared wakeSpawn helper). Here the spike strip at the opening's
// top row inside the door blocks every scan column (entrySpawn finds no spot), so the
// fallback P decides: slag at the placement tile returns the hero there — to the high
// first P he bounces across (judge's old answer), to the low last P he is stuck below
// the span (the real crossing). Verifier trial-44 geometry (2P + # + ~) with the scan
// nulled by the spike strip, under doors.test's devEnterRoom-with-key harness.
test('V9-COV-1: a two-P room falls back to the LAST P, like parseRoom', () => {
  const painted = [
    '############',
    '#..........#',
    '#..........#',
    '#..........#',
    '#.......P..#',
    '#.....^^^^^#',
    '#.....P....#',
    '#........#.#',
    '#.........~#',
    '#..........#',
    '############',
  ];
  const door = { side: 'R', wall: 11, a: 5, b: 8, deep: true, shutter: false };
  const { predicted, crossed: didCross } = judge(painted, door);
  assert.equal(didCross, false, 'the real hero returns to the LAST P and stays below the span');
  assert.equal(predicted, false, 'doorLanding agrees: last P, not first');
});

test('V9-PER-1: landingHazard names slag/spikes at the landing tile, nothing for a bare drop', () => {
  const door = { side: 'R', wall: 29, a: 12, b: 15, deep: true };
  const roomWith = paint => {
    const g = Array.from({ length: 17 }, (_, r) => Array.from({ length: 30 }, (_, c) => (r === 0 || c === 0 || c === 29 || r >= 15) ? '#' : '.'));
    paint(g);
    return g.map(r => r.join(''));
  };
  // Slag as the floor tile the hero stands in (row b, first tile inside): the real fault.
  assert.deepEqual(landingHazard(roomWith(g => { g[15][28] = '~'; }), door), { col: 28, row: 15, ch: '~', kind: 'slag' });
  // Spikes just below the feet row at the inside tile.
  assert.deepEqual(landingHazard(roomWith(g => { g[16][28] = '^'; }), door), { col: 28, row: 16, ch: '^', kind: 'spikes' });
  // A genuine drop (air at the landing tiles) and a hazard well away from the door: no hazard.
  assert.equal(landingHazard(roomWith(g => { g[15][28] = '.'; }), door), null);
  assert.equal(landingHazard(roomWith(g => { g[15][20] = '~'; }), door), null);
  assert.equal(landingHazard(roomWith(g => { g[15][28] = '~'; }), { side: 'T', wall: 0, a: 12, b: 15 }), null, 'top/bottom doors are not judged here');
});

test('V8-RM-1: doorLanding agrees with the real crossing on 300 seeded door-inside patterns', () => {
  let seed = 1;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const TILES = ['.', '.', '#', '#', '#', '=', '%', 'X', 'Y', 'A', 'G', '^', '~'];
  const mismatches = [];
  for (let trial = 0; trial < 300; trial++) {
    const side = pick(['L', 'R']), a = pick([2, 3, 4, 5]), span = pick([3, 4]), deep = rnd() < 0.5;
    const b = a + span - 1, wall = side === 'L' ? 0 : COLS - 1, dirC = side === 'L' ? 1 : -1, ic = wall + dirC;
    const grid = blankGrid();
    for (let k = 0; k < 5; k++) for (let r = Math.max(1, a - 2); r <= Math.min(ROWS - 2, b + 2); r++) grid[r][ic + dirC * k] = pick(TILES);
    // V9-RM-1: half the rooms are wake rooms with a P tile (repainted A1 / a separate
    // map's start room), so the differential covers the scan-before-P return spot too.
    if (rnd() < 0.5) grid[1][1] = 'P';
    // V9-COV-1: some wake rooms carry a SECOND P (bottom-right, later in reading order):
    // the game's spawn — and the judge's scan-null fallback — is the last P, not the
    // first. (Editor paint and the author gate refuse 2-P saves; the judge still
    // matches parseRoom on hand-crafted/legacy maps.)
    if (rnd() < 0.35) grid[ROWS - 2][COLS - 2] = 'P';
    const painted = grid.map(r => r.join(''));
    const door = { side, wall, a, b, deep, shutter: false };
    const { carved, predicted, crossed: didCross } = judge(painted, door);
    if (predicted !== didCross) mismatches.push({ trial, predicted, crossed: didCross, side, a, b, deep, painted, carved });
  }
  assert.deepEqual(mismatches, [], mismatches.length
    ? `first mismatch: ${JSON.stringify(mismatches[0])} (${mismatches.length} of 300)`
    : '');
});
