import { room } from '../astra/world.js';
import { salt, wax, vein } from '../astra/engraving.js';

// Finger scratches inside a cast made to the measure of its occupant.
export default room(
  ({ box, oval, line, tendon, shape, wheel, post }) => {
    for (const x of [47, 323]) post(salt, x, 0, 31, 280);
    for (const x of [96, 123, 145]) {
      line(salt[1], 2, x, 0, x, 157);
      oval(salt[0], x, 163, 9, 23);
      oval(salt[2], x - 2, 159, 5, 17);
      box(salt[1], x - 9, 163, 19, 4);
    }
    for (const d of [-1, 1]) {
      tendon(
        salt,
        224 + d * 24,
        207,
        13,
        224 + d * 58,
        158,
        12,
        224 + d * 59,
        121,
        9,
        224 + d * 38,
        82,
        9,
        224 + d * 35,
        0,
        7,
      );
      for (let j = 0; j < 6; j++) {
        const x = 224 + d * (52 - j * 3),
          y = 132 + j * 12;
        tendon(j < 3 ? wax : salt, x, y, 6, 224 + d * 23, y + 9, 4, 224 + d * 17, y + 15, 2);
      }
      wheel(salt, 224 + d * 58, 124, 12);
    }
    oval(salt[0], 224, 144, 33, 60);
    oval(salt[2], 224, 144, 30, 57);
    oval(salt[1], 224, 144, 27, 54);
    oval(salt[0], 224, 126, 13, 19);
    shape(salt[0], 202, 146, 222, 138, 246, 145, 238, 186, 210, 189);
    for (let j = 0; j < 4; j++) line(wax[3], 1, 211 + 4 * j, 153, 214 + 4 * j, 165);
    line(wax[3], 1, 209, 164, 230, 154);
    for (let j = 0; j < 4; j++) line(vein[1], 2, 246 + j * 3, 131, 248 + j * 3, 151, 241 + j * 3, 176);
    for (let i = 0; i < 5; i++) {
      line(salt[1], 1, 178 + i * 2, 159 + i * 6, 192 + i * 2, 173 + i * 5);
      line(wax[1], 1, 256 + i * 3, 147, 254 + i * 3, 166);
    }
    line(wax[2], 1, 213, 169, 221, 168, 225, 170, 230, 168);
    for (const d of [-1, 1]) {
      line(salt[3], 2, 224 + d * 8, 108, 224 + d * 16, 118, 224 + d * 16, 134);
      line(wax[1], 2, 224 + d * 13, 133, 224 + d * 10, 142, 224 + d * 18, 148);
      for (let i = 0; i < 4; i++) box(salt[2], 224 + d * 23, 147 + i * 9, 3, 3);
    }
    const stamp = ['111010100100111', '101010101100001', '101011100100010', '101000100100010', '111000101110010'];
    stamp.forEach((row, y) =>
      [...row].forEach((a, x) => {
        if (a === '1') box(salt[3], 210 + x * 2, 94 + y * 2, 1, 2);
      }),
    );
  },
  ({ box }, t) => {
    for (let j = 0; j < 4; j++) box('#b6bbb0', 165 + j * 29, 97 + ((t * 13 + j * 31) % 120), 1, 2);
  },
);
