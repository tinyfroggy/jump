// THE CRUCIBLE KNIGHT (wk_crucible; 22x36 body, feet-anchored, 10 HP).
// A towering furnace-forged Reliquary executioner in layered bronze-and-obsidian plate whose
// greatsword carries a molten slag core. Built with sculpt.js (chamfer distance-field 3D shading,
// Bayer-4 dithering, 2.5D banking, and crisp B3 ink outlines).
// Presentation only: never touches simulation state or Math.random.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { ENV_OPTS } from '../../../env/env.js';
import { FOES, sheet, spriteSheet } from '../actors.js';
import { ink, gold, milk, fire, ice, put, box } from '../astra/cast.js';
import { B3_RAMPS, mask, sculptLayer, bankSculpt, compositeSculpt } from '../astra/sculpt.js';
import { clampIndex, wrapIndex } from '../../../core/frames.js';
import { posTime } from './pose-clock.js';

const W = 120, H = 92;
const AX = 52, AY = 90; // feet-centre anchor (2px margin below for underside ink + floor sparks)

export const FRAME_COUNTS = {
  patrol: 6,
  guard: 4,
  bash: 4,
  cleaveWind: 4,
  cleave: 6,
  upperWind: 3,
  upper: 5,
  leapWind: 3,
  leap: 4,
  plunge: 4,
  waveSlashWind: 4,
  waveSlash: 5,
  slamWind: 5,
  slam: 5,
  recover: 6,
  dead: 6,
};

const cache = new Map();

// Helper: draw a thick tapered blade or limb segment into a Mask.
function taperedSeg(m, x0, y0, x1, y1, r0, r1) {
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  m.poly([
    x0 + nx * r0, y0 + ny * r0,
    x1 + nx * r1, y1 + ny * r1,
    x1 - nx * r1, y1 - ny * r1,
    x0 - nx * r0, y0 - ny * r0,
  ]);
}

// Helper: paint raw accent pixels (glowing visor, furnace grates, molten arcs, steam, sparks).
function accentLayer(fn) {
  const px = new Array(W * H).fill(null);
  const set = (x, y, c) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c;
  };
  const rect = (x, y, w, h, c) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c);
  };
  const line = (x0, y0, x1, y1, c, size = 1) => {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const half = Math.floor((size - 1) / 2);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      rect(x - half, y - half, size, size, c);
    }
  };
  fn({ set, rect, line });
  return { px, w: W, h: H };
}

// Pose parameters for every frame of every state (facing right, feet on y = AY).
function poseOf(state, i) {
  const p = {
    hipX: AX, hipY: AY - 16,
    lean: 1,       // torso forward lean in px
    crouch: 0,     // vertical compression
    headDx: 2, headDy: 0,
    // Feet [xOffsetFromAX, liftY]
    farFoot: [-6, 0], nearFoot: [5, 0],
    // Cloak billow [dx, lift]
    cloak: [-14, 0],
    cloakStream: false,
    // Shield [cx, cy, bankAngle, front]
    shield: [AX + 9, AY - 21, 0.25, false],
    // Sword: hand [x, y], angleDeg (0 = right, -90 = up, 90 = down, 180 = left), heat (0..2)
    hand: [AX - 4, AY - 20],
    swordAng: 38,
    swordLen: 33,
    heat: 0,
    visor: 'ember',   // 'ember' | 'hot' | 'ice'
    furnace: 'ember', // 'ember' | 'hot' | 'ice'
    arc: null,        // molten cleave crescent
    crater: 0,        // molten floor crater intensity (0..2)
    steam: 0,         // ice-blue cooling steam phase (1..6)
    bashRing: 0,      // gold shield-bash impact ring phase (1..3)
    bootFlare: 0,     // leapWind boot + grate flare phase (1..3)
    leapTrail: 0,     // airborne leap ember trail phase (1..4)
    plungeDive: false,// vertical plunge dive speedlines
    plungeSplash: 0,  // twin molten crater splash arcs (1..3)
    bladeCharge: 0,   // waveSlashWind glowing blade edge charge (1..4)
    waveArc: 0,       // waveSlash horizontal blazing crescent (1..4)
    upperCharge: 0,   // upperWind low molten coil (1..3)
    upperArc: 0,      // upper tall vertical rising flame crescent (1..4)
  };

  if (state === 'patrol') {
    const bob = [0, -1, 0, 0, -1, 0][i];
    const fF = [[-7, 0], [-3, 2], [2, 2], [6, 0], [2, 0], [-3, 0]][i];
    const nF = [[6, 0], [2, 0], [-3, 0], [-7, 0], [-3, 2], [2, 2]][i];
    p.hipY = AY - 16 + bob;
    p.farFoot = fF;
    p.nearFoot = nF;
    p.cloak = [-14 - [0, 2, 3, 2, 0, -1][i], [0, -1, -2, -1, 0, 1][i]];
    p.shield = [AX + 9 + [0, 1, 1, 0, -1, 0][i], AY - 21 + bob, 0.22, false];
    p.hand = [AX - 5 + [0, -1, -1, 0, 1, 1][i], AY - 19 + bob];
    p.swordAng = 34 + [0, 4, 6, 3, -2, -3][i];
    p.heat = 0.35;

  } else if (state === 'guard') {
    const brace = [0, 1, 1, 0][i];
    p.hipX = AX - 2;
    p.hipY = AY - 14 + brace;
    p.lean = 3;
    p.headDx = 1;
    p.headDy = 2 + brace;
    p.farFoot = [-9, 0];
    p.nearFoot = [6, 0];
    p.cloak = [-16 - brace, 1];
    p.shield = [AX + 12 + brace, AY - 20 + brace, -0.32, true];
    p.hand = [AX - 8, AY - 18 + brace];
    p.swordAng = 148;
    p.heat = 0.45;
    p.visor = 'hot';

  } else if (state === 'bash') {
    // Bronze Aegis shield thrust violently forward with glowing gold impact ring, sword tucked back
    const push = [0, 7, 9, 6][i];
    p.hipX = AX - 1 + push;
    p.hipY = AY - 14 + [1, 0, 0, 1][i];
    p.lean = [2, 8, 10, 7][i];
    p.headDx = 2 + Math.min(2, i);
    p.headDy = 2;
    p.farFoot = [-11, 0];
    p.nearFoot = [6 + Math.min(5, push), 0];
    p.cloak = [-19 - push, -3];
    p.shield = [AX + 13 + push, AY - 21, [-0.28, -0.1, -0.06, -0.18][i], true];
    p.hand = [AX - 10 + Math.round(push * 0.4), AY - 19];
    p.swordAng = 158;
    p.heat = 1.2;
    p.visor = 'hot';
    p.furnace = 'hot';
    if (i >= 1) p.bashRing = i; // 1..3

  } else if (state === 'cleaveWind') {
    const k = i / 3;
    p.hipX = AX - Math.round(3 * k);
    p.hipY = AY - 14 + Math.round(2 * k);
    p.lean = -4 - Math.round(3 * k);
    p.headDx = 1;
    p.headDy = 2;
    p.farFoot = [-10, 0];
    p.nearFoot = [7, 0];
    p.cloak = [-18 - Math.round(4 * k), -3];
    p.shield = [AX + 6 - Math.round(4 * k), AY - 21, 0.4, false];
    p.hand = [AX - 9 - Math.round(5 * k), AY - 22 - Math.round(2 * k)];
    p.swordAng = 152 + Math.round(20 * k);
    p.heat = 1 + k;
    p.visor = 'hot';
    p.furnace = 'hot';

  } else if (state === 'cleave') {
    const angs = [-145, -42, -8, 12, 24, 30];
    const leans = [-2, 4, 7, 8, 6, 4];
    const hxs = [-6, 4, 12, 14, 11, 7];
    const hys = [-24, -24, -21, -18, -17, -18];
    p.hipX = AX + [0, 3, 5, 6, 4, 2][i];
    p.hipY = AY - 15 + [1, 0, 0, 1, 1, 0][i];
    p.lean = leans[i];
    p.headDx = 3;
    p.headDy = 1;
    p.farFoot = [-11, 0];
    p.nearFoot = [8 + Math.min(3, i), 0];
    p.cloak = [-21 - Math.min(4, i), -4];
    p.shield = [AX - 2, AY - 22, 0.55, false];
    p.hand = [AX + hxs[i], AY + hys[i]];
    p.swordAng = angs[i];
    p.swordLen = i >= 1 && i <= 3 ? 36 : 33;
    p.heat = i <= 3 ? 2 : 1.2;
    p.visor = 'hot';
    p.furnace = 'hot';
    if (i >= 1 && i <= 4) p.arc = i;

  } else if (state === 'upperWind') {
    // Coiled low underhand grip ready to erupt into anti-air rising flame uppercut
    const k = i / 2;
    p.hipX = AX - 1 + Math.round(2 * k);
    p.hipY = AY - 12 + Math.round(2 * k);
    p.lean = 4 + Math.round(4 * k);
    p.headDx = 3;
    p.headDy = 3 + Math.round(k);
    p.farFoot = [-9, 0];
    p.nearFoot = [8, 0];
    p.cloak = [-17 - Math.round(2 * k), 2];
    p.shield = [AX - 7, AY - 18, 0.5, false];
    p.hand = [AX + 2 + Math.round(5 * k), AY - 12 + Math.round(2 * k)];
    p.swordAng = 28 + Math.round(20 * k);
    p.swordLen = 34;
    p.heat = 1.3 + 0.7 * k;
    p.visor = 'hot';
    p.furnace = 'hot';
    p.upperCharge = i + 1;

  } else if (state === 'upper') {
    // Explosive anti-air rising flame uppercut sweeping the molten greatsword vertically overhead
    const lift = [0, 6, 9, 5, 1][i];
    const angs = [18, -48, -88, -110, -118];
    const leans = [6, 3, -2, -2, 0];
    const hxs = [11, 13, 6, 1, -3];
    const hys = [-14, -27, -37, -36, -31];
    p.hipX = AX + [3, 4, 3, 2, 1][i];
    p.hipY = AY - 14 - lift;
    p.lean = leans[i];
    p.headDx = [3, 2, 1, 1, 2][i];
    p.headDy = [2, -1, -2, -1, 0][i];
    p.farFoot = [-8, Math.max(0, lift - 2)];
    p.nearFoot = [8, lift];
    p.cloak = [-18, -2 + Math.round(lift * 0.5)];
    p.shield = [AX - 8, AY - 21 - Math.round(lift * 0.6), 0.55, false];
    p.hand = [AX + hxs[i], AY + hys[i]];
    p.swordAng = angs[i];
    p.swordLen = i >= 1 && i <= 3 ? 36 : 34;
    p.heat = i <= 3 ? 2 : 1.4;
    p.visor = 'hot';
    p.furnace = 'hot';
    if (i >= 1 && i <= 4) p.upperArc = i;

  } else if (state === 'leapWind') {
    // Deep coiled crouch, boots & chest grate flaring bright #ff4c26/#ffca42, cloak bunched
    const k = i / 2;
    p.hipX = AX;
    p.hipY = AY - 11 + Math.round(2 * k);
    p.lean = 5 + Math.round(3 * k);
    p.headDx = 3;
    p.headDy = 3 + Math.round(2 * k);
    p.farFoot = [-9, 0];
    p.nearFoot = [9, 0];
    p.cloak = [-12, 4];
    p.shield = [AX + 9, AY - 16 + Math.round(k), -0.18, true];
    p.hand = [AX - 8 - Math.round(2 * k), AY - 15 + Math.round(2 * k)];
    p.swordAng = 148 + Math.round(14 * k);
    p.swordLen = 34;
    p.heat = 1.4 + 0.6 * k;
    p.visor = 'hot';
    p.furnace = 'hot';
    p.bootFlare = i + 1;

  } else if (state === 'leap') {
    // Airborne soaring pose: knees tucked, cloak streaming straight down, blazing greatsword overhead
    const bob = [0, -2, -3, -1][i];
    p.hipX = AX;
    p.hipY = AY - 25 + bob;
    p.lean = [-1, -2, 0, 2][i];
    p.headDx = 2;
    p.headDy = -1;
    p.farFoot = [-7, 9 - bob];
    p.nearFoot = [6, 11 - bob];
    p.cloak = [-8, 12];
    p.cloakStream = true;
    p.shield = [AX - 9, AY - 29 + bob, 0.52, false];
    p.hand = [AX + [-1, 0, 2, 3][i], AY - 39 + bob];
    p.swordAng = [-112, -100, -90, -82][i];
    p.swordLen = 35;
    p.heat = 2;
    p.visor = 'hot';
    p.furnace = 'hot';
    p.leapTrail = i + 1;

  } else if (state === 'plunge') {
    // Frame 0: vertical spear-dive; Frames 1-3: heavy crater impact with twin molten splash arcs
    if (i === 0) {
      p.hipX = AX;
      p.hipY = AY - 22;
      p.lean = 5;
      p.headDx = 3;
      p.headDy = 2;
      p.farFoot = [-6, 8];
      p.nearFoot = [6, 7];
      p.cloak = [-8, -10];
      p.cloakStream = true;
      p.shield = [AX - 9, AY - 26, 0.55, false];
      p.hand = [AX + 6, AY - 24];
      p.swordAng = 88;
      p.swordLen = 35;
      p.heat = 2;
      p.visor = 'hot';
      p.furnace = 'hot';
      p.plungeDive = true;
    } else {
      const settle = i - 1; // 0..2
      p.hipX = AX + [2, 1, 1][settle];
      p.hipY = AY - 10 - settle;
      p.lean = [9, 8, 7][settle];
      p.headDx = 4;
      p.headDy = [5, 4, 3][settle];
      p.farFoot = [-11, 0];
      p.nearFoot = [11, 0];
      p.cloak = [-19, 1 + settle];
      p.shield = [AX - 8, AY - 18, 0.5, false];
      p.hand = [AX + 8, AY - 16 - settle];
      p.swordAng = 86;
      p.swordLen = 34;
      p.heat = i <= 2 ? 2 : 1.4;
      p.visor = 'hot';
      p.furnace = 'hot';
      p.crater = i <= 2 ? 2 : 1;
      p.plungeSplash = i; // 1..3
    }

  } else if (state === 'waveSlashWind') {
    // High-guard executioner stance: greatsword held vertically/back, molten energy building on blade
    const k = i / 3;
    p.hipX = AX - Math.round(3 * k);
    p.hipY = AY - 16;
    p.lean = -3 - Math.round(4 * k);
    p.headDx = 1;
    p.headDy = -1;
    p.farFoot = [-9, 0];
    p.nearFoot = [7, 0];
    p.cloak = [-17 - Math.round(4 * k), -3];
    p.shield = [AX + 6 - Math.round(3 * k), AY - 20, 0.35, false];
    p.hand = [AX - 5 - Math.round(4 * k), AY - 28 - Math.round(4 * k)];
    p.swordAng = -114 - Math.round(24 * k);
    p.swordLen = 35;
    p.heat = 1.2 + 0.8 * k;
    p.visor = 'hot';
    p.furnace = 'hot';
    p.bladeCharge = i + 1;

  } else if (state === 'waveSlash') {
    // Sweeping full-body follow-through launching a blazing horizontal crescent arc
    const angs = [-122, -26, 2, 16, 26];
    const leans = [-3, 5, 9, 8, 5];
    const hxs = [-6, 6, 15, 16, 12];
    const hys = [-30, -24, -20, -18, -19];
    p.hipX = AX + [0, 3, 6, 6, 4][i];
    p.hipY = AY - 15 + [0, 0, 1, 1, 0][i];
    p.lean = leans[i];
    p.headDx = 3;
    p.headDy = 1;
    p.farFoot = [-11, 0];
    p.nearFoot = [8 + Math.min(4, i), 0];
    p.cloak = [-22 - Math.min(4, i), -5];
    p.shield = [AX - 4, AY - 21, 0.55, false];
    p.hand = [AX + hxs[i], AY + hys[i]];
    p.swordAng = angs[i];
    p.swordLen = i >= 1 && i <= 3 ? 36 : 34;
    p.heat = i <= 3 ? 2 : 1.3;
    p.visor = 'hot';
    p.furnace = 'hot';
    if (i >= 1 && i <= 4) p.waveArc = i;

  } else if (state === 'slamWind') {
    const k = i / 4;
    p.hipX = AX - Math.round(2 * k);
    p.hipY = AY - 16 - Math.round(3 * k);
    p.lean = -2 - Math.round(4 * k);
    p.headDx = 1;
    p.headDy = -1;
    p.farFoot = [-8, 0];
    p.nearFoot = [7, i >= 2 ? 2 : 0];
    p.cloak = [-16 - Math.round(3 * k), -2];
    p.shield = [AX - 7, AY - 23, 0.6, false];
    p.hand = [AX - 3 + Math.round(2 * k), AY - 28 - Math.round(8 * k)];
    p.swordAng = -128 + Math.round(36 * k);
    p.swordLen = 35;
    p.heat = 1 + k;
    p.visor = 'hot';
    p.furnace = 'hot';

  } else if (state === 'slam') {
    const angs = [-35, 38, 62, 68, 66];
    const hxs = [6, 12, 13, 12, 11];
    const hys = [-30, -20, -16, -15, -16];
    p.hipX = AX + [2, 5, 6, 5, 4][i];
    p.hipY = AY - 15 + [0, 2, 4, 3, 2][i];
    p.lean = [3, 7, 9, 8, 7][i];
    p.headDx = 4;
    p.headDy = [0, 2, 4, 4, 3][i];
    p.farFoot = [-10, 0];
    p.nearFoot = [9, 0];
    p.cloak = [-20, -5 + i];
    p.shield = [AX - 6, AY - 21, 0.5, false];
    p.hand = [AX + hxs[i], AY + hys[i]];
    p.swordAng = angs[i];
    p.swordLen = 35;
    p.heat = i <= 2 ? 2 : 1.3;
    p.visor = 'hot';
    p.furnace = 'hot';
    if (i >= 1) p.crater = i <= 2 ? 2 : 1;

  } else if (state === 'recover') {
    const heave = [0, 1, 2, 1, 0, 1][i];
    p.hipX = AX + 2;
    p.hipY = AY - 12 + heave;
    p.lean = 7;
    p.headDx = 5;
    p.headDy = 5 + heave;
    p.farFoot = [-8, 0];
    p.nearFoot = [7, 0];
    p.cloak = [-14, 2];
    p.shield = [AX - 6, AY - 18 + heave, 0.45, false];
    p.hand = [AX + 12, AY - 16 + heave];
    p.swordAng = 76; // blade wedged upright into the stone floor
    p.swordLen = 32;
    p.heat = 0;
    p.visor = 'ice';
    p.furnace = 'ice';
    p.steam = i + 1;
  }
  return p;
}

// Sculpted bronze Aegis shield (reused in front or behind body depending on guard/bash state).
function buildShield(cx, cy, bankAngle) {
  const rimM = mask(W, H, m => {
    m.poly([
      cx - 6, cy - 11,
      cx + 6, cy - 11,
      cx + 7, cy - 2,
      cx + 4, cy + 8,
      cx, cy + 12,
      cx - 4, cy + 8,
      cx - 7, cy - 2,
    ]);
  });
  const faceM = mask(W, H, m => {
    m.poly([
      cx - 4, cy - 9,
      cx + 4, cy - 9,
      cx + 5, cy - 2,
      cx + 2, cy + 6,
      cx, cy + 9,
      cx - 2, cy + 6,
      cx - 5, cy - 2,
    ]);
  });
  const bossM = mask(W, H, m => {
    m.rect(cx - 1, cy - 7, 2, 13);
    m.rect(cx - 3, cy - 3, 6, 2);
    m.oval(cx, cy - 2, 2, 2);
  });
  let rimL = sculptLayer(rimM, W, H, B3_RAMPS.bronze, { rim: 0.28, ridge: 0.26, dither: 0.28 });
  let faceL = sculptLayer(faceM, W, H, B3_RAMPS.obsidian, { ao: 0.3, dither: 0.25 });
  let bossL = sculptLayer(bossM, W, H, B3_RAMPS.bone, { bias: 0.12, dither: 0.15 });
  if (Math.abs(bankAngle) > 0.05) {
    rimL = bankSculpt(rimL, bankAngle, cx, 6);
    faceL = bankSculpt(faceL, bankAngle, cx, 5);
    bossL = bankSculpt(bossL, bankAngle, cx, 6);
  }
  return [rimL, faceL, bossL];
}

// Sculpted molten-core greatsword.
function buildSword(hx, hy, angDeg, len, heat, cooling) {
  const rad = (angDeg * Math.PI) / 180;
  const ux = Math.cos(rad), uy = Math.sin(rad);
  const nx = -uy, ny = ux;
  const gx = hx + ux * 4, gy = hy + uy * 4;
  const tx = gx + ux * len, ty = gy + uy * len;
  const px = hx - ux * 6, py = hy - uy * 6;

  // Heavy obsidian greatsword blade with broad fuller & angled executioner tip
  const bladeM = mask(W, H, m => {
    taperedSeg(m, gx, gy, tx - ux * 5, ty - uy * 5, 3.6, 2.8);
    m.poly([
      tx - ux * 5 + nx * 2.8, ty - uy * 5 + ny * 2.8,
      tx, ty,
      tx - ux * 5 - nx * 2.8, ty - uy * 5 - ny * 2.8,
    ]);
  });
  // Molten slag core running down the center fuller
  const coreM = mask(W, H, m => {
    taperedSeg(m, gx + ux * 2, gy + uy * 2, tx - ux * 6, ty - uy * 6, 1.4, 0.9);
  });
  // Ornate bronze crossguard, grip, and pommel
  const guardM = mask(W, H, m => {
    taperedSeg(m, gx - nx * 6.5, gy - ny * 6.5, gx + nx * 6.5, gy + ny * 6.5, 1.8, 1.8);
    taperedSeg(m, px, py, gx, gy, 1.3, 1.5);
    m.oval(px, py, 2.2, 2.2);
  });

  const bladeL = sculptLayer(bladeM, W, H, B3_RAMPS.obsidian, {
    rim: 0.3, ridge: 0.25, bias: heat > 1 ? 0.1 : 0, dither: 0.25,
  });
  const coreRamp = cooling ? B3_RAMPS.ice : B3_RAMPS.ember;
  const coreL = sculptLayer(coreM, W, H, coreRamp, {
    bias: cooling ? 0.05 : -0.15 + heat * 0.26, ridge: 0.3, dither: 0.2,
  });
  const guardL = sculptLayer(guardM, W, H, B3_RAMPS.bronze, { rim: 0.25, ridge: 0.2, dither: 0.2 });
  return { layers: [bladeL, coreL, guardL], tip: [tx, ty], guard: [gx, gy], dir: [ux, uy] };
}

// Render the living knight frame with layered sculpt.js armor and B3 accents.
function renderLiving(state, i, flash, hot = false) {
  const p = poseOf(state, i);
  if (hot && state !== 'recover') {
    if (p.visor === 'ember') p.visor = 'hot';
    if (p.furnace === 'ember') p.furnace = 'hot';
    p.heat = Math.max(p.heat, 1.15);
  }
  const hx = p.hipX, hy = p.hipY;
  const shX = hx + p.lean, shY = hy - 14;
  const hdX = shX + p.headDx, hdY = shY - 10 + p.headDy;
  const fFx = AX + p.farFoot[0], fFy = AY - p.farFoot[1];
  const nFx = AX + p.nearFoot[0], nFy = AY - p.nearFoot[1];
  const fKx = Math.round((hx - 2 + fFx) / 2 + 2), fKy = Math.round((hy + fFy) / 2);
  const nKx = Math.round((hx + 2 + nFx) / 2 + 3), nKy = Math.round((hy + nFy) / 2);

  // 1. Tattered violet cloak (either trailing behind or streaming vertically during leap/plunge)
  const cloakM = mask(W, H, m => {
    const cx0 = shX - 6, cy0 = shY - 2;
    if (p.cloakStream) {
      const botY = p.plungeDive ? Math.max(4, shY - 18) : Math.min(AY - 2, hy + 22);
      const midY = Math.round((cy0 + botY) / 2);
      m.poly([
        cx0, cy0,
        shX + 2, cy0 + 2,
        shX - 1, midY,
        shX - 3, botY,
        shX - 7, botY - (p.plungeDive ? -3 : 3),
        shX - 11, botY + (p.plungeDive ? -2 : 1),
        shX - 14, botY - (p.plungeDive ? -4 : 4),
        cx0 - 6, midY,
      ]);
    } else {
      const cx1 = hx + p.cloak[0], cy1 = AY - 4 + p.cloak[1];
      m.poly([
        cx0, cy0,
        shX + 1, cy0 + 2,
        hx - 2, AY - 6 + p.cloak[1],
        cx1 + 5, cy1 + 1,
        cx1 + 2, cy1 - 3,
        cx1 - 2, cy1 + 2,
        cx1 - 5, cy1 - 2,
        cx0 - 6, cy0 + 12,
      ]);
    }
  });
  const cloakL = sculptLayer(cloakM, W, H, B3_RAMPS.cloth, { ao: 0.35, rim: 0.15, dither: 0.34 });

  // 2. Far leg (obsidian thigh + bronze greave/sabaton)
  const farThighM = mask(W, H, m => taperedSeg(m, hx - 2, hy, fKx, fKy, 3.2, 2.6));
  const farGreaveM = mask(W, H, m => {
    taperedSeg(m, fKx, fKy, fFx, fFy - 2, 2.6, 2.3);
    m.poly([fFx - 3, fFy - 3, fFx + 5, fFy - 2, fFx + 5, fFy, fFx - 3, fFy]);
  });
  const farThighL = sculptLayer(farThighM, W, H, B3_RAMPS.obsidian, { bias: -0.15, dither: 0.24 });
  const farGreaveL = sculptLayer(farGreaveM, W, H, B3_RAMPS.bronze, { bias: -0.14, dither: 0.24 });

  // 3. Torso: curved obsidian cuirass + layered bronze chest ribs & gorget
  const cuirassM = mask(W, H, m => {
    m.poly([
      shX - 7, shY - 2,
      shX + 8, shY - 2,
      hx + 6, hy + 2,
      hx - 6, hy + 2,
    ]);
  });
  const chestTrimM = mask(W, H, m => {
    m.poly([shX - 6, shY - 3, shX + 7, shY - 3, shX + 6, shY + 3, shX - 5, shY + 3]);
    m.rect(hx - 6, hy - 2, 12, 4); // waist tasset belt
    m.poly([hx - 5, hy + 1, hx + 5, hy + 1, hx + 3, hy + 6, hx - 3, hy + 6]); // fauld apron
  });
  const cuirassL = sculptLayer(cuirassM, W, H, B3_RAMPS.obsidian, { rim: 0.22, ridge: 0.22, dither: 0.3 });
  const chestTrimL = sculptLayer(chestTrimM, W, H, B3_RAMPS.bronze, { rim: 0.28, ridge: 0.24, dither: 0.28 });

  // 4. Near leg (obsidian thigh + articulated bronze greave & kneecap)
  const nearThighM = mask(W, H, m => taperedSeg(m, hx + 2, hy, nKx, nKy, 3.4, 2.8));
  const nearGreaveM = mask(W, H, m => {
    taperedSeg(m, nKx, nKy, nFx, nFy - 2, 2.9, 2.5);
    m.oval(nKx + 1, nKy, 2.6, 2.2);
    m.poly([nFx - 3, nFy - 3, nFx + 6, nFy - 2, nFx + 6, nFy, nFx - 3, nFy]);
  });
  const nearThighL = sculptLayer(nearThighM, W, H, B3_RAMPS.obsidian, { rim: 0.22, dither: 0.24 });
  const nearGreaveL = sculptLayer(nearGreaveM, W, H, B3_RAMPS.bronze, { rim: 0.28, ridge: 0.22, dither: 0.26 });

  // 5. Horned cathedral helm (peaked bronze crown, twin swept horns, obsidian face-guard, bone cheek ridge)
  const helmM = mask(W, H, m => {
    m.poly([
      hdX - 5, hdY + 5,
      hdX - 6, hdY - 2,
      hdX - 2, hdY - 9,
      hdX + 2, hdY - 10,
      hdX + 6, hdY - 3,
      hdX + 6, hdY + 5,
    ]);
    taperedSeg(m, hdX - 3, hdY - 6, hdX - 9, hdY - 14, 2.0, 0.8);
    taperedSeg(m, hdX + 2, hdY - 7, hdX + 7, hdY - 14, 1.8, 0.7);
  });
  const faceM = mask(W, H, m => {
    m.poly([
      hdX - 1, hdY - 3,
      hdX + 6, hdY - 2,
      hdX + 7, hdY + 3,
      hdX + 3, hdY + 6,
      hdX - 2, hdY + 5,
    ]);
  });
  const boneTrimM = mask(W, H, m => {
    m.line(hdX - 2, hdY - 8, hdX + 2, hdY - 10, 2);
    m.rect(hdX + 1, hdY + 3, 4, 2);
  });
  const helmL = sculptLayer(helmM, W, H, B3_RAMPS.bronze, { rim: 0.3, ridge: 0.28, dither: 0.26 });
  const faceL = sculptLayer(faceM, W, H, B3_RAMPS.obsidian, { rim: 0.2, ao: 0.3, dither: 0.22 });
  const boneTrimL = sculptLayer(boneTrimM, W, H, B3_RAMPS.bone, { bias: 0.1, dither: 0.15 });

  // 6. Sword arm, layered pauldron & gauntlet
  const [handX, handY] = p.hand;
  const elX = Math.round((shX - 2 + handX) / 2 - 2);
  const elY = Math.round((shY + 2 + handY) / 2 + 2);
  const armM = mask(W, H, m => {
    taperedSeg(m, shX - 1, shY + 1, elX, elY, 3.0, 2.5);
    taperedSeg(m, elX, elY, handX, handY, 2.5, 2.3);
    m.oval(handX, handY, 2.6, 2.4);
  });
  const pauldronM = mask(W, H, m => {
    m.poly([
      shX - 10, shY - 3,
      shX - 3, shY - 7,
      shX + 4, shY - 4,
      shX + 3, shY + 3,
      shX - 8, shY + 4,
    ]);
    m.poly([shX - 10, shY - 3, shX - 13, shY - 6, shX - 7, shY - 6]);
  });
  const armL = sculptLayer(armM, W, H, B3_RAMPS.obsidian, { rim: 0.22, dither: 0.24 });
  const pauldronL = sculptLayer(pauldronM, W, H, B3_RAMPS.bronze, { rim: 0.32, ridge: 0.28, dither: 0.26 });

  // 7. Shield & Greatsword
  const [sx, sy, sBank, shieldFront] = p.shield;
  const shieldLayers = buildShield(sx, sy, sBank);
  const sword = buildSword(handX, handY, p.swordAng, p.swordLen, p.heat, state === 'recover');

  // 8. Emissive B3 accents
  const fxL = accentLayer(({ set, rect, line }) => {
    // Furnace chest grate slats
    const fCol = p.furnace === 'ice' ? ice : p.furnace === 'hot' ? milk : fire;
    const fRim = p.furnace === 'ice' ? '#3eb8c9' : p.furnace === 'hot' ? gold : '#a72a39';
    rect(shX + 1, shY + 4, 4, 1, fCol);
    rect(shX + 1, shY + 6, 4, 1, fRim);
    rect(shX + 2, shY + 8, 3, 1, fCol);
    if (hot && state !== 'recover') {
      // Extra overclock chest furnace flare
      rect(shX + 2, shY + 5, 2, 1, milk);
      set(shX + 5, shY + 6, fire);
    }

    // Visor slit
    if (p.visor === 'ice') {
      rect(hdX + 1, hdY - 1, 5, 3, '#1f7085');
      rect(hdX + 2, hdY, 4, 2, ice);
      rect(hdX + 3, hdY, 2, 1, '#effffe');
    } else if (p.visor === 'hot') {
      rect(hdX + 1, hdY, 5, 2, fire);
      rect(hdX + 2, hdY, 3, 1, milk);
      set(hdX + 6, hdY, gold);
      if (hot) {
        // Overclocked visor trailing ember streak
        set(hdX + 7, hdY, fire);
        set(hdX + 2, hdY - 1, gold);
      }
    } else {
      rect(hdX + 2, hdY, 4, 1, fire);
      set(hdX + 4, hdY, gold);
    }

    // Shield-bash glowing gold impact ring
    if (p.bashRing > 0) {
      const k = p.bashRing; // 1..3
      const rx = sx + 7 + k * 2, ry = sy;
      const radX = 3 + k * 2, radY = 10 + k * 4;
      for (let s = 0; s < 24; s++) {
        const a = (s / 24) * Math.PI * 2;
        const px0 = rx + Math.cos(a) * radX;
        const py0 = ry + Math.sin(a) * radY;
        rect(px0 - 1, py0 - 1, 2, 2, k === 1 ? milk : gold);
        if (s % 2 === 0) set(px0 + Math.cos(a) * 2, py0 + Math.sin(a) * 2, fire);
      }
      // Radial shock spikes out front of shield
      for (let s = -2; s <= 2; s++) {
        line(rx + 2, ry + s * 4, rx + 6 + k * 2, ry + s * (5 + k), s === 0 ? milk : gold);
      }
    }

    // Leap-windup boot & grate flares (#ff4c26 / #ffca42)
    if (p.bootFlare > 0) {
      const k = p.bootFlare;
      for (const [fx, fy] of [[fFx, fFy], [nFx, nFy]]) {
        rect(fx - 3 - k, fy - 2, 9 + k * 2, 2, fire);
        rect(fx - 1, fy - 2, 5, 1, k >= 2 ? milk : gold);
        line(fx - 2, fy - 1, fx - 5 - k * 2, fy - 4 - k, fire);
        line(fx + 3, fy - 1, fx + 5 + k * 2, fy - 3 - k, gold);
      }
      // Flaring furnace chest vents
      rect(shX, shY + 3, 6, 6, fire);
      rect(shX + 1, shY + 4, 4, 4, gold);
      rect(shX + 2, shY + 5, 2, 2, milk);
    }

    // Airborne leap downward ember streaks & blade blaze
    if (p.leapTrail > 0) {
      const k = p.leapTrail;
      for (let s = 0; s < 4; s++) {
        const tx = AX - 6 + s * 5;
        const ty = fFy + 2 + ((s * 3 + k * 2) % 6);
        line(tx, ty, tx, ty + 6, s % 2 ? fire : gold);
      }
      const [tipX, tipY] = sword.tip;
      rect(tipX - 2, tipY - 2, 4, 4, fire);
      rect(tipX - 1, tipY - 1, 2, 2, milk);
    }

    // Plunge vertical dive speedlines
    if (p.plungeDive) {
      for (let s = -2; s <= 2; s++) {
        const lx = AX + s * 7;
        line(lx, Math.max(2, hdY - 16), lx, Math.max(8, hdY - 4), s === 0 ? milk : fire);
      }
      const [tipX, tipY] = sword.tip;
      rect(tipX - 3, tipY - 2, 6, 4, fire);
      rect(tipX - 1, tipY - 1, 2, 2, milk);
    }

    // Twin molten splash arcs on plunge impact
    if (p.plungeSplash > 0) {
      const k = p.plungeSplash; // 1..3
      const cx = AX + 6, fy = AY - 1;
      for (const dir of [-1, 1]) {
        for (let s = 0; s <= 14; s++) {
          const u = s / 14; // 0..1
          const dist = 4 + u * (16 + k * 8);
          const height = Math.sin(u * Math.PI) * (16 - k * 2);
          const px0 = cx + dir * dist;
          const py0 = fy - height;
          rect(px0 - 1, py0 - 1, 3, 3, fire);
          rect(px0, py0, 2, 2, u < 0.55 ? milk : gold);
        }
      }
    }

    // Wave-slash windup: molten crescent energy charging along blade edge
    if (p.bladeCharge > 0) {
      const k = p.bladeCharge; // 1..4
      const [gx, gy] = sword.guard;
      const [tx, ty] = sword.tip;
      for (let s = 1; s <= 7; s++) {
        const u = s / 8;
        const bx = gx + (tx - gx) * u;
        const by = gy + (ty - gy) * u;
        if (s <= k * 2) {
          rect(bx - 1, by - 1, 3, 3, fire);
          set(bx, by, k >= 3 ? milk : gold);
        }
      }
      if (k >= 3) {
        line(tx - 4, ty, tx + 4, ty, milk);
        line(tx, ty - 4, tx, ty + 4, gold);
      }
    }

    // Wave-slash follow-through: blazing horizontal crescent arc launching forward
    if (p.waveArc > 0) {
      const k = p.waveArc; // 1..4
      const cx = AX + 12 + k * 3, cy = AY - 20;
      const aStart = -1.25 + (k - 1) * 0.14;
      const aEnd = 1.15 - (k - 1) * 0.12;
      for (let s = 0; s <= 26; s++) {
        const a = aStart + ((aEnd - aStart) * s) / 26;
        const rx = 24 + k * 3;
        const ry = 18;
        const ax = cx + Math.cos(a) * rx;
        const ay = cy + Math.sin(a) * ry;
        rect(ax - 1, ay - 1, 3, 3, fire);
        rect(ax, ay, 2, 2, Math.abs(s - 13) < 6 ? milk : gold);
      }
      for (let s = 0; s < 5; s++) {
        set(cx + 22 + k * 3 + (s % 3) * 3, cy - 12 + s * 6, s % 2 ? milk : gold);
      }
    }

    // Uppercut windup: low molten coil sparks
    if (p.upperCharge > 0) {
      const k = p.upperCharge;
      const [tx, ty] = sword.tip;
      rect(tx - 2, ty - 2, 4, 4, fire);
      rect(tx - 1, ty - 1, 2, 2, k >= 2 ? milk : gold);
      for (let s = 0; s < 4; s++) {
        set(tx - 4 + s * 3, ty - 3 - k * 2 - (s % 2) * 3, s % 2 ? gold : fire);
      }
    }

    // Rising flame uppercut: tall blazing vertical fire crescent sweeping overhead
    if (p.upperArc > 0) {
      const k = p.upperArc; // 1..4
      const cx = AX + 6, cy = AY - 28;
      const aStart = 0.55 - (k - 1) * 0.35;
      const aEnd = -2.05 - (k - 1) * 0.15;
      for (let s = 0; s <= 30; s++) {
        const a = aStart + ((aEnd - aStart) * s) / 30;
        const rx = 24;
        const ry = 38;
        const ax = cx + Math.cos(a) * rx;
        const ay = cy + Math.sin(a) * ry;
        rect(ax - 1, ay - 1, 3, 3, fire);
        rect(ax, ay, 2, 2, s > 15 ? milk : gold);
      }
      // Rising flame licks at top of the crescent
      for (let s = 0; s < 6; s++) {
        const fx0 = cx - 10 + s * 6;
        const fy0 = Math.max(2, cy - 34 + (s % 3) * 4 - k * 2);
        line(fx0, fy0 + 5, fx0, fy0, s % 2 ? milk : fire);
      }
    }

    // Molten cleave crescent arc
    if (p.arc) {
      const k = p.arc;
      const cx = AX + 10, cy = AY - 21;
      const aStart = -1.6 + (k - 1) * 0.35;
      const aEnd = -0.2 + (k - 1) * 0.35;
      for (let s = 0; s <= 24; s++) {
        const a = aStart + ((aEnd - aStart) * s) / 24;
        const r = 28 + (s % 2);
        const ax = cx + Math.cos(a) * r, ay = cy + Math.sin(a) * (r * 0.72);
        rect(ax - 1, ay - 1, 3, 3, fire);
        rect(ax, ay, 2, 2, s > 14 ? milk : gold);
      }
      for (let s = 0; s < 6; s++) {
        set(cx + 22 + ((s * 5 + k * 3) % 14), cy - 10 + ((s * 7 + k * 2) % 22), s % 2 ? milk : fire);
      }
    }

    // Molten floor crater at blade tip during slam / plunge
    if (p.crater > 0) {
      const [tx] = sword.tip;
      const fx = Math.min(W - 8, Math.max(8, Math.round(tx)));
      const fy = AY - 1;
      const rad = p.crater === 2 ? 12 : 8;
      rect(fx - rad, fy - 1, rad * 2, 2, fire);
      rect(fx - rad + 3, fy - 2, (rad - 3) * 2, 2, gold);
      rect(fx - 3, fy - 2, 6, 1, milk);
      for (let s = -2; s <= 2; s++) {
        const h = p.crater === 2 ? 7 - Math.abs(s) * 2 : 4 - Math.abs(s);
        line(fx + s * 4, fy - 1, fx + s * 5, fy - 1 - h, s === 0 ? milk : fire);
      }
    }

    // Rising #88fffa ice-blue cooling steam plumes in recover
    if (p.steam > 0) {
      const ph = p.steam;
      for (let k = 0; k < 5; k++) {
        const rise = ((k * 4 + ph * 3) % 18);
        const sx0 = hdX + 4 + Math.round(Math.sin((rise + k) * 0.55) * 3) + (k % 2 ? 2 : -1);
        const sy0 = hdY - 2 - rise;
        const sz = rise < 8 ? 3 : rise < 14 ? 2 : 1;
        rect(sx0, sy0, sz, sz, rise < 6 ? '#effffe' : rise < 12 ? ice : '#3eb8c9');
      }
      for (let k = 0; k < 3; k++) {
        const rise = ((k * 5 + ph * 2) % 12);
        rect(shX + 4 + (k % 2), shY + 3 - rise, 2, 1, rise < 6 ? ice : '#3eb8c9');
      }
    }
  });

  // Painter's order composition
  const layers = [
    cloakL,
    farThighL,
    farGreaveL,
    ...(shieldFront ? [] : shieldLayers),
    cuirassL,
    chestTrimL,
    nearThighL,
    nearGreaveL,
    helmL,
    faceL,
    boneTrimL,
    ...sword.layers,
    armL,
    pauldronL,
    ...(shieldFront ? shieldLayers : []),
    fxL,
  ];
  return compositeSculpt(W, H, layers, { outlineColor: ink, underside: true, flash });
}

// Death animation (6 frames): sculpted bronze plates, horned helm, Aegis shield & bone shards
// scatter outward with ember sparks as the furnace knight collapses.
function renderDead(i, flash) {
  const k = i / 5; // 0..1
  const drop = k * k;
  const parts = [];

  const hM = mask(W, H, m => {
    const x = AX + 4 + Math.round(14 * k);
    const y = AY - 32 + Math.round(28 * drop);
    m.oval(x, y, 5, 4);
    taperedSeg(m, x - 3, y - 3, x - 7, y - 8, 1.5, 0.7);
    taperedSeg(m, x + 2, y - 3, x + 6, y - 8, 1.5, 0.7);
  });
  parts.push(sculptLayer(hM, W, H, B3_RAMPS.bronze, { rim: 0.3, dither: 0.25 }));

  const sM = mask(W, H, m => {
    const x = AX + 10 + Math.round(18 * k);
    const y = AY - 18 + Math.round(14 * drop);
    m.poly([x - 5, y - 5, x + 5, y - 4, x + 4, y + 4, x - 4, y + 3]);
  });
  parts.push(sculptLayer(sM, W, H, B3_RAMPS.bronze, { rim: 0.26, dither: 0.25 }));

  const cM = mask(W, H, m => {
    const y = AY - 20 + Math.round(17 * drop);
    m.rect(AX - 8 - Math.round(6 * k), y, 8, 6);
    m.rect(AX + Math.round(5 * k), y + 2, 7, 5);
    m.rect(AX - 12 - Math.round(9 * k), AY - 8 + Math.round(5 * drop), 6, 4);
  });
  parts.push(sculptLayer(cM, W, H, B3_RAMPS.obsidian, { rim: 0.2, dither: 0.25 }));

  const bM = mask(W, H, m => {
    for (let s = 0; s < 4; s++) {
      const ang = -2.6 + s * 0.75;
      const dist = 6 + k * (14 + (s % 2) * 8);
      const bx = AX + Math.cos(ang) * dist;
      const by = AY - 16 + Math.sin(ang) * dist + drop * 16;
      m.rect(bx, by, 3, 2);
    }
  });
  parts.push(sculptLayer(bM, W, H, B3_RAMPS.bone, { bias: 0.08, dither: 0.15 }));

  const swM = mask(W, H, m => {
    const x0 = AX - 6 - Math.round(10 * k), y0 = AY - 14 + Math.round(12 * drop);
    taperedSeg(m, x0, y0, x0 - 18, y0 - 4 + Math.round(4 * k), 2.4, 1.4);
  });
  parts.push(sculptLayer(swM, W, H, B3_RAMPS.obsidian, { rim: 0.25 }));

  const spL = accentLayer(({ rect }) => {
    for (let s = 0; s < 10; s++) {
      const a = (s / 10) * Math.PI * 2 + 0.4;
      const r = 5 + k * (16 + (s % 3) * 7);
      const sx = AX + Math.cos(a) * r;
      const sy = AY - 18 + Math.sin(a) * r * 0.8 + drop * 8;
      rect(sx, sy, s % 3 === 0 ? 2 : 1, s % 3 === 0 ? 2 : 1, s % 3 === 0 ? milk : s % 2 ? fire : gold);
    }
  });
  parts.push(spL);

  return compositeSculpt(W, H, parts, { outlineColor: ink, underside: true, flash });
}

export function crucibleSprite(state, i = 0, flash = false, hot = false) {
  const st = FRAME_COUNTS[state] ? state : 'patrol';
  const n = FRAME_COUNTS[st];
  const idx = ((Math.floor(i) % n) + n) % n;
  const hFlag = hot && st !== 'recover' && st !== 'dead' ? 1 : 0;
  const key = `${st}:${idx}:${flash ? 1 : 0}:${hFlag}`;
  if (!cache.has(key)) {
    cache.set(key, st === 'dead' ? renderDead(idx, flash) : renderLiving(st, idx, flash, !!hFlag));
  }
  return cache.get(key);
}

function frameIndex(e, state, still) {
  if (still) {
    switch (state) {
      case 'guard': return 2;
      case 'bash': return 2;
      case 'cleaveWind': return 3;
      case 'cleave': return 2;
      case 'upperWind': return 2;
      case 'upper': return 2;
      case 'leapWind': return 2;
      case 'leap': return 2;
      case 'plunge': return e.impact ? 2 : 0;
      case 'waveSlashWind': return 3;
      case 'waveSlash': return 2;
      case 'slamWind': return 4;
      case 'slam': return 2;
      case 'recover': return 2;
      default: return 0;
    }
  }
  const t = posTime(e.stateT), d = (v, fallback) => posTime(v) || fallback;
  switch (state) {
    case 'guard': return clampIndex(Math.floor(t * 10), 4);
    case 'bash': return clampIndex(Math.floor((t / d(e.bashT, 0.24)) * 4), 4);
    case 'cleaveWind': return clampIndex(Math.floor((t / d(e.windT, 0.26)) * 4), 4);
    case 'cleave': return clampIndex(Math.floor((t / d(e.cleaveT, 0.23)) * 6), 6);
    case 'upperWind': return clampIndex(Math.floor((t / d(e.windT, 0.22)) * 3), 3);
    case 'upper': return clampIndex(Math.floor((t / d(e.upperT, 0.28)) * 5), 5);
    case 'leapWind': return clampIndex(Math.floor((t / d(e.windT, 0.24)) * 3), 3);
    case 'leap': return clampIndex(Math.floor(t * 10), 4);
    case 'plunge': return !e.impact ? 0 : clampIndex(1 + Math.floor((posTime(e.plungeLandT) / 0.20) * 3), 4);
    case 'waveSlashWind': return clampIndex(Math.floor((t / d(e.windT, 0.34)) * 4), 4);
    case 'waveSlash': return clampIndex(Math.floor((t / d(e.waveT, 0.30)) * 5), 5);
    case 'slamWind': return clampIndex(Math.floor((t / d(e.windT, 0.40)) * 5), 5);
    case 'slam': return clampIndex(Math.floor((t / d(e.slamT, 0.28)) * 5), 5);
    case 'recover': return wrapIndex(Math.floor(t * 10), 6);
    default: return Math.abs(e.vx || 0) > 4 ? wrapIndex(posTime(e.animT) * 9, 6) : 0;
  }
}
// The sheet state/frame the Crucible draws (shared with the combat hurtbox, hitboxes.js).
export function cruciblePose(e, opts = ENV_OPTS) {
  const state = FRAME_COUNTS[e.state] && e.state !== 'dead' ? e.state : 'patrol';
  return { state, frame: frameIndex(e, state, !!opts.reduceMotion) };
}

FOES.wk_crucible = (g, e, world, t, life) => {
  const still = ENV_OPTS.reduceMotion;
  const { state, frame: idx } = cruciblePose(e);
  const flash = (e.hurtT > 0.12 || e.hitFlash > 0) && !ENV_OPTS.reduceFlashes;
  const x = Math.round(e.x + e.w / 2);
  const y = Math.round(e.y + e.h);
  put(g, crucibleSprite(state, idx, flash, !!e.hot), x, y, e.dir < 0, AX, AY);

  // Reduced-flashes hurt indicator (matches cast.js show())
  if (e.hurtT > 0 && ENV_OPTS.reduceFlashes) {
    const top = Math.round(e.y) - 3;
    box(g, milk, x - 3, top, 6, 1);
    box(g, milk, x - 1, top - 1, 2, 3);
  }
  // Overclock ember aura flecks when below 50% HP
  if (e.hot && state !== 'recover' && !still) {
    const phase = Math.floor((t || 0) * 16);
    for (let k = 0; k < 4; k++) {
      const ox = ((k * 11 + phase * 3) % 20) - 10;
      const oy = 6 + ((k * 9 + phase * 2) % 28);
      box(g, k === 0 ? milk : k === 1 ? gold : fire, x + ox, y - oy, 1, 1);
    }
  }
  return true;
};

FOES.wk_crucible.dead = (g, e, world, t, life) => {
  const age = life ? life.deadT : 0;
  if (age >= 0.58) return true;
  const k = age / 0.58;
  const idx = ENV_OPTS.reduceMotion ? 3 : Math.min(5, Math.floor(k * 6));
  const x = Math.round(e.x + e.w / 2);
  const y = Math.round(e.y + e.h);
  g.save();
  g.globalAlpha *= 1 - k * k;
  put(g, crucibleSprite('dead', idx, false, false), x, y, e.dir < 0, AX, AY);
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
function warmCrucibleExtra(state, i) {
  if (state === 'dead') return;
  crucibleSprite(state, i, true, false);
  if (state !== 'recover') { crucibleSprite(state, i, false, true); crucibleSprite(state, i, true, true); }
}
sheet('wk_crucible', { group: 'foe', file: import.meta.url, hook: 'wk_crucible', ...spriteSheet((s, i) => crucibleSprite(s, i), FRAME_COUNTS, { anchor: { x: AX, y: AY, base: 'feet' }, warmExtra: warmCrucibleExtra }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_crucible', (e) => cruciblePose(e));
