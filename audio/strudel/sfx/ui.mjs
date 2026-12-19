// Interface sound effects for JUMP · The Unending Works (Strudel sources).
// Subtle, short, clean but in-world: latches, relays and small metal clicks rather than bleeps.
// Dialogue blips are eight distinct speaker voice tones made with Strudel's vowel formant filter.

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
const selected = (arr, v) => arr[v % arr.length];
const glass = (f, d = 0.14, g = 0.26, extra = {}) => S('sine', {
  freq: f, fm: 1.4, fmh: 3.51, fmdecay: d * 0.55, fmsustain: 0,
  attack: 0.0015, decay: d, sustain: 0, gain: g, ...extra,
});
const latch = (f = 1, g = 0.25) => [
  [0, S('square', { freq: 1400 * f, decay: 0.01, sustain: 0, hpf: 1300, lpf: 5200, gain: g })],
  [0, S('white', { bpf: 3200 * f, bpq: 2.2, attack: 0.001, decay: 0.013, sustain: 0, gain: g * 1.2 })],
];
const paper = (o = {}) => S('white', { bpf: 2400, bpq: 0.8, attack: 0.01, decay: 0.14, sustain: 0, ...o });

export default [
  { id: 'type', name: 'Dialogue type tick', desc: 'Tiny dry tick of a typebar hitting paper: a restrained mechanical tap that repeats per character.',
    len: 0.055, tail: 0.04, variants: 6, code: v => {
      const f = selected([1, 0.92, 1.07, 0.86, 1.13, 0.97], v);
      return mix(0.055, [
        [0, S('square', { freq: 1400 * f, decay: 0.008, sustain: 0, hpf: 1400, lpf: 5000, gain: 0.26 })],
        [0, S('white', { bpf: 3300 * f, bpq: 2.5, attack: 0.001, decay: 0.011, sustain: 0, gain: 0.3 })],
        [0, S('sine', { freq: 2500 * f, fm: 1.2, fmh: 2.76, fmdecay: 0.01, fmsustain: 0, attack: 0.001, decay: 0.02, sustain: 0, gain: 0.13 })],
      ]);
    } },
  { id: 'equip_fail', name: 'Cannot equip', desc: 'Refusal: two dull relay clacks with a damped body, no ring.',
    len: 0.26, tail: 0.14, variants: 2, code: v => {
      const f = selected([1, 0.88], v);
      return mix(0.26, [
        [0, S('sbd', { freq: 130 * f, decay: 0.1, pdecay: 0.04, penv: 12, distort: 0.8, lpf: 900, gain: 0.5 })],
        [0, S('white', { bpf: 900 * f, bpq: 1.2, attack: 0.001, decay: 0.04, sustain: 0, gain: 0.3 })],
        [0, S('square', { freq: 300 * f, decay: 0.03, sustain: 0, hpf: 500, lpf: 2500, gain: 0.22 })],
        [0.09, S('sbd', { freq: 100 * f, decay: 0.09, pdecay: 0.035, penv: 10, distort: 0.8, lpf: 800, gain: 0.35 })],
        [0.09, S('square', { freq: 240 * f, decay: 0.03, sustain: 0, hpf: 450, lpf: 2200, gain: 0.18 })],
      ]);
    } },
  { id: 'lore', name: 'Read lore page', desc: 'A page turned: dry paper rustle followed by two soft cold glass chimes.',
    len: 1.05, tail: 0.85, variants: 1, code: () => mix(1.05, [
      [0, S('white', { bpf: 480, bpq: 0.8, bpenv: 1.8, bpattack: 0.15, bpdecay: 0.25, attack: 0.03, decay: 0.35, sustain: 0, gain: 0.38 })],
      [0.05, S('white', { bpf: 2600, bpq: 0.8, attack: 0.02, decay: 0.3, sustain: 0, gain: 0.28 })],
      [0.02, S('crackle', { density: 1.3, bpf: 2500, attack: 0.02, decay: 0.35, sustain: 0, gain: 0.32 })],
      [0.3, glass(587.33, 0.7, 0.26, { room: 0.32, roomsize: 5, roomlp: 4500, roomdim: 3000 })],
      [0.42, glass(739.99, 0.65, 0.19, { room: 0.32, roomsize: 5, roomlp: 4500, roomdim: 3000 })],
      [0.55, glass(880, 0.6, 0.14, { room: 0.32, roomsize: 5, roomlp: 4500, roomdim: 3000 })],
    ]) },
  { id: 'blip', name: 'Dialogue voice blip', desc: 'Speaker voice blip: eight distinct short vowel tones (different formants, pitch, brightness and fall) for the game\'s speakers.',
    len: 0.095, tail: 0.05, variants: 8, code: v => {
      const voices = [
        { v: 'a', f: 132, lpf: 1800, d: 0.062, drop: 1.5, bright: 0.5 },
        { v: 'o', f: 110, lpf: 1400, d: 0.074, drop: 1, bright: 0.4 },
        { v: 'e', f: 175, lpf: 2200, d: 0.058, drop: 2, bright: 0.6 },
        { v: 'i', f: 198, lpf: 2400, d: 0.054, drop: 2.5, bright: 0.65 },
        { v: 'u', f: 123, lpf: 1300, d: 0.07, drop: 0.8, bright: 0.35 },
        { v: 'ae', f: 156, lpf: 2000, d: 0.06, drop: 1.8, bright: 0.55 },
        { v: 'uh', f: 104, lpf: 1600, d: 0.078, drop: 1.2, bright: 0.45 },
        { v: 'y', f: 210, lpf: 2300, d: 0.054, drop: 2.2, bright: 0.6 },
      ][v];
      return mix(0.095, [
        [0, S('sawtooth', { freq: voices.f, rise: undefined, vowel: Q(voices.v), lpf: voices.lpf, attack: 0.006, decay: voices.d, sustain: 0, gain: 0.5 * voices.bright + 0.15 })],
        [0, S('sine', { freq: voices.f, attack: 0.005, decay: voices.d * 0.9, sustain: 0, gain: 0.24 })],
        [0.002, S('white', { bpf: 1800, bpq: 1.4, attack: 0.004, decay: 0.022, sustain: 0, gain: 0.1 })],
        [0.01, S('sine', { freq: voices.f * voices.drop, attack: 0.006, decay: voices.d * 0.7, sustain: 0, gain: 0.08 })],
      ]);
    } },
  { id: 'banner', name: 'Banner', desc: 'An area or event banner: a low iron-organ swell under a two-note toll and cold glass halo.',
    len: 1.0, tail: 0.75, variants: 1, code: () => mix(1.0, [
      [0, S('sawtooth', { freq: 146.83, lpf: 900, attack: 0.08, decay: 0.78, sustain: 0, gain: 0.34, room: 0.45, roomsize: 6, roomlp: 3500, roomdim: 2200 })],
      [0, S('sawtooth', { freq: 220, lpf: 800, attack: 0.1, decay: 0.75, sustain: 0, gain: 0.18, room: 0.42, roomsize: 5, roomlp: 3500, roomdim: 2200 })],
      [0, S('sine', { freq: 293.66, fm: 2.2, fmh: 1.41, fmdecay: 0.8, fmsustain: 0, attack: 0.002, decay: 0.92, sustain: 0, gain: 0.42, room: 0.42, roomsize: 5, roomlp: 3500, roomdim: 2200 })],
      [0.06, glass(587.33, 0.65, 0.22, { room: 0.42, roomsize: 5, roomlp: 4000, roomdim: 2500 })],
      [0.16, glass(880, 0.58, 0.16, { room: 0.42, roomsize: 5, roomlp: 4000, roomdim: 2500 })],
      [0.02, S('white', { bpf: 600, bpq: 1, bpenv: 1.5, bpattack: 0.3, bpdecay: 0.5, attack: 0.15, decay: 0.8, sustain: 0, gain: 0.2 })],
    ]) },
  { id: 'map_open', name: 'Map opens', desc: 'A folio map unfolding: paper swish and roll, a latch click and a soft glass confirmation.',
    len: 0.38, tail: 0.24, variants: 2, code: v => {
      const f = selected([1, 0.93], v);
      return mix(0.38, [
        [0, S('white', { bpf: 420 * f, bpq: 0.8, bpenv: 2, bpattack: 0.12, bpdecay: 0.18, attack: 0.02, decay: 0.3, sustain: 0, gain: 0.42 })],
        [0.01, S('crackle', { density: 1.2, bpf: 2400 * f, attack: 0.02, decay: 0.25, sustain: 0, gain: 0.32 })],
        [0.16, S('square', { freq: 700 * f, decay: 0.015, sustain: 0, hpf: 1100, lpf: 5000, gain: 0.22 })],
        [0.16, S('white', { bpf: 2800 * f, bpq: 2, attack: 0.001, decay: 0.018, sustain: 0, gain: 0.32 })],
        [0.18, glass(880 * f, 0.2, 0.18)],
        [0, S('white', { bpf: 300, bpq: 1, bpenv: 1.5, bpattack: 0.05, bpdecay: 0.2, attack: 0.05, decay: 0.25, sustain: 0, gain: 0.24 })],
      ]);
    } },
  { id: 'map_close', name: 'Map closes', desc: 'The map folds away: paper folding back down, a soft cover thud and a latch click.',
    len: 0.3, tail: 0.18, variants: 2, code: v => {
      const f = selected([1, 0.92], v);
      return mix(0.3, [
        [0, S('white', { bpf: 2400 * f, bpq: 0.8, bpenv: -1.5, bpsustain: 1, bpattack: 0.15, attack: 0.01, decay: 0.2, sustain: 0, gain: 0.38 })],
        [0.01, S('crackle', { density: 1.1, bpf: 1800 * f, attack: 0.01, decay: 0.18, sustain: 0, gain: 0.28 })],
        [0.14, S('sbd', { freq: 150 * f, decay: 0.09, pdecay: 0.035, penv: 12, distort: 0.8, lpf: 1200, gain: 0.44 })],
        [0.14, S('square', { freq: 640 * f, decay: 0.016, sustain: 0, hpf: 1000, lpf: 4500, gain: 0.2 })],
        [0.15, glass(660 * f, 0.15, 0.13)],
      ]);
    } },
  { id: 'menu_move', name: 'Menu move', desc: 'Cursor move: a tiny latch-and-plate tick, three close pitches.',
    len: 0.1, tail: 0.06, variants: 3, code: v => {
      const f = selected([1, 1.12, 0.9], v);
      return mix(0.1, [
        [0, S('square', { freq: 1800 * f, decay: 0.011, sustain: 0, hpf: 1200, lpf: 5200, gain: 0.3 })],
        [0, S('white', { bpf: 3200 * f, bpq: 2, attack: 0.001, decay: 0.011, sustain: 0, gain: 0.26 })],
        [0, S('sine', { freq: 2400 * f, fm: 1.5, fmh: 2.76, fmdecay: 0.02, fmsustain: 0, attack: 0.001, decay: 0.04, sustain: 0, gain: 0.18 })],
      ]);
    } },
  { id: 'menu_select', name: 'Menu select', desc: 'Confirm: a solid latch and relay click under two rising cold glass notes in D.',
    len: 0.32, tail: 0.2, variants: 1, code: () => mix(0.32, [
      [0, S('square', { freq: 720, decay: 0.02, sustain: 0, hpf: 900, lpf: 4800, gain: 0.26 })],
      [0, S('white', { bpf: 2600, bpq: 2, attack: 0.001, decay: 0.022, sustain: 0, gain: 0.4 })],
      [0, S('sbd', { freq: 160, decay: 0.07, pdecay: 0.03, penv: 12, distort: 0.9, lpf: 1600, gain: 0.36 })],
      [0.02, glass(587.33, 0.22, 0.26, { room: 0.2, roomsize: 1.5, roomlp: 7000 })],
      [0.09, glass(880, 0.2, 0.22, { room: 0.2, roomsize: 1.5, roomlp: 7000 })],
      [0.09, S('sine', { freq: 1174.66, fm: 2.5, fmh: 3.51, fmdecay: 0.1, fmsustain: 0, attack: 0.002, decay: 0.25, sustain: 0, gain: 0.1 })],
    ]) },
  { id: 'menu_back', name: 'Menu back', desc: 'Back: a latch click and two falling cold glass notes settling down.',
    len: 0.3, tail: 0.18, variants: 1, code: () => mix(0.3, [
      [0, S('square', { freq: 600, decay: 0.018, sustain: 0, hpf: 900, lpf: 4500, gain: 0.24 })],
      [0, S('white', { bpf: 2200, bpq: 2, attack: 0.001, decay: 0.02, sustain: 0, gain: 0.34 })],
      [0, glass(587.33, 0.18, 0.22, { room: 0.2, roomsize: 1.5, roomlp: 7000 })],
      [0.07, glass(440, 0.2, 0.2, { room: 0.2, roomsize: 1.5, roomlp: 7000 })],
      [0.07, S('sbd', { freq: 120, decay: 0.09, pdecay: 0.03, penv: 10, distort: 0.8, lpf: 1000, gain: 0.26 })],
    ]) },
  { id: 'pause', name: 'Pause', desc: 'Pausing: a brake latch snaps and a damped low relay sinks closed.',
    len: 0.5, tail: 0.3, variants: 1, code: () => mix(0.5, [
      [0, S('square', { freq: 480, decay: 0.03, sustain: 0, hpf: 700, lpf: 3500, gain: 0.28 })],
      [0, S('white', { bpf: 1500, bpq: 1.5, attack: 0.001, decay: 0.04, sustain: 0, gain: 0.28 })],
      [0, S('sbd', { freq: 90, decay: 0.22, pdecay: 0.08, penv: 14, distort: 0.9, lpf: 900, gain: 0.45 })],
      [0.01, S('sine', { freq: 147, penv: -9, pattack: 0.25, psustain: 1, attack: 0.02, decay: 0.38, sustain: 0, gain: 0.26 })],
      [0.02, glass(660, 0.16, 0.12, { room: 0.2, roomsize: 2 })],
    ]) },
  { id: 'unpause', name: 'Unpause', desc: 'Resuming: a relay releases and a small cold tone lifts back up.',
    len: 0.42, tail: 0.25, variants: 1, code: () => mix(0.42, [
      [0, S('square', { freq: 720, decay: 0.02, sustain: 0, hpf: 900, lpf: 4500, gain: 0.24 })],
      [0, S('white', { bpf: 2600, bpq: 2, attack: 0.001, decay: 0.025, sustain: 0, gain: 0.32 })],
      [0, S('sbd', { freq: 100, decay: 0.12, pdecay: 0.05, penv: 18, distort: 0.9, lpf: 1300, gain: 0.34 })],
      [0.01, S('sine', { freq: 220, penv: 9, pattack: 0.18, psustain: 1, attack: 0.015, decay: 0.3, sustain: 0, gain: 0.24 })],
      [0.05, glass(880, 0.24, 0.18, { room: 0.2, roomsize: 2 })],
    ]) },
  { id: 'save', name: 'Game saved', desc: 'Saving: a small ledger stamp and latch, then two quiet cold bell notes settling in the room.',
    len: 0.72, tail: 0.55, variants: 1, code: () => mix(0.72, [
      [0, S('sbd', { freq: 120, decay: 0.12, pdecay: 0.04, penv: 12, distort: 0.9, lpf: 1200, gain: 0.38 })],
      [0, S('white', { bpf: 2200, bpq: 0.9, attack: 0.002, decay: 0.08, sustain: 0, gain: 0.26 })],
      [0, S('square', { freq: 700, decay: 0.016, sustain: 0, hpf: 1000, lpf: 4500, gain: 0.2 })],
      [0.12, glass(587.33, 0.5, 0.26, { room: 0.3, roomsize: 4, roomlp: 5000, roomdim: 3500 })],
      [0.22, glass(880, 0.45, 0.18, { room: 0.3, roomsize: 4, roomlp: 5000, roomdim: 3500 })],
      [0.3, glass(1174.66, 0.35, 0.09, { room: 0.3, roomsize: 4, roomlp: 5000, roomdim: 3500 })],
    ]) },
];
