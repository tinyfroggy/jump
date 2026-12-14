import { room } from '../astra/world.js';
import { iron, bone, vein } from '../astra/engraving.js';
import { shutterMotion } from '../astra/shutters.js';
import { sceneryOf } from '../../custom-art.js';

const ink = '#0c0815', rust = '#8f3f42', brass = '#cc8e52', gold = '#f0c47a', ember = '#e87644';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const BANKS = [
  { x: 165, y: 51, eye: [208, 36] },
  { x: 530, y: 82, eye: null },
  { x: 904, y: 128, eye: [950, 72] },
  { x: 1336, y: 157, eye: null },
  { x: 1752, y: 115, eye: [1812, 64] },
  { x: 2081, y: 69, eye: [2124, 42] },
];

// Hot furnace plenum sky behind the shutter works: towering blast-furnace intake bays glowing crimson-orange.
function shutterSky({ box, oval, line, shape }, w, h) {
  box('#140b1d', 0, 0, w, h);
  for (let x = -20; x < w + 160; x += 152) {
    box('#481e34', x + 16, 22, 102, h - 22);
    oval('#853240', x + 67, 146, 46, 94);
    oval('#cc5c44', x + 67, 198, 28, 56);
    oval('#ed9756', x + 67, 232, 16, 30);
    shape('#160d20', x, 0, x + 134, 0, x + 134, 92, x + 104, 46, x + 67, 14, x + 30, 46, x, 92);
    line('#3b1e35', 2, x + 16, 92, x + 30, 46, x + 67, 14, x + 104, 46, x + 118, 92);
    for (const dx of [44, 67, 90]) {
      box('#191023', x + dx - 4, 30, 8, h - 30);
      box('#2d1831', x + dx - 2, 30, 2, h - 30);
      for (let y = 66; y < h - 22; y += 28) {
        box('#0d0815', x + dx - 6, y, 12, 3);
        if ((y + dx) % 56 === 0) box('#f0a25e', x + dx - 1, y + 9, 2, 5);
      }
    }
    box('#120a1b', x - 18, 0, 34, h);
    box('#28162e', x - 12, 0, 3, h);
  }
  shape('#100918', 0, h - 26, w * 0.25, h - 16, w * 0.55, h - 30, w * 0.85, h - 18, w, h - 26, w, h, 0, h);
}

function drawRoman({ box }, x, y, text, color) {
  let cx = x;
  for (const ch of text) {
    if (ch === 'I') {
      box(color, cx, y, 3, 1);
      box(color, cx + 1, y, 1, 7);
      box(color, cx, y + 6, 3, 1);
      cx += 5;
    } else if (ch === 'V') {
      box(color, cx, y, 1, 4);
      box(color, cx + 4, y, 1, 4);
      box(color, cx + 1, y + 4, 1, 2);
      box(color, cx + 3, y + 4, 1, 2);
      box(color, cx + 2, y + 6, 1, 1);
      cx += 7;
    }
  }
}

// Cathedral spoked drive pulley with dark radial cutout.
function spokedPulley({ oval, line }, x, y, r) {
  oval(ink, x, y, r);
  oval(iron[2], x, y, r - 2);
  oval(iron[1], x, y, r - 5);
  oval(ink, x, y, Math.max(4, r - 8));
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    line(iron[2], 2, x - Math.cos(a) * (r - 6), y - Math.sin(a) * (r - 6), x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6));
  }
  oval(brass, x, y, Math.max(3, Math.round(r * 0.25)));
  oval(ink, x, y, 2);
}

// Distinct Blasphemous penitent shutter-relay operator.
function relayOperator({ box, oval, shape, line, tendon }, x, y, dir, scale, variant) {
  const s = (v) => Math.round(v * scale);
  const px = (dx) => x + dir * s(dx);
  const py = (dy) => y + s(dy);
  tendon(iron, px(-22), py(-34), Math.max(2, s(7)), px(-6), py(-28), Math.max(2, s(5)), px(-15), py(-4), Math.max(2, s(4)), px(-7), py(-2), Math.max(1, s(3)));
  tendon(bone, px(-28), py(-36), Math.max(2, s(7)), px(-31), py(-22), Math.max(2, s(5)), px(-46), py(-5), Math.max(2, s(4)), px(-40), py(-2), Math.max(1, s(3)));
  tendon(bone, px(-24), py(-38), Math.max(3, s(9)), px(-19), py(-54), Math.max(3, s(11)), px(-4), py(-64), Math.max(3, s(11)), px(5), py(-64), Math.max(2, s(7)));
  tendon(vein, px(-31), py(-39), Math.max(2, s(4)), px(-29), py(-55), Math.max(2, s(5)), px(-16), py(-67), Math.max(2, s(5)), px(-5), py(-70), Math.max(1, s(3)));
  for (let i = 0; i < 4; i++) line(ink, 1, px(-22 + i * 2), py(-46 - i * 4), px(-13 + i * 2), py(-43 - i * 4));
  shape('#1c1226', px(-32), py(-40), px(-16), py(-46), px(-10), py(-26), px(-28), py(-20));
  if (variant === 0) {
    shape(ink, px(2), py(-54), px(18), py(-56), px(15), py(-70), px(-6), py(-90), px(-6), py(-66));
    shape('#631e32', px(4), py(-56), px(16), py(-58), px(13), py(-69), px(-4), py(-86), px(-4), py(-67));
    line('#a33844', 1, px(12), py(-68), px(-3), py(-84));
    box(ink, px(10), py(-64), Math.max(2, s(5)), Math.max(1, s(2)));
  } else if (variant === 1) {
    oval(ink, px(11), py(-65), Math.max(3, s(10)), Math.max(4, s(11)));
    oval(iron[1], px(11), py(-65), Math.max(2, s(8)), Math.max(3, s(9)));
    for (let k = -4; k <= 4; k += 4) line(iron[3], 1, px(11 + k), py(-73), px(11 + k), py(-57));
    line(iron[2], Math.max(1, s(2)), px(3), py(-65), px(19), py(-65));
    box(ember, px(13), py(-66), Math.max(1, s(2)), Math.max(1, s(2)));
  } else {
    oval(ink, px(11), py(-65), Math.max(3, s(9)), Math.max(4, s(11)));
    oval(bone[2], px(12), py(-66), Math.max(2, s(7)), Math.max(3, s(8)));
    box(ink, px(5), py(-69), Math.max(4, s(14)), Math.max(2, s(4)));
    box(iron[3], px(6), py(-68), Math.max(3, s(12)), Math.max(1, s(2)));
    line(vein[2], 1, px(13), py(-65), px(13), py(-58));
  }
  tendon(bone, px(-4), py(-60), Math.max(2, s(6)), px(13), py(-50), Math.max(2, s(5)), px(32), py(-57), Math.max(1, s(4)));
  oval(iron[0], px(32), py(-57), Math.max(2, s(5)));
  oval(iron[3], px(32), py(-57), Math.max(1, s(2)));
}

export default room(
  (p) => {
    const { line, box, post, tendon, oval, shape } = p;

    // 1. Six shutter relay bays across all 5 cells (housing frames, recessed eye-sockets, spoked pulleys, tendon pulls & operators).
    for (const [i, { x, y, eye }] of BANKS.entries()) {
      // Heavy fluted relay pier & Roman numeral bank plaque (I..VI).
      post(iron, x - 90, -15, 29, 278);
      for (let py = 36; py < 248; py += 58) {
        box(ink, x - 82, py, 13, 30);
        box('#24152b', x - 80, py + 2, 9, 26);
      }
      box(ink, x - 89, 20, 27, 15);
      box(iron[1], x - 87, 22, 23, 11);
      box(iron[3], x - 87, 22, 23, 1);
      drawRoman(p, x - 83, 24, ROMAN[i], gold);

      // Heavy cast-iron shutter bank frame surrounding the 6 louvre slats (actual animated slats draw in animate()).
      const topY = y - 138;
      box(ink, x - 61, topY, 210, 152);
      box('#1c0d1f', x - 57, topY + 4, 202, 144);
      // Warm furnace plenum ribs visible inside the recessed shutter box when slats tilt open!
      for (let gx = x - 44; gx < x + 136; gx += 28) {
        box('#4d1c2f', gx, topY + 6, 14, 140);
        box('#8f343b', gx + 3, topY + 12, 8, 128);
      }
      // Side iron frame rails & rivet studs.
      for (const fx of [x - 61, x + 143]) {
        box(iron[1], fx, topY, 6, 152);
        box(iron[3], fx + 1, topY, 2, 152);
        for (let ry = topY + 12; ry < topY + 144; ry += 24) box(gold, fx + 2, ry, 2, 2);
      }

      // Colossal recessed bloodshot eye socket behind selected banks (0, 2, 4, 5 — never behind a foe!).
      if (eye) {
        const [ex, ey] = eye;
        oval(ink, ex, ey, 42, 24);
        oval('#3d1222', ex, ey, 39, 21);
        oval('#d8c7b6', ex, ey, 34, 17);
        // Bloodshot crimson veins creeping in from the corners of the sclera.
        for (const d of [-1, 1]) {
          line(vein[2], 1, ex + d * 32, ey, ex + d * 22, ey - 4, ex + d * 15, ey - 1);
          line(vein[2], 1, ex + d * 30, ey + 4, ex + d * 20, ey + 7, ex + d * 14, ey + 4);
        }
        // Dark fleshy eyelid rim framing the socket.
        line(vein[0], 4, ex - 38, ey, ex - 18, ey - 18, ex + 18, ey - 18, ex + 38, ey);
        line(vein[0], 4, ex - 38, ey, ex - 18, ey + 18, ex + 18, ey + 18, ex + 38, ey);
      }

      // Braided flayed crimson tendon-pull linking the twin cathedral drive sheaves!
      tendon(vein, x - 70, y + 17, 11, x + 40, y + 34, 14, x + 144, y - 4, 9);
      line(vein[3], 1, x - 62, y + 14, x + 40, y + 30, x + 138, y - 6);
      line(ink, 2, x - 66, y + 23, x + 40, y + 41, x + 140, y + 2);
      spokedPulley(p, x - 68, y + 16, 26);
      spokedPulley(p, x + 147, y - 4, 24);

      // Operator's riveted iron treadle platform, diagonal brace & penitent operator.
      line(ink, 9, x - 82, y + 114, x + 15, y + 114);
      line(iron[1], 6, x - 82, y + 114, x + 15, y + 114);
      line(iron[3], 1, x - 82, y + 110, x + 13, y + 110);
      line(ink, 5, x - 70, y + 49, x - 32, y + 113);
      line(iron[2], 1, x - 70, y + 47, x - 32, y + 111);
      relayOperator(p, x + 12, y + 114, 1, 1.3, i % 3);
    }

    // 2. Human Traces (BIBLE.md):
    // (a) Operator's chalked shutter schedule slate bolted to pier 3 (x = 1246, y = 166..210).
    box(ink, 1244, 166, 36, 44);
    box('#1d2030', 1246, 168, 32, 40);
    box(iron[3], 1246, 168, 32, 1);
    for (let r = 0; r < 5; r++) {
      box('#d9ceb6', 1250, 173 + r * 7, 14 + (r % 2) * 5, 1);
      box(r % 2 ? '#e89b5c' : '#d9ceb6', 1270, 172 + r * 7, 4, 3);
    }
    // (b) Worn wooden-and-iron operator's stool beside the lever (lever l at col 130 row 10 -> x = 2080, y = 160).
    box(ink, 2036, 158, 22, 5);
    box('#7c5244', 2038, 159, 18, 3);
    box(bone[3], 2040, 159, 12, 1);
    line(ink, 3, 2040, 163, 2038, 175);
    line(ink, 3, 2054, 163, 2056, 175);
    line(iron[2], 1, 2040, 163, 2038, 175);
    line(iron[2], 1, 2054, 163, 2056, 175);
    // Warm hanging brass lamp illuminating the lever & stool (tucked neatly under the bottom shutter rim).
    line(ink, 2, 2078, 84, 2078, 93);
    shape(ink, 2068, 93, 2088, 93, 2092, 100, 2064, 100);
    shape(iron[2], 2070, 94, 2086, 94, 2089, 99, 2067, 99);
    box(gold, 2073, 99, 10, 2);

    // 3. THE COLOSSAL CUFFED HAND REACHING DOWN OVER THE B1 SHUTTER (x = 2236..2396, y = 0..178)!
    // Massive gaunt forearm descending from the ceiling with tattered slate-iron cuff & 4 gleaming brass buttons!
    tendon(bone, 2382, 6, 48, 2328, 84, 38, 2278, 112, 31);
    tendon(vein, 2332, 66, 8, 2306, 88, 7, 2276, 106, 6);
    // Tattered dark-slate work-sleeve & heavy buttoned cuff wrapping cleanly OVER the giant wrist!
    shape(ink, 2300, 40, 2326, 22, 2386, 74, 2362, 104);
    shape('#232238', 2305, 42, 2325, 27, 2381, 75, 2362, 99);
    line('#4c4a66', 2, 2307, 42, 2326, 28, 2380, 75);
    line(iron[0], 18, 2308, 44, 2366, 94);
    line('#363550', 12, 2308, 44, 2366, 94);
    // Four gleaming brass cuff buttons (the signature detail of B8!).
    for (let i = 0; i < 4; i++) {
      const bx = 2313 + i * 14, by = 48 + i * 12;
      oval(ink, bx, by, 5);
      oval(brass, bx, by, 3);
      box('#fff2bf', bx - 1, by - 1, 2, 2);
    }
    // Sculpted palm & four gnarled fingers with knuckle ridges, chipped pale nails, and taut iron shutter control-wires!
    for (let i = 0; i < 4; i++) {
      const fx = 2252 + i * 15;
      tendon(bone, fx, 108, 10, fx - 4, 140, 8, fx + 9, 154, 7);
      line(ink, 2, fx - 8, 136, fx - 1, 132);
      line(bone[3], 2, fx + 5, 146, fx + 10, 150);
      box('#ebd9be', fx + 7, 152, 5, 3);
      // Taut steel control-wire running from each colossal fingertip down to the B1 shutter!
      line(ink, 2, fx + 10, 158, fx + 24 + i * 6, 212, 2384, 224 + i * 7);
      line(iron[3], 1, fx + 10, 158, fx + 24 + i * 6, 212, 2384, 224 + i * 7);
    }
    // Opposing thumb bracing the inner rim of the hand.
    tendon(bone, 2304, 114, 9, 2324, 134, 8, 2314, 146, 6);
    box('#ebd9be', 2311, 144, 4, 3);
  },
  (p, t, f) => {
    const { box, oval, line } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    for (const [i, { x, y, eye }] of BANKS.entries()) {
      if (x < f.cam.x - 240 || x > f.cam.x + 620) continue;
      const m = shutterMotion(t, i, f.opts.reduceMotion);

      // 1. Living bloodshot iris/pupil tracking + wet eyelid blink behind the slats of eye-banks!
      if (eye && m.open > 0.08) {
        const [ex, ey] = eye;
        const px = ex + Math.round(m.pupil * 11);
        oval('#631b2c', px, ey, 12, 12);
        oval('#b84438', px, ey, 9, 9);
        oval(ink, px, ey, 5, 6);
        box('#ffebd2', px - 4, ey - 4, 3, 3);
        box('#ffca88', px + 3, ey + 2, 1, 2);
        // Wet blinking eyelids closing smoothly across the eyeball right before the slats slam shut!
        if (m.blink > 0.04) {
          const lidH = Math.round(m.blink * 21);
          box('#2b0f20', ex - 38, ey - 20, 76, lidH);
          box('#4d1c2e', ex - 36, ey - 20 + lidH - 2, 72, 2);
          box('#2b0f20', ex - 38, ey + 20 - lidH, 76, lidH);
        }
      }

      // 2. Six animated horizontal cast-iron louvre slats tilting open & shut in the rolling left-to-right wave!
      const slatH = Math.max(6, Math.round(22 - m.open * 14));
      for (let j = 0; j < 6; j++) {
        const sy = y - 134 + j * 24;
        if (sy + 24 < 0) continue;
        // Furnace heat glow pouring through the open gap when slats tilt open!
        if (m.open > 0.15 && !noFlash) {
          const gapH = Math.max(2, 22 - slatH);
          box(m.open > 0.65 ? '#ff944a44' : '#d9583833', x - 56, sy + slatH, 200, gapH);
        }
        box(ink, x - 57, sy, 202, slatH + 1);
        box(iron[0], x - 57, sy, 202, slatH);
        box(iron[2], x - 57, sy, 202, 3);
        box(iron[3], x - 56, sy, 200, 1);
        if (m.open > 0.35) box(rust, x - 56, sy + slatH - 1, 200, 1);
      }

      // 3. Hot furnace heat-whoosh streaks pouring outward when the wave opens this bank!
      if (m.whoosh >= 0 && !noDust) {
        const k = m.whoosh;
        const step = f.opts.particles === 'reduced' ? 2 : 1;
        for (let j = 0; j < 5; j += step) {
          const wx = Math.round(x - 36 + j * 42 + k * 14);
          const wy = Math.round(Math.max(18, y - 96 + (j % 3) * 28) + k * 18);
          box(k < 0.4 && !noFlash ? '#ffcf8688' : '#e07b4c66', wx, wy, 10 - Math.floor(k * 6), 2);
        }
      }

      // 4. Moving bone-and-brass tendon-pull balance weight on the left pulley.
      const wy = Math.round(y + 7 + m.pull * 9);
      box(ink, x - 74, wy - 1, 12, 6);
      box(bone[2], x - 73, wy, 10, 4);
      box(gold, x - 72, wy, 8, 1);

      // 5. Tension glint on the colossal far-right hand's control wires synced to Bank 5!
      if (i === 5 && m.open > 0.45 && !noFlash && f.cam.x + 480 > 2240) {
        line('#ffe6a8', 1, 2262, 158, 2276, 212);
        line('#ffe6a8', 1, 2292, 158, 2318, 212);
      }
    }
  },
  shutterSky,
);
