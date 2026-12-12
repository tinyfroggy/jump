import { room } from '../astra/world.js';
import { reed, wax, vein } from '../astra/engraving.js';

// Shift call. A bronze horn opening into a larynx, and two cups left out.
export default room(
  ({ oval, tendon, post, box, shape, line, wheel }) => {
    post(reed, 57, 0, 43, 440);
    post(reed, 396, 0, 31, 552);
    for (let j = 0; j < 4; j++) {
      const x = 202 + j * 26;
      tendon(
        reed,
        x,
        410,
        15,
        x + 20,
        315,
        13,
        339 + j * 15,
        253,
        11,
        350 + j * 13,
        168,
        11,
        295,
        125 + j * 13,
        10,
      );
    }
    shape(reed[0], 314, 112, 301, 180, 235, 196, 147, 249, 146, 26, 241, 93);
    for (let i = 0; i < 6; i++) line(reed[2], 3, 149, 43 + i * 36, 245, 104 + i * 16, 304, 122 + i * 9);
    for (const [i, c] of [reed[0], reed[3], reed[1], wax[2], vein[1], vein[0]].entries())
      oval(c, 159, 139, 65 - i * 7, 114 - i * 10);
    for (let i = 0; i < 28; i++) {
      const a = (i * Math.PI) / 14;
      oval(reed[0], 159 + 57 * Math.cos(a), 139 + 106 * Math.sin(a), 3);
    }
    for (let i = 0; i < 9; i++) {
      const y = 81 + i * 14;
      tendon(wax, 135, y, 5, 153, y + 10, 5, 174, y, 4);
    }
    for (let i = 0; i < 4; i++) {
      line(vein[1], 2, 141 + i * 7, 88, 136 + i * 8, 78, 143 + i * 7, 67);
      line(wax[2], 1, 135 + i * 13, 201, 140 + i * 10, 207, 144 + i * 8, 211);
    }
    for (let i = 0; i < 2; i++) {
      wheel(reed, 273 + i * 37, 354, 18);
      line(vein[1], 4, 274 + i * 36, 354, 280 + i * 29, 386, 303 + i * 18, 397);
    }
    box(reed[0], 194, 417, 161, 12);
    for (const x of [214, 336]) box(reed[1], x, 428, 10, 104);
    for (const x of [223, 247]) {
      oval(wax[2], x + 6, 409, 5);
      oval(reed[0], x + 6, 409, 3);
      box(wax[2], x - 6, 403, 12, 13);
      box(wax[3], x - 6, 403, 12, 2);
    }
  },
  ({ oval }, t) => {
    oval(vein[0], 156, 141, 3 + Math.round(Math.sin(t * 2.8) * 2), 49);
  },
);
