// Three shift callers bricked into a single riot shield. The bearer is the fourth.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, onInit, sheet, listSheet, span } from '../actors.js';
import { FOES as rules } from '../../../chapter/enemy-tuning.js';
import { ENV_OPTS } from '../../../env/env.js';
import { wrapIndex } from '../../../core/frames.js';
import { paint, P, poses, show, remains } from '../astra/cast.js';
import { showHit, posTime } from './pose-clock.js';

function procession(i) {
  const clang = i === 10, yank = i === 11, look = i === 8 || i === 9;
  const y = yank ? 4 : i === 9 || clang ? 5 : [3, 2, 2, 3][i % 4];
  return paint(30, 30, b => {
    for (const side of [-1, 1]) {
      const k = (i + (side > 0 ? 4 : 0)) % 8, x = 12 + side * 3;
      const toe = x + (i < 8 ? [2, 1, 0, -1, -2, -1, 0, 1][k] : side);
      const h = 27 - (i < 8 && k >= 5 ? 2 : 0);
      b.line(x, 17, toe, h, P.s, 3).rect(toe - 1, h - 1, 5, 2, P.b).rect(toe, h - 1, 3, 1, P.l);
    }
    b.poly([4, 23, 7, y + 6, 13, y + 3, 19, 19, 16, 23], P.d);
    for (let j = 0; j < 4; j++) b.line(8 - j, y + 7 + j * 3, 14, y + 10 + j * 3, yank ? P.i : P.p, 1);
    if (yank) b.oval(9, 17, 3, 4, P.u).line(8, 14, 9, 19, P.a);
    b.stamp(look || yank ? 6 : 10, y, [
      '..qqqq..', '.qwwaaq.', 'qappprra', 'ppvxxxxa', '.rvxffxa', '..vxxvpa', '..pwaaw.', '..rxxv..', '.arrvp..',
    ], P, look || yank);
    const x = clang ? 15 : 17;
    b.rect(x - 2, 5, 11, 21, P.x);
    b.rect(x - 1, 6, 9, 20, P.s).rect(x + 7, 6, 2, 19, clang ? P.m : P.l);
    for (let j = 0; j < 3; j++) {
      const v = 6 + j * 6;
      b.stamp(x, v, ['.aawwac', 'apvwwvb', 'pxxxxxb', 'vxfffxb', '.pawaac', '..bkbbb']);
      if ((i + j) % 3 === 1 || yank) b.rect(x + 2, v + 3, 3, 1, P.x);
    }
    b.rect(x + 6, 6, 1, 18, P.s);
    b.line(9, y + 10, x, 17, P.r, 3).rect(x - 2, 15, 3, 4, P.a);
    b.rect(x + 7, 5, 2, 2, P.q).rect(x + 7, 23, 2, 2, P.e);
    if (clang) b.rect(x + 6, 6, 3, 19, P.m);
  });
}
// The sheet state/frame the Choir draws (shared with the combat hurtbox, hitboxes.js).
export function choirPose(e, world, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const t = world && Number.isFinite(world.t) ? world.t : 0;
  let i;
  if (e.clangT > 0) i = 10;
  else if (e.turnT < 0) i = 11;
  else if (e.stunT > 0) i = 9;
  else if (e.turnT > rules.bulwark.turnDelay * .55) i = 9;
  else if (e.turnT > 0) i = 8;
  else if (Math.abs(e.vx) > 1) i = wrapIndex(posTime(e.animT) * 20, 8);
  else i = wrapIndex(t * 2, 2);
  if (i < 8) return { state: 'advance', frame: i };
  if (i === 8 || i === 9) return { state: 'look', frame: i - 8 };
  if (i === 10) return { state: 'clang', frame: 0 };
  return { state: 'yank', frame: 0 };
}
const choirIndex = p => p.state === 'advance' ? p.frame : p.state === 'look' ? 8 + p.frame : p.state === 'clang' ? 10 : 11;
let frames;
FOES.wk_choir = (g, e, world, t, life) => {
  const p = choirPose(e, world);
  return show(g, frames, p.state === 'hit' ? 0 : choirIndex(p), e, e.y + e.h, 30, life);
};
onInit('choir', () => {
  frames = poses(12, procession);
  FOES.wk_choir.dead = remains(frames[0], 21);
});

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_choir', { group: 'foe', init: 'choir', file: import.meta.url, hook: 'wk_choir', ...listSheet(() => frames, { advance: span(0, 7), look: [8, 9], clang: [10], yank: [11], hit: ['hit'] }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_choir', (e, world) => choirPose(e, world));
