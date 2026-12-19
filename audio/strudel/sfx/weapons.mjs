// Weapon sound effects for JUMP · The Unending Works (Strudel sources).
// Weighty, industrial cartridge weapons: each one has its own body and mechanism. The machine gun
// is kept under 100 ms because it fires in rapid bursts; the sniper keeps a long cold hall tail.

const N = x => String(Math.round(x * 1e4) / 1e4);
const A = v => (typeof v === 'number' ? N(v) : v);
const S = (type, p = {}) => {
  let out = `s(${JSON.stringify(type)})`;
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null) out += `.${k}(${A(v)})`;
  return out;
};
const late = (t, code, len) => (t > 0 ? `(${code}).late(${N(t / len)})` : code);
const mix = (len, layers) => {
  const xs = layers.filter(([, c]) => c).map(([t, c]) => late(t, c, len));
  return xs.length === 1 ? xs[0] : `stack(${xs.join(', ')})`;
};
const selected = (arr, v) => arr[v % arr.length];
const sbd = (f, o = {}) => S('sbd', { freq: f, decay: 0.1, pdecay: 0.04, penv: 20, distort: 1.2, lpf: 1800, ...o });
const nburst = (o = {}) => S('white', { attack: 0.001, decay: 0.05, sustain: 0, ...o });
const crackle = (o = {}) => S('crackle', { density: 1.1, attack: 0.004, decay: 0.09, sustain: 0, ...o });
const glass = (f, d = 0.12, g = 0.2, extra = {}) => S('sine', {
  freq: f, fm: 1.4, fmh: 3.51, fmdecay: d * 0.55, fmsustain: 0,
  attack: 0.0015, decay: d, sustain: 0, gain: g, ...extra,
});
const plate = (f, d = 0.2, g = 0.35, extra = {}) => S('sine', {
  freq: f, fm: 2.8, fmh: 2.76, fmdecay: d * 0.4, fmsustain: 0,
  attack: 0.001, decay: d, sustain: 0, gain: g, ...extra,
});

export default [
  { id: 'pistol', name: 'Pistol shot', desc: 'A weighty industrial sidearm: tight sub punch, sharp mechanic crack, and a short plate ring with a cold glass tick.',
    len: 0.24, tail: 0.2, variants: 4, code: v => {
      const f = selected([1, 0.93, 1.07, 0.88], v);
      return mix(0.24, [
        [0, sbd(112 * f, { decay: 0.12, pdecay: 0.05, penv: 26, distort: 1.4, lpf: 2200, gain: 0.9 })],
        [0, nburst({ bpf: 2400 * f, bpq: 0.9, decay: 0.07, gain: 0.58 })],
        [0, S('white', { bpf: 900 * f, bpq: 1, decay: 0.09, gain: 0.32 })],
        [0.004, plate(540 * f, 0.12, 0.28, { fm: 2.4 })],
        [0.008, crackle({ density: 1.2, bpf: 1800 * f, decay: 0.05, gain: v % 2 ? 0.2 : 0.12 })],
        [0.01, glass(2400 * f, 0.08, 0.09)],
      ]);
    } },
  { id: 'machinegun', name: 'Machine gun shot', desc: 'Very short automatic round: a tight metallic pop with a dry body, made to stack in rapid fire.',
    len: 0.085, tail: 0.07, variants: 8, code: v => {
      const f = selected([1, 0.92, 1.06, 0.88, 1.1, 0.95, 0.85, 1.03], v);
      return mix(0.085, [
        [0, sbd(148 * f, { decay: 0.055, pdecay: 0.025, penv: 20, distort: 1.2, lpf: 2400, gain: 0.8 })],
        [0, nburst({ bpf: 2600 * f, bpq: 1.2, decay: 0.028, gain: 0.52 })],
        [0, S('brown', { bpf: 700 * f, bpq: 1, decay: 0.035, gain: 0.28 })],
        [0.002, S('square', { freq: 740 * f, decay: 0.014, sustain: 0, hpf: 1100, lpf: 4600, gain: 0.16 })],
      ]);
    } },
  { id: 'rpg_fire', name: 'Rocket launcher fire', desc: 'A heavy launcher discharge: low ignition thump, rising rocket roar and a long hiss of exhaust.',
    len: 0.72, tail: 0.5, variants: 2, code: v => {
      const f = selected([1, 0.92], v);
      return mix(0.72, [
        [0, sbd(64 * f, { decay: 0.32, pdecay: 0.09, penv: 26, distort: 1.6, lpf: 1500, gain: 0.9 })],
        [0, S('white', { bpf: 320 * f, bpq: 0.8, bpenv: 2.2, bpattack: 0.18, bpdecay: 0.4, attack: 0.02, decay: 0.65, sustain: 0, gain: 0.58 })],
        [0, S('brown', { bpf: 190, bpq: 0.7, attack: 0.03, decay: 0.6, sustain: 0, gain: 0.48 })],
        [0, `stack(${S('sawtooth', { freq: 74 * f, distort: 1.4, lpf: 900, attack: 0.02, decay: 0.55, sustain: 0, gain: 0.28 })}, ${S('pink', { bpf: 900, bpq: 1, attack: 0.02, decay: 0.55, sustain: 0, gain: 0.14 })})`],
        [0.04, crackle({ density: 1.2, bpf: 1500, attack: 0.05, decay: 0.5, gain: 0.26 })],
        [0.1, S('white', { bpf: 4200, bpq: 1, attack: 0.1, decay: 0.45, sustain: 0, gain: 0.2 })],
      ]);
    } },
  { id: 'blast', name: 'Blast', desc: 'A rocket explosion: saturated sub slam, brown roar, tearing noise and falling debris in a short hall.',
    len: 1.0, tail: 0.85, variants: 3, code: v => {
      const f = selected([1, 0.9, 1.08], v);
      return mix(1.0, [
        [0, sbd(52 * f, { decay: 0.55, pdecay: 0.22, penv: 30, distort: 2.2, lpf: 1400, gain: 1 })],
        [0, S('brown', { bpf: 180, bpq: 0.7, attack: 0.002, decay: 0.55, sustain: 0, gain: 0.68 })],
        [0, nburst({ bpf: 1400 * f, bpq: 0.8, attack: 0.002, decay: 0.28, gain: 0.54 })],
        [0.02, crackle({ density: 2, bpf: 1000 * f, attack: 0.005, decay: 0.5, gain: 0.44, room: 0.32, roomsize: 5, roomlp: 2600, roomdim: 1800 })],
        [0, S('white', { bpf: 2200 * f, bpq: 1, bpenv: -2.2, bpsustain: 1, bpattack: 0.35, attack: 0.003, decay: 0.5, sustain: 0, gain: 0.34 })],
        [0.06, S('white', { bpf: 3200, bpq: 1.5, attack: 0.005, decay: 0.18, sustain: 0, gain: 0.22 })],
      ]);
    } },
  { id: 'sniper', name: 'Sniper shot', desc: 'A long rifle crack: huge sharp body, a falling whistle, and a cold metallic ring echoing down the hall.',
    len: 1.0, tail: 1.0, variants: 2, code: v => {
      const f = selected([1, 0.93], v);
      return mix(1.0, [
        [0, sbd(68 * f, { decay: 0.35, pdecay: 0.1, penv: 32, distort: 1.8, lpf: 2000, gain: 0.95 })],
        [0, nburst({ bpf: 3600 * f, bpq: 0.9, decay: 0.08, gain: 0.7 })],
        [0, S('white', { bpf: 1200 * f, bpq: 0.9, decay: 0.18, gain: 0.44 })],
        [0, S('white', { bpf: 2400 * f, bpq: 3, bpenv: -2.4, bpsustain: 1, bpattack: 0.5, attack: 0.01, decay: 0.8, sustain: 0, gain: 0.26, room: 0.42, roomsize: 7, roomlp: 2800, roomdim: 3000 })],
        [0.005, S('sine', { freq: 140 * f, fm: 1.5, fmh: 1.41, fmdecay: 0.3, fmsustain: 0, attack: 0.001, decay: 0.9, sustain: 0, gain: 0.22, room: 0.42, roomsize: 7, roomlp: 2800, roomdim: 3000 })],
        [0.02, crackle({ density: 0.8, bpf: 1600, attack: 0.02, decay: 0.6, gain: 0.2, room: 0.35, roomsize: 6, roomlp: 3000, roomdim: 2500 })],
        [0.02, glass(2637 * f, 0.16, 0.14)],
      ]);
    } },
  { id: 'dry', name: 'Weapon dry', desc: 'Out of ammo: a small dead pin-click and hollow metal knock.',
    len: 0.15, tail: 0.09, variants: 3, code: v => {
      const f = selected([1, 0.93, 1.07], v);
      return mix(0.15, [
        [0, S('square', { freq: 620 * f, decay: 0.02, sustain: 0, hpf: 800, lpf: 4200, gain: 0.28 })],
        [0, nburst({ bpf: 1900 * f, bpq: 2, decay: 0.02, gain: 0.38 })],
        [0, sbd(160 * f, { decay: 0.05, pdecay: 0.02, penv: 12, distort: 0.9, lpf: 1800, gain: 0.4 })],
        [0.03, crackle({ density: 0.7, hpf: 1300, decay: 0.05, gain: 0.18 })],
      ]);
    } },
  { id: 'swap', name: 'Weapon swap', desc: 'Changing weapon: an airy handling swipe and a ratcheting two-click metal seat with a cold glass tick.',
    len: 0.3, tail: 0.18, variants: 3, code: v => {
      const f = selected([1, 0.93, 1.07], v);
      return mix(0.3, [
        [0, S('white', { bpf: 700 * f, bpq: 1, bpenv: 1.6, bpattack: 0.07, bpdecay: 0.1, attack: 0.01, decay: 0.14, sustain: 0, gain: 0.32 })],
        [0.09, S('square', { freq: 700 * f, decay: 0.02, sustain: 0, hpf: 900, lpf: 4600, gain: 0.22 })],
        [0.09, nburst({ bpf: 2500 * f, bpq: 2, decay: 0.02, gain: 0.38 })],
        [0.09, sbd(180 * f, { decay: 0.06, pdecay: 0.025, penv: 14, distort: 1, lpf: 1800, gain: 0.48 })],
        [0.16, S('square', { freq: 520 * f, decay: 0.02, sustain: 0, hpf: 800, lpf: 4200, gain: 0.2 })],
        [0.16, nburst({ bpf: 1800 * f, bpq: 2, decay: 0.025, gain: 0.34 })],
        [0.16, sbd(120 * f, { decay: 0.07, pdecay: 0.03, penv: 12, distort: 1, lpf: 1500, gain: 0.44 })],
        [0.17, plate(620 * f, 0.1, 0.2, { fm: 2 })],
        [0.17, glass(1975 * f, 0.08, 0.1)],
      ]);
    } },
];
