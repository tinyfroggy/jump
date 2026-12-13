// The Unending Works audio: pure-JS DSP. No Web Audio here: everything renders into Float32Arrays,
// identically in the browser, in a Worker and in Node (offline renders, tests). Deterministic: noise
// comes from the caller's seeded generator (./rng.js), never Math.random.
//
// Conventions: mono signals are Float32Array at SR; stereo is { L, R }. Times in seconds, frequencies
// in Hz, gains linear. Every generator returns a new array; `*In` functions work in place.
export const SR = 48000;
const TAU = Math.PI * 2;

export const len = sec => Math.max(1, Math.round(sec * SR));
export const buf = sec => new Float32Array(len(sec));
export const db = d => Math.pow(10, d / 20);
export const todb = g => 20 * Math.log10(Math.max(1e-12, g));
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;

// --- sources -----------------------------------------------------------------------------------
export function white(rng, sec, amp = 1) {
  const o = buf(sec);
  for (let i = 0; i < o.length; i++) o[i] = (rng() * 2 - 1) * amp;
  return o;
}

// Pink-ish noise (Paul Kellet's economy filter on white).
export function pink(rng, sec, amp = 1) {
  const o = buf(sec);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < o.length; i++) {
    const w = rng() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.0990460;
    b1 = 0.96300 * b1 + w * 0.2965164;
    b2 = 0.57000 * b2 + w * 1.0526913;
    o[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11 * amp;
  }
  return o;
}

// Brown noise (leaky integrated white), normalised to about +-1.
export function brown(rng, sec, amp = 1) {
  const o = buf(sec);
  let b = 0;
  for (let i = 0; i < o.length; i++) { b = b * 0.996 + (rng() * 2 - 1) * 0.06; o[i] = b * amp; }
  return o;
}

// Oscillator with a per-sample frequency function or constant. shape: sine | tri | saw | square.
// Band-limited saw / square via polyBLEP.
export function osc(shape, freq, sec, { phase = 0, amp = 1 } = {}) {
  const o = buf(sec), fn = typeof freq === 'function';
  let ph = phase;
  for (let i = 0; i < o.length; i++) {
    const f = fn ? freq(i / SR, i) : freq, dt = f / SR;
    let v;
    if (shape === 'sine') v = Math.sin(TAU * ph);
    else if (shape === 'tri') v = 1 - 4 * Math.abs(ph - 0.5);
    else if (shape === 'saw') v = 2 * ph - 1 - blep(ph, dt);
    else v = (ph < 0.5 ? 1 : -1) + blep(ph, dt) - blep((ph + 0.5) % 1, dt);
    o[i] = v * amp;
    ph += dt;
    ph -= Math.floor(ph);
  }
  return o;
}
function blep(t, dt) {
  if (dt <= 0) return 0;
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}

// Additive partials: [{ r: ratio, a: amp, d: decay seconds (Infinity = steady), ph }] over base f0.
// fm(t) optional pitch multiplier function.
export function additive(f0, partials, sec, { fm = null, maxF = SR * 0.45 } = {}) {
  const o = buf(sec), n = o.length;
  for (const p of partials) {
    const f = f0 * p.r;
    if (f >= maxF || f <= 0) continue;
    const dec = p.d && Number.isFinite(p.d) ? Math.exp(-1 / (p.d * SR)) : 1;
    let g = p.a, ph = (p.ph || 0) * TAU;
    if (!fm) {
      // Recursive sine (exact, cheap): s[n] = 2cos(w)s[n-1] - s[n-2].
      const w = TAU * f / SR, c = 2 * Math.cos(w);
      let s1 = Math.sin(ph - w), s2 = Math.sin(ph - 2 * w);
      for (let i = 0; i < n; i++) {
        const s = c * s1 - s2;
        s2 = s1; s1 = s;
        o[i] += s * g;
        g *= dec;
        if (g < 1e-6 && dec < 1) break;
      }
    } else {
      for (let i = 0; i < n; i++) {
        ph += TAU * f * fm(i / SR) / SR;
        o[i] += Math.sin(ph) * g;
        g *= dec;
        if (g < 1e-6 && dec < 1) break;
      }
    }
  }
  return o;
}

// --- envelopes ---------------------------------------------------------------------------------
// Piecewise envelope from points [[t, v], ...] with linear segments (curve > 1 bends exponentially).
export function envelope(points, sec, curve = 1) {
  const o = buf(sec);
  let k = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR;
    while (k < points.length - 2 && t > points[k + 1][0]) k++;
    const [t0, v0] = points[k], [t1, v1] = points[Math.min(k + 1, points.length - 1)];
    let x = t1 > t0 ? clamp((t - t0) / (t1 - t0), 0, 1) : 1;
    if (curve !== 1) x = v1 < v0 ? 1 - Math.pow(1 - x, curve) : Math.pow(x, curve);
    o[i] = v0 + (v1 - v0) * x;
  }
  return o;
}

// attack (s), decay time constant (s): fast click-free percussive envelope.
export function perc(sec, attack = 0.002, tau = 0.1) {
  const o = buf(sec), a = Math.max(1, Math.round(attack * SR)), d = Math.exp(-1 / (tau * SR));
  let g = 1;
  for (let i = 0; i < o.length; i++) {
    if (i < a) o[i] = 0.5 - 0.5 * Math.cos(Math.PI * i / a);
    else { o[i] = g; g *= d; }
  }
  return o;
}

export function mulIn(a, b) { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) a[i] *= b[i]; for (let i = n; i < a.length; i++) a[i] = 0; return a; }
export function gainIn(a, g) { for (let i = 0; i < a.length; i++) a[i] *= g; return a; }
export function addIn(dst, src, at = 0, g = 1) {
  const o = Math.round(at);
  const n = Math.min(src.length, dst.length - o);
  for (let i = Math.max(0, -o); i < n; i++) dst[o + i] += src[i] * g;
  return dst;
}
export function mix(sec, ...parts) {
  const o = buf(sec);
  for (const [s, g = 1, at = 0] of parts) addIn(o, s, at * SR, g);
  return o;
}

// Raised-cosine fades (click-free starts and ends).
export function fadeIn(a, sec) { const n = Math.min(a.length, len(sec)); for (let i = 0; i < n; i++) a[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / n); return a; }
export function fadeOut(a, sec) { const n = Math.min(a.length, len(sec)); for (let i = 0; i < n; i++) a[a.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / n); return a; }
export function edges(a, inSec = 0.002, outSec = 0.01) { return fadeOut(fadeIn(a, inSec), outSec); }

// --- filters -----------------------------------------------------------------------------------
// RBJ biquad. type: lp hp bp (constant 0 dB peak) notch peak ls hs. f may be a function of time
// (coefficients refreshed every 32 samples).
export function biquad(x, type, f, q = 0.707, gainDb = 0) {
  const o = new Float32Array(x.length), fn = typeof f === 'function';
  let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = fc => {
    fc = clamp(fc, 10, SR * 0.49);
    const w = TAU * fc / SR, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q), A = Math.pow(10, gainDb / 40);
    let c0, c1, c2, d0, d1, d2;
    if (type === 'lp') { c0 = (1 - cs) / 2; c1 = 1 - cs; c2 = c0; d0 = 1 + al; d1 = -2 * cs; d2 = 1 - al; }
    else if (type === 'hp') { c0 = (1 + cs) / 2; c1 = -(1 + cs); c2 = c0; d0 = 1 + al; d1 = -2 * cs; d2 = 1 - al; }
    else if (type === 'bp') { c0 = al; c1 = 0; c2 = -al; d0 = 1 + al; d1 = -2 * cs; d2 = 1 - al; }
    else if (type === 'notch') { c0 = 1; c1 = -2 * cs; c2 = 1; d0 = 1 + al; d1 = -2 * cs; d2 = 1 - al; }
    else if (type === 'peak') { c0 = 1 + al * A; c1 = -2 * cs; c2 = 1 - al * A; d0 = 1 + al / A; d1 = -2 * cs; d2 = 1 - al / A; }
    else if (type === 'ls') { const s = 2 * Math.sqrt(A) * al; c0 = A * ((A + 1) - (A - 1) * cs + s); c1 = 2 * A * ((A - 1) - (A + 1) * cs); c2 = A * ((A + 1) - (A - 1) * cs - s); d0 = (A + 1) + (A - 1) * cs + s; d1 = -2 * ((A - 1) + (A + 1) * cs); d2 = (A + 1) + (A - 1) * cs - s; }
    else { const s = 2 * Math.sqrt(A) * al; c0 = A * ((A + 1) + (A - 1) * cs + s); c1 = -2 * A * ((A - 1) + (A + 1) * cs); c2 = A * ((A + 1) + (A - 1) * cs - s); d0 = (A + 1) - (A - 1) * cs + s; d1 = 2 * ((A - 1) - (A + 1) * cs); d2 = (A + 1) - (A - 1) * cs - s; }
    b0 = c0 / d0; b1 = c1 / d0; b2 = c2 / d0; a1 = d1 / d0; a2 = d2 / d0;
  };
  set(fn ? f(0) : f);
  for (let i = 0; i < x.length; i++) {
    if (fn && (i & 31) === 0) set(f(i / SR));
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
    o[i] = y;
  }
  return o;
}
export const lp = (x, f, q) => biquad(x, 'lp', f, q);
export const hp = (x, f, q) => biquad(x, 'hp', f, q);
export const bp = (x, f, q) => biquad(x, 'bp', f, q);

// One-pole low-pass (smoothing) and DC blocker.
export function onepole(x, f) {
  const o = new Float32Array(x.length), k = 1 - Math.exp(-TAU * f / SR);
  let y = 0;
  for (let i = 0; i < x.length; i++) { y += (x[i] - y) * k; o[i] = y; }
  return o;
}
export function dcblockIn(x, f = 12) {
  const R = Math.exp(-TAU * f / SR);
  let x1 = 0, y1 = 0;
  for (let i = 0; i < x.length; i++) { const y = x[i] - x1 + R * y1; x1 = x[i]; y1 = y; x[i] = y; }
  return x;
}

// Bank of two-pole resonators (modal synthesis): excitation in, ringing modes out.
// modes: [{ f, t60 (s), a }]. A short impulse gives struck metal; noise gives bowed / scraped metal.
export function modal(exc, modes, sec = null) {
  const n = sec ? len(sec) : exc.length, o = new Float32Array(n);
  for (const m of modes) {
    if (m.f <= 0 || m.f >= SR * 0.45) continue;
    const r = Math.exp(-6.9078 / (Math.max(0.005, m.t60) * SR)), w = TAU * m.f / SR;
    const c1 = 2 * r * Math.cos(w), c2 = -r * r, g = m.a * (1 - r * r) * 0.5 / Math.max(1e-4, Math.sin(w) * 0.5 + 0.02);
    let y1 = 0, y2 = 0;
    const tail = Math.min(n, exc.length + Math.round(m.t60 * SR));
    for (let i = 0; i < tail; i++) {
      const y = c1 * y1 + c2 * y2 + (i < exc.length ? exc[i] : 0) * g;
      y2 = y1; y1 = y;
      o[i] += y;
    }
  }
  return o;
}

// Struck metal: an impulse-like excitation (a few ms of filtered noise) into a mode set.
export function strike(rng, modes, sec, { hard = 0.5, len: el = 0.004 } = {}) {
  const e = white(rng, el);
  fadeOut(e, el);
  const ex = hard < 1 ? lp(e, 800 + hard * 9000) : e;
  return modal(ex, modes, sec);
}

// Mode set for a metal plate / bar / bell from a base frequency, inharmonic ratios and damping.
export function metalModes(rng, f0, { ratios = [1, 2.32, 4.25, 6.63, 9.38], t60 = 1.2, spread = 0.015, tilt = 0.7, damp = 0.6 } = {}) {
  return ratios.map((r, i) => ({ f: f0 * r * (1 + (rng() * 2 - 1) * spread), t60: t60 * Math.pow(damp, i), a: Math.pow(tilt, i) * (0.7 + rng() * 0.6) }));
}

// Karplus-Strong plucked string (damped wire, harp-like).
export function pluck(rng, f, sec, { bright = 0.5, damp = 0.996 } = {}) {
  const o = buf(sec), p = Math.max(2, Math.round(SR / f)), line = new Float32Array(p);
  for (let i = 0; i < p; i++) line[i] = rng() * 2 - 1;
  let prev = 0, k = 0;
  const a = clamp(bright, 0.05, 0.95);
  for (let i = 0; i < o.length; i++) {
    const cur = line[k];
    const nxt = damp * (a * cur + (1 - a) * prev);
    prev = cur;
    line[k] = nxt;
    o[i] = cur;
    k = (k + 1) % p;
  }
  return lp(o, Math.min(SR * 0.45, f * 12));
}

// Vowel formants (Hz, bandwidth Hz, gain) for an adult voice-like resonance.
export const VOWELS = {
  a: [[730, 90, 1], [1090, 110, 0.5], [2440, 160, 0.25]],
  o: [[500, 80, 1], [880, 100, 0.45], [2400, 160, 0.15]],
  u: [[330, 70, 1], [870, 100, 0.3], [2250, 160, 0.1]],
  e: [[530, 80, 1], [1840, 120, 0.4], [2480, 160, 0.25]],
  i: [[300, 70, 1], [2200, 140, 0.35], [2900, 200, 0.2]],
  m: [[280, 60, 1], [1100, 150, 0.12], [2300, 200, 0.05]],
};
// Parallel band-passes at the formants; f may morph between two vowels with k(t).
export function formant(x, vA, vB = null, k = null) {
  const A = VOWELS[vA], B = vB ? VOWELS[vB] : null;
  const o = new Float32Array(x.length);
  for (let j = 0; j < A.length; j++) {
    const f = B ? (t => lerp(A[j][0], B[j][0], k(t))) : A[j][0], g = A[j][2], q = A[j][0] / A[j][1];
    const y = biquad(x, 'bp', f, q);
    for (let i = 0; i < o.length; i++) o[i] += y[i] * g;
  }
  return o;
}

// --- nonlinear ---------------------------------------------------------------------------------
export function saturateIn(x, drive = 2) {
  const n = Math.tanh(drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) / n;
  return x;
}
// Asymmetric soft clip (adds even harmonics: overheated, strained).
export function warmIn(x, drive = 1.5, bias = 0.2) {
  const n0 = Math.tanh(bias * drive);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh((x[i] + bias) * drive) - n0;
  return dcblockIn(x);
}
// Bit / sample-rate grit (a stressed, coarse body).
export function crushIn(x, hold = 3) {
  for (let i = 0; i < x.length; i += hold) for (let j = 1; j < hold && i + j < x.length; j++) x[i + j] = x[i];
  return x;
}

// --- time ------------------------------------------------------------------------------------
// Pitch-shifted copy by resampling (rate > 1 = higher and shorter). Cubic interpolation.
export function resample(x, rate) {
  const n = Math.max(1, Math.floor((x.length - 1) / rate)), o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = cubicAt(x, i * rate);
  return o;
}
export function cubicAt(x, pos) {
  const i = Math.floor(pos), f = pos - i;
  const xm = x[i - 1] ?? x[i] ?? 0, x0 = x[i] ?? 0, x1 = x[i + 1] ?? 0, x2 = x[i + 2] ?? x1;
  const c1 = 0.5 * (x1 - xm), c2 = xm - 2.5 * x0 + 2 * x1 - 0.5 * x2, c3 = 0.5 * (x2 - xm) + 1.5 * (x0 - x1);
  return ((c3 * f + c2) * f + c1) * f + x0;
}

export function reverse(x) { const o = new Float32Array(x.length); for (let i = 0; i < x.length; i++) o[i] = x[x.length - 1 - i]; return o; }

// Feedback delay (echo) mono.
export function echo(x, time, fb = 0.35, damp = 3000, sec = null) {
  const n = sec ? len(sec) : x.length + len(time * 6), o = new Float32Array(n), d = len(time);
  const k = 1 - Math.exp(-TAU * damp / SR);
  let lpState = 0;
  for (let i = 0; i < n; i++) {
    const fbv = i >= d ? o[i - d] : 0;
    lpState += (fbv - lpState) * k;
    o[i] = (i < x.length ? x[i] : 0) + lpState * fb;
  }
  return o;
}

// --- stereo ------------------------------------------------------------------------------------
export function stereo(L, R = null) { return { L, R: R || L.slice() }; }
export function panned(x, pan = 0, g = 1) {
  const a = (clamp(pan, -1, 1) + 1) * Math.PI / 4, gl = Math.cos(a) * g * Math.SQRT2, gr = Math.sin(a) * g * Math.SQRT2;
  const L = new Float32Array(x.length), R = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { L[i] = x[i] * gl; R[i] = x[i] * gr; }
  return { L, R };
}
// Width from a short decorrelating delay on one side (mono-compatible amounts only).
export function widen(x, ms = 9, amt = 0.35) {
  const d = len(ms / 1000), L = new Float32Array(x.length), R = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const del = i >= d ? x[i - d] : 0;
    L[i] = x[i] + del * amt;
    R[i] = x[i] - del * amt;
  }
  return { L, R };
}
export function stereoAddIn(dst, src, at = 0, g = 1) { addIn(dst.L, src.L, at, g); addIn(dst.R, src.R, at, g); return dst; }
export function stereoBuf(sec) { return { L: buf(sec), R: buf(sec) }; }

// --- reverb ------------------------------------------------------------------------------------
// Synthetic room impulse response (stereo): sparse early reflections then a decorrelated,
// frequency-dependent exponential tail. size 0..1 (small room .. cathedral void), t60 seconds.
export function impulse(rng, { t60 = 2.5, pre = 0.012, early = 8, size = 0.6, damp = 4000, dark = 0.5, width = 1 } = {}) {
  const sec = Math.min(8, t60 * 1.15 + pre + 0.05);
  const out = { L: buf(sec), R: buf(sec) };
  const p0 = len(pre);
  for (const ch of ['L', 'R']) {
    const o = out[ch];
    for (let k = 0; k < early; k++) {
      const t = pre + (0.004 + rng() * 0.05 * (0.4 + size)) * (1 + k * 0.35);
      const i = len(t);
      if (i < o.length) o[i] += (rng() < 0.5 ? -1 : 1) * (0.55 - k * 0.04) * (0.6 + rng() * 0.4);
    }
    const tail = white(rng, sec);
    const decay = Math.exp(-6.9078 / (t60 * SR));
    let g = 0.9, lpS = 0;
    for (let i = p0; i < o.length; i++) {
      // Fade the tail in over the early-reflection window, darken as it decays.
      const ramp = Math.min(1, (i - p0) / (0.03 * SR * (0.5 + size)));
      const kk = 1 - Math.exp(-TAU * (damp * (1 - dark * (1 - g))) / SR);
      lpS += (tail[i] - lpS) * kk;
      o[i] += lpS * g * ramp * 0.35;
      g *= decay;
    }
  }
  if (width < 1) for (let i = 0; i < out.L.length; i++) { const m = (out.L[i] + out.R[i]) / 2; out.L[i] = m + (out.L[i] - m) * width; out.R[i] = m + (out.R[i] - m) * width; }
  // Unit energy so wet levels are comparable across spaces.
  let e = 0;
  for (let i = 0; i < out.L.length; i++) e += out.L[i] * out.L[i] + out.R[i] * out.R[i];
  const s = 1 / Math.sqrt(e / 2 + 1e-12);
  gainIn(out.L, s); gainIn(out.R, s);
  return out;
}

// --- true peak: 4x oversampling, windowed-sinc polyphase FIR (BS.1770-4 Annex 2 method) -------------
// Shared by the offline limiter (offline.js) and the meter (tools/works/audio/measure.mjs), so the
// limiter holds exactly the peaks the meter reads. Output index i of phase p reconstructs the signal
// at input time i - TP_DELAY + p / TP_OS.
export const TP_OS = 4, TP_TAPS = 32, TP_DELAY = (TP_OS * TP_TAPS - 1) / (2 * TP_OS);
let TPF = null;
export function tpPolyphase() {
  if (TPF) return TPF;
  const L = TP_OS * TP_TAPS, mid = (L - 1) / 2, h = new Float64Array(L);
  for (let k = 0; k < L; k++) {
    const x = (k - mid) / TP_OS;
    const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    // Blackman-Harris window (sidelobes below -92 dB).
    const w = 0.35875 - 0.48829 * Math.cos(2 * Math.PI * k / (L - 1)) + 0.14128 * Math.cos(4 * Math.PI * k / (L - 1)) - 0.01168 * Math.cos(6 * Math.PI * k / (L - 1));
    h[k] = sinc * w;
  }
  TPF = Array.from({ length: TP_OS }, (_, p) => {
    const ph = new Float64Array(TP_TAPS);
    let s = 0;
    for (let j = 0; j < TP_TAPS; j++) { ph[j] = h[j * TP_OS + p]; s += ph[j]; }
    for (let j = 0; j < TP_TAPS; j++) ph[j] /= s; // unity DC gain per phase
    return ph;
  });
  return TPF;
}
// The largest |reconstructed sample| of the 4 phases at output index i (0 <= i < x.length + TP_TAPS).
export function tpAt(x, i) {
  const P = tpPolyphase(), n = x.length;
  let m = 0;
  for (let p = 0; p < TP_OS; p++) {
    const ph = P[p];
    let s = 0;
    for (let j = 0; j < TP_TAPS; j++) { const k = i - j; if (k >= 0 && k < n) s += x[k] * ph[j]; }
    const a = Math.abs(s);
    if (a > m) m = a;
  }
  return m;
}

// --- FFT and convolution -----------------------------------------------------------------------
export function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const ang = (inverse ? 2 : -2) * Math.PI / size, wr = Math.cos(ang), wi = Math.sin(ang), half = size >> 1;
    for (let s = 0; s < n; s += size) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = s + k, b = a + half;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

// Overlap-add FFT convolution of a (long) signal with an impulse response. Output length x + h - 1.
export function convolve(x, h) {
  // Block about as long as the IR: few, large FFTs (a long IR with small blocks wastes most of
  // each transform on zeros).
  let B = 16384;
  while (B < h.length) B <<= 1;
  let N = 1;
  while (N < B + h.length) N <<= 1;
  const Hr = new Float64Array(N), Hi = new Float64Array(N);
  Hr.set(h);
  fft(Hr, Hi);
  const o = new Float32Array(x.length + h.length - 1);
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s < x.length; s += B) {
    re.fill(0); im.fill(0);
    const m = Math.min(B, x.length - s);
    let any = false;
    for (let i = 0; i < m; i++) { re[i] = x[s + i]; if (x[s + i] !== 0) any = true; }
    if (!any) continue;
    fft(re, im);
    for (let i = 0; i < N; i++) { const r = re[i] * Hr[i] - im[i] * Hi[i]; im[i] = re[i] * Hi[i] + im[i] * Hr[i]; re[i] = r; }
    fft(re, im, true);
    const lim = Math.min(N, o.length - s);
    for (let i = 0; i < lim; i++) o[s + i] += re[i];
  }
  return o;
}

// Stereo reverb of a mono or stereo signal through a stereo IR.
export function reverbate(x, ir) {
  if (x.L) {
    const L = convolve(x.L, ir.L), R = convolve(x.R, ir.R);
    return { L, R };
  }
  return { L: convolve(x, ir.L), R: convolve(x, ir.R) };
}

// --- utilities -----------------------------------------------------------------------------------
export function peak(x) { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return m; }
export function normalizeIn(x, target = 0.5) { const p = peak(x.L ? concatPeak(x) : x); const g = p > 0 ? target / p : 1; if (x.L) { gainIn(x.L, g); gainIn(x.R, g); } else gainIn(x, g); return x; }
function concatPeak(s) { return { length: 2, 0: peak(s.L), 1: peak(s.R) }; }

// Trim trailing near-silence (keeps memory small); the last 5 ms are faded.
export function trimIn(x, floor = 1e-4) {
  let n = x.length;
  while (n > 1 && Math.abs(x[n - 1]) < floor) n--;
  const o = x.slice(0, Math.min(x.length, n + 64));
  return fadeOut(o, Math.min(0.005, o.length / SR / 4));
}

// Seamless loop: render `sec + xf` seconds, then fold the tail over the head with an equal-power
// crossfade; the result is exactly `sec` long and wraps without a seam.
export function loopify(x, sec, xf) {
  const n = len(sec), f = len(xf), o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = x[i] ?? 0;
  for (let i = 0; i < f; i++) {
    const k = i / f, a = Math.sin(k * Math.PI / 2), b = Math.cos(k * Math.PI / 2);
    o[i] = (x[i] ?? 0) * a + (x[n + i] ?? 0) * b;
  }
  return o;
}
