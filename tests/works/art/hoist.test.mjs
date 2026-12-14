// The split-shaft hoist animation (js/works/art/astra/hoist.js): pure 9s loop math
// for the distant lift, the rope tug, the recoil swing and the falling dust.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hoistMotion } from '../../../js/works/art/astra/hoist.js';

function near(actual, expected, eps, label) {
  assert.ok(Number.isFinite(actual), `${label}: not finite (${actual})`);
  assert.ok(Math.abs(actual - expected) <= eps, `${label}: expected ~${expected} ±${eps}, got ${actual}`);
}

test('liftY rises uniformly from 650 to -110 across the 9s loop', () => {
  near(hoistMotion(0).liftY, 650, 1e-3, 'liftY(0)');
  near(hoistMotion(2.25).liftY, 460, 1e-3, 'liftY(2.25)');
  near(hoistMotion(4.5).liftY, 270, 1e-3, 'liftY(4.5)');
  near(hoistMotion(8.9).liftY, 650 - 760 * (8.9 / 9), 1e-3, 'liftY(8.9)');
  near(hoistMotion(9).liftY, 650, 1e-3, 'liftY(9) wraps to the bottom');

  // Uniform speed: equal one-second steps anywhere in the loop.
  const step = 760 / 9;
  near(hoistMotion(1).liftY - hoistMotion(2).liftY, step, 1e-3, 'lift speed early');
  near(hoistMotion(5).liftY - hoistMotion(6).liftY, step, 1e-3, 'lift speed late');

  let prev = Infinity;
  for (let i = 0; i < 180; i++) {
    const t = i * 0.05, y = hoistMotion(t).liftY;
    assert.ok(y >= -110 - 1e-3 && y <= 650 + 1e-3, `liftY(${t}) in range, got ${y}`);
    assert.ok(y < prev, `liftY strictly rising at t=${t}: ${y} after ${prev}`);
    prev = y;
  }
});

test('pull rises smoothly from 4s, reaches 1 around 4.6s and is back to 0 by 5s', () => {
  for (const t of [0, 2, 3.9, 4]) near(hoistMotion(t).pull, 0, 1e-3, `pull(${t}) before the tug`);
  for (const t of [5, 5.5, 8.9]) near(hoistMotion(t).pull, 0, 1e-3, `pull(${t}) after the snap`);

  const mid = hoistMotion(4.3).pull;
  assert.ok(mid > 0.15 && mid < 0.85, `pull(4.3) midway through the rise, got ${mid}`);

  let prev = -Infinity;
  for (let i = 0; i <= 10; i++) {
    const t = 4 + i * 0.06, v = hoistMotion(t).pull;
    assert.ok(v >= prev - 1e-9, `pull rising at t=${t}: ${v} after ${prev}`);
    prev = v;
  }

  let peak = -Infinity;
  for (let i = 0; i <= 60; i++) peak = Math.max(peak, hoistMotion(4.5 + i * 0.005).pull);
  assert.ok(peak >= 0.99, `pull reaches ~1 around 4.6s, peak in [4.5,4.8] is ${peak}`);

  for (let i = 0; i <= 900; i++) {
    const t = i * 0.01, v = hoistMotion(t).pull;
    assert.ok(v >= -1e-3 && v <= 1 + 1e-3, `pull(${t}) within 0..1, got ${v}`);
  }
});

test('swing is a damped recoil after the tug and rests by 8s', () => {
  for (const t of [0, 2, 4]) near(hoistMotion(t).swing, 0, 1e-3, `swing(${t}) before the tug`);

  let sign = 0, changes = 0, pos = false, neg = false;
  for (let i = 0; i <= 170; i++) {
    const t = 4.6 + i * 0.02, v = hoistMotion(t).swing;
    assert.ok(Math.abs(v) <= 1 + 1e-3, `swing(${t}) within -1..1, got ${v}`);
    if (v > 0.05) pos = true;
    if (v < -0.05) neg = true;
    if (Math.abs(v) > 0.02) {
      const s = Math.sign(v);
      if (sign && s !== sign) changes++;
      sign = s;
    }
  }
  assert.ok(pos && neg, `swing recoils to both sides (pos=${pos}, neg=${neg})`);
  assert.ok(changes >= 1, `swing oscillates across zero, sign changes=${changes}`);

  const peak = (a, b) => {
    let m = 0;
    for (let t = a; t <= b + 1e-9; t += 0.01) m = Math.max(m, Math.abs(hoistMotion(t).swing));
    return m;
  };
  const early = peak(4.7, 5.7), late = peak(7, 8);
  assert.ok(early > 0.1, `swing recoil is visible, early peak ${early}`);
  assert.ok(late < early, `swing is damped: late peak ${late} < early peak ${early}`);

  for (let i = 0; i <= 19; i++) {
    const t = 8 + i * 0.05, v = hoistMotion(t).swing;
    assert.ok(Math.abs(v) <= 0.05, `swing(${t}) at rest from 8s, got ${v}`);
  }
});

test('dust progresses linearly from 4.7s to 6.7s and is -1 otherwise', () => {
  for (const t of [0, 4.69, 6.71, 8.9]) near(hoistMotion(t).dust, -1, 1e-3, `dust(${t}) inactive`);
  near(hoistMotion(4.72).dust, 0.01, 1e-3, 'dust(4.72) starts');
  near(hoistMotion(5.2).dust, 0.25, 1e-3, 'dust(5.2)');
  near(hoistMotion(5.7).dust, 0.5, 1e-3, 'dust(5.7)');
  near(hoistMotion(6.2).dust, 0.75, 1e-3, 'dust(6.2)');
  near(hoistMotion(6.68).dust, 0.99, 1e-3, 'dust(6.68) ends');
});

test('the motion repeats every 9s and returns exactly the four fields', () => {
  assert.deepEqual(Object.keys(hoistMotion(1.25)).sort(), ['dust', 'liftY', 'pull', 'swing']);

  for (let i = 0; i <= 90; i++) {
    const m = hoistMotion(i * 0.1);
    for (const k of ['liftY', 'pull', 'swing', 'dust']) {
      assert.ok(Number.isFinite(m[k]), `${k} finite at t=${i * 0.1}, got ${m[k]}`);
    }
  }

  for (const t of [0, 0.7, 3.9, 4.3, 4.9, 5.7, 6.8, 8.9]) {
    const base = hoistMotion(t);
    for (const tt of [t + 9, t + 18]) {
      const m = hoistMotion(tt);
      near(m.liftY, base.liftY, 1e-3, `liftY(${tt}) repeats liftY(${t})`);
      near(m.pull, base.pull, 1e-3, `pull(${tt}) repeats pull(${t})`);
      near(m.swing, base.swing, 1e-3, `swing(${tt}) repeats swing(${t})`);
      near(m.dust, base.dust, 1e-3, `dust(${tt}) repeats dust(${t})`);
    }
  }

  const dflt = hoistMotion(5.7), explicit = hoistMotion(5.7, false);
  for (const k of ['liftY', 'pull', 'swing', 'dust']) {
    near(dflt[k], explicit[k], 1e-9, `${k} default reduced=false`);
  }
});

test('reduced motion always returns the parked lift', () => {
  for (const t of [0, 1.5, 4.3, 4.8, 5, 5.7, 8.5, 9, 27.3]) {
    const m = hoistMotion(t, true);
    near(m.liftY, -110, 1e-3, `reduced liftY(${t})`);
    near(m.pull, 0, 1e-3, `reduced pull(${t})`);
    near(m.swing, 0, 1e-3, `reduced swing(${t})`);
    near(m.dust, -1, 1e-3, `reduced dust(${t})`);
  }
});
