// Repair Bay (B3) animation timing: pure weld, heave, sway, sparks and lamp curves.
// One 7.2s cycle: the patient breathes laboriously on the gantry while twin
// weld arcs sputter, dimming the bay lamp.

const CYCLE = 7.2; // seconds per cycle

const SPARKS_START = 2.25, SPARKS_END = 4.45;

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

// Weld: two smooth arc-sputter bursts, exact zero outside [2.2, 3.6].
function weldAt(ct) {
  return clamp01(Math.max(
    pulse(ct, 2.2, 2.42, 2.58, 2.82),
    0.92 * pulse(ct, 2.88, 3.08, 3.24, 3.6),
  ));
}

// Heave: the labored breath of the patient, twitching up with the weld arc.
function heaveAt(ct, weld) {
  const breath = pulse(ct, 0, 2.6, 3.4, 6.0);
  return clamp01(breath * 0.85 + weld * 0.25);
}

// Sway: the slow cycle sine plus a subtle second harmonic, clamped to -1..1.
function swayAt(ct) {
  const theta = (ct * Math.PI * 2) / CYCLE;
  return clamp(Math.sin(theta) + 0.14 * Math.sin(2 * theta), -1, 1);
}

// Weld sparks: a linear ramp while sparks fly, -1 (inactive) outside.
function sparksAt(ct) {
  if (ct < SPARKS_START || ct > SPARKS_END) return -1;
  return clamp01((ct - SPARKS_START) / (SPARKS_END - SPARKS_START));
}

// Lamp dip at the weld: a slight dim while the arcs burn, full after.
function lampAt(ct) {
  return 1 - 0.22 * pulse(ct, 2.15, 2.35, 3.45, 3.85);
}

/**
 * Animation pose for the Repair Bay at room time `t` (seconds).
 * `weld` (0..1), `heave` (0..1), `sway` (-1..1) and `lamp` (0.78..1) repeat
 * every 7.2s cycle; `sparks` is 0..1 while weld sparks fly, or -1 when inactive.
 * With `reduced`, returns the settled still pose: arcs off, breath resting,
 * sway still, lamp full.
 */
export function repairMotion(t, reduced = false) {
  if (reduced) return { weld: 0, heave: 0.3, sway: 0, sparks: -1, lamp: 1 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / CYCLE);
  const ct = safeT - cycle * CYCLE;
  const weld = weldAt(ct);
  return {
    weld,
    heave: heaveAt(ct, weld),
    sway: swayAt(ct),
    sparks: sparksAt(ct),
    lamp: lampAt(ct),
  };
}
