import { room } from '../astra/world.js';
import { reed, wax, vein, sack } from '../astra/engraving.js';

// Transilluminated arrivals. The rail perforates the membrane like a needle.
export default room(
  (p) => {
    const { oval, line, tendon, wheel, box } = p;
    for (const [x, y, a, b] of [
      [98, 139, 81, 120],
      [345, 117, 122, 128],
    ]) {
      for (let i = 0; i < 4; i++) oval(reed[i], x, y, a - i * 7, b - i * 7);
      for (const d of [-1, 1])
        for (let j = -2; j <= 2; j++) {
          const z = y + j * 32;
          line(reed[2], 3, x + d * (a - 17), z - 41, x + d * (a - 39), z, x + d * 16, z + 14);
          line(reed[2], 1, x + d * (a - 45), z + 2, x + d * 32, z + 21, x + d * 25, z + 25);
        }
    }
    for (let j = 0; j < 5; j++) {
      const a = 49 + j * 22;
      line(reed[2], 1, 78, a, 84, a + 14, 115, a + 29, 125, a + 51);
      line(reed[2], 1, 357, a, 347, a + 18, 314, a + 24, 306, a + 37);
    }
    line(reed[0], 6, 0, 116, 390, 46, 480, 47);
    for (const [x, y, s] of [
      [89, 107, 0.81],
      [289, 73, 1],
      [348, 64, 1.72],
      [401, 59, 0.6],
    ]) {
      sack(p, x, y, s, reed);
      wheel(reed, x, y - 7, 7);
    }
    for (let i = 0; i < 3; i++) {
      line(reed[2], 1, 276 + i * 16, 137, 292 + i * 16, 156, 326 + i * 13, 162, 333 + i * 13, 173);
      line(reed[1], 1, 342 + i * 19, 34, 358 + i * 18, 41, 354 + i * 18, 51);
    }
    for (let i = 0; i < 3; i++) tendon(vein, 211 + i * 8, 154, 5, 213 + i * 12, 203, 6, 180 + i * 18, 261, 5);
    box(wax[2], 215, 209, 26, 4);
  },
  ({ line }, t) => {
    line(wax[1], 2, 359, 98, 368, 110, 376 + Math.sin(t) * 2, 114);
  },
);
