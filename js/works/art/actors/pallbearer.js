// The Pallbearer. The shrine grows out of the spine. Its congregation shares one eye.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { paint, paintPad, P, ink } from '../astra/cast.js';
import { sheet, spriteSheet } from '../actors.js';
import { clampIndex, wrapIndex } from '../../../core/frames.js';
import { posTime } from './pose-clock.js';

const coal = '#25172d', slate = '#41334a', dust = '#746079';
const wine = '#52172c', blood = '#992436', silk = '#d44538', coral = '#ff8061';
const rust = '#613039', brass = '#a75a37', gilt = '#eaab51', sun = '#ffdf8a';
const shade = '#89514a', ivory = '#d9ae80', bone = '#ffe5b0', white = '#fff8d7';
const deep = '#12333f', teal = '#247079', patina = '#66b7aa';
const wave = [0, 1, 2, 1, 0, -1, -2, -1];

function spire(b, x, floor, h) {
  const y = floor - h;
  b.rect(x-3,y+9,7,h-8,ink).rect(x-2,y+9,5,h-9,deep);
  b.poly([x-4,y+10,x,y,x+4,y+10],teal);
  b.line(x,y,x-3,y+9,patina).line(x,y+2,x+2,y+9,deep);
  b.line(x,y-3,x,y+1,gilt).line(x-1,y-2,x+1,y-2,sun);
  b.rect(x-4,y+10,9,2,rust).rect(x-3,y+10,6,1,gilt);
  for (const d of [-1,1]) b.line(x+3*d,y+12,x+3*d,floor,brass);
  b.line(x,y+14,x,floor-2,ink,2).line(x,y+15,x,floor-4,P.h);
  b.set(x,y+15,white);
}

function chapel(b, x, y, wake, beat) {
  for (const d of [-1,1]) {
    spire(b,x+19*d,y+19,31);
    spire(b,x+12*d,y+9,32);
  }
  spire(b,x,y-8,24);
  b.poly([x-17,y+18,x-17,y-3,x-10,y-13,x,y-23,x+10,y-13,x+17,y-3,x+17,y+18],coal);
  for (const d of [-1,1]) {
    for (const [offset,c] of [[0,rust],[1,gilt],[3,deep],[4,patina]]) {
      const w = (17-offset)*d;
      b.line(x,y-23+offset,x+w,y-4,c).line(x+w,y-4,x+w,y+17,c);
    }
    for(let j=0;j<5;j++) {
      const u=x+d*(2+j*3), v=y-21+j*3;
      b.line(u,v,u+d*2,v-4,brass).set(u+d*2,v-4,sun).set(u,v,gilt);
    }
  }
  // A rosette of little bone faces. Leave the centres dark around the iris.
  for(let j=0;j<12;j++) {
    const a=j*Math.PI/6, u=x+Math.round(11*Math.cos(a)), v=y+Math.round(12*Math.sin(a));
    b.oval(u,v,3,4,ink).oval(u,v,2,3,brass).oval(u,v,1,2,deep);
    b.stamp(u-2,v-2,['.aaa.','ahhha','axaxa','.hah.','.xax.'],{a:shade,h:ivory,x:ink});
  }
  b.oval(x,y,10,10,ink).oval(x,y,9,9,gilt).oval(x,y,8,8,rust).oval(x,y,7,7,ink);
  for(const d of [-1,1]) {
    b.line(x+7*d,y,x,y-6,teal).line(x+7*d,y,x,y+6,deep);
    b.line(x+5*d,y-2,x,y-5,patina);
  }
  const h=Math.round(wake*7);
  if(h) {
    b.oval(x,y,7,h,blood).oval(x,y,6,h-1,P.f);
    b.oval(x,y,4,Math.max(0,h-2),sun).oval(x,y,beat>0?1:2,h-1,ink);
    if(h>=5) for(const d of [-1,1]) {
      b.line(x+d*3,y-3,x+d*5,y-4,coral).set(x+d*4,y+2,white);
      b.line(x+d*2,y+3,x+d*4,y+4,silk);
    }
    b.set(x-2,y-1,white).set(x+3,y+1,coral);
  } else b.line(x-6,y,x+6,y,gilt).set(x,y,sun);
  for(let j=-2;j<=2;j++){
    const u=x+j*8,v=y+18-Math.abs(j)*2;
    b.line(u-4,v-2,u,v+2,rust,2).line(u,v+2,u+4,v-2,gilt);
    b.line(u,v+3,u,v+6,brass).set(u,v+6,sun);
  }
}

function arm(b, x, y, wrist, far, raise) {
  const elbow=x-10, joint=y+8-raise, heel=89-raise;
  const mid=far?rust:shade, light=far?shade:ivory;
  b.line(x,y,elbow,joint,ink,9).line(x,y,elbow,joint,mid,6);
  b.line(x-2,y-2,elbow,joint-2,light,2);
  b.line(elbow,joint,wrist,heel,ink,8).line(elbow,joint,wrist,heel,mid,5);
  b.line(elbow,joint-2,wrist,heel-2,light,2).line(elbow,joint+1,wrist,heel+1,coal);
  b.oval(elbow,joint,4,4,rust).oval(elbow,joint,3,3,brass).oval(elbow,joint,2,2,coal);
  b.set(elbow-1,joint-2,sun).set(elbow,joint,gilt);
  b.line(wrist-2,heel-4,wrist-5,heel+1,rust,3).line(wrist-2,heel-4,wrist-5,heel+1,gilt);
  for(let j=3;j>=0;j--) {
    const u=wrist+2+j*3,v=heel-3+j%2;
    b.line(wrist,heel,u,v,ink,4).line(u,v,u+3,heel+4,ink,3);
    b.line(wrist,heel,u,v,mid,2).line(u,v,u+2,heel+2,light);
    b.set(u,v,far?ivory:bone).set(u+3,heel+3,mid).set(u+2,heel+1,light);
  }
}

function head(b,x,y,gape,hot) {
  // Long lower mandible swings from the hinge under the ear.
  b.poly([x-3,y+3,x+19,y+9,x+18,y+11+gape,x+2,y+10+gape,x-5,y+7],ink);
  b.line(x-3,y+5,x+5,y+8+gape,blood,3).line(x+4,y+8+gape,x+15,y+10+gape,silk,2);
  for(let j=0;j<5;j++) {
    const u=x+4+j*3;
    b.line(u,y+6+j,u-1,y+9+gape,shade).set(u,y+7+j,ivory);
  }
  b.line(x-4,y+6,x+4,y+11+gape,shade,3).line(x+4,y+11+gape,x+17,y+11+gape,ivory,2);
  b.line(x+16,y+11+gape,x+20,y+8+gape,bone);
  b.stamp(x-10,y-10,[
    '.....sssaaaaaaaa.......',
    '...ssaaawwwwwwwaa......',
    '..saaawwwaaaaaawwaa....',
    '.saaawaassssaaaaawwa...',
    '.sawaaassxxxssaaaawwa..',
    'saawaasxxxxxxxsaasawa..',
    'saasaaxxxxxxxxxsaaswaa.',
    'asssaxxxtttxxxxsaasawa.',
    'sssaaxxxtftxxxxaaasawa.',
    'ssaasxxxxxxxsaaaaxsawwa',
    '.saasssxxxsaawaaxxsaaaa',
    '..ssaawaaawwaaasssaaaaw',
    '...ssaawwaasssxxxssaaas',
    '....ssaasxxsaaasaaawwas',
    '.....saxx..ssaassaaaaas',
    '......ss....sas..sas.sa',
  ],{a:ivory,w:bone,s:shade,x:ink,t:hot?P.f:wine,f:hot?white:P.h});
  b.poly([x+9,y-5,x+17,y,x+24,y+8,x+24,y+14,x+20,y+9,x+10,y+5],shade);
  b.poly([x+10,y-4,x+17,y+1,x+23,y+8,x+23,y+11,x+18,y+6,x+10,y+3],ivory);
  b.line(x+11,y-4,x+22,y+6,bone).line(x+14,y+2,x+17,y+5,ink);
  b.line(x+8,y,x+11,y+2,ink).set(x+14,y+6,bone);
  b.oval(x-9,y,4,5,rust).oval(x-9,y,3,4,gilt).oval(x-9,y,2,3,ink).set(x-9,y,patina);
}

function frame(state,i) {
  const pulse=wave[i], lift=[0,0.05,0.15,0.34,0.56,0.8,0.96,1];
  const wake=state==='awaken'?lift[i]:state==='cry'?1:state==='sink'?lift[7-i]:0;
  const cry=state==='cry'?[0,4,9,12,10,7,3,0][i]:0;
  const rise=Math.round(16*wake), y=67+pulse-Math.round(rise/3);
  const hx=87+Math.round(5*wake), hy=65+pulse-rise;
  return paintPad(120, 96, { top: 4 }, b => {
    arm(b,75,y+4,93,true,0);
    arm(b,33,y+5,44,true,0);
    b.poly([3,90,14,83,24,y,41,y-11,67,y-4,hx,hy,hx-2,hy+12,74,y+16,53,89,28,91],coal);
    b.poly([4,89,15,82,28,y,40,y-8,61,y,51,y+17,30,86],wine);
    for(let j=0;j<6;j++){
      const x=8+j*4;
      b.line(x,88-j,x+11,80-j*3,blood,2).set(x+1,87-j,silk);
    }
    chapel(b,42,y-24,wake,pulse);
    // A torn velvet pall draped over the back of the chapel.
    b.poly([23,y-16,41,y-7,65,y-17,72,y+1,54,y+16,37,y+9,25,y+15,12,83,19,y+1],wine);
    for(let j=0;j<7;j++){
      const x=22+j*6, v=y-11+Math.min(j,6-j)*2, u=x-10+j*2;
      b.poly([x-2,v,x+3,v,u+2,y+7,u-2,y+13,u,y+3],blood);
      b.line(x,v+1,u,y+5,silk).set(x,v,sun);
      b.line(x-3,v-2,x,v+1,brass).line(x,v+1,x+3,v-2,gilt);
    }
    // Embroidered mourning knots and a torn hem.
    for(let j=0;j<6;j++){
      const x=21+j*6, v=y-5+Math.min(j,6-j)*2;
      b.line(x-2,v,x,v+3,brass).line(x,v+3,x+2,v,gilt).set(x,v+1,wine);
      b.line(x,v+4,x-2,v+8,rust).set(x-2,v+8,sun);
    }
    arm(b,31,y+4,31,false,0);
    b.poly([46,y+3,59,y-12,hx-9,hy-7,hx+1,hy+4,hx-9,hy+13,73,y+15,58,y+16],ink);
    for(let j=0;j<6;j++){
      const x=51+j*5,v=y-5-Math.round(rise*j/6);
      b.line(x,v,x+3,v+11,blood,5).line(x,v,x+3,v+10,coral);
      b.line(x-1,v,x+3,v+3,shade,4).line(x+3,v+3,x+4,v+11,shade,3);
      b.line(x-1,v-1,x+3,v+2,bone).line(x+3,v+3,x+4,v+9,ivory);
      b.line(x+4,v+10,x+1,v+13,shade);
    }
    // Ribs lace across the swollen crop. The near hand passes in front.
    const gut=y+9;
    b.oval(51,gut,14,10,ink).oval(51,gut,12,9,wine);
    for(let j=0;j<5;j++) {
      const x=43+4*j, v=gut+3-j%2*3;
      b.oval(x,v,3,4,blood).oval(x,v,2,3,wine).line(x-2,v,x,v-3,silk).set(x-1,v-2,coral);
    }
    for(let j=0;j<5;j++) {
      const x=39+4*j, v=gut+5-Math.abs(j-2);
      b.line(x,gut-6,x+2,v,ink,4).line(x+2,v,x+6,v+3,ink,3);
      b.line(x,gut-6,x+2,v,shade,2).line(x+2,v,x+6,v+3,shade,2);
      b.line(x,gut-6,x+2,v,ivory).line(x+2,v,x+5,v+2,bone);
      b.set(x,gut-6,sun);
    }
    arm(b,67,y+3,75+Math.round(5*wake),false,Math.round(8*wake));
    // The cowl stretches with the neck, leaving the chest and forearm free.
    b.poly([hx-28,hy+6,hx-22,hy-7,hx-12,hy-15,hx,hy-16,hx+9,hy-10,hx+10,hy-5,hx-8,hy+6,hx-12,hy+17,hx-18,hy+9,hx-27,hy+13],wine);
    b.poly([hx-27,hy+5,hx-16,hy-11,hx-6,hy-15,hx+6,hy-12,hx-10,hy-3,hx-16,hy+9,hx-16,hy],blood);
    b.line(hx-24,hy-2,hx-13,hy-12,silk,2).line(hx-13,hy-12,hx,hy-15,coral);
    b.line(hx-18,hy+2,hx-12,hy-7,silk).line(hx-25,hy+11,hx-16,hy+7,gilt);
    for(let j=0;j<5;j++){
      const x=hx-22+j*3, v=hy-3-j*2;
      b.line(x,v,x-4,v+8,wine).line(x+1,v,x-2,v+5,silk);
      b.set(x,v-1,gilt);
    }
    head(b,hx,hy,cry,wake>0.6);
    for(let j=0;j<10;j++){
      const x=hx-10-Math.round(j*0.35)+Math.round(pulse*j/10);
      b.set(x,hy+4+j,j%2?brass:sun);
    }
    const u=hx-13+pulse,v=hy+16;
    b.oval(u,v,2,3,brass).oval(u,v,1,2,deep).set(u,v-1,P.i);
    b.line(u,v+3,u,v+6,gilt);
  }).outline(ink).canvas();
}

export const STATES = { rest: 6, awaken: 10, cry: 10, sink: 10 };
// The sheet state/frame the Pallbearer draws (shared with the combat hurtbox, hitboxes.js).
export function pallbearerPose(e) {
  if (e.hurtT > 0) return { state: 'cry', frame: 3 };
  const pb = e.pb || { state: 'rest', t: 0 };
  const state = pb.state || 'rest', fps = STATES[state] || 6;
  const n = Math.floor(posTime(pb.t) * fps);
  const frame = state === 'awaken' || state === 'sink' ? clampIndex(n, 8) : wrapIndex(n, 8);
  return { state, frame };
}

const frames=new Map();
export function pallbearerSprite(state,i) {
  const key=state+i;
  if(!frames.has(key)) frames.set(key,frame(state,i));
  return frames.get(key);
}

// The sprite sheet for the art tools (SHEETS in ../actors.js).
// Art without a fight yet: the bestiary (js/works/world/bestiary.js) stands it in its gallery.
sheet('wk_pallbearer', { group: 'foe', file: import.meta.url, hook: 'wk_pallbearer', ...spriteSheet(pallbearerSprite, { rest: 8, awaken: 8, cry: 8, sink: 8 }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_pallbearer', (e) => pallbearerPose(e));
