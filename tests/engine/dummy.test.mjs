// M2 Phase 1: stationary training dummy (target capability).
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { makeSim, defineLevel, TILE, STEP, game } from '../support/helpers.mjs';
import { hover, fire, swordPress } from '../support/helpers.mjs';
import { fireHostile } from '../../js/entities/hostile.js';
import { isTarget } from '../../js/entities/enemy.js';
import { MACHINEGUN } from '../../js/tuning.js';
import { SANDBOX } from '../../js/levels/test-room.js';

const { BAYS, FLOOR } = SANDBOX;

// Ground dummy 6 tiles right of the spawn, suspended dummy high up at col 40.
defineLevel('t_training', {
  cols: 80, rows: 40,
  solids: [[0, 0, 79, 0], [0, 0, 0, 39], [79, 0, 79, 39], [0, 36, 79, 39], [36, 20, 44, 20]],
  spawn: { x: 20 * TILE, bottom: 36 * TILE },
  enemies: [
    { x: 26 * TILE, bottom: 36 * TILE, kind: 'training' },
    { x: 40 * TILE, bottom: 26 * TILE, kind: 'training_hang' },
  ],
});

const ground = s => s.world.enemies.find(e => e.kind === 'training');
const hung = s => s.world.enemies.find(e => e.kind === 'training_hang');
const pos = e => ({ x: e.x, y: e.y });

function sim() {
  const s = makeSim('t_training');
  s.settle();
  return s;
}

// R-ANIM-13: a seeded Math.random for the machine-gun spread so the hit count is deterministic.
function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

test('training dummies have the target capability; imps do not', () => {
  const s = sim();
  assert.ok(isTarget(ground(s)) && isTarget(hung(s)));
  assert.ok(ground(s).anchored && hung(s).anchored);
  assert.equal(ground(s).hp, Infinity);
  const imp = makeSim('t_imp').world.enemies[0];
  assert.ok(!isTarget(imp));
});

test('every firearm hits the ground dummy, which never moves or dies', () => {
  for (const id of ['pistol', 'sniper', 'machinegun', 'rpg']) {
    const s = sim(), d = ground(s), at = pos(d);
    s.p.charges[id] = s.p.chargeMax[id];
    s.select(id);
    s.aimDeg(0);
    if (id === 'machinegun') { s.input.hold('fire'); s.step(60); s.input.release('fire'); } else fire(s, null, 0);
    s.step(90);
    assert.ok(d.hits >= 1, `${id} registered ${d.hits} hits`);
    assert.ok(d.damageTaken > 0);
    assert.deepEqual(pos(d), at, `${id} moved the dummy`);
    assert.equal(d.vx, 0);
    assert.equal(d.vy, 0);
    assert.ok(!d.dead);
    assert.equal(s.world.stats.targetHits, d.hits);
  }
});

test('repeated machine-gun hits are all counted, damage accumulates, dummy stays put', () => {
  const s = sim(), d = ground(s), at = pos(d);
  const realRandom = Math.random;
  Math.random = seededRandom(0x5eed); // R-ANIM-13: deterministic spread; the unseeded tail dipped below 20
  const angles = [];
  const seen = new Set();
  try {
    s.select('machinegun');
    s.aimDeg(0);
    s.input.hold('fire');
    for (let t = 0; t < 240; t++) {
      s.step(1);
      for (const b of s.world.arsenal.states.machinegun.bullets) {
        if (!seen.has(b)) { seen.add(b); angles.push(b.ang); }
      }
    }
    s.input.release('fire');
    s.step(30);
  } finally { Math.random = realRandom; }
  // R-ANIM-14 / R-DEVX-17 / R-GAMEPLAY-11 / R-PLAY-9 / R-ART-19: pin the spread from BOTH sides.
  // The configured spread must be exactly 0.07 (a narrowed 0.05 is as much a regression as a
  // doubled 0.14), and the fired rounds at seed 0x5eed must reach the configured spread while
  // staying inside it (so a code-level narrow/double change fails even when tuning is untouched).
  // The hit count is a floor (33 at this seed today): an exact count would break when unrelated
  // code starts consuming random numbers, which is not a gun regression.
  assert.ok(angles.length >= 40, `machine-gun launched ${angles.length} rounds during the burst`);
  const maxDev = Math.max(...angles.map(a => Math.abs(a)));
  assert.ok(Math.abs(MACHINEGUN.spread - 0.07) < 1e-9,
    `MG spread is pinned at 0.07 rad, neither narrowed nor widened (configured ${MACHINEGUN.spread})`);
  assert.ok(maxDev <= MACHINEGUN.spread + 1e-9,
    `MG spread stays within 0.07 rad (configured ${MACHINEGUN.spread}, max fired offset ${maxDev})`);
  assert.ok(maxDev >= 0.065 && maxDev <= 0.071,
    `seeded MG burst reaches the 0.07 rad spread (max fired offset ${maxDev}, seed 0x5eed)`);
  assert.ok(maxDev > 0, `rounds actually spread (max offset ${maxDev})`);
  assert.ok(d.hits >= 25, `seeded MG burst hit ${d.hits} times`);
  assert.ok(Math.abs(d.damageTaken - d.hits * MACHINEGUN.damage) < 1e-9);
  assert.equal(s.world.stats.targetDamage, d.damageTaken);
  assert.deepEqual(pos(d), at);
});

test('an RPG rocket that hits a dummy does not launch the player (not terrain)', () => {
  const s = sim();
  s.p.x = ground(s).x - 20;
  s.settle();
  fire(s, 'rpg', 0);
  s.step(30);
  assert.equal(s.world.lastBlast.cause, 'enemy');
  assert.equal(s.world.lastBlast.moved, false);
  assert.ok(s.p.grounded);
});

test('ground sword slash hits without moving the dummy; air hit refreshes resources', () => {
  const s = sim(), d = ground(s), at = pos(d);
  s.place(d.x - 6, 36 * TILE);
  s.settle();
  swordPress(s, 0);
  s.step(30);
  assert.equal(d.hits, 1);
  assert.deepEqual(pos(d), at);

  const a = sim(), h = hung(a);
  hover(a, h.x - 4, h.y + h.h + 4);
  a.p.airJumps = 0;
  a.p.charges.sword = 0;
  a.world.sword.cooldown = 0;
  swordPress(a, 0);
  a.step(20);
  assert.ok(h.hits >= 1);
  assert.equal(a.p.airJumps, 1, 'air jump refreshed');
  assert.ok(a.p.charges.sword >= 1, 'dash refreshed');
  assert.deepEqual(pos(h), { x: h.spawnX, y: h.spawnY });
});

test('pogo off a suspended dummy bounces the player and repeats', () => {
  const s = sim(), h = hung(s);
  hover(s, h.x + h.w / 2, h.y - 6);
  let pogos = 0;
  for (let t = 0; t < 600 && pogos < 3; t++) {
    const p = s.p, feet = p.y + p.h;
    if (p.vy > 0 && h.y - feet < 10 && h.y - feet > -2 && s.world.sword.cooldown <= 0) {
      s.aimDeg(90);
      s.input.tap('sword');
    }
    s.step(1);
    pogos = s.world.stats.pogos;
  }
  assert.equal(pogos, 3);
  assert.equal(h.hits, 3);
  assert.deepEqual(pos(h), { x: h.spawnX, y: h.spawnY });
});

test('hook treats a dummy as an anchor: pulls the player, never drags the dummy', () => {
  const s = sim(), d = ground(s), at = pos(d);
  s.select('hook');
  const c = { x: d.x + d.w / 2, y: d.y + d.h / 2 }, pc = s.center();
  s.aim(c.x - pc.x, c.y - pc.y);
  s.input.tap('fire');
  let latched = false;
  for (let t = 0; t < 60; t++) {
    s.step(1);
    if (s.world.arsenal.states.hook.hook?.state === 'latched') latched = true;
    assert.ok(!d.grabbed);
  }
  assert.ok(latched, 'hook latched on the dummy');
  assert.ok(s.center().x > pc.x + 20, 'player pulled toward the dummy');
  assert.deepEqual(pos(d), at);
});

test('reflected orbs damage a dummy without moving it', () => {
  const s = sim(), d = ground(s), at = pos(d);
  fireHostile(s.world, d, d.x - 30, d.y + 6, 200, 0);
  const o = s.world.hostiles.at(-1);
  o.owner = 'player';
  s.step(30);
  assert.equal(d.hits, 1);
  assert.equal(s.world.stats.reflectedHits, 1);
  assert.deepEqual(pos(d), at);
});

test('dev reset clears per-dummy counters', () => {
  const s = sim(), d = ground(s);
  fire(s, 'pistol', 0);
  s.step(60);
  assert.ok(d.hits > 0);
  game.resetTargets(s.world);
  assert.equal(d.hits, 0);
  assert.equal(d.damageTaken, 0);
  assert.equal(s.world.stats.targetHits, 0);
});

test('station I: every dummy is a target; a pogo chain across the pit hits all three', () => {
  const s = makeSim('test');
  const inI = s.world.enemies.filter(e => e.x > BAYS.I * TILE && e.x < BAYS.J * TILE && e.kind !== 'turret');
  assert.equal(inI.length, 8);
  assert.ok(inI.every(e => e.target));
  assert.equal(inI.filter(e => e.kind === 'training').length, 1);
  // Run off the left edge holding right and jump, then pogo each dummy along the row.
  const pit = inI.filter(e => e.x > (BAYS.I + 31) * TILE).sort((a, b) => a.x - b.x);
  assert.equal(pit.length, 3);
  s.place((BAYS.I + 27) * TILE, FLOOR * TILE);
  s.settle();
  s.input.hold('right');
  s.until(t => t.p.x + t.p.w / 2 > (BAYS.I + 29) * TILE, 200);
  s.input.hold('jump');
  for (let t = 0; t < 900; t++) {
    const p = s.p, cx = p.x + p.w / 2, feet = p.y + p.h;
    const d = pit.find(e => Math.abs(e.x + e.w / 2 - cx) < 12 && e.y - feet > -2 && e.y - feet < 14);
    if (!p.grounded && p.vy > 0 && d && s.world.sword.cooldown <= 0) { s.aimDeg(90); s.input.tap('sword'); }
    s.step(1);
    if (pit.every(e => e.hits > 0)) break;
  }
  assert.deepEqual(pit.map(e => e.hits > 0), [true, true, true], `pit dummy hits ${pit.map(e => e.hits)}`);
});

test('training dummy art: idle + hit-flash frames, consistent sizes, valid palette keys', () => {
  const ctx = { window: {} };
  vm.runInNewContext(readFileSync(new URL('../../js/sprites/base.js', import.meta.url), 'utf8'), ctx);
  for (const [key, h] of [['enemy_training', 20], ['enemy_training_hang', 16]]) {
    const sp = ctx.window.SPRITES[key];
    assert.equal(sp.frames.length, 2, key);
    for (const fr of sp.frames) {
      assert.equal(fr.length, h, key);
      for (const row of fr) {
        assert.equal(row.length, 12, key);
        for (const ch of row) assert.ok(ch in sp.palette, `${key} uses ${ch}`);
      }
    }
  }
});
