// At rest the ear unfurls to listen. The rim folds backwards in pursuit.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, onInit, sheet, listSheet, span } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { paint, P, poses, show, remains } from '../astra/cast.js';
import { trackerPose } from '../astra/foe-motion.js';
import { showHit } from './pose-clock.js';

// The waxy ear folds around a brass listening horn. Three nerves trail in its wake.
function ear(i) {
  const beat = [0,1,2,1,0,-1,-2,-1][i%8];
  const chase = i>=8 && i<16, shut = i===16;
  return paint(48,44,b=>{
    const x=26, y=shut?24:22+beat;
    for(let j=0;j<3;j++) {
      const u=chase?2+j*2:9+j*6+beat, v=chase?14+j*7-beat:36+j*2;
      const k=chase?10:13+j*3, h=chase?18+j*4:30+j*2;
      b.line(x,y,k,h,P.x,5).line(k,h,u,v,P.u,2);
      b.line(x,y,k,h,P.r,2).line(k,h,u,v,P.p).set(u,v,P.w);
      b.line(u,v,u+1,v+2,P.q).set(k,h,P.a);
    }
    for(const d of [-1,1]) {
      const u=chase?5:shut?17:10+beat;
      const tip=y+d*(chase?12+beat:shut?6:17);
      const edge=y+d*(chase?8:shut?4:14);
      b.poly([x+8,y,x+6,edge-d*3,x-2,edge,u,tip,u+6,tip-d*6,12,y+d*3,16,y],P.v);
      b.poly([x+5,y,x,edge-d*2,u+4,tip-d*2,16,y+d*4,19,y],P.r);
      b.line(u,tip,x-2,edge,P.o,3).line(x-2,edge,x+6,edge-d*3,P.o,3);
      b.line(u,tip,x-2,edge,P.w).line(x-2,edge,x+6,edge-d*3,P.q);
      for(let j=0;j<4;j++) {
        const tx=u+4+j*4, ty=tip+(edge-tip)*j/4;
        b.line(x-3+j,y,tx,ty-d*2,P.u,2).line(x-2+j,y,tx,ty-d*2,P.a);
        b.set(tx,ty,P.w);
      }
      b.line(13,y+d*3,u,tip,P.q).set(u,tip,P.m);
    }
    b.oval(x,y,11,9,P.x).oval(x,y,10,8,P.u).oval(x+1,y,9,7,P.p);
    b.oval(x+2,y,8,6,P.t).oval(x+3,y,7,5,P.x);
    for(let j=0;j<5;j++){
      const u=17+j,v=y+4-j*2;
      b.line(u,v,u+4,v-2,P.o,2).line(u,v,u+3,v-2,P.q);
    }
    b.line(24,y+4,30,y+7,P.g).line(30,y+7,36,y+4,P.o);
    b.line(29,y+7,29,y+11,P.e).set(29,y+12,P.g);
    if(shut) b.line(25,y,34,y,P.o);
    else {
      b.oval(30,y,chase?6:4,3,chase?P.f:P.e).oval(31,y,3,2,chase?P.g:P.w);
      b.line(32,y-2,32,y+2,P.x).set(30,y-1,P.m);
      if(chase) b.line(35,y,41,y,P.h).set(39,y,P.m);
    }
  });
}
// The sheet state/frame the Tracker draws (shared with the combat hurtbox, hitboxes.js).
export function trackerSheetPose(e, world, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const i = trackerPose(e, world && world.player, opts.reduceMotion);
  return i === 16 ? { state: 'shut', frame: 0 } : i >= 8 ? { state: 'chase', frame: i - 8 } : { state: 'idle', frame: i };
}
const trackerIndex = p => p.state === 'shut' ? 16 : (p.state === 'chase' ? 8 : 0) + p.frame;
let frames;
FOES.wk_tracker = (g, e, world, t, life) => {
  const p = trackerSheetPose(e, world);
  return show(g, frames, p.state === 'hit' ? 0 : trackerIndex(p), e, e.y + e.h / 2, 22, life);
};
onInit('tracker', () => {
  frames = poses(17, ear);
  FOES.wk_tracker.dead = remains(frames[0], 22);
});

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_tracker', { group: 'foe', init: 'tracker', file: import.meta.url, hook: 'wk_tracker', ...listSheet(() => frames, { idle: span(0, 7), chase: span(8, 15), shut: [16], hit: ['hit'] }, { anchor: { x: 24, y: 22, base: 'center' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_tracker', (e, world) => trackerSheetPose(e, world));
