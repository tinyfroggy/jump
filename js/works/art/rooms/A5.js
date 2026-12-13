import { room } from '../astra/world.js';
import { salt, iron, wax, sack } from '../astra/engraving.js';

export default room(
  (p) => {
    const { line, box, wheel, post, oval } = p;
    post(salt, 120, 0, 48, 256);
    post(salt, 402, 0, 33, 258);
    for (let i = 0; i < 4; i++) {
      line(salt[1], 3, 111, 60 + i * 58, 351, 145 + i * 7);
      oval(salt[1], 351, 155, 12 - i * 2, 21 - i * 4);
    }
    box(iron[0], 474, 34, 413, 13);
    box(salt[2], 474, 36, 413, 3);
    for (const [x, y, s] of [
      [523, 105, 1],
      [612, 88, 1.35],
      [752, 113, 1.7],
      [846, 78, 2.45],
    ]) {
      wheel(salt, x, 40, 12);
      sack(p, x, y, s, iron, -1);
      const b = y + s * 18;
      for (let i = 0; i < 5; i++)
        oval([salt[0], wax[2], wax[1], wax[2], iron[0]][i], x, b, Math.round(s * (12 - i * 2)));
      for (const [a, c] of [
        [-4, -5],
        [-8, -3],
        [-6, 0],
        [3, -8],
        [6, 4],
      ]) {
        oval(iron[0], x + a * s, b + c * s, 2);
        box(wax[3], x + a * s - 1, b + c * s - 3, 2, 1);
      }
      line(iron[0], 2, x - 11 * s, b - 9 * s, x + 7 * s, b + 8 * s);
    }
    line(iron[0], 8, 836, 106, 815, 86, 809, 53);
    line(wax[2], 4, 836, 106, 815, 86, 809, 53);
    for (let i = 0; i < 4; i++) line(wax[3], 1, 808 + i, 55, 804 + i * 3, 44 + (i % 2) * 3);
    for (let i = 0; i < 5; i++) {
      box(iron[0], 168 + i * 17, 193 - i * 2, 14, 8);
      box(wax[2], 171 + i * 17, 195 - i * 2, 7, 2);
    }
    box(iron[0], 249, 222, 35, 5);
    for (const x of [252, 277]) box(iron[1], x, 227, 5, 30);
  },
  ({ box }, t) => {
    for (const x of [523, 612, 752, 846]) box(salt[3], x - 4 + Math.sin(t * 0.7) * 2, 38, 5, 2);
  },
);
