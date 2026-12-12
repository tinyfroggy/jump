import { room } from '../astra/world.js';
import { iron, bone, vein, sack } from '../astra/engraving.js';

export default room(
  (p) => {
    const { line, box, tendon, wheel, post, shape } = p;
    post(iron, 39, 0, 52, 1904);
    for (let j = 0; j < 7; j++) {
      const y = 44 + j * 271,
        x = [312, 266, 194, 351, 288, 209, 325][j];
      const r = j < 2 ? bone : j < 5 ? vein : iron;
      tendon(iron, 60, y, 28, x, y + 54, 31, x + 12, y + 133, 26);
      for (let i = 0; i < 3; i++) {
        const a = 87 + (i * (x - 95)) / 3;
        line(iron[0], 7, a, y + (54 * (a - 60)) / (x - 60) - 28, a - 12, y + (54 * (a - 60)) / (x - 60) + 22);
        line(iron[2], 2, a, y + (54 * (a - 60)) / (x - 60) - 27, a - 12, y + (54 * (a - 60)) / (x - 60) + 21);
      }
      if (j % 2)
        for (let i = 0; i < 3; i++)
          tendon(r, x - 28 + i * 11, y + 92, 7, x - 36 + i * 12, y + 119, 6, x - 28 + i * 15, y + 139, 5);
      wheel(iron, x, y + 54, 42);
      shape(r[0], x - 44, y + 107, x + 64, y + 107, x + 44, y + 167, x - 20, y + 167);
      for (let i = 0; i < 5; i++) {
        const a = x - 30 + i * 19;
        tendon(r, a, y + 114, 8, a + 5, y + 152, 6, a + 2, y + 179 + (i % 2) * 13, 4);
      }
      for (let i = 0; i < 4; i++) line(iron[0], 3, 68, y + 88 + i * 5, x - 22, y + 155 + i * 8);
      if (j === 2 || j === 5) sack(p, x + 9, y + 181, 1.55, iron, j === 2 ? 1 : -1);
      if (j === 4) {
        tendon(vein, x + 15, y + 155, 9, x + 57, y + 190, 13, x + 77, y + 175, 8);
        for (let i = 0; i < 4; i++)
          tendon(bone, x + 64 + i * 5, y + 184, 4, x + 63 + i * 6, y + 168, 3, x + 57 + i * 6, y + 164, 2);
      }
      if (j === 6) for (let i = 0; i < 5; i++) box(bone[2], 122 + i * 6, 1721, 3, 14);
    }
  },
  ({ box }, t) => {
    for (const [i, x] of [312, 266, 194, 351, 288, 209, 325].entries()) {
      for (let n = 0; n < 4; n++)
        box(i < 3 ? bone[2] : iron[2], x - 17 + n * 13, 216 + i * 271 + ((t * 63 + 23 * n) % 87), 2, 7);
    }
  },
);
