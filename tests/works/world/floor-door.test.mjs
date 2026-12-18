// A side door on a floor keeps that floor (V5-beginner-1), so two rooms joined by one can have
// floors a tile apart. Walking through either way must put the hero on the floor, not in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { TILE } from '../../support/harness.mjs';
import { ROOMS, DOOR_TABLE } from '../../../js/works/rooms.js';
import { RECTS, CW, CH } from '../../../js/works/world/layout.js';
import { carvedLines } from '../../../js/works/world/door-carve.js';

// Two one-screen rooms side by side joined by a door ending on row 15. `floor` is the first rock row.
const painted = floor => Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) =>
  (r === 0 || c === 0 || c === CW - 1 || r >= floor ? '#' : '.')).join(''));
// Fresh ids each time: the game keeps what it has read of a room.
const made = [];
function join(leftFloor, rightFloor, a = 12) {
  const n = made.length / 2, L = `ZFL${n}`, R = `ZFR${n}`;
  made.push(L, R);
  const door = (side, to) => ({ side, wall: side === 'R' ? CW - 1 : 0, a, b: 15, shutter: false, deep: true, to });
  for (const [id, floor, x, d] of [[L, leftFloor, 40, door('R', R)], [R, rightFloor, 41, door('L', L)]]) {
    ROOMS[id] = { name: id, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: carvedLines(painted(floor), [d]) };
    DOOR_TABLE[id] = [d];
    RECTS[id] = [[x, 40, 1, 1]];
  }
  return [L, R];
}
test.after(() => { for (const id of made) { delete ROOMS[id]; delete DOOR_TABLE[id]; delete RECTS[id]; } });

// V6-beginner-2: a floor two or more rows thick inside the opening is just as much the floor as a
// one-row floor: every row of it survives the carve, for any door size, side and thickness. A
// floor only a tile thick (levels with the door's bottom row) is the V5-beginner-1 case.
test('floor door: a thick floor survives any door size and side (V6-beginner-2)', () => {
  for (const size of [2, 3, 4, 6, 9]) for (const a of [3, 6, 9, 12]) for (const up of [0, 1, 2, 3]) for (const side of ['L', 'R']) {
    const floor = a + size - 1 - up;
    if (floor < 2 || floor >= CH || a + size - 1 >= CH) continue; // the door stays inside the room
    const door = { side, wall: side === 'L' ? 0 : CW - 1, a, b: a + size - 1, shutter: false, deep: true };
    const built = carvedLines(painted(floor), [door]);
    for (let r = floor; r < CH; r++) for (let c = 1; c < CW - 1; c++)
      assert.equal(built[r][c], '#', `${side} door rows ${a}-${a + size - 1}, floor from ${floor}: ${c},${r} kept`);
  }
});

test('floor door: walking through lands on the neighbour’s floor, whether it is level, higher or lower', () => {
  for (const [from, to] of [[15, 15], [16, 15], [15, 16], [15, 14], [14, 15], [14, 14]]) for (const dir of ['right', 'left']) {
    const ids = dir === 'right' ? join(from, to) : join(to, from);
    const [src, dst] = dir === 'right' ? ids : ids.reverse();
    const tag = `${dir}, floor row ${from} to ${to}`;
    const s = worksSim(src);
    s.place((dir === 'right' ? CW - 4 : 3) * TILE + TILE / 2, from * TILE);
    s.input.hold(dir);
    const n = s.until(x => x.run.roomId !== src, 240);
    s.input.release(dir);
    assert.ok(n >= 0 && s.run.roomId === dst, `${tag}: crossed`);
    assert.equal(s.world.level.rectHitsSolid(s.p.x, s.p.y, s.p.w, s.p.h), false, `${tag}: not inside rock`);
    s.step(90);
    assert.equal(s.run.roomId, dst, `${tag}: not sent back`);
    assert.equal(Math.round(s.p.y + s.p.h), to * TILE, `${tag}: standing on the floor`);
  }
});

test('floor door: the smallest door on a floor, one tile of passage above it, is still walkable', () => {
  const [src, dst] = join(15, 15, 14);
  const s = worksSim(src);
  s.place((CW - 4) * TILE + TILE / 2, 15 * TILE);
  s.input.hold('right');
  const n = s.until(x => x.run.roomId !== src, 240);
  s.step(30);
  s.input.release('right');
  assert.ok(n >= 0 && s.run.roomId === dst, 'crossed');
  assert.ok(s.p.x > 2 * TILE, 'and walked on into the room');
  assert.equal(Math.round(s.p.y + s.p.h), 15 * TILE, 'on the floor');
});
