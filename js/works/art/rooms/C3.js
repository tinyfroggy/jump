import { room } from '../astra/world.js';
import { reed, wax, vein } from '../astra/engraving.js';

export default room(
  ({ tendon, wheel, line, box, oval, shape }) => {
    for (const x of [109, 234, 362]) {
      const r = x === 234 ? wax : reed;
      tendon(reed, x, 0, 12, x, 92, 10);
      wheel(reed, x, 93, 24);
      for (const d of [-1, 1]) {
        tendon(
          r,
          x + d * 12,
          104,
          9,
          x + d * 43,
          132,
          8,
          x + d * 42,
          184,
          8,
          x + d * 16,
          200,
          5,
          x + d * 9,
          180,
          3,
        );
        for (let j = 0; j < 4; j++) {
          const y = 129 + j * 15;
          tendon(r, x + d * 40, y, 5, x + d * 24, y + 9, 3, x + d * 14, y + 8, 2);
        }
      }
    }
    // The old owner's sleeve has continued growing around the hook.
    tendon(vein, 230, 108, 8, 239, 145, 14, 227, 169, 9);
    for (let i = 0; i < 4; i++) tendon(wax, 219 + i * 6, 164, 4, 215 + i * 7, 180, 4, 221 + i * 7, 189, 2);
    for (let i = 0; i < 3; i++) {
      line(vein[3], 2, 228 + i * 4, 118, 236 + i * 3, 135, 232 + i * 4, 154);
      line(wax[3], 2, 220 + i * 7, 178, 224 + i * 7, 184);
    }
    for (const x of [109, 362])
      for (let i = 0; i < 3; i++)
        line(reed[2], 1, x - 20 + i * 13, 123, x - 23 + i * 16, 144, x - 19 + i * 15, 154);
    box(reed[0], 216, 151, 38, 10);
    for (let i = 0; i < 4; i++) oval(reed[3], 222 + i * 8, 156, 2);
  },
  ({ line }, t) => {
    line(wax[3], 1, 217, 159, 211, 174, 213 + Math.sin(t) * 2, 186);
  },
);
