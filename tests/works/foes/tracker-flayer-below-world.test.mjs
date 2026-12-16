// Tracker (drifter) and Flayer knocked through a pit must not sink below the world forever,
// alive and unreachable (W6-3). Like every ground foe (gravityStep), a flyer lost below the
// room's bottom edge is dead for this visit; re-entering the room brings it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, FEET } from '../../support/works-kit.mjs';
import { createEnemy } from '../../../js/entities/enemy.js';

for (const kind of ['wk_tracker', 'wk_flayer']) {
  test(`W6-3: ${kind} knocked down through the pit dies below the world instead of sinking forever`, () => {
    const s = worksSim('ZH'); // pit at cols 42..45
    s.idle();
    for (const o of s.world.enemies) { o.dead = true; o.respawnT = Infinity; }
    const e = createEnemy({ kind, x: 43.5 * 16, bottom: 170 });
    s.world.enemies.push(e);
    e.vy = 400; e.y = e.spawnY;
    s.place(35 * 16, FEET);
    const H = s.world.level.height;
    let diedAt = -1;
    for (let i = 0; i < 1200; i++) {
      s.p.invulnT = 999;
      s.step(1);
      if (e.dead) { diedAt = i; break; }
    }
    assert.ok(diedAt >= 0, `${kind} should die after falling below the world (after 10 s: y=${e.y.toFixed(0)}, H=${H}, dead=${e.dead})`);
    assert.equal(e.respawnT, Infinity, 'dead for this visit, like a ground foe lost below the world');
    const y = e.y;
    for (let i = 0; i < 120; i++) { s.p.invulnT = 999; s.step(1); }
    assert.ok(e.dead && e.y === y, 'stays dead and does not drift on below the world');
  });

  test(`W6-3: ${kind} placed below the world through the hole does not slide under the floor forever`, () => {
    const s = worksSim('ZH');
    s.idle();
    for (const o of s.world.enemies) { o.dead = true; o.respawnT = Infinity; }
    const e = createEnemy({ kind, x: 43.5 * 16, bottom: 200 });
    s.world.enemies.push(e);
    e.x = 43.5 * 16 - e.w / 2; e.y = s.world.level.height + 40; e.vx = 0; e.vy = 0;
    s.place(35 * 16, FEET); s.p.invulnT = 999;
    for (let i = 0; i < 600 && !e.dead; i++) { s.p.invulnT = 999; s.step(1); }
    assert.ok(e.dead, `${kind} below the room should be dead, not alive under the floor (y=${e.y.toFixed(0)}, dead=${e.dead})`);
  });
}
