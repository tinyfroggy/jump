import { makeCanvas } from '../../../core/art.js';
import { sceneryOf } from '../../custom-art.js';
import { room } from '../astra/world.js';
import { pen } from '../astra/engraving.js';
import { binMotion } from '../astra/bin.js';

const ink = '#0c0c1b', voidColor = '#060613';
const iron = [ink, '#1e1d30', '#38344a', '#6d6678'];
const brass = [ink, '#4a2b34', '#8e5540', '#d09662'];
const gut = ['#180c1e', '#441327', '#7f2336', '#bd4e47'];
const skin = ['#1c1122', '#4c2638', '#83494b', '#b37d66'];
const ash = ['#141223', '#2a2438', '#4a3d4e', '#7c6a72'];
const cloth = [ink, '#25172b', '#472336', '#723442'];
const bone = '#d9c59d', glint = '#ffe4a2';

// A narrow cold daylight sliver peeking down through the parted bin lid above A8.
function sky({ box }, w, h) {
  box('#101423', 0, 0, w, h);
  for (const [y, c] of [[0, '#7e9d99'], [46, '#58787d'], [104, '#364d5c'], [172, '#1e2b3d']])
    box(c, 0, y, w, Math.min(82, h - y));
  for (let i = 0; i < 18; i++) box('#222e42', i * 32, 0, 14, h);
}

// Tangled Blasphemous ossuary strata: compressed shrouds, angular crushed craniums, ribs, and debris.
function crushedRemains({ box, line, shape, tendon }, x, y, flip, warm) {
  const r = warm ? skin : ash;
  const d = flip ? -1 : 1;
  // Compressed bundled shroud mass with torn hanging cloth folds.
  shape(ink, x - d * 62, y - 10, x + d * 36, y - 13, x + d * 40, y + 13, x - d * 58, y + 12);
  shape(cloth[1], x - d * 58, y - 8, x + d * 33, y - 10, x + d * 36, y + 10, x - d * 54, y + 9);
  for (let k = 0; k < 3; k++) {
    line(cloth[2], 2, x - d * (48 - k * 16), y - 7 + k * 5, x + d * (24 - k * 8), y - 5 + k * 5);
  }
  // Exposed curved ribcage bursting out of the torn burial cloth.
  for (let i = 0; i < 5; i++) {
    const rx = x - d * 24 + d * i * 8;
    line(ink, 4, rx, y - 12, rx - d * 4, y + 7);
    line(warm ? bone : ash[3], 2, rx, y - 11, rx - d * 4, y + 5);
    line(gut[1], 1, rx + d * 2, y - 7, rx - d * 1, y + 6);
  }
  // Sculpted angular crushed skull (no smooth oval pill head!) with sunken cheekbone & jaw.
  const hx = x + d * 46, hy = y - 1;
  shape(ink, hx - d * 12, hy - 12, hx + d * 10, hy - 11, hx + d * 15, hy - 2, hx + d * 11, hy + 11, hx - d * 4, hy + 12, hx - d * 13, hy + 3);
  shape(r[1], hx - d * 10, hy - 10, hx + d * 8, hy - 9, hx + d * 12, hy - 2, hx + d * 9, hy + 9, hx - d * 3, hy + 10, hx - d * 11, hy + 2);
  shape(r[2], hx - d * 8, hy - 8, hx + d * 6, hy - 8, hx + d * 9, hy - 2, hx - d * 4, hy - 1);
  // Deep sunken brow & hollow angled eye clefts.
  shape(voidColor, hx - d * 6, hy - 3, hx + d * 2, hy - 4, hx + d * 1, hy + 1, hx - d * 5, hy + 1);
  shape(voidColor, hx + d * 4, hy - 3, hx + d * 10, hy - 2, hx + d * 9, hy + 2, hx + d * 4, hy + 1);
  // Clenched crooked jaw & exposed teeth.
  shape(voidColor, hx - d * 2, hy + 4, hx + d * 9, hy + 4, hx + d * 8, hy + 9, hx - d * 2, hy + 8);
  for (let t = 0; t < 3; t++) box(bone, hx + d * (t * 3), hy + 4, 1, 2);
  // Iron strap or twisted skeletal arm pinned over the compressed skull.
  tendon(r, x + d * 16, y - 8, 5, x + d * 26, y - 18, 4, x + d * 44, y - 15, 3);
  for (let f = 0; f < 4; f++) line(warm ? bone : ash[3], 1, x + d * 44, y - 18 + f * 2, x + d * 52, y - 17 + f * 2);
}

// Hidden Sniper's Nest (cols 1..8, rows 5..11 = x: 16..144, y: 80..192): crate rest,
// chalk day-tallies in rows of five placed 100% below the y=128 ceiling overhang, and lamp.
function sniperNest({ box, line, shape }) {
  box(ink, 16, 80, 128, 112);
  box('#171626', 20, 84, 120, 108);
  for (let x = 24; x < 138; x += 22) box('#11101e', x, 84, 2, 108);
  // Scratched pale chalk day-tallies in groups of five (y = 132..158, 100% unobstructed!).
  for (let row = 0; row < 2; row++) {
    for (let grp = 0; grp < 3; grp++) {
      const gx = 28 + grp * 26, gy = 133 + row * 14;
      for (let i = 0; i < 4; i++) line(bone, 1, gx + i * 4, gy, gx + i * 4, gy + 8);
      line(glint, 1, gx - 2, gy + 7, gx + 14, gy + 1);
    }
  }
  // Lonely hooded oil lamp hanging cleanly in the open bay at x = 104, y = 84..98.
  line(ink, 2, 104, 80, 104, 92);
  shape(ink, 95, 91, 113, 91, 117, 99, 91, 99);
  shape(brass[2], 97, 92, 111, 92, 114, 97, 94, 97);
  box(glint, 100, 97, 8, 2);
  // Weathered sniper's crate rest & propped sandbag roll on the floor.
  box(ink, 30, 164, 40, 28);
  box(iron[1], 32, 166, 36, 24);
  box(brass[2], 32, 166, 36, 2);
  line(ink, 2, 32, 168, 68, 189);
  line(ink, 2, 68, 168, 32, 189);
  box(ink, 96, 170, 34, 22);
  box(iron[1], 98, 172, 30, 18);
  box(iron[3], 98, 172, 30, 1);
  for (const [cx, cy] of [[42, 189], [48, 190], [82, 190], [88, 189], [116, 190]])
    box(brass[3], cx, cy, 4, 1);
}

// Incinerator furnace mouth behind the slag pool (cols 9..18 = x: 144..304, y: 176..256).
function incinerator({ box, line, shape }) {
  box(ink, 144, 176, 160, 80);
  shape('#2b1121', 152, 256, 152, 196, 224, 180, 296, 196, 296, 256);
  shape('#5e1928', 164, 256, 164, 204, 224, 190, 284, 204, 284, 256);
  shape('#a8342e', 178, 256, 178, 214, 224, 202, 270, 214, 270, 256);
  // Gothic iron furnace arch-ribs & scorched hanging hook-chains inside the firebox.
  for (const ax of [186, 224, 262]) {
    shape(ink, ax - 14, 256, ax - 14, 212, ax, 198, ax + 14, 212, ax + 14, 256, ax + 10, 256, ax + 10, 214, ax, 204, ax - 10, 214, ax - 10, 256);
    line(ink, 3, ax, 186, ax, 228);
    line('#e07346', 1, ax - 1, 196, ax - 1, 228);
    line(ink, 2, ax - 5, 226, ax, 232, ax + 5, 226);
  }
  // Heavy iron incinerator furnace bars casting sharp vertical silhouettes.
  for (let x = 156; x <= 292; x += 17) {
    box(ink, x - 3, 182, 7, 74);
    box(iron[1], x - 1, 182, 3, 74);
    line('#d66340', 1, x - 2, 206, x - 2, 246);
  }
  box(ink, 144, 178, 160, 10);
  box(brass[1], 146, 180, 156, 4);
}

// Pressing comb drainage chamber behind the long spike run (cols 24..42 = x: 384..672).
function combPit({ box, line }) {
  box('#0f0f1f', 384, 182, 288, 74);
  for (let x = 392; x < 668; x += 32) {
    box('#191729', x, 192, 26, 56);
    box(voidColor, x + 3, 196, 20, 48);
    for (let j = 0; j < 4; j++) box('#252034', x + 5, 200 + j * 10, 16, 2);
    line(gut[1], 1, x + 11, 196, x + 11, 244);
  }
}

function sprite(w, h, draw) {
  const canvas = makeCanvas(w, h);
  draw(pen(canvas.getContext('2d')));
  return canvas;
}

// Colossal flayed forearm bursting out of the upper press strata (static upper portion).
function strainingArm({ box, line, shape, tendon, wheel }) {
  tendon(gut, 376, 36, 28, 434, 78, 24, 486, 128, 22);
  tendon(skin, 382, 34, 21, 438, 76, 19, 488, 126, 18);
  // Longitudinal flayed muscle striations & torn sinew cords.
  for (let i = 0; i < 6; i++) {
    const o = (i - 2.5) * 6;
    line(gut[1], 2, 382 + o, 42 - o * 0.5, 436 + o, 82 - o * 0.4, 484 + o, 130 - o * 0.3);
    line(skin[3], 1, 384 + o, 40 - o * 0.5, 438 + o, 80 - o * 0.4);
  }
  // Snapped iron press-straps biting deep into the forearm flesh.
  for (const [ax, ay, bx, by] of [[396, 66, 424, 38], [442, 108, 472, 78]]) {
    line(ink, 8, ax, ay, bx, by);
    line(iron[2], 4, ax, ay, bx, by);
    line(brass[3], 1, ax, ay - 2, bx, by - 2);
    wheel(brass, Math.round((ax + bx) / 2), Math.round((ay + by) / 2), 4);
  }
  // Heavy iron wrist shackle framing the animated hand.
  shape(ink, 464, 138, 502, 110, 514, 124, 476, 152);
  shape(iron[1], 468, 138, 501, 114, 510, 124, 477, 148);
  line(brass[3], 1, 469, 137, 501, 114);
  wheel(brass, 488, 131, 5);
}

// Huge pale gnarled hand gripping the lower horizontal iron press-beam (animated clench!).
function gripHand({ box, line, oval, shape, tendon }) {
  // Back of the hand & raised knuckles gripping over the iron beam edge.
  shape(ink, 14, 12, 56, 4, 80, 18, 76, 36, 20, 38, 8, 26);
  shape(skin[1], 17, 15, 55, 8, 76, 20, 72, 34, 22, 35, 12, 25);
  shape(skin[2], 20, 16, 54, 10, 68, 20, 58, 29, 24, 30, 16, 23);
  shape(skin[3], 24, 17, 50, 12, 58, 18, 30, 23);
  // Exposed dorsal tendons fanning to the knuckles.
  for (let i = 0; i < 4; i++) {
    line(bone, 2, 30 + i * 6, 14, 28 + i * 13, 30);
    line(gut[1], 1, 28 + i * 6, 16, 26 + i * 13, 31);
  }
  // Opposing thumb bracing against the left side of the beam.
  tendon(skin, 26, 24, 9, 12, 34, 7, 5, 48, 5);
  box(bone, 2, 46, 5, 4);
  box(ink, 1, 49, 5, 2);
  // Four thick articulated fingers curling straight down over the press-beam lip.
  for (let i = 0; i < 4; i++) {
    const fx = 28 + i * 14, len = 62 - i * 3;
    tendon(skin, fx, 28, 7, fx + 4, 46, 6, fx + 2, len, 5);
    // Pale knuckle ridges & torn dark fingernails digging into steel.
    box(bone, fx - 2, 32, 6, 2);
    box(bone, fx + 1, 45, 5, 2);
    box(ink, fx - 1, len - 4, 6, 6);
    box(bone, fx, len - 3, 4, 4);
    box(gut[2], fx, len - 4, 4, 1);
    line(gut[1], 1, fx + 2, len + 2, fx + 2, len + 8);
  }
  // Deep laceration across the back of the hand.
  line(gut[1], 2, 32, 22, 54, 19);
  line(gut[3], 1, 34, 21, 52, 18);
  oval(ink, 42, 22, 2);
}

function bin(p) {
  const { box, line, wheel } = p;
  // Opaque soot-black wall everywhere except the cold lid-sliver opening (x = 752..816, y = 0..64).
  box('#0f0e1d', 0, 0, 752, 272);
  box('#0f0e1d', 816, 0, 144, 272);
  box('#0f0e1d', 752, 64, 64, 208);

  // Three horizontal strata of compressed shrouded corpses, ribs, and skulls.
  for (let row = 0; row < 3; row++) {
    const y = 32 + row * 72;
    for (let i = 0; i < 6; i++) {
      const x = 66 + i * 158 + (row % 2 ? 44 : 0);
      if (row === 0 && x > 690 && x < 840) continue; // Keep lid opening clear for daylight!
      crushedRemains(p, x, y + ((i * 13 + row * 17) % 15) - 7, (i + row) % 2 === 1, (i + row) % 3 !== 0);
    }
  }
  // Mute the deep background strata slightly so foreground iron beams & landmarks pop.
  box('#0c0b1a44', 0, 0, 752, 184);
  box('#0c0b1a44', 816, 0, 144, 184);

  // Heavy horizontal iron press ram-beams compacting the strata.
  for (const y of [62, 168]) {
    const right = y === 62 ? 752 : 960;
    box(ink, 0, y, right, 14);
    box(iron[1], 0, y + 2, right, 10);
    box(iron[3], 0, y + 2, right, 2);
    box(brass[2], 0, y + 11, right, 1);
    for (let x = 18; x < right; x += 48) wheel(brass, x, y + 7, 5);
    if (y === 62) {
      box(ink, 816, y, 144, 14);
      box(iron[1], 816, y + 2, 144, 10);
      box(iron[3], 816, y + 2, 144, 2);
    }
  }
  // Four tilted hydraulic press screw-columns driving the rams downward.
  for (const x of [126, 316, 624, 788]) {
    if (x === 788) {
      line(ink, 12, x, 66, x - 20, 256);
      line(iron[2], 3, x - 2, 66, x - 22, 256);
      wheel(brass, x - 11, 174, 10);
      continue;
    }
    line(ink, 13, x, 0, x - 24, 256);
    line(iron[2], 3, x - 2, 0, x - 26, 256);
    for (let ty = 12; ty < 246; ty += 10) {
      const tx = x - (ty * 24) / 256;
      box(iron[3], tx - 4, ty, 8, 1);
    }
    wheel(brass, x - 6, 68, 11);
    wheel(brass, x - 16, 174, 11);
  }
  // Jagged iron jaws of the parted bin lid framing the cold daylight sliver at x=752..816.
  box(ink, 746, 0, 10, 68);
  box(iron[3], 753, 0, 2, 66);
  box(ink, 812, 0, 10, 68);
  box(iron[3], 813, 0, 2, 66);

  sniperNest(p);
  incinerator(p);
  combPit(p);
  strainingArm(p);
}

let hand;
function animate(p, t, f) {
  if (sceneryOf(f.id)?.hideWall) return;
  const { g, box } = p;
  const m = binMotion(f.world?.works?.roomT ?? t, f.opts.reduceMotion);

  // Subtle ember glow breathing inside the slag incinerator grate (x = 152..296).
  if (f.cam.x < 360 && !f.opts.reduceFlashes) {
    g.globalAlpha = 0.08 + m.ember * 0.14;
    box('#ff5a32', 152, 194, 144, 58);
    g.globalAlpha = 1;
  }

  // The colossal hand clenches and strains down against the press-beam on each 12s thump!
  if (f.cam.x + f.view.w >= 440 && f.cam.x <= 580) {
    hand ??= sprite(88, 72, gripHand);
    const clenchY = Math.round(m.grip * 4);
    const shakeX = Math.round(Math.sin(t * 23) * m.thump * 2);
    g.drawImage(hand, 456 + shakeX, 128 + clenchY);
  }

  // Drifting ash & rust flakes falling from the strained beam & bin lid opening.
  if (m.ash < 0 || f.opts.particles === 'off' || f.opts.detail === 'low' || f.opts.reduceMotion) return;
  for (let j = 0; j < 20; j += f.opts.particles === 'reduced' ? 3 : 1) {
    const a = m.ash - (j % 6) / 18;
    if (a < 0 || a > 0.78) continue;
    const ax = j < 12 ? 464 + (j * 29) % 84 : 756 + (j * 17) % 52;
    const ay = (j < 12 ? 176 : 24) + a * a * (96 + j * 4);
    box(j % 3 ? '#b8a89880' : '#6c5a5a', ax - a * 12, ay, 1, j % 2 + 1);
  }
}

export default room(bin, animate, sky);
