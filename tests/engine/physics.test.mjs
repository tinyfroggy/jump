// moveBody (js/world/physics.js) and one-way planks (js/chapter/room-level.js):
// an already-overlapping body must be ejected (P1), large dt must not tunnel
// (P4), and planks must land from the gravity side when gravity is flipped (P5).
// A free body at the game's fixed 1/120 step must keep its exact old trajectory.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TILE, STEP } from '../../js/config.js';
import { Level } from '../../js/world/level.js';
import { RoomLevel } from '../../js/chapter/room-level.js';
import { moveBody, EJECT_DIAG_POP_LIMIT } from '../../js/world/physics.js';

const body = (x, y, vx, vy, extra = {}) => ({ x, y, w: 8, h: 14, vx, vy, hitX: 0, hitY: 0, grounded: false, ...extra });

// 10x6 room, borders, one vertical wall at column 5 (x 80..96).
function wallLevel() {
  return new Level({ cols: 10, rows: 6, solids: [[5, 0, 5, 5], [0, 0, 9, 0], [0, 5, 9, 5], [0, 0, 0, 5], [9, 0, 9, 5]] });
}
// 10x8 room, borders, one horizontal floor band at row 4 (y 64..80).
function floorLevel() {
  return new Level({ cols: 10, rows: 8, solids: [[0, 4, 9, 4], [0, 0, 0, 7], [9, 0, 9, 7], [0, 0, 9, 0], [0, 7, 9, 7]] });
}

test('P1: an overlapping body moving away slowly is ejected, not snapped inside the tile', () => {
  const lv = wallLevel();
  // Right edge 4px inside the wall (x 76..84), drifting away at -300px/s (2.5px/step).
  const b = body(76, 32, -300, 0);
  moveBody(lv, b, STEP);
  assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free after the step (x=${b.x})`);
  assert.equal(b.x, 69.5, 'pushed back out the side it entered (to 72), then moved away 2.5px');
  // The minimal tear case: 1px overlap at -1px/s.
  const c = body(73, 32, -1, 0);
  moveBody(lv, c, STEP);
  assert.ok(!lv.rectHitsSolid(c.x, c.y, c.w, c.h), `1px overlap ejected (x=${c.x})`);
  assert.ok(c.x < 72 && c.x > 71, 'ejected to the wall face, then drifted away a hair');
});

test('P1: an overlapping body moving toward the tile still ends free on the entry side', () => {
  const lv = wallLevel();
  const b = body(79, 32, 300, 0); // right edge 7px inside, moving in
  moveBody(lv, b, STEP);
  assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free (x=${b.x})`);
  assert.equal(b.x, 72);
});

test('P1: a body fully inside a tile, and a stationary overlapping body, are ejected', () => {
  const lv = wallLevel();
  const inside = body(84, 32, -1, 0); // x 84..92, wholly within the wall column
  moveBody(lv, inside, STEP);
  assert.ok(!lv.rectHitsSolid(inside.x, inside.y, inside.w, inside.h), `inside body ejected (x=${inside.x})`);
  const still = body(73, 32, 0, 0);
  moveBody(lv, still, STEP);
  assert.ok(!lv.rectHitsSolid(still.x, still.y, still.w, still.h), `stationary body ejected (x=${still.x})`);
});

test('P1: vertical overlap moving away is ejected upward, not embedded in the floor band', () => {
  const lv = floorLevel();
  const b = body(32, 54, 0, -300); // bottom 68, 4px inside row 4 (64..80)
  moveBody(lv, b, STEP);
  assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free (y=${b.y})`);
  assert.equal(b.y, 47.5, 'ejected to the band top (50), then moved away 2.5px');
});

test('P2-1: an embedded body is ejected pure-axis to the nearest free position', () => {
  const lv = new Level({ cols: 14, rows: 14, solids: [[4, 4, 8, 8]] }); // block x64..144 y64..144
  const b = body(100, 100, 0, 0); // centre of the block; pure-axis exits of 44px exist left/right/down
  moveBody(lv, b, STEP);
  assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free after eject (x=${b.x} y=${b.y})`);
  const dx = b.x - 100, dy = b.y - 100;
  assert.ok(dx === 0 || dy === 0, `pure-axis eject, got dx=${dx} dy=${dy}`);
  assert.equal(Math.abs(dx) + Math.abs(dy), 44, `nearest pure-axis exit is 44px, got dx=${dx} dy=${dy}`);
});

test('P1/P4 guard: a free body at the fixed step keeps its exact old trajectory', () => {
  const lv = wallLevel();
  const b = body(70, 32, 300, 0); // 2.5px step into the wall face
  moveBody(lv, b, STEP);
  assert.equal(b.x, 72, 'snapped to the wall face exactly as before');
  assert.equal(b.vx, 0);
  assert.equal(b.hitX, 1);
});

test('P4: moveBody at dt=1/30 stops at a one-tile wall instead of embedding or tunnelling', () => {
  const lv = wallLevel();
  const into = body(60, 32, 900, 0); // 30px step: old code ended embedded at x=88
  moveBody(lv, into, 1 / 30);
  assert.ok(!lv.rectHitsSolid(into.x, into.y, into.w, into.h), `free (x=${into.x})`);
  assert.equal(into.x, 72, 'stopped at the wall face');
  assert.equal(into.hitX, 1);
  const past = body(70, 32, 900, 0); // 30px step: old code tunnelled clean through to x=100
  moveBody(lv, past, 1 / 30);
  assert.ok(!lv.rectHitsSolid(past.x, past.y, past.w, past.h), `free (x=${past.x})`);
  assert.equal(past.x, 72, 'did not tunnel through');
});

test('P4: moveBody at dt=1/30 lands on a floor instead of embedding in it', () => {
  const lv = new Level({ cols: 10, rows: 8, solids: [[0, 5, 9, 5], [0, 0, 0, 7], [9, 0, 9, 7], [0, 0, 9, 0], [0, 7, 9, 7]] });
  const b = body(32, 55, 0, 900); // 30px fall onto row 5 (80..96)
  moveBody(lv, b, 1 / 30);
  assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free (y=${b.y})`);
  assert.equal(b.y, 80 - b.h, 'landed on the floor top');
  assert.equal(b.hitY, 1);
  assert.ok(b.grounded);
});

// --- one-way planks ---------------------------------------------------------

function plankLevel() {
  const rows = [];
  for (let r = 0; r < 10; r++) rows.push(r === 0 || r === 9 ? '#'.repeat(12) : `#${'.'.repeat(10)}#`);
  rows[5] = '#==========#'; // plank row y 80..96, cols 1..10
  return new RoomLevel({ id: 't', map: rows });
}

test('P5 guard: a falling body lands on a plank from above (gravity down)', () => {
  const lv = plankLevel();
  const b = body(32, 64, 0, 430);
  moveBody(lv, b, STEP);
  assert.equal(b.y + b.h, 80, 'feet on the plank top');
  assert.equal(b.vy, 0);
  assert.ok(b.grounded);
});

test('P5 guard: a body rising with gravity down jumps up through a plank', () => {
  const lv = plankLevel();
  const b = body(32, 98, 0, -430);
  for (let i = 0; i < 12; i++) moveBody(lv, b, STEP);
  assert.ok(b.y < 80, `passed up through the plank row (y=${b.y})`);
  assert.ok(!b.grounded);
});

test('P5: under flipped gravity a rising body lands on the underside of a plank', () => {
  const lv = plankLevel();
  const b = body(32, 98, 0, -430, { gravSign: -1 }); // just below the plank (80..96), rising
  for (let i = 0; i < 12 && !b.grounded; i++) moveBody(lv, b, STEP);
  assert.equal(b.y, 96, 'head against the plank underside, not through it');
  assert.equal(b.vy, 0);
  assert.equal(b.hitY, -1);
  assert.ok(b.grounded, 'standing on the flipped plank');
});

test('P5: standing on a flipped plank holds under gravity steps', () => {
  const lv = plankLevel();
  const b = body(32, 96, 0, -7.5, { gravSign: -1, grounded: true }); // head already at the underside
  moveBody(lv, b, STEP);
  assert.equal(b.y, 96);
  assert.ok(b.grounded);
});

test('P4-2: a body fully inside the bottom floor tile is ejected up onto the floor, never below the level', () => {
  const lv = new Level({ cols: 10, rows: 6, solids: [[5, 0, 5, 5], [0, 0, 9, 0], [0, 5, 9, 5], [0, 0, 0, 5], [9, 0, 9, 5]] });
  for (let y = 81; y <= 95; y++) {
    const b = body(32, y, 0, 0); // overlapping bottom row 5 (y 80..96), nearer its bottom edge for y >= 82
    moveBody(lv, b, STEP);
    assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free after eject from y=${y} (y=${b.y})`);
    assert.ok(b.y + b.h <= lv.height, `never below the level from y=${y} (bottom=${b.y + b.h}, height=${lv.height})`);
    assert.equal(b.y + b.h, 80, `ejected up onto the floor top from y=${y}`);
  }
});

test('P4-2: a body wedged in the side+bottom corner is freed inside the level, not stuck forever', () => {
  const lv = new Level({ cols: 3, rows: 3, solids: [[0, 0, 2, 0], [0, 2, 2, 2], [0, 0, 0, 2], [2, 0, 2, 2]] });
  const b = body(44, 34, -110, 0); // partly beyond the right edge, overlapping right + bottom borders
  assert.ok(lv.rectHitsSolid(b.x, b.y, b.w, b.h), 'starts embedded');
  for (let i = 0; i < 12; i++) {
    b.vx = -110; b.vy = 0; // fresh input attempt each step
    moveBody(lv, b, STEP);
    assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free at step ${i} (x=${b.x}, y=${b.y})`);
    assert.ok(b.x >= 0 && b.x + b.w <= lv.width && b.y >= 0 && b.y + b.h <= lv.height,
      `inside the level at step ${i} (x=${b.x}, y=${b.y})`);
  }
  for (const [vx, vy] of [[0, -290], [110, 0], [0, 430]]) {
    const c = body(b.x, b.y, vx, vy);
    moveBody(lv, c, STEP);
    assert.ok(!lv.rectHitsSolid(c.x, c.y, c.w, c.h), `free after velocity (${vx},${vy})`);
  }
});

test('P4-2: below the last row is free whatever the column (sandbox Level ordering)', () => {
  const lv = new Level({ cols: 10, rows: 6, solids: [] });
  assert.equal(lv.isSolidTile(999, 6), false, 'below the level in an outside column is free');
  assert.equal(lv.isSolidTile(-5, 99), false, 'below the level in a negative column is free');
  assert.equal(lv.isSolidTile(999, 5), true, 'level rows keep their outside-column wall');
});

test('P5-1: a crumble under the head cracks under flipped gravity (ceiling crumbles break)', () => {
  const map = [
    '############',
    '#%%%%......#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..........#',
    '#..%%%%....#',
    '############',
  ];
  const trial = flipped => {
    const lv = new RoomLevel({ id: 't', map });
    const b = body(52, flipped ? 32 : 96 - 14, 0, 0, { gravSign: flipped ? -1 : 1 });
    for (let k = 0; k < 240; k++) { // 2 s standing on the crumble surface
      b.vy = flipped ? -7.5 : 7.5;
      moveBody(lv, b, STEP);
      if (b.grounded || b.touchL || b.touchR) lv.touchCrumbles(b);
      lv.updateCrumbles(STEP, [b]);
    }
    return lv;
  };
  const normal = trial(false);
  assert.equal(normal.solid[6 * 12 + 3], 0, 'control: the floor crumble broke under normal gravity');
  const flippedLv = trial(true);
  assert.equal(flippedLv.solid[1 * 12 + 3], 0, 'the ceiling crumble broke under flipped gravity');
  const ceil = flippedLv.crumbles.get(1 * 12 + 3);
  assert.equal(ceil.state, 'gone', `ceiling crumble is gone, not idle (state=${ceil.state})`);
});

test('P5-3: a corner-wedged body is ejected by the diagonal search within the candidate bound', () => {
  const bordered = (cols, rows) => new Level({ cols, rows, solids: [[0, 0, cols - 1, 0], [0, rows - 1, cols - 1, rows - 1], [0, 0, 0, rows - 1], [cols - 1, 0, cols - 1, rows - 1]] });
  for (const [cols, rows] of [[210, 17], [120, 40]]) {
    const lv = bordered(cols, rows);
    const b = body(0, 0, 0, 0); // wedged where the top and left borders meet
    assert.ok(lv.rectHitsSolid(b.x, b.y, b.w, b.h), 'starts wedged in the corner');
    const stats = {};
    moveBody(lv, b, STEP, stats);
    assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free after eject (${cols}x${rows})`);
    assert.equal(b.x, 16, `diagonal exit reached (${cols}x${rows})`);
    assert.equal(b.y, 16, `diagonal exit reached (${cols}x${rows})`);
    // Deterministic algorithmic guard (DEVX-6): the diagonal walk visits only a handful of
    // candidates, never builds/sorts the ~200k pair space (the old wall-clock flake).
    assert.equal(stats.ejectCalls, 1, 'one eject search');
    assert.ok(stats.diagPops > 0 && stats.diagPops <= EJECT_DIAG_POP_LIMIT, `diagonal pops ${stats.diagPops} within ${EJECT_DIAG_POP_LIMIT}`);
    assert.ok(stats.rectChecks < 1000, `candidate collision checks ${stats.rectChecks} < 1000`);
  }
});

test('P6-3: eject with no in-bounds free spot stops at the diagonal pop bound', () => {
  // Fully solid levels have no free in-bounds spot for the body at all, so every
  // diagonal pair is a miss; the search must stop at the deterministic candidate
  // bound and fall through to the out-of-bounds last resort instead of walking the
  // whole ~(2*reach)^2 pair space.
  for (const [cols, rows] of [[120, 40], [210, 17]]) {
    const lv = new Level({ cols, rows, solids: [[0, 0, cols - 1, rows - 1]] });
    const b = body(cols * 8, rows * 8, 0, 0);
    assert.ok(lv.rectHitsSolid(b.x, b.y, b.w, b.h), 'starts embedded');
    const stats = {};
    moveBody(lv, b, STEP, stats);
    assert.equal(stats.ejectCalls, 1, 'one eject search');
    assert.equal(stats.diagPops, EJECT_DIAG_POP_LIMIT, `diagonal walk stops exactly at the ${EJECT_DIAG_POP_LIMIT}-pop bound`);
    assert.ok(stats.rectChecks < 4 * EJECT_DIAG_POP_LIMIT, `bounded collision checks (${stats.rectChecks})`);
    assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free after the last-resort eject (x=${b.x}, y=${b.y})`);
  }
});

test('P5 guard: under flipped gravity a body moving down away from a plank does not land on it', () => {
  const lv = plankLevel();
  const b = body(32, 98, 0, 430, { gravSign: -1 });
  moveBody(lv, b, STEP);
  assert.ok(b.y > 98, `moved away downward (y=${b.y})`);
  assert.ok(!b.grounded);
});
