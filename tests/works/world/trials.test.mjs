// MV-04 challenge rooms (trials): the Sealed Bin (A8) shuts its gate once the player is in the
// spike hall and sends waves of foes; the sniper and the module appear only after the last wave.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { TILE } from '../../../js/config.js';
import { TRIALS } from '../../../js/works/run.js';
import { damageEnemy } from '../../../js/entities/enemy.js';

const killAdds = (s) => { for (const e of s.world.enemies) if (e.trialAdd && !e.dead) damageEnemy(s.world, e, 99); };

test('trial A8: gate shuts inside, waves come, reward unlocks and the gate opens', () => {
  const s = worksSim('A8', { grant: { guns: ['pistol'] } });
  const run = s.run, level = s.world.level;
  assert.ok(run.trial && !run.trial.active, 'a trial waits in A8');
  assert.ok(level.gatesOpen, 'the gate is open before the trial');
  const gun = run.props.pickups.find(p => p.gun === 'sniper');
  // standing at the gun does not take it while the trial is not cleared
  s.place(gun.x, gun.bottom);
  s.step(30);
  assert.ok(run.trial.active, 'stepping into the hall starts the trial');
  assert.equal(level.gatesOpen, false, 'the gate is shut');
  assert.ok(!gun.taken, 'the sniper is held back during the trial');
  // the first wave arrives after a short beat, away from the player
  s.step(150);
  const adds = () => s.world.enemies.filter(e => e.trialAdd && !e.dead);
  assert.equal(adds().length, 3, 'wave 1: three foes');
  for (let w = 1; w <= TRIALS.A8.waves.length; w++) {
    killAdds(s);
    s.step(200);
  }
  assert.ok(run.flags.has('trial:A8'), 'cleared');
  assert.ok(level.gatesOpen, 'the gate opens');
  s.place(gun.x, gun.bottom);
  s.step(10);
  assert.ok(gun.taken, 'the sniper can be taken after the trial');
});

test('trial A8: no foe comes in on top of the player', () => {
  const s = worksSim('A8', { grant: { guns: ['pistol'] } });
  for (const [c, r] of TRIALS.A8.spots) {
    const ch = s.world.works && s.world.level.isSolidTile(c, r);
    assert.ok(!ch, `spot ${c},${r} is open air`);
  }
  s.place(12 * TILE + 8, 7 * TILE);
  s.step(200);
  const p = s.world.player, pc = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
  for (const e of s.world.enemies.filter(e => e.trialAdd)) assert.ok(Math.hypot(e.x + e.w / 2 - pc.x, e.y + e.h / 2 - pc.y) > 60);
});
