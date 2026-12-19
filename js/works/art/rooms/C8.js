import { room } from '../astra/world.js';
import { reed, iron, pen } from '../astra/engraving.js';
import { registrarMotion } from '../astra/registry789.js';
import { sceneryOf } from '../../custom/art.js';
import { makeCanvas } from '../../../core/art.js';

const ink = '#090e1c';
const dusk = ['#0e1526', '#162436', '#223648', '#384f5c'];
const brass = '#9c7852', gold = '#cbb582';

// Vast calm paper-cathedral rose-window sky (deliberately low-contrast so the Registrar boss & telegraphs read effortlessly!).
function hallSky({ box, oval, line }, w, h) {
  box(dusk[0], 0, 0, w, h);
  for (let i = 0; i < 6; i++) {
    oval(i % 2 ? dusk[1] : dusk[2], w / 2, h * 0.52, 240 - i * 36, 196 - i * 29);
  }
  // Radial rose-window parchment ribs behind the central book spine.
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    line(dusk[0], 2, w / 2 + 48 * Math.cos(a), h * 0.52 + 42 * Math.sin(a), w / 2 + 236 * Math.cos(a), h * 0.52 + 192 * Math.sin(a));
  }
  // Subtle cathedral vertical folio pilasters at far edges.
  for (const x of [48, w - 68]) {
    box('#0c1322', x, 0, 20, h);
    box('#1c2d3f', x + 4, 0, 2, h);
  }
}

const ribbons = new Map();
export default room(
  ({ box, line, oval, tendon, wheel }) => {
    // 1. Monumental low-contrast open book-spine vaults arching symmetrically from the center gutter (x = 480)!
    for (const d of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const x = 480 + d * (89 + i * 41);
        const y = 65 + i * 34;
        tendon(dusk, 480 + d * 26, 179, 10, x, y, 14, x + d * 93, y - 103, 9, x + d * 128, 0, 5);
        line(dusk[2], 3, x, y, x + d * 48, y + 113, x + d * 29, y + 212);
        // Subtle stitched binding-signature dashes along every alternate fold.
        if (i % 2 === 0) line(dusk[3], 1, x, y - 2, x + d * 44, y + 104);
      }
      for (let i = 0; i < 5; i++) {
        const x = 480 + d * (391 - i * 37);
        tendon(dusk, x, 540, 17, x + d * 34, 456, 13, x + d * 128, 394, 9);
      }
      for (let i = 0; i < 8; i++) {
        const x = 480 + d * (116 + i * 37);
        const y = 86 + i * 31;
        line(dusk[2], 2, x, y, x + d * 22, y + 41, x + d * 42, y + 48);
        line(dusk[1], 3, x + d * 8, y + 13, x + d * 24, y + 7);
      }
      // Monumental low-contrast cathedral binding-clasp wheels flanking the hall.
      wheel(dusk, 480 + 385 * d, 194, 58);
      oval(ink, 480 + 385 * d, 194, 34);
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        line(dusk[2], 2, 480 + 385 * d, 194, 480 + 385 * d + Math.cos(a) * 33, 194 + Math.sin(a) * 33);
      }
      oval(dusk[3], 480 + 385 * d, 194, 10);
      // Engraved faint parchment column-rules across the giant folded pages.
      for (let i = 0; i < 4; i++) {
        const x = 480 + d * (244 + i * 47);
        const y = 100 + i * 42;
        line(dusk[3], 1, x, y, x + d * 17, y - 6, x + d * 31, y - 1);
        line(dusk[3], 1, x + d * 8, y + 11, x + d * 24, y + 5, x + d * 36, y + 10);
      }
    }

    // Central spine sewing-cord column running quietly down x = 480.
    box(ink, 474, 0, 12, 544);
    box(dusk[1], 476, 0, 8, 544);
    for (let y = 32; y < 520; y += 44) {
      box(dusk[3], 473, y, 14, 4);
      box(brass, 478, y + 1, 4, 2);
    }

    // 2. HUMAN TRACE (BIBLE.md): A SINGLE EMPTY WOODEN-AND-IRON CHAIR BEFORE THE REGISTRAR, FOR THE APPELLANT (x = 223..270, y = 466..530)!
    // Sculpted high-backed wooden appeals chair resting quietly in its own lonely shaft of pale light.
    box(ink, 221, 466, 13, 64);
    box(reed[0], 223, 468, 9, 61);
    box('#5c4542', 224, 469, 6, 58);
    box(gold, 225, 469, 2, 34);
    box(ink, 221, 501, 51, 11);
    box(reed[0], 223, 503, 47, 7);
    box('#6b514a', 225, 503, 43, 4);
    box(gold, 226, 503, 38, 1);
    box(ink, 261, 504, 10, 26);
    box(reed[0], 263, 504, 6, 26);
    box(reed[2], 264, 505, 2, 23);
    // Curved iron armrest & carved chair rungs.
    line(ink, 5, 230, 480, 245, 495, 265, 495, 265, 504);
    line(iron[2], 2, 230, 480, 245, 495, 265, 495, 265, 504);
    box(reed[1], 232, 518, 31, 3);
  },
  (p, t, f) => {
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = registrarMotion(t, f.opts.reduceMotion);
    const sw = Math.round(m.ribbon * 5);
    // Two solemn deep-crimson bookmark ribbons hanging gently down from the central book-spine vault!
    // Painted once per sway offset (the animation is a small integer shift) and blitted (PLAY-5).
    const { g } = p;
    if (!ribbons.has(sw)) {
      const RX = 456, RW = 50, RH = 124;
      const cv = makeCanvas(RW, RH), rp = pen(cv.getContext('2d'));
      for (const [rx, len] of [[466, 118], [494, 96]]) {
        const lx = rx - RX;
        rp.line('#261122', 6, lx, 0, lx + Math.round(sw * 0.5), Math.round(len * 0.55), lx + sw, len);
        rp.line('#5c2032', 3, lx, 0, lx + Math.round(sw * 0.5), Math.round(len * 0.55), lx + sw, len);
        rp.box(brass, lx + sw - 2, len - 3, 5, 3);
      }
      ribbons.set(sw, cv);
    }
    g.drawImage(ribbons.get(sw), 456, 0);
  },
  hallSky,
);
