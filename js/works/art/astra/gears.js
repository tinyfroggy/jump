// Gear Teeth (B7) animation timing: pure tooth-mesh, escapement, clunk, sparks and grind curves.
// One 1.5s tooth cycle: each giant tooth engages with a heavy mechanical clunk
// while the smaller escapement gears tick 4x faster, every 0.375s.

const CYCLE = 1.5; // seconds per main tooth-mesh cycle
const SUB_CYCLE = 0.375; // seconds per escapement tick (CYCLE / 4)

const TOOTH_STEP = Math.PI / 13; // main gear advance per tooth cycle (26 teeth = 2*PI every 39s)
const SUB_STEP = Math.PI / 8; // escapement advance per tick (PI/2 per 1.5s)

const ADVANCE_END = 0.36; // main gear finishes its stepped advance here, then holds on the detent
const SUB_ADVANCE_END = 0.14; // escapement finishes its tick here, then holds locked

const SPARKS_START = 0.34, SPARKS_END = 0.94;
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

// Main gear angle within a cycle: advances smoothly during [0, 0.36], then
// holds locked on the tooth detent during [0.36, 1.5].
function stepFracAt(ct) {
  return smooth(ct / ADVANCE_END);
}

// Escapement angle within a sub-cycle: advances smoothly during [0, 0.14],
// then holds locked during [0.14, 0.375].
function subStepFracAt(subCt) {
  return smooth(subCt / SUB_ADVANCE_END);
}

// Clunk: a sharp tooth-engagement impact pulse, exact 0 outside (0.30, 0.68).
function clunkAt(ct) {
  return pulse(ct, 0.30, 0.38, 0.42, 0.68);
}

// Sparks: a linear ramp while enamel-grind sparks fly, -1 (inactive) outside.
function sparksAt(ct) {
  if (ct < SPARKS_START - EDGE_EPS || ct > SPARKS_END + EDGE_EPS) return -1;
  return clamp01((ct - SPARKS_START) / (SPARKS_END - SPARKS_START));
}

/**
 * Animation pose for the Gear Teeth at room time `t` (seconds).
 * `angle` is the unwrapped monotonic stepped-smooth main gear rotation in
 * radians, advancing exact +PI/13 per 1.5s tooth cycle (26 teeth = 2*PI
 * every 39s): it advances smoothly during [0, 0.36] of each cycle, then
 * holds locked on the tooth detent. `subAngle` is the unwrapped monotonic
 * smaller escapement rotation, ticking 4x faster and advancing exact
 * +PI/8 per 0.375s tick (PI/2 per 1.5s). `clunk` (0..1) is the sharp
 * tooth-engagement impact pulse; `sparks` is 0..1 while enamel sparks fly,
 * or -1 when inactive; `grind` (0..1) is the continuous furnace/enamel
 * shimmer on its own 2.2s period. Non-finite `t` is treated as 0.
 * With `reduced`, returns the settled still pose: gears parked, no clunk
 * or sparks, grind shimmer at its settled level.
 */
export function gearMotion(t, reduced = false) {
  if (reduced) return { angle: 0, subAngle: 0, clunk: 0, sparks: -1, grind: 0.35 };
  const safeT = Number.isFinite(t) ? t : 0;
  const n = Math.floor(safeT / CYCLE);
  const ct = ((safeT % CYCLE) + CYCLE) % CYCLE;
  const nSub = Math.floor(safeT / SUB_CYCLE);
  const subCt = ((safeT % SUB_CYCLE) + SUB_CYCLE) % SUB_CYCLE;
  return {
    angle: (n + stepFracAt(ct)) * TOOTH_STEP,
    subAngle: (nSub + subStepFracAt(subCt)) * SUB_STEP,
    clunk: clunkAt(ct),
    sparks: sparksAt(ct),
    grind: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 2.2),
  };
}
