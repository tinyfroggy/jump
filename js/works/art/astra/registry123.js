// District C registry (C1/C2/C3) animation timing: pure rail-window glide,
// technician's-post hum/resonance and hook-cradle sway/ring curves.
// C1 Rail Window runs on a 10.0s cycle, C2 Technician's Post on 6.0s and
// C3 Hook Cradle on 8.0s; channels on shorter periods run on their own sine.

const WINDOW_CYCLE = 10.0; // seconds per C1 rail window cycle
const GLIDE_CRUISE_SPEED = 16; // rail cruise, px/s
const GLIDE_SLOW_SPEED = 8; // rail speed during the slow pass, px/s
const GLIDE_CATCH_SPEED = 24; // rail catch-up speed, px/s
const GLIDE_CYCLE_DIST = 160; // px travelled per 10.0s cycle (16px/s average)

// Glide timeline within a cycle. A speed ramping with smoothstep covers
// half its span's distance at the new speed, so the segments are:
// [0.0, 3.0] cruise 16 (48), [3.0, 3.5] decel 16->8 (6), [3.5, 5.5] slow 8
// (16), [5.5, 6.0] accel 8->24 (8), [6.0, 8.0] catch-up 24 (48),
// [8.0, 8.5] decel 24->16 (10), [8.5, 10.0] cruise 16 (24) = 160 exactly,
// with the speed back at 16px/s where the cycle wraps.
const GLIDE_T_DECEL_START = 3.0; // rail starts slowing for the slow pass
const GLIDE_T_SLOW_START = 3.5; // rail down to slow-pass speed here
const GLIDE_T_ACCEL_START = 5.5; // ... until here, then it accelerates
const GLIDE_T_CATCH_START = 6.0; // rail back up to catch-up speed here
const GLIDE_T_SETTLE_START = 8.0; // rail starts easing back to cruise here
const GLIDE_T_CRUISE_START = 8.5; // back on cruise here

// Glide distance at the segment joins, from the segments before them.
const GLIDE_DIST_SLOW_START = GLIDE_CRUISE_SPEED * GLIDE_T_DECEL_START
  + ((GLIDE_CRUISE_SPEED + GLIDE_SLOW_SPEED) / 2) * (GLIDE_T_SLOW_START - GLIDE_T_DECEL_START);
const GLIDE_DIST_ACCEL_START = GLIDE_DIST_SLOW_START
  + GLIDE_SLOW_SPEED * (GLIDE_T_ACCEL_START - GLIDE_T_SLOW_START);
const GLIDE_DIST_CATCH_START = GLIDE_DIST_ACCEL_START
  + ((GLIDE_SLOW_SPEED + GLIDE_CATCH_SPEED) / 2) * (GLIDE_T_CATCH_START - GLIDE_T_ACCEL_START);
const GLIDE_DIST_SETTLE_START = GLIDE_DIST_CATCH_START
  + GLIDE_CATCH_SPEED * (GLIDE_T_SETTLE_START - GLIDE_T_CATCH_START);
const GLIDE_DIST_CRUISE_START = GLIDE_DIST_SETTLE_START
  + ((GLIDE_CATCH_SPEED + GLIDE_CRUISE_SPEED) / 2) * (GLIDE_T_CRUISE_START - GLIDE_T_SETTLE_START);

const POST_CYCLE = 6.0; // seconds per C2 technician's post cycle
const HOOK_CYCLE = 8.0; // seconds per C3 hook cradle cycle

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

// Glide distance within one cycle (0 at ct=0, 160 at ct=10). The speed
// never goes negative, so this is continuous and monotonically increasing,
// and matches speed at every join (C1-continuous).
function glideTravelAt(ct) {
  if (ct <= GLIDE_T_DECEL_START) return GLIDE_CRUISE_SPEED * ct;
  if (ct <= GLIDE_T_SLOW_START) {
    const span = GLIDE_T_SLOW_START - GLIDE_T_DECEL_START;
    const d = ct - GLIDE_T_DECEL_START;
    return GLIDE_CRUISE_SPEED * GLIDE_T_DECEL_START + GLIDE_CRUISE_SPEED * d
      + (GLIDE_SLOW_SPEED - GLIDE_CRUISE_SPEED) * span * smoothIntegral(d / span);
  }
  if (ct <= GLIDE_T_ACCEL_START) return GLIDE_DIST_SLOW_START + GLIDE_SLOW_SPEED * (ct - GLIDE_T_SLOW_START);
  if (ct <= GLIDE_T_CATCH_START) {
    const span = GLIDE_T_CATCH_START - GLIDE_T_ACCEL_START;
    const d = ct - GLIDE_T_ACCEL_START;
    return GLIDE_DIST_ACCEL_START + GLIDE_SLOW_SPEED * d
      + (GLIDE_CATCH_SPEED - GLIDE_SLOW_SPEED) * span * smoothIntegral(d / span);
  }
  if (ct <= GLIDE_T_SETTLE_START) return GLIDE_DIST_CATCH_START + GLIDE_CATCH_SPEED * (ct - GLIDE_T_CATCH_START);
  if (ct <= GLIDE_T_CRUISE_START) {
    const span = GLIDE_T_CRUISE_START - GLIDE_T_SETTLE_START;
    const d = ct - GLIDE_T_SETTLE_START;
    return GLIDE_DIST_SETTLE_START + GLIDE_CATCH_SPEED * d
      + (GLIDE_CRUISE_SPEED - GLIDE_CATCH_SPEED) * span * smoothIntegral(d / span);
  }
  return GLIDE_DIST_CRUISE_START + GLIDE_CRUISE_SPEED * (ct - GLIDE_T_CRUISE_START);
}

// Flutter: membrane flutter boosted during the slow pass window
// (3.2, 6.2), resting at 0.2 outside it.
function flutterAt(ct) {
  return clamp01(
    0.2 + 0.8 * pulse(ct, 3.2, 4.0, 5.2, 6.2) * (0.5 + 0.5 * Math.sin((2 * Math.PI * ct) / 0.6)),
  );
}

// Hook sway: the cradle swing plus its second harmonic, clamped to -1..1.
function hookSwayAt(ct) {
  return clamp(
    Math.sin((2 * Math.PI * ct) / HOOK_CYCLE) * 0.85
      + 0.15 * Math.sin((4 * Math.PI * ct) / HOOK_CYCLE),
    -1, 1,
  );
}

/**
 * Animation pose for the Rail Window (C1) at room time `t` (seconds).
 * `glide` is the unwrapped monotonic rail travel in px, advancing exact
 * +160px per 10.0s cycle: cruise 16px/s to 3.0, smoothstep deceleration to
 * the 8px/s slow pass over [3.0, 3.5], slow pass to 5.5, smoothstep
 * acceleration to the 24px/s catch-up over [5.5, 6.0], catch-up to 8.0,
 * smoothstep deceleration back to cruise over [8.0, 8.5], then cruise.
 * `flutter` (0..1) is the membrane flutter boosted during the slow pass;
 * `sway` (-1..1) is the 5.0s membrane sway; `breath` (0..1) is the slow
 * 4.2s membrane breath on its own period. Non-finite `t` is treated as 0.
 * With `reduced`, returns the settled still pose: rail parked, membrane
 * still, flutter and breath at their settled levels.
 */
export function windowMotion(t, reduced = false) {
  if (reduced) return { glide: 0, flutter: 0.25, sway: 0, breath: 0.4 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / WINDOW_CYCLE);
  const ct = safeT - cycle * WINDOW_CYCLE;
  return {
    glide: cycle * GLIDE_CYCLE_DIST + glideTravelAt(ct),
    flutter: flutterAt(ct),
    sway: Math.sin((2 * Math.PI * ct) / 5.0),
    breath: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 4.2),
  };
}

/**
 * Animation pose for the Technician's Post (C2) at room time `t`
 * (seconds), on a 6.0s cycle. `quiver` (0..1) is the larynx vocal-cord
 * hum, repeating 4x per cycle; `resonate` (0..1) is the occasional
 * remembered-vowel resonance pulse on (1.4, 3.2), exact 0 outside;
 * `steam` is the unwrapped monotonic kettle steam drift in px,
 * `t * 14` (+84px per cycle); `warmth` (0..1) is the lamp warmth on its
 * own 3.4s period. Non-finite `t` is treated as 0.
 * With `reduced`, returns the settled still pose: hum and warmth at
 * their settled levels, no resonance, steam parked.
 */
export function postMotion(t, reduced = false) {
  if (reduced) return { quiver: 0.2, resonate: 0, steam: 0, warmth: 0.5 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / POST_CYCLE);
  const ct = safeT - cycle * POST_CYCLE;
  return {
    quiver: 0.5 + 0.5 * Math.sin((2 * Math.PI * ct) / 1.5),
    resonate: pulse(ct, 1.4, 1.85, 2.35, 3.2),
    steam: safeT * 14,
    warmth: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 3.4),
  };
}

/**
 * Animation pose for the Hook Cradle (C3) at room time `t` (seconds), on
 * an 8.0s cycle. `sway` (-1..1) is the cradle swing with its second
 * harmonic; `ring` (0..1) is the slow resonant metallic ring decaying
 * after each cycle start, exact 0 outside (0.2, 4.8); `pulse` (0..1) is
 * the cradle glow on its own 5.2s period; `motes` is the unwrapped
 * monotonic archival mote drift in px, `t * 9` (+72px per cycle).
 * Non-finite `t` is treated as 0.
 * With `reduced`, returns the settled still pose: cradle still, ring and
 * glow at their settled levels, motes parked.
 */
export function hookCradleMotion(t, reduced = false) {
  if (reduced) return { sway: 0, ring: 0.25, pulse: 0.3, motes: 0 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / HOOK_CYCLE);
  const ct = safeT - cycle * HOOK_CYCLE;
  return {
    sway: hookSwayAt(ct),
    ring: pulse(ct, 0.2, 0.7, 1.3, 4.8),
    pulse: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 5.2),
    motes: safeT * 9,
  };
}
