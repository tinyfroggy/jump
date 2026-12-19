// The hero, redrawn: the Hooded Stalker. A thin, hunched boy in a torn black hood. Nothing of his
// face shows but two ice eyes and the steel respirator the Works bolted over his mouth. A steel
// spine has broken out through the back of his hood, thorned, and cables hang from it with
// glowing plugs. His far arm is still human, bandaged and stained; the near one is a thin steel
// arm. His sword, a long, notched black blade with an ice edge, rides in a scabbard across his
// back with the hilt over his shoulder, and comes out only to cut. Cloth-wrapped shins, a piston at the knee, steel boots.
//
// Presentation only. Every frame is baked once from a small rig (hip, knees, feet, shoulders,
// elbows, hands, head, cables, hood tails) and drawn bottom-centre at the player's feet. The live
// effects (eye streak, sparks, glitch copies) read only the hero state and world.t.
import { HERO, sheet } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { paint, flashed, put, box } from '../astra/cast.js';
import { heroLocator } from '../../b3/b3.js';
import { SWORD } from '../../../tuning.js';
import { clampIndex } from '../../../core/frames.js';
import { POSES, BRACE, choose } from '../../../entities/hero-pose.js';
export { POSES, BRACE, choose };

import { ink, milk, ice } from '../../../core/palette.js';
export { ink };
// The palette: violet-black cloth, gunmetal steel, grey bandages, one dried stain, and ice, the
// hero's own colour (eyes, core, cable lights). Fire never appears on him.
export const C = {
  x: ink, v: '#0e0c18',
  // cloth, darkest to rim light
  c0: '#1c1a2c', c1: '#28253c', c2: '#3a3552', c3: '#57507a', c4: '#7a70a4',
  // steel, dark to glint
  m0: '#252c3a', m1: '#3e4a5e', m2: '#6c7c94', m3: '#b4c2d2',
  // bandages and the stain on them
  b0: '#4a4458', b1: '#6e6680', st: '#4a1a2e',
  // ice: deep, mid, bright, white-hot
  d: '#1a6a78', O: '#2fb8c4', o: ice, w: '#effffe',
};
const W = 60, H = 50, FX = 30; // an 8 px top margin keeps the whole sheathed hilt and its ink inside the canvas
// The rigs below are written on a small 40x32 grid (feet on row 31); K scales them up to this one.
const K = 1.6;
const gx = u => Math.round(FX + (u - 20) * K), gy = v => H - 1 - Math.floor((31 - v) * K);
const P2 = ([u, v]) => [gx(u), gy(v)];
const clampX = x => Math.max(2, Math.min(W - 3, x));

// A part drawn on its own and outlined before it is laid over the figure, so overlaps keep a
// pixel of ink between them.
function layer(b, fn) {
  const p = paint(W, H, fn).outline(ink);
  for (let i = 0; i < p.px.length; i++) if (p.px[i]) b.px[i] = p.px[i];
}
const lerp = (a, b, k) => a + (b - a) * k;
function limb(b, pts, c, size, hl) {
  for (let i = 1; i < pts.length; i++) b.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], c, size);
  if (hl) for (let i = 1; i < pts.length; i++) b.line(pts[i - 1][0], pts[i - 1][1] - 1, pts[i][0], pts[i][1] - 1, hl);
}
// A cable hanging between two points, sagging; every fourth link lit.
function cable(b, x0, y0, x1, y1, sag, phase) {
  let px = x0, py = y0;
  for (let t = 1; t <= 12; t++) {
    const u = t / 12, x = Math.round(lerp(x0, x1, u)), y = Math.round(lerp(y0, y1, u) + Math.sin(u * Math.PI) * sag);
    b.line(px, py, x, y, C.m0, 1);
    if ((t + phase) % 4 === 0) b.set(x, y, C.d);
    px = x; py = y;
  }
  b.rect(x1, y1, 2, 2, C.m1).set(x1, y1, C.m2).set(x1, y1 + 2, C.O);
}
function boot(b, x, y, steel) {
  b.poly([x - 2, y - 2, x + 2, y - 2, x + 4, y, x - 2, y], steel ? C.m1 : C.m0);
  b.line(x - 2, y, x + 3, y, steel ? C.m1 : C.m0).line(x - 1, y - 1, x + 2, y - 1, steel ? C.m2 : C.m1);
  if (steel) b.set(x + 3, y, C.m3);
}

// One frame from a rig. r: { hip, lean, legs: [far, near] = { k, f }, arms: [far, near] =
// { e, h }, head: calm | snarl | dark, hd: [dx, dy], cab: [[dx, dy]...], tail: [dx, dy], core: 0..2, phase }
function figure(r, sheathed = true) {
  const b = paint(W, H, () => {});
  const phase = r.phase || 0;
  const [hx, hy] = P2(r.hip), lean = Math.round((r.lean || 0) * K);
  const sx = hx + lean + 1, sy = hy - 8;                         // the near shoulder
  const fx = sx + 4 + Math.round((r.hd?.[0] || 0) * K), fy = sy - 7 + Math.round((r.hd?.[1] || 0) * K); // face centre
  const [ab, af] = r.arms.map(a => ({ e: P2(a.e), h: P2(a.h) }));
  const [lb, lf] = r.legs.map(l => ({ k: P2(l.k), f: P2(l.f) }));
  const cab = (r.cab || [[-3, 2], [-5, 5], [-6, 9]]).map(([u, v]) => [Math.round(u * K), Math.round(v * K)]);
  const tail = r.tail || [-4, 5], tip = cab[cab.length - 1];
  // the spine: five vertebrae down the curve of the back
  const top = [fx - 7, fy + 3], low = [hx - 3, hy - 2];
  const verts = [0, 1, 2, 3, 4].map(k => [Math.round(lerp(top[0], low[0], k / 4)) - (k === 1 || k === 2 ? 1 : 0), Math.round(lerp(top[1], low[1], k / 4))]);

  // 1. hood tails, torn, streaming behind
  layer(b, l => {
    const [tx, ty] = [clampX(fx - 9 + Math.round(tip[0] * .9)), fy + Math.round(tip[1] * .5)];
    l.poly([fx - 6, fy - 5, fx - 9, fy - 2, clampX(tx), ty, fx - 9, fy + 2, clampX(tx + 3), ty + 4, fx - 7, fy + 5], C.c0);
    l.line(fx - 7, fy - 4, clampX(tx + 1), ty, C.c1);
  });
  // 2. cables from the spine, with plugs
  layer(b, l => {
    for (let k = 0; k < 3; k++) {
      const [vx, vy] = verts[k + 1], ex = clampX(vx - 2 + Math.round(tip[0] * (.35 + .12 * k))), ey = Math.min(H - 4, vy + Math.max(4 + k * 2, Math.round(tip[1] * .6) + 3 + k * 2));
      cable(l, vx - 1, vy, ex, ey, 1 + k, phase + k);
    }
  });
  // 3. the far leg in shadow, wrapped shin, dark boot
  layer(b, l => {
    limb(l, [[hx - 1, hy], lb.k, [lb.f[0], lb.f[1] - 2]], C.c0, 2);
    for (let k = 1; k < 4; k++) { const y = Math.round(lerp(lb.k[1], lb.f[1] - 2, k / 4)), x = Math.round(lerp(lb.k[0], lb.f[0], k / 4)); l.set(x, y, C.b0).set(x + 1, y, C.b0); }
    boot(l, lb.f[0], lb.f[1], false);
  });
  // 4. the far arm: human, bandaged, a stain on the wraps
  layer(b, l => {
    limb(l, [[sx - 3, sy + 1], ab.e, ab.h], C.c1, 2);
    for (let k = 1; k < 4; k++) { const x = Math.round(lerp(ab.e[0], ab.h[0], k / 4)), y = Math.round(lerp(ab.e[1], ab.h[1], k / 4)); l.set(x, y, k % 2 ? C.b1 : C.b0); }
    const mx = Math.round(lerp(ab.e[0], ab.h[0], .5)), my = Math.round(lerp(ab.e[1], ab.h[1], .5));
    l.set(mx + 1, my, C.st);
    l.rect(ab.h[0], ab.h[1], 2, 2, C.b1).set(ab.h[0], ab.h[1] + 2, C.b0);
  });
  // 5. the torn coat skirt
  layer(b, l => {
    const bx = clampX(hx - 3 + Math.round(tail[0] * K)), by = Math.min(H - 3, hy + 3 + Math.round(tail[1] * K * .5));
    l.poly([hx - 4, hy - 4, hx + 3, hy - 3, hx + 4, hy + 4, hx + 1, hy + 2, hx - 1, hy + 6, hx - 3, hy + 3, bx, by, hx - 5, hy + 1, bx + 1, by - 3, hx - 6, hy - 2], C.c1);
    l.line(hx - 3, hy - 2, bx + 1, by - 1, C.c2).line(hx + 2, hy - 2, hx + 3, hy + 3, C.c2);
  });
  // 6. the near leg: cloth thigh, steel knee piston, wrapped shin, steel boot
  layer(b, l => {
    limb(l, [[hx + 1, hy], lf.k], C.c2, 2, C.c3);
    limb(l, [lf.k, [lf.f[0], lf.f[1] - 2]], C.c2, 2);
    for (let k = 1; k < 4; k++) { const y = Math.round(lerp(lf.k[1], lf.f[1] - 2, k / 4)), x = Math.round(lerp(lf.k[0], lf.f[0], k / 4)); l.set(x, y, C.b1).set(x + 1, y - 1, C.b0); }
    l.rect(lf.k[0], lf.k[1] - 1, 2, 3, C.m1).set(lf.k[0], lf.k[1] - 1, C.m3).set(lf.k[0] + 1, lf.k[1] + 1, C.m2);
    boot(l, lf.f[0], lf.f[1], true);
  });
  // 7. the torso: narrow, hunched forward, two straps and a buckle, the core under the straps
  layer(b, l => {
    l.poly([sx - 5, sy - 1, sx + 2, sy - 2, sx + 4, sy + 2, hx + 3, hy - 1, hx - 3, hy, Math.round((sx + hx) / 2) - 5, Math.round((sy + hy) / 2)], C.c1);
    l.line(sx + 2, sy - 1, sx + 4, sy + 2, C.c3).line(sx + 4, sy + 3, hx + 3, hy - 2, C.c2);
    const my = Math.round((sy + hy) / 2);
    l.line(hx - 3, my, hx + 3, my - 1, C.m0).line(hx - 3, my + 3, hx + 3, my + 2, C.m0);
    l.rect(hx, hy - 2, 3, 2, C.m1).set(hx + 1, hy - 2, C.m2);
    const lit = r.core ?? 1, cx = hx + 1 + Math.round(lean * .5), cy = my - 3;
    l.rect(cx, cy, 2, 2, C.d).set(cx, cy, lit > 1 ? C.w : lit < 1 ? C.d : C.o).set(cx + 1, cy, lit < 1 ? C.d : C.O);
    b.core = [cx, cy];
  });
  // 7b. the scabbard across his back: dark leather, steel bands, an ice-lit chape at the tip, a
  //     steel throat at the mouth. It hangs from behind his head down and back past the hip, and
  //     while it holds the sword the hilt sticks up above the hood.
  const mouth = [fx - 6, fy - 5], chape = [clampX(hx - 12), Math.min(H - 6, hy + 2)];
  layer(b, l => {
    l.line(mouth[0], mouth[1], chape[0], chape[1], C.m0, 3);
    const n = Math.hypot(chape[0] - mouth[0], chape[1] - mouth[1]);
    for (let d = 2; d < n - 2; d += 4) { const x = Math.round(lerp(mouth[0], chape[0], d / n)), y = Math.round(lerp(mouth[1], chape[1], d / n)); l.set(x - 1, y, C.m2).set(x, y, C.m1).set(x + 1, y, C.m1); }
    l.rect(mouth[0] - 1, mouth[1] - 1, 3, 2, C.m1).set(mouth[0], mouth[1] - 1, C.m3);
    l.rect(chape[0] - 1, chape[1] - 1, 3, 2, C.m1).set(chape[0], chape[1], C.O).set(chape[0], chape[1] + 1, C.o);
    if (!sheathed) return;
    let ux = mouth[0] - chape[0], uy = mouth[1] - chape[1]; const un = Math.hypot(ux, uy) || 1; ux /= un; uy /= un;
    const at = d => [Math.round(mouth[0] + ux * d), Math.round(mouth[1] + uy * d)];
    const [g0, g1] = at(4);
    l.line(g0 - 2, g1 + 1, g0 + 2, g1 - 1, C.m1).set(g0 + 2, g1 - 1, C.m3).set(g0, g1, C.O);  // guard with its ice stone
    for (let d = 5; d <= 10; d++) { const [x, y] = at(d); l.set(x, y, d % 2 ? C.b1 : C.b0).set(x + 1, y, C.b0); } // wrapped grip
    const [p0, p1] = at(11); l.rect(p0, p1 - 1, 2, 2, C.m2).set(p0, p1 - 1, C.m3);         // pommel
  });
  // 8. the steel spine, breaking out through the back, thorned
  layer(b, l => {
    verts.forEach(([x, y], k) => {
      l.rect(x - 1, y - 1, 3, 2, C.m1).line(x - 1, y - 1, x + 1, y - 1, C.m2).set(x, y - 1, C.m3);
      if (k % 2) l.set(x + 1, y, C.O);
      const len = [3, 4, 4, 3, 2][k], tx = clampX(x - 1 - len), ty = y - Math.round(len * .8);
      l.line(x - 1, y - 1, tx, ty, C.m2).set(tx, ty, C.m3);
    });
  });
  // 9. the hood: a cowl pulled forward over the face, a rim of cold light on its crown
  layer(b, l => {
    l.poly([fx - 7, fy - 4, fx - 3, fy - 8, fx + 2, fy - 7, fx + 5, fy - 3, fx + 5, fy + 2, fx + 2, fy + 5, fx - 4, fy + 6, fx - 8, fy + 3, fx - 9, fy - 1], C.c1);
    l.line(fx - 3, fy - 7, fx + 1, fy - 6, C.c3).line(fx + 2, fy - 6, fx + 4, fy - 3, C.c4).line(fx + 5, fy - 2, fx + 5, fy + 1, C.c3);
    l.line(fx - 7, fy - 3, fx - 8, fy + 2, C.c2).line(fx - 3, fy - 5, fx - 5, fy + 4, C.c0).line(fx - 1, fy - 6, fx - 2, fy - 3, C.c0);
    l.line(fx - 1, fy - 4, fx + 3, fy - 4, C.c2).line(fx - 2, fy - 3, fx - 2, fy + 3, C.c2);         // the lip of the opening
    l.set(fx - 4, fy + 7, C.c1).set(fx + 1, fy + 6, C.c1);                                             // ragged hem
  });
  // 10. the face: pure shadow, two ice eyes, the steel respirator
  const head = r.head || 'calm';
  layer(b, l => {
    l.poly([fx - 1, fy - 3, fx + 3, fy - 3, fx + 4, fy, fx + 3, fy + 3, fx - 1, fy + 3, fx - 2, fy], C.v);
    const hot = head === 'snarl', dim = head === 'dark';
    l.set(fx - 1, fy - 1, dim ? C.v : C.d).set(fx, fy - 1, dim ? C.d : hot ? C.o : C.O);              // far eye, a slit
    l.set(fx + 2, fy - 1, dim ? C.d : hot ? C.w : C.o).set(fx + 3, fy - 1, dim ? C.v : C.O);          // near eye
    if (!dim) l.set(fx + 2, fy - 2, hot ? C.o : C.d).set(fx + 2, fy, C.d);
    if (hot) l.set(fx + 1, fy - 1, C.O).set(fx - 2, fy - 1, C.d);
    l.rect(fx - 1, fy + 1, 5, 2, C.m1).line(fx - 1, fy + 1, fx + 3, fy + 1, C.m2).set(fx + 3, fy + 1, C.m3);
    l.set(fx + 1, fy + 2, ink).set(fx + 3, fy + 2, ink).set(fx, fy + 3, C.m0);
  });
  // 11. the near arm: a steel pauldron, a thin steel arm with an ice vein, three blade fingers
  layer(b, l => {
    l.rect(sx, sy - 1, 3, 2, C.m0).line(sx, sy - 1, sx + 2, sy - 1, C.m1).set(sx + 1, sy - 1, C.m2);
    limb(l, [[sx + 1, sy + 1], af.e], C.m1, 2);
    limb(l, [af.e, af.h], C.m1, 2, C.m2);
    l.rect(af.e[0] - 1, af.e[1] - 1, 3, 3, C.m0).set(af.e[0], af.e[1], C.O);
    const mx = Math.round(lerp(af.e[0], af.h[0], .6)), my = Math.round(lerp(af.e[1], af.h[1], .6));
    l.set(mx, my + 1, C.d);
    l.rect(af.h[0] - 1, af.h[1] - 1, 3, 3, C.m1).set(af.h[0], af.h[1] - 1, C.m3).set(af.h[0] + 1, af.h[1], C.m2).set(af.h[0] - 1, af.h[1] + 1, C.m0);   // the fist on the hilt
  });
  // A cold rim light along every top edge, so the dark figure keeps its shape on dark walls.
  const rim = { [C.c0]: C.c1, [C.c1]: C.c2, [C.c2]: C.c3, [C.c3]: C.c4, [C.m0]: C.m1, [C.m1]: C.m2 };
  const lift = [];
  for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
    const v = b.get(x, y);
    if (v && rim[v] && b.get(x, y - 1) === ink && !b.get(x, y - 2)) lift.push(x, y, rim[v]);
  }
  for (let i = 0; i < lift.length; i += 3) b.set(lift[i], lift[i + 1], lift[i + 2]);
  b.meta = { optic: [fx + 2, fy - 1], hand: af.h, core: b.core, mouth };
  return b;
}

// ---- the rigs ---------------------------------------------------------------------------------
// Written on a 40x32 grid (feet on row 31, the hip on row 24); figure() scales it by K.
const S = (x, y) => [x, y];
const FX0 = 20;   // the small grid's centre column
const stand = (o = {}) => ({
  hip: [FX0, 24], lean: 0, head: 'calm',
  legs: [{ k: S(18, 27), f: S(17, 31) }, { k: S(22, 27), f: S(22, 31) }],
  arms: [{ e: S(17, 22), h: S(16, 24) }, { e: S(23, 22), h: S(25, 24) }],
  cab: [[-3, 2], [-5, 5], [-6, 9]], tail: [-4, 5], ...o,
});

const RIG = {
  // Breathing: the chest lifts, the core brightens on the in-breath, cables and coat sway.
  idle: i => {
    const up = [0, 0, 1, 1, 1, 1, 0, 0][i], sway = [0, 0, 1, 1, 2, 2, 1, 1][i];
    return stand({
      hip: [FX0, 24], hd: [0, -up], core: i === 3 || i === 4 ? 2 : i === 0 || i === 7 ? 0 : 1, phase: i >> 1,
      head: i === 6 ? 'dark' : 'calm',
      arms: [{ e: S(17, 22 - up), h: S(16, 24 - up) }, { e: S(23, 22 - up), h: S(25, 24 - up) }],
      cab: [[-3, 2], [-5 - (sway >> 1), 5], [-6 - sway, 9 - (sway >> 1)]], tail: [-4 - (sway >> 1), 5],
    });
  },
  // Eight-frame stride: contact, down, pass, up, for each foot. The gauntlet stays forward (it
  // carries the weapon); the human arm swings against the near leg.
  run: i => {
    const L = [
      [S(24, 27), S(27, 31), S(17, 27), S(13, 29)],
      [S(24, 28), S(25, 31), S(16, 27), S(14, 28)],
      [S(22, 27), S(21, 31), S(18, 26), S(17, 27)],
      [S(22, 26), S(18, 30), S(20, 26), S(22, 28)],
      [S(17, 27), S(13, 29), S(24, 27), S(27, 31)],
      [S(16, 27), S(14, 28), S(24, 28), S(25, 31)],
      [S(18, 26), S(17, 27), S(22, 27), S(21, 31)],
      [S(20, 26), S(22, 28), S(22, 26), S(18, 30)],
    ][i];
    const bob = [0, 1, 0, -1, 0, 1, 0, -1][i], sw = [-2, -1, 0, 1, 2, 1, 0, -1][i];
    return {
      hip: [FX0, 24 + bob], lean: 2, head: 'calm', phase: i,
      legs: [{ k: L[2], f: L[3] }, { k: L[0], f: L[1] }],
      arms: [{ e: S(19 - sw, 22 + bob), h: S(19 - sw * 2, 24 + bob) }, { e: S(25, 22 + bob), h: S(27, 23 + bob) }],
      cab: [[-4, 1], [-8, 2 + (i % 2)], [-11, 3 - (i % 4 > 1 ? 1 : 0)]], tail: [-7, i % 2 ? 0 : 2],
    };
  },
  push: () => ({
    hip: [FX0, 22], lean: 1, head: 'snarl', core: 2,
    legs: [{ k: S(18, 26), f: S(16, 30) }, { k: S(22, 26), f: S(21, 31) }],
    arms: [{ e: S(16, 19), h: S(15, 16) }, { e: S(24, 19), h: S(26, 16) }],
    cab: [[-2, 3], [-3, 7], [-4, 11]], tail: [-3, 7],
  }),
  jump: i => ({
    hip: [FX0, 22], lean: 1, head: 'calm', phase: i,
    legs: [{ k: S(18, 26), f: S(17, 30) }, { k: S(23, 24), f: S(22, 28) }],
    arms: [{ e: S(16, 19), h: S(15, 17 + i) }, { e: S(24, 20), h: S(26, 21) }],
    cab: [[-2, 3], [-4, 6 + i], [-5, 10 + i]], tail: [-3, 6 + i],
  }),
  apex: () => ({
    hip: [FX0, 22], lean: 0, head: 'calm',
    legs: [{ k: S(17, 25), f: S(17, 29) }, { k: S(23, 24), f: S(25, 28) }],
    arms: [{ e: S(15, 19), h: S(13, 20) }, { e: S(24, 19), h: S(27, 20) }],
    cab: [[-4, 0], [-7, -1], [-10, 0]], tail: [-5, 1],
  }),
  fall: i => ({
    hip: [FX0, 22], lean: -1, head: 'calm', hd: [0, 1], phase: i,
    legs: [{ k: S(17, 26), f: S(16, 30) }, { k: S(23, 26), f: S(23, 30) }],
    arms: [{ e: S(15, 18), h: S(13, 15 + i) }, { e: S(25, 18), h: S(27, 16 - i) }],
    cab: [[-3, -2], [-5, -3 + i], [-8, -4 + i]], tail: [-4, -2 - i],
  }),
  land: () => stand({
    hip: [FX0, 27], lean: 2, head: 'calm', hd: [0, 1], core: 2,
    legs: [{ k: S(16, 28), f: S(16, 31) }, { k: S(25, 28), f: S(23, 31) }],
    arms: [{ e: S(17, 26), h: S(19, 29) }, { e: S(25, 26), h: S(27, 29) }],
    cab: [[-4, 0], [-7, 1], [-10, 0]], tail: [-6, 0],
  }),
  recover: () => stand({
    hip: [FX0, 25], lean: 1,
    legs: [{ k: S(17, 28), f: S(16, 31) }, { k: S(23, 28), f: S(23, 31) }],
    arms: [{ e: S(16, 23), h: S(16, 26) }, { e: S(24, 23), h: S(26, 25) }],
    cab: [[-3, 1], [-6, 4], [-8, 7]], tail: [-5, 3],
  }),
  // Hanging on a wall (the near side touches it): the claw dug into the plate, boots braced.
  wall: i => ({
    hip: [FX0 - 1, 23], lean: 1, head: 'snarl', phase: i,
    legs: [{ k: S(22, 26), f: S(22, 30) }, { k: S(23, 27), f: S(24, 29) }],
    arms: [{ e: S(17, 20), h: S(16, 23) }, { e: S(24, 16), h: S(25, 14 + i) }],
    claw: [[2, -1], [2, 1]],
    cab: [[-3, -2], [-5, -4 - i], [-7, -5]], tail: [-3, -3 + i],
  }),
  hook: i => ({
    hip: [FX0, 23], lean: 2, head: 'snarl', core: 2, phase: i,
    legs: [{ k: S(17, 27), f: S(14, 30) }, { k: S(22, 27), f: S(19, 30) }],
    arms: [{ e: S(17, 20), h: S(14, 22) }, { e: S(25, 16), h: S(28, 13) }],
    claw: [[1, -2], [2, -1]],
    cab: [[-4, 1], [-8, 1 + i], [-12, 2 - i]], tail: [-7, 1 + i],
  }),
  // The dash: flattened forward, the far leg trailing, the gauntlet leading.
  dash: i => ({
    hip: [FX0 - 2, 24], lean: 5, head: 'snarl', core: 2, phase: i,
    legs: [{ k: S(15, 26), f: S(10, 27) }, { k: S(21, 27), f: S(17, 29) }],
    arms: [{ e: S(17, 22), h: S(13, 23) }, { e: S(27, 20), h: S(31, 20) }],
    cab: [[-5, 0], [-10, 0 + i], [-15, 1 - i]], tail: [-10, i ? 0 : 1],
  }),
  brace: () => stand({
    hip: [FX0 - 1, 26], lean: -1, head: 'snarl', core: 2,
    legs: [{ k: S(16, 28), f: S(14, 31) }, { k: S(23, 28), f: S(24, 31) }],
    arms: [{ e: S(15, 23), h: S(13, 25) }, { e: S(19, 22), h: S(17, 21) }],
    cab: [[-3, 2], [-5, 5], [-7, 8]], tail: [-4, 4],
  }),
  // The cut: wound back, the gauntlet swept through, then the follow-through.
  cut: i => ({
    hip: [FX0 + [0, 1, 1][i], 25], lean: [1, 3, 2][i], head: 'snarl', core: 2, phase: i,
    legs: [{ k: S(16, 28), f: S(14, 31) }, { k: S(24, 28), f: S(25, 31) }],
    arms: [{ e: S(16, 23), h: S(14, 26) }, [{ e: S(26, 18), h: S(29, 16) }, { e: S(27, 21), h: S(31, 21) }, { e: S(26, 23), h: S(29, 26) }][i]],
    claw: [[2, -1], [2, 1]],
    cab: [[-4, 1], [-7, 2 - i], [-10, 3 - 2 * i]], tail: [-6, 2 - i],
  }),
  hit: () => ({
    hip: [FX0 - 2, 23], lean: -3, head: 'snarl', core: 2,
    legs: [{ k: S(17, 27), f: S(16, 31) }, { k: S(22, 28), f: S(23, 31) }],
    arms: [{ e: S(14, 16), h: S(12, 14) }, { e: S(23, 17), h: S(26, 15) }],
    cab: [[1, 2], [2, 5], [4, 7]], tail: [2, 3],
  }),
  recoil: i => ({
    hip: [FX0 - 2, 24], lean: -2, head: i ? 'dark' : 'snarl', core: 0, hd: [0, i],
    legs: [{ k: S(17, 28), f: S(15, 31) }, { k: S(22, 28), f: S(23, 31) }],
    arms: [{ e: S(14, 19), h: S(13, 22) }, { e: S(23, 20), h: S(24, 23) }],
    cab: [[-2, 2], [-3, 5], [-3, 9]], tail: [-3, 4],
  }),
  // At a rest lamp: down on one knee, gauntlet on the floor, the optic dimmed, the core slow.
  rest: i => ({
    hip: [FX0 - 1, 28], lean: 2, head: i % 4 === 2 ? 'dark' : 'calm', hd: [0, i % 4 < 2 ? 1 : 2], core: i % 4 === 1 ? 2 : 0, phase: i >> 1,
    legs: [{ k: S(16, 30), f: S(13, 31) }, { k: S(24, 27), f: S(24, 31) }],
    arms: [{ e: S(18, 28), h: S(21, 29) }, { e: S(26, 26), h: S(27, 30) }],
    cab: [[-3, 2], [-5, 4], [-8, 5]], tail: [-5, 2],
  }),
};

// Death and the hazard strike: the rig falls apart (head drops, cables go slack, the core
// gutters), drawn from the same parts.
const FALL = [
  () => RIG.hit(),
  () => ({ ...RIG.recoil(1), hip: [FX0 - 2, 26] }),
  () => ({
    hip: [FX0 - 3, 29], lean: -4, head: 'dark', core: 0, hd: [0, 2],
    legs: [{ k: S(19, 30), f: S(22, 31) }, { k: S(22, 29), f: S(27, 31) }],
    arms: [{ e: S(14, 27), h: S(11, 30) }, { e: S(21, 28), h: S(25, 30) }],
    cab: [[-2, 2], [-4, 3], [-6, 3]], tail: [3, 1],
  }),
  () => ({
    hip: [FX0 - 4, 30], lean: -6, hd: [-1, 6], head: 'dark', core: 0,
    legs: [{ k: S(20, 31), f: S(24, 31) }, { k: S(23, 30), f: S(28, 31) }],
    arms: [{ e: S(12, 30), h: S(9, 30) }, { e: S(20, 30), h: S(24, 30) }],
    cab: [[-2, 0], [-3, 1], [-4, 1]], tail: [3, 0],
  }),
];

// The pixel buffer of one frame (node-safe; the export and the tests read it).
// armed: the sword is out (in his hand), so the scabbard on his back is empty.
// Any index (fractional, negative, NaN, huge) lands on a real frame of the pose (ANIM-4).
export function heroBits(state, i = 0, armed = state === 'cut') {
  if (state === 'death') return figure(FALL[clampIndex(i, FALL.length)](), !armed);
  const rig = RIG[state] || RIG.idle;
  return figure(rig(clampIndex(i, POSES[state] || 1)), !armed);
}

// ---- baked canvases and the hook ----------------------------------------------------------------
const cache = new Map();
// heroSprite(state, i) / heroSprite(state, i, 'flash' | 'ghost'): the baked canvas. 'flash' is
// the shared hit flash (ink stays, everything else milk); 'ghost' an ice silhouette for afterimages.
// armed: the sword in his hand and the scabbard empty (while he slashes).
// Bake the 60x44 design at the drawn size (30x22) once, sampling every second pixel (the same
// pixels the old 0.5x draw sampled with smoothing off), then re-ink the drawn silhouette so the
// half-scale sampling never drops the 1 px outline. The hero is drawn 1:1 from this canvas.
export const HERO_W = 30, HERO_H = 26; // rows 0..24 sample the design; row 25 holds the restored sole outline
function drawnBits(b, kind) {
  const d = paint(HERO_W, HERO_H, () => {});
  for (let y = 0; y < 25; y++) for (let x = 0; x < HERO_W; x++) {
    const c = b.get(x * 2, y * 2);
    if (c) d.set(x, y, c);
  }
  return d.outline(kind === 'ghost' ? '#14697d' : ink);
}
export function heroSprite(state, i = 0, kind = '', armed = state === 'cut') {
  const key = `${state}|${i}|${kind}|${armed ? 1 : 0}`;
  let cv = cache.get(key);
  if (!cv) {
    const b = heroBits(state, i, armed);
    const out = kind === 'flash' ? flashed(b) : kind === 'ghost' ? b.clone().map(c => (c === ink ? '#14697d' : C.O)) : b;
    cv = drawnBits(out, kind).canvas();
    cv.meta = b.meta;
    cache.set(key, cv);
  }
  return cv;
}
// Extra sprites HERO.draw asks for beyond the sheet's body frames: the hit flash and the dash
// afterimage ghosts. The sword cut owns the body while a dash+slash runs (ANIM-6), so the ghost
// poses must include 'cut' too (R-ANIM-5). Warmed by warmSheet()/idle slices with the body frames.
function warmHeroExtra(state, i) {
  // Only the ghost pose/armed combinations HERO.draw can request while h.pose is 'dash':
  // unarmed brace/dash (a dash without a slash) and armed brace/cut (a live slash). An armed
  // dash or unarmed cut can never be chosen (choose() picks brace/cut whenever h.slash exists),
  // so they are not baked. choose() checks the hurt (and a hazard fade) before the slash, so a
  // hit taken mid-dash, or a sword dash started during the i-frames, draws hit/recoil ghosts,
  // with or without a live slash (R-ART-ACTORS-1, round 7). choose() checks the rest menu
  // first of all, so a dash still running when the rest menu opens draws rest ghosts, armed or
  // not (R-ANIM-21).
  if (state === 'brace' || state === 'hit' || state === 'recoil' || state === 'rest') for (const armed of [false, true]) heroSprite(state, i, 'ghost', armed);
  else if (state === 'dash') heroSprite(state, i, 'ghost', false);
  else if (state === 'cut') heroSprite(state, i, 'ghost', true);
  if (state === 'hit') for (const armed of [false, true]) heroSprite('hit', 0, 'flash', armed);
  if (state === 'idle' && i === 0) blade(); // the held blade bakes with the cast (SPRITE-1)
}

const calm = () => ENV_OPTS.reduceMotion;
const fxOff = () => ENV_OPTS.reduceMotion || ENV_OPTS.particles === 'off' || ENV_OPTS.particles === false;
// A repeatable hash of a time step and a salt (no Math.random in drawing).
const hash = (n, s) => { let v = (n * 374761393 + s * 668265263) | 0; v = (v ^ (v >>> 13)) * 1274126177; return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };

// choose (which baked frame the hero state shows) lives in js/entities/hero-pose.js so the combat hurtbox
// reads the same pose and frame as the drawing.

// Small live effects around the baked frame.
function sparks(g, x, y, t, n, dir = 1) {
  for (let k = 0; k < n; k++) {
    const age = (t * 9 + k / n) % 1, seed = Math.floor(t * 9 + k / n) * 7 + k;
    const vx = (hash(seed, 1) * 2 - 1) * 6 + dir * 3, vy = -2 - hash(seed, 2) * 5;
    const px = x + vx * age * 2, py = y + vy * age * 2 + 12 * age * age;
    box(g, ink, px - 1, py - 1, 3, 3);
    box(g, age < .4 ? milk : C.o, px, py);
  }
}
function scuff(g, mark, landing) {
  if (!mark || fxOff()) return;
  const k = mark.t / .15;
  g.save();
  g.globalAlpha = 1 - k * k;
  for (const side of [-1, 1]) {
    const x = mark.x + side * (4 + k * (landing ? 12 : 7)), y = mark.y - 1 - 4 * k * (1 - k) * (landing ? 3 : 5);
    box(g, '#4a5269', x, y, 2 * side, 2);
    box(g, C.m2, x, y);
    if (ENV_OPTS.particles !== 'reduced') {
      box(g, C.O, x - 3 * side, y - 2 - k * 3, side, 1);
      box(g, '#66748a', x + 2 * side, mark.y - 1, (4 - k * 4) * side);
    }
  }
  g.restore();
}

// ---- the sword ---------------------------------------------------------------------------------
// His blade, baked pointing right with the grip at (GRIP_X, GRIP_Y): a pommel, a wrapped grip, a
// guard with an ice stone, then a long black blade with a notched spine and a cold ice edge.
const BLADE_L = 22, GRIP_X = 3, GRIP_Y = 3;
export function bladeBits() {
  return paint(28, 7, b => {
    b.rect(1, 3, 2, 1, C.m2).set(1, 3, C.m3);                                   // pommel
    b.rect(3, 3, 3, 1, C.b0).set(4, 3, C.b1);                                   // wrapped grip
    b.rect(6, 1, 2, 5, C.m1).set(6, 1, C.m3).set(7, 5, C.m0).set(6, 3, C.O).set(7, 3, C.o); // guard
    for (let x = 8; x < 8 + BLADE_L - 4; x++) {
      b.set(x, 2, C.m2).set(x, 3, C.m0).set(x, 4, x > 9 ? C.O : C.m1);         // spine, flat, edge
      if (x % 3 === 0 && x < 20) b.set(x, 1, C.m1);                             // notches on the spine
    }
    b.set(10, 3, C.m1).set(14, 3, C.m1).set(18, 3, C.d);                        // fuller marks
    b.line(26 - 4, 2, 25, 3, C.m2).line(26 - 4, 4, 25, 3, C.O).set(25, 3, C.o); // the tip
    b.set(13, 4, C.o).set(20, 4, C.o);                                           // glints on the edge
  }).outline(ink);
}
let BLADE = null;
const blade = () => BLADE || (BLADE = bladeBits().canvas());
// Draws the drawn blade with its grip at (x, y). ang is the angle on screen of a right-facing hero;
// dir mirrors it.
function swing(g, x, y, ang, dir) {
  g.save();
  g.translate(x, y);
  if (dir < 0) g.scale(-1, 1);
  g.rotate(ang);
  g.drawImage(blade(), -GRIP_X, -GRIP_Y);
  g.restore();
}
// The blade's angle while he slashes: aimed, and sweeping through the cut.
// at: the point of the slash to read (0..1), the live one when left out.
function bladeAngle(h, pose, dir, at) {
  const sl = h.slash;
  if (sl && sl.ang != null) {
    const k = at ?? Math.max(0, Math.min(1, (sl.t || 0) / SWORD.slashTime)), sd = sl.flip ? -1 : 1;
    const a = sl.ang + sd * SWORD.sweep * (2 * k - 1);
    return dir < 0 ? Math.PI - a : a;     // a world angle, put into the hero's facing
  }
  return 0;
}
// The slash trail: an ice crescent swept by the blade from where the cut began to where the blade
// is now, brightest at the blade and fading behind it, traced at the blade's own length.
function trail(g, x, y, h, pose, dir) {
  const sl = h.slash;
  if (!sl || sl.ang == null) return;
  const now = Math.max(0, Math.min(1, (sl.t || 0) / SWORD.slashTime)), from = Math.max(0, now - .75);
  const steps = Math.max(4, Math.ceil(SWORD.sweep * 2 * (now - from) * (BLADE_L + 2) * 1.5));   // about a step per pixel of the rim
  g.save();
  for (let j = 0; j <= steps; j++) {
    const k = from + (now - from) * (j / steps), a = bladeAngle(h, pose, dir, k), c = Math.cos(a) * dir, s = Math.sin(a);
    const age = 1 - j / steps;                       // 0 at the blade, 1 at the start of the cut
    g.globalAlpha = Math.max(0, .95 - age * .8) * (1 - now * .5);
    for (let r = BLADE_L - 8; r <= BLADE_L + 1; r++) {
      const edge = r >= BLADE_L - 1, inner = r < BLADE_L - 5;
      if (inner && age > .5) continue;
      box(g, edge ? (age < .3 ? C.w : C.o) : inner ? C.d : C.O, Math.round(x + c * r), Math.round(y + s * r));
    }
  }
  g.restore();
}
HERO.blade = true;   // the hero draws his own sword; renderSword skips its generic blade

// The design is 60x44 on paper and baked at half that (30x22) as the drawn size: the same ~18 px
// Hooded Stalker as the original hero. HERO_SCALE still converts design-space effect anchors to
// drawn pixels; the sprite itself is blitted 1:1 (no per-draw scale).
export const HERO_SCALE = 0.5;

function putScaled(g, cv, x, y, flip) { put(g, cv, x, y, flip); }

HERO.draw = (g, world, h) => {
  const run = world.works || {}, live = run.roomId != null, t = world.t || 0;
  if (live) { scuff(g, h.launch, false); scuff(g, h.landing, true); }
  const [pose, i, kind] = choose(world, h);
  const flip = pose === 'rest' && run.rest ? run.rest.x < h.x : h.flip;
  const x = Math.round(h.x), y = Math.round(h.bottom), dir = flip ? -1 : 1;
  // Glitch copies behind a dash: two ice silhouettes, a few pixels back along the motion.
  const armed = !!(h.slash && h.slash.ang != null);
  if (live && h.pose === 'dash' && !fxOff()) {
    g.save();
    for (const [k, a] of [[2, .22], [1, .45]]) { g.globalAlpha = a; putScaled(g, heroSprite(pose, i, 'ghost', armed), x - dir * k * 5, y, flip); }
    g.restore();
  }
  const cv = heroSprite(pose, i, kind, armed), base = heroSprite(pose, i, '', armed);
  // A hurt glitch: the sprite tears into two bands for a frame.
  if (live && kind === 'flash' && !fxOff()) {
    const cut = Math.round(22 * HERO_SCALE), sw = Math.round(W * HERO_SCALE), sh = Math.max(1, Math.round(7 * HERO_SCALE));
    putScaled(g, cv, x, y, flip);
    g.save(); g.beginPath(); g.rect(x - (sw >> 1), y - cut, sw, sh); g.clip();
    putScaled(g, base, x + dir * 2, y, flip);
    g.restore();
  } else putScaled(g, cv, x, y, flip);
  const m = base.meta, ox = -(W >> 1), oy = -H;
  const at = ([u, v]) => [Math.round(x + (flip ? (W >> 1) - 1 - u : ox + u) * HERO_SCALE), Math.round(y + (oy + v) * HERO_SCALE)];
  {
    const [bx, by] = at(m.hand);
    if (armed) {
      if (live) trail(g, bx, by, h, pose, dir);
      swing(g, bx, by, bladeAngle(h, pose, dir), dir);
    }
  }
  if (!live) return true;
  // The optic streaks behind him at speed and flares while he dashes or cuts.
  const [ex, ey] = at(m.optic);
  if (!fxOff() && kind !== 'flash' && pose !== 'rest') {
    const len = h.pose === 'dash' ? 9 : h.speed > 60 ? Math.min(6, Math.round(h.speed / 30)) : 0;
    if (len) {
      g.save(); g.globalAlpha = .55; box(g, C.O, dir > 0 ? ex - len : ex + 1, ey, len, 1); g.restore();
      box(g, C.o, dir > 0 ? ex - 2 : ex + 1, ey, 2, 1);
    }
    if (pose === 'cut' || pose === 'dash' || pose === 'push') { box(g, C.w, ex, ey); box(g, C.o, ex, ey - 1); box(g, C.o, ex, ey + 1); }
    // An idle scan: the optic sweeps once every few seconds.
    if (pose === 'idle' && (t % 4.2) < .35) box(g, C.w, ex, ey);
  }
  // Sparks: the claw scraping down a wall, the gauntlet when it lands, a short from the neck.
  if (!fxOff()) {
    const [hx, hy] = at(m.hand);
    if (pose === 'wall') sparks(g, hx + dir, hy, t, ENV_OPTS.particles === 'reduced' ? 1 : 3, -dir);
    if (pose === 'land') sparks(g, hx, y - 1, t, 2, dir);
    if (pose === 'idle' && hash(Math.floor(t * 3), 9) < .06) sparks(g, ex - dir * Math.round(6 * HERO_SCALE), ey + Math.round(4 * HERO_SCALE), t, 1, -dir);
    if (pose === 'rest' && (t % 3) < .25) box(g, C.o, ex, ey);
  }
  heroLocator(g, world, h);
  return true;
};
HERO.death = (g, world, h, t, freeze) => {
  const i = calm() ? 2 : Math.min(3, Math.floor((t / freeze) * 5));
  const x = Math.round(h.x), y = Math.round(h.bottom), flip = h.flip;
  putScaled(g, heroSprite('death', i), x, y, flip);
  // The core gutters out: a last ice pulse, then sparks from the chest.
  if (!fxOff()) {
    const m = heroSprite('death', i).meta;
    const cx = Math.round(x + (flip ? (W >> 1) - 1 - m.core[0] : m.core[0] - (W >> 1)) * HERO_SCALE);
    const cy = Math.round(y + (m.core[1] - H) * HERO_SCALE);
    if (i < 2) box(g, C.w, cx, cy);
    else sparks(g, cx, cy, t, ENV_OPTS.particles === 'reduced' ? 1 : 3, flip ? 1 : -1);
  }
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js). These state lists are exactly
// what the hero draw can reach (choose() in js/entities/hero-pose.js), so every baked/warmed
// frame is one that is shown in play:
//   hero       every pose drawn without the sword out; 'cut' only exists armed (choose picks it
//              from a live slash, and a slash always has an angle -> armed), so it lives only in
//              hero-armed and is not duplicated as a hero-sheet state;
//   hero-armed brace/cut from a live slash, plus rest/hit/recoil when those override the slash.
// The other 34 hero-armed poses are genuine spares: never selected by choose(), so never baked
// or warmed (w7-dead-frames).
export const HERO_SHEET_STATES = {
  idle: POSES.idle, run: POSES.run, push: POSES.push, jump: POSES.jump, apex: POSES.apex,
  fall: POSES.fall, land: POSES.land, recover: POSES.recover, wall: POSES.wall, hook: POSES.hook,
  dash: POSES.dash, brace: POSES.brace, hit: POSES.hit, recoil: POSES.recoil, rest: POSES.rest,
  death: POSES.death,
};
export const HERO_ARMED_STATES = {
  brace: POSES.brace, cut: POSES.cut, hit: POSES.hit, recoil: POSES.recoil, rest: POSES.rest,
};
const HERO_ANCHOR = { x: 15, y: 26, base: 'feet', drawScale: 1 };
sheet('hero', { group: 'hero', file: import.meta.url, hook: 'draw', states: HERO_SHEET_STATES, anchor: HERO_ANCHOR, frame: (s, i) => heroSprite(s, i), warmExtra: warmHeroExtra });
sheet('hero-armed', { group: 'hero', file: import.meta.url, hook: 'draw', states: HERO_ARMED_STATES, anchor: HERO_ANCHOR, frame: (s, i) => heroSprite(s, i, '', true), warmExtra: warmHeroExtra });
