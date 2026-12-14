// District C registry (C7/C8/C9) animation timing: pure muffled double-thump,
// wax-seal creak and warm drip curves; calm ribbon, solemn breath and shaft
// dust curves; and stepped-smooth second-hand, escapement tick, gear and lamp
// curves. C7 Archive Gate runs on a 5.6s cycle, C8 Registrar Hall on 9.0s and
// C9 Clerk's Office on a 0.5s escapement tick (60 ticks = a 30.0s full
// second-hand revolution); channels on shorter periods run on their own sine.

const GATE_CYCLE = 5.6; // seconds per C7 archive gate cycle
const REGISTRAR_CYCLE = 9.0; // seconds per C8 registrar hall cycle
const OFFICE_TICK = 0.5; // seconds per C9 escapement tick / second-hand step
const OFFICE_ADVANCE_TIME = 0.12; // smooth advance at the start of each tick
const OFFICE_START_TICK = -11; // second-hand offset at t=0 (the clock hand start)
const SECOND_HAND_STEP = Math.PI / 30; // one tick of second-hand rotation (2PI/60)

// A nanosecond of slack at the tick edges, so a mathematically exact edge
// time (where float wrapping leaves st a hair past the edge) still lands on
// the step instead of flipping to the neighbouring detent.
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

/**
 * Animation pose for the Archive Gate (C7) at room time `t` (seconds), on a
 * 5.6s cycle: a muffled double thump from above (the Registrar), the clasp
 * creaking. `thump` (0..1) is that double heartbeat: a full pulse on
 * (1.2, 1.72) peaking over [1.38, 1.48], then a softer 0.78 pulse on
 * (1.82, 2.45) peaking over [1.98, 2.08], exact 0 outside (1.2, 2.45) (and
 * between the pulses). `creak` (-1..1) is the slow wax-seal and finger-clasp
 * creak sway, synced to the cycle; `drip` is the unwrapped monotonic warm
 * wax-seal drip in px, `t * 16` (+89.6px per cycle); `warmth` (0..1) is the
 * lamp warmth on its own 3.2s period. Non-finite `t` is treated as 0.
 * With `reduced`, returns the settled still pose: no thump, clasp still,
 * drip parked, warmth at its settled level.
 */
export function gateMotion(t, reduced = false) {
  if (reduced) return { thump: 0, creak: 0, drip: 0, warmth: 0.5 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / GATE_CYCLE);
  const ct = safeT - cycle * GATE_CYCLE;
  return {
    thump: clamp01(Math.max(
      pulse(ct, 1.2, 1.38, 1.48, 1.72),
      0.78 * pulse(ct, 1.82, 1.98, 2.08, 2.45),
    )),
    creak: Math.sin((2 * Math.PI * ct) / GATE_CYCLE),
    drip: safeT * 16,
    warmth: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 3.2),
  };
}

/**
 * Animation pose for the Registrar Hall (C8) at room time `t` (seconds), on a
 * 9.0s cycle: a calm, low-contrast boss cathedral with a subtle ribbon sway
 * and a slow solemn breath. `ribbon` (-1..1) is the slow ceremonial
 * hanging-bookmark ribbon drift, synced to the cycle; `breath` (0..1) is the
 * very subtle solemn cathedral spine glow on its own 6.0s period; `dust` is
 * the unwrapped monotonic slow drifting shaft mote in px, `t * 6` (+54px per
 * cycle). Non-finite `t` is treated as 0.
 * With `reduced`, returns the settled still pose: ribbon still, spine glow
 * at its settled level, dust parked.
 */
export function registrarMotion(t, reduced = false) {
  if (reduced) return { ribbon: 0, breath: 0.3, dust: 0 };
  const safeT = Number.isFinite(t) ? t : 0;
  const cycle = Math.floor(safeT / REGISTRAR_CYCLE);
  const ct = safeT - cycle * REGISTRAR_CYCLE;
  return {
    ribbon: Math.sin((2 * Math.PI * ct) / REGISTRAR_CYCLE),
    breath: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 6.0),
    dust: safeT * 6,
  };
}

/**
 * Animation pose for the Clerk's Office (C9) at room time `t` (seconds), on a
 * 0.5s escapement tick: 60 ticks make a full 30.0s second-hand revolution.
 * `secondAngle` is the unwrapped stepped-smooth clockwise rotation advancing
 * exact `+Math.PI / 30` every 0.5s, starting at `-11 * Math.PI / 30` at
 * `t = 0` (the existing clock hand start): within each tick it advances
 * smoothly over the first 0.12s (`smooth(st / 0.12)`, st being the time
 * inside the tick) and then holds locked on the detent until the next tick,
 * so it is monotonic non-decreasing and continuous everywhere, including at
 * tick boundaries and for negative `t`. `tick` (0..1) is the crisp
 * escapement tick pulse on (0.06, 0.24) inside each tick, peaking over
 * [0.11, 0.14], exact 0 outside. `gearAngle` is the unwrapped slow continuous
 * internal escapement gear rotation, `t * (Math.PI / 4)` (+Math.PI / 8 per
 * tick); `lamp` (0..1) is the lamp glow on its own 4.2s period. Non-finite
 * `t` is treated as 0.
 * With `reduced`, returns the settled still pose: second hand at its start
 * angle, no tick or gear turn, lamp at its settled level.
 */
export function officeMotion(t, reduced = false) {
  if (reduced) return { secondAngle: -11 * Math.PI / 30, tick: 0, gearAngle: 0, lamp: 0.5 };
  const safeT = Number.isFinite(t) ? t : 0;
  let tickIndex = Math.floor(safeT / OFFICE_TICK);
  let st = ((safeT % OFFICE_TICK) + OFFICE_TICK) % OFFICE_TICK;
  // Edge epsilon: a mathematically exact tick boundary that float wrapping
  // leaves a hair inside the previous tick (or past the start of this one)
  // snaps onto the boundary, where both detents meet, so nothing jumps.
  if (st < EDGE_EPS) {
    st = 0;
  } else if (st > OFFICE_TICK - EDGE_EPS) {
    st = 0;
    tickIndex += 1;
  }
  return {
    secondAngle: (OFFICE_START_TICK + tickIndex + smooth(st / OFFICE_ADVANCE_TIME)) * SECOND_HAND_STEP,
    tick: pulse(st, 0.06, 0.11, 0.14, 0.24),
    gearAngle: safeT * (Math.PI / 4),
    lamp: 0.5 + 0.5 * Math.sin((2 * Math.PI * safeT) / 4.2),
  };
}
