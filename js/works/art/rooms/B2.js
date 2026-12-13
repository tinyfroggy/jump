import { room } from '../astra/world.js';
import { bone, iron, vein, stoker } from '../astra/engraving.js';

const bellows = [
  [166, 53],
  [667, 66],
  [1074, 85],
  [1672, 98],
  [2151, 73],
  [2752, 110],
  [3130, 63],
];
export default room(
  (p) => {
    const { tendon, oval, shape, line, post, wheel, box } = p;
    for (const [j, [x, w]] of bellows.entries()) {
      const torn = j === 6;
      for (const d of [-1, 1]) {
        post(iron, x + d * (w + 84), 0, 17, 258);
        const a = x + d * w,
          b = torn && d > 0 ? 185 : 109;
        tendon(iron, x + d * 15, 0, 12, x + d * 17, 51, 12, a, 78, 10);
        oval(vein[0], x + d * w * 0.53, 130, Math.floor(w * 0.53), 85);
        oval(vein[1], x + d * w * 0.53, 130, Math.floor(w * 0.49), 77);
        for (let i = 0; i < 7; i++) {
          const y = 75 + i * 19,
            l = Math.round(Math.sin((i + 2) * 0.29) * w);
          tendon(
            j < 2 ? iron : bone,
            x + d * 9,
            y,
            5,
            x + d * l * 0.76,
            y - 12,
            6,
            x + d * l,
            y - 23 + (torn ? i * 9 : 0),
            4,
          );
        }
        wheel(iron, a, b, 16);
        const n = j === 0 ? 0 : j === 6 ? 1 : j > 2 ? 3 : 2;
        if (n) {
          line(iron[0], 7, a + d * 24, 237, a + d * (55 + n * 59), 237);
          line(iron[2], 2, a + d * 24, 234, a + d * (55 + n * 59), 234);
          line(iron[0], 4, a + d * 24, 236, a, 165);
        }
        for (let k = 0; k < n; k++) stoker(p, a + d * (40 + k * 59), 236, -d, k === 0 ? 1.25 : 0.91);
        if (n) line(iron[0], 3, a, b, a, 164, a + d * (n - 1) * 59, 182);
      }
      for (let i = 0; i < 4; i++) {
        line(vein[0], 2, x - 20, 143 + i * 9, x - 10, 150 + i * 9, x + 22, 141 + i * 9);
      }
      post(iron, x - 9, 28, 18, 206);
      if (torn)
        for (let i = 0; i < 5; i++)
          tendon(vein, x - 47 + i * 9, 136, 5, x - 37 + i * 9, 185, 3, x - 64 + i * 9, 230, 2);
      if (!j) {
        box(iron[0], 293, 225, 76, 6);
        for (const a of [302, 351]) box(iron[1], a, 230, 5, 30);
      }
    }
  },
  ({ box, line }, t, f) => {
    for (const [x, w] of bellows)
      if (x > f.cam.x - 130 && x < f.cam.x + 610 && x !== 3130) {
        const lift = Math.round(11 * Math.sin(t * 2.62 + x * 0.03));
        for (const d of [-1, 1]) {
          line(vein[2], 4, x + d * 10, 93 + lift, x + d * (w * 0.61), 86 + lift, x + d * (w * 0.78), 74);
          box(bone[2], x - 6, 95 + lift, 12, 21);
        }
      }
  },
);
