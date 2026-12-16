// THE REVENANT ENGINE (wk_revenant; stalker base, 14x30 box, feet-anchored). A war-machine that was
// never switched off.
//
// Who: a hunter-frame from a war the Works forgot to end. The task: finish it. The body: a tall,
// gaunt, hunched skeleton of blackened gunmetal, a third taller than the hero. A skull helmet with
// one vertical visor slit; a cage of black iron ribs with an ember core burning between the bars;
// long thin arms, the front one ending in a curved scythe (steel, a milk edge); the other hangs with
// clawed fingers. Digitigrade legs with exposed pistons at the hocks, and a segmented cable spine
// swinging from the lower back with a plug at its end.
//
// Accents: the visor slit and the core are fire; in the aim poses the slit splits into a cross lens
// that blazes milk in the beam. Overclocked ("hot"): core and visor go white-hot (milk, fire rim) and
// the shoulder vents glow. Nothing gold: it is never safe to touch.
//
// Frames (facing right, 100x72 canvas so the great blade fits; the body stays centred on the feet):
//   0-3 walk (the great blade dragged behind, tip near the floor)  4 idle / scan
//   5-6 blink-out (the body glitching apart)  7 blink-in (reassembling, crouched)
//   13 coil -> 21 raise -> 8 overhead windup (the windup, in that order)
//   16-20 the swing: five frames from overhead down into the floor, with an ember crescent
//   9 slash A  14 follow-through (the edge buried in the floor, sparks)  15 recover
//   10 aim (cross lens)  11 beam (lens blazing, recoil)  12 hurt
// The weapon: a great cleaver about as long as the machine is tall, riveted plates, a toothed back
// and an ember channel that goes milk-hot as it swings.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, sheet, listSheet, span } from '../actors.js';
import { paint, paintPad, P, lazyPoses, show, remains } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';
import { showHit, posTime } from './pose-clock.js';
import { clampIndex, wrapIndex } from '../../../core/frames.js';

// Big enough for the great blade: raised overhead it towers above the skull, swung it reaches ~40 px
// in front. The body keeps its size and stays centred on the feet.
const W = 100, H = 72, OY = 24, FLOOR = H - 1, CX = 50;
const PAD = { left: 12, right: 12, top: 12, bottom: 0 }, DH = H + PAD.top + PAD.bottom;
const OX = CX - 22;
const BLADE = 30;   // the great blade's length in pixels: about as long as the machine is tall

// The blade arm at angle th (degrees; 0 = forward, 90 = down): the elbow bends a little, the hand
// sits 11 px out from the shoulder, and the blade runs on from the hand at th + bo.
function armAt(th, bo = 0, heat = 0, len = BLADE) {
  const r = a => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
  const e = r(th - 25), h = r(th);
  return { e: [Math.round(e[0] * 6), Math.round(e[1] * 6)], h: [Math.round(h[0] * 11), Math.round(h[1] * 11)], ang: th + bo, len, heat, th };
}
// The swing, frame by frame: the arm angle and the body, from overhead down into the floor.
const SWING = [
  { th: -88, hy: 35, lean: -3, hdx: 2, near: [6, 0], far: [-6, 0] },
  { th: -52, hy: 34, lean: 0, hdx: 3, near: [8, 0], far: [-6, 0] },
  { th: -16, hy: 33, lean: 4, hdx: 4, near: [9, 0], far: [-6, 0] },
  { th: 14, hy: 33, lean: 6, hdx: 4, near: [10, 0], far: [-7, 0] },
  { th: 34, hy: 34, lean: 7, hdx: 4, near: [10, 0], far: [-7, 0], impact: true },
];
export const SWING_FIRST = 16, SWING_N = SWING.length, RAISE = SWING_FIRST + SWING_N;   // 16-20 swing, 21 mid-raise

// The other cuts, each its own body and blade, frame by frame (from frame 22 on). Every entry is
// [hy, lean, hdx, hdy, tilt, near, far, blade, extra]: hip height, lean, head offset, feet, the
// blade arm (armAt), and anything else (the far arm, the tail, a smear).
const L = { e: [-3, 6], h: [-6, 12] }, Lb = { e: [4, 5], h: [8, 8] };
const MORE = [
  // RISING CUT: crouch, the blade low behind; then its point drops into the floor in front of the
  // feet; then it rips up through the air in front of it and ends straight overhead.
  [38, 3, 2, 3, 1, [7, 0], [-7, 0], armAt(130, 22, 1), { left: Lb, tail: [-10, 4] }],                    // 22 R0
  [39, 6, 3, 4, 1, [9, 0], [-6, 0], armAt(96, -8, 2), { left: Lb, tail: [-11, 3], scrape: true }],       // 23 R1
  [35, 5, 4, 2, 0, [9, 0], [-6, 0], armAt(52, 0, 2), { left: L, tail: [-15, 2], sweep: [100, 52] }],    // 24 R2
  [32, 3, 4, 0, -1, [8, 2], [-5, 0], armAt(10, 0, 2), { left: L, tail: [-15, 5], sweep: [80, 10] }],    // 25 R3
  [30, 0, 3, -1, -1, [6, 3], [-5, 1], armAt(-34, 0, 2), { left: L, tail: [-14, 8], sweep: [44, -34] }], // 26 R4
  [29, -2, 2, -2, -2, [5, 3], [-5, 2], armAt(-72, 0, 2), { left: L, tail: [-13, 10], sweep: [6, -72] }], // 27 R5
  [29, -3, 2, -2, -2, [5, 2], [-5, 2], armAt(-98, 0, 2), { left: L, tail: [-13, 11], sweep: [-24, -98], fade: true }], // 28 R6
  [31, -2, 2, 0, -1, [4, 0], [-4, 0], armAt(-100, 6, 1), { left: Lb, tail: [-13, 9] }],                 // 29 R7 held high
  // THRUST: it draws the arm right back, the point aimed at you; then the whole machine drives the
  // blade straight out (a streak behind it); then pulls it back in.
  [36, -4, 1, 2, -1, [9, 0], [-9, 0], armAt(150, -144, 1), { left: { e: [5, 3], h: [11, 4] }, tail: [-10, 5], bladeBehind: true }],   // 30 T0
  [37, -6, 0, 2, -1, [10, 0], [-10, 0], armAt(172, -166, 2), { left: { e: [6, 2], h: [12, 2] }, tail: [-9, 5], bladeBehind: true }],  // 31 T1
  [33, 8, 5, 2, 1, [13, 0], [-10, 0], armAt(2, 0, 2), { left: { e: [-4, 4], h: [-9, 7] }, tail: [-18, -2], stab: 1 }],  // 32 T2
  [33, 8, 5, 2, 1, [13, 0], [-10, 0], armAt(4, 0, 2), { left: { e: [-4, 4], h: [-9, 7] }, tail: [-18, 0], stab: 2 }],   // 33 T3
  [33, 3, 3, 1, 0, [8, 0], [-7, 0], armAt(104, 40, 1), { tail: [-14, 6] }],                                // 34 T4
  // SPIN SWEEP: the blade swung wide behind at the waist; then a full turn, the blade flat out in
  // front, coming round at you, flat out behind, round again, a ring of fire around it.
  [36, -3, 1, 2, 1, [8, 0], [-7, 0], armAt(160, 22, 1), { left: { e: [5, 2], h: [10, 0] }, tail: [-10, 6] }],    // 35 S0
  [34, 5, 4, 1, 0, [8, 0], [-8, 0], armAt(14, -6, 2), { left: L, tail: [-16, 4], ring: 0 }],           // 36 S1 front
  [34, 2, -1, 1, 0, [4, 0], [-6, 0], armAt(60, 24, 2, 15), { left: L, tail: [-12, 8], ring: 1 }],      // 37 S2 toward you
  [34, -4, -2, 1, 0, [-3, 0], [5, 0], armAt(172, 4, 2), { left: { e: [5, 4], h: [10, 6] }, tail: [12, 6], ring: 2 }],   // 38 S3 behind
  [34, -1, 1, 1, 0, [2, 0], [-4, 0], armAt(130, -36, 2, 15), { left: Lb, tail: [-6, 9], ring: 3 }],    // 39 S4 away
  // GROUND REND: the blade dragged behind in the floor throwing sparks; then the point scoops down
  // under the feet and rips up and out, tearing a wave of fire loose; then it lifts.
  [37, 5, 3, 3, 1, [9, 0], [-7, 0], armAt(124, 36, 2), { left: Lb, tail: [-11, 3], drag: true }],     // 40 D0
  [36, 7, 4, 3, 1, [10, 0], [-7, 0], armAt(98, -16, 2), { left: L, tail: [-16, 1], sweep: [150, 82], scrape: true }],  // 41 D1
  [33, 5, 4, 1, 0, [10, 0], [-7, 0], armAt(-6, -18, 2), { left: L, tail: [-16, 4], sweep: [88, -24] }],               // 42 D2
  [32, 1, 3, 0, -1, [6, 0], [-5, 0], armAt(-40, 0, 1), { left: Lb, tail: [-13, 9] }],                                  // 43 D3
];
export const FRAMES = 22 + MORE.length;
const R0 = 22, T0 = 30, S0 = 35, D0 = 40;
// Every cut: its windup frames, its swing frames and its follow-through frames.
export const CUT_FRAMES = {
  cleave: { wind: [13, RAISE, 8], swing: [16, 17, 18, 19, 20], after: [14, 15] },
  rise: { wind: [R0, R0 + 1], swing: [R0 + 2, R0 + 3, R0 + 4, R0 + 5, R0 + 6], after: [R0 + 7, 15] },
  thrust: { wind: [T0, T0 + 1], swing: [T0 + 2, T0 + 3], after: [T0 + 4, 15] },
  sweep: { wind: [S0], swing: [S0 + 1, S0 + 2, S0 + 3, S0 + 4, S0 + 1], after: [S0 + 1, 15] },
  rend: { wind: [13, D0], swing: [D0 + 1, D0 + 2], after: [D0 + 3, 15] },
};

// Frame table: hip height, lean, head offset, visor mode, arms, feet, tail end, glitch.
function cfg(i) {
  const walk = i < 4;
  const c = {
    hy: 31, lean: 2, hdx: 3, hdy: 0, tilt: 0, vis: 'slit',
    blade: armAt(112, 46, 0),   // carried: the arm hangs, the blade drags behind, its tip near the floor
    left: { e: [2, 8], h: [6, 15] },
    near: [3, 0], far: [-3, 0], tail: [-13, 12], spark: false, lens: 0, smear: '',
  };
  if (walk) {
    c.hy = 31 + [0, 1, 0, 1][i];
    c.near = [[4, 0], [1, 0], [-3, 2], [0, 1]][i];
    c.far = [[-3, 2], [0, 1], [4, 0], [1, 0]][i];
    c.left.h = [[6, 15], [7, 14], [6, 15], [5, 14]][i];
    c.tail = [[-13, 12], [-12, 13], [-14, 11], [-13, 13]][i];
    c.blade = armAt(112 + [0, -2, 0, 2][i], 46 + [0, 1, 0, -1][i], 0);
  }
  if (i === 4) { c.tilt = 2; c.hdy = 1; c.hdx = 4; c.near = [2, 0]; c.far = [-3, 0]; }
  if (i === 5 || i === 6) { c.tilt = 2; c.hdy = 1; c.hdx = 4; c.near = [2, 0]; c.far = [-3, 0]; }
  if (i === 7) {
    c.hy = 36; c.lean = 5; c.hdx = 3; c.hdy = 1; c.near = [8, 0]; c.far = [-5, 0];
    c.blade = armAt(55, -30, 1);   // reassembling, the blade low and forward
    c.left = { e: [3, 6], h: [7, 9] }; c.tail = [-14, 8];
  }
  if (i === 8) {
    c.hy = 36; c.lean = -5; c.hdx = 2; c.hdy = 1; c.tilt = -1; c.near = [5, 0]; c.far = [-6, 0];
    c.blade = armAt(-118, -8, 2);   // raised high behind the head, the tip far above the crest
    c.left = { e: [4, 5], h: [9, 8] }; c.tail = [-12, 7];
  }
  if (i === 9) {
    c.hy = 32; c.lean = 5; c.hdx = 4; c.hdy = 2; c.near = [9, 0]; c.far = [-6, 0];
    c.blade = armAt(-16, 0, 2);
    c.left = { e: [-3, 6], h: [-6, 12] }; c.tail = [-16, -3]; c.smear = 'A';
  }
  if (i === 10 || i === 11) {
    c.hy = 31; c.lean = i === 11 ? 0 : 2; c.hdx = i === 11 ? 1 : 3; c.hdy = -1; c.tilt = -1; c.vis = 'cross';
    c.near = [3, 0]; c.far = [-4, 0];
    c.blade = armAt(112, 46, 0);
    c.left = { e: [5, 2], h: [10, 3] }; c.tail = [-13, 11]; c.lens = i === 11 ? 2 : 1;
  }
  if (i === 12) {
    c.hy = 33; c.lean = -2; c.hdx = 3; c.hdy = 4; c.tilt = 2; c.vis = 'dim'; c.near = [-1, 0]; c.far = [-6, 1];
    c.blade = armAt(118, 44, 0);
    c.left = { e: [4, -1], h: [6, -6] }; c.tail = [-13, 7]; c.spark = true;
  }
  if (i === 13) {
    c.hy = 38; c.lean = -4; c.hdx = 1; c.hdy = 3; c.near = [6, 0]; c.far = [-7, 0];
    c.blade = armAt(150, 24, 1);   // the coil: dragged far back, the edge waking
    c.left = { e: [4, 5], h: [8, 8] }; c.tail = [-10, 3];
  }
  if (i === 14) {
    c.hy = 34; c.lean = 7; c.hdx = 4; c.hdy = 4; c.near = [10, 0]; c.far = [-7, 0];
    c.blade = armAt(34, 0, 2);   // buried in the floor in front
    c.left = { e: [-3, 6], h: [-7, 11] }; c.tail = [-17, 0]; c.smear = 'B';
  }
  if (i === 15) {
    c.hy = 33; c.lean = 1; c.hdx = 3; c.hdy = 2; c.near = [3, 0]; c.far = [-4, 0];
    c.blade = armAt(96, 50, 1);   // wrenched out of the floor and dragged back to the carry
    c.tail = [-13, 8];
  }
  if (i >= SWING_FIRST && i < SWING_FIRST + SWING_N) {
    const k = SWING[i - SWING_FIRST];
    Object.assign(c, { hy: k.hy, lean: k.lean, hdx: k.hdx, hdy: 1, tilt: 0, near: k.near, far: k.far });
    c.blade = armAt(k.th, 0, 2);
    c.left = { e: [-3, 6], h: [-6, 12] }; c.tail = [-15, 1];
    c.sweep = { from: Math.max(-122, k.th - 70), to: k.th, impact: !!k.impact };
  }
  if (i >= 22) {
    const [hy, lean, hdx, hdy, tilt, near, far, blade, x] = MORE[i - 22];
    Object.assign(c, { hy, lean, hdx, hdy, tilt, near, far, blade }, x);
    if (x.sweep) c.sweep = { from: x.sweep[0], to: x.sweep[1], impact: false, fade: !!x.fade };
  }
  if (i === RAISE) {   // windup, halfway: the blade swings up behind it
    c.hy = 37; c.lean = -5; c.hdx = 1; c.hdy = 2; c.near = [6, 0]; c.far = [-7, 0];
    c.blade = armAt(-170, 10, 1);
    c.left = { e: [4, 5], h: [8, 8] }; c.tail = [-11, 5];
  }
  c.hy += OY;
  return c;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

// Two-bone solve: the knee bends forward (+x).
function knee(a, b, l1, l2) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const k = Math.min(d, l1 + l2 - 0.5);
  const mx = a[0] + ((b[0] - a[0]) * (l1 * l1 - l2 * l2 + k * k)) / (2 * k * d) * 1;
  const my = a[1] + ((b[1] - a[1]) * (l1 * l1 - l2 * l2 + k * k)) / (2 * k * d) * 1;
  const h = Math.sqrt(Math.max(0, l1 * l1 - ((l1 * l1 - l2 * l2 + k * k) / (2 * k)) ** 2));
  let nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d;
  if (nx < 0) { nx = -nx; ny = -ny; }
  return [Math.round(mx + nx * h), Math.round(my + ny * h)];
}

function leg(b, hip, foot, far, hot) {
  const toe = [foot[0], foot[1]], ank = [foot[0] - 3, foot[1] - 6];
  const kn = knee(hip, ank, 9, 9);
  const body = far ? P.k : P.s, hi = far ? P.s : P.b;
  b.line(hip[0], hip[1], kn[0], kn[1], P.x, 4).line(kn[0], kn[1], ank[0], ank[1], P.x, 3).line(ank[0], ank[1], toe[0], toe[1], P.x, 3);
  b.line(hip[0], hip[1], kn[0], kn[1], body, 2).line(kn[0], kn[1], ank[0], ank[1], body, 1).line(ank[0], ank[1], toe[0], toe[1], body, 2);
  b.line(hip[0] + 1, hip[1], kn[0] + 1, kn[1], hi);
  if (far) return;
  // Exposed piston at the hock: a rod and a cylinder, with a hot cable.
  b.line(kn[0] - 2, kn[1] + 1, ank[0] - 2, ank[1] - 1, P.x, 3).line(kn[0] - 2, kn[1] + 1, ank[0] - 2, ank[1] - 1, P.c);
  b.rect(ank[0] - 3, ank[1] - 3, 3, 3, P.x).rect(ank[0] - 2, ank[1] - 2, 2, 2, P.b).set(ank[0] - 2, ank[1] - 2, P.l);
  b.set(kn[0], kn[1], P.l).set(ank[0], ank[1], P.l);
  if (hot) b.set(ank[0] - 1, ank[1] - 1, P.f);
  // Narrow claws.
  b.line(toe[0], toe[1], toe[0] + 3, toe[1], P.x, 2).set(toe[0] + 3, toe[1], P.l).set(toe[0] + 2, toe[1] - 1, P.c);
  b.set(toe[0] + 1, toe[1], P.c);
}

// Thin arm: ink sleeve with a metal core, a bright rivet at the elbow.
function arm(b, s, e, h, far) {
  b.line(s[0], s[1], e[0], e[1], P.x, 4).line(e[0], e[1], h[0], h[1], P.x, 4);
  b.line(s[0], s[1], e[0], e[1], far ? P.s : P.b, 2).line(e[0], e[1], h[0], h[1], far ? P.s : P.b, 2);
  b.line(s[0], s[1], e[0], e[1], far ? P.k : P.s).line(e[0], e[1], h[0], h[1], far ? P.k : P.s);
  b.set(e[0], e[1], far ? P.b : P.l).set(h[0], h[1], P.c);
}

function claws(b, h, spread) {
  for (const [dx, dy] of spread) { b.line(h[0], h[1], h[0] + dx, h[1] + dy, P.c); b.set(h[0] + dx, h[1] + dy, P.l); }
}

// The great blade: a riveted cleaver as long as the machine, rendered by inverse-mapping each pixel
// into blade space (s along the blade from the wrist, t across it; the edge is on the +t side). It
// widens toward a clipped, hooked tip; the back is toothed; a heat channel of ember slots runs down
// its middle; the cutting edge glows with heat (0 dim, 1 glowing, 2 blazing; hot adds one).
// Nothing is drawn below the floor row, so a blade swung into the floor looks buried in it.
function bladeAt(b, p0, angDeg, len, heat, hot) {
  const a = (angDeg * Math.PI) / 180, d = [Math.cos(a), Math.sin(a)], n = [-d[1], d[0]];
  const lvl = heat + (hot ? 1 : 0), R = len + 10;
  const back = s => -3.5 - Math.min(1, Math.max(0, s / len)) * 3.2;                // the spine widens
  const tmin = s => back(s) + Math.max(0, s - (len - 7)) * 1.05;                 // the clipped tip
  const edge = s => 3.6 + (s > len - 2 ? -1.2 : 0);
  const inside = (s, t, g) => s >= -1 - g && s <= len + g && t >= tmin(s) - g && t <= edge(s) + g;
  const cells = [];
  for (let y = Math.floor(p0[1] - R); y <= Math.ceil(p0[1] + R); y++) for (let x = Math.floor(p0[0] - R); x <= Math.ceil(p0[0] + R); x++) {
    if (y > FLOOR || y < 0 || x < 0 || x >= W) continue;
    const dx = x - p0[0], dy = y - p0[1], s = dx * d[0] + dy * d[1], t = dx * n[0] + dy * n[1];
    cells.push([x, y, s, t]);
  }
  for (const [x, y, s, t] of cells) if (inside(s, t, 1.1) && !b.get(x, y)) b.set(x, y, P.x);
  for (const [x, y, s, t] of cells) {
    if (!inside(s, t, 0)) continue;
    const si = Math.floor(s + 0.5), f = Math.max(0, s / len), mid = (tmin(s) + edge(s)) / 2 - 0.6;
    let c;
    if (t >= edge(s) - 1) { // the cutting edge
      c = lvl <= 0 ? (si % 4 === 0 ? P.f : P.u) : lvl === 1 ? (f > 0.7 ? P.h : P.f) : lvl === 2 ? (f > 0.45 ? P.m : P.h) : P.m;
    } else if (t >= edge(s) - 2) { // the glow row under the edge
      c = lvl <= 0 ? P.s : lvl === 1 ? (f > 0.55 ? P.f : P.u) : lvl === 2 ? P.f : P.h;
    } else if (t <= tmin(s) + 0.9) { // the toothed spine
      c = si % 3 === 0 ? P.l : P.b;
    } else if (Math.abs(t - mid) < 0.7 && si > 2 && si < len - 6) { // the heat channel
      c = si % 4 === 3 ? P.x : lvl <= 0 ? P.u : lvl === 1 ? P.f : lvl === 2 ? (si % 2 ? P.h : P.f) : P.m;
    } else { // riveted plates
      c = si % 6 === 5 ? P.k : (Math.floor(si / 6) % 2 ? P.b : P.s);
      if (si % 6 === 2 && t < mid - 1.2 && t > tmin(s) + 1.5) c = P.l;
      if (t < mid && t > mid - 1.3) c = P.k;
    }
    b.set(x, y, c);
  }
  // Teeth on the back: a hooked point every third pixel.
  for (let si = 1; si <= len - 8; si += 3) {
    const tx = p0[0] + d[0] * si + n[0] * (tmin(si) - 1.7), ty = p0[1] + d[1] * si + n[1] * (tmin(si) - 1.7);
    if (ty > FLOOR) continue;
    b.set(tx, ty, P.x).set(tx + d[0], ty + d[1], P.x);
    b.set(p0[0] + d[0] * si + n[0] * (tmin(si) - 0.9), p0[1] + d[1] * si + n[1] * (tmin(si) - 0.9), P.s);
  }
  // The mount at the wrist: a heavy collar with a guard flaring both ways.
  const wx = Math.round(p0[0]), wy = Math.round(p0[1]);
  for (const k of [-5, 5]) b.line(wx, wy, Math.round(wx + n[0] * k), Math.round(wy + n[1] * k), P.x, 3);
  for (const k of [-4, 4]) b.line(wx, wy, Math.round(wx + n[0] * k), Math.round(wy + n[1] * k), P.b);
  b.rect(wx - 2, wy - 2, 5, 5, P.x).rect(wx - 1, wy - 1, 3, 3, P.s).set(wx - 1, wy - 1, P.l).set(wx + 1, wy + 1, lvl > 0 ? P.f : P.k);
}

// The crescent of the cut, swept about the shoulder: thin where it starts, fat at the leading edge.
function smear(b, piv, R, a0, a1, thick, hot, fade = 1) {
  const A = Math.PI / 180, rev = a0 > a1;
  if (rev) [a0, a1] = [a1, a0];   // swung the other way (upward): the leading edge is at a0
  for (let a = a0; a <= a1; a += 0.5 / R / A * A) {
    const u = rev ? (a1 - a) / (a1 - a0) : (a - a0) / (a1 - a0), th = Math.max(0.5, thick * Math.pow(u, 1.15) * (1 - 0.3 * (1 - fade)));
    for (let r = R - th; r <= R + 0.2; r += 0.5) {
      const x = piv[0] + Math.cos(a * A) * r, y = piv[1] + Math.sin(a * A) * r, k = (R - r) / Math.max(th, 1);
      if (y > FLOOR || (fade < 1 && ((Math.round(x) + Math.round(y)) % 2))) continue;
      b.set(x, y, k < 0.18 ? P.m : k < 0.55 ? (hot ? P.m : P.h) : k < 0.85 ? P.f : P.u);
    }
  }
}

// The spin's ring: a flat ellipse of fire about the waist. q (0-3) is where the blade is in the turn
// (front, toward you, behind, away); the ring is brightest just behind the blade, fading round.
function ring(b, cx, cy, q, hot, front) {
  const RX = 44, RY = 7, lead = [0, 90, 180, 270][q];
  for (let d = 0; d < 360; d += 1) {
    const a = (d * Math.PI) / 180, x = cx + Math.cos(a) * RX, y = cy + Math.sin(a) * RY;
    if ((Math.sin(a) >= 0) !== front || y > FLOOR) continue;
    const behind = (((lead - d) % 360) + 360) % 360;   // degrees the blade has already swept past this spot
    if (behind > 250) continue;
    const k = behind / 250, col = k < 0.12 ? P.m : k < 0.35 ? (hot ? P.m : P.h) : k < 0.7 ? P.f : P.u;
    if (k > 0.7 && (Math.round(x) + Math.round(y)) % 2) continue;
    b.set(x, y, col);
    if (k < 0.35) b.set(x, y + 1, P.f);
  }
}

function tail(b, root, end, hot) {
  const ctrl = [root[0] - 9, root[1] + 5];
  const pts = [];
  for (let k = 0; k <= 7; k++) {
    const t = k / 7, u = 1 - t;
    pts.push([u * u * root[0] + 2 * u * t * ctrl[0] + t * t * (root[0] + end[0]), u * u * root[1] + 2 * u * t * ctrl[1] + t * t * (root[1] + end[1])]);
  }
  for (let k = 0; k + 1 < pts.length; k++) b.line(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], P.x, 3);
  for (let k = 0; k + 1 < pts.length; k++) b.line(pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], P.n);
  pts.forEach(([x, y], k) => {
    const r = k % 2 ? P.s : P.k;
    b.rect(Math.round(x) - 1, Math.round(y) - 1, 3, 3, P.x).rect(Math.round(x) - 1, Math.round(y) - 1, 2, 2, r).set(x - 1, y - 1, P.b);
  });
  // The plug at the end, with a hooked prong.
  const [ex, ey] = pts[pts.length - 1].map(Math.round);
  b.rect(ex - 2, ey - 1, 5, 4, P.x).rect(ex - 1, ey, 3, 2, P.c).set(ex - 1, ey, P.l);
  b.set(ex + 3, ey + 1, P.l).set(ex + 3, ey, P.c).set(ex + 2, ey - 2, P.l).set(ex - 3, ey + 1, P.b);
  if (hot) b.set(ex, ey + 1, P.f);
}

function head(b, hx, hy, c, hot, tilt) {
  const sh = (x, y) => [hx + x + Math.round((tilt * (y + 11)) / 18), hy + y];
  const poly = pts => { const o = []; for (let k = 0; k < pts.length; k += 2) o.push(...sh(pts[k], pts[k + 1])); return o; };
  // Swept-back antennae and the cables that run into the neck.
  b.line(...sh(-3, -10), ...sh(-11, -13), P.x, 3).line(...sh(-3, -10), ...sh(-11, -13), P.s).set(...sh(-11, -13), P.l);
  b.line(...sh(-5, -3), ...sh(-10, 3), P.x, 3).line(...sh(-5, -3), ...sh(-9, 2), P.b);
  b.line(...sh(-4, 4), ...sh(-3, 10), P.n);
  // The skull: a crested dome, a brow like a drawn blade, hollow cheeks, a hanging jaw.
  b.poly(poly([-6, -2, -6, -7, -3, -10, 0, -12, 4, -11, 8, -7, 9, -3, 8, 1, 7, 4, 5, 7, 0, 8, -3, 5, -6, 4]), P.x);
  b.poly(poly([-5, -2, -5, -7, -3, -9, 0, -11, 4, -10, 7, -7, 8, -3, 7, 1, 6, 4, 4, 6, 0, 7, -2, 4, -5, 3]), P.s);
  b.poly(poly([-5, -3, -5, -7, -3, -9, 0, -11, 4, -10, 6, -8, 1, -6, -3, -3]), P.b);
  b.poly(poly([-5, -1, -5, 3, -2, 4, 0, 7, 3, 6, -1, -1]), P.k);
  b.line(...sh(-2, -9), ...sh(3, -10), P.l).line(...sh(0, -11), ...sh(-4, -8), P.c);
  // The brow: a hard shelf over the socket, the cheekbone below it.
  b.line(...sh(2, -6), ...sh(8, -4), P.x, 2).set(...sh(8, -5), P.l).set(...sh(7, -6), P.c);
  b.line(...sh(3, 2), ...sh(7, 1), P.b).set(...sh(7, 1), P.l);
  // Eye socket, then the glow.
  b.rect(...sh(3, -5), 5, 8, P.x);
  const vm = c.vis;
  const slit = hot ? P.m : P.f, rim = hot ? P.f : P.h;
  if (vm === 'slit') {
    b.rect(...sh(5, -4), 1, 6, slit).set(...sh(5, -4), rim).set(...sh(5, 1), P.f);
    if (hot) { b.rect(...sh(4, -3), 1, 4, P.f); b.rect(...sh(6, -3), 1, 4, P.f); }
  } else if (vm === 'cross') {
    const L = c.lens;
    b.rect(...sh(4, -6), 2, 10, P.f).rect(...sh(1, -3), 9, 2, P.f);
    b.rect(...sh(4, -5), 2, 8, P.h).rect(...sh(2, -3), 7, 2, P.h);
    if (L === 2) {
      b.rect(...sh(3, -4), 4, 4, P.m).rect(...sh(4, -6), 2, 10, P.m).rect(...sh(1, -3), 9, 2, P.m);
      for (const [x, y] of [[0, -4], [10, -4], [10, -1], [0, -1], [3, -7], [6, -7], [3, 5], [6, 5]]) b.set(...sh(x, y), P.f);
    } else {
      b.rect(...sh(4, -3), 2, 2, P.m);
    }
  } else if (vm === 'dim') {
    b.rect(...sh(5, -3), 1, 3, P.u).set(...sh(5, -1), P.f);
    b.line(...sh(1, -11), ...sh(5, 1), P.x).line(...sh(2, -11), ...sh(6, 1), P.c); // the crack
  }
  // Jaw: plates and teeth.
  b.rect(...sh(1, 4), 7, 3, P.x).line(...sh(1, 6), ...sh(6, 6), P.s);
  for (let x = 1; x <= 7; x += 2) b.set(...sh(x, 4), P.l).set(...sh(x, 5), P.c);
  b.set(...sh(-3, 3), P.b).set(...sh(-4, -2), P.l).set(...sh(-4, -6), P.l);
  // Bolts on the dome.
  b.set(...sh(-1, -6), P.l).set(...sh(2, -8), P.l);
}

// The ribcage: black iron bars with the ember core burning between them.
function cage(b, cx, cy, hot, shoulderY, hy, lean) {
  // Spine behind the cage, and the pelvis.
  b.line(cx - 5, cy - 8, cx - 4, cy + 8, P.x, 3).line(cx - 5, cy - 8, cx - 4, cy + 8, P.k);
  b.line(cx - 5, cy - 8, cx - 4, cy + 8, P.s);
  b.oval(cx, cy, 8, 9, P.x).oval(cx, cy, 7, 8, P.x);
  // The core.
  b.oval(cx + 1, cy, 5, 8, P.t).oval(cx + 1, cy, 4, 7, hot ? P.f : P.u).oval(cx + 1, cy, 3, 5, hot ? P.h : P.f).oval(cx + 1, cy - 1, 2, 3, hot ? P.m : P.h);
  if (hot) b.set(cx, cy - 2, P.m).set(cx + 1, cy + 3, P.m);
  // Ribs: curved bars, a highlight on top, shade beneath.
  for (let r = -6; r <= 6; r += 4) {
    const y = cy + r;
    b.line(cx - 6, y, cx + 6, y + 1, P.x, 2);
    b.line(cx - 6, y, cx + 6, y + 1, P.s);
    b.line(cx - 6, y - 1 + 1, cx + 5, y + 1, P.s);
    b.set(cx + 6, y + 1, P.b).set(cx + 5, y, P.b).set(cx - 6, y, P.b);
    b.set(cx - 3, y, P.b).set(cx + 3, y + 1, P.b);
  }
  // Sternum bar and rivets.
  b.line(cx + 6, cy - 7, cx + 6, cy + 7, P.x, 2).line(cx + 6, cy - 6, cx + 6, cy + 6, P.k);
  for (let r = -6; r <= 6; r += 4) b.set(cx + 6, cy + r, P.l);
  // Hot rim light between the bars.
  if (hot) for (let r = -5; r <= 5; r += 3) b.set(cx - 4, cy + r, P.f).set(cx + 5, cy + r, P.f);
  // Pelvis and waist bands.
  b.rect(cx - 6, cy + 8, 11, 4, P.x).rect(cx - 5, cy + 9, 9, 2, P.s).rect(cx - 5, cy + 9, 9, 1, P.b);
  b.set(cx - 4, cy + 10, P.l).set(cx, cy + 10, P.l).set(cx + 3, cy + 10, P.l);
}

function shoulder(b, x, y, hot, far) {
  b.poly([x - 4, y + 1, x - 3, y - 2, x + 1, y - 3, x + 4, y - 1, x + 3, y + 3, x - 2, y + 3], P.x);
  b.poly([x - 3, y + 1, x - 2, y - 1, x + 1, y - 2, x + 3, y - 1, x + 2, y + 2, x - 2, y + 2], far ? P.k : P.s);
  b.line(x - 2, y - 1, x + 2, y - 1, far ? P.s : P.b);
  // Vents.
  b.set(x - 1, y + 1, hot ? P.f : P.x).set(x + 1, y + 1, hot ? P.f : P.x).set(x, y, hot ? P.m : P.k);
  if (hot) b.set(x - 1, y, P.f).set(x + 1, y, P.f);
}

function draw(i, hot = false) {
  const c = cfg(i);
  const b0 = paintPad(W, H, PAD, b => {
    const hy = c.hy, cx = CX + c.lean, cy = hy - 8;
    const hipP = [CX - 1, hy], neck = [cx + 2, cy - 7];
    const sR = [neck[0] + 2, neck[1] + 3], sL = [neck[0] - 4, neck[1] + 3];
    const hd = [neck[0] + c.hdx, neck[1] - 2 + c.hdy];
    const farFoot = [CX + c.far[0] + 1, FLOOR - (c.far[1] || 0)], nearFoot = [CX + c.near[0] + 2, FLOOR - (c.near[1] || 0)];
    // The spin's ring of fire: the half behind the machine goes first.
    if (c.ring !== undefined) ring(b, CX, hy - 9, c.ring, hot, false);
    // Tail first (behind).
    tail(b, [CX - 5, hy + 1], c.tail, hot);
    // Far leg, far (left) arm.
    leg(b, [hipP[0] - 1, hipP[1] + 1], farFoot, true, hot);
    // The blade arm: behind the cage while it trails, in front once it reaches out.
    const back = c.blade.h[0] < 0;
    const eR = [sR[0] + c.blade.e[0], sR[1] + c.blade.e[1]], hR = [sR[0] + c.blade.h[0], sR[1] + c.blade.h[1]];
    if (back) arm(b, sR, eR, hR, false);
    // held at its far side (the thrust's draw): the blade goes behind the body, its point out in front
    if (c.bladeBehind) bladeAt(b, hR, c.blade.ang, c.blade.len, c.blade.heat, hot);
    // Far (left) arm, behind the cage.
    arm(b, sL, [sL[0] + c.left.e[0], sL[1] + c.left.e[1]], [sL[0] + c.left.h[0], sL[1] + c.left.h[1]], true);
    // Neck: stacked vertebrae and cables.
    const hbx = hd[0] - 1, hby = hd[1] + 7;
    for (let k = 0; k < 4; k++) {
      const t = k / 3, x = Math.round(neck[0] + (hbx - neck[0]) * t), y = Math.round(neck[1] + 1 + (hby - neck[1] - 1) * t);
      b.rect(x - 1, y - 1, 3, 2, P.x).set(x, y - 1, P.b).set(x, y, P.s);
    }
    // Torso.
    cage(b, cx, cy, hot);
    // The far forearm swings out below the ribs, clawed.
    arm(b, [sL[0] + c.left.e[0], sL[1] + c.left.e[1]], [sL[0] + c.left.e[0], sL[1] + c.left.e[1]], [sL[0] + c.left.h[0], sL[1] + c.left.h[1]], true);
    {
      const h = [sL[0] + c.left.h[0], sL[1] + c.left.h[1]];
      if (i === 10 || i === 11) claws(b, h, [[3, -2], [3, 0], [3, 2], [2, 3]]);
      else if (i === 12) claws(b, h, [[-2, -3], [0, -3], [2, -3]]);
      else claws(b, h, [[-1, 3], [1, 4], [3, 3]]);
    }
    // Near leg over the pelvis.
    leg(b, [hipP[0] + 1, hipP[1] + 1], nearFoot, false, hot);
    // Cables from the cage into the pelvis.
    b.line(cx - 2, cy + 8, CX - 2, hy + 3, P.n).line(cx + 1, cy + 8, CX + 1, hy + 3, P.o);
    // Shoulders, head.
    shoulder(b, sL[0] - 1, sL[1] - 1, hot, true);
    head(b, hd[0], hd[1], c, hot, c.tilt);
    shoulder(b, sR[0], sR[1] - 1, hot, false);
    // The blade arm, in front.
    if (!back) arm(b, sR, eR, hR, false);
    const reachR = 11 + c.blade.len;
    if (c.smear === 'A') smear(b, sR, reachR, -80, -16, 8, hot);
    if (c.smear === 'B') smear(b, sR, reachR, -20, 34, 5, hot, 0);
    if (c.sweep && Math.abs(c.sweep.to - c.sweep.from) > 5) smear(b, sR, reachR, c.sweep.from, c.sweep.to, c.sweep.impact ? 5 : 9, hot, c.sweep.impact || c.sweep.fade ? 0 : 1);
    if (c.ring !== undefined) ring(b, CX, hy - 9, c.ring, hot, true);
    if (c.stab) {
      // the thrust: streaks of heat torn off the blade, trailing back past the body
      const y0 = hR[1];
      for (const [dy, x0, x1, col] of [[-4, -26, 2, P.f], [-2, -34, 8, P.h], [0, -40, 14, P.m], [2, -30, 6, P.h], [4, -22, 0, P.f]]) {
        const a = hR[0] + x0 + (c.stab === 2 ? 8 : 0), z = hR[0] + x1;
        for (let x = a; x <= z; x++) if (c.stab === 1 || x % 2) b.set(x, y0 + dy, col);
      }
    }
    if (!c.bladeBehind) bladeAt(b, hR, c.blade.ang, c.blade.len, c.blade.heat, hot);
    if (c.drag || c.scrape) {
      // the point in the floor: a trail of sparks thrown off where it scrapes
      const a = (c.blade.ang * Math.PI) / 180, k = Math.min(c.blade.len, (FLOOR - hR[1]) / Math.max(0.2, Math.sin(a)));
      const tip = [Math.round(hR[0] + Math.cos(a) * k), FLOOR - 1];
      const pts = c.drag ? [[2, -2, P.f], [4, -1, P.h], [6, -3, P.f], [9, -2, P.u], [12, -4, P.u], [-2, -1, P.m], [7, -5, P.h]] : [[-3, -3, P.m], [3, -3, P.m], [-5, -5, P.f], [5, -6, P.f], [0, -7, P.h]];
      for (const [dx, dy, col] of pts) b.set(tip[0] + dx, tip[1] + dy, col);
      b.line(tip[0] - (c.drag ? 0 : 3), FLOOR, tip[0] + (c.drag ? 14 : 3), FLOOR, c.drag ? P.u : P.f);
    }
    if (c.smear === 'B' || (c.sweep && c.sweep.impact)) {
      // the blade bites the floor: a spray of sparks where it went in
      const a = (c.blade.ang * Math.PI) / 180, k = Math.min(c.blade.len, (FLOOR - hR[1]) / Math.max(0.2, Math.sin(a)));
      const tip = [hR[0] + Math.cos(a) * k, FLOOR - 1];
      for (const [dx, dy, col] of [[3, -3, P.m], [6, -2, P.f], [-3, -5, P.h], [9, -1, P.m], [1, -7, P.f], [5, -6, P.h], [11, -3, P.f], [-5, -2, P.f], [13, -5, P.h]]) b.set(tip[0] + dx, tip[1] + dy, col);
      b.line(tip[0] - 4, FLOOR, tip[0] + 6, FLOOR, P.f);
    }
    // Sparks on the hurt frame.
    if (c.spark) {
      for (const [x, y, col] of [[10, 12, P.m], [13, 8, P.f], [31, 6, P.f], [36, 11, P.m], [8, 20, P.h], [39, 18, P.f], [26, 3, P.m], [18, 5, P.h]]) b.set(x + OX, y + OY, col);
      for (const [x, y] of [[11, 12], [37, 11], [32, 6]]) b.set(x + OX + 1, y + OY + 1, P.h);
    }
    if (c.lens === 2) {
      // The beam's muzzle glare.
      const gx = hd[0] + 8, gy = hd[1] - 1;
      for (const [dx, dy, col] of [[0, 0, P.m], [1, 0, P.f], [2, 0, P.h], [0, -2, P.f], [0, 2, P.f], [1, -1, P.h], [1, 1, P.h]]) b.set(gx + dx, gy + dy, col);
    }
  });
  rim(b0);
  if (i === 5 || i === 6) return glitch(b0, i);
  return b0;
}

// Rim light: a lighter edge wherever a plate meets the dark above it, for volume.
function rim(b) {
  const up = { [P.k]: P.s, [P.s]: P.b, [P.b]: P.c, [P.n]: P.o };
  const add = [];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const c = b.get(x, y), n = up[c];
    if (n && (!b.get(x, y - 1) || b.get(x, y - 1) === P.x)) add.push(x, y, n);
  }
  for (let k = 0; k < add.length; k += 3) b.set(add[k], add[k + 1], add[k + 2]);
}

// The blink: horizontal slices of the machine slip sideways, rows drop out, scanlines open.
function glitch(b, i) {
  const out = new Array(b.px.length).fill(null), hard = i === 6, pw = b.w, ox = PAD.left, oy = PAD.top;
  const SHIFT = [0, 2, -3, 1, 4, -2, 0, 3, -1, -4, 2];
  for (let y = 0; y < H; y++) {
    const band = Math.floor(y / 3);
    const gap = hard ? (y % 3 === 2 || band % 4 === 1 || (y > 24 + OY && band % 3 === 0)) : (y % 6 === 5 || band % 7 === 3);
    if (gap) {
      // A thin ember scanline remains where a row was lost.
      if (hard && y % 6 === 2) for (let x = 14 + OX; x < 30 + OX; x++) if (b.get(x + ox, y + 1 + oy)) out[(y + oy) * pw + x + ox] = x % 3 ? null : P.f;
      continue;
    }
    const s = SHIFT[(band * 3 + i) % SHIFT.length] * (hard ? 1 : (band % 2 ? 1 : 0));
    for (let x = 0; x < W; x++) {
      const c = b.get(x + ox, y + oy);
      if (!c) continue;
      if (hard && band % 3 === 0 && x > CX + 2) continue;
      const nx = x + s;
      if (nx >= 0 && nx < W) out[(y + oy) * pw + nx + ox] = c;
    }
  }
  b.px = out;
  return b;
}

// Frames bake one at a time on first use (R-PLAY-1/R-PLAY-2): this is the largest foe sheet, so
// the Works idle warmer advances it slice by slice instead of painting all 44 frames at once.
const frames = lazyPoses(FRAMES, i => draw(i));
const hot = lazyPoses(FRAMES, i => draw(i, true));
export function revenantPose(e) {
  if (e.stunT > 0) return 12;
  const t = posTime(e.stateT);
  switch (e.state) {
    case 'blinkOut': return t < posTime(e.blinkT) * 0.5 ? 5 : 6;
    case 'phase': return 5;
    case 'blinkIn': return 7;
    case 'slashWind': {
      const f = (CUT_FRAMES[e.cut] || CUT_FRAMES.cleave).wind, k = t / (posTime(e.windT) || (e.hot ? 0.2 : 0.26));
      if (f === CUT_FRAMES.cleave.wind) return k < 0.3 ? 13 : k < 0.55 ? RAISE : 8;
      return f[clampIndex(Math.floor(k * f.length), f.length)];
    }
    case 'slash': { const f = (CUT_FRAMES[e.cut] || CUT_FRAMES.cleave).swing; return f[clampIndex(Math.floor((t / (posTime(e.slashT) || 0.2)) * f.length), f.length)]; }
    case 'aim': return 10;
    case 'beam': return 11;
    case 'recover': { const f = (CUT_FRAMES[e.cut] || CUT_FRAMES.cleave).after; return e.after === 'slash' && t < 0.14 ? f[0] : t < 0.3 ? 15 : 4; }
    default: return Math.abs(e.vx || 0) > 2 ? wrapIndex(posTime(e.animT) * 7, 4) : 4;
  }
}
// The sheet state/frame the Revenant draws (shared with the combat hurtbox, hitboxes.js).
export function revenantSheetPose(e, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  return { state: 'all', frame: revenantPose(e) };
}
FOES.wk_revenant = (g, e, world, t, life) => {
  const p = revenantSheetPose(e);
  return show(g, e.hot ? hot : frames, p.state === 'hit' ? 0 : p.frame, e, e.y + e.h, DH, life);
};
// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_revenant', (e) => revenantSheetPose(e));
// The remains anchor: the sprite top sits 33 + OY px above the body centre (the feet are 15 below it).
let deadHook = null;
FOES.wk_revenant.dead = (g, e, world, t, life) =>
  (deadHook || (deadHook = remains(frames[12], 33 + OY + PAD.top)))(g, e, world, t, life);

// The sprite sheet for the art tools (SHEETS in ../actors.js).
const cut = c => [...CUT_FRAMES[c].wind, ...CUT_FRAMES[c].swing, ...CUT_FRAMES[c].after];
const REV_SLICES = { walk: span(0, 3), all: span(0, FRAMES - 1), cleave: cut('cleave'), rise: cut('rise'), thrust: cut('thrust'), sweep: cut('sweep'), rend: cut('rend'), hit: ['hit'] };
sheet('wk_revenant', { group: 'foe', file: import.meta.url, hook: 'wk_revenant', ...listSheet(() => frames, REV_SLICES, { warmExtra: (s, i) => hot[REV_SLICES[s][i]] }) });
