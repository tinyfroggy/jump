// Play-test (Dec 2026): in the Works a sword slash kills an ordinary enemy outright, and an enemy
// the slash reached cannot hurt by contact for a moment (the sword dash used to carry the player
// into a foe that survived the slash). Bosses and shields keep their rules; guns are unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from './works-kit.mjs';
import { damageEnemy, createEnemy, registerEnemyKind, enemyKindDef } from '../js/entities/enemy.js';

test('sword: one slash kills an ordinary enemy; a gun shot does not', () => {
  const s = worksSim('A3');
  const [eye, other] = s.world.enemies.filter(e => e.kind === 'wk_eye' || e.kind === 'wk_tracker');
  assert.ok(eye.hp > 1 && other.hp > 1);
  damageEnemy(s.world, eye, 1, 'sword');
  assert.equal(eye.dead, true, `${eye.kind} died from one slash`);
  const hp = other.hp;
  damageEnemy(s.world, other, 1, 'pistol');
  assert.equal(other.dead, false);
  assert.equal(other.hp, hp - 1, 'a pistol shot does normal damage');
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
