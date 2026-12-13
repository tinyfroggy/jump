// The last sorter. Four overgrown fingers carry a jaw that still tests every scrap.
import { FOES, onInit } from '../actors.js';
import { paint, P, poses, show, remains } from '../astra/cast.js';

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
let frames;
FOES.wk_salvager = (g, e, world, t, life) => {
  const i = !e.grounded ? 9 : e.stunT > 0 ? 8 : Math.abs(e.vx) > 2 ? Math.floor(e.animT * 34) % 8 : Math.floor(t * 2) % 2;
  return show(g, frames, i, e, e.y + e.h, 16, life);
};
onInit(() => {
  frames = poses(10, crawl);
  FOES.wk_salvager.dead = remains(frames[0], 11);
});
