// Long Gallery bellows (B2) animation timing: pure swell, lever, exhaust, ember and shudder curves.
// Bays 0..5 breathe on one 2.4s district-bellows metronome, each bay phase-shifted
// and quieter towards the dormant end; bay 6 is the torn aftermath, stumbling
// through a broken double-cycle of 4.8s.

const CYCLE = 2.4; // seconds per bellows cycle, bays 0..5
const CYCLE6 = 4.8; // seconds per stumbled double-cycle, bay 6 only

const EXHAUST_START = 1.25, EXHAUST_END = 2.05;
// A nanosecond of slack at the ramp edges, so a mathematically exact edge
// time in a later cycle (where float wrapping leaves ct a hair past the
// edge) still lands on the ramp instead of flipping to inactive.
const EDGE_EPS = 1e-9;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v) => clamp(v, 0, 1);

// Smoothstep 0..1.
const smooth = (u) => {
  u = clamp01(u);
  return u * u * (3 - 2 * u);
};

// Smooth bump: rises start->peakStart, holds to peakEnd, falls by end.
function pulse(ct, start, peakStart, peakEnd, end, peak = 1) {
  if (ct <= start || ct >= end) return 0;
  if (ct < peakStart) return peak * smooth((ct - start) / (peakStart - start));
  if (ct <= peakEnd) return peak;
  return peak * (1 - smooth((ct - peakEnd) / (end - peakEnd)));
}

// Breath amplitude per bay: bay 0 is the quiet dormant wheeze, bay 5 the full
// ribcage climax, bays 2..4 the working middle of the gallery. Bay 6 is handled
// separately and never reaches here.
function ampFor(bay) {
  if (bay === 0) return 0.28;
  if (bay === 1) return 0.65;
  if (bay === 5) return 1;
  return 0.92;
}

// Swell: smooth inhale to a strained hold, then a forceful exhale, scaled by amp.
// 0->0.95 rising, 0.95->1.25 held, 1.25->1.95 falling, 1.95->2.4 at rest.
function swellAt(ct, amp) {
  return amp * pulse(ct, 0, 0.95, 1.25, 1.95);
}

// Lever: the stoker team's pumping stroke, synced to the swell. Bay 0 has no
// stoker team, so its lever never moves.
function leverAt(ct, amp, bay) {
  if (bay === 0) return 0;
  return clamp(amp * Math.sin((2 * Math.PI * ct) / CYCLE), -1, 1);
}

// Exhaust: a linear ramp while the bay forcefully exhales, -1 (inactive)
// otherwise. The quiet dormant bay 0 never exhausts.
function exhaustAt(ct, bay) {
  if (bay === 0) return -1;
  if (ct < EXHAUST_START - EDGE_EPS || ct > EXHAUST_END + EDGE_EPS) return -1;
  return clamp01((ct - EXHAUST_START) / (EXHAUST_END - EXHAUST_START));
}

/**
 * Animation pose for one bellows bay (0..6) in the Long Gallery at room time `t`
 * (seconds). `bay` is clamped/normalized to an integer in 0..6 (non-finite -> 0).
 * Bays 0..5 repeat every 2.4s cycle with a per-bay phase offset: `swell` (0..1)
 * and `lever` (-1..1) follow that phase, `exhaust` is 0..1 while the bay exhales
 * or -1 when inactive, `ember` (0..1) glows on its own 3.6s period, and
 * `shudder` is always 0. Bay 6 (torn aftermath) runs a 4.8s double-cycle: a tiny
 * broken `swell` spasm and a `shudder` (0..1) spasm early in the cycle, dead rest
 * (and a faint ember, 0..0.25) for the remainder. Non-finite `t` is treated as 0.
 * With `reduced`, returns the settled still pose for that bay.
 */
export function bellowsMotion(t, bay = 0, reduced = false) {
  const safeBay = Number.isFinite(bay) ? clamp(Math.trunc(bay), 0, 6) : 0;
  if (reduced) {
    if (safeBay === 0) return { swell: 0.15, lever: 0, exhaust: -1, ember: 0.35, shudder: 0 };
    if (safeBay === 6) return { swell: 0, lever: 0, exhaust: -1, ember: 0.15, shudder: 0 };
    return { swell: 0.45, lever: 0.3, exhaust: -1, ember: 0.5, shudder: 0 };
  }
  const safeT = Number.isFinite(t) ? t : 0;
  if (safeBay === 6) {
    const ct6 = (((safeT % CYCLE6) + CYCLE6) % CYCLE6);
    return {
      swell: 0.18 * pulse(ct6, 0.4, 0.75, 0.9, 1.35),
      lever: 0,
      exhaust: -1,
      ember: 0.25 * (0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 4.2)),
      shudder: pulse(ct6, 0.5, 0.72, 0.85, 1.25),
    };
  }
  const amp = ampFor(safeBay);
  const phase = (safeBay * 0.37) % CYCLE;
  const ct = (((safeT + phase) % CYCLE) + CYCLE) % CYCLE;
  return {
    swell: swellAt(ct, amp),
    lever: leverAt(ct, amp, safeBay),
    exhaust: exhaustAt(ct, safeBay),
    ember: 0.5 + 0.5 * Math.sin((2 * Math.PI * (safeT + safeBay * 0.55)) / 3.6),
    shudder: 0,
  };
}
