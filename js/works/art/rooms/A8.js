import { room } from '../astra/world.js';
import { salt, iron, vein, wax } from '../astra/engraving.js';

// Bodies rotated into the horizontal press. One hand still holding the edge.
export default room(
  ({ line, oval, box, tendon, shape, wheel }) => {
    box(iron[0], 0, 0, 960, 272);
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 7; i++) {
        const x = i * 150 + 45 - (j % 2) * 70 + ((i * j * 29) % 43),
          y = j * 54 + 29 + ((i * 11 + j * 17) % 23),
          r = (i + j) % 3 ? iron : wax;
        tendon(r, x - 72, y - 7, 10, x - 30, y + 11, 14, x + 9, y - 4, 19, x + 35, y, 13);
        oval(r[0], x + 58, y, 18, 15);
        oval(r[2], x + 58, y - 2, 16, 11);
        shape(r[1], x + 46, y - 6, x + 64, y - 4, x + 73, y + 5, x + 50, y + 11);
        line(r[0], 3, x + 54, y, x + 62, y + 1);
        if ((i + j) % 2) {
          tendon(r, x + 22, y - 10, 7, x + 26, y - 24, 7, x + 53, y - 17, 4);
          for (let n = 0; n < 4; n++) line(r[3], 1, x + 52, y - 20 + n * 2, x + 63, y - 18 + n * 2);
        } else tendon(r, x + 22, y - 10, 7, x + 3, y + 15, 7, x - 24, y + 17, 4);
        if (!((i + j) % 2))
          for (let n = 0; n < 4; n++) line(r[3], 1, x - 24, y + 14 + n * 2, x - 37, y + 14 + n * 2);
        for (let n = 0; n < 4; n++) line(r[1], 2, x - 7 + n * 5, y - 13, x - 12 + n * 5, y + 1);
      }
    for (const y of [57, 169]) {
      box(iron[0], 0, y, 960, 13);
      box(salt[2], 0, y + 1, 960, 2);
      for (let x = 10; x < 960; x += 46) wheel(salt, x, y + 6, 5);
    }
    for (const x of [105, 304, 625, 782]) {
      line(iron[0], 12, x, 0, x - 29, 272);
      line(iron[2], 3, x - 2, 0, x - 31, 272);
      wheel(salt, x - 7, 62, 11);
      wheel(salt, x - 19, 175, 11);
    }
    tendon(vein, 387, 47, 26, 449, 87, 21, 503, 147, 25);
    for (let i = 0; i < 4; i++)
      tendon(wax, 481 + i * 14, 145, 9, 489 + i * 13, 162, 8, 487 + i * 13, 182 - i * 3, 6);
    for (let i = 0; i < 4; i++) {
      line(wax[1], 2, 484 + i * 13, 164, 490 + i * 13, 162);
      line(wax[3], 1, 481 + i * 14, 148, 485 + i * 14, 154);
      line(vein[1], 3, 409 + i * 9, 65, 427 + i * 8, 81, 457 + i * 6, 108);
    }
    tendon(wax, 493, 139, 10, 464, 146, 8, 452, 162, 5);
  },
  ({ box }, t) => {
    for (let i = 0; i < 4; i++) box(wax[3], 484 + i * 13, 178 - i * 3 + Math.round(Math.sin(t * 1.2)), 5, 4);
  },
);
