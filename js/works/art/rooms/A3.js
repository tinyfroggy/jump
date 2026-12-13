import { room } from '../astra/world.js';
import { salt, wax, iron, sack } from '../astra/engraving.js';

// The diverter has caught a sling by one strap.
export default room(
  (p) => {
    const { line, shape, wheel, post, box } = p;
    for (let i = 0; i < 4; i++) {
      const a = i * 13;
      line(salt[1], 2, 34 + a, 0, 168 + a, 182, 160 + a * 0.6, 382, 80 + a, 548);
      line(salt[2], 1, 437 - a, 0, 339 - a, 140, 352 - a, 358, 441 - a, 534);
    }
    post(salt, 261, 0, 36, 168);
    for (const x of [36, 390]) post(salt, x, 272, 47, 282);
    for (let i = 0; i < 4; i++) {
      const a = i * 9;
      shape(salt[i], 273 + a, 146, 304, 153, 407 - a, 248, 391 - a, 260, 262 + a, 179);
    }
    for (let i = 0; i < 5; i++) line(salt[0], 3, 299 + i * 18, 174 + i * 15, 291 + i * 18, 181 + i * 15);
    for (let i = 0; i < 4; i++) {
      line(salt[2], 2, 324 + i * 14, 186 + i * 13, 315 + i * 14, 198 + i * 13);
      line(iron[1], 1, 326 + i * 14, 192 + i * 13, 319 + i * 14, 201 + i * 13);
    }
    for (let i = 0; i < 3; i++) line(wax[2], 2, 172 + i * 6, 215, 179 + i * 5, 220, 196 + i * 3, 218);
    wheel(iron, 280, 161, 35);
    line(wax[1], 3, 281, 162, 220, 215, 194, 219, 187, 231);
    sack(p, 187, 231, 1.6, iron, -1);
    line(salt[0], 6, 40, 359, 93, 410, 328, 487, 432, 477);
    for (let j = 0; j < 4; j++) line(salt[2], 1, 43 + j * 6, 350, 103 + j * 18, 407, 347, 481);
    for (let i = 0; i < 7; i++) box(wax[2], 78 + i * 8, 385 + i * 5, 3, 12);
  },
  ({ box }, t) => {
    for (let i = 0; i < 4; i++) box('#475067', 224 + i * 37, (t * 77 + 123 * i) % 550, 2, 7);
  },
);
