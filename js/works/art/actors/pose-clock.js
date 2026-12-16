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
// The implementation lives in js/entities/pose-clock.js so hitbox pose pickers work without
// importing the Works actors first (R-ART-ACTORS-11); this module re-exports it for the actors.
export * from '../../../entities/pose-clock.js';
