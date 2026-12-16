// R5-2: the per-line step cap alone does not bound a frame — 600 maximal lines rendered
// 2,458,200 fillRects in one render (~156 ms measured in the browser). Rendering must
// have an aggregate line-step budget. Zero-life lines/particles must not assign NaN to
// globalAlpha (life/max = 0/0), and an anim whose sprite frames are empty must not
// crash render() (the spawn()/ghost() guards' sibling).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs';
import { Effects } from '../../js/world/effects.js';
import { ART } from '../../js/core/art.js';

function countingCtx(alphas) {
  return {
    set fillStyle(v) {}, get fillStyle() { return ''; },
    set globalAlpha(v) { alphas?.push(v); }, get globalAlpha() { return 1; },
    fillRect() { this.n = (this.n || 0) + 1; },
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, drawImage() {},
    n: 0,
  };
}

test('R5-2: 600 maximal lines render within an aggregate step budget, not 600 x 4096', () => {
  const fx = new Effects();
  for (let i = 0; i < 600; i++) fx.line(0, 0, 5000, 5000, 10, '#fff');
  const g = countingCtx();
  fx.render(g);
  assert.ok(g.n <= 40000, `fillRects=${g.n} for 600 maximal lines (was 2458200)`);
  assert.ok(g.n > 0, 'lines still draw');
});

test('R5-2: a single legitimate long tracer still renders its full capped length', () => {
  const fx = new Effects();
  fx.line(0, 0, 3000, 0, 0.1, '#fff'); // a room-diagonal tracer
  const g = countingCtx();
  fx.render(g);
  assert.equal(g.n, 3001, 'one line under the aggregate budget is drawn in full');
});

test('R5-2: zero-life line/particle never assign NaN alpha and draw nothing', () => {
  const fx = new Effects();
  fx.line(0, 0, 10, 10, 0, '#fff');
  fx.particle(0, 0, 0, 0, 0, '#fff');
  fx.line(0, 0, 10, 10, NaN, '#fff');
  fx.particle(0, 0, 0, 0, NaN, '#fff');
  const alphas = [];
  const g = countingCtx(alphas);
  assert.doesNotThrow(() => fx.render(g));
  assert.ok(alphas.every(v => Number.isFinite(v)), `alphas=${JSON.stringify(alphas)} must contain no NaN`);
  assert.equal(g.n, 0, 'dead effects draw no pixels');
});

test('R5-2 sibling: render() skips an anim whose sprite has no frames instead of crashing', () => {
  const saved = ART.fx_dust;
  ART.fx_dust = [];
  try {
    const fx = new Effects();
    fx.spawn('fx_dust', 0, 0);
    fx.anims.push({ sprite: 'fx_dust', x: 0, y: 0, flip: false, ang: 0, t: 0, dur: 0.25 });
    const g = countingCtx();
    assert.doesNotThrow(() => fx.render(g));
  } finally { ART.fx_dust = saved; }
});
