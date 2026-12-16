// Which baked frame the hero state shows (shared by the hero drawing and the combat hurtbox).
// Every phase comes from a simulation clock (world.t, the pose clock heroState stamps each step,
// slash.t): the same moment of play draws the same frame at 30, 60 or 144 Hz (ANIM-3). The short
// brace poses last BRACE, long enough that a frame drawn at 30 fps or faster always shows them.
// A sword press dashes and cuts at once: the cut owns the body while the slash runs (the dash's
// motion and ghosts still show it), so the three cut frames play in full (ANIM-6).
import { ENV_OPTS } from '../../../env/env.js';
import { SWORD } from '../../../tuning.js';
import { clampIndex, wrapIndex, loopFrame, onceFrame, MIN_POSE_TIME } from '../../../core/frames.js';

export const POSES = {
  idle: 8, run: 8, push: 1, jump: 2, apex: 1, fall: 2, land: 1, recover: 1, wall: 2, hook: 2,
  dash: 2, brace: 1, cut: 3, hit: 1, recoil: 2, rest: 4, death: 4,
};
export const BRACE = MIN_POSE_TIME;
const calm = () => ENV_OPTS.reduceMotion;

export function choose(world, h) {
  const run = world.works || {}, f = run.fade;
  if (f && f.kind === 'hazard' && f.t < f.mid) return ['hit', 0, Number(ENV_OPTS.reduceFlashes || f.t > .055) ? '' : 'flash'];
  if (run.ui && run.ui.kind === 'rest' && h.grounded && !f) return ['rest', calm() ? 0 : loopFrame(world.t || 0, 2.5, POSES.rest), ''];
  let pose = h.pose, i = 0, kind = '';
  if (h.hurt > .87) { pose = h.hurt > .955 ? 'hit' : 'recoil'; if (pose === 'hit' && !ENV_OPTS.reduceFlashes) kind = 'flash'; i = h.hurt > .91 ? 0 : 1; }
  else if (h.slash) {
    const st = h.slash.t || 0;
    pose = st < BRACE ? 'brace' : 'cut';
    i = onceFrame(st - BRACE, SWORD.slashTime - BRACE, POSES.cut);
  }
  else if (pose === 'dash') { pose = h.t < BRACE ? 'brace' : 'dash'; i = Math.floor((h.t - BRACE) * 20); }
  else if (h.landT < .1 && h.grounded) pose = h.landT < .058 ? 'land' : 'recover';
  else if (pose === 'jump' && h.airT < .065) pose = 'push';
  else if ((pose === 'jump' || pose === 'fall') && Math.abs(h.vy) < 48) pose = 'apex';
  else if (pose === 'run') i = Math.floor(h.t * 17);
  else if (pose === 'idle') i = Math.floor(h.t * 6);
  else i = Math.floor(h.t * 8);
  const n = POSES[pose] || 1;
  if (calm() && (pose === 'idle' || pose === 'run')) i = pose === 'run' ? 0 : 3;
  return [pose, pose === 'cut' || pose === 'recoil' ? clampIndex(i, n) : wrapIndex(i, n), kind];
}
