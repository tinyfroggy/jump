// The last sorter. Four overgrown fingers carry a jaw that still tests every scrap.
import { FOES, onInit } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { paint, P, poses, show, box, cord, remains } from '../astra/cast.js';

function crawl(i) {
  const limp = i === 8, air = i === 9;
  const y = limp ? 6 : air ? 2 : [3, 2, 2, 3][i % 4];
  return paint(24, 16, b => {
    for (let j = 0; j < 4; j++) {
      const k = (i + (j % 2) * 4) % 8;
      const x = 4 + j * 4, tip = x + (limp ? -2 : [2, 1, 0, -1, -2, -1, 0, 2][k]);
      const toe = air ? 11 - j % 2 * 2 : limp ? 14 : 14 - [0, 0, 0, 0, 0, 1, 2, 1][k];
      b.line(x, y + 4, tip - 1, toe - 2, P.v, 2).line(tip - 1, toe - 2, tip, toe, P.p);
      b.rect(tip - 1, toe - 2, 2, 2, j % 2 ? P.p : P.a).set(tip - 1, toe - 2, P.w).rect(tip, toe, 3, 1, P.a).set(tip + 2, toe, P.w);
    }
    b.stamp(2, y, [
      '....laaaap.....', '..lcaaprpaaax...', '.cbxprrxvpwwaa..',
      'cbxprxvpxwaappax', 'bxprxvpxapxxxxxax', 'xrvxvvxppxfffxaa',
      '.vvxxxdvpxxfffax', '.......vpawawax', '.........xxxxx',
    ]);
    // The cuff at the wrist still bears the tally of the sorting line.
    b.line(3, y + 4, 7, y, P.b, 2).line(3, y + 4, 7, y, P.l);
    b.set(5, y + 3, P.x);
    if (limp || air) b.rect(12, y + 5, 4, 2, P.x);
    else b.rect(13, y + 8 + (i >> 2), 6, 1, P.p).set(18, y + 7 + (i >> 2), P.w);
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
  const i = e.hurtT > 0 ? 8 : !e.grounded ? 9 : e.stunT > 0 ? 8 : Math.abs(e.vx) > 2 ? Math.floor(e.animT * 34) % 8 : Math.floor(t * 2) % 2;
  return show(g, frames, i, e, e.y + e.h, 16, life);
};
onInit(() => {
  frames = poses(10, crawl);
  const regrow = remains(frames[0], 11);
  FOES.wk_salvager.dead = (g, e, world, t, life) => {
    if (life.deadT >= .34) return regrow(g, e, world, t, life);
    brokenJaw(g, e, life.deadT);
    return true;
  };
});
