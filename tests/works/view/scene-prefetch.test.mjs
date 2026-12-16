// R5-3: Works scene plates baked lazily on the first frame after entering a room —
// B1's cold entry measured ~172 ms in the QA perf run (SwiftShader), all of it in one
// synchronous first draw, with no neighbour prefetch (the chapter env scenes have a
// worker prefetch; the Works had none). Entering a room now schedules an idle-time
// warm of its door neighbours' terrain/state/light plates (js/works/view/look.js +
// the warmer run.js registers), so the common door crossing back or onward is a cache
// hit instead of a fresh bake on the entry frame. Where idle scheduling is missing
// (Node, older Safari) nothing is scheduled and entry behaves exactly as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { SCENES, sceneTerrain } from '../../../js/works/view/look.js';

const cam0 = { x: 0, y: 0 };

test('R5-3: entering B1 schedules an idle warm that bakes neighbour B2 plates before entry', () => {
  const captured = [];
  const prevRic = globalThis.requestIdleCallback;
  globalThis.requestIdleCallback = cb => { captured.push(cb); return captured.length; };
  let s;
  try {
    s = worksSim('B1');
    assert.ok(captured.length >= 1, 'an idle warm was scheduled on entering B1');

    const scene = SCENES.B2, orig = scene.bake;
    let bakes = 0;
    scene.bake = f => { bakes++; return orig(f); };
    try {
      // A busy first pass (0 ms remaining, not timed out) must reschedule, not drop.
      const first = [...captured];
      for (const cb of first) cb({ timeRemaining: () => 0, didTimeout: false });
      assert.ok(captured.length > first.length, 'a zero-time idle pass reschedules the warm');
      const retried = captured.slice(first.length);
      for (const cb of retried) cb({ timeRemaining: () => 50, didTimeout: false });
      assert.ok(bakes >= 1, 'the idle warm baked B2 scene state off the entry path');

      const warmedTerrain = (() => {
        // Enter B2 for real: its terrain plate must come from the warm (no new bake).
        works.devEnterRoom(s.world, 'B2');
        return sceneTerrain(s.world.level, s.world, cam0, scene);
      })();
      const afterEntry = bakes;
      works.devEnterRoom(s.world, 'B2');
      assert.equal(sceneTerrain(s.world.level, s.world, cam0, scene), warmedTerrain, 'B2 terrain plate reused after the warm');
      assert.equal(bakes, afterEntry, 'entering B2 after the warm does not rebake its state');
    } finally { scene.bake = orig; }
  } finally {
    if (prevRic === undefined) delete globalThis.requestIdleCallback; else globalThis.requestIdleCallback = prevRic;
    if (s) works.leaveWorks(s.world);
  }
});
