// Listening staff. A single pinna on a guidance whisker, tuning to the shift caller.
import { FOES, onInit } from '../actors.js';
import { FOES as rules } from '../../../chapter/enemies.js';
import { paint, P, poses, show, remains } from '../astra/cast.js';

function ear(i) {
  const beat = [0, 1, 2, 1, 0, -1, -2, -1][i % 8], chase = i >= 8 && i < 16;
  return paint(26, 24, b => {
    for (let j = 0; j < 3; j++) {
      const y = 10 + 3 * j;
      b.line(12, 13, 6, y, P.v, 2).line(6, y, 1 + j, y + beat + j * 2, j === 1 ? P.a : P.p);
    }
    b.stamp(7, 4, [
      '....waaaaa...', '..waapppppa..', '.waprvvvvppa.', 'wapvxaaprvpra',
      'apvxaprxxvppa', 'apvapvxxavpr.', 'apvapxxpprv..', '.ppvxxxxrv...',
      '..apvxxprx...', '...ppprvxx...', '....avxxbbl..', '....pvvxbx...',
      '.....rrbv....', '......bb.....',
    ]);
    b.rect(14, 10, 6, 5, P.x).rect(15, 11, 4, 3, chase ? P.f : P.b);
    b.rect(16, 11, 2, 2, P.w).rect(18, 12, 1, 2, P.f);
    if (chase) b.rect(17, 11, 2, 2, P.m).rect(20, 12, 2, 1, P.f);
    if (i === 16) b.rect(15, 11, 4, 3, P.x).rect(15, 13, 4, 1, P.c);
    b.line(9, 6, 6, 3 + beat, P.b).set(6, 3 + beat, P.w);
    b.line(13, 17, 10, 19 + beat, P.a).line(10, 19 + beat, 4, 18 + beat, P.r);
  });
}
let frames;
FOES.wk_tracker = (g, e, world, t, life) => {
  const p = world.player, { aggro, leash } = rules.drifter;
  const chase = p && Math.hypot(p.x + p.w / 2 - e.x - e.w / 2, p.y + p.h / 2 - e.y - e.h / 2) < aggro
    && Math.hypot(e.x - (e.homeX ?? e.x), e.y - (e.homeY ?? e.y)) < leash;
  const i = e.stunT > 0 || e.grabbed ? 16 : (chase ? 8 : 0) + Math.floor(e.animT * (chase ? 14 : 8)) % 8;
  return show(g, frames, i, e, e.y + e.h / 2, 12, life);
};
onInit(() => {
  frames = poses(17, ear);
  FOES.wk_tracker.dead = remains(frames[0], 12);
});
