// Vertebrae rooms B1/B3/B4 (Overlook Spine, Repair Bay, Vertebral Lift) animation
// timing: pure flex/knock/hoist, weld/heave/sway and strain/cascade/cable curves,
// bounds, C1 continuity, exact cycle increments, wrapping and reduced motion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spineMotion } from '../js/works/art/astra/spine.js';
import { repairMotion } from '../js/works/art/astra/repair.js';
import { porterMotion } from '../js/works/art/astra/porter.js';
import { worksSim } from './works-kit.mjs';
import { SCENES } from '../js/works/look.js';
import { richGrid } from '../js/works/art/grid.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} !~= ${b}`);

// Sample one channel over a time span at a fixed step.
const scan = (fn, from, to, step) => {
  const out = [];
  for (let t = from; t <= to + 1e-12; t += step) out.push(fn(t));
  return out;
};

test('each module returns exactly its five pose fields, deterministically', () => {
  assert.deepEqual(Object.keys(spineMotion(1.2)).sort(), ['flex', 'furnace', 'hoist', 'knock', 'spark']);
  assert.deepEqual(Object.keys(repairMotion(1.2)).sort(), ['heave', 'lamp', 'sparks', 'sway', 'weld']);
  assert.deepEqual(Object.keys(porterMotion(1.2)).sort(), ['cable', 'cascade', 'ember', 'grip', 'strain']);
  // Pure functions: same input, same pose, and reduced defaults to false.
  assert.deepEqual(spineMotion(2.3), spineMotion(2.3));
  assert.deepEqual(repairMotion(2.3), repairMotion(2.3));
  assert.deepEqual(porterMotion(2.3), porterMotion(2.3));
  assert.deepEqual(spineMotion(2.3), spineMotion(2.3, false));
  assert.deepEqual(repairMotion(2.3), repairMotion(2.3, false));
  assert.deepEqual(porterMotion(2.3), porterMotion(2.3, false));
});

test('reduced motion is the settled pose at every time, for any truthy flag', () => {
  for (const t of [0, 1, 3.8, 5, 20.3, NaN, Infinity]) {
    assert.deepEqual(spineMotion(t, true), { flex: 0.35, knock: 0, hoist: 0, furnace: 0.5, spark: -1 });
    assert.deepEqual(repairMotion(t, true), { weld: 0, heave: 0.3, sway: 0, sparks: -1, lamp: 1 });
    assert.deepEqual(porterMotion(t, true), { strain: 0.4, cascade: -1, cable: 0, grip: 0.4, ember: 0.5 });
  }
  assert.deepEqual(spineMotion(3.8, 1), spineMotion(3.8, true));
  assert.deepEqual(repairMotion(3.8, 1), repairMotion(3.8, true));
  assert.deepEqual(porterMotion(3.8, 1), porterMotion(3.8, true));
});

test('non-finite t is treated as 0 in every module', () => {
  for (const t of [NaN, Infinity, -Infinity, undefined, null]) {
    assert.deepEqual(spineMotion(t), spineMotion(0), `spineMotion(${t})`);
    assert.deepEqual(repairMotion(t), repairMotion(0), `repairMotion(${t})`);
    assert.deepEqual(porterMotion(t), porterMotion(0), `porterMotion(${t})`);
  }
  for (const m of [spineMotion(NaN), repairMotion(Infinity), porterMotion(-Infinity)]) {
    for (const v of Object.values(m)) assert.ok(Number.isFinite(v), `finite value ${v}`);
  }
});

test('negative t wraps into the previous cycle', () => {
  // Spine: cyclic channels match t=4, hoist is one cycle lower, furnace uses t.
  const neg = spineMotion(-1);
  const pos = spineMotion(4);
  near(neg.flex, pos.flex);
  near(neg.knock, pos.knock);
  near(neg.spark, pos.spark);
  near(neg.hoist - pos.hoist, -64);
  near(neg.hoist, -12.8);
  near(neg.furnace, 0.5 + 0.5 * Math.sin((2 * Math.PI * -1) / 3.2));
  near(spineMotion(-5).hoist, -64);
  near(spineMotion(-5).flex, spineMotion(0).flex);
  // Repair: every channel is cycle based, so -1s is exactly the 6.2s pose.
  assert.deepEqual(repairMotion(-1), repairMotion(6.2));
  near(repairMotion(-7.2).weld, repairMotion(0).weld);
  near(repairMotion(-7.2).lamp, repairMotion(0).lamp);
  // Porter: cyclic channels match t=4.4, cable is one cycle lower, ember uses t.
  const negP = porterMotion(-2);
  const posP = porterMotion(4.4);
  near(negP.strain, posP.strain);
  near(negP.cascade, posP.cascade);
  near(negP.grip, posP.grip);
  near(negP.cable - posP.cable, -48);
  near(negP.ember, 0.5 + 0.5 * Math.sin((2 * Math.PI * -2) / 4.0));
  near(porterMotion(-6.4).cable, -48);
});

// --- B1 Overlook Spine ----------------------------------------------------------------

test('spine hoist hits the exact join distances and segment distances', () => {
  const h = (t) => spineMotion(t).hoist;
  near(h(0), 0);
  near(h(1.1), 14.08); // cruise 12.8px/s for 1.1s
  near(h(1.4), 16.6); // decel averages (12.8+4)/2 = 8.4px/s over 0.3s
  near(h(2.1), 19.4); // creep 4px/s for 0.7s
  near(h(2.5), 24.608); // accel averages (4+22.04)/2 = 13.02px/s over 0.4s
  near(h(3.1), 37.832); // catch-up 22.04px/s for 0.6s
  near(h(3.5), 44.8); // settle averages (22.04+12.8)/2 = 17.42px/s over 0.4s
  near(h(5), 64); // exactly one cycle's distance
  near(h(10), 128);
  // Segment distances individually (catch-up speed solves the cycle total):
  near(h(1.4) - h(1.1), 2.52);
  near(h(2.1) - h(1.4), 2.8);
  near(h(2.5) - h(2.1), 5.208);
  near(h(3.1) - h(2.5), 13.224);
  near(h(3.5) - h(3.1), 6.968);
  near(h(5) - h(3.5), 19.2); // cruise again, back on schedule
  // Ramp midpoints from the smoothstep speed integral (SI(0.5) = 0.09375):
  near(h(1.25), 15.7525);
  near(h(2.3), 20.8765);
  near(h(3.3), 41.8935);
});

test('spine hoist is monotonic, continuous and C1 at every join over three cycles', () => {
  const step = 0.002;
  const samples = scan((t) => spineMotion(t).hoist, 0, 15, step);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1] - 1e-9, `hoist went backwards at step ${i}`);
    assert.ok(samples[i] - samples[i - 1] <= 0.045, `hoist jumped at step ${i}`); // <= ~22.04px/s * step
  }
  const joins = [
    [0, 12.8], [1.1, 12.8], [1.4, 4], [2.1, 4], [2.5, 22.04],
    [3.1, 22.04], [3.5, 12.8], [5, 12.8], [10, 12.8],
  ];
  for (const [join, speed] of joins) {
    near(spineMotion(join + 0.001).hoist - spineMotion(join - 0.001).hoist, speed * 0.002, 1e-6);
  }
});

test('spine hoist advances by exactly +64px per 5s cycle', () => {
  for (const t of [0, 0.7, 1.25, 3.3, 4.9]) {
    near(spineMotion(t + 5).hoist - spineMotion(t).hoist, 64);
    near(spineMotion(t + 10).hoist - spineMotion(t).hoist, 128);
  }
});

test('spine flex inhales, holds strained, exhales and trembles at rest', () => {
  const f = (t) => spineMotion(t).flex;
  near(f(0), 0.03); // pulse 0, idle tremor 0.06 * 0.5
  near(f(0.7), 0.5); // halfway up the smoothstep rise
  near(f(1.4), 1);
  near(f(1.75), 1); // strained hold
  near(f(2.1), 1);
  near(f(2.85), 0.5); // halfway down the exhale
  assert.ok(f(1.0) > 0 && f(1.0) < 1, 'rising at 1s');
  assert.ok(f(3.0) > 0 && f(3.0) < 1, 'falling at 3s');
  // Rest tremor after the pulse ends at 3.6s: 0.06 * (0.5 + 0.5*sin(2*pi*ct/1.25)).
  for (const ct of [3.6, 4, 4.5, 4.9]) {
    near(f(ct), 0.06 * (0.5 + 0.5 * Math.sin((2 * Math.PI * ct) / 1.25)));
  }
  near(Math.max(...scan(f, 0, 5, 0.001)), 1, 1e-3);
});

test('spine knock is a sharp pulse peaking at 3.72s and zero outside (3.55, 4.30)', () => {
  const k = (t) => spineMotion(t).knock;
  for (const t of [0, 3, 3.55, 4.3, 4.9, 5, 8.55, 9.3]) near(k(t), 0);
  near(k(3.72), 1);
  near(k(3.635), 0.5); // halfway up
  near(k(4.01), 0.5); // halfway down
  assert.ok(k(3.6) > 0 && k(3.6) < 1);
  assert.ok(k(4.2) > 0 && k(4.2) < 1);
  const window = scan(k, 3.55, 3.72, 0.001);
  for (let i = 1; i < window.length; i++) assert.ok(window[i] >= window[i - 1], `knock rising at ${i}`);
  const fall = scan(k, 3.72, 4.3, 0.001);
  for (let i = 1; i < fall.length; i++) assert.ok(fall[i] <= fall[i - 1], `knock falling at ${i}`);
});

test('spine spark ramps linearly on [3.65, 4.85] and is -1 outside', () => {
  const s = (t) => spineMotion(t).spark;
  near(s(3.65), 0);
  near(s(4.25), 0.5);
  near(s(4.85), 1);
  for (const t of [0, 3.64, 4.86, 4.99, 8.64, 9.86]) near(s(t), -1);
  const ramp = scan(s, 3.65, 4.85, 0.01);
  for (let i = 1; i < ramp.length; i++) {
    assert.ok(ramp[i] >= ramp[i - 1], `spark went backwards at step ${i}`);
    assert.ok(ramp[i] >= 0 && ramp[i] <= 1, `spark ${ramp[i]} at step ${i}`);
  }
});

test('spine furnace follows its own 3.2s sine, not the 5s cycle', () => {
  const g = (t) => spineMotion(t).furnace;
  near(g(0), 0.5);
  near(g(0.8), 1);
  near(g(1.6), 0.5);
  near(g(2.4), 0);
  near(g(3.2), 0.5);
  for (const t of [0.3, 1.1, 4.7]) near(g(t + 3.2), g(t));
  // One 5s cycle later the glow has not repeated (5 is not a multiple of 3.2).
  near(spineMotion(5.8).furnace, 0.5 + 0.5 * Math.sin((2 * Math.PI * 5.8) / 3.2));
});

test('spine cyclic channels repeat every 5s while hoist keeps unwrapping', () => {
  for (const t of [0.4, 1.75, 3.72, 4.25]) {
    const a = spineMotion(t);
    const b = spineMotion(t + 5);
    near(b.flex, a.flex);
    near(b.knock, a.knock);
    near(b.spark, a.spark);
    near(b.hoist - a.hoist, 64);
  }
});

test('spine channels stay in bounds and continuous over three cycles', () => {
  let prev = spineMotion(0);
  for (let t = 0.002; t <= 15; t += 0.002) {
    const m = spineMotion(t);
    assert.ok(m.flex >= 0 && m.flex <= 1, `flex ${m.flex} at ${t}`);
    assert.ok(m.knock >= 0 && m.knock <= 1, `knock ${m.knock} at ${t}`);
    assert.ok(m.spark === -1 || (m.spark >= 0 && m.spark <= 1), `spark ${m.spark} at ${t}`);
    assert.ok(m.furnace >= 0 && m.furnace <= 1, `furnace ${m.furnace} at ${t}`);
    assert.ok(Math.abs(m.flex - prev.flex) <= 0.01, `flex jump at ${t}`);
    assert.ok(Math.abs(m.knock - prev.knock) <= 0.025, `knock jump at ${t}`);
    assert.ok(Math.abs(m.furnace - prev.furnace) <= 0.01, `furnace jump at ${t}`);
    // Spark is a -1 sentinel outside its window, so it jumps at the edges by design.
    prev = m;
  }
});

// --- B3 Repair Bay --------------------------------------------------------------------

test('repair weld sputters in two bursts and is exact zero outside [2.2, 3.6]', () => {
  const w = (t) => repairMotion(t).weld;
  for (const t of [0, 2.19, 2.2, 2.82, 2.85, 2.88, 3.6, 3.61, 7.19, 9.4]) near(w(t), 0);
  near(w(2.42), 1); // first burst plateau
  near(w(2.5), 1);
  near(w(2.58), 1);
  near(w(3.08), 0.92); // second burst plateau, scaled
  near(w(3.16), 0.92);
  near(w(3.24), 0.92);
  near(w(2.31), 0.5); // first burst rise midpoint
  near(w(2.7), 0.5); // first burst fall midpoint
  near(w(2.98), 0.46); // second burst rise midpoint
  near(w(3.42), 0.46); // second burst fall midpoint
  assert.ok(w(2.35) > 0 && w(2.35) < 1);
  assert.ok(w(3.5) > 0 && w(3.5) < 0.92);
  near(Math.max(...scan(w, 2.2, 3.6, 0.001)), 1, 1e-3);
});

test('repair heave breathes laboriously, twitches with the weld and rests at zero', () => {
  const h = (t) => repairMotion(t).heave;
  near(h(0), 0);
  near(h(1.3), 0.425); // breath halfway up (0.5 * 0.85), no weld yet
  near(h(4.7), 0.425); // breath halfway down
  near(h(3.0), 0.99904, 1e-6); // peak breath (1 * 0.85) plus weld twitch
  near(h(3.24), 1); // clamped: 0.85 + 0.25*0.92 > 1
  near(h(6.0), 0);
  near(h(6.5), 0); // at rest between breaths
  near(h(7.19), 0);
  assert.ok(h(2.6) >= 0.85 && h(2.6) <= 1, `heave at peak breath ${h(2.6)}`);
  near(Math.max(...scan(h, 0, 7.2, 0.001)), 1, 1e-3);
  near(Math.min(...scan(h, 0, 7.2, 0.001)), 0);
});

test('repair sway follows the cycle sine plus its second harmonic', () => {
  const s = (t) => repairMotion(t).sway;
  near(s(0), 0);
  near(s(1.8), 1); // sin(pi/2) + 0.14*sin(pi)
  near(s(3.6), 0); // sin(pi) + 0.14*sin(2*pi)
  near(s(5.4), -1); // sin(3*pi/2) + 0.14*sin(3*pi)
  near(s(0.9), Math.sin(Math.PI / 4) + 0.14 * Math.sin(Math.PI / 2));
  for (const t of [0.7, 2.2, 4.1, 6.3]) {
    const theta = (2 * Math.PI * t) / 7.2;
    near(s(t), Math.max(-1, Math.min(1, Math.sin(theta) + 0.14 * Math.sin(2 * theta))));
  }
});

test('repair sparks ramp linearly on [2.25, 4.45] and are -1 outside', () => {
  const s = (t) => repairMotion(t).sparks;
  near(s(2.25), 0);
  near(s(3.35), 0.5);
  near(s(4.45), 1);
  for (const t of [0, 2.24, 4.46, 7.19, 9.44, 11.66]) near(s(t), -1);
  const ramp = scan(s, 2.25, 4.45, 0.02);
  for (let i = 1; i < ramp.length; i++) {
    assert.ok(ramp[i] >= ramp[i - 1], `sparks went backwards at step ${i}`);
    assert.ok(ramp[i] >= 0 && ramp[i] <= 1, `sparks ${ramp[i]} at step ${i}`);
  }
});

test('repair lamp dips to 0.78 through the weld and is full outside', () => {
  const l = (t) => repairMotion(t).lamp;
  near(l(0), 1);
  near(l(2.15), 1);
  near(l(2.25), 0.89); // halfway down the dip
  near(l(2.35), 0.78); // dip plateau, 1 - 0.22
  near(l(3.0), 0.78);
  near(l(3.45), 0.78);
  near(l(3.65), 0.89); // halfway back up
  near(l(3.85), 1);
  near(l(7.19), 1);
});

test('repair channels all repeat every 7.2s', () => {
  for (const t of [0.4, 2.5, 3.16, 5.4]) {
    const a = repairMotion(t);
    const b = repairMotion(t + 7.2);
    near(b.weld, a.weld);
    near(b.heave, a.heave);
    near(b.sway, a.sway);
    near(b.sparks, a.sparks);
    near(b.lamp, a.lamp);
    const c = repairMotion(t + 14.4);
    near(c.weld, a.weld);
    near(c.heave, a.heave);
  }
});

test('repair channels stay in bounds and continuous over three cycles', () => {
  let prev = repairMotion(0);
  for (let t = 0.002; t <= 21.6; t += 0.002) {
    const m = repairMotion(t);
    assert.ok(m.weld >= 0 && m.weld <= 1, `weld ${m.weld} at ${t}`);
    assert.ok(m.heave >= 0 && m.heave <= 1, `heave ${m.heave} at ${t}`);
    assert.ok(m.sway >= -1 && m.sway <= 1, `sway ${m.sway} at ${t}`);
    assert.ok(m.sparks === -1 || (m.sparks >= 0 && m.sparks <= 1), `sparks ${m.sparks} at ${t}`);
    assert.ok(m.lamp >= 0.78 && m.lamp <= 1, `lamp ${m.lamp} at ${t}`);
    assert.ok(Math.abs(m.weld - prev.weld) <= 0.02, `weld jump at ${t}`);
    assert.ok(Math.abs(m.heave - prev.heave) <= 0.01, `heave jump at ${t}`);
    assert.ok(Math.abs(m.sway - prev.sway) <= 0.01, `sway jump at ${t}`);
    assert.ok(Math.abs(m.lamp - prev.lamp) <= 0.01, `lamp jump at ${t}`);
    // Sparks is a -1 sentinel outside its window, so it jumps at the edges by design.
    prev = m;
  }
});

// --- B4 Vertebral Lift ----------------------------------------------------------------

test('porter cable hits the exact join distances and segment distances', () => {
  const c = (t) => porterMotion(t).cable;
  near(c(0), 0);
  near(c(1.8), 13.5); // cruise 7.5px/s for 1.8s
  near(c(2.2), 15.4); // decel averages (7.5+2)/2 = 4.75px/s over 0.4s
  near(c(3.0), 17); // creep 2px/s for 0.8s
  near(c(3.4), 20); // accel averages (2+13)/2 = 7.5px/s over 0.4s
  near(c(4.2), 30.4); // catch-up 13px/s for 0.8s
  near(c(4.6), 34.5); // settle averages (13+7.5)/2 = 10.25px/s over 0.4s
  near(c(6.4), 48); // exactly one cycle's distance
  near(c(12.8), 96);
  near(c(2.2) - c(1.8), 1.9);
  near(c(3.0) - c(2.2), 1.6);
  near(c(3.4) - c(3.0), 3);
  near(c(4.2) - c(3.4), 10.4);
  near(c(4.6) - c(4.2), 4.1);
  near(c(6.4) - c(4.6), 13.5); // cruise again, back on schedule
  // Ramp midpoints from the smoothstep speed integral (SI(0.5) = 0.09375):
  near(c(2.0), 14.79375);
  near(c(3.2), 17.8125);
  near(c(4.4), 32.79375);
});

test('porter cable is monotonic, continuous and C1 at every join over three cycles', () => {
  const step = 0.002;
  const samples = scan((t) => porterMotion(t).cable, 0, 19.2, step);
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1] - 1e-9, `cable went backwards at step ${i}`);
    assert.ok(samples[i] - samples[i - 1] <= 0.027, `cable jumped at step ${i}`); // <= ~13px/s * step
  }
  const joins = [
    [0, 7.5], [1.8, 7.5], [2.2, 2], [3.0, 2], [3.4, 13],
    [4.2, 13], [4.6, 7.5], [6.4, 7.5], [12.8, 7.5],
  ];
  for (const [join, speed] of joins) {
    near(porterMotion(join + 0.001).cable - porterMotion(join - 0.001).cable, speed * 0.002, 1e-6);
  }
});

test('porter cable advances by exactly +48px per 6.4s cycle', () => {
  for (const t of [0, 0.9, 2.0, 3.2, 6.3]) {
    near(porterMotion(t + 6.4).cable - porterMotion(t).cable, 48);
    near(porterMotion(t + 12.8).cable - porterMotion(t).cable, 96);
  }
});

test('porter strain is the deep braced breath peaking through the creep', () => {
  const s = (t) => porterMotion(t).strain;
  near(s(0), 0);
  near(s(1.1), 0.5); // halfway up
  near(s(2.2), 1);
  near(s(2.6), 1); // held strain
  near(s(3.0), 1);
  near(s(4.0), 0.5); // halfway down the exhale
  near(s(5.0), 0);
  near(s(5.5), 0);
  near(s(6.39), 0);
  assert.ok(s(1.0) > 0 && s(1.0) < 1);
  assert.ok(s(4.5) > 0 && s(4.5) < 1);
});

test('porter cascade ramps linearly on [3.05, 5.45] and is -1 outside', () => {
  const c = (t) => porterMotion(t).cascade;
  near(c(3.05), 0);
  near(c(4.25), 0.5);
  near(c(5.45), 1);
  for (const t of [0, 3.04, 5.46, 6.39, 9.44, 11.86]) near(c(t), -1);
  const ramp = scan(c, 3.05, 5.45, 0.02);
  for (let i = 1; i < ramp.length; i++) {
    assert.ok(ramp[i] >= ramp[i - 1], `cascade went backwards at step ${i}`);
    assert.ok(ramp[i] >= 0 && ramp[i] <= 1, `cascade ${ramp[i]} at step ${i}`);
  }
});

test('porter grip follows strain through the brace with an idle tremor', () => {
  const g = (t) => porterMotion(t).grip;
  near(g(0), 0.06); // strain 0, tremor 0.12 * 0.5
  near(g(0.4), 0.12); // tremor peak beats the early strain rise
  near(g(2.2), 1); // full strain
  near(g(3.0), 1);
  // After the exhale the tremor alone remains: 0.12 * (0.5 + 0.5*sin(2*pi*ct/1.6)).
  for (const ct of [5.5, 6.0, 6.3]) {
    near(g(ct), 0.12 * (0.5 + 0.5 * Math.sin((2 * Math.PI * ct) / 1.6)));
  }
  // Grip never drops below the tremor and never exceeds the strain peak while braced.
  for (let t = 0; t <= 6.4; t += 0.01) {
    const m = porterMotion(t);
    assert.ok(m.grip >= m.strain - 1e-12, `grip below strain at ${t}`);
    assert.ok(m.grip + 1e-12 >= 0.12 * (0.5 + 0.5 * Math.sin((2 * Math.PI * (t % 6.4)) / 1.6)) - 1e-9);
  }
});

test('porter ember follows its own 4s sine, not the 6.4s cycle', () => {
  const e = (t) => porterMotion(t).ember;
  near(e(0), 0.5);
  near(e(1), 1);
  near(e(2), 0.5);
  near(e(3), 0);
  near(e(4), 0.5);
  for (const t of [0.3, 1.7, 5.1]) near(e(t + 4), e(t));
  near(porterMotion(6.4 + 1).ember, 0.5 + 0.5 * Math.sin((2 * Math.PI * 7.4) / 4.0));
});

test('porter cyclic channels repeat every 6.4s while cable keeps unwrapping', () => {
  for (const t of [0.4, 2.6, 4.25, 5.9]) {
    const a = porterMotion(t);
    const b = porterMotion(t + 6.4);
    near(b.strain, a.strain);
    near(b.cascade, a.cascade);
    near(b.grip, a.grip);
    near(b.cable - a.cable, 48);
  }
});

test('porter channels stay in bounds and continuous over three cycles', () => {
  let prev = porterMotion(0);
  for (let t = 0.002; t <= 19.2; t += 0.002) {
    const m = porterMotion(t);
    assert.ok(m.strain >= 0 && m.strain <= 1, `strain ${m.strain} at ${t}`);
    assert.ok(m.cascade === -1 || (m.cascade >= 0 && m.cascade <= 1), `cascade ${m.cascade} at ${t}`);
    assert.ok(m.grip >= 0 && m.grip <= 1, `grip ${m.grip} at ${t}`);
    assert.ok(m.ember >= 0 && m.ember <= 1, `ember ${m.ember} at ${t}`);
    assert.ok(Math.abs(m.strain - prev.strain) <= 0.01, `strain jump at ${t}`);
    assert.ok(Math.abs(m.grip - prev.grip) <= 0.01, `grip jump at ${t}`);
    assert.ok(Math.abs(m.ember - prev.ember) <= 0.01, `ember jump at ${t}`);
    // Cascade is a -1 sentinel outside its window, so it jumps at the edges by design.
    prev = m;
  }
});

// --- room level: SCENES.B1/B3/B4 bake/render under every presentation setting ---------------
// Mirrors works-intake-678.test.mjs: fake canvas/context counting fillRect and
// drawImage calls proves a variant really drew something, without a real canvas.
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

test('B1/B3/B4 scenes: bake/terrain/back/front render under every setting, mutating no gameplay state', () => {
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
  // B1: the bridge overlook (bottom) and the shaft crown (top, x >= 960).
  // B3: left and right halves. B4: top-left and bottom-right of the tall room.
  const viewsById = {
    B1: [{ x: 0, y: 2448 }, { x: 960, y: 0 }],
    B3: [{ x: 0, y: 0 }, { x: 480, y: 0 }],
    B4: [{ x: 0, y: 0 }, { x: 480, y: 272 }],
  };
  for (const id of ['B1', 'B3', 'B4']) {
    const scene = SCENES[id];
    assert.ok(scene, `${id} has a scene module: the drawn run really draws the ${id} art path`);
    for (const hook of ['bake', 'terrain', 'back', 'front']) assert.equal(typeof scene[hook], 'function', `SCENES.${id}.${hook} is a function`);

    const s = worksSim(id);
    s.idle();
    assert.equal(s.run.roomId, id);
    const level = s.world.level;
    // Primitive gameplay state only: player, run hp/clock, foes, every prop
    // kind these rooms spawn, gates/cracked walls and signs.
    const snapshot = () => JSON.stringify({
      t: s.world.t,
      roomT: s.world.works.roomT,
      hp: s.world.works.hp,
      p: { x: s.p.x, y: s.p.y, vx: s.p.vx, vy: s.p.vy, grounded: s.p.grounded, charges: { ...s.p.charges } },
      foes: s.world.enemies.map(e => ({ kind: e.kind, x: e.x, y: e.y, hp: e.hp, dead: e.dead })),
      pickups: s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
      rests: s.world.works.props.rests.map(r => ({ id: r.id, x: r.x, bottom: r.bottom })),
      npcs: s.world.works.props.npcs.map(n => ({ npc: n.npc, x: n.x, bottom: n.bottom })),
      lifts: s.world.works.props.lifts.map(l => ({ to: l.to, x: l.x, bottom: l.bottom })),
      hatches: s.world.works.props.hatches.map(h => ({ to: h.to, x: h.x, bottom: h.bottom })),
      lore: s.world.works.props.lore.map(l => ({ lore: l.lore, x: l.x, bottom: l.bottom })),
      levers: s.world.works.props.levers.map(l => ({ x: l.x, bottom: l.bottom })),
      gates: s.world.level.gates.map(g => ({ c: g.c, r: g.r })),
      gatesOpen: s.world.level.gatesOpen,
      cracked: s.world.level.cracked.map(w => ({ c: w.c, r: w.r, broken: w.broken })),
      signs: s.world.props.signs.map(sg => ({ x: sg.x, bottom: sg.bottom, keys: sg.text.keys })),
    });
    const before = snapshot();
    const frame = (opts, cam) => ({
      id, world: s.world, level, cam, t: 3.8,
      grid: richGrid(level), opts, view: { w: 480, h: 270 },
    });
    for (const [label, over] of variants) {
      const opts = { ...baseOpts, ...over };
      for (const cam of viewsById[id]) {
        const where = `${id} ${label} cam=${cam.x},${cam.y}`;
        const state = scene.bake(frame(opts, cam));
        assert.ok(state && state.far && state.wall, `${where}: bake returns far sky and back wall plates`);
        if (id === 'B1') assert.ok(state.span, `${where}: B1 bridge bake returns the span plate`);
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

// --- room level: pickups, doors, props and foes spawn cleanly in B1/B3/B4 -------------------

function assertFoesSpawnCleanly(s, id, expectedByKind) {
  const byKind = {};
  for (const e of s.world.enemies) byKind[e.kind] = (byKind[e.kind] || 0) + 1;
  assert.deepEqual(byKind, expectedByKind, `${id} spawns its expected foes`);
  for (const e of s.world.enemies) {
    assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), `${id} ${e.kind} spawns at a finite position`);
    assert.equal(e.dead, false, `${id} ${e.kind} spawns alive`);
    assert.ok(e.hp > 0, `${id} ${e.kind} spawns at positive HP`);
    if (e.kind === 'wk_hanged') {
      // Shipped exception, pinned exactly: the hanged spawn formula (run.js
      // AIR_FOES: bottom = glyph-tile centre + 5) puts its 16px body 3px into
      // the tile above its glyph tile. Every shipped B hanged glyph sits
      // directly below a solid ceiling it hangs from (B1 x4, B3 x1, B4 x1),
      // so a whole-rect rock test trips on that 3px anchor strip alone. The
      // body below the strip, and the glyph tile at its centre, must be clear.
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y + 3, e.w, e.h - 3), false,
        `${id} wk_hanged does not spawn inside rock below its 3px ceiling anchor`);
      assert.equal(s.world.level.isSolidTile(Math.floor((e.x + e.w / 2) / 16), Math.floor((e.y + e.h / 2) / 16)), false,
        `${id} wk_hanged centre tile is not rock`);
    } else {
      assert.equal(s.world.level.rectHitsSolid(e.x, e.y, e.w, e.h), false, `${id} ${e.kind} does not spawn inside rock`);
    }
  }
}

test('B1 Overlook Spine sim: doors and foes spawn cleanly, no pickups or props', () => {
  const s = worksSim('B1');
  s.idle();
  assert.equal(s.run.roomId, 'B1');
  assert.deepEqual(s.world.works.props.pickups, [], 'B1 has no pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'B1 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'B1 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'B1 has no NPC');
  assert.deepEqual(s.world.works.props.hatches, [], 'B1 has no hatch');
  assert.deepEqual(s.world.works.props.lore, [], 'B1 has no lore');
  assert.deepEqual(s.world.works.props.levers, [], 'B1 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'B1 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'B1 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'B1 gatesOpen spawns true');
  assert.deepEqual(s.world.works.info.doors.map(d => d.to), ['A7', 'B2', 'B8', 'C13'], 'B1 doors lead to A7, B2, B8 and the Bell Chapel (C13)');
  // Foes: 5 eyes, 2 flayers, 4 hanged, 7 salvagers, 9 trackers, 3 pistons, 1 choir.
  assertFoesSpawnCleanly(s, 'B1', {
    wk_eye: 5, wk_flayer: 2, wk_hanged: 4, wk_salvager: 7,
    wk_tracker: 9, wk_piston: 3, wk_choir: 1,
  });
});

test('B3 Repair Bay sim: gunjam + machinegun pickups, C3 hatch, doors and foes spawn cleanly', () => {
  const s = worksSim('B3');
  s.idle();
  assert.equal(s.run.roomId, 'B3');
  // gunjam module behind the cracked wall (x 856, bottom 144) and the
  // machinegun on the central dais (x 424, bottom 176), both untaken.
  assert.deepEqual(
    s.world.works.props.pickups.map(p => ({ item: p.item, x: p.x, bottom: p.bottom, taken: p.taken })),
    [
      { item: 'module:gunjam', x: 856, bottom: 144, taken: false },
      { item: 'gun:machinegun', x: 424, bottom: 176, taken: false },
    ],
    'B3 spawns its untaken gunjam module and machinegun pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'B3 has no lifts');
  assert.deepEqual(s.world.works.props.rests, [], 'B3 has no rest lamp');
  assert.deepEqual(s.world.works.props.npcs, [], 'B3 has no NPC');
  assert.deepEqual(s.world.works.props.lore, [], 'B3 has no lore');
  assert.deepEqual(s.world.works.props.levers, [], 'B3 has no levers');
  assert.deepEqual(
    s.world.works.props.hatches.map(h => ({ to: h.to, x: h.x, bottom: h.bottom })),
    [{ to: 'C3', x: 872, bottom: 256 }],
    'B3 hatch leads to C3');
  assert.deepEqual(s.world.props.signs, [], 'B3 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'B3 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'B3 gatesOpen spawns true');
  assert.equal(s.world.level.cracked.length, 10, 'B3 spawns its ten-tile cracked wall');
  assert.ok(s.world.level.cracked.every(w => !w.broken), 'B3 cracked wall spawns unbroken');
  assert.deepEqual(s.world.works.info.doors.map(d => d.to), ['B2', 'B4', 'B13'], 'B3 doors lead to B2, B4 and the Mending Loft (B13)');
  // Foes: one each of eye, tracker, hanged, flayer and salvager.
  assertFoesSpawnCleanly(s, 'B3', {
    wk_eye: 1, wk_tracker: 1, wk_hanged: 1, wk_flayer: 1, wk_salvager: 1,
  });
});

test('B4 Vertebral Lift sim: rest lamp, attendant, lore, doors and foes spawn cleanly', () => {
  const s = worksSim('B4');
  s.idle();
  assert.equal(s.run.roomId, 'B4');
  assert.deepEqual(s.world.works.props.pickups, [], 'B4 has no pickups');
  assert.deepEqual(s.world.works.props.lifts, [], 'B4 has no lifts');
  assert.deepEqual(
    s.world.works.props.rests.map(r => ({ id: r.id, x: r.x, bottom: r.bottom })),
    [{ id: 'rest:B4', x: 440, bottom: 496 }],
    'B4 spawns its rest lamp');
  assert.deepEqual(
    s.world.works.props.npcs.map(n => ({ npc: n.npc, x: n.x, bottom: n.bottom })),
    [{ npc: 'attendant', x: 504, bottom: 496 }],
    'B4 spawns the attendant NPC beside the rest lamp');
  assert.deepEqual(
    s.world.works.props.lore.map(l => ({ lore: l.lore, x: l.x, bottom: l.bottom })),
    [{ lore: 'spine', x: 376, bottom: 496 }],
    'B4 spawns its spine lore');
  assert.deepEqual(s.world.works.props.hatches, [], 'B4 has no hatch');
  assert.deepEqual(s.world.works.props.levers, [], 'B4 has no levers');
  assert.deepEqual(s.world.props.signs, [], 'B4 has no signs');
  assert.deepEqual(s.world.level.gates, [], 'B4 has no gates');
  assert.equal(s.world.level.gatesOpen, true, 'B4 gatesOpen spawns true');
  assert.deepEqual(s.world.works.info.doors.map(d => d.to), ['B2', 'B3', 'B6', 'B7', 'B5'], 'B4 doors lead to B2, B3, B6, B7 and B5');
  // Foes: 2 flayers, 4 trackers, 1 hanged, 1 choir and 1 salvager.
  assertFoesSpawnCleanly(s, 'B4', {
    wk_flayer: 2, wk_tracker: 4, wk_hanged: 1, wk_choir: 1, wk_salvager: 1,
  });
});
