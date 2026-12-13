import { room } from '../astra/world.js';
import { reed } from '../astra/engraving.js';

const dusk = ['#10182a', '#172638', '#233749', '#39505c'];
// The appeals chamber. An empty chair under two great folds of the binding.
export default room(
  ({ box, line, oval, tendon, shape, wheel }) => {
    for (const d of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const x = 480 + d * (89 + i * 41),
          y = 65 + i * 34;
        tendon(dusk, 480 + d * 26, 179, 10, x, y, 14, x + d * 93, y - 103, 9, x + d * 128, 0, 5);
        line(dusk[2], 3, x, y, x + d * 48, y + 113, x + d * 29, y + 212);
      }
      for (let i = 0; i < 5; i++) {
        const x = 480 + d * (391 - i * 37);
        tendon(dusk, x, 540, 17, x + d * 34, 456, 13, x + d * 128, 394, 9);
      }
      for (let i = 0; i < 8; i++) {
        const x = 480 + d * (116 + i * 37),
          y = 86 + i * 31;
        line(dusk[2], 2, x, y, x + d * 22, y + 41, x + d * 42, y + 48);
        line(dusk[1], 3, x + d * 8, y + 13, x + d * 24, y + 7);
      }
      wheel(dusk, 480 + 385 * d, 194, 58);
    }
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = 480 + d * (244 + i * 47),
          y = 100 + i * 42;
        line(dusk[3], 2, x, y, x + d * 17, y - 6, x + d * 31, y - 1);
        line(dusk[3], 2, x + d * 8, y + 11, x + d * 24, y + 5, x + d * 36, y + 10);
      }
    }
    box(reed[0], 223, 468, 10, 61);
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = 480 + d * (244 + i * 47),
          y = 100 + i * 42;
        line(dusk[3], 2, x, y, x + d * 17, y - 6, x + d * 31, y - 1);
        line(dusk[3], 2, x + d * 8, y + 11, x + d * 24, y + 5, x + d * 36, y + 10);
      }
    }
    box(reed[0], 223, 503, 48, 8);
    box(reed[0], 263, 504, 7, 26);
    box(reed[2], 225, 469, 4, 35);
    box(reed[2], 225, 503, 44, 2);
    line(reed[1], 3, 230, 480, 245, 495, 265, 495, 265, 504);
  },
  null,
  ({ box, oval, line }, w, h) => {
    box(dusk[0], 0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      oval(i % 2 ? dusk[1] : dusk[2], w / 2, h * 0.53, 219 - i * 36, 178 - i * 29);
    }
    for (let i = 0; i < 31; i++) {
      const a = i * 0.203;
      line(
        dusk[0],
        2,
        w / 2 + 51 * Math.cos(a),
        h * 0.53 + 44 * Math.sin(a),
        w / 2 + 221 * Math.cos(a),
        h * 0.53 + 180 * Math.sin(a),
      );
    }
  },
);
