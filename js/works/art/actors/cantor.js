// Marrow Cantor. A reliquary organ grown through the shoulders of its player.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, sheet, spriteSheet } from '../actors.js';
import { paint, put, box, cord, P, ink } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';
import { anim, poseFrame, stateProgress } from './pose-clock.js';
import { wrapIndex } from '../../../core/frames.js';

const deep = '#281529',
  cloth = '#452044',
  fold = '#743451',
  trim = '#b34c58';
const vein = '#6b1e37',
  raw = '#c03c46',
  wet = '#ff8260',
  root = '#8c4b43';
const brass = '#b07846',
  gold = '#f3b84e',
  bone = '#edc699',
  ivory = '#fff1be';
const iron = '#283343',
  patina = '#436266',
  glint = '#84a598';
const x = 44,
  wave = [0, 1, 2, 1, 0, -1, -2, -1];

function pipes(b, side, y, lift, hot) {
  for (let j = 0; j < 4; j++) {
    const a = x + side * (6 + j * 5),
      top = y - 33 + j * 6 - lift,
      foot = y + 7 - j;
    b.rect(a - 2, top, 5, foot - top, ink).rect(a - 1, top, 3, foot - top, patina);
    b.line(a - 1, top, a - 1, foot, glint).line(a + 1, top, a + 1, foot, iron);
    b.rect(a - 2, top, 5, 4, brass)
      .rect(a - 2, top, 5, 1, gold)
      .rect(a - 1, top + 1, 3, 2, ink);
    b.rect(a - 1, top + 6, 3, 5, iron).rect(a, top + 6, 1, 4, hot ? P.f : ink);
    b.set(a, top + 9, hot ? ivory : brass).rect(a - 2, top + 11, 5, 1, brass);
    if (hot) b.line(a, top - 2, a, top - 4 - (j % 2), j % 2 ? gold : P.f);
    const h = top + 14;
    b.line(a - 2 * side, h, a + 2 * side, h + 4, vein, 2).line(a - 2 * side, h, a + 2 * side, h + 3, raw);
  }
}

// The two smaller masks open with the main mouth.
function mask(b, cx, cy, open, small) {
  const w = small ? 4 : 6,
    h = small ? 4 : 6;
  b.oval(cx, cy, w + 1, h + 1, ink)
    .oval(cx, cy, w, h, root)
    .oval(cx - 1, cy - 1, w - 1, h - 1, bone);
  b.line(cx - w + 1, cy - 2, cx, cy - h, ivory);
  for (const d of [-1, 1]) {
    b.line(cx + d, cy, cx + d * (w - 1), cy - 2, ink, 2);
    b.set(cx + 2 * d, cy, open ? P.f : ink);
    b.line(cx + d * (w - 1), cy + 1, cx + d * 2, cy + 4, root);
  }
  b.set(cx, cy + 1, ivory).set(cx, cy + 2, ink);
  const bottom = cy + 5 + open;
  b.oval(cx, cy + 4 + open / 2, small ? 2 : 3, open / 2 + 1, vein);
  b.oval(cx, cy + 4 + open / 2, small ? 1 : 2, open / 2, ink);
  if (open > 1) {
    b.line(cx - 1, cy + 4, cx + 1, cy + 4, ivory).set(cx, cy + 5, raw);
    b.line(cx, bottom - 2, cx, bottom - 1, P.f).set(cx, bottom - 1, gold);
  }
  b.line(cx - 1, bottom + 1, cx + 1, bottom + 1, bone);
}

function arm(b, side, y, lift, fall) {
  const a = x + side * 15,
    elbow = x + side * 23,
    hand = x + side * (30 + fall);
  const ey = y + 16 - lift,
    hy = y + 14 - 3 * lift + fall * 2;
  b.line(a, y + 5, elbow, ey, deep, 7).line(elbow, ey, hand, hy, ink, 5);
  b.line(a, y + 4, elbow, ey, trim, 2).line(elbow, ey, hand, hy, brass, 3);
  b.line(elbow, ey, hand, hy, bone).line(elbow + side * 2, ey, hand + side * 2, hy, root);
  b.oval(elbow, ey, 3, 3, ink).oval(elbow, ey, 2, 2, brass).set(elbow, ey, ivory);
  b.oval(hand, hy, 3, 4, root).oval(hand, hy - 1, 2, 3, bone);
  for (let j = -1; j <= 1; j++) {
    const u = hand + j * 2,
      tip = u + j * 2;
    b.line(u, hy - 2, tip, hy - 7 + Math.abs(j), bone).line(
      tip,
      hy - 7 + Math.abs(j),
      tip + side,
      hy - 9 + Math.abs(j),
      ivory
    );
  }
  b.line(hand - 2 * side, hy, hand - 5 * side, hy - 3, bone);
  b.oval(hand, hy - 1, 1, 1, ink).set(hand, hy - 1, lift > 4 ? P.f : gold);
  for (let i = 0; i < 5; i++) b.set(elbow, ey + 4 + i * 2, brass);
  b.oval(elbow, ey + 14, 1, 2, gold).set(elbow, ey + 14, raw);
}

function frame(state, i) {
  const hot = state === 'chant' || state === 'release',
    spent = state === 'rest';
  const lift = state === 'chant' ? 8 + wave[i] : state === 'release' ? 1 : spent ? -1 : 3;
  const y = (spent ? 49 : state === 'release' ? 46 : 43) + Math.round(wave[i] / 2);
  return paint(88, 88, (b) => {
    for (const d of [-1, 1]) {
      // Threadbare ribbons hung from the outer pipes.
      for (let j = 0; j < 2; j++) {
        const a = x + d * (20 - 3 * j);
        const knee = a + d * (3 + wave[(i + j * 3) % 8]);
        const tip = knee + d * (7 + wave[(i + 3) % 8]);
        const h = 78 - j * 8 + d * 3;
        b.poly([a, y - 8, knee, 59, tip, h, tip - d * 5, h - 4, tip - d * 4, h + 3, knee - d * 4, 62, a - d * 3, y], vein);
        b.line(knee, 59, tip, h, trim).line(tip, h, tip + d * 4, h - 1, raw);
        b.line(knee - d * 2, 62, tip - d * 4, h - 3, brass);
      }
      pipes(b, d, y, hot ? 3 : 0, hot);
      // Torn cope and the embroidered hem.
      const a = x + d * 14,
        end = x + d * (24 + wave[i]);
      b.poly([x, y - 5, a, y - 2, a + d * 3, 71, end, 84, x + d * 13, 81, x + d * 10, 87, x, 86], deep);
      b.poly([x, y, a, y, a + d * 2, 73, end, 84, a, 79, a - d * 2, 83, x, 79], fold);
      for (let j = 0; j < 3; j++) {
        const u = x + d * (5 + j * 4);
        b.poly([u, y + 7, u + d * 3, 72, u + d * 6, 81, u, 77], cloth);
        b.line(u, y + 14, u + d * 2, 76, trim);
      }
      b.line(a, y + 4, a + d * 2, 72, brass, 2).line(a + d * 2, 72, end, 83, gold);
      b.line(a, 76, end, 83, brass);
      for (let j = 0; j < 4; j++) b.set(a + d, 60 + j * 4, ivory);
      arm(b, d, y, lift + (hot ? d : 0), state === 'release' ? 4 : 0);
      b.oval(a, y + 2, 8, 7, ink)
        .oval(a, y + 1, 7, 6, brass)
        .oval(a, y + 1, 6, 5, iron);
      mask(b, a, y, hot ? 3 : 0, true);
    }
    b.oval(x, y + 14, 11, 20, ink).oval(x, y + 15, 9, 16, vein);
    for (let j = 0; j < 5; j++) {
      const u = x + (j % 2 ? 2 : -2),
        v = 68 + j * 3;
      b.oval(u, v, 6, 3, raw)
        .oval(u, v, 4, 2, vein)
        .line(u - 4, v - 2, u, v - 3, wet);
    }
    for (const d of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const u = x + d * (11 - j),
          v = y + 5 + j * 4;
        b.line(u, v, u - 2 * d, v + 4, root, 3).line(u - 2 * d, v + 4, x + d * 3, v + 5, root, 2);
        b.line(u, v, u - 2 * d, v + 3, bone).line(u - 2 * d, v + 3, x + d * 3, v + 5, ivory);
      }
      b.line(x + d * 11, y + 3, x + d * 8, y - 10, gold, 2);
      b.line(x + d * 8, y - 10, x + d * 3, y - 17, brass, 2);
    }
    // The lid splits vertically as the hands rise.
    const eyeY = y + 17,
      aperture = hot ? 5 : spent ? 0 : 2;
    b.oval(x, eyeY, 5, 8, ink).oval(x, eyeY, aperture, 6, hot ? P.f : raw);
    b.oval(x, eyeY, Math.max(0, aperture - 2), 4, hot ? gold : ink).rect(x - 1, eyeY - 3, 2, 7, ink);
    if (hot) b.set(x - 2, eyeY - 2, ivory);
    b.oval(x, y - 5, 9, 12, deep);
    mask(b, x, y - 5, hot ? 6 : spent ? 0 : 1, false);
    // A pierced mitre with a single long pin through the skull.
    b.poly([x - 7, y - 10, x - 5, y - 19, x, y - 29, x + 5, y - 19, x + 7, y - 10, x, y - 7], brass);
    b.poly([x - 5, y - 11, x, y - 25, x + 5, y - 11, x, y - 9], iron);
    b.line(x, y - 32, x, y - 11, gold)
      .oval(x, y - 15, 2, 4, vein)
      .set(x, y - 16, ivory);
    b.line(x - 2, y - 28, x + 2, y - 28, ivory);
    b.line(x - 6, y - 11, x, y - 8, gold).line(x, y - 8, x + 6, y - 11, gold);
  })
    .outline(ink)
    .canvas();
}

const cache = new Map();
export function cantorSprite(state, i) {
  const key = state + i;
  if (!cache.has(key)) cache.set(key, frame(state, i));
  return cache.get(key);
}

function note(g, { x, y, bottom }, e) {
  const k = stateProgress(e, CANTOR_ANIM);
  const gap = ENV_OPTS.reduceMotion ? 6 : Math.round(12 - 8 * k);
  box(g, '#24091d88', x - 2, y + 7, 5, bottom - y - 7);
  const offset = ENV_OPTS.reduceMotion ? 0 : wrapIndex(e.t * 32, 8);
  for (let v = y + 8 + offset; v < bottom - 4; v += 8) {
    box(g, P.f, x - 1, v, 3, 1);
    box(g, ivory, x, v + 1, 1, 2);
  }
  for (const d of [-1, 1]) {
    const a = x + d * gap;
    cord(g, ink, a, y, a - 4 * d, y + 5, 3);
    cord(g, P.f, a, y, a - 4 * d, y + 5);
    cord(g, gold, a, y, a - 3 * d, y - 4);
    cord(g, ink, x + d * 7, bottom - 4, x + d * 3, bottom - 1, 2);
    cord(g, P.f, x + d * 7, bottom - 4, x + d * 3, bottom - 1);
    cord(g, gold, x + d * 8, bottom - 1, x + d * 4, bottom - 1);
    box(g, ivory, x + d * 4, bottom - 1);
  }
  box(g, ink, x - 2, y - 3, 5, 8);
  box(g, P.f, x - 1, y - 2, 3, 6);
  box(g, ivory, x, y - 1, 1, 3);
}

// The chant and the release play once over EXTRA.cantor.chant / .release from their first frame.
export const CANTOR_ANIM = anim('cantor', { fps: { watch: 6, _: 12 }, once: { chant: 'chant', release: 'release' } });
export function cantorPose(e) {
  const state = e.stunT > 0 ? 'rest' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, CANTOR_ANIM) };
}
FOES.wk_cantor = (g, e) => {
  const { state, frame: i } = cantorPose(e);
  const cx = Math.round(e.x + e.w / 2),
    bottom = Math.round(e.y + e.h);
  put(g, cantorSprite(state, i), cx, bottom, e.dir < 0);
  if (e.hurtT > 0) for (const d of [-1, 1]) cord(g, P.m, cx + d * 9, bottom - 33, cx + d * 4, bottom - 29);
  return true;
};

FOES.wk_cantor.anim = CANTOR_ANIM;
// Keep the spell visible even when the editor replaces the body.
FOES.wk_cantor.warning = (g, e) => {
  if (e.state === 'chant' && !(e.stunT > 0)) for (const n of e.notes) note(g, n, e);
};

FOES.wk_cantor.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.5) return true;
  const k = deadT * 2,
    img = cantorSprite('rest', 0);
  const left = Math.round(e.x + e.w / 2) - x,
    top = Math.round(e.y + e.h) - 88;
  g.save();
  g.globalAlpha *= 1 - k * k;
  for (let j = 0; j < 22; j++) {
    const v = ENV_OPTS.reduceMotion ? 0 : Math.round(k * k * (5 + (j % 5)) * 4);
    g.drawImage(img, j * 4, 0, 4, 88, left + j * 4, top - v, 4, 88);
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_cantor', { group: 'foe', file: import.meta.url, hook: 'wk_cantor', ...spriteSheet(cantorSprite, { watch: 8, chant: 8, release: 8, rest: 8 }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_cantor', (e) => cantorPose(e));
