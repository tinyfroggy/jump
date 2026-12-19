// The Unending Works: a boss killing blow that lands during a step counts even when the
// player dies in that same step. stepGame order (js/game.js): weapons/sword hits, then
// hostiles, then enemy updates, then afterStep (contact damage, then boss defeat in
// js/works/run.js). If the player dies before the defeat block runs, the death fade used
// to skip it entirely and the respawn rebuilt the room with an undefeated boss.
//
// The fake boss 'zq' falls to any landed hit (its onHit zeroes its hp), so a pistol shot
// at a downrange foe is the killing blow. The lethal second source (a touching salvager,
// or a hostile orb) is only brought into play on the exact step the bullet arrives, which
// is that step's weapons phase. A sword slash cannot be used: it grants invulnerability
// and would mask the same-step death.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, bosses, FEET } from '../../support/works-kit.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { TILE } from '../../support/harness.mjs';
import { createEnemy } from '../../../js/entities/enemy.js';
import { hurtBoxes } from '../../../js/entities/hitboxes.js';
import { fireHostile } from '../../../js/entities/hostile.js';

{
  const W = 60, H = 17, g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  g[15][4] = 'P';
  for (let r = 1; r <= 15; r++) g[r][8] = 'G';
  g[8][40] = 'K';
  ROOMS.ZQ = { name: 'Test ZQ', district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')), boss: 'zq' };
  RECTS.ZQ = [[400, 40, 2, 1]];
}
bosses.registerBoss('zq', {
  create: () => ({ active: false, hp: 5 }),
  update(world, st) { if (!st.active && world.player.x > 12 * TILE) st.active = true; },
  defeated: st => st.hp <= 0,
  onHit(world, st) { st.hp = 0; },
  render() {},
});

// A live attempt at 1 HP, a stunned target foe downrange, and a pistol bullet in flight.
function gunSetup() {
  const s = worksSim('ZQ', { grant: { guns: ['pistol'] } });
  s.idle(); s.at(18); s.step(3);
  const B = s.world.works.boss;
  assert.ok(B && B.st.active, 'the fake boss fight is running');
  const pc = s.center();
  const target = createEnemy({ kind: 'wk_censer', x: pc.x + 90, bottom: FEET });
  target.stunT = 999; target.vx = 0; target.vy = 0;
  s.world.enemies.push(target);
  target.x = pc.x + 90 - target.w / 2; target.y = s.p.y + s.p.h - target.h;
  s.run.hp = 1; s.p.iframeT = 0; s.p.invulnT = 0;
  s.aim(1, 0); s.input.tap('fire'); s.step(1);
  return { s, B, target };
}

// Step until the step on which the bullet reaches the target, run prep() just before that
// step (the weapons phase then lands the killing blow), and take the step.
function stepToHitStep(s, target, prep) {
  // The bullet moves 6 px per step and hits the target's visible hurtbox at the left edge of the
  // rects it actually crosses (the fitted shapes hug the silhouette, so the leftmost rect may be
  // on another limb row), so prep() runs just before that crossing.
  const bullet0 = s.world.arsenal.states.pistol.bullets?.[0];
  assert.ok(bullet0, 'the pistol bullet is in flight');
  const lane = hurtBoxes(target, s.world).filter(b => bullet0.y >= b.y && bullet0.y <= b.y + b.h);
  assert.ok(lane.length > 0, 'the bullet lane crosses the target hurtbox');
  const left = Math.min(...lane.map(b => b.x));
  for (let i = 0; i < 60; i++) {
    const b = s.world.arsenal.states.pistol.bullets?.[0];
    assert.ok(b, 'the pistol bullet is in flight');
    if (b.x >= left - 6) { prep(); s.step(1); return; }
    s.step(1);
    assert.ok(!s.run.fade, 'the player is still alive while the bullet flies');
    assert.ok(!s.run.flags.has('boss:zq'), 'the boss has not fallen yet');
  }
  assert.fail('the bullet never reached the target');
}

test('boss defeat: a killing blow on the step the player dies to contact still counts', () => {
  const { s, B, target } = gunSetup();
  const src = s.center();
  const touch = createEnemy({ kind: 'wk_salvager', x: src.x - 200, bottom: FEET });
  touch.stunT = 999;
  s.world.enemies.push(touch);
  stepToHitStep(s, target, () => {
    const c = s.center();
    touch.x = c.x - 6 - touch.w / 2; touch.y = s.p.y + s.p.h - touch.h;
    touch.vx = 0; touch.vy = 0; touch.stunT = 999;
    s.p.iframeT = 0; s.p.invulnT = 0;
  });
  assert.equal(B.st.hp, 0, 'the killing blow landed this step');
  assert.ok(B.impl.defeated(B.st), 'the boss is defeated');
  assert.equal(s.run.hp, 0, 'the touching salvager killed the player on the same step');
  assert.equal(s.run.fade && s.run.fade.kind, 'death', 'the death fade started');
  assert.ok(s.run.flags.has(B.flag), 'the victory was recorded before the fade returned');
  s.idle();
  assert.ok(s.run.flags.has(B.flag), 'the victory flag survives the respawn rebuild');
  assert.equal(s.run.deaths, 1, 'the death itself still counted');
});

test('boss defeat: a killing blow on the step a hostile kills the player still counts', () => {
  const { s, B, target } = gunSetup();
  stepToHitStep(s, target, () => {
    const c = s.center();
    s.p.iframeT = 0; s.p.invulnT = 0;
    fireHostile(s.world, target, s.p.x - 4, c.y, 720, 0, 4);
  });
  assert.equal(B.st.hp, 0, 'the killing blow landed this step');
  assert.ok(B.impl.defeated(B.st), 'the boss is defeated');
  assert.equal(s.run.hp, 0, 'the hostile killed the player on the same step');
  assert.equal(s.run.fade && s.run.fade.kind, 'death', 'the death fade started');
  assert.ok(s.run.flags.has(B.flag), 'the victory was recorded despite the fade already being set');
  s.idle();
  assert.ok(s.run.flags.has(B.flag), 'the victory flag survives the respawn rebuild');
  assert.equal(s.run.deaths, 1, 'the death itself still counted');
});
