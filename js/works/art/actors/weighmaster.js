// THE WEIGHMASTER (A13, BOSSES.weighmaster; the Intake's optional mini boss,
// js/works/bosses/weighmaster.js). A stilt-legged tithe collector carrying the Works' balance: a
// yoke with a pan of burning coal in front and a pan of skulls behind, a porcelain mask with one
// slit eye under a crown of graduated weights, a ribcage with a heart-weight swinging in an iron
// cage. Drawn facing right (flipped to face left), 150 x 134, feet at (70, 130).
// Frames bake lazily and warm up in idle time (warm.js, R7-3), never on the drawn frame, so
// entering the hall never stalls. Also draws the telegraphs (renderFx), the rolling tithe waves and the skulls.
import { registerActorPose } from '../../../entities/hitboxes.js';
import {  BOSSES, FRAMES, lazyFrames, sheet, spriteSheet  } from '../actors.js';
import { put, flashed } from './kit.js';
import { px, pxPad, bake, ink, gold, milk, fire, IRON, BRASS, BONE, CRIM, PORC, FIRE, HEART, ICE } from './kit2.js';
import { makeFrameWarmer } from './warm.js';
import { wrapIndex } from '../../../core/frames.js';
import { renderFx, poseOf } from '../../bosses/weighmaster.js';
import { ENV_OPTS } from '../../../env/env.js';

const W = 150, H = 134, X = 70, Y = 130, PAD = { top: 8 }, AY = Y + PAD.top;
const wave = [0, 1, 2, 1, 0, -1, -2, -1];
const dim = r => r.slice(0, -1);

function mantle(b, cx, cy, i, hot) {
  const w = wave[i];
  const m = b.spoly([cx - 6, cy - 86, cx + 8, cy - 84, cx + 6, cy - 66, cx - 2, cy - 48, cx - 8 - w, cy - 30, cx - 12 - w, cy - 35, cx - 15 - w, cy - 26,
    cx - 19 - w, cy - 33, cx - 23 - w, cy - 24, cx - 26 - w, cy - 36, cx - 25, cy - 56, cx - 18, cy - 76], dim(CRIM), { bias: -0.08, dither: 0.2 });
  // pleats
  for (const [x0, x1] of [[-10, -14], [-16, -20], [-5, -8]]) b.tube(cx + x0, cy - 78, cx + x1 - w, cy - 36, 0.6, 1, [CRIM[0], CRIM[1]]);
  b.rim(m, -1, 0, CRIM[3]);
  // gold fringe on the hem
  for (let k = 0; k < 9; k++) { const fx = cx - 24 - w + k * 2.4, fy = cy - 30 - (k % 2 ? 3 : 0) + (k % 3 === 0 ? -2 : 0); b.set(fx, fy, BRASS[3]).set(fx, fy + 1, hot && k % 3 === 1 ? fire : BRASS[4]); }
}

function legs(b, hipX, hipY, footX, front, lift, bias) {
  const kneeX = Math.round((hipX + footX) / 2) + 9, kneeY = hipY + 15;
  const ankX = footX - 4, ankY = Y - 10 - lift;
  const r = front ? IRON : dim(IRON);
  const m = b.limb([hipX, hipY, 3.6, kneeX, kneeY, 2.6], r, { bias });
  b.limb([kneeX, kneeY, 2.4, ankX, ankY, 1.6], r, { bias, out: m });
  b.limb([ankX, ankY, 1.6, footX + 5, Y - 2 - lift, 1.4], r, { bias, out: m });
  // brass calf piston
  b.tube(kneeX - 3, kneeY + 3, ankX - 2, ankY - 3, 0.8, 0.8, BRASS, { bias: bias - 0.1 });
  b.set(kneeX - 2, kneeY + 3, BRASS[5]);
  // talons
  for (const t of [0, 3, 6]) b.tube(footX + 2 + t, Y - 3 - lift, footX + 6 + t, Y - 1 - lift, 1, 0.4, BONE, { bias });
  b.tube(footX - 4, Y - 3 - lift, footX - 7, Y - 1 - lift, 0.9, 0.4, BONE, { bias });
  // knee rondel
  b.ball(kneeX, kneeY, 2.4, BRASS, { bias }); b.set(kneeX - 1, kneeY - 1, BRASS[5]);
  if (front) b.rim(m, 1, 0, IRON[4]);
}

function ribcage(b, cx, cy, i, hot, spent) {
  const tx = cx, ty = cy - 74;
  // spine
  b.tube(tx - 4, ty - 12, tx - 4, ty + 30, 1.8, 2.2, dim(IRON));
  for (let k = 0; k < 8; k++) b.ball(tx - 4, ty - 10 + k * 5, 1.4, IRON, { bias: -0.1 });
  // ribcage: dark cavity, then 4 thin curved ribs each side of a brass sternum ruler
  b.soval(tx, ty + 1, 11, 11, ['#0b0a14', '#120f1f'], { dither: 0 });
  for (let j = 0; j < 4; j++) {
    const ry = ty - 7 + j * 5, rw = 11 - Math.abs(j - 1.2) * 1.3;
    b.limb([tx, ry, 0.8, tx + rw, ry + 2, 1, tx + rw - 1, ry + 6, 0.6], BONE);
    b.limb([tx, ry, 0.8, tx - rw, ry + 2, 1, tx - rw + 1, ry + 6, 0.6], dim(BONE), { bias: -0.1 });
    b.set(tx + rw - 1, ry + 1, BONE[5]);
  }
  b.tube(tx, ty - 9, tx, ty + 11, 1.4, 1.1, BRASS);
  for (let k = 0; k < 7; k++) b.set(tx + (k % 2 ? 1 : 0), ty - 7 + k * 3, k % 2 ? BRASS[1] : BRASS[5]);
  // collar
  b.tube(tx - 10, ty - 10, tx + 10, ty - 10, 1.6, 1.6, BRASS);
  // belly cage of iron bars with the heart-weight hanging inside
  const by = ty + 13;
  b.soval(tx, by + 8, 9, 9, ['#0b0a14', '#120f1f'], { dither: 0 });
  const sw = spent ? 3 : Math.round(wave[i] * 1.2), beat = hot ? (i % 2) : (i % 4 === 0 ? 1 : 0);
  b.chain(tx, by - 1, tx + sw, by + 4, 0, IRON[3], BRASS[3]);
  const hr = spent ? dim(dim(HEART)) : hot ? FIRE.slice(0, 5) : HEART;
  b.soval(tx + sw, by + 9, 4 + beat, 4.5 + beat, hr);
  b.soval(tx + sw - 2, by + 6, 2.4, 2.4, hr); b.soval(tx + sw + 2, by + 6, 2.4, 2.4, hr);
  b.tube(tx + sw + 1, by + 4, tx + sw + 3, by + 1, 1.1, 0.7, hr);
  b.set(tx + sw - 2, by + 5, hot ? milk : HEART[4]).set(tx + sw - 3, by + 6, hot ? milk : HEART[4]);
  b.set(tx + sw + 1, by + 10, HEART[0]).set(tx + sw + 2, by + 11, HEART[0]).set(tx + sw, by + 12, HEART[1]);
  // bars over it
  for (let k = -2; k <= 2; k++) { const bx = tx + k * 4; const hgt = Math.round(Math.sqrt(Math.max(0, 81 - (k * 4) ** 2))); b.tube(bx, by + 8 - hgt, bx + (k > 0 ? 1 : k < 0 ? -1 : 0), by + 8 + hgt, 0.6, 0.6, IRON); }
  b.tube(tx - 9, by + 8, tx + 9, by + 8, 0.7, 0.7, BRASS);
  // pelvis
  b.spoly([tx - 11, by + 16, tx + 10, by + 16, tx + 8, by + 22, tx, by + 24, tx - 9, by + 22], IRON, { bias: -0.05 });
}

function tabard(b, cx, cy, i, hot) {
  const w = wave[i], tx = cx, ty = cy - 40;
  const m = b.spoly([tx - 10, ty, tx + 9, ty, tx + 8, ty + 14, tx + 6, ty + 30 + (w > 0 ? 1 : 0), tx + 3, ty + 26, tx, ty + 33, tx - 3, ty + 27, tx - 6, ty + 31 - (w > 0 ? 1 : 0), tx - 9, ty + 14], CRIM);
  b.rim(m, 1, 0, CRIM[5]);
  b.tube(tx - 11, ty, tx + 10, ty, 1.3, 1.3, BRASS);
  // embroidered balance sigil
  const s = hot ? fire : BRASS[4];
  b.line(tx - 5, ty + 7, tx + 5, ty + 7, s).line(tx, ty + 4, tx, ty + 13, s).set(tx, ty + 3, hot ? milk : BRASS[5]);
  for (const d of [-5, 5]) b.line(tx + d - 2, ty + 10, tx + d + 2, ty + 10, s).set(tx + d, ty + 8, s).set(tx + d - 1, ty + 9, s).set(tx + d + 1, ty + 9, s);
  for (const [k, yy] of [[-6, 30], [6, 30], [0, 32]]) b.set(tx + k, ty + yy, BRASS[3]).set(tx + k, ty + yy + 2, BRASS[5]);
}

function head(b, cx, cy, hot, spent, lean, i) {
  const mx = cx + 4 + lean, my = cy - 104 + (spent ? 4 : 0);
  // hood
  const hm = b.spoly([mx - 13, my + 24, mx - 12, my + 6, mx - 10, my - 6, mx - 4, my - 14, mx + 2, my - 17, mx + 9, my - 11, mx + 12, my - 1, mx + 12, my + 14, mx + 9, my + 22, mx + 2, my + 20, mx - 6, my + 26], dim(CRIM), { bias: -0.05 });
  b.rim(hm, 1, 0, CRIM[5]); b.rim(hm, 0, -1, CRIM[4]);
  b.spoly([mx - 7, my - 9, mx + 1, my - 12, mx + 8, my - 9, mx + 9, my + 4, mx + 6, my + 15, mx + 1, my + 19, mx - 4, my + 15, mx - 7, my + 4], ['#0b0a14', '#120f1f'], { dither: 0 });
  const mm = b.spoly([mx - 5, my - 8, mx + 1, my - 10, mx + 7, my - 8, mx + 8, my + 3, mx + 5, my + 13, mx + 1, my + 17, mx - 3, my + 13, mx - 5, my + 3], PORC, { bias: 0.12, dither: 0.3 });
  b.rim(mm, -1, 0, PORC[4]);
  // brow ridge, cheek hollows and cheekbones
  b.line(mx - 3, my - 3, mx + 6, my - 3, PORC[4]).line(mx - 3, my - 2, mx + 6, my - 2, PORC[1]);
  b.line(mx - 3, my + 7, mx - 2, my + 10, PORC[1]).line(mx + 6, my + 6, mx + 5, my + 10, PORC[1]);
  b.set(mx - 3, my + 5, PORC[4]).set(mx + 6, my + 4, PORC[4]);
  // the single slit eye, deep set
  const ec = spent ? '#2f3d52' : hot ? fire : '#9df3ff';
  b.rect(mx, my - 1, 3, 8, ink).rect(mx + 1, my, 1, 6, ec);
  if (!spent) b.set(mx + 1, my + 1, hot ? milk : '#ffffff').set(mx + 1, my + 2, hot ? gold : '#d8ffff');
  // grille mouth
  for (let k = -1; k <= 4; k += 2) b.line(mx + k, my + 10, mx + k, my + 13, ink);
  // crack and a wax tear
  b.set(mx + 5, my - 7, PORC[0]).set(mx + 6, my - 6, PORC[0]).set(mx + 5, my - 5, PORC[0]).set(mx + 6, my - 4, PORC[0]);
  b.tube(mx - 1, my + 4, mx - 1, my + 11, 0.5, 0.9, ['#5a1020', '#9c2236', '#d13c3f']);
  // crown of graduated weights on pins
  for (let k = -2; k <= 2; k++) {
    const px0 = mx + 1 + k * 4, top = my - 17 - (k === 0 ? 8 : 5 - Math.abs(k) * 2) + (k % 2 ? wave[(i + 2) % 8] * 0.3 : 0);
    b.tube(px0, my - 10, px0, top, 0.6, 0.6, IRON);
    const sz = 2.4 - Math.abs(k) * 0.35;
    b.spoly([px0 - sz, top + 2, px0 + sz, top + 2, px0 + sz + 1, top + 6, px0 - sz - 1, top + 6], BRASS);
    b.set(px0, top, k === 0 && hot ? fire : BRASS[5]);
    if (k === 0) b.ball(px0, top - 1, 1.5, hot ? FIRE : BRASS);
  }
}

function pan(b, x, y, load, hot, spent, i) {
  const bowl = b.spoly([x - 12, y, x + 12, y, x + 9, y + 5, x + 4, y + 7, x - 4, y + 7, x - 9, y + 5], BRASS);
  b.tube(x - 12, y, x + 12, y, 1, 1, BRASS, { bias: 0.15 });
  b.rim(bowl, 0, 1, BRASS[1]);
  for (let k = -8; k <= 8; k += 4) b.set(x + k, y + 3, BRASS[5]);
  if (load === 'skulls') {
    for (const [dx, dy, r] of [[-7, -3, 2.6], [-1, -3, 2.8], [6, -3, 2.6], [-4, -7, 2.6], [3, -7, 2.7], [0, -11, 2.5]]) {
      b.soval(x + dx, y + dy, r, r * 0.9, BONE);
      b.set(x + dx - 1, y + dy, ink).set(x + dx + 1, y + dy, ink).set(x + dx, y + dy + 1, BONE[1]);
      b.line(x + dx - 1, y + dy + 2, x + dx + 1, y + dy + 2, BONE[2]);
      b.set(x + dx - 1, y + dy - 2, BONE[5]);
    }
  } else {
    // a heap of coal with a living ember-heart
    b.spoly([x - 10, y, x + 10, y, x + 7, y - 4, x + 2, y - 6, x - 3, y - 5, x - 8, y - 3], ['#120c14', '#22161e', '#3a2026']);
    for (const [dx, dy] of [[-6, -2], [-2, -3], [3, -2], [6, -1], [0, -5]]) b.set(x + dx, y + dy, spent ? '#3a2026' : hot ? FIRE[(i + dx + 10) % 3 + 2] : FIRE[1]);
    const hr = spent ? ['#2a0a16', '#3a1328', '#4a1a2a'] : hot ? FIRE.slice(1) : HEART;
    b.soval(x, y - 10, 5, 5.5, hr); b.soval(x - 3, y - 13, 2.5, 2.5, hr); b.soval(x + 3, y - 13, 2.5, 2.5, hr);
    b.tube(x + 1, y - 15, x + 3, y - 19, 1.3, 0.8, hr);
    if (!spent) b.set(x - 3, y - 13, hot ? milk : HEART[4]).set(x - 2, y - 12, hot ? milk : HEART[4]);
    if (hot) for (let k = 0; k < 4; k++) b.set(x - 5 + k * 3, y - 20 - ((i + k) % 4) * 2, k % 2 ? gold : fire);
  }
}

function yoke(b, cx, cy, tilt, hot, slam, spent, lean, i, front) {
  const fx = cx + 3 + lean, fy = cy - 84, L = 42;
  const a = (tilt * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
  const ends = [-1, 1].map(d => [Math.round(fx + d * L * ux), Math.round(fy + d * L * uy)]);
  const drawPan = k => {
    const [ex, ey] = ends[k]; const isF = k === 1;
    const len = isF && slam ? Y - 8 - ey : 26 + (isF ? 0 : Math.round(wave[(i + 2) % 8] * 0.5));
    const sw = isF ? 0 : wave[i];
    const px0 = ex + (isF && slam ? 6 : sw), py = ey + len;
    for (const o of [-11, 0, 11]) b.chain(ex, ey + 2, px0 + o, py, 0, IRON[4], BRASS[3]);
    b.ball(ex, ey + 2, 1.5, BRASS);
    pan(b, px0, py, isF ? 'coal' : 'skulls', hot && isF, spent, i);
  };
  if (!front) { drawPan(0); return ends; }
  // beam
  const bm = b.tube(ends[0][0], ends[0][1], ends[1][0], ends[1][1], 2.6, 2.6, BRASS);
  b.rim(bm, 0, -1, BRASS[5]);
  for (let k = -4; k <= 4; k++) if (k) { const bx = fx + k * 9 * ux, by = fy + k * 9 * uy; b.set(bx, by + 1, BRASS[1]).set(bx, by + 2, BRASS[1]); }
  for (const [ex, ey] of ends) b.ball(ex, ey, 3, BRASS), b.set(ex - 1, ey - 1, BRASS[5]);
  // the gauge at the fulcrum
  b.ball(fx, fy - 2, 6.5, BRASS);
  b.soval(fx, fy - 2, 4.5, 4.5, PORC);
  for (let k = 0; k < 8; k++) { const ang = Math.PI + (k / 7) * Math.PI; b.set(fx + Math.cos(ang) * 4, fy - 2 + Math.sin(ang) * 4, k > 5 ? fire : ink); }
  const na = -Math.PI / 2 + (tilt * Math.PI) / 70;
  b.line(fx, fy - 2, fx + Math.round(Math.cos(na) * 4), fy - 2 + Math.round(Math.sin(na) * 4), hot ? fire : ink).set(fx, fy - 2, BRASS[4]);
  drawPan(1);
  return ends;
}

function arms(b, cx, cy, ends, lean) {
  for (const [k, d] of [[0, -1], [1, 1]]) {
    const sx = cx + d * 11 + lean, sy = cy - 80;
    const [ex, ey] = ends[k];
    const t = 0.5, hx = Math.round(sx + (ex - sx) * t), hy = Math.round(sy + (ey - sy) * t) - 1;
    const elx = Math.round((sx + hx) / 2) + d * 3, ely = Math.max(sy, hy) + 8;
    const r = d > 0 ? BONE : dim(BONE);
    b.limb([sx, sy, 2.4, elx, ely, 1.6, hx, hy + 2, 1.4], r);
    b.limb([sx, sy, 3.4, elx, ely, 2.4], d > 0 ? CRIM : dim(CRIM), { dither: 0.2 });
    for (let k = 0; k < 3; k++) b.set(elx - 1 + k, ely + 2, BRASS[4]);
    b.ball(elx, ely, 1.8, IRON);
    // gauntlet + long fingers hooked over the beam
    b.ball(hx, hy + 2, 2.2, IRON);
    for (let f = -2; f <= 2; f += 2) b.tube(hx + f, hy + 1, hx + f + d, hy - 3, 0.7, 0.5, r);
    // pauldron
    b.soval(sx, sy - 1, 4, 3, BRASS);
  }
}

function weighFrame(state, i) {
  const hot = state === 'weigh' || state === 'slam', slam = state === 'slam', spent = state === 'spent';
  const w = wave[i];
  const lean = slam ? 7 : state === 'weigh' ? -4 : state === 'walk' ? 2 : spent ? 4 : 0;
  const tilt = slam ? 38 : state === 'weigh' ? -16 + Math.round(w * 0.6) : spent ? 12 : Math.round(w * 2);
  const bob = state === 'walk' ? Math.abs(w) : spent ? 4 : slam ? 2 : 0;
  const cy = Y + bob;
  const stride = state === 'walk' ? [-6, -3, 0, 3, 6, 3, 0, -3][i] : slam ? 8 : state === 'weigh' ? -3 : 0;
  const lift = state === 'walk' ? Math.max(0, Math.round(Math.sin((i / 8) * Math.PI * 2) * 4)) : 0;
  const liftB = state === 'walk' ? Math.max(0, Math.round(-Math.sin((i / 8) * Math.PI * 2) * 4)) : 0;
  return pxPad(W, H, PAD, b => {
    b.part(t => mantle(t, X + lean, cy, i, hot));
    const ends = b.part(t => yoke(t, X, cy, tilt, hot, slam, spent, lean, i, false));
    b.part(t => legs(t, X - 4, cy - 42, X - 12 - stride, false, liftB, -0.12));
    b.part(t => ribcage(t, X + Math.round(lean / 2), cy, i, hot, spent));
    b.part(t => tabard(t, X + Math.round(lean / 2), cy, i, hot));
    b.part(t => legs(t, X + 3, cy - 42, X - 1 + stride, true, lift, 0));
    b.part(t => yoke(t, X, cy, tilt, hot, slam, spent, lean, i, true));
    b.part(t => arms(t, X, cy, ends, lean));
    b.part(t => head(t, X, cy, hot, spent, lean, i));
  }).outline(ink);
}
const STATES = ['idle', 'weigh', 'slam', 'spent', 'walk'];

// The tithe wave: a rolling wall of coal and burning tithe-weights, slides along the floor.
function waveFrame(i) {
  return px(40, 30, b => {
    const ph = i % 4;
    // body of the wave: three overlapping embers lobes
    for (const [cx, cy, r] of [[12, 22, 7], [20, 18, 9], [28, 21, 7]]) b.soval(cx + (ph % 2), cy - (ph === 2 ? 1 : 0), r, r * 0.9, FIRE.slice(0, 5));
    b.soval(22, 16, 5, 5, FIRE.slice(2));
    b.set(21, 14, milk).set(22, 14, milk).set(20, 15, milk);
    // tongues of flame
    for (let k = 0; k < 5; k++) { const fx = 8 + k * 6, h = 6 + ((k + ph) % 3) * 3; b.tube(fx, 18, fx + 1 + (k % 2), 18 - h, 1.6, 0.4, FIRE.slice(1)); }
    // tumbling brass weight inside the wave
    const a = ph * Math.PI / 2;
    b.spoly([20 + Math.cos(a) * 3, 20 + Math.sin(a) * 3, 20 + Math.cos(a + 1.6) * 3, 20 + Math.sin(a + 1.6) * 3, 20 + Math.cos(a + 3.1) * 3, 20 + Math.sin(a + 3.1) * 3, 20 + Math.cos(a + 4.7) * 3, 20 + Math.sin(a + 4.7) * 3], BRASS);
    // ground sparks
    for (let k = 0; k < 6; k++) b.set(4 + k * 6 + ph, 28 - (k % 2), k % 2 ? gold : fire);
    b.line(4, 29, 36, 29, FIRE[1]);
  }).outline(ink);
}

// The skull the Weighmaster flings: four quarter turns of one bone skull, and the same skull in the
// player's ice once it is struck back.
function skull() {
  return px(12, 12, b => {
    b.soval(6, 5, 4.4, 4, BONE, { dither: 0.3 });
    b.rect(4, 8, 5, 2, BONE[3]).rect(5, 10, 3, 1, BONE[2]);
    b.rect(3, 4, 2, 2, ink).rect(7, 4, 2, 2, ink).set(6, 7, ink);
    b.set(4, 9, ink).set(6, 9, ink).set(8, 9, ink);
    b.set(4, 2, BONE[5]).set(5, 2, BONE[5]);
  }).outline(ink);
}
function turn(b, k) {
  const out = px(b.w, b.h, () => {});
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    let sx = x, sy = y;
    for (let i = 0; i < k; i++) { const t = sx; sx = sy; sy = b.w - 1 - t; }
    out.set(x, y, b.get(sx, sy));
  }
  return out;
}
const icy = b => { const m = new Map(BONE.map((c, i) => [c, ICE[Math.min(ICE.length - 1, i)]])); return b.clone().map(c => m.get(c) || c); };

const cache = new Map();
const WARM = [];
for (const s of STATES) for (let i = 0; i < 8; i++) WARM.push([s, i]);
const key = (s, i) => s + i;
function frame(s, i, hit) {
  let f = cache.get(key(s, i));
  if (!f) { const b = weighFrame(s, i); f = { cv: bake(b), b, hit: null }; cache.set(key(s, i), f); }
  if (!hit) return f.cv;
  if (!f.hit) f.hit = bake(flashed(f.b));
  return f.hit;
}
// Remaining frames bake in idle time, never on the drawn frame (R7-3).
const warmer = makeFrameWarmer(WARM, (s, i) => frame(s, i));
// The steam waves are drawn live by the boss hook; each frame bakes on first use, and the boss
// sheet's warmExtra bakes them during the idle/entry warm so the first draw of the fight never
// paints them (SPRITE-1) and the first Works frame does not bake them either (R-PLAY-1).
const waves = lazyFrames(4, i => bake(waveFrame(i)));

let wmSkull = null;
const skullBits = () => wmSkull || (wmSkull = skull());
FRAMES.wk_wm_skull = lazyFrames(4, k => bake(turn(skullBits(), k)));
FRAMES.wk_wm_skull_returned = lazyFrames(4, k => bake(icy(turn(skullBits(), k))));

BOSSES.weighmaster = (g, world, st, t) => {
  if (!st || !st.A) return false;
  t = world.t || t || 0;
  warmer.schedule();
  const A = st.A, calm = !!ENV_OPTS.reduceFlashes;
  renderFx(g, world, st, 'under');
  const { pose, i } = poseOf(st, t);
  if (st.state === 'dead') g.globalAlpha = 0.55;
  put(g, frame(pose, i, st.flash > 0 && !calm), st.bx, A.floorY, st.face < 0, X, AY);
  g.globalAlpha = 1;
  for (const w of st.waves) put(g, waves[wrapIndex(t * 12 + w.x / 40, 4)], w.x, A.floorY + 1, w.dir < 0, 20, 30);
  renderFx(g, world, st, 'over');
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('weighmaster', { group: 'boss', file: import.meta.url, hook: 'weighmaster', ...spriteSheet((s, i) => frame(s, i), Object.fromEntries(STATES.map(s => [s, 8])), { anchor: { x: 70, y: AY, base: 'feet' }, warmExtra: (s, i) => { frame(s, i, true); if (i < 4) waves[i]; } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wm_body', (e, world) => { const f = poseOf(e.boss, (world && world.t) || 0); return { state: f.pose, frame: f.i }; });
