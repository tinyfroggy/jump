import { room } from '../astra/world.js';
import { reed, wax, vein, sack } from '../astra/engraving.js';

// A chain of sutures passing downward through the loom. At the bottom only the thread comes out.
export default room(
  (p) => {
    const { box, tendon, wheel, line, post, oval } = p;
    post(reed, 354, -10, 31, 1100);
    for (const x of [106, 156]) line(reed[0], 5, x, 0, x, 953);
    for (let j = 0; j < 5; j++) {
      const y = 104 + j * 192,
        x = 132 + j * 16;
      for (let i = 0; i < 6; i++) {
        const a = 175 + j * 10 + i * 21;
        line(reed[0], 2, a, y - 38, a + 6, y - 27, a + 15, y - 30);
      }
      wheel(reed, 131, y, 43);
      wheel(reed, 369, y, 25);
      const r = j < 2 ? reed : j === 2 ? wax : vein;
      tendon(r, 361, y - 13, 11, 289, y - 48, 8, x, y - 31, 6);
      tendon(r, 366, y + 10, 11, 294, y + 59, 8, x + 2, y + 84, 6);
      for (let i = 0; i < 6; i++) {
        const a = 159 + j * 10 + i * 23;
        line(r[1], 3, a, y - 29, a + 14, y + 71);
        line(r[2], 1, a + 2, y - 29, a + 16, y + 71);
      }
      for (let i = 0; i < 4; i++) {
        const a = 178 + i * 26 + j * 11;
        line(r[1], 2, a, y + 23, a + 13, y + 26, a + 19, y + 18);
      }
      if (j < 3) sack(p, 194 + j * 30, y - 20, 1.58 - j * 0.25, j === 0 ? reed : wax, j % 2 ? -1 : 1);
    }
    for (let i = 0; i < 6; i++) tendon(vein, 176 + i * 8, 912, 4, 231 + i * 9, 958, 3, 230 + i * 4, 1072, 2);
    for (let i = 0; i < 4; i++) {
      const x = 119 + i * 9;
      line(wax[1], 2, x, 818, x + 35, 850, x + 50, 905, x + 90, 931);
    }
    oval(reed[0], 241, 987, 32, 67);
    oval(reed[2], 241, 987, 21, 52);
    oval(reed[0], 241, 987, 9, 40);
  },
  ({ box }, t) => {
    for (let j = 0; j < 28; j++) box(reed[2], 104, 33 * j + (Math.floor(t * 14) % 33), 6, 6);
  },
);
