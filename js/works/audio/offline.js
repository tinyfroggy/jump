// The Unending Works audio: the offline realiser. It runs the same director and schedulers as the
// Web Audio engine (./director.js, ./sched.js) on a sim clock, records every plan, and mixes the
// result sample by sample: voices with their pitch, pan, envelopes and steals; notes with their
// loops and releases under segment / stem automation; the score's halls by FFT convolution; the
// ambience beds and spots; the buses, the pause fades, and the master limiter.
//
//   const s = createOfflineSession();
//   s.event(worksEvent, t, cam)   a routed or observed event at sim time t (camera top-left)
//   s.update(snapshot, t)         the observer's snapshot, every step or frame
//   s.command(cmds, t) / s.tick(t)  director-style commands sent directly, and the scheduler
//                                   advanced without a snapshot (cue excerpts, room reels)
//   const out = s.render(sec, { solo })  { L, R, buses: { music, ambience, effects, ui }, stats }
//                                   solo: one score stem only (stem renders)
import { SR, convolve, tpAt, TP_TAPS, TP_DELAY } from './dsp.js';
import { createBank } from './bank.js';
import { createDirector } from './director.js';
import { createVoices, createTransport, createAmbience, hallKey } from './sched.js';
import { MIX, BUS_OF, BUSES, CEILING_DB, LOOKAHEAD, PAUSE, STEM_PAN, NOTE_ATTACK, panGains, Curve } from './mix.js';
import { HALLS } from './halls.js';

export function createOfflineSession({ bank = createBank(), levels = null, seed = 0xa11ce, limiter = true } = {}) {
  const director = createDirector();
  const voices = createVoices({ info: bank.info, seed });
  const transport = createTransport();
  const ambience = createAmbience({ info: bank.info });
  const rec = { voices: [], stops: new Map(), notes: [], spots: [], beds: [], segs: new Map(), log: [] };
  const busCurve = Object.fromEntries(BUSES.map(b => [b, new Curve(1)]));
  const ambLevel = new Curve(1);
  const segCurve = id => rec.segs.get(id);
  let last = 0;

  function apply(cmds, t) {
    for (const c of cmds) {
      rec.log.push({ t, ...c });
      transport.cmd(c, t);
      ambience.cmd(c, t);
      if (c.type === 'pause') {
        for (const b of ['music', 'ambience', 'effects']) busCurve[b].set(t, c.on ? 0 : 1, c.on ? PAUSE.out : PAUSE.in);
        if (c.on) for (const s of voices.stopAll(t + PAUSE.out, 0.02).stop) addStop(s);
      }
    }
  }
  function addStop(s) {
    const prev = rec.stops.get(s.id);
    if (!prev || s.t < prev.t) rec.stops.set(s.id, s);
  }
  function pump(t) {
    const m = transport.advance(t, t + LOOKAHEAD);
    for (const op of m.ops) {
      if (op.op === 'seg') rec.segs.set(op.seg, { hall: op.hall, wet: op.wet, gain: new Curve(1), stems: Object.fromEntries(op.stems.map(s => [s, new Curve(1)])), name: op.name });
    }
    for (const a of m.autos) {
      const sg = segCurve(a.seg);
      if (!sg) continue;
      const c = a.stem ? sg.stems[a.stem] : sg.gain;
      if (c) c.set(a.t, a.g, a.ramp);
    }
    for (const n of m.notes) rec.notes.push(n);
    const a = ambience.advance(t, t + LOOKAHEAD);
    for (const op of a.ops) {
      if (op.op === 'bed') rec.beds.push(op);
      else if (op.op === 'level') ambLevel.set(op.t, op.g, op.ramp);
    }
    for (const s of a.spots) rec.spots.push(s);
  }

  return {
    bank,
    director,
    voices,
    event(ev, t, cam) {
      last = Math.max(last, t);
      if (ev.music) { apply(director.music(ev.music, t), t); return; }
      const p = voices.plan(ev, t, cam);
      for (const v of p.start) rec.voices.push(v);
      for (const s of p.stop) addStop(s);
    },
    update(snap, t) {
      last = Math.max(last, t);
      apply(director.update(snap, t), t);
      pump(t);
    },
    command(cmds, t) { last = Math.max(last, t); apply(cmds, t); pump(t); },
    tick(t) { last = Math.max(last, t); pump(t); },
    record: rec,
    render(sec = last + 2, { solo = null } = {}) { return mixdown(rec, bank, sec, { busCurve, ambLevel, levels, limiter, solo }); },
  };
}

// --- mixing ------------------------------------------------------------------------------------------
function stereo(n) { return { L: new Float32Array(n), R: new Float32Array(n) }; }

// Read a mono buffer at fractional position p (cubic), looping inside [ls, le) when `loop`.
function reader(b) {
  const x = b.ch[0], n = x.length, loop = !!b.loop, ls = b.loopStart || 0, le = b.loopEnd || n, L = le - ls;
  const at = loop
    ? k => { if (k >= le) k = ls + ((k - ls) % L); return k >= 0 && k < n ? x[k] : 0; }
    : k => (k >= 0 && k < n ? x[k] : 0);
  return p => {
    if (loop && p >= le) p = ls + ((p - ls) % L);
    const i = Math.floor(p), f = p - i;
    if (f === 0) return at(i);
    const y0 = at(i - 1), y1 = at(i), y2 = at(i + 1), y3 = at(i + 2);
    const c1 = 0.5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3, c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * f + c2) * f + c1) * f + y1;
  };
}

function mixdown(rec, bank, sec, { busCurve, ambLevel, levels, limiter, solo }) {
  const N = Math.max(1, Math.ceil(sec * SR));
  const bus = Object.fromEntries(BUSES.map(b => [b, stereo(N)]));
  const sends = new Map();
  const stats = { voices: rec.voices.length, notes: rec.notes.length, spots: rec.spots.length, beds: rec.beds.length };

  // Effects and interface voices.
  for (const v of rec.voices) {
    const b = bank.get(v.key), read = reader(b), out = bus[BUS_OF[v.bus] || 'effects'];
    const [gl, gr] = panGains(v.pan);
    const i0 = Math.round(v.t * SR);
    const stop = rec.stops.get(v.id);
    const natural = v.loop ? N : i0 + Math.ceil(b.ch[0].length / v.rate);
    const envEnd = v.env ? i0 + Math.ceil(v.env[v.env.length - 1][0] * SR) : Infinity;
    const stopI = stop ? Math.round(stop.t * SR) : Infinity, fadeN = stop ? Math.max(1, Math.round(stop.fade * SR)) : 1;
    const i1 = Math.min(N, natural, envEnd, stopI + fadeN);
    const env = v.env ? envCurve(v.env, v.t) : null;
    let p = 0;
    for (let i = Math.max(0, i0); i < i1; i++) {
      p = (i - i0) * v.rate;
      let g = v.gain;
      if (env) g *= env.at(i / SR);
      if (i >= stopI) g *= 1 - (i - stopI) / fadeN;
      const s = read(p) * g;
      out.L[i] += s * gl;
      out.R[i] += s * gr;
    }
  }

  // Ambience: beds (crossfaded loops) and spots.
  const A = bus.ambience;
  rec.beds.forEach((op, k) => {
    if (!op.key) return;
    const b = bank.get(op.key), L = b.ch[0], R = b.ch[1] || b.ch[0], n = L.length;
    const i0 = Math.round(op.t * SR), fin = Math.max(1, Math.round(op.fade * SR));
    const next = rec.beds[k + 1];
    const end = next ? Math.round(next.t * SR) : N, fout = next ? Math.max(1, Math.round(next.fade * SR)) : 1;
    for (let i = Math.max(0, i0); i < Math.min(N, end + fout); i++) {
      let g = Math.min(1, (i - i0) / fin);
      if (i >= end) g *= 1 - (i - end) / fout;
      // Equal-power crossfade shape.
      g = Math.sin(g * Math.PI / 2);
      const j = (i - i0) % n;
      A.L[i] += L[j] * g;
      A.R[i] += R[j] * g;
    }
  });
  for (const s of rec.spots) {
    const b = bank.get(s.key), x = b.ch[0], [gl, gr] = panGains(s.pan), i0 = Math.round(s.t * SR);
    for (let j = 0; j < x.length && i0 + j < N; j++) { const v = x[j] * s.gain; A.L[i0 + j] += v * gl; A.R[i0 + j] += v * gr; }
  }
  applyCurve(A, ambLevel);

  // Music: notes under segment and stem automation, sent to their hall.
  const M = bus.music;
  for (const n of rec.notes) {
    const sg = rec.segs.get(n.seg);
    if (!sg || (solo && n.stem !== solo)) continue;
    const b = bank.get(n.key), read = reader(b), x = b.ch[0];
    const stem = sg.stems[n.stem];
    const [gl, gr] = panGains(STEM_PAN[n.stem] || 0);
    const i0 = Math.round(n.t * SR), att = Math.max(1, Math.round(NOTE_ATTACK * SR));
    const offI = i0 + Math.round(n.dur * SR), relN = Math.max(1, Math.round(n.rel * SR));
    const natural = b.loop ? Infinity : i0 + Math.ceil(x.length / n.rate);
    const i1 = Math.min(N, n.one ? natural : Math.min(natural, offI + relN));
    if (!sends.has(sg.hall)) sends.set(sg.hall, stereo(N));
    const S = sends.get(sg.hall), wet = sg.wet;
    let ctl = 0, gs = 0;
    for (let i = Math.max(0, i0); i < i1; i++) {
      if (((i - i0) & 31) === 0) { const t = i / SR; ctl = (stem ? stem.at(t) : 1) * sg.gain.at(t); }
      gs = n.vel * ctl;
      const k = i - i0;
      if (k < att) gs *= k / att;
      if (!n.one && i >= offI) gs *= 1 - (i - offI) / relN;
      if (gs === 0) continue;
      const v = read(k * n.rate) * gs, l = v * gl, r = v * gr;
      M.L[i] += l; M.R[i] += r;
      S.L[i] += l * wet; S.R[i] += r * wet;
    }
  }
  for (const [hall, S] of sends) {
    const ir = bank.get(hallKey(hall));
    const L = convolve(S.L, ir.ch[0]), R = convolve(S.R, ir.ch[1] || ir.ch[0]);
    for (let i = 0; i < N; i++) { M.L[i] += L[i]; M.R[i] += R[i]; }
  }

  // Buses: the mix, the player's levels, the pause fades; then the master and its limiter.
  const user = levels || { master: 1, music: 1, ambience: 1, effects: 1, ui: 1 };
  const out = stereo(N);
  for (const b of BUSES) {
    applyCurve(bus[b], busCurve[b]);
    const g = MIX[b] * (user[b] === undefined ? 1 : user[b]) * MIX.master * (user.master === undefined ? 1 : user.master);
    for (let i = 0; i < N; i++) { out.L[i] += bus[b].L[i] * g; out.R[i] += bus[b].R[i] * g; }
  }
  stats.prePeak = Math.max(peakOf(out.L), peakOf(out.R));
  if (limiter) stats.limiter = limit(out, Math.pow(10, CEILING_DB / 20));
  return { L: out.L, R: out.R, buses: bus, stats };
}

function envCurve(points, t0) {
  const c = new Curve(points[0][1]);
  c.p = [[-Infinity, points[0][1]], ...points.map(([t, g]) => [t0 + t, g])];
  return c;
}
function applyCurve(s, curve) {
  if (curve.p.length === 1 && curve.p[0][1] === 1) return;
  const g = curve.fill(new Float32Array(s.L.length), 0, SR);
  for (let i = 0; i < g.length; i++) { s.L[i] *= g[i]; s.R[i] *= g[i]; }
}
const peakOf = x => { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; };

// Look-ahead limiter on a true-peak estimate: the gain needed at each sample comes from the 4x
// (cubic) inter-sample peak of both channels; it is held across a 2 ms look-ahead window (so the
// gain is down before the peak arrives) and released over ~80 ms.
// A true-peak lookahead limiter. Peaks are found with the meter's own 4x polyphase filter
// (dsp.js tpPolyphase; evaluated only near samples above -6 dB of the ceiling), attributed to the
// input sample they sit next to. The gain is the classic smooth lookahead: the minimum of the needed
// gain over [i - 2, i + look], released exponentially, then averaged over the last look + 1
// samples. At a peak j every term of that average is <= the gain j needs, so the peak is held, and
// the gain moves in 2 ms ramps (no step, no click).
function limit(s, ceil) {
  const n = s.L.length, half = Math.round(TP_DELAY), need = new Float32Array(n).fill(1);
  const pk = new Float32Array(n);
  for (const x of [s.L, s.R]) {
    const near = new Uint8Array(n + TP_TAPS);
    for (let i = 0; i < n; i++) {
      const a = Math.abs(x[i]);
      if (a > pk[i]) pk[i] = a;
      if (a >= ceil * 0.5) for (let k = Math.max(0, i - 2); k < Math.min(n + TP_TAPS, i + TP_TAPS + 2); k++) near[k] = 1;
    }
    for (let i = 0; i < n + TP_TAPS; i++) {
      if (!near[i]) continue;
      const a = tpAt(x, i), j = Math.max(0, Math.min(n - 1, i - half));
      if (a > pk[j]) pk[j] = a;
    }
  }
  let active = 0;
  for (let i = 0; i < n; i++) {
    const p = pk[i] * 1.005;
    if (p > ceil) { need[i] = ceil / p; active++; }
  }
  if (!active) return { active: 0, minGain: 1 };
  const look = Math.round(0.002 * SR), rel = Math.exp(-1 / (0.08 * SR));
  // m1[i] = min need[i .. i + look] (monotonic deque, right to left).
  const m1 = new Float32Array(n), dq = [];
  for (let i = n - 1; i >= 0; i--) {
    while (dq.length && need[dq[dq.length - 1]] >= need[i]) dq.pop();
    dq.push(i);
    while (dq[0] > i + look) dq.shift();
    m1[i] = need[dq[0]];
  }
  // h: min over [i - 2, i + look], instant down, exponential release.
  const h = new Float32Array(n);
  let cur = 1;
  for (let i = 0; i < n; i++) {
    const w = Math.min(m1[i], m1[Math.max(0, i - 2)]);
    cur = w < cur ? w : w + (cur - w) * rel;
    h[i] = cur;
  }
  // The gain: h averaged over [i - look, i]; samples before 0 count as h[0] (<= the gain any peak in
  // the first `look` samples needs), so a peak at the very start is held too.
  let sum = look * h[0], minGain = 1;
  for (let i = 0; i < n; i++) {
    sum += h[i] - (i - look - 1 >= 0 ? h[i - look - 1] : h[0]);
    const g = sum / (look + 1);
    s.L[i] *= g; s.R[i] *= g;
    if (g < minGain) minGain = g;
  }
  return { active, minGain };
}
