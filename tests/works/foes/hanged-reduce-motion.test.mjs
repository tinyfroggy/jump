// Reduce Motion on the Hanged's ±1 px telegraph shiver (R-ANIM-9): the simulation body staggered
// left/right at 15 Hz in shiver (js/works/foes/hanged.js) and in the smart spit/yank telegraphs
// (js/works/foes/smart.js). With Reduce Motion on it must hold still; with the setting off the
// original shake still plays, so the check cannot pass by removing the shake everywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';

test('Hanged shiver, spit and yank hold still under Reduce Motion (R-ANIM-9)', () => {
  const prev = { reduceMotion: ENV_OPTS.reduceMotion };
  try {
    const s = worksSim('B2');
    s.idle();
    const e = s.world.enemies.find(x => x.kind === 'wk_hanged');
    assert.ok(e, 'the B2 room has a Hanged to test');
    const run = (state, reduceMotion) => {
      ENV_OPTS.reduceMotion = reduceMotion;
      e.state = state;
      e.t = 0;
      e.drop = 0;
      e.fallV = 0;
      e.stunT = 0;
      e.room = 40;
      e.reach = 200;
      e.x = e.spawnX;
      e.y = e.spawnY;
      e.vx = 0;
      e.vy = 0;
      if (state === 'spit') { e.aimV = { vx: 0, vy: 0 }; e.spitCool = 0; }
      // Stand the player far away so the sim does not change the Hanged's state mid-sample.
      s.p.x = e.spawnX + 240;
      s.p.y = e.spawnY;
      s.p.vx = 0;
      s.p.vy = 0;
      s.p.iframeT = 9;
      const dx = [];
      for (let i = 0; i < 12; i++) {
        s.step(1);
        dx.push(+(e.x - e.spawnX).toFixed(3));
      }
      return dx;
    };
    for (const state of ['shiver', 'spit', 'yank']) {
      const still = run(state, true);
      assert.deepEqual(still, still.map(() => 0), `${state}: Reduce Motion holds the body on its spawn X (was ${still.join(', ')})`);
      const moving = run(state, false);
      assert.ok(moving.some(d => d !== 0), `${state}: without Reduce Motion the ±1 px shake still plays (${moving.join(', ')})`);
      assert.ok(moving.every(d => d === 0 || d === 1 || d === -1), `${state}: the shake stays a ±1 px offset`);
    }
  } finally { Object.assign(ENV_OPTS, prev); }
});
