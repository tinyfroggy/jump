// Long randomized sessions with invariants checked on every step (spec 7.4).
import { SANDBOX } from '../../js/levels/test-room.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, STEP, TILE, game } from '../support/helpers.mjs';
import { SWORD, HITSTOP } from '../../js/tuning.js';

const ACTIONS = ['left', 'right', 'jump', 'fire', 'sword', 'release', 'prev', 'next', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5'];

// Small deterministic PRNG so failures are reproducible.
function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function fuzz(seed, seconds, check) {
  const rand = rng(seed);
  const s = makeSim('test');
  const stations = game.stations(s.world);
  game.goToStation(s.world, Math.floor(rand() * stations.length));
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    if (i % 12 === 0) {
      for (const a of ACTIONS) {
        const r = rand();
        if (r < 0.12) s.input.hold(a);
        else if (r < 0.5) s.input.release(a);
      }
      s.aimDeg(rand() * 360);
    }
    if (i % 1500 === 0 && rand() < 0.5) game.goToStation(s.world, Math.floor(rand() * stations.length));
    s.step(1);
    check(s, i);
  }
  return s;
}

function invariants(s) {
  const p = s.p, w = s.world;
  for (const v of [p.x, p.y, p.vx, p.vy]) assert.ok(Number.isFinite(v), 'finite player state');
  for (const id in p.chargeMax) {
    assert.ok(p.charges[id] >= 0 && p.charges[id] <= p.chargeMax[id], `charges.${id}=${p.charges[id]}`);
  }
  assert.ok(p.invulnT <= SWORD.invulnTime + 1e-9, 'no stale invulnerability');
  assert.ok(w.hitstop <= HITSTOP.max + 1e-9);
  assert.ok(w.hostiles.length < 30, 'bounded hostile projectiles');
  assert.ok(w.effects.particles.length <= 600, 'bounded particles');
  const st = w.arsenal.states;
  assert.ok(st.machinegun.bullets.length < 120 && st.pistol.bullets.length < 10 && st.rpg.rockets.length < 10, 'bounded shots');
  if (!p.ability) assert.equal(w.sword.dash, null, 'no orphaned sword dash');
  if (p.ability?.kind !== 'hookPull') assert.equal(st.hook.pull, null, 'no orphaned hook pull');
  const level = w.level;
  const inside = level.isSolidAt(p.x + p.w / 2, p.y + p.h / 2);
  assert.ok(!inside, `player centre inside terrain at ${p.x},${p.y}`);
}

for (const seed of [1, 2, 3, 4]) {
  test(`random play session ${seed} (60 s) keeps every invariant`, () => {
    let abilitySteps = 0, longest = 0;
    fuzz(seed, 60, (s) => {
      invariants(s);
      abilitySteps = s.p.ability ? abilitySteps + 1 : 0;
      longest = Math.max(longest, abilitySteps);
    });
    assert.ok(longest * STEP < 3, `movement ownership never sticks (longest ${longest * STEP}s)`);
  });
}

test('rapid sword mashing never repeats attacks beyond the cooldown', () => {
  const s = makeSim('tall');
  s.place(30 * TILE, 100 * TILE);
  s.p.grounded = false;
  const t0 = s.world.sword.activations;
  for (let i = 0; i < 240; i++) { s.input.tap('sword'); s.step(1); }
  const n = s.world.sword.activations - t0;
  assert.ok(n <= Math.ceil(2 / SWORD.cooldown) + 1, `${n} activations in 2 s`);
});

test('moving between levels does not leak state', () => {
  const s = makeSim('test');
  game.goToStation(s.world, 6); // deflection station
  s.step(120 * 4);
  s.input.hold('sword');
  s.step(2);
  game.loadLevel(s.world, 'tutorial');
  assert.equal(s.world.hostiles.length, 0);
  assert.equal(s.world.hitstop, 0);
  assert.equal(s.world.latched.size, 0);
  assert.equal(s.world.sword.cooldown, 0);
  assert.equal(s.world.station, null);
  game.loadLevel(s.world, 'test');
  // Bay G (deflection) still has exactly its two turrets after a reload.
  const G = SANDBOX.BAYS.G * 16, H = SANDBOX.BAYS.H * 16;
  assert.equal(s.world.enemies.filter(e => e.kind === 'turret' && e.x > G && e.x < H).length, 2);
});
