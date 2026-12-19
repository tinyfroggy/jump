// Player sound effects for JUMP · The Unending Works (Strudel sources).
// The player owns a cold, glassy "ice" register: short inharmonic FM pings (ratios 3.51) and
// clean air that no foe uses, laid over the Works' metal and stone. Everything here is short and
// dry so frequent movement stays pleasant: footsteps are ~60-150 ms, jumps and landings < 0.4 s.

const N = x => String(Math.round(x * 1e4) / 1e4);
const A = v => (typeof v === 'number' ? N(v) : v);
const S = (type, p = {}) => {
  let out = `s(${JSON.stringify(type)})`;
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null) out += `.${k}(${A(v)})`;
  return out;
};
const Q = s => `'${s}'`;
const late = (t, code, len) => (t > 0 ? `(${code}).late(${N(t / len)})` : code);
const mix = (len, layers) => {
  const xs = layers.filter(([, c]) => c).map(([t, c]) => late(t, c, len));
  return xs.length === 1 ? xs[0] : `stack(${xs.join(', ')})`;
};
// A glassy "ice" ping: sine carrier with an inharmonic 3.51 FM partial, fast decay.
const glass = (f, d = 0.12, g = 0.3, extra = {}) => S('sine', {
  freq: f, fm: 1.4, fmh: 3.51, fmdecay: d * 0.55, fmsustain: 0,
  attack: 0.0015, decay: d, sustain: 0, gain: g, ...extra,
});
// A metal ring / plate: inharmonic FM, longer.
const plate = (f, d = 0.2, g = 0.4, extra = {}) => S('sine', {
  freq: f, fm: 2.8, fmh: 2.76, fmdecay: d * 0.4, fmsustain: 0,
  attack: 0.001, decay: d, sustain: 0, gain: g, ...extra,
});
const sbd = (f, o = {}) => S('sbd', { freq: f, decay: 0.08, pdecay: 0.035, penv: 18, distort: 1.1, lpf: 1600, ...o });
const nburst = (o = {}) => S('white', { attack: 0.001, decay: 0.05, sustain: 0, ...o });
const crackle = (o = {}) => S('crackle', { density: 1.1, attack: 0.004, decay: 0.09, sustain: 0, ...o });
const selected = (arr, v) => arr[v % arr.length];
const hall = c => `(${c}).hall()`;

export default [
  // --- footsteps ---------------------------------------------------------------------------------
  { id: 'step_sheet', name: 'Step: sheet metal', desc: 'Thin Intake sheet-metal footfall: a papery brightness with a short inharmonic tink over a soft heel.',
    len: 0.12, tail: 0.05, variants: 6, code: v => {
      const f = selected([1, 0.93, 1.06, 0.88, 1.11, 0.97], v);
      return mix(0.12, [
        [0, nburst({ bpf: 3100 * f, bpq: 2.2, decay: 0.022, gain: 0.5 })],
        [0, plate(430 * f, 0.085, 0.4, { fm: 2.6 })],
        [0, sbd(86 * f, { decay: 0.042, pdecay: 0.018, penv: 15, distort: 0.7, lpf: 1100, gain: 0.5 })],
        [0.004, crackle({ density: 0.7, hpf: 2200, decay: 0.03, gain: v % 2 ? 0.16 : 0.1 })],
      ]);
    } },
  { id: 'step_iron', name: 'Step: cast iron', desc: 'Heavy Vertebrae cast-iron footfall: a dark boot thud with a brief low plate ring and a grainy edge.',
    len: 0.13, tail: 0.055, variants: 6, code: v => {
      const f = selected([1, 0.94, 1.05, 0.9, 1.09, 0.97], v);
      return mix(0.13, [
        [0, sbd(64 * f, { decay: 0.09, pdecay: 0.04, penv: 12, distort: 0.85, lpf: 1300, gain: 0.75 })],
        [0, nburst({ bpf: 780 * f, bpq: 1.1, decay: 0.026, gain: 0.36 })],
        [0, S('sine', { freq: 172 * f, fm: 1.7, fmh: 1.41, fmdecay: 0.07, fmsustain: 0, attack: 0.001, decay: 0.11, sustain: 0, gain: 0.26 })],
        [0.006, crackle({ density: 0.6, hpf: 1600, decay: 0.04, gain: 0.12 })],
      ]);
    } },
  { id: 'step_folio', name: 'Step: folio over stone', desc: 'Registry footfall: a muffled stone heel under a dry, papery leaf-rustle.',
    len: 0.115, tail: 0.05, variants: 6, code: v => {
      const f = selected([1, 0.92, 1.07, 0.86, 1.12, 0.96], v);
      return mix(0.115, [
        [0, sbd(80 * f, { decay: 0.05, pdecay: 0.024, penv: 12, distort: 0.6, lpf: 950, gain: 0.48 })],
        [0, nburst({ bpf: 3200 * f, bpq: 0.8, attack: 0.004, decay: 0.062, gain: 0.46 })],
        [0.005, crackle({ density: 1.0, bpf: 2600 * f, attack: 0.006, decay: 0.055, gain: 0.3 })],
      ]);
    } },
  { id: 'step_grate', name: 'Step: plank grate', desc: 'Hollow plank-grate footfall: a wooden-metal knock with a short rattling slat tick.',
    len: 0.125, tail: 0.055, variants: 6, code: v => {
      const f = selected([1, 0.94, 1.06, 0.89, 1.1, 0.97], v);
      return mix(0.125, [
        [0, sbd(96 * f, { decay: 0.065, pdecay: 0.028, penv: 14, distort: 0.8, lpf: 1150, gain: 0.62 })],
        [0, S('sine', { freq: 195 * f, penv: 9, pattack: 0.01, psustain: 1, attack: 0.002, decay: 0.06, sustain: 0, gain: 0.34 })],
        [0, nburst({ bpf: 1500 * f, bpq: 3, decay: 0.045, gain: 0.26 })],
        [0.008, crackle({ density: 0.8, hpf: 1100, decay: 0.05, gain: 0.2 })],
      ]);
    } },
  { id: 'step_crumble', name: 'Step: crumbling block', desc: 'Footstep on a fracturing block: a low thud that shakes loose a scatter of grit.',
    len: 0.15, tail: 0.06, variants: 4, code: v => {
      const f = selected([1, 0.9, 1.08, 0.95], v);
      return mix(0.15, [
        [0, sbd(82 * f, { decay: 0.07, pdecay: 0.03, penv: 14, distort: 0.8, lpf: 1100, gain: 0.58 })],
        [0, crackle({ density: 1.4, bpf: 1500 * f, decay: 0.095, gain: 0.45 })],
        [0, nburst({ bpf: 520 * f, bpq: 1, decay: 0.045, gain: 0.28 })],
        [0.012, crackle({ density: 1.2, bpf: 950 * f, attack: 0.008, decay: 0.08, gain: 0.3 })],
      ]);
    } },
  // --- jumps and landings ------------------------------------------------------------------------
  { id: 'jump', name: 'Jump', desc: 'A piston kick-off with a rising puff of air and the faintest cold glass ping.',
    len: 0.24, tail: 0.16, variants: 4, code: v => {
      const f = selected([1, 1.06, 0.95, 1.03], v);
      return mix(0.24, [
        [0, sbd(96 * f, { decay: 0.1, pdecay: 0.07, penv: 28, distort: 1.1, lpf: 1900, gain: 0.85 })],
        [0, S('white', { bpf: 760 * f, bpq: 1.2, bpenv: 2.2, bpattack: 0.04, bpdecay: 0.14, attack: 0.008, decay: 0.16, sustain: 0, gain: 0.46 })],
        [0.01, crackle({ density: 1, bpf: 1700, decay: 0.05, gain: 0.18 })],
        [0.02, glass(2300 * f, 0.1, 0.16)],
      ]);
    } },
  { id: 'airjump', name: 'Air jump', desc: 'Double jump: a lifted hiss and two cold glass partials, lighter than the first jump.',
    len: 0.26, tail: 0.18, variants: 3, code: v => {
      const f = selected([1, 1.07, 0.95], v);
      return mix(0.26, [
        [0, S('white', { bpf: 1300 * f, bpq: 1.5, bpenv: 2.5, bpattack: 0.035, bpdecay: 0.13, attack: 0.004, decay: 0.15, sustain: 0, gain: 0.52 })],
        [0.02, nburst({ bpf: 2600 * f, bpq: 2, decay: 0.08, gain: 0.25 })],
        [0, S('sine', { freq: 72 * f, penv: 16, pattack: 0.03, psustain: 1, attack: 0.003, decay: 0.09, sustain: 0, gain: 0.5 })],
        [0, glass(1760 * f, 0.13, 0.2)],
        [0.012, glass(2637 * f, 0.11, 0.15)],
      ]);
    } },
  { id: 'walljump', name: 'Wall jump', desc: 'Kicking off a wall: a metal push-off with a short scrape of grit and air.',
    len: 0.24, tail: 0.14, variants: 3, code: v => {
      const f = selected([1, 0.94, 1.06], v);
      return mix(0.24, [
        [0, sbd(104 * f, { decay: 0.09, pdecay: 0.05, penv: 24, distort: 1.1, lpf: 1900, gain: 0.8 })],
        [0, S('white', { bpf: 1150 * f, bpq: 2.4, bpenv: 1.4, bpattack: 0.01, bpdecay: 0.1, attack: 0.003, decay: 0.12, sustain: 0, gain: 0.48 })],
        [0, plate(320 * f, 0.1, 0.3, { fm: 2.2, fmh: 1.41 })],
        [0.006, crackle({ density: 1.1, bpf: 1500, decay: 0.05, gain: 0.24 })],
      ]);
    } },
  { id: 'land_soft', name: 'Soft landing', desc: 'Short-fall landing: a soft heel thump with a brushed breath of dust.',
    len: 0.16, tail: 0.08, variants: 4, code: v => {
      const f = selected([1, 0.93, 1.07, 0.88], v);
      return mix(0.16, [
        [0, sbd(86 * f, { decay: 0.075, pdecay: 0.035, penv: 16, distort: 0.9, lpf: 950, gain: 0.66 })],
        [0, nburst({ bpf: 480 * f, bpq: 0.9, attack: 0.002, decay: 0.048, gain: 0.32 })],
        [0.01, crackle({ density: 0.5, bpf: 1700, decay: 0.05, gain: 0.2 })],
      ]);
    } },
  { id: 'land_hard', name: 'Hard landing', desc: 'Long-fall landing: a deep sub thump, a crack of grit, and a cold chip in the tail.',
    len: 0.3, tail: 0.22, variants: 3, code: v => {
      const f = selected([1, 0.92, 1.07], v);
      return mix(0.3, [
        [0, sbd(56 * f, { decay: 0.22, pdecay: 0.09, penv: 24, distort: 1.8, lpf: 1500, gain: 1 })],
        [0, S('brown', { bpf: 260, bpq: 0.9, attack: 0.002, decay: 0.12, sustain: 0, gain: 0.44 })],
        [0, nburst({ bpf: 1400 * f, bpq: 1.2, decay: 0.05, gain: 0.3 })],
        [0.01, crackle({ density: 1.1, hpf: 1100, decay: 0.13, gain: 0.28 })],
        [0.015, glass(1800 * f, 0.1, 0.11)],
      ]);
    } },
  { id: 'slide', name: 'Wall slide (loop)', desc: 'A seamless wall-slide loop: back and blade grinding on the wall, a cold glassy hiss riding the friction.',
    len: 1.0, tail: 0.6, loop: true, variants: 1, code: () => mix(1.0, [
      [0, S('white', { bpf: 1500, bpq: 1.7, attack: 0.02, decay: 0.02, sustain: 1, release: 0.01, tremolo: 6, tremolodepth: 0.35, gain: 0.5 })],
      [0, S('pink', { bpf: 430, bpq: 1, attack: 0.03, decay: 0.02, sustain: 1, release: 0.01, tremolo: 5, tremolodepth: 0.3, gain: 0.3 })],
      [0, `stack(${S('sawtooth', { freq: 263, fm: 1.5, fmh: 4.13, bpf: 2100, bpq: 3, attack: 0.04, decay: 0.02, sustain: 1, release: 0.01, tremolo: 6, tremolodepth: 0.25, gain: 0.11 })}, ${S('white', { bpf: 2100, bpq: 3, attack: 0.04, decay: 0.02, sustain: 1, release: 0.01, tremolo: 6, tremolodepth: 0.25, gain: 0.045 })})`],
      [0, S('sine', { freq: 2093, fm: 0.7, fmh: 3.51, fmdecay: 0.1, fmsustain: 0.2, attack: 0.05, decay: 0.05, sustain: 0.25, release: 0.01, gain: 0.05 })],
      [0, S('crackle', { density: 0.5, hpf: 2000, attack: 0.02, decay: 0.02, sustain: 1, release: 0.01, gain: 0.15 })],
    ]) },
  // --- blade -------------------------------------------------------------------------------------
  { id: 'sword_swing', name: 'Sword swing', desc: 'A fast airy metal whoosh with a falling band and a cold glassy edge ringing after the cut.',
    len: 0.26, tail: 0.16, variants: 4, code: v => {
      const f = selected([1, 1.08, 0.93, 1.04], v);
      const sh = [0, 0.012, 0.02, 0.008][v];
      return mix(0.26, [
        [0, S('white', { bpf: 620 * f, bpq: 1.1, bpenv: 2.4, bpattack: 0.045, bpdecay: 0.12, attack: 0.006, decay: 0.13, sustain: 0, gain: 0.65 })],
        [0, S('white', { bpf: 2600 * f, bpq: 1.4, bpenv: -2.3, bpsustain: 1, bpattack: 0.16, attack: 0.005, decay: 0.2, sustain: 0, gain: 0.42 })],
        [sh, crackle({ density: 0.8, bpf: 2800 * f, attack: 0.02, decay: 0.1, gain: 0.14 })],
        [0.05 + sh, plate(880 * f, 0.16, 0.16, { fm: 1.8 })],
        [0.045 + sh, glass(2637 * f, 0.1, 0.11)],
        [0.065 + sh, glass(3520 * f, 0.08, 0.065)],
      ]);
    } },
  { id: 'sword_hit', name: 'Sword hit', desc: 'A crunchy metallic blade impact: low body, bright crunch, and a short inharmonic plate ring.',
    len: 0.24, tail: 0.16, variants: 6, code: v => {
      const f = selected([1, 0.92, 1.08, 0.86, 1.13, 0.97], v);
      return mix(0.24, [
        [0, sbd(112 * f, { decay: 0.11, pdecay: 0.05, penv: 28, distort: 1.3, lpf: 2200, gain: 0.8 })],
        [0, nburst({ bpf: 1900 * f, bpq: 0.9, attack: 0.002, decay: 0.09, gain: 0.52 })],
        [0, S('brown', { bpf: 600 * f, bpq: 0.9, attack: 0.002, decay: 0.08, sustain: 0, gain: 0.32 })],
        [0, plate(680 * f, 0.18, 0.4, { fm: 3.2 })],
        [0.005, S('sine', { freq: 465 * f, fm: 1.6, fmh: 1.41, fmdecay: 0.06, fmsustain: 0, attack: 0.001, decay: 0.16, sustain: 0, gain: 0.28 })],
        [0.01, crackle({ density: 1.5, bpf: 1600 * f, decay: 0.1, gain: 0.38 })],
        [0.01, glass(2400 * f, 0.07, 0.09)],
      ]);
    } },
  { id: 'pogo', name: 'Pogo bounce', desc: 'Downward blade bounce: a sharp hit with a springy rising sine and a cold glass flick.',
    len: 0.34, tail: 0.24, variants: 3, code: v => {
      const f = selected([1, 0.94, 1.07], v);
      return mix(0.34, [
        [0, sbd(128 * f, { decay: 0.12, pdecay: 0.05, penv: 30, distort: 1.2, lpf: 2200, gain: 0.82 })],
        [0, S('white', { bpf: 1800 * f, bpq: 1, bpenv: 1.5, bpattack: 0.02, bpdecay: 0.1, attack: 0.003, decay: 0.12, sustain: 0, gain: 0.48 })],
        [0.005, S('sine', { freq: 300 * f, penv: 14, pattack: 0.09, psustain: 1, attack: 0.004, decay: 0.2, sustain: 0, gain: 0.46 })],
        [0.01, crackle({ density: 1.4, bpf: 1800 * f, decay: 0.08, gain: 0.32 })],
        [0.04, glass(1975 * f, 0.16, 0.18)],
      ]);
    } },
  { id: 'deflect', name: 'Deflect', desc: 'A parry: bright plate clang and a cold glass ring that sparkles away.',
    len: 0.4, tail: 0.28, variants: 3, code: v => {
      const f = selected([1, 0.94, 1.07], v);
      return mix(0.4, [
        [0, plate(760 * f, 0.38, 0.62, { fm: 3.4 })],
        [0.004, S('sine', { freq: 1520 * f, fm: 2.2, fmh: 2.02, fmdecay: 0.08, fmsustain: 0, attack: 0.001, decay: 0.24, sustain: 0, gain: 0.3 })],
        [0, nburst({ bpf: 2400 * f, bpq: 2, decay: 0.03, gain: 0.5 })],
        [0, sbd(165 * f, { decay: 0.12, pdecay: 0.04, penv: 14, distort: 1.1, lpf: 2000, gain: 0.45 })],
        [0.005, glass(2900 * f, 0.22, 0.26)],
        [0.012, nburst({ bpf: 5000, bpq: 2, decay: 0.08, gain: 0.18 })],
      ]);
    } },
  // --- damage and recovery -----------------------------------------------------------------------
  { id: 'hurt', name: 'Player hurt', desc: 'Taking damage: a distorted body thump, a falling vowel cry and a crack of cold glass.',
    len: 0.42, tail: 0.26, variants: 3, code: v => {
      const f = selected([1, 0.94, 1.06], v);
      return mix(0.42, [
        [0, sbd(88 * f, { decay: 0.16, pdecay: 0.06, penv: 26, distort: 1.5, lpf: 1700, gain: 0.8 })],
        [0.004, S('sawtooth', { freq: 92 * f, penv: -12, pattack: 0.14, psustain: 1, vowel: Q('a'), lpf: 1500, attack: 0.006, decay: 0.24, sustain: 0, gain: 0.48 })],
        [0.045, S('sawtooth', { freq: 118 * f, penv: -10, pattack: 0.11, psustain: 1, vowel: Q('e'), lpf: 1400, attack: 0.01, decay: 0.16, sustain: 0, gain: 0.22 })],
        [0.008, glass(2600 * f, 0.14, 0.2)],
        [0, nburst({ bpf: 3200 * f, bpq: 2, decay: 0.04, gain: 0.3 })],
      ]);
    } },
  { id: 'hazard', name: 'Hazard sting', desc: 'Touching spikes or a hazard: a buzzing electric sting with grit and a piercing glass wire.',
    len: 0.46, tail: 0.24, variants: 2, code: v => {
      const f = selected([1, 0.9], v);
      return mix(0.46, [
        [0, S('white', { bpf: 3200 * f, bpq: 2, attack: 0.002, decay: 0.24, sustain: 0, tremolo: 38, tremolodepth: 0.8, gain: 0.5 })],
        [0, S('sawtooth', { freq: 220 * f, lpf: 2400, distort: 1.5, attack: 0.002, decay: 0.18, sustain: 0, tremolo: 28, tremolodepth: 0.7, gain: 0.32 })],
        [0, sbd(70 * f, { decay: 0.18, pdecay: 0.08, penv: 20, distort: 1.3, lpf: 1400, gain: 0.68 })],
        [0.01, crackle({ density: 2, bpf: 2200, attack: 0.01, decay: 0.28, gain: 0.44 })],
        [0.006, glass(3200 * f, 0.15, 0.18)],
      ]);
    } },
  { id: 'death', name: 'Player death', desc: 'The player falls: a heavy impact, a long sinking vowel, shattering cold glass and a low sub that gives way.',
    len: 2.4, tail: 1.5, variants: 1, code: () => mix(2.4, [
      [0, sbd(64, { decay: 0.4, pdecay: 0.2, penv: 28, distort: 1.8, lpf: 1500, gain: 0.9 })],
      [0, nburst({ bpf: 1800, bpq: 1, decay: 0.15, gain: 0.48 })],
      [0, crackle({ density: 1.5, bpf: 1200, attack: 0.01, decay: 0.4, gain: 0.4 })],
      [0.05, hall(S('sawtooth', { freq: 116, penv: -18, pattack: 1.5, psustain: 1, vowel: Q('a'), lpf: 1500, attack: 0.03, decay: 1.2, sustain: 0, gain: 0.42, release: 0.2 }))],
      [0.6, hall(S('sawtooth', { freq: 98, penv: -14, pattack: 1.2, psustain: 1, vowel: Q('o'), lpf: 1200, attack: 0.08, decay: 1.0, sustain: 0, gain: 0.36, release: 0.2 }))],
      [1.25, hall(S('sawtooth', { freq: 73.4, penv: -10, pattack: 0.8, psustain: 1, vowel: Q('u'), lpf: 900, attack: 0.1, decay: 0.8, sustain: 0, gain: 0.3, release: 0.2 }))],
      [0.15, glass(3136, 0.75, 0.26, { room: 0.35, roomsize: 5, roomlp: 4000, roomdim: 2500 })],
      [0.32, glass(2637, 0.7, 0.22, { room: 0.35, roomsize: 5, roomlp: 4000, roomdim: 2500 })],
      [0.52, glass(2093, 0.7, 0.2, { room: 0.35, roomsize: 5, roomlp: 4000, roomdim: 2500 })],
      [0.75, glass(1760, 0.65, 0.17)],
      [1.0, glass(1318, 0.6, 0.13)],
      [0.35, sbd(48, { decay: 1.8, pdecay: 0.9, penv: 20, distort: 1.4, lpf: 500, gain: 0.55 })],
      [0.2, S('pink', { bpf: 320, bpq: 1, attack: 0.2, decay: 1.6, sustain: 0, gain: 0.25 })],
    ]) },
  { id: 'respawn', name: 'Respawn', desc: 'Returning at a rest point: a rising breath of air and a cold glass D-A-F#-D motif blooming out of the hall.',
    len: 1.55, tail: 1.25, variants: 1, code: () => mix(1.55, [
      [0, sbd(70, { decay: 0.2, pdecay: 0.08, penv: 16, distort: 0.8, lpf: 1000, gain: 0.38 })],
      [0, S('white', { bpf: 240, bpq: 1.1, bpenv: 2.8, bpattack: 0.9, bpdecay: 0.25, attack: 0.35, decay: 0.9, sustain: 0, gain: 0.5 })],
      [0.05, S('sine', { freq: 293.66, attack: 0.35, decay: 0.85, sustain: 0, gain: 0.26 })],
      [0.2, S('white', { bpf: 4500, bpq: 2, attack: 0.35, decay: 0.6, sustain: 0, gain: 0.18 })],
      [0.32, glass(587.33, 0.8, 0.34, { room: 0.4, roomsize: 6, roomlp: 4500, roomdim: 3000 })],
      [0.52, glass(880, 0.7, 0.28, { room: 0.4, roomsize: 6, roomlp: 4500, roomdim: 3000 })],
      [0.72, glass(739.99, 0.9, 0.24, { room: 0.4, roomsize: 6, roomlp: 4500, roomdim: 3000 })],
      [0.98, glass(1174.66, 0.7, 0.17, { room: 0.4, roomsize: 6, roomlp: 4500, roomdim: 3000 })],
    ]) },
  { id: 'heal', name: 'Heal', desc: 'Health restored: a soft warm breath and three rising glass partials in D.',
    len: 0.78, tail: 0.65, variants: 1, code: () => mix(0.78, [
      [0, S('white', { bpf: 2200, bpq: 1.2, bpenv: 1.5, bpattack: 0.3, bpdecay: 0.3, attack: 0.15, decay: 0.45, sustain: 0, gain: 0.24 })],
      [0, S('sine', { freq: 293.66, attack: 0.08, decay: 0.5, sustain: 0, gain: 0.24 })],
      [0, glass(587.33, 0.5, 0.32, { room: 0.28, roomsize: 4, roomlp: 5000, roomdim: 3500 })],
      [0.08, glass(880, 0.5, 0.27, { room: 0.28, roomsize: 4, roomlp: 5000, roomdim: 3500 })],
      [0.16, glass(1174.66, 0.45, 0.24, { room: 0.28, roomsize: 4, roomlp: 5000, roomdim: 3500 })],
      [0.22, glass(1479.98, 0.4, 0.11, { room: 0.28, roomsize: 4, roomlp: 5000, roomdim: 3500 })],
    ]) },
  // --- grappling hook ----------------------------------------------------------------------------
  { id: 'hook_fire', name: 'Hook fires', desc: 'The grappling hook launches: a sharp latch click, a puff of air, a rising wire, and chain rattle.',
    len: 0.3, tail: 0.18, variants: 3, code: v => {
      const f = selected([1, 0.94, 1.07], v);
      return mix(0.3, [
        [0, nburst({ bpf: 3200 * f, bpq: 2.5, decay: 0.02, gain: 0.5 })],
        [0, S('square', { freq: 680 * f, decay: 0.025, sustain: 0, hpf: 900, lpf: 5200, gain: 0.26 })],
        [0, sbd(120 * f, { decay: 0.08, pdecay: 0.04, penv: 22, distort: 0.9, lpf: 1800, gain: 0.5 })],
        [0.01, crackle({ density: 1.1, hpf: 1300, attack: 0.01, decay: 0.2, gain: 0.36 })],
        [0, S('white', { bpf: 900 * f, bpq: 1, bpenv: 1.8, bpattack: 0.05, bpdecay: 0.15, attack: 0.01, decay: 0.2, sustain: 0, gain: 0.46 })],
        [0.04, S('triangle', { freq: 1318 * f, fm: 0.6, fmh: 7.02, attack: 0.01, decay: 0.16, sustain: 0, gain: 0.14 })],
      ]);
    } },
  { id: 'hook_latch', name: 'Hook latches', desc: 'The hook bites an anchor: a metallic clank, a relay click and a confirmatory glass ping.',
    len: 0.26, tail: 0.16, variants: 3, code: v => {
      const f = selected([1, 0.94, 1.06], v);
      return mix(0.26, [
        [0, plate(540 * f, 0.24, 0.52)],
        [0, sbd(140 * f, { decay: 0.1, pdecay: 0.04, penv: 20, distort: 1.1, lpf: 2000, gain: 0.62 })],
        [0, nburst({ bpf: 2600 * f, bpq: 2, decay: 0.025, gain: 0.5 })],
        [0.01, crackle({ density: 1.3, hpf: 1500, decay: 0.08, gain: 0.32 })],
        [0.015, glass(1975 * f, 0.12, 0.14)],
      ]);
    } },
  { id: 'hook_arrive', name: 'Hook arrive', desc: 'Arrival at the anchor: a zip of chain, a landing thud and a small cold shimmer.',
    len: 0.34, tail: 0.22, variants: 3, code: v => {
      const f = selected([1, 0.93, 1.07], v);
      return mix(0.34, [
        [0, S('white', { bpf: 2800 * f, bpq: 1.3, bpenv: -2.1, bpsustain: 1, bpattack: 0.15, attack: 0.005, decay: 0.2, sustain: 0, gain: 0.42 })],
        [0, crackle({ density: 1.2, hpf: 1400, attack: 0.01, decay: 0.16, gain: 0.32 })],
        [0.14, sbd(92 * f, { decay: 0.14, pdecay: 0.05, penv: 18, distort: 1, lpf: 1300, gain: 0.68 })],
        [0.16, glass(1568 * f, 0.14, 0.17)],
      ]);
    } },
  { id: 'hook_grab', name: 'Hook grabs', desc: 'Hook snags a foe or item: a short snatch, crunch of grit and a glass tick.',
    len: 0.24, tail: 0.16, variants: 3, code: v => {
      const f = selected([1, 0.92, 1.07], v);
      return mix(0.24, [
        [0, sbd(126 * f, { decay: 0.1, pdecay: 0.04, penv: 22, distort: 1.1, lpf: 1900, gain: 0.64 })],
        [0, nburst({ bpf: 1900 * f, bpq: 1.2, decay: 0.05, gain: 0.46 })],
        [0, crackle({ density: 1.4, bpf: 1700 * f, decay: 0.09, gain: 0.38 })],
        [0.006, S('white', { bpf: 1800 * f, bpq: 1.5, bpenv: -1.5, bpsustain: 1, bpattack: 0.08, attack: 0.003, decay: 0.1, sustain: 0, gain: 0.32 })],
        [0.01, glass(2349 * f, 0.1, 0.18)],
      ]);
    } },
  { id: 'hook_spent', name: 'Hook spent', desc: 'Hook cannot fire: a hollow dead click with a limp little rattle.',
    len: 0.22, tail: 0.12, variants: 2, code: v => {
      const f = selected([1, 0.85], v);
      return mix(0.22, [
        [0, S('square', { freq: 520 * f, decay: 0.03, sustain: 0, hpf: 900, lpf: 4200, gain: 0.3 })],
        [0, nburst({ bpf: 1600 * f, bpq: 2, decay: 0.025, gain: 0.42 })],
        [0, S('sine', { freq: 210 * f, fm: 1.2, fmh: 1.41, fmdecay: 0.05, fmsustain: 0, attack: 0.001, decay: 0.1, sustain: 0, gain: 0.28 })],
        [0.02, crackle({ density: 0.8, hpf: 1300, decay: 0.07, gain: 0.22 })],
      ]);
    } },
];
