import { room } from '../astra/world.js';
import { bone, iron, vein } from '../astra/engraving.js';

export default room(
  ({ g, line, box, oval, shape, wheel, tendon, post }) => {
    for (const x of [18, 480, 635, 878]) post(iron, x, -10, 34, 560);
    for (const x of [535, 730]) {
      line(iron[0], 6, x - 38, 0, x - 38, 184, x + 38, 184, x + 38, 0);
      wheel(iron, x, 184, 44);
      post(iron, x - 18, 182, 36, 120);
    }
    tendon(bone, 196, 106, 38, 132, 79, 32, 98, 178, 23, 71, 280, 29, 92, 385, 18, 130, 462, 28);
    tendon(vein, 131, 91, 13, 111, 151, 9, 82, 246, 12, 80, 306, 6, 108, 399, 9);
    tendon(bone, 303, 106, 33, 357, 230, 20, 352, 338, 24, 298, 437, 16);
    for (let i = 0; i < 4; i++)
      tendon(bone, 107 + i * 12, 446, 9, 126 + i * 10, 470 - i * 2, 8, 145 + i * 10, 475, 6);
    line(iron[0], 64, 240, 70, 240, 539);
    for (let i = 0; i < 9; i++) {
      const y = 109 + i * 48,
        w = 91 - Math.abs(3 - i) * 9;
      for (const d of [-1, 1]) {
        tendon(bone, 240 + d * 12, y, 10, 240 + d * w, y - 21, 9, 240 + d * (w + 16), y - 42, 4);
        tendon(vein, 240 + d * 33, y + 1, 4, 240 + d * w, y - 13, 4);
      }
      tendon(iron, 240, y - 10, 24, 240, y + 16, 21);
      wheel(bone, 240, y - 13, 14);
    }
    shape(bone[0], 94, 38, 111, 14, 172, 11, 200, 50, 186, 91, 156, 125, 115, 120, 113, 101, 91, 95, 99, 72);
    shape(bone[2], 100, 41, 115, 20, 168, 16, 188, 42, 183, 81, 143, 105, 117, 115, 115, 94, 96, 93, 104, 70);
    shape(bone[1], 99, 51, 164, 62, 138, 88, 112, 83);
    shape(bone[3], 103, 46, 151, 55, 131, 61, 105, 56);
    line(bone[0], 5, 104, 62, 121, 68, 137, 66);
    shape(bone[3], 107, 72, 98, 91, 112, 89);
    shape(bone[0], 114, 97, 150, 86, 128, 107, 117, 108);
    for (const x of [535, 730]) {
      for (const d of [-1, 1]) line(iron[0], 4, x + 38 * d, 191, x + 38 * d, 458);
      for (let i = 0; i < 4; i++) {
        const y = 322 + i * 30;
        tendon(iron, x - 36, y, 13, x + 36, y, 13);
        for (let a = -2; a <= 2; a++) box(bone[2], x + a * 12, y - 6, 2, 8);
      }
      wheel(iron, x, 458, 39);
    }
    for (let i = 0; i < 3; i++) {
      line(bone[1], 2, 116 + i * 7, 436, 126 + i * 7, 450, 130 + i * 7, 451);
      line(bone[3], 2, 142 + i * 10, 467, 149 + i * 10, 469);
    }
    line(bone[1], 2, 113, 40, 138, 47, 164, 45);
    line(bone[1], 1, 117, 36, 138, 43, 151, 42);
    for (let i = 0; i < 5; i++) box(bone[3], 116 + i * 4, 97 - i, 3, 4);
    for (let i = 0; i < 4; i++) {
      line(bone[1], 1, 122 + i * 3, 87, 135 + i * 5, 79);
      line(bone[3], 1, 97 + i * 3, 182, 93 + i * 3, 203, 84 + i * 3, 222);
    }
    line(bone[2], 1, 109, 67, 119, 71, 126, 71);
    wheel(iron, 169, 69, 19);
    for (let i = 0; i < 3; i++) line(iron[0], 6, 177 + i * 5, 72, 213 + i * 8, 64, 226 + i * 8, 0);
    for (const x of [535, 730]) {
      for (const d of [-1, 1]) line(iron[0], 4, x + 38 * d, 191, x + 38 * d, 458);
      for (let i = 0; i < 4; i++) {
        const y = 322 + i * 30;
        tendon(iron, x - 36, y, 13, x + 36, y, 13);
        for (let a = -2; a <= 2; a++) box(bone[2], x + a * 12, y - 6, 2, 8);
      }
      wheel(iron, x, 458, 39);
    }
    for (let i = 0; i < 3; i++) {
      line(bone[1], 2, 116 + i * 7, 436, 126 + i * 7, 450, 130 + i * 7, 451);
      line(bone[3], 2, 142 + i * 10, 467, 149 + i * 10, 469);
    }
    line(bone[1], 2, 113, 40, 138, 47, 164, 45);
    line(bone[1], 1, 117, 36, 138, 43, 151, 42);
    for (let i = 0; i < 5; i++) box(iron[1], 55 + i * 5, 300, 3, 26);
  },
  ({ box }, t) => {
    const phase = (t % 2.4) / 2.4;
    for (let j = 0; j < 9; j++) box('#bc775f', 237, 87 + j * 48 + Math.round(5 * Math.cos(6.28 * phase)), 6, 2);
  },
);
