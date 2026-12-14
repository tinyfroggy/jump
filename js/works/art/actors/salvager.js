// The last sorter. Four overgrown fingers carry a jaw that still tests every scrap.
import { FOES, onInit } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { paint, P, poses, show, box, cord, remains } from '../astra/cast.js';

import { salvagerPose } from '../astra/foe-motion.js';

function crawl(i) {
  const limp = i === 8, air = i === 9, walk = i < 8;
  const y = limp ? 6 : air ? 2 : walk ? [3, 2, 1, 2, 3, 3, 2, 3][i] : [3, 3, 2, 3][i - 10];
  const gape = limp ? 0 : air ? 1 : walk ? [1, 2, 3, 3, 2, 1, 0, 0][i] : [0, 1, 1, 0][i - 10];
  return paint(24, 16, b => {
    // Each knuckle takes the weight before the next one lets go.
    for (let j = 0; j < 4; j++) {
      const k = (i + j * 2) % 8, x = 4 + j * 4;
      const tip = x + (walk ? [3, 2, 1, 0, -1, -2, -2, 1][k] : limp ? -2 : 0);
      const toe = air ? 11 + j % 2 : 14 - (walk ? [0, 0, 0, 0, 0, 1, 3, 2][k] : 0);
      const knee = Math.min(x - 1, tip - 1);
      b.line(x, y + 4, knee, toe - 3, P.v, 2).line(knee, toe - 3, tip, toe, P.p, 2);
      b.rect(knee, toe - 3, 2, 2, P.a).set(knee, toe - 3, P.w);
      b.rect(tip, toe, 3, 1, P.a).set(tip + 2, toe, P.w);
    }
    b.stamp(2, y, [
      '....laaap...waa', '..lcaprrpawaappx', '.cbxpruvvaxxxxarx',
      'cbxprxvpxxarrrrax', 'bxprxvpxrvxwxwxwx', 'xrvxvvxpvtxxxxxvx',
      '.vvxxxdvpruuxxxv',
    ]);
    b.line(3, y + 4, 7, y, P.b, 2).line(3, y + 4, 7, y, P.l).set(5, y + 3, P.x);
    const jaw = y + 5 + gape;
    b.line(11, y + 5, 14, jaw, P.r, 2).line(14, jaw, 19, jaw, P.p);
    b.line(18, y + 4, 19, jaw, P.u).set(19, jaw, P.w);
    if (!limp) {
      b.rect(13, y + 2, 3, 1, P.f).set(14, y + 2, P.m);
      for (const x of [14, 16, 18]) b.set(x, jaw - 1, P.w);
      if (gape > 1) {
        b.line(12, jaw - 1, 15, jaw - 2, P.r).set(15, jaw - 2, P.h);
        b.set(17, y + 5, P.a).set(19, y + 5, P.w);
      }
    }
  });
}
// Teeth pull apart from the brass cuff. The fingers stay curled on the floor.
function brokenJaw(g, e, age) {
  const k = age / .34;
  const split = ENV_OPTS.reduceMotion ? 1 : Math.min(1, k * 2.2);
  const gap = Math.round(5 * split);
  const rise = Math.round(4 * split * (1 - split) * 6);
  g.save();
  g.translate(Math.round(e.x + e.w / 2), Math.round(e.y + e.h));
  if (e.dir < 0) g.scale(-1, 1);
  g.globalAlpha = Math.min(1, 2 * (1 - k));
  for (let j = 0; j < 3; j++) {
    const x = j * 4 - 8;
    cord(g, P.t, x, -3, gap + j * 2, -6 - rise, 2);
    cord(g, P.r, x, -3, gap + j * 2, -6 - rise);
  }
  g.drawImage(frames[8], 0, 4, 12, 12, -12 - gap, -12, 12, 12);
  g.drawImage(frames[0], 11, 2, 12, 8, gap - 1, -10 - rise, 12, 8);
  for (let j = 0; j < 4; j++) {
    box(g, P.v, j * 3 - 2, -2, 2, 2);
    box(g, P.w, j * 3 - 2, -3 - j % 2, 1, 2);
    box(g, P.a, gap + j * 2, -4 - rise, 1, 2);
  }
  if (!ENV_OPTS.reduceMotion && ENV_OPTS.particles !== 'off' && ENV_OPTS.particles !== false) {
    const n = ENV_OPTS.particles === 'reduced' ? 2 : 5;
    for (let j = 0; j < n; j++) {
      const x = (j % 2 ? -1 : 1) * (7 + j * 3) * k;
      const y = -4 * k * (1 - k) * (10 + j * 2) - 2;
      box(g, j === 0 ? P.l : P.u, x, y, 2, 2);
      box(g, j === 0 ? P.w : P.p, x, y);
    }
  }
  g.restore();
}

let frames;
FOES.wk_salvager = (g, e, world, t, life) => {
  const i = salvagerPose(e, ENV_OPTS.reduceMotion);
  return show(g, frames, i, e, e.y + e.h, 16, life);
};
onInit(() => {
  frames = poses(14, crawl);
  const regrow = remains(frames[0], 11);
  FOES.wk_salvager.dead = (g, e, world, t, life) => {
    if (life.deadT >= .34) return regrow(g, e, world, t, life);
    brokenJaw(g, e, life.deadT);
    return true;
  };
});
