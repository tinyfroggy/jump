import { room } from '../astra/world.js';
import { reed, wax, vein, iron } from '../astra/engraving.js';
import { postMotion } from '../astra/registry123.js';
import { sceneryOf } from '../../custom/art.js';

const ink = '#0b0d1b', brass = '#c48f56', gold = '#f0cc84', paper = '#dfd4b8';

// Warm twilight archival workshop vault contrasting gently against the cold Registry beyond.
function postSky({ box, oval, line, shape }, w, h) {
  box('#141326', 0, 0, w, h);
  for (let x = -18; x < w + 140; x += 144) {
    // Upper cell cooler Registry plum-slate; lower cell warmer domestic sanctuary umber.
    box('#211e36', x + 14, 18, 98, Math.round(h * 0.5));
    box('#2c2135', x + 14, Math.round(h * 0.5), 98, Math.round(h * 0.5));
    oval('#3d344f', x + 63, Math.round(h * 0.28), 38, 84);
    oval('#5c4252', x + 63, Math.round(h * 0.72), 42, 92);
    oval('#8a625e', x + 63, Math.round(h * 0.78), 24, 52);
    // Recessed archival index-card racks along the back wall.
    for (let y = 54; y < h - 32; y += 34) {
      box('#141224', x + 22, y, 82, 4);
      for (let k = 0; k < 5; k++) box('#3b3248', x + 26 + k * 15, y - 10, 9, 10);
    }
    shape('#131123', x, 0, x + 126, 0, x + 126, 68, x + 94, 30, x + 63, 12, x + 32, 30, x, 68);
    box('#111020', x - 16, 0, 30, h);
    box('#302c45', x - 10, 0, 2, h);
    line('#27243b', 1, x + 16, 118, x + 63, 134, x + 110, 118);
  }
}

export default room(
  ({ oval, tendon, post, box, shape, line, wheel }) => {
    // 1. Fluted verdigris archive stanchions framing the vertical shaft.
    for (const [x, h] of [[57, 434], [396, 544]]) {
      post(reed, x, 0, x === 57 ? 42 : 30, h);
      for (let y = 26; y < h - 24; y += 64) {
        box(ink, x + 10, y, x === 57 ? 20 : 12, 32);
        box('#1c2a3a', x + 12, y + 2, x === 57 ? 16 : 8, 28);
      }
    }

    // 2. Four curving brass-shod acoustic voice-conduit pipes descending from the upper Shift-Call Horn into the workbench!
    for (let j = 0; j < 4; j++) {
      const x = 202 + j * 26;
      tendon(reed, x, 412, 15, x + 20, 315, 13, 339 + j * 15, 253, 11, 350 + j * 13, 168, 11, 295, 125 + j * 13, 10);
      // Bolted brass acoustic collar bands.
      box(ink, x + 4, 344, 24, 6);
      box(brass, x + 6, 345, 20, 3);
    }

    // 3. UPPER CELL LANDMARK: THE COLOSSAL SHIFT-CALL SPEAKING HORN OPENING INTO A LIVING LARYNX (x = 159, y = 139)!
    shape(ink, 316, 110, 303, 182, 236, 198, 145, 252, 144, 24, 242, 91);
    shape(reed[0], 314, 112, 301, 180, 235, 196, 147, 249, 146, 26, 241, 93);
    for (let i = 0; i < 6; i++) {
      line(reed[2], 3, 149, 43 + i * 36, 245, 104 + i * 16, 304, 122 + i * 9);
      line(reed[3], 1, 151, 42 + i * 36, 245, 103 + i * 16, 302, 121 + i * 9);
    }
    // Massive riveted acoustic bell rim surrounding the living larynx throat!
    for (const [i, c] of [ink, reed[0], reed[3], reed[1], wax[2], vein[1], vein[0], '#160916'].entries()) {
      oval(c, 159, 139, 67 - i * 6, 116 - i * 9);
    }
    for (let i = 0; i < 28; i++) {
      const a = (i * Math.PI) / 14;
      const rx = 159 + 57 * Math.cos(a), ry = 139 + 106 * Math.sin(a);
      oval(ink, rx, ry, 3);
      box(gold, rx - 1, ry - 1, 2, 2);
    }
    // Nine sculpted pale-cartilage tracheal rings & taut crimson vocal tendons inside the bell!
    for (let i = 0; i < 9; i++) {
      const y = 81 + i * 14;
      tendon(wax, 134, y, 5, 153, y + 10, 5, 175, y, 4);
      line(ink, 1, 136, y + 4, 153, y + 13, 173, y + 4);
    }
    for (let i = 0; i < 4; i++) {
      line(vein[2], 2, 141 + i * 7, 88, 136 + i * 8, 78, 143 + i * 7, 67);
      line(wax[3], 1, 135 + i * 13, 201, 140 + i * 10, 207, 144 + i * 8, 211);
    }

    // Human Trace (BIBLE.md): worn brass shift-call bracket & handwritten parchment note pinned directly under the horn!
    box(ink, 236, 194, 34, 28);
    box(paper, 238, 196, 30, 24);
    box('#c2b295', 238, 216, 30, 4);
    for (let r = 0; r < 4; r++) line('#3b3042', 1, 242, 201 + r * 4, 261 - (r % 2) * 5, 201 + r * 4);
    box(brass, 251, 195, 4, 3);
    // Single worn bright brass shift-call lever beside the note.
    box(ink, 274, 196, 8, 22);
    line(gold, 2, 278, 214, 284, 198);
    oval(gold, 284, 197, 3);

    // 4. LOWER CELL: THE WARMEST HUMAN SANCTUARY IN THE REGISTRY (Technician NPC, Rest Lamp, Cot, Workbench, Kettle, Cups)!
    // Open Gothic wrought-iron sanctuary arch framing the Rest Lamp (x = 168, y = 448) & Technician (x = 104, y = 448).
    for (const sx of [68, 202]) {
      box(ink, sx - 2, 370, 5, 78);
      box(reed[2], sx - 1, 370, 3, 78);
    }
    line(ink, 5, 64, 372, 135, 348, 206, 372);
    line(reed[3], 2, 66, 371, 135, 349, 204, 371);
    // Warm hanging brass sanctuary lantern above the rest lamp.
    line(ink, 2, 168, 358, 168, 370);
    box(ink, 163, 370, 10, 10);
    box(brass, 164, 371, 8, 8);
    box('#fff2bf', 166, 373, 4, 4);

    // Human Trace (BIBLE.md): small neatly made folding cot with folded blanket tucked on the far left landing (x = 22..74, planted on floor y = 448)!
    box(ink, 22, 435, 52, 8);
    box('#5e433d', 24, 436, 48, 5);
    box('#8f6e62', 26, 433, 14, 5);
    box('#c9b8a0', 27, 434, 11, 2);
    box('#3c4f58', 42, 434, 28, 6);
    box('#698482', 44, 434, 24, 2);
    for (const lx of [26, 68]) box(iron[2], lx, 442, 3, 6);

    // Twin magnetic voice-tape spools above the technician's workbench (x = 273, 310, y = 354).
    for (let i = 0; i < 2; i++) {
      wheel(reed, 273 + i * 37, 354, 18);
      oval(brass, 273 + i * 37, 354, 5);
      line(vein[1], 4, 274 + i * 36, 354, 280 + i * 29, 386, 303 + i * 18, 397);
    }

    // Technician's long bolted workbench (x = 194..355, y = 417) with TWO TIN CUPS and a STEAMING IRON TEA-KETTLE (BIBLE.md!).
    box(ink, 192, 416, 165, 14);
    box(reed[1], 194, 418, 161, 10);
    box('#7c5a4a', 195, 418, 159, 4);
    box(gold, 196, 418, 157, 1);
    for (const x of [214, 336]) {
      box(ink, x - 1, 429, 12, 104);
      box(reed[1], x, 429, 10, 104);
      box(reed[3], x + 1, 429, 2, 104);
    }
    // Two warm ceramic/tin mugs left out on the bench.
    for (const x of [223, 247]) {
      oval(wax[2], x + 6, 409, 5);
      oval(ink, x + 6, 409, 3);
      box(ink, x - 7, 402, 14, 15);
      box(wax[2], x - 6, 403, 12, 13);
      box(wax[3], x - 6, 403, 12, 2);
    }
    // Cast-iron tea-kettle with curved spout & brass lid sitting warmly at x = 290, y = 398..416!
    oval(ink, 290, 408, 13, 10);
    oval(iron[1], 290, 408, 11, 8);
    oval(iron[2], 288, 406, 7, 5);
    line(ink, 4, 299, 408, 307, 402, 309, 396);
    line(iron[3], 2, 299, 407, 307, 401, 309, 396);
    line(iron[2], 2, 280, 402, 285, 393, 295, 393, 299, 402);
    box(brass, 286, 397, 8, 3);
    box(gold, 289, 395, 2, 2);
  },
  (p, t, f) => {
    const { oval, box } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = postMotion(t, f.opts.reduceMotion);
    const noFlash = !!f.opts.reduceFlashes;
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    // 1. Living larynx vocal-cord quiver & remembered vowel resonance inside the upper Shift-Call Horn!
    const spread = 3 + Math.round(m.quiver * 3 + m.resonate * 4);
    oval(vein[0], 156, 141, spread, 48);
    oval(m.resonate > 0.3 ? '#d94c52' : '#7a1f34', 156, 141, Math.max(2, spread - 2), 40);
    if (!noFlash && m.resonate > 0.2) {
      oval('#ffd89624', 159, 139, Math.round(48 + m.resonate * 16), Math.round(78 + m.resonate * 16));
    }

    // 2. Gentle warm kettle steam wisps curling up from the tea-kettle spout (309, 395) in the lower sanctuary!
    if (!noDust) {
      const step = f.opts.particles === 'reduced' ? 2 : 1;
      for (let i = 0; i < 5; i += step) {
        const lift = ((m.steam + i * 11) % 38 + 38) % 38;
        const sx = 309 + Math.round(Math.sin(lift * 0.18 + i) * 4);
        const sy = Math.round(394 - lift);
        box('#e6e2cf66', sx, sy, lift < 16 ? 2 : 3, 2);
      }
    }

    // 3. Soft warm candle-lamp shimmer in the sanctuary arch.
    if (!noFlash) {
      box(m.warmth > 0.5 ? '#fff8d4' : gold, 166, 373, 4, 4);
    }
  },
  postSky,
);
