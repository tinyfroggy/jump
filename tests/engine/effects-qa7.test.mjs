// Campaign 7 render regression (R7-6): Effects.update() threw on primitive entries
// pushed directly into a list (strict-mode property assignment on a number/string),
// and addShake(NaN) poisoned shake to NaN permanently (Math.max(NaN, x) is NaN).
// Render paths already skip degenerate entries (R6-1); update must match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Effects } from '../../js/world/effects.js';

const stubCtx = () => ({
  fillStyle: null, globalAlpha: 1,
  fillRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage() {},
});

test('R7-6: update() does not throw on primitive entries pushed directly, and drops them', () => {
  for (const list of ['particles', 'lines', 'anims', 'ghosts']) {
    const fx = new Effects();
    fx[list].push(42, 'str', true);
    assert.doesNotThrow(() => fx.update(1 / 60), `${list}: primitive entries update without throwing`);
    assert.equal(fx[list].length, 0, `${list}: primitive entries are compacted away`);
    assert.doesNotThrow(() => fx.render(stubCtx()), `${list}: primitives render without throwing`);
    assert.doesNotThrow(() => fx.renderGhosts(stubCtx()), `${list}: primitives ghost-render without throwing`);
  }
});

test('R7-6: a valid entry beside primitives still updates normally', () => {
  const fx = new Effects();
  fx.particles.push(42);
  fx.particle(10, 10, 0, 0, 1, '#fff');
  fx.particles.push('str');
  fx.lines.push(42);
  fx.line(0, 0, 5, 5, 1, '#fff');
  assert.doesNotThrow(() => fx.update(0.5));
  assert.equal(fx.particles.length, 1, 'the real particle survives');
  assert.equal(fx.particles[0].life, 0.5, 'the real particle aged by dt');
  assert.equal(fx.lines.length, 1, 'the real line survives');
  assert.equal(fx.lines[0].life, 0.5, 'the real line aged by dt');
});

test('R7-6: addShake ignores NaN/Infinity/non-positive amounts instead of poisoning shake', () => {
  const fx = new Effects();
  fx.addShake(5);
  fx.addShake(NaN);
  assert.equal(fx.shake, 5, 'addShake(NaN) leaves shake finite and unchanged');
  fx.addShake(Infinity);
  assert.equal(fx.shake, 5, 'addShake(Infinity) cannot make shake permanent');
  fx.addShake(-3);
  fx.addShake(0);
  assert.equal(fx.shake, 5, 'non-positive amounts never lower or clear shake (Math.max semantics kept)');
  fx.update(0.016);
  assert.ok(Number.isFinite(fx.shake) && fx.shake > 0, 'shake still decays from a finite value');
});

test('R7-6: update(NaN) does not poison shake or the lists', () => {
  const fx = new Effects();
  fx.addShake(4);
  fx.particle(0, 0, 1, 1, 1, '#fff');
  assert.doesNotThrow(() => fx.update(NaN));
  assert.ok(Number.isFinite(fx.shake), 'shake stays finite after a NaN dt');
  assert.equal(fx.particles.length, 1, 'entries are not aged into NaN by a NaN dt');
  assert.ok(Number.isFinite(fx.particles[0].life), 'particle life stays finite');
});

test('R7-6 sibling: a shake already poisoned to NaN heals on the next update', () => {
  const fx = new Effects();
  fx.shake = NaN; // direct assignment, as tooling could do
  fx.update(1 / 60);
  assert.ok(Number.isFinite(fx.shake) && fx.shake >= 0, 'update restores a finite shake instead of propagating NaN forever');
});
