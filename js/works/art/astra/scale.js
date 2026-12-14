// Pan scale timing: one settling bounce over 3s, with no repeated motion.
// `drop` (px) starts at -7 and overshoots once to about +1.8; `angle` (rad)
// starts at -0.7 and follows the same curve slightly slower, so the pointer
// deflection lags the pan. Both are exactly 0 from 3s on, and when reduced.

const SETTLE = 3; // seconds to rest
const DROP = -7; // px at t=0
const ANGLE = -0.7; // rad at t=0
const DROP_FREQ = Math.PI / 2; // zero crossing at 1s, overshoot until rest
const ANGLE_FREQ = 1.35; // slower, so the pointer crosses zero ~0.16s later

// One-shot damped curve: 1 at t=0, crosses zero once, exactly 0 at SETTLE.
const spring = (t, freq) => Math.pow(1 - t / SETTLE, 1.5) * Math.cos(freq * t);

export function scaleMotion(t, reduced = false) {
  if (reduced || t >= SETTLE) return { drop: 0, angle: 0 };
  const ct = t > 0 ? t : 0;
  return {
    drop: DROP * spring(ct, DROP_FREQ),
    angle: ANGLE * spring(ct, ANGLE_FREQ),
  };
}
