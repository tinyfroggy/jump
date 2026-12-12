// Room C9, Clerk's Office (MV-04, optional mini boss). Drawn by Claude (Opus 5.5) in Astra 6.3's
// world vocabulary (js/works/art/astra/: tendons, wheels, posts, the reed / wax palettes), because
// Astra's run on this plate hit its usage limit before drawing anything. A sibling of C8's appeals
// chamber, but cramped and clerical: the copying clock hangs over the Clerk's chains, pigeonholes
// line both walls (half of them still empty), and two wax hands copy into an open ledger whose
// right page stops mid-line. Everything behind the plank tiers stays dark and vertical-led, so no
// background edge reads as a platform.
import { room } from '../astra/world.js';
import { reed, wax, vein } from '../astra/engraving.js';

const dusk = ['#10182a', '#172638', '#233749', '#39505c'];
const ink = ['#0c1322', '#141f31', '#1d2b3e'];

// Pigeonholes: a cabinet of small cells; `fill` decides which hold a rolled copy.
function cabinet({ box, line }, x, y, cols, rows, seed) {
  const cw = 22, ch = 18;
  box(reed[0], x - 4, y - 6, cols * cw + 8, rows * ch + 10);
  box(dusk[1], x - 2, y - 4, cols * cw + 4, 3);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const cx = x + i * cw, cy = y + j * ch;
      box(ink[1], cx, cy, cw - 3, ch - 3);
      box(ink[0], cx, cy, cw - 3, 3);
      if ((i * 7 + j * 5 + seed) % 5 < 2) continue; // empty: nothing copied here yet
      // a rolled copy, seen end on, with its tag
      box(wax[0], cx + 3, cy + 6, cw - 9, ch - 10);
      box(wax[1], cx + 3, cy + 6, cw - 9, 2);
      line(wax[1], 1, cx + 5, cy + 9, cx + 5, cy + ch - 6);
      if ((i + j + seed) % 3 === 0) box(dusk[3], cx + cw - 7, cy + 4, 2, 5);
    }
  for (let i = 0; i <= cols; i++) box(reed[0], x - 3 + i * cw, y - 4, 3, rows * ch + 6);
}

export default room(
  (p) => {
    const { box, line, oval, tendon, shape, wheel, post } = p;
    // The binding folds, two pairs only (C8 has nine): the hall's tissue reaching into a side room.
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = 240 + d * (150 + i * 30), y = 40 + i * 30;
        tendon(dusk, 240 + d * 40, 64, 8, x, y, 11, x + d * 40, y - 60, 7, x + d * 64, 0, 4);
      }
      for (let i = 0; i < 3; i++) {
        const x = 240 + d * (190 - i * 34);
        tendon(dusk, x, 544, 14, x + d * 22, 488, 11, x + d * 70, 450, 7);
      }
    }
    // Two posts frame the copying bay (dark; they stand behind the planks, never on them).
    for (const x of [120, 340]) post(dusk, x, 0, 20, 544);
    // The cabinets: tall and narrow, between the posts and the walls, and two short ones inside.
    cabinet(p, 72, 96, 2, 17, 1);
    cabinet(p, 376, 108, 3, 16, 3);
    cabinet(p, 150, 190, 2, 4, 2);
    cabinet(p, 290, 190, 2, 4, 4);
    // The copying clock, over the Clerk's chains: one hand, and a second scale that is only drawn
    // halfway round (the clerk's copy of the Registrar's clock was never finished).
    wheel(reed, 240, 112, 44);
    oval(ink[1], 240, 112, 30);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      line(reed[3], i % 3 ? 1 : 2, 240 + Math.sin(a) * 25, 112 - Math.cos(a) * 25, 240 + Math.sin(a) * 29, 112 - Math.cos(a) * 29);
    }
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i * Math.PI) / 6;
      box(wax[2], 240 + Math.sin(a) * 52 - 1, 112 - Math.cos(a) * 52 - 1, 2, 2);
    }
    tendon(wax, 240 - 56, 100, 5, 240 - 74, 76, 4, 240 - 66, 52, 3);
    tendon(wax, 240 + 56, 100, 5, 240 + 74, 76, 4, 240 + 66, 52, 3);
    // The ledger at the foot of the bay: two pages, the left one copied full, the right one stopped.
    const L = 470, T = 432;
    shape(wax[0], 152, L, 240, L + 10, 328, L, 324, T, 240, T + 8, 156, T);
    shape(wax[1], 160, L - 4, 236, L + 4, 236, T + 10, 162, T + 3);
    shape(wax[1], 244, L + 4, 320, L - 4, 318, T + 3, 244, T + 10);
    box(vein[0], 237, T + 7, 6, L - T + 5);
    for (let k = 0; k < 7; k++) {
      const y = T + 9 + k * 5;
      line(reed[1], 1, 168, y, 200 + ((k * 13) % 28), y + 1);
      line(reed[1], 1, 206 + ((k * 7) % 9), y + 1, 230, y + 2);
      if (k < 4) line(reed[1], 1, 250, y + 2, k === 3 ? 268 : 306, y + 1);
    }
    // The hands that copy: wax tendons out of the cabinets, the right one holds its quill over the
    // place where the copy stopped.
    tendon(wax, 60, 400, 9, 104, 418, 8, 150, 436, 6, 176, 446, 4);
    tendon(wax, 420, 392, 9, 376, 410, 8, 316, 430, 6, 284, 444, 4);
    line(reed[3], 1, 283, 444, 272, 452);
    line(dusk[3], 2, 276, 430, 283, 444);
  },
  ({ line, box }, t) => {
    // The clock's one hand walks; the quill trembles over the unfinished line.
    const a = t * 0.35;
    line(reed[3], 2, 240, 112, 240 + Math.sin(a) * 22, 112 - Math.cos(a) * 22);
    box(reed[0], 238, 110, 4, 4);
    const q = Math.round(Math.sin(t * 7) * 1.5);
    line(wax[3], 1, 270 + q, 449, 272 + q, 452);
  },
);
