import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, settled, swordPress, orbFromRight, gap, STEP, TILE } from '../support/helpers.mjs';
import { SWORD, DEFLECT, HITSTOP } from '../../js/tuning.js';
import { addHitstop } from '../../js/world/hitstop.js';
import { SANDBOX } from '../../js/levels/test-room.js';

// Standing player facing right with no dash charge, so a slash never moves the player.
function stand(aimDeg = 0) {
  const s = settled();
  s.p.charges.sword = 0;
  s.p.chargeT.sword = -100; // keep it empty for the whole test
  s.aimDeg(aimDeg);
  return s;
}

function runUntilResolved(s, orb, max = 240) {
  for (let i = 0; i < max && !orb.dead && orb.owner === 'enemy'; i++) s.step(1);
}

test('a slash timed just before contact reflects the orb back at its source, faster', () => {
  const s = stand();
  const { orb, turret } = orbFromRight(s, 40);
  s.until(() => gap(s, orb) < 12, 240);
  swordPress(s);
  assert.equal(s.world.stats.deflects, 1);
  assert.equal(s.world.stats.hits, 0);
  assert.equal(orb.owner, 'player', 'ownership changes');
  assert.ok(orb.vx > 0, 'flies back toward the turret');
  assert.ok(Math.abs(Math.hypot(orb.vx, orb.vy) - 150 * DEFLECT.speedScale) < 1e-6);
  // It comes back and hits the turret.
  s.until(() => orb.dead, 600);
  assert.equal(s.world.stats.reflectedHits, 1);
  assert.ok(turret.stunT > 0);
});

test('an early slash (window over before the orb arrives) does not reflect', () => {
  const s = stand();
  const { orb } = orbFromRight(s, 80);
  swordPress(s); // orb travels only 15 px during the 100 ms window
  runUntilResolved(s, orb);
  assert.equal(s.world.stats.deflects, 0);
  assert.equal(s.world.stats.hits, 1);
});

test('a late slash (after contact) does not reflect', () => {
  const s = stand();
  const { orb } = orbFromRight(s, 30);
  s.until(() => orb.dead, 240);
  assert.equal(s.world.stats.hits, 1);
  swordPress(s);
  s.step(30);
  assert.equal(s.world.stats.deflects, 0);
});

test('slashing the wrong way does not reflect', () => {
  const s = stand(180);
  const { orb } = orbFromRight(s, 40);
  s.until(() => gap(s, orb) < 12, 240);
  swordPress(s);
  runUntilResolved(s, orb);
  assert.equal(s.world.stats.deflects, 0);
  assert.equal(s.world.stats.hits, 1);
});

test('invulnerability alone only evades, it never reflects', () => {
  const s = stand();
  const { orb } = orbFromRight(s, 30);
  s.p.invulnT = 1;
  s.step(60);
  assert.equal(s.world.stats.deflects, 0);
  assert.equal(s.world.stats.hits, 0);
  assert.equal(s.world.stats.evades, 1);
  assert.equal(orb.owner, 'enemy');
  // Once evaded it cannot hurt the player later either.
  s.p.invulnT = 0;
  s.step(60);
  assert.equal(s.world.stats.hits, 0);
});

test('an orb is reflected at most once', () => {
  const s = stand();
  const { orb } = orbFromRight(s, 40);
  s.until(() => gap(s, orb) < 12, 240);
  swordPress(s);
  for (let i = 0; i < Math.round(SWORD.slashTime / STEP) + 5; i++) s.step(1);
  assert.equal(s.world.stats.deflects, 1);
  assert.equal(orb.owner, 'player');
});

test('deflection wins over damage when both happen on the same step', () => {
  // The orb already overlaps the body's front edge (hit radius 3): without a slash it hurts...
  const c = stand();
  orbFromRight(c, 6);
  c.step(1);
  assert.equal(c.world.stats.hits, 1);
  // ...and with a slash on that same step the deflection is resolved first.
  const s = stand();
  orbFromRight(s, 6);
  s.input.tap('sword');
  s.step(1);
  assert.equal(s.world.stats.deflects, 1);
  assert.equal(s.world.stats.hits, 0);
});

test('fast orbs cannot tunnel through the sword or the body', () => {
  const s = stand();
  const { orb } = orbFromRight(s, 40, 3000); // 25 px per step
  swordPress(s);
  assert.equal(s.world.stats.deflects, 1, 'caught inside the arc by substeps');
  void orb;
  const t = stand();
  orbFromRight(t, 40, 3000);
  t.step(4);
  assert.equal(t.world.stats.hits, 1, 'hits the 8 px body instead of skipping it');
});

test('deflection works with no dash charge (slash only)', () => {
  const s = stand();
  assert.equal(s.p.charges.sword, 0);
  const { orb } = orbFromRight(s, 40);
  s.until(() => gap(s, orb) < 12, 240);
  swordPress(s);
  assert.equal(s.world.stats.deflects, 1);
  assert.equal(s.p.ability, null, 'no dash happened');
});

test('a dash through an orb is a dodge, not a deflection, once the window has passed', () => {
  const s = stand();
  s.p.charges.sword = 1;
  const { orb } = orbFromRight(s, 70);
  s.aimDeg(180); // dash away... then the orb catches up after the window
  swordPress(s);
  s.step(200);
  assert.equal(s.world.stats.deflects, 0);
  void orb;
});

test('hitstop freezes the simulation but keeps presses for afterwards', () => {
  const s = settled();
  addHitstop(s.world, 0.05);
  const t0 = s.world.t, cd = s.world.sword.cooldown, y0 = s.p.y;
  s.input.tap('jump');
  s.step(1);
  assert.equal(s.world.t, t0, 'world time does not advance');
  assert.equal(s.world.sword.cooldown, cd);
  assert.equal(s.p.y, y0);
  s.until(() => s.world.hitstop <= 0, 20);
  s.step(1);
  assert.ok(s.p.vy < 0, 'the jump pressed during hitstop happens afterwards');
});

test('hitstop never stacks past its cap', () => {
  const s = settled();
  for (let i = 0; i < 10; i++) addHitstop(s.world, HITSTOP.deflect);
  assert.ok(s.world.hitstop <= HITSTOP.max + 1e-9);
  const steps = s.until(() => s.world.hitstop <= 0, 100);
  assert.ok(steps * STEP <= HITSTOP.max + STEP, 'no catch-up spike: one frozen step per tick');
});

test('turret orbs are cleaned up (no stale projectiles)', () => {
  const s = makeSim('test');
  // Stand in the deflection station (G) for 20 s and never block.
  s.place((SANDBOX.BAYS.G + 28) * TILE, SANDBOX.FLOOR * TILE);
  s.settle();
  let max = 0;
  for (let i = 0; i < 120 * 20; i++) { s.step(1); max = Math.max(max, s.world.hostiles.length); }
  assert.ok(max <= 6, `at most a handful of live orbs (${max})`);
  assert.ok(s.world.stats.hits > 5, 'the turret keeps firing');
});
