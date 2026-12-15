// R5-6: the Works title backdrop was baked once at the VIEW_W x VIEW_H in force at
// first draw and never rebuilt, so switching camera mode (384x216 <-> 480x270) left
// black bands / crops. The baked canvas must be rebuilt when the view size changes.
// Sibling (report suspicion S-c, same pattern): fgTemp in js/env/scene.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { setViewSize } from '../../../js/config.js';
import { drawWorksTitle } from '../../../js/works/view/title.js';
import { drawSceneFg } from '../../../js/env/scene.js';

function recordingCtx() {
  const seen = [];
  return {
    seen, fillStyle: '', globalAlpha: 1,
    drawImage(img, ...a) { seen.push(img); },
    fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setTransform() {},
    clearRect() {}, beginPath() {}, fill() {},
  };
}

test('R5-6: title backdrop canvas matches the current view size after a camera switch', () => {
  try {
    setViewSize(384, 216);
    let g = recordingCtx();
    drawWorksTitle(g, 1);
    assert.equal(g.seen[0].width, 384, 'baked at the first view size');
    assert.equal(g.seen[0].height, 216);

    setViewSize(480, 270);
    g = recordingCtx();
    drawWorksTitle(g, 1);
    assert.equal(g.seen[0].width, 480, 'rebaked at the new view size (no black band on the right)');
    assert.equal(g.seen[0].height, 270);

    setViewSize(384, 216);
    g = recordingCtx();
    drawWorksTitle(g, 1);
    assert.equal(g.seen[0].width, 384, 'rebaked again on the way back (no stale crop)');
  } finally { setViewSize(480, 270); }
});

test('R5-6 sibling: env fgTemp canvas matches the current view size after a switch', () => {
  const fg = { width: 960, height: 540, getContext: () => recordingCtx() };
  const mask = { width: 960, height: 540, getContext: () => recordingCtx() };
  const built = { fg, kfg: [0, 0] };
  try {
    setViewSize(384, 216);
    let g = recordingCtx();
    drawSceneFg(g, built, mask, { x: 0, y: 0 });
    assert.equal(g.seen[0].width, 384, 'fgTemp created at the first view size');

    setViewSize(480, 270);
    g = recordingCtx();
    drawSceneFg(g, built, mask, { x: 0, y: 0 });
    assert.equal(g.seen[0].width, 480, 'fgTemp recreated at the new view size');
    assert.equal(g.seen[0].height, 270);
  } finally { setViewSize(480, 270); }
});
