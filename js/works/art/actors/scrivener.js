// THE SCRIVENER (B15, BOSSES.scrivener; the Vertebrae's optional mini boss, js/works/bosses/scrivener.js).
// A ledger that walks on four quill pens. Its head is an inkwell with one eye swimming in the ink;
// its body is an open book whose pages are teeth. Drawn facing right (flipped to face left),
// 156 x 140, feet at (74, 136). Frames bake lazily and warm up in idle time (warm.js, R7-3),
// never on the drawn frame, so entering the Scriptorium never stalls. Also draws the telegraphs and the Ink Echo (renderFx, drawLookEcho).
import { registerActorPose } from '../../../entities/hitboxes.js';
import { BOSSES, FRAMES, onInit, sheet, spriteSheet } from '../actors.js';
import { put, flashed } from './kit.js';
import { px, pxPad, bake, ink, IRON, BRASS, BONE, CRIM, PORC, HEART, NIGHT, VIOL, gold, milk, fire, ICE } from './kit2.js';
import { makeFrameWarmer } from './warm.js';
import { renderFx, poseOf } from '../../bosses/scrivener.js';
import { drawLookEcho } from '../../view/look.js';
import { ENV_OPTS } from '../../../env/env.js';

const W = 156, H = 140;
const X = 74, Y = 136; // feet line
const PAD = { top: 12 }, ANCHOR_Y = Y + PAD.top;
const INKR = ['#07060d', '#0f0c1c', '#1c1630', '#2f2550', '#4a3a78'];
const GLASS = ['#1b2c3a', '#2c4a5c', '#4f7d8c', '#8fc3c6', '#d9f4ee'];
const FEATH = ['#3a3450', '#6c6688', '#a8a4c0', '#dcd8ea', '#fbf9ff'];
const wave = [0, 1, 2, 1, 0, -1, -2, -1];

// A quill leg: hip -> knee is a thin jointed iron limb; knee -> floor is a whole quill pen:
// the feather at the top (by the knee), the bare shaft, the brass nib stabbing the floor.
function leg(b, hx, hy, kx, ky, fx, fy, back, i) {
  const F_ = back ? FEATH.slice(0, 4) : FEATH, B_ = back ? BONE.slice(0, 5) : BONE;
  b.limb([hx, hy, 2.2, kx, ky, 1.6], back ? IRON.slice(0, 4) : IRON.slice(1));
  const dx = fx - kx, dy = fy - ky, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  // feather: barbs along the top 45% of the quill, longest in the middle, swept back up
  const n = 9;
  for (let k = 0; k <= n; k++) {
    const t = 0.02 + (k / n) * 0.43, x = kx + dx * t, y = ky + dy * t, len = 2 + Math.sin((k / n) * Math.PI) * 6;
    b.tube(x, y, x + nx * len - ux * 4, y + ny * len - uy * 4, 1.2, 0.4, F_);
    b.tube(x, y, x - nx * len * 0.85 - ux * 4, y - ny * len * 0.85 - uy * 4, 1.1, 0.4, back ? F_.slice(0, 3) : F_.slice(0, 4));
  }
  const mx = fx - ux * 9, my = fy - uy * 9;
  b.tube(kx, ky, mx, my, 1.4, 1.0, B_);
  b.part(t => {
    t.spoly([mx + nx * 2.6, my + ny * 2.6, mx - nx * 2.6, my - ny * 2.6, fx, fy], back ? BRASS.slice(0, 5) : BRASS);
    t.line(Math.round(mx + ux * 2), Math.round(my + uy * 2), Math.round(fx - ux), Math.round(fy - uy), INKR[0]);
  });
  b.ball(kx, ky, 2.6, back ? IRON.slice(0, 5) : IRON);
  if (!back && i % 4 < 2) b.set(fx, fy, INKR[3]);
}

// The open ledger: the spine on the left, covers open to the right like jaws, pages for teeth.
function book(b, cx, cy, gape, i, hurt) {
  const up = -14 - gape, dn = 12 + gape * 0.6;
  // back cover + upper jaw
  const top = b.spoly([cx - 26, cy - 4, cx - 22, cy - 12, cx + 26, cy + up - 2, cx + 30, cy + up + 4, cx - 18, cy + 2], CRIM, { dither: 0.3 });
  b.rim(top, 0, -1, CRIM[5]);
  const bot = b.spoly([cx - 26, cy + 4, cx - 18, cy - 2, cx + 30, cy + dn - 4, cx + 26, cy + dn + 3, cx - 22, cy + 12], CRIM.slice(0, 5), { dither: 0.3 });
  b.rim(bot, 0, 1, CRIM[1]);
  // the maw: dark red throat
  b.spoly([cx - 16, cy, cx + 26, cy + up + 6, cx + 26, cy + dn - 6], hurt ? ['#2a0a16', '#5e1226'] : ['#12060c', HEART[0], HEART[1], HEART[2]], { dither: 0.4 });
  // page teeth along both jaws
  for (let k = 0; k < 7; k++) {
    const t = (k + 0.5) / 7;
    const ux = cx - 14 + t * 40, uy = cy - 3 + (up + 3) * t + 3;
    const lx = cx - 14 + t * 40, ly = cy + 3 + (dn - 3) * t - 3;
    const L = 3 + (k % 2) * 2 + (k > 4 ? 1 : 0);
    b.part(q => q.spoly([ux - 2, uy - 1, ux + 2, uy - 1, ux + 0.5, uy + L], PORC, { dither: 0.2 }));
    b.part(q => q.spoly([lx - 2, ly + 1, lx + 2, ly + 1, lx + 0.5, ly - L], PORC.slice(0, 4), { dither: 0.2 }));
  }
  // an ink tongue lolling out, curling
  const tw = wave[i] * 0.6;
  b.part(q => q.limb([cx - 6, cy + 2, 2.6, cx + 10, cy + 3 + tw, 2.4, cx + 22 + gape * 0.4, cy + 2 - tw, 1.8, cx + 27 + gape * 0.5, cy - 2, 0.8], INKR, { bias: 0.15 }));
  // brass corners and clasp on the jaws
  b.part(q => { q.ball(cx + 27, cy + up + 2, 2.4, BRASS); q.ball(cx + 27, cy + dn - 1, 2.2, BRASS); });
  // spine: ribbed leather with gilt bands
  const sp = b.spoly([cx - 30, cy - 12, cx - 22, cy - 14, cx - 20, cy + 14, cx - 28, cy + 12], CRIM.slice(1), { dither: 0.2 });
  b.rim(sp, -1, 0, CRIM[5]);
  for (const dy of [-9, -3, 3, 9]) b.line(cx - 29, cy + dy, cx - 21, cy + dy - 1, BRASS[4]);
  // ruled lines of writing on the visible page edge of the top jaw
  for (let k = 0; k < 4; k++) b.line(cx - 12 + k * 9, cy - 6 - k * 3 - gape * 0.25 * k / 3, cx - 6 + k * 9, cy - 8 - k * 3 - gape * 0.25 * k / 3, INKR[2]);
}

// A red ribbon bookmark hanging from the spine, swaying.
function ribbon(b, x, y, i) {
  const w = wave[i];
  b.limb([x, y, 1.6, x - 3 + w, y + 10, 1.6, x - 1 + w * 1.5, y + 20, 1.6], ['#5e1226', '#9c2236', '#d13c3f', '#ff7a5c']);
  b.part(q => q.spoly([x - 3 + w * 1.5, y + 20, x + 1 + w * 1.5, y + 20, x - 1 + w * 1.5, y + 25], ['#9c2236', '#d13c3f']));
}

// The inkwell head: a square glass bottle, ink sloshing inside, one eye floating in it.
function inkwell(b, hx, hy, i, eye, slosh) {
  const g = b.spoly([hx - 15, hy - 12, hx + 15, hy - 12, hx + 17, hy + 14, hx - 17, hy + 14], GLASS, { dither: 0.4, edge: 0.4 });
  b.rim(g, -1, -1, GLASS[4]);
  // the ink inside (fills most of the bottle), its surface tilting
  const s = wave[i] * 0.6 * slosh;
  b.spoly([hx - 14, hy - 5 + s, hx + 14, hy - 5 - s, hx + 15, hy + 13, hx - 15, hy + 13], INKR, { dither: 0.3 });
  b.line(hx - 13, hy - 5 + s, hx + 13, hy - 5 - s, INKR[4]);
  // the eye
  const ex = hx + 2, ey = hy + 4;
  if (eye === 'shut') {
    b.line(ex - 6, ey, ex + 6, ey, VIOL[4]).line(ex - 5, ey + 1, ex + 5, ey + 1, INKR[4]);
    for (const dx of [-4, 0, 4]) b.set(ex + dx, ey + 2, VIOL[3]);
  } else {
    const r = eye === 'wide' ? 8 : 7;
    b.soval(ex, ey, r + 1, r, PORC.slice(1), { dither: 0.2 });
    // veins
    b.line(ex - r, ey + 1, ex - r + 3, ey + 2, CRIM[4]).line(ex + r - 1, ey - 2, ex + r - 4, ey - 1, CRIM[4]);
    const ir = eye === 'wide' ? 5.2 : 4.2, lx = eye === 'look' ? 1.5 : 0.5;
    b.soval(ex + lx, ey, ir, ir, eye === 'wide' ? ['#7a3a00', '#c46a00', gold, '#fff0a0'] : ['#5c3522', '#93582a', '#cc8a37', gold], { dither: 0.2 });
    b.rect(Math.round(ex + lx), Math.round(ey - ir + 1), 1, Math.round(ir * 2 - 1), INKR[0]);
    b.set(Math.round(ex + lx - 2), Math.round(ey - 2), milk);
  }
  // glass highlights over everything
  b.line(hx - 13, hy - 10, hx - 13, hy + 4, GLASS[4]).line(hx - 12, hy - 10, hx - 12, hy - 5, GLASS[3]);
  b.set(hx + 11, hy + 9, GLASS[4]);
  // brass collar and the neck of the bottle, no cork: ink spills over the lip
  b.part(q => {
    q.spoly([hx - 8, hy - 18, hx + 8, hy - 18, hx + 9, hy - 12, hx - 9, hy - 12], BRASS, { dither: 0.3 });
    q.spoly([hx - 6, hy - 21, hx + 6, hy - 21, hx + 6, hy - 18, hx - 6, hy - 18], GLASS);
    q.rect(hx - 4, hy - 21, 8, 1, INKR[0]);
  });
  // drips running down the glass
  const d = i % 8;
  b.part(q => {
    q.limb([hx + 6, hy - 18, 1.2, hx + 9, hy - 10, 1.4, hx + 10, hy - 2 + d, 1.6], INKR);
    q.limb([hx - 5, hy - 18, 1.0, hx - 8, hy - 12, 1.2, hx - 9, hy - 6 + (d % 4), 1.3], INKR);
    if (d > 3) q.ball(hx + 10, hy + 3 + d * 2, 1.4, INKR);
  });
}

// The writing arm: from the shoulder, two segments, a giant quill in its claw.
function arm(b, sx, sy, state, i) {
  let ex, ey, hx, hy, ang;
  const w = wave[i];
  if (state === 'read') { ex = sx + 12; ey = sy - 16; hx = sx + 20; hy = sy - 32 + w * 0.5; ang = -1.9; }
  else if (state === 'cast') { ex = sx + 18; ey = sy - 2; hx = sx + 36; hy = sy - 2; ang = -0.15; }
  else if (state === 'hurt') { ex = sx + 4; ey = sy + 10; hx = sx - 2; hy = sy + 22; ang = 1.9; }
  else { // write: little loops in the air
    const a = i / 8 * Math.PI * 2;
    ex = sx + 16; ey = sy + 2; hx = sx + 30 + Math.cos(a) * 5; hy = sy - 4 + Math.sin(a) * 4; ang = -0.9 + Math.sin(a) * 0.2;
  }
  // the quill (drawn first so the claw sits over it)
  const qx = hx + Math.cos(ang) * 26, qy = hy + Math.sin(ang) * 26, nx = hx - Math.cos(ang) * 10, ny = hy - Math.sin(ang) * 10;
  b.part(q => {
    const dx = Math.cos(ang), dy = Math.sin(ang), px_ = -dy, py_ = dx;
    for (let k = 2; k < 14; k++) {
      const t = k / 14, x = hx + dx * 26 * t, y = hy + dy * 26 * t, L = 3 + Math.sin(t * Math.PI) * 6;
      q.tube(x, y, x + px_ * L - dx * 2, y + py_ * L - dy * 2, 1.2, 0.4, VIOL.concat(['#b9a0d8']));
      q.tube(x, y, x - px_ * L * 0.7 - dx * 2, y - py_ * L * 0.7 - dy * 2, 1.0, 0.4, VIOL);
    }
    q.tube(hx, hy, qx, qy, 0.9, 0.5, FEATH);
  });
  b.part(q => {
    q.spoly([hx - Math.sin(ang) * 2, hy + Math.cos(ang) * 2, hx + Math.sin(ang) * 2, hy - Math.cos(ang) * 2, nx, ny], BRASS, { dither: 0.2 });
    q.set(Math.round(nx), Math.round(ny), state === 'cast' ? fire : gold);
  });
  // arm: thin and long, like a page-turning finger joint
  b.part(q => q.limb([sx, sy, 2.6, ex, ey, 2.0, hx, hy, 1.6], CRIM.slice(1)));
  b.part(q => { q.ball(hx, hy, 2.6, IRON); q.ball(ex, ey, 2.0, BRASS); });
}

function scrivFrame(state, i) {
  const w = wave[i];
  const hurt = state === 'hurt';
  const walk = state === 'walk';
  // body bob and the jaw gape
  const bob = hurt ? 4 : walk ? Math.abs(w) : state === 'read' ? -2 : Math.round(w * 0.5);
  const gape = state === 'cast' ? 8 + (i % 2) * 2 : hurt ? 6 : state === 'read' ? 2 : 1 + (i % 4 === 1 ? 1 : 0);
  const cx = X + 2, cy = Y - 70 + bob;
  return pxPad(W, H, PAD, b => {
    // feet positions (front pair to the right). Walking shuffles them.
    const step = walk ? i : 0;
    const off = k => walk ? Math.round(Math.sin((step / 8 + k / 4) * Math.PI * 2) * 5) : 0;
    const lift = k => walk ? Math.max(0, Math.round(Math.sin((step / 8 + k / 4) * Math.PI * 2) * 4)) : 0;
    const feet = [[X - 50 + off(0), Y - lift(0)], [X - 22 + off(1), Y - lift(1)], [X + 26 + off(2), Y - lift(2)], [X + 58 + off(3), Y - lift(3)]];
    const knees = [[X - 46, cy - 26 + lift(0)], [X - 30, cy - 34 + lift(1)], [X + 32, cy - 34 + lift(2)], [X + 52, cy - 24 + lift(3)]];
    // back legs first (darker), then the ribbon, the body, the front legs
    b.part(t => { leg(t, cx - 14, cy - 2, ...knees[1], ...feet[1], true, i); leg(t, cx + 8, cy, ...knees[2], ...feet[2], true, i); });
    b.part(t => ribbon(t, cx - 24, cy + 12, i));
    b.part(t => book(t, cx, cy, gape, i, hurt));
    b.part(t => { leg(t, cx - 20, cy + 4, ...knees[0], ...feet[0], false, i); leg(t, cx + 14, cy + 6, ...knees[3], ...feet[3], false, i); });
    // neck: brass vertebrae from the spine up to the inkwell
    const hx = cx - 8 + (hurt ? -4 : 0), hy = cy - 44 + (hurt ? 28 : 0) + (state === 'read' ? -4 : 0);
    b.part(t => { for (let k = 0; k <= 6; k++) { const u = k / 6, sx = cx - 22 + (hx - cx + 22) * u - Math.sin(u * Math.PI) * 8, sy = cy - 10 + (hy + 4 - cy + 10) * u; t.ball(sx, sy, 3.6 - u * 0.6, BRASS); } });
    b.part(t => inkwell(t, hx, hy, i, hurt ? 'shut' : state === 'read' ? 'wide' : state === 'cast' ? 'look' : 'calm', hurt ? 2 : 1));
    b.part(t => arm(t, cx + 4, cy - 14, state, i));
  }).outline(ink);
}
const STATES = ['write', 'read', 'cast', 'walk', 'hurt'];

function blot(i, ramp) {
  return px(9, 9, b => { b.ball(4, 4, 3 - (i % 2) * 0.4, ramp); b.set(3, 3, ramp[ramp.length - 1]); if (i > 1) b.set(i === 2 ? 1 : 7, i === 2 ? 7 : 1, ramp[1]); }).outline(ink);
}

const cache = new Map();
const WARM = [];
for (const s of STATES) for (let i = 0; i < 8; i++) WARM.push([s, i]);
function frame(s, i, hit) {
  const k = s + i;
  let f = cache.get(k);
  if (!f) { const b = scrivFrame(s, i); f = { cv: bake(b), b, hit: null }; cache.set(k, f); }
  if (!hit) return f.cv;
  if (!f.hit) f.hit = bake(flashed(f.b));
  return f.hit;
}
// Remaining frames bake in idle time, never on the drawn frame (R7-3).
const warmer = makeFrameWarmer(WARM, (s, i) => frame(s, i));

onInit(() => {
  FRAMES.wk_sc_blot = [0, 1, 2, 3].map(i => bake(blot(i, INKR)));
  FRAMES.wk_sc_blot_returned = [0, 1, 2, 3].map(i => bake(blot(i, ICE)));
});

BOSSES.scrivener = (g, world, st, t) => {
  if (!st || !st.A) return false;
  t = world.t || t || 0;
  warmer.schedule();
  const calm = !!ENV_OPTS.reduceFlashes;
  renderFx(g, world, st, 'under');
  const { pose, i } = poseOf(st, t);
  if (st.state === 'dead') g.globalAlpha = 0.55;
  put(g, frame(pose, i, st.flash > 0 && !calm), st.bx, st.A.floorY, st.face < 0, X, ANCHOR_Y);
  g.globalAlpha = 1;
  renderFx(g, world, st, 'over', drawLookEcho);
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('scrivener', { group: 'boss', file: import.meta.url, hook: 'scrivener', ...spriteSheet((s, i) => frame(s, i), Object.fromEntries(STATES.map(s => [s, 8])), { anchor: { x: 74, y: ANCHOR_Y, base: 'feet', dy: -53 }, warmExtra: (s, i) => frame(s, i, true) }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('sc_body', (e, world) => { const f = poseOf(e.boss, (world && world.t) || 0); return { state: f.pose, frame: f.i }; });
registerActorPose('sc_head', (e, world) => { const f = poseOf(e.boss, (world && world.t) || 0); return { state: f.pose, frame: f.i }; });
