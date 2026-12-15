import { room } from '../astra/world.js';
import { iron, bone, vein } from '../astra/engraving.js';
import { gearMotion } from '../astra/gears.js';
import { sceneryOf } from '../../custom/art.js';

const ink = '#0c0815', rust = '#8f3f42', brass = '#cc8e52', gold = '#f0c47a', ember = '#e87644';

const gears = [
  [266, 111, 94],
  [570, 30, 173],
  [885, 214, 154],
  [1192, 44, 152],
  [1512, 256, 196],
  [1875, 78, 187],
  [2210, 237, 134],
];

// Pinch-points where adjacent giant gears mesh (for enamel-grind spark showers on each 1.5s clunk).
const pinches = [
  [392, 92],
  [736, 136],
  [1044, 132],
  [1352, 150],
  [1696, 166],
  [2052, 154],
];

// Deep clockwork foundry vault sky: vaulted blast arches, distant silhouette cogs, glowing transmission pit below.
function gearSky({ box, oval, line, shape }, w, h) {
  box('#130b1d', 0, 0, w, h);
  for (let x = -28; x < w + 180; x += 164) {
    box('#3d1c32', x + 20, 24, 108, h - 24);
    oval('#702c3d', x + 74, 156, 48, 94);
    oval('#b34f44', x + 74, 206, 30, 56);
    oval('#de824e', x + 74, 238, 18, 32);
    // Distant recessed iron cog silhouette in the smoky background vault.
    const cy = (Math.floor(x / 164) % 2) ? 104 : 186;
    oval('#1d1126', x + 74, cy, 46);
    oval('#2f1933', x + 74, cy, 36);
    oval('#1d1126', x + 74, cy, 24);
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5;
      box('#1d1126', x + 74 + Math.cos(a) * 44 - 4, cy + Math.sin(a) * 44 - 4, 8, 8);
    }
    // Pointed Gothic cast-iron arch spandrels & flue piers.
    shape('#150d20', x, 0, x + 148, 0, x + 148, 96, x + 116, 48, x + 74, 16, x + 32, 48, x, 96);
    line('#381d34', 2, x + 20, 96, x + 32, 48, x + 74, 16, x + 116, 48, x + 128, 96);
    box('#120a1b', x - 16, 0, 36, h);
    box('#28162e', x - 10, 0, 3, h);
    for (let y = 52; y < h - 20; y += 34) {
      box('#0d0815', x - 18, y, 40, 4);
      if ((y + x) % 68 === 0) box('#e08a52', x + 2, y + 10, 2, 5);
    }
  }
  shape('#100918', 0, h - 26, w * 0.25, h - 14, w * 0.55, h - 30, w * 0.85, h - 16, w, h - 26, w, h, 0, h);
}

// Distinct Blasphemous penitent crank-stoker (varied hood / iron penance cage / weeping blindfold).
function gearStoker({ box, oval, shape, line, tendon }, x, y, dir, scale, variant) {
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
    const bx = Math.min(px(5), px(19)), bw = Math.abs(px(19) - px(5));
    box(ink, bx, py(-69), Math.max(4, bw), Math.max(2, s(4)));
    box(iron[3], bx + 1, py(-68), Math.max(3, bw - 2), Math.max(1, s(2)));
    line(vein[2], 1, px(13), py(-65), px(13), py(-58));
  }
  tendon(bone, px(-4), py(-60), Math.max(2, s(6)), px(13), py(-50), Math.max(2, s(5)), px(32), py(-57), Math.max(1, s(4)));
  oval(iron[0], px(32), py(-57), Math.max(2, s(5)));
  oval(iron[3], px(32), py(-57), Math.max(1, s(2)));
}

// Weeping iron-visored reliquary cranium hub bolted into the center of hero gears (j = 0, 3, 6).
function reliquaryHub({ box, oval, shape, line, wheel }, x, y, hr) {
  wheel(iron, x, y, hr);
  oval(ink, x, y, Math.round(hr * 0.72));
  oval('#160d20', x, y, Math.round(hr * 0.62));
  if (hr >= 22) {
    // Sculpted gaunt skull bolted behind an iron blindfold clamp.
    const sw = Math.round(hr * 0.42), sh = Math.round(hr * 0.48);
    shape(bone[0], x - sw, y - Math.round(sh * 0.5), x - Math.round(sw * 0.5), y - sh, x + Math.round(sw * 0.5), y - sh, x + sw, y - Math.round(sh * 0.5), x + Math.round(sw * 0.7), y + Math.round(sh * 0.7), x - Math.round(sw * 0.7), y + Math.round(sh * 0.7));
    shape(bone[2], x - sw + 2, y - Math.round(sh * 0.45), x - Math.round(sw * 0.45), y - sh + 2, x + Math.round(sw * 0.45), y - sh + 2, x + sw - 2, y - Math.round(sh * 0.45), x + Math.round(sw * 0.55), y + Math.round(sh * 0.55), x - Math.round(sw * 0.55), y + Math.round(sh * 0.55));
    box(ink, x - sw - 2, y - 4, sw * 2 + 4, 7);
    box(iron[2], x - sw - 1, y - 3, sw * 2 + 2, 4);
    box(iron[3], x - sw, y - 3, sw * 2, 1);
    for (const d of [-1, 1]) {
      box(gold, x + d * (sw - 2) - 1, y - 2, 2, 2);
      line(vein[2], 1, x + d * Math.round(sw * 0.4), y + 3, x + d * Math.round(sw * 0.4), y + Math.round(sh * 0.5));
    }
    box(ink, x - 4, y + 5, 8, 5);
    for (let tx = -3; tx <= 3; tx += 2) box(bone[3], x + tx, y + 5, 1, 2);
  } else {
    oval(brass, x, y, Math.round(hr * 0.35));
    oval(ink, x, y, Math.max(2, Math.round(hr * 0.16)));
  }
}

export default room(
  (p) => {
    const { box, wheel, line, oval, shape, tendon } = p;

    // 1. Seven colossal interlocking anatomical spur gears across all 5 cells.
    for (const [j, [x, y, r]] of gears.entries()) {
      // Dark recessed inner rim well so the bent bone/tendon arm-spokes pop sharply.
      wheel(iron, x, y, r);
      oval(ink, x, y, Math.round(r * 0.84));
      oval('#130c1e', x, y, Math.round(r * 0.79));

      // 26 beveled cast-iron gear teeth around the perimeter (with 1 shattered broken tooth in Cell 2: j === 3, i === 6!).
      for (let i = 0; i < 26; i++) {
        const a = ((i + j * 0.5) * Math.PI) / 13;
        const c = Math.cos(a), s = Math.sin(a);
        const broken = j === 3 && i === 6;
        if (broken) {
          // BIBLE.md: a broken tooth — jagged sheared stub, bent iron rebar & snagged crimson tendon!
          line(ink, 18, x + c * r * 0.94, y + s * r * 0.94, x + c * r * 1.01, y + s * r * 1.01);
          line(rust, 8, x + c * r * 0.96, y + s * r * 0.96, x + c * r * 1.02, y + s * r * 1.02);
          line(iron[3], 2, x + c * r * 0.98, y + s * r * 0.98, x + c * r * 1.06 - s * 4, y + s * r * 1.06 + c * 4);
          tendon(vein, x + c * r * 0.97, y + s * r * 0.97, 4, x + c * r * 1.07 + s * 6, y + s * r * 1.07 - c * 6, 2);
        } else {
          line(ink, 20, x + c * r * 0.95, y + s * r * 0.95, x + c * r * 1.09, y + s * r * 1.09);
          line(iron[1], 14, x + c * r * 0.95, y + s * r * 0.95, x + c * r * 1.08, y + s * r * 1.08);
          line(iron[2], 7, x + c * r * 0.96, y + s * r * 0.96, x + c * r * 1.07, y + s * r * 1.07);
          line(iron[3], 2, x + c * r * 0.97 - s * 3, y + s * r * 0.97 + c * 3, x + c * r * 1.07 - s * 3, y + s * r * 1.07 + c * 3);
        }
        // 13 bent anatomical bone/tendon arm-spokes pinned inside the wheel rim.
        if (i % 2 === 0) {
          const sp = j % 2 ? vein : bone;
          const mx = x + c * r * 0.61 - s * 18, my = y + s * r * 0.61 + c * 18;
          tendon(sp, x + c * r * 0.28, y + s * r * 0.28, 9, mx, my, 7, x + c * r * 0.8, y + s * r * 0.8, 5);
          // Bolted iron elbow-clamp on every bone/tendon spoke!
          oval(ink, mx, my, 6);
          oval(iron[2], mx, my, 4);
          box(gold, mx - 1, my - 1, 2, 2);
        }
      }

      // Outer rim rivet-ring & visceral crimson arterial lacing on gears 2, 4, 5.
      for (let i = 0; i < 13; i++) {
        const a = (i * Math.PI * 2) / 13;
        const rx = x + Math.cos(a) * r * 0.83, ry = y + Math.sin(a) * r * 0.83;
        oval(ink, rx, ry, 5);
        oval(iron[3], rx, ry, 3);
        box(gold, rx - 1, ry - 1, 1, 1);
      }
      if (j === 2 || j === 4 || j === 5) {
        for (let i = 0; i < 7; i++) {
          const a = i * 0.91;
          line(vein[0], 7, x + Math.sin(a) * r * 0.68, y + Math.cos(a) * r * 0.68, x + Math.sin(a + 0.43) * r * 0.64, y + Math.cos(a + 0.43) * r * 0.64);
          line(vein[2], 2, x + Math.sin(a) * r * 0.68, y + Math.cos(a) * r * 0.68, x + Math.sin(a + 0.43) * r * 0.64, y + Math.cos(a + 0.43) * r * 0.64);
        }
      }

      // Reliquary hub (weeping iron-visored skull on hero gears 0, 3, 6; spoked brass escapement on 1, 2, 4, 5).
      const hr = Math.round(r * 0.27);
      if (j === 0 || j === 3 || j === 6) reliquaryHub(p, x, y, hr);
      else {
        wheel(iron, x, y, hr);
        oval(ink, x, y, Math.round(hr * 0.65));
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          line(brass, 2, x, y, x + Math.cos(a) * hr * 0.62, y + Math.sin(a) * hr * 0.62);
        }
        oval(iron[0], x, y, Math.round(hr * 0.28));
        oval(gold, x, y, Math.round(hr * 0.14));
      }
    }

    // 2. Dark riveted gum-rubber drive belt crossing the middle transmission bay (kept cleanly above the spike tips).
    line(ink, 14, 570, 208, 885, 198, 1192, 186, 1512, 206, 1875, 194);
    line('#231829', 10, 570, 208, 885, 198, 1192, 186, 1512, 206, 1875, 194);
    line('#3f293d', 2, 570, 204, 885, 194, 1192, 182, 1512, 202, 1875, 190);
    for (let bx = 600; bx < 1850; bx += 42) {
      const by = bx < 885 ? 206 : bx < 1192 ? 192 : bx < 1512 ? 196 : 200;
      box(iron[2], bx, by - 4, 4, 8);
      box(gold, bx + 1, by - 2, 2, 2);
    }

    // 3. Human Traces (BIBLE.md):
    // (a) A worn worker's iron-toed leather boot caught long ago in the drive belt (Cell 1, x = 758, y = 186..218).
    shape(ink, 746, 186, 766, 182, 770, 202, 782, 204, 784, 215, 750, 216, 746, 204);
    shape('#52353b', 748, 188, 764, 185, 768, 204, 779, 206, 780, 212, 752, 213, 749, 203);
    shape(iron[2], 772, 205, 781, 206, 781, 212, 772, 212);
    box(iron[3], 774, 206, 5, 2);
    // Frayed bootlace & dark dried crimson smear on the belt beside it.
    line('#c4b49a', 1, 764, 190, 772, 195, 770, 200);
    box(vein[1], 742, 206, 12, 4);

    // (b) A tiny braided bone-and-brass charm tied to the Cell 2 ceiling anchor column (col 74 row 7 -> x = 1192, y = 128).
    line('#c4b49a', 1, 1208, 126, 1212, 138, 1210, 146);
    oval(ink, 1210, 149, 5, 5);
    oval(brass, 1210, 149, 3, 3);
    box('#fff0b5', 1209, 148, 2, 2);

    // 4. Three distinct Blasphemous penitent crank-stokers + warm brass lamp over far-right Module pickup (2320, 192).
    gearStoker(p, 126, 255, 1, 1.32, 0);
    gearStoker(p, 433, 250, 1, 1.12, 1);
    gearStoker(p, 2309, 205, -1, 1.0, 2);
    // Shielded brass inspection lamp mounted cleanly under the plank above the far-right module ledge (x = 2320, y = 192).
    line(ink, 2, 2320, 117, 2320, 125);
    shape(ink, 2310, 125, 2330, 125, 2334, 132, 2306, 132);
    shape(iron[2], 2312, 126, 2328, 126, 2331, 131, 2309, 131);
    box(gold, 2315, 131, 10, 2);
  },
  (p, t, f) => {
    const { box, line, oval } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = gearMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    // 1. Stepped heavy gear escapement hands (1.5s main meter) + 4x faster secondary brass escapement ticks!
    for (const [i, [x, y, r]] of gears.entries()) {
      if (x < f.cam.x - 210 || x > f.cam.x + 690) continue;
      const dir = i % 2 ? -1 : 1;
      const a = dir * m.angle;
      const sa = -dir * m.subAngle;
      const len = Math.round(r * 0.24);
      line(ink, 5, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
      line(m.clunk > 0.3 && !noFlash ? '#ffe8a8' : bone[3], 2, x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
      // Fast secondary escapement indicator tick at 4x rate.
      const slen = Math.round(r * 0.14);
      line(brass, 1, x, y, x + Math.cos(sa) * slen, y + Math.sin(sa) * slen);
      // Ratchet pawl flash on tooth clunk.
      if (!noFlash && m.clunk > 0.25) {
        box(gold, x - 3, Math.max(18, y - Math.round(r * 0.27) - 3), 6, 3);
      }
    }

    // 2. Enamel-grind spark showers bursting from meshing gear pinch-points on every 1.5s clunk!
    if (m.sparks >= 0 && !noDust && !noFlash) {
      const k = m.sparks;
      const step = f.opts.particles === 'reduced' ? 2 : 1;
      for (const [px, py] of pinches) {
        if (px < f.cam.x - 32 || px > f.cam.x + 512) continue;
        if (k < 0.28) oval('#ffae5855', px, py, 9, 7);
        for (let i = 0; i < 6; i += step) {
          const side = i % 2 ? 1 : -1;
          const sx = Math.round(px + side * k * (14 + (i % 3) * 10));
          const sy = Math.round(py - Math.sin(k * Math.PI) * 8 + k * k * (26 + (i % 4) * 10));
          box(k < 0.4 ? '#fff4c4' : ember, sx, sy, 2, 2);
        }
      }
    }
  },
  gearSky,
);
