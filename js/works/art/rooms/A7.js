import { room } from '../astra/world.js';
import { salt, iron, bone, sack } from '../astra/engraving.js';

export default room(
  (p) => {
    const { line, post, box, wheel, shape } = p;
    for (const x of [72, 364]) post(salt, x, -20, 33, 850);
    shape(bone[1], 480, 20, 480, 229, 310, 218, 310, 53);
    for (let i = 0; i < 3; i++)
      shape(bone[2], 480, 32 + i * 56, 480, 68 + i * 56, 306, 96 + i * 41, 306, 65 + i * 41);
    for (let i = 0; i < 5; i++) box(bone[1], 321 + 32 * i, 0, 5, 200);
    for (const x of [171, 301]) {
      line(iron[0], 7, x, 0, x, 816);
      line(salt[2], 2, x - 1, 0, x - 1, 816);
      wheel(iron, x, 109, 47);
      wheel(salt, x, 705, 35);
    }
    for (let i = 0; i < 3; i++) {
      const y = 288 + i * 168;
      line(iron[1], 5, 77, y, 383, y + 98);
      line(salt[2], 1, 77, y - 3, 383, y + 95);
      for (let j = 0; j < 8; j++) box(iron[1], 95 + j * 37, y + 4 + j * 12, 4, 11);
    }
    for (let i = 0; i < 7; i++) line(iron[0], 3, 164 + i * 2, 108, 299 + i * 2, 108);
    box(iron[0], 193, 381, 90, 156);
    for (let i = 0; i < 7; i++) box(salt[1], 198, 391 + i * 20, 80, 17);
    for (let i = 0; i < 3; i++) {
      wheel(iron, 239, 411 + i * 46, 21);
      line(salt[2], 3, 210, 394 + i * 46, 269, 428 + i * 46);
    }
    for (const x of [207, 233, 259]) {
      sack(p, x, 544, 1, iron);
      line(salt[2], 1, x - 4, 544, x + 4, 544);
    }
    for (let j = 0; j < 5; j++) {
      const x = 193 + j * 23;
      line(iron[0], 2, x, 537, x, 605);
      box(salt[2], x - 1, 596, 3, 8);
    }
    box(iron[0], 189, 605, 105, 7);
    for (let i = 0; i < 4; i++) line(bone[2], 1, 189 + 5 * i, 408, 191 + 5 * i, 416);
  },
  ({ box }, t) => {
    for (let i = 0; i < 33; i++) box('#71778a', 168, i * 26 + (Math.floor(t * 8) % 26), 6, 4);
  },
);
