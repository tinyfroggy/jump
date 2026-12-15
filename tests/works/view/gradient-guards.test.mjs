// R5-5: gradient-less canvas contexts (the Node test harness's stub shape, where every
// method returns undefined) crashed four draw sites that call createRadialGradient /
// createLinearGradient without checking the returned gradient — glow() in the Works
// world draw (15 of 30 rooms), drawSky, the lantern light cone, and the chapter death
// rim. The HEAD vignette fix guarded only drawVignette; these sites must tolerate a
// missing gradient the same way (skip the glow, keep drawing everything else).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, REAL_ROOMS } from '../../support/works-kit.mjs';
import { drawWorksWorld, drawWorksFront } from '../../../js/works/view/render.js';
import { drawSky } from '../../../js/works/custom/art.js';
import { drawChapterHud } from '../../../js/chapter/render.js';
import { PROPS } from '../../../js/works/art/actors.js';
import '../../../js/works/art/actors/traps.js';

// The harness stub shape: any method call returns undefined, properties are settable.
const gradientLess = () => new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : () => {}),
  set: (t, k, v) => { t[k] = v; return true; },
});

test('R5-5: drawWorksWorld/drawWorksFront survive a gradient-less ctx in every Works room', () => {
  const thrown = [];
  for (const id of REAL_ROOMS) {
    const s = worksSim(id);
    try {
      const g = gradientLess();
      drawWorksWorld(g, s.world);
      drawWorksFront(g, s.world);
    } catch (e) { thrown.push(`${id}: ${e.message}`); }
    works.leaveWorks(s.world);
  }
  assert.deepEqual(thrown, [], 'no room may throw on a gradient-less context');
});

test('R5-5: drawSky survives a gradient-less ctx', () => {
  assert.doesNotThrow(() => drawSky(gradientLess(), { sky: ['#101020', '#202030'] }));
});

test('R5-5: the chapter death rim survives a gradient-less ctx', () => {
  const screen = { ctx: gradientLess(), scale: 1, offX: 0, offY: 0 };
  const world = {
    t: 0,
    chapter: {
      maxHp: 3, hp: 3, relics: new Set(), boss: null, banner: null, finished: null,
      fade: { kind: 'death', t: 0.1, mid: 0.4, end: 1 },
    },
  };
  assert.doesNotThrow(() => drawChapterHud(screen, world));
});

test('R5-5: the lantern light cone survives a gradient-less ctx', () => {
  const tr = { t: 0, list: [{ kind: 'lantern', x: 100, y: 50, panes: [] }] };
  const world = { level: { cols: 99, solid: new Array(99 * 99).fill(0) } };
  assert.equal(typeof PROPS.trap, 'function', 'trap prop hook is registered');
  assert.doesNotThrow(() => PROPS.trap(gradientLess(), world, tr, 0));
});
