// PLAY-3 / PLAY-4 / PLAY-7: at every window size and devicePixelRatio, in both scaling modes,
// the whole 480x270 view is on the canvas (never cropped, never a negative offset), pixel mode is
// whole-number whenever the window can hold the view at 1x, and a portrait phone gets the view
// in its upper part with a rotate hint drawn in the space below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resetStorage } from '../../support/harness.mjs';
import { SETTINGS } from '../../../js/core/settings.js';
import { Screen } from '../../../js/render/screen.js';
import { VIEW_W, VIEW_H } from '../../../js/config.js';

globalThis.addEventListener = () => {};

function recCtx() {
  const calls = [];
  const ctx = new Proxy({ calls }, {
    get: (t, k) => (k in t ? t[k] : (...a) => { calls.push([k, ...a]); }),
    set: () => true,
  });
  return ctx;
}
function screenAt(w, h, dpr, mode) {
  globalThis.innerWidth = w;
  globalThis.innerHeight = h;
  globalThis.devicePixelRatio = dpr;
  SETTINGS.scaling = mode;
  const ctx = recCtx();
  const canvas = { width: 0, height: 0, style: {}, getContext: () => ctx };
  return { s: new Screen(canvas), canvas, ctx };
}

const SIZES = [[1280, 720], [1920, 1080], [800, 600], [390, 844], [844, 390], [320, 240], [120, 120], [1021, 574], [480, 270]];
const DPRS = [1, 1.25, 1.5, 2];

test('PLAY-3/4: the whole view is on the canvas at every size, DPR and mode', () => {
  for (const mode of ['fill', 'pixel']) for (const [w, h] of SIZES) for (const dpr of DPRS) {
    const { s, canvas } = screenAt(w, h, dpr, mode);
    const tag = `${mode} ${w}x${h}@${dpr}`;
    assert.ok(s.offX >= 0 && s.offY >= 0, `${tag}: offsets ${s.offX},${s.offY} must not crop`);
    assert.ok(s.offX + VIEW_W * s.scale <= canvas.width + 0.5, `${tag}: view fits the width`);
    assert.ok(s.offY + VIEW_H * s.scale <= canvas.height + 0.5, `${tag}: view fits the height`);
    const fit = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
    if (mode === 'pixel' && fit >= 1) assert.ok(Number.isInteger(s.scale), `${tag}: whole scale ${s.scale}`);
    if (fit < 1) assert.ok(Math.abs(s.scale - fit) < 1e-9, `${tag}: below 1x scales to the exact fit, got ${s.scale}`);
  }
  SETTINGS.scaling = 'fill';
  globalThis.devicePixelRatio = 1;
  resetStorage();
});

test('PLAY-3: pixel mode on a 390x844 phone keeps the HUD corner on screen', () => {
  const { s } = screenAt(390, 844, 1, 'pixel');
  // The hearts are drawn at view (6,6): that point must land inside the canvas.
  assert.ok(s.offX + 6 * s.scale >= 0, `HUD x ${s.offX + 6 * s.scale}`);
  assert.ok(s.scale < 1 && s.offX === 0, `scaled down to fit, scale ${s.scale} offX ${s.offX}`);
  SETTINGS.scaling = 'fill';
  resetStorage();
});

test('PLAY-4: the exact-fit case 1021x574 @1.5 has no -1px offset', () => {
  const { s } = screenAt(1021, 574, 1.5, 'fill');
  assert.ok(s.offY >= 0 && s.offX >= 0, `offsets ${s.offX},${s.offY}`);
  globalThis.devicePixelRatio = 1;
  resetStorage();
});

test('PLAY-7: portrait phones lift the view and draw a rotate hint; landscape does not', () => {
  const p = screenAt(390, 844, 2, 'fill');
  const gap = p.canvas.height - p.s.drawH;
  assert.ok(p.s.portrait, 'portrait detected');
  assert.ok(p.s.offY < gap / 2, `view lifted above centre (offY ${p.s.offY}, gap ${gap})`);
  p.s.present();
  const texts = p.ctx.calls.filter(c => c[0] === 'fillText').map(c => c[1]).join(' ');
  assert.match(texts, /Turn your device/, 'the rotate hint text is drawn');
  for (const c of p.ctx.calls.filter(c => c[0] === 'fillText')) {
    assert.ok(c[3] >= p.s.offY + p.s.drawH, 'hint text is below the view');
  }
  const l = screenAt(844, 390, 2, 'fill');
  assert.ok(!l.s.portrait, 'landscape is not portrait');
  l.s.present();
  assert.ok(!l.ctx.calls.some(c => c[0] === 'fillText'), 'no hint in landscape');
  globalThis.devicePixelRatio = 1;
  resetStorage();
});
