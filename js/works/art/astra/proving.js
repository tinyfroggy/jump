// Proving Lane (A5) animation timing: pure rail, jolt, flinch, dust and lamp curves.
// One 9s cycle: the rail runs, catches and stalls briefly at 3.4s, then catches up by 5.4s.

const CYCLE = 9; // seconds per cycle
const SPEED = 14; // rail speed, px/s
const CYCLE_DIST = SPEED * CYCLE; // px travelled per cycle

// Rail timeline within a cycle.
const T_DECEL = 3.0; // rail starts slowing for the catch
const T_CATCH = 3.4; // rail stopped ...
const T_RELEASE = 4.0; // ... until here
const T_CRUISE = 4.4; // rail back up to catch-up speed here
const T_SETTLE = 5.0; // rail starts easing back to normal speed here
const T_SETTLED = 5.4; // back on schedule here
const CATCH_SPEED = 28; // rail speed while catching up, px/s

// Rail distance at the segment joins, from the segments before them. A speed
// ramping with smoothstep covers half its span's distance at the new speed.
const DIST_CATCH = SPEED * T_DECEL + (SPEED * (T_CATCH - T_DECEL)) / 2;
const DIST_CRUISE = DIST_CATCH + (CATCH_SPEED * (T_CRUISE - T_RELEASE)) / 2;
const DIST_SETTLE = DIST_CRUISE + CATCH_SPEED * (T_SETTLE - T_CRUISE);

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

// Rail distance within one cycle (0 at ct=0, CYCLE_DIST at ct=CYCLE). The speed
// never goes negative, so this is continuous and monotonically increasing.
function railTravel(ct) {
  if (ct <= T_DECEL) return SPEED * ct;
  if (ct <= T_CATCH) {
    const span = T_CATCH - T_DECEL;
    const d = ct - T_DECEL;
    return SPEED * T_DECEL + SPEED * (d - span * smoothIntegral(d / span));
  }
  if (ct <= T_RELEASE) return DIST_CATCH;
  if (ct <= T_CRUISE) {
    const span = T_CRUISE - T_RELEASE;
    return DIST_CATCH + CATCH_SPEED * span * smoothIntegral((ct - T_RELEASE) / span);
  }
  if (ct <= T_SETTLE) return DIST_CRUISE + CATCH_SPEED * (ct - T_CRUISE);
  if (ct <= T_SETTLED) {
    const span = T_SETTLED - T_SETTLE;
    const d = ct - T_SETTLE;
    return DIST_SETTLE + SPEED * d + (CATCH_SPEED - SPEED) * (d - span * smoothIntegral(d / span));
  }
  return CYCLE_DIST - SPEED * (CYCLE - ct);
}

// Short damped recoil when the catch hits at 3.4s: a strong first swing, a
// smaller opposite swing, fading to exactly zero by 4.7s.
function joltAt(ct) {
  const d = ct - T_CATCH;
  if (d < 0 || d > 1.3) return 0;
  const fade = 1 - smooth((d - 0.9) / 0.4);
  return clamp(-1.35 * Math.sin(d * 13) * Math.exp(-3.2 * d) * fade, -1, 1);
}

// Catch flinch: full squeeze through the stall and release, plus a subtle
// tremor on every stretch of the cycle.
function flinchAt(ct) {
  const caught = pulse(ct, 3.35, 3.65, 3.95, 4.75);
  const tremor = 0.12 * (0.5 + 0.5 * Math.sin((ct * Math.PI * 2) / CYCLE));
  return clamp01(Math.max(caught, tremor));
}

// Catch-up dust: a linear ramp while the rail speeds back up, -1 (inactive)
// outside the window.
function dustAt(ct) {
  if (ct < 3.45 || ct > 5.15) return -1;
  return clamp01((ct - 3.45) / (5.15 - 3.45));
}

// Lamp dip at the catch: a slight dim while the rail is caught, full after.
function lampAt(ct) {
  return 1 - 0.14 * pulse(ct, 3.35, 3.45, 3.55, 3.85);
}

// True when the step (prevT, nextT] passes the catch instant (T_CATCH in each
// CYCLE). Landing exactly on it counts; starting exactly on it does not, so a
// per-step caller fires once per cycle.
export function crossedProvingCatch(prevT, nextT) {
  if (!Number.isFinite(prevT) || !Number.isFinite(nextT) || nextT <= prevT) return false;
  const provingCatch = (Math.floor((prevT - T_CATCH) / CYCLE) + 1) * CYCLE + T_CATCH;
  return provingCatch <= nextT;
}

/**
 * Animation pose for the Proving Lane at room time `t` (seconds).
 * `travel` is unwrapped rail distance in px, growing ~14px/s across cycles.
 * `jolt` (-1..1), `flinch` (0..1) and `lamp` (0.85..1) repeat every 9s cycle.
 * `dust` is 0..1 while catch-up dust is active, or -1 when it is not.
 * With `reduced`, returns the settled still pose: still, dust inactive, lamp full.
 */
export function provingMotion(t, reduced = false) {
  if (reduced) return { travel: 0, jolt: 0, flinch: 0, dust: -1, lamp: 1 };
  const cycle = Math.floor(t / CYCLE);
  const ct = t - cycle * CYCLE;
  return {
    travel: cycle * CYCLE_DIST + railTravel(ct),
    jolt: joltAt(ct),
    flinch: flinchAt(ct),
    dust: dustAt(ct),
    lamp: lampAt(ct),
  };
}
