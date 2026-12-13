// The Unending Works audio: measurement and file helpers for the audio tools and tests (Node only).
//   writeWav(path, chs, sr, { float })     32-bit float (default) or 16-bit PCM WAV
//   readWav(path)                          { sr, chs: [Float32Array] }
//   measure(chs, sr)                       sample peak, 4x true peak, BS.1770-4 integrated loudness
//                                          (K-weighted, gated), max momentary / short-term, DC offset,
//                                          clicks, NaN / Inf counts
//   seam(ch, loopStart, loopEnd)           the discontinuity where a loop wraps
//   spectrogram(chs, sr, png, opts)        a log-frequency spectrogram PNG (via ImageMagick `magick`)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fft, TP_TAPS, tpAt } from '../../../js/works/audio/dsp.js';

// --- WAV ---------------------------------------------------------------------------------------------
export function writeWav(file, chs, sr = 48000, { float = true } = {}) {
  const nc = chs.length, n = chs[0].length, bps = float ? 4 : 2;
  const data = Buffer.alloc(n * nc * bps);
  for (let i = 0, o = 0; i < n; i++) {
    for (let c = 0; c < nc; c++, o += bps) {
      const v = chs[c][i];
      if (float) data.writeFloatLE(Number.isFinite(v) ? v : 0, o);
      else data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((Number.isFinite(v) ? v : 0) * 32767))), o);
    }
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(float ? 3 : 1, 20); h.writeUInt16LE(nc, 22);
  h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * nc * bps, 28); h.writeUInt16LE(nc * bps, 32); h.writeUInt16LE(bps * 8, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

export function readWav(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`${file}: not a WAV`);
  let off = 12, fmt = null, data = null;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4), size = b.readUInt32LE(off + 4), body = off + 8;
    if (id === 'fmt ') fmt = { tag: b.readUInt16LE(body), nc: b.readUInt16LE(body + 2), sr: b.readUInt32LE(body + 4), bits: b.readUInt16LE(body + 14) };
    else if (id === 'data') data = { at: body, size: Math.min(size, b.length - body) };
    off = body + size + (size & 1);
  }
  if (!fmt || !data) throw new Error(`${file}: no fmt / data chunk`);
  let tag = fmt.tag;
  if (tag === 0xfffe) tag = fmt.bits === 32 ? 3 : 1; // WAVE_FORMAT_EXTENSIBLE (ffmpeg output)
  const bps = fmt.bits / 8, n = Math.floor(data.size / (bps * fmt.nc));
  const chs = Array.from({ length: fmt.nc }, () => new Float32Array(n));
  for (let i = 0, o = data.at; i < n; i++) {
    for (let c = 0; c < fmt.nc; c++, o += bps) {
      let v;
      if (tag === 3) v = bps === 8 ? b.readDoubleLE(o) : b.readFloatLE(o);
      else if (bps === 2) v = b.readInt16LE(o) / 32768;
      else if (bps === 3) v = b.readIntLE(o, 3) / 8388608;
      else if (bps === 4) v = b.readInt32LE(o) / 2147483648;
      else throw new Error(`${file}: ${fmt.bits}-bit PCM not supported`);
      chs[c][i] = v;
    }
  }
  return { sr: fmt.sr, chs };
}

// --- true peak: 4x oversampling, windowed-sinc polyphase FIR (BS.1770-4 Annex 2 method) -------------
const TAPS = TP_TAPS; // the filter lives in js/works/audio/dsp.js (shared with the offline limiter)
// The filter is evaluated wherever a sample within +-TAPS/2 is within 6 dB of the sample peak (an
// inter-sample peak more than 6 dB above every nearby sample needs near-Nyquist content far beyond
// anything these recipes make); elsewhere the true peak cannot reach the maximum.
export function truePeak(x) {
  const n = x.length;
  let m = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(x[i]);
    if (a > m) m = a;
  }
  const near = new Uint8Array(n + TAPS), th = m * 0.5;
  for (let i = 0; i < n; i++) if (Math.abs(x[i]) >= th) for (let k = Math.max(0, i - 2); k < Math.min(n + TAPS, i + TAPS + 2); k++) near[k] = 1;
  for (let i = 0; i < n + TAPS; i++) {
    if (!near[i]) continue;
    const a = tpAt(x, i);
    if (a > m) m = a;
  }
  return m;
}

// --- BS.1770-4 loudness ------------------------------------------------------------------------------
// K-weighting: the standard's two stages, coefficients derived for any rate (equal to the published
// 48 kHz values at 48 kHz).
export function kCoefficients(fs) {
  let K = Math.tan(Math.PI * 1681.974450955533 / fs);
  const Q1 = 0.7071752369554196, Vh = Math.pow(10, 3.999843853973347 / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q1 + K * K;
  const s1 = { b: [(Vh + Vb * K / Q1 + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q1 + K * K) / a0], a: [2 * (K * K - 1) / a0, (1 - K / Q1 + K * K) / a0] };
  K = Math.tan(Math.PI * 38.13547087602444 / fs);
  const Q2 = 0.5003270373238773;
  a0 = 1 + K / Q2 + K * K;
  const s2 = { b: [1, -2, 1], a: [2 * (K * K - 1) / a0, (1 - K / Q2 + K * K) / a0] };
  return [s1, s2];
}
function biquadRun(x, { b, a }) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
export function loudness(chs, sr) {
  const [s1, s2] = kCoefficients(sr);
  const k = chs.map(x => biquadRun(biquadRun(x, s1), s2));
  const n = chs[0].length;
  // Cumulative sums of squares for fast windows.
  const cum = k.map(y => { const c = new Float64Array(n + 1); for (let i = 0; i < n; i++) c[i + 1] = c[i] + y[i] * y[i]; return c; });
  const ms = (i0, len) => cum.reduce((s, c) => s + (c[i0 + len] - c[i0]) / len, 0); // channel weights 1 (L, R)
  const L = z => -0.691 + 10 * Math.log10(Math.max(z, 1e-20));
  const blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr), st = Math.round(3 * sr);
  const z = [];
  for (let i = 0; i + blk <= n; i += hop) z.push(ms(i, blk));
  let momentaryMax = -Infinity, shortTermMax = -Infinity;
  for (const v of z) momentaryMax = Math.max(momentaryMax, L(v));
  for (let i = 0; i + st <= n; i += hop) shortTermMax = Math.max(shortTermMax, L(ms(i, st)));
  const abs = z.filter(v => L(v) > -70);
  if (!abs.length) return { integrated: -Infinity, momentaryMax, shortTermMax, blocks: z.length, gated: 0 };
  const rel = L(abs.reduce((s, v) => s + v, 0) / abs.length) - 10;
  const g = abs.filter(v => L(v) > rel);
  return { integrated: L(g.reduce((s, v) => s + v, 0) / g.length), momentaryMax, shortTermMax, blocks: z.length, gated: g.length };
}

// --- clicks, DC, NaN -----------------------------------------------------------------------------------
// A click: a sample whose second difference is large in absolute terms (> 0.25) and stands far out
// (> 20x) from the RMS second difference of the surrounding 10 ms. Sharp but musical transients
// (a noise burst, a plucked attack) have neighbours as rough as themselves and do not count.
export function clicks(x, sr, { abs = 0.25, ratio = 20 } = {}) {
  const n = x.length, d2 = new Float64Array(n);
  for (let i = 2; i < n; i++) d2[i] = x[i] - 2 * x[i - 1] + x[i - 2];
  const w = Math.round(0.005 * sr), cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + d2[i] * d2[i];
  const out = [];
  for (let i = 2; i < n; i++) {
    const a = Math.abs(d2[i]);
    if (a < abs) continue;
    const i0 = Math.max(0, i - w), i1 = Math.min(n, i + w + 1);
    const own = d2[i] * d2[i] + (i + 1 < n ? d2[i + 1] * d2[i + 1] : 0) + (i + 2 < n ? d2[i + 2] * d2[i + 2] : 0);
    const rest = (cum[i1] - cum[i0] - own) / Math.max(1, i1 - i0 - 3);
    if (a > ratio * Math.sqrt(rest)) { out.push(+(i / sr).toFixed(4)); i += 3; }
  }
  return out;
}

export function measure(chs, sr = 48000) {
  let peak = 0, tp = 0, nan = 0;
  const dc = [];
  const clickAt = [];
  for (const x of chs) {
    let s = 0;
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      if (!Number.isFinite(v)) { nan++; continue; }
      s += v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    dc.push(s / Math.max(1, x.length));
  }
  if (!nan) {
    for (const x of chs) tp = Math.max(tp, truePeak(x));
    for (const x of chs) clickAt.push(...clicks(x, sr));
  }
  const lu = nan ? null : loudness(chs.length === 1 ? [chs[0], chs[0]] : chs, sr);
  const db = v => (v > 0 ? +(20 * Math.log10(v)).toFixed(2) : -Infinity);
  return {
    sec: +(chs[0].length / sr).toFixed(3),
    samplePeak: +peak.toFixed(5), samplePeakDb: db(peak),
    truePeak: +tp.toFixed(5), truePeakDbtp: db(tp),
    lufs: lu ? +lu.integrated.toFixed(2) : null,
    momentaryMax: lu ? +lu.momentaryMax.toFixed(2) : null,
    shortTermMax: lu ? +lu.shortTermMax.toFixed(2) : null,
    dc: dc.map(v => +v.toExponential(2)),
    dcMax: Math.max(...dc.map(Math.abs)),
    clicks: clickAt.length, clickAt: [...new Set(clickAt)].sort((a, b) => a - b).slice(0, 12),
    nonFinite: nan,
  };
}

// The jump where a loop wraps from loopEnd - 1 back to loopStart: compared with a linear prediction
// from the two last samples, and relative to the typical step size around the joint.
export function seam(x, ls = 0, le = x.length) {
  if (le - ls < 8) return { jump: 0, err: 0, ratio: 0 };
  const pred = x[le - 1] + (x[le - 1] - x[le - 2]);
  const err = Math.abs(x[ls] - pred), jump = Math.abs(x[ls] - x[le - 1]);
  let s = 0, k = 0;
  for (let i = Math.max(ls + 2, le - 96); i < le; i++) { s += Math.abs(x[i] - 2 * x[i - 1] + x[i - 2]); k++; }
  for (let i = ls + 2; i < Math.min(le, ls + 96); i++) { s += Math.abs(x[i] - 2 * x[i - 1] + x[i - 2]); k++; }
  const typical = s / Math.max(1, k);
  return { jump: +jump.toFixed(5), err: +err.toFixed(5), ratio: +(err / Math.max(typical, 1e-7)).toFixed(2) };
}

// --- spectrogram ------------------------------------------------------------------------------------
// Mono sum, Hann window, log-frequency rows (30 Hz .. Nyquist), dB colour from -100 to 0 dBFS.
function color(v) {
  // 0..1 -> a dark-to-bright ramp (black, indigo, magenta, orange, pale yellow).
  const stops = [[0, 0, 0, 4], [0.25, 40, 11, 84], [0.5, 140, 41, 129], [0.75, 245, 125, 21], [1, 252, 255, 164]];
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [a, ...ca] = stops[i - 1], [b, ...cb] = stops[i], k = (v - a) / (b - a);
      return ca.map((c, j) => Math.round(c + (cb[j] - c) * k));
    }
  }
  return stops[stops.length - 1].slice(1);
}
export function spectrogram(chs, sr, png, { width = 1200, height = 360, size = 2048, floor = -100, label = '' } = {}) {
  const n = chs[0].length, mono = new Float32Array(n);
  for (const x of chs) for (let i = 0; i < n; i++) mono[i] += x[i] / chs.length;
  const cols = Math.max(1, Math.min(width, Math.floor(n / 64))), hop = Math.max(1, (n - size) / Math.max(1, cols - 1));
  const win = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)));
  const wsum = win.reduce((s, v) => s + v, 0);
  const fmin = 30, fmax = sr / 2, rows = height;
  const img = Buffer.alloc(cols * rows * 3);
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let c = 0; c < cols; c++) {
    const i0 = Math.round(c * hop);
    for (let i = 0; i < size; i++) { re[i] = (mono[i0 + i] || 0) * win[i]; im[i] = 0; }
    fft(re, im);
    for (let r = 0; r < rows; r++) {
      const f = fmin * Math.pow(fmax / fmin, 1 - r / (rows - 1));
      const bin = Math.min(size / 2, Math.max(1, Math.round(f / sr * size)));
      const mag = Math.hypot(re[bin], im[bin]) * 2 / wsum;
      const d = 20 * Math.log10(Math.max(mag, 1e-12));
      const [R, G, B] = color(Math.max(0, Math.min(1, (d - floor) / -floor)));
      const o = (r * cols + c) * 3;
      img[o] = R; img[o + 1] = G; img[o + 2] = B;
    }
  }
  fs.mkdirSync(path.dirname(png), { recursive: true });
  const ppm = png.replace(/\.png$/, '.ppm');
  fs.writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${cols} ${rows}\n255\n`), img]));
  const args = [ppm, '-filter', 'point', '-resize', `${width}x${height}!`];
  if (label) args.push('-gravity', 'northwest', '-fill', 'white', '-pointsize', '14', '-annotate', '+6+4', label);
  args.push(png);
  execFileSync('magick', args);
  fs.unlinkSync(ppm);
  return png;
}
