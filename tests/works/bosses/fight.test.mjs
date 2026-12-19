// Editor-made bosses (editor/bosses/): the fight timeline runner (js/works/bosses/fight.js)
// on a custom foe, its phase switches at health thresholds, a no-fight boss behaving exactly as
// before, and the save-time checks for a fight plan (tools/works/custom-apply.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { createEnemy, damageEnemy, registerEnemyKind, enemyKindDef } from '../../../js/entities/enemy.js';
import { customFoeDef, registerCustomFoe, FOE_OF } from '../../../js/works/foes/roles.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';
import { sanitizeFight, fightNow } from '../../../js/works/bosses/fight.js';
import { BOSS_FIGHT_LIMITS, makeMove } from '../../../js/works/bosses/moves.js';
import { checkFight } from '../../../tools/works/custom-apply.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';

// A long one-way plank (row 12, cols 10-45) for a ground boss standing on planks, not stone.
{
  const rows = [];
  for (let r = 0; r < 17; r++) rows.push((r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`).split(''));
  rows[15][4] = 'P';
  for (let c = 10; c <= 45; c++) rows[12][c] = '=';
  ROOMS.ZPL = { name: 'Test ZPL', district: 'A', zone: 'Test', zoneId: 'wk_intake', map: rows.map(r => r.join('')) };
  RECTS.ZPL = [[3000, 40, 2, 1]];
}
const PLANK_TOP = 12 * 16;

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

// QA W2-3: sanitizeFight promised a hand-edited plan can never crash the runner, but a
// null/undefined move entry threw reading `n` (the `wait` line already guarded mv).
test('boss fight: sanitizeFight turns null/undefined move entries into rests instead of crashing', () => {
  for (const bad of [null, undefined]) {
    const plan = sanitizeFight({ phases: [{ from: 1, moves: [bad] }] });
    assert.ok(plan, `a ${bad} move entry still yields a plan`);
    assert.equal(plan.phases[0].moves[0].move, 'wait', 'the invalid entry becomes a rest');
    assert.deepEqual(plan.phases[0].moves[0], { move: 'wait', n: 1, wait: 0.4 }, 'the rest carries the wait defaults');
  }
  // Mixed plans survive too: the valid moves keep their place and counts.
  const mixed = sanitizeFight({ phases: [{ from: 1, moves: [null, { move: 'shoot', n: 2 }, undefined] }] });
  assert.deepEqual(mixed.phases[0].moves.map(m => m.move), ['wait', 'shoot', 'wait']);
  assert.equal(mixed.phases[0].moves[1].n, 2);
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
  const dormant = [];
  checkFight(foe(FIGHT, false), dormant);
  assert.deepEqual(dormant, [], 'ENT-2: a dormant fight plan on a non-boss is valid data (kept, unused)');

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
    [foe({ phases: [{ from: 1, moves: [{ move: 'fly' }] }] }, false), /unknown move 'fly'/], // ENT-2: a dormant plan's shape is still checked
  ];
  for (const [f, want] of cases) {
    const errors = [];
    checkFight(f, errors);
    assert.ok(errors.some(e => want.test(e)), `${want}: ${errors.join('; ')}`);
  }
});

// Sibling of the W2-2 floor rule: the runner's floorAhead read only solid tiles as floor,
// so a ground boss standing on a one-way plank "saw" a ledge under its front foot — its
// charge ended on the first frame and its hunt froze (vx pinned to 0) on planks.
test('boss fight: a ground boss on a one-way plank really charges (planks are floor)', () => {
  const sim = worksSim('ZPL');
  const e = spawnBoss(sim, 'wk_custom9', 30, PLANK_TOP);
  sim.world.damagePlayer = () => {};
  sim.place(col(20), PLANK_TOP);
  assert.equal(e.y + e.h, PLANK_TOP, 'the boss starts standing on the plank');
  const startX = e.x;
  let minX = e.x;
  const charged = until(sim, () => {
    minX = Math.min(minX, e.x);
    const now = fightNow(e);
    return now.kind === 'charge' && now.mode === 'move' && now.sub === 'go';
  }, 2400);
  assert.ok(charged, 'the timeline reached the charge move');
  assert.ok(until(sim, () => { minX = Math.min(minX, e.x); return fightNow(e).mode === 'pause' || fightNow(e).kind !== 'charge'; }, 2400), 'the charge ended');
  assert.ok(startX - minX > 80, `the boss charged left across the plank (moved ${Math.round(startX - minX)}px)`);
});

// Sibling of W2-3: the catalogue lookup `BOSS_MOVES[mv.move]` inherits Object.prototype
// names, so a move called 'constructor'/'__proto__'/'toString' was NOT treated as unknown:
// it kept its bogus name, got no count and an undefined pause (wait NaN) — a pause the
// runner then waits out forever. Prototype names are unknown moves like any other.
test('boss fight: sanitizeFight treats prototype-named moves (constructor, __proto__) as unknown rests', () => {
  for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    const plan = sanitizeFight({ phases: [{ from: 1, moves: [{ move: name }] }] });
    assert.ok(plan, `${name}: still yields a plan`);
    assert.deepEqual(plan.phases[0].moves[0], { move: 'wait', n: 1, wait: 0.4 }, `${name}: becomes a finite default rest`);
  }
  // The catalogue's own move builder has the same lookup: makeMove('constructor') must
  // not mint a move Object.prototype names.
  assert.deepEqual(makeMove('constructor'), { move: 'wait', n: 1, wait: 0.4 });
  assert.deepEqual(makeMove('__proto__'), { move: 'wait', n: 1, wait: 0.4 });
});

// Same W2-2 pattern in the runner: a ground charge that ends at a ledge kept its full
// charge velocity into the pause skid (hold brakes at 500 px/s^2), sliding ~50 px past
// the edge and off the plank. Ending at a ledge must stop dead, like hunt already does.
test('boss fight: a charge that reaches the plank end stops dead instead of skidding off', () => {
  const sim = worksSim('ZPL');
  const e = spawnBoss(sim, 'wk_custom9', 30, PLANK_TOP);
  sim.world.damagePlayer = () => {};
  const startX = e.x;
  let sawChargeGo = false, minX = Infinity;
  for (let i = 0; i < 3600; i++) {
    sim.place(col(8), FEET); sim.p.grounded = false; sim.p.invulnT = 999; // hero below-left, past the plank end
    sim.step(1);
    const now = fightNow(e);
    if (now && now.kind === 'charge' && now.sub === 'go') sawChargeGo = true;
    if (sawChargeGo) minX = Math.min(minX, e.x);
    assert.equal(e.y + e.h, PLANK_TOP, `the boss left the plank (step ${i}, feet ${e.y + e.h}, state ${now && now.kind}/${now && now.mode}/${now && now.sub})`);
    assert.ok(e.x >= 10 * 16 - 1, `the boss crossed the plank west edge (x ${e.x.toFixed(0)}, step ${i})`);
  }
  assert.ok(sawChargeGo, 'the boss charged toward the edge');
  assert.ok(startX - minX > 200, `the charge really crossed the plank toward the edge (${Math.round(startX - minX)}px)`);
});

// R-GAMEPLAY-2: an editor boss whose borrowed body is a floating pod is harmless on ordinary
// contact, but the fight runner's charge / slam / hunt moves must still hurt on touch. The
// custom shape provider reports no contact attack shape for a pod, so hotTouch must test the
// visible body hurtboxes instead.
test('boss fight: a drawn pod-bodied custom boss hurts on charge, slam and hunt touch', () => {
  const prev = CUSTOM.sprites.test_pod_boss;
  CUSTOM.sprites.test_pod_boss = { palette: { a: '#ffca42', '.': null }, frames: [['aaaaa', 'aaaaa', 'aaaaa', 'aaaaa', 'aaaaa']] };
  try {
    for (const move of ['charge', 'slam', 'hunt']) {
      registerCustomFoe('5', {
        name: 'Pod Boss', base: 'pod', hp: 100, sprite: 'test_pod_boss', size: 2, air: true, boss: true,
        fight: { phases: [{ from: 1, moves: [{ move, wait: 0.2 }] }] },
      });
      const sim = worksSim('ZF');
      for (const o of sim.world.enemies) { o.dead = true; o.respawnT = Infinity; }
      const startCol = move === 'slam' ? 23 : 30; // close enough for the slam gather to reach the hero
      const e = createEnemy({ kind: 'wk_custom5', x: col(startCol), bottom: FEET });
      sim.world.enemies.push(e);
      sim.place(col(20), FEET);
      const causes = [];
      sim.world.damagePlayer = (amount, x, y, cause) => { causes.push(cause); };
      let sawMove = false;
      for (let i = 0; i < 960 && !causes.includes(`custom_${move}`); i++) {
        sim.place(col(20), FEET);
        sim.p.iframeT = 0; sim.p.invulnT = 0;
        sim.step(1);
        const now = fightNow(e);
        if (now && now.kind === move && now.mode === 'move') sawMove = true;
      }
      assert.ok(sawMove, `${move}: the fight plan reached the ${move} move`);
      assert.ok(causes.includes(`custom_${move}`), `a pod-bodied custom boss hurts the hero on its ${move} touch`);
    }
  } finally {
    if (prev === undefined) delete CUSTOM.sprites.test_pod_boss; else CUSTOM.sprites.test_pod_boss = prev;
  }
});

// --- V4-BEG-9: a glyph boss's fight closes the room's G gates and stays in the room -------------
{
  const rows = [];
  for (let r = 0; r < 17; r++) rows.push((r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`).split(''));
  rows[15][4] = 'P';
  rows[15][20] = '6'; // the glyph boss
  rows[13][2] = 'G'; rows[14][2] = 'G'; // boss gates inside the left doorway
  for (let r = 12; r <= 15; r++) rows[r][0] = '.', rows[r][1] = '.';
  ROOMS.ZBOSS = { name: 'Test ZBOSS', district: 'A', zone: 'Test', zoneId: 'wk_intake', map: rows.map(r => r.join('')) };
  RECTS.ZBOSS = [[3100, 40, 2, 1]];
}
FOE_OF['6'] = 'wk_custom6';
registerCustomFoe('6', { name: 'Gate Boss', base: 'charger', hp: 20, size: 2, boss: true, tier: 'boss', air: false, fight: FIGHT });

test('V4-BEG-9: a glyph boss with a fight plan closes G gates while it lives, opens them on death, and cannot charge out of the room', () => {
  const sim = worksSim('ZBOSS');
  sim.idle();
  const boss = sim.world.enemies.find(e => e.kind === 'wk_custom6');
  assert.ok(boss && boss.fightPhases, 'the glyph boss spawned with its fight plan');
  sim.world.damagePlayer = () => {};
  // Scripted hits land and drop the bar (pistol damage through the common damage path, aimed at the body).
  const hp0 = boss.hp;
  damageEnemy(sim.world, boss, 3, 'pistol');
  assert.equal(boss.hp, hp0 - 3, 'a pistol hit drops the boss bar');
  // Gates close while the fight runs.
  sim.step(2);
  assert.equal(sim.world.level.gatesOpen, false, 'G gates close while the glyph boss fight runs');
  assert.equal(sim.world.level.isSolidAt(2 * 16 + 8, 13 * 16 + 8), true, 'closed gate tiles are solid');
  // Charge toward a hero standing in the doorway: the boss is clamped inside the room.
  sim.place(col(1));
  let minX = Infinity;
  for (let i = 0; i < 1200; i++) { sim.step(1); minX = Math.min(minX, boss.x); }
  assert.ok(minX >= 0, `boss stayed inside the room (minX ${minX})`);
  assert.equal(sim.world.level.gatesOpen, false, 'gates still closed during the fight');
  // Kill: gates open again.
  damageEnemy(sim.world, boss, 999, 'sword');
  sim.step(2);
  assert.equal(boss.dead, true);
  assert.equal(sim.world.level.gatesOpen, true, 'gates open when the glyph boss dies');
});
