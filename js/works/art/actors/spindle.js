// The Spindle Weaver. A porcelain-masked arachnid reliquary that weaves three-lane needle volleys.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, FRAMES, onInit, sheet, spriteSheet } from '../actors.js';
import { paint, paintPad, put, box, cord, P, ink, ice } from '../astra/cast.js';
import { drawSprite } from '../../../core/art.js';
import { ENV_OPTS } from '../../../env/env.js';
import { wrapIndex } from '../../../core/frames.js';
import { anim, poseFrame, stateProgress } from './pose-clock.js';

const plum = '#2b142d',
  wine = '#581c3a',
  crimson = '#9c2842',
  raw = '#d94d4c',
  wet = '#ff8c70';
const iron = '#1d2a3b',
  steel = '#385161',
  patina = '#628e85',
  frost = '#a7ccb8';
const umber = '#6b3d33',
  brass = '#b3763e',
  gold = '#f1b74e',
  gilt = '#ffe89a';
const clay = '#9b6454',
  bone = '#e7c396',
  ivory = '#fff2c8';

const W = 96,
  H = 88,
  X = 48,
  Y = 44, PAD = { right: 4 };
const wave = [0, 1, 2, 1, 0, -1, -2, -1];

// 96-step pierced brass loom nimbus with fine warp threads and needle-rays.
function loomNimbus(b, cx, cy, hot, spent, i) {
  const r0 = spent ? 13 : 16;
  for (let k = 0; k < 96; k++) {
    const a = (k * Math.PI) / 48;
    const ux = r => cx + Math.round(Math.sin(a) * r);
    const uy = r => cy - Math.round(Math.cos(a) * r);
    if (k % 12 < 10) {
      b.set(ux(r0), uy(r0), umber).set(ux(r0 - 1), uy(r0 - 1), brass);
      b.set(ux(r0 - 2), uy(r0 - 2), hot ? P.f : gold);
      if (k % 3 === 0) b.set(ux(r0 - 1), uy(r0 - 1), hot ? P.m : gilt);
    }
    if (k % 6 === 0 && !spent) {
      const tip = k % 12 === 0 ? r0 + 6 : r0 + 3;
      b.line(ux(r0), uy(r0), ux(tip), uy(tip), brass).set(ux(tip), uy(tip), hot ? P.m : gilt);
    }
  }
  // Fine taut silk warp chords stretched across the upper arch.
  if (!spent) {
    for (const dy of [-9, -5]) {
      b.line(cx - 13, cy + dy, cx + 13, cy + dy, hot ? P.f : brass);
      b.set(cx + wave[i] * 3, cy + dy, hot ? P.m : gilt);
    }
  }
}

// Serrated multi-layered burial shroud and trailing embroidered silk ribbons.
function shroud(b, cx, cy, hot, spent, i) {
  const wv = wave[i];
  for (const d of [-1, 1]) {
    const k = cx + d * (spent ? 10 : hot ? 16 : 14);
    const hem = cy + (spent ? 30 : 32) + d * 2;
    const tip = k + d * (wv + 1);
    b.poly(
      [cx, cy - 8, k, cy - 2, k + d * 3, cy + 12, tip + d * 2, hem - 4, k - d * 1, hem - 10, tip - d * 3, hem + 3, cx + d * 4, cy + 20, cx, cy + 18],
      plum
    );
    b.poly(
      [cx, cy - 5, k - d, cy, k + d, cy + 12, tip, hem - 5, k - d * 3, cy + 19, cx + d * 2, cy + 15],
      wine
    );
    b.line(k - d * 2, cy + 2, k + d, cy + 13, crimson, 2).line(k + d, cy + 13, tip, hem - 5, raw);
    b.line(k - d * 4, cy + 8, tip - d * 3, hem + 2, brass).set(tip - d * 3, hem + 2, gilt);
    // Loose pixel-by-pixel votive silk chain hanging off the outer shoulder.
    for (let j = 0; j < 9; j++) {
      const lx = k + d * 2 + Math.round(Math.sin(j * 0.45 + i * 0.6) * 2);
      const ly = cy + 2 + j * 2;
      b.set(lx, ly, j % 2 ? gold : brass).set(lx + d, ly + 1, umber);
    }
    const wx = k + d * 2 + Math.round(Math.sin(4 + i * 0.6) * 2);
    b.oval(wx, cy + 21, 1, 2, brass).set(wx, cy + 20, hot ? P.f : gilt);
  }
}

// Delicate, razor-tapered 3-segment arachnid bone-and-brass sewing-needle leg.
function needleLeg(b, cx, cy, side, idx, spread, lift, fold, hot, i) {
  const phase = wave[(i + idx * 2 + (side > 0 ? 0 : 4)) % 8];
  const baseY = cy - 4 + idx * 6;
  const sx = cx + side * 8;
  const sy = baseY;

  const reachX = (22 + idx * 3 + spread * 7) * (1 - fold * 0.46);
  const kneeX = Math.round(cx + side * (16 + reachX * 0.44));
  const kneeY = Math.round(baseY - 12 - (2 - idx) * 5 - lift * 6 + fold * 8 + phase * 1.4);

  const midX = Math.round(cx + side * (14 + reachX * 0.78));
  const midY = Math.round(baseY - 1 + idx * 3 - lift * 3 + fold * 8);

  const tipX = Math.round(cx + side * (10 + reachX));
  const tipY = Math.round(baseY + 10 + idx * 5 - lift * 4 + fold * 7 - phase * 1.3);

  // Tapered dark backing: 3px femur -> 2px tibia -> 1px needle tip.
  b.line(sx, sy, kneeX, kneeY, ink, 3).line(kneeX, kneeY, midX, midY, ink, 2).line(midX, midY, tipX, tipY, ink, 1);
  // Shaded patinated steel femur with 1px frost highlight & crimson tendon wrap.
  b.line(sx, sy, kneeX, kneeY, iron, 2).line(sx, sy - 1, kneeX, kneeY - 1, patina);
  b.set(Math.round((sx + kneeX) / 2), Math.round((sy + kneeY) / 2), crimson);
  b.set(Math.round((sx + kneeX) / 2), Math.round((sy + kneeY) / 2) - 1, raw);
  // Ornate brass knee barb (delicate 2x2 rondel + 1px upward thorn).
  b.rect(kneeX - 1, kneeY - 1, 3, 3, umber).set(kneeX, kneeY, gold).set(kneeX, kneeY - 1, gilt);
  b.line(kneeX, kneeY - 1, kneeX + side * 2, kneeY - 4, brass).set(kneeX + side * 2, kneeY - 4, ivory);
  // Tapered brass-and-bone tibia -> razor 1px ivory needle with eye slit.
  b.line(kneeX, kneeY, midX, midY, umber, 2).line(kneeX, kneeY - 1, midX, midY - 1, brass);
  b.line(midX, midY, tipX, tipY, clay, 2).line(midX, midY, tipX, tipY, bone);
  b.line(Math.round((midX + tipX) / 2), Math.round((midY + tipY) / 2), tipX, tipY, ivory);
  b.set(Math.round((midX + tipX) / 2), Math.round((midY + tipY) / 2), ink); // eye of the needle
  b.set(tipX, tipY, hot ? P.m : frost);
  if (hot) b.set(tipX - side, tipY - 1, P.f);
  // Fine silk filament slung between the knee and the mid-joint on upper legs.
  if (idx < 2 && !fold) {
    const mx = Math.round((sx + kneeX) / 2),
      my = Math.round((sy + kneeY) / 2) + 3;
    b.set(mx, my, hot ? P.f : gold).set(mx + side * 2, my + 2, brass);
  }
}

// Anatomical reliquary bobbin: coiled viscera, 5 pairs of curved ribs, patinated frame, glowing spindle eye, spine finial.
function bobbinTorso(b, cx, cy, hot, spent, i) {
  const wv = wave[i];
  // Articulated 6-vertebrae spine-spindle hanging below the pelvis.
  for (let j = 0; j < 6; j++) {
    const vx = cx + Math.round(Math.sin(j * 0.75 + i * (Math.PI / 4)) * j * 0.45);
    const vy = cy + 19 + j * 3;
    b.rect(vx - 2, vy, 5, 3, wine).rect(vx - 2, vy, 4, 1, clay).set(vx - 1, vy, bone);
    b.set(vx + 2, vy + 1, j % 2 ? raw : brass);
  }
  const fx = cx + Math.round(Math.sin(4.2 + i * (Math.PI / 4)) * 2.2);
  b.line(fx, cy + 36, fx, cy + 40, gold).set(fx, cy + 40, ivory);

  // Dark visceral cavity & coiled crimson silk-organs.
  b.oval(cx, cy + 8, 10, 14, ink).oval(cx, cy + 8, 8, 12, plum).oval(cx, cy + 8, 7, 10, wine);
  for (let j = 0; j < 4; j++) {
    const ox = cx + (j % 2 ? 2 : -2),
      oy = cy + 2 + j * 4;
    b.oval(ox, oy, 5, 2, crimson).oval(ox, oy, 3, 1, wine).line(ox - 3, oy - 1, ox, oy - 1, wet);
  }
  // Patinated iron outer corset clasps with rivets.
  for (const d of [-1, 1]) {
    b.line(cx + d * 9, cy - 2, cx + d * 11, cy + 8, iron, 3).line(cx + d * 11, cy + 8, cx + d * 8, cy + 18, iron, 3);
    b.line(cx + d * 9, cy - 2, cx + d * 10, cy + 8, steel, 2).line(cx + d * 10, cy + 8, cx + d * 8, cy + 17, patina);
    b.set(cx + d * 10, cy + 5, frost).set(cx + d * 10, cy + 11, frost);
    // 5 individually curved bone ribs clasping the glowing core.
    for (let j = 0; j < 5; j++) {
      const ry = cy - 1 + j * 4;
      const edge = cx + d * (9 - Math.floor(j / 2));
      const end = cx + d * (hot ? 5 : 3);
      b.line(edge, ry, end, ry + 2, clay, 2).line(edge, ry, end, ry + 1, bone).set(edge, ry, ivory);
      b.set(end, ry + 1, j % 2 ? raw : gilt);
    }
  }
  // Ornate top & bottom brass bobbin flanges.
  for (const fy of [cy - 4, cy + 18]) {
    b.rect(cx - 10, fy, 20, 3, ink).rect(cx - 9, fy, 18, 2, umber).line(cx - 8, fy, cx + 8, fy, brass);
    b.line(cx - 6, fy, cx + 4, fy, gold).set(cx - 8, fy, gilt).set(cx + 8, fy, gilt);
  }
  // Split vertical spindle-eye core between the ribs.
  const ap = hot ? 5 : spent ? 1 : 3;
  b.oval(cx, cy + 8, ap + 1, 8, ink).oval(cx, cy + 8, ap, 6, hot ? P.f : spent ? iron : patina);
  if (hot) {
    b.oval(cx, cy + 8, Math.max(1, ap - 2), 5, gold).rect(cx, cy + 5, 1, 7, P.m);
  } else if (!spent) {
    b.oval(cx, cy + 8, 1, 4, frost).rect(cx, cy + 6, 1, 4, ink);
  }
  // Fine pulsing highlight thread.
  if (hot) b.set(cx + wv, cy + 4, P.m);
}

// Hand-pixelled 21-row cracked porcelain funeral mask under a pierced brass widow's mitre.
function maidenMask(b, cx, cy, hot, spent) {
  const y = cy - 12;
  b.stamp(
    cx - 8,
    y - 13,
    [
      '........g........',
      '.......bgb.......',
      '......bgggb......',
      '.....bgxixgb.....',
      '....bgxxixxgb....',
      '...bgxvxixvxgb...',
      '..bgxvvxgxvvxgb..',
      '..bggggwwwggggb..',
      '.bgxwwwaaawwwxgb.',
      '.gxwwaaaxaaapwxg.',
      'bgxwaaxxxaxppvxgb',
      'gxwaaxxxxaxppvvxg',
      'gxwaaapaaaprrvvxg',
      'gxpaapxaxpprrvvxg',
      'gxvpapaaapprvvvxg',
      'gxvvrxwwwxrvvtvxg',
      'bxvvraxxxarvttvxb',
      'bxvvttprrttttvvxb',
      '.xvvtvtxtvtvvvxx.',
    ],
    { ...P, g: gold, b: brass, i: hot ? P.f : patina, w: ivory, a: bone, p: clay, r: crimson, v: wine, t: plum }
  );
  // Forehead gem & glowing sunken eyes.
  b.set(cx, y - 10, P.m).rect(cx, y - 8, 1, 3, hot ? P.f : patina);
  for (const d of [-1, 1]) {
    b.rect(cx + 3 * d - 1, y - 1, 3, 1, spent ? ink : hot ? P.f : patina);
    if (!spent) b.set(cx + 3 * d, y - 1, hot ? P.m : frost);
    // Weeping crimson tear-track down the porcelain cheek.
    b.line(cx + 3 * d, y + 1, cx + 3 * d, y + 4, crimson);
    // Twin delicate curving bone-and-brass widow horns flanking the mitre.
    b.line(cx + d * 7, y - 5, cx + d * 10, y - 10, brass, 2).line(cx + d * 10, y - 10, cx + d * 9, y - 15, gilt);
    b.line(cx + d * 8, y - 6, cx + d * 12, y - 9, bone).set(cx + d * 12, y - 10, ivory);
    // Veil tassels framing the jaw.
    b.line(cx + d * 8, y + 2, cx + d * 10, y + 9, wine, 2).set(cx + d * 10, y + 9, gilt);
  }
}

function spindleFrame(state, i) {
  const aim = state === 'aim',
    volley = state === 'volley',
    spent = state === 'spent',
    weave = state === 'weave';
  const hot = aim || volley;
  const wv = wave[i];
  const cy = (spent ? 44 : volley ? 41 : aim ? 42 : 43) + Math.round(wv * (weave ? 1 : 0.6));
  const spread = aim ? 1.0 : volley ? 0.5 : weave ? 0.35 : 0.1;
  const lift = aim ? 0.85 : volley ? -0.35 : weave ? 0.2 : 0;
  const fold = spent ? 0.92 : volley ? 0.25 : 0;

  return paintPad(W, H, PAD, (b) => {
    loomNimbus(b, X, cy - 11, hot, spent, i);
    shroud(b, X, cy, hot, spent, i);
    for (let idx = 0; idx < 3; idx++) {
      for (const d of [-1, 1]) needleLeg(b, X, cy, d, idx, spread, lift, fold, hot, i);
    }
    bobbinTorso(b, X, cy, hot, spent, i);
    maidenMask(b, X, cy, hot, spent);
  })
    .outline(ink)
    .canvas();
}

const cache = new Map();
export function spindleSprite(state, i) {
  const key = state + i;
  if (!cache.has(key)) cache.set(key, spindleFrame(state, i));
  return cache.get(key);
}

function ceilingY(world, x, startY) {
  const lv = world && world.level;
  if (!lv) return Math.max(0, startY - 120);
  for (let y = Math.round(startY); y >= 0; y -= 4) {
    if (lv.isSolidAt(x, y)) return y + 4;
  }
  return 0;
}

// Ceiling silk suspension rigging: main braided lifeline + 2 diagonal stabilizing guy-lines latched to rock above.
function drawSuspensionWeb(g, e, world, x, y, state) {
  const still = ENV_OPTS.reduceMotion;
  const hot = state === 'aim' || state === 'volley';
  const spent = state === 'spent';
  const lag = still ? 0 : Math.max(-18, Math.min(18, -(e.vx || 0) * 0.16));
  const topX = Math.round(x + lag * 0.35);
  const topY = ceilingY(world, topX, y - 24);
  const haloY = y - 25;

  // 1. Two diagonal stabilizing silk guy-lines from the Weaver's upper legs up to ceiling anchor knots.
  for (const d of [-1, 1]) {
    const lx = x + d * 19;
    const ly = y - 16;
    const ax = Math.round(x + d * 46 + lag);
    const ay = ceilingY(world, ax, ly);
    cord(g, ink + '99', lx, ly, ax, ay, 2);
    cord(g, hot ? '#f1b74ebb' : '#6b3d33bb', lx, ly, ax, ay, 1);
    // Small silk anchor clutch on the ceiling rock.
    cord(g, ink + 'aa', ax - 5, ay, ax + 5, ay, 2);
    box(g, ink, ax - 2, ay - 1, 5, 3);
    box(g, hot ? gold : brass, ax - 1, ay, 3, 1);
  }

  // 2. Main braided silk suspension cord from the ceiling anchor down to the Weaver's brass halo.
  const segs = Math.max(3, Math.ceil((haloY - topY) / 14));
  let px = topX, py = topY;
  for (let s = 1; s <= segs; s++) {
    const f = s / segs;
    const sway = still ? 0 : Math.sin(f * Math.PI) * (spent ? Math.sin(e.animT * 5 + f * 3) * 3.5 : lag * 0.25);
    const nx = Math.round(topX + (x - topX) * f + sway);
    const ny = Math.round(topY + (haloY - topY) * f);
    cord(g, ink + 'cc', px, py, nx, ny, 3);
    cord(g, hot ? P.f : spent ? umber : brass, px, py, nx, ny, 1);
    if (s < segs && s % 2 === 1) {
      box(g, ink, nx - 1, ny - 1, 3, 3);
      box(g, hot ? P.m : gilt, nx, ny, 1, 1);
    }
    px = nx; py = ny;
  }
  // Ceiling web clutch where the main lifeline bolts into the rock.
  for (const d of [-1, 1]) {
    cord(g, ink + 'cc', topX, topY + 5, topX + d * 8, topY, 3);
    cord(g, hot ? gold : brass, topX, topY + 5, topX + d * 8, topY, 1);
  }
  box(g, ink, topX - 3, topY - 1, 7, 4);
  box(g, hot ? P.f : crimson, topX - 2, topY, 5, 2);
  box(g, hot ? P.m : gilt, topX - 1, topY, 3, 1);
}

// The aim and the volley play once over EXTRA.spindle.aim / .volley from their first frame.
export const SPINDLE_ANIM = anim('spindle', { fps: { watch: 6, _: 11 }, once: { aim: 'aim', volley: 'volley' } });
export function spindlePose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'spent' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, SPINDLE_ANIM) };
}
FOES.wk_spindle = (g, e, world) => {
  const { state, frame: i } = spindlePose(e);
  const x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h / 2);
  drawSuspensionWeb(g, e, world, x, y, state);
  put(g, spindleSprite(state, i), x, y, false, X, Y);
  if (e.hurtT > 0) {
    for (const d of [-1, 1]) cord(g, P.m, x + d * 8, y - 10, x + d * 3, y - 6, 2);
  }
  return true;
};

// Hand-drawn 28x11 directional Loom Needle lance (4 frames): fluttering silk ribbon, brass eye, ivory blade.
function needleFrame(i, returned) {
  const sw = [0, 1, 0, -1][i % 4];
  const pulse = i % 2 === 0;
  return paint(28, 11, (b) => {
    const ribA = returned ? '#38768c' : wine;
    const ribB = returned ? '#62b8c4' : crimson;
    const ribC = returned ? ice : P.f;
    const hiltA = returned ? '#385161' : umber;
    const hiltB = returned ? ice : gold;
    const core = returned ? '#ffffff' : pulse ? P.m : gilt;
    // Trailing silk ribbon streaming from the needle's eye.
    b.line(1, 5 + sw, 6, 4 - sw, ribA, 2).line(6, 4 - sw, 11, 5, ribB, 2);
    b.line(2, 5 + sw, 7, 5 - sw, ribB).line(5, 5 - sw, 11, 5, ribC);
    b.line(3, 6 + sw, 8, 6, returned ? '#a7ccb8' : gold);
    // Brass collar & pierced glowing eye of the needle.
    b.oval(13, 5, 3, 2, hiltA).rect(11, 4, 5, 3, hiltB);
    b.rect(12, 5, 3, 1, ink).set(13, 5, core).set(14, 5, ribC);
    b.set(13, 3, hiltB).set(13, 7, hiltB);
    // Razor-tapered bone & ivory needle lance blade.
    b.line(16, 4, 23, 5, returned ? '#62b8c4' : clay, 2);
    b.line(16, 5, 25, 5, returned ? ice : bone, 2);
    b.line(16, 5, 26, 5, returned ? '#e0ffff' : ivory);
    b.set(25, 5, core).set(26, 5, P.m);
  })
    .outline(ink)
    .canvas();
}

let needleImgs = null;
function getNeedleFrames() {
  if (!needleImgs) {
    needleImgs = {
      enemy: [0, 1, 2, 3].map((i) => needleFrame(i, false)),
      returned: [0, 1, 2, 3].map((i) => needleFrame(i, true)),
    };
  }
  return needleImgs;
}
onInit(() => {
  const f = getNeedleFrames();
  FRAMES.wk_spindle_needle = f.enemy;
  FRAMES.wk_spindle_needle_returned = f.returned;
});

function drawWebSigil(g, tx, ty, rOut, rot, hot, alpha) {
  const rIn = Math.max(4, rOut * 0.52);
  g.save();
  g.globalAlpha *= alpha;
  // 8 radial silk spokes + 2 concentric octagonal snare rings.
  for (let k = 0; k < 8; k++) {
    const a0 = rot + (k * Math.PI) / 4;
    const a1 = rot + ((k + 1) * Math.PI) / 4;
    const ox0 = tx + Math.round(Math.cos(a0) * rOut), oy0 = ty + Math.round(Math.sin(a0) * rOut);
    const ox1 = tx + Math.round(Math.cos(a1) * rOut), oy1 = ty + Math.round(Math.sin(a1) * rOut);
    const ix0 = tx + Math.round(Math.cos(a0) * rIn), iy0 = ty + Math.round(Math.sin(a0) * rIn);
    const ix1 = tx + Math.round(Math.cos(a1) * rIn), iy1 = ty + Math.round(Math.sin(a1) * rIn);
    // Ink backing first so the web reads over bright pipes and dark pits alike.
    cord(g, ink + 'bb', tx, ty, ox0, oy0, 3);
    cord(g, ink + 'bb', ox0, oy0, ox1, oy1, 3);
    cord(g, ink + 'bb', ix0, iy0, ix1, iy1, 2);
    // Glowing silk threads.
    cord(g, hot ? P.f : '#b3763ecc', tx, ty, ox0, oy0, 1);
    cord(g, hot ? gold : '#f1b74ecc', ox0, oy0, ox1, oy1, 1);
    cord(g, hot ? P.m : P.f, ix0, iy0, ix1, iy1, 1);
    // Silk knot beads on outer vertices.
    box(g, ink, ox0 - 1, oy0 - 1, 3, 3);
    box(g, k % 2 === 0 ? (hot ? P.m : gilt) : P.f, ox0, oy0, 1, 1);
  }
  // Pulsing central snare core diamond.
  for (let j = -3; j <= 3; j++) {
    const w = 4 - Math.abs(j);
    box(g, ink, tx - w - 1, ty + j, w * 2 + 3, 1);
    box(g, hot ? P.m : P.f, tx - w + 1, ty + j, w * 2 - 1, 1);
  }
  box(g, P.m, tx - 1, ty - 1, 3, 3);
  g.restore();
}

function drawSnapFlash(g, x, y, a, dt, crown) {
  if (dt < 0 || dt > 0.16) return;
  const k = dt / 0.16;
  const r = Math.round((crown ? 14 : 10) * (0.4 + k * 0.8));
  g.save();
  g.globalAlpha *= 1 - k;
  for (const off of [-0.6, 0, 0.6, Math.PI]) {
    const ux = Math.cos(a + off), uy = Math.sin(a + off);
    const ex = Math.round(x + ux * r), ey = Math.round(y + uy * r);
    cord(g, ink + 'bb', Math.round(x), Math.round(y), ex, ey, 3);
    cord(g, crown ? P.m : gold, Math.round(x), Math.round(y), ex, ey, 1);
  }
  box(g, ink, Math.round(x) - 3, Math.round(y) - 3, 7, 7);
  box(g, crown ? P.m : P.f, Math.round(x) - 2, Math.round(y) - 2, 5, 5);
  box(g, P.m, Math.round(x) - 1, Math.round(y) - 1, 3, 3);
  g.restore();
}

// Keep the Silk Snare, orbiting poised Loom Needles, and snap bursts visible even if the body is reskinned.
FOES.wk_spindle.anim = SPINDLE_ANIM;
FOES.wk_spindle.warning = (g, e) => {
  if ((e.state !== 'aim' && e.state !== 'volley') || e.stunT > 0 || e.grabbed) return;
  const still = ENV_OPTS.reduceMotion;
  const cx = Math.round(e.x + e.w / 2),
    cy = Math.round(e.y + e.h / 2) + 4;
  const tx = Math.round(e.aimX ?? cx),
    ty = Math.round(e.aimY ?? cy + 32);
  const needles = e.needles || [];
  const frames = getNeedleFrames().enemy;
  const nf = frames[still ? 0 : wrapIndex(e.animT * 14, frames.length)];

  if (e.state === 'aim') {
    const k = still ? 0.65 : stateProgress(e, SPINDLE_ANIM);
    const u = still ? 1 : Math.min(1, e.t / 0.16);
    const ease = 1 - Math.pow(1 - u, 3);
    const drawK = still ? 0.6 : Math.max(0, (k - 0.25) / 0.75);
    const hot = k > 0.76;
    const rOut = Math.round(28 - 16 * drawK);
    const rot = still ? 0 : e.t * 1.85;
    // 1. Contracting octagonal spider-web snare smoothly fading in as the silk threads land.
    if (ease > 0.12) {
      drawWebSigil(g, tx, ty, rOut, rot, hot, 0.92 * ease);
    }
    // 2. Orbiting poised Loom Needles smoothly unfurling from the Weaver's core, then drawing taut.
    for (let idx = 0; idx < needles.length; idx++) {
      const n = needles[idx];
      const pull = still ? 4 : Math.round(drawK * 7);
      const ax = cx + (n.x - cx) * ease;
      const ay = cy + (n.y - cy) * ease;
      const px = Math.round(ax - Math.cos(n.a) * pull);
      const py = Math.round(ay - Math.sin(n.a) * pull);
      const rx = Math.round(px + (tx - px) * ease);
      const ry = Math.round(py + (ty - py) * ease);
      // Taut silk bowstring from Weaver's bobbin core to the poised needle's eye.
      g.save();
      g.globalAlpha *= 0.35 + 0.65 * ease;
      cord(g, ink + 'aa', cx, cy, px, py, 3);
      cord(g, hot ? P.m : n.crown ? gold : '#b3763ecc', cx, cy, px, py, 1);
      // Ink-backed convergence sight-thread smoothly shooting out to the snare.
      cord(g, ink + '99', px, py, rx, ry, 3);
      cord(g, n.crown ? P.f : '#f1b74ebb', px, py, rx, ry, 1);
      // Travelling silk-spark bead racing down each thread toward the snare once unfurled.
      if (!still && u >= 0.85) {
        const bPos = (e.t * 3.1 + idx * 0.33) % 1;
        const bx = Math.round(px + (tx - px) * bPos);
        const by = Math.round(py + (ty - py) * bPos);
        box(g, ink, bx - 1, by - 1, 3, 3);
        box(g, hot || n.crown ? P.m : gilt, bx, by, 1, 1);
      }
      // Crown needle halo glint when charged.
      if (n.crown && k > 0.45) {
        box(g, ink, px - 4, py - 4, 9, 9);
        box(g, hot ? P.m : P.f, px - 3, py - 3, 7, 7);
      }
      // The actual rotated Loom Needle lance sprite smoothly unfurling into position.
      g.globalAlpha = ease;
      drawSprite(g, nf, px, py, { ang: n.a });
      g.restore();
    }
  } else if (e.state === 'volley') {
    // Fading shattered snare ring at the impact focus.
    if (e.t < 0.22) {
      const k = e.t / 0.22;
      drawWebSigil(g, tx, ty, Math.round(13 + 16 * k), still ? 0 : 1.05 + e.t * 2, true, 0.75 * (1 - k));
    }
    for (const n of needles) {
      if (!n.fired) {
        const px = Math.round(n.x - Math.cos(n.a) * 7);
        const py = Math.round(n.y - Math.sin(n.a) * 7);
        cord(g, ink + 'aa', cx, cy, px, py, 3);
        cord(g, P.m, cx, cy, px, py, 1);
        cord(g, ink + '99', px, py, tx, ty, 3);
        cord(g, P.f, px, py, tx, ty, 1);
        drawSprite(g, nf, px, py, { ang: n.a });
      } else {
        drawSnapFlash(g, n.x, n.y, n.a, e.t - (n.firedAt ?? 0), n.crown);
      }
    }
  }
};

// The silk lifeline snaps upward into the ceiling while the porcelain mask and bobbin split apart.
FOES.wk_spindle.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.45) return true;
  const k = deadT / 0.45,
    fall = ENV_OPTS.reduceMotion ? 0 : k;
  const x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h / 2);
  const topY = ceilingY(world, x, y - 24);
  const img = spindleSprite('spent', 0);
  g.save();
  g.globalAlpha *= 1 - k * k;
  // Snapped silk lifeline whipping back up toward the ceiling anchor.
  const endY = Math.round(topY + (y - 25 - topY) * (1 - fall * 0.85));
  cord(g, ink + 'aa', x, topY, x + Math.round(Math.sin(fall * 14) * 4), endY, 3);
  cord(g, gilt, x, topY, x + Math.round(Math.sin(fall * 14) * 4), endY, 1);
  for (const d of [-1, 1]) {
    const u = d < 0 ? 0 : X;
    g.drawImage(img, u, 0, X, H, x - X + u + d * Math.round(14 * fall), y - Y + Math.round(18 * fall * fall), X, H);
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      r = 10 + fall * 16;
    box(g, j % 2 ? gilt : P.f, x + Math.cos(a) * r, y + Math.sin(a) * r - fall * 8, 2, 2);
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_spindle', { group: 'foe', file: import.meta.url, hook: 'wk_spindle', ...spriteSheet(spindleSprite, { watch: 8, weave: 8, aim: 8, volley: 8, spent: 8 }, { anchor: { x: 48, y: 44, base: 'center' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_spindle', (e) => spindlePose(e));
