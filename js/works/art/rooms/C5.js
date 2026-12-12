import { room } from '../astra/world.js';
import { wax, reed, vein } from '../astra/engraving.js';

export default room(
  ({ box, shape, line, tendon, wheel, post }) => {
    for (const x of [0, 327, 832, 1167, 1360]) {
      post(reed, x, 0, 34, 272);
      for (let j = 0; j < 6; j++) {
        box(reed[0], x + 28, j * 45, 112, 45);
        for (let i = 0; i < 13; i++) {
          const y = j * 45 + ((i * 7 + j * 11) % 14);
          box(reed[1 + (i % 2)], x + 34 + i * 8, y, 6, 42 - y + j * 45);
          box(reed[3], x + 34 + i * 8, y + 5, 5, 1);
        }
      }
    }
    // The clerk used to keep a finger between the leaves. They grew round it.
    for (const d of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const y = 192 - i * 10;
        shape(
          reed[0],
          720,
          y,
          720 + d * 94,
          y - 36,
          720 + d * 208,
          y - 41 - i * 7,
          720 + d * 194,
          y - 27 - i * 7,
          720 + d * 78,
          y - 15,
          720,
          y + 30,
        );
        line(reed[2], 4, 720, y, 720 + d * 94, y - 36, 720 + d * 206, y - 41 - i * 7);
        line(reed[3], 1, 720, y - 2, 720 + d * 94, y - 38, 720 + d * 206, y - 43 - i * 7);
      }
    }
    tendon(wax, 708, 218, 36, 709, 147, 30, 696, 105, 38);
    for (const [x, y, z, b, a, c] of [
      [669, 107, 633, 94, 603, 56],
      [673, 92, 652, 61, 642, 19],
      [690, 82, 684, 43, 685, 2],
      [706, 84, 718, 49, 731, 16],
      [721, 109, 755, 100, 777, 72],
    ]) {
      tendon(wax, x, y, 11, z, b, 9, a, c, 6);
      tendon(vein, x + 4, y, 4, z + 4, b, 4, a + 4, c, 2);
      wheel(reed, z, b, 7);
      line(reed[0], 2, a, c, a, 0);
    }
    for (let j = 0; j < 4; j++) {
      line(wax[1], 1, 670 + j * 6, 97, 677 + j * 6, 105, 681 + j * 6, 120);
      line(wax[3], 1, 674 + j * 6, 97, 681 + j * 6, 105);
    }
    shape(vein[0], 680, 102, 710, 85, 718, 123, 704, 164, 687, 127);
    for (let i = 0; i < 7; i++) {
      line(wax[3], 2, 679 + i * 2, 104 + i * 7, 713 - i, 97 + i * 8);
      box(vein[2], 676 + i * 2, 103 + i * 7, 4, 3);
    }
    for (let i = 0; i < 5; i++) {
      line(reed[2], 1, 591, 158 + i * 5, 652, 166 + i * 5, 677, 180 + i * 5);
      line(reed[2], 1, 751, 185 + i * 5, 825, 162 + i * 5, 877, 164 + i * 5);
    }
    for (let i = 0; i < 5; i++) tendon(vein, 686 + i * 9, 138, 3, 692 + i * 7, 172, 4, 693 + i * 10, 208, 3);
    for (let i = 0; i < 6; i++)
      line(vein[1], 3, 704 + i * 4, 136, 749 + i * 9, 127 + i * 4, 821 + i * 11, 118 + i * 6);
  },
  ({ line }, t) => {
    const y = Math.round(Math.sin(t * 1.6) * 3);
    line(wax[2], 2, 718, 116, 753, 112 + y, 802, 111);
  },
);
