// One frame-index policy for every animator (ANIM-4). Every frame selector in the game (frameOf,
// frameAt, heroBits, the foe and boss pose pickers, the B3 hero) turns a timer into an index with
// these helpers, so a negative, fractional, NaN, Infinity or huge timer always lands on a real frame
// instead of `undefined` (which callers like renderSword dereference) or a thrown TypeError.
//
//   wrapIndex(v, n)        looping: floor, then wrap into 0..n-1 (negatives wrap backwards). NaN/±Infinity -> 0.
//   clampIndex(v, n)       one-shot: floor, then clamp into 0..n-1. NaN -> 0, +Infinity -> n-1, -Infinity -> 0.
//   loopFrame(t, fps, n)   a looping animation at fps frames per second of the clock t.
//   onceFrame(t, dur, n)   a one-shot animation that plays frames 0..n-1 evenly over dur seconds of
//                          the state-local clock t and holds the last frame (dur <= 0: the last frame).
//
// Pure maths, no browser and no settings: Node tests import it directly.
const count = (n) => (n >= 1 && Number.isFinite(n) ? Math.floor(n) : 1);

export function wrapIndex(v, n) {
  const len = count(n);
  if (!Number.isFinite(v)) return 0;
  const r = Math.floor(v) % len;
  return r < 0 ? r + len : r + 0; // + 0 turns -0 into 0
}

export function clampIndex(v, n) {
  const len = count(n);
  if (Number.isNaN(v) || typeof v !== 'number') return 0;
  if (v >= len - 1) return len - 1;
  if (v <= 0) return 0;
  return Math.floor(v);
}

export const loopFrame = (t, fps, n) => wrapIndex(t * fps, n);

// A looping index when every frame has its own time (seconds, one per frame): the frame whose
// stretch of the loop t falls in. Total <= 0 or a non-finite t lands on frame 0 (ANIM-4).
export function loopTimedFrame(times, t, n) {
  const len = count(n);
  if (!Array.isArray(times) || !times.length || !Number.isFinite(t)) return 0;
  const total = times.reduce((a, b) => a + (Number.isFinite(b) && b > 0 ? b : 0), 0);
  if (!(total > 0)) return 0;
  let x = ((t % total) + total) % total;
  for (let k = 0; k < len; k++) {
    const d = Number.isFinite(times[k]) && times[k] > 0 ? times[k] : total / len;
    if (x < d) return k;
    x -= d;
  }
  return len - 1;
}

export function onceFrame(t, dur, n) {
  const len = count(n);
  if (!(dur > 0)) return len - 1;
  return clampIndex((t / dur) * len, len);
}

// The state-local clock of a one-shot animation as progress 0..1 (NaN -> 0). Warning overlays use
// it with the sim's own duration so the drawn telegraph fills exactly when the attack lands.
export function progress(t, dur) {
  if (!(dur > 0)) return 1;
  const k = t / dur;
  return Number.isNaN(k) ? 0 : Math.max(0, Math.min(1, k));
}

// The shortest a key pose (a brace before a strike) may last: one 30 fps frame plus one 120 Hz
// simulation step. A window this long always contains a step that a renderer drawing at 30 fps or
// faster shows, so the pose can never be skipped (ANIM-3), and its timing still comes from the
// simulation alone.
export const MIN_POSE_TIME = 1 / 30 + 1 / 120;
