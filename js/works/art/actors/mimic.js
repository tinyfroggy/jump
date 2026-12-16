// The carved face splits along the centre of the reliquary. The real mouth is behind it.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, sheet, spriteSheet } from '../actors.js';
import { paint, put, box, cord, P, ink } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';
import { anim, poseFrame, stateProgress, FOE_FRAMES } from './pose-clock.js';
import { onceFrame } from '../../../core/frames.js';
import { EXTRA } from '../../foes/extra-tuning.js';

const stone = '#233445',
  moss = '#375359',
  green = '#63877a',
  mint = '#afc1a0';
const umber = '#704039',
  brass = '#bf8244',
  gold = '#f6c764',
  bone = '#e4c291',
  ivory = '#fff1c4';
const wine = '#521633',
  red = '#97243c',
  raw = '#e14c4b',
  pink = '#ff9980';
const X = 52,
  pulse = [0, 1, 2, 1, 0, -1, -2, -1];

// Each half of the skull stays attached to its own lid as the two leaves peel apart.
function leaf(b, d, gap, tilt, awake, i) {
  const u = (a, h) => X + d * (a + gap + Math.round(((74 - h) * tilt) / 48));
  function line(a, h, c, v, color, size = 1) {
    b.line(u(a, h), h, u(c, v), v, color, size);
  }
  function fill(color, ...coords) {
    for (let j = 0; j < coords.length; j += 2) coords[j] = u(coords[j], coords[j + 1]);
    b.poly(coords, color);
  }
  fill(ink, 0, 13, 17, 31, 20, 73, 16, 81, 0, 81);
  fill(stone, 1, 17, 16, 33, 17, 77, 1, 78);
  fill(moss, 2, 24, 13, 35, 14, 66, 7, 74, 2, 74);
  line(0, 14, 18, 32, umber, 4);
  line(0, 13, 18, 31, gold);
  line(0, 17, 16, 33, brass);
  line(1, 18, 1, 77, brass);
  line(3, 27, 3, 73, ink);
  line(16, 31, 17, 76, ink, 6);
  line(16, 32, 17, 76, green, 4);
  line(15, 32, 16, 76, mint);
  for (const h of [33, 38, 67, 73]) {
    line(13, h, 20, h, umber, 3);
    line(13, h - 1, 20, h - 1, brass);
    line(14, h - 1, 16, h - 1, gold);
    b.set(u(18, h), h, ink);
  }
  for (let j = 0; j < 3; j++) {
    const k = 4 + j * 4;
    line(k, 65, k, 75, stone, 2);
    line(k, 66, k, 72, green);
    b.set(u(k, 67), 67, mint);
  }
  // The horn and the split funerary mask.
  fill(umber, 7, 42, 11, 36, 12, 27, 19, 24, 22, 16, 22, 26, 16, 30, 14, 41);
  line(9, 39, 14, 28, brass, 3);
  line(14, 28, 20, 24, bone, 2);
  line(20, 24, 22, 16, ivory);
  line(14, 30, 12, 24, gold);
  line(17, 26, 17, 21, bone);
  fill(ink, 0, 29, 8, 31, 13, 39, 12, 50, 8, 54, 7, 63, 1, 64);
  fill(umber, 1, 29, 8, 33, 12, 40, 11, 48, 7, 54, 6, 61, 1, 60);
  fill(bone, 1, 31, 7, 33, 11, 40, 10, 47, 6, 50, 5, 56, 1, 55);
  line(2, 31, 7, 33, ivory);
  line(7, 33, 10, 38, ivory);
  line(2, 35, 5, 38, brass);
  line(5, 38, 4, 40, umber);
  fill(ink, 2, 44, 10, 40, 9, 47, 5, 49, 2, 48);
  line(3, 44, 9, 41, umber);
  line(2, 50, 2, 53, ink, 2);
  line(7, 51, 11, 48, ivory);
  if (awake) {
    line(4, 46, 8, 44, P.f, 2);
    b.set(u(6, 45), 45, ivory);
    line(6, 48, 7, 53, red);
  }
  for (let j = 0; j < 3; j++) line(1 + 2 * j, 56, 1 + 2 * j, 60 - (j % 2), bone);
  // Loose votive chain.
  for (let j = 0; j < 13; j++) {
    const h = 41 + j * 2,
      k = 18 + Math.round(Math.sin(j * 0.24) * (awake ? 5 + pulse[i] : 4));
    b.set(u(k, h), h, j % 2 ? gold : brass).set(u(k, h) + d, h + 1, umber);
  }
  b.oval(u(18, 67), 67, 2, 3, brass).oval(u(18, 67), 67, 1, 2, awake ? P.f : stone);
}

function maw(b, spread, i, flash) {
  const beat = pulse[i],
    cy = 58 + beat;
  b.oval(X, 58, 18, 23, wine).oval(X, 58, 15, 21, raw).oval(X, 58, 13, 20, ink);
  for (const d of [-1, 1]) {
    // A pair of jointed arms unfolds from the gums to prise the lids apart.
    const elbow = X + d * 6,
      wrist = X + d * (spread + 1),
      h = 22 + d * beat;
    b.line(X + d * 3, 40, elbow, h, ink, 5).line(elbow, h, wrist, 32, ink, 5);
    b.line(X + d * 3, 40, elbow, h, red, 3).line(elbow, h, wrist, 32, umber, 3);
    b.line(X + d * 2, 38, elbow, h, bone).line(elbow, h, wrist, 32, ivory);
    b.oval(elbow, h, 2, 2, umber).set(elbow, h - 1, bone);
    b.line(elbow - d, h + 4, wrist - d * 2, 34, bone);
    for (let k = 0; k < 4; k++) {
      b.line(X + d * 6, 32 + k * 2, X + d * (9 + k), 35 + k * 2, raw);
    }
    // Long sinews hold the upper palate to the doors.
    for (let j = 0; j < 3; j++) {
      const end = X + d * (spread + 8),
        h = 30 + j * 10 + beat;
      b.line(X + d * 9, 47 + j * 6, end, h, red, 3).line(X + d * 9, 46 + j * 6, end, h - 1, pink);
    }
    for (let j = 0; j < 6; j++) {
      const a = X + d * (3 + 2 * j),
        h = 39 + Math.round(j * j * 0.36);
      b.line(a, h, a - d, h + 7 - (j % 3), umber, 2).line(a, h, a - d, h + 5 - (j % 3), ivory);
      b.line(a, 116 - h, a - d, 110 - h + (j % 2), bone).set(a - d, 110 - h + (j % 2), ivory);
    }
    for (let j = 0; j < 4; j++) {
      const h = 51 + 4 * j;
      b.line(X + d * 15, h, X + d * 10, h + 1, j % 2 ? bone : brass, 2).set(X + d * 10, h + 1, ivory);
    }
  }
  b.oval(X, cy, 9, 10, flash ? P.f : red)
    .oval(X, cy, 8, 8, pink)
    .oval(X, cy - 1, 7, 6, ivory);
  b.oval(X + 2, cy, 5, 6, flash ? P.f : '#51b8b1')
    .oval(X + 2, cy, 2, 5, ink)
    .rect(X, cy - 3, 2, 2, P.m);
  b.line(X - 6, cy - 3, X - 4, cy - 1, raw).line(X - 4, cy - 1, X - 5, cy + 1, red);
  // Tongue draped over the stone step.
  const tip = X + 11 + beat * 2;
  b.line(X - 2, cy + 8, X - 4, 79, flash ? P.f : red, 6).line(X - 4, 79, tip, 83, red, 5);
  b.line(X - 3, cy + 8, X - 5, 79, raw, 3)
    .line(X - 5, 79, tip, 83, raw, 3)
    .line(tip, 83, tip + 5, 79, pink);
  b.line(X - 4, cy + 9, X - 6, 78, pink).line(X - 4, 79, X + 3, 81, pink);
}

function shrine(state, i) {
  const burst = state === 'burst',
    open = state === 'open' || state === 'closing',
    wake = state === 'rattle';
  const travel = [3, 6, 10, 14, 16, 17, 16, 15];
  const gap = state === 'closing' ? travel[7 - i] : burst ? travel[i] : open ? 15 : wake ? 2 + (i % 2) : 0;
  const tilt = Math.round(gap * 0.46);
  return paint(104, 88, (b) => {
    b.rect(28, 80, 49, 7, stone).rect(30, 79, 45, 2, green).rect(26, 85, 53, 2, ink);
    for (const d of [-1, 1]) {
      b.line(X + d * 24, 84, X + d * 31, 86, moss, 2);
    }
    if (wake) b.rect(X - 3, 27, 7, 52, red).rect(X, 33, 1, 43, P.f);
    if (open || burst) maw(b, gap, i, burst);
    for (const d of [-1, 1]) leaf(b, d, gap, tilt, wake, i);
    for (const d of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const a = X + d * (21 + j * 4),
          h = 70 + j * 4 + d;
        b.rect(a - 1, h, 3, 84 - h, umber).line(a - 1, h, a - 1, 82, bone);
        b.line(a, h - 2, a + pulse[(i + 2 * j) % 8] / 2, h - 5 - ((i + j) % 2), P.f, 2).set(a, h - 3, ivory);
      }
    }
    if (open || burst) {
      for (const d of [-1, 1]) {
        const a = X + d * (gap + 2),
          h = 31 + pulse[i];
        b.oval(a, h, 3, 4, umber);
        for (let j = 0; j < 4; j++) {
          b.line(a - d, h - 3 + 2 * j, a + d * (5 - (j % 2)), h - 5 + 2 * j, bone);
          b.set(a + d * (5 - (j % 2)), h - 4 + 2 * j, ivory);
        }
        const end = X + d * (gap + 8);
        for (let j = 0; j < 5; j++) b.set(end, 63 + j * 2, j % 2 ? brass : gold);
        b.oval(end, 74, 2, 3, umber).set(end, 73, gold);
      }
    }
    if (!open && !burst) {
      b.line(X, 15, X, 78, wake ? P.f : ink);
      for (let j = 0; j < 5; j++) {
        const a = X - 9 + j * 4,
          h = 67 + Math.round(2 * Math.sin(j * 0.8));
        b.rect(a, h, 5, 3, ink)
          .line(a, h, a + 3, h, gold)
          .line(a + 1, h + 2, a + 4, h + 2, brass);
      }
      b.oval(X, 70, 4, 5, umber)
        .oval(X, 69, 3, 4, brass)
        .line(X - 1, 66, X + 1, 66, gold);
      b.oval(X, 69, 1, 1, ink).line(X, 69, X, 72, ink);
    }
  })
    .outline(ink)
    .canvas();
}

const cache = new Map();
export function mimicSprite(state, i) {
  const key = state + i;
  if (!cache.has(key)) cache.set(key, shrine(state, i));
  return cache.get(key);
}
// The rattle and the burst play once over EXTRA.mimic.rattle / .burst from their first frame; the
// shell closes over the last CLOSE seconds of EXTRA.mimic.open.
export const MIMIC_ANIM = anim('mimic', { fps: { _: 7 }, once: { rattle: 'rattle', burst: 'burst' } });
const CLOSE = 0.2;
export function mimicPose(e, opts = ENV_OPTS) {
  let state = e.state || 'sealed';
  let frame = poseFrame(e, state, MIMIC_ANIM);
  const closeAt = EXTRA.mimic.open - CLOSE;
  if (state === 'open' && (e.t || 0) >= closeAt && !opts.reduceMotion) {
    state = 'closing';
    frame = onceFrame((e.t || 0) - closeAt, CLOSE, FOE_FRAMES);
  }
  return { state, frame };
}
FOES.wk_mimic = (g, e) => {
  const { state, frame: i } = mimicPose(e);
  const x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h);
  put(g, mimicSprite(state, i), x, y, e.dir < 0);
  if (e.hurtT > 0) for (const d of [-1, 1]) cord(g, P.m, x + d * 9, y - 30, x + d * 4, y - 26, 2);
  return true;
};

FOES.wk_mimic.anim = MIMIC_ANIM;
FOES.wk_mimic.warning = (g, e) => {
  if (e.state !== 'rattle') return;
  const d = e.dir,
    x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h) - (e.high ? 36 : 7);
  const offset = ENV_OPTS.reduceMotion ? 0 : Math.round(12 * stateProgress(e, MIMIC_ANIM));
  for (let j = 0; j < 3; j++) {
    const a = x + d * (25 + offset + j * 12);
    for (const s of [-1, 1]) {
      cord(g, ink, a - 1, y - 1, a - d * 4 - 1, y + s * 4 - 1, 4);
      cord(g, j === 0 ? P.m : P.f, a, y, a - d * 4, y + s * 4, 2);
    }
    box(g, gold, a, y);
  }
  for (let j = -4; j <= 4; j++) {
    const w = 5 - Math.abs(j);
    box(g, ink, x - w - 1, y + j, w * 2 + 3, 1);
    box(g, P.f, x - w + 1, y + j, w * 2 - 1, 1);
  }
  box(g, P.m, x - 1, y - 2, 3, 5);
};

FOES.wk_mimic.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.45) return true;
  const k = deadT / 0.45,
    img = mimicSprite('open', 0),
    x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h);
  g.save();
  g.globalAlpha *= 1 - k * k;
  for (const d of [-1, 1]) {
    g.save();
    g.translate(x, y);
    if (!ENV_OPTS.reduceMotion) g.rotate(d * k * k * 1.5);
    const a = d < 0 ? -X : 0;
    g.drawImage(img, a + X, 0, X, 88, a, -88, X, 88);
    g.restore();
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_mimic', { group: 'foe', file: import.meta.url, hook: 'wk_mimic', ...spriteSheet(mimicSprite, { sealed: 8, rattle: 8, burst: 8, open: 8, closing: 8 }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_mimic', (e) => mimicPose(e));
