// Presentation pose selection for the Counterweight (shared by the B3 drawing and hitboxes.js):
// the body frame, its dying shake and the weight's hot frame, honouring Reduce Flashes/Motion.
import { ENV_OPTS } from '../../env/env.js';

export function counterweightBodyPose(st, opts = ENV_OPTS) {
  const state = st.state || '';
  const dead = state === 'dead' || state === 'dying';
  const open = !!st.open;
  const warn = state.endsWith('_tele');
  const frame = st.flash > 0 && !opts.reduceFlashes
    ? 4
    : open
      ? 3
      : dead
        ? 0
        : warn || state === 'transition'
          ? 1
          : state === 'rivet_fire' || st.hot || st.phase === 2
            ? 2
            : 0;
  const shake = state === 'dying' && !opts.reduceMotion ? Math.round(2 * Math.sin((st.t || 0) * 80)) : 0;
  return { frame, shake };
}

export function counterweightWeightPose(st) {
  return { frame: st.hot ? 1 : 0 };
}
