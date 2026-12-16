// R2-4: every Effects list is bounded like particles (600), dropping the oldest first, so a
// per-step spawner cannot grow render cost without limit. Unknown sprite names are ignored in
// spawn() instead of crashing render() later (dur would be undefined).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Effects } from '../../js/world/effects.js';
import { FX } from '../../js/core/fx.js';
import { ART, frameAt, frameOf } from '../../js/core/art.js';

const CAP = 600;
const img = { width: 4, height: 4 };

test('R2-4: anims, ghosts and lines never exceed the particle cap', () => {
  const fx = new Effects();
  for (let i = 0; i < CAP + 50; i++) {
    fx.spawn('fx_dust', i, i);
    fx.ghost(img, i, i, false);
    fx.line(i, i, i + 1, i, 0.1, '#fff');
    fx.particle(i, i, 0, 0, 1, '#fff');
  }
  assert.equal(fx.anims.length, CAP, 'anims capped');
  assert.equal(fx.ghosts.length, CAP, 'ghosts capped');
  assert.equal(fx.lines.length, CAP, 'lines capped');
  assert.equal(fx.particles.length, CAP, 'particles capped');
  assert.equal(fx.anims[0].x, 50, 'oldest anims dropped first');
  assert.equal(fx.ghosts[0].cx, 50, 'oldest ghosts dropped first');
  assert.equal(fx.lines[0].x0, 50, 'oldest lines dropped first');
  assert.equal(fx.particles[0].x, 50, 'oldest particles dropped first');
});

test('R2-4: capped lists still drain after their lifetimes', () => {
  const fx = new Effects();
  for (let i = 0; i < CAP + 10; i++) {
    fx.spawn('fx_explosion', 0, 0);
    fx.ghost(img, 0, 0, false);
    fx.line(0, 0, 9, 9, 0.2, '#fff');
    fx.particle(0, 0, 0, 0, 0.3, '#fff');
  }
  for (let i = 0; i < 200; i++) fx.update(1 / 120);
  assert.equal(fx.anims.length + fx.ghosts.length + fx.lines.length + fx.particles.length, 0);
});

test('R2-4: a very long tracer line renders a bounded number of pixels', () => {
  const fx = new Effects();
  fx.line(0, 0, 1e9, 0, 0.1, '#fff');
  let rects = 0;
  const g = { globalAlpha: 1, fillStyle: '', fillRect() { rects++; }, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, drawImage() {} };
  fx.render(g);
  assert.ok(rects <= 4097, `fillRects=${rects} for a 1e9px line`);
});

test('R3-1: the particle setting draws a fixed subset (reduced draws a minority, off draws none)', () => {
  const prev = FX.particles;
  const drawnXs = v => {
    FX.particles = v;
    const fx = new Effects();
    for (let i = 0; i < 100; i++) fx.particle(i, i, 0, 0, 10, '#fff');
    const xs = [];
    const g = { globalAlpha: 1, fillStyle: '', fillRect(x) { xs.push(x); }, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, drawImage() {} };
    fx.render(g);
    assert.equal(fx.particles.length, 100, 'all particles still simulate at every setting');
    return xs;
  };
  try {
    // The setting maps full/reduced/off to 1 / 0.4 / 0 (js/core/settings.js); the subset is
    // drawn by index modulo 5, so each quintile step draws that share of the particles.
    const cases = [[1, 100], [0.5, 60], [0.4, 40], [0.2, 20], [0.1, 20], [0.05, 0], [0, 0]];
    for (const [v, want] of cases) assert.equal(drawnXs(v).length, want, `FX.particles=${v} draws ${want}`);
    assert.ok(drawnXs(0.4).length < drawnXs(1).length, 'reduced draws a minority subset');
    assert.deepEqual(drawnXs(0.4).slice(0, 6), [0, 1, 5, 6, 10, 11], 'reduced keeps a fixed subset by index');
  } finally { FX.particles = prev; }
});

test('R4-6: ghost() with a missing image is ignored like spawn(), and renderGhosts skips image-less entries', () => {
  const fx = new Effects();
  fx.ghost(undefined, 0, 0, false);
  fx.ghost(null, 0, 0, false);
  assert.equal(fx.ghosts.length, 0, 'a ghost without an image never enters the list (renderGhosts reads img.height)');
  // Even an entry that bypassed ghost() (direct push in tests/tooling) must not crash the render loop.
  fx.ghosts.push({ img: undefined, cx: 0, bottom: 0, flip: false, life: 0.1 });
  const g = { globalAlpha: 1, fillStyle: '', fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, drawImage() {} };
  assert.doesNotThrow(() => fx.renderGhosts(g));
  assert.equal(g.globalAlpha, 1, 'alpha is restored after skipping');
});

test('R6-1: render()/update() skip anims with unknown/missing sprites or fields instead of throwing', () => {
  const g = { globalAlpha: 1, fillStyle: '', fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, drawImage() {} };
  // The file's threat model (effects.js R5-2 comments): entries pushed directly into the
  // lists are skipped, never crash render. An ART key that does not exist used to make
  // frameAt throw on frames.length before render's !img guard could run.
  const animCases = [
    { sprite: 'fx_no_such', x: 0, y: 0, flip: false, ang: 0, t: 0, dur: 1 },
    { sprite: 'fx_dust' }, // missing t/dur/x/y: progress is NaN
    { x: 0, y: 0, flip: false, ang: 0, t: 0, dur: 1 }, // missing sprite
    null,
    undefined,
  ];
  for (const entry of animCases) {
    const fx = new Effects();
    fx.anims.push(entry);
    assert.doesNotThrow(() => fx.render(g), `anim ${JSON.stringify(entry)} renders without throwing`);
    assert.doesNotThrow(() => fx.update(0.016), `anim ${JSON.stringify(entry)} updates without throwing`);
  }
  // Sibling lists: a nullish entry pushed directly must not crash either loop.
  const fx = new Effects();
  fx.lines.push(null);
  fx.particles.push(null);
  fx.ghosts.push(null);
  assert.doesNotThrow(() => fx.render(g), 'null line/particle entries render without throwing');
  assert.doesNotThrow(() => fx.renderGhosts(g), 'null ghost entries render without throwing');
  assert.doesNotThrow(() => fx.update(0.016), 'null entries update (and drop) without throwing');
  assert.deepEqual([fx.lines.length, fx.particles.length, fx.ghosts.length, fx.anims.length], [0, 0, 0, 0], 'degenerate entries drop on update');

  // Root cause in js/core/art.js: frameAt/frameOf assumed ART[key] exists.
  assert.equal(frameAt('fx_no_such', 0.5), undefined, 'frameAt of an unknown sprite is undefined, not a throw');
  assert.equal(frameOf('fx_no_such', 1, 8), undefined, 'frameOf of an unknown sprite is undefined, not a throw');
  const saved = ART.fx_dust;
  ART.fx_dust = [];
  try {
    assert.equal(frameAt('fx_dust', 0), undefined, 'frameAt of an empty frame list is undefined');
    assert.equal(frameOf('fx_dust', 0, 8), undefined, 'frameOf of an empty frame list is undefined');
  } finally {
    if (saved === undefined) delete ART.fx_dust; else ART.fx_dust = saved;
  }
});

test('R2-4: spawn() with an unknown sprite name is ignored, not rendered', () => {
  const fx = new Effects();
  fx.spawn('fx_no_such_thing', 0, 0);
  assert.equal(fx.anims.length, 0);
  const g = { globalAlpha: 1, fillStyle: '', fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, drawImage() {} };
  assert.doesNotThrow(() => fx.render(g));
});
