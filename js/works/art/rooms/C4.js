import { room } from '../astra/world.js';
import { reed, wax, vein, sack } from '../astra/engraving.js';
import { railMotion } from '../astra/registry456.js';
import { sceneryOf } from '../../custom-art.js';

const ink = '#09101c', brass = '#c48f56', gold = '#e8d89e', paper = '#ded4b8';

// Towering backlit membrane archive shaft with distant hanging-file silhouettes at diminishing scales.
function railSky({ box, oval, line }, w, h) {
  box('#0e1828', 0, 0, w, h);
  for (let y = 0; y < h; y += 272) {
    box('#152737', 42, y, w - 84, 272);
    oval('#24434e', Math.round(w * 0.5), y + 136, Math.round(w * 0.36), 124);
    oval('#426b68', Math.round(w * 0.5), y + 136, Math.round(w * 0.24), 92);
    oval('#769b82', Math.round(w * 0.5), y + 136, Math.round(w * 0.13), 58);
    // Distant backlit hanging-file silhouettes swaying in deep perspective behind the membrane!
    for (const [fx, fy, fs] of [[112, y + 66, 0.7], [218, y + 114, 0.45], [326, y + 78, 0.85], [388, y + 148, 0.5]]) {
      box('#19313d', fx, y, 1, fy - y);
      oval('#19313d', fx, fy + Math.round(16 * fs), Math.round(8 * fs), Math.round(16 * fs));
      oval('#19313d', fx + 2, fy, Math.round(5 * fs), Math.round(6 * fs));
    }
    // Horizontal translucent rib-crossings across the tall shaft.
    box('#0d1624', 0, y + 266, w, 6);
    line('#213c47', 1, 0, y + 64, Math.round(w * 0.5), y + 82, w, y + 64);
  }
}

// Cathedral spoked suture-loom wheel.
function loomWheel({ oval, line, wheel }, x, y, r) {
  wheel(reed, x, y, r);
  oval(ink, x, y, Math.round(r * 0.65));
  oval('#12202e', x, y, Math.round(r * 0.58));
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    line(reed[2], 2, x, y, x + Math.cos(a) * (r * 0.58), y + Math.sin(a) * (r * 0.58));
  }
  oval(brass, x, y, Math.max(3, Math.round(r * 0.2)));
  oval(ink, x, y, 2);
}

export default room(
  (p) => {
    const { box, tendon, line, post, oval } = p;

    // 1. Right fluted archive spine pier & twin heavy vertical suture chains running down the shaft!
    post(reed, 354, 0, 31, 1088);
    for (let y = 26; y < 1060; y += 64) {
      box(ink, 362, y, 15, 32);
      box('#172936', 364, y + 2, 11, 28);
    }
    for (const x of [106, 156]) {
      box(ink, x - 3, 0, 7, 960);
      box(reed[1], x - 2, 0, 4, 960);
      box(reed[3], x - 1, 0, 1, 960);
    }

    // 2. Five vertical suture-loom tiers descending through the 4-cell shaft (sage reed -> pale wax -> raw crimson vein!).
    for (let j = 0; j < 5; j++) {
      const y = 104 + j * 192;
      const x = 132 + j * 16;
      const r = j < 2 ? reed : j === 2 ? wax : vein;

      // Overhead hanging index-clips & spoked loom wheels.
      for (let i = 0; i < 6; i++) {
        const a = 175 + j * 10 + i * 21;
        line(ink, 3, a, y - 38, a + 6, y - 27, a + 15, y - 30);
        line(reed[2], 1, a, y - 38, a + 6, y - 27, a + 15, y - 30);
      }
      loomWheel(p, 131, y, 43);
      loomWheel(p, 369, y, 25);

      // Sweeping organic suture-loom arms & taut vertical binding threads.
      tendon(r, 361, y - 13, 11, 289, y - 48, 8, x, y - 31, 6);
      tendon(r, 366, y + 10, 11, 294, y + 59, 8, x + 2, y + 84, 6);
      for (let i = 0; i < 6; i++) {
        const a = 159 + j * 10 + i * 23;
        line(r[0], 4, a, y - 29, a + 14, y + 71);
        line(r[2], 1, a + 1, y - 29, a + 15, y + 71);
      }
      for (let i = 0; i < 4; i++) {
        const a = 178 + i * 26 + j * 11;
        line(r[2], 2, a, y + 23, a + 13, y + 26, a + 19, y + 18);
      }

      // Bound hanging file-cadavers descending through the upper 3 tiers!
      if (j < 3) {
        const sx = 194 + j * 30;
        sack(p, sx, y - 20, 1.54 - j * 0.24, j === 0 ? reed : wax, j % 2 ? -1 : 1);
        // Hanging archive file-tag pinned to each bound body (BIBLE.md: one tag with handwriting added under the typed entry!).
        box(ink, sx + 16, y - 4, 18, 22);
        box(paper, sx + 17, y - 3, 16, 20);
        box(brass, sx + 24, y - 2, 2, 2);
        // Typed black header lines.
        box('#242030', sx + 19, y + 2, 11, 1);
        box('#242030', sx + 19, y + 5, 9, 1);
        if (j === 1) {
          // Handwritten desperate ink scrawl added beneath the typed entry!
          line('#6e1e30', 1, sx + 19, y + 10, sx + 23, y + 9, sx + 27, y + 11, sx + 31, y + 10);
          line('#6e1e30', 1, sx + 19, y + 14, sx + 25, y + 13, sx + 29, y + 15);
        }
      }
    }

    // 3. Bottom loom exit: crimson suture threads feeding straight into a colossal bolted needle-eye aperture (241, 987)!
    for (let i = 0; i < 6; i++) {
      tendon(vein, 176 + i * 8, 912, 4, 231 + i * 9, 958, 3, 230 + i * 4, 1072, 2);
    }
    for (let i = 0; i < 4; i++) {
      const x = 119 + i * 9;
      line(wax[2], 2, x, 818, x + 35, 850, x + 50, 905, x + 90, 931);
    }
    oval(ink, 241, 987, 35, 70);
    oval(reed[0], 241, 987, 32, 67);
    oval(reed[2], 241, 987, 22, 53);
    oval(ink, 241, 987, 11, 41);
    oval('#26101f', 241, 987, 7, 34);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      box(gold, 241 + Math.cos(a) * 26 - 1, 987 + Math.sin(a) * 58 - 1, 2, 2);
    }
  },
  (p, t, f) => {
    const { box, line } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = railMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;

    const camY0 = Math.max(0, Math.floor(f.cam.y) - 32);
    const camY1 = Math.min(960, Math.ceil(f.cam.y + 300));
    // 1. Creeping suture-rail cleats descending along the twin chain tracks (x = 106 & 156).
    const off = ((m.chain % 36) + 36) % 36;
    const yStart = Math.floor(camY0 / 36) * 36 + Math.round(off);
    for (let y = yStart; y < camY1; y += 36) {
      if (y < 8) continue;
      box(ink, 102, y - 1, 9, 8);
      box(reed[3], 103, y, 7, 3);
      box(brass, 104, y + 3, 5, 2);
      box(ink, 152, y + 14, 9, 8);
      box(reed[2], 153, y + 15, 7, 3);
    }

    // 2. Subtle joint-click metallic flash on visible loom wheels + swaying tag filaments.
    for (let j = 0; j < 5; j++) {
      const y = 104 + j * 192;
      if (y + 50 < camY0 || y - 50 > camY1) continue;
      if (!noFlash && m.click > 0.25) {
        box(gold, 128, y - 45, 6, 3);
        box('#fff2bf', 130, y - 44, 2, 2);
      }
      if (j < 3) {
        const sw = Math.round((j % 2 ? m.swayB : m.swayA) * 3);
        line(wax[2], 1, 194 + j * 30, y + 32, 194 + j * 30 + sw, y + 52);
      }
    }
  },
  railSky,
);
