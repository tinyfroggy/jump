// Hoist timing for Split Shaft (A3): pure lift, tug, recoil and dust curves.
// One 9s cycle: the lift rises steadily; a tug at 4s snaps back at 4.6s, then recoil and dust follow.

const CYCLE = 9, LIFT_BOTTOM = 650, LIFT_TOP = -110;
const PULL_START = 4, PULL_PEAK = 4.6, PULL_END = 5;
const SWING_START = 4.6, SWING_END = 8, DUST_START = 4.7, DUST_END = 6.7;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (u) => { const x = clamp01(u); return x * x * (3 - 2 * x); };

// Pose at room time `t` (seconds): `liftY` wraps 650 -> -110 every 9s, `pull` is the tug,
// `swing` the damped recoil after the snap, `dust` 0..1 or -1 when inactive.
// With `reduced`, the lift is parked at the top and everything else is still.
export function hoistMotion(t, reduced = false) {
  if (reduced) return { liftY: LIFT_TOP, pull: 0, swing: 0, dust: -1 };
  const ct = t - Math.floor(t / CYCLE) * CYCLE;
  const liftY = LIFT_BOTTOM + (LIFT_TOP - LIFT_BOTTOM) * (ct / CYCLE);

  let pull = 0;
  if (ct > PULL_START && ct < PULL_END) {
    pull = ct < PULL_PEAK
      ? smooth((ct - PULL_START) / (PULL_PEAK - PULL_START))
      : 1 - smooth((ct - PULL_PEAK) / (PULL_END - PULL_PEAK));
  }

  let swing = 0;
  const d = ct - SWING_START;
  if (d > 0 && ct < SWING_END) {
    const fade = 1 - smooth((d - 2.9) / 0.5);
    swing = -Math.sin(d * 5.5) * Math.exp(-1.1 * d) * fade;
  }

  const dust = ct >= DUST_START && ct <= DUST_END
    ? (ct - DUST_START) / (DUST_END - DUST_START)
    : -1;

  return { liftY, pull, swing, dust };
}
