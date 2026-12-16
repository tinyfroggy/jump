// Idle-time sprite frame warming for the mini-boss actors (R7-3).
//
// Each boss actor bakes its STATES×8 sprite frames lazily. Baking one whole
// frame (~12 ms of CPU painting) on every drawn frame — the old scheme — put
// that cost on the first ~40 drawn frames of a fight, the frames the player is
// watching most. Instead the draw path only schedules this warmer: frames bake
// in requestIdleCallback passes (the same idle pattern as the neighbour plate
// warm in js/works/view/look.js), while time remains beyond a reserve sized by
// the last bake, and the frame actually displayed still bakes on demand in the
// actor's own frame() when it is first needed. A timed-out idle pass bakes
// exactly one frame, so warming always progresses. Where there is no idle API
// (Node tests, older Safari) nothing is scheduled and entry is exactly the
// on-demand behaviour.
export function makeFrameWarmer(frames, bakeOne) {
  let warmed = 0, scheduled = false, lastMs = 8; // initial reserve assumes a boss-frame bake
  const done = () => warmed >= frames.length;
  const reserve = () => Math.min(24, Math.max(4, lastMs * 1.5 + 2));
  function schedule() {
    if (scheduled || done()) return false;
    if (typeof globalThis.requestIdleCallback !== 'function') return false;
    scheduled = true;
    globalThis.requestIdleCallback(deadline => {
      scheduled = false;
      while (!done()) {
        const forced = !!(deadline && deadline.didTimeout);
        if (!forced && typeof deadline?.timeRemaining === 'function' && deadline.timeRemaining() <= reserve()) break;
        const t0 = performance.now();
        bakeOne(...frames[warmed]);
        warmed++;
        lastMs = performance.now() - t0;
        if (forced) break; // a forced pass yields after one frame
      }
      if (!done()) schedule();
    }, { timeout: 2000 });
    return true;
  }
  return {
    schedule,
    get warmed() { return warmed; },
    get pending() { return frames.length - warmed; },
  };
}
