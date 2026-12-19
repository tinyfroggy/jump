// The Unending Works audio: wiring into the page (js/main.js calls installWorksAudio once).
//   - play(name, opts) calls from the simulation are routed here. Since the Strudel overhaul the
//     Works engine owns the speakers everywhere (a Works run, every title page, the Tutorial and
//     Training), so every sound in the game comes from the same files (./pack.js); the legacy
//     path (js/core/audio.js, js/core/music.js) is kept, unchanged, but no longer chosen;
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
  const title = () => !!(menu.open && menu.home);
  const owns = () => true;
  // Outside the Works (the Tutorial, Training): the 'training' cue, no room ambience.
  const other = () => !world.works && !title() && !!world.player;
  const cam = () => (world.cam ? { x: world.cam.x, y: world.cam.y } : null);
  // Sound is presentation: an audio error is logged (a few times) and never stops the game.
  let audioErrors = 0;
  const guard = (what, fn) => { try { return fn(); } catch (err) { if (++audioErrors <= 3) console.error(`works audio ${what}`, err); return undefined; } };
  const emit = ev => guard('event', () => engine.event(ev, cam()));

  // The fight in progress tells the router whose sounds a borrowed boss call is (./events.js).
  const ctx = () => ({ boss: world.works && world.works.boss ? world.works.boss.name : null, bossPhase: world.works && world.works.boss ? world.works.boss.st.phase : 1 });
  setPlayRouter((name, opts) => {
    if (!owns()) return false;
    for (const ev of route(name, opts, ctx())) emit(ev);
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
      guard('frame', () => engine.frame(observer.snapshot(world, { title: title(), other: other(), paused: !!menu.open && (!!world.works || !title()) })));
      return own;
    },
  };
}
