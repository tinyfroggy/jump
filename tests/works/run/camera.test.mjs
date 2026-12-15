// The Unending Works: the camera keeps a hovering boss in frame (js/render/camera.js applyFocus).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VIEW_W, VIEW_H } from '../../../js/config.js';
import { makeSim } from '../../support/harness.mjs';
import { startWorks, devEnterRoom } from '../../../js/works/run.js';
import { registrarBot, playToWin } from '../../../tools/works/boss-bots.mjs'; // no re-run of the boss tests

function bossSim(room) {
  const sim = makeSim('flat');
  startWorks(sim.world, 'new', { skipScene: true, dev: true });
  devEnterRoom(sim.world, room);
  return sim;
}

test('the Registrar core stays on screen for most of the fight', () => {
  const sim = bossSim('C8'), w = sim.world;
  let active = 0, seen = 0;
  const step = sim.step.bind(sim);
  sim.step = n => {
    const r = step(n), b = w.works.boss;
    if (b && b.st.active && !b.impl.defeated(b.st)) {
      active++;
      const c = w.cam;
      if (b.st.cx > c.x && b.st.cx < c.x + VIEW_W && b.st.cy > c.y && b.st.cy < c.y + VIEW_H) seen++;
    }
    return r;
  };
  const r = playToWin(sim, 'registrar', registrarBot(sim));
  assert.ok(r.won, 'won');
  assert.ok(seen / active > 0.9, `core visible ${(100 * seen / active).toFixed(1)}%`);
  assert.equal(w.camFocus, null, 'focus released after victory');
});
