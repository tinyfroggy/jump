// R-ANIM-17 (row 202): opening the bestiary (?bestiary) on a cold boot enters ZT before
// initActors, so its 22-foe cast used to stay unwarmed and the first frame lazily baked ~290
// canvases (~1.5 s). This runs the real cold order: install ZT, start the run and enter ZT before
// initActors, then boot pre-warm, then check every bestiary sheet is warm and drawing the room's
// foes/art bakes no canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import * as actors from '../../../js/works/art/actors.js';
import { worksLook } from '../../../js/works/view/look.js';
import { warmHeroSheetsSync, roomCastSheets } from '../../../js/works/run/run-warm.js';
import { installBestiary, BESTIARY } from '../../../js/works/world/bestiary.js';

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

test('R-ANIM-17: cold boot into the bestiary warms every foe sheet before the first Works frame', () => {
  const room = installBestiary();
  assert.equal(room, BESTIARY);
  assert.equal(actors.actorsReady(), false, 'cold order: the bestiary is entered before initActors');
  const s = worksSim(room);
  try {
    const cast = roomCastSheets(room);
    assert.ok(cast.length >= 20, `the bestiary has its full foe cast (${cast.length} sheets)`);
    warmHeroSheetsSync(); // the ?bestiary boot path calls this before worksEnterRoom (js/main.js)
    assert.equal(actors.actorsReady(), true, 'boot pre-warm initialised the actors');
    const cold = cast.filter(id => !actors.sheetWarmed(id));
    assert.deepEqual(cold, [], `bestiary cast was warmed when actors became ready (unwarmed: ${cold.join(', ')})`);
    worksLook(s.world, { x: 0, y: 0 });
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
    assert.equal(created, 0, `first bestiary frame after boot pre-warm baked ${created} canvas(es)`);
  } finally { works.leaveWorks(s.world); }
});
