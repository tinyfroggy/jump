// GAMEPLAY-1: below the room's last row is open for bodies (a hero falls out through a pit
// and is recalled), but nothing that flies may travel under the room: shots, hostile shots
// and the Hook stop at the room's bottom edge. ZH has a floor pit at cols 42..45 and a pillar
// at col 52 (rows 3..15): a sideways shot fired while falling through the pit used to pass
// under the pillar and fly on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { fireHostile } from '../../../js/entities/hostile.js';

function fallingInPit(guns) {
  const s = worksSim('ZH', { grant: { guns, hook: true } });
  s.idle(300);
  s.place(col(44), FEET);
  s.step(30); // falling through the pit, feet below the room's bottom edge
  return s;
}

test('GAMEPLAY-1: the room bottom is solid for every gun, never for the falling hero', () => {
  for (const gun of ['pistol', 'machinegun', 'sniper', 'rpg']) {
    const s = fallingInPit([gun]);
    const H = s.world.level.height;
    s.select(gun);
    s.aimDeg(0);
    assert.ok(s.p.y + s.p.h > H, `${gun}: the hero is below the bottom edge (${s.p.y + s.p.h} > ${H})`);
    const st = s.world.arsenal.states[gun];
    const list = () => st.bullets || st.rockets || [];
    s.input.hold('fire'); s.step(1); s.input.release('fire');
    let maxX = -Infinity, maxY = -Infinity, seen = 0;
    for (let i = 0; i < 40; i++) {
      s.step(1);
      for (const b of list()) { seen++; maxX = Math.max(maxX, b.x); maxY = Math.max(maxY, b.y); }
    }
    assert.ok(maxY <= H, `${gun}: no live shot below the room (max y ${maxY} > ${H})`);
    assert.ok(maxX < col(52) - 8, `${gun}: nothing passes under the pillar (max x ${maxX}, seen ${seen})`);
  }
});

test('GAMEPLAY-1: a hostile shot aimed under the room dies at the bottom edge', () => {
  const s = worksSim('ZH');
  s.idle(10);
  const H = s.world.level.height;
  const o = fireHostile(s.world, null, col(44), H - 4, 0, 300, 1);
  let below = false;
  for (let i = 0; i < 60 && !o.dead; i++) { s.step(1); if (!o.dead && o.y > H) below = true; }
  assert.ok(o.dead, 'the shot died');
  assert.ok(!below && o.y <= H, `it never flew below the room (y ${o.y})`);
});

test('GAMEPLAY-1: the Hook fired down a pit retracts at the bottom edge instead of flying under the room', () => {
  const s = worksSim('ZH', { grant: { hook: true } });
  s.idle(300);
  s.place(col(44), FEET - 40);
  s.step(1);
  s.aim(0, 1);
  s.input.tap('release');
  const H = s.world.level.height;
  let maxY = -Infinity, latched = false;
  for (let i = 0; i < 40; i++) {
    s.step(1);
    const h = s.run.hook.st.hook;
    if (h) { maxY = Math.max(maxY, h.y); if (h.state === 'latched') latched = true; }
  }
  assert.ok(maxY <= H, `hook stayed above the bottom edge (max y ${maxY}, H ${H})`);
  assert.ok(!latched, 'nothing under the room to latch onto');
});
