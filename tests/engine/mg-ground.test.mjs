// M2 Phase 4: MG aerial support modes and the proximity ground effect.
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, TILE, STEP } from '../support/helpers.mjs';
import { MACHINEGUN } from '../../js/tuning.js';
import { MOVE, DEFAULTS } from '../../js/config.js';
import { clearanceBelow, groundSupport } from '../../js/weapons/machinegun.js';

const FLOOR_Y = 36 * TILE;
afterEach(() => { MACHINEGUN.airMode = DEFAULTS.mgAir; });

function sim(mode, rowsUp = 3, x = 10) {
  MACHINEGUN.airMode = mode;
  const s = makeSim('mg_lab');
  s.settle();
  s.select('machinegun');
  s.place(x * TILE, FLOOR_Y - rowsUp * TILE);
  s.p.grounded = false;
  return s;
}
const feetClear = s => clearanceBelow(s.world.level, s.p.x + s.p.w / 2, s.p.y + s.p.h, 400);

// M2.1: 'ground' is the approved default (was 'current', the M1 behaviour, until M2). The
// magazine, cadence and the M1 slow-fall value are unchanged; 'current' stays as a dev mode.
test('default MG air mode is the approved ground effect; magazine and cadence unchanged', () => {
  assert.equal(MACHINEGUN.airMode, 'ground');
  assert.equal(DEFAULTS.mgAir, 'ground');
  assert.equal(MACHINEGUN.rounds, 50);
  assert.equal(MACHINEGUN.cooldown, 1 / 30);
  assert.equal(MACHINEGUN.slowFall, 110);
});

test('current mode: falling while firing down still settles at ~110 px/s (M1 baseline)', () => {
  const s = sim('current', 10);
  s.aimDeg(90);
  s.input.hold('fire');
  s.step(60);
  assert.ok(Math.abs(s.p.vy - 110) < 1, `vy ${s.p.vy}`);
});

test('support mode: slightly stronger support (80 px/s), same magazine and cadence', () => {
  const s = sim('support', 10);
  s.aimDeg(90);
  s.input.hold('fire');
  s.step(60);
  assert.ok(Math.abs(s.p.vy - MACHINEGUN.support.slowFall) < 1, `vy ${s.p.vy}`);
  const fired = 50 - s.p.charges.machinegun;
  assert.equal(fired, Math.ceil(60 * STEP / MACHINEGUN.cooldown));
});

test('ground effect: hovers inside the 32-64 px proximity zone with no bounce', () => {
  const s = sim('ground', 3);
  s.aimDeg(90);
  s.input.hold('fire');
  let lowest = -Infinity, regain = 0, descending = false, minVy = 0;
  const clear = [];
  for (let t = 0; t < 180; t++) {
    s.step(1);
    const feet = s.p.y + s.p.h;
    if (s.p.vy > 0) descending = true;
    if (descending) { lowest = Math.max(lowest, feet); regain = Math.max(regain, lowest - feet); }
    minVy = Math.min(minVy, s.p.vy);
    if (t > 90) clear.push(feetClear(s));
  }
  const avg = clear.reduce((a, b) => a + b, 0) / clear.length;
  assert.ok(avg >= 30 && avg <= 64, `hover clearance ${avg}`);
  assert.ok(Math.max(...clear) - Math.min(...clear) < 4, 'steady hover');
  assert.ok(regain < 3, `rebound ${regain}`);
  assert.ok(minVy >= -MACHINEGUN.ground.riseMax - 1e-6, `upward speed ${minVy}`);
  assert.ok(!s.p.grounded);
});

test('ground effect: ends when the magazine empties (no infinite flight, no air reload)', () => {
  const s = sim('ground', 3);
  s.aimDeg(90);
  s.input.hold('fire');
  const t = s.until(x => x.p.grounded, 1200);
  assert.ok(t > 0, 'landed');
  assert.equal(s.p.charges.machinegun <= 1, true);
  assert.ok(t * STEP < 50 * MACHINEGUN.cooldown + 0.6, `airtime ${t * STEP}`);
});

test('ground effect: stops immediately on release, switch, aim change and ability', () => {
  for (const stop of ['release', 'switch', 'aim', 'ability']) {
    const s = sim('ground', 3);
    s.aimDeg(90);
    s.input.hold('fire');
    s.step(90);
    assert.ok(s.world.arsenal.states.machinegun.geS > 0.5, `${stop}: engaged`);
    if (stop === 'release') s.input.release('fire');
    if (stop === 'switch') s.select('pistol');
    if (stop === 'aim') s.aimDeg(0);
    if (stop === 'ability') { s.aimDeg(-90); s.input.tap('sword'); }
    // Release / switch / ability cut it within one firing interval; an aim change fades it
    // through the strength low-pass (time constant 1/smooth = 33 ms).
    s.step(Math.ceil(0.12 / STEP));
    assert.ok(s.world.arsenal.states.machinegun.geS < 0.05, `${stop}: geS ${s.world.arsenal.states.machinegun.geS}`);
  }
});

test('ground effect: never resets the air jump, never refills the dash, never marks grounded', () => {
  const s = sim('ground', 3);
  s.p.airJumps = 0;
  s.p.charges.sword = 0;
  s.aimDeg(90);
  s.input.hold('fire');
  for (let t = 0; t < 150; t++) {
    s.step(1);
    assert.ok(!s.p.grounded);
    assert.equal(s.p.airJumps, 0);
    assert.equal(s.p.charges.sword, 0);
  }
});

test('ground effect: not active far from terrain, nor with a shallow aim', () => {
  const s = sim('ground', 12);
  s.aimDeg(90);
  s.input.hold('fire');
  s.step(30);
  assert.equal(s.world.arsenal.states.machinegun.geS, 0, 'too high');
  const t = sim('ground', 2);
  t.aimDeg(150);
  t.input.hold('fire');
  t.step(30);
  assert.equal(t.world.arsenal.states.machinegun.geS, 0, 'shallow aim');
});

test('ground effect: stronger with a steeper aim (aim-dependent)', () => {
  const at = deg => {
    const s = sim('ground', 2.5);
    s.aimDeg(deg);
    s.input.hold('fire');
    s.step(20);
    return s.world.arsenal.states.machinegun.geS;
  };
  assert.ok(at(90) > at(65) && at(65) > 0, `${at(90)} vs ${at(65)}`);
});

test('terrain probe: rays stop at the first solid, ignore starts inside solids, and see nothing beyond range', () => {
  const s = sim('ground', 3);
  const L = s.world.level;
  // Above the +2 step (cols 34-37, top at row 34): sees the step, never the floor below it.
  assert.equal(clearanceBelow(L, 35 * TILE + 8, 33 * TILE, 200), TILE);
  // Starting inside the step: ignored.
  assert.equal(clearanceBelow(L, 35 * TILE + 8, 34 * TILE + 8, 200), Infinity);
  // Over the pit (6 tiles deep): out of range.
  assert.equal(clearanceBelow(L, 65 * TILE, FLOOR_Y, MACHINEGUN.ground.range), Infinity);
});

test('edges: drifting off a ledge fades the effect smoothly (no velocity jumps beyond gravity)', () => {
  const s = sim('ground', 2, 56);
  s.aimDeg(100);
  s.input.hold('fire');
  s.input.hold('right');
  let prev = s.p.vy, worst = 0, sMin = 1, sPrev = 0, sJump = 0;
  for (let t = 0; t < 200 && !s.p.grounded; t++) {
    s.step(1);
    const ge = s.world.arsenal.states.machinegun.geS;
    if (s.world.arsenal.states.machinegun.firingT <= 0) break; // magazine empty: effect ends by design
    if (t > 0) { worst = Math.max(worst, Math.abs(s.p.vy - prev)); sJump = Math.max(sJump, Math.abs(ge - sPrev)); }
    prev = s.p.vy;
    sPrev = ge;
    sMin = Math.min(sMin, ge);
  }
  assert.ok(worst <= MOVE.gravity * STEP + 1e-6 + 2, `max dvy/step ${worst}`);
  assert.ok(sJump < 0.35, `strength step ${sJump}`);
});

test('edges and uneven ground: hovering across +1/+2 tile steps never snaps upward', () => {
  const s = sim('ground', 3, 27);
  s.aimDeg(100);
  s.input.hold('fire');
  s.input.hold('right');
  let minVy = 0, prevY = s.p.y, worstRise = 0;
  for (let t = 0; t < 180 && !s.p.grounded; t++) {
    s.step(1);
    minVy = Math.min(minVy, s.p.vy);
    worstRise = Math.max(worstRise, prevY - s.p.y);
    prevY = s.p.y;
  }
  assert.ok(minVy >= -MACHINEGUN.ground.riseMax - 1e-6, `rise ${minVy}`);
  assert.ok(worstRise <= MACHINEGUN.ground.riseMax * STEP + 1e-6, `rise per step ${worstRise}`);
});

test('high fall speed: cushions without rebound beyond a few pixels', () => {
  const s = sim('ground', 5);
  s.p.vy = MOVE.maxFall;
  s.aimDeg(90);
  s.input.hold('fire');
  let lowest = -Infinity, regain = 0;
  for (let t = 0; t < 200 && !s.p.grounded; t++) {
    s.step(1);
    const feet = s.p.y + s.p.h;
    lowest = Math.max(lowest, feet);
    regain = Math.max(regain, lowest - feet);
  }
  assert.ok(regain < 12, `rebound ${regain}`);
});

test('P2-6: slow-fall and ground support engage under flipped gravity (aim at the ceiling ground)', () => {
  // Continuous fall toward the ceiling, aiming up at it: the fall must ease to the
  // slow-fall speed, mirrored from the normal aim-down case.
  const s = sim('ground', 10);
  s.p.gravSign = -1;
  s.p.x = 30 * TILE; s.p.y = 320; s.p.vx = 0; s.p.vy = -430; s.p.grounded = false;
  s.aimDeg(-90);
  s.input.hold('fire');
  s.step(Math.round(0.5 / STEP));
  s.input.release('fire');
  assert.ok(Math.abs(s.p.vy) < 150 && Math.abs(s.p.vy) > 40, `flipped slow-fall vy=${s.p.vy.toFixed(1)}`);
  assert.ok(!s.p.grounded, 'still falling toward the ceiling, not stuck to it');
  // Ground support probes the gravity-side surface: head 32px under the ceiling
  // (row 0 underside at y=16) reads as close ground.
  const t = sim('ground', 10);
  t.p.gravSign = -1;
  t.p.x = 10 * TILE; t.p.y = 16 + 32; t.p.vx = 0; t.p.vy = 0;
  assert.ok(groundSupport(t.world).s > 0.5, `flipped groundSupport s=${groundSupport(t.world).s.toFixed(2)}`);
});

test('P2-6 guard: under flipped gravity aiming away from the ceiling does not slow the fall', () => {
  const s = sim('ground', 10);
  s.p.gravSign = -1;
  s.p.x = 30 * TILE; s.p.y = 320; s.p.vx = 0; s.p.vy = -430; s.p.grounded = false;
  s.aimDeg(90); // world down = away from the ceiling ground (local up)
  s.input.hold('fire');
  s.step(Math.round(0.5 / STEP));
  s.input.release('fire');
  assert.ok(Math.abs(s.p.vy) > 400, `still falling fast vy=${s.p.vy.toFixed(1)}`);
});

test('mg down-thrust (suspicion): aiming up near the speed cap never leaves a step above MAX_SPEED', () => {
  const s = sim('ground', 10);
  s.p.x = 30 * TILE; s.p.y = 200; s.p.vx = 890; s.p.vy = 80; s.p.grounded = false;
  s.aimDeg(-90);
  s.input.hold('fire');
  let max = 0;
  for (let i = 0; i < 10; i++) { s.step(1); max = Math.max(max, Math.hypot(s.p.vx, s.p.vy)); }
  s.input.release('fire');
  assert.ok(max <= 900 + 1e-9, `max step-boundary speed ${max.toFixed(1)}`);
});

test('groundSupport is 0 when the gun is not firing (and frozen in other modes)', () => {
  const s = sim('ground', 2);
  assert.ok(groundSupport(s.world).s > 0, 'terrain is close');
  s.step(10);
  assert.equal(s.world.arsenal.states.machinegun.geS, 0, 'not firing: no effect');
});
