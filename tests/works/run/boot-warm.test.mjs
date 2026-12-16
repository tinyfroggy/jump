// R-PLAY-2: in the real boot order the first enterRoom runs before initActors. scheduleAllCastWarm
// used to latch its "scheduled" flag in that call and never retry once actors were ready, so the
// all-cast idle queue was never populated and most boss/foe sheets stayed lazy until a synchronous
// room entry paid the whole bake. This test runs the real boot order, captures the idle callbacks,
// checks the all-cast queue exists after the first Works look, checks a next-door (tier 0) boss
// cast is warmed before the boot queue's heavy bosses, and that entering that warmed boss room
// bakes no canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import * as actors from '../../../js/works/art/actors.js';
import { worksLook } from '../../../js/works/view/look.js';
import * as warm from '../../../js/works/run/run-warm.js';

test('R-PLAY-2: all-cast idle warm runs after boot, next-door boss casts first, warmed entry bakes nothing', () => {
  const queue = [];
  const prev = globalThis.requestIdleCallback;
  globalThis.requestIdleCallback = (cb, opts) => { queue.push({ cb, opts }); return queue.length; };
  const s = worksSim('A1');
  try {
    assert.equal(actors.actorsReady(), false, 'boot enterRoom ran before initActors (real order)');
    worksLook(s.world, { x: 0, y: 0 }); // first Works frame: initActors -> ready hook schedules all-cast
    assert.equal(actors.actorsReady(), true);
    const bootQueue = queue.length;
    assert.ok(bootQueue >= 1, 'initActors retried scheduleAllCastWarm and queued an idle pass');
    const pump = queue[queue.length - 1].cb;
    // The cast pump is the last callback queued by the first Works look. A next-door cast is added
    // at tier 0: it must warm before the heavy boot list (scrivener is first in that list).
    warm.scheduleCastWarm(['registrar'], 0);
    const deadline = { timeRemaining: () => 50, didTimeout: false };
    const foeBossIds = Object.keys(actors.SHEETS).filter(id => ['foe', 'boss'].includes(actors.SHEETS[id].group));
    // Only run callbacks added by the cast pump (the last entry; it reschedules itself at the end
    // of the queue), never the neighbour plate warmer queued earlier by enterRoom.
    let firstWarmed = null, passes = 0;
    pump(deadline);
    while (!firstWarmed && passes < 100) {
      firstWarmed = foeBossIds.find(id => actors.sheetWarmed(id)) || null;
      if (firstWarmed) break;
      queue[queue.length - 1].cb(deadline);
      passes++;
    }
    assert.equal(firstWarmed, 'registrar', `next-door cast warmed first (warmed: ${firstWarmed || 'none'})`);
    assert.ok(!actors.sheetWarmed('scrivener'), 'the boot heavy boss was still behind the next-door cast');
    // Draining the cast pump slices warms the heavy boot bosses without drawing/entering any room.
    while (!actors.sheetWarmed('scrivener') && passes < 500) {
      queue[queue.length - 1].cb(deadline);
      passes++;
    }
    assert.equal(actors.sheetWarmed('scrivener'), true, `heavy boss sheet warmed in ${passes} idle passes`);
    // Enter a boss room whose cast is now warm: the entry warm must bake nothing.
    let canvases = 0;
    const real = globalThis.document.createElement;
    globalThis.document.createElement = function (tag, ...rest) {
      if (String(tag).toLowerCase() === 'canvas') canvases++;
      return real.call(this, tag, ...rest);
    };
    try {
      works.devEnterRoom(s.world, 'B15');
    } finally { globalThis.document.createElement = real; }
    assert.equal(canvases, 0, `entering warmed B15 baked ${canvases} canvas(es)`);
  } finally {
    if (prev === undefined) delete globalThis.requestIdleCallback; else globalThis.requestIdleCallback = prev;
  }
});
