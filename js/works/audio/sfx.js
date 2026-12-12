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
// Pitched chirp with envelope.
function chirp(shape, f0, f1, sec, tau, curve = 'exp') {
  const fq = t => curve === 'exp' ? f0 * Math.pow(f1 / f0, t / sec) : f0 + (f1 - f0) * t / sec;
  return D.mulIn(D.osc(shape, fq, sec), D.perc(sec, 0.002, tau));
}
// Ice register: a few glassy, slightly detuned high partials (the player's own colour).
function ice(r, f0, sec, tau = 0.25) {
  return D.additive(f0, [
    { r: 1, a: 0.6, d: tau }, { r: 2.76, a: 0.35, d: tau * 0.6 }, { r: 5.4, a: 0.2, d: tau * 0.35 },
    { r: 1.007, a: 0.4, d: tau, ph: r() }, { r: 8.93, a: 0.08, d: tau * 0.2 },
  ], sec);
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

// --- recipes ---------------------------------------------------------------------------------------
// Footsteps by surface. k: variant (alternates feet: left a touch heavier).
const STEP = {
  sheet: (r, k) => cat(0.22, [thump(150, 70, 0.025, 0.22), 0.7], [plate(r, 420 + r() * 140, 0.09, 0.22, { hard: 0.4 }), 0.35], [burst(r, 'hp', 2500, 0.7, 0.012, 0.05), 0.25 + (k & 1) * 0.1]),
  iron: (r, k) => cat(0.25, [thump(110, 55, 0.035, 0.25), 0.9], [plate(r, 190 + r() * 60, 0.06, 0.25, { hard: 0.2, damp: 0.4 }), 0.3], [burst(r, 'bp', 900, 1.2, 0.015, 0.06), 0.25 + (k & 1) * 0.08]),
  folio: (r, k) => cat(0.24, [thump(120, 80, 0.02, 0.24), 0.45], [crackle(r, 1800, 0.12, 2600, 0.8, D.perc(0.12, 0.004, 0.03)), 0.9], [burst(r, 'bp', 1300, 1.5, 0.03, 0.1, 0.004), 0.4 + (k & 1) * 0.1]),
  grate: (r, k) => cat(0.26, [thump(140, 80, 0.02, 0.26), 0.4], [plate(r, 980 + r() * 300, 0.12, 0.26, { hard: 0.8, ratios: [1, 1.48, 2.37, 3.1] }), 0.45], [plate(r, 1330 + r() * 200, 0.08, 0.2, { hard: 0.8 }), 0.25, 0.028 + 0.01 * (k & 1)]),
  crumble: (r) => cat(0.3, [thump(100, 60, 0.03, 0.3), 0.5], [crackle(r, 3500, 0.3, 1800, 0.7, D.perc(0.3, 0.003, 0.08)), 1]),
};

// The table. g is relative level in dB; the mix keeps effects around -18..-10 dB per voice.
export const SFX = {
  // player: movement
  step_sheet: { r: STEP.sheet, g: -21, n: 6, pitch: 1.2, lim: 2, gap: 0.06, fam: 'step' },
  step_iron: { r: STEP.iron, g: -20, n: 6, pitch: 1, lim: 2, gap: 0.06, fam: 'step' },
  step_folio: { r: STEP.folio, g: -22, n: 6, pitch: 1.5, lim: 2, gap: 0.06, fam: 'step' },
  step_grate: { r: STEP.grate, g: -22, n: 6, pitch: 1, lim: 2, gap: 0.06, fam: 'step' },
  step_crumble: { r: STEP.crumble, g: -21, n: 4, pitch: 1.5, lim: 2, gap: 0.06, fam: 'step' },
  jump: { r: (r) => cat(0.3, [sweep(r, 500, 2200, 0.22, 1.1, [[0, 0], [0.15, 1], [1, 0]]), 0.6], [burst(r, 'bp', 1500, 0.9, 0.01, 0.04), 0.4], [thump(130, 90, 0.02, 0.1), 0.35]), g: -17, n: 4, pitch: 1, lim: 2, gap: 0.05 },
  airjump: { r: (r) => cat(0.4, [sweep(r, 900, 3500, 0.25, 1.5, [[0, 0], [0.1, 1], [1, 0]]), 0.5], [ice(r, 1568 + r() * 40, 0.4, 0.12), 0.35]), g: -17, n: 3, pitch: 0.7, lim: 2, gap: 0.05 },
  walljump: { r: (r) => cat(0.32, [crackle(r, 4000, 0.08, 2200, 1, D.perc(0.08, 0.002, 0.03)), 0.6], [sweep(r, 700, 2600, 0.25, 1.2), 0.55], [plate(r, 330, 0.07, 0.2, { hard: 0.3 }), 0.3]), g: -17, n: 3, pitch: 1, lim: 2, gap: 0.05 },
  land_soft: { r: (r) => cat(0.3, [thump(120, 60, 0.04, 0.3), 1], [burst(r, 'bp', 700, 0.8, 0.03, 0.12), 0.35], [crackle(r, 2500, 0.15, 3000, 1, D.perc(0.15, 0.002, 0.04)), 0.25]), g: -18, n: 4, pitch: 1, lim: 2, gap: 0.08, fam: 'step' },
  land_hard: { r: (r) => cat(0.7, [thump(95, 42, 0.09, 0.7, 0.06), 1], [plate(r, 160 + r() * 40, 0.35, 0.7, { hard: 0.3, damp: 0.5 }), 0.35], [crackle(r, 3000, 0.4, 1600, 0.8, D.perc(0.4, 0.003, 0.12)), 0.4], [burst(r, 'lp', 400, 0.7, 0.08, 0.4), 0.4]), g: -14, n: 3, pitch: 0.8, lim: 2, gap: 0.12 },
  slide: { r: (r) => slideLoop(r), g: -22, n: 1, pitch: 0, lim: 1, gap: 0, loop: true },

  // player: sword (the player's blade: steel with an ice edge)
  sword_swing: { r: (r, k) => cat(0.32, [sweep(r, 1100 + k * 120, 5200, 0.2, 2.2, [[0, 0], [0.35, 1], [1, 0]]), 0.9], [ice(r, 2093 + k * 50, 0.3, 0.06), 0.15]), g: -14, n: 4, pitch: 1, lim: 2, gap: 0.04 },
  sword_hit: { r: (r) => cat(0.45, [thump(220, 80, 0.04, 0.3), 0.8], [burst(r, 'bp', 1800, 0.8, 0.02, 0.08), 0.7], [plate(r, 740 + r() * 100, 0.25, 0.45, { hard: 0.9 }), 0.4], [crackle(r, 6000, 0.08, 4200, 1, D.perc(0.08, 0.001, 0.02)), 0.3]), g: -11, n: 4, pitch: 1, lim: 3, gap: 0.03 },
  pogo: { r: (r) => cat(0.45, [chirp('sine', 380, 900, 0.18, 0.08), 0.5], [plate(r, 620, 0.3, 0.45, { hard: 0.8, ratios: [1, 2.01, 3.02, 4.1] }), 0.5], [ice(r, 1760, 0.45, 0.15), 0.3]), g: -13, n: 3, pitch: 0.6, lim: 2, gap: 0.05 },
  deflect: { r: (r) => cat(1.2, [plate(r, 1480 + r() * 60, 1.1, 1.2, { hard: 1, ratios: [1, 2.71, 5.15, 8.3], damp: 0.7 }), 1], [ice(r, 2637, 0.9, 0.4), 0.6], [burst(r, 'hp', 4000, 0.7, 0.01, 0.05), 0.5]), g: -11, n: 3, pitch: 0.5, lim: 3, gap: 0.03 },

  // player: damage and life
  hurt: { r: (r) => cat(0.7, [thump(160, 55, 0.08, 0.5), 1], [D.saturateIn(plate(r, 140, 0.5, 0.7, { hard: 0.5, ratios: [1, 1.07, 2.3, 2.41] }), 2), 0.5], [burst(r, 'bp', 600, 1.2, 0.05, 0.2), 0.5], [chirp('saw', 330, 180, 0.3, 0.1), 0.12]), g: -10, n: 3, pitch: 0.5, lim: 1, gap: 0.15 },
  hazard: { r: (r) => cat(0.9, [D.saturateIn(burst(r, 'bp', 2400, 0.8, 0.12, 0.4), 3), 0.6], [thump(180, 50, 0.1, 0.6), 0.9], [chirp('saw', 520, 160, 0.5, 0.2), 0.15]), g: -11, n: 2, pitch: 0.4, lim: 1, gap: 0.3 },
  death: { r: (r) => deathSound(r), g: -9, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  respawn: { r: (r) => respawnSound(r), g: -13, n: 1, pitch: 0, lim: 1, gap: 0.5 },

  // guns
  pistol: { r: (r) => room(cat(0.3, [burst(r, 'hp', 1800, 0.6, 0.018, 0.08), 0.8], [thump(260, 90, 0.03, 0.2), 0.8], [burst(r, 'bp', 3800, 2, 0.004, 0.02), 0.6], [plate(r, 2300, 0.05, 0.15, { hard: 1 }), 0.2]), 0.055, 0.25, 2500, 0.3), g: -12, n: 4, pitch: 0.8, lim: 3, gap: 0.04 },
  machinegun: { r: (r) => cat(0.22, [burst(r, 'hp', 2200, 0.6, 0.012, 0.06), 0.8], [thump(300, 110, 0.02, 0.15), 0.7], [plate(r, 1900 + r() * 200, 0.04, 0.12, { hard: 1 }), 0.25]), g: -15, n: 5, pitch: 0.9, lim: 4, gap: 0.02, fam: 'gun' },
  rpg_fire: { r: (r) => cat(0.9, [thump(110, 45, 0.12, 0.5, 0.05), 1], [steam(r, 0.9, 2500, 0.35, 0.005), 0.7], [sweep(r, 300, 1800, 0.6, 0.8, [[0, 0], [0.05, 1], [1, 0]], 'pink'), 0.5]), g: -11, n: 2, pitch: 0.5, lim: 2, gap: 0.08 },
  blast: { r: (r) => explosion(r, 1.6, 1), g: -8, n: 3, pitch: 0.6, lim: 3, gap: 0.04, fam: 'boom' },
  sniper: { r: (r) => sniperShot(r), g: -9, n: 2, pitch: 0.3, lim: 2, gap: 0.1 },
  dry: { r: (r) => cat(0.18, [plate(r, 2600, 0.03, 0.08, { hard: 1 }), 0.8], [plate(r, 1800, 0.03, 0.08, { hard: 1 }), 0.6, 0.06]), g: -18, n: 3, pitch: 0.6, lim: 1, gap: 0.08, bus: 'ui' },
  swap: { r: (r) => cat(0.35, [crackle(r, 900, 0.18, 3000, 2, env(0.18, [[0, 1], [1, 0]])), 0.7], [plate(r, 1200, 0.06, 0.15, { hard: 0.9 }), 0.5, 0.12], [plate(r, 900, 0.08, 0.2, { hard: 0.9 }), 0.6, 0.2]), g: -16, n: 3, pitch: 0.5, lim: 1, gap: 0.06 },
  // Typewriter tick (dialog / plates / scenes): a dry quill-and-type click, quiet, on the interface bus.
  type: { r: (r) => cat(0.07, [plate(r, 1700 + r() * 500, 0.02, 0.05, { hard: 1 }), 0.45], [crackle(r, 6000, 0.03, 3200, 1, D.perc(0.03, 0.001, 0.008)), 0.5]), g: -27, n: 4, pitch: 0.5, lim: 2, gap: 0.04, bus: 'ui' },
  equip_fail: { r: (r) => cat(0.4, [plate(r, 300, 0.2, 0.4, { hard: 0.3, ratios: [1, 1.06, 2.2] }), 0.8], [thump(140, 90, 0.05, 0.2), 0.6]), g: -16, n: 2, pitch: 0.3, lim: 1, gap: 0.1, bus: 'ui' },

  // the hook: chain, latch, reel, release
  hook_fire: { r: (r) => chainRun(r, 0.32, 1), g: -13, n: 3, pitch: 0.7, lim: 2, gap: 0.05 },
  hook_latch: { r: (r) => cat(0.6, [plate(r, 520 + r() * 60, 0.35, 0.6, { hard: 1, ratios: [1, 2.21, 3.9, 6.1] }), 0.9], [thump(200, 90, 0.04, 0.2), 0.7], [burst(r, 'hp', 3000, 0.7, 0.008, 0.04), 0.4]), g: -12, n: 3, pitch: 0.6, lim: 2, gap: 0.04 },
  hook_arrive: { r: (r) => cat(0.5, [chainRun(r, 0.25, -1), 0.5], [plate(r, 700, 0.2, 0.4, { hard: 0.7 }), 0.6, 0.18], [thump(150, 80, 0.04, 0.2), 0.6, 0.18]), g: -14, n: 3, pitch: 0.6, lim: 1, gap: 0.05 },
  hook_grab: { r: (r) => cat(0.5, [burst(r, 'bp', 900, 1, 0.03, 0.1), 0.7], [plate(r, 600, 0.15, 0.4, { hard: 0.6 }), 0.5], [crackle(r, 3000, 0.2, 2000, 1, D.perc(0.2, 0.002, 0.06)), 0.5]), g: -13, n: 3, pitch: 0.6, lim: 2, gap: 0.05 },
  hook_spent: { r: (r) => cat(0.3, [chainRun(r, 0.12, 1), 0.3], [plate(r, 2100, 0.04, 0.1, { hard: 1 }), 0.6, 0.08]), g: -19, n: 2, pitch: 0.4, lim: 1, gap: 0.1 },

  // foes. Positional. The Salvager: a sheet-metal crawler of salvage and loose bodies.
  salvager_idle: { r: (r) => cat(0.5, [crackle(r, 90, 0.5, 2400, 3), 1], [thump(90, 70, 0.03, 0.15), 0.3, 0.1 + r() * 0.2]), g: -24, n: 4, pitch: 2, lim: 2, gap: 0.6, pos: true, fam: 'idle' },
  salvager_hurt: { r: (r) => foeHurt(r, 380, 'sheet'), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  salvager_death: { r: (r) => cat(1.0, [plate(r, 290, 0.5, 1.0, { hard: 0.5 }), 0.6], [crackle(r, 900, 0.8, 1800, 0.8, env(0.8, [[0, 1], [1, 0]])), 0.8], [thump(130, 50, 0.08, 0.5), 0.8]), g: -11, n: 2, pitch: 1, lim: 2, gap: 0.05, pos: true },
  // The Eye (the Lookout): wet lid, a lens that focuses, a spat bead.
  eye_idle: { r: (r) => cat(0.4, [crackle(r, 300, 0.12, 900, 1.5, D.perc(0.12, 0.004, 0.03)), 0.8], [chirp('sine', 140, 120, 0.3, 0.1), 0.2]), g: -25, n: 3, pitch: 1.5, lim: 2, gap: 0.8, pos: true, fam: 'idle' },
  eye_tele: { r: (r) => eyeTele(r), g: -13, n: 2, pitch: 0.3, lim: 3, gap: 0.2, pos: true },
  eye_fire: { r: (r) => cat(0.45, [burst(r, 'bp', 1300, 1.4, 0.03, 0.12, 0.003), 0.8], [chirp('tri', 1500, 600, 0.15, 0.06), 0.4], [crackle(r, 5000, 0.08, 3500, 1, D.perc(0.08, 0.002, 0.02)), 0.3]), g: -14, n: 3, pitch: 0.8, lim: 3, gap: 0.05, pos: true, fam: 'shot' },
  eye_hurt: { r: (r) => foeHurt(r, 600, 'wet'), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  eye_death: { r: (r) => cat(1.2, [burst(r, 'bp', 700, 0.9, 0.06, 0.3, 0.002), 0.9], [D.saturateIn(thump(220, 60, 0.12, 0.6), 2), 0.6], [plate(r, 1700, 0.9, 1.2, { hard: 1, ratios: [1, 2.3, 3.7] }), 0.25, 0.04]), g: -10, n: 2, pitch: 0.8, lim: 2, gap: 0.05, pos: true },
  // The Carrier: a suspended pod on a chain; launches the player.
  carrier_idle: { r: (r) => creak(r, 0.9, 180 + r() * 60), g: -26, n: 3, pitch: 1.5, lim: 1, gap: 1.2, pos: true, fam: 'idle' },
  carrier_launch: { r: (r) => cat(0.8, [chirp('sine', 160, 70, 0.4, 0.15), 0.7], [creak(r, 0.5, 240), 0.5], [plate(r, 330, 0.45, 0.8, { hard: 0.5, ratios: [1, 2.02, 2.98] }), 0.5]), g: -12, n: 3, pitch: 0.8, lim: 2, gap: 0.05, pos: true },
  carrier_death: { r: (r) => cat(1.2, [plate(r, 900, 0.2, 0.5, { hard: 1 }), 0.7], [chainRun(r, 0.9, -1), 0.5, 0.05], [thump(120, 50, 0.1, 0.5), 0.6, 0.4]), g: -12, n: 2, pitch: 0.6, lim: 2, gap: 0.05, pos: true },
  // The Piston (the Runner): a worker driven by steam: pant, wind-up, exhaust, knock.
  piston_idle: { r: (r) => cat(0.6, [steam(r, 0.35, 2500, 0.08, 0.03), 0.6], [thump(80, 60, 0.05, 0.2), 0.4, 0.3]), g: -24, n: 3, pitch: 1, lim: 2, gap: 0.7, pos: true, fam: 'idle' },
  piston_tele: { r: (r) => pistonWind(r), g: -12, n: 2, pitch: 0.3, lim: 2, gap: 0.2, pos: true },
  piston_charge: { r: (r) => cat(0.8, [steam(r, 0.6, 1800, 0.25, 0.003), 0.9], [thump(90, 40, 0.1, 0.4), 0.8], [plate(r, 240, 0.1, 0.3, { hard: 0.6 }), 0.3, 0.12]), g: -11, n: 2, pitch: 0.5, lim: 2, gap: 0.1, pos: true },
  piston_stun: { r: (r) => cat(1.3, [explosion(r, 0.6, 0.4), 0.6], [plate(r, 170, 0.9, 1.3, { hard: 0.4, damp: 0.5 }), 0.8], [plate(r, 520, 0.12, 0.3, { hard: 0.8 }), 0.4, 0.35]), g: -10, n: 2, pitch: 0.5, lim: 2, gap: 0.1, pos: true, fam: 'boom' },
  piston_hurt: { r: (r) => foeHurt(r, 260, 'iron'), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  piston_death: { r: (r) => cat(1.6, [steam(r, 1.4, 1500, 0.6, 0.004), 0.8], [explosion(r, 0.8, 0.5), 0.5], [plate(r, 210, 0.3, 0.6, { hard: 0.5 }), 0.4, 0.6]), g: -10, n: 2, pitch: 0.5, lim: 2, gap: 0.05, pos: true, fam: 'boom' },
  // The Tracker: a hovering surveyor that never stops following (a beating fan whine).
  tracker_idle: { r: (r) => trackerHum(r), g: -25, n: 2, pitch: 0.6, lim: 2, gap: 1.0, pos: true, fam: 'idle' },
  tracker_hurt: { r: (r) => foeHurt(r, 900, 'glass'), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  tracker_death: { r: (r) => cat(1.0, [chirp('saw', 900, 120, 0.7, 0.35), 0.25], [burst(r, 'bp', 2000, 1, 0.05, 0.3), 0.6], [plate(r, 1300, 0.6, 1.0, { hard: 1 }), 0.3]), g: -11, n: 2, pitch: 0.8, lim: 2, gap: 0.05, pos: true },
  // The Choir: a guarded unit that sings through its shield. Friction with vowels.
  choir_idle: { r: (r) => D.mulIn(voice(r, 'm', 'o', 98 + r() * 6, 1.4, { vibD: 0.006 }), env(1.4, [[0, 0], [0.4, 1], [1, 0]])), g: -25, n: 3, pitch: 1, lim: 1, gap: 1.6, pos: true, fam: 'idle' },
  choir_guard: { r: (r) => cat(1.0, [plate(r, 410, 0.6, 1.0, { hard: 1, ratios: [1, 2.4, 3.95] }), 0.8], [D.mulIn(voice(r, 'a', 'o', 147, 0.8), D.perc(0.8, 0.01, 0.25)), 0.5]), g: -11, n: 3, pitch: 0.5, lim: 2, gap: 0.05, pos: true },
  choir_hurt: { r: (r) => cat(0.6, [D.mulIn(voice(r, 'a', 'e', 196, 0.5, { f1: 260 }), D.perc(0.5, 0.005, 0.15)), 0.8], [burst(r, 'bp', 1200, 1, 0.03, 0.1), 0.5]), g: -13, n: 3, pitch: 1, lim: 2, gap: 0.05, pos: true },
  choir_death: { r: (r) => cat(2.0, [D.mulIn(voice(r, 'a', 'u', 220, 1.8, { f1: 82 }), env(1.8, [[0, 0], [0.05, 1], [1, 0]])), 0.8], [plate(r, 300, 0.8, 1.5, { hard: 0.6 }), 0.4], [crackle(r, 600, 1.0, 1500, 0.8, env(1.0, [[0, 1], [1, 0]])), 0.4]), g: -10, n: 2, pitch: 0.5, lim: 2, gap: 0.05, pos: true },
  foe_shot_hit: { r: (r) => cat(0.3, [burst(r, 'bp', 1600, 1, 0.02, 0.08), 0.7], [crackle(r, 5000, 0.1, 3000, 1, D.perc(0.1, 0.001, 0.03)), 0.4]), g: -18, n: 3, pitch: 1, lim: 3, gap: 0.03, pos: true },

  // world
  pickup: { r: (r) => pickupSound(r, 0), g: -10, n: 1, pitch: 0, lim: 1, gap: 0.3, bus: 'fx' },
  module: { r: (r) => pickupSound(r, 1), g: -10, n: 1, pitch: 0, lim: 1, gap: 0.3 },
  rest: { r: (r) => restSound(r), g: -12, n: 1, pitch: 0, lim: 1, gap: 1 },
  lever: { r: (r) => cat(1.6, [plate(r, 230, 0.2, 0.4, { hard: 0.6 }), 0.6], [creak(r, 0.5, 160), 0.5, 0.05], [steam(r, 0.8, 2000, 0.3, 0.01), 0.5, 0.45], [thump(80, 40, 0.15, 0.6), 0.8, 0.5], [plate(r, 140, 0.8, 1.0, { hard: 0.4 }), 0.5, 0.5]), g: -10, n: 1, pitch: 0, lim: 1, gap: 0.3 },
  lever_dry: { r: (r) => cat(0.4, [plate(r, 260, 0.1, 0.3, { hard: 0.5 }), 0.7], [crackle(r, 800, 0.2, 1500, 1.5), 0.4]), g: -17, n: 2, pitch: 0.5, lim: 1, gap: 0.15 },
  shutter: { r: (r) => machineRun(r, 2.6, 110, 'shutter'), g: -11, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  ladder: { r: (r) => machineRun(r, 2.2, 160, 'ladder'), g: -11, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  lift: { r: (r) => machineRun(r, 3.2, 70, 'lift'), g: -11, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  lift_locked: { r: (r) => cat(0.9, [plate(r, 180, 0.4, 0.8, { hard: 0.3, ratios: [1, 1.05, 2.2] }), 0.7], [thump(70, 50, 0.1, 0.4), 0.6], [plate(r, 175, 0.3, 0.6, { hard: 0.3 }), 0.4, 0.25]), g: -14, n: 1, pitch: 0, lim: 1, gap: 0.3 },
  hatch: { r: (r) => cat(1.4, [creak(r, 0.7, 120), 0.6], [sweep(r, 200, 1200, 0.9, 0.7, [[0, 0], [0.5, 1], [1, 0]], 'pink'), 0.5, 0.2], [thump(90, 45, 0.12, 0.5), 0.7, 0.8]), g: -12, n: 1, pitch: 0, lim: 1, gap: 0.3 },
  crumble_crack: { r: (r) => cat(0.5, [crackle(r, 2500, 0.45, 1400, 0.8, env(0.45, [[0, 0.2], [0.8, 1], [1, 0]], 1)), 1]), g: -19, n: 3, pitch: 1, lim: 3, gap: 0.05, pos: true, fam: 'crumble' },
  crumble_fall: { r: (r) => fallAway(r, 1.8), g: -16, n: 3, pitch: 1, lim: 3, gap: 0.05, pos: true, fam: 'crumble' },
  crumble_return: { r: (r) => cat(0.5, [crackle(r, 1500, 0.3, 900, 0.8, env(0.3, [[0, 0], [0.6, 1], [1, 0]])), 0.7], [thump(90, 70, 0.04, 0.2), 0.4, 0.28]), g: -22, n: 2, pitch: 1, lim: 3, gap: 0.05, pos: true, fam: 'crumble' },
  wall_break: { r: (r) => cat(2.4, [explosion(r, 1.2, 0.6), 0.8], [fallAway(r, 2.2), 0.6, 0.2]), g: -9, n: 2, pitch: 0.4, lim: 2, gap: 0.1, pos: true, fam: 'boom' },
  secret: { r: (r) => secretSound(r), g: -12, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  gate_close: { r: (r) => cat(1.5, [machineRun(r, 0.8, 90, 'gate'), 0.6], [thump(70, 35, 0.2, 0.9), 1, 0.7], [plate(r, 120, 0.8, 0.8, { hard: 0.3 }), 0.5, 0.7]), g: -9, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  gate_open: { r: (r) => cat(1.8, [steam(r, 1.0, 2400, 0.4, 0.01), 0.6], [machineRun(r, 1.2, 100, 'gate'), 0.6, 0.15], [thump(80, 40, 0.15, 0.6), 0.6, 1.2]), g: -10, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  door: { r: (r) => cat(0.8, [sweep(r, 180, 900, 0.7, 0.6, [[0, 0], [0.5, 1], [1, 0]], 'pink'), 0.6]), g: -22, n: 3, pitch: 0.8, lim: 1, gap: 0.3 },
  travel: { r: (r) => travelSound(r), g: -12, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  lore: { r: (r) => cat(1.6, [crackle(r, 1200, 0.5, 3000, 0.8, env(0.5, [[0, 0], [0.3, 1], [1, 0]])), 0.5], [D.additive(220, [{ r: 1, a: 0.5, d: 1.2 }, { r: 2.76, a: 0.25, d: 0.6 }, { r: 5.4, a: 0.1, d: 0.3 }], 1.6), 0.6, 0.05]), g: -15, n: 1, pitch: 0, lim: 1, gap: 0.3, bus: 'ui' },
  blip: { r: (r, k) => blip(r, k), g: -22, n: 8, pitch: 0, lim: 2, gap: 0.03, bus: 'ui' },
  banner: { r: (r) => cat(1.4, [D.additive(587.33, [{ r: 1, a: 0.5, d: 0.9 }, { r: 2.76, a: 0.2, d: 0.4 }], 1.4), 0.6], [D.additive(880, [{ r: 1, a: 0.4, d: 0.9 }, { r: 2.76, a: 0.15, d: 0.4 }], 1.2), 0.5, 0.12]), g: -17, n: 1, pitch: 0, lim: 1, gap: 0.5, bus: 'ui' },
  map_open: { r: (r) => cat(0.6, [crackle(r, 2600, 0.5, 2600, 0.7, env(0.5, [[0, 0], [0.2, 1], [1, 0]])), 0.7], [sweep(r, 600, 2500, 0.4, 0.8), 0.4]), g: -18, n: 2, pitch: 0.5, lim: 1, gap: 0.1, bus: 'ui' },
  map_close: { r: (r) => cat(0.5, [crackle(r, 2600, 0.4, 2200, 0.7, env(0.4, [[0, 0], [0.3, 1], [1, 0]])), 0.7], [sweep(r, 2200, 500, 0.35, 0.8), 0.4]), g: -19, n: 2, pitch: 0.5, lim: 1, gap: 0.1, bus: 'ui' },
  menu_move: { r: (r) => cat(0.12, [plate(r, 1600, 0.04, 0.1, { hard: 0.8, ratios: [1, 2.76] }), 0.8]), g: -22, n: 3, pitch: 0.3, lim: 2, gap: 0.03, bus: 'ui' },
  menu_select: { r: (r) => cat(0.5, [plate(r, 1046, 0.3, 0.5, { hard: 0.7, ratios: [1, 2.76, 5.4] }), 0.7], [plate(r, 1568, 0.25, 0.4, { hard: 0.7, ratios: [1, 2.76] }), 0.6, 0.07]), g: -18, n: 1, pitch: 0, lim: 2, gap: 0.05, bus: 'ui' },
  menu_back: { r: (r) => cat(0.4, [plate(r, 1174, 0.15, 0.3, { hard: 0.6, ratios: [1, 2.76] }), 0.6], [plate(r, 784, 0.2, 0.35, { hard: 0.6, ratios: [1, 2.76] }), 0.6, 0.06]), g: -19, n: 1, pitch: 0, lim: 2, gap: 0.05, bus: 'ui' },
  pause: { r: (r) => cat(0.6, [thump(110, 70, 0.1, 0.4), 0.6], [D.additive(293.66, [{ r: 1, a: 0.5, d: 0.4 }, { r: 2, a: 0.2, d: 0.2 }], 0.6), 0.4]), g: -18, n: 1, pitch: 0, lim: 1, gap: 0.1, bus: 'ui' },
  unpause: { r: (r) => cat(0.5, [D.additive(440, [{ r: 1, a: 0.5, d: 0.3 }, { r: 2, a: 0.2, d: 0.15 }], 0.5), 0.5]), g: -20, n: 1, pitch: 0, lim: 1, gap: 0.1, bus: 'ui' },
  save: { r: (r) => cat(1.2, [D.additive(587.33, [{ r: 1, a: 0.5, d: 0.6 }, { r: 3, a: 0.1, d: 0.3 }], 1.2), 0.4], [D.additive(739.99, [{ r: 1, a: 0.4, d: 0.6 }], 1.0), 0.35, 0.09]), g: -21, n: 1, pitch: 0, lim: 1, gap: 1, bus: 'ui' },
  heal: { r: (r) => cat(1.0, [ice(r, 1318.5, 0.9, 0.4), 0.5], [ice(r, 1975.5, 0.8, 0.35), 0.35, 0.08]), g: -17, n: 1, pitch: 0, lim: 1, gap: 0.2 },

  // The Counterweight (B6): a porter chained to the pit's weight. Iron, chain, steam, load.
  // Telegraphs are "shaped" sounds: the engine plays steady material under a gain ramp that lasts
  // exactly the sim's telegraph (dur passed with the event), so the build ends on the attack.
  cw_wake: { r: (r) => cat(3.4, [plate(r, 55, 3.0, 3.4, { hard: 0.3, ratios: [1, 2.32, 2.9, 4.25], damp: 0.75 }), 1], [chainRun(r, 1.4, -1), 0.4], [steam(r, 2.0, 2200, 0.7, 0.02), 0.5, 0.6]), g: -7, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  cw_tele: { r: (r, k) => cwTele(r, k), g: -9, n: 3, pitch: 0, lim: 1, gap: 0.05, shaped: true },
  cw_sweep: { r: (r) => cat(1.3, [sweep(r, 120, 700, 1.2, 0.8, [[0, 0], [0.45, 1], [1, 0]], 'pink'), 1], [chainRun(r, 1.0, 1), 0.3], [thump(60, 40, 0.3, 1.0, 0.2), 0.5]), g: -8, n: 2, pitch: 0.3, lim: 1, gap: 0.2 },
  cw_rivet: { r: (r) => cat(0.6, [plate(r, 1250 + r() * 100, 0.3, 0.6, { hard: 1, ratios: [1, 2.6, 4.9] }), 0.8], [thump(240, 80, 0.04, 0.3), 0.9], [steam(r, 0.3, 4000, 0.06, 0.002), 0.5]), g: -11, n: 3, pitch: 0.6, lim: 3, gap: 0.05, fam: 'shot' },
  cw_lock: { r: (r) => cat(1.0, [plate(r, 260, 0.5, 1.0, { hard: 0.7, ratios: [1, 1.5, 2.7, 4.1] }), 0.9], [thump(110, 60, 0.06, 0.3), 0.8], [chirp('saw', 2200, 1900, 0.45, 0.2), 0.08]), g: -9, n: 1, pitch: 0, lim: 1, gap: 0.1 },
  cw_fall: { r: (r) => cat(0.5, [sweep(r, 1800, 300, 0.45, 2, [[0, 0], [0.7, 1], [1, 0.6]]), 1]), g: -12, n: 1, pitch: 0, lim: 1, gap: 0.1 },
  cw_crush: { r: (r) => cat(3.2, [explosion(r, 1.6, 1.3), 1], [plate(r, 46, 2.6, 3.2, { hard: 0.2, damp: 0.7 }), 0.6], [fallAway(r, 2.8), 0.4, 0.3]), g: -6, n: 2, pitch: 0.3, lim: 1, gap: 0.2, fam: 'boom' },
  cw_rise: { r: (r) => machineRun(r, 0.8, 55, 'lift'), g: -13, n: 1, pitch: 0, lim: 1, gap: 0.2 },
  cw_hurt: { r: (r) => cat(1.0, [steam(r, 0.5, 2000, 0.15, 0.003), 0.8], [thump(140, 60, 0.08, 0.4), 0.8], [plate(r, 190, 0.4, 0.8, { hard: 0.5 }), 0.5, 0.22]), g: -10, n: 3, pitch: 0.6, lim: 2, gap: 0.06 },
  cw_clang: { r: (r) => cat(0.8, [plate(r, 210 + r() * 30, 0.6, 0.8, { hard: 0.4, ratios: [1, 2.32, 4.25], damp: 0.5 }), 0.9], [thump(100, 70, 0.05, 0.2), 0.5]), g: -14, n: 3, pitch: 0.5, lim: 2, gap: 0.1 },
  cw_phase: { r: (r) => cat(3.0, [steam(r, 2.4, 1600, 0.9, 0.01), 0.8], [plate(r, 73.4, 2.6, 3.0, { hard: 0.3 }), 0.8], [D.mulIn(D.additive(1, [{ r: 1, a: 0.4 }, { r: 1.5, a: 0.3 }, { r: 2, a: 0.2 }], 2.0, { fm: t => 110 * Math.pow(1.5, t / 2) }), env(2.0, [[0, 0], [0.5, 1], [1, 0]])), 0.4]), g: -7, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  boss_burst: { r: (r) => explosion(r, 0.9, 0.55), g: -12, n: 4, pitch: 1.5, lim: 3, gap: 0.08, fam: 'boom' },
  cw_die: { r: (r) => cat(5.0, [explosion(r, 2.2, 1.6), 1], [plate(r, 36.7, 4.4, 5.0, { hard: 0.2, damp: 0.8 }), 0.7], [fallAway(r, 4.0), 0.5, 0.5], [chainRun(r, 2.0, -1), 0.3, 0.2]), g: -6, n: 1, pitch: 0, lim: 1, gap: 1 },

  // The Registrar (C8): the archive's clerk grown into its binding. Choir, beams, stamps, pages.
  reg_wake: { r: (r) => cat(4.0, [regChord(r, [50, 57, 62, 65], 3.6, 'm', 'a'), 1], [crackle(r, 1600, 3.0, 2800, 0.7, env(3.0, [[0, 0], [0.4, 1], [1, 0]])), 0.4]), g: -8, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  reg_tele: { r: (r, k) => regTele(r, k), g: -10, n: 4, pitch: 0, lim: 1, gap: 0.05, shaped: true },
  reg_curtain: { r: (r) => cat(1.2, [beam(r, 1.1, 1), 1], [burst(r, 'hp', 2500, 0.7, 0.03, 0.1), 0.6]), g: -9, n: 2, pitch: 0.3, lim: 2, gap: 0.08 },
  reg_scan: { r: (r) => cat(1.6, [beam(r, 1.5, 0.6), 1], [sweep(r, 3000, 900, 1.4, 3), 0.4]), g: -10, n: 2, pitch: 0.3, lim: 1, gap: 0.1 },
  reg_face: { r: (r) => cat(1.0, [D.mulIn(voice(r, 'o', 'u', 165 + r() * 20, 0.9, { f1: 130 }), env(0.9, [[0, 0], [0.1, 1], [1, 0]])), 0.9], [D.mulIn(D.hp(D.white(r, 0.6), 4000), D.perc(0.6, 0.02, 0.15)), 0.3]), g: -13, n: 3, pitch: 1, lim: 3, gap: 0.1, fam: 'shot' },
  reg_tier: { r: (r) => cat(1.8, [thump(85, 32, 0.25, 1.0, 0.06), 1], [crackle(r, 5000, 1.0, 2600, 0.6, env(1.0, [[0, 1], [0.15, 0.5], [1, 0]])), 0.6], [plate(r, 98, 1.4, 1.8, { hard: 0.3, damp: 0.6 }), 0.4]), g: -7, n: 2, pitch: 0.4, lim: 2, gap: 0.1, fam: 'boom' },
  reg_open: { r: (r) => cat(2.0, [D.mulIn(D.bp(D.white(r, 0.6), t => 400 + t * 3000, 1.5), env(0.6, [[0, 0], [0.2, 1], [1, 0]])), 0.6], [thump(70, 45, 0.18, 0.6), 0.9, 0.25], [thump(70, 45, 0.14, 0.5), 0.6, 0.7], [regChord(r, [62, 63], 1.8, 'a', 'o'), 0.35, 0.1]), g: -9, n: 1, pitch: 0, lim: 1, gap: 0.2 },
  reg_hurt: { r: (r) => cat(0.8, [D.mulIn(voice(r, 'a', 'e', 233, 0.6, { f1: 330, jitter: 0.04 }), D.perc(0.6, 0.004, 0.2)), 0.8], [burst(r, 'bp', 1500, 1, 0.03, 0.12), 0.5], [crackle(r, 4000, 0.3, 3000, 1, D.perc(0.3, 0.002, 0.08)), 0.4]), g: -10, n: 3, pitch: 0.7, lim: 2, gap: 0.06 },
  reg_clang: { r: (r) => cat(0.6, [thump(160, 90, 0.06, 0.3), 0.8], [crackle(r, 3000, 0.3, 1800, 1, D.perc(0.3, 0.002, 0.06)), 0.6], [plate(r, 520, 0.2, 0.4, { hard: 0.3 }), 0.3]), g: -14, n: 3, pitch: 0.5, lim: 2, gap: 0.1 },
  reg_phase: { r: (r) => cat(3.4, [regChord(r, [51, 58, 63, 66, 70], 3.0, 'o', 'a'), 1], [D.mulIn(D.bp(D.white(r, 0.9), t => 300 + t * 4000, 1), env(0.9, [[0, 0], [0.3, 1], [1, 0]])), 0.5]), g: -7, n: 1, pitch: 0, lim: 1, gap: 0.5 },
  reg_die: { r: (r) => cat(6.0, [regChord(r, [38, 50, 57, 62], 5.4, 'a', 'u', 0.5), 1], [explosion(r, 2.0, 1.2), 0.6], [crackle(r, 1200, 5.0, 2200, 0.7, env(5.0, [[0, 1], [1, 0]])), 0.4]), g: -6, n: 1, pitch: 0, lim: 1, gap: 1 },
};

// Counterweight telegraph material, by attack: 0 sweep (the weight hauled back: chain groan),
// 1 rivets (a magazine racked: ratchet), 2 crush (the weight hoisted: winch whine, chain rattle).
function cwTele(r, k) {
  const sec = 1.3;
  if (k === 0) return cat(sec, [creak(r, sec, 70), 0.8], [D.mulIn(D.bp(D.pink(r, sec), t => 150 + t * 500, 1.5), env(sec, [[0, 0.3], [1, 1]], 1)), 0.6], [thump(65, 50, 0.3, 0.6), 0.6]);
  if (k === 1) {
    const o = D.buf(sec);
    for (let t = 0.02, i = 0; t < sec - 0.05; t += 0.085, i++) D.addIn(o, plate(r, 700 + (i % 3) * 140, 0.05, 0.12, { hard: 0.9 }), Math.round(t * SR), 0.6 + (i % 3) * 0.15);
    return cat(sec, [o, 0.8], [steam(r, sec, 3000, 0.9, 0.2), 0.25], [thump(150, 90, 0.04, 0.2), 0.6]);
  }
  const whine = D.mulIn(D.additive(1, [{ r: 1, a: 0.4 }, { r: 2, a: 0.25 }, { r: 3, a: 0.12 }], sec, { fm: t => 90 * Math.pow(2.2, t / sec) }), env(sec, [[0, 0.4], [1, 1]], 1));
  return cat(sec, [whine, 0.6], [chainRun(r, sec, 1), 0.4], [thump(55, 40, 0.3, 0.6), 0.6]);
}

// Registrar telegraph material: 0 curtain (sibilance gathering into a vowel cluster), 1 scan (a
// registry clock speeding up), 2 faces (whispered vowels), 3 tier (low choir and a raised stamp).
function regTele(r, k) {
  const sec = 1.3;
  if (k === 0) {
    const s = D.mulIn(D.hp(D.white(r, sec), 4500), env(sec, [[0, 1], [1, 0.3]], 1));
    return cat(sec, [s, 0.35], [regChord(r, [62, 63, 69], sec, 'i', 'a', 1), 0.8]);
  }
  if (k === 1) {
    const o = D.buf(sec);
    let t = 0.01, i = 0;
    while (t < sec - 0.04) { D.addIn(o, plate(r, 2400, 0.02, 0.06, { hard: 1 }), Math.round(t * SR), 0.7); t += Math.max(0.035, 0.16 * Math.pow(0.85, i++)); }
    const tone = D.mulIn(D.additive(1, [{ r: 1, a: 0.3 }, { r: 2, a: 0.1 }], sec, { fm: t => 880 * Math.pow(1.5, t / sec) }), env(sec, [[0, 0], [1, 1]], 1));
    return cat(sec, [o, 0.8], [tone, 0.25]);
  }
  if (k === 2) {
    const w = D.buf(sec);
    for (let j = 0; j < 4; j++) D.addIn(w, D.mulIn(voice(r, ['e', 'o', 'i', 'a'][j], 'u', 130 + j * 37, 0.6, { jitter: 0.2 }), env(0.6, [[0, 0], [0.5, 1], [1, 0]])), Math.round((0.05 + j * 0.24) * SR), 0.6);
    return cat(sec, [w, 0.7], [D.hp(D.white(r, sec), 5000), 0.1]);
  }
  return cat(sec, [regChord(r, [38, 45, 50], sec, 'o', 'u', 1), 0.9], [creak(r, sec, 50), 0.5]);
}

// A held vowel chord (the Registrar's voice): one formant voice per pitch, slightly detuned.
function regChord(r, notes, sec, vA, vB, swell = 0.3) {
  const o = D.buf(sec);
  for (const m of notes) D.addIn(o, voice(r, vA, vB, D.mtof(m) * (1 + (r() - 0.5) * 0.006), sec, { vibD: 0.008, vib: 4.5 + r() }), 0, 1 / notes.length);
  return D.mulIn(o, env(sec, [[0, 0], [swell, 1], [0.85, 0.8], [1, 0]]));
}

// A ruled beam: bright sizzle with a pitched core (the curtain and scan beams).
function beam(r, sec, bright) {
  const core = D.additive(1, [{ r: 1, a: 0.4 }, { r: 2, a: 0.25 }, { r: 3, a: 0.15 }, { r: 4.01, a: 0.1 }], sec, { fm: t => 293.66 * (1 + 0.004 * Math.sin(TAU * 31 * t)) });
  const fizz = D.hp(crackle(r, 9000, sec, 6000, 0.5), 3000);
  return D.mulIn(cat(sec, [core, 0.5], [fizz, 0.5 * bright], [D.bp(D.white(r, sec), 3200, 2), 0.3]), env(sec, [[0, 0], [0.03, 1], [0.7, 0.8], [1, 0]]));
}

// --- composite recipes ----------------------------------------------------------------------------
function slideLoop(r) {
  // 1.2 s of scraping friction, rendered seamless (the engine loops it while the player slides).
  const sec = 1.2, xf = 0.2, total = sec + xf;
  const n = D.white(r, total);
  const lfo = t => 2600 + 900 * Math.sin(TAU * t * 3.3) + 400 * Math.sin(TAU * t * 7.1);
  const a = D.biquad(n, 'bp', lfo, 1.4);
  const grit = crackle(r, 2200, total, 3800, 1);
  D.addIn(a, grit, 0, 0.6);
  return D.loopify(a, sec, xf);
}

function explosion(r, sec, size) {
  const sub = thump(70 + 20 * (1 - size), 28, 0.25 * size + 0.08, sec, 0.08);
  const roar = D.mulIn(D.biquad(D.brown(r, sec), 'lp', t => 2200 * Math.exp(-t * 3 / size) + 150, 0.8), D.perc(sec, 0.002, 0.35 * size));
  const crack = burst(r, 'hp', 1500, 0.6, 0.02, 0.1);
  const debris = crackle(r, 1500, sec, 2200, 0.8, env(sec, [[0, 0], [0.1, 1], [1, 0]]));
  return D.saturateIn(cat(sec, [sub, 1], [roar, 1.4], [crack, 0.5], [debris, 0.5 * size]), 1.6);
}

function sniperShot(r) {
  const sec = 2.2;
  const crack = D.saturateIn(burst(r, 'hp', 1200, 0.6, 0.025, 0.12), 2);
  const body = thump(180, 50, 0.08, 0.6);
  const ring = plate(r, 1240, 1.4, sec, { hard: 1, ratios: [1, 2.74, 5.2, 8.9], damp: 0.6 });
  const tail = room(D.mulIn(D.lp(D.pink(r, 0.6), 1500), D.perc(0.6, 0.003, 0.2)), 0.19, 0.45, 1800, 1.4);
  return cat(sec, [crack, 1], [body, 0.8], [ring, 0.2], [tail, 0.4, 0.02]);
}

function deathSound(r) {
  // A blow, the body folding (a descending iron moan), then debris given time to settle.
  const sec = 3.4;
  const blow = D.saturateIn(thump(150, 38, 0.2, 0.9, 0.05), 2.5);
  const moan = D.mulIn(D.additive(1, [{ r: 1, a: 0.5 }, { r: 2.02, a: 0.3 }, { r: 3.1, a: 0.15 }], 2.6, { fm: t => 220 * Math.pow(0.35, t / 2.6) }), env(2.6, [[0, 0], [0.05, 1], [1, 0]]));
  const debris = fallAway(r, 2.8);
  const bell = plate(r, 98, 2.6, 3.0, { hard: 0.2, damp: 0.7 });
  return cat(sec, [blow, 1], [moan, 0.35, 0.05], [debris, 0.45, 0.2], [bell, 0.35, 0.05]);
}

function respawnSound(r) {
  // Reassembly: reversed grit swelling into a rising ice chord.
  const sec = 2.0;
  const grit = D.reverse(crackle(r, 2400, 0.9, 2400, 0.8, env(0.9, [[0, 1], [1, 0]])));
  const a = ice(r, 587.33, 1.4, 0.6), b = ice(r, 880, 1.2, 0.5), c = ice(r, 1174.7, 1.0, 0.45);
  return cat(sec, [grit, 0.6], [a, 0.5, 0.8], [b, 0.4, 0.92], [c, 0.35, 1.04]);
}

function foeHurt(r, f, kind) {
  const sec = 0.45;
  const hit = thump(f * 0.6, f * 0.25, 0.04, 0.3);
  const crack = burst(r, 'bp', f * 3, 1, 0.025, 0.1);
  const mat = kind === 'wet' ? D.mulIn(D.bp(D.white(r, 0.2), t => 900 - t * 2500, 2), D.perc(0.2, 0.003, 0.05))
    : kind === 'glass' ? plate(r, f * 1.8, 0.2, 0.3, { hard: 1 })
      : kind === 'iron' ? plate(r, f, 0.25, 0.4, { hard: 0.5, damp: 0.5 })
        : plate(r, f * 1.2, 0.15, 0.3, { hard: 0.6 });
  return cat(sec, [hit, 0.8], [crack, 0.6], [mat, 0.6]);
}

function eyeTele(r) {
  // Exactly the sentry's 0.5 s telegraph: the lens focuses (rising whine), then an iris click.
  const sec = 0.6;
  const whine = D.mulIn(D.osc('tri', t => 300 * Math.pow(5, Math.min(1, t / 0.48)), sec), env(sec, [[0, 0], [0.2, 0.5], [0.8, 1], [0.84, 0], [1, 0]]));
  const wet = D.mulIn(D.bp(D.white(r, sec), t => 600 + t * 4000, 3), env(sec, [[0, 0], [0.7, 0.6], [0.82, 0], [1, 0]]));
  const click = plate(r, 3200, 0.03, 0.1, { hard: 1 });
  return cat(sec, [whine, 0.35], [wet, 0.5], [click, 0.5, 0.48]);
}

function pistonWind(r) {
  // Charger wind-up: pressure building in the cylinder, a ratchet counting, the valve about to go.
  const sec = 0.7;
  const press = D.mulIn(D.bp(D.pink(r, sec), t => 300 + t * 2200, 2.5), env(sec, [[0, 0], [0.9, 1], [1, 0]], 1));
  const ratchet = D.buf(sec);
  for (let k = 0; k < 7; k++) D.addIn(ratchet, plate(r, 900 + k * 90, 0.03, 0.08, { hard: 0.9 }), Math.round((0.04 + k * 0.085) * SR), 0.5 + k * 0.07);
  return cat(sec, [press, 0.8], [ratchet, 0.6]);
}

function trackerHum(r) {
  const sec = 1.2;
  const fan = D.additive(1, [{ r: 1, a: 0.4 }, { r: 2, a: 0.2 }, { r: 3.01, a: 0.12 }], sec, { fm: t => 310 + 6 * Math.sin(TAU * 4.3 * t) });
  const beat = D.additive(318, [{ r: 1, a: 0.3 }], sec);
  const air = D.bp(D.white(r, sec), 2500, 1);
  return D.mulIn(cat(sec, [fan, 0.6], [beat, 0.4], [air, 0.2]), env(sec, [[0, 0], [0.3, 1], [0.7, 1], [1, 0]]));
}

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

function chainRun(r, sec, dir) {
  // Links running over a lip: dense clicks whose rate rises (fire) or falls (reel).
  const o = D.buf(sec);
  let t = 0, k = 0;
  while (t < sec - 0.02) {
    D.addIn(o, plate(r, 2200 + r() * 1500, 0.02, 0.05, { hard: 1 }), Math.round(t * SR), 0.5 + r() * 0.5);
    const p = t / sec, rate = dir > 0 ? 40 + 60 * p : 90 - 60 * p;
    t += 1 / rate * (0.7 + r() * 0.6);
    k++;
  }
  const whir = sweep(r, dir > 0 ? 800 : 2400, dir > 0 ? 2600 : 700, sec, 1.4);
  return cat(sec, [o, 0.7], [whir, 0.4]);
}

function machineRun(r, sec, f, kind) {
  // A mechanism under load: motor, teeth, the final seat. Vertebrae-style exhaust then knock.
  const motor = D.mulIn(D.additive(1, [{ r: 1, a: 0.4 }, { r: 2, a: 0.3 }, { r: 3, a: 0.15 }, { r: 5, a: 0.05 }], sec, { fm: t => f * (0.7 + 0.3 * Math.min(1, t / 0.4)) }), env(sec, [[0, 0], [0.1, 1], [0.85, 1], [1, 0]]));
  const teeth = D.buf(sec);
  const rate = kind === 'ladder' ? 9 : kind === 'shutter' ? 14 : kind === 'gate' ? 6 : 4;
  for (let t = 0.1; t < sec * 0.88; t += 1 / rate) D.addIn(teeth, plate(r, (kind === 'ladder' ? 700 : 420) + r() * 60, 0.05, 0.12, { hard: 0.7 }), Math.round(t * SR), 0.6);
  const air = D.mulIn(D.bp(D.pink(r, sec), 500, 0.6), env(sec, [[0, 0], [0.2, 1], [1, 0]]));
  const seat = cat(0.8, [thump(90, 40, 0.12, 0.6), 1], [plate(r, 150, 0.5, 0.8, { hard: 0.4 }), 0.5]);
  const exhaust = steam(r, 0.7, 2500, 0.2, 0.004);
  return cat(sec + 0.9, [motor, 0.4], [teeth, 0.45], [air, 0.3], [exhaust, 0.4, sec * 0.86], [seat, 0.8, sec * 0.9]);
}

function fallAway(r, sec) {
  // Debris that keeps falling: a cluster, then thinning ticks that get quieter and darker (the
  // Intake rule: give falling sounds time to vanish).
  const o = D.buf(sec);
  let t = 0;
  while (t < sec * 0.95) {
    const p = t / sec, f = 2400 * (1 - p * 0.7);
    D.addIn(o, plate(r, f * (0.8 + r() * 0.4), 0.03 + p * 0.05, 0.1, { hard: 1 - p }), Math.round(t * SR), (1 - p) * (1 - p) * (0.5 + r() * 0.5));
    t += 0.012 + p * p * 0.25 * (0.5 + r());
  }
  return D.addIn(o, D.mulIn(D.lp(D.brown(r, sec), 600), env(sec, [[0, 1], [0.3, 0.3], [1, 0]])), 0, 0.5);
}

function pickupSound(r, kind) {
  // Gold: a struck bell figure from the motif (D-Bb-A); modules add a low warm fifth.
  const sec = 1.8;
  const notes = kind ? [[62, 0], [70, 0.11], [69, 0.22], [74, 0.38]] : [[74, 0], [82, 0.1], [81, 0.2]];
  const o = D.buf(sec);
  for (const [m, at] of notes) D.addIn(o, D.additive(D.mtof(m), [{ r: 1, a: 0.5, d: 0.9 }, { r: 2.76, a: 0.25, d: 0.4 }, { r: 5.4, a: 0.12, d: 0.2 }, { r: 2, a: 0.1, d: 0.6 }], sec - at), Math.round(at * SR), 0.55);
  if (kind) D.addIn(o, D.mulIn(D.additive(D.mtof(50), [{ r: 1, a: 0.5 }, { r: 1.5, a: 0.3 }, { r: 2, a: 0.15 }], sec), env(sec, [[0, 0], [0.15, 1], [1, 0]])), 0, 0.4);
  return o;
}

function restSound(r) {
  // A rest: bellows exhale then a warm low chord (D major, the Picardy answer).
  const sec = 3.2;
  const exhale = D.mulIn(D.bp(D.pink(r, 1.4), t => 900 - t * 400, 0.7), env(1.4, [[0, 0], [0.3, 1], [1, 0]]));
  const chord = D.buf(sec);
  for (const [m, at] of [[50, 0.5], [57, 0.6], [66, 0.72], [74, 0.85]]) {
    D.addIn(chord, D.mulIn(D.additive(D.mtof(m), [{ r: 1, a: 0.5 }, { r: 2, a: 0.2 }, { r: 3, a: 0.1 }, { r: 4, a: 0.04 }], sec - at), env(sec - at, [[0, 0], [0.1, 1], [1, 0]])), Math.round(at * SR), 0.35);
  }
  return cat(sec, [exhale, 0.6], [chord, 0.8]);
}

function secretSound(r) {
  // A hidden way: dust settling, then a hollow tone that opens to the motif's sixth.
  const sec = 2.4;
  const dust = fallAway(r, 1.4);
  const tone = D.buf(sec);
  for (const [m, at] of [[62, 0.4], [70, 0.62]]) D.addIn(tone, D.additive(D.mtof(m), [{ r: 1, a: 0.5, d: 1.4 }, { r: 2.76, a: 0.2, d: 0.6 }], sec - at), Math.round(at * SR), 0.5);
  return cat(sec, [dust, 0.5], [tone, 0.7]);
}

function travelSound(r) {
  // Doorway travel between districts (lift, hatch, passage): air pressure and a long rumble.
  const sec = 2.4;
  const wind = sweep(r, 120, 900, sec, 0.6, [[0, 0], [0.5, 1], [1, 0]], 'pink');
  const rumble = D.mulIn(D.lp(D.brown(r, sec), 140), env(sec, [[0, 0], [0.4, 1], [1, 0]]));
  return cat(sec, [wind, 0.6], [rumble, 1]);
}

function blip(r, k) {
  // Dialogue blips: a voice-like formant tick. Variant k picks the vowel and a pitch offset; the
  // speaker's pitch comes from playback rate (engine), so each NPC has its own register.
  const vowels = ['a', 'o', 'e', 'u', 'i', 'a', 'o', 'e'];
  const sec = 0.09;
  const x = voice(r, vowels[k % 8], null, 180 + (k % 3) * 12, sec, { vibD: 0 });
  return D.mulIn(x, D.perc(sec, 0.004, 0.03));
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
export const BLOCKS = { thump, burst, sweep, crackle, plate, chirp, ice, voice, steam, creak, chainRun, fallAway, explosion, room, cat, env };
