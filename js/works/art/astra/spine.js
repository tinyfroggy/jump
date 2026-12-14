// Overlook Spine (B1) animation timing: pure flex, knock, hoist, furnace and spark curves.
// One 5s cycle: the spine inhales, holds strained while the hoist creeps, catches
// up, then the stop-pin knocks as the load settles back to cruise.

const CYCLE = 5; // seconds per cycle
const SPEED = 12.8; // hoist cruise, px/s
const CYCLE_DIST = SPEED * CYCLE; // px travelled per cycle (64)

// Hoist timeline within a cycle.
const T_DECEL = 1.1; // hoist starts slowing for the strained hold
const T_CREEP = 1.4; // hoist down to creep speed ...
const T_ACCEL = 2.1; // ... until here, then it accelerates
const T_CATCH = 2.5; // hoist back up to catch-up speed here
const T_SETTLE = 3.1; // hoist starts easing back to cruise here
const T_SETTLED = 3.5; // back on schedule here
const CREEP_SPEED = 4; // hoist speed while strained, px/s
// Catch-up speed solved so the distance over [1.1, 3.5] equals the cruise
// distance 2.4 * 12.8 = 30.72px: 2.52 + 2.8 + 0.2*(4+v) + 0.6*v + 0.2*(v+12.8)
// = 8.68 + v, so v = 22.04 px/s exactly.
const CATCH_SPEED = 22.04; // hoist speed while catching up, px/s

const SPARK_START = 3.65, SPARK_END = 4.85;

// Hoist distance at the segment joins, from the segments before them. A speed
// ramping with smoothstep covers half its span's distance at the new speed.
const DIST_CREEP_START = SPEED * T_DECEL + ((SPEED + CREEP_SPEED) / 2) * (T_CREEP - T_DECEL);
const DIST_ACCEL_START = DIST_CREEP_START + CREEP_SPEED * (T_ACCEL - T_CREEP);
const DIST_CATCH_START = DIST_ACCEL_START + ((CREEP_SPEED + CATCH_SPEED) / 2) * (T_CATCH - T_ACCEL);
const DIST_SETTLE_START = DIST_CATCH_START + CATCH_SPEED * (T_SETTLE - T_CATCH);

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

// Hoist distance within one cycle (0 at ct=0, CYCLE_DIST at ct=CYCLE). The speed
// never goes negative, so this is continuous and monotonically increasing, and
// matches speed at every join (C1-continuous).
function hoistTravel(ct) {
  if (ct <= T_DECEL) return SPEED * ct;
  if (ct <= T_CREEP) {
    const span = T_CREEP - T_DECEL;
    const d = ct - T_DECEL;
    return SPEED * T_DECEL + SPEED * d + (CREEP_SPEED - SPEED) * span * smoothIntegral(d / span);
  }
  if (ct <= T_ACCEL) return DIST_CREEP_START + CREEP_SPEED * (ct - T_CREEP);
  if (ct <= T_CATCH) {
    const span = T_CATCH - T_ACCEL;
    const d = ct - T_ACCEL;
    return DIST_ACCEL_START + CREEP_SPEED * d + (CATCH_SPEED - CREEP_SPEED) * span * smoothIntegral(d / span);
  }
  if (ct <= T_SETTLE) return DIST_CATCH_START + CATCH_SPEED * (ct - T_CATCH);
  if (ct <= T_SETTLED) {
    const span = T_SETTLED - T_SETTLE;
    const d = ct - T_SETTLE;
    return DIST_SETTLE_START + CATCH_SPEED * d + (SPEED - CATCH_SPEED) * span * smoothIntegral(d / span);
  }
  return CYCLE_DIST - SPEED * (CYCLE - ct);
}

// Flex: the structural inhale-hold-exhale pulse, plus a low idle tremor on
// every stretch of the cycle.
function flexAt(ct) {
  const pulseFlex = pulse(ct, 0, 1.4, 2.1, 3.6);
  const tremor = 0.06 * (0.5 + 0.5 * Math.sin((ct * Math.PI * 2) / 1.25));
  return clamp01(Math.max(pulseFlex, tremor));
}

// Knock: a sharp iron stop-pin pulse peaking at 3.72s, zero outside its window.
function knockAt(ct) {
  return pulse(ct, 3.55, 3.72, 3.72, 4.3);
}

// Furnace sparks: a linear ramp while sparks fly, -1 (inactive) outside.
function sparkAt(ct) {
  if (ct < SPARK_START || ct > SPARK_END) return -1;
  return clamp01((ct - SPARK_START) / (SPARK_END - SPARK_START));
}

/**
 * Animation pose for the Overlook Spine at room time `t` (seconds).
 * `hoist` is unwrapped hoist distance in px, growing ~12.8px/s across cycles.
 * `flex` (0..1) and `knock` (0..1) repeat every 5s cycle; `spark` is 0..1
 * while sparks fly, or -1 when inactive. `furnace` (0..1) is the furnace glow
 * with its own 3.2s period.
 * With `reduced`, returns the settled still pose: hoist parked, knock still,
 * flex partly set, furnace glow at its midpoint, sparks inactive.
 */
export function spineMotion(t, reduced = false) {
  if (reduced) return { flex: 0.35, knock: 0, hoist: 0, furnace: 0.5, spark: -1 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / CYCLE);
  const ct = safeT - cycle * CYCLE;
  return {
    flex: flexAt(ct),
    knock: knockAt(ct),
    hoist: cycle * CYCLE_DIST + hoistTravel(ct),
    furnace: 0.5 + 0.5 * Math.sin((safeT * Math.PI * 2) / 3.2),
    spark: sparkAt(ct),
  };
}
