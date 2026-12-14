// Shutter Works (B8) animation timing: pure louvre-open, blink, pull, whoosh and pupil curves.
// One 6.0s rolling wave cycle across the 6 shutter banks, staggered
// left-to-right by 0.75s per bank: the wave rolls cleanly from bank 0 to
// bank 5 as time increases.

const CYCLE = 6.0; // seconds per rolling wave cycle across all banks

const WHOOSH_START = 0.65, WHOOSH_END = 2.15;
// A nanosecond of slack at the ramp edges, so a mathematically exact edge
// time in a later cycle (where float wrapping leaves ct a hair past the
// edge) still lands on the ramp instead of flipping to inactive.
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

// Open: the louvre eyelid wave. Smoothstep open 0->1 over [0, 0.85], held
// wide open over [0.85, 2.35], smoothstep slam shut 1->0 over [2.35, 2.95],
// shut at rest over [2.95, 6.0].
function openAt(ct) {
  if (ct < 0.85) return smooth(ct / 0.85);
  if (ct <= 2.35) return 1;
  if (ct <= 2.95) return 1 - smooth((ct - 2.35) / (2.95 - 2.35));
  return 0;
}

// Blink: a subtle wet eyelid blink inside the open window just before
// closure, exact 0 outside (1.85, 2.30).
function blinkAt(ct) {
  return pulse(ct, 1.85, 2.02, 2.10, 2.30);
}

// Pull: the tendon-pull counterweight swing synced to the wave, -1..1.
function pullAt(ct) {
  return clamp(
    Math.sin((2 * Math.PI * ct) / CYCLE) * 0.85
      + 0.15 * Math.sin((4 * Math.PI * ct) / CYCLE),
    -1, 1,
  );
}

// Whoosh: a linear ramp while furnace heat puffs through the open louvres,
// -1 (inactive) outside [0.65, 2.15].
function whooshAt(ct) {
  if (ct < WHOOSH_START - EDGE_EPS || ct > WHOOSH_END + EDGE_EPS) return -1;
  return clamp01((ct - WHOOSH_START) / (WHOOSH_END - WHOOSH_START));
}

/**
 * Animation pose for one shutter bank (0..5) in the Shutter Works at room
 * time `t` (seconds). `bank` is clamped/normalized to an integer in 0..5
 * (non-finite -> 0). The banks share one 6.0s rolling wave cycle, staggered
 * left-to-right by 0.75s per bank (`phase = bank * 0.75`), so the wave rolls
 * cleanly from bank 0 through bank 5 as `t` increases: `open` (0..1) is the
 * louvre eyelid opening wave, `blink` (0..1) is the subtle wet eyelid blink
 * just before closure, `pull` (-1..1) is the tendon-pull counterweight
 * swing synced to the wave, `whoosh` is 0..1 while furnace heat puffs
 * through the open louvres or -1 when inactive, and `pupil` (-1..1) is the
 * slow uneasy eye drift on its own 4.4s period. Non-finite `t` is treated
 * as 0.
 * With `reduced`, returns the settled still pose for every bank: louvres
 * partly open, eye still, no whoosh.
 */
export function shutterMotion(t, bank = 0, reduced = false) {
  const safeBank = Number.isFinite(bank) ? clamp(Math.trunc(bank), 0, 5) : 0;
  if (reduced) return { open: 0.45, blink: 0, pull: 0, whoosh: -1, pupil: 0 };
  const safeT = Number.isFinite(t) ? t : 0;
  const phase = safeBank * 0.75;
  const ct = (((safeT - phase) % CYCLE) + CYCLE) % CYCLE;
  return {
    open: openAt(ct),
    blink: blinkAt(ct),
    pull: pullAt(ct),
    whoosh: whooshAt(ct),
    pupil: Math.sin((2 * Math.PI * (safeT + safeBank * 1.1)) / 4.4),
  };
}
