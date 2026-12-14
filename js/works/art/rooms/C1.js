import { room } from '../astra/world.js';
import { reed, wax, vein, sack } from '../astra/engraving.js';
import { windowMotion } from '../astra/registry123.js';
import { sceneryOf } from '../../custom-art.js';

const ink = '#09101c', brass = '#b89460', gold = '#e6d89e';

// Transilluminated Registry archive gulf behind the stretched membrane windows.
function windowSky({ box, oval, line, shape }, w, h) {
  box('#0e1828', 0, 0, w, h);
  for (let x = -24; x < w + 160; x += 156) {
    box('#162939', x + 16, 18, 108, h - 18);
    oval('#24434e', x + 70, 128, 48, 96);
    oval('#426e6b', x + 70, 134, 34, 72);
    oval('#769b82', x + 70, 138, 22, 48);
    oval('#b4c28e', x + 70, 138, 12, 26);
    // Organic ribbed membrane struts across the glowing aperture.
    for (const d of [-1, 1]) {
      for (let y = 38; y < h - 20; y += 54) {
        line('#152736', 2, x + 70 + d * 56, y - 16, x + 70 + d * 28, y + 6, x + 70 + d * 12, y + 18);
      }
    }
    shape('#0f1a2a', x, 0, x + 140, 0, x + 140, 74, x + 104, 34, x + 70, 10, x + 36, 34, x, 74);
    box('#0d1624', x - 16, 0, 32, h);
    box('#223c49', x - 10, 0, 2, h);
  }
}

// Pressed handprint + breath fog smear on the far side of the translucent membrane (BIBLE.md!).
function handSmear({ box, oval, line }, x, y, s) {
  // Warm breath fog halo pressed against the skin.
  oval('#e2e6b844', x, y + Math.round(4 * s), Math.round(14 * s), Math.round(16 * s));
  // Darkened silhouetted palm & 5 splayed fingertips pressed flush against the membrane.
  oval('#4d6b6699', x, y + Math.round(5 * s), Math.round(6 * s), Math.round(7 * s));
  for (let i = -2; i <= 2; i++) {
    const fx = x + Math.round(i * 3.4 * s);
    const fy = y - Math.round((7 - Math.abs(i) * 1.4) * s);
    line('#3f5d5a99', Math.max(1, Math.round(2 * s)), x + Math.round(i * 2 * s), y + Math.round(2 * s), fx, fy);
    box('#2c4749aa', fx - 1, fy - 1, Math.max(2, Math.round(2 * s)), Math.max(2, Math.round(2 * s)));
  }
}

export default room(
  (p) => {
    const { oval, line, tendon, wheel, box } = p;

    // 1. Two colossal bolted & stitched translucent membrane inspection windows (backlit pale olive-parchment #c7c792).
    for (const [x, y, a, b] of [
      [98, 139, 82, 121],
      [345, 117, 123, 129],
    ]) {
      // Heavy bolted verdigris-iron oval bezel with perimeter tension stitch-pins.
      oval(ink, x, y, a + 4, b + 4);
      oval(reed[0], x, y, a + 1, b + 1);
      oval(reed[2], x, y, a - 4, b - 4);
      oval(ink, x, y, a - 8, b - 8);
      // Translucent backlit membrane skin layers (pale olive-jade -> luminous parchment center).
      oval('#52786e', x, y, a - 10, b - 10);
      oval('#7e9f82', x, y, a - 18, b - 18);
      oval('#aab98b', x, y, a - 28, b - 28);
      oval('#c7c792', x, y, Math.max(16, a - 42), Math.max(24, b - 42));

      // Surgical perimeter stitch-pins holding the taut skin inside the iron frame.
      for (let i = 0; i < 20; i++) {
        const ang = (i * Math.PI * 2) / 20;
        const sx = x + Math.cos(ang) * (a - 6);
        const sy = y + Math.sin(ang) * (b - 6);
        box(ink, sx - 2, sy - 2, 4, 4);
        box(gold, sx - 1, sy - 1, 2, 2);
        line('#3b5d5a', 1, sx, sy, x + Math.cos(ang) * (a - 18), y + Math.sin(ang) * (b - 18));
      }

      // Fine branching arterial capillary networks etched across the backlit skin.
      for (const d of [-1, 1]) {
        for (let j = -2; j <= 2; j++) {
          const z = y + j * 32;
          line('#4c7069', 2, x + d * (a - 16), z - 38, x + d * (a - 38), z, x + d * 18, z + 14);
          line('#688a78', 1, x + d * (a - 44), z + 2, x + d * 32, z + 21, x + d * 24, z + 26);
        }
      }
    }

    // 2. Human Trace (BIBLE.md): an adult handprint & breath smear and a child-height handprint pressed against the right membrane!
    handSmear(p, 316, 152, 1.05);
    handSmear(p, 290, 198, 0.65);

    // 3. The C4 hanging rail piercing straight through both membranes like a surgical needle, with backlit suspended files!
    line(ink, 9, 0, 116, 390, 46, 480, 47);
    line(reed[0], 6, 0, 116, 390, 46, 480, 47);
    line(reed[3], 1, 0, 113, 390, 43, 480, 44);
    for (const [x, y, s] of [
      [89, 107, 0.82],
      [289, 73, 1.0],
      [348, 64, 1.72],
      [401, 59, 0.6],
    ]) {
      sack(p, x, y, s, reed);
      wheel(reed, x, y - 7, 7);
      box(gold, x - 1, y - 8, 2, 2);
    }

    // 4. Living arterial conduit cluster bursting out beneath the central masonry pillar.
    for (let i = 0; i < 3; i++) {
      tendon(vein, 211 + i * 8, 152, 5, 213 + i * 12, 203, 6, 180 + i * 18, 262, 5);
    }
    box(ink, 211, 206, 34, 8);
    box(wax[2], 213, 208, 30, 4);
    box(gold, 216, 209, 3, 2);
    box(gold, 237, 209, 3, 2);
  },
  (p, t, f) => {
    const { line, oval, box } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = windowMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    // 1. Backlit silhouettes of hanging archive bundles gliding past BEHIND the right membrane window!
    const gx = 252 + (((m.glide % 180) + 180) % 180);
    if (gx > 258 && gx < 432) {
      const gy = Math.round(72 - (gx - 252) * 0.14);
      const sw = Math.round(m.sway * 3);
      // Softly diffused shadow silhouette seen through translucent skin.
      line('#26424666', 2, gx, gy, gx + sw, gy + 28);
      oval('#1f383e55', gx + sw, gy + 44, 10, 18);
      oval('#1f383e55', gx + sw + 2, gy + 26, 6, 7);
    }

    // 2. Soft organic membrane breath flutter & hanging tag thread sway.
    if (!noFlash && m.flutter > 0.25) {
      oval('#e2e8b824', 345, 117, Math.round(52 + m.flutter * 14), Math.round(58 + m.flutter * 14));
      oval('#dce4b020', 98, 139, Math.round(34 + m.breath * 10), Math.round(48 + m.breath * 10));
    }
    line(wax[2], 2, 359, 98, 368, 110, 376 + Math.round(m.sway * 3), 114);

    // 3. Quiet drifting papery archival motes across the transilluminated window.
    if (!noDust) {
      const step = f.opts.particles === 'reduced' ? 2 : 1;
      for (let i = 0; i < 6; i += step) {
        const px = 48 + ((i * 73 + Math.round(Math.sin(t * 0.6 + i) * 10)) % 390);
        const py = 28 + ((i * 41 + Math.round(t * 8)) % 214);
        box('#e0f0bf77', px, py, 2, 1);
      }
    }
  },
  windowSky,
);
