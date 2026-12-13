import { room } from '../astra/world.js';
import { salt, vein, wax, sack } from '../astra/engraving.js';

export default room(
  (p) => {
    const { line, shape, box, wheel, tendon } = p;
    for (const [x, y, w] of [
      [230, 138, 148],
      [558, 162, 68],
      [714, 139, 61],
      [868, 176, 76],
    ]) {
      shape(salt[0], x - w, 0, x + w, 0, x + w, 61, x + 23, y, x - 23, y, x - w, 61);
      for (let i = -3; i <= 3; i++) {
        const a = x + (i * w) / 4;
        shape(
          salt[i % 2 ? 1 : 2],
          a - 11,
          0,
          a + 10,
          0,
          a + 10,
          57,
          x + 6 * i + 2,
          y - 7,
          x + 6 * i - 3,
          y - 7,
          a - 11,
          57,
        );
        line(salt[3], 1, a - 10, 52, x + 6 * i - 3, y - 9);
      }
      box(salt[0], x - w, 44, 2 * w, 18);
      box(salt[2], x - w, 49, 2 * w, 5);
      for (let i = -2; i <= 2; i++) wheel(salt, x + i * w * 0.36, 52, 8);
      for (const d of [-1, 1]) tendon(wax, x + 45 * d, y - 45, 10, x + 24 * d, y - 7, 9, x + 28 * d, y + 12, 5);
      for (let i = -2; i <= 2; i++) {
        const a = x + i * w * 0.29;
        line(salt[1], 2, a, 67, x + 7 * i, y - 17);
        line(salt[2], 2, x + 7 * i, y - 14, x + 7 * i, y - 10);
      }
      box(vein[0], x - 23, y - 8, 46, 17);
    }
    for (const d of [-1, 1]) {
      const x = 230 + 100 * d;
      tendon(salt, x, 0, 8, x, 48, 7, x - d * 57, 119, 5);
      wheel(salt, x, 53, 11);
      line(vein[1], 3, 230 + d * 30, 131, 230 + d * 41, 128, 230 + d * 42, 116);
    }
    sack(p, 865, 177, 0.9, salt);
  },
  ({ tendon }, t) => {
    for (const [x, y] of [
      [230, 138],
      [558, 162],
      [714, 139],
      [868, 176],
    ])
      for (let i = -2; i <= 2; i++) {
        const a = x + 8 * i;
        tendon(vein, a, y - 3, 5, a + Math.sin(t * 1.4 + i) * 3, y + 10 + Math.sin(t + i) * 4, 4);
      }
  },
);
