// The Tithe-Bearer (wk_kiln, District A — A6 Hopper Gallery).
// A four-armed Intake reliquary penitent carrying a bone-and-iron sorting hopper on its hunched
// shoulders. Its upper gaunt flesh-arms echo A6's giant hopper hands, wrenching blazing skull-relics
// from its back-chute to hurl in a three-arc volley while its lower arms brace a branded iron crook.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, FRAMES, onInit, sheet, spriteSheet } from '../actors.js';
import { paint, paintPad, put, box, cord, P, ink, ice } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';
import { anim, poseFrame, stateProgress } from './pose-clock.js';

const W = 104, H = 92, X = 52, Y = 85;

const robe0 = '#221830', robe1 = '#382a4c', robe2 = '#5e4c73', robe3 = '#8b7a9e';
const flesh0 = '#6d313d', flesh1 = '#a85a5c', flesh2 = '#d48d83', scar = '#a72a39', vein = '#e64a42';
const bone0 = '#8c5a4f', bone1 = '#e4c194', ivory = '#fff3cf';
const rust = '#633039', bronze = '#ad633a', gilt = '#ebac52', light = '#ffdf89';
const iron0 = '#232b3c', iron1 = '#425268', iron2 = '#7e93a8';

const wave = [0, 1, 2, 1, 0, -1, -2, -1];
const stride = [0, 3, 5, 3, 0, -3, -5, -3];

// Miniature sculpted skull nestled inside the sorting-hopper mouth.
function miniSkull(b, x, y, hot) {
  b.oval(x, y, 4, 3, ink).oval(x, y, 3, 2, bone0).oval(x - 1, y - 1, 2, 2, bone1);
  b.set(x - 1, y - 2, ivory).set(x, y - 2, ivory);
  b.set(x - 1, y, hot ? P.f : ink).set(x + 1, y, hot ? P.f : ink);
  b.line(x - 1, y + 2, x + 1, y + 2, bone1);
}

// Back-mounted iron-and-bronze sorting hopper overflowing with skulls and crimson sinew.
function hopper(b, hx, hy, tilt, hot, spent, phase) {
  const sw = wave[phase];
  const topX = hx - 8 + tilt, topY = hy - 18;
  const botX = hx + 2, botY = hy + 6;
  // Tapered iron-and-bronze chute body.
  b.poly([
    topX - 10, topY + 2, topX + 10, topY - 4,
    botX + 7, botY - 2, botX - 2, botY + 6, botX - 10, botY - 2,
  ], ink);
  b.poly([
    topX - 8, topY + 2, topX + 8, topY - 3,
    botX + 5, botY - 2, botX - 2, botY + 4, botX - 8, botY - 2,
  ], iron0);
  b.poly([
    topX - 6, topY + 2, topX + 3, topY - 1,
    botX + 1, botY - 1, botX - 6, botY - 2,
  ], iron1);
  // Vertical forged iron ribs & glowing inner furnace slits.
  for (let r = -1; r <= 1; r++) {
    const rx0 = topX + r * 5, ry0 = topY + 1 - r;
    const rx1 = botX - 1 + r * 3, ry1 = botY;
    b.line(rx0, ry0, rx1, ry1, ink, 3).line(rx0, ry0, rx1, ry1, iron2);
    if (r < 1) {
      const gx0 = rx0 + 2, gy0 = ry0 + 3, gx1 = rx1 + 2, gy1 = ry1 - 2;
      b.line(gx0, gy0, gx1, gy1, hot ? P.f : spent ? robe0 : scar, 2);
      if (hot) b.line(gx0, gy0 + 1, gx1, gy1 - 2, P.g);
    }
  }
  // Flared riveted bronze collar at hopper mouth.
  b.line(topX - 11, topY + 3, topX + 11, topY - 4, ink, 5);
  b.line(topX - 10, topY + 3, topX + 10, topY - 4, rust, 3);
  b.line(topX - 9, topY + 2, topX + 9, topY - 5, bronze, 2);
  b.line(topX - 8, topY + 1, topX + 6, topY - 4, gilt);
  b.set(topX - 7, topY + 1, light).set(topX, topY - 2, light).set(topX + 6, topY - 4, light);

  // Overflowing skulls & crimson sinew crowning the hopper rim.
  if (!spent) {
    b.line(topX - 7, topY, topX + 6, topY - 5, scar, 3);
    b.line(topX - 5, topY - 1, topX + 4, topY - 5, hot ? P.f : vein);
    miniSkull(b, topX - 4, topY - 2, hot);
    miniSkull(b, topX + 3, topY - 5, hot);
    if (hot) {
      miniSkull(b, topX - 1, topY - 7, true);
      b.line(topX - 4, topY - 8, topX - 6, topY - 13 - (phase % 2), P.f);
      b.line(topX + 2, topY - 10, topX + 3, topY - 15 + (phase % 2), P.g);
      b.set(topX - 1, topY - 12, P.m);
    }
  } else {
    // Dark curling ash-smoke wisps when spent.
    b.line(topX - 3, topY - 2, topX - 5 + sw, topY - 10, robe1, 2);
    b.line(topX + 2, topY - 5, topX + 4 - sw, topY - 12, robe2);
  }

  // Hanging bronze weighing-chains & counterweights beneath the hopper lip.
  for (let c = 0; c < 2; c++) {
    const ax = topX - 8 + c * 6, ay = topY + 6 + c * 4;
    const len = 12 + c * 3;
    const tipX = ax - 2 + Math.round(sw * (1 - c * 0.3)), tipY = ay + len;
    b.line(ax, ay, tipX, tipY, ink, 3);
    for (let k = 0; k < len; k += 2) {
      const lx = Math.round(ax + ((tipX - ax) * k) / len);
      const ly = ay + k;
      b.set(lx, ly, c ? bronze : gilt).set(lx + (k % 4 ? 0 : 1), ly + 1, rust);
    }
    b.oval(tipX, tipY + 1, 2, 2, ink).oval(tipX, tipY + 1, 1, 1, c ? gilt : light);
  }
}

// Flowing jagged penitent cloak & swaying crimson votive ribbons.
function cloak(b, cx, cy, gy, phase, move, lean) {
  const sw = wave[phase], sw2 = wave[(phase + 3) % 8];
  const backX = cx - 18 - lean - (move ? 3 : 0) + sw;
  // Back crimson inner lining.
  b.poly([
    cx - 8, cy - 6, cx + 6, cy - 4,
    cx + 12, gy - 8, cx + 4, gy - 4,
    cx - 10 + sw2, gy - 3, backX, gy - 7, backX + 4, cy + 8,
  ], ink);
  b.poly([
    cx - 7, cy - 4, cx + 5, cy - 3,
    cx + 9, gy - 8, cx + 2, gy - 6,
    cx - 9 + sw2, gy - 5, backX + 2, gy - 8, backX + 5, cy + 8,
  ], scar);
  // Outer tattered indigo-plum habit.
  b.poly([
    cx - 10, cy - 8, cx + 5, cy - 6,
    cx + 8, gy - 12, cx + 3, gy - 8, cx - 2, gy - 11,
    cx - 7 + sw2, gy - 7, backX + 3, gy - 10, backX + 6, cy + 5,
  ], robe0);
  b.poly([
    cx - 8, cy - 7, cx + 3, cy - 5,
    cx + 5, gy - 12, cx - 1, gy - 12, cx - 6 + sw2, gy - 9,
    backX + 6, gy - 12, backX + 8, cy + 4,
  ], robe1);
  // Vertical fabric fold highlights & gilt-embroidered hem.
  b.line(cx - 5, cy - 3, backX + 8, gy - 13, robe2);
  b.line(cx - 1, cy - 2, cx - 4 + sw2, gy - 10, robe2);
  b.line(cx + 3, cy - 2, cx + 5, gy - 12, robe3);
  b.line(backX + 3, gy - 10, cx - 7 + sw2, gy - 7, bronze);
  b.line(cx - 7 + sw2, gy - 7, cx + 3, gy - 8, gilt);
  // Two swaying crimson penitence ribbons trailing from the waist.
  for (const d of [-1, 1]) {
    const rx = cx + d * 6 - 2, ry = cy + 6;
    const tx = rx - 6 + d * 4 + sw * 2, ty = gy - 4 + (d > 0 ? 1 : -2);
    b.line(rx, ry, tx, ty, ink, 3).line(rx, ry, tx, ty, vein);
    b.set(tx, ty, gilt);
  }
}

// Articulated bony legs & iron-shackled bare feet striding on the stone floor.
function legs(b, cx, gy, phase, move, crouch) {
  const s = move ? stride[phase] : 0;
  const drawLeg = (side, far) => {
    const dx = side * (move ? s : 5);
    const lift = move ? Math.max(0, Math.round(stride[(phase + (side > 0 ? 2 : 6)) % 8] * 0.7)) : 0;
    const hipX = cx + side * 4, hipY = gy - 20 + crouch;
    const footX = cx + dx + (far ? -2 : 4), footY = gy - lift;
    const kneeX = Math.round((hipX + footX) / 2) + (far ? 2 : 4);
    const kneeY = Math.round((hipY + footY) / 2) - 1;
    const col0 = far ? bone0 : bone1, col1 = far ? flesh0 : ivory;
    b.line(hipX, hipY, kneeX, kneeY, ink, 5).line(kneeX, kneeY, footX, footY - 1, ink, 4);
    b.line(hipX, hipY, kneeX, kneeY, far ? robe1 : robe2, 3);
    b.line(kneeX, kneeY, footX, footY - 1, col0, 2);
    if (!far) b.line(kneeX, kneeY, footX - 1, footY - 2, col1);
    // Iron ankle-shackle & bare bone foot.
    b.rect(footX - 2, footY - 4, 5, 2, iron0).set(footX - 1, footY - 4, far ? iron1 : iron2);
    b.line(footX - 2, footY, footX + 5, footY, ink, 3);
    b.line(footX - 1, footY, footX + 4, footY, col0);
    b.set(footX + 4, footY, col1);
  };
  drawLeg(-1, true);
  drawLeg(1, false);
}

// Hunched torso with open iron-ribbed chest reliquary & glowing heart-ember.
function torso(b, cx, cy, hot, spent) {
  b.poly([
    cx - 10, cy - 12, cx + 8, cy - 10,
    cx + 10, cy + 8, cx - 8, cy + 9,
  ], ink);
  b.poly([
    cx - 8, cy - 10, cx + 6, cy - 9,
    cx + 8, cy + 7, cx - 6, cy + 7,
  ], robe0);
  b.poly([
    cx - 6, cy - 9, cx + 4, cy - 8,
    cx + 5, cy + 5, cx - 4, cy + 5,
  ], robe1);
  // Open chest cavity with glowing heart-coal behind 4 curved bone ribs.
  b.oval(cx + 2, cy - 1, 5, 7, ink);
  b.oval(cx + 2, cy - 1, 4, 6, hot ? P.f : spent ? robe0 : scar);
  if (hot) b.oval(cx + 2, cy - 1, 2, 4, P.g).set(cx + 2, cy - 2, P.m);
  else if (!spent) b.oval(cx + 2, cy - 1, 2, 3, vein).set(cx + 2, cy - 2, gilt);
  for (let r = 0; r < 4; r++) {
    const ry = cy - 6 + r * 3;
    b.line(cx - 2, ry, cx + 6, ry + 1, bone0);
    b.line(cx - 1, ry, cx + 4, ry, bone1);
    b.set(cx + 1, ry, ivory);
  }
  // Diagonal bronze hopper-harness baldric & gilt buckle.
  b.line(cx - 8, cy - 9, cx + 7, cy + 6, ink, 3);
  b.line(cx - 8, cy - 9, cx + 7, cy + 6, rust, 2);
  b.line(cx - 7, cy - 9, cx + 6, cy + 5, bronze);
  b.rect(cx - 1, cy + 3, 4, 4, ink).rect(cx, cy + 4, 2, 2, gilt).set(cx, cy + 4, light);
}

// Branded Iron Sorting-Crook planted in front & gripped by the lower bronze-manacled hands.
function crook(b, sx, gy, topY, tilt, hot) {
  const tx = sx + tilt;
  // Long forged iron shaft.
  b.line(tx, topY + 6, sx, gy, ink, 4);
  b.line(tx, topY + 6, sx, gy, iron0, 2);
  b.line(tx - 1, topY + 6, sx - 1, gy - 2, iron2);
  // Crimson cloth bindings near grip.
  const midX = Math.round((tx + sx) / 2), midY = Math.round((topY + gy) / 2);
  b.rect(midX - 2, midY - 2, 5, 6, ink).rect(midX - 1, midY - 1, 3, 4, scar);
  b.line(midX - 1, midY, midX + 1, midY + 1, vein);
  // Curved weighing-hook crescent crown at top.
  b.poly([
    tx - 2, topY + 8, tx + 2, topY + 8,
    tx + 8, topY + 2, tx + 7, topY - 4, tx + 1, topY - 6,
    tx - 4, topY - 3, tx - 2, topY, tx + 3, topY - 2, tx + 4, topY + 2,
  ], ink);
  b.line(tx, topY + 6, tx + 5, topY + 1, bronze, 2);
  b.line(tx + 5, topY + 1, tx + 4, topY - 3, gilt, 2);
  b.line(tx + 4, topY - 3, tx - 2, topY - 4, hot ? P.g : light);
  if (hot) {
    b.oval(tx - 2, topY - 3, 2, 2, P.f).set(tx - 2, topY - 3, P.m);
  }
  // Small hanging bronze bell under the hook.
  b.line(tx + 4, topY + 3, tx + 4, topY + 9, bronze);
  b.oval(tx + 4, topY + 10, 2, 2, ink).oval(tx + 4, topY + 10, 1, 1, gilt).set(tx + 4, topY + 9, light);
}

// Lower bronze-manacled arm gripping the sorting-crook.
function lowerArm(b, sx, sy, hx, hy) {
  const ex = Math.round((sx + hx) / 2) - 3, ey = Math.round((sy + hy) / 2) + 5;
  b.line(sx, sy, ex, ey, ink, 6).line(ex, ey, hx, hy, ink, 5);
  b.line(sx, sy, ex, ey, robe1, 4).line(ex, ey, hx, hy, flesh0, 3);
  b.line(ex, ey, hx, hy, flesh1);
  // Bronze manacle & clenched fingers.
  b.rect(hx - 4, hy - 2, 4, 4, rust).line(hx - 4, hy - 2, hx - 1, hy - 2, gilt);
  b.oval(hx + 1, hy, 3, 3, ink).oval(hx + 1, hy, 2, 2, flesh2);
  b.set(hx + 2, hy - 1, bone1).set(hx + 2, hy + 1, bone0);
}

// Tall iron penance-cage, weeping ivory skull-mask, twin bronze weighing-hook horns & votive chains.
function head(b, hx, hy, hot, spent, phase) {
  const sw = wave[phase];
  // Twin curved bronze weighing-hook horns rising from behind the cage.
  for (const d of [-1, 1]) {
    const bx = hx + d * 6, by = hy - 7;
    const mx = hx + d * 12, my = hy - 15;
    const tx = hx + d * 8, ty = hy - 21;
    b.line(bx, by, mx, my, ink, 4).line(mx, my, tx, ty, ink, 3);
    b.line(bx, by, mx, my, rust, 2).line(mx, my, tx, ty, bronze, 2);
    b.line(bx, by - 1, mx - d, my, gilt).set(tx, ty, light);
    // Tiny hanging wax-seal chain from each horn tip.
    const cx = mx + d * 2 + Math.round(sw * 0.5), cy = my + 9;
    b.line(mx, my + 1, cx, cy, ink, 2);
    for (let k = 0; k < 8; k += 2) {
      b.set(Math.round(mx + ((cx - mx) * k) / 8), my + 1 + k, k % 4 ? bronze : gilt);
    }
    b.oval(cx, cy + 1, 2, 2, ink).oval(cx, cy + 1, 1, 1, hot ? P.f : scar).set(cx, cy, hot ? P.g : vein);
  }

  // Sculpted weeping ivory skull-mask inside the cage.
  b.oval(hx, hy, 8, 9, ink);
  b.oval(hx, hy, 7, 8, bone0);
  b.oval(hx + 1, hy - 1, 6, 7, bone1);
  b.line(hx - 2, hy - 7, hx + 4, hy - 6, ivory);
  b.line(hx + 5, hy - 4, hx + 6, hy + 1, ivory);
  // Vertical golden brow-suture.
  b.line(hx + 2, hy - 7, hx + 2, hy - 2, rust).line(hx + 2, hy - 6, hx + 2, hy - 3, gilt);
  b.set(hx + 2, hy - 5, light);
  // Sunken eye sockets + blazing eye + crimson tear-streaks.
  b.oval(hx - 1, hy - 1, 2, 2, ink).oval(hx + 4, hy - 1, 2, 2, ink);
  b.set(hx - 1, hy - 1, hot ? P.g : spent ? iron1 : P.f);
  b.set(hx + 4, hy - 1, hot ? P.m : spent ? iron1 : P.f);
  if (hot) {
    b.line(hx + 4, hy - 1, hx + 9, hy - 2, P.f);
    b.set(hx + 5, hy - 1, P.g);
  }
  b.line(hx - 1, hy + 2, hx - 2, hy + 6, scar).set(hx - 1, hy + 3, vein);
  b.line(hx + 4, hy + 2, hx + 4, hy + 5, scar).set(hx + 4, hy + 3, vein);
  // Nose cleft & clenched skull teeth.
  b.set(hx + 2, hy + 1, ink).set(hx + 2, hy + 2, ink);
  b.rect(hx - 1, hy + 4, 6, 3, ink);
  for (let t = 0; t < 3; t++) b.line(hx + t * 2, hy + 4, hx + t * 2, hy + 6, t === 1 ? ivory : bone1);

  // Outer barred iron penance-cage & riveted bronze brow-band.
  b.line(hx - 8, hy - 6, hx - 7, hy + 7, ink, 2).line(hx - 8, hy - 5, hx - 7, hy + 6, iron2);
  b.line(hx + 8, hy - 6, hx + 7, hy + 7, ink, 2).line(hx + 8, hy - 5, hx + 7, hy + 6, iron2);
  b.line(hx - 9, hy - 7, hx + 9, hy - 7, ink, 3).line(hx - 8, hy - 7, hx + 8, hy - 7, bronze);
  b.line(hx - 6, hy - 8, hx + 6, hy - 8, gilt);
  b.line(hx - 8, hy + 7, hx + 8, hy + 7, ink, 2).line(hx - 7, hy + 7, hx + 7, hy + 7, iron1);
}

// Upper pair of gaunt, pale-flesh & sinew arms (echoing A6's giant hopper hands!)
// that plunge into the back-hopper in stoker and whip-hurl blazing skull-relics in erupt.
function fleshArm(b, sx, sy, ex, ey, hx, hy, far, splay, holdingRelic) {
  const c0 = far ? flesh0 : flesh1;
  const c1 = far ? flesh1 : flesh2;
  b.line(sx, sy, ex, ey, ink, 6).line(ex, ey, hx, hy, ink, 5);
  b.line(sx, sy, ex, ey, c0, 4).line(ex, ey, hx, hy, c0, 3);
  b.line(sx, sy - 1, ex, ey - 1, c1).line(ex, ey - 1, hx, hy - 1, c1);
  // Crimson tendon streaks & elbow bandage wrap.
  b.line(sx + 1, sy + 1, ex, ey + 1, scar);
  b.oval(ex, ey, 3, 3, ink).oval(ex, ey, 2, 2, bone0).set(ex, ey - 1, bone1);
  // Wrist bronze cuff.
  b.oval(hx - 1, hy, 2, 2, rust).set(hx - 1, hy - 1, gilt);
  // Long gaunt splayed fingers (the A6 hopper-hand signature).
  const dir = Math.atan2(hy - ey, hx - ex);
  for (let f = -1; f <= 1; f++) {
    const a = dir + f * (0.28 + splay * 0.16);
    const fl = f === 0 ? 7 : 6;
    const fx = Math.round(hx + Math.cos(a) * fl);
    const fy = Math.round(hy + Math.sin(a) * fl);
    b.line(hx, hy, fx, fy, ink, 3).line(hx, hy, fx, fy, c1);
    b.set(fx, fy, far ? scar : vein);
  }
  if (holdingRelic) {
    // Blazing skull-relic clutched in the raised hand during stoker!
    b.oval(hx + 3, hy - 2, 5, 5, P.f);
    b.oval(hx + 3, hy - 2, 3, 3, P.g);
    miniSkull(b, hx + 3, hy - 2, true);
    b.set(hx + 1, hy - 6, P.m).set(hx + 6, hy - 5, P.g);
  }
}

function titheFrame(state, i) {
  const hot = state === 'stoker' || state === 'erupt';
  const spent = state === 'vent';
  const move = state === 'scuttle';
  const stoker = state === 'stoker';
  const erupt = state === 'erupt';
  const sw = wave[i];

  const crouch = stoker ? 4 : spent ? 6 : erupt ? 1 : 0;
  const lean = stoker ? -4 : erupt ? 6 : spent ? 5 : move ? 2 : 0;
  const cx = 50 + lean;
  const gy = 85;
  const cy = 54 + crouch + Math.round(sw * 0.4);

  return paintPad(W, H, { right: 4 }, (b) => {
    // 1. Far upper flesh-arm (behind hopper/head).
    if (stoker) {
      fleshArm(b, cx - 2, cy - 8, cx - 12, cy - 22, cx - 16, cy - 30 + sw, true, 0.4, false);
    } else if (erupt) {
      fleshArm(b, cx + 2, cy - 8, cx + 16, cy - 18, cx + 30, cy - 22 - sw, true, 1.0, false);
    } else if (spent) {
      fleshArm(b, cx + 2, cy - 6, cx + 10, cy + 6, cx + 12, cy + 16 + sw, true, 0.2, false);
    } else {
      fleshArm(b, cx - 1, cy - 8, cx - 10, cy - 16, cx - 12, cy - 24 + sw, true, 0.3, false);
    }

    // 2. Back-mounted sorting hopper.
    hopper(b, cx - 12, cy - 4, stoker ? -3 : erupt ? 4 : spent ? 6 : 0, hot, spent, i);

    // 3. Flowing penitent cloak & ribbons.
    cloak(b, cx, cy, gy, i, move, lean);

    // 4. Articulated bony legs & shackled feet.
    legs(b, cx, gy, i, move, crouch);

    // 5. Hunched torso & open glowing ribcage.
    torso(b, cx, cy, hot, spent);

    // 6. Branded Iron Sorting-Crook planted on the floor in front.
    const staffX = cx + (erupt ? 18 : spent ? 20 : 19);
    const staffTop = (spent ? 30 : 20) + Math.round(sw * 0.3);
    crook(b, staffX, gy, staffTop, erupt ? 3 : spent ? 4 : 0, hot);

    // 7. Lower arm bracing the crook.
    lowerArm(b, cx + 4, cy - 2, staffX - 1, cy + 4 + (spent ? 3 : 0));

    // 8. Weeping ivory skull-mask inside barred iron penance-cage.
    head(b, cx + 5, cy - 18 + (spent ? 4 : 0), hot, spent, i);

    // 9. Near upper flesh-arm (foreground signature silhouette!).
    if (stoker) {
      // Plunged overhead clutching a blazing skull-relic!
      fleshArm(b, cx + 1, cy - 6, cx - 6, cy - 22, cx + 4, cy - 34 + sw, false, 0.8, true);
    } else if (erupt) {
      // Violent forward whip-throw releasing the volley!
      fleshArm(b, cx + 3, cy - 6, cx + 18, cy - 10, cx + 34, cy - 16 - sw, false, 1.0, false);
      b.line(cx + 36, cy - 18, cx + 45, cy - 24, P.g);
      b.line(cx + 38, cy - 14, cx + 46, cy - 17, P.f);
    } else if (spent) {
      // Hanging limp & exhausted.
      fleshArm(b, cx + 1, cy - 4, cx + 8, cy + 8, cx + 6, cy + 20 + sw, false, 0.1, false);
    } else {
      // Poised near the hopper lip, twitching fingers.
      fleshArm(b, cx + 1, cy - 6, cx - 8, cy - 12, cx - 4, cy - 22 + sw, false, 0.4, false);
    }
  }).outline(ink).canvas();
}

// Custom 16x14 Blazing Reliquary Skull-Relic projectile (4 animated frames + ice-cyan deflected form).
function skullRelicSprite(idx, returned) {
  const c0 = returned ? '#2c7da0' : scar;
  const c1 = returned ? ice : P.f;
  const c2 = returned ? '#e0ffff' : P.g;
  const c3 = returned ? '#ffffff' : P.m;
  const sk0 = returned ? '#4895b8' : bone0;
  const sk1 = returned ? '#c8ffff' : bone1;
  const wag = idx % 2 === 0 ? -1 : 1;
  return paint(16, 14, (b) => {
    // Flickering trailing flame/aura crest behind the skull.
    b.poly([1, 7 + wag, 5, 3, 8, 5, 8, 9, 5, 11], c0);
    b.line(2, 7 + wag, 7, 5, c1, 2).line(3, 7 - wag, 7, 9, c1);
    b.line(4, 7, 7, 7, c2);
    if (idx >= 2) b.set(1, 5, c2).set(2, 10, c1);
    // Sculpted miniature skull facing right.
    b.oval(10, 7, 4, 4, ink).oval(10, 7, 3, 3, sk0).oval(10, 6, 3, 2, sk1);
    b.set(10, 4, c3).set(11, 4, c3);
    // Iron brow-band & blazing eye socket.
    b.line(8, 5, 12, 5, iron1);
    b.set(11, 7, c1).set(12, 7, c3);
    b.line(9, 9, 12, 9, sk1);
  }).outline(ink).canvas();
}

let slagImgs = null;
onInit(() => {
  if (!slagImgs) {
    slagImgs = {
      enemy: [0, 1, 2, 3].map((i) => skullRelicSprite(i, false)),
      returned: [0, 1, 2, 3].map((i) => skullRelicSprite(i, true)),
    };
  }
  FRAMES.wk_kiln_slag = slagImgs.enemy;
  FRAMES.wk_kiln_slag_returned = slagImgs.returned;
});

const cache = new Map();
export function kilnSprite(state, i) {
  const s = state || 'watch';
  const idx = ((i | 0) % 8 + 8) % 8;
  const key = `${s}:${idx}`;
  let img = cache.get(key);
  if (!img) {
    img = titheFrame(s, idx);
    cache.set(key, img);
  }
  return img;
}

// The stoking and the eruption play once over EXTRA.kiln.stoker / .erupt from their first frame.
export const KILN_ANIM = anim('kiln', { fps: { scuttle: 11, _: 7 }, once: { stoker: 'stoker', erupt: 'erupt' } });
export function kilnPose(e) {
  const s = e.stunT > 0 || e.grabbed ? 'vent' : (e.state || 'watch');
  return { state: s, frame: poseFrame(e, s, KILN_ANIM) };
}
FOES.wk_kiln = (g, e) => {
  const { state: s, frame: idx } = kilnPose(e);
  const x = Math.round(e.x + e.w / 2);
  const y = Math.round(e.y + e.h);
  put(g, kilnSprite(s, idx), x, y, e.dir < 0, X, Y);
  if (e.hurtT > 0) {
    for (const d of [-1, 1]) cord(g, P.m, x + d * 10, y - 22, x + d * 4, y - 16, 2);
  }
  return true;
};

// World-space parabolic trajectory telegraph during stoker (smooth cubic ease-out).
FOES.wk_kiln.anim = KILN_ANIM;
FOES.wk_kiln.warning = (g, e) => {
  if (e.state !== 'stoker' || e.stunT > 0 || e.grabbed || ENV_OPTS.highContrast) return;
  const raw = stateProgress(e, KILN_ANIM);
  const u = 1 - (1 - raw) ** 3;
  const d = e.dir || 1;
  const ox = e.x + e.w / 2 + d * 6;
  const oy = e.y - 4;
  const grav = 320;
  const arcs = [
    { vx: d * 95, vy: -210 },
    { vx: d * 165, vy: -235 },
    { vx: d * 235, vy: -255 },
  ];
  g.save();
  // Overhead stoker halo behind the clutched skull-relic.
  // The overhead stoker halo pulse is steady when flashes are reduced (ANIM-5).
  const pulse = ENV_OPTS.reduceFlashes ? 1 : 0.7 + 0.3 * Math.sin(e.t * 24);
  g.strokeStyle = ink;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(ox, oy, 7 * u, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = raw > 0.78 ? P.m : P.g;
  g.lineWidth = 1.2;
  g.beginPath();
  g.arc(ox, oy, 7 * u, 0, Math.PI * 2);
  g.stroke();

  // Three smooth-unfurling parabolic trajectory arcs + gothic cross-sigil landing marks.
  for (let a = 0; a < arcs.length; a++) {
    const { vx, vy } = arcs[a];
    const maxT = 1.32 * u;
    const steps = 11;
    let lx = ox, ly = oy;
    for (let k = 1; k <= steps; k++) {
      const t = (k / steps) * maxT;
      const px = ox + vx * t;
      const py = oy + vy * t + 0.5 * grav * t * t;
      lx = px; ly = py;
      if (k % 2 === 1) {
        const alpha = (0.35 + 0.55 * (k / steps)) * pulse;
        g.fillStyle = ink;
        g.fillRect(px - 2, py - 2, 4, 4);
        g.fillStyle = raw > 0.8 && k === steps ? P.m : a === 1 ? P.g : P.f;
        g.globalAlpha = alpha;
        g.fillRect(px - 1, py - 1, 2, 2);
        g.globalAlpha = 1;
      }
    }
    // Crisp gothic cross-sigil reticle at each unfurling tip.
    if (u > 0.35) {
      const r = 4 * Math.min(1, (u - 0.35) / 0.65);
      g.strokeStyle = ink;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(lx - r, ly); g.lineTo(lx + r, ly);
      g.moveTo(lx, ly - r); g.lineTo(lx, ly + r);
      g.stroke();
      g.strokeStyle = raw > 0.78 ? P.m : P.g;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(lx - r, ly); g.lineTo(lx + r, ly);
      g.moveTo(lx, ly - r); g.lineTo(lx, ly + r);
      g.stroke();
    }
  }
  g.restore();
};

// Custom death animation: penance-cage splits, hopper spills tumbling bone skulls & crimson ribbons.
FOES.wk_kiln.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.48) return true;
  const u = deadT / 0.48;
  const fall = ENV_OPTS.reduceMotion ? 0 : u;
  const cx = Math.round(e.x + e.w / 2), cy = Math.round(e.y + e.h / 2);
  g.save();
  g.globalAlpha *= Math.max(0, 1 - u * u);
  // Dark ink smoke bloom from the snuffed chest-coal.
  for (let k = 0; k < 5; k++) {
    const a = k * 1.25 + fall * 2.2;
    const rad = 4 + fall * 18;
    box(g, k % 2 ? ink : robe1, cx + Math.cos(a) * rad - 3, cy - fall * 14 + Math.sin(a) * rad * 0.5 - 3, 6, 6);
  }
  // Spilled miniature ivory skulls tumbling outward.
  for (let k = 0; k < 5; k++) {
    const vx = (k - 2) * 28;
    const px = cx + vx * fall;
    const py = cy - 10 - 26 * fall + 48 * fall * fall;
    box(g, ink, px - 2, py - 2, 5, 5);
    box(g, k % 2 ? bone1 : ivory, px - 1, py - 1, 3, 3);
  }
  // Torn iron cage bars & crimson ribbons fluttering away.
  for (const s of [-1, 1]) {
    box(g, iron2, cx + s * (6 + fall * 24), cy - 12 - fall * 10 + fall * fall * 22, 6, 2);
    box(g, vein, cx + s * (10 + fall * 18), cy + fall * 8, 5, 2);
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_kiln', { group: 'foe', file: import.meta.url, hook: 'wk_kiln', ...spriteSheet(kilnSprite, { watch: 8, scuttle: 8, stoker: 8, erupt: 8, vent: 8 }, { anchor: { x: 52, y: 85, base: 'feet' } }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_kiln', (e) => kilnPose(e));
