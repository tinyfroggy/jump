// Play-test request: a foe killed stays dead (no refill when the room is re-entered, no respawn
// in the room, not after a death or a rest either). Carriers (harmless pogo launchers) still return.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { damageEnemy } from '../../../js/entities/enemy.js';

const kill = (s, e) => { damageEnemy(s.world, e, 99, 'sword'); s.step(2); };

test('kills: a dead foe stays dead in the room, on re-entry and in the save', () => {
  const s = worksSim('B8', { grant: { hook: true } });
  const before = s.world.enemies.length;
  const foe = s.world.enemies.find(e => e.kind === 'wk_flayer');
  assert.ok(foe, 'B8 has a flayer');
  kill(s, foe);
  assert.equal(foe.dead, true);
  s.step(120 * 8);
  assert.equal(foe.dead, true, 'no respawn in the room (flayers used to return after 5 s)');
  works.devEnterRoom(s.world, 'B7', null, { hook: true });
  works.devEnterRoom(s.world, 'B8', null, { hook: true });
  assert.equal(s.world.enemies.length, before - 1, 'one foe fewer on re-entry');
  assert.ok(!s.world.enemies.some(e => e.worksKey === foe.worksKey), 'the flayer is gone');
  assert.ok([...s.run.flags].some(f => f.startsWith('kill:B8:')), 'recorded in the run flags (saved)');
});

test('kills: carriers (pogo launchers) still come back', () => {
  const s = worksSim('A6');
  const c = s.world.enemies.find(e => e.kind === 'wk_carrier');
  assert.ok(c);
  kill(s, c);
  s.step(120 * 4);
  assert.equal(c.dead, false, 'respawned in the room');
  works.devEnterRoom(s.world, 'A5');
  works.devEnterRoom(s.world, 'A6');
  assert.equal(s.world.enemies.filter(e => e.kind === 'wk_carrier').length, 2);
});
