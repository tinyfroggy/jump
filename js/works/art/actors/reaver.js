// The Ink Reaver (District C — The Registry). A grounded verdigris-bronze spectral archivist-executioner
// wielding a barbed Quill-Glaive that unleashes lunging cleaves and staggered Ink-Crescent waves.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, FRAMES, onInit, sheet, spriteSheet } from '../actors.js';
import { paint, paintPad, put, box, cord, P, ink, ice } from '../astra/cast.js';
import { drawSprite } from '../../../core/art.js';
import { ENV_OPTS } from '../../../env/env.js';
import { anim, poseFrame, stateProgress } from './pose-clock.js';

// Distinct District C Registry palette: abyssal ink, deep archive slate, verdigris jade, parchment bone, wax-seal crimson, brass/gold.
const abyss = '#182433',
  slate = '#263c4b',
  teal = '#3c6068',
  jade = '#538b7d',
  mint = '#83bca0',
  mist = '#c4ebd2';
const umber = '#6b4731',
  brass = '#9e6b35',
  gold = '#e5ac47',
  gilt = '#ffe89a';
const clay = '#8c6d56',
  bone = '#caa982',
  ivory = '#f2dfc0';
const wax = '#b82e45';

const W = 108,
  H = 92,
  X = 52,
  Y = 86, PAD = { right: 8 }; // feet anchor at (X, Y), facing RIGHT by default
const wave = [0, 1, 2, 1, 0, -1, -2, -1];
const stride = [-4, -2, 0, 2, 4, 2, 0, -2];

// 84-step pierced verdigris astrolabe halo with brass ledger-pins behind the hood.
function archivistHalo(b, cx, cy, hot, rec, i) {
  const r0 = rec ? 12 : 16;
  const spin = i * 0.25;
  for (let k = 0; k < 84; k++) {
    const a = (k * Math.PI) / 42 + spin;
    const ux = r => cx + Math.round(Math.sin(a) * r);
    const uy = r => cy - Math.round(Math.cos(a) * r);
    if (k % 14 < 11) {
      b.set(ux(r0), uy(r0), slate).set(ux(r0 - 1), uy(r0 - 1), jade);
      b.set(ux(r0 - 2), uy(r0 - 2), hot ? P.f : mint);
      if (k % 4 === 0) b.set(ux(r0 - 1), uy(r0 - 1), hot ? P.m : mist);
    }
    if (k % 7 === 0 && !rec) {
      const tip = k % 14 === 0 ? r0 + 5 : r0 + 2;
      b.line(ux(r0), uy(r0), ux(tip), uy(tip), brass).set(ux(tip), uy(tip), hot ? P.m : gilt);
    }
  }
}

// Serrated 12-vertex tattered ledger-scroll cloak + fluttering parchment calligraphy strips.
function ledgerCloak(b, cx, cy, lean, hot, rec, i) {
  const wv = wave[i];
  const backX = cx - 10 + lean;
  const hemY = Y - 2;
  // Deep shadow outer cloak silhouette (12 vertices, serrated hem).
  b.poly(
    [
      cx - 8 + lean, cy - 30,
      cx + 8 + lean, cy - 28,
      cx + 12 + lean, cy - 10,
      cx + 10 + lean - Math.round(wv * 0.5), hemY - 6,
      cx + 4 + lean, hemY - 12,
      cx - 2 + lean - wv, hemY - 2,
      cx - 8 + lean, hemY - 9,
      backX - 8 - wv, hemY - 1,
      backX - 11 - wv, cy - 4,
      backX - 12 - Math.round(wv * 0.6), cy - 18,
    ],
    abyss
  );
  // Shaded archive-slate inner mantle & verdigris fold highlights.
  b.poly(
    [
      cx - 6 + lean, cy - 28,
      cx + 6 + lean, cy - 26,
      cx + 8 + lean, cy - 10,
      cx + 5 + lean, hemY - 10,
      cx - 3 + lean - wv, hemY - 5,
      backX - 7 - wv, hemY - 6,
      backX - 9 - Math.round(wv * 0.5), cy - 16,
    ],
    slate
  );
  b.line(backX - 9 - wv, cy - 14, backX - 6 - wv, hemY - 6, teal, 2);
  b.line(cx - 4 + lean, cy - 22, cx - 5 + lean - wv, hemY - 7, jade);
  // Two trailing aged-parchment ledger scrolls streaming from the shoulders with gold calligraphy ticks.
  for (let s = 0; s < 2; s++) {
    const sx = cx - 9 + lean - s * 4;
    const sy = cy - 24 + s * 4;
    for (let j = 0; j < 11; j++) {
      const px = sx - j + Math.round(Math.sin(j * 0.5 + i * 0.7 + s) * 2) - wv;
      const py = sy + j * 2;
      b.rect(px, py, 3, 2, clay).set(px, py, bone);
      if (j % 3 === 1) b.set(px + 1, py, hot ? P.f : wax);
      if (j % 4 === 2) b.set(px, py + 1, ivory);
    }
  }
}

// Articulated grounded armored legs & talons planted firmly on Y (never floating!).
function armoredLegs(b, cx, cy, lean, state, i) {
  const st = state === 'stalk' ? stride[i] : state === 'cleave' ? 9 : state === 'poise' ? -6 : 0;
  const lift = state === 'stalk' ? Math.max(0, Math.round(Math.sin((i / 8) * Math.PI * 2) * 3)) : 0;
  const hipX = cx + Math.round(lean * 0.5);
  const hipY = cy - 16;

  const drawLeg = (footX, footY, front) => {
    const kneeX = Math.round((hipX + footX) / 2) + (front ? 4 : -2);
    const kneeY = Math.round((hipY + footY) / 2) - 2;
    // Tapered leg: 3px ink -> 2px verdigris greave -> 1px specular rim + brass knee rondel.
    b.line(hipX, hipY, kneeX, kneeY, ink, 4).line(kneeX, kneeY, footX, footY, ink, 3);
    b.line(hipX, hipY, kneeX, kneeY, front ? slate : abyss, 3);
    b.line(kneeX, kneeY, footX, footY, front ? teal : slate, 2);
    b.line(kneeX, kneeY, footX, footY, front ? jade : teal);
    b.rect(kneeX - 1, kneeY - 1, 3, 3, umber).set(kneeX, kneeY, gold).set(kneeX, kneeY - 1, gilt);
    // Grounded armored sabaton & talon toe planted cleanly at footY.
    b.rect(footX - 2, footY - 2, 7, 3, ink);
    b.rect(footX - 1, footY - 2, 5, 2, front ? jade : slate);
    b.line(footX, footY - 2, footX + 4, footY - 2, front ? mist : mint);
    b.set(footX + 5, footY - 1, brass);
  };

  // Back leg first, then front leg.
  drawLeg(cx - 5 - Math.round(st * 0.8), Y - (state === 'stalk' ? Math.max(0, -lift) : 0), false);
  drawLeg(cx + 5 + st, Y - lift, true);
}

// Sculpted rib-cuirass, wax-seal sternum sigil, and layered pauldrons.
function cuirass(b, cx, cy, lean, hot, rec) {
  const tx = cx + lean;
  const ty = cy - 26;
  // Dark torso cavity & patinated bronze breastplate.
  b.oval(tx, ty + 4, 8, 10, ink).oval(tx, ty + 4, 7, 9, abyss).oval(tx, ty + 3, 5, 7, slate);
  // 4 pairs of finely curved jade-bronze ribs clasping the central wax-seal core.
  for (let j = 0; j < 4; j++) {
    const ry = ty - 2 + j * 3;
    b.line(tx - 6, ry, tx - 2, ry + 1, teal, 2).line(tx - 6, ry, tx - 2, ry, jade).set(tx - 6, ry, mint);
    b.line(tx + 6, ry, tx + 2, ry + 1, teal, 2).line(tx + 6, ry, tx + 2, ry, jade).set(tx + 6, ry, mist);
  }
  // Crimson wax-seal sternum core with glowing rune slit.
  b.oval(tx + 1, ty + 2, 3, 4, ink).oval(tx + 1, ty + 2, 2, 3, hot ? P.f : rec ? slate : wax);
  b.rect(tx + 1, ty + 1, 1, 3, hot ? P.m : rec ? teal : gilt);
  // Ornate brass collar & spiked verdigris shoulder pauldrons.
  b.line(tx - 8, ty - 5, tx + 8, ty - 5, umber, 2).line(tx - 7, ty - 5, tx + 7, ty - 5, gold);
  for (const d of [-1, 1]) {
    const px = tx + d * 8, py = ty - 4;
    b.poly([px - d * 2, py - 3, px + d * 4, py - 1, px + d * 5, py + 4, px - d * 1, py + 3], slate);
    b.line(px - d, py - 3, px + d * 4, py - 1, mint).set(px + d * 4, py - 1, mist);
    b.line(px + d * 2, py - 2, px + d * 5, py - 6, brass).set(px + d * 5, py - 6, gilt);
  }
}

// Hand-pixelled 19-row horned archivist skull-mask with wax-seal tears & glowing jade/fire eyes.
function archivistMask(b, cx, cy, lean, hot, rec) {
  const mx = cx + lean + 1;
  const my = cy - 39;
  b.stamp(
    mx - 8,
    my - 11,
    [
      '.......g.g.......',
      '......bgxgb......',
      '.....bggxggb.....',
      '....bgxtxtxgb....',
      '...bgxttxttxgb...',
      '..bgxtttxtvtxgb..',
      '..bggwwwxwwwggb..',
      '.bgxwwaaawaawwgb.',
      '.gxwaaaxaxaaawxg.',
      '.gxwaaxxxxaxawxg.',
      '.gxwaaxxxpxaawxg.',
      '.gxpaapaaappaaxg.',
      '.gxpppxrprxpppxg.',
      '..gxppaaaraappg..',
      '..gxvppxwxppvxg..',
      '...gxvaxwxavxg...',
      '...bxvvxxxvvxb...',
      '....bxvvvvvxb....',
      '.....xxvvvxx.....',
    ],
    { ...P, g: gold, b: brass, t: teal, v: abyss, w: ivory, a: bone, p: clay, r: hot ? P.f : wax }
  );
  // Twin swept verdigris-and-brass archivist horns.
  for (const d of [-1, 1]) {
    b.line(mx + d * 6, my - 5, mx + d * 11, my - 11, teal, 2).line(mx + d * 11, my - 11, mx + d * 13, my - 16, mint);
    b.set(mx + d * 13, my - 16, mist);
    b.line(mx + d * 7, my - 4, mx + d * 10, my - 8, brass).set(mx + d * 10, my - 8, gilt);
  }
  // Glowing eyes & crimson wax-seal tear streaks.
  const eyeCol = rec ? slate : hot ? P.f : mist;
  const eyeHi = rec ? teal : hot ? P.m : '#ffffff';
  for (const d of [-1, 1]) {
    b.rect(mx + d * 3 - 1, my - 1, 3, 1, eyeCol);
    if (!rec) b.set(mx + d * 3, my - 1, eyeHi);
    b.line(mx + d * 3, my + 1, mx + d * 3, my + 3, wax);
  }
}

// Massive barbed Brass & Spectral-Ink Quill-Glaive that shifts pose dramatically across all 5 states.
function quillGlaive(b, cx, cy, lean, state, hot, rec, i) {
  const wv = wave[i];
  const shX = cx + lean + 5, shY = cy - 26;
  let hx, hy, bx, by, tx, ty;
  if (state === 'watch') {
    hx = shX + 7; hy = cy - 18 + Math.round(wv * 0.5);
    bx = hx + 2; by = Y - 1;
    tx = hx - 2; ty = cy - 52 + Math.round(wv * 0.5);
  } else if (state === 'stalk') {
    hx = shX + 6; hy = cy - 20 + Math.round(wv * 0.5);
    bx = hx - 16; by = hy - 5;
    tx = hx + 26; ty = hy + 6;
  } else if (state === 'poise') {
    // Cocked high behind the shoulder, dripping glowing spectral ink!
    hx = shX - 6; hy = cy - 30 - Math.round(wv * 0.5);
    bx = hx + 16; by = hy + 18;
    tx = hx - 22; ty = hy - 22;
  } else if (state === 'cleave') {
    // Extended full-reach forward slash!
    hx = shX + 12; hy = cy - 22;
    bx = hx - 20; by = hy - 4;
    tx = hx + 34; ty = hy + 4;
  } else {
    // Recover: glaive jammed nose-down into the floor.
    hx = shX + 10; hy = cy - 14;
    bx = hx - 10; by = cy - 40;
    tx = hx + 12; ty = Y - 1;
  }

  // Articulated arm gripping the glaive shaft.
  const elbX = Math.round((shX + hx) / 2) - 2, elbY = Math.round((shY + hy) / 2) + 3;
  b.line(shX, shY, elbX, elbY, ink, 4).line(elbX, elbY, hx, hy, ink, 3);
  b.line(shX, shY, elbX, elbY, slate, 2).line(elbX, elbY, hx, hy, jade, 2);
  b.rect(hx - 2, hy - 2, 4, 4, umber).set(hx, hy, gold);

  // Long engraved brass-and-iron shaft.
  b.line(bx, by, tx, ty, ink, 4).line(bx, by, tx, ty, umber, 2).line(bx, by, tx, ty, brass);
  // Pommel spike.
  b.rect(bx - 1, by - 1, 3, 3, gold).set(bx, by, gilt);

  // Barbed Quill-Glaive head near (tx, ty): sweeping crescent nib + ink-slit + glowing edge.
  const ang = Math.atan2(ty - by, tx - bx);
  const ux = Math.cos(ang), uy = Math.sin(ang);
  const px = -uy, py = ux;
  const collarX = Math.round(tx - ux * 14), collarY = Math.round(ty - uy * 14);
  const midX = Math.round(tx - ux * 6), midY = Math.round(ty - uy * 6);
  const barbX = Math.round(collarX + px * 7 - ux * 2), barbY = Math.round(collarY + py * 7 - uy * 2);
  const backBarbX = Math.round(collarX - px * 4 - ux * 3), backBarbY = Math.round(collarY - py * 4 - uy * 3);
  const edgeX = Math.round(midX + px * 6), edgeY = Math.round(midY + py * 6);

  // Brass quill collar & wax-seal tassel.
  b.oval(collarX, collarY, 3, 3, umber).oval(collarX, collarY, 2, 2, gold).set(collarX, collarY, gilt);
  // Barbed spectral-steel quill blade.
  b.poly([collarX, collarY, barbX, barbY, edgeX, edgeY, Math.round(tx), Math.round(ty), backBarbX, backBarbY], ink);
  b.poly([collarX, collarY, Math.round((collarX + barbX) / 2), Math.round((collarY + barbY) / 2), edgeX, edgeY, Math.round(tx), Math.round(ty)], teal);
  b.line(barbX, barbY, edgeX, edgeY, hot ? P.f : jade, 2);
  b.line(edgeX, edgeY, Math.round(tx), Math.round(ty), hot ? P.m : mist, 2);
  b.line(collarX, collarY, Math.round(tx), Math.round(ty), ink); // nib ink-channel slit
  b.set(Math.round(tx), Math.round(ty), hot ? P.m : '#ffffff');
  // Glowing spectral ink droplets dripping off the cocked blade in poise/cleave!
  if (hot) {
    const drop = (i * 2) % 6;
    b.set(Math.round(tx) + (i % 2 ? 1 : -1), Math.round(ty) + 2 + drop, P.f);
    b.set(edgeX, edgeY + 2 + ((drop + 3) % 6), mist);
  }
}

function reaverFrame(state, i) {
  const poise = state === 'poise',
    cleave = state === 'cleave',
    rec = state === 'recover',
    stalk = state === 'stalk';
  const hot = poise || cleave;
  const wv = wave[i];
  const lean = cleave ? 9 : poise ? -6 : rec ? 6 : stalk ? 3 : 0;
  const cy = Y - (rec ? -3 : cleave ? 1 : 0) + (stalk ? Math.round(Math.abs(wv) * 0.5) : 0);

  return paintPad(W, H, PAD, (b) => {
    archivistHalo(b, X + lean - 2, cy - 42, hot, rec, i);
    ledgerCloak(b, X, cy, lean, hot, rec, i);
    armoredLegs(b, X, cy, lean, state, i);
    cuirass(b, X, cy, lean, hot, rec);
    archivistMask(b, X, cy, lean, hot, rec);
    quillGlaive(b, X, cy, lean, state, hot, rec, i);
  })
    .outline(ink)
    .canvas();
}

const cache = new Map();
export function reaverSprite(state, i) {
  const key = state + i;
  if (!cache.has(key)) cache.set(key, reaverFrame(state, i));
  return cache.get(key);
}

// Custom 24x28 animated Ink-Crescent Wave projectile (4 frames, rotated along velocity).
function crescentFrame(i, returned) {
  const fl = [0, 1, 0, -1][i % 4];
  const pulse = i % 2 === 0;
  return paint(24, 28, (b) => {
    const outer = returned ? '#38768c' : teal;
    const mid = returned ? '#62d4e0' : jade;
    const edge = returned ? ice : pulse ? P.f : gold;
    const core = returned ? '#ffffff' : P.m;
    // Trailing spectral ink wisps streaming behind the crescent.
    for (const [y0, dx] of [[5, 3], [10, 5], [14, 6], [18, 5], [23, 3]]) {
      b.line(11 - dx, y0 + fl, 14, y0, outer, 2);
      b.line(13 - dx, y0 + fl, 15, y0, mid);
    }
    // Sweeping razor-curved crescent arc (pointing right, x = 14..22).
    b.poly([10, 2, 16, 4, 21, 9, 22, 14, 21, 19, 16, 24, 10, 26, 15, 20, 17, 14, 15, 8], mid);
    b.poly([12, 3, 17, 5, 21, 10, 22, 14, 21, 18, 17, 23, 12, 25, 17, 19, 19, 14, 17, 9], edge);
    b.line(16, 5, 21, 10, core).line(21, 10, 22, 14, core, 2).line(22, 14, 21, 18, core).line(21, 18, 16, 23, core);
    b.set(22, 14, '#ffffff');
  })
    .outline(ink)
    .canvas();
}

let crescentImgs = null;
function getCrescentFrames() {
  if (!crescentImgs) {
    crescentImgs = {
      enemy: [0, 1, 2, 3].map((i) => crescentFrame(i, false)),
      returned: [0, 1, 2, 3].map((i) => crescentFrame(i, true)),
    };
  }
  return crescentImgs;
}
onInit(() => {
  const f = getCrescentFrames();
  FRAMES.wk_reaver_crescent = f.enemy;
  FRAMES.wk_reaver_crescent_returned = f.returned;
});

// The poise and the cleave play once over EXTRA.reaver.poise / .cleave from their first frame.
export const REAVER_ANIM = anim('reaver', { fps: { stalk: 13, _: 7 }, once: { poise: 'poise', cleave: 'cleave' } });
export function reaverPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'recover' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, REAVER_ANIM) };
}
FOES.wk_reaver = (g, e) => {
  const { state, frame: i } = reaverPose(e);
  const cx = Math.round(e.x + e.w / 2),
    bottom = Math.round(e.y + e.h);
  put(g, reaverSprite(state, i), cx, bottom, e.dir < 0, X, Y);
  if (e.hurtT > 0) {
    for (const d of [-1, 1]) cord(g, P.m, cx + d * 8, bottom - 30, cx + d * 3, bottom - 26, 2);
  }
  return true;
};

FOES.wk_reaver.anim = REAVER_ANIM;
// Silky-smooth cubic ease-out Archivist Seal-Arc telegraph + Cleave slash arc (persists even if reskinned).
FOES.wk_reaver.warning = (g, e) => {
  if ((e.state !== 'poise' && e.state !== 'cleave') || e.stunT > 0 || e.grabbed) return;
  const still = ENV_OPTS.reduceMotion;
  const d = e.dir || 1;
  const cx = Math.round(e.x + e.w / 2),
    bottom = Math.round(e.y + e.h);

  if (e.state === 'poise') {
    const k = still ? 0.65 : stateProgress(e, REAVER_ANIM);
    const u = still ? 1 : Math.min(1, e.t / 0.16);
    const ease = 1 - Math.pow(1 - u, 3);
    const hot = k > 0.74;
    const reach = Math.round(68 * ease);

    g.save();
    g.globalAlpha *= 0.25 + 0.75 * ease;

    // 1. Floor lunge corridor + twin ink-wave trajectory rays (low horizontal + rising diagonal).
    const yLow = bottom - 12;
    const xEnd = cx + d * (14 + reach);
    cord(g, ink + 'bb', cx + d * 12, yLow, xEnd, yLow, 3);
    cord(g, hot ? P.f : mist, cx + d * 12, yLow, xEnd, yLow, 1);

    // Rising diagonal ray (-0.30 rad) showing the 2nd anti-jump Ink-Crescent lane.
    const a2 = d > 0 ? -0.30 : Math.PI + 0.30;
    const rx = cx + Math.round(Math.cos(a2) * (14 + reach * 0.92));
    const ry = bottom - 20 + Math.round(Math.sin(a2) * (14 + reach * 0.92));
    cord(g, ink + 'bb', cx + d * 10, bottom - 20, rx, ry, 3);
    cord(g, hot ? P.m : gold, cx + d * 10, bottom - 20, rx, ry, 1);

    // 2. Converging Archivist chevron runes racing forward along the lunge lane.
    const shift = still ? 0 : Math.round((k * 18) % 14);
    for (let j = 0; j < 3; j++) {
      const ax = cx + d * (22 + j * 18 + shift);
      if (d * (ax - xEnd) > 2) continue;
      for (const s of [-1, 1]) {
        cord(g, ink + 'cc', ax, yLow, ax - d * 5, yLow + s * 5, 3);
        cord(g, j === 0 && hot ? P.m : hot ? P.f : mint, ax, yLow, ax - d * 5, yLow + s * 5, 1);
      }
      box(g, hot ? P.m : gilt, ax, yLow, 1, 1);
    }

    // 3. Glowing Archivist Seal-Diamond charging at the cocked glaive tip behind the Reaver's shoulder.
    const gx = cx - d * 16, gy = bottom - 48;
    const sr = Math.round((4 + 5 * k) * ease);
    for (const [dx, dy] of [[0, -sr], [sr, 0], [0, sr], [-sr, 0]]) {
      cord(g, ink + 'cc', gx, gy, gx + dx, gy + dy, 3);
      cord(g, hot ? P.m : P.f, gx, gy, gx + dx, gy + dy, 1);
    }
    box(g, ink, gx - 2, gy - 2, 5, 5);
    box(g, hot ? P.m : mist, gx - 1, gy - 1, 3, 3);
    g.restore();
  } else if (e.state === 'cleave') {
    // Blinding razor Ink-Crescent cleave arc sweeping in front of the Reaver, for as long as the
    // cleave can hit (EXTRA.reaver.cleave, ANIM-8).
    const k = stateProgress(e, REAVER_ANIM);
    const r = Math.round(28 + k * 14);
    g.save();
    g.globalAlpha *= 1 - k * 0.85;
    for (let s = -4; s <= 4; s++) {
      const a0 = (d > 0 ? 0 : Math.PI) + s * 0.16;
      const a1 = (d > 0 ? 0 : Math.PI) + (s + 1) * 0.16;
      const x0 = cx + Math.round(Math.cos(a0) * r), y0 = bottom - 22 + Math.round(Math.sin(a0) * r * 0.82);
      const x1 = cx + Math.round(Math.cos(a1) * r), y1 = bottom - 22 + Math.round(Math.sin(a1) * r * 0.82);
      cord(g, ink + 'cc', x0, y0, x1, y1, 5);
      cord(g, s % 2 === 0 ? mist : P.f, x0, y0, x1, y1, 3);
      cord(g, P.m, x0, y0, x1, y1, 1);
    }
    g.restore();
  }
};

// Dissolves into rising tattered parchment strips & jade-gold spectral ink droplets.
FOES.wk_reaver.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.5) return true;
  const k = deadT / 0.5,
    rise = ENV_OPTS.reduceMotion ? 0 : k;
  const img = reaverSprite('recover', 0);
  const left = Math.round(e.x + e.w / 2) - X,
    top = Math.round(e.y + e.h) - Y;
  g.save();
  g.globalAlpha *= 1 - k * k;
  for (let j = 0; j < 27; j++) {
    const dy = Math.round(rise * rise * (6 + ((j * 7) % 9)) * 4);
    g.drawImage(img, j * 4, 0, 4, H, left + j * 4, top - dy, 4, H);
  }
  const cx = Math.round(e.x + e.w / 2), cy = Math.round(e.y + e.h) - 20;
  for (let j = 0; j < 14; j++) {
    const a = (j * Math.PI) / 7, r = 10 + rise * 20;
    box(g, j % 2 ? mist : gilt, cx + Math.cos(a) * r, cy + Math.sin(a) * r - rise * 14, 2, 2);
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_reaver', { group: 'foe', file: import.meta.url, hook: 'wk_reaver', ...spriteSheet(reaverSprite, { watch: 8, stalk: 8, poise: 8, cleave: 8, recover: 8 }, { anchor: { x: 52, y: 86, base: 'feet' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_reaver', (e) => reaverPose(e));
