// Boss sound effects for JUMP · The Unending Works (Strudel sources).
// Every boss has its own sonic signature, shared by all of its sounds:
//   Counterweight (cw)     iron weight, chains, hammer
//   Registrar (reg)        paper, choir vowels, stamps
//   Clerk                  smaller stamps, ticking, typewriter-like paper
//   Weighmaster (weigh)    sheet-metal scale pans, coal, stone
//   Matron                 needles, spools, thread snapping, cradle creak
//   Abbess                 bells, tolls, organ breath
//   Vesper Regent (vesper) insect wings, buzzing swarm, glass
//   Scrivener (scriv)      quill scratches, ink splats, page tears, whispers
// Telegraphs (*_tele) are shaped: >= 3 s of continuously rising, sustained tension with a distinct
// pulse pattern per attack variant. Deaths are 3-5 s, wakes 2-3 s, phases 2-3 s.

const N = x => String(Math.round(x * 1e4) / 1e4);
const A = v => (typeof v === 'number' ? N(v) : v);
const S = (type, p = {}) => {
  let out = `s(${JSON.stringify(type)})`;
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null) out += `.${k}(${A(v)})`;
  return out;
};
const Q = s => `'${s}'`;
const late = (t, code, len) => (t > 0 ? `(${code}).late(${N(t / len)})` : code);
const stk = (...xs) => (xs.length === 1 ? xs[0] : `stack(${xs.join(', ')})`);
const mix = (len, layers) => {
  const xs = layers.filter(([, c]) => c).map(([t, c]) => late(t, c, len));
  return xs.length === 1 ? xs[0] : `stack(${xs.join(', ')})`;
};
const dur = (type, frac) => `${type}@${N(frac)} ~@${N(1 - frac)}`;
const room = (r = 0.42, size = 7, lp = 3600, dim = 2600) => ({ room: r, roomsize: size, roomlp: lp, roomdim: dim });
const sbd = (f, o = {}) => S('sbd', { freq: f, decay: 0.2, pdecay: 0.08, penv: 20, distort: 1.3, lpf: 1500, ...o });
const nz = (o = {}) => S('white', { attack: 0.002, decay: 0.12, sustain: 0, ...o });
const crk = (o = {}) => S('crackle', { density: 1.5, attack: 0.01, decay: 0.2, sustain: 0, ...o });
const glass = (f, d = 0.2, g = 0.26, extra = {}) => S('sine', {
  freq: f, fm: 1.6, fmh: 3.51, fmdecay: d * 0.5, fmsustain: 0,
  attack: 0.0015, decay: d, sustain: 0, gain: g, ...extra,
});
const plate = (f, d = 0.2, g = 0.3, extra = {}) => S('sine', {
  freq: f, fm: 2.8, fmh: 2.76, fmdecay: d * 0.4, fmsustain: 0,
  attack: 0.001, decay: d, sustain: 0, gain: g, ...extra,
});
const swell = (type, o) => S(type, { decay: 0.01, sustain: 1, release: 0.08, ...o });
// Accelerating pulse schedule in seconds within a cycle: starts slow, tightens toward the attack.
const accel = (t0, t1, n, p = 1.8) => Array.from({ length: n }, (_, i) => t0 + (t1 - t0) * Math.pow(i / Math.max(1, n - 1), p));
const pL = (len, t, code) => [t, code];
const pulsesL = (len, times, fn) => times.map((t, i) => [t, fn(i, i / Math.max(1, times.length - 1), t)]).filter(x => x[1]);

// =================================================================================================
// The Counterweight: iron weight, chains, hammer
// =================================================================================================
const ironToll = (f, d, g, extra = {}) => S('sine', {
  freq: f, fm: 2.2, fmh: 1.41, fmdecay: d * 0.32, fmsustain: 0,
  attack: 0.002, decay: d, sustain: 0, gain: g, ...room(0.5, 8, 3000, 2000), ...extra,
});
const hammer = (f, g, extra = {}) => sbd(f, { decay: 0.45, pdecay: 0.16, penv: 28, distort: 2, lpf: 1500, gain: g, ...extra });
const chain = (d, g, extra = {}) => stk(
  crk({ density: 1.7, hpf: 900, attack: 0.02, decay: d, gain: g * 0.75, ...extra }),
  nz({ bpf: 2100, bpq: 2.2, attack: 0.02, decay: d, gain: g * 0.45, ...extra }),
);

const cw = [
  { id: 'cw_wake', name: 'The Counterweight wakes', desc: 'A long iron toll, the weight swings up on groaning cable, chains run, and a hammer blow sets the pit shaking.',
    len: 2.35, tail: 0.65, variants: 1, code: () => mix(2.35, [
      [0, ironToll(73.42, 1.9, 0.5)],
      [0.05, chain(0.7, 0.38)],
      [0.08, hammer(78, 0.42, { decay: 0.24, penv: 20 })],
      [0.34, hammer(70, 0.36, { decay: 0.24, penv: 18 })],
      [0.6, hammer(62, 0.32, { decay: 0.24, penv: 16 })],
      [0.4, S(dur('sawtooth', 0.56), { freq: 55, penv: 12, pattack: 1.05, psustain: 1, lpf: 750, distort: 1.4, attack: 0.2, decay: 0.1, sustain: 0.55, release: 0.15, gain: 0.28 })],
      [0.8, chain(0.55, 0.3)],
      [0.95, S('white', { bpf: 900, bpq: 1.2, bpenv: -2.3, bpsustain: 1, bpattack: 0.9, attack: 0.08, decay: 0.9, sustain: 0, gain: 0.26 })],
      [1.45, hammer(66, 0.85, { decay: 0.35 })],
      [1.45, ironToll(110, 1.05, 0.42)],
      [1.47, chain(0.4, 0.3)],
      [1.46, S('brown', { bpf: 220, bpq: 0.8, attack: 0.002, decay: 0.35, sustain: 0, gain: 0.4 })],
    ]) },
  { id: 'cw_tele', name: 'The Counterweight telegraphs', desc: 'Three rising windups built from iron strain and tightening chains: a swinging sweep, a rivet-gun spin-up, or a crushing hammer lift.',
    len: 3.3, tail: 0.45, variants: 3, shaped: true, code: v => {
      const T = 3.3, bed = [
        [0, swell('sawtooth', { freq: 82, penv: 12, pattack: 3.1, psustain: 1, lpf: 1100, distort: 1.2, attack: 3.0, gain: 0.18 })],
        [0, swell('white', { bpf: 260, bpq: 1.2, bpenv: 3.1, bpattack: 3.1, bpsustain: 1, attack: 3.0, gain: 0.28 })],
        [0, swell('sine', { freq: 55, penv: 10, pattack: 3.1, psustain: 1, attack: 3.0, gain: 0.3 })],
      ];
      if (v === 0) {
        // sweep: weight swinging on chain, chain links quickening
        return mix(T, [
          ...bed,
          [0, swell('white', { bpf: 500, bpq: 1.4, bpenv: 2.6, bpattack: 3.0, bpsustain: 1, attack: 3.0, gain: 0.2 })],
          ...pulsesL(T, accel(0.22, 3.05, 13), (i, k) => chain(0.16 + 0.05 * k, 0.14 + 0.12 * k)),
          ...pulsesL(T, accel(0.3, 3.0, 10), (i, k) => plate(230 + 260 * k, 0.16, 0.1 + 0.12 * k, { fm: 3.2 })),
          ...pulsesL(T, accel(0.5, 3.1, 8), (i, k) => hammer(72 + 18 * k, 0.12 + 0.1 * k, { decay: 0.1, penv: 16 })),
        ]);
      }
      if (v === 1) {
        // rivets: pneumatic spin-up, tight metal ticks
        return mix(T, [
          [0, swell('sawtooth', { freq: 98, penv: 10, pattack: 3.1, psustain: 1, lpf: 1500, distort: 1.2, attack: 3.0, gain: 0.2 })],
          [0, swell('pink', { bpf: 1500, bpq: 2.6, bpenv: 2.3, bpattack: 3.05, bpsustain: 1, attack: 3.0, gain: 0.2 })],
          [0, swell('sine', { freq: 932, penv: 9, pattack: 3.1, psustain: 1, attack: 3.0, gain: 0.08 })],
          [0, swell('sine', { freq: 55, penv: 8, pattack: 3.1, psustain: 1, attack: 3.0, gain: 0.24 })],
          ...pulsesL(T, accel(0.18, 3.08, 24, 1.7), (i, k) => stk(
            plate(640 + 620 * k, 0.07, 0.1 + 0.16 * k, { fm: 3.2 }),
            nz({ bpf: 2400 + 1400 * k, bpq: 2.2, attack: 0.001, decay: 0.022, gain: 0.1 + 0.12 * k }),
          )),
          ...pulsesL(T, accel(0.4, 3.08, 9), (i, k) => sbd(160 + 40 * k, { decay: 0.04, pdecay: 0.02, penv: 14, distort: 1, lpf: 2000, gain: 0.06 + 0.08 * k })),
        ]);
      }
      // crush: the hammer is hauled up, cable singing under the load
      return mix(T, [
        [0, swell('sawtooth', { freq: 46, penv: 14, pattack: 3.1, psustain: 1, lpf: 650, distort: 1.6, attack: 3.0, gain: 0.3 })],
        [0, swell('white', { bpf: 180, bpq: 1.2, bpenv: 3.0, bpattack: 3.1, bpsustain: 1, attack: 3.0, gain: 0.28 })],
        [0, swell('triangle', { freq: 880, fm: 0.6, fmh: 7.02, penv: 7, pattack: 3.1, psustain: 1, attack: 3.0, gain: 0.08 })],
        ...pulsesL(T, accel(0.3, 3.0, 9, 2.0), (i, k) => hammer(52 + 22 * k, 0.16 + 0.14 * k, { decay: 0.14 + 0.04 * k, penv: 18 })),
        ...pulsesL(T, accel(0.45, 3.05, 12), (i, k) => plate(180 + 230 * k, 0.2, 0.08 + 0.1 * k, { fm: 2.2, fmh: 1.41 })),
      ]);
    } },
  { id: 'cw_sweep', name: 'Counterweight sweep', desc: 'The weight swings across the pit: a low rising whoosh, a falling iron sweep, dragging chain and the knock of the arm.',
    len: 0.95, tail: 0.55, variants: 2, code: v => {
      const f = v === 0 ? 1 : 0.92;
      return mix(0.95, [
        [0, S('white', { bpf: 115 * f, bpq: 1.1, bpenv: 2.8, bpattack: 0.4, bpdecay: 0.35, attack: 0.08, decay: 0.5, sustain: 0, gain: 0.45 })],
        [0.34, S('white', { bpf: 1900 * f, bpq: 1.3, bpenv: -3.0, bpsustain: 1, bpattack: 0.32, attack: 0.05, decay: 0.5, sustain: 0, gain: 0.5 })],
        [0, chain(0.66, 0.34)],
        [0.39, hammer(55 * f, 0.62, { decay: 0.32, penv: 20 })],
        [0.4, S('sine', { freq: 128 * f, fm: 2.4, fmh: 1.41, fmdecay: 0.18, fmsustain: 0, attack: 0.001, decay: 0.45, sustain: 0, gain: 0.3, ...room(0.32, 5) })],
        [0.41, nz({ bpf: 900 * f, bpq: 1, decay: 0.12, gain: 0.25 })],
      ]);
    } },
  { id: 'cw_rivet', name: 'Counterweight rivet shot', desc: 'A rivet fired from the weight: sharp pneumatic crack, bright plate ping and a hard air tail.',
    len: 0.36, tail: 0.22, variants: 3, code: v => {
      const f = [1, 0.93, 1.08][v];
      return mix(0.36, [
        [0, sbd(150 * f, { decay: 0.14, pdecay: 0.05, penv: 26, distort: 1.5, lpf: 2400, gain: 0.72 })],
        [0, nz({ bpf: 2600 * f, bpq: 1.2, decay: 0.05, gain: 0.55 })],
        [0, plate(640 * f, 0.26, 0.45, { fm: 3.2 })],
        [0.02, S('white', { bpf: 1400 * f, bpq: 1.5, bpenv: -1.6, bpsustain: 1, bpattack: 0.2, attack: 0.004, decay: 0.24, sustain: 0, gain: 0.34 })],
        [0.01, crk({ density: 1.2, bpf: 1700 * f, decay: 0.06, gain: 0.2 })],
      ]);
    } },
  { id: 'cw_lock', name: 'Counterweight locks the weight', desc: 'The chain ratchets taut, a heavy pawl bites the weight and an iron ring marks the lock.',
    len: 0.55, tail: 0.35, variants: 1, code: () => mix(0.55, [
      [0, chain(0.18, 0.34)],
       ...accel(0.02, 0.16, 4, 1.4).map(t => [t, stk(plate(520 + 80 * Math.round(t * 100), 0.06, 0.16, { fm: 3 }), nz({ bpf: 2400, bpq: 2, decay: 0.015, gain: 0.18 }))]),
      [0.18, hammer(84, 0.82, { decay: 0.26, penv: 22 })],
      [0.18, S('sine', { freq: 205, fm: 2.4, fmh: 1.41, fmdecay: 0.14, fmsustain: 0, attack: 0.001, decay: 0.4, sustain: 0, gain: 0.52, ...room(0.3, 5) })],
      [0.2, chain(0.22, 0.26)],
      [0.19, nz({ bpf: 1200, bpq: 1.2, decay: 0.08, gain: 0.26 })],
    ]) },
  { id: 'cw_fall', name: 'Counterweight falls', desc: 'The released weight drops: air torn downward, a zip of chain and a falling sub that stops just before the hit.',
    len: 0.55, tail: 0.3, variants: 1, code: () => mix(0.55, [
      [0, S('white', { bpf: 2400, bpq: 1.4, bpenv: -2.8, bpsustain: 1, bpattack: 0.45, attack: 0.02, decay: 0.45, sustain: 0, gain: 0.46 })],
      [0, chain(0.42, 0.34)],
      [0.1, S('sine', { freq: 130, penv: -14, pattack: 0.05, psustain: 1, attack: 0.01, decay: 0.4, sustain: 0, gain: 0.35 })],
      [0.18, nz({ bpf: 700, bpq: 1, decay: 0.16, gain: 0.22 })],
    ]) },
  { id: 'cw_crush', name: 'Counterweight crush', desc: 'The hammer lands: colossal sub slam, shattering plate ring, dust and falling debris in the pit.',
    len: 1.5, tail: 1.0, variants: 2, code: v => {
      const f = v === 0 ? 1 : 0.91;
      return mix(1.5, [
        [0, hammer(58 * f, 1.0, { decay: 0.55, pdecay: 0.2, penv: 30, distort: 2.2 })],
        [0, S('brown', { bpf: 200, bpq: 0.8, attack: 0.002, decay: 0.5, sustain: 0, gain: 0.58 })],
        [0, nz({ bpf: 1500 * f, bpq: 0.8, attack: 0.002, decay: 0.22, gain: 0.5 })],
        [0, S('sine', { freq: 71 * f, fm: 2.4, fmh: 1.41, fmdecay: 0.5, fmsustain: 0.05, attack: 0.002, decay: 1.4, sustain: 0, gain: 0.4, ...room(0.48, 8, 2800, 1900) })],
        [0.03, crk({ density: 1.8, bpf: 1000 * f, attack: 0.01, decay: 0.7, gain: 0.36, ...room(0.35, 6, 2800, 2000) })],
        [0.35, nz({ bpf: 900 * f, bpq: 1.2, bpenv: -2.0, bpsustain: 1, bpattack: 0.5, decay: 0.5, gain: 0.22 })],
        [0.5, plate(190, 0.4, 0.2, { fm: 2.2, fmh: 1.41 })],
      ]);
    } },
  { id: 'cw_rise', name: 'Counterweight rises', desc: 'The weight is hauled back up: a chain motor whirrs and the cable shortens with accelerating clicks.',
    len: 0.9, tail: 0.5, variants: 1, code: () => mix(0.9, [
      [0, S(dur('sawtooth', 0.86), { freq: 68, penv: 8, pattack: 0.75, psustain: 1, lpf: 800, distort: 1.4, attack: 0.1, decay: 0.1, sustain: 0.6, release: 0.15, tremolo: 12, tremolodepth: 0.35, gain: 0.34 })],
      [0, S(dur('crackle', 0.84), { density: 1.6, hpf: 1100, attack: 0.05, decay: 0.2, sustain: 0.5, release: 0.15, gain: 0.34 })],
      ...pulsesL(0.9, accel(0.08, 0.78, 9, 1.7), (i, k) => plate(360 + 240 * k, 0.07, 0.12 + 0.1 * k, { fm: 3 })),
      ...pulsesL(0.9, accel(0.1, 0.8, 8, 1.6), (i, k) => nz({ bpf: 1500 + 600 * k, bpq: 2, decay: 0.02, gain: 0.12 + 0.08 * k })),
      [0, S('white', { bpf: 220, bpq: 1, bpenv: 2.0, bpattack: 0.6, bpdecay: 0.2, attack: 0.1, decay: 0.7, sustain: 0, gain: 0.22 })],
    ]) },
  { id: 'cw_hurt', name: 'Counterweight takes a hit', desc: 'A struck iron weight: dull hammered thump, plate ring, a low metallic groan and jangling chain.',
    len: 0.5, tail: 0.34, variants: 3, code: v => {
      const f = [1, 0.92, 1.08][v];
      return mix(0.5, [
        [0, sbd(96 * f, { decay: 0.2, pdecay: 0.07, penv: 22, distort: 1.5, lpf: 1600, gain: 0.8 })],
        [0, nz({ bpf: 1500 * f, bpq: 1, decay: 0.08, gain: 0.42 })],
        [0.01, plate(240 * f, 0.4, 0.42, { fm: 2.4, fmh: 1.41 })],
        [0.03, S('sawtooth', { freq: 78 * f, penv: -8, pattack: 0.16, psustain: 1, lpf: 900, distort: 1.3, attack: 0.01, decay: 0.26, sustain: 0, gain: 0.26 })],
        [0.04, crk({ density: 1.2, hpf: 1300, decay: 0.12, gain: 0.24 })],
        [0.02, glass(1900 * f, 0.09, 0.1)],
      ]);
    } },
  { id: 'cw_clang', name: 'Counterweight armour clang', desc: 'A blocked hit on iron armour: bright struck plate, heavy knock and a short chain jingle.',
    len: 0.45, tail: 0.3, variants: 3, code: v => {
      const f = [1, 0.93, 1.08][v];
      return mix(0.45, [
        [0, plate(216 * f, 0.42, 0.55, { fm: 3, fmh: 2.76, ...room(0.32, 5) })],
        [0, plate(525 * f, 0.2, 0.34, { fm: 3.2 })],
        [0, sbd(134 * f, { decay: 0.16, pdecay: 0.06, penv: 18, distort: 1.3, lpf: 1700, gain: 0.6 })],
        [0, nz({ bpf: 2400 * f, bpq: 2, decay: 0.025, gain: 0.36 })],
        [0.01, crk({ density: 1.2, hpf: 1400, decay: 0.1, gain: 0.2 })],
      ]);
    } },
  { id: 'cw_phase', name: 'Counterweight phase change', desc: 'The weight reverses: chains scream backward, the cable groans up through a rising air, then a hammer blow and toll mark the second phase.',
    len: 2.25, tail: 0.72, variants: 1, code: () => mix(2.25, [
      [0, S(dur('sawtooth', 0.62), { freq: 68, penv: 14, pattack: 1.25, psustain: 1, lpf: 900, distort: 1.5, attack: 0.18, decay: 0.18, sustain: 0.6, release: 0.15, gain: 0.34 })],
      [0.05, chain(0.75, 0.38)],
      ...pulsesL(2.25, accel(0.12, 1.32, 11), (i, k) => plate(300 + 300 * k, 0.09, 0.1 + 0.12 * k, { fm: 3 })),
      [0.25, S('white', { bpf: 280, bpq: 1.2, bpenv: 2.8, bpattack: 1.05, bpdecay: 0.3, attack: 0.08, decay: 1.2, sustain: 0, gain: 0.34 })],
      [1.45, hammer(62, 0.95, { decay: 0.38, penv: 28 })],
      [1.45, ironToll(73.42, 1.05, 0.45)],
      [1.47, chain(0.42, 0.34)],
      [1.45, nz({ bpf: 1600, bpq: 0.9, decay: 0.18, gain: 0.4 })],
    ]) },
  { id: 'cw_die', name: 'Counterweight defeated', desc: 'The weight breaks its cable: a hammer collapse, chains whipping free, a second explosion and a long toll fading into debris.',
    len: 3.8, tail: 0.95, variants: 1, code: () => mix(4.1, [
      [0, hammer(62, 1, { decay: 0.6, pdecay: 0.22, penv: 30, distort: 2.2 })],
      [0, nz({ bpf: 1700, bpq: 0.8, decay: 0.25, gain: 0.52 })],
      [0.02, chain(1.1, 0.42)],
      [0.05, ironToll(73.42, 3.4, 0.46, room(0.55, 9, 2800, 1900))],
      [0.1, S('sawtooth', { freq: 92, penv: -14, pattack: 2.4, psustain: 1, lpf: 900, distort: 1.4, attack: 0.05, decay: 2.2, sustain: 0, gain: 0.26 })],
      ...pulsesL(4.1, [0.25, 0.5, 0.8, 1.15, 1.55, 2.0, 2.5, 3.0], (i, k) => stk(
        hammer(74 - 12 * k, 0.36 - 0.16 * k, { decay: 0.3, penv: 18 }),
        chain(0.28, 0.24 - 0.1 * k),
        plate(280 - 60 * k, 0.25, 0.16 - 0.07 * k, { fm: 2.4, fmh: 1.41 }),
      )),
      [1.55, hammer(54, 0.85, { decay: 0.55, pdecay: 0.2, penv: 30, distort: 2.2 })],
      [1.55, ironToll(110, 1.8, 0.36)],
      [1.6, S('brown', { bpf: 190, bpq: 0.8, attack: 0.002, decay: 0.6, sustain: 0, gain: 0.46 })],
      [1.8, crk({ density: 1.8, bpf: 900, attack: 0.01, decay: 1.6, gain: 0.34, ...room(0.4, 6) })],
      [2.6, S('white', { bpf: 800, bpq: 1.1, bpenv: -2.2, bpsustain: 1, bpattack: 1.4, attack: 0.05, decay: 1.4, sustain: 0, gain: 0.22 })],
    ]) },
];

// =================================================================================================
// The Registrar: paper, choir vowels, stamps
// =================================================================================================
const choir = (f, vowel, a, d, g, extra = {}) => S('sawtooth', {
  freq: f, vowel: Q(vowel), lpf: 1600, vib: 4.5, vibmod: 0.09, attack: a, decay: d, sustain: 0, gain: g, ...extra,
});
const paperSwish = (d, g, extra = {}) => nz({ bpf: 800, bpq: 0.8, bpenv: 1.9, bpattack: 0.12, bpdecay: d * 0.7, attack: 0.02, decay: d, gain: g, ...extra });
const paperRustle = (d, g, extra = {}) => crk({ density: 1.7, bpf: 2400, attack: 0.02, decay: d, gain: g, ...extra });
const stamp = (f, g, extra = {}) => stk(
  sbd(f, { decay: 0.18, pdecay: 0.07, penv: 16, distort: 1.2, lpf: 1400, gain: g, ...extra }),
  nz({ bpf: 950, bpq: 0.9, attack: 0.002, decay: 0.07, gain: g * 0.6, ...extra }),
);

const reg = [
  { id: 'reg_wake', name: 'The Registrar wakes', desc: 'Pages turn and lift, a choir chord opens from a hum to an "ah" over a D-Eb dread, and a huge stamp lands with a low knock.',
    len: 2.4, tail: 0.6, variants: 1, code: () => mix(2.4, [
      [0, paperSwish(0.6, 0.34)],
      [0, paperRustle(0.55, 0.28)],
      [0.05, choir(146.83, 'o', 0.4, 1.95, 0.3, room(0.5, 8, 3600, 2800))],
      [0.15, choir(220, 'o', 0.5, 1.85, 0.24, room(0.5, 8, 3600, 2800))],
      [0.3, choir(293.66, 'a', 0.6, 1.8, 0.26, room(0.5, 8, 3600, 2800))],
      [0.45, choir(311.13, 'a', 0.7, 1.7, 0.17, room(0.5, 8, 3600, 2800))],
      [0.65, stamp(64, 0.46)],
      [0.65, S('sine', { freq: 220, fm: 2.2, fmh: 1.41, fmdecay: 0.4, fmsustain: 0, attack: 0.002, decay: 0.9, sustain: 0, gain: 0.28, ...room(0.5, 8, 3000, 2200) })],
      [0.8, paperSwish(0.4, 0.24)],
      [1.0, S('white', { bpf: 340, bpq: 1, bpenv: -1.8, bpsustain: 1, bpattack: 0.9, attack: 0.08, decay: 0.9, sustain: 0, gain: 0.2 })],
    ]) },
  { id: 'reg_tele', name: 'The Registrar telegraphs', desc: 'Four shaped windups: a falling paper curtain, a rising scan tone, overlapping choir voices, or accelerating stamps, each swelling over three seconds.',
    len: 3.3, tail: 0.45, variants: 4, shaped: true, code: v => {
      const T = 3.3;
      const bed = [
        [0, swell('sawtooth', { freq: 146.83, vowel: Q('o'), lpf: 1500, vib: 4.5, vibmod: 0.1, attack: 2.95, gain: 0.16 })],
        [0, swell('sawtooth', { freq: 220, vowel: Q('o'), lpf: 1500, vib: 4.5, vibmod: 0.1, attack: 2.85, gain: 0.13 })],
        [0, swell('white', { bpf: 520, bpq: 0.9, bpenv: 2.6, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.22 })],
      ];
      if (v === 0) {
        // curtain: fluttering pages falling faster
        return mix(T, [
          ...bed,
          swirl('a', 293.66, 0.16),
          ...pulsesL(T, accel(0.2, 3.08, 20, 1.7), (i, k) => stk(
            nz({ bpf: 850 + 1000 * k, bpq: 1.2, bpenv: 1.5, bpattack: 0.02, bpdecay: 0.1, attack: 0.01, decay: 0.14, gain: 0.07 + 0.1 * k }),
            crk({ density: 1.5, bpf: 2300 + 900 * k, decay: 0.1, gain: 0.05 + 0.07 * k }),
          )),
          ...pulsesL(T, accel(0.45, 3.0, 8), (i, k) => stamp(70 + 18 * k, 0.08 + 0.1 * k)),
        ]);
      }
      if (v === 1) {
        // scan: a rising vowel-pitched beam with shimmering pings
        return mix(T, [
          ...bed,
          [0, swell('sine', { freq: 293.66, penv: 16, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.16 })],
          [0, swell('sawtooth', { freq: 587.33, vowel: Q('e'), lpf: 1800, vib: 4.5, vibmod: 0.12, attack: 2.9, gain: 0.12 })],
          [0, swell('white', { bpf: 2200, bpq: 3, bpenv: 1.6, bpattack: 3.0, bpsustain: 1, attack: 2.9, gain: 0.16 })],
          ...pulsesL(T, accel(0.25, 3.05, 16), (i, k) => glass(587.33 + 880 * k, 0.18, 0.06 + 0.11 * k)),
        ]);
      }
      if (v === 2) {
        // faces: a choir assembling voice by voice
        const notes = [
          [0.05, 146.83, 'o'], [0.55, 155.56, 'u'], [1.05, 174.61, 'o'], [1.55, 220, 'e'], [2.05, 233.08, 'a'], [2.4, 293.66, 'a'],
        ];
        return mix(T, [
          ...bed,
          ...notes.map(([t, f, vw], i) => [t, swell('sawtooth', { freq: f, vowel: Q(vw), lpf: 1600, vib: 4.5, vibmod: 0.11, attack: Math.min(1.4, T - t - 0.1), gain: 0.09 + 0.02 * i })]),
          ...pulsesL(T, accel(0.2, 3.05, 15), (i, k) => stk(
            paperSwish(0.09, 0.06 + 0.09 * k),
            stamp(96 + 34 * k, 0.05 + 0.08 * k),
          )),
        ]);
      }
      // tier: heavy stamps speeding up over a low choir
      return mix(T, [
        [0, swell('sawtooth', { freq: 73.42, vowel: Q('a'), lpf: 1200, vib: 4.5, vibmod: 0.1, attack: 2.9, gain: 0.24 })],
        [0, swell('sawtooth', { freq: 110, vowel: Q('a'), lpf: 1300, vib: 4.5, vibmod: 0.1, attack: 2.8, gain: 0.16 })],
        [0, swell('white', { bpf: 280, bpq: 1.1, bpenv: 2.2, bpattack: 3.0, bpsustain: 1, attack: 2.95, gain: 0.28 })],
        [0, swell('sine', { freq: 65, penv: 8, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.22 })],
        ...pulsesL(T, [0.35, 0.95, 1.55, 2.1, 2.55, 2.9], (i, k) => stk(
          stamp(56 + 10 * k, 0.16 + 0.3 * k),
          paperSwish(0.12, 0.08 + 0.16 * k),
        )),
        ...pulsesL(T, accel(0.15, 3.0, 15), (i, k) => paperRustle(0.06, 0.04 + 0.06 * k)),
      ]);
    } },
  { id: 'reg_curtain', name: 'Registrar curtain of shots', desc: 'A curtain of falling paper shots: descending paper flutter, a shifting choir vowel and stamp impacts at the end.',
    len: 0.95, tail: 0.55, variants: 2, code: v => {
      const f = [1, 0.93][v];
      return mix(0.95, [
        [0, S('white', { bpf: 2600 * f, bpq: 1.3, bpenv: -2.2, bpsustain: 1, bpattack: 0.6, attack: 0.02, decay: 0.7, sustain: 0, tremolo: 26, tremolodepth: 0.5, gain: 0.42 })],
        [0, paperRustle(0.72, 0.3)],
        [0.02, choir(220 * f, 'a', 0.03, 0.7, 0.26)],
        [0.14, choir(174.61 * f, 'i', 0.03, 0.62, 0.2)],
        ...pulsesL(0.95, [0.12, 0.26, 0.4, 0.55, 0.68], (i, k) => stk(
          nz({ bpf: 1100 - 90 * i, bpq: 1.1, attack: 0.002, decay: 0.09, gain: 0.26 - 0.02 * i }),
          crk({ density: 1.4, bpf: 2100 - 150 * i, attack: 0.004, decay: 0.08, gain: 0.2 }),
        )),
        [0.74, stamp(106 * f, 0.42)],
        [0.74, plate(320, 0.25, 0.2, { fm: 2.2 })],
      ]);
    } },
  { id: 'reg_scan', name: 'Registrar scan beam', desc: 'A scanning beam: a nasal vowel tone sweeping down through fluttering paper and a cold harmonic halo.',
    len: 1.25, tail: 0.6, variants: 2, code: v => {
      const f = [1, 0.92][v];
      return mix(1.25, [
        [0, S('white', { bpf: 1700 * f, bpq: 2.4, bpenv: -2.0, bpsustain: 1, bpattack: 0.9, attack: 0.04, decay: 1.05, sustain: 0, gain: 0.32 })],
        [0, S('white', { bpf: 900 * f, bpq: 1.5, attack: 0.05, decay: 1.15, sustain: 0, tremolo: 19, tremolodepth: 0.45, gain: 0.28 })],
        [0, choir(196 * f, 'e', 0.05, 1.05, 0.28)],
        [0.25, choir(155.56 * f, 'o', 0.05, 0.9, 0.22)],
        [0, S('sine', { freq: 440 * f, penv: -7, pattack: 1.0, psustain: 1, attack: 0.05, decay: 1.1, sustain: 0, gain: 0.14 })],
        ...pulsesL(1.25, [0.1, 0.32, 0.54, 0.76, 0.98], i => glass((880 + 110 * i) * f, 0.22, 0.1)),
      ]);
    } },
  { id: 'reg_face', name: 'Registrar face shot', desc: 'A face of the record fired at the player: a short vowel bark, paper slap and heavy knock.',
    len: 0.55, tail: 0.32, variants: 3, code: v => {
      const f = [1, 0.92, 1.08][v];
      return mix(0.55, [
        [0, choir(184 * f, 'a', 0.015, 0.42, 0.45)],
        [0.06, choir(138 * f, 'u', 0.02, 0.34, 0.3)],
        [0, paperSwish(0.18, 0.36)],
        [0, stamp(125 * f, 0.46)],
        [0.02, glass(1568 * f, 0.12, 0.12)],
      ]);
    } },
  { id: 'reg_tier', name: 'Registrar tier crush', desc: 'A tier of the record slams down: fractured sub knock, paper deck burst, low choir stab and a rolling stamp.',
    len: 1.3, tail: 0.8, variants: 2, code: v => {
      const f = [1, 0.93][v];
      return mix(1.3, [
        [0, sbd(56 * f, { decay: 0.4, pdecay: 0.14, penv: 26, distort: 1.9, lpf: 1400, gain: 0.95 })],
        [0, paperSwish(0.45, 0.42)],
        [0, paperRustle(0.4, 0.34)],
        [0, choir(146.83 * f, 'a', 0.05, 0.8, 0.3)],
        [0.04, choir(196 * f, 'uh', 0.05, 0.7, 0.2)],
        [0.1, stamp(63 * f, 0.62, { decay: 0.3 })],
        [0.1, S('sine', { freq: 110 * f, fm: 2.2, fmh: 1.41, fmdecay: 0.3, fmsustain: 0, attack: 0.002, decay: 0.9, sustain: 0, gain: 0.34, ...room(0.4, 6) })],
        [0.18, crk({ density: 1.6, bpf: 1200, attack: 0.01, decay: 0.45, gain: 0.28 })],
      ]);
    } },
  { id: 'reg_open', name: 'The Registrar record opens', desc: 'The record opens: paper drawn in reverse, a heavy cover knock and a choir chord opening from "m" to "o".',
    len: 1.4, tail: 0.95, variants: 1, code: () => mix(1.4, [
      [0, S('white', { bpf: 2400, bpq: 1.1, bpenv: -2.0, bpsustain: 1, bpattack: 0.5, attack: 0.02, decay: 0.6, sustain: 0, gain: 0.36 })],
      [0, paperRustle(0.55, 0.3)],
      [0.35, stamp(75, 0.66, { decay: 0.3 })],
      [0.35, plate(220, 0.7, 0.24, { fm: 2.2, fmh: 1.41, ...room(0.4, 6) })],
      [0.2, choir(174.61, 'uh', 0.12, 1.0, 0.24)],
      [0.36, choir(261.63, 'o', 0.12, 0.95, 0.26)],
      [0.5, choir(311.13, 'a', 0.16, 0.85, 0.16)],
      [0.45, glass(880, 0.5, 0.14, room(0.4, 6))],
    ]) },
  { id: 'reg_hurt', name: 'Registrar takes a hit', desc: 'A struck Registrar: paper rips, a knocked body, and a falling "a-e" choir cry.',
    len: 0.48, tail: 0.32, variants: 3, code: v => {
      const f = [1, 0.92, 1.07][v];
      return mix(0.48, [
        [0, nz({ bpf: 1600 * f, bpq: 0.9, attack: 0.002, decay: 0.14, gain: 0.45 })],
        [0, crk({ density: 1.6, bpf: 2100 * f, decay: 0.16, gain: 0.3 })],
        [0, sbd(105 * f, { decay: 0.2, pdecay: 0.07, penv: 18, distort: 1.3, lpf: 1500, gain: 0.55 })],
        [0.01, choir(161 * f, 'a', 0.015, 0.36, 0.48)],
        [0.07, choir(244 * f, 'e', 0.015, 0.28, 0.3)],
        [0.02, plate(395 * f, 0.22, 0.2, { fm: 2.2 })],
      ]);
    } },
  { id: 'reg_clang', name: 'Registrar armour clang', desc: 'A blocked hit on the Registrar: paper flap, hard cover clack and a bright ring.',
    len: 0.42, tail: 0.28, variants: 3, code: v => {
      const f = [1, 0.93, 1.08][v];
      return mix(0.42, [
        [0, paperSwish(0.16, 0.34)],
        [0, sbd(154 * f, { decay: 0.18, pdecay: 0.06, penv: 16, distort: 1.2, lpf: 1600, gain: 0.55 })],
        [0.005, plate(395 * f, 0.34, 0.46, { fm: 2.8, ...room(0.3, 5) })],
        [0, nz({ bpf: 2400, bpq: 1.6, decay: 0.03, gain: 0.28 })],
      ]);
    } },
  { id: 'reg_phase', name: 'Registrar phase change', desc: 'The Registrar turns a page: a rising choir chord, reversed paper rush and a great knock that opens the next movement.',
    len: 2.2, tail: 0.75, variants: 1, code: () => mix(2.2, [
      [0, choir(164.81, 'o', 0.2, 1.8, 0.28, room(0.5, 8, 3600, 2800))],
      [0.15, choir(246.94, 'o', 0.25, 1.65, 0.24, room(0.5, 8, 3600, 2800))],
      [0.35, choir(329.63, 'a', 0.3, 1.5, 0.24, room(0.5, 8, 3600, 2800))],
      [0.55, choir(349.23, 'a', 0.35, 1.4, 0.16, room(0.5, 8, 3600, 2800))],
      [0.25, S('white', { bpf: 2000, bpq: 1.1, bpenv: 1.5, bpattack: 0.75, bpdecay: 0.3, attack: 0.08, decay: 1.1, sustain: 0, gain: 0.32 })],
      [0.3, paperRustle(0.8, 0.3)],
      [1.5, stamp(73, 0.9, { decay: 0.3 })],
      [1.5, sbd(73, { decay: 0.34, pdecay: 0.13, penv: 24, distort: 1.6, lpf: 1400, gain: 0.6 })],
      [1.5, S('sine', { freq: 146.83, fm: 2.2, fmh: 1.41, fmdecay: 0.35, fmsustain: 0, attack: 0.002, decay: 1.05, sustain: 0, gain: 0.3, ...room(0.48, 8) })],
      [1.55, choir(146.83, 'a', 0.04, 0.8, 0.24)],
      [1.55, choir(220, 'a', 0.05, 0.75, 0.2)],
      [1.6, paperSwish(0.35, 0.3)],
    ]) },
  { id: 'reg_die', name: 'Registrar defeated', desc: 'The record closes: a choir chord breaks apart in reverse, pages burst and fall, and a long fading series of knocks ends in paper.',
    len: 3.9, tail: 0.95, variants: 1, code: () => mix(4.2, [
      [0, choir(146.83, 'a', 0.05, 3.4, 0.32, room(0.55, 9, 3600, 2800))],
      [0, choir(220, 'a', 0.05, 3.3, 0.26, room(0.55, 9, 3600, 2800))],
      [0, choir(293.66, 'o', 0.08, 3.1, 0.24, room(0.55, 9, 3600, 2800))],
      [0.1, choir(311.13, 'u', 0.1, 2.8, 0.16, room(0.55, 9, 3600, 2800))],
      [0, stamp(68, 0.86, { decay: 0.35 })],
      [0, sbd(66, { decay: 0.42, pdecay: 0.15, penv: 26, distort: 1.8, lpf: 1400, gain: 0.7 })],
      [0.05, paperSwish(1.4, 0.36)],
      [0.1, paperRustle(1.6, 0.34, room(0.42, 7))],
      [0.25, S('white', { bpf: 2200, bpq: 1, bpenv: -2.4, bpsustain: 1, bpattack: 1.6, attack: 0.05, decay: 1.6, sustain: 0, gain: 0.3 })],
      ...pulsesL(4.2, [0.45, 0.85, 1.3, 1.8, 2.35, 2.9, 3.4], (i, k) => stk(
        sbd(86 - 7 * i, { decay: 0.26, pdecay: 0.09, penv: 16, distort: 1.2, lpf: 1300, gain: 0.4 - 0.04 * i, ...room(0.42, 7, 3000, 2400) }),
        paperSwish(0.26, 0.26 - 0.025 * i),
        paperRustle(0.22, 0.2 - 0.02 * i),
      )),
      [0.6, crk({ density: 1.5, bpf: 2000, attack: 0.05, decay: 2.4, gain: 0.26, ...room(0.4, 6) })],
    ]) },
];

// small helper for the Registrar's choir "ah" swell
function swirl(vowel, f, g) {
  return [0, swell('sawtooth', { freq: f, vowel: Q(vowel), lpf: 1700, vib: 4.5, vibmod: 0.12, attack: 2.9, gain: g })];
}

// =================================================================================================
// The Clerk: smaller stamps, ticking, typewriter-like paper
// =================================================================================================
const clack = (f, g, extra = {}) => stk(
  S('square', { freq: 600 * f, decay: 0.02, sustain: 0, hpf: 900, lpf: 4600, gain: g * 0.55, ...extra }),
  nz({ bpf: 2200 * f, bpq: 1.5, attack: 0.001, decay: 0.026, gain: g * 1.1, ...extra }),
  sbd(168 * f, { decay: 0.05, pdecay: 0.025, penv: 12, distort: 1, lpf: 1800, gain: g * 0.7, ...extra }),
);
const tick = (f, g, extra = {}) => stk(
  S('square', { freq: 2200 * f, decay: 0.009, sustain: 0, hpf: 1500, lpf: 5200, gain: g, ...extra }),
  nz({ bpf: 3600 * f, bpq: 2, attack: 0.001, decay: 0.008, gain: g * 0.8, ...extra }),
);
const hush = (f, vowel, a, d, g, extra = {}) => S('sawtooth', {
  freq: f, vowel: Q(vowel), lpf: 1500, attack: a, decay: d, sustain: 0, vib: 4.5, vibmod: 0.07, gain: g, ...extra,
});
const bellDing = (f, d, g, extra = {}) => S('sine', { freq: f, fm: 3, fmh: 3.51, fmdecay: d * 0.5, fmsustain: 0, attack: 0.001, decay: d, sustain: 0, gain: g, ...extra });

const clerk = [
  { id: 'clerk_wake', name: 'The Clerk wakes', desc: 'A small office bell dings, typebars start clacking, clockwork ticks up to speed, and two thin voices wake under a stamp.',
    len: 2.3, tail: 0.65, variants: 1, code: () => mix(2.3, [
      [0, paperSwish(0.45, 0.3)],
      [0.05, bellDing(1174.66, 0.6, 0.3, room(0.42, 7))],
      [0.1, clack(1, 0.42)],
      [0.14, hush(220, 'e', 0.4, 1.35, 0.22, room(0.42, 7))],
      [0.8, hush(293.66, 'a', 0.45, 1.25, 0.16, room(0.42, 7))],
      ...pulsesL(2.3, accel(0.22, 1.9, 18, 1.7), (i, k) => tick(0.8 + 0.6 * k, 0.09 + 0.08 * k)),
      ...pulsesL(2.3, [0.45, 0.7, 0.93, 1.15, 1.35, 1.52, 1.68], (i, k) => clack(0.85 + 0.25 * k, 0.12 + 0.12 * k)),
      [1.25, stamp(78, 0.34)],
      [1.35, paperSwish(0.3, 0.24)],
      [1.72, bellDing(880, 0.55, 0.24, room(0.42, 7))],
      [1.78, clack(0.9, 0.3)],
    ]) },
  { id: 'clerk_tele', name: 'The Clerk telegraphs', desc: 'Four shaped small-office windups: ticking and fluttering paper, a clockwork scan, accelerating typebar clacks, or rising desk stamps.',
    len: 3.3, tail: 0.45, variants: 4, shaped: true, code: v => {
      const T = 3.3;
      const thin = (f, vowel, g, a = 2.95) => swell('sawtooth', { freq: f, vowel: Q(vowel), lpf: 1500, vib: 4.5, vibmod: 0.07, attack: a, gain: g });
      if (v === 0) {
        // curtain: ticking clock and fluttering page slips accelerating
        return mix(T, [
          [0, thin(220, 'e', 0.14)],
          [0, swell('white', { bpf: 700, bpq: 1, bpenv: 2.5, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.2 })],
          [0, swell('sine', { freq: 330, penv: 10, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.13 })],
          ...pulsesL(T, accel(0.15, 3.1, 26, 1.65), (i, k) => tick(0.8 + 0.8 * k, 0.08 + 0.09 * k)),
          ...pulsesL(T, accel(0.25, 3.05, 14, 1.8), (i, k) => stk(
            nz({ bpf: 900 + 1100 * k, bpq: 1.3, bpenv: 1.6, bpattack: 0.02, bpdecay: 0.08, attack: 0.01, decay: 0.11, gain: 0.06 + 0.1 * k }),
            crk({ density: 1.5, bpf: 2400 + 800 * k, decay: 0.08, gain: 0.05 + 0.07 * k }),
          )),
        ]);
      }
      if (v === 1) {
        // scan: clockwork scan beam, ticking evenly faster
        return mix(T, [
          [0, thin(293.66, 'i', 0.14)],
          [0, swell('sine', { freq: 440, penv: 14, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.13 })],
          [0, swell('white', { bpf: 1900, bpq: 2.6, bpenv: 1.7, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.17 })],
          [0, swell('square', { freq: 880, penv: 7, pattack: 3.1, psustain: 1, lpf: 2600, attack: 2.95, gain: 0.06 })],
          ...pulsesL(T, accel(0.12, 3.1, 28, 1.6), (i, k) => tick(0.9 + 0.9 * k, 0.07 + 0.08 * k)),
          ...pulsesL(T, accel(0.4, 3.05, 9), (i, k) => glass(1174.66 + 660 * k, 0.14, 0.05 + 0.08 * k)),
        ]);
      }
      if (v === 2) {
        // face: typebars stuttering faster, thin voices stacking
        return mix(T, [
          [0, thin(174.61, 'a', 0.15)],
          [0.7, thin(220, 'e', 0.12, 2.25)],
          [1.5, thin(261.63, 'i', 0.1, 1.45)],
          [0, swell('white', { bpf: 500, bpq: 1, bpenv: 2.3, bpattack: 3.0, bpsustain: 1, attack: 2.95, gain: 0.2 })],
          [0, swell('sine', { freq: 220, penv: 9, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.12 })],
          ...pulsesL(T, accel(0.15, 3.1, 16, 1.75), (i, k) => clack(0.82 + 0.4 * k, 0.1 + 0.16 * k)),
          ...pulsesL(T, accel(0.35, 3.0, 11), (i, k) => tick(1.1 + 0.6 * k, 0.06 + 0.06 * k)),
        ]);
      }
      // tier: small stamps building over paper feed and a low thin hush
      return mix(T, [
        [0, thin(146.83, 'o', 0.18)],
        [0, thin(220, 'o', 0.12)],
        [0, swell('white', { bpf: 300, bpq: 1.1, bpenv: 2.2, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.24 })],
        [0, swell('sine', { freq: 73.42, penv: 8, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.2 })],
        ...pulsesL(T, [0.35, 0.85, 1.35, 1.8, 2.2, 2.55, 2.85], (i, k) => stk(
          stamp(66 + 16 * k, 0.16 + 0.32 * k),
          paperSwish(0.1, 0.07 + 0.12 * k),
        )),
        ...pulsesL(T, accel(0.15, 3.0, 20, 1.65), (i, k) => tick(0.8 + 0.8 * k, 0.06 + 0.07 * k)),
      ]);
    } },
  { id: 'clerk_curtain', name: 'Clerk curtain of shots', desc: 'A rapid cascade of tiny stamped paper slips fluttering down with a short, thin "a" hush.',
    len: 0.9, tail: 0.5, variants: 2, code: v => {
      const f = [1, 0.94][v];
      return mix(0.9, [
        [0, S('white', { bpf: 2400 * f, bpq: 1.2, bpenv: -2.0, bpsustain: 1, bpattack: 0.5, attack: 0.02, decay: 0.65, sustain: 0, tremolo: 28, tremolodepth: 0.5, gain: 0.36 })],
        [0, paperRustle(0.7, 0.28)],
        [0.02, hush(220 * f, 'a', 0.02, 0.55, 0.24)],
        ...pulsesL(0.9, [0.08, 0.16, 0.24, 0.33, 0.42, 0.52, 0.63], (i) => stk(
          clack((1.05 - 0.06 * i) * f, 0.2 - 0.015 * i),
          paperSwish(0.08, 0.14),
        )),
        [0.68, stamp(104 * f, 0.34)],
      ]);
    } },
  { id: 'clerk_scan', name: 'Clerk scan beam', desc: 'A thin clockwork scan: ticking ticks quicken through a narrow vowel tone and small glass blips.',
    len: 1.1, tail: 0.55, variants: 2, code: v => {
      const f = [1, 0.93][v];
      return mix(1.1, [
        [0, S('white', { bpf: 1900 * f, bpq: 2.4, bpenv: -1.9, bpsustain: 1, bpattack: 0.8, attack: 0.03, decay: 0.9, sustain: 0, gain: 0.3 })],
        [0, hush(261.63 * f, 'i', 0.04, 0.85, 0.26)],
        [0.2, hush(196 * f, 'e', 0.05, 0.75, 0.2)],
        [0, S('sine', { freq: 523.25 * f, penv: -6, pattack: 0.85, psustain: 1, attack: 0.04, decay: 0.95, sustain: 0, gain: 0.12 })],
        ...pulsesL(1.1, [0.05, 0.15, 0.25, 0.34, 0.43, 0.52, 0.6, 0.68, 0.76, 0.84], i => tick((0.9 + 0.07 * i) * f, 0.16)),
        ...pulsesL(1.1, [0.12, 0.36, 0.6, 0.82], i => glass((1046.5 + 220 * i) * f, 0.18, 0.08)),
      ]);
    } },
  { id: 'clerk_face', name: 'Clerk face shot', desc: 'A short typebar clack with a thin falling vowel spit and a small bell tick.',
    len: 0.4, tail: 0.26, variants: 3, code: v => {
      const f = [1, 0.92, 1.08][v];
      return mix(0.4, [
        [0, clack(1.1 * f, 0.5)],
        [0, hush(220 * f, 'a', 0.01, 0.22, 0.36)],
        [0.03, hush(277.18 * f, 'e', 0.01, 0.18, 0.2)],
        [0, paperSwish(0.12, 0.26)],
        [0.02, bellDing(1760 * f, 0.12, 0.14)],
      ]);
    } },
  { id: 'clerk_tier', name: 'Clerk tier crush', desc: 'A desk stamp slams: tight heavy knock, paper burst and a thin choir stab, smaller and drier than the Registrar\'s.',
    len: 1.05, tail: 0.6, variants: 2, code: v => {
      const f = [1, 0.93][v];
      return mix(1.05, [
        [0, sbd(74 * f, { decay: 0.32, pdecay: 0.11, penv: 24, distort: 1.7, lpf: 1500, gain: 0.85 })],
        [0, paperSwish(0.36, 0.36)],
        [0, paperRustle(0.32, 0.28)],
        [0, hush(174.61 * f, 'a', 0.03, 0.62, 0.28)],
        [0.02, hush(261.63 * f, 'uh', 0.04, 0.55, 0.18)],
        [0.06, stamp(72 * f, 0.52, { decay: 0.26 })],
        [0.12, crk({ density: 1.5, bpf: 1500, attack: 0.01, decay: 0.35, gain: 0.24 })],
        [0.08, bellDing(880 * f, 0.35, 0.12)],
      ]);
    } },
  { id: 'clerk_open', name: 'The Clerk record opens', desc: 'A filing drawer slides open with rising paper, a latch clicks, and a small two-note office bell rings over a soft hush.',
    len: 1.25, tail: 0.8, variants: 1, code: () => mix(1.25, [
      [0, S('white', { bpf: 2000, bpq: 1, bpenv: -1.8, bpsustain: 1, bpattack: 0.4, attack: 0.02, decay: 0.5, sustain: 0, gain: 0.32 })],
      [0, paperRustle(0.45, 0.28)],
      [0.32, clack(0.9, 0.34)],
      [0.32, hush(196, 'uh', 0.08, 0.75, 0.22)],
      [0.42, hush(261.63, 'o', 0.08, 0.7, 0.22)],
      [0.4, bellDing(1046.5, 0.55, 0.24, room(0.35, 6))],
      [0.52, bellDing(1318.51, 0.5, 0.18, room(0.35, 6))],
    ]) },
  { id: 'clerk_clang', name: 'Clerk armour clang', desc: 'A blocked hit on the Clerk: a bright small desk-bell clack with a typebar snap and paper flap.',
    len: 0.34, tail: 0.22, variants: 3, code: v => {
      const f = [1, 0.93, 1.08][v];
      return mix(0.34, [
        [0, plate(820 * f, 0.26, 0.38, { fm: 2.4, ...room(0.28, 5) })],
        [0, clack(0.9 * f, 0.3)],
        [0, paperSwish(0.1, 0.24)],
        [0.004, S('square', { freq: 1800 * f, decay: 0.012, sustain: 0, hpf: 1200, lpf: 5200, gain: 0.18 })],
      ]);
    } },
  { id: 'clerk_burst', name: 'Clerk hit burst', desc: 'A small hit burst for the Clerk: paper rip, typebar clack and a tiny dull body knock.',
    len: 0.55, tail: 0.35, variants: 4, code: v => {
      const f = [1, 0.88, 1.12, 0.94][v];
      return mix(0.55, [
        [0, crk({ density: 1.9, bpf: 1700 * f, attack: 0.004, decay: 0.28, gain: 0.4 })],
        [0, nz({ bpf: 2100 * f, bpq: 1.2, attack: 0.002, decay: 0.12, gain: 0.34 })],
        [0, clack(1.1 * f, 0.38)],
        [0, sbd(128 * f, { decay: 0.16, pdecay: 0.06, penv: 16, distort: 1.2, lpf: 1500, gain: 0.42 })],
        [0.02, plate(520 * f, 0.16, 0.16, { fm: 2.4 })],
      ]);
    } },
  { id: 'clerk_hurt', name: 'Clerk takes a hit', desc: 'Paper tears, a typebar clacks, and a thin startled vowel falls.',
    len: 0.46, tail: 0.3, variants: 3, code: v => {
      const f = [1, 0.92, 1.07][v];
      return mix(0.46, [
        [0, nz({ bpf: 1900 * f, bpq: 0.9, attack: 0.002, decay: 0.12, gain: 0.4 })],
        [0, crk({ density: 1.7, bpf: 2300 * f, decay: 0.14, gain: 0.28 })],
        [0, clack(1.05 * f, 0.36)],
        [0.01, hush(220 * f, 'a', 0.012, 0.3, 0.4)],
        [0.06, hush(293.66 * f, 'e', 0.015, 0.24, 0.22)],
        [0, sbd(112 * f, { decay: 0.16, pdecay: 0.06, penv: 16, distort: 1.2, lpf: 1400, gain: 0.42 })],
      ]);
    } },
  { id: 'clerk_phase', name: 'Clerk phase change', desc: 'The Clerk winds faster: ticking clockwork accelerates, thin "o-a" voices swell, and a desk stamp starts the second phase.',
    len: 2.12, tail: 0.8, variants: 1, code: () => mix(2.12, [
      [0, swell('sawtooth', { freq: 196, vowel: Q('o'), lpf: 1600, vib: 4.5, vibmod: 0.1, attack: 1.35, decay: 0.05, sustain: 0.6, release: 0.1, gain: 0.2 })],
      [0.2, swell('sawtooth', { freq: 261.63, vowel: Q('a'), lpf: 1600, vib: 4.5, vibmod: 0.1, attack: 1.15, decay: 0.05, sustain: 0.6, release: 0.1, gain: 0.18 })],
      [0, S('white', { bpf: 600, bpq: 1, bpenv: 2.3, bpattack: 1.3, bpdecay: 0.25, attack: 0.08, decay: 1.35, sustain: 0, gain: 0.28 })],
      ...pulsesL(2.12, accel(0.05, 1.38, 30, 1.6), (i, k) => tick(0.75 + 0.9 * k, 0.07 + 0.09 * k)),
      ...pulsesL(2.12, accel(0.18, 1.34, 12, 1.8), (i, k) => clack(0.8 + 0.4 * k, 0.1 + 0.16 * k)),
      [1.45, stamp(70, 0.8, { decay: 0.3 })],
      [1.45, sbd(70, { decay: 0.28, pdecay: 0.11, penv: 24, distort: 1.6, lpf: 1400, gain: 0.56 })],
      [1.45, bellDing(880, 0.55, 0.24, room(0.4, 6))],
      [1.5, paperSwish(0.35, 0.3)],
    ]) },
  { id: 'clerk_die', name: 'Clerk defeated', desc: 'The office winds down: a burst of paper and typebar clacks, cascading stamps, falling desk bells, a fading hush and a final thud.',
    len: 3.75, tail: 0.95, variants: 1, code: () => mix(3.9, [
      [0, sbd(66, { decay: 0.36, pdecay: 0.13, penv: 24, distort: 1.7, lpf: 1400, gain: 0.72 })],
      [0, clack(1, 0.5)],
      [0, paperSwish(1.0, 0.34)],
      [0, paperRustle(1.2, 0.32, room(0.42, 7))],
      [0.05, hush(220, 'a', 0.08, 2.6, 0.24, room(0.45, 8))],
      [0.3, hush(164.81, 'o', 0.1, 2.4, 0.22, room(0.45, 8))],
      [0.6, hush(293.66, 'u', 0.15, 2.1, 0.14, room(0.45, 8))],
      ...pulsesL(3.9, [0.2, 0.4, 0.62, 0.86, 1.12, 1.4, 1.72, 2.08, 2.48, 2.9], (i, k) => stk(
        clack((1.0 - 0.03 * i), 0.26 - 0.018 * i),
        i % 2 === 0 ? paperSwish(0.12, 0.16) : stamp(90 - 4 * i, 0.16 + 0.02 * i),
      )),
      ...pulsesL(3.9, [0.25, 0.7, 1.25, 1.9, 2.6], (i) => bellDing([1174.66, 1046.5, 880, 739.99, 587.33][i], 0.9, 0.2 - 0.025 * i, room(0.45, 7))),
      [2.95, sbd(78, { decay: 0.3, pdecay: 0.11, penv: 18, distort: 1.2, lpf: 1200, gain: 0.5, ...room(0.4, 6) })],
      [3.05, paperSwish(0.5, 0.24)],
      [3.04, crk({ density: 1.2, bpf: 1800, attack: 0.05, decay: 0.55, gain: 0.18 })],
    ]) },
];

// =================================================================================================
// The Weighmaster: sheet-metal scale pans, coal, stone
// =================================================================================================
const pan = (f, d, g, extra = {}) => S('sine', {
  freq: f, fm: 3.6, fmh: 2.31, fmdecay: d * 0.35, fmsustain: 0,
  attack: 0.001, decay: d, sustain: 0, gain: g, ...extra,
});
const panRattle = (d, g, extra = {}) => nz({ bpf: 1900, bpq: 3, attack: 0.004, decay: d, gain: g, ...extra });
const coal = (d, g, extra = {}) => stk(
  crk({ density: 1.9, bpf: 1800, attack: 0.02, decay: d, gain: g, ...extra }),
  S('pink', { bpf: 700, bpq: 0.8, attack: 0.02, decay: d, sustain: 0, gain: g * 0.7, ...extra }),
);
const stone = (f, g, extra = {}) => stk(
  sbd(f, { decay: 0.35, pdecay: 0.12, penv: 20, distort: 1.8, lpf: 1400, gain: g, ...extra }),
  S('brown', { bpf: 190, bpq: 0.7, attack: 0.002, decay: 0.4, sustain: 0, gain: g * 0.45, ...extra }),
);

const weigh = [
  { id: 'weigh_wake', name: 'The Weighmaster wakes', desc: 'Empty scale pans clatter on their chains, coal pours, a stone foot slams and a low bell marks the weighing.',
    len: 2.3, tail: 0.65, variants: 1, code: () => mix(2.3, [
      [0, pan(520, 0.5, 0.34)],
      [0.02, panRattle(0.3, 0.3)],
      [0.08, pan(780, 0.45, 0.3)],
      [0.2, pan(440, 0.5, 0.3)],
      [0.32, pan(610, 0.4, 0.25)],
      [0.15, chain(0.6, 0.32)],
      [0.4, S(dur('crackle', 0.46), { density: 1.9, bpf: 1700, attack: 0.05, decay: 0.15, sustain: 0.55, release: 0.15, gain: 0.36 })],
      [0.4, S(dur('pink', 0.46), { bpf: 700, bpq: 0.8, attack: 0.05, decay: 0.15, sustain: 0.5, release: 0.15, gain: 0.26 })],
      [0.45, S(dur('sawtooth', 0.46), { freq: 70, penv: 8, pattack: 1.0, psustain: 1, lpf: 800, attack: 0.15, decay: 0.15, sustain: 0.5, release: 0.15, gain: 0.24 })],
      [1.15, stone(62, 0.8, { decay: 0.28 })],
      [1.15, ironToll(98, 1.05, 0.3)],
      [1.35, pan(560, 0.45, 0.3)],
      [1.48, pan(840, 0.4, 0.25)],
      [1.6, pan(470, 0.45, 0.25)],
      [1.7, chain(0.4, 0.25)],
      [1.7, S('white', { bpf: 400, bpq: 1, bpenv: -1.8, bpsustain: 1, bpattack: 0.8, attack: 0.05, decay: 0.65, sustain: 0, gain: 0.2 })],
    ]) },
  { id: 'weigh_tele', name: 'The Weighmaster telegraphs', desc: 'Three shaped windups: rattling scale pans on tightening chains, a rising coal pour and grinding stone, or a groaning stone beam with accelerating pan strikes.',
    len: 3.3, tail: 0.45, variants: 3, shaped: true, code: v => {
      const T = 3.3;
      if (v === 0) {
        // pans: rattling sheet-metal pans, chain tension
        return mix(T, [
          [0, swell('sawtooth', { freq: 88, penv: 10, pattack: 3.1, psustain: 1, lpf: 1000, distort: 1.2, attack: 2.95, gain: 0.16 })],
          [0, swell('white', { bpf: 1400, bpq: 3, bpenv: 2.6, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.2 })],
          [0, swell('sine', { freq: 55, penv: 8, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.24 })],
          [0, swell('crackle', { density: 1.8, hpf: 1100, attack: 2.95, gain: 0.2 })],
          ...pulsesL(T, accel(0.2, 3.05, 18, 1.7), (i, k) => stk(
            pan(430 + 360 * k, 0.16, 0.08 + 0.13 * k),
            panRattle(0.06, 0.06 + 0.08 * k),
          )),
          ...pulsesL(T, accel(0.5, 3.0, 8), (i, k) => chain(0.18, 0.1 + 0.1 * k)),
        ]);
      }
      if (v === 1) {
        // coal: pouring coal over grinding stone
        return mix(T, [
          [0, swell('crackle', { density: 2.0, bpf: 1700, attack: 2.95, gain: 0.32 })],
          [0, swell('pink', { bpf: 650, bpq: 0.8, bpenv: 1.6, bpattack: 3.0, bpsustain: 1, attack: 2.9, gain: 0.28 })],
          [0, swell('sawtooth', { freq: 60, penv: 10, pattack: 3.1, psustain: 1, fm: 1.5, fmh: 4.13, bpf: 900, bpq: 2.5, attack: 2.95, gain: 0.22 })],
          [0, swell('white', { bpf: 900, bpq: 2.5, bpenv: 2.2, bpattack: 3.0, bpsustain: 1, attack: 2.95, gain: 0.16 })],
          [0, swell('white', { bpf: 280, bpq: 1.1, bpenv: 2.6, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.24 })],
          ...pulsesL(T, accel(0.25, 3.05, 12, 1.8), (i, k) => stone(46 + 26 * k, 0.08 + 0.11 * k, { decay: 0.14, penv: 16 })),
          ...pulsesL(T, accel(0.4, 3.0, 9), (i, k) => pan(380 + 320 * k, 0.14, 0.05 + 0.1 * k)),
        ]);
      }
      // beam and stone: scale beam groans under load, pans ring faster
      return mix(T, [
        [0, swell('sawtooth', { freq: 55, penv: 12, pattack: 3.1, psustain: 1, lpf: 650, distort: 1.6, attack: 2.95, gain: 0.26 })],
        [0, swell('white', { bpf: 220, bpq: 1.2, bpenv: 3.0, bpattack: 3.1, bpsustain: 1, attack: 2.95, gain: 0.26 })],
        [0, swell('sine', { freq: 880, fm: 0.6, fmh: 7.02, penv: 8, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.08 })],
        [0, swell('crackle', { density: 1.7, hpf: 900, attack: 2.95, gain: 0.22 })],
        ...pulsesL(T, accel(0.3, 3.05, 14), (i, k) => stk(
          pan(520 + 470 * k, 0.12, 0.06 + 0.11 * k),
          panRattle(0.05, 0.05 + 0.07 * k),
        )),
        ...pulsesL(T, accel(0.5, 3.0, 8, 2.0), (i, k) => stone(52 + 18 * k, 0.1 + 0.1 * k, { decay: 0.12, penv: 16 })),
      ]);
    } },
  { id: 'weigh_clang', name: 'Weighmaster armour clang', desc: 'A blocked hit on a sheet-metal scale pan: bright rattling clang and a stone knock underneath.',
    len: 0.46, tail: 0.3, variants: 3, code: v => {
      const f = [1, 0.93, 1.08][v];
      return mix(0.46, [
        [0, pan(480 * f, 0.4, 0.5, { ...room(0.32, 5) })],
        [0, pan(760 * f, 0.26, 0.3)],
        [0, panRattle(0.2, 0.36)],
        [0, sbd(120 * f, { decay: 0.16, pdecay: 0.06, penv: 16, distort: 1.2, lpf: 1400, gain: 0.55 })],
        [0.01, crk({ density: 1.4, bpf: 1600, decay: 0.1, gain: 0.22 })],
      ]);
    } },
  { id: 'weigh_crush', name: 'Weighmaster crush', desc: 'A stone slab and pan slam down: deep stone sub, brown roar, cascading pans and a scatter of coal.',
    len: 1.5, tail: 1.0, variants: 2, code: v => {
      const f = [1, 0.93][v];
      return mix(1.5, [
        [0, sbd(58 * f, { decay: 0.5, pdecay: 0.18, penv: 28, distort: 2.1, lpf: 1400, gain: 1 })],
        [0, S('brown', { bpf: 200, bpq: 0.8, attack: 0.002, decay: 0.5, sustain: 0, gain: 0.55 })],
        [0, nz({ bpf: 1300 * f, bpq: 0.9, attack: 0.002, decay: 0.2, gain: 0.46 })],
        [0, pan(410 * f, 0.7, 0.34, room(0.35, 6))],
        [0.06, pan(620 * f, 0.5, 0.28)],
        [0.15, pan(330 * f, 0.6, 0.26)],
        [0.26, pan(780 * f, 0.4, 0.22)],
        [0.04, crk({ density: 1.9, bpf: 1700, attack: 0.01, decay: 0.7, gain: 0.36 })],
        [0.4, S('white', { bpf: 800, bpq: 1.2, bpenv: -2.0, bpsustain: 1, bpattack: 0.5, decay: 0.5, gain: 0.22 })],
      ]);
    } },
  { id: 'weigh_burst', name: 'Weighmaster hit burst', desc: 'A hit burst on the Weighmaster: pan clink, small stone knock and a handful of coal grit.',
    len: 0.55, tail: 0.36, variants: 4, code: v => {
      const f = [1, 0.88, 1.12, 0.94][v];
      return mix(0.55, [
        [0, pan(690 * f, 0.28, 0.36)],
        [0, panRattle(0.12, 0.26)],
        [0, sbd(122 * f, { decay: 0.18, pdecay: 0.07, penv: 16, distort: 1.3, lpf: 1500, gain: 0.46 })],
        [0.01, coal(0.3, 0.26)],
        [0.02, stone(90 * f, 0.2, { decay: 0.18 })],
      ]);
    } },
  { id: 'weigh_hurt', name: 'Weighmaster takes a hit', desc: 'A struck Weighmaster: pan clang, stone body knock, a low groan and coal rattling inside.',
    len: 0.52, tail: 0.34, variants: 3, code: v => {
      const f = [1, 0.92, 1.08][v];
      return mix(0.52, [
        [0, pan(400 * f, 0.36, 0.48, { ...room(0.32, 5) })],
        [0, panRattle(0.16, 0.3)],
        [0, sbd(98 * f, { decay: 0.22, pdecay: 0.08, penv: 20, distort: 1.5, lpf: 1400, gain: 0.62 })],
        [0.02, S('sawtooth', { freq: 82 * f, penv: -8, pattack: 0.18, psustain: 1, lpf: 850, distort: 1.3, attack: 0.012, decay: 0.3, sustain: 0, gain: 0.26 })],
        [0.02, coal(0.26, 0.26)],
        [0.03, stone(86 * f, 0.26, { decay: 0.2 })],
      ]);
    } },
  { id: 'weigh_phase', name: 'Weighmaster phase change', desc: 'The scale beam groans under a rising load, pans clatter and coal pours, then a stone-and-bell slam resets the balance.',
    len: 2.2, tail: 0.75, variants: 1, code: () => mix(2.2, [
      [0, S(dur('sawtooth', 0.58), { freq: 65, penv: 12, pattack: 1.1, psustain: 1, lpf: 750, distort: 1.5, attack: 0.18, decay: 0.15, sustain: 0.6, release: 0.15, gain: 0.34 })],
      [0.05, chain(0.65, 0.32)],
      ...pulsesL(2.2, accel(0.12, 1.32, 13), (i, k) => stk(
        pan(420 + 400 * k, 0.12, 0.1 + 0.1 * k),
        panRattle(0.05, 0.06 + 0.07 * k),
      )),
      [0.4, S(dur('crackle', 0.38), { density: 1.9, bpf: 1700, attack: 0.05, decay: 0.15, sustain: 0.5, release: 0.15, gain: 0.34 })],
      [0.4, S('white', { bpf: 300, bpq: 1.1, bpenv: 2.6, bpattack: 0.85, bpdecay: 0.25, attack: 0.08, decay: 1.05, sustain: 0, gain: 0.3 })],
      [1.45, stone(60, 0.9, { decay: 0.32 })],
      [1.45, ironToll(73.42, 1.0, 0.42)],
      [1.47, pan(390, 0.4, 0.34)],
      [1.53, pan(620, 0.4, 0.28)],
      [1.6, pan(520, 0.4, 0.24)],
      [1.47, coal(0.3, 0.32)],
    ]) },
  { id: 'weigh_die', name: 'Weighmaster defeated', desc: 'The weighing breaks: a stone collapse, pans crashing down one by one ever lower, coal pouring away, a toll and a final slam.',
    len: 4.0, tail: 0.95, variants: 1, code: () => mix(4.25, [
      [0, stone(62, 1.0)],
      [0, nz({ bpf: 1500, bpq: 0.8, decay: 0.22, gain: 0.48 })],
      [0, pan(460, 0.8, 0.36, room(0.42, 7))],
      [0.05, coal(1.1, 0.34, room(0.32, 6))],
      [0.1, ironToll(73.42, 3.4, 0.42, room(0.55, 9, 2800, 1900))],
      ...pulsesL(4.25, [0.2, 0.42, 0.68, 0.98, 1.32, 1.7, 2.12, 2.58, 3.05, 3.5], (i, k) => stk(
        pan(820 - 52 * i, 0.4, 0.28 - 0.02 * i, { ...room(0.36, 6) }),
        panRattle(0.12, 0.22 - 0.017 * i),
        i % 2 === 0 ? stone(80 - 3 * i, 0.22 - 0.015 * i, { decay: 0.2 }) : coal(0.22, 0.18),
      )),
      [0.3, S('sawtooth', { freq: 80, penv: -10, pattack: 2.2, psustain: 1, lpf: 800, distort: 1.4, attack: 0.05, decay: 2.0, sustain: 0, gain: 0.24 })],
      [1.8, stone(52, 0.82)],
      [1.8, S('brown', { bpf: 180, bpq: 0.8, attack: 0.002, decay: 0.6, sustain: 0, gain: 0.42 })],
      [2.0, crk({ density: 1.7, bpf: 1000, attack: 0.02, decay: 1.7, gain: 0.32, ...room(0.42, 7) })],
      [2.6, S('white', { bpf: 700, bpq: 1.1, bpenv: -2.2, bpsustain: 1, bpattack: 1.4, attack: 0.05, decay: 1.4, sustain: 0, gain: 0.2 })],
    ]) },
];

// =================================================================================================
// The Matron: needles, spools, thread snapping, cradle creak
// =================================================================================================
const needle = (f, g, d = 0.09, extra = {}) => stk(
  S('sine', { freq: f, fm: 3.2, fmh: 3.51, fmdecay: 0.025, fmsustain: 0, attack: 0.001, decay: d, sustain: 0, gain: g, ...extra }),
  nz({ bpf: 4200, bpq: 3, attack: 0.001, decay: 0.014, gain: g * 0.5, ...extra }),
);
const spool = (f, g, extra = {}) => stk(
  S('square', { freq: 420 * f, decay: 0.018, sustain: 0, hpf: 600, lpf: 3500, gain: g * 0.6, ...extra }),
  sbd(190 * f, { decay: 0.04, pdecay: 0.02, penv: 10, distort: 1, lpf: 1800, gain: g * 0.6, ...extra }),
  plate(700 * f, 0.06, g * 0.35, { fm: 2.4, ...extra }),
);
const threadSnap = (f, g, extra = {}) => stk(
  nz({ bpf: 4200 * f, bpq: 3.5, attack: 0.001, decay: 0.024, gain: g, ...extra }),
  S('sine', { freq: 1900 * f, fm: 1.8, fmh: 3.51, fmdecay: 0.02, fmsustain: 0, attack: 0.001, decay: 0.12, sustain: 0, gain: g * 0.45, ...extra }),
  S('sine', { freq: 760 * f, penv: -9, pattack: 0.06, psustain: 1, attack: 0.002, decay: 0.14, sustain: 0, gain: g * 0.3, ...extra }),
);
const creak = (f, frac, g, extra = {}) => stk(
  S(dur('sawtooth', frac), {
    freq: f, fm: 1.5, fmh: 4.13, bpf: 1300, bpq: 3, penv: 6, pattack: 0.9, psustain: 1,
    lpf: 1600, attack: 0.05, decay: 0.3, sustain: 0.5, release: 0.12, gain: g, ...extra,
  }),
  S(dur('pink', frac), { bpf: 1300, bpq: 3, attack: 0.05, decay: 0.3, sustain: 0.5, release: 0.12, gain: g * 0.45 }),
);

const matron = [
  { id: 'matron_wake', name: 'The Matron wakes', desc: 'Sewing-floor spools tick into motion, a cradle creaks, needle pings ring, thread snaps, and a muffled thump settles into a low hum.',
    len: 2.3, tail: 0.65, variants: 1, code: () => mix(2.3, [
      [0, creak(66, 0.32, 0.35, room(0.42, 7))],
      [0.05, spool(1, 0.25)],
      ...pulsesL(2.3, accel(0.15, 1.85, 20, 1.7), (i, k) => spool(0.85 + 0.4 * k, 0.1 + 0.1 * k)),
      [0.35, needle(2637, 0.22)],
      [0.5, threadSnap(1, 0.25)],
      [0.75, creak(74, 0.22, 0.3)],
      [0.9, S(dur('sawtooth', 0.38), { freq: 185, lpf: 1200, tremolo: 14, tremolodepth: 0.5, attack: 0.25, decay: 0.05, sustain: 0.6, release: 0.15, gain: 0.16 })],
      [1.2, needle(3520, 0.2)],
      [1.35, spool(1.2, 0.28)],
      [1.55, needle(2637, 0.18)],
      [1.68, spool(0.9, 0.22)],
      [1.72, sbd(86, { decay: 0.2, pdecay: 0.08, penv: 16, distort: 1.2, lpf: 1200, gain: 0.52 })],
      [1.75, plate(220, 0.4, 0.26, { fm: 2.2, fmh: 1.41, ...room(0.4, 6) })],
      [1.77, threadSnap(0.8, 0.2)],
    ]) },
  { id: 'matron_tele', name: 'The Matron telegraphs', desc: 'Three shaped windups: a rising cradle creak with quickening spools, a tightening thread whine with needle ratchets, or thread snaps and spool shakes growing into a snap.',
    len: 3.3, tail: 0.45, variants: 3, shaped: true, code: v => {
      const T = 3.3;
      if (v === 0) {
        // cradle creak and spool ticks
        return mix(T, [
          [0, swell('sawtooth', { freq: 58, penv: 12, pattack: 3.1, psustain: 1, fm: 1.5, fmh: 4.13, bpf: 1200, bpq: 3, attack: 2.95, gain: 0.3 })],
          [0, swell('pink', { bpf: 1200, bpq: 3, bpenv: 1.8, bpattack: 3.0, bpsustain: 1, attack: 2.95, gain: 0.16 })],
          [0, swell('pink', { bpf: 500, bpq: 1, bpenv: 2.3, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.22 })],
          [0, swell('sine', { freq: 55, penv: 8, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.22 })],
          ...pulsesL(T, accel(0.18, 3.08, 22, 1.7), (i, k) => spool(0.85 + 0.45 * k, 0.09 + 0.1 * k)),
          ...pulsesL(T, accel(0.4, 3.0, 9), (i, k) => needle(2100 + 1400 * k, 0.05 + 0.1 * k)),
        ]);
      }
      if (v === 1) {
        // needle ratchet and thread tension whine
        return mix(T, [
          [0, swell('sine', { freq: 330, penv: 18, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.14 })],
          [0, swell('sawtooth', { freq: 247, penv: 12, pattack: 3.1, psustain: 1, lpf: 1800, tremolo: 17, tremolodepth: 0.5, attack: 2.95, gain: 0.14 })],
          [0, swell('white', { bpf: 2600, bpq: 3, bpenv: 1.5, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.16 })],
          [0, swell('sine', { freq: 55, penv: 9, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.22 })],
          ...pulsesL(T, accel(0.15, 3.1, 30, 1.6), (i, k) => needle(1900 + 1700 * k, 0.06 + 0.1 * k, 0.05)),
          ...pulsesL(T, accel(0.3, 3.05, 12), (i, k) => spool(0.8 + 0.5 * k, 0.07 + 0.08 * k)),
        ]);
      }
      // thread snaps and spool rattle
      return mix(T, [
        [0, swell('sawtooth', { freq: 52, penv: 8, pattack: 3.1, psustain: 1, lpf: 700, distort: 1.4, attack: 2.95, gain: 0.22 })],
        [0, swell('sawtooth', { freq: 68, penv: 11, pattack: 3.1, psustain: 1, fm: 1.5, fmh: 4.13, bpf: 1100, bpq: 3, attack: 2.95, gain: 0.22 })],
        [0, swell('pink', { bpf: 1100, bpq: 3, bpenv: 1.8, bpattack: 3.0, bpsustain: 1, attack: 2.95, gain: 0.13 })],
        [0, swell('white', { bpf: 350, bpq: 1.1, bpenv: 2.5, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.24 })],
        ...pulsesL(T, accel(0.2, 3.05, 16, 1.8), (i, k) => threadSnap(0.75 + 0.7 * k, 0.08 + 0.13 * k)),
        ...pulsesL(T, accel(0.25, 3.05, 20, 1.7), (i, k) => spool(0.85 + 0.45 * k, 0.07 + 0.09 * k)),
      ]);
    } },
  { id: 'matron_clang', name: 'Matron armour clang', desc: 'A blocked hit on the Matron: a sharp needle ping and wooden spool knock with a tiny creak.',
    len: 0.4, tail: 0.26, variants: 3, code: v => {
      const f = [1, 0.93, 1.08][v];
      return mix(0.4, [
        [0, needle(2100 * f, 0.42, 0.14, { ...room(0.28, 5) })],
        [0, spool(1.1 * f, 0.34)],
        [0, sbd(130 * f, { decay: 0.14, pdecay: 0.05, penv: 14, distort: 1.1, lpf: 1500, gain: 0.42 })],
        [0.01, nz({ bpf: 2400, bpq: 2, decay: 0.02, gain: 0.26 })],
        [0.02, creak(110, 0.18, 0.18)],
      ]);
    } },
  { id: 'matron_crush', name: 'Matron crush', desc: 'The press comes down: a heavy muffled body slam, ripping cloth-air, scattering spools and a long cradle creak.',
    len: 1.4, tail: 0.95, variants: 2, code: v => {
      const f = [1, 0.93][v];
      return mix(1.4, [
        [0, sbd(62 * f, { decay: 0.4, pdecay: 0.14, penv: 24, distort: 1.9, lpf: 1400, gain: 1 })],
        [0, S('brown', { bpf: 230, bpq: 0.8, attack: 0.002, decay: 0.36, sustain: 0, gain: 0.46 })],
        [0, S('white', { bpf: 1800, bpq: 0.8, bpenv: -1.5, bpsustain: 1, bpattack: 0.5, attack: 0.003, decay: 0.45, sustain: 0, gain: 0.34 })],
        [0.02, creak(76, 0.32, 0.3)],
        ...pulsesL(1.4, [0.04, 0.14, 0.24, 0.36, 0.5], (i, k) => spool(0.8 + 0.25 * i, 0.26 - 0.03 * i)),
        ...pulsesL(1.4, [0.06, 0.18, 0.3, 0.44], (i, k) => needle(2200 + 500 * i, 0.16 - 0.025 * i)),
        [0.1, threadSnap(0.9, 0.26)],
      ]);
    } },
  { id: 'matron_burst', name: 'Matron hit burst', desc: 'A hit burst on the Matron: short thread snap, spool click, needle ping and a soft body knock.',
    len: 0.5, tail: 0.32, variants: 4, code: v => {
      const f = [1, 0.88, 1.12, 0.94][v];
      return mix(0.5, [
        [0, threadSnap(f, 0.38)],
        [0.01, spool(1.05 * f, 0.3)],
        [0.015, needle(2500 * f, 0.2, 0.08)],
        [0, sbd(108 * f, { decay: 0.18, pdecay: 0.07, penv: 16, distort: 1.2, lpf: 1300, gain: 0.4 })],
      ]);
    } },
  { id: 'matron_hurt', name: 'Matron takes a hit', desc: 'A struck Matron: thread snaps, spools jangle, a short cradle creak and a muffled thump.',
    len: 0.48, tail: 0.3, variants: 3, code: v => {
      const f = [1, 0.92, 1.08][v];
      return mix(0.48, [
        [0, threadSnap(f, 0.42)],
        [0.01, creak(82 * f, 0.24, 0.26)],
        [0.02, spool(0.95 * f, 0.26)],
        [0, sbd(96 * f, { decay: 0.2, pdecay: 0.07, penv: 18, distort: 1.4, lpf: 1300, gain: 0.56 })],
        [0.03, needle(2300 * f, 0.16, 0.08)],
      ]);
    } },
  { id: 'matron_phase', name: 'Matron phase change', desc: 'The sewing machine races: spool ratchets accelerate, a thread whine climbs, the cradle creaks, and a huge snap cracks into the second phase.',
    len: 2.2, tail: 0.72, variants: 1, code: () => mix(2.2, [
      [0, S(dur('sawtooth', 0.43), { freq: 150, penv: 9, pattack: 1.35, psustain: 1, lpf: 1400, tremolo: 18, tremolodepth: 0.5, attack: 0.08, decay: 0.08, sustain: 0.6, release: 0.12, gain: 0.22 })],
      [0, S('sine', { freq: 330, penv: 16, pattack: 1.4, psustain: 1, attack: 0.08, decay: 1.1, sustain: 0, gain: 0.14 })],
      [0, creak(72, 0.36, 0.3)],
      ...pulsesL(2.2, accel(0.05, 1.4, 32, 1.6), (i, k) => stk(
        spool(0.8 + 0.5 * k, 0.09 + 0.1 * k),
        needle(1800 + 1500 * k, 0.04 + 0.07 * k, 0.05),
      )),
      [0, S('white', { bpf: 300, bpq: 1.1, bpenv: 2.4, bpattack: 1.38, bpsustain: 1, attack: 1.4, gain: 0.26 })],
      [1.45, sbd(68, { decay: 0.3, pdecay: 0.12, penv: 24, distort: 1.8, lpf: 1400, gain: 0.86 })],
      [1.45, threadSnap(0.7, 0.5)],
      [1.45, threadSnap(1.1, 0.36)],
      [1.45, needle(2637, 0.34, 0.16, room(0.4, 6))],
      [1.48, creak(64, 0.26, 0.3)],
      ...pulsesL(2.2, [1.56, 1.68, 1.82, 1.96], (i, k) => spool(0.9 + 0.2 * i, 0.22 - 0.02 * i)),
    ]) },
  { id: 'matron_die', name: 'Matron defeated', desc: 'The sewing floor fails: a great snap and thump, slowing spool ticks and falling thread snaps, scattering spools, a dying creak and a final soft toll.',
    len: 3.9, tail: 0.95, variants: 1, code: () => mix(4.2, [
      [0, sbd(64, { decay: 0.4, pdecay: 0.15, penv: 24, distort: 1.9, lpf: 1400, gain: 0.9 })],
      [0, threadSnap(0.8, 0.5)],
      [0, needle(2637, 0.34, 0.16, room(0.42, 7))],
      [0.05, creak(70, 0.5, 0.32, room(0.42, 7))],
      ...pulsesL(4.2, [0.1, 0.28, 0.5, 0.78, 1.1, 1.48, 1.92, 2.42, 2.98, 3.5], (i, k) => spool(1.1 - 0.07 * i, 0.26 - 0.019 * i)),
      ...pulsesL(4.2, [0.22, 0.55, 0.95, 1.42, 1.98, 2.6], (i, k) => threadSnap(1.1 - 0.1 * i, 0.4 - 0.045 * i)),
      ...pulsesL(4.2, [0.4, 0.9, 1.45, 2.05], (i, k) => needle(2300 - 250 * i, 0.2 - 0.03 * i, 0.12)),
      [0.8, creak(62, 0.5, 0.28)],
      [1.7, creak(54, 0.5, 0.24)],
      [2.4, S('sine', { freq: 196, fm: 2.2, fmh: 1.41, fmdecay: 0.7, fmsustain: 0, attack: 0.002, decay: 2.4, sustain: 0, gain: 0.26, ...room(0.5, 8, 2800, 2000) })],
      [2.7, creak(46, 0.42, 0.18)],
      [3.3, sbd(82, { decay: 0.3, pdecay: 0.1, penv: 14, distort: 1.1, lpf: 1100, gain: 0.34, ...room(0.4, 6) })],
      [3.32, crk({ density: 1.2, bpf: 1800, attack: 0.05, decay: 0.45, gain: 0.16 })],
    ]) },
];

// =================================================================================================
// The Abbess: bells, tolls, organ breath
// =================================================================================================
const bell = (f, d, g, extra = {}) => S('sine', {
  freq: f, fm: 3, fmh: 3.51, fmdecay: d * 0.45, fmsustain: 0,
  attack: 0.001, decay: d, sustain: 0, gain: g, ...room(0.5, 8, 3800, 2800), ...extra,
});
const organ = (f, vowel, a, d, g, extra = {}) => S('sawtooth', {
  freq: f, vowel: Q(vowel), lpf: 1500, vib: 4.5, vibmod: 0.12, attack: a, decay: d, sustain: 0, gain: g, ...room(0.5, 8, 3600, 2800), ...extra,
});
const breath = (a, d, g, extra = {}) => nz({ bpf: 750, bpq: 1.2, bpenv: 1.7, bpattack: a * 0.8, bpdecay: d * 0.4, attack: a, decay: d, gain: g, ...extra });

const abbess = [
  { id: 'abbess_wake', name: 'The Abbess wakes', desc: 'A deep bell tolls over a slow organ chord in D minor with a dread Eb, breath fills the chapel, and two more bells answer.',
    len: 2.35, tail: 0.65, variants: 1, code: () => mix(2.35, [
      [0, ironToll(73.42, 2.0, 0.5)],
      [0.05, bell(293.66, 1.6, 0.22)],
      [0.08, organ(146.83, 'o', 0.35, 1.8, 0.3)],
      [0.18, organ(220, 'o', 0.4, 1.65, 0.22)],
      [0.32, organ(293.66, 'a', 0.45, 1.6, 0.24)],
      [0.45, organ(349.23, 'a', 0.5, 1.5, 0.17)],
      [0.32, organ(311.13, 'o', 0.55, 1.5, 0.12)],
      [0.3, breath(0.7, 1.3, 0.22)],
      [0.65, bell(587.33, 0.95, 0.2)],
      [0.85, ironToll(110, 1.15, 0.3)],
      [1.0, bell(440, 1.05, 0.16)],
      [1.25, breath(0.4, 0.8, 0.15)],
    ]) },
  { id: 'abbess_tele', name: 'The Abbess telegraphs', desc: 'Three shaped windups: a swelling organ chord with quickening tolls, a trembling bell and choir breath, or dissonant bells striking faster and faster.',
    len: 3.3, tail: 0.45, variants: 3, shaped: true, code: v => {
      const T = 3.3;
      if (v === 0) {
        // organ chord and tolls
        return mix(T, [
          [0, swell('sawtooth', { freq: 146.83, vowel: Q('o'), lpf: 1500, vib: 4.5, vibmod: 0.12, attack: 2.95, gain: 0.2 })],
          [0, swell('sawtooth', { freq: 220, vowel: Q('o'), lpf: 1500, vib: 4.5, vibmod: 0.12, attack: 2.9, gain: 0.16 })],
          [0, swell('sawtooth', { freq: 293.66, vowel: Q('a'), lpf: 1600, vib: 4.5, vibmod: 0.12, attack: 2.85, gain: 0.15 })],
          [0, swell('white', { bpf: 500, bpq: 1.2, bpenv: 2.6, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.22 })],
          [0, swell('sine', { freq: 55, penv: 8, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.22 })],
          ...pulsesL(T, accel(0.25, 3.05, 9, 1.8), (i, k) => S('sine', { freq: 110 + 55 * k, fm: 2.2, fmh: 1.41, fmdecay: 0.3, fmsustain: 0, attack: 0.002, decay: 0.5, sustain: 0, gain: 0.12 + 0.14 * k })),
        ]);
      }
      if (v === 1) {
        // trembling bell and choir breath
        return mix(T, [
          [0, swell('sine', { freq: 587.33, fm: 3, fmh: 3.51, fmdecay: 1.2, fmsustain: 0.3, tremolo: 8, tremolodepth: 0.45, attack: 2.95, gain: 0.22 })],
          [0, swell('sawtooth', { freq: 293.66, vowel: Q('a'), lpf: 1600, vib: 4.5, vibmod: 0.12, attack: 2.95, gain: 0.16 })],
          [0, swell('sawtooth', { freq: 440, vowel: Q('a'), lpf: 1600, vib: 4.5, vibmod: 0.12, attack: 2.85, gain: 0.12 })],
          [0, swell('white', { bpf: 700, bpq: 1.3, bpenv: 2.4, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.24 })],
          [0, swell('sine', { freq: 73.42, penv: 8, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.2 })],
          ...pulsesL(T, accel(0.2, 3.0, 14), (i, k) => bell(880 + 440 * k, 0.2, 0.06 + 0.09 * k)),
        ]);
      }
      // dissonant bells
      return mix(T, [
        [0, swell('sawtooth', { freq: 110, vowel: Q('u'), lpf: 1400, vib: 4.5, vibmod: 0.1, attack: 2.95, gain: 0.22 })],
        [0, swell('sawtooth', { freq: 164.81, vowel: Q('u'), lpf: 1400, vib: 4.5, vibmod: 0.1, attack: 2.9, gain: 0.16 })],
        [0, swell('white', { bpf: 420, bpq: 1.2, bpenv: 2.8, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.24 })],
        [0, swell('sine', { freq: 61.74, penv: 9, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.24 })],
        ...pulsesL(T, accel(0.15, 3.08, 18, 1.7), (i, k) => stk(
          bell([293.66, 311.13, 415.3, 440][i % 4], 0.26, 0.08 + 0.12 * k),
          bell([587.33, 622.25, 415.3][i % 3] * 1.5, 0.14, 0.04 + 0.07 * k),
        )),
      ]);
    } },
  { id: 'abbess_clang', name: 'Abbess armour clang', desc: 'A blocked hit on the Abbess: bright bell clang, an organ stop click and a low knock.',
    len: 0.48, tail: 0.32, variants: 3, code: v => {
      const f = [1, 0.93, 1.08][v];
      return mix(0.48, [
        [0, bell(520 * f, 0.45, 0.45)],
        [0, plate(900 * f, 0.18, 0.22, { fm: 2.6 })],
        [0, sbd(130 * f, { decay: 0.16, pdecay: 0.06, penv: 16, distort: 1.1, lpf: 1400, gain: 0.42 })],
        [0, S('square', { freq: 320 * f, decay: 0.02, sustain: 0, hpf: 500, lpf: 2500, gain: 0.16 })],
        [0.01, nz({ bpf: 2000, bpq: 1.5, decay: 0.025, gain: 0.24 })],
      ]);
    } },
  { id: 'abbess_crush', name: 'Abbess crush', desc: 'A chapel hammer slam: deep sub and brown roar under a long toll, a low organ chord and a ringing bell.',
    len: 1.6, tail: 1.0, variants: 2, code: v => {
      const f = [1, 0.93][v];
      return mix(1.6, [
        [0, sbd(58 * f, { decay: 0.52, pdecay: 0.18, penv: 28, distort: 2, lpf: 1400, gain: 1 })],
        [0, S('brown', { bpf: 200, bpq: 0.8, attack: 0.002, decay: 0.5, sustain: 0, gain: 0.5 })],
        [0, ironToll(73.42 * f, 1.5, 0.48, room(0.55, 9, 3000, 2000))],
        [0.02, organ(146.83 * f, 'a', 0.03, 1.1, 0.26)],
        [0.04, organ(220 * f, 'a', 0.04, 1.0, 0.2)],
        [0.03, organ(293.66 * f, 'o', 0.05, 0.95, 0.16)],
        [0.05, bell(587.33 * f, 0.8, 0.2)],
        [0.02, nz({ bpf: 1500 * f, bpq: 0.9, decay: 0.2, gain: 0.4 })],
        [0.15, crk({ density: 1.4, bpf: 1000, attack: 0.01, decay: 0.5, gain: 0.24 })],
      ]);
    } },
  { id: 'abbess_burst', name: 'Abbess hit burst', desc: 'A hit burst on the Abbess: high bell strike, short organ blip, air burst and a small sub knock.',
    len: 0.5, tail: 0.34, variants: 4, code: v => {
      const f = [1, 0.88, 1.12, 0.94][v];
      return mix(0.5, [
        [0, bell(587.33 * f, 0.3, 0.34)],
        [0, bell(880 * f, 0.2, 0.18)],
        [0, nz({ bpf: 1800 * f, bpq: 1, attack: 0.002, decay: 0.08, gain: 0.34 })],
        [0, sbd(112 * f, { decay: 0.16, pdecay: 0.06, penv: 16, distort: 1.2, lpf: 1400, gain: 0.42 })],
        [0.01, S('sawtooth', { freq: 146.83 * f, vowel: Q('u'), lpf: 1400, attack: 0.01, decay: 0.26, sustain: 0, gain: 0.22 })],
      ]);
    } },
  { id: 'abbess_hurt', name: 'Abbess takes a hit', desc: 'A struck Abbess: dissonant bells, a short organ grunt in "a", a low knock and a sharp breath.',
    len: 0.55, tail: 0.36, variants: 3, code: v => {
      const f = [1, 0.92, 1.08][v];
      return mix(0.55, [
        [0, bell(311.13 * f, 0.36, 0.36)],
        [0.005, bell(440 * f, 0.3, 0.28)],
        [0, nz({ bpf: 1500 * f, bpq: 1, attack: 0.002, decay: 0.1, gain: 0.34 })],
        [0, sbd(96 * f, { decay: 0.2, pdecay: 0.07, penv: 18, distort: 1.4, lpf: 1400, gain: 0.55 })],
        [0.01, S('sawtooth', { freq: 150 * f, penv: -10, pattack: 0.14, psustain: 1, vowel: Q('a'), lpf: 1400, attack: 0.015, decay: 0.34, sustain: 0, gain: 0.3 })],
        [0.02, breath(0.01, 0.2, 0.22)],
      ]);
    } },
  { id: 'abbess_phase', name: 'Abbess phase change', desc: 'The organ draws breath and swells through D minor with the dread Eb, tolls ring faster, and a bell-and-hammer chord breaks into the next phase.',
    len: 2.3, tail: 0.68, variants: 1, code: () => mix(2.3, [
      [0, S('sawtooth', { freq: 146.83, vowel: Q('o'), lpf: 1400, vib: 4.5, vibmod: 0.12, attack: 0.95, decay: 0.05, sustain: 0.4, release: 0.12, gain: 0.26 })],
      [0.1, S('sawtooth', { freq: 220, vowel: Q('o'), lpf: 1400, vib: 4.5, vibmod: 0.12, attack: 0.85, decay: 0.05, sustain: 0.4, release: 0.12, gain: 0.2 })],
      [0.22, S('sawtooth', { freq: 293.66, vowel: Q('a'), lpf: 1500, vib: 4.5, vibmod: 0.12, attack: 0.8, decay: 0.05, sustain: 0.4, release: 0.12, gain: 0.18 })],
      [0.34, S('sawtooth', { freq: 311.13, vowel: Q('o'), lpf: 1500, vib: 4.5, vibmod: 0.12, attack: 0.75, decay: 0.05, sustain: 0.4, release: 0.12, gain: 0.12 })],
      [0, S('white', { bpf: 650, bpq: 1.2, bpenv: 2.2, bpattack: 1.15, bpdecay: 0.35, attack: 0.15, decay: 1.3, sustain: 0, gain: 0.26 })],
      ...pulsesL(2.3, accel(0.12, 1.38, 8, 1.8), (i, k) => S('sine', { freq: 110 + 36 * k, fm: 2.2, fmh: 1.41, fmdecay: 0.25, fmsustain: 0, attack: 0.002, decay: 0.4, sustain: 0, gain: 0.12 + 0.14 * k })),
      [1.45, sbd(62, { decay: 0.32, pdecay: 0.13, penv: 26, distort: 2, lpf: 1400, gain: 0.9 })],
      [1.45, ironToll(73.42, 1.0, 0.45, room(0.55, 9, 3000, 2000))],
      [1.45, bell(311.13, 0.9, 0.3)],
      [1.45, bell(440, 0.85, 0.24)],
      [1.47, organ(146.83, 'a', 0.04, 0.75, 0.26)],
      [1.49, organ(220, 'a', 0.05, 0.7, 0.2)],
      [1.52, nz({ bpf: 1500, bpq: 0.8, decay: 0.16, gain: 0.36 })],
    ]) },
  { id: 'abbess_die', name: 'Abbess defeated', desc: 'The chapel bell breaks: a long toll, bells falling out of tune one by one, the organ chord sinking in breath, a low rumble and a last bell.',
    len: 4.1, tail: 0.85, variants: 1, code: () => mix(4.4, [
      [0, sbd(60, { decay: 0.5, pdecay: 0.18, penv: 26, distort: 2, lpf: 1400, gain: 0.86 })],
      [0, ironToll(73.42, 3.9, 0.5, room(0.55, 9, 3000, 2000))],
      [0, bell(293.66, 3.2, 0.26)],
      [0.02, organ(146.83, 'a', 0.05, 2.6, 0.3)],
      [0.25, organ(220, 'o', 0.08, 2.4, 0.24)],
      [0.5, organ(293.66, 'u', 0.1, 2.1, 0.18)],
      [0.3, breath(0.2, 2.6, 0.24, room(0.5, 8))],
      ...pulsesL(4.4, [0.28, 0.7, 1.2, 1.75, 2.35, 3.0], (i, k) => stk(
        bell([311.13, 440, 466.16, 349.23, 293.66, 233.08][i], 1.5 - 0.15 * i, 0.28 - 0.035 * i),
        ironToll([110, 98, 87.31, 82.41, 73.42, 65.41][i], 1.6, 0.22 - 0.02 * i),
      )),
      [1.6, S('brown', { bpf: 180, bpq: 0.8, attack: 0.3, decay: 2.2, sustain: 0, gain: 0.34 })],
      [2.2, nz({ bpf: 800, bpq: 1, bpenv: -2.0, bpsustain: 1, bpattack: 1.4, attack: 0.1, decay: 1.6, sustain: 0, gain: 0.2 })],
      [2.7, bell(146.83, 1.7, 0.3)],
      [2.72, sbd(75, { decay: 0.35, pdecay: 0.12, penv: 18, distort: 1.4, lpf: 1200, gain: 0.4, ...room(0.45, 7) })],
    ]) },
];

// =================================================================================================
// The Scrivener: quill scratches, ink splats, page tears, whispers
// =================================================================================================
const quill = (d, g, extra = {}) => stk(
  S('white', { bpf: 3800, bpq: 4, attack: 0.01, decay: d, sustain: 0, tremolo: 22, tremolodepth: 0.55, gain: g, ...extra }),
  crk({ density: 1.4, bpf: 3200, attack: 0.01, decay: d, gain: g * 0.5, ...extra }),
);
const tear = (d, g, extra = {}) => stk(
  S('white', { bpf: 2200, bpq: 2.5, attack: 0.01, decay: d, sustain: 0, tremolo: 32, tremolodepth: 0.65, gain: g, ...extra }),
  crk({ density: 1.7, bpf: 1600, attack: 0.01, decay: d, gain: g * 0.55, ...extra }),
);
const splat = (f, g, extra = {}) => stk(
  sbd(130 * f, { decay: 0.16, pdecay: 0.05, penv: 14, distort: 1.1, lpf: 1200, gain: g, ...extra }),
  S('pink', { bpf: 520 * f, bpq: 1.2, attack: 0.003, decay: 0.14, sustain: 0, gain: g * 0.7, ...extra }),
  nz({ bpf: 2400 * f, bpq: 1.5, attack: 0.002, decay: 0.04, gain: g * 0.4, ...extra }),
);
const whisper = (f, vowel, a, d, g, extra = {}) => stk(
  S('sawtooth', { freq: f, vowel: Q(vowel), lpf: 1800, vib: 5.5, vibmod: 0.08, attack: a, decay: d, sustain: 0, gain: g * 1.05, ...extra }),
  nz({ bpf: 1500, bpq: 1.2, vowel: Q(vowel), attack: a, decay: d, gain: g * 0.4, ...extra }),
);

const scriv = [
  { id: 'scriv_wake', name: 'The Scrivener wakes', desc: 'A page tears, a quill scratches a flourish, ink splats on the desk, and layered whispers rise in vowels before a heavy book knocks open.',
    len: 2.3, tail: 0.65, variants: 1, code: () => mix(2.3, [
      [0, tear(0.4, 0.3)],
      [0.1, quill(0.35, 0.28)],
      [0.26, quill(0.22, 0.26)],
      [0.4, quill(0.28, 0.3)],
      [0.42, splat(1, 0.45)],
      [0.45, whisper(110, 'uh', 0.5, 1.35, 0.22, room(0.48, 8))],
      [0.7, whisper(146.83, 'aa', 0.55, 1.25, 0.18, room(0.48, 8))],
      [0.95, whisper(110, 'o', 0.55, 1.15, 0.2, room(0.48, 8))],
      [1.15, whisper(174.61, 'aa', 0.6, 1.0, 0.14, room(0.48, 8))],
      [0.95, quill(0.22, 0.22)],
      [1.25, tear(0.26, 0.22)],
      [1.5, sbd(62, { decay: 0.22, pdecay: 0.08, penv: 18, distort: 1.3, lpf: 1300, gain: 0.62 })],
      [1.5, plate(180, 0.65, 0.26, { fm: 2.2, fmh: 1.41, ...room(0.45, 7) })],
      [1.52, splat(0.8, 0.34)],
      [1.8, tear(0.28, 0.2)],
      [1.85, whisper(98, 'aa', 0.4, 0.75, 0.15, room(0.48, 8))],
    ]) },
  { id: 'scriv_tele', name: 'The Scrivener telegraphs', desc: 'Three shaped windups: quill scratches quickening into a frenzy, whispers stacking into a breathy choir, or page tears and ink splats accelerating over a low rumble.',
    len: 3.3, tail: 0.45, variants: 3, shaped: true, code: v => {
      const T = 3.3;
      if (v === 0) {
        // quill scratches
        return mix(T, [
          [0, swell('white', { bpf: 3200, bpq: 3.5, attack: 2.95, tremolo: 19, tremolodepth: 0.45, gain: 0.2 })],
          [0, swell('crackle', { density: 1.6, bpf: 2800, attack: 2.95, gain: 0.22 })],
          [0, swell('sawtooth', { freq: 98, vowel: Q('uh'), lpf: 1500, vib: 5.5, vibmod: 0.08, attack: 2.95, gain: 0.14 })],
          [0, swell('sine', { freq: 55, penv: 8, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.2 })],
          ...pulsesL(T, accel(0.15, 3.1, 26, 1.65), (i, k) => quill(0.07 + 0.03 * k, 0.07 + 0.12 * k)),
        ]);
      }
      if (v === 1) {
        // whispers
        const voices = [
          [0.0, 98, 'uh', 2.0, 0.14], [0.35, 110, 'aa', 1.9, 0.13], [0.7, 130.81, 'o', 1.8, 0.12],
          [1.05, 146.83, 'aa', 1.7, 0.12], [1.4, 174.61, 'e', 1.6, 0.11], [1.75, 196, 'aa', 1.45, 0.1],
        ];
        return mix(T, [
          [0, swell('white', { bpf: 1300, bpq: 1.2, vowel: Q('aa'), attack: 2.95, gain: 0.26 })],
          [0, swell('crackle', { density: 1.5, bpf: 2200, attack: 2.95, gain: 0.18 })],
          [0, swell('sine', { freq: 65.41, penv: 7, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.2 })],
          ...voices.map(([t, f, vw, a, g]) => [t, swell('sawtooth', { freq: f, vowel: Q(vw), lpf: 1700, vib: 5.5, vibmod: 0.09, attack: Math.min(a, T - t - 0.08), gain: g })]),
          ...pulsesL(T, accel(0.2, 3.05, 12), (i, k) => tick(0.8 + 0.4 * k, 0.05 + 0.07 * k)),
        ]);
      }
      // tears and ink
      return mix(T, [
        [0, swell('sawtooth', { freq: 55, penv: 10, pattack: 3.1, psustain: 1, lpf: 700, distort: 1.4, attack: 2.95, gain: 0.24 })],
        [0, swell('white', { bpf: 400, bpq: 1.2, bpenv: 2.5, bpattack: 3.05, bpsustain: 1, attack: 2.95, gain: 0.26 })],
        [0, swell('crackle', { density: 1.7, bpf: 1600, attack: 2.95, gain: 0.22 })],
        ...pulsesL(T, accel(0.2, 3.05, 12, 1.8), (i, k) => tear(0.1 + 0.03 * k, 0.08 + 0.12 * k)),
        ...pulsesL(T, accel(0.35, 3.0, 10, 1.8), (i, k) => splat(0.75 + 0.5 * k, 0.1 + 0.14 * k)),
      ]);
    } },
  { id: 'scriv_clang', name: 'Scrivener armour clang', desc: 'A blocked hit on the Scrivener: a wooden desk knock, quill snap and short paper flap.',
    len: 0.42, tail: 0.28, variants: 3, code: v => {
      const f = [1, 0.93, 1.08][v];
      return mix(0.42, [
        [0, sbd(120 * f, { decay: 0.14, pdecay: 0.05, penv: 14, distort: 1.1, lpf: 1400, gain: 0.55 })],
        [0, plate(300 * f, 0.22, 0.3, { fm: 2.4, ...room(0.28, 5) })],
        [0, nz({ bpf: 2000 * f, bpq: 1.8, attack: 0.001, decay: 0.04, gain: 0.32 })],
        [0.01, tear(0.1, 0.24)],
      ]);
    } },
  { id: 'scriv_crush', name: 'Scrivener crush', desc: 'A huge book slams shut: heavy desk impact, paper tearing, ink splashing and a short breathy groan.',
    len: 1.4, tail: 0.95, variants: 2, code: v => {
      const f = [1, 0.93][v];
      return mix(1.4, [
        [0, sbd(60 * f, { decay: 0.42, pdecay: 0.14, penv: 26, distort: 2, lpf: 1400, gain: 1 })],
        [0, S('brown', { bpf: 220, bpq: 0.8, attack: 0.002, decay: 0.4, sustain: 0, gain: 0.46 })],
        [0, tear(0.6, 0.36)],
        [0.04, splat(0.95 * f, 0.5)],
        [0.08, splat(0.7 * f, 0.32)],
        [0.1, whisper(90 * f, 'uh', 0.12, 1.0, 0.24)],
        [0.02, nz({ bpf: 1500, bpq: 0.9, decay: 0.18, gain: 0.36 })],
        [0.2, crk({ density: 1.6, bpf: 1800, attack: 0.02, decay: 0.55, gain: 0.26 })],
      ]);
    } },
  { id: 'scriv_burst', name: 'Scrivener hit burst', desc: 'A hit burst on the Scrivener: page tear, wet ink splat, quill scratch and a short whisper.',
    len: 0.55, tail: 0.36, variants: 4, code: v => {
      const f = [1, 0.88, 1.12, 0.94][v];
      return mix(0.55, [
        [0, tear(0.26, 0.36)],
        [0.02, splat(1.05 * f, 0.42)],
        [0.01, quill(0.16, 0.24)],
        [0.03, whisper(115 * f, 'aa', 0.02, 0.28, 0.26)],
        [0, sbd(105 * f, { decay: 0.16, pdecay: 0.06, penv: 16, distort: 1.2, lpf: 1300, gain: 0.38 })],
      ]);
    } },
  { id: 'scriv_hurt', name: 'Scrivener takes a hit', desc: 'A struck Scrivener: page tears, a quill scratches, ink splats and a falling whisper grunt.',
    len: 0.48, tail: 0.32, variants: 3, code: v => {
      const f = [1, 0.92, 1.08][v];
      return mix(0.48, [
        [0, tear(0.24, 0.34)],
        [0.01, quill(0.2, 0.28)],
        [0.005, splat(0.92 * f, 0.4)],
        [0.02, whisper(122 * f, 'aa', 0.02, 0.34, 0.3)],
        [0, sbd(100 * f, { decay: 0.18, pdecay: 0.07, penv: 18, distort: 1.3, lpf: 1300, gain: 0.5 })],
      ]);
    } },
  { id: 'scriv_phase', name: 'Scrivener phase change', desc: 'A whisper choir climbs and quills scratch faster, paper tears ripple upward, and a wet ink-and-book slam opens the next page.',
    len: 2.2, tail: 0.72, variants: 1, code: () => mix(2.2, [
      ...[[0, 98, 'uh'], [0.25, 110, 'aa'], [0.5, 130.81, 'o'], [0.75, 146.83, 'aa'], [1.0, 174.61, 'e']].map(([t, f, vw], i) =>
        [t, S('sawtooth', { freq: f, vowel: Q(vw), lpf: 1700, vib: 5.5, vibmod: 0.09, attack: Math.min(0.85, 1.3 - t * 0.35), decay: 0.05, sustain: 0.7, release: 0.1, gain: 0.09 + 0.02 * i, ...room(0.45, 7) })]),
      [0, S('white', { bpf: 1300, bpq: 1.2, vowel: Q('aa'), attack: 1.25, decay: 0.05, sustain: 0.6, release: 0.1, gain: 0.22 })],
      [0, S('white', { bpf: 400, bpq: 1.1, bpenv: 2.4, bpattack: 1.35, bpdecay: 0.25, attack: 0.08, decay: 1.3, sustain: 0, gain: 0.26 })],
      [0, S('sine', { freq: 55, penv: 9, pattack: 1.4, psustain: 1, attack: 0.08, decay: 1.3, sustain: 0, gain: 0.22 })],
      ...pulsesL(2.2, accel(0.05, 1.38, 26, 1.6), (i, k) => quill(0.07 + 0.02 * k, 0.07 + 0.1 * k)),
      ...pulsesL(2.2, accel(0.18, 1.32, 10, 1.8), (i, k) => tear(0.1, 0.08 + 0.1 * k)),
      [1.45, sbd(64, { decay: 0.3, pdecay: 0.12, penv: 24, distort: 1.8, lpf: 1400, gain: 0.84 })],
      [1.45, splat(0.8, 0.45)],
      [1.45, tear(0.4, 0.34)],
      [1.47, whisper(98, 'aa', 0.07, 0.65, 0.24)],
      [1.49, nz({ bpf: 1500, bpq: 0.8, decay: 0.16, gain: 0.34 })],
      [1.62, quill(0.18, 0.2)],
      [1.78, splat(1.05, 0.25)],
    ]) },
  { id: 'scriv_die', name: 'Scrivener defeated', desc: 'The book falls apart: a tearing slam, pages ripping in a long falling cascade, ink splats, whispers sinking into breath, and a final heavy thud.',
    len: 3.8, tail: 0.95, variants: 1, code: () => mix(4.2, [
      [0, sbd(64, { decay: 0.4, pdecay: 0.15, penv: 24, distort: 1.8, lpf: 1400, gain: 0.86 })],
      [0, tear(0.8, 0.4)],
      [0, splat(0.9, 0.5)],
      [0.02, nz({ bpf: 1500, bpq: 0.8, decay: 0.22, gain: 0.42 })],
      [0.05, whisper(110, 'aa', 0.1, 2.8, 0.24, room(0.5, 8))],
      [0.5, whisper(98, 'o', 0.15, 2.5, 0.22, room(0.5, 8))],
      [1.0, whisper(87.31, 'uh', 0.2, 2.2, 0.18, room(0.5, 8))],
      [1.6, whisper(73.42, 'u', 0.25, 1.8, 0.14, room(0.5, 8))],
      ...pulsesL(4.2, [0.2, 0.42, 0.68, 0.98, 1.32, 1.7, 2.12, 2.58], (i, k) => stk(
        tear(0.28 + 0.04 * k, 0.32 - 0.028 * i),
        i % 2 === 0 ? splat(1.0 - 0.06 * i, 0.34 - 0.03 * i) : quill(0.18, 0.22 - 0.018 * i),
      )),
      ...pulsesL(4.2, [0.35, 0.9, 1.5, 2.15], (i, k) => splat(0.85 - 0.08 * i, 0.3 - 0.04 * i)),
      [1.8, crk({ density: 1.5, bpf: 1900, attack: 0.05, decay: 1.9, gain: 0.24, ...room(0.42, 7) })],
      [2.95, sbd(78, { decay: 0.32, pdecay: 0.11, penv: 16, distort: 1.2, lpf: 1200, gain: 0.46, ...room(0.42, 6) })],
      [2.96, tear(0.4, 0.24)],
      [3.05, quill(0.22, 0.14)],
    ]) },
];

// =================================================================================================
// The Vesper Regent: insect wings, buzzing swarm, glass
// =================================================================================================
const buzz = (f, a, s, r, g, extra = {}) => S('sawtooth', {
  freq: f, lpf: 3000, fm: 0.4, fmh: 5.02, attack: a, decay: 0.05, sustain: s, release: r,
  tremolo: 42, tremolodepth: 0.85, gain: g, ...extra,
});
const wings = (g, extra = {}) => nz({ bpf: 4200, bpq: 2.5, attack: 0.02, decay: 0.3, tremolo: 48, tremolodepth: 0.8, gain: g, ...extra });
const shard = (f, d, g, extra = {}) => glass(f, d, g, { fm: 1.9, fmh: 3.51, ...extra });

const vesper = [
  { id: 'vesper_wake', name: 'The Vesper Regent wakes', desc: 'Insects fill the air, glass chimes cascade, a buzz-swarm rises in layers over a low stinger, and wings beat the glass.',
    len: 2.25, tail: 0.65, variants: 1, code: () => mix(2.25, [
      [0, buzz(110, 0.25, 0.5, 0.2, 0.16)],
      [0.1, buzz(138, 0.35, 0.5, 0.25, 0.14)],
      [0.18, wings(0.3)],
      [0.15, shard(1174.66, 0.7, 0.28, room(0.48, 8))],
      [0.28, shard(1568, 0.6, 0.22, room(0.48, 8))],
      [0.42, shard(2349.32, 0.55, 0.16, room(0.48, 8))],
      [0.55, buzz(146, 0.45, 0.6, 0.2, 0.15)],
      [0.62, wings(0.35)],
      [0.8, sbd(64, { decay: 0.35, pdecay: 0.12, penv: 22, distort: 1.7, lpf: 1400, gain: 0.7 })],
      [0.8, S('sawtooth', { freq: 61.74, lpf: 500, attack: 0.05, decay: 1.25, sustain: 0, gain: 0.34, ...room(0.5, 8) })],
      [0.95, buzz(165, 0.5, 0.65, 0.25, 0.16)],
      [1.1, wings(0.4)],
      [1.3, shard(1174.66, 0.7, 0.22, room(0.48, 8))],
      [1.4, buzz(123, 0.45, 0.5, 0.2, 0.12)],
      [1.55, S('white', { bpf: 300, bpq: 1, bpenv: 2.2, bpattack: 0.85, bpdecay: 0.25, attack: 0.08, decay: 0.9, sustain: 0, gain: 0.22 })],
      [1.75, wings(0.32)],
    ]) },
  { id: 'vesper_tele', name: 'The Vesper Regent telegraphs', desc: 'Three seconds of rising swarm: buzzing wings climb in pitch, glass shimmers and ticks quicken, air and sub swell to the strike.',
    len: 3.3, tail: 0.45, variants: 1, shaped: true, code: () => {
      const T = 3.3;
      return mix(T, [
        [0, buzz(92, 2.95, 1, 0.08, 0.2, { penv: 14, pattack: 3.1, psustain: 1 })],
        [0, buzz(116, 2.9, 1, 0.08, 0.14, { penv: 11, pattack: 3.0, psustain: 1 })],
        [0, S('white', { bpf: 4200, bpq: 2.5, attack: 2.95, decay: 0.01, sustain: 1, release: 0.08, tremolo: 44, tremolodepth: 0.5, gain: 0.24 })],
        [0, swell('white', { bpf: 300, bpq: 1.1, bpenv: 2.8, bpattack: 3.1, bpsustain: 1, attack: 2.95, gain: 0.24 })],
        [0, swell('sine', { freq: 55, penv: 10, pattack: 3.1, psustain: 1, attack: 2.95, gain: 0.22 })],
        [0, S('sine', { freq: 1568, fm: 1.6, fmh: 3.51, fmdecay: 1.2, fmsustain: 0.4, attack: 2.95, decay: 0.01, sustain: 1, release: 0.08, tremolo: 14, tremolodepth: 0.4, gain: 0.12 })],
        ...pulsesL(T, accel(0.15, 3.1, 22, 1.65), (i, k) => shard(1568 + 1400 * k, 0.1, 0.06 + 0.1 * k)),
      ]);
    } },
  { id: 'vesper_slash', name: 'Vesper Regent slash', desc: 'A fast blade of insect and glass: buzzing sweep up and down, a cold shard ring and a light cut.',
    len: 0.44, tail: 0.3, variants: 2, code: v => {
      const f = [1, 0.93][v];
      return mix(0.44, [
        [0, S('sawtooth', { freq: 150 * f, penv: 14, pattack: 0.18, psustain: 1, lpf: 2800, tremolo: 46, tremolodepth: 0.8, attack: 0.01, decay: 0.25, sustain: 0, gain: 0.32 })],
        [0, S('white', { bpf: 1200 * f, bpq: 1.3, bpenv: 2.4, bpattack: 0.16, bpdecay: 0.12, attack: 0.01, decay: 0.22, sustain: 0, gain: 0.42 })],
        [0.08, S('white', { bpf: 3400 * f, bpq: 1.5, bpenv: -2.2, bpsustain: 1, bpattack: 0.26, attack: 0.02, decay: 0.26, sustain: 0, gain: 0.28 })],
        [0.05, shard(2349.32 * f, 0.22, 0.24, room(0.3, 5))],
        [0.12, shard(3520 * f, 0.16, 0.14)],
        [0, sbd(140 * f, { decay: 0.08, pdecay: 0.04, penv: 18, distort: 1.1, lpf: 2000, gain: 0.35 })],
      ]);
    } },
  { id: 'vesper_hurt', name: 'Vesper Regent takes a hit', desc: 'A struck Vesper Regent: glass cracks, the buzz jolts steeply downward and a light shell thumps.',
    len: 0.48, tail: 0.32, variants: 3, code: v => {
      const f = [1, 0.92, 1.08][v];
      return mix(0.48, [
        [0, shard(2637 * f, 0.24, 0.44)],
        [0.004, shard(3520 * f, 0.16, 0.24)],
        [0, nz({ bpf: 4200 * f, bpq: 2.5, attack: 0.001, decay: 0.06, gain: 0.34 })],
        [0, sbd(104 * f, { decay: 0.16, pdecay: 0.06, penv: 18, distort: 1.3, lpf: 1600, gain: 0.44 })],
        [0.01, S('sawtooth', { freq: 128 * f, penv: -9, pattack: 0.15, psustain: 1, lpf: 2400, tremolo: 44, tremolodepth: 0.8, attack: 0.01, decay: 0.3, sustain: 0, gain: 0.3 })],
      ]);
    } },
  { id: 'vesper_phase', name: 'Vesper Regent phase change', desc: 'The swarm swells and glass cracks in a cascade, wings beat harder over a rising buzz, then a shard-and-sub impact changes the light.',
    len: 2.2, tail: 0.72, variants: 1, code: () => mix(2.2, [
      [0, S('sawtooth', { freq: 104, lpf: 2800, penv: 12, pattack: 1.35, psustain: 1, tremolo: 42, tremolodepth: 0.85, attack: 0.3, decay: 0.05, sustain: 0.65, release: 0.12, gain: 0.22 })],
      [0.08, S('sawtooth', { freq: 146.83, lpf: 2800, penv: 10, pattack: 1.25, psustain: 1, tremolo: 47, tremolodepth: 0.85, attack: 0.35, decay: 0.05, sustain: 0.65, release: 0.12, gain: 0.18 })],
      [0, S('white', { bpf: 4200, bpq: 2.5, tremolo: 46, tremolodepth: 0.55, attack: 0.3, decay: 0.05, sustain: 0.65, release: 0.12, gain: 0.28 })],
      [0, S('white', { bpf: 300, bpq: 1.1, bpenv: 2.6, bpattack: 1.35, bpdecay: 0.25, attack: 0.08, decay: 1.3, sustain: 0, gain: 0.28 })],
      ...pulsesL(2.2, [0.08, 0.22, 0.38, 0.56, 0.76, 0.98, 1.18], (i, k) => shard([2349.32, 1760, 2637, 1568, 3136, 1975.53, 2349.32][i], 0.4, 0.18 + 0.025 * i, room(0.4, 6))),
      [1.4, sbd(66, { decay: 0.3, pdecay: 0.12, penv: 24, distort: 1.8, lpf: 1500, gain: 0.84 })],
      [1.4, shard(2637, 0.5, 0.32, room(0.45, 7))],
      [1.4, shard(3520, 0.45, 0.24, room(0.45, 7))],
      [1.4, S('sine', { freq: 73.42, fm: 2.2, fmh: 1.41, fmdecay: 0.35, fmsustain: 0, attack: 0.002, decay: 1.0, sustain: 0, gain: 0.32, ...room(0.45, 7) })],
      [1.6, buzz(88, 0.1, 0.4, 0.3, 0.16)],
      [1.7, wings(0.3)],
    ]) },
  { id: 'vesper_die', name: 'Vesper Regent defeated', desc: 'Glass shatters in a long cascade, the swarm buzzes down in pitch and fades, wings stutter, a low stinger and final shard crack mark the end.',
    len: 3.85, tail: 0.95, variants: 1, code: () => mix(4.0, [
      [0, sbd(64, { decay: 0.4, pdecay: 0.14, penv: 24, distort: 1.8, lpf: 1500, gain: 0.82 })],
      [0, shard(2637, 0.6, 0.36, room(0.48, 8))],
      [0, buzz(160, 0.05, 0.7, 0.4, 0.24, { penv: -10, pattack: 3.0, psustain: 1 })],
      [0.15, buzz(118, 0.05, 0.7, 0.4, 0.2, { penv: -8, pattack: 2.8, psustain: 1 })],
      [0.3, S('white', { bpf: 4200, bpq: 2.5, bpenv: 1.5, bpattack: 2.2, bpdecay: 0.4, attack: 0.05, decay: 2.6, tremolo: 40, tremolodepth: 0.7, gain: 0.26 })],
      [0.4, S('sine', { freq: 61.74, fm: 2.2, fmh: 1.41, fmdecay: 0.8, fmsustain: 0, attack: 0.002, decay: 3.2, sustain: 0, gain: 0.34, ...room(0.55, 9, 2800, 2000) })],
      ...pulsesL(4.0, [0.1, 0.32, 0.58, 0.88, 1.22, 1.6, 2.02, 2.48, 2.95], (i, k) => shard([3520, 2637, 3136, 2349.32, 2793.83, 1975.53, 2349.32, 1568, 1318.51][i], 0.65, 0.3 - 0.026 * i, room(0.45, 8))),
      ...pulsesL(4.0, [0.4, 0.9, 1.45, 2.0, 2.55], (i, k) => buzz([220, 196, 174.61, 146.83, 123.47][i], 0.05, 0.4, 0.3, 0.16 - 0.02 * i)),
      ...pulsesL(4.0, [0.7, 1.3, 1.9, 2.5, 3.0], (i, k) => wings(0.24 - 0.035 * i)),
      [2.9, shard(1174.66, 0.8, 0.24, room(0.48, 8))],
      [3.1, shard(880, 0.75, 0.16, room(0.48, 8))],
      [3.2, S('white', { bpf: 600, bpq: 1.1, bpenv: -2.2, bpsustain: 1, bpattack: 1.1, attack: 0.05, decay: 1.0, sustain: 0, gain: 0.18 })],
    ]) },
];

// =================================================================================================
// Shared boss hit burst
// =================================================================================================
const bossBurst = { id: 'boss_burst', name: 'Boss hit burst', desc: 'A shared boss hit burst: a fractured thump, a crack of grit and a short falling noise tail.',
  len: 0.6, tail: 0.42, variants: 4, code: v => {
    const f = [1, 0.9, 1.1, 0.96][v];
    return mix(0.6, [
      [0, sbd(90 * f, { decay: 0.22, pdecay: 0.08, penv: 24, distort: 1.6, lpf: 1600, gain: 0.8 })],
      [0, nz({ bpf: 1500 * f, bpq: 1, attack: 0.002, decay: 0.12, gain: 0.44 })],
      [0.01, crk({ density: 1.6, bpf: 1100 * f, attack: 0.004, decay: 0.3, gain: 0.4 })],
      [0, plate(165 * f, 0.3, 0.26, { fm: 2.4, fmh: 1.41 })],
      [0.02, nz({ bpf: 1800 * f, bpq: 1.2, bpenv: -2.2, bpsustain: 1, bpattack: 0.3, decay: 0.35, gain: 0.26 })],
    ]);
  } };

export default [
  ...cw, ...reg, ...clerk, ...weigh, ...matron, ...abbess, ...scriv, ...vesper, bossBurst,
];
