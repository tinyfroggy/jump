// Hopper Gallery (A6) animation timing: pure breath, sway, comb and drip curves.
// One 6.5s cycle: the hoppers inhale, hold taut, exhale and rest; the comb
// feeds at 18px/s with a slight catch every 1.3s, and material drips on the exhale.

const CYCLE = 6.5; // seconds per cycle
const TOOTH = 1.3; // seconds between comb catches (5 per cycle)
const COMB_SPEED = 18; // comb travel, px/s
const COMB_DIP = 0.45; // comb speed at a catch is (1 - COMB_DIP) * COMB_SPEED
const COMB_LAG = (COMB_SPEED * COMB_DIP * TOOTH) / (Math.PI * 2); // px of lag at mid-catch

const DRIP_START = 3.4, DRIP_END = 5.2;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clamp01 = (v) => clamp(v, 0, 1);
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

// Breath: slow inhale 0->3s, taut hold to 3.5s, heavier exhale to 5.6s, then rest.
function breathAt(ct) {
  return pulse(ct, 0, 3, 3.5, 5.6);
}

// Pendulum sway of the dangling bound bodies: the slow cycle sine plus a subtle
// second harmonic, clamped to -1..1.
function swayAt(ct) {
  const theta = (ct * Math.PI * 2) / CYCLE;
  return clamp(Math.sin(theta) + 0.1 * Math.sin(2 * theta), -1, 1);
}

// Comb travel: unwrapped distance growing at COMB_SPEED px/s on average. The
// speed dips smoothly at each 1.3s tooth boundary (the catch) and surges just
// after it, so the comb lags the schedule by at most COMB_LAG px, is back on
// schedule at every tooth boundary, and never runs backwards.
function combAt(t) {
  const tooth = Math.floor(t / TOOTH);
  const sub = t - tooth * TOOTH;
  return tooth * COMB_SPEED * TOOTH + COMB_SPEED * sub
    - COMB_LAG * Math.sin((sub * Math.PI * 2) / TOOTH);
}

// Exhale drip: a linear ramp while material falls, -1 (inactive) outside.
function dripAt(ct) {
  if (ct < DRIP_START || ct > DRIP_END) return -1;
  return clamp01((ct - DRIP_START) / (DRIP_END - DRIP_START));
}

/**
 * Animation pose for the Hopper Gallery at room time `t` (seconds).
 * `breath` (0..1), `sway` (-1..1) and `drip` (0..1, or -1 when inactive)
 * repeat every 6.5s cycle. `comb` is unwrapped travel in px, growing ~18px/s.
 * With `reduced`, returns the settled still pose.
 */
export function hopperMotion(t, reduced = false) {
  if (reduced) return { breath: 0, sway: 0, comb: 0, drip: -1 };
  const ct = t - Math.floor(t / CYCLE) * CYCLE;
  return {
    breath: breathAt(ct),
    sway: swayAt(ct),
    comb: combAt(t),
    drip: dripAt(ct),
  };
}
