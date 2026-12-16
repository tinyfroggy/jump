// THE COG ABBESS (C13, BOSSES.abbess; the Registry's optional mini boss, js/works/bosses/abbess.js).
// A floating clockwork prioress: a black veil over a white wimple cut into cog teeth, a porcelain
// face with gold tears, a chest window with a turning gear heart behind brass bars, a tattered robe
// with hanging censers, and a halo that is a sawblade. Drawn facing right (flipped to face left),
// 150 x 148, hem at (74, 138). Frames bake lazily and warm up in idle time (warm.js, R7-3), never
// on the drawn frame, so entering the chapel never stalls. Also draws the telegraphs (renderFx), the
// thrown saw and the cogs she rings out.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { BOSSES, FRAMES, onInit, sheet, spriteSheet } from '../actors.js';
import { put, flashed } from './kit.js';
import { wrapIndex } from '../../../core/frames.js';
import { px, bake, ink, gold, milk, fire, IRON, BRASS, CRIM, PORC, NIGHT, BONE, FIRE, ICE } from './kit2.js';
import { makeFrameWarmer } from './warm.js';
import { AB, renderFx, poseOf } from '../../bosses/abbess.js';
import { ENV_OPTS } from '../../../env/env.js';

const W = 150, H = 148, X = 74, Y = 142;
const wave = [0, 1, 2, 1, 0, -1, -2, -1];
const dim = r => r.slice(0, -1);
const STATES = ['hover', 'drift', 'toll', 'cast', 'spent', 'bare'];

function gear(b, cx, cy, R, teeth, rot, ramp, { hub = true, hot = false, spokes = 4 } = {}) {
  const pts = [];
  for (let k = 0; k < teeth; k++) {
    const a = rot + k * Math.PI * 2 / teeth, s = Math.PI / teeth;
    for (const [da, r] of [[-s * 0.95, R - 2.5], [-s * 0.45, R], [s * 0.45, R], [s * 0.95, R - 2.5]]) pts.push(cx + Math.cos(a + da) * r, cy + Math.sin(a + da) * r);
  }
  const m = b.spoly(pts, ramp, { dither: 0.3 });
  b.rim(m, -1, -1, ramp[ramp.length - 1]);
  if (hub) {
    // hollow ring with spokes
    const inner = R - 6;
    for (let y = Math.floor(cy - inner); y <= cy + inner; y++) for (let x = Math.floor(cx - inner); x <= cx + inner; x++)
      if ((x - cx) ** 2 + (y - cy) ** 2 <= inner * inner && x >= 0 && y >= 0 && x < b.w && y < b.h) b.px[y * b.w + x] = 0;
    for (let k = 0; k < spokes; k++) { const a = rot * 1 + k * Math.PI * 2 / spokes; b.tube(cx, cy, cx + Math.cos(a) * inner, cy + Math.sin(a) * inner, 1.1, 0.9, ramp); }
    b.ball(cx, cy, 2.6, ramp);
    b.set(cx - 1, cy - 1, ramp[ramp.length - 1]);
  }
  if (hot) for (let k = 0; k < teeth; k += 2) { const a = rot + k * Math.PI * 2 / teeth; b.set(Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R), k % 4 ? milk : gold); }
  return m;
}

function robe(b, cx, cy, i, lean, spent) {
  const w = wave[i];
  // robe tapers into tattered streamers instead of feet
  const hem = [];
  for (let k = 0; k <= 8; k++) hem.push([cx - 20 + k * 5 + w * (k % 2), cy + 52 - (k % 2) * 9 + (k === 4 ? 6 : 0)]);
  const m = b.spoly([cx - 12 + lean, cy, cx + 12 + lean, cy, cx + 21, cy + 34, ...hem.reverse().flat(), cx - 22, cy + 34], NIGHT, { dither: 0.25 });
  b.rim(m, -1, 0, NIGHT[5]);
  for (const f of [-12, -4, 5, 13]) b.tube(cx + f * 0.4 + lean, cy + 6, cx + f + w, cy + 44, 0.5, 0.9, [NIGHT[0], NIGHT[1]]);
  // crimson underskirt glimpsed between the tatters
  b.spoly([cx - 4, cy + 30, cx + 5, cy + 30, cx + 7, cy + 48, cx - 6, cy + 48], CRIM, { dither: 0.2 });
  // brass key-chain rosary hanging from the waist
  b.chain(cx - 9 + lean, cy + 4, cx + 2 + w, cy + 34, 4, BRASS[4], BRASS[2]);
  b.part(t => { t.tube(cx + 2 + w, cy + 34, cx + 2 + w, cy + 42, 1, 1, BRASS); t.tube(cx + w, cy + 39, cx + 5 + w, cy + 39, 0.8, 0.8, BRASS); });
  // hanging censer-weights with a fire tongue each
  for (const [dx, len] of [[-16, 14], [17, 10]]) {
    const ex = cx + dx - w * 0.6, ey = cy + 46 + len;
    b.chain(cx + dx * 0.9, cy + 40, ex, ey - 3, 1, IRON[4], IRON[2]);
    b.part(t => { t.ball(ex, ey, 2.6, BRASS); t.set(ex, ey + 3, spent ? IRON[3] : fire).set(ex, ey + 4 + (i % 2), spent ? IRON[2] : gold); });
  }
}

function body(b, cx, cy, lean, hot, i) {
  // scapular over a cage of clockwork
  const tx = cx + lean, ty = cy - 22;
  const m = b.spoly([tx - 15, ty + 4, tx - 9, ty - 6, tx + 9, ty - 6, tx + 15, ty + 4, tx + 13, ty + 24, tx - 13, ty + 24], NIGHT, { dither: 0.25 });
  b.rim(m, 0, -1, NIGHT[5]);
  // open chest window: a turning gear heart behind brass bars
  b.soval(tx + 1, ty + 9, 7.5, 8.5, ['#0b0a14', CRIM[1]], { dither: 0 });
  gear(b, tx + 1, ty + 10, 6.5, 8, i * 0.4, hot ? FIRE.slice(1, 5) : BRASS, { hub: false });
  b.ball(tx + 1, ty + 10, 2.4, hot ? FIRE : CRIM);
  b.set(tx, ty + 9, hot ? milk : CRIM[5]);
  for (const dx of [-5, -1, 3, 7]) b.line(tx + dx - 1, ty + 1, tx + dx - 1, ty + 18, BRASS[2]);
  b.line(tx - 7, ty + 1, tx + 9, ty + 1, BRASS[4]).line(tx - 7, ty + 18, tx + 9, ty + 18, BRASS[1]);
  // white collar band (the wimple's lower edge)
  b.spoly([tx - 11, ty - 6, tx + 11, ty - 6, tx + 8, ty - 1, tx - 8, ty - 1], PORC);
}

function head(b, cx, cy, lean, hot, spent) {
  const hx = cx + 2 + lean, hy = cy - 40 + (spent ? 4 : 0);
  // tall black veil sweeping back
  const v = b.spoly([hx - 14, hy - 4, hx - 9, hy - 16, hx + 4, hy - 19, hx + 13, hy - 11, hx + 14, hy + 6, hx + 10, hy + 18, hx - 4, hy + 22, hx - 24, hy + 34, hx - 20, hy + 14], NIGHT, { dither: 0.2 });
  b.rim(v, -1, -1, NIGHT[5]);
  // white wimple frame, its edge cut into little cog teeth
  const wm = b.spoly([hx - 9, hy - 9, hx - 4, hy - 14, hx + 6, hy - 14, hx + 11, hy - 7, hx + 11, hy + 9, hx + 6, hy + 16, hx - 5, hy + 16, hx - 10, hy + 8], PORC, { dither: 0.25 });
  b.rim(wm, -1, -1, '#ffffff');
  for (let k = -3; k <= 3; k++) b.rect(hx + k * 3, hy - 16, 2, 2, PORC[3]);
  return wm;
}

function face(b, cx, cy, lean, hot, spent) {
  const hx = cx + 2 + lean, hy = cy - 40 + (spent ? 4 : 0);
  // porcelain face (sculpted, three-quarter right)
  b.spoly([hx - 3, hy - 8, hx + 5, hy - 9, hx + 8, hy - 5, hx + 8, hy + 3, hx + 5, hy + 9, hx + 1, hy + 11, hx - 3, hy + 8, hx - 4, hy + 1], BONE.slice(2), { bias: 0.1, dither: 0.3 });
  // downcast lids, closed in prayer — open and burning in attack
  if (hot) {
    b.rect(hx - 2, hy - 3, 3, 2, fire).set(hx - 1, hy - 3, milk);
    b.rect(hx + 4, hy - 3, 3, 2, fire).set(hx + 5, hy - 3, milk);
  } else {
    b.line(hx - 2, hy - 2, hx + 1, hy - 1, BONE[1]).line(hx + 4, hy - 1, hx + 7, hy - 2, BONE[1]);
    b.line(hx - 2, hy - 4, hx + 1, hy - 4, BONE[2]).line(hx + 4, hy - 4, hx + 7, hy - 4, BONE[2]);
  }
  // nose ridge, small mouth, gold tears from the eye corners
  b.line(hx + 4, hy - 2, hx + 5, hy + 3, BONE[5]).set(hx + 5, hy + 4, BONE[2]);
  b.line(hx + 1, hy + 7, hx + 5, hy + 7, CRIM[2]);
  b.line(hx - 1, hy, hx - 1, hy + 6, spent ? BONE[2] : BRASS[4]).set(hx - 1, hy + 7, spent ? BONE[1] : gold);
  // hairline crack across the cheek
  b.line(hx + 7, hy - 7, hx + 6, hy - 5, BONE[1]).line(hx + 6, hy - 5, hx + 7, hy + 1, BONE[1]);
}

function arms(b, cx, cy, lean, state, i, hot) {
  const sx = cx + lean, sy = cy - 24, w = wave[i];
  const sleeve = (x0, y0, x1, y1, back) => {
    b.limb([x0, y0, 3, (x0 + x1) / 2, (y0 + y1) / 2 + 3, 3.8, x1, y1, 4.6], back ? dim(NIGHT) : NIGHT, { dither: 0.2 });
    b.part(t => { t.limb([x1, y1, 1.6, x1 + (x1 > x0 ? 4 : -4), y1 - 1, 1.2], PORC, { bias: 0.2 }); });
  };
  if (state === 'toll') { sleeve(sx - 10, sy, sx - 20, sy - 20 - w, true); sleeve(sx + 10, sy, sx + 22, sy - 20 + w, false); }
  else if (state === 'cast') { sleeve(sx - 10, sy, sx - 16, sy + 6, true); sleeve(sx + 10, sy, sx + 30, sy - 8, false); }
  else if (state === 'spent') { sleeve(sx - 10, sy, sx - 9, sy + 18, true); sleeve(sx + 10, sy, sx + 12, sy + 18, false); }
  else {
    // hands pressed together in prayer
    sleeve(sx - 10, sy, sx - 2, sy + 10 + w * 0.5, true); sleeve(sx + 10, sy, sx + 4, sy + 10 + w * 0.5, false);
    b.part(t => t.spoly([sx, sy + 3 + w * 0.5, sx + 3, sy + 3 + w * 0.5, sx + 3, sy + 11, sx, sy + 11], PORC));
  }
}

function abbessFrame(state, i) {
  const hot = state === 'toll' || state === 'cast', spent = state === 'spent', bare = state === 'bare' || spent || (state === 'cast' && i >= 3);
  const w = wave[i];
  const bob = spent ? 10 : state === 'drift' ? Math.round(w * 1.5) : state === 'toll' ? -2 : w;
  const lean = state === 'drift' ? 2 : state === 'cast' ? 3 : spent ? -2 : 0;
  const cy = Y - 62 + bob, cx = X;
  return px(W, H, b => {
    // the halo-saw, behind her head
    const rot = state === 'toll' ? i * 0.5 : state === 'cast' ? i * 0.9 : i * 0.12;
    const hr = state === 'toll' ? 15 + (i % 2) : 14;
    if (!bare) b.part(t => gear(t, cx + 2 + lean, cy - 56, hr, 12, rot, hot ? BRASS : dim(BRASS), { hot, spokes: 6 }));
    if (bare) b.part(t => { for (let k = 0; k < 3; k++) t.ball(cx - 6 + k * 8, cy - 62 + (k % 2) * 3, 1.4, IRON); });
    b.part(t => robe(t, cx, cy, i, lean, spent));
    b.part(t => body(t, cx, cy, lean, hot, i));
    b.part(t => head(t, cx, cy, lean, hot, spent));
    b.part(t => face(t, cx, cy, lean, hot, spent));
    b.part(t => arms(t, cx, cy, lean, state, i, hot));
  }).outline(ink);
}
// The thrown halo: a burning sawblade (8 rotation frames), and the small cogs of the chime (in
// the player's ice once struck back).
const SR = AB.halo.r, SS = SR * 2 + 6;
function sawFrame(i) {
  return px(SS, SS, b => { b.part(t => gear(t, SS / 2, SS / 2, SR, 12, i * Math.PI / 48, BRASS, { hot: true, spokes: 6 })); }).outline(ink);
}
function cog(i, ramp) {
  return px(11, 11, b => { b.part(t => gear(t, 5, 5, 4.4, 6, i * Math.PI / 12, ramp, { hub: false })); b.set(5, 5, ink); }).outline(ink);
}

const cache = new Map();
const WARM = [];
for (const s of STATES) for (let i = 0; i < 8; i++) WARM.push([s, i]);
function frame(s, i, hit) {
  const k = s + i;
  let f = cache.get(k);
  if (!f) { const b = abbessFrame(s, i); f = { cv: bake(b), b, hit: null }; cache.set(k, f); }
  if (!hit) return f.cv;
  if (!f.hit) f.hit = bake(flashed(f.b));
  return f.hit;
}
// Remaining frames bake in idle time, never on the drawn frame (R7-3).
const warmer = makeFrameWarmer(WARM, (s, i) => frame(s, i));
let SAW = null;

onInit(() => {
  FRAMES.wk_ab_cog = [0, 1, 2, 3].map(i => bake(cog(i, BRASS)));
  FRAMES.wk_ab_cog_returned = [0, 1, 2, 3].map(i => bake(cog(i, ICE)));
  // The thrown halo (8 rotation frames) used to bake on the first boss draw (SPRITE-1).
  if (!SAW) SAW = [0, 1, 2, 3, 4, 5, 6, 7].map(i => bake(sawFrame(i)));
});

BOSSES.abbess = (g, world, st, t) => {
  if (!st || !st.A) return false;
  t = world.t || t || 0;
  if (!SAW) SAW = [0, 1, 2, 3, 4, 5, 6, 7].map(i => bake(sawFrame(i)));
  warmer.schedule();
  const calm = !!ENV_OPTS.reduceFlashes;
  renderFx(g, world, st, 'under');
  const { pose, i } = poseOf(st, t);
  if (st.state === 'dead') g.globalAlpha = 0.55;
  put(g, frame(pose, i, st.flash > 0 && !calm), st.bx, st.A.floorY - AB.hover + 4, st.face < 0, X, Y);
  g.globalAlpha = 1;
  if (st.saw) put(g, SAW[wrapIndex(st.spin, 8)], st.saw.x, st.saw.y + SS / 2, false, SS / 2, SS);
  renderFx(g, world, st, 'over');
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('abbess', { group: 'boss', file: import.meta.url, hook: 'abbess', ...spriteSheet((s, i) => frame(s, i), Object.fromEntries(STATES.map(s => [s, 8])), { anchor: { x: 74, y: 142, base: 'feet', dy: -4 }, warmExtra: (s, i) => frame(s, i, true) }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('ab_body', (e, world) => { const f = poseOf(e.boss, (world && world.t) || 0); return { state: f.pose, frame: f.i }; });
