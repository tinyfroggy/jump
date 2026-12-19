// R-ANIM-17 (row 202): on a cold boot the first room is entered before initActors, so
// warmRoomCastSync used to return early and leave the room's cast unwarmed; the first drawn frame
// then lazily baked hundreds of canvases. This runs the real cold order (worksSim starts the run
// and enters the room before anyone calls initActors), then does the boot pre-warm every Works
// entry path performs (main.js calls warmHeroSheetsSync before play), and checks the cast is warm
// before the first Works frame and drawing it bakes no canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import * as actors from '../../../js/works/art/actors.js';
import { worksLook } from '../../../js/works/view/look.js';
import { warmHeroSheetsSync, roomCastSheets } from '../../../js/works/run/run-warm.js';

const fakeG = () => new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : () => {}),
  set: (t, k, v) => { t[k] = v; return true; },
});
function countCanvases(fn) {
  const real = globalThis.document.createElement;
  let n = 0;
  globalThis.document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') n++;
    return real.call(this, tag, ...rest);
  };
  try { fn(); } finally { globalThis.document.createElement = real; }
  return n;
}

test('R-ANIM-17: cold boot into C4 warms its cast before the first Works frame; first draw bakes nothing', () => {
  assert.equal(actors.actorsReady(), false, 'cold order: the room is entered before initActors');
  const s = worksSim('C4');
  try {
    const cast = roomCastSheets('C4');
    assert.ok(cast.length >= 5, `C4 has a foe cast (${cast.join(', ')})`);
    warmHeroSheetsSync(); // every Works boot path does this before play (js/main.js)
    assert.equal(actors.actorsReady(), true, 'boot pre-warm initialised the actors');
    const cold = cast.filter(id => !actors.sheetWarmed(id));
    assert.deepEqual(cold, [], `C4 cast was warmed when actors became ready (unwarmed: ${cold.join(', ')})`);
    worksLook(s.world, { x: 0, y: 0 }); // first Works frame
    const g = fakeG();
    const created = countCanvases(() => {
      for (const sid of cast) {
        const sh = actors.SHEETS[sid];
        for (const [state, n] of Object.entries(sh.states)) {
          for (let i = 0; i < n; i++) {
            sh.frame(state, i);
            if (typeof sh.warmExtra === 'function') sh.warmExtra(state, i);
          }
        }
      }
      for (const e of s.world.enemies) {
        const hook = actors.FOES[e.kind];
        if (hook) hook(g, e, s.world, 0.5, { deadT: Infinity, bornT: Infinity });
      }
    });
    assert.equal(created, 0, `first C4 frame after boot pre-warm baked ${created} canvas(es)`);
  } finally { works.leaveWorks(s.world); }
});
