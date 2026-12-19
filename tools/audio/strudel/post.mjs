// Post-processing for Strudel renders (pure functions over Float32Array channels, 48 kHz):
// DC removal, trimming one-shots, wrapping loop tails onto the loop start (an exact, seamless
// loop: the reverb and release that ring past the loop end belong to the start of the next pass),
// level measurement and normalisation.
export const SR = 48000;
export const db = d => Math.pow(10, d / 20);
export const todb = g => 20 * Math.log10(Math.max(1e-12, g));

export function dcblock(x, f = 10) {
  const R = Math.exp(-2 * Math.PI * f / SR);
  let px = 0, py = 0;
  const o = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { const y = x[i] - px + R * py; px = x[i]; py = y; o[i] = y; }
  return o;
}
export const peakOf = chs => chs.reduce((m, c) => { for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > m) m = a; } return m; }, 0);
export function rmsOf(chs) {
  let s = 0, n = 0;
  for (const c of chs) { for (let i = 0; i < c.length; i++) s += c[i] * c[i]; n += c.length; }
  return Math.sqrt(s / Math.max(1, n));
}
export const gain = (chs, g) => chs.map(c => { const o = new Float32Array(c.length); for (let i = 0; i < c.length; i++) o[i] = c[i] * g; return o; });
export const mono = chs => { if (chs.length === 1) return chs; const o = new Float32Array(chs[0].length); for (let i = 0; i < o.length; i++) o[i] = (chs[0][i] + chs[1][i]) * 0.5; return [o]; };

// A one-shot: start at the first audible sample (a few samples of lead), end after the last sample
// above -60 dB of the peak, with soft edges so nothing clicks.
export function trimOneShot(chs, { lead = 24, floorDb = -60, tailSec = 0.02, fadeIn = 0.0008, fadeOut = 0.012 } = {}) {
  const p = peakOf(chs), thr = p * db(floorDb), thrStart = p * db(-50);
  let a = chs[0].length, b = 0;
  for (const c of chs) {
    for (let i = 0; i < c.length; i++) if (Math.abs(c[i]) > thrStart) { a = Math.min(a, i); break; }
    for (let i = c.length - 1; i >= 0; i--) if (Math.abs(c[i]) > thr) { b = Math.max(b, i); break; }
  }
  if (a >= b) return chs.map(() => new Float32Array(1));
  a = Math.max(0, a - lead);
  b = Math.min(chs[0].length, b + Math.round(tailSec * SR));
  return chs.map(c => edges(c.slice(a, b), fadeIn, fadeOut));
}
export function edges(x, inSec, outSec) {
  const ni = Math.min(x.length, Math.round(inSec * SR)), no = Math.min(x.length, Math.round(outSec * SR));
  for (let i = 0; i < ni; i++) x[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / ni);
  for (let i = 0; i < no; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / no);
  return x;
}

// A loop of exactly n samples from a render of n + tail samples whose onsets all fall before n:
// the tail is faded over its last `fade` seconds and folded onto the start.
export function wrapLoop(chs, n, fade = 0.4) {
  return chs.map(c => {
    const o = new Float32Array(n), m = c.length, nf = Math.min(m - n, Math.round(fade * SR));
    for (let i = 0; i < Math.min(n, m); i++) o[i] = c[i];
    for (let i = n; i < m; i++) {
      const k = m - i <= nf ? (m - i) / nf : 1;
      o[(i - n) % n] += c[i] * k;
    }
    return o;
  });
}
// The worst sample step across the loop seam compared with the loop's own typical step
// (1 = as smooth as the rest of the loop). Used by the QA report and tests.
export function seamRatio(chs) {
  let worst = 0;
  for (const c of chs) {
    const n = c.length;
    let s = 0;
    for (let i = 1; i < n; i++) s += Math.abs(c[i] - c[i - 1]);
    const typical = s / (n - 1) || 1e-9;
    worst = Math.max(worst, Math.abs(c[0] - c[n - 1]) / typical);
  }
  return worst;
}
// Fraction of 50 ms windows that are silent (below -70 dBFS RMS).
export function silentShare(chs) {
  const w = Math.round(0.05 * SR), n = chs[0].length;
  let silent = 0, total = 0;
  for (let i = 0; i + w <= n; i += w) {
    let s = 0;
    for (const c of chs) for (let j = i; j < i + w; j++) s += c[j] * c[j];
    if (Math.sqrt(s / (w * chs.length)) < db(-70)) silent++;
    total++;
  }
  return total ? silent / total : 1;
}
export function dcOf(chs) { let m = 0; for (const c of chs) { let s = 0; for (let i = 0; i < c.length; i++) s += c[i]; m = Math.max(m, Math.abs(s / c.length)); } return m; }
export function sum(list) {
  const n = Math.max(...list.map(l => l[0].length)), out = [new Float32Array(n), new Float32Array(n)];
  for (const chs of list) for (let k = 0; k < 2; k++) { const c = chs[Math.min(k, chs.length - 1)]; for (let i = 0; i < c.length; i++) out[k][i] += c[i]; }
  return out;
}
