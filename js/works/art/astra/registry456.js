// District C registry (C4/C5/C6) animation timing: pure suture-rail travel,
// hanging-file sway and rail-wheel click curves; great-page lift, straining
// finger, stack rustle and parchment dust curves; and deep-swallow, uvula,
// throat-breath and ichor drip curves. C4 Hanging Rail runs on an 8.0s cycle,
// C5 Ledger Stacks on 7.0s and C6 Conduit Throat on 11.0s; channels on
// shorter periods run on their own sine.

const RAIL_CYCLE = 8.0; // seconds per C4 hanging rail cycle
const CHAIN_CRUISE_SPEED = 15; // rail cruise, px/s
const CHAIN_SNAG_SPEED = 7; // rail speed during the slow snag, px/s
const CHAIN_CATCH_SPEED = 21; // rail catch-up speed, px/s
const CHAIN_CYCLE_DIST = 120; // px travelled per 8.0s cycle (15px/s average)

// Chain timeline within a cycle. A speed ramping with smoothstep covers
// half its span's distance at the new speed, so the segments are:
// [0.0, 2.0] cruise 15 (30), [2.0, 2.5] decel 15->7 (5.5), [2.5, 3.5] snag 7
// (7), [3.5, 4.0] accel 7->21 (7), [4.0, 5.5] catch-up 21 (31.5),
// [5.5, 6.0] decel 21->15 (9), [6.0, 8.0] cruise 15 (30) = 120 exactly,
// with the speed back at 15px/s where the cycle wraps.
const CHAIN_T_DECEL_START = 2.0; // rail starts slowing into the snag here
const CHAIN_T_SNAG_START = 2.5; // rail down to snag speed here
const CHAIN_T_ACCEL_START = 3.5; // ... until here, then it accelerates
const CHAIN_T_CATCH_START = 4.0; // rail back up to catch-up speed here
const CHAIN_T_SETTLE_START = 5.5; // rail starts easing back to cruise here
const CHAIN_T_CRUISE_START = 6.0; // back on cruise here

// Chain distance at the segment joins, from the segments before them.
const CHAIN_DIST_SNAG_START = CHAIN_CRUISE_SPEED * CHAIN_T_DECEL_START
  + ((CHAIN_CRUISE_SPEED + CHAIN_SNAG_SPEED) / 2) * (CHAIN_T_SNAG_START - CHAIN_T_DECEL_START);
const CHAIN_DIST_ACCEL_START = CHAIN_DIST_SNAG_START
  + CHAIN_SNAG_SPEED * (CHAIN_T_ACCEL_START - CHAIN_T_SNAG_START);
const CHAIN_DIST_CATCH_START = CHAIN_DIST_ACCEL_START
  + ((CHAIN_SNAG_SPEED + CHAIN_CATCH_SPEED) / 2) * (CHAIN_T_CATCH_START - CHAIN_T_ACCEL_START);
const CHAIN_DIST_SETTLE_START = CHAIN_DIST_CATCH_START
  + CHAIN_CATCH_SPEED * (CHAIN_T_SETTLE_START - CHAIN_T_CATCH_START);
const CHAIN_DIST_CRUISE_START = CHAIN_DIST_SETTLE_START
  + ((CHAIN_CATCH_SPEED + CHAIN_CRUISE_SPEED) / 2) * (CHAIN_T_CRUISE_START - CHAIN_T_SETTLE_START);

const LEDGER_CYCLE = 7.0; // seconds per C5 ledger stacks cycle
const THROAT_CYCLE = 11.0; // seconds per C6 conduit throat cycle

const DUST_START = 4.0, DUST_END = 6.2;
// A nanosecond of slack at the ramp edges, so a mathematically exact edge
// time in a later cycle (where float wrapping leaves ct a hair past the
// edge) still lands on the ramp instead of flipping to inactive.
const EDGE_EPS = 1e-9;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v) => clamp(v, 0, 1);

// Smoothstep 0..1, and its integral (0.5 at u=1): distance a ramping speed covers.
const smooth = (u) => {
  u = clamp01(u);
  return u * u * (3 - 2 * u);
};
const smoothIntegral = (u) => {
  u = clamp01(u);
  return u * u * u - (u * u * u * u) / 2;
};

// Smooth bump: rises start->peakStart, holds to peakEnd, falls by end.
function pulse(ct, start, peakStart, peakEnd, end, peak = 1) {
  if (ct <= start || ct >= end) return 0;
  if (ct < peakStart) return peak * smooth((ct - start) / (peakStart - start));
  if (ct <= peakEnd) return peak;
  return peak * (1 - smooth((ct - peakEnd) / (end - peakEnd)));
}

// Chain distance within one cycle (0 at ct=0, 120 at ct=8). The speed
// never goes negative, so this is continuous and monotonically increasing,
// and matches speed at every join (C1-continuous).
function chainTravelAt(ct) {
  if (ct <= CHAIN_T_DECEL_START) return CHAIN_CRUISE_SPEED * ct;
  if (ct <= CHAIN_T_SNAG_START) {
    const span = CHAIN_T_SNAG_START - CHAIN_T_DECEL_START;
    const d = ct - CHAIN_T_DECEL_START;
    return CHAIN_CRUISE_SPEED * CHAIN_T_DECEL_START + CHAIN_CRUISE_SPEED * d
      + (CHAIN_SNAG_SPEED - CHAIN_CRUISE_SPEED) * span * smoothIntegral(d / span);
  }
  if (ct <= CHAIN_T_ACCEL_START) return CHAIN_DIST_SNAG_START + CHAIN_SNAG_SPEED * (ct - CHAIN_T_SNAG_START);
  if (ct <= CHAIN_T_CATCH_START) {
    const span = CHAIN_T_CATCH_START - CHAIN_T_ACCEL_START;
    const d = ct - CHAIN_T_ACCEL_START;
    return CHAIN_DIST_ACCEL_START + CHAIN_SNAG_SPEED * d
      + (CHAIN_CATCH_SPEED - CHAIN_SNAG_SPEED) * span * smoothIntegral(d / span);
  }
  if (ct <= CHAIN_T_SETTLE_START) return CHAIN_DIST_CATCH_START + CHAIN_CATCH_SPEED * (ct - CHAIN_T_CATCH_START);
  if (ct <= CHAIN_T_CRUISE_START) {
    const span = CHAIN_T_CRUISE_START - CHAIN_T_SETTLE_START;
    const d = ct - CHAIN_T_SETTLE_START;
    return CHAIN_DIST_SETTLE_START + CHAIN_CATCH_SPEED * d
      + (CHAIN_CRUISE_SPEED - CHAIN_CATCH_SPEED) * span * smoothIntegral(d / span);
  }
  return CHAIN_DIST_CRUISE_START + CHAIN_CRUISE_SPEED * (ct - CHAIN_T_CRUISE_START);
}

// Dust: a linear ramp while parchment dust shakes off as the heavy page
// falls back, -1 (inactive) outside [4.0, 6.2].
function dustAt(ct) {
  if (ct < DUST_START - EDGE_EPS || ct > DUST_END + EDGE_EPS) return -1;
  return clamp01((ct - DUST_START) / (DUST_END - DUST_START));
}

/**
 * Animation pose for the Hanging Rail (C4) at room time `t` (seconds), on
 * an 8.0s cycle. `chain` is the unwrapped monotonic suture-rail travel in
 * px, advancing exact +120px per 8.0s cycle: cruise 15px/s to 2.0,
 * smoothstep deceleration to the 7px/s snag over [2.0, 2.5], snag to 3.5,
 * smoothstep acceleration to the 21px/s catch-up over [3.5, 4.0], catch-up
 * to 5.5, smoothstep deceleration back to cruise over [5.5, 6.0], then
 * cruise. `swayA` (-1..1) is the hanging-file creak on its own 4.6s
 * period; `swayB` (-1..1) is the second overlapping file sway on its own
 * 6.2s period, phase-shifted by 1.3s; `click` (0..1) is the rail-wheel
 * joint click pulse on (2.35, 2.95), exact 0 outside. Non-finite `t` is
 * treated as 0.
 * With `reduced`, returns the settled still pose: rail parked, files
 * still, no click.
 */
export function railMotion(t, reduced = false) {
  if (reduced) return { chain: 0, swayA: 0, swayB: 0, click: 0 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / RAIL_CYCLE);
  const ct = safeT - cycle * RAIL_CYCLE;
  return {
    chain: cycle * CHAIN_CYCLE_DIST + chainTravelAt(ct),
    swayA: Math.sin((2 * Math.PI * safeT) / 4.6),
    swayB: Math.sin((2 * Math.PI * (safeT + 1.3)) / 6.2),
    click: pulse(ct, 2.35, 2.5, 2.6, 2.95),
  };
}

/**
 * Animation pose for the Ledger Stacks (C5) at room time `t` (seconds), on
 * a 7.0s cycle: every ~7s the great page lifts a little and falls back.
 * `page` (0..1) is the slow heavy page lift and wet fallback pulse on
 * (1.8, 5.6), peaking at 1.0 over [3.3, 4.1]; `finger` (-1..1) is the
 * straining lifted index finger trying to turn the page, synced to the
 * cycle and boosted while the page is lifted; `rustle` (0..1) is the
 * distant stacks rustling on its own 3.6s period; `dust` is 0..1 while
 * parchment dust shakes off as the page falls back, or -1 when inactive.
 * Non-finite `t` is treated as 0.
 * With `reduced`, returns the settled still pose: page resting nearly
 * flat, finger still, no rustle or dust.
 */
export function ledgerMotion(t, reduced = false) {
  if (reduced) return { page: 0.2, finger: 0, rustle: 0, dust: -1 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / LEDGER_CYCLE);
  const ct = safeT - cycle * LEDGER_CYCLE;
  const page = pulse(ct, 1.8, 3.3, 4.1, 5.6);
  return {
    page,
    finger: clamp(Math.sin((2 * Math.PI * ct) / 7.0) * 0.65 + 0.35 * page, -1, 1),
    rustle: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 3.6),
    dust: dustAt(ct),
  };
}

/**
 * Animation pose for the Conduit Throat (C6) at room time `t` (seconds), on
 * an 11.0s cycle: a deep swallow every ~11s. `swallow` (0..1) is the deep
 * peristaltic swallow contraction wave on (4.2, 7.6), exact 0 outside;
 * `uvula` (-1..1) is the wet quivering uvula sway, strictly periodic over
 * the 11.0s cycle (3x and 10x cycle harmonics) and quivering harder while
 * the throat swallows; `breath` (0..1) is the slow organic throat wall
 * expansion on its own 4.4s period; `drip` is the unwrapped monotonic
 * saliva/ichor drip travel in px, `t * 36` (+396px per cycle). Non-finite
 * `t` is treated as 0.
 * With `reduced`, returns the settled still pose: no swallow, uvula
 * still, throat wall at its settled width, drip parked.
 */
export function throatMotion(t, reduced = false) {
  if (reduced) return { swallow: 0, uvula: 0, breath: 0.35, drip: 0 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / THROAT_CYCLE);
  const ct = safeT - cycle * THROAT_CYCLE;
  const swallow = pulse(ct, 4.2, 5.1, 5.9, 7.6);
  return {
    swallow,
    uvula: clamp(
      Math.sin((6 * Math.PI * ct) / 11) * 0.65
        + 0.35 * Math.sin((20 * Math.PI * ct) / 11) * swallow,
      -1, 1,
    ),
    breath: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 4.4),
    drip: safeT * 36,
  };
}
