// The Unending Works audio: room ambience. Every room has a bed (a seamless stereo loop built from
// layers) and spot layers (one-shots scheduled by an audio-only seeded generator, panned across the
// room). District anchors (MV-04 brief and art bible):
//   Intake / Discard        abandonment, discarded bodies, impossible distance. Cold air through a
//                           missing wall, a gulf with no floor; falling things given time to vanish.
//   Vertebrae / Bellows     labour, pressure, heat, compulsory rhythm. The beds carry machine cycles
//                           baked in at a fixed period; exhaust on a release, then a smaller knock.
//   Registry / Living Asm.  the facility becoming an organism. Friction and sibilance whose
//                           vowel amount (`vox`) rises room by room from C1 to C8 until it breathes.
import * as D from './dsp.js';
import { makeRng, hash32 } from './rng.js';
import { BLOCKS as B } from './sfx.js';
import { CUSTOM, customRoomIds, likeOf } from '../custom/custom.js';
import { resolveAmbience } from '../world/room-sound.js';

const { SR } = D;
const TAU = Math.PI * 2;
export const BED_SEC = 16;
const XF = 2;

// --- bed layers --------------------------------------------------------------------------------------
// Each renders a stereo { L, R } of `sec` seconds. Periodic parts use periods that divide the loop.
const LAYERS = {
  // Moving air: pink noise in a band whose centre drifts (independent per side: width).
  air(r, sec, { lo = 200, hi = 1200, drift = 0.08, q = 0.7 }) {
    const out = {};
    for (const ch of ['L', 'R']) {
      const ph = r() * TAU, c = Math.sqrt(lo * hi);
      out[ch] = D.biquad(D.pink(r, sec), 'bp', t => c * Math.pow(hi / lo, 0.35 * Math.sin(TAU * drift * t + ph) + 0.15 * Math.sin(TAU * drift * 2.7 * t)), q);
    }
    return out;
  },
  // Sub rumble: brown noise, low-passed.
  rumble(r, sec, { f = 90 }) {
    return { L: D.lp(D.brown(r, sec), f, 0.6), R: D.lp(D.brown(r, sec), f, 0.6) };
  },
  // A resonant howl in a shaft: noise through narrow, slowly gliding resonances.
  howl(r, sec, { f = 300, q = 9, glide = 0.05 }) {
    const out = {};
    for (const ch of ['L', 'R']) {
      const ph = r() * TAU;
      const a = D.biquad(D.white(r, sec), 'bp', t => f * (1 + 0.18 * Math.sin(TAU * glide * t + ph)), q);
      const b = D.biquad(D.white(r, sec), 'bp', t => f * 1.51 * (1 + 0.12 * Math.sin(TAU * glide * 1.3 * t + ph)), q * 1.2);
      out[ch] = D.addIn(a, b, 0, 0.5);
    }
    return out;
  },
  // Electrical / machine hum: harmonics with slow beating between the sides.
  hum(r, sec, { f = 50, parts = [1, 0.5, 0.25, 0.12], beat = 0.07 }) {
    const p = parts.map((a, i) => ({ r: i + 1, a }));
    return { L: D.additive(f, p, sec), R: D.additive(f * (1 + beat / f), p, sec) };
  },
  // A long drone tone (a far pylon singing, a lift cable), with slow swells.
  drone(r, sec, { f = 110, parts = [1, 0.4, 0.2], swell = 0.0625 }) {
    const p = parts.map((a, i) => ({ r: (i + 1) * (1 + i * 0.002), a }));
    const sw = D.envelope([[0, 1]], sec);
    for (let i = 0; i < sw.length; i++) sw[i] = 0.65 + 0.35 * Math.sin(TAU * swell * i / SR);
    const L = D.mulIn(D.additive(f, p, sec), sw), R = D.mulIn(D.additive(f * 1.002, p, sec), sw);
    return { L, R };
  },
  // A machine cycle at a fixed period (must divide BED_SEC): one event recipe repeated, with a
  // smaller follow-up (the Vertebrae rule: exhaust on the release, then a smaller knock).
  cycle(r, sec, { period = 2, kind = 'piston', pan = 0, follow = 0.35 }) {
    const L = D.buf(sec), R = D.buf(sec);
    const g = (Math.cos((pan + 1) * Math.PI / 4)), h = Math.sin((pan + 1) * Math.PI / 4);
    for (let t = 0, k = 0; t < BED_SEC - 1e-6; t += period, k++) {
      const ev = cycleEvent(r, kind, k);
      D.addIn(L, ev, Math.round(t * SR), g); D.addIn(R, ev, Math.round(t * SR), h);
      if (follow) { const kn = cycleFollow(r, kind); const at = Math.round((t + period * follow) * SR); D.addIn(L, kn, at, g * 0.6); D.addIn(R, kn, at, h * 0.6); }
    }
    return { L, R }; // rendered past BED_SEC; wrapPeriodic folds the overhang onto the start

  },
  // Breathing: noise through a vowel filter, swelling at a period. vox 0..1: friction -> vowel.
  breath(r, sec, { period = 4, vox = 0.5, vowel = 'o', f = 0 }) {
    const out = {};
    for (const ch of ['L', 'R']) {
      const n = D.pink(r, sec);
      const sib = D.bp(D.pink(r, sec), 1150, 0.75);
      const v = D.formant(f ? D.addIn(D.gainIn(n, 0.6), B.voice(r, vowel, null, f, sec, { vibD: 0.004 }), 0, 0.15) : n, vowel);
      const o = D.buf(sec);
      const ph = ch === 'L' ? 0 : 0.08;
      for (let i = 0; i < o.length; i++) {
        const t = i / SR, s = Math.pow(0.5 - 0.5 * Math.cos(TAU * (t / period + ph)), 1.6);
        o[i] = (v[i] * vox * 1.6 + sib[i] * (1 - vox) * 0.25) * (0.15 + 0.85 * s);
      }
      out[ch] = o;
    }
    return out;
  },
  // Flowing liquid / slurry: lowpassed noise with fast amplitude grain.
  flow(r, sec, { f = 700, grain = 0.5 }) {
    const out = {};
    for (const ch of ['L', 'R']) {
      const base = D.biquad(D.white(r, sec), 'lp', f, 0.7);
      const bub = D.biquad(D.white(r, sec), 'bp', t => f * 1.8 * (1 + 0.3 * Math.sin(TAU * 0.37 * t)), 4);
      const am = D.onepole(D.white(r, sec), 12);
      for (let i = 0; i < base.length; i++) base[i] = base[i] * (1 + am[i] * grain * 4) + bub[i] * 0.3;
      out[ch] = base;
    }
    return out;
  },
};

function cycleEvent(r, kind, k) {
  switch (kind) {
    case 'piston': return B.cat(0.6, [B.thump(70, 38, 0.12, 0.5), 1], [B.steam(r, 0.5, 2200, 0.12, 0.005), 0.5]);
    case 'hammer': return B.cat(1.0, [B.plate(r, 150 + (k % 3) * 9, 0.6, 1.0, { hard: 0.6, damp: 0.5 }), 0.8], [B.thump(90, 50, 0.08, 0.4), 0.7]);
    case 'gear': return B.cat(0.2, [B.plate(r, 820 + r() * 40, 0.05, 0.15, { hard: 0.9 }), 0.7]);
    case 'bellows': return B.cat(1.6, [D.mulIn(D.bp(D.pink(r, 1.5), 500, 0.7), B.env(1.5, [[0, 0], [0.45, 1], [1, 0]])), 1]);
    case 'stamp': return B.cat(0.5, [B.thump(110, 60, 0.05, 0.3), 0.9], [B.crackle(r, 4000, 0.15, 2600, 0.8, D.perc(0.15, 0.002, 0.04)), 0.5]);
    case 'clock': return B.catchPin(r, 392 + (k % 2) * 69, 0.064);
    case 'heart': return B.cat(0.7, [B.thump(55, 38, 0.09, 0.35), 1], [B.thump(52, 36, 0.07, 0.3), 0.7, 0.24]);
    case 'roller': return B.cat(0.4, [B.plate(r, 300 + r() * 40, 0.08, 0.3, { hard: 0.4 }), 0.6], [B.thump(90, 60, 0.03, 0.2), 0.5]);
    case 'pendulum': return B.cat(2.0, [B.sweep(r, 120, 500, 1.6, 0.8, [[0, 0], [0.5, 1], [1, 0]], 'pink'), 0.8], [B.creak(r, 1.0, 60), 0.4, 0.4]);
    default: return D.buf(0.1);
  }
}
function cycleFollow(r, kind) {
  if (kind === 'piston' || kind === 'hammer' || kind === 'stamp') return B.cat(0.3, [B.plate(r, 420, 0.08, 0.25, { hard: 0.5 }), 0.6], [B.thump(130, 90, 0.02, 0.15), 0.4]);
  if (kind === 'bellows') return B.cat(0.3, [B.thump(80, 60, 0.04, 0.2), 0.5]);
  if (kind === 'heart') return D.buf(0.05);
  return B.cat(0.15, [B.plate(r, 1200, 0.03, 0.1, { hard: 0.9 }), 0.3]);
}

// --- spots (one-shots placed in the room) ------------------------------------------------------------
// dist 0..1: how far (more darkening and echo).
const SPOTS = {
  fall: r => B.fallAway(r, 3.2),
  far_fall: r => D.lp(B.fallAway(r, 4.0), 1200),
  settle: r => B.cat(1.6, [B.plate(r, 160 + r() * 80, 1.2, 1.6, { hard: 0.2, damp: 0.6 }), 0.7], [B.creak(r, 0.8, 70), 0.4]),
  creak: r => B.creak(r, 1.2 + r() * 0.8, 60 + r() * 80),
  drip: r => B.cat(0.34, [B.air(r, 530, 940, 0.09, 0.12, 5)], [B.band(r, 360, 0.28, 3), 0.54, 0.025]),
  pan_clink: r => B.cat(1.4, [B.plate(r, 610 + r() * 120, 1.0, 1.4, { hard: 0.8, ratios: [1, 2.32, 4.25] }), 0.7], [B.plate(r, 610 * 1.19, 0.7, 1.0, { hard: 0.8 }), 0.3, 0.2]),
  sorter: r => D.mulIn(B.voice(r, ['a', 'o', 'e'][Math.floor(r() * 3)], ['u', 'o'][Math.floor(r() * 2)], 110 + r() * 40, 1.6, { jitter: 0.08, vibD: 0.02 }), B.env(1.6, [[0, 0], [0.3, 1], [1, 0]])),
  gust: r => B.sweep(r, 200, 900 + r() * 600, 3.0, 0.6, [[0, 0], [0.4, 1], [1, 0]], 'pink'),
  pylon: r => B.cat(2.9, [B.air(r, 165, 246, 2.85, 0.44, 7)], [B.air(r, 412, 280, 2.47, 0.61, 5), 0.44, 0.19]),
  rail_tick: r => B.cat(0.56, [B.catchPin(r, 475)], [B.catchPin(r, 388), 0.61, 0.25 + r() * 0.1]),
  pour: r => B.cat(3.0, [D.mulIn(B.crackle(r, 6000, 2.6, 1800, 0.6), B.env(2.6, [[0, 0], [0.15, 1], [0.7, 0.7], [1, 0]])), 1], [D.mulIn(D.lp(D.brown(r, 2.6), 300), B.env(2.6, [[0, 0], [0.2, 1], [1, 0]])), 0.6]),
  chain: r => B.chainRun(r, 0.8 + r() * 0.6, -1),
  knock_wall: r => { const o = D.buf(1.6); for (let k = 0, n = 2 + Math.floor(r() * 3); k < n; k++) D.addIn(o, B.cat(0.3, [B.thump(110, 70, 0.03, 0.2), 1], [B.plate(r, 300, 0.06, 0.2, { hard: 0.3 }), 0.4]), Math.round((k * 0.28 + r() * 0.05) * SR), 0.9 - k * 0.15); return o; },
  lamp: r => B.cat(0.42, [B.band(r, 560, 0.33, 1.3)], [B.catchPin(r, 703), 0.54, 0.09]),
  steam_vent: r => B.steam(r, 1.6 + r(), 2600, 0.8, 0.02),
  hammer_far: r => B.room(B.cat(0.8, [B.plate(r, 300 + r() * 60, 0.4, 0.8, { hard: 0.7 }), 0.7], [B.thump(80, 50, 0.08, 0.3), 0.6]), 0.18, 0.4, 1500, 1.0),
  ratchet: r => { const o = D.buf(0.9); for (let k = 0; k < 8; k++) D.addIn(o, B.plate(r, 1100 + r() * 100, 0.03, 0.08, { hard: 0.9 }), Math.round(k * 0.09 * SR), 0.6); return o; },
  grind: r => B.cat(1.33, [B.air(r, 320, 850, 1.3, 0.59, 1.6)], [B.chainRun(r, 0.64, -1), 0.29, 0.37]),
  spark: r => B.cat(0.33, [B.band(r, 1540, 0.114)], [B.paper(r, 0.29), 0.63, 0.029]),
  sluice: r => B.cat(2.0, [B.thump(60, 35, 0.2, 0.8), 1], [B.plate(r, 140, 0.9, 1.6, { hard: 0.3 }), 0.4], [B.chainRun(r, 0.7, 1), 0.2, 0.1]),
  groan: r => D.mulIn(D.additive(1, [{ r: 1, a: 0.5 }, { r: 2.05, a: 0.3 }, { r: 3.1, a: 0.12 }], 2.4, { fm: t => 48 * (1 + 0.25 * Math.sin(TAU * 0.3 * t)) }), B.env(2.4, [[0, 0], [0.3, 1], [1, 0]])),
  exhale: r => B.cat(1.6, [B.steam(r, 1.2, 1800, 0.5, 0.01), 0.8], [B.plate(r, 380, 0.1, 0.3, { hard: 0.5 }), 0.4, 1.1]),
  page: r => B.paper(r, 0.43 + r() * 0.23),
  stamp: r => B.cat(0.42, [B.knock(r, 104, 0.22)], [B.paper(r, 0.3), 0.48, 0.017]),
  whisper: r => D.mulIn(D.formant(D.hp(D.white(r, 1.4), 900), ['i', 'e', 'a', 'o'][Math.floor(r() * 4)]), B.env(1.4, [[0, 0], [0.4, 1], [1, 0]])),
  membrane: r => D.mulIn(D.bp(D.white(r, 2.2), t => 300 + 200 * Math.sin(TAU * 0.5 * t), 5), B.env(2.2, [[0, 0], [0.5, 1], [1, 0]])),
  wet: r => B.cat(0.5, [D.mulIn(D.bp(D.white(r, 0.3), t => 600 + t * 1600, 3), D.perc(0.3, 0.01, 0.08)), 0.8]),
  trolley: r => B.cat(4.0, [D.mulIn(D.lp(D.brown(r, 3.8), 260), B.env(3.8, [[0, 0], [0.5, 1], [1, 0]])), 1], [D.mulIn(B.crackle(r, 300, 3.8, 1800, 2), B.env(3.8, [[0, 0], [0.5, 1], [1, 0]])), 0.5]),
  choir_far: r => D.mulIn(B.voice(r, 'o', 'a', 98 + r() * 50, 3.0, { vibD: 0.008 }), B.env(3.0, [[0, 0], [0.5, 1], [1, 0]])),
  inkdrip: r => B.cat(0.29, [B.band(r, 285, 0.19, 3)], [B.air(r, 690, 340, 0.17, 0.2, 4), 0.74, 0.053]),
  scale_arm: r => B.cat(1.6, [B.creak(r, 1.0, 50 + r() * 30), 0.6], [B.plate(r, 520, 0.6, 1.0, { hard: 0.6 }), 0.4, 0.9]),
};

// --- the rooms ----------------------------------------------------------------------------------------
// bed: [layer, dB, params]; spots: [spot, every [min, max] s, dB, dist 0..1, pan [lo, hi]].
const A = 'A', V = 'B', R = 'C';
export const ROOMS = {
  // THE INTAKE
  A1: { d: A, note: 'Wake Cradle: almost nothing. Low air, a far wind, the cradle settling.', bed: [['air', -30, { lo: 120, hi: 500, drift: 0.0625 }], ['rumble', -30, { f: 60 }]], spots: [['settle', [9, 16], -26, 0.6, [-0.6, 0.6]], ['far_fall', [14, 24], -30, 0.9, [-1, 1]], ['drip', [6, 12], -32, 0.4, [-0.8, 0.8]]] },
  A2: { d: A, note: 'Sorting Floor: rollers, weigh pans, a sorter that still tries to tell voices apart.', bed: [['air', -29, { lo: 200, hi: 1100, drift: 0.0625 }], ['cycle', -27, { period: 2, kind: 'roller', pan: -0.3, follow: 0 }], ['rumble', -32, { f: 80 }]], spots: [['pan_clink', [5, 11], -27, 0.5, [-0.9, 0.9]], ['sorter', [10, 18], -30, 0.7, [-0.7, 0.7]], ['far_fall', [12, 20], -31, 0.9, [-1, 1]]] },
  A3: { d: A, note: 'Split Shaft: a vertical gulf. A howl in the shaft; things fall a long way.', bed: [['howl', -30, { f: 240, q: 10, glide: 0.0625 }], ['air', -30, { lo: 300, hi: 1600, drift: 0.125 }], ['rumble', -31, { f: 50 }]], spots: [['fall', [7, 13], -26, 0.7, [-0.5, 0.5]], ['far_fall', [10, 16], -29, 1, [-1, 1]], ['gust', [8, 14], -28, 0.5, [-1, 1]]] },
  A4: { d: A, note: "Keeper's Alcove: enclosed and a little warmer. A lamp, a drip, the gulf muffled outside.", bed: [['hum', -34, { f: 60, parts: [1, 0.3, 0.15], beat: 0.05 }], ['air', -34, { lo: 150, hi: 500, drift: 0.0625 }]], spots: [['drip', [4, 9], -29, 0.2, [-0.5, 0.5]], ['lamp', [6, 12], -31, 0.1, [-0.3, 0.3]], ['settle', [14, 22], -33, 0.8, [-0.8, 0.8]]] },
  A5: { d: A, note: 'Proving Lane: open to the outside. Gusts, a far pylon singing, a rail that ticks as it cools.', bed: [['air', -27, { lo: 250, hi: 1800, drift: 0.125 }], ['drone', -36, { f: 147, parts: [1, 0.5, 0.25], swell: 0.0625 }]], spots: [['gust', [6, 11], -27, 0.4, [-1, 1]], ['pylon', [12, 20], -32, 1, [-1, 1]], ['rail_tick', [5, 10], -31, 0.5, [-0.8, 0.8]]] },
  A6: { d: A, note: 'Hopper Gallery: hoppers emptying somewhere below, chains swaying.', bed: [['air', -29, { lo: 180, hi: 900, drift: 0.0625 }], ['rumble', -29, { f: 70 }]], spots: [['pour', [9, 16], -27, 0.7, [-0.9, 0.9]], ['chain', [6, 11], -29, 0.4, [-0.8, 0.8]], ['creak', [7, 13], -31, 0.5, [-0.8, 0.8]]] },
  A7: { d: A, note: 'Freight Lift: a cable humming in the shaft, the motor idling, wind through the cage.', bed: [['drone', -31, { f: 55, parts: [1, 0.6, 0.3, 0.15], swell: 0.125 }], ['howl', -33, { f: 420, q: 12, glide: 0.0625 }], ['hum', -35, { f: 100, parts: [1, 0.4], beat: 0.25 }]], spots: [['chain', [7, 13], -30, 0.6, [-0.6, 0.6]], ['settle', [10, 18], -31, 0.6, [-0.8, 0.8]]] },
  A8: { d: A, note: 'Sealed Bin: close, pressurised, dark. Something knocks from inside the walls.', bed: [['rumble', -27, { f: 45 }], ['air', -36, { lo: 90, hi: 300, drift: 0.0625 }]], spots: [['knock_wall', [8, 15], -27, 0.3, [-1, 1]], ['creak', [9, 15], -32, 0.3, [-0.8, 0.8]], ['wet', [10, 18], -33, 0.2, [-0.6, 0.6]]] },
  // The Weighing Hall: a bare stone hall off the lift shaft; the cable hum far off, a pan chain
  // ticking, coal settling in a cold grate.
  A13: { d: A, note: 'Weighing Hall: a bare stone hall off the lift shaft; the cable far off, a pan chain ticking, coal settling.', bed: [['rumble', -30, { f: 55 }], ['air', -33, { lo: 120, hi: 600, drift: 0.0625 }], ['drone', -37, { f: 55, parts: [1, 0.5, 0.25], swell: 0.125 }]], spots: [['pan_clink', [6, 12], -29, 0.5, [-0.8, 0.8]], ['chain', [7, 13], -31, 0.5, [-0.8, 0.8]], ['settle', [10, 18], -32, 0.6, [-0.8, 0.8]]] },

  // THE VERTEBRAE
  B1: { d: V, note: 'Overlook Spine: a hot draft rising, chimneys roaring, hammers far below in threes.', bed: [['air', -27, { lo: 300, hi: 1400, drift: 0.125 }], ['rumble', -27, { f: 90 }], ['cycle', -32, { period: 4, kind: 'hammer', pan: 0.4, follow: 0.33 }]], spots: [['hammer_far', [5, 10], -30, 0.9, [-1, 1]], ['steam_vent', [8, 14], -30, 0.6, [-1, 1]]] },
  B2: { d: V, note: 'Long Gallery: pistons cycling in a steady period down the gallery, vents.', bed: [['cycle', -25, { period: 2, kind: 'piston', pan: -0.4, follow: 0.4 }], ['cycle', -29, { period: 2, kind: 'piston', pan: 0.5, follow: 0 }], ['rumble', -30, { f: 80 }], ['air', -33, { lo: 400, hi: 1600 }]], spots: [['steam_vent', [5, 10], -28, 0.4, [-1, 1]], ['hammer_far', [9, 15], -32, 0.9, [-1, 1]]] },
  B3: { d: V, note: 'Repair Bay: a workshop. Ratchets, grinding, a buzzing supply, sparks.', bed: [['hum', -32, { f: 50, parts: [1, 0.6, 0.4, 0.3, 0.2], beat: 0.15 }], ['rumble', -32, { f: 70 }], ['air', -34, { lo: 400, hi: 1400 }]], spots: [['ratchet', [5, 10], -28, 0.3, [-0.8, 0.8]], ['grind', [8, 14], -31, 0.5, [-0.8, 0.8]], ['spark', [4, 9], -31, 0.3, [-0.8, 0.8]], ['exhale', [10, 16], -30, 0.5, [-0.8, 0.8]]] },
  B4: { d: V, note: 'Vertebral Lift: the spine strains under each carriage, exhales, then knocks.', bed: [['rumble', -27, { f: 60 }], ['cycle', -28, { period: 4, kind: 'bellows', pan: 0, follow: 0.5 }], ['drone', -36, { f: 41, parts: [1, 0.6, 0.4], swell: 0.0625 }]], spots: [['groan', [7, 13], -29, 0.6, [-0.6, 0.6]], ['exhale', [8, 14], -29, 0.4, [-0.8, 0.8]], ['creak', [6, 11], -31, 0.4, [-0.8, 0.8]]] },
  B5: { d: V, note: 'Chute Sluice: slurry rushing in the chute, gates slamming on a schedule.', bed: [['flow', -26, { f: 650, grain: 0.6 }], ['rumble', -29, { f: 70 }]], spots: [['sluice', [8, 14], -27, 0.6, [-0.9, 0.9]], ['steam_vent', [9, 15], -32, 0.6, [-1, 1]]] },
  B6: { d: V, note: 'Counterweight Pit: the weight swinging somewhere above, chains, a deep pit.', bed: [['rumble', -25, { f: 50 }], ['cycle', -31, { period: 8, kind: 'pendulum', pan: 0, follow: 0 }], ['air', -33, { lo: 150, hi: 600 }]], spots: [['chain', [6, 11], -29, 0.6, [-0.8, 0.8]], ['groan', [10, 16], -30, 0.8, [-1, 1]]] },
  B7: { d: V, note: 'Gear Teeth: gears meshing at a quick count, a whine, metal grinding metal.', bed: [['cycle', -29, { period: 0.5, kind: 'gear', pan: 0.3, follow: 0.5 }], ['hum', -33, { f: 92.5, parts: [1, 0.3, 0.6, 0.1], beat: 0.4 }], ['rumble', -31, { f: 80 }]], spots: [['grind', [6, 12], -29, 0.5, [-0.8, 0.8]], ['ratchet', [7, 12], -31, 0.5, [-0.8, 0.8]], ['hammer_far', [10, 16], -33, 0.9, [-1, 1]]] },
  B8: { d: V, note: 'Shutter Works: bellows pumping the shutters, motors, rattling plates.', bed: [['cycle', -27, { period: 4, kind: 'bellows', pan: -0.3, follow: 0.5 }], ['hum', -33, { f: 75, parts: [1, 0.5, 0.25], beat: 0.2 }], ['rumble', -31, { f: 70 }]], spots: [['chain', [6, 11], -30, 0.4, [-0.8, 0.8]], ['steam_vent', [7, 12], -30, 0.4, [-1, 1]], ['ratchet', [9, 15], -32, 0.6, [-0.8, 0.8]]] },
  // The Mending Loft: a quiet sewing floor off the Repair Bay; the workshop's hum through the wall,
  // a spool ticking, a ratchet now and then.
  B13: { d: V, note: 'Mending Loft: a quiet sewing floor off the Repair Bay; the workshop hum through the wall, a spool ticking.', bed: [['hum', -35, { f: 50, parts: [1, 0.5, 0.25], beat: 0.1 }], ['air', -34, { lo: 300, hi: 1200, drift: 0.0625 }], ['rumble', -33, { f: 70 }]], spots: [['ratchet', [7, 13], -31, 0.3, [-0.8, 0.8]], ['creak', [6, 11], -32, 0.4, [-0.8, 0.8]], ['chain', [9, 15], -33, 0.5, [-0.8, 0.8]]] },
  // The Tolling Walk: a trap gallery off the spine; a metronome's tick, a lantern chain, a far bell.
  B14: { d: V, note: 'Tolling Walk: a trap gallery off the spine; a metronome ticking, a lantern chain creaking, a bell far off.', bed: [['cycle', -31, { period: 0.8, kind: 'gear', pan: -0.3, follow: 0.5 }], ['air', -34, { lo: 200, hi: 900, drift: 0.05 }], ['rumble', -33, { f: 60 }]], spots: [['chain', [5, 9], -31, 0.4, [-0.8, 0.8]], ['creak', [6, 11], -32, 0.4, [-0.8, 0.8]], ['ratchet', [9, 15], -33, 0.5, [-0.8, 0.8]]] },
  // The Scriptorium: a reading floor; pages turning, a quill scratching, ink dripping.
  B15: { d: V, note: 'Scriptorium: a reading floor at the end of the Tolling Walk; pages turning, ink dripping.', bed: [['hum', -35, { f: 46, parts: [1, 0.5, 0.25], beat: 0.08 }], ['air', -34, { lo: 300, hi: 1100, drift: 0.06 }], ['rumble', -34, { f: 60 }]], spots: [['page', [4, 9], -30, 0.4, [-0.8, 0.8]], ['inkdrip', [5, 10], -31, 0.3, [-0.6, 0.6]], ['creak', [8, 14], -33, 0.5, [-0.8, 0.8]]] },

  // THE REGISTRY. vox: the vowel share of the room's friction (rises C1 -> C8).
  C1: { d: R, note: 'Rail Window: wind through stretched membranes, pages lifting. Pure friction (vox 0.1).', bed: [['air', -28, { lo: 800, hi: 4000, drift: 0.125 }], ['breath', -30, { period: 8, vox: 0.1, vowel: 'i' }]], spots: [['page', [4, 9], -29, 0.4, [-1, 1]], ['membrane', [9, 15], -30, 0.6, [-1, 1]], ['rail_tick', [8, 14], -32, 0.6, [-0.8, 0.8]]] },
  C2: { d: R, note: "Technician's Post: a small supply hum, ink dripping, pages turned by hand (vox 0.2).", bed: [['hum', -33, { f: 120, parts: [1, 0.2, 0.3], beat: 0.1 }], ['breath', -31, { period: 8, vox: 0.2, vowel: 'e' }]], spots: [['page', [4, 8], -29, 0.2, [-0.6, 0.6]], ['inkdrip', [5, 10], -31, 0.2, [-0.5, 0.5]], ['stamp', [10, 16], -31, 0.5, [-0.8, 0.8]]] },
  C3: { d: R, note: 'Hook Cradle: hanging rails creak, chains, a faint breath begins (vox 0.3).', bed: [['breath', -29, { period: 8, vox: 0.3, vowel: 'e' }], ['rumble', -32, { f: 70 }]], spots: [['creak', [6, 11], -29, 0.5, [-0.8, 0.8]], ['chain', [7, 12], -30, 0.5, [-0.8, 0.8]], ['page', [6, 12], -32, 0.6, [-1, 1]]] },
  C4: { d: R, note: 'Hanging Rail: trolleys rumble past, sibilant wind turning toward "ah" (vox 0.4).', bed: [['breath', -28, { period: 4, vox: 0.4, vowel: 'a' }], ['air', -31, { lo: 600, hi: 3000, drift: 0.125 }]], spots: [['trolley', [10, 17], -27, 0.7, [-1, 1]], ['rail_tick', [6, 11], -31, 0.5, [-0.8, 0.8]], ['whisper', [10, 16], -33, 0.6, [-1, 1]]] },
  C5: { d: R, note: 'Ledger Stacks: dense rustle, stamps at work, whispers in the shelves (vox 0.5).', bed: [['breath', -29, { period: 4, vox: 0.5, vowel: 'o' }], ['cycle', -31, { period: 2, kind: 'stamp', pan: 0.4, follow: 0 }]], spots: [['page', [2, 5], -29, 0.5, [-1, 1]], ['whisper', [6, 11], -30, 0.5, [-1, 1]], ['stamp', [5, 9], -31, 0.6, [-1, 1]]] },
  C6: { d: R, note: 'Conduit Throat: wet, pulsing; a low "o" breathes; a heart (vox 0.7).', bed: [['breath', -27, { period: 4, vox: 0.7, vowel: 'o', f: 73 }], ['cycle', -29, { period: 1, kind: 'heart', pan: 0, follow: 0 }], ['rumble', -31, { f: 55 }]], spots: [['wet', [4, 8], -29, 0.3, [-0.8, 0.8]], ['membrane', [7, 12], -30, 0.4, [-1, 1]], ['choir_far', [12, 20], -33, 0.8, [-1, 1]]] },
  C7: { d: R, note: 'Archive Gate: the membrane gate breathes like an organ; voices in it (vox 0.8).', bed: [['breath', -27, { period: 8, vox: 0.8, vowel: 'a', f: 55 }], ['drone', -33, { f: 110, parts: [1, 0.5, 0.33, 0.25], swell: 0.125 }], ['rumble', -32, { f: 50 }]], spots: [['choir_far', [8, 14], -30, 0.7, [-1, 1]], ['membrane', [7, 12], -31, 0.5, [-1, 1]], ['page', [6, 11], -33, 0.6, [-1, 1]]] },
  C8: { d: R, note: 'Registrar Hall: vast and choral; the hall itself breathes "ah"; the registry clock (vox 1).', bed: [['breath', -27, { period: 8, vox: 1, vowel: 'a', f: 49 }], ['cycle', -32, { period: 1, kind: 'clock', pan: 0.2, follow: 0 }], ['rumble', -31, { f: 45 }]], spots: [['choir_far', [9, 15], -31, 0.9, [-1, 1]], ['whisper', [7, 12], -32, 0.6, [-1, 1]], ['stamp', [10, 16], -33, 0.8, [-1, 1]]] },
  // MV-04: the Clerk's Office, a side room of the hall; smaller and drier, the clock nearer (vox 0.9).
  C9: { d: R, note: "Clerk's Office: a close copy room off the throat; the copying clock near, a half-voiced \"ah\" (vox 0.9).", bed: [['breath', -29, { period: 8, vox: 0.9, vowel: 'a', f: 55 }], ['cycle', -30, { period: 1, kind: 'clock', pan: -0.2, follow: 0.3 }], ['rumble', -33, { f: 50 }]], spots: [['whisper', [6, 10], -33, 0.6, [-1, 1]], ['stamp', [5, 12], -32, 0.8, [-1, 1]]] },
  C13: { d: R, note: 'Bell Chapel: a cold chapel under the Registrar Hall; a slow bell far off, gear teeth ticking in the walls.', bed: [['hum', -35, { f: 44, parts: [1, 0.5, 0.25], beat: 0.08 }], ['air', -34, { lo: 250, hi: 1000, drift: 0.05 }], ['rumble', -33, { f: 55 }]], spots: [['ratchet', [8, 14], -32, 0.3, [-0.8, 0.8]], ['chain', [9, 15], -33, 0.5, [-0.8, 0.8]]] },
};
// New rooms from the room editor borrow a shipped room's ambience: the room's own `ambience`
// choice when it names one, else the room it is `like` (custom.js likeOf), else the district
// default (../room-sound.js resolveAmbience).
for (const id of customRoomIds()) if (!ROOMS[id]) ROOMS[id] = ROOMS[resolveAmbience(id, CUSTOM.rooms[id], likeOf(id))] || ROOMS.A2;
export const ROOM_IDS = Object.keys(ROOMS);
// Rooms added at runtime (the Bestiary, ZT) register here when they are installed; until they
// do, hasAmbience is false and the audio layer treats the room as silence instead of throwing
// inside the audio frame (W6-4).
export const hasAmbience = room => !!ROOMS[room];

// Render a room's bed as a seamless stereo loop of BED_SEC seconds. Periodic layers line up with
// the loop (their periods divide it), noise layers are folded with an equal-power crossfade.
export function renderBed(room) {
  const def = ROOMS[room];
  if (!def) throw new Error(`no room ${room}`);
  const r = makeRng(hash32(`bed:${room}`));
  const total = BED_SEC + XF, out = { L: D.buf(BED_SEC), R: D.buf(BED_SEC) };
  for (const [kind, gdb, params] of def.bed) {
    const layer = LAYERS[kind](r.fork(kind), kind === 'cycle' ? BED_SEC + 4 : total, params || {});
    const xs = {};
    for (const ch of ['L', 'R']) {
      // Distance softens the periodic machinery. Let pitched layers dissolve
      // into air between swells so a sustained cable never dominates a room.
      let x = D.lp(layer[ch], kind === 'cycle' ? 1350 : 3100);
      if (kind === 'drone' || kind === 'hum') {
        const air = D.bp(D.pink(r, total), params.f * 2.4, 1.4);
        D.normalizeIn(air, D.peak(x) * 0.87);
        for (let i = 0; i < x.length; i++) {
          const swell = 0.5 - 0.5 * Math.cos(TAU * i / (SR * 8));
          x[i] = x[i] * swell + air[i];
        }
      }
      D.dcblockIn(x);
      xs[ch] = kind === 'cycle' ? wrapPeriodic(x) : D.loopify(x, BED_SEC, XF);
    }
    // Both channels share one gain, so a layer's pan survives. Sparse periodic events are levelled
    // by peak (their RMS is tiny and would push the hits up), continuous layers by RMS.
    const g = kind === 'cycle'
      ? D.db(gdb + 6) / (Math.max(D.peak(xs.L), D.peak(xs.R)) || 1)
      : D.db(gdb) * 0.18 / (Math.sqrt((rms(xs.L) ** 2 + rms(xs.R) ** 2) / 2) || 1);
    for (const ch of ['L', 'R']) D.addIn(out[ch], xs[ch], 0, g);
  }
  return out;
}
// A periodic layer: events were placed in [0, BED_SEC) but ring past it. The overhang belongs to
// the start of the next pass, so it is added onto the start: the loop is exact, not crossfaded.
function wrapPeriodic(x) {
  const n = Math.round(BED_SEC * SR), o = x.slice(0, n);
  for (let i = n; i < x.length; i++) o[(i - n) % n] += x[i];
  return o;
}
function rms(x) { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length); }

// Render one spot variant (mono), normalised to its level.
export function renderSpot(room, index, variant) {
  const def = ROOMS[room], [kind, , gdb, dist] = def.spots[index];
  const r = makeRng(hash32(`spot:${room}:${kind}`, variant));
  let x = SPOTS[kind](r);
  D.dcblockIn(x);
  x = D.lp(x, 4300 - dist * 2900);
  if (dist > 0.45) x = D.echo(x, 0.09 + dist * 0.12, 0.25 + dist * 0.3, 2500 - dist * 1200, x.length / SR + dist * 1.2);
  x = D.edges(x, 0.003, 0.05);
  const p = D.peak(x);
  return D.gainIn(x, D.db(gdb + 3) / (p || 1));
}
export const SPOT_VARIANTS = 3;

// The deterministic spot schedule for one visit: [{ t, index, variant, pan }] up to `sec` seconds.
// Seeded by room and visit number, never by wall-clock or Math.random.
export function spotSchedule(room, visit, sec) {
  const def = ROOMS[room], out = [];
  if (!def) return out; // no ambience entry (a runtime room that has not registered one): no spots
  def.spots.forEach(([kind, [lo, hi], , , [pl, ph]], index) => {
    const r = makeRng(hash32(`sched:${room}:${kind}`, visit));
    let t = r.range(lo * 0.3, hi * 0.8);
    while (t < sec) { out.push({ t, index, variant: r.int(SPOT_VARIANTS), pan: r.range(pl, ph) }); t += r.range(lo, hi); }
  });
  return out.sort((a, b) => a.t - b.t);
}
