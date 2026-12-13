import { room } from '../astra/world.js';
import { salt, iron, bone } from '../astra/engraving.js';

export default room(
  ({ box, oval, line, shape, wheel, post }) => {
    box(iron[0], 0, 0, 253, 264);
    box(iron[1], 39, 94, 174, 159);
    for (let i = 0; i < 4; i++) {
      box(iron[0], 57 + i * 37, 105, 34, 71);
      box(bone[1], 60 + i * 37, 109, 28, 63);
      shape(bone[2], 60 + i * 37, 109, 88 + i * 37, 109, 60 + i * 37, 153);
    }
    for (let i = 0; i < 4; i++) {
      line(bone[3], 1, 64 + i * 37, 111, 64 + i * 37, 140);
      line(iron[1], 1, 67 + i * 37, 140, 84 + i * 37, 120);
    }
    box(iron[0], 40, 177, 177, 6);
    for (let j = 0; j < 3; j++) {
      box(iron[0], 58 + j * 42, 188, 36, 24);
      box(iron[2], 62 + j * 42, 191, 27, 13);
      box(iron[1], 67 + j * 42, 195, 17, 2);
    }
    for (let i = 0; i < 6; i++) line(iron[0], 1, 64 + i * 3, 123, 70 + i * 3, 135);
    post(iron, 216, 0, 29, 261);
    oval(iron[0], 199, 124, 49);
    oval(bone[2], 199, 124, 44);
    oval(bone[3], 199, 124, 39);
    for (let j = 0; j < 21; j++) {
      const a = 2.5 + j * 0.22;
      line(
        iron[1],
        j % 5 ? 1 : 3,
        199 + 37 * Math.cos(a),
        124 + 37 * Math.sin(a),
        199 + 30 * Math.cos(a),
        124 + 30 * Math.sin(a),
      );
    }
    wheel(iron, 199, 124, 9);
    line(iron[0], 3, 199, 134, 199, 151, 295, 167);
    for (const x of [260, 331]) line(iron[0], 2, 295, 167, x, 217);
    shape(iron[0], 247, 211, 345, 211, 320, 231, 273, 231);
    box(bone[2], 250, 212, 92, 3);
    // A folded blanket, just heavy enough to bias the pointer.
    box(iron[1], 271, 201, 48, 10);
    box(bone[1], 275, 196, 41, 12);
    for (const x of [282, 310]) box(bone[3], x, 197, 2, 10);
  },
  ({ line }, t) => line('#342338', 2, 199, 124, 188 + Math.sin(t) * 2, 95),
);
