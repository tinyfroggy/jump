// Intake A6/A7/A8 animation timing: hopper breath/sway/comb/drip, lift cable/sway/
// pulse/spark and bin grip/thump/ember/ash. Pure curve checks only: exact fields,
// reduced-motion settled poses, bounds, monotonicity/continuity, cycle wrapping,
// active/inactive windows, and peak/idle behaviour. Room-level checks at the end:
// SCENES.A6/A7/A8 baked/rendered under every presentation setting, and the
// pickups, gates/doors and foes spawning cleanly in the real A6/A7/A8 sims.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hopperMotion } from '../js/works/art/astra/hopper.js';
import { liftMotion } from '../js/works/art/astra/lift.js';
import { binMotion } from '../js/works/art/astra/bin.js';
import { worksSim } from './works-kit.mjs';
import { SCENES } from '../js/works/look.js';
import { richGrid } from '../js/works/art/grid.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~= ${b}`);

// Sample one channel over a time span at a fixed step.
const scan = (fn, from, to, step) => {
  const out = [];
  const n = Math.round((to - from) / step);
  for (let i = 0; i <= n; i++) out.push(fn(from + i * step));
  return out;
};

// --- A6 Hopper Gallery: hopper.js -----------------------------------------------------

test('hopper: returns exactly the four pose fields', () => {
  assert.deepEqual(Object.keys(hopperMotion(1.2)).sort(), ['breath', 'comb', 'drip', 'sway']);
});

test('hopper: reduced motion is the settled still pose at every time', () => {
  for (const t of [0, 1, 3.25, 4.3, 6.5, 20.3]) {
    assert.deepEqual(hopperMotion(t, true), { breath: 0, sway: 0, comb: 0, drip: -1 });
  }
  assert.deepEqual(hopperMotion(4.3, 1), { breath: 0, sway: 0, comb: 0, drip: -1 });
});

test('hopper: breath inhales 0->3s, holds taut 3->3.5s, exhales 3.5->5.6s, then rests', () => {
  const at = (t) => hopperMotion(t).breath;
  near(at(0), 0);
  near(at(1.5), 0.5); // halfway through the inhale (smoothstep midpoint)
  near(at(3), 1); // fully inhaled
  near(at(3.25), 1); // taut hold
  near(at(3.5), 1); // hold ends, exhale starts
  near(at(4.55), 0.5); // halfway through the exhale
  near(at(5.6), 0); // exhale complete
  near(at(6), 0); // quiet rest
  near(at(6.49), 0);
  near(at(6.5), 0); // wraps into the next cycle at rest
  near(at(6.5 + 1.5), 0.5); // next cycle inhales again
  near(at(6.5 + 3.25), 1);
  // Rising through the inhale, flat through the hold, falling through the exhale.
  const rise = scan(at, 0, 3, 0.01);
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i] >= rise[i - 1] - 1e-12, `breath rose unevenly at ${i}`);
  const fall = scan(at, 3.5, 5.6, 0.01);
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] <= fall[i - 1] + 1e-12, `breath fell unevenly at ${i}`);
  near(Math.max(...scan(at, 0, 6.5, 0.005)), 1, 1e-9);
});

test('hopper: sway is a bounded pendulum over the 6.5s cycle with a harmonic', () => {
  const at = (t) => hopperMotion(t).sway;
  near(at(0), 0);
  near(at(1.625), 1); // quarter cycle: sine peak (harmonic vanishes there)
  near(at(3.25), 0); // half cycle
  near(at(4.875), -1); // three-quarter cycle
  near(at(6.5), 0); // wraps to zero
  assert.ok(at(0.8) > 0 && at(0.8) < 1, `sway rising at 0.8s: ${at(0.8)}`);
  assert.ok(at(5.7) < 0 && at(5.7) > -1, `sway falling at 5.7s: ${at(5.7)}`);
  // The harmonic bends the sine: at 45 degrees the value is sin + 0.1*sin(2*theta).
  near(at(0.8125), Math.SQRT1_2 + 0.1);
  const samples = scan(at, 0, 19.5, 0.002);
  for (const v of samples) assert.ok(v >= -1 && v <= 1, `sway ${v} out of -1..1`);
  assert.ok(Math.max(...samples) >= 0.99, 'sway reaches its positive peak');
  assert.ok(Math.min(...samples) <= -0.99, 'sway reaches its negative peak');
  for (let i = 1; i < samples.length; i++) {
    assert.ok(Math.abs(samples[i] - samples[i - 1]) <= 0.01, `sway jumped at sample ${i}`);
  }
});

test('hopper: comb travels at 18px/s on schedule at every 1.3s tooth boundary', () => {
  const at = (t) => hopperMotion(t).comb;
  near(at(0), 0);
  near(at(0.65), 18 * 0.65); // mid-tooth: back on schedule
  near(at(1.3), 18 * 1.3); // tooth boundary: back on schedule
  near(at(6.5), 117); // exactly one cycle's travel per cycle
  near(at(13), 234);
  near(at(19.5), 351);
  for (const t of [0, 0.4, 1.1, 3.3, 6.4]) {
    near(at(t + 1.3) - at(t), 18 * 1.3); // one tooth of travel per 1.3s, anywhere
    near(at(t + 6.5) - at(t), 117);
  }
});

test('hopper: comb catches at each tooth boundary and surges just after it', () => {
  const at = (t) => hopperMotion(t).comb;
  // Centred speed at a catch (t = 1.3s, 2.6s, ...) is the dipped speed
  // 18 * (1 - 0.45) = 9.9px/s; mid-tooth it is the surged speed 18 * 1.45.
  for (const catchT of [1.3, 2.6, 6.5]) {
    near(at(catchT + 0.001) - at(catchT - 0.001), 9.9 * 0.002, 1e-4);
  }
  near(at(0.65 + 0.001) - at(0.65 - 0.001), 26.1 * 0.002, 1e-4);
  // Between catches the comb lags the straight schedule, by at most ~1.7px.
  const lags = scan((t) => 18 * (t % 1.3) - (at(t) - Math.floor(t / 1.3) * 18 * 1.3), 0, 1.3, 0.001);
  assert.ok(Math.max(...lags) > 1 && Math.max(...lags) < 2, `max tooth lag ${Math.max(...lags)}`);
  assert.ok(at(0.325) < 18 * 0.325, 'comb lags the schedule quarter-way into a tooth');
});

test('hopper: comb is monotonic and continuous within and across cycles', () => {
  const samples = scan((t) => hopperMotion(t).comb, 0, 19.5, 0.002);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1] - 1e-9, `comb went backwards at sample ${i}`);
    assert.ok(samples[i] - samples[i - 1] <= 0.06, `comb jumped at sample ${i}`); // <= ~26.1px/s * step
  }
  // No seam at the cycle boundary (it is a tooth boundary, dipped speed).
  near(hopperMotion(6.501).comb - hopperMotion(6.499).comb, 9.9 * 0.002, 1e-4);
});

test('hopper: drip ramps linearly 3.4->5.2s on the exhale and is inactive outside', () => {
  const at = (t) => hopperMotion(t).drip;
  near(at(3.4), 0);
  near(at(4.3), 0.5);
  near(at(5.2), 1);
  for (const t of [0, 2, 3.39, 5.21, 6.4, 6.5 + 3.39, 13.5]) near(at(t), -1);
  near(at(6.5 + 4.3), 0.5); // repeats next cycle
  const ramp = scan(at, 3.4, 5.19, 0.01); // stop one step short: the 5.2 endpoint is checked above
  near(ramp[0], 0);
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i] >= ramp[i - 1], `drip went backwards at ${i}`);
});

test('hopper: cyclic channels repeat every 6.5s while comb keeps unwrapping', () => {
  for (const t of [0.4, 1.625, 3.25, 4.3, 6.4]) {
    const a = hopperMotion(t), b = hopperMotion(t + 6.5);
    near(b.breath, a.breath);
    near(b.sway, a.sway);
    near(b.drip, a.drip);
    near(b.comb - a.comb, 117);
  }
});

test('hopper: all channels stay in bounds and move continuously over three cycles', () => {
  const step = 0.002;
  let prev = hopperMotion(0);
  for (let i = 1; i * step <= 19.5; i++) {
    const t = i * step, m = hopperMotion(t);
    assert.ok(m.breath >= 0 && m.breath <= 1, `breath ${m.breath} at ${t}`);
    assert.ok(Math.abs(m.sway) <= 1, `sway ${m.sway} at ${t}`);
    assert.ok(m.drip === -1 || (m.drip >= 0 && m.drip <= 1), `drip ${m.drip} at ${t}`);
    assert.ok(Math.abs(m.breath - prev.breath) <= 0.01, `breath jump at ${t}`);
    assert.ok(Math.abs(m.sway - prev.sway) <= 0.01, `sway jump at ${t}`);
    // Drip is a -1 sentinel outside its window, so it jumps at the edges by design.
    prev = m;
  }
});

// --- A7 Lift Shaft: lift.js -----------------------------------------------------------

test('lift: returns exactly the four pose fields', () => {
  assert.deepEqual(Object.keys(liftMotion(1.2)).sort(), ['cable', 'pulse', 'spark', 'sway']);
});

test('lift: reduced motion is the settled still pose at every time', () => {
  for (const t of [0, 1, 4.8, 5.5, 10, 23.7]) {
    assert.deepEqual(liftMotion(t, true), { cable: 0, sway: 0, pulse: 0.5, spark: -1 });
  }
  assert.deepEqual(liftMotion(5.5, 'yes'), { cable: 0, sway: 0, pulse: 0.5, spark: -1 });
});

test('lift: cable creeps at 10px/s, halts 4.6->5.1s, catches up and is back on schedule by 6.1s', () => {
  const at = (t) => liftMotion(t).cable;
  near(at(0), 0);
  near(at(1), 10);
  near(at(4.3), 43); // on schedule when the brake-tick decel starts
  near(at(4.6), 44.5); // decel covers half its span at full speed: 43 + 1.5
  near(at(4.85), 44.5); // parked through the brake-tick
  near(at(5.1), 44.5); // still parked at release
  near(at(5.6), 50.75); // ramped up to catch-up speed 25px/s
  near(at(5.8), 55.75); // cruising at 25px/s
  near(at(6.1), 61); // back on schedule: 10px/s * 6.1s
  near(at(8), 80); // plain creep afterwards
  near(at(10), 100); // exactly one cycle's travel per cycle
  near(at(20), 200);
  near(at(14.6), 144.5); // the brake-tick repeats next cycle
  // Deceleration averages half of 10px/s over the 0.3s span.
  near(at(4.6) - at(4.3), 1.5);
  // Catch-up: 25px/s between 5.6s and 5.8s.
  near(at(5.8) - at(5.6), 5);
  // Settling back covers the average of 25px/s and 10px/s over the 0.3s span.
  near(at(6.1) - at(5.8), 5.25);
  for (const t of [0, 0.7, 4.5, 5.3, 6.0, 9.9]) {
    near(at(t + 10) - at(t), 100);
  }
});

test('lift: cable is monotonic and continuous, with matching speed at every join', () => {
  const samples = scan((t) => liftMotion(t).cable, 0, 30, 0.002);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1] - 1e-9, `cable went backwards at sample ${i}`);
    assert.ok(samples[i] - samples[i - 1] <= 0.055, `cable jumped at sample ${i}`); // <= ~25px/s * step
  }
  // [join time, cable speed there in px/s]: symmetric steps across a join cover speed * 0.002.
  const joins = [
    [0, 10], [4.3, 10], [4.6, 0], [5.1, 0], [5.6, 25],
    [5.8, 25], [6.1, 10], [10, 10], [20, 10],
  ];
  for (const [join, speed] of joins) {
    near(liftMotion(join + 0.001).cable - liftMotion(join - 0.001).cable, speed * 0.002, 1e-5);
  }
});

test('lift: sway is a tiny wind sway before the brake-tick and a damped swing after it', () => {
  const at = (t) => liftMotion(t).sway;
  // Before 4.6s only the wind sway 0.15 * sin(2*pi*ct/10) acts.
  near(at(0), 0);
  near(at(1.25), 0.15 * Math.SQRT1_2);
  near(at(2.5), 0.15);
  for (const v of scan(at, 0, 4.6, 0.005)) assert.ok(Math.abs(v) <= 0.15 + 1e-12, `pre-brake sway ${v}`);
  // The brake-tick starts the swing from rest (damped term is zero at 4.6s).
  near(at(4.6), 0.15 * Math.sin((4.6 * Math.PI * 2) / 10));
  // Strong first swing one way, smaller rebound the other way.
  const swing = scan(at, 4.6, 7.2, 0.001);
  const early = Math.max(...swing.slice(0, 800).map(Math.abs)); // 4.6 -> 5.4s
  assert.ok(Math.min(...swing) < -0.5, `first brake swing ${Math.min(...swing)}`);
  assert.ok(Math.max(...scan(at, 5.4, 6.2, 0.001)) > 0.2, 'rebound swing the other way');
  // Damped: the late swing is far smaller than the first.
  const late = Math.max(...scan(at, 6.6, 7.2, 0.001).map(Math.abs));
  assert.ok(late < early * 0.5, `sway damped: late ${late} vs early ${early}`);
  // Faded cleanly by 7.2s: from here to the cycle end only the wind sway remains.
  for (const t of [7.2, 7.5, 8.3, 9.9]) {
    near(at(t), 0.15 * Math.sin((t * Math.PI * 2) / 10));
    assert.ok(Math.abs(at(t)) <= 0.15 + 1e-12);
  }
});

test('lift: sway stays in -1..1, moves continuously and repeats every 10s', () => {
  const samples = scan((t) => liftMotion(t).sway, 0, 30, 0.002);
  for (let i = 0; i < samples.length; i++) {
    assert.ok(Math.abs(samples[i]) <= 1, `sway ${samples[i]} out of -1..1`);
    if (i > 0) assert.ok(Math.abs(samples[i] - samples[i - 1]) <= 0.02, `sway jumped at sample ${i}`);
  }
  for (const t of [0.4, 2.5, 5, 5.5, 8.3]) near(liftMotion(t + 10).sway, liftMotion(t).sway);
});

test('lift: pulse is the 4.8s furnace glow 0.5 + 0.5*sin(2*pi*t/4.8)', () => {
  const at = (t) => liftMotion(t).pulse;
  near(at(0), 0.5);
  near(at(1.2), 1); // quarter period: full glow
  near(at(2.4), 0.5);
  near(at(3.6), 0); // three-quarter period: dark
  near(at(4.8), 0.5);
  near(at(6), 1); // glow period runs on its own clock, not the 10s cycle
  for (const t of [0.3, 1.7, 5.9]) near(at(t + 4.8), at(t));
  const samples = scan(at, 0, 30, 0.002);
  for (const v of samples) assert.ok(v >= -1e-12 && v <= 1 + 1e-12, `pulse ${v} out of 0..1`);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(Math.abs(samples[i] - samples[i - 1]) <= 0.01, `pulse jumped at sample ${i}`);
  }
});

test('lift: spark ramps linearly 4.65->6.25s through the brake-tick and is inactive outside', () => {
  const at = (t) => liftMotion(t).spark;
  near(at(4.65), 0);
  near(at(5.45), 0.5);
  near(at(6.25), 1);
  for (const t of [0, 4, 4.64, 6.26, 9.9, 10 + 4.64, 20 + 6.26]) near(at(t), -1);
  near(at(10 + 5.45), 0.5); // repeats next cycle
  const ramp = scan(at, 4.65, 6.24, 0.01); // stop one step short: the 6.25 endpoint is checked above
  near(ramp[0], 0);
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i] >= ramp[i - 1], `spark went backwards at ${i}`);
});

test('lift: cyclic channels repeat every 10s while cable keeps unwrapping', () => {
  for (const t of [0.4, 2.5, 5, 5.45, 8.3]) {
    const a = liftMotion(t), b = liftMotion(t + 10);
    near(b.sway, a.sway);
    near(b.spark, a.spark);
    near(b.cable - a.cable, 100);
  }
});

// --- A8 Sealed Bin: bin.js --------------------------------------------------------------

test('bin: returns exactly the four pose fields', () => {
  assert.deepEqual(Object.keys(binMotion(1.2)).sort(), ['ash', 'ember', 'grip', 'thump']);
});

test('bin: reduced motion is the settled still pose at every time', () => {
  for (const t of [0, 1, 5, 5.5, 12, 30.1]) {
    assert.deepEqual(binMotion(t, true), { grip: 0, thump: 0, ember: 0.5, ash: -1 });
  }
  assert.deepEqual(binMotion(5, 1), { grip: 0, thump: 0, ember: 0.5, ash: -1 });
});

test('bin: grip clenches peaking 4.8->6.2s with a tiny idle tremor elsewhere', () => {
  const at = (t) => binMotion(t).grip;
  near(at(4.8), 1); // clench peak starts
  near(at(5.5), 1); // clench at full strain
  near(at(6.2), 1); // clench peak ends
  near(at(4.2), 0.5); // halfway up the smoothstep rise (3.6 -> 4.8s)
  near(at(6.8), 0.5); // halfway down the smoothstep fall (6.2 -> 7.4s)
  assert.ok(at(4) > 0.15 && at(4) < 0.5, `grip rising at 4s: ${at(4)}`);
  assert.ok(at(7) > 0.15 && at(7) < 0.5, `grip easing at 7s: ${at(7)}`);
  // Idle tremor away from the clench: 0.1 * (0.5 + 0.5 * sin(2*pi*ct/12)).
  near(at(0), 0.05);
  near(at(3), 0.1); // tremor peak before the clench
  near(at(9), 0); // tremor trough after it
  near(at(12), 0.05); // wraps to the next cycle's tremor
  for (const v of scan(at, 0, 3.6, 0.01)) assert.ok(v >= 0 && v <= 0.1 + 1e-12, `idle grip ${v}`);
  for (const v of scan(at, 7.4, 12, 0.01)) assert.ok(v >= 0 && v <= 0.1 + 1e-12, `idle grip ${v}`);
  // Rising while the clench takes over, falling while it releases.
  const rise = scan(at, 4, 4.8, 0.005);
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i] >= rise[i - 1] - 1e-12, `grip rise uneven at ${i}`);
  const fall = scan(at, 6.2, 7.4, 0.005);
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] <= fall[i - 1] + 1e-12, `grip fall uneven at ${i}`);
  near(Math.max(...scan(at, 0, 12, 0.002)), 1, 1e-9);
});

test('bin: thump is a brief shudder peaking at 4.85s and zero outside 4.5->5.4s', () => {
  const at = (t) => binMotion(t).thump;
  near(at(0), 0);
  near(at(4.5), 0);
  near(at(4.85), 1); // the shudder peak
  near(at(5.4), 0);
  near(at(5.5), 0);
  near(at(11.9), 0);
  near(at(12 + 4.85), 1); // repeats next cycle
  near(at(4.675), 0.5); // halfway up (smoothstep midpoint of 4.5 -> 4.85s)
  near(at(5.125), 0.5); // halfway down (smoothstep midpoint of 4.85 -> 5.4s)
  for (const t of [0, 3, 4.4, 5.5, 8, 12 + 4.4, 12 + 5.5]) near(at(t), 0);
  const rise = scan(at, 4.5, 4.85, 0.002);
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i] >= rise[i - 1] - 1e-12, `thump rise uneven at ${i}`);
  const fall = scan(at, 4.85, 5.4, 0.002);
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] <= fall[i - 1] + 1e-12, `thump fall uneven at ${i}`);
  near(Math.max(...scan(at, 0, 12, 0.001)), 1, 1e-9);
});

test('bin: ember is the slow slag flicker 0.5 + 0.5*sin(2*pi*t/3.2)', () => {
  const at = (t) => binMotion(t).ember;
  near(at(0), 0.5);
  near(at(0.8), 1); // quarter period: brightest
  near(at(1.6), 0.5);
  near(at(2.4), 0); // three-quarter period: darkest
  near(at(3.2), 0.5);
  for (const t of [0.3, 1.9, 7.7]) near(at(t + 3.2), at(t));
  const samples = scan(at, 0, 36, 0.002);
  for (const v of samples) assert.ok(v >= -1e-12 && v <= 1 + 1e-12, `ember ${v} out of 0..1`);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(Math.abs(samples[i] - samples[i - 1]) <= 0.01, `ember jumped at sample ${i}`);
  }
});

test('bin: ash ramps linearly 4.7->7.3s under the thump and is inactive outside', () => {
  const at = (t) => binMotion(t).ash;
  near(at(4.7), 0);
  near(at(6), 0.5);
  near(at(7.3), 1);
  for (const t of [0, 4, 4.69, 7.31, 11.9, 12 + 4.69, 24 + 7.31]) near(at(t), -1);
  near(at(12 + 6), 0.5); // repeats next cycle
  const ramp = scan(at, 4.7, 7.29, 0.01); // stop one step short: the 7.3 endpoint is checked above
  near(ramp[0], 0);
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i] >= ramp[i - 1], `ash went backwards at ${i}`);
});

test('bin: cyclic channels repeat every 12s (ember keeps its own 3.2s period)', () => {
  for (const t of [0.4, 3, 4.85, 6, 9.5]) {
    const a = binMotion(t), b = binMotion(t + 12);
    near(b.grip, a.grip);
    near(b.thump, a.thump);
    near(b.ash, a.ash);
  }
});

test('bin: all channels stay in bounds and move continuously over three cycles', () => {
  const step = 0.002;
  let prev = binMotion(0);
  for (let i = 1; i * step <= 36; i++) {
    const t = i * step, m = binMotion(t);
    assert.ok(m.grip >= 0 && m.grip <= 1, `grip ${m.grip} at ${t}`);
    assert.ok(m.thump >= 0 && m.thump <= 1, `thump ${m.thump} at ${t}`);
    assert.ok(m.ember >= -1e-12 && m.ember <= 1 + 1e-12, `ember ${m.ember} at ${t}`);
    assert.ok(m.ash === -1 || (m.ash >= 0 && m.ash <= 1), `ash ${m.ash} at ${t}`);
    assert.ok(Math.abs(m.grip - prev.grip) <= 0.01, `grip jump at ${t}`);
    assert.ok(Math.abs(m.thump - prev.thump) <= 0.02, `thump jump at ${t}`);
    assert.ok(Math.abs(m.ember - prev.ember) <= 0.01, `ember jump at ${t}`);
    // Ash is a -1 sentinel outside its window, so it jumps at the edges by design.
    prev = m;
  }
});

// --- cross-module -----------------------------------------------------------------------

test('all three modules: default reduced=false, finite values, truthy reduced settles', () => {
  const modules = [
    [hopperMotion, { breath: 0, sway: 0, comb: 0, drip: -1 }],
    [liftMotion, { cable: 0, sway: 0, pulse: 0.5, spark: -1 }],
    [binMotion, { grip: 0, thump: 0, ember: 0.5, ash: -1 }],
  ];
  for (const [fn, settled] of modules) {
    assert.deepEqual(fn(5.5), fn(5.5, false));
    assert.deepEqual(fn(5.5, true), settled);
    assert.deepEqual(fn(5.5, 'reduced'), settled);
    for (let i = 0; i <= 60; i++) {
      const m = fn(i * 0.37);
      for (const k of Object.keys(settled)) {
        assert.ok(Number.isFinite(m[k]), `${fn.name} ${k} not finite at t=${i * 0.37}`);
      }
    }
  }
});

// --- room level: SCENES.A6/A7/A8 bake/render under every presentation setting ------------
// Fake canvas/context (same pattern as works-proving/works-intake-light tests): pen()
// paints with fillRect and room() blits with drawImage, so counting those calls proves
// a variant really drew something, without needing a real canvas.
function makeCtx(stats = null) {
  const ctx = {
    fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: true, lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'alphabetic',
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {}, resetTransform() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, clip() {}, fill() {}, stroke() {},
    ellipse() {}, arc() {}, quadraticCurveTo() {}, bezierCurveTo() {}, fillText() {}, strokeText() {},
    clearRect() {}, setLineDash() {},
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData() {},
    fillRect() { if (stats) stats.fills++; },
    drawImage() { if (stats) stats.draws++; },
  };
  return ctx;
}
function fakeCanvas() {
  const c = {
    width: 0, height: 0, __ctx: null,
    getContext() { return (c.__ctx ??= makeCtx()); },
  };
  return c;
}
globalThis.document.createElement = tag => tag === 'canvas' ? fakeCanvas() : { style: {}, getContext: () => makeCtx() };

test('A6/A7/A8 scenes: bake/terrain/back/front render under every setting, mutating no gameplay state', () => {
  const baseOpts = {
    parallax: 'full', reduceMotion: false, reduceFlashes: false,
    highContrast: false, detail: 'high', particles: 'full',
  };
  const variants = [
    ['normal', {}],
    ['reduceMotion', { reduceMotion: true }],
    ['reduceFlashes', { reduceFlashes: true }],
    ['particles off', { particles: 'off' }],
    ['detail low', { detail: 'low' }],
    ['highContrast', { highContrast: true }],
  ];
  for (const id of ['A6', 'A7', 'A8']) {
    const scene = SCENES[id];
    assert.ok(scene, `${id} has a scene module: the drawn run really draws the ${id} art path`);
    for (const hook of ['bake', 'terrain', 'back', 'front']) assert.equal(typeof scene[hook], 'function', `SCENES.${id}.${hook} is a function`);

    const s = worksSim(id);
    s.idle();
    assert.equal(s.run.roomId, id);
    const level = s.world.level;
    // Primitive gameplay state only: player, run hp/clock, foes, pickups, lifts and gates.
    const snapshot = () => JSON.stringify({
      t: s.world.t,
      roomT: s.world.works.roomT,
      hp: s.world.works.hp,
      p: { x: s.p.x, y: s.p.y, vx: s.p.vx, vy: s.p.vy, grounded: s.p.grounded, charges: { ...s.p.charges } },
      foes: s.world.enemies.map(e => ({ kind: e.kind, x: e.x, y: e.y, hp: e.hp, dead: e.dead })),
      pickups: s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
      lifts: s.world.works.props.lifts.map(l => ({ to: l.to, x: l.x, bottom: l.bottom })),
      gates: s.world.level.gates.map(g => ({ c: g.c, r: g.r })),
      gatesOpen: s.world.level.gatesOpen,
      signs: s.world.props.signs.map(sg => ({ x: sg.x, bottom: sg.bottom, keys: sg.text.keys })),
    });
    const before = snapshot();
    // Two views per room: along its length for the wide rooms, down its shaft for A7.
    const views = id === 'A7' ? [{ x: 0, y: 0 }, { x: 0, y: 480 }] : [{ x: 0, y: 0 }, { x: 480, y: 0 }];
    const frame = (opts, cam) => ({
      id, world: s.world, level, cam, t: 3.8,
      grid: richGrid(level), opts, view: { w: 480, h: 270 },
    });
    for (const [label, over] of variants) {
      const opts = { ...baseOpts, ...over };
      for (const cam of views) {
        const where = `${id} ${label} cam=${cam.x},${cam.y}`;
        const state = scene.bake(frame(opts, cam));
        assert.ok(state && state.far && state.wall, `${where}: bake returns far sky and back wall plates`);
        const terrain = scene.terrain(frame(opts, cam));
        assert.equal(terrain.width, level.width, `${where}: terrain canvas width`);
        assert.equal(terrain.height, level.height, `${where}: terrain canvas height`);
        const stats = { fills: 0, draws: 0 }, f = frame(opts, cam), g = makeCtx(stats);
        scene.back(g, f, state);
        if (scene.front) scene.front(g, f, state);
        assert.ok(stats.draws > 0, `${where}: back/front actually draw (drawImage calls)`);
        assert.equal(snapshot(), before, `${where}: drawing mutated no gameplay state`);
      }
    }
  }
});

// --- room level: pickups, gates/doors and foes spawn cleanly in A6/A7/A8 ------------------

function assertFoesSpawnCleanly(s, id, expectedByKind) {
  const byKind = {};
  for (const e of s.world.enemies) byKind[e.kind] = (byKind[e.kind] || 0) + 1;
  assert.deepEqual(byKind, expectedByKind, `${id} spawns its expected foes`);
  for (const e of s.world.enemies) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `${id} ${e.kind} spawns at a finite position`);
    assert.equal(e.dead, false, `${id} ${e.kind} spawns alive`);
    assert.ok(e.hp > 0, `${id} ${e.kind} spawns at positive HP`);
    assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, `${id} ${e.kind} does not spawn inside rock`);
  }
}

test('A6 Hopper Gallery sim: ring pickup, doors and foes spawn cleanly', () => {
  const s = worksSim('A6');
  s.idle();
  assert.equal(s.run.roomId, 'A6');
  // Ring module: the 'm' glyph (params.m = ['ring']) at col 3, row 11 of the A6 map.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [{ item: 'module:ring', x: 56, bottom: 192, taken: false }],
    'A6 spawns exactly the untaken ring module pickup');
  assert.deepEqual(s.world.works.props.lifts, [], 'A6 has no lift');
  assert.deepEqual(s.world.level.gates, [], 'A6 has no gates');
  assert.deepEqual(s.world.works.info.doors.map(d => d.to), ['A2', 'A5', 'A8'], 'A6 doors lead to A2, A5 and A8');
  // Foes: one 't' tracker, two 'a' carriers and one 'c' salvager in the map.
  assertFoesSpawnCleanly(s, 'A6', { wk_tracker: 1, wk_carrier: 2, wk_salvager: 1 });
});

test('A7 Freight Lift sim: lift to C7, doors and foes spawn cleanly', () => {
  const s = worksSim('A7');
  s.idle();
  assert.equal(s.run.roomId, 'A7');
  assert.deepEqual(s.world.works.props.pickups, [], 'A7 has no pickups');
  // Lift: the 'j' glyph (params.j = [{ to: 'C7' }]) at col 7, row 15 of the A7 map.
  assert.equal(s.world.works.props.lifts.length, 1, 'A7 spawns exactly one lift');
  const lift = s.world.works.props.lifts[0];
  assert.equal(lift.to, 'C7', 'A7 lift leads to C7');
  assert.equal(lift.x, 120, 'lift x (col 7 centre)');
  assert.equal(lift.bottom, 256, 'lift bottom (row 15 floor)');
  assert.deepEqual(s.world.level.gates, [], 'A7 has no gates');
  assert.deepEqual(s.world.works.info.doors.map(d => d.to), ['A4', 'A5', 'B1', 'A13'], 'A7 doors lead to A4, A5, B1 and the Weighing Hall (A13)');
  // Foes: two 't' trackers, one 'd' hound, one 'e' eye and three 'c' salvagers in the map.
  assertFoesSpawnCleanly(s, 'A7', { wk_tracker: 2, wk_hound: 1, wk_salvager: 3, wk_eye: 1 });
});

test('A8 Sealed Bin sim: sniper/sense/vessel pickups, gate, door and foes spawn cleanly', () => {
  const s = worksSim('A8');
  s.idle();
  assert.equal(s.run.roomId, 'A8');
  // Sniper: 'g' (params.g = ['sniper']) at col 3, row 11; sense module: 'm'
  // (params.m = ['sense']) at col 7, row 11; vessel: 'o' at col 55, row 11.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [
      { item: 'gun:sniper', x: 56, bottom: 192, taken: false },
      { item: 'module:sense', x: 120, bottom: 192, taken: false },
      { item: 'vessel', x: 888, bottom: 192, taken: false },
    ],
    'A8 spawns its untaken sniper, sense module and vessel pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'A8 has no lift');
  // Gate: the three 'G' tiles at col 43, rows 9..11 of the A8 map.
  assert.deepEqual(s.world.level.gates, [{ c: 43, r: 9 }, { c: 43, r: 10 }, { c: 43, r: 11 }], 'A8 spawns its three-tile gate');
  assert.equal(s.world.level.gatesOpen, true, 'A8 gate spawns open');
  assert.deepEqual(s.world.works.info.doors.map(d => d.to), ['A6'], 'A8 door leads back to A6');
  // Foes: one 't' tracker and one 'c' salvager in the map.
  assertFoesSpawnCleanly(s, 'A8', { wk_tracker: 1, wk_salvager: 1 });
});
