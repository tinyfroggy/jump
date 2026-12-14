// The Unending Works audio: one review capture. The Works router (js/works/audio/events.js) takes
// every play(name, opts) the simulation makes and the observer (observer.js) watches every step;
// both feed an offline session (offline.js) on the simulation clock, and the observer's snapshot
// drives the music director every 4 steps (one video frame). Used by render-clip.mjs and by the
// tests (tests/works/audio/audio-sim.test.mjs): it only reads the world.
import { setPlayRouter } from '../../../js/core/audio.js';
import { route } from '../../../js/works/audio/events.js';
import { createObserver } from '../../../js/works/audio/observer.js';
import { createOfflineSession } from '../../../js/works/audio/offline.js';

export const STEP_HZ = 120, FRAME_STEPS = 4;

// One capture: the router and the observer feeding an offline session on the simulation clock.
export function createCapture({ levels = null } = {}) {
  const session = createOfflineSession({ levels });
  const observer = createObserver();
  const log = [];
  let world = null, steps = 0;
  const cam = () => (world && world.cam ? { x: world.cam.x, y: world.cam.y } : null);
  const add = (ev, t, src) => { log.push({ t: +t.toFixed(4), step: Math.round(t * STEP_HZ), src, ...(ev.music ? { music: ev.music } : { name: ev.name }) }); session.event(ev, t, cam()); };
  // A play() during step k + 1 sounds at the state that step produces: t = (k + 1) / 120.
  setPlayRouter((name, opts) => { for (const ev of route(name, opts)) add(ev, (steps + 1) / STEP_HZ, `play:${name}`); return true; });
  return {
    session, log,
    attach(w) { world = w; },
    // After every simulation step.
    step(w) {
      world = w;
      steps++;
      const t = steps / STEP_HZ;
      observer.step(w, { paused: false }, ev => add(ev, t, 'observer'));
      if (steps % FRAME_STEPS === 0) session.update(observer.snapshot(w, { title: false, paused: false }), t);
    },
    get steps() { return steps; },
    close() { setPlayRouter(null); },
  };
}
