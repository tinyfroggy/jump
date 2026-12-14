// Lift Shaft (A7) animation timing: pure cable creep, sway, furnace pulse and spark curves.
// One 10s cycle: the cable creeps steadily, brakes to a stop at 4.6s, then catches
// up smoothly and is back on schedule by 6.1s; the load sways from the brake-tick.

const CYCLE = 10; // seconds per cycle
const SPEED = 10; // cable creep, px/s
const CYCLE_DIST = SPEED * CYCLE; // px travelled per cycle

// Cable timeline within a cycle.
const T_DECEL = 4.3; // cable starts slowing for the brake-tick
const T_BRAKE = 4.6; // cable stopped ...
const T_RELEASE = 5.1; // ... until here
const T_CRUISE = 5.6; // cable back up to catch-up speed here
const T_SETTLE = 5.8; // cable starts easing back to normal speed here
const T_SETTLED = 6.1; // back on schedule here
const CATCH_SPEED = 25; // cable speed while catching up, px/s

// Cable distance at the segment joins, from the segments before them. A speed
// ramping with smoothstep covers half its span's distance at the new speed.
const DIST_BRAKE = SPEED * T_DECEL + (SPEED * (T_BRAKE - T_DECEL)) / 2;
const DIST_CRUISE = DIST_BRAKE + (CATCH_SPEED * (T_CRUISE - T_RELEASE)) / 2;
const DIST_SETTLE = DIST_CRUISE + CATCH_SPEED * (T_SETTLE - T_CRUISE);

const SWAY_START = 4.6, SWAY_END = 7.2; // brake-tick sway, faded to zero by SWAY_END
const SPARK_START = 4.65, SPARK_END = 6.25;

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

// Cable distance within one cycle (0 at ct=0, CYCLE_DIST at ct=CYCLE). The speed
// never goes negative, so this is continuous and monotonically increasing, and
// matches speed at every join (C1-continuous).
function cableTravel(ct) {
  if (ct <= T_DECEL) return SPEED * ct;
  if (ct <= T_BRAKE) {
    const span = T_BRAKE - T_DECEL;
    const d = ct - T_DECEL;
    return SPEED * T_DECEL + SPEED * (d - span * smoothIntegral(d / span));
  }
  if (ct <= T_RELEASE) return DIST_BRAKE;
  if (ct <= T_CRUISE) {
    const span = T_CRUISE - T_RELEASE;
    return DIST_BRAKE + CATCH_SPEED * span * smoothIntegral((ct - T_RELEASE) / span);
  }
  if (ct <= T_SETTLE) return DIST_CRUISE + CATCH_SPEED * (ct - T_CRUISE);
  if (ct <= T_SETTLED) {
    const span = T_SETTLED - T_SETTLE;
    const d = ct - T_SETTLE;
    return DIST_SETTLE + SPEED * d + (CATCH_SPEED - SPEED) * (d - span * smoothIntegral(d / span));
  }
  return CYCLE_DIST - SPEED * (CYCLE - ct);
}

// Load sway: a tiny continuous wind sway all cycle long, plus a damped pendulum
// swing kicked by the brake-tick at 4.6s that fades cleanly to zero by 7.2s.
function swayAt(ct) {
  const wind = 0.15 * Math.sin((ct * Math.PI * 2) / CYCLE);
  const d = ct - SWAY_START;
  if (d <= 0 || ct >= SWAY_END) return wind;
  const fade = 1 - smooth((d - 2.2) / 0.4);
  const damped = -0.9 * Math.sin(d * 5) * Math.exp(-1.1 * d) * fade;
  return clamp(wind + damped, -1, 1);
}

// Brake-tick sparks: a linear ramp while the brake sparks, -1 (inactive) outside.
function sparkAt(ct) {
  if (ct < SPARK_START || ct > SPARK_END) return -1;
  return clamp01((ct - SPARK_START) / (SPARK_END - SPARK_START));
}

/**
 * Animation pose for the Lift Shaft at room time `t` (seconds).
 * `cable` is unwrapped cable travel in px, growing ~10px/s across cycles.
 * `sway` (-1..1) and `spark` (0..1, or -1 when inactive) repeat every 10s cycle;
 * `pulse` (0..1) is the warm furnace glow with its own 4.8s period.
 * With `reduced`, returns the settled still pose: cable parked, sway still,
 * furnace glow at its midpoint, sparks inactive.
 */
export function liftMotion(t, reduced = false) {
  if (reduced) return { cable: 0, sway: 0, pulse: 0.5, spark: -1 };
  const cycle = Math.floor(t / CYCLE);
  const ct = t - cycle * CYCLE;
  return {
    cable: cycle * CYCLE_DIST + cableTravel(ct),
    sway: swayAt(ct),
    pulse: 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / 4.8),
    spark: sparkAt(ct),
  };
}
