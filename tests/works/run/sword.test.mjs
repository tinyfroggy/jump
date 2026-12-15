// In the Works a sword slash one-shots only small fodder (max HP <= 2: Salvager, Tracker,
// Carrier); medium, big and elite foes take normal damage (1 per slash) and keep their real
// HP. An enemy the slash reached cannot hurt by contact for a moment (the sword dash used to
// carry the player into a foe that survived the slash). Bosses and shields keep their rules;
// guns are unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { damageEnemy, createEnemy, registerEnemyKind, enemyKindDef } from '../../../js/entities/enemy.js';

const spawn = kind => createEnemy({ kind, x: 100, bottom: 200 });

// The Mimic blocks every hit while sealed/rattling, so expose it before judging sword damage.
const exposed = e => { if (e.kind === 'wk_mimic') e.state = 'open'; return e; };

test('sword: one slash kills small fodder (max HP <= 2); a gun shot does not', () => {
  const s = worksSim('A3');
  for (const kind of ['wk_salvager', 'wk_tracker', 'wk_carrier']) {
    const e = spawn(kind);
    assert.ok((e.maxHp ?? enemyKindDef(kind).hp) <= 2, `${kind} is small fodder`);
    assert.ok(e.hp > 1 || kind === 'wk_carrier');
    damageEnemy(s.world, e, 1, 'sword');
    assert.equal(e.dead, true, `${kind} died from one slash`);
  }
  const other = spawn('wk_tracker');
  const hp = other.hp;
  damageEnemy(s.world, other, 1, 'pistol');
  assert.equal(other.dead, false);
  assert.equal(other.hp, hp - 1, 'a pistol shot does normal damage');
});

test('sword: one slash does not kill medium, big or elite foes; they die after maxHp slashes', () => {
  const s = worksSim('A3');
  const big = ['wk_eye', 'wk_hanged', 'wk_flayer', 'wk_hound', 'wk_mimic', 'wk_piston', 'wk_crier',
    'wk_cantor', 'wk_veil', 'wk_censer', 'wk_spindle', 'wk_moth', 'wk_lantern', 'wk_reaver',
    'wk_kiln', 'wk_peacock', 'wk_choir'];
  if (enemyKindDef('wk_custom1')) big.push('wk_custom1'); // The Bell-Flayed (12 HP), when present
  for (const kind of big) {
    const maxHp = enemyKindDef(kind).hp;
    assert.ok(maxHp > 2, `${kind} has more than fodder HP (${maxHp})`);
    const e = exposed(spawn(kind));
    assert.equal(e.hp, maxHp, `${kind} starts at full HP (no maxHp field needed: kind hp is the max)`);
    damageEnemy(s.world, e, 1, 'sword');
    assert.equal(e.dead, false, `${kind} survived one slash`);
    assert.equal(e.hp, maxHp - 1, `${kind} took exactly 1 sword damage`);
    for (let hits = 2; hits < maxHp; hits++) {
      damageEnemy(s.world, exposed(e), 1, 'sword');
      assert.equal(e.dead, false, `${kind} survived ${hits} slashes`);
      assert.equal(e.hp, maxHp - hits, `${kind} after ${hits} slashes`);
    }
    damageEnemy(s.world, exposed(e), 1, 'sword');
    assert.equal(e.dead, true, `${kind} died after ${maxHp} slashes`);
  }
});

test('sword: in a real room, one slash kills the fodder Tracker but not the Eye', () => {
  const s = worksSim('A3');
  const eye = s.world.enemies.find(e => e.kind === 'wk_eye');
  const tracker = s.world.enemies.find(e => e.kind === 'wk_tracker');
  assert.ok(eye && tracker, 'A3 holds both an Eye and a Tracker');
  // The Tracker (2 HP) is fodder; the Eye (4 HP) is not.
  damageEnemy(s.world, tracker, 1, 'sword');
  assert.equal(tracker.dead, true, `${tracker.kind} died from one slash`);
  damageEnemy(s.world, eye, 1, 'sword');
  assert.equal(eye.dead, false, `${eye.kind} survived one slash`);
  assert.equal(eye.hp, 3, `${eye.kind} took exactly 1 sword damage`);
});

test('sword: a boss takes normal sword damage', () => {
  const s = worksSim('A3');
  registerEnemyKind('t_sword_boss', { ...enemyKindDef('wk_eye'), base: 'sentry', boss: true, hp: 30 });
  const b = createEnemy({ kind: 't_sword_boss', x: 100, bottom: 200 });
  damageEnemy(s.world, b, 1, 'sword');
  assert.equal(b.dead, false);
  assert.equal(b.hp, 29);
});

test('sword: a foe the slash reached cannot hurt by contact for the grace time', () => {
  const s = worksSim('A5');
  s.idle();
  const foe = s.world.enemies.find(e => e.kind === 'wk_salvager');
  for (const e of s.world.enemies) if (e !== foe) e.dead = true;
  const hold = () => { foe.x = s.p.x; foe.y = s.p.y + s.p.h - foe.h; foe.vx = foe.vy = 0; };
  s.p.iframeT = 0; s.p.invulnT = 0;
  const hp = s.run.hp;
  s.world.sword.slash = { t: 0, ang: 0, flip: false, dir: { x: 1, y: 0 }, hit: new Set([foe]), rewarded: false, deflects: 0, dashed: false };
  for (let i = 0; i < Math.floor(works.SWORD_RULES.grace * 120) - 4; i++) { hold(); s.step(1); }
  assert.equal(s.run.hp, hp, 'no contact damage right after the slash');
  for (let i = 0; i < 30; i++) { hold(); s.step(1); }
  assert.equal(s.run.hp, hp - 1, 'contact hurts again after the grace');
});
