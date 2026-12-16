// Campaign 7 physics findings: P7-1 (eject teleports past the nearest free
// spot through walls) and P7-2 (MG ground hover ignores one-way planks).
import test from 'node:test';
import assert from 'node:assert/strict';
import { TILE, STEP } from '../../js/config.js';
import { RoomLevel } from '../../js/chapter/room-level.js';
import { moveBody } from '../../js/world/physics.js';
import { clearanceBelow, clearanceAbove, groundSupport } from '../../js/weapons/machinegun.js';
import { ROOMS } from '../../js/works/rooms.js';

const body = (x, y, vx, vy, extra = {}) => ({ x, y, w: 8, h: 14, vx, vy, hitX: 0, hitY: 0, grounded: false, ...extra });

test('P7-1: a corner-wedged body is ejected to the nearest free spot, diagonally, not through the wall arm', () => {
  // Vertical wall col 5 rows 1..11 meets horizontal wall row 11 cols 1..14.
  const rows = [];
  for (let r = 0; r < 17; r++) {
    let s = '';
    for (let c = 0; c < 24; c++) s += (r === 0 || r === 16 || c === 0 || c === 23 || (c === 5 && r >= 1 && r <= 11) || (r === 11 && c >= 1 && c <= 14)) ? '#' : '.';
    rows.push(s);
  }
  const lv = new RoomLevel({ id: 'wedge', map: rows });
  const b = body(74, 164, 0, 0); // overlaps the junction by 2px each way
  assert.ok(lv.rectHitsSolid(b.x, b.y, b.w, b.h), 'starts embedded');
  // Brute-force nearest free spot is 4px away diagonally (up-left); the nearest
  // pure-axis exit is 28px straight down, through the horizontal wall arm.
  moveBody(lv, b, STEP);
  assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free after eject (x=${b.x} y=${b.y})`);
  assert.equal(Math.abs(b.x - 74) + Math.abs(b.y - 164), 4, `smallest displacement wins (x=${b.x} y=${b.y})`);
  assert.equal(b.x, 72);
  assert.equal(b.y, 162);
});

test('P7-1: in shipped room A8 an embedded body is not teleported 216px through terrain for a 14px exit', () => {
  const map = ROOMS.A8.map.map(l => l.replace(/H/g, '#').replace(/:/g, '.'));
  const lv = new RoomLevel({ id: 'A8', map });
  const b = body(896, 184, 0, 0);
  assert.ok(lv.rectHitsSolid(b.x, b.y, b.w, b.h), 'starts embedded');
  moveBody(lv, b, STEP);
  assert.ok(!lv.rectHitsSolid(b.x, b.y, b.w, b.h), `free after eject (x=${b.x} y=${b.y})`);
  assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= lv.width && b.y + b.h <= lv.height, 'stays in bounds');
  assert.equal(Math.abs(b.x - 896) + Math.abs(b.y - 184), 14, `nearest free spot is 14px away (x=${b.x} y=${b.y})`);
});

// --- P7-2: MG ground hover over one-way planks ----------------------------

// 12 rows, borders, one row-8 surface row (plank or solid) cols 5..12, pit below.
function surfaceLevel(ch) {
  const rows = [];
  for (let r = 0; r < 12; r++) {
    let s = '';
    for (let c = 0; c < 20; c++) s += (r === 0 || r === 11 || c === 0 || c === 19) ? '#' : (r === 8 && c >= 5 && c <= 12 ? ch : '.');
    rows.push(s);
  }
  return new RoomLevel({ id: 'mg', map: rows });
}

test('P7-2: MG ground support counts a one-way plank below the feet, like solid ground', () => {
  for (const ch of ['#', '=']) {
    const lv = surfaceLevel(ch);
    const p = { x: 8 * TILE, y: 8 * TILE - 14 - 20, w: 8, h: 14, gravSign: 1 }; // feet 20px above row 8
    assert.equal(clearanceBelow(lv, 8 * TILE + 4, p.y + p.h, 60), 20, `over '${ch}'`);
    assert.equal(groundSupport({ player: p, level: lv }).s, 1, `groundSupport over '${ch}'`);
  }
});

test('P7-2: under flipped gravity MG ground support counts the underside of a plank overhead', () => {
  for (const ch of ['#', '=']) {
    const lv = surfaceLevel(ch);
    // Head 20px below the row-8 underside (y=144); the ceiling row is the ground.
    const p = { x: 8 * TILE, y: 144 + 20, w: 8, h: 14, gravSign: -1 };
    assert.equal(clearanceAbove(lv, 8 * TILE + 4, p.y, 60), 20, `under '${ch}'`);
    assert.equal(groundSupport({ player: p, level: lv }).s, 1, `flipped groundSupport under '${ch}'`);
  }
});

test('P7-2 guard: a plank does not count when the feet are already inside or below its tile', () => {
  const lv = surfaceLevel('=');
  // Feet inside the plank tile (y 128..144): falling through, so the next solid
  // below (bottom border top at y=176) is the clearance, not the plank top behind.
  assert.equal(clearanceBelow(lv, 8 * TILE + 4, 136, 60), 40, 'inside the plank tile');
  // Feet below the plank with only a short range: the plank overhead is not ground below.
  assert.equal(clearanceBelow(lv, 8 * TILE + 4, 154, 10), Infinity, 'below the plank, out of range of the border');
});
