// The Unending Works audio: the score's instruments. A sampler built from synthesis: each
// instrument renders one "zone" sample every ZONE semitones (played back at a rate of at most +-1
// semitone), so the whole orchestra costs a few MB. Sustained instruments render an attack plus a
// seamless loop region (loopStart..loopEnd); struck instruments are one-shots that ring out.
// Notes end with a linear release on a gain (Web Audio ramp at runtime, the same ramp offline).
import * as D from './dsp.js';
import { makeRng, hash32 } from './rng.js';

const { SR } = D;
const TAU = Math.PI * 2;
export const ZONE = 3;

// Inharmonic bell (minor-third tierce: it sits well in D minor), with a slight strike noise.
function bell(r, f, sec = 4.5) {
  const o = D.additive(f, [
    { r: 0.5, a: 0.35, d: 3.2 }, { r: 1, a: 0.6, d: 2.4 }, { r: 1.2, a: 0.32, d: 1.6 }, { r: 1.5, a: 0.18, d: 1.3 },
    { r: 2, a: 0.42, d: 1.1 }, { r: 2.51, a: 0.12, d: 0.6 }, { r: 3.01, a: 0.12, d: 0.45 }, { r: 4.05, a: 0.06, d: 0.3 },
    { r: 1.003, a: 0.25, d: 2.4, ph: r() },
  ], sec);
  const tap = D.mulIn(D.bp(D.white(r, 0.03), Math.min(9000, f * 4), 1), D.perc(0.03, 0.0005, 0.006));
  return D.addIn(o, tap, 0, 0.3);
}
function glass(r, f, sec = 2.8) {
  return D.additive(f, [{ r: 1, a: 0.6, d: 1.8 }, { r: 2.76, a: 0.2, d: 0.7 }, { r: 5.4, a: 0.08, d: 0.3 }, { r: 1.004, a: 0.3, d: 1.8, ph: r() }], sec);
}
function wire(r, f, sec = 3) {
  const a = D.pluck(r, f, sec, { bright: 0.55, damp: 0.9975 });
  const b = D.pluck(r, f * 1.003, sec, { bright: 0.45, damp: 0.997 });
  return D.addIn(a, b, 0, 0.6);
}
// Sustained voices. `sus` renders seconds of evolving tone; the loop is the last part, folded.
const SUS = 2.6, LOOP_FROM = 0.9, XF = 0.5;
function sustained(render) {
  return (r, f) => {
    const raw = render(r, f, SUS + XF);
    const head = Math.round(LOOP_FROM * SR), n = Math.round(SUS * SR), x = Math.round(XF * SR);
    const out = new Float32Array(n);
    out.set(raw.subarray(0, n));
    // Equal-power crossfade of the loop's tail into the material just before the loop start, so the
    // sample after loopEnd (out[head], untouched) continues it. Both paths are continuous: the first
    // pass through loopStart plays the raw tone, and every wrap lands where the tail has arrived.
    // (Folding the tail over the loop start instead leaves a step at loopStart on the first pass.)
    for (let i = 0; i < x; i++) {
      const k = (i + 1) / x, a = Math.sin(k * Math.PI / 2), b = Math.cos(k * Math.PI / 2);
      out[n - x + i] = raw[n - x + i] * b + raw[head - x + i] * a;
    }
    return { data: out, loopStart: LOOP_FROM, loopEnd: SUS };
  };
}
// Bowed iron: harmonic-ish stretched partials excited by bow noise through resonances.
const ferrous = sustained((r, f, sec) => {
  const bow = D.lp(D.white(r, sec), Math.min(8000, f * 8));
  const modes = [1, 2.004, 3.012, 4.03, 5.06, 6.1, 7.2].map((m, i) => ({ f: f * m, t60: 0.8 / (1 + i * 0.3), a: Math.pow(0.62, i) }));
  const body = D.modal(bow, modes, sec);
  const tone = D.additive(f, [{ r: 1, a: 0.5 }, { r: 2.004, a: 0.25 }, { r: 3.012, a: 0.1 }], sec, { fm: t => 1 + 0.002 * Math.sin(TAU * 4.7 * t) });
  const o = D.addIn(D.gainIn(body, 0.5 / Math.max(1e-6, D.peak(body))), tone, 0, 0.5);
  return D.mulIn(o, D.envelope([[0, 0], [0.18, 1], [sec, 0.92]], sec));
});
// Reed organ (bellows): two slightly beating reeds, a breath of air, a slow bellows swell.
const reed = sustained((r, f, sec) => {
  const a = D.osc('saw', t => f * (1 + 0.0009 * Math.sin(TAU * 0.4 * t)), sec);
  const b = D.osc('saw', f * 1.0035, sec, { phase: r() });
  const c = D.osc('square', f * 0.5, sec, { amp: 0.25, phase: r() });
  const mix = D.addIn(D.addIn(a, b, 0, 0.8), c);
  const tone = D.biquad(D.biquad(mix, 'lp', Math.min(9000, f * 6), 0.7), 'peak', 1200, 1.2, 4);
  const air = D.bp(D.white(r, sec), Math.min(7000, f * 3), 1.2);
  const o = D.addIn(tone, air, 0, 0.08);
  return D.mulIn(o, D.envelope([[0, 0], [0.08, 0.85], [0.6, 1], [sec, 0.95]], sec));
});
// Choir: three detuned formant voices with independent vibrato. Variants by vowel.
const choir = vowel => sustained((r, f, sec) => {
  const o = D.buf(sec);
  for (let v = 0; v < 3; v++) {
    const det = 1 + (v - 1) * 0.004, vr = 4.6 + r() * 0.8, vd = 0.006 + r() * 0.003, ph0 = r();
    const src = D.osc('saw', t => f * det * (1 + vd * Math.sin(TAU * (vr * t + ph0)) * Math.min(1, t / 0.6)), sec, { phase: r() });
    D.addIn(o, src, 0, 0.33);
  }
  D.addIn(o, D.white(r, sec), 0, 0.04);
  const y = D.formant(o, vowel);
  return D.mulIn(y, D.envelope([[0, 0], [0.35, 1], [sec, 0.95]], sec));
});
// Bass: a bowed low string (sine core, odd harmonics, rosin noise).
const bass = sustained((r, f, sec) => {
  const core = D.additive(f, [{ r: 1, a: 0.7 }, { r: 2, a: 0.3 }, { r: 3, a: 0.18 }, { r: 4, a: 0.08 }, { r: 5, a: 0.05 }], sec, { fm: t => 1 + 0.0015 * Math.sin(TAU * 5 * t) });
  const rosin = D.bp(D.white(r, sec), f * 6, 2);
  const o = D.addIn(core, rosin, 0, 0.04);
  return D.mulIn(o, D.envelope([[0, 0], [0.06, 1], [0.4, 0.85], [sec, 0.8]], sec));
});
// Pad: a slow ensemble of detuned saws, dark.
const pad = sustained((r, f, sec) => {
  const o = D.buf(sec);
  for (let v = 0; v < 4; v++) D.addIn(o, D.osc('saw', f * (1 + (v - 1.5) * 0.003), sec, { phase: r() }), 0, 0.25);
  const y = D.biquad(o, 'lp', t => Math.min(8000, f * (2.2 + 0.6 * Math.sin(TAU * 0.3 * t))), 0.6);
  return D.mulIn(y, D.envelope([[0, 0], [0.6, 1], [sec, 1]], sec));
});
// Low brass (boss horn): saw through a brightness that follows the swell, a growl of noise.
const brass = sustained((r, f, sec) => {
  const s = D.osc('saw', t => f * (1 + 0.002 * Math.sin(TAU * 5.5 * t) * Math.min(1, t / 0.5)), sec, { phase: r() });
  const y = D.biquad(s, 'lp', t => Math.min(9000, f * (1.5 + 4 * Math.min(1, t / 0.25))), 0.9);
  D.addIn(y, D.bp(D.white(r, sec), f * 2, 3), 0, 0.05);
  D.saturateIn(y, 1.4);
  // The saw through the saturator is not zero-mean (≈ 0.0035 DC): block it here, before the
  // envelope and the loop crossfade (sustained() adds nothing after it).
  D.dcblockIn(y);
  return D.mulIn(y, D.envelope([[0, 0], [0.05, 0.8], [0.25, 1], [sec, 0.9]], sec));
});

// Percussion (pitched loosely by the note: higher midi = smaller body).
function anvil(r, f) {
  const sec = 2.2;
  return D.addIn(D.strike(r, D.metalModes(r, f, { ratios: [1, 2.32, 4.25, 6.63], t60: 1.6, damp: 0.55, spread: 0.01 }), sec, { hard: 1 }), D.mulIn(D.hp(D.white(r, 0.05), 3000), D.perc(0.05, 0.0005, 0.01)), 0, 0.3);
}
function drum(r, f) {
  const sec = 1.4, o = D.buf(sec);
  let ph = 0;
  for (let i = 0; i < o.length; i++) { const t = i / SR; ph += TAU * (f + f * 1.6 * Math.exp(-t / 0.03)) / SR; o[i] = Math.sin(ph) * Math.exp(-t / 0.28) * Math.min(1, i / 60); }
  return D.addIn(o, D.mulIn(D.lp(D.white(r, 0.2), 1500), D.perc(0.2, 0.001, 0.04)), 0, 0.4);
}
function hiss(r, f) {
  const sec = 0.8;
  return D.mulIn(D.biquad(D.white(r, sec), 'hp', Math.max(1500, f * 10), 0.7), D.envelope([[0, 0], [0.02, 1], [0.15, 0.6], [sec, 0]], sec, 2));
}
function knock(r, f) {
  const sec = 0.5;
  return D.addIn(D.modal(D.mulIn(D.white(r, 0.003), D.perc(0.003, 0.0003, 0.001)), [{ f, t60: 0.12, a: 1 }, { f: f * 2.7, t60: 0.06, a: 0.4 }, { f: f * 4.1, t60: 0.03, a: 0.2 }], sec), D.mulIn(D.bp(D.white(r, 0.02), 2500, 1), D.perc(0.02, 0.0005, 0.004)), 0, 0.2);
}
function tick(r, f) {
  const sec = 0.15;
  return D.strike(r, [{ f: f * 4, t60: 0.05, a: 1 }, { f: f * 6.3, t60: 0.03, a: 0.5 }], sec, { hard: 1, len: 0.001 });
}
function chain(r, f) {
  const sec = 0.5, o = D.buf(sec);
  for (let k = 0; k < 6; k++) D.addIn(o, D.strike(r, D.metalModes(r, f * 4 * (0.8 + r() * 0.4), { t60: 0.06 }), 0.12, { hard: 1 }), Math.round((k * 0.035 + r() * 0.01) * SR), 0.6 - k * 0.07);
  return o;
}
function boom(r, f) {
  const sec = 3;
  const o = D.buf(sec);
  let ph = 0;
  for (let i = 0; i < o.length; i++) { const t = i / SR; ph += TAU * (f * 0.5 + f * Math.exp(-t / 0.08)) / SR; o[i] = Math.sin(ph) * Math.exp(-t / 0.9) * Math.min(1, i / 100); }
  return D.addIn(o, D.mulIn(D.lp(D.brown(r, 1.2), 400), D.perc(1.2, 0.002, 0.4)), 0, 0.5);
}

// Instrument table. kind: 'sus' (looped sustain) | 'one' (one-shot) ; rel: default release (s);
// g: level trim (dB, after peak normalisation of the zone sample); perc: unpitched (no zones).
export const INSTRUMENTS = {
  bell: { kind: 'one', render: bell, rel: 0.8, g: -6 },
  glass: { kind: 'one', render: glass, rel: 0.5, g: -9 },
  wire: { kind: 'one', render: wire, rel: 0.4, g: -6 },
  ferrous: { kind: 'sus', render: ferrous, rel: 1.2, g: -7 },
  reed: { kind: 'sus', render: reed, rel: 0.5, g: -9 },
  choirA: { kind: 'sus', render: choir('a'), rel: 1.0, g: -7 },
  choirO: { kind: 'sus', render: choir('o'), rel: 1.0, g: -7 },
  choirM: { kind: 'sus', render: choir('m'), rel: 1.0, g: -6 },
  bass: { kind: 'sus', render: bass, rel: 0.5, g: -5 },
  pad: { kind: 'sus', render: pad, rel: 1.6, g: -10 },
  brass: { kind: 'sus', render: brass, rel: 0.35, g: -8 },
  anvil: { kind: 'one', render: anvil, rel: 0.6, g: -6, perc: true },
  drum: { kind: 'one', render: drum, rel: 0.4, g: -3, perc: true },
  hiss: { kind: 'one', render: hiss, rel: 0.2, g: -10, perc: true },
  knock: { kind: 'one', render: knock, rel: 0.2, g: -6, perc: true },
  tick: { kind: 'one', render: tick, rel: 0.05, g: -10, perc: true },
  chain: { kind: 'one', render: chain, rel: 0.2, g: -9, perc: true },
  boom: { kind: 'one', render: boom, rel: 1.0, g: -2, perc: true },
};

// Zone for a note: the sample root (multiple of ZONE, nearest) and the playback rate to reach it.
// Percussion keeps one sample per exact note (they are few and pitch means "which drum").
export function zoneOf(inst, midi) {
  const I = INSTRUMENTS[inst];
  if (I.perc) return { root: midi, rate: 1 };
  const root = Math.round(midi / ZONE) * ZONE;
  return { root, rate: Math.pow(2, (midi - root) / 12) };
}
export const sampleKey = (inst, root) => `${inst}:${root}`;

// Render one zone sample: { data, loopStart, loopEnd } (loop fields only for sustained voices).
export function renderZone(inst, root) {
  const I = INSTRUMENTS[inst];
  const r = makeRng(hash32(`inst:${inst}`, root));
  const f = D.mtof(root);
  let out = I.render(r, f);
  if (out instanceof Float32Array) out = { data: out, loopStart: 0, loopEnd: 0 };
  const x = out.data;
  // One-shots: DC blocked and faded in. Sustained voices are zero-mean by construction and are not
  // filtered after the loop fold (an IIR here would leave a step at the loop point).
  if (I.kind === 'one') { D.dcblockIn(x); D.fadeIn(x, 0.0005); }
  const p = D.peak(x);
  D.gainIn(x, D.db(I.g) / (p || 1));
  if (I.kind === 'one') out.data = D.fadeOut(D.trimIn(x, 1e-5), 0.01);
  return out;
}
