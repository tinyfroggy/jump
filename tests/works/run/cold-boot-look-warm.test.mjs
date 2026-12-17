// R-ANIM-17 (row 202): whatever the boot order, the room entered before actors were ready must be
// warmed when actors become ready, not left to bake lazily during the first draw. This runs the
// cold order without any boot pre-warm: the first Works look calls initActors, the ready hook must
// warm the pending room cast (B2: 6 foe sheets) before the frame draws them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import * as actors from '../../../js/works/art/actors.js';
import { worksLook } from '../../../js/works/view/look.js';
import { roomCastSheets } from '../../../js/works/run/run-warm.js';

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

test('R-ANIM-17: first Works look warms a room entered before initActors; its cast draws with no bakes', () => {
  assert.equal(actors.actorsReady(), false, 'cold order: the room is entered before initActors');
  const s = worksSim('B2');
  try {
    const cast = roomCastSheets('B2');
    assert.ok(cast.length >= 5, `B2 has a foe cast (${cast.join(', ')})`);
    worksLook(s.world, { x: 0, y: 0 }); // first Works frame initialises the actors
    assert.equal(actors.actorsReady(), true, 'first Works look initialised the actors');
    const cold = cast.filter(id => !actors.sheetWarmed(id));
    assert.deepEqual(cold, [], `B2 cast was warmed on actor readiness (unwarmed: ${cold.join(', ')})`);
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
    assert.equal(created, 0, `B2 cast draw after the first look baked ${created} canvas(es)`);
  } finally { works.leaveWorks(s.world); }
});
