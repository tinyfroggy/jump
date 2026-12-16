// R4-1/R4-2/R4-5 (QA campaign 4): presentation settings must take effect in every Works room.
//   - R4-1: B6 (the protected B3 chamber) honoured none of highContrast/detail/parallax
//   - R4-2: the vignette setting did nothing in scene rooms (renderer only drew it in env rooms)
//   - R4-5: toggling detail rebaked the Astra scene bake (far/wall/span plates) although that
//           bake reads only parallax; the district bake declares the options it reads
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { ENV_OPTS, clearEnvCache } from '../../../js/env/env.js';
import { SCENES, sceneTerrain, drawSceneBack } from '../../../js/works/view/look.js';
import { richGrid } from '../../../js/works/art/grid.js';
import { render } from '../../../js/render/renderer.js';

// A recording 2d context: fillRect/drawImage calls are logged (with the fillStyle in force,
// so veils are identifiable), every other method/property is a harmless deep stub.
function recordingCtx(log) {
  const base = { fillStyle: '', strokeStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: false, lineWidth: 1 };
  const deep = () => new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : deep()),
    apply: () => deep(), set: () => true,
  });
  return new Proxy(function () {}, {
    get: (t, p) => {
      if (p in base) return base[p];
      if (p === 'fillRect') return (...a) => log.push({ type: 'fillRect', style: base.fillStyle, args: a });
      if (p === 'drawImage') return (...a) => log.push({ type: 'drawImage', args: a });
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (p === 'createImageData' || p === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(0, (w ?? x) * (h ?? y)) * 4), width: w ?? x, height: h ?? y });
      if (p === 'measureText') return () => ({ width: 0 });
      if (p === Symbol.toPrimitive) return () => 0;
      return deep();
    },
    set: (t, p, v) => { base[p] = v; return true; },
    apply: () => deep(),
  });
}
// Canvases the game bakes at runtime (makeCanvas) get the recording context too, so gradient
// creation etc. behave; sizes are plain writable fields like the harness stub.
globalThis.document.createElement = () => ({ width: 0, height: 0, getContext: () => recordingCtx([]) });

const B6_OPTS = { parallax: 'full', reduceMotion: false, reduceFlashes: false, highContrast: false, detail: 'high', particles: 'full', vignette: true };

test('R4-1: B6 honours highContrast (live veil), detail (no mid/close planes, hoists or dust) and parallax', () => {
  const s = worksSim('B6');
  try {
    const scene = SCENES.B6, level = s.world.level;
    const f = opts => ({
      id: 'B6', level, grid: richGrid(level), cam: { x: 400, y: 50 }, t: 1.25,
      view: { w: 480, h: 270 }, world: s.world, opts: { ...B6_OPTS, ...opts },
    });
    const st = scene.bake(f({}));
    const draw = opts => { const log = []; scene.back(recordingCtx(log), f(opts), st); return log; };
    const planes = log => log.filter(e => e.type === 'drawImage' && e.args.length === 3);
    const full = draw({});

    const hc = draw({ highContrast: true });
    assert.ok(
      hc.some(e => e.type === 'fillRect' && e.style === '#090c20a6' && e.args[0] === 0 && e.args[1] === 0 && e.args[2] === 480 && e.args[3] === 270),
      'highContrast veils the B6 backdrop live (same veil as the Astra rooms), over the backdrop only',
    );
    assert.ok(!full.some(e => e.type === 'fillRect' && e.style === '#090c20a6'), 'no veil at the default contrast');

    const low = draw({ detail: 'low' });
    assert.equal(planes(full).length, 3, 'full detail draws all three backdrop planes');
    assert.equal(planes(low).length, 1, 'low detail keeps only the far plane (mid/close planes skipped, district pattern)');
    assert.ok(
      low.filter(e => e.type === 'fillRect').length < full.filter(e => e.type === 'fillRect').length,
      'low detail also drops the hoist machinery drawn over the backdrop',
    );

    const off = draw({ parallax: 'off' });
    assert.notDeepEqual(
      planes(off).map(e => e.args.slice(1)), planes(full).map(e => e.args.slice(1)),
      'parallax off stills the backdrop planes (they no longer follow the camera)',
    );
    const reduced = draw({ parallax: 'reduced' });
    assert.notDeepEqual(
      planes(reduced).map(e => e.args.slice(1)), planes(full).map(e => e.args.slice(1)),
      'reduced parallax moves the backdrop planes less than full',
    );

    const light = opts => { const log = []; scene.light(recordingCtx(log), f(opts)); return log; };
    assert.ok(light({}).length > 0, 'ambience dust is drawn at high detail');
    assert.equal(light({ detail: 'low' }).length, 0, 'low detail removes the B6 ambience dust');
  } finally { works.leaveWorks(s.world); }
});

test('R4-2: the vignette is drawn in scene (Works) rooms and honours the setting', () => {
  const s = worksSim('B2');
  const prev = { ...ENV_OPTS };
  try {
    clearEnvCache(); // fresh vignette cache, so the drawn canvas is this render's
    const deep = () => new Proxy(function () {}, {
      get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : deep()),
      apply: () => deep(), set: () => true,
    });
    const renderCalls = vignette => {
      ENV_OPTS.vignette = vignette;
      const calls = [];
      const screen = {
        sync() {}, present() {}, g: recordingCtx(calls), ctx: deep(), scale: 1, offX: 0, offY: 0,
        toWorld: () => ({ x: 0, y: 0 }), canvas: { style: {} },
      };
      render(screen, s.world, s.input, { open: false });
      return calls.filter(c => c.type === 'drawImage');
    };
    const isVignette = c => c.args.length === 3 && c.args[0] && c.args[0].width === 480 && c.args[0].height === 270 && c.args[1] === 0 && c.args[2] === 0;
    assert.ok(renderCalls(true).some(isVignette), 'vignette canvas drawn over the scene with the setting on');
    assert.ok(!renderCalls(false).some(isVignette), 'vignette canvas not drawn with the setting off');
  } finally { Object.assign(ENV_OPTS, prev); works.leaveWorks(s.world); }
});

test('R4-5: detail toggle does not rebake the Astra bake (parallax does); intake terrain still repaints', () => {
  const s = worksSim('B1');
  const prev = { ...ENV_OPTS };
  try {
    Object.assign(ENV_OPTS, { detail: 'high', highContrast: false, parallax: 'full' });
    const scene = SCENES.B1, cam = { x: 0, y: 0 };
    assert.deepEqual([...(scene.bakeReads || [])], ['parallax'], 'Astra bake declares it reads parallax only');
    const terrainHigh = sceneTerrain(s.world.level, s.world, cam, scene);
    const orig = scene.bake; let bakes = 0;
    scene.bake = f => { bakes++; return orig(f); };
    try {
      const ctx = recordingCtx([]);
      drawSceneBack(ctx, s.world, cam, scene);
      const afterFirst = bakes;
      ENV_OPTS.detail = 'low';
      drawSceneBack(ctx, s.world, cam, scene);
      assert.equal(bakes, afterFirst, 'detail toggle does not rebake far/wall/span plates the bake paints without it');
      assert.notEqual(sceneTerrain(s.world.level, s.world, cam, scene), terrainHigh,
        'intake terrain still repaints on detail (its detailed tiles read the setting)');
      ENV_OPTS.detail = 'high';
      ENV_OPTS.parallax = 'off';
      drawSceneBack(ctx, s.world, cam, scene);
      assert.equal(bakes, afterFirst + 1, 'parallax toggle still rebakes (the Astra far plate is sized by it)');
    } finally { scene.bake = orig; }
  } finally { Object.assign(ENV_OPTS, prev); works.leaveWorks(s.world); }
});

test('R4-5: a bake declaring detail+parallax (district pattern) still rebakes on either toggle; B6 declares neither', () => {
  assert.deepEqual([...(SCENES.B6.bakeReads || [])], [], 'B6 bake reads no presentation option');
  const s = worksSim('A1');
  const prev = { ...ENV_OPTS };
  try {
    Object.assign(ENV_OPTS, { detail: 'high', highContrast: false, parallax: 'full' });
    let bakes = 0;
    const scene = { bakeReads: ['detail', 'parallax'], bake: () => { bakes++; return {}; }, back: () => {} };
    const ctx = recordingCtx([]), cam = { x: 0, y: 0 };
    drawSceneBack(ctx, s.world, cam, scene);
    const n = bakes;
    ENV_OPTS.detail = 'low';
    drawSceneBack(ctx, s.world, cam, scene);
    assert.equal(bakes, n + 1, 'a detail-reading bake rebakes on a detail toggle');
    ENV_OPTS.parallax = 'off';
    drawSceneBack(ctx, s.world, cam, scene);
    assert.equal(bakes, n + 2, 'a parallax-reading bake rebakes on a parallax toggle');
    ENV_OPTS.detail = 'high';
    ENV_OPTS.parallax = 'full';
    drawSceneBack(ctx, s.world, cam, scene);
    assert.equal(bakes, n + 2, 'returning to the cached variant does not rebake again');
  } finally { Object.assign(ENV_OPTS, prev); works.leaveWorks(s.world); }
});
