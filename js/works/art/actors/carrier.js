// A porter with no body left between their wrists. The palms part to offer the spring.
import { FOES, onInit, sheet, listSheet, span } from '../actors.js';
import { FOES as rules } from '../../../chapter/enemies.js';
import { paint, box, P, poses, show, remains } from '../astra/cast.js';

function cable(g, level, x, y) {
  let top = y;
  // Probe by tile, so tall shafts cost one lookup per row.
  while (top > 0 && !level?.isSolidAt?.(x, top - 1)) top = Math.floor((top - 1) / 16) * 16;
  box(g, P.x, x - 1, top, 3, y - top);
  box(g, P.b, x, top, 1, y - top);
  for (let j = top; j < y - 3; j += 7) box(g, P.s, x - 1, j, 3, 3);
  box(g, P.b, x - 2, y - 2, 5, 2);
}
function porter(i) {
  const ready = i >= 4, swell = i % 4;
  return paint(24, 26, b => {
    b.rect(10, 2, 4, 6, P.b).rect(11, 3, 1, 4, P.x);
    b.oval(12, 12, 6, 5 + swell, P.o).oval(12, 11, 5, 4 + swell, P.g);
    b.stamp(8, 8, ['...mm...', '..mxxm..', '.mxxxxm.', 'mxxmmxxm', 'xxmggmxx', '.mg..gm.']);
    for (const side of [-1, 1]) {
      const x = side < 0 ? 3 - Number(ready) : 15 + Number(ready);
      b.stamp(x, 5 + swell, ['.wa...', '.pa.wa', '.pa.pa', '.pr.pa', 'war.pr', 'papxpr', '.apprv', '.waarv', '..parr', '...prv'], P, side > 0);
      b.line(12 + side * 5, 13 + swell, 12 + side * 2, 18 + swell, P.p, 2);
    }
    b.rect(10, 14 + swell, 4, 1, P.x).rect(11, 16 + swell, 2, 1, P.x);
    b.rect(9, 18 + swell, 6, 2, P.b).rect(10, 18 + swell, 3, 1, P.l);
    b.line(12, 19 + swell, 11, 21 + swell, P.k);
    b.rect(9, 21 + swell, 4, 1, P.q);
    if (ready) b.rect(8, 6, 8, 2, P.m).rect(7, 9, 2, 3, P.w).rect(15, 9, 2, 3, P.w).rect(6, 8, 2, 1, P.g).rect(16, 8, 2, 1, P.g);
  });
}
let frames;
FOES.wk_carrier = (g, e, world, t, life) => {
  const x = e.x + e.w / 2, y = e.y + e.h / 2, p = world.player;
  cable(g, world.level, Math.round(x), Math.round(y) - 9);
  const near = p && Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y) <= rules.pod.reach;
  return show(g, frames, (near ? 4 : 0) + Math.round(1.5 + 1.5 * Math.sin(e.animT * 2.4)), e, y, 12, life, false);
};
onInit(() => {
  frames = poses(8, porter);
  FOES.wk_carrier.dead = remains(frames[0], 12, cable);
});

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_carrier', { group: 'foe', file: import.meta.url, hook: 'wk_carrier', ...listSheet(() => frames, { breathe: span(0, 3), ready: span(4, 7), hit: ['hit'] }, { anchor: { x: 12, y: 12, base: 'center' } }) });
