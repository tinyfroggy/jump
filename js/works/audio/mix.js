// The Unending Works audio: the mix constants and the gain-automation model shared by the Web Audio
// engine and the offline renderer.
//
// Bus graph: master -> { music, ambience, effects, ui }. A bus's gain is MIX[bus] (the mix, set
// here) x the player's level for it (Settings -> Audio, ./settings.js) x its mute, and the world
// buses (music, ambience, effects) also carry the pause fade. The master ends in a limiter at
// CEILING_DB (offline: a look-ahead limiter on a 4x true-peak estimate; runtime: a fast
// DynamicsCompressor with the same threshold).
export const BUSES = ['music', 'ambience', 'effects', 'ui'];
export const MIX = { master: 0.9, music: 0.62, ambience: 0.8, effects: 1, ui: 0.7 };
export const BUS_OF = { fx: 'effects', ui: 'ui', amb: 'ambience' };
export const CEILING_DB = -1.2;          // limiter ceiling (true peak target is <= -1 dBTP)
export const LOOKAHEAD = 0.3;            // s of music / ambience scheduled ahead
export const PAUSE = { out: 0.12, in: 0.35 };
// Stems sit at fixed places in the stereo field (the hall adds the width).
export const STEM_PAN = { base: 0, theme: 0.06, air: -0.32, pulse: 0.22, danger: -0.14 };
export const NOTE_ATTACK = 0.004;        // s: every note starts with this ramp (click-free)

// Equal-power pan, the Web Audio StereoPannerNode law for a mono input.
export function panGains(pan) {
  const a = (Math.max(-1, Math.min(1, pan)) + 1) * Math.PI / 4;
  return [Math.cos(a), Math.sin(a)];
}

// A gain automation curve with the semantics the engine gives an AudioParam: set(t, g, ramp)
// drops everything scheduled at or after t, holds the value the curve had at t, then ramps
// linearly to g over `ramp` seconds (ramp 0: a step).
export class Curve {
  constructor(v = 1) { this.p = [[-Infinity, v]]; }
  at(t) {
    const p = this.p;
    let lo = 0, hi = p.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (p[m][0] <= t) lo = m; else hi = m - 1; }
    if (lo === p.length - 1) return p[lo][1];
    const [t0, v0] = p[lo], [t1, v1] = p[lo + 1];
    return t0 === -Infinity ? v0 : t1 === t0 ? v1 : v0 + (v1 - v0) * (t - t0) / (t1 - t0);
  }
  set(t, g, ramp = 0) {
    const v0 = this.at(t);
    this.p = this.p.filter(q => q[0] < t);
    if (!this.p.length) this.p.push([-Infinity, v0]);
    this.p.push([t, v0]);
    this.p.push([t + Math.max(0, ramp), g]);
    return v0;
  }
  // Fill `out` (Float32Array) with the curve sampled at t0 + i/sr, at control rate (every 32
  // samples, linear in between). Cheap enough for long renders.
  fill(out, t0, sr) {
    const K = 32;
    let prev = this.at(t0);
    for (let i = 0; i < out.length; i += K) {
      const next = this.at(t0 + Math.min(out.length, i + K) / sr);
      const n = Math.min(K, out.length - i);
      for (let j = 0; j < n; j++) out[i + j] = prev + (next - prev) * j / K;
      prev = next;
    }
    return out;
  }
}
