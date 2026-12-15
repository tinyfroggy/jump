// The hero, redrawn: the Wired Boy. The Works took a boy apart and could not finish putting him
// back. The front of his skull is a riveted steel plate with one ice optic and a jaw that grins
// across the whole cheek; the back is still a pale, bruised face under soot-black hair. His near
// arm is a steel gauntlet, a cold core beats between two steel ribs, and the cables the Works
// plugged into his skull trail behind him with the tails of his coat.
//
// Presentation only. Every frame is baked once from a small rig (hip, knees, feet, shoulders,
// elbows, hands, head, cables, coat tail) and drawn bottom-centre at the player's feet. The live
// effects (optic streak, sparks, glitch copies) read only the hero state and world.t.
import { HERO, onInit } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { paint, flashed, put, box } from '../astra/cast.js';
import { heroLocator } from '../../b3/b3.js';

export const ink = '#171931';
// The palette. Cloth and hair sit above the ink so the outline still reads on a dark body; ice is
// the hero's own colour (optic, core, cable lights); fire never appears on him.
export const C = {
  x: ink,
  // coat, dark to light (violet black)
  c: '#352b50', C: '#4b3f6e', D: '#7766a3',
  // metal, dark to light, and a milk glint
  n: '#46506e', m: '#6f7e98', M: '#a1b2c3', L: '#c6d0d2', W: '#fffbd5',
  // dead-pale skin: socket, shadow, skin, light
  q: '#3f2a40', s: '#7d5c6c', S: '#b8949a', P: '#dcc0b4',
  // soot hair with ash streaks
  h: '#3a3654', a: '#5c5880', A: '#9b96b8',
  // raw seam where steel meets skin
  t: '#4f1830', u: '#8c2f3f',
  // ice: deep, mid, bright, white-hot
  d: '#156379', O: '#2fb8c4', o: '#88fffa', w: '#e8fffe',
  // teeth
  T: '#e3dcc2',
};
const W = 40, H = 32, FX = 20;

// The head, facing right, without its outline. Soot hair over the back, a sunken human eye, then
// the steel half: the optic, a bolted plate and a jaw whose teeth run back across the cheek.
// The neck joins under column 4 of the last row.
const HEADS = {
  calm: [
    '..hhhhh..',
    '.hhaAahnm',
    'hhaAhhnmM',
    'hahqSSnLm',
    'haqxSPoOn',
    '.hqSSPnMm',
    '..qTxTxTn',
    '...qnmmn.',
  ],
  snarl: [
    '..hhhhh..',
    '.hhaAahnm',
    'hhaAhhnmM',
    'hahqSSnLm',
    'haqxSPwon',
    '.hqSSPnMm',
    '..qTTTTTn',
    '..qxxxxxn',
    '...qTnTn.',
  ],
};
HEADS.dark = HEADS.calm.map(r => r.replace('o', 'd').replace('O', 'n'));
const OPTIC = { calm: [6, 4], snarl: [6, 4], dark: [6, 4] };

// A part drawn on its own and outlined before it is laid over the figure, so overlaps keep a
// pixel of ink between them.
function layer(b, fn) {
  const p = paint(W, H, fn).outline(ink);
  for (let i = 0; i < p.px.length; i++) if (p.px[i]) b.px[i] = p.px[i];
}
const lerp = (a, b, k) => a + (b - a) * k;

function cablesOf(b, x, y, pts, phase) {
  // two braided strands, the second a pixel lower and one link shorter
  for (const [s, off, n] of [[0, 0, pts.length], [1, 1, pts.length - 1]]) {
    let x0 = x, y0 = y + off;
    for (let k = 0; k < n; k++) {
      const x1 = x + pts[k][0], y1 = y + pts[k][1] + off;
      b.line(x0, y0, x1, y1, s ? C.n : C.m, 1);
      if ((k + phase + s) % 3 === 1) b.set(Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2), C.O);
      x0 = x1; y0 = y1;
    }
    b.set(x0, y0, s ? C.M : C.L);
  }
}
function tailOf(b, x, y, tip) {
  // the coat tail: a ragged triangle from the waist, darker on its underside
  const [tx, ty] = [x + Math.round(tip[0] * .7), y + Math.round(tip[1] * .7)];
  b.line(x + 1, y, tx, ty, C.c, 1);
  b.line(x + 1, y - 1, tx, ty - 1, C.C, 1);
  b.set(tx, ty + 1, C.c);
}
function boot(b, f, steel) {
  const [x, y] = f;
  b.rect(x - 1, y - 1, 4, 2, C.c).rect(x - 1, y, 4, 1, C.c);
  b.set(x + 2, y - 1, steel ? C.L : C.C).set(x + 2, y, steel ? C.M : C.c);
  if (steel) b.set(x + 1, y - 1, C.m);
}

// One frame from a rig. r: { hip, lean, legs: [far, near] = { k, f }, arms: [far, near] =
// { e, h }, head, hd: [dx, dy], cab: [[dx, dy]...], tail: [dx, dy], core: 0..2, claw, phase }
function figure(r) {
  const b = paint(W, H, () => {});
  const [hx, hy] = r.hip, sx = hx + (r.lean || 0), sy = hy - 5;
  const head = HEADS[r.head || 'calm'];
  const nx = sx + (r.hd?.[0] || 0), ny = sy - 1 + (r.hd?.[1] || 0);
  const left = nx - 4, top = ny - head.length + 1 + (r.head === 'snarl' ? 1 : 0);
  const phase = r.phase || 0;
  const [ab, af] = r.arms, [lb, lf] = r.legs;
  // 1. cables from the back of the skull, and the coat tail
  if (r.cab) layer(b, l => cablesOf(l, left + 1, top + 3, r.cab, phase));
  if (r.tail) layer(b, l => tailOf(l, hx - 3, hy - 1, r.tail));
  // 2. the far arm: a coat sleeve, a bare pale hand
  layer(b, l => {
    l.line(sx - 1, sy + 1, ab.e[0], ab.e[1], C.c, 2).line(ab.e[0], ab.e[1], ab.h[0], ab.h[1], C.c, 2);
    l.rect(ab.h[0], ab.h[1], 2, 2, C.s).set(ab.h[0], ab.h[1], C.S);
  });
  // 3. the far leg in shadow
  layer(b, l => {
    l.line(hx - 1, hy, lb.k[0], lb.k[1], C.c, 2).line(lb.k[0], lb.k[1], lb.f[0], lb.f[1] - 1, C.c, 2);
    l.set(lb.k[0], lb.k[1], C.C);
    boot(l, lb.f, false);
  });
  // 4. the torso: coat, high collar, steel ribs over the chest with the core, the belt
  layer(b, l => {
    for (let y = sy; y <= hy; y++) {
      const k = (y - sy) / (hy - sy), x0 = Math.round(lerp(sx - 3, hx - 3, k)), x1 = Math.round(lerp(sx + 3, hx + 2, k));
      l.rect(x0, y, x1 - x0 + 1, 1, C.C).set(x0, y, C.c).set(x1, y, C.D);
    }
    l.rect(sx - 2, sy - 2, 5, 2, C.C).rect(sx - 2, sy - 2, 5, 1, C.D).set(sx + 2, sy - 1, C.n);
    const rx = Math.round(lerp(sx, hx, .3)), ry = sy + 1;
    l.rect(rx - 1, ry, 4, 3, C.n).rect(rx - 1, ry, 4, 1, C.M).set(rx + 2, ry + 2, C.m);
    l.set(rx - 2, ry + 1, C.u).set(rx - 2, ry + 2, C.t);
    const lit = r.core ?? 1;
    l.set(rx + 1, ry + 1, lit > 1 ? C.w : lit < 1 ? C.d : C.o).set(rx + 1, ry + 2, lit < 1 ? C.n : C.O);
    l.rect(hx - 3, hy - 1, 6, 1, C.n).set(hx + 1, hy - 1, C.M);
    b.core = [rx + 1, ry + 1];
  });
  // 5. the near leg: cloth thigh, steel shin with a piston rod, a capped boot
  layer(b, l => {
    l.line(hx + 1, hy, lf.k[0], lf.k[1], C.C, 2);
    l.line(lf.k[0], lf.k[1], lf.f[0], lf.f[1] - 1, C.m, 2);
    l.line(lf.k[0] + 1, lf.k[1] + 1, lf.f[0] + 1, lf.f[1] - 2, C.M, 1);
    l.set(lf.k[0], lf.k[1], C.L).set(hx + 1, hy, C.D);
    boot(l, lf.f, true);
  });
  // 6. the head
  layer(b, l => {
    head.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') l.set(left + i, top + j, C[row[i]]); });
    l.set(nx, ny + 1, C.q);
  });
  // 7. the near arm: a cable upper arm, a steel gauntlet with an ice slit, a three-claw hand, and
  //    the pauldron over the shoulder
  layer(b, l => {
    l.line(sx + 2, sy + 1, af.e[0], af.e[1], C.n, 2);
    l.line(af.e[0], af.e[1], af.h[0], af.h[1], C.m, 2);
    l.line(af.e[0] + 1, af.e[1], af.h[0], af.h[1] - 1, C.M, 1);
    l.set(Math.round((af.e[0] + af.h[0]) / 2), Math.round((af.e[1] + af.h[1]) / 2) + 1, C.O);
    l.rect(af.h[0], af.h[1] - 1, 2, 2, C.n).set(af.h[0] + 1, af.h[1] - 1, C.L).set(af.h[0] + 2, af.h[1], C.M);
    for (const [dx, dy] of r.claw || []) l.set(af.h[0] + dx, af.h[1] + dy, C.L);
  });
  layer(b, l => { l.rect(sx + 1, sy, 3, 2, C.m).rect(sx + 1, sy, 3, 1, C.M).set(sx + 3, sy, C.L).set(sx + 2, sy + 1, C.n); });
  // A cold rim light along the top edge of the coat, hair and steel, so the dark figure keeps
  // its shape against the Works' dark walls.
  const rim = { [C.c]: C.C, [C.C]: C.D, [C.D]: '#a99bd0', [C.h]: C.a, [C.a]: C.A, [C.n]: C.m, [C.m]: C.M };
  const lift = [];
  for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) {
    const v = b.get(x, y);
    if (v && rim[v] && b.get(x, y - 1) === ink && !b.get(x, y - 2)) lift.push(x, y, rim[v]);
  }
  for (let i = 0; i < lift.length; i += 3) b.set(lift[i], lift[i + 1], lift[i + 2]);
  const eye = OPTIC[r.head || 'calm'];
  b.meta = { optic: [left + eye[0], top + eye[1]], hand: af.h, core: b.core };
  return b;
}

// ---- the rigs ---------------------------------------------------------------------------------
// Feet at row 31 of a 40x32 canvas; the hip stands at row 24.
const S = (x, y) => [x, y];
const stand = (o = {}) => ({
  hip: [FX, 24], lean: 0, head: 'calm',
  legs: [{ k: S(18, 27), f: S(17, 31) }, { k: S(22, 27), f: S(22, 31) }],
  arms: [{ e: S(17, 22), h: S(16, 24) }, { e: S(23, 22), h: S(25, 24) }],
  cab: [[-3, 2], [-5, 5], [-6, 9]], tail: [-4, 5], ...o,
});

const RIG = {
  // Breathing: the chest lifts, the core brightens on the in-breath, cables and coat sway.
  idle: i => {
    const up = [0, 0, 1, 1, 1, 1, 0, 0][i], sway = [0, 0, 1, 1, 2, 2, 1, 1][i];
    return stand({
      hip: [FX, 24], hd: [0, -up], core: i === 3 || i === 4 ? 2 : i === 0 || i === 7 ? 0 : 1, phase: i >> 1,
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
      hip: [FX, 24 + bob], lean: 2, head: 'calm', phase: i,
      legs: [{ k: L[2], f: L[3] }, { k: L[0], f: L[1] }],
      arms: [{ e: S(19 - sw, 22 + bob), h: S(19 - sw * 2, 24 + bob) }, { e: S(25, 22 + bob), h: S(27, 23 + bob) }],
      cab: [[-4, 1], [-8, 2 + (i % 2)], [-11, 3 - (i % 4 > 1 ? 1 : 0)]], tail: [-7, i % 2 ? 0 : 2],
    };
  },
  push: () => ({
    hip: [FX, 22], lean: 1, head: 'snarl', core: 2,
    legs: [{ k: S(18, 26), f: S(16, 30) }, { k: S(22, 26), f: S(21, 31) }],
    arms: [{ e: S(16, 19), h: S(15, 16) }, { e: S(24, 19), h: S(26, 16) }],
    cab: [[-2, 3], [-3, 7], [-4, 11]], tail: [-3, 7],
  }),
  jump: i => ({
    hip: [FX, 22], lean: 1, head: 'calm', phase: i,
    legs: [{ k: S(18, 26), f: S(17, 30) }, { k: S(23, 24), f: S(22, 28) }],
    arms: [{ e: S(16, 19), h: S(15, 17 + i) }, { e: S(24, 20), h: S(26, 21) }],
    cab: [[-2, 3], [-4, 6 + i], [-5, 10 + i]], tail: [-3, 6 + i],
  }),
  apex: () => ({
    hip: [FX, 22], lean: 0, head: 'calm',
    legs: [{ k: S(17, 25), f: S(17, 29) }, { k: S(23, 24), f: S(25, 28) }],
    arms: [{ e: S(15, 19), h: S(13, 20) }, { e: S(24, 19), h: S(27, 20) }],
    cab: [[-4, 0], [-7, -1], [-10, 0]], tail: [-5, 1],
  }),
  fall: i => ({
    hip: [FX, 22], lean: -1, head: 'calm', hd: [0, 1], phase: i,
    legs: [{ k: S(17, 26), f: S(16, 30) }, { k: S(23, 26), f: S(23, 30) }],
    arms: [{ e: S(15, 18), h: S(13, 15 + i) }, { e: S(25, 18), h: S(27, 16 - i) }],
    cab: [[-3, -2], [-5, -3 + i], [-8, -4 + i]], tail: [-4, -2 - i],
  }),
  land: () => stand({
    hip: [FX, 27], lean: 2, head: 'calm', hd: [0, 1], core: 2,
    legs: [{ k: S(16, 28), f: S(16, 31) }, { k: S(25, 28), f: S(23, 31) }],
    arms: [{ e: S(17, 26), h: S(19, 29) }, { e: S(25, 26), h: S(27, 29) }],
    cab: [[-4, 0], [-7, 1], [-10, 0]], tail: [-6, 0],
  }),
  recover: () => stand({
    hip: [FX, 25], lean: 1,
    legs: [{ k: S(17, 28), f: S(16, 31) }, { k: S(23, 28), f: S(23, 31) }],
    arms: [{ e: S(16, 23), h: S(16, 26) }, { e: S(24, 23), h: S(26, 25) }],
    cab: [[-3, 1], [-6, 4], [-8, 7]], tail: [-5, 3],
  }),
  // Hanging on a wall (the near side touches it): the claw dug into the plate, boots braced.
  wall: i => ({
    hip: [FX - 1, 23], lean: 1, head: 'snarl', phase: i,
    legs: [{ k: S(22, 26), f: S(22, 30) }, { k: S(23, 27), f: S(24, 29) }],
    arms: [{ e: S(17, 20), h: S(16, 23) }, { e: S(24, 16), h: S(25, 14 + i) }],
    claw: [[2, -1], [2, 1]],
    cab: [[-3, -2], [-5, -4 - i], [-7, -5]], tail: [-3, -3 + i],
  }),
  hook: i => ({
    hip: [FX, 23], lean: 2, head: 'snarl', core: 2, phase: i,
    legs: [{ k: S(17, 27), f: S(14, 30) }, { k: S(22, 27), f: S(19, 30) }],
    arms: [{ e: S(17, 20), h: S(14, 22) }, { e: S(25, 16), h: S(28, 13) }],
    claw: [[1, -2], [2, -1]],
    cab: [[-4, 1], [-8, 1 + i], [-12, 2 - i]], tail: [-7, 1 + i],
  }),
  // The dash: flattened forward, the far leg trailing, the gauntlet leading.
  dash: i => ({
    hip: [FX - 2, 24], lean: 5, head: 'snarl', core: 2, phase: i,
    legs: [{ k: S(15, 26), f: S(10, 27) }, { k: S(21, 27), f: S(17, 29) }],
    arms: [{ e: S(17, 22), h: S(13, 23) }, { e: S(27, 20), h: S(31, 20) }],
    cab: [[-5, 0], [-10, 0 + i], [-15, 1 - i]], tail: [-10, i ? 0 : 1],
  }),
  brace: () => stand({
    hip: [FX - 1, 26], lean: -1, head: 'snarl', core: 2,
    legs: [{ k: S(16, 28), f: S(14, 31) }, { k: S(23, 28), f: S(24, 31) }],
    arms: [{ e: S(15, 23), h: S(13, 25) }, { e: S(19, 22), h: S(17, 21) }],
    cab: [[-3, 2], [-5, 5], [-7, 8]], tail: [-4, 4],
  }),
  // The cut: wound back, the gauntlet swept through, then the follow-through.
  cut: i => ({
    hip: [FX + [0, 1, 1][i], 25], lean: [1, 3, 2][i], head: 'snarl', core: 2, phase: i,
    legs: [{ k: S(16, 28), f: S(14, 31) }, { k: S(24, 28), f: S(25, 31) }],
    arms: [{ e: S(16, 23), h: S(14, 26) }, [{ e: S(26, 18), h: S(29, 16) }, { e: S(27, 21), h: S(31, 21) }, { e: S(26, 23), h: S(29, 26) }][i]],
    claw: [[2, -1], [2, 1]],
    cab: [[-4, 1], [-7, 2 - i], [-10, 3 - 2 * i]], tail: [-6, 2 - i],
  }),
  hit: () => ({
    hip: [FX - 2, 23], lean: -3, head: 'snarl', core: 2,
    legs: [{ k: S(17, 27), f: S(16, 31) }, { k: S(22, 28), f: S(23, 31) }],
    arms: [{ e: S(14, 16), h: S(12, 14) }, { e: S(23, 17), h: S(26, 15) }],
    cab: [[1, 2], [2, 5], [4, 7]], tail: [2, 3],
  }),
  recoil: i => ({
    hip: [FX - 2, 24], lean: -2, head: i ? 'dark' : 'snarl', core: 0, hd: [0, i],
    legs: [{ k: S(17, 28), f: S(15, 31) }, { k: S(22, 28), f: S(23, 31) }],
    arms: [{ e: S(14, 19), h: S(13, 22) }, { e: S(23, 20), h: S(24, 23) }],
    cab: [[-2, 2], [-3, 5], [-3, 9]], tail: [-3, 4],
  }),
  // At a rest lamp: down on one knee, gauntlet on the floor, the optic dimmed, the core slow.
  rest: i => ({
    hip: [FX - 1, 28], lean: 2, head: i % 4 === 2 ? 'dark' : 'calm', hd: [0, i % 4 < 2 ? 1 : 2], core: i % 4 === 1 ? 2 : 0, phase: i >> 1,
    legs: [{ k: S(16, 30), f: S(13, 31) }, { k: S(24, 27), f: S(24, 31) }],
    arms: [{ e: S(18, 28), h: S(21, 29) }, { e: S(26, 26), h: S(27, 30) }],
    cab: [[-3, 2], [-5, 4], [-8, 5]], tail: [-5, 2],
  }),
};

// Death and the hazard strike: the rig falls apart (head drops, cables go slack, the core
// gutters), drawn from the same parts.
const FALL = [
  () => RIG.hit(),
  () => ({ ...RIG.recoil(1), hip: [FX - 2, 26] }),
  () => ({
    hip: [FX - 3, 29], lean: -4, head: 'dark', core: 0, hd: [0, 2],
    legs: [{ k: S(19, 30), f: S(22, 31) }, { k: S(22, 29), f: S(27, 31) }],
    arms: [{ e: S(14, 27), h: S(11, 30) }, { e: S(21, 28), h: S(25, 30) }],
    cab: [[-2, 2], [-4, 3], [-6, 3]], tail: [3, 1],
  }),
  () => ({
    hip: [FX - 4, 30], lean: -6, hd: [-1, 6], head: 'dark', core: 0,
    legs: [{ k: S(20, 31), f: S(24, 31) }, { k: S(23, 30), f: S(28, 31) }],
    arms: [{ e: S(12, 30), h: S(9, 30) }, { e: S(20, 30), h: S(24, 30) }],
    cab: [[-2, 0], [-3, 1], [-4, 1]], tail: [3, 0],
  }),
];

export const POSES = {
  idle: 8, run: 8, push: 1, jump: 2, apex: 1, fall: 2, land: 1, recover: 1, wall: 2, hook: 2,
  dash: 2, brace: 1, cut: 3, hit: 1, recoil: 2, rest: 4, death: 4,
};
// The pixel buffer of one frame (node-safe; the export and the tests read it).
export function heroBits(state, i = 0) {
  if (state === 'death') return figure(FALL[Math.max(0, Math.min(3, i))]());
  const rig = RIG[state] || RIG.idle;
  return figure(rig(Math.max(0, Math.min(i, (POSES[state] || 1) - 1))));
}

// ---- baked canvases and the hook ----------------------------------------------------------------
const cache = new Map();
// heroSprite(state, i) / heroSprite(state, i, 'flash' | 'ghost'): the baked canvas. 'flash' is
// the shared hit flash (ink stays, everything else milk); 'ghost' an ice silhouette for afterimages.
export function heroSprite(state, i = 0, kind = '') {
  const key = `${state}|${i}|${kind}`;
  let cv = cache.get(key);
  if (!cv) {
    const b = heroBits(state, i);
    const out = kind === 'flash' ? flashed(b) : kind === 'ghost' ? b.clone().map(c => (c === ink ? '#14697d' : C.O)) : b;
    cv = out.canvas();
    cv.meta = b.meta;
    cache.set(key, cv);
  }
  return cv;
}
onInit(() => { for (const [s, n] of Object.entries(POSES)) for (let i = 0; i < n; i++) heroSprite(s, i); });

const calm = () => ENV_OPTS.reduceMotion;
const fxOff = () => ENV_OPTS.reduceMotion || ENV_OPTS.particles === 'off' || ENV_OPTS.particles === false;
// A repeatable hash of a time step and a salt (no Math.random in drawing).
const hash = (n, s) => { let v = (n * 374761393 + s * 668265263) | 0; v = (v ^ (v >>> 13)) * 1274126177; return ((v ^ (v >>> 16)) >>> 0) / 4294967296; };

// Which baked frame the hero state shows.
function choose(world, h) {
  const run = world.works || {}, f = run.fade;
  if (f && f.kind === 'hazard' && f.t < f.mid) return ['hit', 0, Number(ENV_OPTS.reduceFlashes || f.t > .055) ? '' : 'flash'];
  if (run.ui && run.ui.kind === 'rest' && h.grounded && !f) return ['rest', calm() ? 0 : Math.floor((world.t || 0) * 2.5) % 4, ''];
  let pose = h.pose, i = 0, kind = '';
  if (h.hurt > .87) { pose = h.hurt > .955 ? 'hit' : 'recoil'; if (pose === 'hit' && !ENV_OPTS.reduceFlashes) kind = 'flash'; i = h.hurt > .91 ? 0 : 1; }
  else if (pose === 'dash') { pose = h.t < .025 ? 'brace' : 'dash'; i = Math.floor(h.t * 20); }
  else if (h.slash) { pose = h.slash.t < .03 ? 'brace' : 'cut'; i = Math.floor((h.slash.t - .03) / .05); }
  else if (h.landT < .1 && h.grounded) pose = h.landT < .058 ? 'land' : 'recover';
  else if (pose === 'jump' && h.airT < .065) pose = 'push';
  else if ((pose === 'jump' || pose === 'fall') && Math.abs(h.vy) < 48) pose = 'apex';
  else if (pose === 'run') i = Math.floor(h.t * 17);
  else if (pose === 'idle') i = Math.floor(h.t * 6);
  else i = Math.floor(h.t * 8);
  const n = POSES[pose] || 1;
  if (calm() && (pose === 'idle' || pose === 'run')) i = pose === 'run' ? 0 : 3;
  return [pose, pose === 'cut' || pose === 'recoil' ? Math.max(0, Math.min(n - 1, i)) : ((i % n) + n) % n, kind];
}

// Small live effects around the baked frame.
function sparks(g, x, y, t, n, dir = 1) {
  for (let k = 0; k < n; k++) {
    const age = (t * 9 + k / n) % 1, seed = Math.floor(t * 9 + k / n) * 7 + k;
    const vx = (hash(seed, 1) * 2 - 1) * 6 + dir * 3, vy = -2 - hash(seed, 2) * 5;
    const px = x + vx * age * 2, py = y + vy * age * 2 + 12 * age * age;
    box(g, ink, px - 1, py - 1, 3, 3);
    box(g, age < .4 ? '#fffbd5' : C.o, px, py);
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
    box(g, C.M, x, y);
    if (ENV_OPTS.particles !== 'reduced') {
      box(g, C.O, x - 3 * side, y - 2 - k * 3, side, 1);
      box(g, '#66748a', x + 2 * side, mark.y - 1, (4 - k * 4) * side);
    }
  }
  g.restore();
}

HERO.draw = (g, world, h) => {
  const run = world.works || {}, live = run.roomId != null, t = world.t || 0;
  if (live) { scuff(g, h.launch, false); scuff(g, h.landing, true); }
  const [pose, i, kind] = choose(world, h);
  const flip = pose === 'rest' && run.rest ? run.rest.x < h.x : h.flip;
  const x = Math.round(h.x), y = Math.round(h.bottom), dir = flip ? -1 : 1;
  // Glitch copies behind a dash: two ice silhouettes, a few pixels back along the motion.
  if (live && pose === 'dash' && !fxOff()) {
    g.save();
    for (const [k, a] of [[2, .22], [1, .45]]) { g.globalAlpha = a; put(g, heroSprite('dash', i, 'ghost'), x - dir * k * 5, y, flip); }
    g.restore();
  }
  const cv = heroSprite(pose, i, kind), base = heroSprite(pose, i);
  // A hurt glitch: the sprite tears into two bands for a frame.
  if (live && kind === 'flash' && !fxOff()) {
    const cut = 14;
    put(g, cv, x, y, flip);
    g.save(); g.beginPath(); g.rect(x - 20, y - cut, 40, 6); g.clip();
    put(g, base, x + dir * 2, y, flip);
    g.restore();
  } else put(g, cv, x, y, flip);
  if (!live) return true;
  const m = base.meta, ox = x - (W >> 1), oy = y - H;
  const at = ([u, v]) => [flip ? x + (W >> 1) - 1 - u : ox + u, oy + v];
  // The optic streaks behind him at speed and flares while he dashes or cuts.
  const [ex, ey] = at(m.optic);
  if (!fxOff() && kind !== 'flash' && pose !== 'rest') {
    const len = pose === 'dash' ? 9 : h.speed > 60 ? Math.min(6, Math.round(h.speed / 30)) : 0;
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
    if (pose === 'idle' && hash(Math.floor(t * 3), 9) < .06) sparks(g, ex - dir * 6, ey + 4, t, 1, -dir);
    if (pose === 'rest' && (t % 3) < .25) box(g, C.o, ex, ey);
  }
  heroLocator(g, world, h);
  return true;
};
HERO.death = (g, world, h, t, freeze) => {
  const i = calm() ? 2 : Math.min(3, Math.floor((t / freeze) * 5));
  const x = Math.round(h.x), y = Math.round(h.bottom), flip = h.flip;
  put(g, heroSprite('death', i), x, y, flip);
  // The core gutters out: a last ice pulse, then sparks from the chest.
  if (!fxOff()) {
    const m = heroSprite('death', i).meta, ox = x - (W >> 1), oy = y - H;
    const cx = flip ? x + (W >> 1) - 1 - m.core[0] : ox + m.core[0], cy = oy + m.core[1];
    if (i < 2) box(g, C.w, cx, cy);
    else sparks(g, cx, cy, t, ENV_OPTS.particles === 'reduced' ? 1 : 3, flip ? 1 : -1);
  }
  return true;
};
