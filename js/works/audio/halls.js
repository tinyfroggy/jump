// The Unending Works audio: the score's acoustic spaces. Each cue names a hall (score.js `hall`);
// its impulse response is synthesised (dsp.impulse) from these parameters and a fixed seed, and the
// same IR feeds a ConvolverNode at runtime and the FFT convolution offline.
//   wet   send level of the score into the hall (the dry path stays at 1)
import { impulse } from './dsp.js';
import { makeRng, hash32 } from './rng.js';

export const HALLS = {
  // Title / discoveries / endings: a tall, clear stone hall.
  hall: { t60: 3.4, pre: 0.025, early: 10, size: 0.75, damp: 5200, dark: 0.45, width: 1, wet: 0.32 },
  // Intake: the impossible distance. Long, dark, wide.
  void: { t60: 5.6, pre: 0.045, early: 6, size: 1, damp: 3200, dark: 0.65, width: 1, wet: 0.4 },
  // Vertebrae: a foundry, iron walls, shorter and brighter.
  foundry: { t60: 1.9, pre: 0.012, early: 12, size: 0.5, damp: 6500, dark: 0.35, width: 0.85, wet: 0.24 },
  // Registry: the archive, paper-damped but high-ceilinged.
  archive: { t60: 2.7, pre: 0.02, early: 9, size: 0.7, damp: 4200, dark: 0.55, width: 0.95, wet: 0.3 },
  // Rests: a small alcove, close and warm.
  alcove: { t60: 1.5, pre: 0.008, early: 8, size: 0.3, damp: 3800, dark: 0.5, width: 0.8, wet: 0.22 },
};
export const HALL_NAMES = Object.keys(HALLS);

export function renderHall(name) {
  const h = HALLS[name];
  if (!h) throw new Error(`no hall ${name}`);
  return impulse(makeRng(hash32(`hall:${name}`)), h);
}
