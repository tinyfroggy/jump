// Controller aim bench (M2 phase 3): legacy (pre-M2) vs new pipeline on identical
// synthetic stick traces. MOCKED INPUT: measures the software path only.
// Usage: node tools/bench/stick.mjs > reports/m2-game-feel/data/stick.txt
import { padInput, angOf, angDiff } from '../../tests/support/padenv.mjs';
import { STICK_DEFAULTS, STICK_LEGACY } from '../../js/core/stick.js';
import { STEP } from '../../js/config.js';

const PROFILES = { legacy: STICK_LEGACY, new: STICK_DEFAULTS, 'new, no guard': { ...STICK_DEFAULTS, guard: 0 } };
let aimState = { x: 1, y: 0 };
const aimOf = env => {
  if (env.input.padActive && env.input.padAim) aimState = { ...env.input.padAim };
  return aimState;
};
const fresh = cfg => { aimState = { x: 1, y: 0 }; localStorage.clear(); return padInput(undefined, cfg); };

// Deterministic PRNG.
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

function out(title, rows) {
  console.log(`\n## ${title}`);
  for (const r of rows) console.log(r);
}

// 1. Directional error: hold a direction at magnitude m, read the aim.
{
  const rows = ['profile          | mag 1.0 max err | mag 0.5 | mag 0.30 | mag 0.20 | mag 0.15 (dz) | inputs ignored'];
  for (const [name, cfg] of Object.entries(PROFILES)) {
    const cols = [];
    let ignored = 0, total = 0;
    for (const mag of [1, 0.5, 0.3, 0.2, 0.16]) {
      let worst = 0;
      for (let deg = -180; deg < 180; deg += 5) {
        const env = fresh(cfg);
        env.stickDeg(0); env.poll(); aimOf(env);
        env.stick(0, 0); env.poll(200); env.poll(200);
        env.stickDeg(deg, mag); env.poll();
        const e = angDiff(angOf(aimOf(env)), deg);
        total++;
        if (e > 1) ignored++;
        worst = Math.max(worst, e);
      }
      cols.push(`${worst.toFixed(1)}°`);
    }
    rows.push(`${name.padEnd(16)} | ${cols.join(' | ')} | ${ignored}/${total}`);
  }
  out('Directional error (stick held at angle, 5° steps; max error in degrees)', rows);
}

// 2. Flick latency: physical stick travel from one direction to another over `travel` ms,
//    sampled every 4 ms. Report ms after the flick starts until aim is within 2° of target.
{
  const rows = ['profile          | 90° flick (24ms travel) | 180° flick through centre (24ms) | 180° slow (60ms)'];
  for (const [name, cfg] of Object.entries(PROFILES)) {
    const res = [];
    for (const [turn, travel, through] of [[90, 24, false], [180, 24, true], [180, 60, true]]) {
      const times = [];
      for (let start = -180; start < 180; start += 30) {
        const env = fresh(cfg);
        env.stickDeg(start); env.poll(); aimOf(env);
        const target = start + turn;
        let t = 0, hit = null;
        for (let k = 1; t < 300; k++) {
          t = k * 4;
          const u = Math.min(1, t / travel);
          if (through) {
            // straight line through the centre: magnitude dips to 0 halfway
            const m = Math.abs(1 - 2 * u), deg = u < 0.5 ? start : target;
            env.stickDeg(deg, m);
          } else {
            env.stickDeg(start + turn * u, 1); // rim roll
          }
          env.poll(4);
          if (hit === null && angDiff(angOf(aimOf(env)), target) < 2) hit = t;
        }
        times.push(hit ?? 999);
      }
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      res.push(`${avg.toFixed(1)} ms (max ${Math.max(...times)})`);
    }
    rows.push(`${name.padEnd(16)} | ${res.join(' | ')}`);
  }
  out('Flick response: ms from flick start until aim within 2° of the target (lower = more responsive; the stick itself needs the travel time)', rows);
}

// 3. Release spring-back: release from a random direction with a random overshoot.
{
  const rows = ['profile          | releases | aim flipped >90° on release | final aim error'];
  for (const [name, cfg] of Object.entries(PROFILES)) {
    seed = 777;
    let flips = 0, errSum = 0;
    const N = 500;
    for (let i = 0; i < N; i++) {
      const env = fresh(cfg);
      const deg = rnd() * 360 - 180, over = 0.08 + rnd() * 0.22; // overshoot 0.08..0.30
      env.stickDeg(deg); env.poll(); aimOf(env);
      for (const m of [0.55, 0.12, -over, -over * 0.5, -over * 0.15, 0]) { env.stickDeg(deg, m); env.poll(4); aimOf(env); }
      for (let k = 0; k < 10; k++) { env.poll(8); aimOf(env); }
      const e = angDiff(angOf(aimOf(env)), deg);
      if (e > 90) flips++;
      errSum += e;
    }
    rows.push(`${name.padEnd(16)} | ${N} | ${flips} (${(100 * flips / N).toFixed(1)}%) | mean ${(errSum / N).toFixed(1)}°`);
  }
  out('Release spring-back (overshoot 0.08-0.30 opposite the held direction)', rows);
}

// 4. Device arbitration: 60 s of pad play with 1-2 px mouse jitter every 500 ms, and
//    60 s of mouse play with the left stick held.
{
  const rows = ['profile          | pad play + mouse jitter: aim stolen | mouse play + held left stick: aim stolen'];
  for (const [name, cfg] of Object.entries(PROFILES)) {
    const a = fresh(cfg);
    a.stickDeg(45); a.poll(); a.stick(0, 0);
    a.mouse(300, 300);
    let stolenA = 0;
    for (let t = 0; t < 60000; t += 8) {
      a.poll(8);
      if (t % 500 === 0) a.mouse(300 + (t % 1000 ? 1 : 0), 300 + (t % 1500 ? 0 : 2));
      if (a.input.aimDevice !== 'pad') { stolenA++; a.stickDeg(45); a.poll(); a.stick(0, 0); }
    }
    const b = fresh(cfg);
    b.left(0.6); b.poll(); b.mouse(10, 10); b.click(); b.mouse(60, 60);
    let stolenB = 0;
    for (let t = 0; t < 60000; t += 8) {
      b.poll(8);
      if (t % 100 === 0) b.mouse(60 + (t % 300), 60);
      if (b.input.aimDevice !== 'mouse') { stolenB++; b.click(); }
    }
    rows.push(`${name.padEnd(16)} | ${stolenA} | ${stolenB}`);
  }
  out('Aim-device arbitration over 60 s (count of times the wrong device took aim)', rows);
}

// 5. Render staleness: the browser loop runs fixed 1/120 s steps. Pre-M2 the pad was only
//    sampled inside a step, so frames with zero steps (above 120 Hz) rendered stale aim.
{
  const rows = ['display     | profile | frames with stale aim | mean age of rendered aim sample'];
  for (const hz of [30, 60, 144, 240]) {
    for (const legacy of [true, false]) {
      let acc = 0, stale = 0, ageSum = 0, sampleT = 0;
      const frames = 2000, dt = 1 / hz;
      for (let f = 0; f < frames; f++) {
        const now = f * dt;
        acc += dt;
        let steps = 0;
        while (acc >= STEP) { acc -= STEP; steps++; }
        if (steps || !legacy) sampleT = now; // a poll happened this frame
        if (sampleT !== now) stale++;
        ageSum += now - sampleT;
      }
      rows.push(`${String(hz).padStart(3)} Hz      | ${legacy ? 'legacy' : 'new   '}  | ${stale}/${frames} (${(100 * stale / frames).toFixed(1)}%) | ${(1000 * ageSum / frames).toFixed(2)} ms`);
    }
  }
  out('Display-rate staleness of the aim (model of the main.js frame loop; the gamepad API sample itself is taken at frame start)', rows);
}
