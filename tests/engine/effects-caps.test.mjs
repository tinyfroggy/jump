// R2-4: every Effects list is bounded like particles (600), dropping the oldest first, so a
// per-step spawner cannot grow render cost without limit. Unknown sprite names are ignored in
// spawn() instead of crashing render() later (dur would be undefined).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Effects } from '../../js/world/effects.js';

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

test('R2-4: spawn() with an unknown sprite name is ignored, not rendered', () => {
  const fx = new Effects();
  fx.spawn('fx_no_such_thing', 0, 0);
  assert.equal(fx.anims.length, 0);
  const g = { globalAlpha: 1, fillStyle: '', fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, drawImage() {} };
  assert.doesNotThrow(() => fx.render(g));
});
