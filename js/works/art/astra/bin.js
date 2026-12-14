// Sealed Bin (A8) animation timing: pure grip, thump, ember and ash curves.
// One 12s cycle: the colossal hand slowly strains into a clench at 4.8s, the
// strata thump as it peaks, and slag embers glow while ash falls.

const CYCLE = 12; // seconds per cycle

const ASH_START = 4.7, ASH_END = 7.3;

const clamp01 = (v) => Math.min(1, Math.max(0, v));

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

// Grip: the slow straining clench, peaking 4.8->6.2s, plus a subtle idle tremor
// on every stretch of the cycle.
function gripAt(ct) {
  const clench = pulse(ct, 3.6, 4.8, 6.2, 7.4);
  const tremor = 0.1 * (0.5 + 0.5 * Math.sin((ct * Math.PI * 2) / CYCLE));
  return clamp01(Math.max(clench, tremor));
}

// Thump: a brief heavy shudder as the clench peaks, zero outside its window.
function thumpAt(ct) {
  return pulse(ct, 4.5, 4.85, 4.85, 5.4);
}

// Ash fall: a linear ramp while ash drifts down, -1 (inactive) outside.
function ashAt(ct) {
  if (ct < ASH_START || ct > ASH_END) return -1;
  return clamp01((ct - ASH_START) / (ASH_END - ASH_START));
}

/**
 * Animation pose for the Sealed Bin at room time `t` (seconds).
 * `grip` (0..1) and `thump` (0..1) repeat every 12s cycle; `ash` is 0..1 while
 * ash falls, or -1 when it is not. `ember` (0..1) is the furnace slag flicker
 * with its own 3.2s period.
 * With `reduced`, returns the settled still pose: hand open, no thump,
 * ember glow at its midpoint, ash inactive.
 */
export function binMotion(t, reduced = false) {
  if (reduced) return { grip: 0, thump: 0, ember: 0.5, ash: -1 };
  const ct = t - Math.floor(t / CYCLE) * CYCLE;
  return {
    grip: gripAt(ct),
    thump: thumpAt(ct),
    ember: 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / 3.2),
    ash: ashAt(ct),
  };
}
