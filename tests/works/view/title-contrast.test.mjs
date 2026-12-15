// R2-3: high contrast must visibly apply on the Works title screen, the same way it does in
// rooms (a dark veil over the backdrop, applied live after the baked canvas is drawn, so the
// hero and lamp in front stay at full contrast).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs'; // headless document fake for the title bake
import { ENV_OPTS } from '../../../js/env/env.js';
import { drawWorksTitle } from '../../../js/works/view/title.js';

function recordingCtx() {
  const calls = [];
  const ctx = {
    calls, fillStyle: '', globalAlpha: 1,
    drawImage(...a) { calls.push({ type: 'drawImage', args: a }); },
    fillRect(x, y, w, h) { calls.push({ type: 'fillRect', style: ctx.fillStyle, x, y, w, h }); },
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setTransform() {},
    clearRect() {}, beginPath() {}, fill() {},
  };
  return ctx;
}

test('R2-3: highContrast veils the Works title backdrop; off leaves it untouched', () => {
  const prev = ENV_OPTS.highContrast;
  try {
    ENV_OPTS.highContrast = false;
    const off = recordingCtx();
    drawWorksTitle(off, 7.77);
    assert.ok(!off.calls.some(c => c.type === 'fillRect' && c.w >= 480 && c.h >= 270 && /a6|0\.55|0\.65/i.test(String(c.style))),
      'no full-screen veil with high contrast off');

    ENV_OPTS.highContrast = true;
    const on = recordingCtx();
    drawWorksTitle(on, 7.77);
    const veilAt = on.calls.findIndex(c => c.type === 'fillRect' && c.x === 0 && c.y === 0 && c.w >= 480 && c.h >= 270);
    assert.ok(veilAt >= 0, 'high contrast draws a full-screen veil over the title backdrop');
    assert.ok(on.calls.some((c, i) => i > veilAt && c.type === 'drawImage'), 'live title art still draws after the veil');
  } finally { ENV_OPTS.highContrast = prev; }
});
