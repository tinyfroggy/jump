// The Unending Works audio: sound-effect recipes. Every sound is synthesised from ./dsp.js with an
// audio-only seeded generator, so a recipe renders the same samples in the browser, in a Worker and
// in Node. Each entry of SFX describes one event family member:
//   r      recipe (rng, variant) -> mono Float32Array (peak-normalised afterwards)
//   bus    'fx' | 'ui' | 'amb'
//   g      level in dB after normalisation (the mix lives here, in one table)
//   n      round-robin variants rendered (different seeds, and the recipe may also use the index)
//   pitch  +- semitones of per-trigger pitch variation (bounded)
//   lim    voices of this name at once (oldest stolen)        gap  min seconds between triggers
//   pos    positional (pan/attenuate by screen position)       fam  voice family (shared limit)
//   loop   rendered as a seamless loop (started/stopped by key)
//
// Sonic grammar (from the art bible): the Intake is sheet metal and distance (falling sounds are
// given time to vanish); the Vertebrae is cast iron, steam and load (exhaust on the release of a
// load, then a smaller knock); the Registry is folio, friction and sibilance that acquires vowels.
// The player owns the cold "ice" register: small glassy partials no foe uses.
import * as D from './dsp.js';
import { makeRng } from './rng.js';

const { SR } = D;
const TAU = Math.PI * 2;

// --- building blocks ----------------------------------------------------------------------------
// Pitched thump: sine with exponential pitch drop and a percussive envelope.
function thump(f0, f1, tau, sec, drop = 0.04) {
  const o = D.buf(sec);
  let ph = 0;
  const a = Math.round(0.0015 * SR);
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, f = f1 + (f0 - f1) * Math.exp(-t / drop);
    ph += TAU * f / SR;
    const env = (i < a ? i / a : 1) * Math.exp(-t / tau);
    o[i] = Math.sin(ph) * env;
  }
  return o;
}
// Filtered noise burst.
function burst(r, type, f, q, tau, sec, attack = 0.001) {
  return D.mulIn(D.biquad(D.white(r, sec), type, f, q), D.perc(sec, attack, tau));
}
// Noise swept through a band-pass (whoosh, swing, steam).
function sweep(r, fA, fB, sec, q = 1.2, shape = [[0, 0], [0.3, 1], [1, 0]], src = 'white') {
  const n = src === 'pink' ? D.pink(r, sec) : D.white(r, sec);
  const f = t => fA * Math.pow(fB / fA, Math.min(1, t / sec));
  const env = D.envelope(shape.map(([k, v]) => [k * sec, v]), sec, 1.6);
  return D.mulIn(D.biquad(n, 'bp', f, q), env);
}
// Sparse crackle: random impulses through a band (grit, debris, paper).
function crackle(r, rate, sec, f, q = 1.5, env = null) {
  const o = D.buf(sec);
  for (let i = 0; i < o.length; i++) if (r() < rate / SR) o[i] = (r() * 2 - 1) * (0.4 + r() * 0.6);
  let y = D.biquad(o, 'bp', f, q);
  if (env) D.mulIn(y, env);
  return y;
}
// Struck metal plate (inharmonic).
function plate(r, f0, t60, sec, opts = {}) {
  return D.strike(r, D.metalModes(r, f0, { t60, ...opts }), sec, opts);
}
// Formant "voice" excitation: a buzzy pulse train with jitter (for choir foes, the Registrar).
function buzz(r, f0, sec, { jitter = 0.01, vib = 5, vibD = 0.01, f1 = null } = {}) {
  const o = D.buf(sec);
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, base = f1 ? f0 * Math.pow(f1 / f0, t / sec) : f0;
    const f = base * (1 + Math.sin(TAU * vib * t) * vibD + (r() - 0.5) * jitter);
    ph += f / SR;
    if (ph >= 1) ph -= 1;
    o[i] = (ph < 0.5 ? ph * 2 : 2 - ph * 2) * 2 - 1 + (ph < 0.08 ? 1.2 : 0);
  }
  return D.dcblockIn(o);
}
function voice(r, vA, vB, f0, sec, opts = {}) {
  const x = buzz(r, f0, sec, opts);
  const k = t => Math.min(1, t / sec);
  return D.formant(D.addIn(x, D.white(r, sec, 0.15)), vA, vB, k);
}
// Steam: hissing noise with a pressure body.
function steam(r, sec, f = 3500, tau = 0.25, attack = 0.01) {
  const hiss = D.mulIn(D.hp(D.white(r, sec), f, 0.7), D.perc(sec, attack, tau));
  const body = D.mulIn(D.bp(D.pink(r, sec), f * 0.35, 0.8), D.perc(sec, attack, tau * 0.6));
  return D.addIn(hiss, body, 0, 0.6);
}
// Short echo of a sound (distant reflections inside the tool, so one-shots carry their space).
function room(x, t = 0.07, fb = 0.3, damp = 2500, extra = 0.4) {
  return D.echo(x, t, fb, damp, x.length / SR + extra);
}
const cat = (sec, ...parts) => D.mix(sec, ...parts);
const env = (sec, pts, curve = 1.6) => D.envelope(pts.map(([k, v]) => [k * sec, v]), sec, curve);

function creak(r, sec, f) {
  // Stick-slip friction: a pulse train at a wandering rate through a resonance.
  const o = D.buf(sec);
  let ph = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, rate = f * (0.8 + 0.4 * Math.sin(TAU * t / sec * 1.3 + r() * 0.05));
    ph += rate / SR;
    if (ph >= 1) { ph -= 1; o[i] = (r() * 0.5 + 0.5); }
  }
  const y = D.addIn(D.biquad(o, 'bp', f * 4, 4), D.biquad(o, 'bp', f * 9, 6), 0, 0.5);
  return D.mulIn(y, env(sec, [[0, 0], [0.2, 1], [0.8, 0.8], [1, 0]]));
}

// Level each source before layering. Modal excitation can otherwise vary by orders of
// magnitude with the seed, burying the attack or turning an accent into a solo.
const unit = x => D.normalizeIn(x, 1);
const band = (r, f, sec, q = 0.85, attack = 0.001) =>
  unit(burst(r, 'bp', f, q, sec / 5, sec, attack));
const grit = (r, f, sec, rate = 2300) =>
  unit(crackle(r, rate, sec, f, 0.85, D.perc(sec, 0.002, sec / 4)));
const air = (r, a, b, sec, apex = 0.22, q = 1) =>
  unit(sweep(r, a, b, sec, q, [[0, 0], [apex, 1], [1, 0]], 'pink'));
function ring(r, f, sec, ratios = [1, 1.48, 2.31, 3.83]) {
  return unit(plate(r, f, sec * 1.16, sec, { ratios, hard: 0.55, damp: 0.78, tilt: 0.8 }));
}
function knock(r, f, sec) {
  const pitch = f * (0.94 + r() * 0.12);
  return unit(D.warmIn(cat(sec,
    [thump(pitch * 2.25, pitch, sec / 5, sec, 0.009), 0.62],
    [band(r, pitch * 2.8, sec, 1.3), 0.88, 0.002],
    [ring(r, pitch * 1.6, sec * 0.65), 0.38]), 1.55));
}
function catchPin(r, f, sec = 0.085) {
  return cat(sec, [band(r, f * 2.2, 0.026), 0.75], [ring(r, f, sec), 0.68],
    [grit(r, f * 1.3, sec * 0.7), 0.42, 0.006 + r() * 0.009]);
}
// Nonuniform early reflections. The return loses both bass and edge with distance.
function slap(x, delay, level) {
  const y = D.lp(D.hp(x, 110), 1950);
  return cat(x.length / SR + delay * 2.4, [x], [y, level, delay],
    [y, -level * 0.63, delay * 1.47], [D.lp(y, 820), level * 0.42, delay * 2.36]);
}
function fracture(r, f, sec) {
  const x = cat(sec, [band(r, 1600, 0.044), 0.82], [knock(r, f, sec * 0.76), 0.8, 0.004],
    [grit(r, 1050, sec * 0.62, 4900), 0.72, 0.009], [band(r, 540, sec * 0.68), 0.5, 0.025 + r() * 0.02]);
  return D.lp(D.saturateIn(x, 1.65), 5900);
}
function chainRun(r, sec, dir) {
  const x = D.buf(sec);
  for (let t = 0; t < sec - 0.02;) {
    const p = dir > 0 ? t / sec : 1 - t / sec;
    D.addIn(x, catchPin(r, 390 + p * 420 + r() * 190, 0.068), t * SR, 0.38 + r() * 0.48);
    t += (0.055 - 0.036 * p) * (0.8 + r() * 0.4);
  }
  return D.edges(x, 0.001, 0.028);
}
function fallAway(r, sec) {
  const x = cat(sec, [grit(r, 730, sec, 670), 0.58], [air(r, 480, 88, sec), 0.46]);
  for (let t = 0; t < sec * 0.91;) {
    const p = t / sec;
    D.addIn(x, ring(r, (280 + 1020 * r()) * (1 - p * 0.63), 0.06 + r() * 0.12),
      t * SR, (1 - p) ** 2 * (0.36 + r() * 0.54));
    t += 0.012 + (0.042 + p * 0.31) * r();
  }
  return D.fadeOut(x, 0.05);
}
function tread(r, k, f, surface) {
  const toe = 0.025 + r() * 0.023;
  return cat(0.19, [band(r, 680, 0.056), 0.46], [knock(r, f, 0.124), 0.72 + (k & 1) * 0.16],
    [surface, 0.57, toe * 0.26], [air(r, 960, 330, 0.116), 0.34, toe]);
}
function slideLoop(r) {
  const sec = 1.58;
  const x = D.bp(D.pink(r, sec), t => 420 + 150 * Math.sin(17 * t) + 63 * Math.sin(43 * t), 0.87);
  D.addIn(unit(x), unit(crackle(r, 1800, sec, 1260, 0.9)), 0, 0.48);
  return D.loopify(D.lp(x, 3600), 1.36, 0.22);
}
function shot(r, f, sec, delay, action, bite) {
  const report = cat(sec, [band(r, 2350, 0.027), bite], [band(r, 680, sec * 0.39), 0.94, 0.001],
    [knock(r, f, sec * 0.76), 0.96, 0.003], [band(r, f * 2, sec, 0.67), 0.78, 0.009],
    [grit(r, 1120, sec * 0.5, 6500), 0.47]);
  const body = slap(D.lp(D.saturateIn(report, 1.9), 5400), delay, 0.31);
  return cat(body.length / SR, [body], [catchPin(r, 790), 0.35, action],
    [catchPin(r, 410), 0.28, action * 1.57 + r() * 0.009]);
}
function explosion(r, sec) {
  const x = cat(sec, [fracture(r, 79, 0.32)], [knock(r, 49, sec * 0.68), 0.86, 0.016],
    [air(r, 420, 62, sec, 0.065, 0.68), 1.35], [band(r, 165, sec), 0.91, 0.056],
    [fallAway(r, sec * 0.84), 0.46, 0.12]);
  return slap(D.saturateIn(x, 1.55), 0.073, 0.23);
}
function throat(r, a, b, f, end, sec, apex = 0.08) {
  const v = voice(r, a, b, f, sec, { f1: end, jitter: 0.13, vibD: 0.018 });
  const x = cat(sec, [unit(D.lp(v, 1760))], [unit(D.bp(D.pink(r, sec), 490, 0.8)), 0.34]);
  return D.mulIn(x, env(sec, [[0, 0], [apex, 1], [1, 0]], 1.25));
}
function flutter(r, sec, f, speed) {
  const x = air(r, f, f * 0.42, sec, 0.31, 1.8);
  for (let i = 0; i < x.length; i++) {
    const t = i / SR;
    x[i] *= 0.62 + 0.38 * Math.sin(TAU * speed * t * (1 - 0.39 * t / sec));
  }
  return x;
}
function paper(r, sec) {
  return cat(sec, [air(r, 460, 1630, sec, 0.48), 0.6], [grit(r, 1650, sec, 5400), 0.62],
    [grit(r, 840, sec * 0.54, 1200), 0.58, sec * 0.37]);
}
// Each material has a characteristic motion as well as a resonance. Reuse it in
// the short wound and the longer collapse so the source stays recognisable.
const MATERIAL = {
  salvager: (r, s) => cat(s, [ring(r, 337, s)], [ring(r, 483, s * 0.68), 0.7, 0.032]),
  eye: (r, s) => cat(s, [air(r, 1150, 230, s, 0.1, 4)], [grit(r, 580, s, 780), 0.68]),
  carrier: (r, s) => cat(s, [chainRun(r, s, -1)], [ring(r, 211, s), 0.73]),
  piston: (r, s) => cat(s, [band(r, 1060, s, 0.52, 0.008)], [ring(r, 157, s), 0.78]),
  tracker: (r, s) => cat(s, [flutter(r, s, 790, 49)], [ring(r, 914, s, [1, 1.035, 2.6]), 0.43]),
  choir: (r, s) => cat(s, [throat(r, 'a', 'o', 185, 98, s)], [throat(r, 'o', 'm', 138, 74, s), 0.74, 0.012]),
  hanged: (r, s) => cat(s, [unit(creak(r, s, 81))], [chainRun(r, s, 1), 0.53]),
  flayer: (r, s) => cat(s, [paper(r, s)], [flutter(r, s, 1340, 27), 0.86]),
  crier: (r, s) => cat(s, [throat(r, 'e', 'u', 241, 118, s)], [ring(r, 365, s, [1, 3, 5]), 0.65]),
};
function wound(r, kind, f) {
  return cat(0.285, [fracture(r, f, 0.17), 0.84], [MATERIAL[kind](r, 0.24), 0.94, 0.017]);
}
function collapse(r, kind, f, debris) {
  return slap(cat(0.88, [fracture(r, f, 0.28)], [MATERIAL[kind](r, 0.74), 1.1, 0.035],
    [knock(r, f * 0.7, 0.38), 0.68, 0.23 + r() * 0.09], [debris, 0.54, 0.17]), 0.047, 0.22);
}
function machine(r, sec, f, rate) {
  const x = cat(sec + 0.48, [knock(r, f, 0.24), 0.62], [flutter(r, sec, f * 3.4, rate), 0.69],
    [air(r, 230, 930, sec, 0.74), 0.38], [band(r, 850, 0.39), 0.44, sec - 0.11],
    [fracture(r, f * 0.76, 0.37), 0.93, sec], [ring(r, f * 2, 0.34), 0.44, sec + 0.073]);
  for (let t = 0.053; t < sec - 0.05; t += (0.9 + r() * 0.2) / rate) {
    D.addIn(x, catchPin(r, f * (2.8 + r()), 0.124), t * SR, 0.24 + r() * 0.26);
  }
  return x;
}
// Felt mallet, paired tines and an airy bloom. Offsets keep the motif legible
// against the score without sustaining a pure high fundamental.
function chime(r, sec, notes, spacing) {
  const x = cat(sec, [knock(r, 138, 0.19), 0.36], [air(r, 290, 1060, sec * 0.74, 0.35), 0.26]);
  notes.forEach((m, i) => {
    const f = D.mtof(m), t = spacing * i, len = sec - t;
    const tine = D.additive(f, [{ r: 1, a: 0.58, d: len / 4 }, { r: 1.004, a: 0.37, d: len / 3.6 },
      { r: 2.01, a: 0.19, d: len / 6 }, { r: 3.53, a: 0.08, d: len / 11 }], len);
    D.addIn(x, D.edges(tine, 0.008, 0.06), t * SR, 0.66 / (1 + i * 0.16));
    D.addIn(x, band(r, f * 1.8, 0.078), t * SR, 0.29);
  });
  return slap(x, 0.057, 0.18);
}
function choir(r, sec, notes, a, b, apex) {
  const x = D.buf(sec);
  for (const m of notes) {
    const f = D.mtof(m) * (0.993 + r() * 0.014);
    D.addIn(x, throat(r, a, b, f, f * 1.03, sec, apex), r() * 0.034 * SR);
  }
  return unit(D.fadeOut(x, 0.06));
}
// Shaped cues are cut to the animation by sched.js. Keep energy right through
// the end of the longest wind-up, with a distinct pulse for each attack.
function warning(r, k, archive) {
  const sec = 1.3;
  const start = (archive ? [320, 460, 270, 105] : [115, 310, 78])[k];
  const rate = (archive ? [12, 6, 3, 4] : [8, 12, 5])[k];
  const x = D.bp(D.pink(r, sec), t => start * (1 + 2.7 * t), 2);
  unit(x);
  for (let t = 0; t < sec; t += 1 / (rate * (1 + 1.6 * t))) {
    const f = start * (1 + t);
    const pulse = archive ? (k === 1 ? catchPin(r, f) : throat(r, ['i', 'o', 'e', 'm'][k], 'a', f * 0.61, f, 1.8 / rate))
      : (k === 1 ? catchPin(r, f * 1.45) : ring(r, f, 2 / rate));
    D.addIn(x, pulse, t * SR, 0.76);
  }
  return D.lp(x, 2900);
}

export const SFX = {

  // Movement
  step_sheet: { r: (r, k) => tread(r, k, 114, ring(r, 324 + r() * 56, 0.162)), g: -23, n: 6, pitch: 1.2, lim: 2, gap: 0.06, fam: 'step' },
  step_iron: { r: (r, k) => tread(r, k, 83, ring(r, 194, 0.115, [1, 1.08, 2.5])), g: -23, n: 6, pitch: 1, lim: 2, gap: 0.06, fam: 'step' },
  step_folio: { r: (r, k) => tread(r, k, 126, paper(r, 0.14)), g: -24, n: 6, pitch: 1.5, lim: 2, gap: 0.06, fam: 'step' },
  step_grate: { r: (r, k) => tread(r, k, 108, cat(0.16, [catchPin(r, 522)], [catchPin(r, 674), 0.63, 0.036])), g: -24, n: 6, pitch: 1, lim: 2, gap: 0.06, fam: 'step' },
  step_crumble: { r: (r, k) => tread(r, k, 95, fallAway(r, 0.16)), g: -23, n: 4, pitch: 1.5, lim: 2, gap: 0.06, fam: 'step' },
  jump: { r: r => cat(0.26, [knock(r, 121, 0.106), 0.64], [air(r, 210, 1180, 0.23, 0.28)], [grit(r, 860, 0.081), 0.35]), g: -17, n: 4, pitch: 1, lim: 2, gap: 0.05 },
  airjump: { r: r => slap(cat(0.31, [air(r, 330, 1470, 0.24)], [air(r, 770, 290, 0.18), 0.68, 0.068], [ring(r, 732, 0.25), 0.36, 0.04]), 0.033, 0.24), g: -17, n: 3, pitch: 0.7, lim: 2, gap: 0.05 },
  walljump: { r: r => cat(0.28, [fracture(r, 126, 0.11), 0.79], [air(r, 310, 1370, 0.23), 0.95, 0.024], [catchPin(r, 450), 0.43, 0.016]), g: -17, n: 3, pitch: 1, lim: 2, gap: 0.05 },
  land_soft: { r: r => cat(0.24, [tread(r, 1, 90, grit(r, 730, 0.14))], [knock(r, 102, 0.14), 0.46, 0.053]), g: -18, n: 4, pitch: 1, lim: 2, gap: 0.08, fam: 'step' },
  land_hard: { r: r => slap(cat(0.43, [fracture(r, 73, 0.28)], [knock(r, 61, 0.32), 0.66, 0.046], [fallAway(r, 0.36), 0.48, 0.057]), 0.038, 0.2), g: -14, n: 3, pitch: 0.8, lim: 2, gap: 0.12 },
  slide: { r: slideLoop, g: -26, n: 1, pitch: 0, lim: 1, gap: 0, loop: true },

  // Blade
  sword_swing: { r: (r, k) => cat(0.245, [air(r, 360 + k * 45, 1550, 0.123, 0.56)], [air(r, 1040, 142, 0.18, 0.16), 1.1, 0.051], [ring(r, 710 + k * 29, 0.146), 0.23, 0.069]), g: -14, n: 4, pitch: 1, lim: 2, gap: 0.04 },
  sword_hit: { r: r => slap(cat(0.258, [fracture(r, 103, 0.195)], [catchPin(r, 680 + r() * 150), 0.64], [ring(r, 465, 0.22), 0.45, 0.013], [grit(r, 790, 0.115, 950), 0.48, 0.042]), 0.031, 0.27), g: -11, n: 6, pitch: 1, lim: 3, gap: 0.03 },
  pogo: { r: r => cat(0.36, [fracture(r, 147, 0.138)], [air(r, 280, 1420, 0.24), 0.75, 0.02], [ring(r, 587, 0.28), 0.55, 0.055]), g: -13, n: 3, pitch: 0.6, lim: 2, gap: 0.05 },
  deflect: { r: r => slap(cat(0.56, [catchPin(r, 920)], [knock(r, 167, 0.17), 0.69], [ring(r, 760, 0.51, [1, 1.012, 2.7]), 0.72, 0.01], [air(r, 1540, 420, 0.21), 0.54]), 0.052, 0.32), g: -11, n: 3, pitch: 0.5, lim: 3, gap: 0.03 },

  // Damage and recovery
  hurt: { r: r => cat(0.48, [fracture(r, 84, 0.26)], [throat(r, 'a', 'm', 142, 72, 0.32), 0.83, 0.02], [ring(r, 253, 0.38, [1, 1.072, 2.46]), 0.54]), g: -10, n: 3, pitch: 0.5, lim: 1, gap: 0.15 },
  hazard: { r: r => cat(0.56, [fracture(r, 66, 0.32)], [flutter(r, 0.5, 1370, 38), 0.82], [grit(r, 1080, 0.32, 750), 0.67, 0.05]), g: -11, n: 2, pitch: 0.4, lim: 1, gap: 0.3 },
  death: { r: r => slap(cat(2.48, [fracture(r, 57, 0.47)], [throat(r, 'o', 'm', 132, 48, 1.64), 0.69], [fallAway(r, 1.84), 0.67, 0.12], [chime(r, 1.72, [62, 57, 50], 0.21), 0.47, 0.46]), 0.123, 0.34), g: -9, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  respawn: { r: r => cat(1.64, [D.reverse(fallAway(r, 0.52)), 0.67], [air(r, 125, 920, 0.92, 0.58), 0.83], [chime(r, 1.05, [50, 57, 62, 69], 0.073), 0.92, 0.44]), g: -15, n: 1, pitch: 0, lim: 1, gap: 0.5 },

  // Weapons and handling
  pistol: { r: r => shot(r, 96, 0.235, 0.048, 0.054, 1.12), g: -12, n: 4, pitch: 0.8, lim: 3, gap: 0.04 },
  machinegun: { r: r => shot(r, 116, 0.118, 0.026, 0.031, 0.72), g: -16, n: 8, pitch: 0.9, lim: 4, gap: 0.02, fam: 'gun' },
  rpg_fire: { r: r => cat(0.79, [shot(r, 58, 0.39, 0.064, 0.092, 0.78)], [air(r, 180, 1120, 0.74, 0.18, 0.6), 0.94, 0.032], [flutter(r, 0.52, 480, 33), 0.66, 0.088]), g: -11, n: 2, pitch: 0.5, lim: 2, gap: 0.08 },
  blast: { r: r => explosion(r, 1.21), g: -8, n: 3, pitch: 0.6, lim: 3, gap: 0.04, fam: 'boom' },
  sniper: { r: r => cat(1.53, [shot(r, 61, 0.51, 0.089, 0.205, 1.46)], [band(r, 370, 1.24, 0.64, 0.025), 0.69, 0.109], [catchPin(r, 440, 0.15), 0.45, 0.48], [chainRun(r, 0.124, -1), 0.33, 0.59], [air(r, 570, 100, 1.31), 0.32, 0.19]), g: -9, n: 2, pitch: 0.3, lim: 2, gap: 0.1 },
  dry: { r: r => cat(0.152, [catchPin(r, 645)], [knock(r, 205, 0.073), 0.6], [catchPin(r, 389), 0.65, 0.054]), g: -18, n: 3, pitch: 0.6, lim: 1, gap: 0.08, bus: 'ui' },
  swap: { r: r => cat(0.304, [air(r, 320, 1120, 0.19)], [catchPin(r, 610), 0.9, 0.093], [knock(r, 170, 0.13), 0.83, 0.156]), g: -16, n: 3, pitch: 0.5, lim: 1, gap: 0.06 },
  type: { r: r => cat(0.052, [catchPin(r, 490 + r() * 170, 0.035)], [band(r, 307, 0.038), 0.73, 0.008]), g: -29, n: 6, pitch: 0.5, lim: 2, gap: 0.04, bus: 'ui' },
  equip_fail: { r: r => cat(0.27, [knock(r, 145, 0.12)], [catchPin(r, 355), 0.64], [knock(r, 92, 0.15), 0.85, 0.112]), g: -16, n: 2, pitch: 0.3, lim: 1, gap: 0.1, bus: 'ui' },

  // Hook
  hook_fire: { r: r => cat(0.32, [catchPin(r, 517)], [knock(r, 121, 0.13)], [chainRun(r, 0.25, 1), 0.72, 0.028], [air(r, 380, 1250, 0.29), 0.77]), g: -13, n: 3, pitch: 0.7, lim: 2, gap: 0.05 },
  hook_latch: { r: r => slap(cat(0.29, [fracture(r, 139, 0.145)], [ring(r, 540, 0.26), 0.8], [catchPin(r, 340), 0.6, 0.042]), 0.043, 0.27), g: -12, n: 3, pitch: 0.6, lim: 2, gap: 0.04 },
  hook_arrive: { r: r => cat(0.36, [chainRun(r, 0.208, -1)], [knock(r, 93, 0.195), 0.84, 0.145], [catchPin(r, 488), 0.66, 0.172]), g: -14, n: 3, pitch: 0.6, lim: 1, gap: 0.05 },
  hook_grab: { r: r => cat(0.25, [fracture(r, 117, 0.17)], [chainRun(r, 0.127, -1), 0.65, 0.021], [air(r, 820, 164, 0.19), 0.7, 0.042]), g: -13, n: 3, pitch: 0.6, lim: 2, gap: 0.05 },
  hook_spent: { r: r => cat(0.21, [catchPin(r, 508)], [chainRun(r, 0.1, -1), 0.58, 0.041], [ring(r, 219, 0.09), 0.64, 0.107]), g: -19, n: 2, pitch: 0.4, lim: 1, gap: 0.1 },

  // Foes
  salvager_idle: { r: r => cat(0.37, [catchPin(r, 334)], [grit(r, 654, 0.265, 260), 0.57, 0.064], [ring(r, 222, 0.14), 0.67, 0.19]), g: -29, n: 4, pitch: 2, lim: 2, gap: 0.6, pos: true, fam: 'idle' },
  salvager_hurt: { r: r => wound(r, 'salvager', 131), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  salvager_death: { r: r => collapse(r, 'salvager', 96, fallAway(r, 0.69)), g: -10, n: 2, pitch: 1, lim: 2, gap: 0.05, pos: true },
  eye_idle: { r: r => cat(0.256, [MATERIAL.eye(r, 0.18)], [band(r, 305, 0.154), 0.67, 0.091]), g: -29, n: 3, pitch: 1.5, lim: 2, gap: 0.8, pos: true, fam: 'idle' },
  eye_tele: { r: r => cat(0.52, [air(r, 290, 1280, 0.49, 0.87, 4)], [D.reverse(MATERIAL.eye(r, 0.41)), 0.54, 0.04], [catchPin(r, 651), 0.72, 0.432]), g: -13, n: 2, pitch: 0.3, lim: 3, gap: 0.2, pos: true },
  eye_fire: { r: r => cat(0.26, [MATERIAL.eye(r, 0.23)], [knock(r, 170, 0.114), 0.7], [band(r, 1310, 0.078), 0.67]), g: -14, n: 3, pitch: 0.8, lim: 3, gap: 0.05, pos: true, fam: 'shot' },
  eye_hurt: { r: r => wound(r, 'eye', 163), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  eye_death: { r: r => collapse(r, 'eye', 112, grit(r, 640, 0.56, 690)), g: -10, n: 2, pitch: 0.8, lim: 2, gap: 0.05, pos: true },
  carrier_idle: { r: r => cat(0.54, [unit(creak(r, 0.41, 126))], [ring(r, 198, 0.3), 0.51, 0.21]), g: -29, n: 3, pitch: 1.5, lim: 1, gap: 1.2, pos: true, fam: 'idle' },
  carrier_launch: { r: r => cat(0.57, [knock(r, 89, 0.31)], [MATERIAL.carrier(r, 0.46), 0.8], [air(r, 170, 1150, 0.43), 0.9, 0.048]), g: -12, n: 3, pitch: 0.8, lim: 2, gap: 0.05, pos: true },
  carrier_hurt: { r: r => wound(r, 'carrier', 105), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  carrier_death: { r: r => collapse(r, 'carrier', 76, ring(r, 141, 0.66)), g: -9, n: 2, pitch: 0.6, lim: 2, gap: 0.05, pos: true },
  piston_idle: { r: r => cat(0.41, [air(r, 630, 260, 0.35)], [knock(r, 82, 0.15), 0.63, 0.241]), g: -29, n: 3, pitch: 1, lim: 2, gap: 0.7, pos: true, fam: 'idle' },
  piston_tele: { r: r => cat(0.56, [air(r, 162, 1350, 0.55, 0.9)], [D.reverse(flutter(r, 0.52, 690, 23)), 0.78], [catchPin(r, 406), 0.71, 0.474]), g: -12, n: 2, pitch: 0.3, lim: 2, gap: 0.2, pos: true },
  piston_charge: { r: r => cat(0.61, [fracture(r, 75, 0.23)], [air(r, 1260, 205, 0.57, 0.11, 0.6)], [knock(r, 93, 0.18), 0.61, 0.141]), g: -11, n: 2, pitch: 0.5, lim: 2, gap: 0.1, pos: true },
  piston_stun: { r: r => cat(0.94, [explosion(r, 0.56)], [ring(r, 184, 0.84), 0.66], [catchPin(r, 306), 0.63, 0.312]), g: -10, n: 2, pitch: 0.5, lim: 2, gap: 0.1, pos: true, fam: 'boom' },
  piston_hurt: { r: r => wound(r, 'piston', 91), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  piston_death: { r: r => collapse(r, 'piston', 72, air(r, 1450, 190, 0.71)), g: -10, n: 2, pitch: 0.5, lim: 2, gap: 0.05, pos: true, fam: 'boom' },
  tracker_idle: { r: r => cat(0.49, [flutter(r, 0.47, 525, 38)], [air(r, 550, 840, 0.34), 0.44, 0.095]), g: -29, n: 3, pitch: 0.6, lim: 2, gap: 1.0, pos: true, fam: 'idle' },
  tracker_hurt: { r: r => wound(r, 'tracker', 187), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  tracker_death: { r: r => collapse(r, 'tracker', 136, flutter(r, 0.68, 970, 32)), g: -11, n: 2, pitch: 0.8, lim: 2, gap: 0.05, pos: true },
  choir_idle: { r: r => throat(r, 'm', 'o', 117, 108, 0.73, 0.39), g: -29, n: 3, pitch: 1, lim: 1, gap: 1.6, pos: true, fam: 'idle' },
  choir_guard: { r: r => slap(cat(0.57, [catchPin(r, 551)], [ring(r, 312, 0.43), 0.76], [MATERIAL.choir(r, 0.52), 0.85, 0.023]), 0.044, 0.26), g: -11, n: 3, pitch: 0.5, lim: 2, gap: 0.05, pos: true },
  choir_hurt: { r: r => wound(r, 'choir', 117), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  choir_death: { r: r => collapse(r, 'choir', 84, throat(r, 'a', 'u', 222, 85, 0.69)), g: -10, n: 2, pitch: 0.5, lim: 2, gap: 0.05, pos: true },
  hanged_idle: { r: r => cat(0.41, [unit(creak(r, 0.38, 72))], [catchPin(r, 258), 0.7, 0.28]), g: -29, n: 3, pitch: 1.5, lim: 2, gap: 0.8, pos: true, fam: 'idle' },
  hanged_tele: { r: r => cat(0.41, [D.reverse(MATERIAL.hanged(r, 0.38))], [air(r, 135, 690, 0.4, 0.91)], [ring(r, 324, 0.085), 0.86, 0.319]), g: -13, n: 2, pitch: 0.3, lim: 3, gap: 0.2, pos: true },
  hanged_hurt: { r: r => wound(r, 'hanged', 85), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  hanged_death: { r: r => collapse(r, 'hanged', 69, chainRun(r, 0.51, -1)), g: -10, n: 2, pitch: 0.8, lim: 2, gap: 0.05, pos: true },
  flayer_idle: { r: r => flutter(r, 0.32, 1120, 24), g: -29, n: 3, pitch: 1.5, lim: 2, gap: 0.8, pos: true, fam: 'idle' },
  flayer_tele: { r: r => cat(0.51, [D.reverse(flutter(r, 0.49, 1560, 32))], [air(r, 370, 1410, 0.5, 0.88, 2)], [paper(r, 0.116), 0.68, 0.382]), g: -13, n: 2, pitch: 0.3, lim: 3, gap: 0.2, pos: true },
  flayer_hurt: { r: r => wound(r, 'flayer', 181), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  flayer_death: { r: r => collapse(r, 'flayer', 134, paper(r, 0.46)), g: -10, n: 2, pitch: 0.8, lim: 2, gap: 0.05, pos: true },
  crier_idle: { r: r => throat(r, 'u', 'e', 155, 185, 0.43, 0.35), g: -29, n: 3, pitch: 1.5, lim: 2, gap: 0.8, pos: true, fam: 'idle' },
  crier_tele: { r: r => cat(0.61, [throat(r, 'm', 'e', 125, 262, 0.6, 0.85)], [air(r, 370, 980, 0.58, 0.86), 0.72]), g: -13, n: 2, pitch: 0.3, lim: 3, gap: 0.2, pos: true },
  crier_fire: { r: r => cat(0.42, [MATERIAL.crier(r, 0.38)], [knock(r, 129, 0.18)], [band(r, 780, 0.13), 0.71, 0.047], [band(r, 1060, 0.13), 0.62, 0.094]), g: -14, n: 3, pitch: 0.8, lim: 3, gap: 0.05, pos: true, fam: 'shot' },
  crier_hurt: { r: r => wound(r, 'crier', 148), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  crier_death: { r: r => collapse(r, 'crier', 95, throat(r, 'e', 'm', 246, 68, 0.69)), g: -10, n: 2, pitch: 0.8, lim: 2, gap: 0.05, pos: true },
  foe_shot_hit: { r: r => cat(0.184, [fracture(r, 163, 0.122)], [grit(r, 716, 0.141), 0.61, 0.026]), g: -18, n: 3, pitch: 1, lim: 3, gap: 0.03, pos: true },

  // World and interface
  pickup: { r: r => chime(r, 1.12, [62, 70, 69], 0.095), g: -14, n: 1, pitch: 0, lim: 1, gap: 0.3, bus: 'fx' },
  module: { r: r => chime(r, 1.43, [50, 57, 65, 74], 0.118), g: -14, n: 1, pitch: 0, lim: 1, gap: 0.3 },
  rest: { r: r => cat(2.42, [air(r, 780, 152, 1.38, 0.26), 0.67], [chime(r, 1.89, [50, 57, 66, 69], 0.142), 0.79, 0.32]), g: -16, n: 1, pitch: 0, lim: 1, gap: 1 },
  lever: { r: r => cat(1.04, [catchPin(r, 374)], [unit(creak(r, 0.36, 121)), 0.56, 0.037], [machine(r, 0.32, 117, 7), 0.9, 0.218]), g: -10, n: 1, pitch: 0, lim: 1, gap: 0.3 },
  lever_dry: { r: r => cat(0.26, [catchPin(r, 312)], [unit(creak(r, 0.145, 117)), 0.47], [knock(r, 138, 0.14), 0.62, 0.098]), g: -17, n: 2, pitch: 0.5, lim: 1, gap: 0.15 },
  shutter: { r: r => machine(r, 1.87, 119, 16), g: -11, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  ladder: { r: r => machine(r, 1.54, 167, 9), g: -11, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  lift: { r: r => machine(r, 2.41, 74, 4), g: -11, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  lift_locked: { r: r => cat(0.56, [knock(r, 92, 0.28)], [chainRun(r, 0.18, -1), 0.61], [ring(r, 144, 0.31), 0.77, 0.208]), g: -14, n: 1, pitch: 0, lim: 1, gap: 0.3 },
  hatch: { r: r => cat(1.13, [unit(creak(r, 0.59, 94)), 0.61], [air(r, 230, 880, 0.84, 0.49)], [fracture(r, 82, 0.39), 0.87, 0.71]), g: -12, n: 1, pitch: 0, lim: 1, gap: 0.3 },
  crumble_crack: { r: r => cat(0.36, [grit(r, 880, 0.17, 640)], [D.reverse(grit(r, 1420, 0.31, 940)), 0.88], [knock(r, 157, 0.106), 0.5, 0.242]), g: -19, n: 3, pitch: 1, lim: 3, gap: 0.05, pos: true, fam: 'crumble' },
  crumble_fall: { r: r => cat(1.13, [fracture(r, 121, 0.14), 0.72], [fallAway(r, 1.08), 0.91, 0.036]), g: -16, n: 3, pitch: 1, lim: 3, gap: 0.05, pos: true, fam: 'crumble' },
  crumble_return: { r: r => cat(0.36, [D.reverse(fallAway(r, 0.21)), 0.77], [knock(r, 114, 0.17), 0.85, 0.182]), g: -22, n: 2, pitch: 1, lim: 3, gap: 0.05, pos: true, fam: 'crumble' },
  wall_break: { r: r => cat(1.59, [explosion(r, 0.79)], [fallAway(r, 1.44), 0.87, 0.126], [fracture(r, 138, 0.22), 0.55, 0.216]), g: -9, n: 2, pitch: 0.4, lim: 2, gap: 0.1, pos: true, fam: 'boom' },
  secret: { r: r => cat(1.77, [D.reverse(paper(r, 0.45)), 0.73], [chime(r, 1.29, [57, 62, 70], 0.16), 0.86, 0.32]), g: -12, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  gate_close: { r: r => cat(1.18, [chainRun(r, 0.51, 1), 0.58], [machine(r, 0.64, 78, 8)], [ring(r, 116, 0.5), 0.6, 0.631]), g: -9, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  gate_open: { r: r => cat(1.55, [catchPin(r, 240)], [air(r, 980, 214, 0.75), 0.7], [machine(r, 0.91, 103, 6), 0.9, 0.12]), g: -10, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  door: { r: r => cat(0.54, [catchPin(r, 310), 0.53], [air(r, 185, 625, 0.53, 0.44)], [knock(r, 85, 0.19), 0.48, 0.32]), g: -22, n: 3, pitch: 0.8, lim: 1, gap: 0.3 },
  travel: { r: r => slap(cat(1.71, [air(r, 130, 780, 1.13, 0.69)], [air(r, 570, 76, 1.08), 0.96, 0.58], [knock(r, 58, 0.51), 0.64, 0.78]), 0.095, 0.32), g: -12, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  lore: { r: r => cat(1.12, [paper(r, 0.39), 0.79], [chime(r, 0.81, [57, 64], 0.113), 0.72, 0.147]), g: -15, n: 1, pitch: 0, lim: 1, gap: 0.3, bus: 'ui' },
  blip: { r: (r, k) => cat(0.088, [throat(r, 'aoeuimao'[k], 'm', 145 + k * 7, 128 + k * 6, 0.081)], [band(r, 615, 0.049), 0.27]), g: -25, n: 8, pitch: 0, lim: 2, gap: 0.03, bus: 'ui' },
  banner: { r: r => chime(r, 1.06, [50, 62, 69], 0.091), g: -19, n: 1, pitch: 0, lim: 1, gap: 0.5, bus: 'ui' },
  map_open: { r: r => cat(0.41, [paper(r, 0.34)], [air(r, 245, 820, 0.39), 0.76], [catchPin(r, 510), 0.41, 0.241]), g: -18, n: 2, pitch: 0.5, lim: 1, gap: 0.1, bus: 'ui' },
  map_close: { r: r => cat(0.32, [D.reverse(paper(r, 0.23))], [knock(r, 158, 0.14), 0.77, 0.172]), g: -19, n: 2, pitch: 0.5, lim: 1, gap: 0.1, bus: 'ui' },
  menu_move: { r: (r) => cat(0.12, [plate(r, 1600, 0.04, 0.1, { hard: 0.8, ratios: [1, 2.76] }), 0.8]), g: -22, n: 3, pitch: 0.3, lim: 2, gap: 0.03, bus: 'ui' },
  menu_select: { r: (r) => cat(0.5, [plate(r, 1046, 0.3, 0.5, { hard: 0.7, ratios: [1, 2.76, 5.4] }), 0.7], [plate(r, 1568, 0.25, 0.4, { hard: 0.7, ratios: [1, 2.76] }), 0.6, 0.07]), g: -18, n: 1, pitch: 0, lim: 2, gap: 0.05, bus: 'ui' },
  menu_back: { r: (r) => cat(0.4, [plate(r, 1174, 0.15, 0.3, { hard: 0.6, ratios: [1, 2.76] }), 0.6], [plate(r, 784, 0.2, 0.35, { hard: 0.6, ratios: [1, 2.76] }), 0.6, 0.06]), g: -19, n: 1, pitch: 0, lim: 2, gap: 0.05, bus: 'ui' },
  pause: { r: (r) => cat(0.6, [thump(110, 70, 0.1, 0.4), 0.6], [D.additive(293.66, [{ r: 1, a: 0.5, d: 0.4 }, { r: 2, a: 0.2, d: 0.2 }], 0.6), 0.4]), g: -18, n: 1, pitch: 0, lim: 1, gap: 0.1, bus: 'ui' },
  unpause: { r: (r) => cat(0.5, [D.additive(440, [{ r: 1, a: 0.5, d: 0.3 }, { r: 2, a: 0.2, d: 0.15 }], 0.5), 0.5]), g: -20, n: 1, pitch: 0, lim: 1, gap: 0.1, bus: 'ui' },
  save: { r: r => chime(r, 0.76, [62, 66], 0.076), g: -22, n: 1, pitch: 0, lim: 1, gap: 1, bus: 'ui' },
  heal: { r: r => chime(r, 0.85, [57, 64, 69], 0.065), g: -19, n: 1, pitch: 0, lim: 1, gap: 0.2 },

  // Counterweight
  cw_wake: { r: r => cat(2.68, [machine(r, 1.17, 76, 5)], [ring(r, 62, 2.53), 0.8], [chainRun(r, 0.79, 1), 0.58, 0.25], [air(r, 920, 95, 1.52), 0.71, 1.13]), g: -10, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  cw_tele: { r: (r, k) => warning(r, k, false), g: -9, n: 3, pitch: 0, lim: 1, gap: 0.05, shaped: true },
  cw_sweep: { r: r => slap(cat(0.93, [air(r, 115, 830, 0.53, 0.77)], [air(r, 680, 81, 0.56, 0.14), 1.22, 0.354], [chainRun(r, 0.66, 1), 0.61], [knock(r, 55, 0.39), 0.76, 0.39]), 0.061, 0.29), g: -8, n: 2, pitch: 0.3, lim: 1, gap: 0.2 },
  cw_rivet: { r: r => cat(0.37, [fracture(r, 144, 0.17)], [ring(r, 615, 0.28), 0.71], [air(r, 1150, 240, 0.27), 0.74, 0.027]), g: -11, n: 3, pitch: 0.6, lim: 3, gap: 0.05, fam: 'shot' },
  cw_lock: { r: r => slap(cat(0.49, [chainRun(r, 0.162, -1)], [fracture(r, 84, 0.246), 0.97, 0.087], [ring(r, 205, 0.34), 0.81, 0.104]), 0.058, 0.3), g: -9, n: 1, pitch: 0, lim: 1, gap: 0.1 },
  cw_fall: { r: r => cat(0.48, [air(r, 1220, 124, 0.469, 0.91)], [chainRun(r, 0.43, 1), 0.55], [D.reverse(knock(r, 72, 0.329)), 0.69, 0.121]), g: -12, n: 1, pitch: 0, lim: 1, gap: 0.1 },
  cw_crush: { r: r => cat(2.16, [explosion(r, 1.41)], [ring(r, 71, 1.82), 0.68], [fallAway(r, 1.74), 0.72, 0.37]), g: -8, n: 2, pitch: 0.3, lim: 1, gap: 0.2, fam: 'boom' },
  cw_rise: { r: r => machine(r, 0.71, 82, 11), g: -13, n: 1, pitch: 0, lim: 1, gap: 0.2 },
  cw_hurt: { r: r => cat(0.46, [wound(r, 'piston', 71)], [ring(r, 125, 0.38), 0.72, 0.063], [catchPin(r, 366), 0.56, 0.124]), g: -10, n: 3, pitch: 0.6, lim: 2, gap: 0.06 },
  cw_clang: { r: r => slap(cat(0.42, [catchPin(r, 525)], [ring(r, 216, 0.39), 0.9], [knock(r, 134, 0.18), 0.75]), 0.039, 0.29), g: -14, n: 3, pitch: 0.5, lim: 2, gap: 0.1 },
  cw_phase: { r: r => cat(2.13, [D.reverse(machine(r, 0.9, 81, 11)), 0.74], [air(r, 162, 1150, 1.4, 0.81)], [explosion(r, 0.83), 0.86, 1.09]), g: -9, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  boss_burst: { r: r => cat(0.69, [fracture(r, 71 + r() * 43, 0.337)], [band(r, 170, 0.61), 0.84], [fallAway(r, 0.49), 0.69, 0.058]), g: -12, n: 4, pitch: 1.5, lim: 3, gap: 0.08, fam: 'boom' },
  cw_die: { r: r => cat(3.9, [explosion(r, 1.55)], [chainRun(r, 1.16, -1), 0.61, 0.17], [explosion(r, 1.89), 0.92, 1.18], [fallAway(r, 2.39), 0.64, 1.46]), g: -8, n: 1, pitch: 0, lim: 1, gap: 1 },

  // Registrar and Clerk
  reg_wake: { r: r => cat(2.97, [paper(r, 0.75), 0.57], [choir(r, 2.88, [45, 50, 57, 65], 'm', 'a', 0.43)], [knock(r, 64, 0.59), 0.6, 0.83]), g: -11, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  reg_tele: { r: (r, k) => warning(r, k, true), g: -10, n: 4, pitch: 0, lim: 1, gap: 0.05, shaped: true },
  reg_curtain: { r: r => cat(0.91, [paper(r, 0.72)], [flutter(r, 0.87, 1260, 55), 0.9], [throat(r, 'a', 'i', 225, 145, 0.78), 0.73], [knock(r, 106, 0.24), 0.8]), g: -9, n: 2, pitch: 0.3, lim: 2, gap: 0.08 },
  reg_scan: { r: r => cat(1.24, [air(r, 1510, 316, 1.19, 0.36, 2.3)], [flutter(r, 1.21, 895, 19), 0.93], [throat(r, 'e', 'o', 189, 103, 1.16, 0.41), 0.72]), g: -10, n: 2, pitch: 0.3, lim: 1, gap: 0.1 },
  reg_face: { r: r => cat(0.52, [throat(r, 'a', 'u', 184, 87, 0.49)], [paper(r, 0.159), 0.66], [knock(r, 125, 0.19), 0.64]), g: -13, n: 3, pitch: 1, lim: 3, gap: 0.1, fam: 'shot' },
  reg_tier: { r: r => cat(1.27, [fracture(r, 56, 0.51)], [paper(r, 0.52), 0.9], [choir(r, 1.18, [38, 45, 50], 'a', 'm', 0.09), 0.83], [knock(r, 63, 0.76), 0.87, 0.117]), g: -9, n: 2, pitch: 0.4, lim: 2, gap: 0.1, fam: 'boom' },
  reg_open: { r: r => cat(1.38, [D.reverse(paper(r, 0.39))], [knock(r, 75, 0.41), 0.85, 0.35], [choir(r, 1.18, [50, 57, 63], 'm', 'o', 0.31), 0.81, 0.18]), g: -9, n: 1, pitch: 0, lim: 1, gap: 0.2 },
  reg_hurt: { r: r => cat(0.41, [fracture(r, 105, 0.23)], [throat(r, 'a', 'e', 161, 244, 0.36), 0.87], [paper(r, 0.21), 0.73, 0.027]), g: -10, n: 3, pitch: 0.7, lim: 2, gap: 0.06 },
  reg_clang: { r: r => cat(0.34, [paper(r, 0.21)], [knock(r, 154, 0.211), 0.78], [ring(r, 395, 0.31), 0.7]), g: -14, n: 3, pitch: 0.5, lim: 2, gap: 0.1 },
  reg_phase: { r: r => slap(cat(2.37, [choir(r, 2.3, [46, 51, 58, 66], 'o', 'a', 0.37)], [D.reverse(paper(r, 0.77)), 0.8], [fracture(r, 73, 0.39), 0.84, 0.74]), 0.118, 0.32), g: -10, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  reg_die: { r: r => slap(cat(4.12, [choir(r, 3.84, [38, 50, 57, 62], 'a', 'm', 0.16)], [explosion(r, 1.45), 0.87], [paper(r, 1.68), 0.61, 0.52], [fallAway(r, 2.34), 0.55, 1.72]), 0.14, 0.37), g: -9, n: 1, pitch: 0, lim: 1, gap: 1 },
};

// --- voices of their own (the Strudel overhaul) ----------------------------------------------------
// The newer foes and bosses borrowed other creatures' sounds. Each now has its own names; the
// game plays their Strudel files (./pack.js). Until a file exists, a name keeps the mix settings
// and the procedural recipe of the sound it borrowed before (`from`), so nothing goes silent.
//   foe families: <foe>_tele (windup), _fire (its shot), _hurt, _death, _slash (melee), _guard (a
//   blocked hit); bosses: <boss>_wake, _tele (shaped to the windup), _clang (a blocked hit), _crush,
//   _burst, _hurt, _phase, _die, plus the Clerk's Registrar moves and the Vesper Regent's slash.
const FOE_OWN = {
  cantor: { tele: 'crier_tele', hurt: 'crier_hurt', death: 'crier_death' },
  veil: { tele: 'flayer_tele', hurt: 'flayer_hurt', death: 'flayer_death' },
  hound: { tele: 'piston_tele', fire: 'piston_charge', hurt: 'piston_hurt', death: 'piston_death' },
  mimic: { tele: 'eye_tele', hurt: 'choir_hurt', death: 'choir_death', guard: 'choir_guard' },
  crucible: { tele: 'eye_tele', fire: 'eye_fire', hurt: 'salvager_hurt', death: 'salvager_death', slash: 'sword_swing', guard: 'deflect' },
  revenant: { tele: 'eye_tele', fire: 'eye_fire', hurt: 'salvager_hurt', death: 'salvager_death', slash: 'sword_swing' },
  oculist: { tele: 'eye_tele', fire: 'eye_fire', hurt: 'eye_hurt', death: 'eye_death', guard: 'deflect' },
  spindle: { tele: 'eye_tele', fire: 'rpg_fire', hurt: 'salvager_hurt', death: 'salvager_death' },
  reaver: { tele: 'eye_tele', fire: 'rpg_fire', hurt: 'salvager_hurt', death: 'salvager_death' },
  moth: { tele: 'eye_tele', fire: 'rpg_fire', hurt: 'salvager_hurt', death: 'salvager_death' },
  lantern: { tele: 'eye_tele', fire: 'rpg_fire', hurt: 'salvager_hurt', death: 'salvager_death' },
  kiln: { tele: 'eye_tele', fire: 'rpg_fire', hurt: 'salvager_hurt', death: 'blast' },
  censer: { tele: 'eye_tele', fire: 'rpg_fire', hurt: 'salvager_hurt', death: 'blast' },
};
const CW_SET = { wake: 'cw_wake', tele: 'cw_tele', clang: 'cw_clang', crush: 'cw_crush', burst: 'boss_burst', hurt: 'cw_hurt', phase: 'cw_phase', die: 'cw_die' };
export const BOSS_OWN = {
  weigh: CW_SET, matron: CW_SET, abbess: CW_SET, scriv: CW_SET,
  clerk: { wake: 'reg_wake', tele: 'reg_tele', curtain: 'reg_curtain', scan: 'reg_scan', face: 'reg_face', tier: 'reg_tier', open: 'reg_open', clang: 'reg_clang', burst: 'boss_burst', hurt: 'reg_hurt', phase: 'reg_phase', die: 'reg_die' },
  vesper: { wake: 'cw_wake', tele: 'cw_tele', slash: 'cw_sweep', hurt: 'cw_hurt', phase: 'cw_phase', die: 'cw_die' },
};
// The boss names of the simulation (run.boss.name) -> their sound prefix.
export const BOSS_PREFIX = { counterweight: 'cw', registrar: 'reg', clerk: 'clerk', weighmaster: 'weigh', matron: 'matron', abbess: 'abbess', vesper: 'vesper', scrivener: 'scriv' };
export const FOE_FAMILIES = Object.keys(FOE_OWN);
for (const [pre, set] of [...Object.entries(FOE_OWN), ...Object.entries(BOSS_OWN)]) {
  for (const [act, from] of Object.entries(set)) {
    const base = SFX[from];
    SFX[`${pre}_${act}`] = { ...base, from, pos: base.pos ?? (pre in FOE_OWN ? true : undefined), ...(pre === 'vesper' && act === 'tele' ? { n: 1 } : {}) };
  }
}

// --- rendering ------------------------------------------------------------------------------------
// Render every variant of one sound. Deterministic: seed comes from the name and variant only.
export function renderSfx(name, variant = 0) {
  const spec = SFX[name];
  if (!spec) throw new Error(`no sfx ${name}`);
  const r = makeRng(seedFor(name, variant));
  let x = spec.r(r, variant);
  D.dcblockIn(x);
  if (!spec.loop) x = D.trimIn(D.edges(x, 0.0008, 0.012), 2e-5);
  const p = D.peak(x);
  const g = D.db(spec.g) / (p > 0 ? p : 1);
  return D.gainIn(x, g);
}
export function seedFor(name, variant) {
  let h = 2166136261;
  const s = `sfx:${name}:${variant}`;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const SFX_NAMES = Object.keys(SFX);
export const busOf = name => (SFX[name] && SFX[name].bus) || 'fx';
// Expose a few building blocks to the ambience spots (same grammar, one source of truth).
export const BLOCKS = { thump, burst, sweep, crackle, plate, band, knock, catchPin, air, paper, voice, steam, creak, chainRun, fallAway, explosion, room, cat, env };
