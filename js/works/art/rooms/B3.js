import { room } from '../astra/world.js';
import { iron, bone, vein } from '../astra/engraving.js';

// The repair trestle. The patient holds a spare hand across the chest.
export default room(
  ({ post, line, box, oval, tendon, wheel, shape }) => {
    for (const x of [123, 483, 811]) post(iron, x, 0, 31, 270);
    box(iron[0], 137, 153, 379, 18);
    box(iron[2], 140, 155, 370, 4);
    for (const x of [195, 446]) wheel(iron, x, 168, 27);
    tendon(bone, 266, 120, 27, 323, 117, 31, 372, 125, 21, 394, 88, 15, 448, 129, 11);
    oval(bone[0], 223, 120, 34, 29);
    oval(bone[2], 220, 120, 30, 26);
    shape(bone[1], 191, 120, 211, 98, 235, 96, 248, 121, 236, 138, 212, 140);
    line(bone[0], 4, 208, 110, 216, 115, 226, 112);
    shape(bone[2], 202, 105, 221, 89, 224, 103);
    line(bone[0], 3, 227, 102, 235, 105, 239, 111);
    for (let i = 0; i < 4; i++) box(bone[3], 228 + i * 3, 104 + i, 2, 2);
    line(iron[0], 6, 202, 97, 200, 123, 206, 153);
    line(iron[2], 2, 202, 97, 200, 123, 206, 153);
    tendon(iron, 425, 122, 9, 443, 135, 11, 459, 118, 6);
    wheel(iron, 394, 89, 12);
    for (let i = 0; i < 6; i++) tendon(vein, 265 + i * 13, 123, 6, 267 + i * 13, 105, 6, 274 + i * 13, 94, 4);
    tendon(bone, 263, 134, 13, 323, 144, 11, 344, 106, 8);
    for (let i = 0; i < 4; i++) tendon(bone, 337 + i * 5, 108, 4, 329 + i * 5, 90, 3);
    for (let i = 0; i < 4; i++) {
      line(bone[1], 1, 249 + i * 9, 135, 258 + i * 9, 140, 261 + i * 9, 140);
      box(bone[3], 329 + i * 5, 90, 2, 4);
    }
    line(vein[1], 2, 351, 113, 361, 124, 382, 120, 393, 103);
    post(iron, 292, -15, 24, 88);
    wheel(iron, 304, 71, 18);
    line(iron[0], 4, 304, 82, 304, 103);
    for (let j = 0; j < 3; j++) {
      const x = 610 + j * 40;
      line(iron[0], 3, x, 0, x, 79 + j * 31);
      wheel(iron, x, 79 + j * 31, 14);
      line(iron[0], 5, x, 89 + j * 31, x + 10, 119 + j * 31);
    }
    box(iron[0], 745, 183, 102, 65);
    box(bone[2], 765, 194, 48, 33);
    line(iron[1], 2, 773, 217, 773, 207, 782, 200, 790, 207, 790, 217, 773, 217);
    oval(bone[3], 805, 201, 4);
  },
  ({ line }, t) => {
    if (t % 4 < 1) line('#c39074', 1, 304, 95, 299, 99, 306, 104);
  },
);
