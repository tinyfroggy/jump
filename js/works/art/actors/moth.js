// The Ink Nautilus (District C — The Registry). An original abyssal cephalopod-reliquary with a
// chambered verdigris-and-bone spiral shell, pulsing brass ink-siphon, cyclopean astrolabe eye,
// and six sinuous tentacles tipped with gilded calligraphy nibs.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, FRAMES, onInit, sheet, spriteSheet } from '../actors.js';
import { paint, paintPad, put, box, cord, P, ink, fire, ice } from '../astra/cast.js';
import { drawSprite } from '../../../core/art.js';
import { ENV_OPTS } from '../../../env/env.js';
import { anim, poseFrame, stateProgress } from './pose-clock.js';

// District C Registry palette: abyssal ink, verdigris slate/jade, crimson-plum flesh, calcified bone, gilded brass.
const abyss = '#152233',
  slate = '#214554',
  teal = '#366f73',
  jade = '#5ca38e',
  mist = '#b5e3c6';
const plum = '#2b152a',
  wine = '#541c36',
  wax = '#9e2b45',
  rose = '#df5c57';
const umber = '#6b442c',
  brass = '#9c6838',
  gold = '#e3a649',
  gilt = '#ffe694';
const clay = '#9e6b54',
  bone = '#e3ba8c',
  ivory = '#fff0c4';

const W = 108,
  H = 92,
  X = 54,
  Y = 44, PAD = { top: 4 }, ANCHOR_Y = Y + PAD.top;
const wave = [0, 1, 2, 1, 0, -1, -2, -1];

// Pulsing brass propulsion siphon at the rear of the shell + drifting phosphor-jade ink-mist rings.
function brassSiphon(b, sx, sy, hot, spent, i) {
  // Flared copper exhaust nozzle protruding from the back-bottom of the spiral shell.
  b.poly([sx - 3, sy - 4, sx - 13, sy - 8, sx - 15, sy - 2, sx - 12, sy + 5, sx - 2, sy + 4], umber);
  b.poly([sx - 4, sy - 3, sx - 12, sy - 6, sx - 13, sy - 1, sx - 11, sy + 3, sx - 3, sy + 2], brass);
  b.line(sx - 4, sy - 3, sx - 12, sy - 6, gold).set(sx - 12, sy - 6, gilt);
  b.oval(sx - 13, sy - 1, 2, 4, ink).oval(sx - 13, sy - 1, 1, 3, hot ? P.f : spent ? slate : jade);
  if (hot) b.set(sx - 13, sy - 1, P.m);

  // Two animated buoyant ink-vapor rings pulsing out of the siphon (proves how it floats & darts!).
  if (!spent) {
    for (let k = 0; k < 2; k++) {
      const p = ((i + k * 4) % 8) / 8;
      const rx = Math.round(sx - 17 - p * 16);
      const ry = Math.round(sy - 1 - p * 5 + Math.sin(p * 6 + k) * 2);
      const rad = Math.round(2 + p * 4);
      const col = p < 0.45 ? (hot ? P.f : mist) : p < 0.75 ? jade : slate;
      b.oval(rx, ry, rad, rad + 1, ink);
      b.oval(rx, ry, Math.max(1, rad - 1), rad, col);
      b.oval(rx, ry, Math.max(0, rad - 2), Math.max(0, rad - 1), ink);
    }
  }
}

// Logarithmic-spiral chambered bronze-and-bone Nautilus shell with 7 serrated dorsal ledger-fins.
function nautilusShell(b, cx, cy, hot, spent, i) {
  const scx = cx - 4,
    scy = cy - 12;

  // 1. 7 serrated bronze dorsal ledger-fins along the upper outer crest of the shell.
  for (let f = 0; f < 7; f++) {
    const a = -2.45 + f * 0.42;
    const baseR = 20 + (f % 2);
    const tipR = baseR + (hot ? 8 : spent ? 4 : 6) + (f % 2 === 0 ? 2 : 0);
    const bx0 = scx + Math.round(Math.cos(a - 0.14) * baseR);
    const by0 = scy + Math.round(Math.sin(a - 0.14) * baseR);
    const bx1 = scx + Math.round(Math.cos(a + 0.14) * baseR);
    const by1 = scy + Math.round(Math.sin(a + 0.14) * baseR);
    const tx = scx + Math.round(Math.cos(a) * tipR);
    const ty = scy + Math.round(Math.sin(a) * tipR);
    b.poly([bx0, by0, tx, ty, bx1, by1], umber);
    b.line(bx0, by0, tx, ty, hot ? P.f : brass).set(tx, ty, hot ? P.m : gilt);
  }

  // 2. Outer chambered shell silhouette (thick dark ink backing -> shaded verdigris & bone coils).
  b.oval(scx, scy, 22, 20, ink);
  b.oval(scx, scy, 21, 19, abyss);

  // 9 overlapping chamber segments marching around a real spiral from outer lip to inner whorl!
  const chambers = 11;
  for (let k = 0; k < chambers; k++) {
    const t0 = k / chambers;
    const t1 = (k + 1) / chambers;
    const a0 = -0.35 - t0 * Math.PI * 1.95;
    const a1 = -0.35 - t1 * Math.PI * 1.95;
    const rOut0 = 21 * (1 - t0 * 0.48);
    const rOut1 = 21 * (1 - t1 * 0.48);
    const rIn0 = rOut0 * 0.42;
    const rIn1 = rOut1 * 0.42;
    const x0 = scx + Math.round(Math.cos(a0) * rOut0), y0 = scy + Math.round(Math.sin(a0) * rOut0);
    const x1 = scx + Math.round(Math.cos(a1) * rOut1), y1 = scy + Math.round(Math.sin(a1) * rOut1);
    const xi1 = scx + Math.round(Math.cos(a1) * rIn1), yi1 = scy + Math.round(Math.sin(a1) * rIn1);
    const xi0 = scx + Math.round(Math.cos(a0) * rIn0), yi0 = scy + Math.round(Math.sin(a0) * rIn0);

    // Alternating patinated verdigris & calcified parchment-bone chambers for rich anatomical banding!
    const isBone = k % 3 === 1;
    const baseCol = isBone ? clay : k % 2 === 0 ? slate : teal;
    const hiCol = isBone ? bone : jade;
    const rimCol = isBone ? ivory : mist;
    b.poly([x0, y0, x1, y1, xi1, yi1, xi0, yi0], baseCol);
    // Curved highlight band near the outer ridge of each chamber.
    const mx = Math.round((x0 + x1) / 2), my = Math.round((y0 + y1) / 2);
    const midInX = Math.round((xi0 + xi1) / 2), midInY = Math.round((yi0 + yi1) / 2);
    b.line(Math.round((x0 + xi0) / 2), Math.round((y0 + yi0) / 2), mx, my, hiCol, 2);
    b.line(x0, y0, x1, y1, rimCol);
    // Dark ink + gilded brass suture rib dividing each chamber + tiny rivet dot.
    b.line(x1, y1, xi1, yi1, ink, 2);
    b.line(x1, y1, midInX, midInY, k % 2 === 0 ? brass : umber);
    b.set(Math.round((x1 + xi1) / 2), Math.round((y1 + yi1) / 2), hot ? P.f : gold);
  }

  // 3. Central spiral umbilicus: recessed brass astrolabe boss oozing phosphor-jade spectral ink.
  b.oval(scx - 1, scy + 1, 7, 7, ink);
  b.oval(scx - 1, scy + 1, 6, 6, umber);
  b.oval(scx - 1, scy + 1, 5, 5, brass);
  b.oval(scx - 1, scy + 1, 3, 3, ink);
  b.oval(scx - 1, scy + 1, 2, 2, hot ? P.f : spent ? slate : jade);
  b.set(scx - 1, scy + 1, hot ? P.m : spent ? teal : mist);
  // 4 cardinal brass spokes across the umbilicus.
  for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) {
    b.set(scx - 1 + dx, scy + 1 + dy, gilt);
  }

  // 4. Ornate gilded bronze aperture brow-hood overhanging the cyclopean eye.
  b.poly([cx + 4, cy - 22, cx + 19, cy - 16, cx + 22, cy - 7, cx + 14, cy - 9, cx + 6, cy - 15], umber);
  b.line(cx + 5, cy - 21, cx + 19, cy - 15, brass, 2).line(cx + 19, cy - 15, cx + 21, cy - 8, gold);
  b.line(cx + 6, cy - 21, cx + 18, cy - 16, gilt);
  // Subtle dripping spectral ink from the brow-hood when charging.
  if (hot) {
    const drop = (i * 2) % 6;
    b.set(cx + 19, cy - 7 + drop, P.f).set(cx + 20, cy - 6 + ((drop + 3) % 6), mist);
  }
}

// Deep shadowed shell mouth, cyclopean brass-shuttered Abyssal Eye, and curved ivory nib-beak.
function abyssalHead(b, cx, cy, hot, spent, i) {
  const hx = cx + 11,
    hy = cy - 2;
  // Shadowed fleshy mantle cavity emerging from the front of the shell.
  b.oval(hx - 2, hy + 2, 12, 13, ink);
  b.oval(hx - 2, hy + 2, 10, 11, plum);
  b.oval(hx - 1, hy + 1, 8, 9, wine);
  // Ribbed bone cheek-plates framing the eye socket.
  for (let j = 0; j < 3; j++) {
    const ry = hy - 6 + j * 4;
    b.line(hx - 9, ry, hx - 5, ry + 1, clay, 2).line(hx - 9, ry, hx - 5, ry, bone).set(hx - 9, ry, ivory);
  }

  // Massive Cyclopean Brass-Shuttered Abyssal Eye!
  const ex = hx + 2,
    ey = hy - 2;
  b.oval(ex, ey, 7, 8, ink);
  b.oval(ex, ey, 6, 7, umber);
  b.oval(ex, ey, 5, 6, brass);
  b.oval(ex, ey, 4, 5, ink);
  if (spent) {
    // Half-shut exhausted brass eyelids.
    b.oval(ex, ey, 3, 2, slate).line(ex - 3, ey, ex + 3, ey, teal);
    b.rect(ex - 4, ey - 5, 9, 4, umber).line(ex - 3, ey - 2, ex + 3, ey - 2, gold);
  } else {
    // Living abyssal iris (glowing jade/mist normally, blazing crimson-fire + gold when hot!).
    b.oval(ex, ey, 4, 4, hot ? P.f : jade);
    b.oval(ex, ey, 3, 3, hot ? gold : mist);
    // Razor vertical ink-slit pupil + crisp specular highlight.
    b.rect(ex, ey - 3, 1, 7, ink);
    b.set(ex - 2, ey - 2, '#ffffff').set(ex + 1, ey - 1, hot ? P.m : '#ffffff');
    if (hot && i % 2 === 0) b.set(ex, ey, P.m);
  }
  // Curved brass eyelid rivets.
  b.set(ex - 5, ey - 2, gilt).set(ex + 5, ey - 2, gilt).set(ex, ey - 6, gilt).set(ex, ey + 6, gold);

  // Curved ivory-and-brass Archivist's Nib-Beak beneath the eye (opens wide when hot!).
  const gap = hot ? 3 : 0;
  b.poly([hx + 1, hy + 6, hx + 11, hy + 8 - gap, hx + 7, hy + 12 - gap, hx, hy + 10], bone);
  b.line(hx + 2, hy + 6, hx + 11, hy + 8 - gap, ivory);
  b.poly([hx, hy + 11, hx + 9, hy + 13 + gap, hx + 5, hy + 16 + gap, hx - 2, hy + 13], clay);
  b.line(hx + 1, hy + 11, hx + 9, hy + 13 + gap, bone);
  if (hot) b.oval(hx + 4, hy + 10, 2, 2, P.f).set(hx + 5, hy + 10, P.m);
}

// Six sinuous, tapered sinusoidal tentacles with bone suction-studs and gilded calligraphy-nib tips!
function inkTentacle(b, rootX, rootY, idx, state, hot, spent, i) {
  const segs = 13;
  const phase = (i / 8) * Math.PI * 2 + idx * 1.15;
  const side = idx < 3 ? -1 : 1;
  const rank = idx % 3; // 0 = outer, 1 = mid, 2 = inner

  // Distinct tentacle choreography per state:
  //   watch/flutter: graceful undulating chandelier / swimming trail
  //   seal: outer 4 tentacles flare dramatically outward & upward aiming their nib-tips!
  //   burst: whip forward violently as the 4 Seal-Daggers fire!
  //   spent: hang limp straight down!
  let baseAng, len, amp;
  if (spent) {
    baseAng = Math.PI / 2 + side * (0.08 + rank * 0.08);
    len = 26 + rank * 3;
    amp = 1.2;
  } else if (state === 'seal' && rank < 2) {
    baseAng = side < 0 ? Math.PI * 0.78 + rank * 0.22 : Math.PI * 0.22 - rank * 0.22;
    len = 30 + (1 - rank) * 5;
    amp = 2.6;
  } else if (state === 'burst' && rank < 2) {
    baseAng = side < 0 ? Math.PI * 0.62 + rank * 0.16 : Math.PI * 0.38 - rank * 0.16;
    len = 33 + (1 - rank) * 4;
    amp = 3.2;
  } else {
    baseAng = Math.PI / 2 + side * (0.14 + (2 - rank) * 0.24) + (state === 'flutter' ? 0.18 : 0);
    len = 26 + (2 - rank) * 4;
    amp = state === 'flutter' ? 3.8 : 2.6;
  }

  const ux = Math.cos(baseAng),
    uy = Math.sin(baseAng);
  const px = -uy,
    py = ux;

  let ox = rootX,
    oy = rootY;
  for (let s = 1; s <= segs; s++) {
    const f = s / segs;
    const sway = Math.sin(f * 4.2 - phase) * amp * f * (1.2 - f * 0.3);
    const nx = Math.round(rootX + ux * len * f + px * sway);
    const ny = Math.round(rootY + uy * len * f + py * sway);

    // Taper smoothly: 4px ink -> 3px -> 2px -> 1px razor nib tip!
    const inkW = s < 4 ? 4 : s < 9 ? 3 : 2;
    const bodyW = s < 5 ? 3 : s < 10 ? 2 : 1;
    b.line(ox, oy, nx, ny, ink, inkW);
    b.line(ox, oy, nx, ny, s < 6 ? wine : s < 10 ? teal : jade, bodyW);
    // Specular rim along dorsal edge & bone suction-studs along the inner curve.
    b.line(ox, oy - 1, nx, ny - 1, s < 6 ? wax : mist);
    if (s >= 3 && s <= 10 && s % 2 === 1) {
      b.set(nx + Math.round(px), ny + Math.round(py), s % 4 === 1 ? bone : gold);
    }
    ox = nx;
    oy = ny;
  }
  // Ornate Gilded Calligraphy-Nib Tip at the end of every tentacle!
  const tipX = Math.round(ox + ux * 4),
    tipY = Math.round(oy + uy * 4);
  b.rect(ox - 1, oy - 1, 3, 3, umber).set(ox, oy, gold);
  b.line(ox, oy, tipX, tipY, hot && rank < 2 ? P.f : ivory, 2);
  b.set(tipX, tipY, hot && rank < 2 ? P.m : '#ffffff');
}

function nautilusFrame(state, i) {
  const seal = state === 'seal',
    burst = state === 'burst',
    spent = state === 'spent',
    flutter = state === 'flutter';
  const hot = seal || burst;
  const bob = wave[i];
  const cy = Y + (spent ? 4 : Math.round(bob * (flutter ? 1.5 : 0.8)));

  return paintPad(W, H, PAD, (b) => {
    // 1. Rear brass siphon + buoyant ink-vapor rings behind the shell.
    brassSiphon(b, X - 16, cy - 2, hot, spent, i);
    // 2. Back 3 tentacles emerging from under the shell.
    for (const idx of [0, 2, 4]) {
      inkTentacle(b, X + (idx - 2) * 5 + 2, cy + 10, idx, state, hot, spent, i);
    }
    // 3. Giant logarithmic-spiral chambered Nautilus shell + dorsal bronze fins.
    nautilusShell(b, X, cy, hot, spent, i);
    // 4. Front 3 tentacles curling forward from the shell mouth.
    for (const idx of [1, 3, 5]) {
      inkTentacle(b, X + (idx - 3) * 5 + 6, cy + 11, idx, state, hot, spent, i);
    }
    // 5. Cyclopean brass-shuttered Abyssal Eye + curved ivory nib-beak.
    abyssalHead(b, X, cy, hot, spent, i);
  })
    .outline(ink)
    .canvas();
}

const cache = new Map();
export function mothSprite(state, i) {
  const key = state + i;
  if (!cache.has(key)) cache.set(key, nautilusFrame(state, i));
  return cache.get(key);
}

// Custom 20x16 Swirling Abyssal Ink-Globule projectile (4 frames, rotated along parabolic velocity).
function globFrame(i, returned) {
  const sw = [0, 1, 0, -1][i % 4];
  const rot = (i * Math.PI) / 2;
  return paint(20, 16, (b) => {
    const outer = returned ? '#264f66' : abyss;
    const mid = returned ? '#62d4e0' : teal;
    const hi = returned ? ice : jade;
    const core = returned ? '#ffffff' : i % 2 === 0 ? P.f : gold;
    const glint = returned ? '#ffffff' : P.m;
    // Trailing dripping ink droplets behind the teardrop (left side).
    b.oval(3, 8 + sw, 2, 1, outer).set(3, 8 + sw, hi);
    b.oval(7, 7 - sw, 2, 2, outer).set(7, 7 - sw, mid);
    b.set(5, 10 + sw, returned ? ice : mist);
    // Pressurized teardrop ink-globule body centered at (13, 8).
    b.oval(13, 8, 5, 5, outer);
    b.oval(13, 8, 4, 4, mid);
    b.oval(14, 7, 3, 3, hi);
    // Swirling luminous vortex core inside the globule!
    const sx = 13 + Math.round(Math.cos(rot) * 1.5);
    const sy = 8 + Math.round(Math.sin(rot) * 1.5);
    b.oval(13, 8, 2, 2, core);
    b.set(sx, sy, glint);
    b.set(15, 6, '#ffffff');
  })
    .outline(ink)
    .canvas();
}

let globImgs = null;
function getGlobFrames() {
  if (!globImgs) {
    globImgs = {
      enemy: [0, 1, 2, 3].map((i) => globFrame(i, false)),
      returned: [0, 1, 2, 3].map((i) => globFrame(i, true)),
    };
  }
  return globImgs;
}
onInit(() => {
  const f = getGlobFrames();
  FRAMES.wk_nautilus_glob = f.enemy;
  FRAMES.wk_nautilus_glob_returned = f.returned;
});

// The seal and the burst play once over EXTRA.moth.seal / .burst from their first frame.
export const MOTH_ANIM = anim('moth', { fps: { watch: 7, _: 13 }, once: { seal: 'seal', burst: 'burst' } });
export function mothPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'spent' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, MOTH_ANIM) };
}
FOES.wk_moth = (g, e) => {
  const { state, frame: i } = mothPose(e);
  const x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h / 2);
  put(g, mothSprite(state, i), x, y, (e.dir || 1) < 0, X, ANCHOR_Y);
  if (e.hurtT > 0) {
    for (const d of [-1, 1]) cord(g, P.m, x + d * 9, y - 8, x + d * 3, y - 4, 2);
  }
  return true;
};

// Swirling 4-arm Logarithmic Ink-Vortex pulling spectral ink into the Nautilus's nib-beak.
function drawInkVortex(g, mx, my, r, rot, hot, alpha) {
  g.save();
  g.globalAlpha *= alpha;
  for (let arm = 0; arm < 4; arm++) {
    const a0 = rot + (arm * Math.PI) / 2;
    let px = mx, py = my;
    for (let s = 1; s <= 4; s++) {
      const f = s / 4;
      const a = a0 + f * 1.45;
      const rad = r * f;
      const nx = mx + Math.round(Math.cos(a) * rad);
      const ny = my + Math.round(Math.sin(a) * rad);
      cord(g, ink + 'bb', px, py, nx, ny, 3);
      cord(g, s < 3 ? (hot ? P.m : mist) : hot ? P.f : jade, px, py, nx, ny, 1);
      px = nx; py = ny;
    }
    box(g, ink, px - 1, py - 1, 3, 3);
    box(g, hot ? P.f : gold, px, py, 1, 1);
  }
  box(g, ink, mx - 3, my - 3, 7, 7);
  box(g, hot ? P.f : jade, mx - 2, my - 2, 5, 5);
  box(g, P.m, mx - 1, my - 1, 3, 3);
  g.restore();
}

// Dotted ballistic gravity-parabola preview curve showing where the Ink-Torrent will rain.
function drawParabolicPreview(g, mx, my, vx, vy, grav, ease, shift, isCenter, hot) {
  const steps = 6;
  const maxT = 0.52 * ease;
  let px = mx, py = my;
  for (let s = 1; s <= steps; s++) {
    const t = ((s - 0.35 + shift) / steps) * maxT;
    if (t <= 0) continue;
    const x = Math.round(mx + vx * t);
    const y = Math.round(my + vy * t + 0.5 * grav * t * t);
    if (s > 1 && isCenter) {
      cord(g, ink + '88', px, py, x, y, 2);
      cord(g, hot ? fire + 'aa' : '#5ca38eaa', px, py, x, y, 1);
    }
    const sz = isCenter ? 3 : 2;
    box(g, ink, x - 1, y - 1, sz + 2, sz + 2);
    box(g, isCenter ? (hot ? P.m : P.f) : hot ? gold : mist, x, y, sz, sz);
    px = x; py = y;
  }
}

// Brand-new Ink Nautilus attack telegraph & pressurized ink-jet muzzle spray (persists even if reskinned).
FOES.wk_moth.anim = MOTH_ANIM;
FOES.wk_moth.warning = (g, e) => {
  if ((e.state !== 'seal' && e.state !== 'burst') || e.stunT > 0 || e.grabbed) return;
  const still = ENV_OPTS.reduceMotion;
  const cx = Math.round(e.x + e.w / 2),
    cy = Math.round(e.y + e.h / 2);
  const mx = cx + (e.dir || 1) * 14,
    my = cy + 6;
  const jets = e.jets || [];

  if (e.state === 'seal') {
    const k = still ? 0.65 : stateProgress(e, MOTH_ANIM);
    const u = still ? 1 : Math.min(1, e.t / 0.16);
    const ease = 1 - Math.pow(1 - u, 3);
    const hot = k > 0.72;
    const rVortex = Math.round(22 - 10 * k);
    const rot = still ? 0 : e.t * 6.5;

    // 1. Parabolic arc previews for outer bounds & center ballistic line (idx 0, 2, 4).
    const shift = still ? 0 : (e.t * 3.2) % 1;
    g.save();
    g.globalAlpha *= 0.25 + 0.75 * ease;
    for (const idx of [0, 4, 2]) {
      const j = jets[idx];
      if (!j) continue;
      drawParabolicPreview(g, mx, my, j.vx, j.vy, 210, ease, shift, idx === 2, hot);
    }
    g.restore();

    // 2. Swirling Logarithmic Ink-Vortex tightening into the nib-beak.
    drawInkVortex(g, mx, my, rVortex, rot, hot, 0.95 * ease);
  } else if (e.state === 'burst') {
    // Pressurized Ink-Jet muzzle spray cone & pulsing splash rings as each globule blasts out!
    const active = jets.find((j) => j.fired && e.t - j.firedAt < 0.12);
    if (active) {
      const dt = e.t - active.firedAt;
      const k = dt / 0.12;
      const a = Math.atan2(active.vy, active.vx);
      const r = Math.round(10 + k * 14);
      g.save();
      g.globalAlpha *= 1 - k * 0.8;
      for (const off of [-0.42, -0.18, 0, 0.18, 0.42]) {
        const ex = Math.round(mx + Math.cos(a + off) * r);
        const ey = Math.round(my + Math.sin(a + off) * r);
        cord(g, ink + 'cc', mx, my, ex, ey, 3);
        cord(g, off === 0 ? P.m : Math.abs(off) < 0.25 ? P.f : mist, mx, my, ex, ey, 1);
      }
      box(g, ink, mx - 3, my - 3, 7, 7);
      box(g, P.m, mx - 2, my - 2, 5, 5);
      g.restore();
    }
  }
};

// The spiral shell cracks open and sinks in two halves while glowing ink droplets drift upward.
FOES.wk_moth.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.5) return true;
  const k = deadT / 0.5,
    fall = ENV_OPTS.reduceMotion ? 0 : k;
  const x = Math.round(e.x + e.w / 2),
    y = Math.round(e.y + e.h / 2);
  const img = mothSprite('spent', 0), DH = img.height;
  g.save();
  g.globalAlpha *= 1 - k * k;
  for (const d of [-1, 1]) {
    const u = d < 0 ? 0 : X;
    g.drawImage(img, u, 0, X, DH, x - X + u + d * Math.round(16 * fall), y - ANCHOR_Y + Math.round(22 * fall * fall), X, DH);
  }
  for (let j = 0; j < 14; j++) {
    const a = (j * Math.PI) / 7,
      r = 10 + fall * 22;
    box(g, j % 2 ? mist : j % 3 === 0 ? wax : gilt, x + Math.cos(a) * r, y + Math.sin(a) * r - fall * 16, 2, 2);
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_moth', { group: 'foe', file: import.meta.url, hook: 'wk_moth', ...spriteSheet(mothSprite, { watch: 8, flutter: 8, seal: 8, burst: 8, spent: 8 }, { anchor: { x: X, y: ANCHOR_Y, base: 'center' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_moth', (e) => mothPose(e));
