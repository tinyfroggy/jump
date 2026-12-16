// Blinks and flickers that follow the Reduce flashes setting (ANIM-5). Every warning, telegraph,
// hurt blink or two-colour pulse that toggles on a clock goes through here, so turning the setting
// on makes each of them steady: a blink stays on, a flicker holds its first frame. The warning
// itself still shows (its colour, its shape, its position); only the on/off strobing stops.
import { ENV_OPTS } from '../env/env.js';
import { wrapIndex } from './frames.js';

export const flashesReduced = () => !!ENV_OPTS.reduceFlashes;
// true on the "on" half of a blink at hz toggles per second (t in seconds); always true when
// flashes are reduced.
export const blinkOn = (t, hz) => flashesReduced() || wrapIndex(t * hz, 2) === 0;
// A two-frame flicker index (0 or 1); 0, held, when flashes are reduced.
export const flicker = (t, hz) => (flashesReduced() ? 0 : wrapIndex(t * hz, 2));
