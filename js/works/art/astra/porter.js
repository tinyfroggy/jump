// Vertebral Lift (B4) animation timing: pure strain, cascade, cable, grip and ember curves.
// One 6.4s cycle: the porter braces into a deep load breath while the cable
// creeps, catches up, and a vertebral click travels down on the exhale.

const CYCLE = 6.4; // seconds per cycle
const SPEED = 7.5; // cable cruise, px/s
const CYCLE_DIST = SPEED * CYCLE; // px travelled per cycle (48)

// Cable timeline within a cycle.
const T_DECEL = 1.8; // cable starts slowing for the held strain
const T_CREEP = 2.2; // cable down to creep speed ...
const T_ACCEL = 3.0; // ... until here, then it accelerates
const T_CATCH = 3.4; // cable back up to catch-up speed here
const T_SETTLE = 4.2; // cable starts easing back to cruise here
const T_SETTLED = 4.6; // back on schedule here
const CREEP_SPEED = 2; // cable speed while strained, px/s
// Catch-up speed solved so the distance over [1.8, 4.6] equals the cruise
// distance 2.8 * 7.5 = 21px: 1.9 + 1.6 + 0.2*(2+v) + 0.8*v + 0.2*(v+7.5)
// = 5.4 + 1.2*v, so v = 13 px/s exactly.
const CATCH_SPEED = 13; // cable speed while catching up, px/s

const CASCADE_START = 3.05, CASCADE_END = 5.45;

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

// Cable distance at the segment joins, from the segments before them. A speed
// ramping with smoothstep covers half its span's distance at the new speed.
const DIST_CREEP_START = SPEED * T_DECEL + ((SPEED + CREEP_SPEED) / 2) * (T_CREEP - T_DECEL);
const DIST_ACCEL_START = DIST_CREEP_START + CREEP_SPEED * (T_ACCEL - T_CREEP);
const DIST_CATCH_START = DIST_ACCEL_START + ((CREEP_SPEED + CATCH_SPEED) / 2) * (T_CATCH - T_ACCEL);
const DIST_SETTLE_START = DIST_CATCH_START + CATCH_SPEED * (T_SETTLE - T_CATCH);

// Cable distance within one cycle (0 at ct=0, CYCLE_DIST at ct=CYCLE). The speed
// never goes negative, so this is continuous and monotonically increasing, and
// matches speed at every join (C1-continuous).
function cableTravel(ct) {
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

// Strain: the deep braced load breath, peaking through the held creep.
function strainAt(ct) {
  return pulse(ct, 0, 2.2, 3.0, 5.0);
}

// Cascade: a linear ramp while the click wave travels, -1 (inactive) outside.
function cascadeAt(ct) {
  if (ct < CASCADE_START || ct > CASCADE_END) return -1;
  return clamp01((ct - CASCADE_START) / (CASCADE_END - CASCADE_START));
}

// Grip: full strain through the brace, plus a subtle idle tremor always on.
function gripAt(ct, strain) {
  const tremor = 0.12 * (0.5 + 0.5 * Math.sin((ct * Math.PI * 2) / 1.6));
  return clamp01(Math.max(strain, tremor));
}

/**
 * Animation pose for the Vertebral Lift at room time `t` (seconds).
 * `cable` is unwrapped cable travel in px, growing ~7.5px/s across cycles.
 * `strain` (0..1), `grip` (0..1) and `cascade` (0..1, or -1 when inactive)
 * repeat every 6.4s cycle; `ember` (0..1) is the ember glow with its own 4s period.
 * With `reduced`, returns the settled still pose: cable parked, cascade
 * inactive, strain and grip partly set, ember glow at its midpoint.
 */
export function porterMotion(t, reduced = false) {
  if (reduced) return { strain: 0.4, cascade: -1, cable: 0, grip: 0.4, ember: 0.5 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / CYCLE);
  const ct = safeT - cycle * CYCLE;
  const strain = strainAt(ct);
  return {
    strain,
    cascade: cascadeAt(ct),
    cable: cycle * CYCLE_DIST + cableTravel(ct),
    grip: gripAt(ct, strain),
    ember: 0.5 + 0.5 * Math.sin((safeT * Math.PI * 2) / 4.0),
  };
}
