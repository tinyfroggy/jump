// Boss phase adds (spawnAdds, js/works/bosses/counterweight.js): an add must never come in on
// top of the player. The trial spawner guarantees >120 px from the player (js/works/run.js
// spawnWave); spawnAdds must do the same (W6-2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { spawnAdds } from '../../../js/works/bosses/counterweight.js';

const centre = e => ({ x: e.x + e.w / 2, y: e.y + e.h / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

for (const [room, kind, n] of [['C8', 'wk_tracker', 2], ['C8', 'wk_flayer', 2], ['B6', 'wk_flayer', 1], ['C9', 'wk_tracker', 2], ['A13', 'wk_salvager', 1]]) {
  test(`W6-2: ${room} ${kind} adds do not spawn on the player`, () => {
    const s = worksSim(room);
    const st = s.world.works.boss.st;
    assert.ok(st, `${room} has a boss state`);
    for (const o of s.world.enemies) { o.dead = true; o.respawnT = Infinity; }
    // Stand exactly where the first add would come in (kx-130, floorY-150, as before the fix).
    const sx = Math.max(st.A.left + 24, Math.min(st.A.right - 24, st.A.kx - 130));
    const sy = st.A.floorY - 150;
    s.place(sx, sy + 8);
    s.p.invulnT = 0; s.p.iframeT = 0; s.run.hp = s.run.maxHp;
    const hp0 = s.run.hp;
    spawnAdds(s.world, st, kind, n);
    const adds = s.world.enemies.filter(e => e.bossAdd === st && !e.dead);
    assert.equal(adds.length, n, 'every add still spawns');
    const pc = centre(s.p);
    for (const e of adds) {
      assert.ok(dist(centre(e), pc) > 120, `${kind} spawned ${dist(centre(e), pc).toFixed(0)}px from the player (<=120: on top of them)`);
    }
    // And no instant contact hit on the first step, as the probe showed (hp 3->2 at step 1).
    s.step(1);
    assert.equal(s.run.hp, hp0, 'no hit in the first step after spawnAdds');
  });
}

test('W6-2: adds keep their usual spots when the player is far away', () => {
  const s = worksSim('C8');
  const st = s.world.works.boss.st;
  for (const o of s.world.enemies) { o.dead = true; o.respawnT = Infinity; }
  s.place(st.A.left + 30, st.A.floorY); // far from both spawn points
  spawnAdds(s.world, st, 'wk_tracker', 2);
  const adds = s.world.enemies.filter(e => e.bossAdd === st && !e.dead).map(e => centre(e).x);
  const want = [st.A.kx - 130, st.A.kx + 130].map(x => Math.max(st.A.left + 24, Math.min(st.A.right - 24, x)));
  assert.deepEqual(adds, want, 'the usual kx-130 / kx+130 spots, unchanged');
});
