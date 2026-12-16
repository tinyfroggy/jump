// Which frame a foe's pose shows (ANIM-1, ANIM-8). One rule for every bespoke foe:
//   - a looping pose (watching, walking, resting) runs on the foe's own animT clock;
//   - a one-shot pose (a wind-up, an attack) runs on the state clock e.t, which the simulation
//     resets when the state begins: it always starts on its first frame, plays its frames once,
//     evenly over the simulation's own duration for that state, and holds the last one. It never
//     wraps in the middle of a telegraph, and its last frame lands exactly when the sim's wind-up
//     ends and the attack starts.
// The durations are read from the simulation's tuning (EXTRA in js/works/foes/extra-tuning.js) when the
// frame is picked, never copied: retuning a wind-up retimes its drawing and its warning with it.
//
// A spec: anim(kind, { fps: { state: framesPerSecond, ..., _: default }, once: { state: 'field' },
//                      local: { state: framesPerSecond } })
//   once maps a drawn state to the EXTRA[kind] field holding its duration in seconds (or a
//   function (e) => seconds for a duration that depends on the foe);
//   local: an attack with no fixed length (a dive that ends where it lands) loops on e.t, so it
//   too starts on its first frame.
import { ENV_OPTS } from '../../../env/env.js';
import { loopFrame, onceFrame, progress } from '../../../core/frames.js';
import { EXTRA } from '../../foes/extra-tuning.js';

export const FOE_FRAMES = 8; // every bespoke foe rig bakes 8 frames per state

// The shared hit-flash rule of show() (astra/cast.js) and the hitbox pose pickers: the flashed
// silhouette is drawn for hurtT > 0.15 unless Reduce Flashes is on. `opts` defaults to the live
// presentation settings so a setting change moves the drawing and its boxes together.
export function showHit(e, opts = ENV_OPTS) { return e.hurtT > .15 && !opts.reduceFlashes; }
export function posTime(v) { return Number.isFinite(v) && v > 0 ? v : 0; }

export function anim(kind, { fps = {}, once = {}, local = {} } = {}) {
  return { kind, fps, once, local };
}

// The simulation's duration of a one-shot state, in seconds (undefined: the state loops).
export function onceTime(spec, state, e = null) {
  const f = spec.once[state];
  if (f == null) return undefined;
  if (typeof f === 'function') return f(e);
  const v = EXTRA[spec.kind] && EXTRA[spec.kind][f];
  return Number.isFinite(v) ? v : undefined;
}

// The frame index (0..n-1) for the drawn state. `state` may differ from e.state when the drawing
// shows a stand-in pose (stunned: the recovery pose); a one-shot pose only uses e.t when it is
// the foe's real state, since e.t counts from the start of that state.
// Reduce Motion: a loop holds frame 0; a one-shot holds its last frame (the readable key pose: the
// wind-up fully drawn back, the strike fully extended).
export function poseFrame(e, state, spec, n = FOE_FRAMES) {
  const dur = state === e.state ? onceTime(spec, state, e) : undefined;
  if (dur !== undefined) return ENV_OPTS.reduceMotion ? n - 1 : onceFrame(e.t, dur, n);
  if (ENV_OPTS.reduceMotion) return 0;
  if (state === e.state && spec.local[state]) return loopFrame(e.t, spec.local[state], n);
  const fps = spec.fps[state] ?? spec.fps._ ?? 8;
  return loopFrame(e.animT, fps, n);
}

// How far the foe is through a one-shot state, 0..1, on the simulation's own duration: the
// warning overlays use it so the drawn telegraph completes exactly when the attack starts.
export function stateProgress(e, spec, state = e.state) {
  const dur = onceTime(spec, state, e);
  return dur === undefined ? 0 : progress(e.t, dur);
}
