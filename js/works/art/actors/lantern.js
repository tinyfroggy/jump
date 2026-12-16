// The Spine Lantern (District B — The Vertebrae). A floating forged-iron and bone catacomb
// lantern buoyed by an internal roaring eye-flame, unleashing twin-phase + / x Pinwheel Novas.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, FRAMES, onInit, sheet, spriteSheet } from '../actors.js';
import { paint, paintPad, put, box, cord, P, ink, ice } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';
import { anim, poseFrame, stateProgress } from './pose-clock.js';

// District B Vertebrae palette: deep plum ink, forged bone-iron, crimson flame, marrow bone, gilded brass.
const plum = '#29142c',
  wine = '#541a35',
  crimson = '#9c2640',
  raw = '#db4d48';
const iron = '#1e2536',
  steel = '#3c4960',
  ash = '#6c7c8e',
  pale = '#b0c0c8';
const umber = '#6b3e2e',
  brass = '#ad723b',
  gold = '#ebad48',
  gilt = '#ffe794';
const clay = '#996452',
  bone = '#e3be92',
  ivory = '#fff0c6';

const W = 96,
  H = 92,
  X = 48,
  Y = 46, PAD = { top: 8 }, ANCHOR_Y = Y + PAD.top;
const wave = [0, 1, 2, 1, 0, -1, -2, -1];

// Rising thermal flame-draft & bone-ash embers beneath the lantern (proves how it floats!).
function thermalDraft(b, cx, cy, hot, dim, i) {
  if (dim) return;
  for (let k = 0; k < 5; k++) {
    const p = ((i + k * 2) % 8) / 8;
    const ox = (k - 2) * 5 + Math.round(Math.sin(p * 6 + k) * 2);
    const py = Math.round(cy + 24 + (1 - p) * 16);
    const col = p > 0.55 ? (hot ? P.m : gold) : hot ? P.f : crimson;
    b.set(cx + ox, py, col);
    if (k === 2) b.line(cx + ox, py, cx + ox, py + 3, hot ? P.f : wine);
  }
}

// Ornate spiked brass pendulum-plumb and 3 swaying iron clapper-tongues hanging under the base.
function lanternBase(b, cx, cy, hot, dim, i) {
  const wv = wave[i];
  const by = cy + 16;
  // 3 swaying forged-iron clapper-chains hanging below.
  for (const d of [-1, 0, 1]) {
    const ax = cx + d * 9;
    const len = d === 0 ? 18 : 13;
    for (let j = 0; j < len; j += 2) {
      const sway = Math.round(Math.sin(j * 0.35 + i * 0.65 + d) * (j / 6));
      const px = ax + sway + (d === 0 ? Math.round(wv * 0.5) : 0);
      const py = by + 4 + j;
      b.set(px, py, j % 4 === 0 ? gold : brass).set(px + 1, py + 1, umber);
    }
    const endX = ax + Math.round(Math.sin(len * 0.35 + i * 0.65 + d) * (len / 6));
    const endY = by + 4 + len;
    b.oval(endX, endY, d === 0 ? 3 : 2, d === 0 ? 4 : 3, ink);
    b.oval(endX, endY, d === 0 ? 2 : 1, d === 0 ? 3 : 2, d === 0 ? brass : steel);
    b.set(endX, endY, hot ? P.m : d === 0 ? gilt : pale);
  }
  // Stepped octagonal forged-iron & bone base dish.
  b.poly([cx - 16, by - 2, cx + 16, by - 2, cx + 12, by + 5, cx - 12, by + 5], ink);
  b.poly([cx - 14, by - 1, cx + 14, by - 1, cx + 10, by + 4, cx - 10, by + 4], iron);
  b.line(cx - 13, by - 1, cx + 13, by - 1, steel).line(cx - 10, by + 1, cx + 10, by + 1, brass);
  b.set(cx - 12, by, gilt).set(cx + 12, by, gilt).set(cx, by + 2, hot ? P.f : gold);
}

// Living, roaring Crimson-and-Gold Eye-Flame suspended inside the glass rib-cage!
function innerEyeFlame(b, cx, cy, hot, dim, i) {
  const wv = wave[i];
  const flameH = hot ? 16 : dim ? 6 : 11;
  const flameW = hot ? 11 : dim ? 4 : 8;
  // Dark interior glow chamber.
  b.oval(cx, cy, 13, 15, ink).oval(cx, cy, 11, 13, plum);
  if (dim) {
    // Flickering exhausted ash-blue ember.
    b.oval(cx, cy + 4, 4, 5, iron).oval(cx, cy + 4, 2, 3, ash).set(cx, cy + 3, pale);
    return;
  }
  // Layered roaring flame tongues rising toward the bell-cap!
  b.poly(
    [
      cx - flameW, cy + 10,
      cx - flameW + 1, cy - 2,
      cx - 3 + wv, cy - flameH,
      cx + wv, cy - flameH - (hot ? 4 : 1),
      cx + 4 + wv, cy - flameH + 2,
      cx + flameW - 1, cy - 1,
      cx + flameW, cy + 10,
      cx, cy + 13,
    ],
    hot ? P.f : crimson
  );
  b.poly(
    [
      cx - flameW + 3, cy + 9,
      cx - flameW + 3, cy,
      cx + wv, cy - flameH + 3,
      cx + flameW - 3, cy,
      cx + flameW - 3, cy + 9,
      cx, cy + 11,
    ],
    hot ? gold : raw
  );
  // Living burning Eye-Pupil staring out from the heart of the flame!
  b.oval(cx, cy + 2, hot ? 5 : 4, hot ? 6 : 5, ink);
  b.oval(cx, cy + 2, hot ? 4 : 3, hot ? 5 : 4, hot ? P.m : gold);
  b.rect(cx, cy - 1, 1, hot ? 7 : 5, ink);
  b.set(cx - 1, cy, '#ffffff').set(cx + 1, cy + 1, hot ? P.m : gilt);
}

// 6 vertical arched bone-and-iron lantern ribs enclosing the flame + cracked bronze bell-cap & finial.
function lanternCage(b, cx, cy, hot, dim, i) {
  const wv = wave[i];
  const topY = cy - 17;
  const botY = cy + 15;

  // 4 outer & 2 front-curved bone-and-iron lantern ribs.
  for (const [ox, bow, front] of [[-14, -5, false], [14, 5, false], [-7, -2, true], [7, 2, true]]) {
    const mx = cx + ox + bow;
    const my = cy;
    b.line(cx + ox * 0.8, topY, mx, my, ink, 4).line(mx, my, cx + ox * 0.8, botY, ink, 4);
    b.line(cx + ox * 0.8, topY, mx, my, front ? clay : iron, 2).line(mx, my, cx + ox * 0.8, botY, front ? clay : iron, 2);
    b.line(cx + ox * 0.8, topY, mx, my, front ? bone : steel).line(mx, my, cx + ox * 0.8, botY, front ? bone : steel);
    if (front) {
      b.set(mx, my, ivory);
      // Ribbed brass joint clasp at mid-height.
      b.rect(mx - 1, my - 1, 3, 3, umber).set(mx, my, hot ? P.m : gold);
    }
  }
  // Horizontal iron waist-ring binding the bone ribs.
  b.line(cx - 17, cy, cx + 17, cy, ink, 3).line(cx - 16, cy, cx + 16, cy, steel);
  b.set(cx - 16, cy, pale).set(cx + 16, cy, pale);

  // Cracked domed bronze bell-cap & spiked catacomb finial at the top!
  b.poly(
    [
      cx - 19, topY + 2,
      cx - 15, topY - 7,
      cx - 7, topY - 13,
      cx, topY - 16,
      cx + 7, topY - 13,
      cx + 15, topY - 7,
      cx + 19, topY + 2,
    ],
    ink
  );
  b.poly(
    [
      cx - 17, topY + 1,
      cx - 13, topY - 6,
      cx - 6, topY - 11,
      cx, topY - 14,
      cx + 6, topY - 11,
      cx + 13, topY - 6,
      cx + 17, topY + 1,
    ],
    umber
  );
  b.poly(
    [
      cx - 13, topY,
      cx - 10, topY - 6,
      cx - 4, topY - 10,
      cx, topY - 12,
      cx + 5, topY - 9,
      cx + 11, topY - 4,
      cx + 13, topY,
    ],
    brass
  );
  b.line(cx - 12, topY - 1, cx - 5, topY - 10, gold).line(cx - 5, topY - 10, cx, topY - 12, gilt);
  // Glowing vertical crack down the bell-cap!
  b.line(cx + 3, topY - 10, cx + 5, topY - 5, ink, 2).line(cx + 5, topY - 5, cx + 4, topY, hot ? P.f : ink);
  if (hot) b.set(cx + 4, topY - 3, P.m);
  // Swept iron lantern-ears flanking the bell-cap.
  for (const d of [-1, 1]) {
    b.line(cx + d * 15, topY - 3, cx + d * 22, topY - 9, steel, 2).set(cx + d * 22, topY - 9, hot ? P.m : gilt);
  }
  // Top forged-iron hanging ring & swaying broken chain-link stub.
  b.oval(cx, topY - 19, 4, 4, ink).oval(cx, topY - 19, 3, 3, steel).oval(cx, topY - 19, 1, 1, ink);
  b.set(cx - 1, topY - 21, pale);
  b.line(cx, topY - 23, cx + wv, topY - 29, ash, 2).set(cx + wv, topY - 29, pale);
}

function lanternFrame(state, i) {
  const toll = state === 'toll',
    flare = state === 'flare',
    dim = state === 'dim';
  const hot = toll || flare;
  const wv = wave[i];
  const cy = Y + (dim ? 3 : Math.round(wv * (state === 'drift' ? 1.5 : 0.8)));

  return paintPad(W, H, PAD, (b) => {
    thermalDraft(b, X, cy, hot, dim, i);
    lanternBase(b, X, cy, hot, dim, i);
    innerEyeFlame(b, X, cy, hot, dim, i);
    lanternCage(b, X, cy, hot, dim, i);
  })
    .outline(ink)
    .canvas();
}

const cache = new Map();
export function lanternSprite(state, i) {
  const key = state + i;
  if (!cache.has(key)) cache.set(key, lanternFrame(state, i));
  return cache.get(key);
}

// Custom 22x11 Blazing Ember-Spindle Bolt projectile (4 frames, rotated along velocity + ice-cyan returned).
function boltFrame(i, returned) {
  const sw = [0, 1, 0, -1][i % 4];
  const pulse = i % 2 === 0;
  return paint(22, 11, (b) => {
    const outer = returned ? '#264f66' : wine;
    const mid = returned ? '#62d4e0' : P.f;
    const core = returned ? '#ffffff' : pulse ? P.m : gilt;
    // Trailing ember tail (left).
    b.line(1, 5 + sw, 7, 5, outer, 2).line(3, 5 + sw, 9, 5, mid);
    // Diamond-faceted blazing bone-flame head (right).
    b.poly([8, 5, 13, 2, 20, 5, 13, 8], mid);
    b.poly([10, 5, 13, 3, 19, 5, 13, 7], returned ? ice : gold);
    b.line(11, 5, 19, 5, core).set(19, 5, '#ffffff');
  })
    .outline(ink)
    .canvas();
}

let boltImgs = null;
function getBoltFrames() {
  if (!boltImgs) {
    boltImgs = {
      enemy: [0, 1, 2, 3].map((i) => boltFrame(i, false)),
      returned: [0, 1, 2, 3].map((i) => boltFrame(i, true)),
    };
  }
  return boltImgs;
}
onInit(() => {
  const f = getBoltFrames();
  FRAMES.wk_lantern_bolt = f.enemy;
  FRAMES.wk_lantern_bolt_returned = f.returned;
});

// The toll and the flare play once over EXTRA.lantern.toll / .flare from their first frame.
export const LANTERN_ANIM = anim('lantern', { fps: { watch: 6, _: 12 }, once: { toll: 'toll', flare: 'flare' } });
export function lanternPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'dim' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, LANTERN_ANIM) };
}
FOES.wk_lantern = (g, e) => {
  const { state, frame: i } = lanternPose(e);
  const x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h / 2);
  put(g, lanternSprite(state, i), x, y, false, X, ANCHOR_Y);
  if (e.hurtT > 0) {
    for (const d of [-1, 1]) cord(g, P.m, x + d * 8, y - 6, x + d * 3, y - 2, 2);
  }
  return true;
};

// Smooth cubic ease-out 360° Rotating Solar-Cross Compass telegraph (+ cardinal, then x diagonal)!
FOES.wk_lantern.anim = LANTERN_ANIM;
FOES.wk_lantern.warning = (g, e) => {
  if ((e.state !== 'toll' && e.state !== 'flare') || e.stunT > 0 || e.grabbed) return;
  const still = ENV_OPTS.reduceMotion;
  const cx = Math.round(e.x + e.w / 2),
    cy = Math.round(e.y + e.h / 2);

  if (e.state === 'toll') {
    const k = still ? 0.65 : stateProgress(e, LANTERN_ANIM);
    const u = still ? 1 : Math.min(1, e.t / 0.16);
    const ease = 1 - Math.pow(1 - u, 3);
    const hot = k > 0.72;
    const len = Math.round((32 + 34 * k) * ease);
    const ringR = Math.round((24 - 8 * k) * ease);

    g.save();
    g.globalAlpha *= 0.25 + 0.75 * ease;
    // 1. Concentric brass compass ring around the lantern.
    for (let s = 0; s < 8; s++) {
      const a0 = (s * Math.PI) / 4 + (still ? 0 : e.t * 1.4);
      const a1 = ((s + 1) * Math.PI) / 4 + (still ? 0 : e.t * 1.4);
      const x0 = cx + Math.round(Math.cos(a0) * ringR), y0 = cy + Math.round(Math.sin(a0) * ringR);
      const x1 = cx + Math.round(Math.cos(a1) * ringR), y1 = cy + Math.round(Math.sin(a1) * ringR);
      cord(g, ink + 'aa', x0, y0, x1, y1, 3);
      cord(g, hot ? P.f : gold, x0, y0, x1, y1, 1);
    }
    // 2. Primary + cardinal spokes (brighter) & secondary x diagonal spokes (fainter).
    for (let j = 0; j < 4; j++) {
      const a = (j * Math.PI) / 2;
      const ex = cx + Math.round(Math.cos(a) * len), ey = cy + Math.round(Math.sin(a) * len);
      cord(g, ink + 'bb', cx, cy, ex, ey, 3);
      cord(g, hot ? P.m : P.f, cx, cy, ex, ey, 1);
      box(g, ink, ex - 2, ey - 2, 5, 5);
      box(g, hot ? P.m : gilt, ex - 1, ey - 1, 3, 3);

      const ad = a + Math.PI / 4;
      const dx = cx + Math.round(Math.cos(ad) * Math.round(len * 0.72));
      const dy = cy + Math.round(Math.sin(ad) * Math.round(len * 0.72));
      cord(g, ink + '88', cx, cy, dx, dy, 2);
      cord(g, '#ebad48aa', cx, cy, dx, dy, 1);
    }
    g.restore();
  } else if (e.state === 'flare') {
    // Expanding nova shock-ring on both pulses (t=0.00 and t=0.16)!
    const dt = e.t < 0.16 ? e.t : e.t - 0.16;
    if (dt < 0.15) {
      const k = dt / 0.15;
      const r = Math.round(14 + k * 28);
      const base = e.t < 0.16 ? 0 : Math.PI / 4;
      g.save();
      g.globalAlpha *= 1 - k;
      for (let j = 0; j < 4; j++) {
        const a = base + (j * Math.PI) / 2;
        const ex = cx + Math.round(Math.cos(a) * r), ey = cy + Math.round(Math.sin(a) * r);
        cord(g, ink + 'cc', cx, cy, ex, ey, 4);
        cord(g, P.m, cx, cy, ex, ey, 2);
      }
      g.restore();
    }
  }
};

// The iron lantern shatters outward while the internal eye-flame rises and fades.
FOES.wk_lantern.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.48) return true;
  const k = deadT / 0.48,
    fall = ENV_OPTS.reduceMotion ? 0 : k;
  const x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h / 2);
  const img = lanternSprite('dim', 0), DH = img.height;
  g.save();
  g.globalAlpha *= 1 - k * k;
  for (const d of [-1, 1]) {
    const u = d < 0 ? 0 : X;
    g.drawImage(img, u, 0, X, DH, x - X + u + d * Math.round(14 * fall), y - ANCHOR_Y + Math.round(20 * fall * fall), X, DH);
  }
  for (let j = 0; j < 14; j++) {
    const a = (j * Math.PI) / 7,
      r = 8 + fall * 24;
    box(g, j % 2 ? P.f : gilt, x + Math.cos(a) * r, y + Math.sin(a) * r - fall * 16, 2, 2);
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_lantern', { group: 'foe', file: import.meta.url, hook: 'wk_lantern', ...spriteSheet(lanternSprite, { watch: 8, drift: 8, toll: 8, flare: 8, dim: 8 }, { anchor: { x: X, y: ANCHOR_Y, base: 'center' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_lantern', (e) => lanternPose(e));
