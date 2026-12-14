import { room } from '../astra/world.js';
import { iron, bone, vein, salt, sack } from '../astra/engraving.js';
import { sluiceMotion } from '../astra/sluice.js';
import { sceneryOf } from '../../custom-art.js';

const ink = '#0c0816', rust = '#8f3f42', brass = '#cc8e52', gold = '#f0c27a', ember = '#e87644';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const GATE_X = [312, 266, 194, 351, 288, 209, 325];

// 7-cell vertical crossfade sky: cold Intake blue-grey at top (under A2) warming smoothly into molten furnace glow at the bottom,
// with a towering bolted thick-glass inspection chute running down the center!
function sluiceSky({ box, oval, line, shape }, w, h) {
  const tiers = [
    ['#151d30', '#233349', '#385268', '#5c7c8c'],
    ['#191d30', '#2a3047', '#444a63', '#6e7688'],
    ['#1e172c', '#36233d', '#58334b', '#874c58'],
    ['#221429', '#421e38', '#6e2d44', '#a3484c'],
    ['#251226', '#4d1c34', '#822e41', '#be5148'],
    ['#281022', '#5b1b30', '#99323c', '#d86646'],
    ['#2b0e1f', '#6b1b2d', '#b33938', '#eb844a'],
  ];
  const seg = Math.ceil(h / tiers.length);
  for (let i = 0; i < tiers.length; i++) {
    const y0 = i * seg;
    const t = tiers[i];
    box(t[0], 0, y0, w, seg + 2);
    // Recessed Gothic vertical vault bays flanking the central glass chute.
    for (const bx of [22, w - 122]) {
      box(t[1], bx, y0 + 18, 98, seg - 18);
      oval(t[2], bx + 49, y0 + Math.round(seg * 0.56), 36, Math.round(seg * 0.34));
      oval(t[3], bx + 49, y0 + Math.round(seg * 0.68), 20, Math.round(seg * 0.22));
      shape(t[0], bx - 4, y0, bx + 102, y0, bx + 102, y0 + 54, bx + 78, y0 + 26, bx + 49, y0 + 10, bx + 20, y0 + 26, bx - 4, y0 + 54);
      line('#2e2038', 1, bx, y0 + 54, bx + 20, y0 + 26, bx + 49, y0 + 10, bx + 78, y0 + 26, bx + 98, y0 + 54);
    }
    // Distant horizontal service catwalk between tiers.
    box('#110b1a', 0, y0 + seg - 8, w, 6);
  }

  // Towering thick-glass rendered-material cascade chute down the center of the far plane!
  const gx = Math.round(w * 0.5) - 56;
  const gw = 112;
  box('#0e0a19', gx - 8, 0, gw + 16, h);
  for (let i = 0; i < tiers.length; i++) {
    const y0 = i * seg;
    const t = tiers[i];
    box(t[1], gx, y0, gw, seg + 2);
    box(t[2], gx + 12, y0, gw - 24, seg + 2);
    // Faint vertical glass specular reflection streaks.
    box(t[3], gx + 14, y0, 3, seg + 2);
    box(t[3], gx + gw - 20, y0, 2, seg + 2);
  }
  // Heavy riveted vertical mullions and cross-bars strapping the thick chute glass.
  for (const mx of [gx - 6, gx + gw - 2]) {
    box('#1b162a', mx, 0, 8, h);
    box('#463a52', mx + 2, 0, 2, h);
  }
  for (let y = 24; y < h; y += 54) {
    box('#0d0917', gx - 8, y, gw + 16, 7);
    box('#382b42', gx - 6, y + 1, gw + 12, 3);
    box('#6e586c', gx - 4, y + 1, gw + 8, 1);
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
    }
  }
}

// Cathedral spoked sluice valve wheel with bolted brake pawl.
function valveWheel({ box, oval, line, wheel }, x, y, r, tier) {
  wheel(iron, x, y, r);
  oval(ink, x, y, Math.round(r * 0.67));
  oval(tier < 2 ? '#161f32' : tier < 5 ? '#1f1123' : '#26101c', x, y, Math.round(r * 0.6));
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x1 = x + Math.cos(a) * Math.round(r * 0.24);
    const y1 = y + Math.sin(a) * Math.round(r * 0.24);
    const x2 = x + Math.cos(a) * Math.round(r * 0.64);
    const y2 = y + Math.sin(a) * Math.round(r * 0.64);
    line(ink, 6, x1, y1, x2, y2);
    line(iron[2], 3, x1, y1, x2, y2);
    line(iron[3], 1, x1 - 1, y1 - 1, x2 - 1, y2 - 1);
  }
  oval(iron[0], x, y, Math.round(r * 0.28));
  oval(tier < 2 ? salt[3] : brass, x, y, Math.round(r * 0.17));
  oval(ink, x, y, 3);
  // Cast-iron locking brake pawl at top of wheel.
  box(ink, x - 9, y - r - 4, 18, 9);
  box(iron[2], x - 7, y - r - 2, 14, 5);
  box(gold, x - 2, y - r - 1, 4, 3);
}

export default room(
  (p) => {
    const { line, box, oval, tendon, post, shape } = p;

    // 1. Colossal riveted vertical left main riser (x = 36..88, y = 0..1904) + sluice-keeper's worn-bright handholds (BIBLE.md!).
    post(iron, 36, 0, 52, 1904);
    for (let y = 26; y < 1880; y += 68) {
      box(ink, 48, y, 26, 36);
      box('#22162b', 50, y + 2, 22, 32);
      box(iron[3], 49, y + 2, 1, 32);
      // Worn-bright sluice-keeper's handhold rung bolted to the right flank of the riser.
      box(ink, 82, y + 10, 14, 6);
      box(iron[2], 83, y + 11, 11, 4);
      box('#e8d9be', 85, y + 11, 8, 2);
      box(rust, 83, y + 14, 10, 1);
    }

    // 2. Seven numbered colossal sluice gates descending from cold Intake (j=0) to blazing furnace sump (j=6).
    for (let j = 0; j < 7; j++) {
      const y = 44 + j * 271;
      const x = GATE_X[j];
      const pal = j < 2 ? bone : j < 5 ? vein : iron;

      // Heavy angled cast-iron discharge conduit curving from riser to gate nozzle.
      tendon(iron, 60, y, 29, x, y + 54, 31, x + 12, y + 132, 26);
      // Cast-iron Roman numeral sluice plaque (I..VII) bolted cleanly on the riser directly below the pipe bend!
      box(ink, 42, y + 36, 38, 17);
      box(iron[1], 44, y + 38, 34, 13);
      box(iron[3], 44, y + 38, 34, 1);
      box(rust, 44, y + 50, 34, 1);
      drawRoman(p, 50, y + 41, ROMAN[j], j < 2 ? '#c9ded9' : gold);
      // Bolted flange clamp-rings along the angled conduit.
      for (let i = 0; i < 3; i++) {
        const a = 87 + (i * (x - 95)) / 3;
        const cy = y + (54 * (a - 60)) / (x - 60);
        line(ink, 9, a, cy - 29, a - 12, cy + 23);
        line(iron[1], 6, a, cy - 28, a - 12, cy + 22);
        line(iron[3], 2, a - 1, cy - 27, a - 13, cy + 21);
        box(gold, a - 3, cy - 12, 2, 2);
        box(gold, a - 8, cy + 8, 2, 2);
      }

      // Tension support cables strapping the sluice hood back to the left riser.
      for (let i = 0; i < 4; i++) {
        line(ink, 4, 68, y + 88 + i * 5, x - 22, y + 154 + i * 8);
        line(iron[2], 1, 68, y + 88 + i * 5, x - 22, y + 154 + i * 8);
      }

      // Exposed drooping visceral/slag tendons clinging behind alternate gates.
      if (j % 2) {
        for (let i = 0; i < 3; i++) {
          tendon(pal, x - 28 + i * 11, y + 92, 7, x - 36 + i * 12, y + 119, 6, x - 28 + i * 15, y + 141, 5);
        }
      }

      // Cathedral spoked sluice valve wheel.
      valveWheel(p, x, y + 54, 42, j);

      // Heavy bolted trapezoidal sluice hood & grotesque hanging curtain fronds / furnace fangs.
      shape(ink, x - 48, y + 104, x + 68, y + 104, x + 47, y + 170, x - 24, y + 170);
      shape(pal[0], x - 44, y + 107, x + 64, y + 107, x + 44, y + 166, x - 20, y + 166);
      box(iron[2], x - 46, y + 105, 112, 7);
      box(iron[3], x - 45, y + 105, 110, 2);
      for (let rx = x - 40; rx <= x + 56; rx += 16) box(gold, rx, y + 107, 2, 2);

      // Five sculpted hanging fleshy valve-flaps / iron furnace fangs dangling from the sluice jaw.
      for (let i = 0; i < 5; i++) {
        const a = x - 30 + i * 19;
        const len = 180 + (i % 2) * 14;
        tendon(pal, a, y + 114, 8, a + 5, y + 152, 6, a + 2, y + len, 4);
        line(ink, 1, a + 5, y + 116, a + 8, y + 152, a + 5, y + len - 2);
        if (j >= 5) {
          // Glowing molten furnace rim inside the bottom two iron sluice jaws!
          box(ember, a - 1, y + 142, 2, 24);
          box(gold, a, y + 164, 1, 8);
        }
      }

      // Cells 2 & 5: shrouded bound penitent cadaver caught on an iron sluice hook beneath the mouth.
      if (j === 2 || j === 5) {
        line(ink, 3, x + 9, y + 142, x + 9, y + 176);
        sack(p, x + 9, y + 181, 1.55, j === 2 ? bone : iron, j === 2 ? 1 : -1);
      }

      // Cell 4 Human Trace (BIBLE.md): a flayed forearm & sculpted torn pale-leather worker's glove caught in the sluice gate!
      if (j === 4) {
        tendon(vein, x + 15, y + 154, 10, x + 54, y + 188, 12, x + 70, y + 177, 8);
        // Torn cloth sleeve cuff & tattered crimson tendons at the wrist.
        shape(ink, x + 50, y + 176, x + 62, y + 172, x + 64, y + 190, x + 52, y + 193);
        shape('#332e44', x + 52, y + 178, x + 60, y + 175, x + 62, y + 188, x + 54, y + 190);
        // Sculpted tapered leather glove palm + articulated thumb & 4 curled fingers clawing upward!
        shape(ink, x + 61, y + 174, x + 78, y + 169, x + 86, y + 176, x + 84, y + 187, x + 68, y + 191, x + 61, y + 186);
        shape('#bfa68c', x + 63, y + 176, x + 77, y + 171, x + 83, y + 177, x + 82, y + 185, x + 69, y + 188, x + 63, y + 184);
        shape('#d9c5a9', x + 65, y + 176, x + 75, y + 173, x + 78, y + 179, x + 67, y + 181);
        // Opposing leather thumb & four individually tapered gloved fingers.
        tendon(bone, x + 64, y + 175, 3, x + 56, y + 167, 2);
        for (let i = 0; i < 4; i++) {
          const fx = x + 67 + i * 5;
          tendon(bone, fx, y + 174 - (i === 1 ? 2 : 0), 3, fx - 1, y + 163 - (i === 1 ? 2 : 0), 2, fx - 4, y + 159 - (i === 1 ? 1 : 0), 2);
          box('#ebe0cb', fx - 5, y + 158 - (i === 1 ? 1 : 0), 2, 2);
        }
        // Stitched glove seam & crimson bloodstain soaking the palm.
        line('#63473e', 1, x + 64, y + 184, x + 78, y + 182);
        box(vein[2], x + 70, y + 178, 5, 5);
      }

      // Cell 6 bottom lever shrine (lever l at x = 96, y = 1824): arched cast-iron valve-keeper's niche (no flat box!).
      if (j === 6) {
        // Fluted side pilasters & pointed Gothic wrought-iron canopy over the bottom lever.
        for (const sx of [72, 134]) {
          box(ink, sx - 3, 1788, 7, 52);
          box(iron[1], sx - 2, 1788, 5, 52);
          box(iron[3], sx - 2, 1788, 1, 52);
        }
        line(ink, 6, 66, 1790, 103, 1770, 140, 1790);
        line(iron[2], 3, 68, 1789, 103, 1771, 138, 1789);
        line(iron[3], 1, 70, 1788, 103, 1770, 136, 1788);
        // Five brass pressure manifold pipes climbing above the valve niche.
        for (let i = 0; i < 5; i++) {
          box(ink, 118 + i * 6, 1720, 4, 22);
          box(brass, 119 + i * 6, 1722, 2, 18);
          box(gold, 119 + i * 6, 1722, 1, 6);
        }
        // Brass dial gauge & hanging cage-lamp under the arched apex.
        oval(iron[0], 116, 1806, 9);
        oval('#e0cfa8', 116, 1806, 6);
        line(ink, 1, 116, 1806, 120, 1803);
        line(ink, 2, 103, 1772, 103, 1783);
        box(ink, 97, 1783, 12, 9);
        box(brass, 98, 1784, 10, 7);
        box('#fff0b5', 100, 1786, 6, 4);
      }
    }
  },
  (p, t, f) => {
    const { box, oval } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = sluiceMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    const camY0 = Math.max(0, Math.floor(f.cam.y) - 32);
    const camY1 = Math.min(1904, Math.ceil(f.cam.y + 300));

    // 1. Continuous falling rendered cascade behind the thick glass chute in the current viewport!
    const casOff = ((m.cascade % 72) + 72) % 72;
    const yStart = Math.floor(camY0 / 72) * 72 + Math.round(casOff);
    for (let y = yStart; y < camY1; y += 72) {
      if (y < 8 || y > 1892) continue;
      const tier = Math.min(6, Math.floor(y / 272));
      const cA = tier < 2 ? '#7ea2ae66' : tier < 5 ? '#a8424a66' : '#eb784477';
      const cB = tier < 2 ? '#bcd2d455' : tier < 5 ? '#d96e5a55' : '#ffbd6866';
      for (let k = 0; k < 4; k++) {
        const rx = 200 + k * 24 + ((k * 7) % 9);
        const ry = y + ((k * 19) % 44) - 22;
        box(cA, rx, ry, 4 + (k % 2) * 2, 26);
        box(cB, rx + 1, ry + 4, 2, 14);
      }
    }

    // 2. Dripping sludge/ember drops + 14s descending 7-gate clank wave!
    for (let j = 0; j < 7; j++) {
      const y = 44 + j * 271;
      if (y + 230 < camY0 || y - 20 > camY1) continue;
      const x = GATE_X[j];

      // Continuous viscous drips / glowing slag droplets falling from each sluice mouth.
      if (!noDust) {
        const step = f.opts.particles === 'reduced' ? 2 : 1;
        for (let n = 0; n < 4; n += step) {
          const dy = 216 + j * 271 + Math.round(((m.drip + 23 * n) % 88 + 88) % 88);
          const dc = j < 2 ? '#c4d2cb' : j < 5 ? '#b83c48' : '#ff984a';
          box(dc, x - 18 + n * 13, dy, 2, 7);
          if (j >= 5) box('#ffe6a3', x - 18 + n * 13, dy + 4, 1, 3);
        }
      }

      // Sequential gate clank pulse when the descending 14s wave hits gate j!
      if (m.wave >= 0) {
        const dist = Math.abs(m.wave * 6 - j);
        if (dist < 0.45 && m.clank > 0.1) {
          const hit = (1 - dist / 0.45) * m.clank;
          if (!noFlash) {
            box('#fff0b5', x - 6, y + 8, 12, 4);
            oval('#ffae5866', x, y + 12, Math.round(10 + hit * 10), Math.round(6 + hit * 6));
          }
          // Brief shaken debris/spark kick beneath the snapping sluice jaw.
          if (!noDust) {
            for (let k = -2; k <= 2; k++) {
              box(j >= 4 ? gold : '#d9cfc2', x + k * 14, y + 188 + Math.round(hit * 14), 2, 3);
            }
          }
        }
      }
    }

    // 3. Furnace sump breathing ember glow at bottom of cell 6.
    if (camY1 > 1760 && !noFlash) {
      const h = m.heat;
      oval(h > 0.5 ? '#ff783830' : '#c9433022', 240, 1886, 124, 34);
    }
  },
  sluiceSky,
);
