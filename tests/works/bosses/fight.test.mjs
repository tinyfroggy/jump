// Editor-made bosses (editor/bosses/): the fight timeline runner (js/works/bosses/fight.js)
// on a custom foe, its phase switches at health thresholds, a no-fight boss behaving exactly as
// before, and the save-time checks for a fight plan (tools/works/custom-apply.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { createEnemy, registerEnemyKind, enemyKindDef } from '../../../js/entities/enemy.js';
import { customFoeDef } from '../../../js/works/foes/roles.js';
import { sanitizeFight, fightNow } from '../../../js/works/bosses/fight.js';
import { BOSS_FIGHT_LIMITS } from '../../../js/works/bosses/moves.js';
import { checkFight } from '../../../tools/works/custom-apply.mjs';

const FIGHT = {
  phases: [
    { from: 1, moves: [{ move: 'shoot', n: 3, wait: 0.2 }, { move: 'charge', wait: 0.2 }] },
    { from: 0.5, moves: [{ move: 'rain', n: 3, wait: 0.2 }, { move: 'wait', n: 0.5, wait: 0.1 }] },
  ],
};
// The same registration the game makes for a custom foe (js/works/foes/roles.js), with our own glyphs.
registerEnemyKind('wk_custom9', customFoeDef({ name: 'Test Boss', base: 'charger', hp: 100, sprite: 'missing', size: 1, boss: true, air: false, fight: FIGHT }));
registerEnemyKind('wk_custom8', customFoeDef({ name: 'Plain Boss', base: 'sentry', hp: 50, sprite: 'missing', size: 2, boss: true, air: true }));

function spawnBoss(sim, kind = 'wk_custom9', atCol = 30, bottom = FEET) {
  const e = createEnemy({ kind, x: col(atCol), bottom });
  sim.world.enemies.push(e);
  return e;
}

function until(sim, pred, max = 2400) {
  for (let i = 0; i < max; i++) {
    if (pred()) return true;
    sim.step(1);
  }
  return pred();
}

test('boss fight: the timeline shoots first, then charges at the hero', () => {
  const sim = worksSim('ZF');
  const e = spawnBoss(sim);
  sim.world.damagePlayer = () => {}; // the hero here is a dummy: hits must not reset the room
  sim.place(col(20));
  const startX = e.x, startSteps = sim.steps;

  // Phase 1, move 1: shoot — orbs leave after the telegraph, aimed (vx != 0), from this boss.
  assert.ok(until(sim, () => sim.world.hostiles.some(o => o.source === e), 600), 'the boss fired');
  assert.ok(sim.steps - startSteps >= 40, 'the first shot waited for its telegraph');
  assert.ok(sim.world.hostiles.some(o => o.source === e && o.vx < 0), 'orbs aimed at the hero on the left');
  assert.equal(fightNow(e).kind, 'shoot');

  // Phase 1, move 2: charge — the boss runs left across the room toward the hero.
  let minX = e.x;
  const charged = until(sim, () => {
    minX = Math.min(minX, e.x);
    const now = fightNow(e);
    return now.kind === 'charge' && now.mode === 'move';
  }, 2400);
  assert.ok(charged, 'the timeline reached the charge move');
  assert.ok(until(sim, () => { minX = Math.min(minX, e.x); return fightNow(e).mode === 'pause' || fightNow(e).kind !== 'charge'; }, 2400), 'the charge ended');
  assert.ok(startX - minX > 80, `the boss charged left (moved ${Math.round(startX - minX)}px)`);
});

test('boss fight: dropping past a health threshold switches phase and clears its shots', () => {
  const sim = worksSim('ZF');
  const e = spawnBoss(sim);
  sim.world.damagePlayer = () => {};
  sim.place(col(20));
  const fake = { x: e.x, y: e.y, vx: 10, vy: 0, life: 5, animT: 0, owner: 'enemy', source: e, dead: false };
  sim.world.hostiles.push(fake);

  e.hp = 40; // below phase 2's start (0.5 of 100)
  sim.step(3);
  assert.equal(e.fightSt.phase, 1, 'phase 2 starts at half health');
  assert.equal(fightNow(e).kind, 'rain', 'the timeline restarted at phase 2 move 1');
  assert.ok(!sim.world.hostiles.includes(fake), 'the boss dropped its old shots on the phase change');

  // Phase 2, move 1: rain — orbs fall straight down over the hero.
  assert.ok(until(sim, () => sim.world.hostiles.some(o => o.source === e && o.vx === 0 && o.vy > 0), 1200), 'rain orbs fall');
});

test('boss fight: a boss with no fight plan is unchanged', () => {
  const sim = worksSim('ZF');
  const e = spawnBoss(sim, 'wk_custom8', 30, FEET - 80);
  assert.equal(e.fightSt, undefined, 'no timeline state is created');
  assert.equal(enemyKindDef('wk_custom8').update, enemyKindDef('sentry').update, 'it keeps the base behaviour');
  sim.place(col(24));
  assert.ok(until(sim, () => sim.world.hostiles.some(o => o.source === e), 900), 'the base sentry still fires on its own');
});

test('boss fight: the runner cleans up a wild plan instead of breaking', () => {
  assert.equal(sanitizeFight(null), null);
  assert.equal(sanitizeFight({ phases: [] }), null);
  const plan = sanitizeFight({ phases: [{ from: 1, moves: [{ move: 'fly' }, { move: 'shoot', n: 99, wait: 99 }] }] });
  assert.equal(plan.phases[0].moves[0].move, 'wait', 'an unknown move becomes a rest');
  assert.equal(plan.phases[0].moves[1].n, 6, 'counts are clamped to the catalogue');
  assert.equal(plan.phases[0].moves[1].wait, 3, 'pauses are clamped');
});

test('boss fight: sanitizeFight keeps later phase starts at/above minFrom, strictly decreasing', () => {
  const mk = arr => ({ phases: arr.map(from => ({ from, moves: [{ move: 'wait' }] })) });
  const froms = plan => sanitizeFight(plan).phases.map(p => p.from);
  // Phases that cannot stay >= minFrom while strictly decreasing are dropped, never emitted
  // at 0 or below (a phase there could never activate while the boss is alive).
  assert.deepEqual(froms(mk([1, 0, 0])), [1]);
  assert.deepEqual(froms(mk([1, 0.03, 0.02])), [1]);
  assert.deepEqual(froms(mk([1, 0.5, 0.5])), [1, 0.5, 0.45]);
  assert.deepEqual(froms(mk([0.4, 0.42, 0.41])), [1, 0.41, 0.36]);
  // Random sweep: every emitted plan satisfies the catalogue invariants.
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 500; i++) {
    const n = 2 + Math.floor(rnd() * 2);
    const out = froms(mk(Array.from({ length: n }, () => +rnd().toFixed(3))));
    assert.equal(out[0], 1, `plan ${i}: first phase at full health`);
    for (let j = 1; j < out.length; j++) {
      assert.ok(out[j] >= BOSS_FIGHT_LIMITS.minFrom, `plan ${i}: phase ${j + 1} from=${out[j]} >= minFrom ${BOSS_FIGHT_LIMITS.minFrom}`);
      assert.ok(out[j] < out[j - 1], `plan ${i}: phase ${j + 1} strictly below phase ${j}`);
    }
  }
});

test('boss fight: save-time checks accept a good plan and refuse bad ones', () => {
  const foe = (fight, boss = true) => ({ glyph: '9', boss, fight });
  const good = [];
  checkFight(foe(FIGHT), good);
  assert.deepEqual(good, []);

  const cases = [
    [foe({ phases: [{ from: 1, moves: [{ move: 'fly' }] }] }), /unknown move 'fly'/],
    [foe({ phases: [1, 0.8, 0.6, 0.4].map(from => ({ from, moves: [{ move: 'wait' }] })) }), /phase count/],
    [foe({ phases: [{ from: 0.9, moves: [{ move: 'wait' }] }] }), /first phase starts at full health/],
    [foe({ phases: [{ from: 1, moves: [{ move: 'wait' }] }, { from: 0.6, moves: [{ move: 'wait' }] }, { from: 0.7, moves: [{ move: 'wait' }] }] }), /lower health each time/],
    [foe({ phases: [{ from: 1, moves: Array.from({ length: 13 }, () => ({ move: 'wait' })) }] }), /at most 12 moves/],
    [foe({ phases: [{ from: 1, moves: [{ move: 'shoot', n: 99 }] }] }), /orbs must be 1 to 6/],
    [foe({ phases: [{ from: 1, moves: [{ move: 'hunt', n: 99 }] }] }), /seconds must be 1 to 4/],
    [foe({ phases: [{ from: 1, moves: [{ move: 'charge', n: 2 }] }] }), /takes no count/],
    [foe({ phases: [{ from: 1, moves: [{ move: 'wait', wait: 9 }] }] }), /pause after must be 0 to 3/],
    [foe(FIGHT, false), /only a boss can have a fight plan/],
  ];
  for (const [f, want] of cases) {
    const errors = [];
    checkFight(f, errors);
    assert.ok(errors.some(e => want.test(e)), `${want}: ${errors.join('; ')}`);
  }
});
