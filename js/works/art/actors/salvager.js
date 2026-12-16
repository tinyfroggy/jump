// The last sorter. Four overgrown fingers carry a jaw that still tests every scrap.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, onInit, sheet, listSheet, span } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { paintPad, P, poses, show, box, cord, remains } from '../astra/cast.js';

import { salvagerPose } from '../astra/foe-motion.js';
import { showHit } from './pose-clock.js';

// Each finger plants before the next lifts. The furnace travels with the shoulder.
function crawl(i) {
  const walk = i < 8, limp = i === 8, air = i === 9;
  const y = limp ? 22 : air ? 15 : 18 + [1,0,-1,0,1,0,-1,0][i % 8];
  const gape = walk ? [1,3,5,6,5,3,1,0][i] : limp ? 0 : i % 3;
  return paintPad(52, 40, { top: 4 }, b => {
    for (let j=0;j<4;j++) {
      const k=(i+2*j)%8, x=12+j*7;
      const foot=x+(walk?[4,2,0,-2,-4,-3,0,3][k]:0);
      const floor=air?33:38-(walk?[0,0,0,0,0,2,4,2][k]:0);
      const knee=x-6+(foot-x)/2, h=floor-6;
      b.line(x,y+3,knee,h,P.x,7).line(knee,h,foot,floor-1,P.x,5);
      b.line(x,y+3,knee,h,P.u,5).line(knee,h,foot,floor-1,P.o,3);
      b.line(x-1,y+4,knee-1,h,P.a).line(knee,h-1,foot+1,floor-2,P.q);
      b.oval(knee,h,2,2,P.o).set(knee,h,P.x).line(knee-1,h-1,knee,h-2,P.g);
      b.line(foot,floor-1,foot+4,floor-1,P.o,2).line(foot,floor-1,foot+3,floor-1,P.w);
      b.set(foot+5,floor,P.q);
    }
    // Paired flues, a grating and the exposed ribs holding the firebox shut.
    for (const x of [8,16]) {
      const top=y-(x===8?11:15);
      b.line(x,top,x+3,y,P.x,6).line(x,top,x+3,y,P.s,4).line(x-1,top,x+2,y,P.c);
      b.rect(x-3,top,7,3,P.o).rect(x-3,top,7,1,P.g).rect(x-1,top,3,1,P.f);
      b.rect(x-1,top+5,5,2,P.x).rect(x,top+5,3,1,P.e);
    }
    b.oval(19,y,15,10,P.x).oval(19,y,14,9,P.v).oval(17,y,12,8,P.k);
    b.oval(16,y,9,7,P.o).oval(16,y,8,6,P.x).oval(16,y,6,5,limp?P.v:P.f);
    if(!limp) b.oval(16,y+1,5,3,P.g).line(12,y+2,19,y+1,P.m);
    for(let x=10;x<=22;x+=3) b.line(x,y-5,x-1,y+5,P.x,2).line(x,y-4,x-1,y+3,P.o);
    for(const d of [-1,1]) {
      b.line(7,y+3*d,13,y+7*d,P.e).line(13,y+7*d,20,y+7*d,P.g);
      b.set(12,y+6*d,P.m).set(8,y+2*d,P.w);
    }
    for(let j=0;j<3;j++) {
      const x=21+j*3;
      b.line(x,y-8,x+3,y-2,P.o,3).line(x+3,y-2,x+1,y+6,P.o,2);
      b.line(x,y-8,x+2,y-2,P.w).line(x+2,y-2,x+1,y+3,P.q);
    }
    const jaw=y+7+gape;
    b.poly([29,y,46,y,44,jaw,34,jaw,29,y+6],P.x);
    b.line(30,y+3,35,jaw-1,P.u,3).line(33,jaw-1,40,jaw-3,P.r,2);
    b.line(30,y+4,35,jaw,P.o,3).line(35,jaw,45,jaw-1,P.q,2);
    for(let j=0;j<5;j++) b.line(36+j*2,jaw-1,37+j*2,jaw-3-j%2,P.w);
    b.stamp(27,y-10,[
      '....oooqqqqooo','..ooqqwwwwwqqqo','.oqwwqqqqqqwwwqo',
      '.qwqqooxxxxooqqwqo','owqqoxxxxxxxxoqqwqo','oqqoxxxuuuxxxxoqqqo',
      'oqoxxuffffuxxxoqoxqo','ooxxxufmmfuxxoqqoxxo','oqqoxxxxxxxxoqqqoxxo',
      '.oqqooooooqqwwqoqqqo','..ooqqwwwwqqoouuuuuo','..xooqqqqoooxwwwqwwq',
      '...xoooox....w.w.q.w','.............q...w.w',
    ]);
    b.oval(29,y+2,3,3,P.o).oval(29,y+2,2,2,P.g).oval(29,y+2,1,1,P.x);
    if(limp) b.rect(32,y-5,7,3,P.x).line(32,y-4,38,y-4,P.o);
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
  g.drawImage(frames[8], 0, 0, 27, 40, -26 - gap, -40, 27, 40);
  g.drawImage(frames[0], 27, 0, 25, 34, gap + 1, -40 - rise, 25, 34);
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

// The sheet state/frame the Salvager draws (shared with the combat hurtbox, hitboxes.js).
export function salvagerSheetPose(e, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const i = salvagerPose(e, opts.reduceMotion);
  if (i < 8) return { state: 'crawl', frame: i };
  if (i === 8) return { state: 'hurt', frame: 0 };
  if (i === 9) return { state: 'air', frame: 0 };
  if (i === 10) return { state: 'alert', frame: 0 };
  if (i === 11 || i === 12) return { state: 'windup', frame: i - 11 };
  return { state: 'idle', frame: i === 13 ? 1 : 0 };
}
const salvagerIndex = p => p.state === 'crawl' ? p.frame : p.state === 'hurt' ? 8 : p.state === 'air' ? 9
  : p.state === 'alert' ? 10 : p.state === 'windup' ? 11 + p.frame : p.frame ? 13 : 10;
let frames;
FOES.wk_salvager = (g, e, world, t, life) => {
  const p = salvagerSheetPose(e);
  return show(g, frames, p.state === 'hit' ? 0 : salvagerIndex(p), e, e.y + e.h, 44, life);
};
onInit('salvager', () => {
  frames = poses(14, crawl);
  const regrow = remains(frames[0], 39);
  FOES.wk_salvager.dead = (g, e, world, t, life) => {
    if (life.deadT >= .34) return regrow(g, e, world, t, life);
    brokenJaw(g, e, life.deadT);
    return true;
  };
});

// The sprite sheet for the art tools (SHEETS in ../actors.js).
// salvagerPose (../astra/foe-motion.js) picks these indices.
sheet('wk_salvager', { group: 'foe', init: 'salvager', file: import.meta.url, hook: 'wk_salvager', ...listSheet(() => frames, { crawl: span(0, 7), hurt: [8], air: [9], alert: [10], idle: span(10, 13), windup: [11, 12], hit: ['hit'] }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_salvager', (e) => salvagerSheetPose(e));
