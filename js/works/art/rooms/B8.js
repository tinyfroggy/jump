import { room } from '../astra/world.js';
import { iron, bone, vein, stoker } from '../astra/engraving.js';

// A relay of shoulders operating the last lid. The cuff still has buttons.
export default room(
  (p) => {
    const { line, box, post, tendon, wheel, oval } = p;
    for (const [i, x] of [165, 530, 904, 1336, 1752, 2081].entries()) {
      const y = [51, 82, 128, 157, 115, 69][i];
      post(iron, x - 90, -15, 29, 277);
      for (let j = 0; j < 6; j++) {
        box(iron[0], x - 57, y - 134 + j * 24, 202, 23);
        box(iron[2], x - 57, y - 134 + j * 24, 202, 3);
      }
      tendon(vein, x - 70, y + 17, 11, x + 40, y + 34, 14, x + 142, y - 4, 9);
      wheel(iron, x - 68, y + 16, 26);
      wheel(iron, x + 147, y - 4, 24);
      line(iron[0], 8, x - 82, y + 114, x + 13, y + 114);
      line(iron[2], 2, x - 82, y + 110, x + 13, y + 110);
      line(iron[0], 5, x - 70, y + 49, x - 32, y + 113);
      line(iron[2], 1, x - 70, y + 47, x - 32, y + 111);
      stoker(p, x + 12, y + 114, 1, 1.33);
    }
    tendon(bone, 2379, 10, 47, 2326, 85, 38, 2275, 115, 31);
    for (let i = 0; i < 4; i++) tendon(bone, 2253 + i * 15, 108, 10, 2249 + i * 13, 139, 8, 2263 + i * 13, 152, 7);
    for (let i = 0; i < 4; i++) {
      line(bone[1], 2, 2245 + i * 13, 136, 2251 + i * 13, 132);
      line(bone[3], 2, 2259 + i * 13, 145, 2263 + i * 13, 148);
    }
    line(iron[0], 16, 2308, 44, 2365, 93);
    for (let i = 0; i < 4; i++) oval(iron[3], 2312 + i * 14, 47 + i * 12, 3);
  },
  ({ box }, t) => {
    for (const [i, x] of [165, 530, 904, 1336, 1752, 2081].entries()) {
      const y = [51, 82, 128, 157, 115, 69][i];
      box(bone[2], x - 73, y + 7 + Math.sin(t * 2.6 - i) * 8, 10, 4);
    }
  },
);
