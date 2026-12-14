import { room } from '../astra/world.js';
import { wax, reed, vein, iron } from '../astra/engraving.js';
import { ledgerMotion } from '../astra/registry456.js';
import { sceneryOf } from '../../custom-art.js';

const ink = '#090e1a', brass = '#c48f56', gold = '#edd28e', page = '#c4cba4', pageDk = '#6e8275';

// Towering cathedral archive stacks receding into pale sage-olive skylight haze.
function stacksSky({ box, oval, line, shape }, w, h) {
  box('#0d1524', 0, 0, w, h);
  for (let x = -20; x < w + 160; x += 160) {
    box('#142433', x + 16, 18, 108, h - 18);
    oval('#213c47', x + 70, 128, 48, 98);
    oval('#375d60', x + 70, 134, 34, 72);
    oval('#60867a', x + 70, 138, 20, 44);
    // Distant silhouetted book-tiers rising endlessly into the vault.
    for (let y = 44; y < h - 22; y += 32) {
      box('#111f2d', x + 18, y, 104, 4);
      for (let k = 0; k < 7; k++) box('#223946', x + 22 + k * 14, y - 14 - (k % 3) * 3, 9, 14 + (k % 3) * 3);
    }
    shape('#0e1726', x, 0, x + 140, 0, x + 140, 68, x + 104, 32, x + 70, 10, x + 36, 32, x, 68);
    box('#0c1421', x - 16, 0, 32, h);
    box('#223b46', x - 10, 0, 2, h);
    line('#1c323f', 1, x + 18, 86, x + 70, 102, x + 122, 86);
  }
}

export default room(
  ({ box, shape, line, tendon, wheel, post, oval }) => {
    // 1. Left & right towering archival ledger stacks (with varied bound spines, brass index-clasps & drooping paper slips).
    for (const x of [0, 327, 832, 1167, 1360]) {
      post(reed, x, 0, 34, 272);
      for (let j = 0; j < 6; j++) {
        box(ink, x + 26, j * 45, 116, 46);
        box('#132230', x + 28, j * 45 + 2, 112, 40);
        // Heavy riveted shelf plank.
        box(reed[2], x + 28, j * 45 + 41, 112, 3);
        box(reed[3], x + 28, j * 45 + 41, 112, 1);
        for (let i = 0; i < 13; i++) {
          const h = 24 + ((i * 7 + j * 11) % 15);
          const by = j * 45 + 41 - h;
          const bx = x + 33 + i * 8;
          // Emptier shelves toward the far right cell (BIBLE.md: "right cell: the stacks run on, emptier").
          if (x >= 1167 && (i + j * 3) % 4 === 0) continue;
          const sp = i % 5 === 0 ? '#4d2638' : i % 3 === 0 ? '#27434e' : reed[1 + (i % 2)];
          box(ink, bx - 1, by - 1, 8, h + 1);
          box(sp, bx, by, 6, h);
          box(i % 5 === 0 ? gold : reed[3], bx, by + 5, 5, 1);
          box(i % 5 === 0 ? brass : reed[2], bx, by + h - 6, 5, 2);
        }
      }
    }

    // 2. CENTER SLICE LANDMARK (x = 510..930): THE COLOSSAL OPEN LEDGER & THE BOUND CLERK!
    // Seven monumental splayed folio leaves fanning left and right from the central gutter (x = 720)!
    // Keep the left-center half slightly calmer/darker behind the Choir enemy, and brighten the outer fore-edges.
    for (const d of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const y = 192 - i * 10;
        const leafFill = i === 6 ? '#3a5458' : i >= 4 ? '#283e48' : '#1b2d3b';
        shape(
          ink,
          720, y - 2,
          720 + d * 94, y - 38,
          720 + d * 210, y - 43 - i * 7,
          720 + d * 195, y - 25 - i * 7,
          720 + d * 78, y - 13,
          720, y + 32,
        );
        shape(
          leafFill,
          720, y,
          720 + d * 94, y - 36,
          720 + d * 207, y - 41 - i * 7,
          720 + d * 193, y - 27 - i * 7,
          720 + d * 78, y - 15,
          720, y + 29,
        );
        line(i === 6 ? page : reed[2], 3, 720, y, 720 + d * 94, y - 36, 720 + d * 206, y - 41 - i * 7);
        line(i === 6 ? '#e6ecc4' : reed[3], 1, 720, y - 2, 720 + d * 94, y - 38, 720 + d * 206, y - 43 - i * 7);
      }
    }
    // Faint handwritten ledger entry columns inked across the open splayed pages!
    for (let i = 0; i < 5; i++) {
      line(pageDk, 1, 591, 158 + i * 5, 652, 166 + i * 5, 677, 180 + i * 5);
      line(pageDk, 1, 751, 185 + i * 5, 825, 162 + i * 5, 877, 164 + i * 5);
    }

    // THE BOUND CLERK'S COLOSSAL FOREARM & HAND GROWN INTO THE BOOK'S GUTTER (x = 600..784, y = 2..220)!
    // Gaunt flayed wax-grey wrist & palm pinned open with 5 outstretched skeletal fingers clamped to ceiling book-clasps!
    tendon(wax, 708, 218, 36, 709, 147, 30, 696, 105, 38);
    for (const [x, y, z, b, a, c] of [
      [669, 107, 633, 94, 603, 56],
      [673, 92, 652, 61, 642, 19],
      [690, 82, 684, 43, 685, 2],
      [706, 84, 718, 49, 731, 16],
      [721, 109, 755, 100, 777, 72],
    ]) {
      tendon(wax, x, y, 11, z, b, 9, a, c, 6);
      tendon(vein, x + 4, y, 4, z + 4, b, 4, a + 4, c, 2);
      // Bolted verdigris-brass knuckle clasp pinning each finger open!
      wheel(reed, z, b, 8);
      box(gold, z - 1, b - 1, 2, 2);
      // Chipped pale fingernail & taut vertical binding wire to the ceiling!
      box('#f0e0d4', a - 2, c - 2, 4, 3);
      line(ink, 3, a, c, a, 0);
      line(reed[3], 1, a, c, a, 0);
    }
    // Exposed crimson palmar suture-split sewn directly into the ledger spine with bone-stitch bars!
    shape(ink, 678, 101, 711, 83, 720, 123, 704, 166, 685, 128);
    shape(vein[0], 680, 102, 710, 85, 718, 123, 704, 164, 687, 127);
    for (let i = 0; i < 7; i++) {
      line(wax[3], 2, 679 + i * 2, 104 + i * 7, 713 - i, 97 + i * 8);
      box(vein[2], 676 + i * 2, 103 + i * 7, 4, 3);
    }
    // Tendons running directly out of the forearm as real binding-stitches into the ledger pages!
    for (let i = 0; i < 5; i++) {
      tendon(vein, 686 + i * 9, 138, 3, 692 + i * 7, 172, 4, 693 + i * 10, 208, 3);
    }
    for (let i = 0; i < 6; i++) {
      line(vein[1], 3, 704 + i * 4, 136, 749 + i * 9, 127 + i * 4, 821 + i * 11, 118 + i * 6);
      line(vein[3], 1, 704 + i * 4, 135, 749 + i * 9, 126 + i * 4, 821 + i * 11, 117 + i * 6);
    }
    // Brass binding corner-clasps clamping the giant ledger onto the central lectern (cols 40..49 = x 640..800, y = 192).
    for (const cx of [642, 784]) {
      box(ink, cx, 184, 14, 10);
      box(brass, cx + 1, 185, 12, 7);
      box(gold, cx + 2, 185, 10, 2);
    }

    // Human Trace (BIBLE.md): a pair of delicate brass reading spectacles folded neatly on the left side of the lectern!
    // Lectern top is at row 12 (y = 192), cols 40..49 (x = 640..800). Place spectacles cleanly at x = 668, y = 188!
    oval(ink, 668, 188, 6, 4);
    oval(ink, 681, 188, 6, 4);
    oval(brass, 668, 188, 5, 3);
    oval(brass, 681, 188, 5, 3);
    oval('#8fb8a8', 668, 188, 3, 2);
    oval('#8fb8a8', 681, 188, 3, 2);
    box(gold, 673, 187, 3, 1);
    line(brass, 1, 686, 187, 696, 191);
  },
  (p, t, f) => {
    const { line, box } = p;
    const own = sceneryOf(f.id);
    if (own && own.hideWall) return;
    const m = ledgerMotion(t, f.opts.reduceMotion);
    const noDust = f.opts.particles === 'off' || f.opts.particles === false;

    if (f.cam.x + 480 > 500 && f.cam.x < 960) {
      // 1. Every ~7s the great upper ledger leaf lifts slowly & falls back heavily + the clerk's lifted finger tries to turn it!
      const lift = Math.round(m.page * 9);
      const fy = Math.round(m.finger * 4);
      line(ink, 4, 720, 132, 814, 96 - lift, 922, 84 - lift * 2);
      line(page, 2, 720, 131, 814, 95 - lift, 922, 83 - lift * 2);
      line('#f0f2ce', 1, 720, 130, 814, 94 - lift, 922, 82 - lift * 2);
      // Straining pale index finger & tendon trying to turn the corner of the great page.
      line(ink, 4, 718, 116, 753, 112 + fy, 804, 110 + fy - Math.round(lift * 0.5));
      line(wax[3], 2, 718, 116, 753, 112 + fy, 803, 110 + fy - Math.round(lift * 0.5));
      box('#f4e6d8', 801, 109 + fy - Math.round(lift * 0.5), 4, 2);

      // 2. Parchment dust puff shaken loose as the heavy page falls back (m.dust >= 0).
      if (m.dust >= 0 && !noDust) {
        const k = m.dust;
        const step = f.opts.particles === 'reduced' ? 2 : 1;
        for (let i = 0; i < 6; i += step) {
          const dx = Math.round(746 + i * 28 + k * 12);
          const dy = Math.round(126 - (i % 3) * 14 + k * 24);
          box('#e0f0bf88', dx, dy, 2, 1);
        }
      }
    }

    // 3. Subtle distant rustling page-edge glint across the stacks synced to m.rustle.
    if (m.rustle > 0.65) {
      for (const sx of [104, 412, 916, 1244]) {
        if (sx < f.cam.x - 20 || sx > f.cam.x + 500) continue;
        box('#d8e6b866', sx, 94, 4, 1);
      }
    }
  },
  stacksSky,
);
