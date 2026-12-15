import { makeCanvas } from '../../../core/art.js';
import { room } from '../astra/world.js';
import { bone, iron, vein, pen } from '../astra/engraving.js';
import { spineMotion } from '../astra/spine.js';
import { sceneryOf } from '../../custom/art.js';

const ink = '#0d0917', deep = '#160f22', soot = '#21152b', rust = '#8f3f42', ember = '#e8824d', gold = '#f0be7a';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

// Abyssal blast-furnace cathedral sky: vaulted iron arches, glowing slag flues, distant skeletal gantries.
function overlookSky({ box, oval, line, shape }, w, h) {
  box('#140c1f', 0, 0, w, h);
  // Subtle vertical furnace glow bands growing hotter toward the depths.
  const bands = ['#1b1026', '#26142e', '#351a36', '#4a223c', '#632c42', '#7e3a46'];
  for (let i = 0; i < bands.length; i++) {
    const y0 = Math.floor((h * i) / bands.length);
    box(bands[i], 0, y0, w, h - y0);
  }
  // Towering Gothic blast-furnace bays across the background.
  for (let x = -40; x < w + 180; x += 188) {
    for (let y = 0; y < h; y += 310) {
      const heat = Math.min(1, (y + 150) / Math.max(320, h));
      // Recessed glowing furnace hearth behind pointed iron arch.
      box(heat > 0.55 ? '#8f3b43' : '#58253b', x + 28, y + 66, 112, 244);
      oval(heat > 0.55 ? '#c45e46' : '#7b3545', x + 84, y + 186, 48, 86);
      oval(heat > 0.65 ? '#e49257' : '#a84f48', x + 84, y + 218, 30, 52);
      // Gothic stone-and-iron arch spandrels framing the glowing flue.
      shape('#191024', x, y, x + 168, y, x + 168, y + 128, x + 136, y + 84, x + 84, y + 48, x + 32, y + 84, x, y + 128);
      line('#3a1f36', 2, x + 26, y + 126, x + 36, y + 82, x + 84, y + 48, x + 132, y + 82, x + 142, y + 126);
      // Heavy soot piers + iron flue-slats + distant ember-lit blast slits.
      box('#160e20', x - 12, y, 42, 310);
      box('#2a1830', x - 6, y, 6, 310);
      for (let j = y + 30; j < y + 295; j += 28) {
        box('#0e0917', x - 14, j, 46, 5);
        box('#47263c', x - 12, j + 1, 14, 1);
      }
      // Tall interior iron flue pipes with amber gauge-slits.
      for (const dx of [52, 84, 116]) {
        box('#1c1125', x + dx - 5, y + 58, 10, 252);
        box('#2d1931', x + dx - 3, y + 58, 2, 252);
        for (let j = y + 84; j < y + 296; j += 24) {
          box('#0d0916', x + dx - 7, j, 14, 4);
          if ((j + dx) % 48 === 0) box(heat > 0.5 ? '#eb9d5c' : '#b85b4a', x + dx - 1, j + 9, 2, 5);
        }
      }
      // Distant suspended catwalk & tiny hanging penance cages.
      const gy = y + 204;
      box('#130c1c', x, gy, 188, 5);
      line('#2f1a33', 1, x, gy - 12, x + 84, gy + 14, x + 188, gy - 14);
      for (const cx of [x + 42, x + 126]) {
        box('#130c1c', cx, gy + 5, 1, 18);
        box('#191024', cx - 3, gy + 23, 7, 11);
        box('#c76b4c', cx - 1, gy + 26, 3, 4);
      }
    }
  }
  // Jagged slag-crag silhouette ONLY along the very bottom abyssal horizon of the gulf.
  for (let x = -16; x < w + 180; x += 188) {
    shape('#130b1c', x, h - 38, x + 52, h - 18, x + 118, h - 34, x + 188, h - 46, x + 188, h, x, h);
    line('#4d273c', 1, x, h - 38, x + 52, h - 18, x + 118, h - 34, x + 188, h - 46);
  }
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
    } else if (ch === 'X') {
      for (let i = 0; i < 7; i++) {
        const u = Math.round((i * 4) / 6);
        box(color, cx + u, y + i, 1, 1);
        box(color, cx + 4 - u, y + i, 1, 1);
      }
      cx += 7;
    }
  }
}

// Hunched penitent chain-bearer / climber with varied hood/cage silhouette and scarred back.
function penitent({ box, oval, shape, line, tendon }, x, y, dir, scale, variant, palette = bone) {
  const s = (v) => Math.round(v * scale);
  const px = (dx) => x + dir * s(dx);
  const py = (dy) => y + s(dy);
  // Tattered lower rags & strained legs.
  line(ink, Math.max(2, s(5)), px(-18), py(-28), px(-10), py(-14), px(-16), py(-2));
  line(palette[1], Math.max(1, s(2)), px(-18), py(-28), px(-10), py(-14), px(-15), py(-3));
  line(ink, Math.max(2, s(5)), px(-6), py(-26), px(2), py(-12), px(-3), py(-2));
  line(palette[2], Math.max(1, s(2)), px(-6), py(-26), px(2), py(-12), px(-2), py(-3));
  // Bowed torso & scarred ribcage back.
  tendon(palette, px(-20), py(-32), Math.max(2, s(8)), px(-12), py(-50), Math.max(3, s(10)), px(2), py(-56), Math.max(2, s(7)));
  // Crimson iron yoke / flagellant spine ridge along the hunched back.
  tendon(vein, px(-25), py(-34), Math.max(1, s(3)), px(-18), py(-52), Math.max(2, s(4)), px(-4), py(-60), Math.max(1, s(3)));
  // Iron yoke collar & trailing rag cloak.
  shape('#1a1226', px(-26), py(-36), px(-14), py(-48), px(-4), py(-36), px(-22), py(-16), px(-30), py(-22));
  line('#3a253b', 1, px(-24), py(-34), px(-16), py(-44), px(-12), py(-24));
  // Head: variant 0 = tall crimson penitent capirote, 1 = iron penance-cage mask, 2 = hunched shrouded skull.
  if (variant === 0) {
    shape(ink, px(2), py(-52), px(14), py(-54), px(12), py(-66), px(-4), py(-84), px(-6), py(-62));
    shape('#5e1e31', px(3), py(-54), px(12), py(-55), px(10), py(-65), px(-3), py(-80), px(-4), py(-63));
    line('#9e3844', 1, px(10), py(-64), px(-2), py(-78));
    box(ink, px(8), py(-60), Math.max(2, s(4)), Math.max(1, s(2)));
  } else if (variant === 1) {
    oval(ink, px(8), py(-60), Math.max(3, s(9)), Math.max(4, s(10)));
    oval(iron[1], px(8), py(-60), Math.max(2, s(7)), Math.max(3, s(8)));
    for (let k = -4; k <= 4; k += 4) line(iron[3], 1, px(8 + k), py(-68), px(8 + k), py(-52));
    line(iron[2], Math.max(1, s(2)), px(1), py(-60), px(15), py(-60));
    box(ember, px(10), py(-61), Math.max(1, s(2)), Math.max(1, s(2)));
  } else {
    oval(ink, px(8), py(-59), Math.max(3, s(8)), Math.max(3, s(9)));
    oval(palette[2], px(9), py(-60), Math.max(2, s(6)), Math.max(2, s(7)));
    box(ink, px(11), py(-61), Math.max(2, s(4)), Math.max(1, s(3)));
    line(palette[3], 1, px(6), py(-66), px(12), py(-65));
  }
  // Straining arm pinned forward to the haul chain / rib brace.
  tendon(palette, px(-4), py(-52), Math.max(2, s(5)), px(10), py(-44), Math.max(1, s(4)), px(24), py(-50), Math.max(1, s(3)));
  oval(iron[0], px(24), py(-50), Math.max(2, s(4)));
  oval(iron[3], px(24), py(-50), Math.max(1, s(2)));
}

// Bake one of the 3 anatomical-industrial vertebral foramen hubs (crown bone, mid sinew, lower iron).
function makeHub(tier) {
  const c = makeCanvas(108, 108);
  const p = pen(c.getContext('2d'));
  const { box, oval, shape, line, wheel } = p;
  const cx = 54, cy = 54;
  // Outer bolted cast-iron housing ring.
  wheel(iron, cx, cy, 50);
  // Radial forged gusset brackets around the outer rim.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const x1 = cx + Math.cos(a) * 35, y1 = cy + Math.sin(a) * 35;
    const x2 = cx + Math.cos(a) * 49, y2 = cy + Math.sin(a) * 49;
    line(ink, 5, x1, y1, x2, y2);
    line(iron[2], 2, x1, y1, x2, y2);
    box(iron[3], x2 - 1, y2 - 1, 2, 2);
  }
  // Deep dark vertebral foramen cavity.
  oval(ink, cx, cy, 33, 33);
  oval('#090612', cx, cy, 29, 29);

  if (tier === 0) {
    // Upper Crown (j = 0..2): cracked bone-ring socket holding a hollow weeping reliquary cranium.
    oval(bone[0], cx, cy, 31, 31);
    oval(bone[1], cx, cy, 28, 28);
    oval(ink, cx, cy, 23, 23);
    // Iron crown spikes pinned into the bone rim.
    for (const a of [-2.4, -1.9, -1.24, -0.74]) {
      line(iron[3], 1, cx + Math.cos(a) * 21, cy + Math.sin(a) * 21, cx + Math.cos(a) * 36, cy + Math.sin(a) * 36);
    }
    // Weeping penitent skull inside the foramen.
    shape(bone[0], cx - 14, cy - 10, cx - 8, cy - 18, cx + 8, cy - 18, cx + 14, cy - 10, cx + 11, cy + 8, cx + 6, cy + 17, cx - 6, cy + 17, cx - 11, cy + 8);
    shape(bone[2], cx - 12, cy - 9, cx - 7, cy - 16, cx + 7, cy - 16, cx + 12, cy - 9, cx + 9, cy + 6, cx + 5, cy + 14, cx - 5, cy + 14, cx - 9, cy + 6);
    shape(bone[3], cx - 9, cy - 11, cx - 4, cy - 15, cx + 4, cy - 15, cx + 8, cy - 11, cx + 4, cy - 6, cx - 5, cy - 6);
    // Iron visor clamp nailed across the hollow sockets.
    box(ink, cx - 15, cy - 6, 30, 8);
    box(iron[2], cx - 14, cy - 5, 28, 5);
    box(iron[3], cx - 13, cy - 5, 26, 1);
    for (const dx of [-11, 10]) box(gold, dx + cx, cy - 3, 2, 2);
    // Dark weeping tears & gaping broken-toothed jaw.
    for (const dx of [-6, 5]) line(vein[2], 2, cx + dx, cy + 2, cx + dx - 1, cy + 11);
    box(ink, cx - 6, cy + 7, 12, 8);
    for (let tx = -5; tx <= 5; tx += 3) {
      box(bone[3], cx + tx, cy + 7, 2, tx === 1 ? 1 : 3);
      box(bone[2], cx + tx, cy + 13, 2, 2);
    }
  } else if (tier === 1) {
    // Mid Shaft (j = 3..5): flayed crimson sinew bursting through split cast-iron clamps.
    oval(vein[0], cx, cy, 29, 29);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      line(vein[1], 5, cx + Math.cos(a) * 26, cy + Math.sin(a) * 26, cx + Math.cos(a + 0.6) * 9, cy + Math.sin(a + 0.6) * 9);
      line(vein[3], 1, cx + Math.cos(a) * 24, cy + Math.sin(a) * 24, cx + Math.cos(a + 0.5) * 10, cy + Math.sin(a + 0.5) * 10);
    }
    // Split iron jaws pinned over the pulsating marrow cavity.
    oval(ink, cx, cy, 13, 15);
    for (const d of [-1, 1]) {
      shape(iron[0], cx + d * 12, cy - 22, cx + d * 26, cy - 16, cx + d * 26, cy + 16, cx + d * 12, cy + 22, cx + d * 7, cy + 10, cx + d * 7, cy - 10);
      line(iron[3], 1, cx + d * 8, cy - 10, cx + d * 8, cy + 10);
      for (const dy of [-8, 0, 8]) box(bone[3], cx + d * 6 - (d < 0 ? 2 : 0), cy + dy, 3, 2);
    }
  } else {
    // Lower Furnace Tier (j = 6..9): heavy riveted cast-iron flue shutter with molten ember core.
    oval('#261322', cx, cy, 27, 27);
    oval('#5c2330', cx, cy, 19, 19);
    oval('#9e3b38', cx, cy, 11, 11);
    // Slatted iron louvres bolted across the furnace aperture.
    for (let dy = -20; dy <= 20; dy += 8) {
      box(ink, cx - 26, cy + dy - 1, 52, 5);
      box(iron[1], cx - 25, cy + dy, 50, 3);
      box(iron[3], cx - 24, cy + dy, 48, 1);
    }
    box(ink, cx - 4, cy - 27, 8, 54);
    box(iron[2], cx - 2, cy - 26, 4, 52);
    oval(iron[3], cx, cy, 5);
    oval(ink, cx, cy, 2);
  }
  return c;
}

// Bake one of the 3 bowed vertebral rib pairs (with cartilage notches, iron clamps, and hanging chains).
function makeRibs(r, spread, tier) {
  const c = makeCanvas(440, 232);
  const brush = pen(c.getContext('2d'));
  const { box, line, tendon, shape } = brush;
  const ox = 220, oy = 158;
  for (const d of [-1, 1]) {
    // Upper primary cathedral rib sweeping up and outward.
    tendon(r, ox, oy, 33, ox + d * spread, oy - 50, 22, ox + d * (spread + 56), oy - 134, 10);
    // Deep shadow engraving & costal groove along lower rib edge.
    line(ink, 4, ox + d * 24, oy + 22, ox + d * (spread + 6), oy - 30, ox + d * (spread + 52), oy - 118);
    line(r[3], 1, ox + d * 18, oy - 18, ox + d * (spread - 6), oy - 64, ox + d * (spread + 44), oy - 132);
    // Fractured rib seams and cast-iron reinforcement straps bolted around each rib.
    for (const [rx, ry, rw] of [[spread * 0.56, -24, 24], [spread * 0.94, -52, 20]]) {
      const bx = ox + d * rx, by = oy + ry;
      line(ink, 8, bx - d * 5, by - rw, bx + d * 5, by + rw);
      line(iron[1], 5, bx - d * 5, by - rw, bx + d * 5, by + rw);
      line(iron[3], 1, bx - d * 6, by - rw + 2, bx + d * 4, by + rw - 2);
      box(gold, bx, by - 4, 2, 2);
      box(gold, bx, by + 6, 2, 2);
    }
    // Lower iron counter-rib / tension brace.
    tendon(iron, ox, oy + 32, 21, ox + d * spread, oy - 14, 13, ox + d * (spread + 36), oy - 44, 6);
    // Stretched intercostal crimson tendons / torn furnace membrane between upper & lower ribs.
    if (tier < 2) {
      for (let k = 0; k < 4; k++) {
        const u = ox + d * (44 + k * 24);
        line(vein[0], 3, u, oy - 10 - k * 9, u + d * 6, oy + 14 - k * 8);
        line(vein[2], 1, u, oy - 10 - k * 9, u + d * 5, oy + 12 - k * 8);
      }
    }
    // Hammered iron climbing pegs along the outer rib curve (BIBLE human trace).
    for (let k = 0; k < 3; k++) {
      const px = ox + d * (spread - 12 + k * 14), py = oy - 48 - k * 24;
      box(ink, px - 2, py - 2, 7, 5);
      box(iron[3], px - 1, py - 1, 5, 2);
    }
    // Hanging tension chain under the outer rib tip.
    const cx = ox + d * (spread + 10);
    for (let cy = oy - 6; cy < oy + 52; cy += 7) {
      box(ink, cx - 2, cy, 4, 6);
      box(iron[2], cx - 1, cy + 1, 2, 4);
    }
    shape(iron[0], cx - 5, oy + 52, cx + 5, oy + 52, cx, oy + 62);
  }
  return c;
}

export default room(
  (p) => {
    const { g, box, line, shape, tendon, post } = p;
    const hubs = [makeHub(0), makeHub(1), makeHub(2)];
    const ribs = [makeRibs(bone, 118, 0), makeRibs(vein, 130, 1), makeRibs(iron, 144, 2)];

    // Twin heavy cathedral guide columns framing the spine shaft (x = 960..1440).
    for (const x of [1006, 1372]) {
      post(iron, x, 0, 26, 2530);
      // Recessed gothic flue channels and bolted climbing rungs down the columns.
      for (let y = 32; y < 2500; y += 64) {
        box(ink, x + 7, y, 12, 34);
        box('#24152b', x + 9, y + 2, 8, 30);
        box(iron[3], x + 8, y + 1, 1, 30);
        box(rust, x + 15, y + 4, 1, 22);
      }
    }

    // Twin taut hoist cables running the entire 10-cell height of the shaft.
    for (const cx of [1046, 1356]) {
      box(ink, cx - 2, 0, 5, 2560);
      box(iron[2], cx - 1, 0, 2, 2560);
      box(iron[3], cx - 1, 0, 1, 2560);
    }

    // B8 vertebral foramen shutter portal arch on the left wall of cell 3 (y = 1004..1076).
    shape(iron[0], 960, 994, 1008, 1008, 1008, 1078, 960, 1084);
    box(ink, 960, 1008, 34, 66);
    for (let ry = 1012; ry <= 1068; ry += 11) {
      box(iron[2], 962, ry, 28, 3);
      box(gold, 984, ry, 2, 2);
    }
    line(iron[3], 2, 962, 998, 1004, 1010, 1004, 1074);

    // Ten colossal stacked vertebrae descending from bleached ossuary crown (j=0) to cast-iron foundry base (j=9).
    for (let j = 0; j < 10; j++) {
      const y = 101 + j * 264;
      const x = 1191 + Math.round(Math.sin(j * 0.9) * 54);
      const nx = 1191 + Math.round(Math.sin((j + 1) * 0.9) * 54);
      const tier = j < 3 ? 0 : j < 6 ? 1 : 2;
      const r = tier === 0 ? bone : tier === 1 ? vein : iron;

      // Bowed cathedral ribs & vertical hoist struts.
      g.drawImage(ribs[tier], x - 220, y - 158);
      for (const d of [-1, 1]) {
        const a = x + d * (tier === 0 ? 118 : tier === 1 ? 130 : 144);
        line(ink, 5, a, y - 58, a, y - 214);
        line(iron[2], 2, a - 1, y - 58, a - 1, y - 214);
        if (j % 2 === 1) penitent(p, a - d * 36, y - 52, d, 0.78, (j + (d > 0 ? 1 : 0)) % 3, tier === 0 ? bone : iron);
      }

      // Sculpted vertebral column stem linking vertebra j to j+1.
      tendon(r, x, y, 45, x - 6, y + 98, 30, nx, y + 260, 42);
      // Engraved spinal chevrons, iron clamp bands, and dripping soot/sinew.
      for (let i = 0; i < 4; i++) {
        const b = y + 56 + i * 19;
        line(ink, 7, x - 34, b, x, b + 11, x + 28, b);
        line(r[0], 4, x - 33, b, x, b + 10, x + 27, b);
        line(r[3], 1, x - 31, b - 2, x, b + 8, x + 25, b - 2);
      }
      // Flayed arterial/nerve cord bundles hanging between mid & upper vertebrae.
      if (j === 1 || j === 3 || j === 5 || j === 7) {
        for (let i = 0; i < 4; i++) {
          tendon(vein, x - 26 + i * 12, y + 28, 4, x - 36 + i * 15, y + 98, 5, x - 14 + i * 10, y + 162, 3);
        }
      }
      // Reliquary foramen hub centered on the vertebra.
      g.drawImage(hubs[tier], x - 54, y - 54);

      // Numbered cast-iron vertebra plaque (I..X) & chalk height marks on the left guide column.
      const py = y - 14;
      box(ink, 1003, py, 32, 16);
      box(iron[1], 1005, py + 2, 28, 12);
      box(iron[3], 1005, py + 2, 28, 1);
      box(rust, 1005, py + 13, 28, 1);
      drawRoman(p, 1011, py + 5, ROMAN[j], gold);
      // Chalk height tally marks scratched by climbers below alternate plaques.
      if (j % 2 === 0) {
        for (let t = 0; t < 4; t++) box('#d8ccb2', 1009 + t * 3, py + 20, 1, 6);
        line('#d8ccb2', 1, 1008, py + 25, 1020, py + 20);
      }
    }
  },
  (p, t, f) => {
    const { box, line, oval } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = spineMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    // 1. Creeping hoist-chain cleats along the shaft cables inside the current viewport.
    const camY0 = Math.max(0, Math.floor(f.cam.y) - 32);
    const camY1 = Math.min(2560, Math.ceil(f.cam.y + 290));
    if (f.cam.x + 480 > 960) {
      const off = ((m.hoist % 64) + 64) % 64;
      for (const cx of [1046, 1356]) {
        const start = Math.floor(camY0 / 64) * 64 + Math.round(off);
        for (let y = start; y < camY1; y += 64) {
          if (y < 16 || y > 2536) continue;
          box(ink, cx - 5, y - 3, 10, 7);
          box(iron[3], cx - 4, y - 2, 8, 2);
          box(rust, cx - 3, y + 1, 6, 2);
        }
      }

      // 2. Flexing marrow/furnace glow inside visible vertebral foramen hubs + iron knock gleam.
      for (let j = 0; j < 10; j++) {
        const y = 101 + j * 264;
        if (y + 60 < camY0 || y - 60 > camY1) continue;
        const x = 1191 + Math.round(Math.sin(j * 0.9) * 54);
        const shift = Math.round(m.flex * 2);
        if (j >= 6) {
          // Furnace core breathing behind lower iron louvres.
          const glow = noFlash ? 0.4 : 0.3 + m.furnace * 0.55;
          box(glow > 0.62 ? '#ffae5c' : '#e0633f', x - 8, y - 3 + shift, 16, 2);
          box('#f28549', x - 14, y + 5 + shift, 28, 2);
        } else if (j >= 3) {
          // Pulsing visceral crimson marrow tucked deep behind the split iron jaw teeth.
          oval(m.flex > 0.5 ? '#b82c3d' : '#731c30', x, y + shift, 5, 8);
          box('#531325', x - 2, y - 5 + shift, 2, 10);
          box('#df685c', x + 1, y - 4 + shift, 2, 5);
          for (const d of [-1, 1]) {
            for (const dy of [-8, 0, 8]) box(bone[3], x + d * 6 - (d < 0 ? 2 : 0), y + dy, 3, 2);
          }
        } else {
          // Subtle flexing tendon highlight under crown weeping skull.
          box(m.flex > 0.5 ? '#c74348' : '#7a2538', x - 3, y + 10 + shift, 6, 3);
        }
        // Brief copper stop-pin gleam when the spine locks on knock.
        if (!noFlash && m.knock > 0.15) {
          for (const d of [-1, 1]) {
            box(gold, x + d * 36 - 1, y - 2, 3, 5);
            box('#fff0c2', x + d * 36, y - 1, 1, 3);
          }
        }
      }

      // 3. Rising foundry embers + extra cinder burst shaken loose on each iron knock.
      if (!noDust) {
        const step = f.opts.particles === 'reduced' ? 2 : 1;
        for (let i = 0; i < 14; i += step) {
          const ex = 1018 + ((i * 139 + Math.round(Math.sin(t * 0.7 + i) * 9)) % 344);
          const ey = f.cam.y + 270 - ((i * 67 + Math.round(t * 24)) % 270);
          box(i % 3 === 0 ? gold : ember, ex, ey, 1, i % 4 === 0 ? 3 : 2);
        }
        if (m.spark >= 0 && !noFlash) {
          const k = m.spark;
          for (let i = 0; i < 10; i += step) {
            const sx = 1040 + ((i * 83) % 300) + Math.round(Math.sin(i * 2.1) * k * 14);
            const sy = Math.round(f.cam.y + ((i * 41) % 210) + k * k * 56);
            box(k < 0.45 ? '#ffe3a3' : ember, sx, sy, 2, 2);
          }
        }
      }
    }

    // 4. Flickering jagged pixel flames in the iron braziers on the bottom overlook bridge.
    if (f.cam.y + 270 >= 2448) {
      for (const bx of [62, 389, 829, 1109]) {
        if (bx < f.cam.x - 24 || bx > f.cam.x + 504) continue;
        const fl = noFlash ? 0 : Math.round((m.furnace - 0.5) * 3);
        const wv = noFlash ? 0 : Math.round(Math.sin(t * 7 + bx) * 2);
        // Sculpted jagged pixel fire tongues rather than round domes.
        p.shape('#c43d2c', bx - 7, 2556, bx - 5, 2549 - fl, bx - 2, 2552, bx + wv, 2544 - fl * 2, bx + 3, 2551, bx + 6, 2548 - fl, bx + 7, 2556);
        p.shape(ember, bx - 5, 2556, bx - 3, 2551 - fl, bx + wv, 2547 - fl, bx + 3, 2552, bx + 5, 2556);
        p.shape('#ffe8a8', bx - 3, 2556, bx + Math.round(wv * 0.5), 2551 - Math.max(0, fl), bx + 3, 2556);
        if (!noDust && !f.opts.reduceMotion) {
          const sy = 2542 - Math.round((t * 18 + bx) % 20);
          box(gold, bx + Math.round(Math.sin(t * 3 + bx) * 3), sy, 1, 2);
        }
      }
      // Subtle chain shudder along the catwalk on knock.
      if (!noFlash && m.knock > 0.25) {
        line('#e8a366', 1, 74, 2588, 224, 2595, 360, 2600);
      }
    }
  },
  overlookSky,
  (p) => {
    const { box, oval, shape, line, post, wheel } = p;
    // Heavy cathedral cast-iron viaduct piers crossing the furnace gulf (leaving x >= 1130 open for the Spine base).
    for (const x of [51, 378, 818, 1098]) {
      post(iron, x, 2448, 22, 265);
      // Gothic lancet cutout & riveted pedestal collar on each pier.
      box(ink, x + 6, 2472, 10, 44);
      box('#2a172e', x + 8, 2475, 6, 38);
      box(iron[3], x + 7, 2474, 1, 38);
      // Iron brazier basket mounted on bracket at y = 2558.
      box(ink, x - 3, 2556, 28, 10);
      shape(iron[1], x - 1, 2556, x + 23, 2556, x + 19, 2566, x + 3, 2566);
      for (let k = 2; k <= 20; k += 4) box(ember, x + k, 2558, 2, 4);
      box(iron[3], x - 2, 2556, 26, 2);
      // Heavy spoked tension-winch wheel at bridge level.
      wheel(iron, x + 11, 2602, 24);
      box(rust, x + 6, 2600, 10, 4);
    }

    // Main suspension deck girder & sagging catenary chains across the furnace gulf.
    line(ink, 10, 62, 2602, 389, 2632, 829, 2602, 1109, 2628);
    line(iron[1], 6, 62, 2602, 389, 2632, 829, 2602, 1109, 2628);
    line(iron[3], 1, 62, 2599, 389, 2629, 829, 2599, 1109, 2625);
    // Secondary sagging underside chain & lattice truss with rivet plates.
    for (let i = 0; i < 34; i++) {
      const gx = 72 + i * 30;
      const gy = gx < 389 ? 2604 + Math.round(((gx - 62) * 28) / 327)
        : gx < 829 ? 2632 - Math.round(((gx - 389) * 30) / 440)
        : 2602 + Math.round(((gx - 829) * 24) / 280);
      line(ink, 4, gx, gy + 2, gx + 15, gy + 36, gx + 30, gy + 2);
      line(iron[1], 2, gx, gy + 2, gx + 15, gy + 36, gx + 30, gy + 2);
      box(iron[2], gx - 2, gy + 8, 5, 5);
      box(gold, gx - 1, gy + 9, 2, 2);
      if (i % 4 === 1) {
        // Hanging soot-stained inspection chain dangling into the furnace abyss.
        for (let cy = gy + 36; cy < gy + 64; cy += 6) {
          box(ink, gx + 14, cy, 3, 5);
          box(iron[2], gx + 15, cy + 1, 1, 3);
        }
      }
    }

    // Overhead haul-chain & 7 distinct hunched penitent chain-bearers trudging toward the Spine.
    line(ink, 4, 74, 2588, 224, 2595, 376, 2601);
    line(iron[2], 2, 74, 2588, 224, 2595, 376, 2601);
    for (let i = 0; i < 7; i++) {
      const px = 104 + i * 38;
      const py = 2605 + Math.round(i * 3.5);
      penitent(p, px, py, 1, 0.48 + (i % 3) * 0.03, i % 3, i % 2 === 0 ? bone : iron);
    }

    // Human trace (BIBLE.md): hammered iron peg anchored directly into the left pier with a dented worker's helmet tied as a memorial.
    box(ink, 71, 2528, 15, 5);
    box(iron[3], 72, 2529, 13, 2);
    box(gold, 72, 2529, 2, 2);
    line('#8c7a6b', 1, 83, 2532, 83, 2546);
    // Dented tin worker's helmet hanging crooked on the cord.
    oval(ink, 84, 2551, 8, 6);
    oval('#685f6b', 84, 2550, 6, 4);
    box('#9d9392', 80, 2547, 5, 2);
    box(ink, 75, 2552, 18, 3);
    box('#8a7e82', 76, 2552, 16, 1);
    box(rust, 85, 2549, 3, 2);
    // Faded chalk height-marks beside the left pier.
    for (let i = 0; i < 4; i++) box('#d8ccb2', 56, 2576 + i * 5, 9 - (i % 2) * 3, 1);
  },
);
