// World, mechanism and room sound effects for JUMP · The Unending Works (Strudel sources).
// Intake sheet metal, Vertebrae cast iron, Registry folio and stone: levers, shutters, lifts,
// crumbling floors, doors and the two small rituals of the game (resting and finding a secret).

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
const dur = (type, frac) => `${type}@${N(frac)} ~@${N(1 - frac)}`;
const sbd = (f, o = {}) => S('sbd', { freq: f, decay: 0.12, pdecay: 0.05, penv: 18, distort: 1.1, lpf: 1500, ...o });
const nburst = (o = {}) => S('white', { attack: 0.002, decay: 0.06, sustain: 0, ...o });
const crackle = (o = {}) => S('crackle', { density: 1.2, attack: 0.005, decay: 0.12, sustain: 0, ...o });
const glass = (f, d = 0.2, g = 0.26, extra = {}) => S('sine', {
  freq: f, fm: 1.4, fmh: 3.51, fmdecay: d * 0.55, fmsustain: 0,
  attack: 0.0015, decay: d, sustain: 0, gain: g, ...extra,
});
const plate = (f, d = 0.2, g = 0.3, extra = {}) => S('sine', {
  freq: f, fm: 2.8, fmh: 2.76, fmdecay: d * 0.4, fmsustain: 0,
  attack: 0.001, decay: d, sustain: 0, gain: g, ...extra,
});
const room = (r = 0.32, size = 5, lp = 4500, dim = 3000) => ({ room: r, roomsize: size, roomlp: lp, roomdim: dim });
const click = (f = 1, g = 0.25) => `stack(${S('square', { freq: 700 * f, decay: 0.016, sustain: 0, hpf: 900, lpf: 4600, gain: g })}, ${S('white', { bpf: 2600 * f, bpq: 2, attack: 0.001, decay: 0.02, sustain: 0, gain: g * 1.5 })})`;

export default [
  { id: 'pickup', name: 'Pickup', desc: 'Item collected: a tiny latch and three rising cold glass notes in D with a soft room tail.',
    len: 0.55, tail: 0.55, variants: 1, code: () => mix(0.55, [
      [0, click(1, 0.15)],
      [0, S('sine', { freq: 293.66, attack: 0.01, decay: 0.3, sustain: 0, gain: 0.2 })],
      [0.02, glass(880, 0.45, 0.3, room(0.28, 4, 5000, 3500))],
      [0.08, glass(1318.51, 0.4, 0.26, room(0.28, 4, 5000, 3500))],
      [0.14, glass(1760, 0.35, 0.2, room(0.28, 4, 5000, 3500))],
    ]) },
  { id: 'module', name: 'Module pickup', desc: 'An upgrade found: mechanical unfurl, a warm low fifth, and a rising D-A-D-F# glass-and-bell figure in the hall.',
    len: 1.15, tail: 1.1, variants: 1, code: () => mix(1.15, [
      [0, S('square', { freq: 720, decay: 0.02, sustain: 0, hpf: 900, lpf: 4600, gain: 0.2 })],
      [0, S('white', { bpf: 2600, bpq: 1.8, attack: 0.001, decay: 0.025, sustain: 0, gain: 0.32 })],
      [0, S('sbd', { freq: 120, decay: 0.12, pdecay: 0.04, penv: 14, distort: 0.9, lpf: 1300, gain: 0.35 })],
      [0.02, S('white', { bpf: 500, bpq: 0.8, bpenv: 1.8, bpattack: 0.15, bpdecay: 0.25, attack: 0.03, decay: 0.35, sustain: 0, gain: 0.28 })],
      [0, S('sawtooth', { freq: 73.42, lpf: 850, attack: 0.08, decay: 0.95, sustain: 0, gain: 0.26, ...room(0.45, 7, 3800, 2600) })],
      [0, S('sawtooth', { freq: 110, lpf: 800, attack: 0.1, decay: 0.9, sustain: 0, gain: 0.18, ...room(0.45, 7, 3800, 2600) })],
      [0, S('white', { bpf: 3200, bpq: 2, attack: 0.15, decay: 0.8, sustain: 0, gain: 0.18 })],
      [0, glass(587.33, 0.9, 0.32, room(0.45, 7, 4800, 3200))],
      [0.12, glass(880, 0.85, 0.27, room(0.45, 7, 4800, 3200))],
      [0.24, glass(1174.66, 0.8, 0.24, room(0.45, 7, 4800, 3200))],
      [0.38, glass(1479.98, 0.75, 0.2, room(0.45, 7, 4800, 3200))],
      [0.12, plate(440, 0.8, 0.16, { fm: 2.5, fmh: 2.76, ...room(0.45, 7, 4500, 3000) })],
    ]) },
  { id: 'rest', name: 'Rest', desc: 'Resting at a rest point: a long steam exhale, a low warm breath and the cold D-A-D glass chimes of safe ground.',
    len: 2.0, tail: 1.5, variants: 1, code: () => mix(2.0, [
      [0, S('white', { bpf: 3200, bpq: 1.2, attack: 0.02, decay: 0.4, sustain: 0, gain: 0.18 })],
      [0.05, S('white', { bpf: 1200, bpq: 1, bpenv: -1.5, bpsustain: 1, bpattack: 0.9, attack: 0.3, decay: 1.6, sustain: 0, gain: 0.36 })],
      [0.05, S('brown', { bpf: 300, bpq: 0.8, attack: 0.3, decay: 1.5, sustain: 0, gain: 0.26 })],
      [0, S('sine', { freq: 73.42, attack: 0.5, decay: 1.6, sustain: 0, gain: 0.3 })],
      [0.35, glass(293.66, 1.6, 0.32, room(0.5, 8, 4500, 3000))],
      [0.55, glass(440, 1.5, 0.26, room(0.5, 8, 4500, 3000))],
      [0.8, glass(587.33, 1.4, 0.23, room(0.5, 8, 4500, 3000))],
      [1.05, glass(880, 1.2, 0.17, room(0.5, 8, 4500, 3000))],
    ]) },
  { id: 'lever', name: 'Lever pull', desc: 'A heavy lever hauled over: a rising metal-in-wood creak, ratchet clicks and a deep latching clunk.',
    len: 1.0, tail: 0.7, variants: 1, code: () => mix(1.0, [
      [0, `stack(${S(dur('sawtooth', 0.48), { freq: 90, fm: 1.5, fmh: 4.13, bpf: 1700, bpq: 3, penv: 12, pattack: 0.3, psustain: 1, attack: 0.05, decay: 0.4, sustain: 0.55, release: 0.12, gain: 0.34 })}, ${S(dur('pink', 0.48), { bpf: 1700, bpq: 3, attack: 0.05, decay: 0.4, sustain: 0.55, release: 0.12, gain: 0.14 })})`],
      [0, S('white', { bpf: 1100, bpq: 2, bpenv: 1.2, bpattack: 0.2, bpdecay: 0.2, attack: 0.05, decay: 0.36, sustain: 0, gain: 0.28 })],
      [0.1, click(0.9, 0.16)],
      [0.17, click(1.0, 0.18)],
      [0.24, click(1.1, 0.18)],
      [0.32, click(1.22, 0.18)],
      [0.42, S('white', { bpf: 1700, bpq: 2, attack: 0.001, decay: 0.02, sustain: 0, gain: 0.25 })],
      [0.56, sbd(84, { decay: 0.3, pdecay: 0.1, penv: 22, distort: 1.3, lpf: 1600, gain: 0.9 })],
      [0.56, S('sine', { freq: 210, fm: 2.2, fmh: 1.41, fmdecay: 0.2, fmsustain: 0, attack: 0.001, decay: 0.5, sustain: 0, gain: 0.38, ...room(0.28, 4, 3500, 2500) })],
      [0.57, crackle({ density: 1, hpf: 1200, decay: 0.2, gain: 0.28 })],
    ]) },
  { id: 'lever_dry', name: 'Lever stuck', desc: 'A lever that will not move: a dull clack and a short dry creak that stops dead.',
    len: 0.24, tail: 0.16, variants: 2, code: v => {
      const f = selected([1, 0.86], v);
      return mix(0.24, [
        [0, sbd(120 * f, { decay: 0.1, pdecay: 0.04, penv: 10, distort: 0.9, lpf: 900, gain: 0.5 })],
        [0, nburst({ bpf: 800 * f, bpq: 1.2, decay: 0.05, gain: 0.3 })],
        [0, `stack(${S(dur('sawtooth', 0.55), { freq: 70 * f, fm: 1.5, fmh: 4.13, bpf: 1200, bpq: 3, penv: 3, pattack: 0.08, psustain: 1, attack: 0.01, decay: 0.12, sustain: 0, gain: 0.28 })}, ${S(dur('pink', 0.55), { bpf: 1200, bpq: 3, attack: 0.01, decay: 0.12, sustain: 0, gain: 0.11 })})`],
        [0.06, S('square', { freq: 420 * f, decay: 0.03, sustain: 0, hpf: 700, lpf: 2500, gain: 0.18 })],
      ]);
    } },
  { id: 'shutter', name: 'Shutter opens', desc: 'A banner shutter rolls up: motor growl, rattling slats, hiss of dust, and a heavy final clank.',
    len: 1.8, tail: 0.95, variants: 1, code: () => mix(1.8, [
      [0, S(dur('sawtooth', 0.82), { freq: 55, lpf: 700, distort: 1.3, attack: 0.1, decay: 0.2, sustain: 0.7, release: 0.15, tremolo: 11, tremolodepth: 0.35, gain: 0.32 })],
      [0.02, S(dur('crackle', 0.8), { density: 1.2, hpf: 1000, attack: 0.1, decay: 0.3, sustain: 0.45, release: 0.15, gain: 0.34 })],
      [0, S('white', { bpf: 2200, bpq: 1.2, bpenv: 1.4, bpattack: 0.5, bpdecay: 0.8, attack: 0.1, decay: 1.4, sustain: 0, gain: 0.32 })],
      [0.15, sbd(80, { decay: 0.08, pdecay: 0.03, penv: 12, distort: 0.9, lpf: 1100, gain: 0.34 })],
      [0.47, sbd(82, { decay: 0.08, pdecay: 0.03, penv: 12, distort: 0.9, lpf: 1100, gain: 0.32 })],
      [0.8, sbd(80, { decay: 0.08, pdecay: 0.03, penv: 12, distort: 0.9, lpf: 1100, gain: 0.32 })],
      [1.12, sbd(84, { decay: 0.08, pdecay: 0.03, penv: 12, distort: 0.9, lpf: 1100, gain: 0.32 })],
      [1.42, plate(330, 0.16, 0.18, { fm: 2.2 })],
      [1.55, sbd(70, { decay: 0.3, pdecay: 0.1, penv: 18, distort: 1.3, lpf: 1500, gain: 0.8 })],
      [1.55, plate(190, 0.5, 0.34, { fm: 2.2, fmh: 1.41, ...room(0.3, 5, 3000, 2200) })],
      [1.56, crackle({ density: 1.4, hpf: 1100, decay: 0.2, gain: 0.3 })],
    ]) },
  { id: 'ladder', name: 'Ladder drops', desc: 'A rope ladder unrolls: ratchet release, rungs clattering down one after another and a settling clunk.',
    len: 1.45, tail: 0.9, variants: 1, code: () => mix(1.45, [
      [0, click(0.9, 0.22)],
      [0, sbd(120, { decay: 0.09, pdecay: 0.035, penv: 14, distort: 0.9, lpf: 1300, gain: 0.4 })],
      [0, crackle({ density: 1.4, hpf: 1100, attack: 0.05, decay: 1.2, gain: 0.36 })],
      [0.02, S('white', { bpf: 1500, bpq: 1, bpenv: -1.8, bpsustain: 1, bpattack: 1.0, attack: 0.05, decay: 1.2, sustain: 0, gain: 0.28 })],
      [0.14, sbd(92, { decay: 0.08, pdecay: 0.03, penv: 14, distort: 0.9, lpf: 1400, gain: 0.36 })],
      [0.14, plate(420, 0.12, 0.18, { fm: 2.4 })],
      [0.34, sbd(88, { decay: 0.08, pdecay: 0.03, penv: 14, distort: 0.9, lpf: 1400, gain: 0.36 })],
      [0.34, plate(370, 0.12, 0.18, { fm: 2.4 })],
      [0.52, sbd(90, { decay: 0.08, pdecay: 0.03, penv: 14, distort: 0.9, lpf: 1400, gain: 0.35 })],
      [0.52, plate(340, 0.12, 0.17, { fm: 2.4 })],
      [0.69, sbd(86, { decay: 0.08, pdecay: 0.03, penv: 14, distort: 0.9, lpf: 1400, gain: 0.34 })],
      [0.69, plate(310, 0.12, 0.17, { fm: 2.4 })],
      [0.84, sbd(92, { decay: 0.08, pdecay: 0.03, penv: 14, distort: 0.9, lpf: 1400, gain: 0.32 })],
      [0.84, plate(360, 0.12, 0.16, { fm: 2.4 })],
      [0.98, sbd(90, { decay: 0.08, pdecay: 0.03, penv: 14, distort: 0.9, lpf: 1400, gain: 0.3 })],
      [0.98, plate(330, 0.12, 0.15, { fm: 2.4 })],
      [1.12, sbd(72, { decay: 0.26, pdecay: 0.09, penv: 18, distort: 1.2, lpf: 1500, gain: 0.72 })],
      [1.12, plate(200, 0.46, 0.32, { fm: 2.2, fmh: 1.41, ...room(0.3, 5, 3200, 2300) })],
      [1.13, crackle({ density: 1.3, hpf: 1200, decay: 0.18, gain: 0.26 })],
    ]) },
  { id: 'lift', name: 'Lift runs', desc: 'A freight lift climbs: rising motor hum and wheel whine, carriage rumble, cable ticks, and an arrival clank.',
    len: 2.25, tail: 1.1, variants: 1, code: () => mix(2.25, [
      [0, S(dur('sawtooth', 0.86), { freq: 62, penv: 4, pattack: 1.3, psustain: 1, lpf: 520, distort: 1.4, attack: 0.15, decay: 0.3, sustain: 0.68, release: 0.2, tremolo: 9, tremolodepth: 0.25, gain: 0.42 })],
      [0, S(dur('sine', 0.86), { freq: 46, penv: 3, pattack: 1.3, psustain: 1, attack: 0.2, decay: 0.3, sustain: 0.6, release: 0.2, gain: 0.3 })],
      [0, S(dur('brown', 0.86), { bpf: 190, bpq: 0.7, attack: 0.2, decay: 0.3, sustain: 0.65, release: 0.2, gain: 0.38 })],
      [0.05, S(dur('sine', 0.82), { freq: 420, fm: 0.6, fmh: 4.13, attack: 0.2, decay: 0.3, sustain: 0.45, release: 0.2, gain: 0.1 })],
      [0.3, click(0.7, 0.1)],
      [0.55, click(0.8, 0.1)],
      [0.8, click(0.72, 0.1)],
      [1.05, click(0.82, 0.1)],
      [1.3, click(0.76, 0.1)],
      [1.55, click(0.86, 0.1)],
      [1.8, click(0.8, 0.1)],
      [2.02, sbd(78, { decay: 0.28, pdecay: 0.1, penv: 18, distort: 1.2, lpf: 1500, gain: 0.75 })],
      [2.02, plate(170, 0.45, 0.34, { fm: 2.2, fmh: 1.41, ...room(0.32, 5, 3000, 2200) })],
      [2.03, crackle({ density: 1.1, hpf: 1200, decay: 0.2, gain: 0.24 })],
    ]) },
  { id: 'lift_locked', name: 'Lift locked', desc: 'A locked lift: two dull iron thuds and a short jiggle of chain that refuses to move.',
    len: 0.55, tail: 0.4, variants: 1, code: () => mix(0.55, [
      [0, sbd(84, { decay: 0.2, pdecay: 0.08, penv: 16, distort: 1.2, lpf: 1300, gain: 0.8 })],
      [0, nburst({ bpf: 700, bpq: 1.2, decay: 0.08, gain: 0.3 })],
      [0, plate(150, 0.3, 0.3, { fm: 1.8, fmh: 1.41 })],
      [0.16, sbd(92, { decay: 0.15, pdecay: 0.06, penv: 12, distort: 1, lpf: 1100, gain: 0.48 })],
      [0.02, crackle({ density: 1.2, hpf: 1300, attack: 0.02, decay: 0.35, gain: 0.32 })],
      [0.2, crackle({ density: 0.8, hpf: 1500, attack: 0.01, decay: 0.14, gain: 0.18 })],
    ]) },
  { id: 'hatch', name: 'Hatch travel', desc: 'A hatch travel: pneumatic hiss, a heavy seal releases, the hatch slides with a long rush, and clunks shut.',
    len: 1.2, tail: 0.9, variants: 1, code: () => mix(1.2, [
      [0, S('white', { bpf: 3400, bpq: 1.1, attack: 0.03, decay: 0.55, sustain: 0, gain: 0.42 })],
      [0.1, S('white', { bpf: 2800, bpq: 1.3, attack: 0.04, decay: 0.4, sustain: 0, gain: 0.28 })],
      [0.05, sbd(140, { decay: 0.1, pdecay: 0.04, penv: 18, distort: 1, lpf: 1700, gain: 0.5 })],
      [0.05, click(0.9, 0.2)],
      [0.08, `stack(${S(dur('sawtooth', 0.62), { freq: 88, fm: 1.5, fmh: 4.13, bpf: 1400, bpq: 3, penv: 5, pattack: 0.4, psustain: 1, attack: 0.1, decay: 0.4, sustain: 0.4, release: 0.15, gain: 0.24 })}, ${S(dur('pink', 0.62), { bpf: 1400, bpq: 3, attack: 0.1, decay: 0.4, sustain: 0.4, release: 0.15, gain: 0.11 })})`],
      [0.05, S('white', { bpf: 600, bpq: 1, bpenv: -1.6, bpsustain: 1, bpattack: 0.5, attack: 0.05, decay: 0.8, sustain: 0, gain: 0.34 })],
      [0.95, sbd(72, { decay: 0.28, pdecay: 0.1, penv: 18, distort: 1.3, lpf: 1500, gain: 0.8 })],
      [0.95, plate(180, 0.48, 0.34, { fm: 2.2, fmh: 1.41, ...room(0.34, 5, 3200, 2300) })],
      [0.95, click(0.8, 0.18)],
      [0.97, crackle({ density: 1.2, hpf: 1200, decay: 0.18, gain: 0.24 })],
    ]) },
  { id: 'crumble_crack', name: 'Crumbling floor cracks', desc: 'Stone giving way: two sharp grit snaps and a dry knock.',
    len: 0.34, tail: 0.18, variants: 3, code: v => {
      const f = selected([1, 0.9, 1.08], v);
      return mix(0.34, [
        [0, crackle({ density: 1.6, bpf: 1400 * f, attack: 0.005, decay: 0.16, gain: 0.5 })],
        [0, nburst({ bpf: 1100 * f, bpq: 1.5, decay: 0.05, gain: 0.42 })],
        [0, sbd(130 * f, { decay: 0.08, pdecay: 0.035, penv: 16, distort: 1, lpf: 1500, gain: 0.44 })],
        [0.12, crackle({ density: 1.2, bpf: 1900 * f, attack: 0.004, decay: 0.1, gain: 0.34 })],
        [0.13, nburst({ bpf: 2400 * f, bpq: 2, decay: 0.03, gain: 0.24 })],
      ]);
    } },
  { id: 'crumble_fall', name: 'Crumbling floor falls', desc: 'The block breaks away: a crack, a tumbling cascade of rubble falling lower, and a low rumble.',
    len: 1.05, tail: 0.85, variants: 3, code: v => {
      const f = selected([1, 0.9, 1.08], v);
      return mix(1.05, [
        [0, sbd(110 * f, { decay: 0.16, pdecay: 0.06, penv: 20, distort: 1.1, lpf: 1500, gain: 0.6 })],
        [0, nburst({ bpf: 1200 * f, bpq: 0.9, decay: 0.12, gain: 0.46 })],
        [0, crackle({ density: 1.7, bpf: 1200 * f, attack: 0.01, decay: 0.7, sustain: 0, gain: 0.46 })],
        [0, S('brown', { bpf: 160, bpq: 0.8, attack: 0.02, decay: 0.8, sustain: 0, gain: 0.46 })],
        [0.15, crackle({ density: 1.3, bpf: 1600 * f, attack: 0.005, decay: 0.14, gain: 0.32 })],
        [0.16, nburst({ bpf: 900 * f, bpq: 1.3, bpenv: -1.5, bpsustain: 1, bpattack: 0.12, decay: 0.12, gain: 0.26 })],
        [0.3, sbd(96 * f, { decay: 0.1, pdecay: 0.04, penv: 14, distort: 0.9, lpf: 1200, gain: 0.34 })],
        [0.32, crackle({ density: 1.2, bpf: 1100 * f, attack: 0.005, decay: 0.15, gain: 0.28 })],
        [0.48, nburst({ bpf: 650 * f, bpq: 1.2, bpenv: -1.7, bpsustain: 1, bpattack: 0.16, decay: 0.16, gain: 0.24 })],
        [0.5, crackle({ density: 1.0, bpf: 800 * f, attack: 0.005, decay: 0.18, gain: 0.24 })],
        [0.68, sbd(84 * f, { decay: 0.09, pdecay: 0.035, penv: 12, distort: 0.9, lpf: 1000, gain: 0.24 })],
        [0.7, crackle({ density: 0.8, bpf: 700 * f, attack: 0.005, decay: 0.2, gain: 0.2 })],
        [0.05, S('white', { bpf: 1800 * f, bpq: 1, bpenv: -1.8, bpsustain: 1, bpattack: 0.75, attack: 0.02, decay: 0.8, sustain: 0, gain: 0.2, ...room(0.28, 4, 3000, 2000) })],
      ]);
    } },
  { id: 'crumble_return', name: 'Crumbling floor returns', desc: 'The block reforms: stone and grit drawing upward into place with a soft knock and a small glass settle.',
    len: 0.42, tail: 0.28, variants: 2, code: v => {
      const f = selected([1, 0.92], v);
      return mix(0.42, [
        [0, S('white', { bpf: 320 * f, bpq: 1.2, bpenv: 2.2, bpattack: 0.2, bpdecay: 0.12, attack: 0.05, decay: 0.3, sustain: 0, gain: 0.38 })],
        [0, crackle({ density: 1.2, bpf: 700 * f, bpenv: 1.8, bpattack: 0.15, bpdecay: 0.1, attack: 0.05, decay: 0.25, sustain: 0, gain: 0.28 })],
        [0.22, sbd(105 * f, { decay: 0.12, pdecay: 0.045, penv: 14, distort: 0.9, lpf: 1300, gain: 0.5 })],
        [0.22, plate(240 * f, 0.15, 0.2, { fm: 1.5, fmh: 1.41 })],
        [0.24, glass(1400 * f, 0.1, 0.08)],
      ]);
    } },
  { id: 'wall_break', name: 'Breakable wall shatters', desc: 'A wall bursts: heavy stone-core slam, dust roar and a cascade of falling debris that fades down the room.',
    len: 1.35, tail: 1.0, variants: 2, code: v => {
      const f = selected([1, 0.9], v);
      return mix(1.35, [
        [0, sbd(58 * f, { decay: 0.45, pdecay: 0.16, penv: 28, distort: 2, lpf: 1500, gain: 1 })],
        [0, nburst({ bpf: 1500 * f, bpq: 0.8, attack: 0.002, decay: 0.25, gain: 0.58 })],
        [0, S('brown', { bpf: 220, bpq: 0.8, attack: 0.002, decay: 0.5, sustain: 0, gain: 0.56 })],
        [0.01, crackle({ density: 2, bpf: 1100 * f, attack: 0.01, decay: 1.0, gain: 0.46 })],
        [0.15, crackle({ density: 1.5, bpf: 1500 * f, attack: 0.004, decay: 0.12, gain: 0.34 })],
        [0.18, nburst({ bpf: 950 * f, bpq: 1.2, bpenv: -1.5, bpsustain: 1, bpattack: 0.12, decay: 0.12, gain: 0.26 })],
        [0.3, sbd(100 * f, { decay: 0.12, pdecay: 0.05, penv: 14, distort: 0.9, lpf: 1300, gain: 0.36 })],
        [0.32, crackle({ density: 1.3, bpf: 1250 * f, attack: 0.005, decay: 0.14, gain: 0.3 })],
        [0.48, nburst({ bpf: 700 * f, bpq: 1.2, bpenv: -1.7, bpsustain: 1, bpattack: 0.18, decay: 0.16, gain: 0.26 })],
        [0.5, crackle({ density: 1.1, bpf: 900 * f, attack: 0.005, decay: 0.18, gain: 0.26 })],
        [0.7, sbd(86 * f, { decay: 0.11, pdecay: 0.04, penv: 12, distort: 0.9, lpf: 1100, gain: 0.28 })],
        [0.72, crackle({ density: 1, bpf: 650 * f, attack: 0.005, decay: 0.22, gain: 0.22 })],
        [0.95, crackle({ density: 0.8, bpf: 500 * f, attack: 0.005, decay: 0.24, gain: 0.18 })],
        [0.04, S('white', { bpf: 3000, bpq: 1, bpenv: -1.5, bpsustain: 1, bpattack: 0.9, attack: 0.05, decay: 0.9, sustain: 0, gain: 0.22, ...room(0.32, 5, 3000, 2200) })],
      ]);
    } },
  { id: 'secret', name: 'Secret found', desc: 'A secret revealed: a reverse breath of air, unfurling paper, and a cold D-F-A-C#-D glass figure over a low Ab drone.',
    len: 1.65, tail: 1.5, variants: 1, code: () => mix(1.65, [
      [0, S('white', { bpf: 280, bpq: 1.1, bpenv: 2.4, bpattack: 0.7, bpdecay: 0.3, attack: 0.3, decay: 0.9, sustain: 0, gain: 0.38 })],
      [0.08, S('white', { bpf: 1900, bpq: 0.8, bpenv: 1.5, bpattack: 0.12, bpdecay: 0.2, attack: 0.02, decay: 0.4, sustain: 0, gain: 0.26 })],
      [0.1, crackle({ density: 1.2, bpf: 2400, attack: 0.02, decay: 0.3, sustain: 0, gain: 0.22 })],
      [0, S('sine', { freq: 103.83, attack: 0.4, decay: 1.2, sustain: 0, gain: 0.28, ...room(0.45, 8, 3000, 2200) })],
      [0.05, S('sine', { freq: 207.65, attack: 0.45, decay: 1.1, sustain: 0, gain: 0.14, ...room(0.45, 8, 3000, 2200) })],
      [0.2, glass(587.33, 0.9, 0.3, room(0.5, 8, 4800, 3200))],
      [0.38, glass(698.46, 0.85, 0.26, room(0.5, 8, 4800, 3200))],
      [0.56, glass(880, 0.8, 0.24, room(0.5, 8, 4800, 3200))],
      [0.76, glass(1108.73, 0.75, 0.2, room(0.5, 8, 4800, 3200))],
      [0.98, glass(1174.66, 0.8, 0.17, room(0.5, 8, 4800, 3200))],
      [0.2, S('sine', { freq: 293.66, fm: 2.2, fmh: 1.41, fmdecay: 0.7, fmsustain: 0, attack: 0.002, decay: 1.2, sustain: 0, gain: 0.24, ...room(0.5, 8, 4200, 3000) })],
    ]) },
  { id: 'gate_close', name: 'Arena gates close', desc: 'A fight begins: chains whip, a toothed gate grates down, and a massive lock slams into the floor with an iron ring.',
    len: 1.15, tail: 0.9, variants: 1, code: () => mix(1.15, [
      [0, crackle({ density: 1.4, hpf: 1100, attack: 0.02, decay: 0.7, gain: 0.42 })],
      [0.02, `stack(${S(dur('sawtooth', 0.66), { freq: 82, fm: 1.5, fmh: 4.13, bpf: 1500, bpq: 2, penv: -10, pattack: 0.5, psustain: 1, attack: 0.05, decay: 0.5, sustain: 0.5, release: 0.12, lpf: 1900, gain: 0.28 })}, ${S(dur('pink', 0.66), { bpf: 1500, bpq: 2, attack: 0.05, decay: 0.5, sustain: 0.5, release: 0.12, gain: 0.14 })})`],
      [0.55, sbd(58, { decay: 0.45, pdecay: 0.15, penv: 26, distort: 2.2, lpf: 1500, gain: 1 })],
      [0.55, S('sine', { freq: 110, fm: 2.2, fmh: 1.41, fmdecay: 0.3, fmsustain: 0, attack: 0.001, decay: 0.9, sustain: 0, gain: 0.46, ...room(0.4, 7, 3200, 2400) })],
      [0.55, nburst({ bpf: 1800, bpq: 0.8, attack: 0.002, decay: 0.2, gain: 0.5 })],
      [0.57, crackle({ density: 1.5, bpf: 1200, attack: 0.005, decay: 0.5, gain: 0.36 })],
    ]) },
  { id: 'gate_open', name: 'Arena gates open', desc: 'A fight is won: the lock releases, the toothed gate grinds upward with a rising air, and settles with a lighter clank.',
    len: 1.55, tail: 1.0, variants: 1, code: () => mix(1.55, [
      [0, sbd(78, { decay: 0.25, pdecay: 0.09, penv: 18, distort: 1.4, lpf: 1400, gain: 0.8 })],
      [0, click(0.9, 0.22)],
      [0, crackle({ density: 1.2, hpf: 1200, attack: 0.02, decay: 1.0, gain: 0.38 })],
      [0.03, `stack(${S(dur('sawtooth', 0.72), { freq: 70, fm: 1.5, fmh: 4.13, bpf: 1700, bpq: 2, penv: 12, pattack: 0.8, psustain: 1, attack: 0.1, decay: 0.3, sustain: 0.5, release: 0.15, lpf: 1900, gain: 0.24 })}, ${S(dur('pink', 0.72), { bpf: 1700, bpq: 2, attack: 0.1, decay: 0.3, sustain: 0.5, release: 0.15, gain: 0.12 })})`],
      [0, S('white', { bpf: 400, bpq: 1, bpenv: 1.8, bpattack: 0.7, bpdecay: 0.4, attack: 0.1, decay: 1.1, sustain: 0, gain: 0.36 })],
      [1.15, sbd(92, { decay: 0.2, pdecay: 0.07, penv: 14, distort: 1, lpf: 1300, gain: 0.55 })],
      [1.15, plate(190, 0.5, 0.34, { fm: 2.2, fmh: 1.41, ...room(0.35, 6, 3200, 2400) })],
      [1.15, click(0.8, 0.18)],
    ]) },
  { id: 'door', name: 'Door', desc: 'Passing through a door: a quiet latch, a small draft of air through the frame and a soft closing thump.',
    len: 0.45, tail: 0.26, variants: 3, code: v => {
      const f = selected([1, 0.93, 1.07], v);
      return mix(0.45, [
        [0, S('square', { freq: 640 * f, decay: 0.025, sustain: 0, hpf: 900, lpf: 4500, gain: 0.22 })],
        [0, nburst({ bpf: 1800 * f, bpq: 1.5, decay: 0.04, gain: 0.24 })],
        [0, S('white', { bpf: 450 * f, bpq: 1, bpenv: 1.4, bpattack: 0.15, bpdecay: 0.2, attack: 0.04, decay: 0.3, sustain: 0, gain: 0.28 })],
        [0.12, sbd(95 * f, { decay: 0.12, pdecay: 0.045, penv: 12, distort: 0.8, lpf: 1000, gain: 0.3 })],
      ]);
    } },
  { id: 'travel', name: 'Travel between rooms', desc: 'Travelling between rooms: a wide rising and falling breath of air, low transit rumble, passing rail ticks and an arrival chime.',
    len: 1.65, tail: 1.35, variants: 1, code: () => mix(1.65, [
      [0, S('white', { bpf: 220, bpq: 1.1, bpenv: 2.6, bpattack: 0.5, bpdecay: 0.6, attack: 0.1, decay: 1.2, sustain: 0, gain: 0.46 })],
      [0.3, S('white', { bpf: 1800, bpq: 1.2, bpenv: -2.2, bpsustain: 1, bpattack: 0.8, attack: 0.05, decay: 1.3, sustain: 0, gain: 0.36 })],
      [0, S(dur('brown', 0.6), { bpf: 150, bpq: 0.8, attack: 0.15, decay: 0.3, sustain: 0.5, release: 0.3, gain: 0.44 })],
      [0, S(dur('sine', 0.6), { freq: 55, attack: 0.2, decay: 0.3, sustain: 0.4, release: 0.3, gain: 0.32 })],
      [0.2, click(0.8, 0.12)],
      [0.5, click(0.75, 0.12)],
      [0.8, click(0.85, 0.12)],
      [1.1, click(0.78, 0.12)],
      [0.4, plate(260, 0.35, 0.18, { fm: 2.2, fmh: 1.41 })],
      [1.2, glass(587.33, 0.8, 0.2, room(0.45, 7, 4500, 3200))],
    ]) },
];
