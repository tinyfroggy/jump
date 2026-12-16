// The Veil Saint wears its old procession canopy like a pair of moth wings.
// The torn outer silk is decorative. Only the illuminated centre strikes.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, sheet, spriteSheet } from '../actors.js';
import { paint, paintPad, P, put, box, cord, ink } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';
import { anim, poseFrame, stateProgress } from './pose-clock.js';

const plum = '#2b172e', wine = '#541f39', red = '#96334a', rose = '#df6657';
const tar = '#152235', teal = '#235062', glass = '#438587', frost = '#95c2aa';
const brass = '#916039', amber = '#d69c52', gilt = '#ffe295', clay = '#ac7157', bone = '#e8bd8a';
const W = 96, H = 80, X = 48, Y = 40, PAD = { right: 6 };
const beat = [0, 2, 5, 7, 6, 3, 1, 0];

// Fold the spars around the shoulder, keeping the eye spots on the fabric.
function canopy(b, side, lift, fold, lit) {
  const u = x => X + side * Math.round(x * (1 - fold * .58));
  const v = (x, y) => Math.round(y + (lift + fold * 37) * (x - 7) / 37);
  function points(coords) {
    const out = [];
    for (let i = 0; i < coords.length; i += 2) out.push(u(coords[i]), v(coords[i], coords[i + 1]));
    return out;
  }
  const fill = (c, ...coords) => b.poly(points(coords), c);
  function seam(c, size, ...coords) {
    const a = points(coords);
    for (let i = 2; i < a.length; i += 2) b.line(a[i - 2], a[i - 1], a[i], a[i + 1], c, size);
  }
  // Serrated lower wing, with a train of trailing red silk.
  fill(plum, 6,34, 33,29, 36,43, 31,39, 34,51, 26,44, 23,55, 18,47, 12,54);
  fill(wine, 8,35, 29,31, 32,46, 26,41, 22,50, 19,44, 11,47);
  for (const [x,y] of [[32,46],[23,52],[14,51]]) {
    seam(red, 2, 9,36, x - 4,39, x,y);
    seam(rose, 1, x - 5,39, x - 2,y - 4);
    seam(brass, 1, x,y, x - 1,y + 3);
  }
  fill(tar, 6,34, 14,24, 24,16, 36,11, 45,4, 43,21, 39,20, 42,30, 37,28, 36,38, 29,34, 22,40, 13,37);
  fill(teal, 9,34, 25,18, 40,11, 38,20, 33,21, 38,27, 32,26, 34,34, 24,32, 19,37);
  fill(glass, 16,29, 25,19, 39,13, 30,21, 22,24);
  fill(plum, 12,34, 32,21, 34,26, 29,26, 31,33, 24,30, 20,36);
  for (const [x,y] of [[44,7],[42,21],[41,29],[36,37],[23,39]]) {
    seam(ink, 2, 8,35, 22,29, x,y);
    seam(glass, 1, 9,34, 22,28, x,y - 1);
    seam(frost, 1, x - 3,y, x,y - 1);
  }
  seam(ink, 4, 7,35, 17,22, 25,17, 36,12, 45,5);
  seam(brass, 2, 7,34, 17,22, 25,17, 36,12, 45,5);
  seam(gilt, 1, 8,32, 17,21, 25,16, 36,11, 44,5);
  for (const [x,y] of [[19,21],[26,16],[34,12],[40,9]]) {
    seam(amber, 1, x,y, x+1,y-4);
    b.set(u(x), v(x,y), gilt).set(u(x), v(x,y)+1, ink);
  }
  // An enamel eye with a vertical slit, set into each wing.
  const cx = u(29), cy = v(29,24), r = fold > .6 ? 3 : 5;
  b.oval(cx,cy,r+1,6,ink).oval(cx,cy,r,5,brass).oval(cx,cy-1,r,4,amber);
  b.oval(cx,cy,r-1,4,plum).oval(cx,cy,r-2,3,lit ? P.f : glass);
  b.rect(cx,cy-2,1,5,ink).set(cx-1,cy-2,P.m).set(cx+1,cy+4,gilt);
  for (let i=0; i<5; i++) b.set(u(16+i*2),v(16+i*2,34-i),amber);
}

function nimbus(b, y, lit, spent) {
  for (let i = 0; i < 96; i++) {
    const a = i * Math.PI / 48;
    const x = r => X + Math.round(Math.sin(a)*r);
    const v = r => y - Math.round(Math.cos(a)*r);
    if (i % 12 < 10) {
      b.set(x(14),v(14),brass).set(x(12),v(12),lit ? P.f : amber);
      if (i % 3 === 0) b.set(x(13),v(13),gilt);
    }
    if (i % 6 === 0 && !spent) {
      const r = i % 12 === 0 ? 19 : 16;
      b.line(x(13),v(13),x(r),v(r),brass).set(x(r),v(r),lit ? P.m : gilt);
    }
  }
}

function veilFrame(state, frame) {
  const mark = state === 'mark', dive = state === 'dive', spent = state === 'spent';
  const lit = mark || dive, wave = beat[frame];
  const fold = spent ? .86 : dive ? 1 : mark ? 0 : state === 'watch' ? .31 : .12;
  const y = spent ? 33 : dive ? 30 : mark ? 24 : 26 + Math.round(wave/4);
  return paintPad(W,H,PAD,b => {
    for (const d of [-1,1]) canopy(b,d,lit ? -2 : wave*1.7-4,fold,lit);
    nimbus(b,y,lit,spent);
    // Strips of the burial robe and the split vertebral column below the ribs.
    for (const d of [-1,1]) {
      const k = X + d * (dive ? 6 : 13), hem = spent ? 68 : 65 + d*3;
      const tip = k + d*(wave-2);
      b.poly([X,36,k,40,k+d*2,54,tip,hem,k-d*4,hem-7,k-d*6,hem+3,X,53],plum);
      b.poly([X,39,k-d,43,k,54,tip,hem-2,k-d*6,56],wine);
      b.line(k-d*3,44,k,56,red,2).line(k,56,tip,hem,brass).set(tip,hem,gilt);
      b.line(X+d*5,48,k-d*5,58,red).line(k-d*5,58,k-d*6,hem+3,amber);
    }
    for(let j=0;j<7;j++){
      const x=X+Math.round(Math.sin(j*.8+frame*Math.PI/4)*j*.55), v=49+j*3;
      b.rect(x-2,v,5,3,wine).rect(x-2,v,4,1,clay).set(x-1,v,bone);
      b.set(x+2,v+1,red);
    }
    b.oval(X,40,10,13,ink).oval(X,41,8,11,wine).oval(X,41,6,9,plum);
    for (const d of [-1,1]) {
      // Socket, humerus, elbow, long hooked fingers. The hands part to expose the heart.
      const elbow = X + d*(spent ? 13 : dive ? 10 : 17);
      const wrist = X + d*(mark ? 25 : dive ? 7 : spent ? 14 : 9);
      const wy = spent ? 57 : mark ? 32 : dive ? 52 : 46 + Math.round(wave/3);
      const ey = mark ? 43 : spent ? 48 : 41;
      b.line(X+d*8,34,elbow,ey,ink,5).line(elbow,ey,wrist,wy,ink,4);
      b.line(X+d*8,34,elbow,ey,clay,3).line(elbow,ey,wrist,wy,bone,2);
      b.line(X+d*9,33,elbow,ey-1,bone).line(elbow,ey+1,wrist,wy+2,red);
      b.oval(elbow,ey,2,2,brass).set(elbow,ey-1,gilt);
      b.rect(wrist-2,wy-1,5,4,clay).rect(wrist-1,wy,3,2,bone);
      for(let j=0;j<3;j++){
        const x=wrist+d*(j-1)*2, v=wy+(mark ? -1 : 1)*(4+j%2*2);
        b.line(x,wy,x+d,v,clay).line(x+d,v,x-d,v+(mark?-2:2),bone);
        b.set(x-d,v+(mark?-2:2),dive ? P.f : P.w);
      }
      b.oval(X+d*9,34,5,4,brass).oval(X+d*9,34,4,3,tar).line(X+d*6,32,X+d*11,32,gilt);
      b.set(X+d*10,34,amber);
      for(let j=0;j<5;j++){
        const v=35+j*3, edge=X+d*(9-Math.floor(j/2)), end=X+d*(lit?5:2);
        b.line(edge,v,end,v+3,clay,2).line(edge,v,end,v+2,bone).set(edge,v,P.w);
        b.set(end,v+2,j%2 ? red : gilt);
      }
      for(let j=0;j<8;j++){
        const k=X+d*(10+j), v=34+Math.round(Math.sin(j*.45)*4);
        b.set(k,v,j%2 ? amber : gilt);
      }
    }
    b.oval(X,41,lit?5:3,lit?8:5,ink).oval(X,41,lit?4:2,lit?6:4,spent?teal:red);
    if(lit) b.oval(X,41,3,5,P.f).oval(X,41,1,4,gilt).rect(X,38,1,6,P.m);
    else b.rect(X,39,1,4,spent?P.i:rose);
    // A cracked, wax-white face under a pointed funeral mitre.
    b.stamp(X-8,y-13,[
      '........g','.......agb','......aggbb','.....bgxgxgb','.....gxxgxxg',
      '....bgxpgpxgb','...bgxvvgvvxgb','..bggggwwwggggb','..gxkllcaackkxg',
      '.bgxwwwwaaaprxgb','.gxwwwawxaaprrxg','bgxwwaaxwapprvxgb',
      'gxwaaxxxaxxrrrvxg','gxwaaxxapxxrrvvxg','gxpaapawwparvvvxg',
      'gxvpapaxxpprvvvxg','gxvvrwawawavvtvxg','gxvvraxxxarvtvvxg',
      'bxvvtapaprvttvvxb','bxvvttprrttttvvxb','bxvvtvtxtvtvvvxxb',
    ],{...P,g:amber,b:brass,w:P.m,a:bone,p:clay,r:red,v:wine,t:plum});
    for(const d of [-1,1]){
      b.rect(X+3*d-1,y,3,1,spent?ink:lit?P.f:amber);
      if(!spent)b.set(X+3*d,y,lit?P.m:gilt);
      b.line(X+d*7,y-4,X+d*10,y-9,brass,2).line(X+d*10,y-9,X+d*9,y-14,gilt);
      b.line(X+d*8,y-5,X+d*12,y-8,bone).set(X+d*12,y-9,P.w);
      b.line(X+d*8,y+4,X+d*10,y+12,wine,2).set(X+d*10,y+12,gilt);
    }
    b.set(X,y-10,P.m).rect(X,y-8,1,3,lit?P.f:teal);
  }).outline(ink).canvas();
}

const frames = new Map();
export function veilSprite(state, i) {
  const key = state + i;
  if (!frames.has(key)) frames.set(key, veilFrame(state, i));
  return frames.get(key);
}

// The mark plays once over EXTRA.veil.mark from its first frame; the dive (it ends where it lands)
// loops on its own clock from its first frame.
export const VEIL_ANIM = anim('veil', { fps: { watch: 6, _: 12 }, once: { mark: 'mark' }, local: { dive: 12 } });
export function veilPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'spent' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, VEIL_ANIM) };
}
FOES.wk_veil = (g,e,world,t) => {
  const still = ENV_OPTS.reduceMotion;
  const { state, frame: i } = veilPose(e);
  const x = Math.round(e.x+e.w/2), y = Math.round(e.y+e.h/2);
  if (state === 'mark') {
    const tx = Math.round(e.targetX), ty = Math.round(e.targetY);
    const k = still ? 0 : 1 - stateProgress(e, VEIL_ANIM);
    const r = Math.round(6+8*k);
    cord(g, '#ff723c86', x, y, tx, ty);
    // Inward-pointing thorns converge on the fixed intercept, never on the hero.
    for (const d of [-1, 1]) {
      for (const sign of [-1, 1]) {
        const arm = d * (r + 3);
        cord(g, ink, tx + arm, ty + 3*sign, tx + d*r, ty, 2);
        cord(g, ink, tx + 3*sign, ty + arm, tx, ty + d*r, 2);
        cord(g, P.f, tx + arm, ty + 3*sign, tx + d*r, ty);
        cord(g, P.f, tx + 3*sign, ty + arm, tx, ty + d*r);
      }
      box(g, P.m, tx + d*r, ty);
      box(g, P.m, tx, ty + d*r);
    }
  }
  put(g,veilSprite(state,i),x,y,false,X,Y);
  if (state === 'dive' || e.hurtT > 0) {
    const color = e.hurtT > 0 ? P.m : P.f;
    for (const d of [-1, 1]) {
      cord(g, color, x + d*7, y - 9, x + d*10, y - 5);
      cord(g, color, x + d*10, y - 5, x + d*9, y + 5);
      cord(g, color, x + d*9, y + 5, x + d*4, y + 12);
    }
  }
  return true;
};

FOES.wk_veil.anim = VEIL_ANIM;
// The frame splits at the sternum. Both halves fall away from the empty halo.
FOES.wk_veil.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= .38) return true;
  const k = deadT / .38, fall = ENV_OPTS.reduceMotion ? 0 : k;
  const x = Math.round(e.x + e.w/2), y = Math.round(e.y + e.h/2);
  const img = veilSprite('spent', 0);
  g.save();
  g.globalAlpha *= 1 - k*k;
  for (const d of [-1, 1]) {
    const u = d < 0 ? 0 : X;
    g.drawImage(img, u, 0, X, H, x - X + u + d*Math.round(16*fall),
      y - Y + Math.round(26*fall*fall), X, H);
  }
  for (let j = 0; j < 16; j++) {
    const a = j * Math.PI/8, r = 12 + fall*9;
    box(g, j % 2 ? brass : gilt, x + Math.cos(a)*r, y - 9 - fall*12 + Math.sin(a)*r, 2);
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_veil', { group: 'foe', file: import.meta.url, hook: 'wk_veil', ...spriteSheet(veilSprite, { watch: 8, stalk: 8, mark: 8, dive: 8, spent: 8 }, { anchor: { x: 48, y: 40, base: 'center' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_veil', (e) => veilPose(e));
