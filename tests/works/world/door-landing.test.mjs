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
import { worksSim } from '../../support/works-kit.mjs';
import { ROOMS, DOOR_TABLE } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { carvedLines, doorLanding } from '../../../js/works/world/door-carve.js';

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

// The real crossing, doors.test.mjs style: place just inside, hold toward the door, step.
function crossed(carved, door) {
  const A = `ZW10A${n}`, B = `ZW10B${n}`; n++;
  const other = blankGrid();
  for (let r = door.a; r <= door.b; r++) other[r][door.side === 'L' ? COLS - 1 : 0] = '.';
  const omap = other.map(r => r.join(''));
  ROOMS[B] = { name: B, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: carved };
  ROOMS[A] = { name: A, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: omap };
  const opp = door.side === 'L' ? 'R' : 'L';
  DOOR_TABLE[B] = [{ to: A, side: door.side, wall: door.wall, a: door.a, b: door.b, deep: door.deep }];
  DOOR_TABLE[A] = [{ to: B, side: opp, wall: opp === 'L' ? 0 : COLS - 1, a: door.a, b: door.b, deep: door.deep }];
  RECTS[B] = [[95000 + n * 2, 40, 1, 1]];
  RECTS[A] = [[95000 + n * 2 + (door.side === 'L' ? -1 : 1), 40, 1, 1]];
  const ic = door.wall + (door.side === 'L' ? 1 : -1);
  const sim = worksSim(B);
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
    const painted = grid.map(r => r.join(''));
    const door = { side, wall, a, b, deep, shutter: false };
    const { carved, predicted, crossed: didCross } = judge(painted, door);
    if (predicted !== didCross) mismatches.push({ trial, predicted, crossed: didCross, side, a, b, deep, painted, carved });
  }
  assert.deepEqual(mismatches, [], mismatches.length
    ? `first mismatch: ${JSON.stringify(mismatches[0])} (${mismatches.length} of 300)`
    : '');
});
