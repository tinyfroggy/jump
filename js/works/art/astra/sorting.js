// Sorting Floor (A2) animation timing: pure belt, jaw, eyelid and eye curves.
// One 7s cycle: the belt runs, jams briefly at 2.5s, then catches up by 4s.

const CYCLE = 7; // seconds per cycle
const SPEED = 15; // belt speed, px/s
const CYCLE_DIST = SPEED * CYCLE; // px travelled per cycle

// Belt timeline within a cycle.
const T_DECEL = 2.25; // belt starts slowing for the jam
const T_STALL = 2.5; // belt stopped ...
const T_STALL_END = 3.0; // ... until here
const T_CRUISE = 3.25; // belt back up to catch-up speed here
const T_SETTLE = 3.75; // belt starts easing back to normal speed here
const T_SETTLED = 4.0; // back on schedule here
const CATCH_SPEED = 30; // belt speed while catching up, px/s

// Belt distance at the segment joins, from the segments before them. A speed
// ramping with smoothstep covers half its span's distance at the new speed.
const DIST_STALL = SPEED * T_DECEL + (SPEED * (T_STALL - T_DECEL)) / 2;
const DIST_CRUISE = DIST_STALL + (CATCH_SPEED * (T_CRUISE - T_STALL_END)) / 2;
const DIST_SETTLE = DIST_CRUISE + CATCH_SPEED * (T_SETTLE - T_CRUISE);

const EYE_X = 737;
const EYE_Y = 96;
const GAZE_RANGE = 240; // px from the eye for a full gaze deflection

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

// Belt distance within one cycle (0 at ct=0, CYCLE_DIST at ct=CYCLE). The speed
// never goes negative, so this is continuous and monotonically increasing.
function beltTravel(ct) {
  if (ct <= T_DECEL) return SPEED * ct;
  if (ct <= T_STALL) {
    const span = T_STALL - T_DECEL;
    const d = ct - T_DECEL;
    return SPEED * T_DECEL + SPEED * (d - span * smoothIntegral(d / span));
  }
  if (ct <= T_STALL_END) return DIST_STALL;
  if (ct <= T_CRUISE) {
    const span = T_CRUISE - T_STALL_END;
    return DIST_STALL + CATCH_SPEED * span * smoothIntegral((ct - T_STALL_END) / span);
  }
  if (ct <= T_SETTLE) return DIST_CRUISE + CATCH_SPEED * (ct - T_CRUISE);
  if (ct <= T_SETTLED) {
    const span = T_SETTLED - T_SETTLE;
    const d = ct - T_SETTLE;
    return DIST_SETTLE + SPEED * d + (CATCH_SPEED - SPEED) * (d - span * smoothIntegral(d / span));
  }
  return CYCLE_DIST - SPEED * (CYCLE - ct);
}

// Short damped recoil when the jam hits at 2.5s: a strong first swing, a
// smaller opposite swing, fading to exactly zero by 3.4s.
function joltAt(ct) {
  const d = ct - T_STALL;
  if (d < 0 || d > 0.9) return 0;
  const fade = 1 - smooth((d - 0.55) / 0.35);
  return -1.35 * Math.sin(d * 13) * Math.exp(-3.2 * d) * fade;
}

// Jaw squeeze: full bite through the jam, plus a subtle squeeze on each
// conveying stretch of the cycle.
function biteAt(ct) {
  const jam = pulse(ct, T_DECEL, 2.6, 2.85, 3.35);
  const before = pulse(ct, 0.35, 0.85, 1.05, 1.55, 0.24);
  const after = pulse(ct, 4.85, 5.35, 5.55, 6.05, 0.2);
  return clamp01(Math.max(jam, before, after));
}

// Brief eyelid closure once per cycle, well away from the jam.
function blinkAt(ct) {
  const u = (ct - 5.62) / 0.36;
  if (u <= 0 || u >= 1) return 0;
  const s = Math.sin(Math.PI * u);
  return s * s;
}

// True when the step (prevT, nextT] passes the jam instant (T_STALL in each
// CYCLE). Landing exactly on it counts; starting exactly on it does not, so a
// per-step caller fires once per cycle.
export function crossedSortingJam(prevT, nextT) {
  if (!Number.isFinite(prevT) || !Number.isFinite(nextT) || nextT <= prevT) return false;
  const jam = (Math.floor((prevT - T_STALL) / CYCLE) + 1) * CYCLE + T_STALL;
  return jam <= nextT;
}

/**
 * Animation pose for the Sorting Floor at room time `t` (seconds).
 * `travel` is unwrapped belt distance in px, growing ~15px/s across cycles.
 * `jolt` (-1..1), `bite` (0..1) and `blink` (0..1) repeat every 7s cycle.
 * `gazeX`/`gazeY` (-1..1) aim the eye at (737, 96) toward the player.
 * With `reduced`, returns the settled still pose: everything zero.
 */
export function sortingMotion(t, playerX, playerY, reduced = false) {
  if (reduced) return { travel: 0, jolt: 0, bite: 0, blink: 0, gazeX: 0, gazeY: 0 };
  const cycle = Math.floor(t / CYCLE);
  const ct = t - cycle * CYCLE;
  return {
    travel: cycle * CYCLE_DIST + beltTravel(ct),
    jolt: joltAt(ct),
    bite: biteAt(ct),
    blink: blinkAt(ct),
    gazeX: clamp((playerX - EYE_X) / GAZE_RANGE, -1, 1),
    gazeY: clamp((playerY - EYE_Y) / GAZE_RANGE, -1, 1),
  };
}
