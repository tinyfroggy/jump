import { room } from '../astra/world.js';
import { reed, wax, vein } from '../astra/engraving.js';

export default room(
  ({ box, oval, shape, tendon, line, wheel, post }) => {
    for (const x of [106, 359]) post(reed, x, 0, 32, 540);
    for (const d of [-1, 1]) {
      tendon(reed, 240 + d * 201, 48, 37, 240 + d * 106, 92, 39, 240 + d * 52, 125, 36);
      tendon(wax, 240 + d * 92, 101, 23, 240 + d * 46, 122, 32);
      for (let i = 0; i < 4; i++) {
        const y = 100 + i * 16 + d * 4;
        tendon(wax, 240 + d * 48, y, 8, 240 - d * (12 + i * 3), y + 3, 7, 240 - d * 34, y + 9, 5);
        line(wax[3], 2, 240 - d * 24, y + 5, 240 - d * 31, y + 7);
      }
      tendon(wax, 240 + d * 55, 116, 11, 240 + d * 20, 89, 10, 240 - d * 4, 89, 7);
      wheel(reed, 240 + d * 110, 97, 29);
      line(reed[0], 7, 240 + d * 72, 156, 240 + d * 49, 277, 240 + d * 12, 330);
    }
    for (let i = 0; i < 4; i++) {
      const y = 104 + i * 16;
      line(wax[1], 2, 220 + i * 7, y - 4, 223 + i * 7, y + 3);
      line(wax[1], 1, 223 + i * 7, y - 4, 226 + i * 7, y + 2);
      line(wax[3], 2, 208, y + 8, 215, y + 7);
    }
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        line(wax[1], 1, 240 + d * (59 + i * 7), 110, 240 + d * (67 + i * 7), 119, 240 + d * (77 + i * 7), 120);
      line(wax[3], 2, 240 + d * 23, 87, 240 + d * 32, 93);
    }
    wheel(reed, 240, 364, 74);
    oval(vein[1], 240, 364, 46, 50);
    // Whorls pressed into the seal.
    for (let i = 0; i < 7; i++) {
      const r = 41 - i * 5;
      line(
        wax[2],
        2,
        240 - r,
        374,
        241 - r,
        355,
        240 - r * 0.66,
        360 - r * 0.72,
        240,
        360 - r,
        240 + r * 0.72,
        360 - r * 0.75,
        240 + r,
        356,
        237 + r,
        381,
        220 + r,
        398,
      );
    }
  },
  ({ line }, t) => {
    line(wax[1], 2, 238, 410, 239, 421, 237 + Math.sin(t), 428);
  },
);
