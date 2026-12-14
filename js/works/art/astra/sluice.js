// Chute Sluice (B5) animation timing: pure cascade, drip, wave, clank and heat curves.
// One 14s cycle: the falling cascade cruises, surges while the seven vertical
// gates clank shut in sequence top-to-bottom, then settles back to cruise before
// the next clank wave.

const CYCLE = 14; // seconds per cycle
const CRUISE_SPEED = 48; // cascade cruise, px/s
const SURGE_SPEED = 72; // cascade speed during the gate-clank wave, px/s

// Cascade timeline within a cycle.
const T_ACCEL_START = 2.5; // cascade starts accelerating for the gate wave
const T_SURGE_START = 3; // ... up to surge speed here ...
const T_SURGE_END = 8; // ... until here, then it decelerates
const T_CRUISE_RESUME = 8.5; // back to cruise here

const WAVE_START = 3, WAVE_END = 8.6;
// A nanosecond of slack at the window edges, so a mathematically exact edge
// time in a later cycle (where float subtraction leaves ct a hair past the
// edge) still lands on the ramp instead of flipping to inactive.
const EDGE_EPS = 1e-9;
const DRIP_SPEED = 44; // sludge/ember drip travel, px/s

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

// Cascade distance at the segment joins, from the segments before them. A speed
// ramping with smoothstep covers half its span's distance at the new speed:
// cruise 120px, accel 30px, surge 360px, decel 30px, cruise 264px = 804px.
const DIST_SURGE_START = CRUISE_SPEED * T_ACCEL_START
  + ((CRUISE_SPEED + SURGE_SPEED) / 2) * (T_SURGE_START - T_ACCEL_START);
const DIST_DECEL_START = DIST_SURGE_START + SURGE_SPEED * (T_SURGE_END - T_SURGE_START);
const DIST_CRUISE_RESUME = DIST_DECEL_START
  + ((SURGE_SPEED + CRUISE_SPEED) / 2) * (T_CRUISE_RESUME - T_SURGE_END);
const CYCLE_DIST = DIST_CRUISE_RESUME + CRUISE_SPEED * (CYCLE - T_CRUISE_RESUME); // 804

// Cascade distance within one cycle (0 at ct=0, CYCLE_DIST at ct=CYCLE). The speed
// never goes negative, so this is continuous and monotonically increasing, and
// matches speed at every join (C1-continuous).
function cascadeTravel(ct) {
  if (ct <= T_ACCEL_START) return CRUISE_SPEED * ct;
  if (ct <= T_SURGE_START) {
    const span = T_SURGE_START - T_ACCEL_START;
    const d = ct - T_ACCEL_START;
    return CRUISE_SPEED * T_ACCEL_START + CRUISE_SPEED * d
      + (SURGE_SPEED - CRUISE_SPEED) * span * smoothIntegral(d / span);
  }
  if (ct <= T_SURGE_END) return DIST_SURGE_START + SURGE_SPEED * (ct - T_SURGE_START);
  if (ct <= T_CRUISE_RESUME) {
    const span = T_CRUISE_RESUME - T_SURGE_END;
    const d = ct - T_SURGE_END;
    return DIST_DECEL_START + SURGE_SPEED * d
      + (CRUISE_SPEED - SURGE_SPEED) * span * smoothIntegral(d / span);
  }
  return CYCLE_DIST - CRUISE_SPEED * (CYCLE - ct);
}

// Wave: a linear ramp while the sequential gate-clank wave travels from gate 0
// (top) down to gate 6 (bottom), -1 (inactive) outside [3.0, 8.6].
function waveAt(ct) {
  if (ct < WAVE_START - EDGE_EPS || ct > WAVE_END + EDGE_EPS) return -1;
  return clamp01((ct - WAVE_START) / (WAVE_END - WAVE_START));
}

// Clank: a crisp mechanical pulse each time the wave reaches a gate, peaking at
// 1.0 when `wave` hits 0/6, 1/6, ..., 6/6, and exact 0 between pulses.
function clankAt(wave) {
  if (wave < 0) return 0;
  const gate = clamp(Math.round(wave * 6), 0, 6);
  const dist = Math.abs(wave * 6 - gate);
  return dist < 0.35 ? smooth(1 - dist / 0.35) : 0;
}

/**
 * Animation pose for the Chute Sluice at room time `t` (seconds).
 * `cascade` is unwrapped falling-cascade travel in px, `drip` is unwrapped
 * sludge/ember drip travel in px; both grow across cycles (exactly +804px and
 * +616px per 14s cycle). `wave` is 0..1 while the gate-clank wave travels, or
 * -1 when inactive; `clank` (0..1) pulses as the wave reaches each of the seven
 * gates; `heat` (0..1) is the furnace glow at the bottom of the chute, on its
 * own 3.8s period. Non-finite `t` is treated as 0.
 * With `reduced`, returns the settled still pose: travels parked, no wave or
 * clank, furnace glow at its midpoint.
 */
export function sluiceMotion(t, reduced = false) {
  if (reduced) return { cascade: 0, drip: 0, wave: -1, clank: 0, heat: 0.5 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / CYCLE);
  const ct = safeT - cycle * CYCLE;
  const wave = waveAt(ct);
  return {
    cascade: cycle * CYCLE_DIST + cascadeTravel(ct),
    drip: safeT * DRIP_SPEED,
    wave,
    clank: clankAt(wave),
    heat: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 3.8),
  };
}
