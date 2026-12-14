// At rest the ear unfurls to listen. The rim folds backwards in pursuit.
import { FOES, onInit } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { paint, P, poses, show, remains } from '../astra/cast.js';
import { trackerPose } from '../astra/foe-motion.js';

function ear(i) {
  const beat = [0, 1, 2, 1, 0, -1, -2, -1][i % 8];
  const chase = i >= 8 && i < 16, shut = i === 16;
  return paint(26, 24, b => {
    for (let j = 0; j < 3; j++) {
      const tip = chase ? 1 + j : 4 + j * 3;
      const y = chase ? 8 + j * 4 + beat : 16 + j * 2 + beat;
      b.line(12, 13, 6, 9 + 3 * j, P.v, 2).line(6, 9 + 3 * j, tip, y, j === 1 ? P.a : P.p);
      b.set(tip, y, P.w);
    }
    if (chase) {
      b.stamp(5, 6, [
        'waaaapppp....', '.pvvrrpaawaa..', '..avxxvprrrpaa', '...parxvxxvrrpa',
        '....rpaaxxxxxrv', '.....avvxxxxxxv', '....pvrrxxxxxxv', '...avxvpappppr',
        '..prxvrxxvvv', '.arxxvppvr', 'pvvrrr',
      ]);
      b.line(12, 8, 5, 4 + beat, P.p).set(5, 4 + beat, P.w);
      b.line(13, 15, 4, 18 - beat, P.r);
      b.rect(15, 10, 5, 3, P.f).rect(17, 10, 2, 2, P.m).line(20, 11, 22, 11, P.h);
      b.set(16, 13, P.w).set(19, 9, P.w);
    } else {
      const y = shut ? 8 : 4 + Math.round(beat / 2);
      b.stamp(7, y, [
        '....waaaaa...', '..waapppppa..', '.waprvvvvppa.', 'wapvxaaprvpra',
        'apvxaprxxvppa', 'apvapvxxavpr.', 'apvapxxpprv..', '.ppvxxxxrv...',
        '..apvxxprx...', '...ppprvxx...', '....avxxbbl..', '....pvvxbx...',
        '.....rrbv....', '......bb.....',
      ]);
      b.line(10, y + 3, 6 + beat, y - 2, P.b).set(6 + beat, y - 2, P.w);
      b.rect(14, y + 6, 6, 5, P.x);
      if (shut) b.rect(15, y + 8, 4, 1, P.c);
      else b.rect(15, y + 7, 4, 3, P.b).rect(16, y + 7, 2, 2, P.w);
    }
  });
}
let frames;
FOES.wk_tracker = (g, e, world, t, life) =>
  show(g, frames, trackerPose(e, world.player, ENV_OPTS.reduceMotion), e, e.y + e.h / 2, 12, life);
onInit(() => {
  frames = poses(17, ear);
  FOES.wk_tracker.dead = remains(frames[0], 12);
});
