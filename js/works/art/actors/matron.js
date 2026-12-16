// THE STITCH MATRON (B13, BOSSES.matron; the Vertebrae's optional mini boss,
// js/works/bosses/matron.js). The Works' seamstress, who sews trespassers into the walls: a spool of
// red thread on a harness, a hooded gaunt face with one brass button eye sewn on, a pincushion heart
// bristling with pins, a patched skirt hemmed with pins, a long needle in one hand and the thread in
// two hooked hands. Drawn facing right (flipped to face left), 150 x 128, feet at (62, 124).
// Frames bake lazily and warm up in idle time (warm.js, R7-3), never on the drawn frame, so
// entering the loft never stalls. Also draws the telegraphs (renderFx) and the needles she throws.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { BOSSES, FRAMES, onInit, sheet, spriteSheet } from '../actors.js';
import { put, flashed } from './kit.js';
import { px, pxPad, bake, ink, gold, milk, fire, IRON, BRASS, CRIM, SKIN, WOOD, TEAL, VIOL, NIGHT, BONE, FIRE, ICE } from './kit2.js';
import { makeFrameWarmer } from './warm.js';
import { renderFx, poseOf } from '../../bosses/matron.js';
import { ENV_OPTS } from '../../../env/env.js';

const W = 150, H = 128, X = 62, Y = 124;
const wave = [0, 1, 2, 1, 0, -1, -2, -1];
const dim = r => r.slice(0, -1);
const THREAD = ['#3a1328', '#7a1f34', '#b8303c', '#e2564a', '#ff8a6a'];

function spool(b, sx, sy, i, hot) {
  // core of wound thread, shaded as a cylinder, with turning bands
  b.spoly([sx - 11, sy - 17, sx + 11, sy - 17, sx + 11, sy + 17, sx - 11, sy + 17], THREAD, { dither: 0.3 });
  for (let y = -16; y <= 16; y += 3) { const yy = sy + y + (i % 3); if (yy < sy + 17) b.line(sx - 10, yy, sx + 10, yy, THREAD[0]); }
  b.line(sx - 8, sy - 16, sx - 8, sy + 16, THREAD[4]).line(sx - 7, sy - 16, sx - 7, sy + 16, THREAD[3]);
  // loose end of thread
  b.tube(sx + 11, sy + 4, sx + 15, sy + 10, 0.5, 0.5, THREAD);
  for (const fy of [sy - 19, sy + 18]) {
    b.soval(sx, fy, 15, 3.6, WOOD);
    b.line(sx - 12, fy - 2, sx + 12, fy - 2, WOOD[4]);
    for (let k = -3; k <= 3; k++) b.set(sx + k * 4, fy + 1, BRASS[4]);
  }
  // spindle pin with a brass finial
  b.tube(sx, sy - 31, sx, sy - 22, 1.3, 1.3, IRON);
  b.ball(sx, sy - 32, 2.2, hot ? FIRE : BRASS);
}

function skirt(b, cx, i, hot) {
  const w = wave[i], top = Y - 50;
  const hem = [];
  for (let k = 0; k <= 14; k++) hem.push([cx - 28 + k * 4 + (k % 2 ? w * 0.6 : 0), Y - (k % 2 ? 5 : 0) - (k % 3 === 0 ? 2 : 0)]);
  const sk = b.spoly([cx - 8, top, cx + 8, top, cx + 18, top + 22, ...hem.reverse().flat(), cx - 22, top + 22], VIOL, { dither: 0.25 });
  b.rim(sk, -1, 0, VIOL[4]);
  // patches
  b.spoly([cx - 20, top + 24, cx - 6, top + 21, cx - 5, top + 40, cx - 22, top + 42], dim(VIOL), { dither: 0.2 });
  b.spoly([cx - 3, top + 26, cx + 13, top + 23, cx + 17, top + 40, cx, top + 44], TEAL, { dither: 0.2 });
  b.spoly([cx - 12, top + 3, cx + 5, top + 3, cx + 7, top + 16, cx - 13, top + 17], CRIM, { dither: 0.2 });
  // folds
  for (const f of [-16, -9, 4, 11]) b.tube(cx + f * 0.5, top + 6, cx + f + w * 0.5, Y - 6, 0.5, 0.8, [VIOL[0], VIOL[1]]);
  const seam = (x0, y0, x1, y1) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0)); for (let k = 0; k < n; k += 3) b.set(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, BONE[4]); };
  seam(cx - 20, top + 24, cx - 6, top + 21); seam(cx - 5, top + 22, cx - 5, top + 40); seam(cx - 3, top + 26, cx + 13, top + 23);
  seam(cx - 12, top + 17, cx + 7, top + 16); seam(cx + 14, top + 24, cx + 17, top + 40); seam(cx - 12, top + 3, cx - 13, top + 17);
  // pins in the hem and a measuring tape belt
  for (const [px0, ln] of [[-24, 5], [-14, 7], [-2, 4], [9, 6], [19, 5]]) { b.tube(cx + px0, Y - 3 - ln, cx + px0, Y - 2, 0.4, 0.4, IRON); b.set(cx + px0, Y - 4 - ln, hot ? fire : BRASS[5]); }
  for (let k = -9; k <= 9; k++) b.set(cx + k, top + 1, k % 2 ? BONE[4] : ink);
}

function apron(b, cx, hot) {
  const top = Y - 48;
  const m = b.spoly([cx + 3, top, cx + 15, top + 3, cx + 19, top + 28, cx + 11, top + 33, cx + 6, top + 26], BONE, { bias: 0.1, dither: 0.2 });
  b.rim(m, 1, 0, BONE[5]);
  // pinned paper pattern pieces with dashed cut lines
  for (let k = 0; k < 5; k++) for (let x = 0; x < 6; x += 2) b.set(cx + 8 + x, top + 6 + k * 5 + (x > 2 ? 1 : 0), k === 2 ? THREAD[2] : BONE[1]);
  b.tube(cx + 12, top + 1, cx + 12, top + 6, 0.4, 0.4, IRON); b.set(cx + 12, top, hot ? fire : BRASS[5]);
}

function torso(b, cx, lean, hot) {
  const tx = cx + 5 + lean, ty = Y - 66;
  const m = b.spoly([tx - 14, ty + 16, tx - 13, ty - 2, tx - 5, ty - 13, tx + 8, ty - 13, tx + 14, ty - 2, tx + 11, ty + 16], VIOL, { dither: 0.25 });
  b.rim(m, 0, -1, VIOL[4]);
  // exposed gaunt chest
  b.spoly([tx + 1, ty - 9, tx + 11, ty - 8, tx + 11, ty + 5, tx + 4, ty + 8], SKIN);
  for (let j = 0; j < 3; j++) b.limb([tx + 3, ty - 5 + j * 4, 0.6, tx + 10, ty - 4 + j * 4, 0.7], SKIN, { bias: 0.2 });
  // pincushion heart bristling with pins
  b.ball(tx + 5, ty + 1, 3.6, hot ? FIRE.slice(0, 5) : THREAD);
  b.set(tx + 4, ty, hot ? milk : THREAD[4]);
  for (const [dx, dy] of [[-4, -4], [1, -6], [5, -3], [-5, 1], [4, 3]]) { b.tube(tx + 5, ty + 1, tx + 5 + dx, ty + 1 + dy, 0.4, 0.4, IRON); b.set(tx + 5 + dx, ty + 1 + dy, BRASS[5]); }
  // collar of pleated lace
  for (let k = -12; k <= 10; k++) b.set(tx + k, ty - 13 + Math.round(Math.abs(k) / 5), k % 2 ? BONE[5] : BONE[3]);
}

function veil(b, cx, lean, spent, i) {
  const hx = cx + 22 + lean, hy = Y - 84 + (spent ? 6 : 0), w = wave[i];
  const v = b.spoly([hx - 9, hy - 14, hx + 6, hy - 17, hx + 12, hy - 9, hx + 4, hy - 4, hx - 6, hy + 8, hx - 22, hy + 20, hx - 30 - w, hy + 40,
    hx - 36 - w, hy + 32, hx - 32 - w, hy + 24, hx - 26, hy + 4], NIGHT, { dither: 0.2 });
  b.rim(v, 0, -1, NIGHT[5]);
  b.tube(hx - 12, hy - 4, hx - 31 - w, hy + 33, 0.5, 0.8, [NIGHT[0], NIGHT[1]]);
  for (let k = 0; k < 7; k++) b.set(hx - 34 - w + k * 1.5, hy + 37 - (k % 2) * 3, k % 2 ? THREAD[3] : NIGHT[4]);
}

function face(b, cx, lean, hot, spent) {
  const hx = cx + 22 + lean, hy = Y - 84 + (spent ? 6 : 0);
  // hood brim framing the face
  b.spoly([hx - 9, hy - 14, hx + 6, hy - 17, hx + 13, hy - 10, hx + 9, hy - 9, hx, hy - 11, hx - 7, hy - 6, hx - 9, hy + 6, hx - 12, hy - 2], NIGHT, { dither: 0.2 });
  // long gaunt face
  b.spoly([hx - 6, hy - 9, hx + 3, hy - 11, hx + 10, hy - 7, hx + 12, hy, hx + 11, hy + 6, hx + 8, hy + 12, hx + 3, hy + 15, hx - 2, hy + 13, hx - 6, hy + 4], SKIN, { bias: 0.15, dither: 0.3 });
  // sunken sockets
  b.soval(hx + 1, hy - 2, 3, 2.6, ['#0b0a14', SKIN[0]], { dither: 0 });
  b.soval(hx + 8, hy - 2, 2.4, 2.4, ['#0b0a14', SKIN[0]], { dither: 0 });
  // one eye a brass button sewn on, crossed with thread; the other alive
  b.ball(hx + 1, hy - 2, 2.2, BRASS); b.set(hx + 1, hy - 2, ink).set(hx, hy - 3, ink).set(hx - 1, hy - 4, BRASS[5]);
  b.line(hx - 1, hy - 4, hx + 3, hy, THREAD[3]).line(hx + 3, hy - 4, hx - 1, hy, THREAD[3]);
  if (spent) b.line(hx + 7, hy - 2, hx + 9, hy - 2, SKIN[1]);
  else { b.rect(hx + 7, hy - 3, 2, 2, hot ? fire : '#c8ffff'); b.set(hx + 7, hy - 3, hot ? milk : '#ffffff'); }
  // brow and hooked nose
  b.line(hx + 6, hy - 5, hx + 10, hy - 6, SKIN[1]);
  b.line(hx + 10, hy - 1, hx + 13, hy + 4, SKIN[4]).line(hx + 11, hy - 1, hx + 13, hy + 5, SKIN[2]).set(hx + 12, hy + 5, SKIN[0]);
  // cheekbone and hollow
  b.line(hx + 2, hy + 3, hx + 6, hy + 3, SKIN[5]).line(hx + 2, hy + 5, hx + 5, hy + 7, SKIN[1]);
  // stitched-shut mouth
  b.line(hx + 2, hy + 10, hx + 9, hy + 9, ink);
  for (let k = 0; k < 4; k++) b.line(hx + 3 + k * 2, hy + 8, hx + 3 + k * 2, hy + 11, THREAD[3]);
  // wisps of white hair and brass spectacles pushed up on the brow
  for (let k = 0; k < 4; k++) b.line(hx - 5 + k, hy - 10, hx - 8 + k, hy - 3 + k, BONE[5]);
  b.line(hx - 1, hy - 9, hx + 10, hy - 9, BRASS[2]);
  b.ball(hx + 1, hy - 9, 1.6, BRASS); b.ball(hx + 8, hy - 9, 1.6, BRASS);
}

function needleArms(b, cx, lean, state, i, hot) {
  const sx = cx + 13 + lean, sy = Y - 74;
  const w = wave[i];
  let ex, ey, tx, ty;
  if (state === 'thread') { ex = sx - 26; ey = sy + 2; tx = sx + 20; ty = sy + 10; }
  else if (state === 'lunge') { ex = sx + 2; ey = sy - 4; tx = sx + 72; ty = sy + 4; }
  else if (state === 'spent') { ex = sx - 6; ey = sy + 4; tx = sx + 24; ty = Y - 2; }
  else { ex = sx - 3; ey = sy - 36 + w; tx = sx + 7; ty = sy + 26 + w; }
  const gx = Math.round(ex + (tx - ex) * 0.33), gy = Math.round(ey + (ty - ey) * 0.33);
  const elx = Math.round((sx + gx) / 2) + 3, ely = Math.round((sy + gy) / 2) + 6;
  // needle first, then the hand that grips it
  const nm = b.tube(ex, ey, tx, ty, 2.2, 0.35, IRON, { bias: hot ? 0.2 : 0 });
  b.rim(nm, 0, -1, hot ? '#ffffff' : IRON[5]);
  b.set(tx, ty, hot ? milk : '#ffffff');
  // the needle's eye, with crimson thread running through it
  const ang = Math.atan2(ty - ey, tx - ex), ux = Math.cos(ang), uy = Math.sin(ang);
  b.soval(ex + ux * 3, ey + uy * 3, 1.2, 1.2, ['#0b0a14']);
  b.tube(ex + ux * 3, ey + uy * 3, ex - 6, ey + 8, 0.5, 0.5, THREAD);
  b.limb([sx, sy, 2.2, elx, ely, 1.5, gx, gy, 1.3], SKIN);
  b.limb([sx, sy, 3.2, elx, ely, 2.4], VIOL, { dither: 0.2 });
  for (let f = -1; f <= 1; f++) b.tube(gx - 1, gy + f, gx + 2, gy + f + 1, 0.6, 0.5, SKIN, { bias: 0.2 });
  b.rect(gx + 2, gy - 1, 2, 2, BRASS[3]).set(gx + 3, gy - 1, BRASS[5]);
  return [tx, ty];
}

function threadArms(b, cx, lean, state, i, hot, spoolXY) {
  const sx = cx + 11 + lean, sy = Y - 60;
  const w = wave[i];
  const reach = state === 'thread' ? 26 : state === 'lunge' ? 16 : state === 'spent' ? 6 : 13;
  const tips = [];
  for (const d of [0, 1]) {
    const hx = sx + reach - d * 7, hy = sy + 4 + d * 7 + (state === 'thread' ? -8 + d * 12 : w);
    const elx = Math.round((sx + hx) / 2) - 1, ely = Math.max(sy, hy) + 5;
    b.limb([sx, sy + d * 2, 1.8, elx, ely, 1.3, hx, hy, 1.1], d ? dim(SKIN) : SKIN);
    // long hooked fingers with brass thimbles
    b.tube(hx, hy, hx + 5, hy - 2, 0.6, 0.4, SKIN, { bias: 0.2 }); b.tube(hx, hy, hx + 5, hy + 1, 0.6, 0.4, SKIN);
    b.ball(hx + 6, hy - 2, 1.3, BRASS);
    tips.push([hx + 6, hy - 1]);
  }
  for (const [px0, py0] of tips) b.chain(spoolXY[0], spoolXY[1], px0, py0, state === 'thread' ? 0 : 5, THREAD[3], THREAD[2]);
  return tips;
}

function matronFrame(state, i) {
  const hot = state === 'thread' || state === 'lunge', spent = state === 'spent';
  const w = wave[i];
  const lean = state === 'lunge' ? 9 : state === 'thread' ? -4 : state === 'creep' ? 2 + Math.abs(w) : spent ? 6 : 0;
  const tips = [];
  const frame = pxPad(W, H, { right: 12 }, b => {
    const sp = [X - 9 + Math.round(lean / 2), Y - 76 + (spent ? 4 : 0)];
    b.part(t => spool(t, sp[0], sp[1], state === 'thread' ? i * 2 : i, hot));
    b.part(t => skirt(t, X, state === 'creep' ? i : 0, hot));
    b.part(t => veil(t, X, lean, spent, i));
    b.part(t => torso(t, X, lean, hot));
    // harness straps
    b.part(t => { for (const [dy, ty] of [[-12, -78], [10, -60]]) { t.tube(sp[0] + 9, sp[1] + dy, X + 12 + lean, Y + ty, 1, 1, WOOD); t.ball(sp[0] + 10, sp[1] + dy, 1.4, BRASS); } });
    b.part(t => apron(t, X, hot));
    b.part(t => face(t, X, lean, hot, spent));
    tips.push(...b.part(t => threadArms(t, X, lean, state, i, hot, [sp[0] + 10, sp[1] - 8])));
    b.part(t => needleArms(t, X, lean, state, i, hot));
  }).outline(ink);
  frame.tips = tips;
  return frame;
}
const STATES = ['idle', 'creep', 'thread', 'lunge', 'spent'];


// The flung needle: a short steel needle trailing red thread (drawn pointing right), and the same
// needle in the player's ice once it is struck back.
function needle(i, ramp, trail) {
  return px(22, 7, b => {
    b.tube(5, 3, 21, 3, 1.1, 0.3, ramp, { bias: 0.25 });
    b.set(21, 3, milk);
    b.set(7, 3, '#0b0a14');
    for (let k = 0; k < 5; k++) b.set(5 - k, 3 + Math.round(Math.sin(k * 0.9 + i * 1.6) * 1.5), k % 2 ? trail[0] : trail[1]);
    b.set(11 + (i % 4) * 2, 2, '#ffffff');
  }).outline(ink);
}

const cache = new Map();
const WARM = [];
for (const s of STATES) for (let i = 0; i < 8; i++) WARM.push([s, i]);
function frame(s, i, hit) {
  const k = s + i;
  let f = cache.get(k);
  if (!f) { const b = matronFrame(s, i); f = { cv: bake(b), b, hit: null }; cache.set(k, f); }
  if (!hit) return f.cv;
  if (!f.hit) f.hit = bake(flashed(f.b));
  return f.hit;
}
// Remaining frames bake in idle time, never on the drawn frame (R7-3).
const warmer = makeFrameWarmer(WARM, (s, i) => frame(s, i));

onInit(() => {
  FRAMES.wk_mt_needle = [0, 1, 2, 3].map(i => bake(needle(i, IRON, [THREAD[3], THREAD[4]])));
  FRAMES.wk_mt_needle_returned = [0, 1, 2, 3].map(i => bake(needle(i, ICE, [ICE[2], ICE[3]])));
});

BOSSES.matron = (g, world, st, t) => {
  if (!st || !st.A) return false;
  t = world.t || t || 0;
  warmer.schedule();
  const calm = !!ENV_OPTS.reduceFlashes;
  renderFx(g, world, st, 'under');
  const { pose, i } = poseOf(st, t);
  if (st.state === 'dead') g.globalAlpha = 0.55;
  put(g, frame(pose, i, st.flash > 0 && !calm), st.bx, st.A.floorY, st.face < 0, X, Y);
  g.globalAlpha = 1;
  renderFx(g, world, st, 'over');
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('matron', { group: 'boss', file: import.meta.url, hook: 'matron', ...spriteSheet((s, i) => frame(s, i), Object.fromEntries(STATES.map(s => [s, 8])), { anchor: { x: 62, y: 124, base: 'feet' }, warmExtra: (s, i) => frame(s, i, true) }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('mt_body', (e, world) => { const f = poseOf(e.boss, (world && world.t) || 0); return { state: f.pose, frame: f.i }; });
