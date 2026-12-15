// Room plate cache regressions (QA campaign 2):
//   - R2-1: revisiting a room outside the last 4 must not repaint its terrain plate when the
//           working set fits the byte budget, and the cache must stay bounded for a full tour
//   - R2-2: toggling reduceMotion / highContrast must not rebake scene state that does not read
//           them (highContrast still repaints intake terrain, which does read it; R4-5 corrected
//           the detail leg: the Astra bake reads parallax only, so detail must not rebake it)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { ENV_OPTS } from '../../../js/env/env.js';
import { SCENES, sceneTerrain, drawSceneBack } from '../../../js/works/view/look.js';

const cam0 = { x: 0, y: 0 };
const deep = () => new Proxy(function () {}, { get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), set: () => true });

function withOpts(patch, fn) {
  const prev = { ...ENV_OPTS };
  Object.assign(ENV_OPTS, patch);
  try { return fn(); } finally { Object.assign(ENV_OPTS, prev); }
}
function terrainOf(id) {
  const s = worksSim(id);
  try { return sceneTerrain(s.world.level, s.world, cam0, SCENES[id]); }
  finally { works.leaveWorks(s.world); }
}

test('R2-1: a six-room cycle reuses terrain plates (working set fits the byte budget)', () => {
  const first = terrainOf('A1');
  for (const id of ['A2', 'A3', 'A4', 'A5', 'A6']) terrainOf(id);
  assert.equal(terrainOf('A1'), first, 'A1 is still cached after visiting five other rooms');
});

test('R2-2: reduceMotion/highContrast toggles do not rebake scene state that ignores them', () => {
  withOpts({ detail: 'high', highContrast: false, reduceMotion: false, parallax: 'reduced' }, () => {
    const s = worksSim('B1');
    try {
      const scene = SCENES.B1, orig = scene.bake;
      let bakes = 0;
      scene.bake = f => { bakes++; return orig(f); };
      try {
        drawSceneBack(deep(), s.world, cam0, scene);
        const afterFirst = bakes;
        assert.ok(afterFirst >= 1, 'baseline bake ran');
        ENV_OPTS.reduceMotion = true;
        drawSceneBack(deep(), s.world, cam0, scene);
        assert.equal(bakes, afterFirst, 'reduceMotion toggle does not rebake (no bake reads it)');
        ENV_OPTS.highContrast = true;
        drawSceneBack(deep(), s.world, cam0, scene);
        assert.equal(bakes, afterFirst, 'highContrast toggle does not rebake (veil is applied live in back())');
        ENV_OPTS.parallax = 'full';
        drawSceneBack(deep(), s.world, cam0, scene);
        assert.equal(bakes, afterFirst + 1, 'parallax toggle rebakes (the Astra bake reads it: it sizes the far plate)');
        ENV_OPTS.detail = 'low';
        drawSceneBack(deep(), s.world, cam0, scene);
        assert.equal(bakes, afterFirst + 1, 'detail toggle does not rebake the Astra bake (R4-5: it never reads detail; intake terrain repaints separately)');
      } finally { scene.bake = orig; }
    } finally { works.leaveWorks(s.world); }
  });
});

test('R2-2: highContrast repaints intake terrain (reads it) but not B6 terrain (does not)', () => {
  withOpts({ detail: 'high', highContrast: false, reduceMotion: false }, () => {
    const b6a = terrainOf('B6');
    ENV_OPTS.highContrast = true;
    assert.equal(terrainOf('B6'), b6a, 'B6 terrain is highContrast-independent');
    ENV_OPTS.highContrast = false;
    const b2a = terrainOf('B2');
    ENV_OPTS.highContrast = true;
    assert.notEqual(terrainOf('B2'), b2a, 'B2 is an intake room: detailed tiles are suppressed under highContrast');
  });
});

test('R2-1: the plate cache stays bounded — a full tour evicts the oldest rooms', () => {
  withOpts({ detail: 'high', highContrast: false, reduceMotion: false }, () => {
    const first = terrainOf('A1');
    for (const id of ['B1', 'B2', 'B5', 'B7', 'B8', 'B4', 'C4', 'C8', 'A7', 'C5', 'B14', 'A2', 'A5', 'C2', 'C9']) terrainOf(id);
    assert.notEqual(terrainOf('A1'), first, 'after a tour larger than the byte budget, A1 was evicted and repainted');
  });
});
