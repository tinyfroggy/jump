// Lighting/vignette readability (owner-approved lighting pass, 2026-12-15): the vignette must
// frame the picture without hiding edge gameplay.
//   - Measured before the fix (480x270 view, vignette on/off paired renders): the old circular
//     gradient (inner r = 0.45*VIEW_H, outer r = 0.62*VIEW_W, strength 0.32 in direction A)
//     darkened left/right edge-mid terrain by ~0.22 alpha and corners by ~0.28. Baked hazards
//     paid for it: worst spike contrast in A6 fell 13.6 -> 8.1 and in A8 13.6 -> 7.7 with the
//     vignette on, while foes/player/pickups (drawn after the vignette) were unchanged.
//   - Caps pinned here: in the default direction the alpha at any edge midpoint stays
//     <= 0.07 and at a corner <= 0.24; no direction exceeds 0.085 / 0.29. The centre is 0.
//   - Direction strengths are pinned with their reason: A 0.25 (was 0.32), B 0.17 (was 0.22),
//     C 0.31 (was 0.40) — lower so the caps hold, while the elliptical shape keeps the corner
//     framing (alpha ~0.22 in A at the corner) that the old circle gave at the edges.
//   - Gameplay sprites and the HUD are never darkened: in the renderer the vignette is drawn
//     over backdrop/terrain, before animated tiles, Works props, foes and the player, and the
//     HUD is drawn on the presented screen canvas afterwards. The Works title (and the chapter
//     home scene) draw it over the baked backdrop only, before the live hero/lamp/menu art.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { ENV_OPTS, clearEnvCache, drawVignette, vignetteAlphaAt, VIGNETTE_SHAPE } from '../../../js/env/env.js';
import { DIRECTIONS, direction } from '../../../js/env/direction.js';
import { VIEW_W, VIEW_H } from '../../../js/config.js';
import { drawWorksTitle } from '../../../js/works/view/title.js';
import { drawHome } from '../../../js/ui/home.js';
import { render } from '../../../js/render/renderer.js';

test('lighting: direction vignette strengths are pinned (lowered so edge caps hold; corners keep the framing)', () => {
  assert.equal(DIRECTIONS.A.vignette, 0.25, 'A (default): 0.25 with the elliptical shape gives ~0.06 at edge-mid, ~0.22 at corners');
  assert.equal(DIRECTIONS.B.vignette, 0.17, 'B (Ashen Restraint, dev comparison): 0.17 keeps its quieter framing under the same caps');
  assert.equal(DIRECTIONS.C.vignette, 0.31, 'C (Stained Liturgy, dev comparison): 0.31 is the strongest look and still caps corner alpha at ~0.29');
  assert.deepEqual({ ...VIGNETTE_SHAPE }, { start: 0.7, end: 1.6 },
    'elliptical normalised distance where darkening starts/ends: edge-mid (d=1) sits early in the falloff, corners (d=1.41) late');
  assert.equal(direction().id, 'A', 'the shipped default direction is still A');
});

test('lighting: vignette alpha is zero at the centre and capped at edges and corners in every direction', () => {
  const cx = VIEW_W / 2, cy = VIEW_H / 2;
  for (const [id, d] of Object.entries(DIRECTIONS)) {
    assert.equal(vignetteAlphaAt(cx, cy, VIEW_W, VIEW_H, d.vignette), 0, `${id}: centre untouched`);
    for (const [name, x, y] of [
      ['left-mid', 0, cy], ['right-mid', VIEW_W - 1, cy], ['top-mid', cx, 0], ['bottom-mid', cx, VIEW_H - 1],
    ]) {
      const a = vignetteAlphaAt(x, y, VIEW_W, VIEW_H, d.vignette);
      assert.ok(a <= 0.085, `${id} ${name} alpha ${a.toFixed(3)} <= 0.085 cap (doors, incoming foes and floor hazards live at the edges)`);
    }
    for (const [name, x, y] of [['TL', 0, 0], ['TR', VIEW_W - 1, 0], ['BL', 0, VIEW_H - 1], ['BR', VIEW_W - 1, VIEW_H - 1]]) {
      const a = vignetteAlphaAt(x, y, VIEW_W, VIEW_H, d.vignette);
      assert.ok(a <= 0.29, `${id} corner ${name} alpha ${a.toFixed(3)} <= 0.29 cap`);
      assert.ok(a > 0.1, `${id} corner ${name} alpha ${a.toFixed(3)} still frames (not abolished)`);
    }
  }
  // Default direction caps, tighter (the shipped look):
  const a = DIRECTIONS.A.vignette;
  assert.ok(vignetteAlphaAt(0, cy, VIEW_W, VIEW_H, a) <= 0.07, 'A left/right edge-mid <= 0.07 (was ~0.22 with the old circle)');
  assert.ok(vignetteAlphaAt(0, 0, VIEW_W, VIEW_H, a) <= 0.24, 'A corner <= 0.24 (was ~0.28)');
  // Monotonic: darker toward the corner along a diagonal, and never above the strength itself.
  const diag = [0.3, 0.5, 0.7, 0.85, 1].map(f => vignetteAlphaAt(cx * (1 - f) + 4, cy * (1 - f) + 4, VIEW_W, VIEW_H, a));
  for (let i = 1; i < diag.length; i++) assert.ok(diag[i] >= diag[i - 1], `alpha grows toward the corner (${diag.join(', ')})`);
  assert.ok(vignetteAlphaAt(0, 0, VIEW_W, VIEW_H, a) <= a, 'alpha never exceeds the direction strength');
});

test('lighting: drawVignette honours the setting, and its no-ImageData fallback keeps the same caps', () => {
  const prev = { ...ENV_OPTS };
  const realCreate = globalThis.document.createElement;
  try {
    const grads = [], stops = [];
    const gradCtx = {
      fillStyle: '',
      createRadialGradient(...args) { grads.push(args); return { addColorStop(off, col) { stops.push([off, col]); } }; },
      fillRect() {}, putImageData() {},
    };
    globalThis.document.createElement = () => ({ width: 0, height: 0, getContext: () => gradCtx });
    const drawn = [];
    const g = { drawImage(...args) { drawn.push(args); } };

    clearEnvCache();
    ENV_OPTS.vignette = false;
    drawVignette(g);
    assert.equal(drawn.length, 0, 'setting off: nothing drawn');

    ENV_OPTS.vignette = true;
    drawVignette(g);
    assert.equal(drawn.length, 1, 'setting on: the cached vignette canvas is drawn once');
    // Node has no ImageData global, so the bake used the gradient fallback: its inner radius
    // must start well outside the old 0.45*VIEW_H (121.5) so edge-mid alpha stays capped.
    assert.ok(grads.length >= 1, 'fallback gradient was created');
    const r0 = grads[0][2], r1 = grads[0][5];
    assert.ok(r0 >= VIEW_W * 0.42, `fallback inner radius ${r0} >= ${VIEW_W * 0.42} (old circle started at ${VIEW_H * 0.45})`);
    assert.ok(r1 > r0 && r1 <= VIEW_W * 0.62, `fallback outer radius ${r1} beyond the inner radius, within the old outer bound`);
    const maxStop = Math.max(...stops.map(([, c]) => parseFloat(String(c).match(/[\d.]+\)$/)?.[0]) || 0));
    assert.ok(Math.abs(maxStop - DIRECTIONS.A.vignette) < 1e-9, `fallback peaks at the direction strength ${DIRECTIONS.A.vignette} (got ${maxStop})`);
  } finally {
    globalThis.document.createElement = realCreate;
    Object.assign(ENV_OPTS, prev);
    clearEnvCache();
  }
});

// A recording context (same pattern as render-settings.test.mjs): fillRect/drawImage logged,
// gradient creation returns a stub, everything else is a harmless deep stub.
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

test('lighting: in a Works room the vignette is drawn before centre-drawn sprites (foes/player are never darkened)', () => {
  const s = worksSim('B2');
  const prev = { ...ENV_OPTS };
  const realCreate = globalThis.document.createElement;
  try {
    globalThis.document.createElement = () => ({ width: 0, height: 0, getContext: () => recordingCtx([]) });
    clearEnvCache();
    ENV_OPTS.vignette = true;
    const calls = [];
    const deep = () => new Proxy(function () {}, {
      get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : deep()),
      apply: () => deep(), set: () => true,
    });
    const screen = {
      sync() {}, present() {}, g: recordingCtx(calls), ctx: deep(), scale: 1, offX: 0, offY: 0,
      toWorld: () => ({ x: 0, y: 0 }), canvas: { style: {} },
    };
    render(screen, s.world, s.input, { open: false });
    const draws = calls.filter(c => c.type === 'drawImage');
    const isVignette = c => c.args.length === 3 && c.args[0] && c.args[0].width === VIEW_W && c.args[0].height === VIEW_H && c.args[1] === 0 && c.args[2] === 0;
    const vIdx = draws.findIndex(isVignette);
    assert.ok(vIdx >= 0, 'vignette canvas drawn in the Works room');
    // drawSprite draws centre-anchored sprites as drawImage(img, -w/2, -h/2): player, foes,
    // pickups and props. At least one such sprite must be drawn after the vignette.
    const spriteAfter = draws.findIndex((c, i) => i > vIdx && c.args.length === 3 && c.args[1] < 0 && c.args[2] < 0);
    assert.ok(spriteAfter > vIdx, 'a centre-drawn gameplay sprite is drawn after (never under) the vignette');
  } finally {
    globalThis.document.createElement = realCreate;
    Object.assign(ENV_OPTS, prev);
    clearEnvCache();
    works.leaveWorks(s.world);
  }
});

function titleCtx() {
  const calls = [];
  const ctx = {
    calls, fillStyle: '', globalAlpha: 1,
    drawImage(...a) { calls.push({ type: 'drawImage', args: a }); },
    fillRect(x, y, w, h) { calls.push({ type: 'fillRect', style: ctx.fillStyle, x, y, w, h }); },
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setTransform() {},
    clearRect() {}, beginPath() {}, fill() {},
    createRadialGradient() { return { addColorStop() {} }; },
  };
  return ctx;
}
const fullFrameDraws = ctx => ctx.calls.filter(c => c.type === 'drawImage' && c.args.length === 3 && c.args[0]?.width === VIEW_W && c.args[0]?.height === VIEW_H && c.args[1] === 0 && c.args[2] === 0);

test('lighting: the Works title draws the vignette over its backdrop, before the live hero/lamp, honouring the setting', () => {
  const prev = { vignette: ENV_OPTS.vignette, highContrast: ENV_OPTS.highContrast };
  try {
    ENV_OPTS.highContrast = false;
    clearEnvCache();
    ENV_OPTS.vignette = false;
    const off = titleCtx();
    drawWorksTitle(off, 7.77);
    assert.equal(fullFrameDraws(off).length, 1, 'vignette off: only the baked backdrop is drawn full-frame');

    clearEnvCache();
    ENV_OPTS.vignette = true;
    const on = titleCtx();
    drawWorksTitle(on, 7.77);
    const frames = fullFrameDraws(on);
    assert.equal(frames.length, 2, 'vignette on: backdrop + vignette full-frame draws (was: setting did nothing on the title)');
    const vigIdx = on.calls.indexOf(frames[1]);
    const spriteAfter = on.calls.findIndex((c, i) => i > vigIdx && c.type === 'drawImage' && c.args.length === 3 && c.args[1] < 0);
    assert.ok(spriteAfter > vigIdx, 'live title art (hero/lamp sprites) draws after the vignette, undarkened');
  } finally {
    ENV_OPTS.vignette = prev.vignette;
    ENV_OPTS.highContrast = prev.highContrast;
    clearEnvCache();
  }
});

test('lighting: the chapter home scene draws the vignette over its backdrop, before the hero, honouring the setting', () => {
  const prev = { vignette: ENV_OPTS.vignette };
  try {
    clearEnvCache();
    ENV_OPTS.vignette = false;
    const off = titleCtx();
    drawHome(off, 2);
    const offFrames = fullFrameDraws(off).length;

    clearEnvCache();
    ENV_OPTS.vignette = true;
    const on = titleCtx();
    drawHome(on, 2);
    const frames = fullFrameDraws(on);
    assert.ok(frames.length >= offFrames + 1, `vignette on adds a full-frame draw (off ${offFrames}, on ${frames.length})`);
    const vigIdx = on.calls.indexOf(frames[frames.length - 1]);
    const spriteAfter = on.calls.findIndex((c, i) => i > vigIdx && c.type === 'drawImage' && c.args.length === 3 && c.args[1] < 0);
    assert.ok(spriteAfter > vigIdx, 'home hero sprite draws after the vignette, undarkened');
  } finally {
    ENV_OPTS.vignette = prev.vignette;
    clearEnvCache();
  }
});
