// The Unending Works audio: wiring into the page (js/main.js calls installWorksAudio once).
//   - play(name, opts) calls from the simulation are routed here while The Unending Works owns the
//     speakers (a Works run, or the Works title); everything else stays on the legacy path
//     (js/core/audio.js, js/core/music.js) unchanged;
//   - step(): after every simulation step, the observer turns state changes into events;
//   - frame(): every frame, the director reads the snapshot and the schedulers run ahead;
//   - tab hidden / window blurred: the context is suspended; pause: the world buses fade.
import { createObserver } from './observer.js';
import { route } from './events.js';
import { createEngine } from './engine.js';
import { setPlayRouter, onAudio } from '../../core/audio.js';
import { setAudioOwner, loadWorksAudio } from './settings.js';
import { inlineWorkerUrl } from '../../core/inline-worker.js';

export function installWorksAudio({ world, menu }) {
  loadWorksAudio();
  const engine = createEngine({ workerUrl: inlineWorkerUrl('audio') || new URL('./worker.js', import.meta.url) });
  const observer = createObserver();
  const title = () => !!(menu.open && menu.home && menu.root === 'works');
  const owns = () => !!world.works || title();
  const cam = () => (world.cam ? { x: world.cam.x, y: world.cam.y } : null);
  // Sound is presentation: an audio error is logged (a few times) and never stops the game.
  let audioErrors = 0;
  const guard = (what, fn) => { try { return fn(); } catch (err) { if (++audioErrors <= 3) console.error(`works audio ${what}`, err); return undefined; } };
  const emit = ev => guard('event', () => engine.event(ev, cam()));

  setPlayRouter((name, opts) => {
    if (!owns()) return false;
    for (const ev of route(name, opts)) emit(ev);
    return true;
  });
  onAudio(ac => engine.attach(ac));
  engine.preload(world.works ? 'intake' : 'title');

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => engine.hold('hidden', document.hidden && owns()));
  if (typeof addEventListener === 'function') {
    addEventListener('blur', () => engine.hold('blur', owns()));
    addEventListener('focus', () => engine.hold('blur', false));
  }

  return {
    owns,
    engine,
    step() { guard('step', () => observer.step(world, { paused: !!world.works && menu.open }, emit)); },
    frame() {
      const own = owns();
      setAudioOwner(own);
      guard('frame', () => engine.frame(observer.snapshot(world, { title: title(), paused: !!world.works && menu.open })));
      return own;
    },
  };
}
