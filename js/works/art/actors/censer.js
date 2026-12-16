// The Censer Warden. A penitent reliquary knight swinging a brazier-thurible on a heavy chain.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, sheet, spriteSheet } from '../actors.js';
import { paint, paintPad, put, box, cord, P, ink } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';
import { anim, poseFrame, stateProgress } from './pose-clock.js';

const iron = '#242e3e',
  steel = '#3f5362',
  patina = '#688c82',
  glint = '#a6c7b1';
const plum = '#2b142c',
  wine = '#561c39',
  crimson = '#9c2b41',
  rose = '#de5b53';
const umber = '#6d3e33',
  brass = '#b2753f',
  gold = '#f0b64d',
  gilt = '#ffe99d';
const clay = '#9a6353',
  bone = '#e5c191',
  ivory = '#fff1c6',
  ash = '#4b4358';

const W = 104,
  H = 88,
  X = 52, PAD = { top: 4 }, DH = H + PAD.top;
const wave = [0, 1, 2, 1, 0, -1, -2, -1];
const strideWave = [0, 2, 4, 2, 0, -2, -4, -2];

// Iron halo-yoke behind the shoulders, with hanging bone charms and shoulder braziers.
function yoke(b, cx, cy, hot, i) {
  const r = 17;
  for (let k = -10; k <= 10; k++) {
    const a = (k / 10) * 1.38;
    const ux = cx + Math.round(Math.sin(a) * r);
    const uy = cy - 6 - Math.round(Math.cos(a) * 15);
    b.oval(ux, uy, 2, 2, ink).set(ux, uy, iron).set(ux, uy - 1, k % 2 ? steel : patina);
    if (Math.abs(k) % 4 === 2) {
      const sx = cx + Math.round(Math.sin(a) * (r + 5));
      const sy = cy - 6 - Math.round(Math.cos(a) * 20);
      b.line(ux, uy, sx, sy, ink, 3).line(ux, uy, sx, sy, brass).set(sx, sy, hot ? P.m : gilt);
    }
  }
  for (const d of [-1, 1]) {
    const bx = cx + d * 15,
      by = cy - 4;
    // Brazier cup on each shoulder horn.
    b.poly([bx - 4, by, bx + 4, by, bx + 2, by + 5, bx - 2, by + 5], umber);
    b.line(bx - 4, by, bx + 4, by, brass).line(bx - 3, by - 1, bx + 2, by - 1, gold);
    if (hot) {
      const fl = 5 + ((i + (d > 0 ? 1 : 0)) % 3);
      b.line(bx, by - 1, bx + d * wave[i], by - fl, P.f, 3);
      b.line(bx, by - 1, bx, by - fl + 2, P.g).set(bx, by - fl + 3, P.m);
    } else {
      b.set(bx, by - 1, crimson).set(bx + d, by - 2, ash);
    }
    // Hanging reliquary charm below the yoke.
    const sway = wave[(i + (d > 0 ? 2 : 6)) % 8];
    for (let j = 1; j <= 4; j++) b.set(bx + d * 2 + Math.round((sway * j) / 4), by + 5 + j * 2, j % 2 ? brass : gold);
    const tx = bx + d * 2 + sway,
      ty = by + 15;
    b.oval(tx, ty, 2, 3, clay).oval(tx, ty - 1, 1, 2, bone).set(tx, ty - 2, ivory);
  }
}

// Heavy armored legs and tattered penitent cloak.
function lowerBody(b, cx, hipY, step, lean, i) {
  const f1 = cx - 6 + step,
    f2 = cx + 7 - step;
  const l1 = Math.max(0, -step),
    l2 = Math.max(0, step);
  // Far leg.
  b.line(cx + 3, hipY, f2 - 1, 72 - l2, ink, 7).line(f2 - 1, 72 - l2, f2 + 1, 82 - l2, ink, 6);
  b.line(cx + 3, hipY, f2 - 1, 72 - l2, iron, 4).line(f2 - 1, 72 - l2, f2 + 1, 82 - l2, iron, 3);
  b.rect(f2 - 2, 80 - l2, 8, 4, iron).line(f2, 80 - l2, f2 + 5, 80 - l2, steel);
  // Back cloak tail billowing behind.
  const tail = cx - 22 - lean + wave[i];
  b.poly([cx - 8, hipY - 12, cx + 6, hipY - 10, cx + 10, 75, cx - 2, 81, tail + 5, 79, tail, 83, cx - 15, 72], plum);
  b.poly([cx - 6, hipY - 8, cx + 4, hipY - 8, cx + 6, 72, cx - 5, 77, tail + 6, 76, cx - 12, 68], wine);
  b.line(cx - 12, 68, tail, 82, crimson, 2).line(tail + 5, 78, cx - 2, 80, brass);
  // Near leg.
  b.line(cx - 4, hipY, f1 + 1, 72 - l1, ink, 7).line(f1 + 1, 72 - l1, f1 + 2, 82 - l1, ink, 6);
  b.line(cx - 4, hipY, f1 + 1, 72 - l1, steel, 4).line(f1 + 1, 72 - l1, f1 + 2, 82 - l1, patina, 3);
  b.line(f1 + 1, 72 - l1, f1 + 2, 81 - l1, glint);
  b.oval(f1 + 1, 72 - l1, 3, 2, brass).set(f1 + 1, 71 - l1, gilt);
  b.rect(f1 - 2, 80 - l1, 9, 4, steel).line(f1, 80 - l1, f1 + 6, 80 - l1, glint);
  // Front stole / tabard with tarnished gold embroidery.
  const hem = cx + 2 + Math.round(lean / 2) + Math.round(wave[i] / 2);
  b.poly([cx - 5, hipY - 4, cx + 6, hipY - 4, hem + 5, 77, hem, 82, hem - 5, 77], wine);
  b.poly([cx - 3, hipY - 2, cx + 4, hipY - 2, hem + 3, 74, hem, 79, hem - 3, 74], crimson);
  b.line(hem, hipY, hem, 79, brass, 2).line(hem, hipY + 2, hem, 77, gold);
  b.line(hem - 4, 76, hem, 81, gilt).line(hem + 4, 76, hem, 81, gold);
}

// Cracked patinated iron cuirass with exposed bronze ribs and ember core.
function torso(b, cx, cy, lean, hot, tired) {
  b.poly(
    [
      cx - 13, cy - 11, cx + 13, cy - 10, cx + 11 + lean, cy + 5,
      cx + 7, cy + 16, cx - 8, cy + 16, cx - 12, cy + 4,
    ],
    iron
  );
  b.poly([cx - 11, cy - 9, cx + 10, cy - 8, cx + 9, cy + 4, cx + 5, cy + 13, cx - 6, cy + 13, cx - 9, cy + 3], steel);
  b.line(cx - 10, cy - 8, cx - 8, cy + 10, patina, 2).line(cx - 9, cy - 7, cx - 8, cy + 4, glint);
  // Pauldrons.
  for (const d of [-1, 1]) {
    const px = cx + d * 12,
      py = cy - 7;
    b.oval(px, py, 6, 5, ink).oval(px, py, 5, 4, steel).oval(px - d, py - 1, 3, 2, patina);
    b.line(px - 3, py - 3, px + 3, py - 3, brass).set(px - d, py - 3, gilt);
    b.line(px + d * 4, py - 2, px + d * 7, py - 6, brass, 2).set(px + d * 7, py - 6, gilt);
  }
  // Exposed furnace-rib cavity in the sternum.
  b.oval(cx + 2, cy + 3, 6, 9, ink);
  b.oval(cx + 2, cy + 3, 4, 7, hot ? P.f : tired ? ash : wine);
  if (hot) {
    b.oval(cx + 2, cy + 3, 3, 5, P.g).rect(cx + 2, cy, 1, 6, P.m);
  } else if (!tired) {
    b.oval(cx + 2, cy + 3, 2, 4, crimson).set(cx + 2, cy + 2, rose);
  }
  for (let j = 0; j < 4; j++) {
    const ry = cy - 3 + j * 4;
    b.line(cx - 5, ry, cx, ry + 1, clay, 2).line(cx - 5, ry, cx, ry + 1, bone);
    b.line(cx + 9, ry, cx + 4, ry + 1, clay, 2).line(cx + 9, ry, cx + 4, ry + 1, bone);
  }
  // Waist chain belt.
  b.rect(cx - 10, cy + 13, 20, 4, umber).line(cx - 9, cy + 14, cx + 9, cy + 14, brass);
  for (let j = -8; j <= 8; j += 4) b.set(cx + j, cy + 14, gilt);
}

// Barred brass-and-iron cage-helm housing a bleached skull.
function cageHelm(b, hx, hy, hot, tired) {
  // Mantle collar.
  b.oval(hx, hy + 9, 10, 4, plum).line(hx - 8, hy + 8, hx + 8, hy + 8, crimson);
  // Pointed iron cage dome.
  b.poly([hx - 9, hy + 6, hx - 10, hy - 4, hx - 5, hy - 14, hx, hy - 20, hx + 5, hy - 14, hx + 10, hy - 4, hx + 9, hy + 6], ink);
  b.poly([hx - 7, hy + 5, hx - 8, hy - 4, hx - 4, hy - 12, hx, hy - 17, hx + 4, hy - 12, hx + 8, hy - 4, hx + 7, hy + 5], iron);
  // Skull inside the cage.
  b.oval(hx + 1, hy - 2, 5, 6, clay).oval(hx + 1, hy - 3, 4, 5, bone);
  b.line(hx - 1, hy - 7, hx + 3, hy - 6, ivory);
  // Deep eye sockets & glow.
  b.rect(hx - 2, hy - 3, 3, 2, ink).rect(hx + 2, hy - 3, 3, 2, ink);
  if (!tired) {
    b.set(hx - 1, hy - 2, hot ? P.f : patina).set(hx + 3, hy - 2, hot ? P.f : patina);
    if (hot) b.set(hx + 3, hy - 3, P.m);
  }
  // Teeth slit.
  b.line(hx - 1, hy + 2, hx + 4, hy + 2, ink, 2);
  for (let j = -1; j <= 3; j += 2) b.set(hx + j, hy + 2, ivory);
  // Vertical brass cage bars over the skull.
  for (const dx of [-6, -2, 2, 6]) {
    b.line(hx + dx, hy - 11 + Math.abs(dx), hx + dx, hy + 6, umber, 2);
    b.line(hx + dx, hy - 10 + Math.abs(dx), hx + dx, hy + 5, brass);
  }
  b.line(hx - 8, hy - 5, hx + 8, hy - 5, gold).line(hx - 8, hy + 5, hx + 8, hy + 5, brass);
  // Crown cross-finial.
  b.line(hx, hy - 25, hx, hy - 13, gold, 2).line(hx - 3, hy - 21, hx + 3, hy - 21, gilt);
  b.set(hx, hy - 25, P.m);
}

// Jointed gauntleted arm.
function arm(b, sx, sy, ex, ey, hx, hy, far) {
  const c1 = far ? iron : steel,
    c2 = far ? umber : brass;
  b.line(sx, sy, ex, ey, ink, 6).line(ex, ey, hx, hy, ink, 5);
  b.line(sx, sy, ex, ey, c1, 4).line(ex, ey, hx, hy, far ? plum : wine, 3);
  if (!far) b.line(sx, sy - 1, ex, ey - 1, patina);
  b.oval(ex, ey, 3, 3, ink).oval(ex, ey, 2, 2, c2).set(ex, ey - 1, far ? brass : gilt);
  b.oval(hx, hy, 3, 3, ink).oval(hx, hy, 2, 2, far ? clay : bone).set(hx, hy - 1, ivory);
}

// Massive octagonal gothic thurible (censer) + articulated link chain.
function censer(b, hx, hy, cx, cy, hot, tired, swingTrail, i) {
  // Sleek tapered crescent slash trail during swing.
  if (swingTrail) {
    let px = 0, py = 0;
    for (let k = 0; k <= 16; k++) {
      const a = -2.0 + (k / 16) * 2.35;
      const rx = 56 + Math.round(Math.cos(a) * 35);
      const ry = 44 + Math.round(Math.sin(a) * 31);
      if (k > 0) {
        const w = k > 11 ? 4 : k > 6 ? 3 : 2;
        b.line(px, py, rx, ry, k > 9 ? P.f : k > 4 ? crimson : wine, w);
        if (k > 8) b.line(px, py, rx, ry, k > 13 ? P.m : P.g, k > 12 ? 2 : 1);
      }
      px = rx; py = ry;
    }
  }
  // Articulated chain from hand to censer top ring.
  const topY = cy - 11;
  const steps = Math.max(4, Math.round(Math.hypot(cx - hx, topY - hy) / 3.5));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const sag = tired ? Math.sin(t * Math.PI) * 5 : 0;
    const lx = Math.round(hx + (cx - hx) * t);
    const ly = Math.round(hy + (topY - hy) * t + sag);
    b.oval(lx, ly, 2, 2, ink);
    b.set(lx, ly, s % 2 ? brass : gold);
    if (s % 2 === 0) b.set(lx - 1, ly - 1, gilt);
  }
  // Spire cap & ring.
  b.oval(cx, cy - 12, 3, 3, umber).set(cx, cy - 12, ink).set(cx - 1, cy - 13, gilt);
  b.poly([cx, cy - 11, cx - 7, cy - 4, cx + 7, cy - 4], umber);
  b.poly([cx, cy - 10, cx - 5, cy - 4, cx + 4, cy - 4], brass);
  b.line(cx, cy - 10, cx - 4, cy - 4, gilt);
  // Main octagonal ember bowl.
  b.poly(
    [cx - 9, cy - 4, cx + 9, cy - 4, cx + 11, cy + 2, cx + 7, cy + 9, cx, cy + 12, cx - 7, cy + 9, cx - 11, cy + 2],
    ink
  );
  b.poly(
    [cx - 8, cy - 3, cx + 8, cy - 3, cx + 9, cy + 2, cx + 6, cy + 8, cx, cy + 10, cx - 6, cy + 8, cx - 9, cy + 2],
    iron
  );
  // Glowing vertical incense vents.
  for (const dx of [-5, 0, 5]) {
    const h = dx === 0 ? 7 : 5;
    b.rect(cx + dx - 1, cy - 2, 3, h, ink);
    b.rect(cx + dx, cy - 1, 1, h - 1, hot ? P.f : tired ? ash : crimson);
    if (hot) b.set(cx + dx, cy, dx === 0 ? P.m : P.g);
  }
  // Ornate brass equatorial band, rivets, and bottom spike.
  b.rect(cx - 10, cy - 4, 20, 2, brass).line(cx - 9, cy - 4, cx + 7, cy - 4, gold);
  b.rect(cx - 8, cy + 5, 16, 2, umber).line(cx - 7, cy + 5, cx + 6, cy + 5, brass);
  b.line(cx, cy + 10, cx, cy + 15, brass, 2).set(cx, cy + 15, gilt);
  // Leaking embers / smoke wisps.
  if (hot) {
    for (let j = 0; j < 3; j++) {
      const ex = cx - 6 + j * 6 + wave[(i + j * 2) % 8];
      const ey = cy - 8 - ((i + j * 3) % 6);
      b.set(ex, ey, j === 1 ? P.m : P.f);
    }
  } else if (tired) {
    const sx = cx + wave[i];
    b.set(sx, cy - 14, ash).set(sx - 1, cy - 17, steel);
  }
}

function censerFrame(state, i) {
  const wind = state === 'windup',
    swing = state === 'swing',
    tired = state === 'recover',
    stalk = state === 'stalk';
  const hot = wind || swing;
  const wv = wave[i];
  const step = stalk ? strideWave[i] : 0;
  const lean = swing ? 8 : wind ? -6 : tired ? 9 : stalk ? 3 : 0;
  const cx = X + (swing ? 4 : wind ? -3 : tired ? 2 : 0);
  const bodyY = (tired ? 55 : swing ? 48 : wind ? 46 : 47) + Math.round(wv / 2);
  const hipY = bodyY + 14;
  const headX = cx + (tired ? 8 : swing ? 5 : wind ? 1 : 1);
  const headY = (tired ? 43 : swing ? 30 : wind ? 27 : 29) + Math.round(wv / 2);

  // Hand & censer positions per state for unmistakable silhouettes.
  let fhx, fhy, bhx, bhy, cenX, cenY;
  if (wind) {
    // Hoisted high behind the back shoulder so both cage-helm and flaming censer read cleanly!
    const lift = Math.min(3, Math.floor(i / 2));
    fhx = cx - 10; fhy = bodyY - 18 - lift;
    bhx = cx - 4; bhy = bodyY - 16 - lift;
    cenX = cx - 26 + wv; cenY = 23 - lift;
  } else if (swing) {
    // Crushing forward sweep!
    const arc = [0, 1, 2, 3, 4, 4, 3, 3][i];
    fhx = cx + 18 + arc; fhy = bodyY - 2 + arc * 2;
    bhx = cx + 21 + arc; bhy = bodyY + 1 + arc * 2;
    cenX = Math.min(91, cx + 28 + arc * 4);
    cenY = 44 + arc * 4;
  } else if (tired) {
    // Slumped low, heavy censer resting on the stone floor.
    fhx = cx + 13; fhy = bodyY + 11 + Math.round(wv / 2);
    bhx = cx + 17; bhy = bodyY + 13 + Math.round(wv / 2);
    cenX = cx + 29; cenY = 70;
  } else if (stalk) {
    fhx = cx + 12 + Math.round(step / 2); fhy = bodyY + 4;
    bhx = cx + 16 + Math.round(step / 2); bhy = bodyY + 6;
    cenX = cx + 23 + step; cenY = 66 + Math.round(wv / 2);
  } else {
    // Watch: calm gentle pendulum sway.
    fhx = cx + 11; fhy = bodyY + 5;
    bhx = cx + 15; bhy = bodyY + 7;
    cenX = cx + 20 + wv * 2; cenY = 67 + Math.abs(wv);
  }

  return paintPad(W, H, PAD, (b) => {
    yoke(b, cx - 2, bodyY - 6, hot, i);
    // Far arm holding the chain behind the body.
    arm(b, cx + 10, bodyY - 5, Math.round((cx + 10 + bhx) / 2) + 3, Math.round((bodyY - 5 + bhy) / 2) + 3, bhx, bhy, true);
    lowerBody(b, cx, hipY, step, lean, i);
    torso(b, cx, bodyY, lean, hot, tired);
    cageHelm(b, headX, headY, hot, tired);
    // Near arm gripping the chain.
    arm(b, cx - 10, bodyY - 5, Math.round((cx - 10 + fhx) / 2) - 4, Math.round((bodyY - 5 + fhy) / 2) + 5, fhx, fhy, false);
    censer(b, fhx, fhy, cenX, cenY, hot, tired, swing && i >= 1 && i <= 5, i);
  })
    .outline(ink)
    .canvas();
}

const cache = new Map();
export function censerSprite(state, i) {
  const key = state + i;
  if (!cache.has(key)) cache.set(key, censerFrame(state, i));
  return cache.get(key);
}

// The wind-up hoists the censer over EXTRA.censer.windup and the swing sweeps over its swing time,
// both from their first frame (pose-clock.js); stalking and swaying loop on animT.
export const CENSER_ANIM = anim('censer', { fps: { watch: 6, _: 11 }, once: { windup: 'windup', swing: 'swing' } });
export function censerPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'recover' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, CENSER_ANIM) };
}
FOES.wk_censer = (g, e) => {
  const { state, frame: i } = censerPose(e);
  const cx = Math.round(e.x + e.w / 2),
    bottom = Math.round(e.y + e.h);
  put(g, censerSprite(state, i), cx, bottom, e.dir < 0);
  if (e.hurtT > 0) {
    for (const d of [-1, 1]) cord(g, P.m, cx + d * 10, bottom - 28, cx + d * 4, bottom - 24, 2);
  }
  return true;
};

FOES.wk_censer.anim = CENSER_ANIM;
// Keep the sweep-arc & twin-orb telegraph visible even over a custom editor reskin.
FOES.wk_censer.warning = (g, e) => {
  if (e.state !== 'windup' || e.stunT > 0 || e.grabbed) return;
  const d = e.dir,
    cx = Math.round(e.x + e.w / 2),
    bottom = Math.round(e.y + e.h);
  const k = ENV_OPTS.reduceMotion ? 0.5 : stateProgress(e, CENSER_ANIM);
  // Sweeping danger-arc outline in front of the Warden.
  for (let j = 0; j < 5; j++) {
    const a = -1.15 + j * 0.42;
    const r = 34 - Math.round(k * 4);
    const px = cx + d * Math.round(Math.cos(a) * r);
    const py = bottom - 22 + Math.round(Math.sin(a) * 20);
    box(g, ink, px - 2, py - 2, 5, 5);
    box(g, j === 2 ? P.m : P.f, px - 1, py - 1, 3, 3);
  }
  // Twin ember-orb direction chevrons (low forward + high arc).
  const shift = ENV_OPTS.reduceMotion ? 0 : Math.round(k * 10);
  for (const [dy, slope] of [[-14, 0], [-30, -0.35]]) {
    const ax = cx + d * (24 + shift),
      ay = bottom + dy + Math.round(shift * slope);
    for (const s of [-1, 1]) {
      cord(g, ink, ax - 1, ay - 1, ax - d * 4 - 1, ay + s * 4 - 1, 3);
      cord(g, P.f, ax, ay, ax - d * 4, ay + s * 4, 2);
    }
    box(g, gold, ax, ay);
  }
};

// The iron armor collapses in vertical strips while golden embers rise.
FOES.wk_censer.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.48) return true;
  const k = deadT / 0.48,
    img = censerSprite('recover', 0);
  const cx = Math.round(e.x + e.w / 2),
    bottom = Math.round(e.y + e.h);
  g.save();
  g.globalAlpha *= 1 - k * k;
  const drop = ENV_OPTS.reduceMotion ? 0 : Math.round(28 * k * k);
  g.beginPath();
  g.rect(cx - X, bottom - DH, W, DH);
  g.clip();
  put(g, img, cx, bottom + drop, e.dir < 0);
  for (let j = 0; j < 10; j++) {
    const sx = cx - 18 + j * 4;
    const sy = bottom - 24 - Math.round((ENV_OPTS.reduceMotion ? 0 : k * 28) + (j % 3) * 6);
    box(g, j % 2 ? P.f : gilt, sx, sy, 2, 2);
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_censer', { group: 'foe', file: import.meta.url, hook: 'wk_censer', ...spriteSheet(censerSprite, { watch: 8, stalk: 8, windup: 8, swing: 8, recover: 8 }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_censer', (e) => censerPose(e));
