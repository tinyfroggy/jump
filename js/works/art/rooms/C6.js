import { room } from '../astra/world.js';
import { reed, wax, vein } from '../astra/engraving.js';

// The voice has worn a mouth in the pipe.
export default room(
  ({ box, line, tendon, oval, wheel, shape }) => {
    for (const d of [-1, 1]) {
      shape(vein[0], 236 + d * 240, 0, 236 + d * 16, 0, 236 + d * 81, 271, 236 + d * 22, 544, 236 + d * 240, 544);
      for (let i = 0; i < 4; i++)
        line(vein[1], 5, 236 + d * (30 + i * 10), 0, 236 + d * (74 + i * 8), 272, 236 + d * (23 + i * 9), 544);
    }
    for (let i = 0; i < 10; i++) {
      const y = i * 60 - 30;
      for (const d of [-1, 1]) {
        const x = 236 + d * (78 + Math.sin(i * 1.6) * 35);
        tendon(vein, 236 + d * 261, y - 10, 34, x + d * 46, y + 13, 31, x, y + 47, 24);
        tendon(wax, 236 + d * 244, y - 22, 12, x + d * 68, y + 1, 10, x, y + 33, 6);
        for (let n = 0; n < 4; n++)
          line(
            vein[1],
            2,
            x + d * (66 + n * 11),
            y + 14,
            x + d * (54 + n * 11),
            y + 26,
            x + d * (49 + n * 11),
            y + 39,
          );
      }
    }
    for (let j = 0; j < 2; j++) {
      const y = 141 + j * 227,
        x = 214 + j * 54;
      oval(vein[0], x, y, 103, 69);
      for (const d of [-1, 1]) {
        tendon(vein, x - 99, y, 9, x - 33, y + d * 42, 19, x + 23, y + d * 48, 16, x + 93, y + 4, 7);
        for (let i = 0; i < 9; i++) {
          const a = i * 15 - 60,
            b = 30 - Math.abs(a) * 0.22;
          shape(
            wax[2],
            x + a - 5,
            y + d * b,
            x + a + 6,
            y + d * b,
            x + a + 4,
            y + d * (b - 9),
            x + a - 4,
            y + d * (b - 11),
          );
        }
      }
      tendon(vein, x + 16, y - 42, 7, x + 8, y - 13, 8, x + 17, y, 9);
    }
    for (let i = 0; i < 5; i++) {
      const y = 207 + i * 17;
      line(vein[1], 3, 131, y, 165, y + 12, 187, y + 9);
      line(vein[2], 1, 140, y + 6, 165, y + 15, 176, y + 14);
    }
    tendon(reed, 222, 382, 11, 301, 399, 12, 359, 440, 16, 456, 439, 17);
    wheel(reed, 346, 431, 23);
    for (let j = 0; j < 4; j++) tendon(wax, 290 + j * 7, 412, 4, 295 + j * 7, 395, 4, 301 + j * 7, 394, 3);
  },
  ({ oval }, t) => {
    for (let j = 0; j < 2; j++) oval(vein[2], 231 + 54 * j, 141 + 227 * j + Math.sin(t * 1.6) * 3, 7, 9);
  },
);
