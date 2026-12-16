// The Carrier (a, wk_carrier): a harmless launcher. Pop it with the sword and the burst throws you.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, onInit, sheet, listSheet, span } from '../actors.js';
import { FOES as rules } from '../../../chapter/enemy-tuning.js';
import { ENV_OPTS } from '../../../env/env.js';
import { clampIndex } from '../../../core/frames.js';
import { paintPad, box, P, poses, show, remains } from '../astra/cast.js';
import { showHit, posTime } from './pose-clock.js';

function cable(g, level, x, y) {
  let top = y;
  // Probe by tile, so tall shafts cost one lookup per row.
  while (top > 0 && !level?.isSolidAt?.(x, top - 1)) top = Math.floor((top - 1) / 16) * 16;
  box(g, P.x, x - 1, top, 3, y - top);
  box(g, P.b, x, top, 1, y - top);
  for (let j = top; j < y - 3; j += 7) box(g, P.s, x - 1, j, 3, 3);
  box(g, P.b, x - 2, y - 2, 5, 2);
}
// A ribcage on a hook with a heart still burning inside it: the one thing in the Works that is on
// your side. It beats (4 swell levels); when you are close enough for the burst to throw you, the
// ribs spread open and the heart goes milk (gold/milk = touch me). Harmless: no fire anywhere.
function porter(i) {
  const ready = i >= 4, swell = i % 4, open = ready ? 2 : 0;
  return paintPad(24, 28, { left: 4, right: 4, top: 4 }, b => {
    // the hook and the ring it hangs from
    b.rect(11, 0, 2, 3, P.b).set(11, 0, P.c);
    b.rect(10, 3, 4, 2, P.s).rect(10, 3, 4, 1, P.c);
    // the heart, swelling with each beat
    const hr = 3 + (swell >> 1), hy = 13;
    b.oval(12, hy, hr + 1, hr + 2, P.t).oval(12, hy, hr, hr + 1, P.u).oval(11, hy - 1, hr - 1, hr - 1, P.r);
    b.oval(11, hy - 2, 1, 1, P.p);
    b.oval(12, hy + 1, Math.max(1, hr - 2), Math.max(1, hr - 2), ready ? P.m : P.g).set(12, hy + 1, ready ? P.w : P.h);
    b.line(9, hy - hr, 8, hy - hr - 3, P.u).line(14, hy - hr, 16, hy - hr - 2, P.t); // the torn vessels
    // the sternum and the ribs, in front of the heart
    b.line(12, 5, 12, 23, P.q, 2).line(12, 5, 12, 23, P.w);
    for (let j = 0; j < 4; j++) {
      const y = 6 + j * 4, out = 7 + (j === 1 || j === 2 ? 2 : 0) + open + (j % 2 ? swell >> 2 : 0);
      for (const d of [-1, 1]) {
        const x0 = 12 + d, x1 = 12 + d * out, x2 = 12 + d * (out - 2 - open);
        b.line(x0, y, x1, y + 1, P.q, 2).line(x1, y + 1, x2, y + 4, P.q, 2);
        b.line(x0, y - 1 + 1, x1, y, P.w).set(x1, y + 1, P.e).set(x2, y + 4, ready ? P.g : P.w);
      }
    }
    // a gold drop at the bottom where the burst comes out
    b.rect(11, 23, 2, 2, P.e).set(11, 25, P.g).set(12, 26, ready ? P.m : P.g);
  });
}
// The sheet state/frame the Carrier draws (shared with the combat hurtbox, hitboxes.js).
export function carrierPose(e, world, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const x = e.x + e.w / 2, y = e.y + e.h / 2, p = world && world.player;
  const near = p && Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y) <= rules.pod.reach;
  const i = opts.reduceMotion ? 0 : clampIndex(Math.round(1.5 + 1.5 * Math.sin(posTime(e.animT) * 2.4)), 4);
  return { state: near ? 'ready' : 'breathe', frame: i };
}
let frames;
FOES.wk_carrier = (g, e, world, t, life) => {
  const x = e.x + e.w / 2, y = e.y + e.h / 2;
  cable(g, world.level, Math.round(x), Math.round(y) - 9);
  const p = carrierPose(e, world);
  const i = p.state === 'hit' ? 0 : (p.state === 'ready' ? 4 : 0) + p.frame;
  return show(g, frames, i, e, y, 16, life, false);
};
onInit('carrier', () => {
  frames = poses(8, porter);
  FOES.wk_carrier.dead = remains(frames[0], 16, cable);
});

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_carrier', { group: 'foe', init: 'carrier', file: import.meta.url, hook: 'wk_carrier', ...listSheet(() => frames, { breathe: span(0, 3), ready: span(4, 7), hit: ['hit'] }, { anchor: { x: 16, y: 16, base: 'center' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_carrier', (e, world) => carrierPose(e, world));
