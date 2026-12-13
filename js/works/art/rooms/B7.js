import { room } from '../astra/world.js';
import { iron, bone, vein, stoker } from '../astra/engraving.js';

const gears = [
  [266, 111, 94],
  [570, 30, 173],
  [885, 214, 154],
  [1192, 44, 152],
  [1512, 256, 196],
  [1875, 78, 187],
  [2210, 237, 134],
];
export default room(
  (p) => {
    const { wheel, line, oval, tendon } = p;
    for (const [j, [x, y, r]] of gears.entries()) {
      wheel(iron, x, y, r);
      for (let i = 0; i < 26; i++) {
        const a = ((i + j * 0.5) * Math.PI) / 13,
          c = Math.cos(a),
          s = Math.sin(a);
        line(iron[0], 18, x + c * r * 0.96, y + s * r * 0.96, x + c * r * 1.08, y + s * r * 1.08);
        line(iron[2], 9, x + c * r * 0.96, y + s * r * 0.96, x + c * r * 1.08, y + s * r * 1.08);
        if (i % 2 === 0)
          tendon(
            j % 2 ? vein : bone,
            x + c * r * 0.3,
            y + s * r * 0.3,
            9,
            x + c * r * 0.61 - s * 18,
            y + s * r * 0.61 + c * 18,
            7,
            x + c * r * 0.8,
            y + s * r * 0.8,
            5,
          );
      }
      for (let i = 0; i < 13; i++) {
        const a = (i * Math.PI * 2) / 13;
        oval(iron[2], x + Math.cos(a) * r * 0.81, y + Math.sin(a) * r * 0.81, 4);
      }
      if (j === 2 || j === 4 || j === 5)
        for (let i = 0; i < 7; i++) {
          const a = i * 0.91;
          line(
            vein[1],
            5,
            x + Math.sin(a) * r * 0.68,
            y + Math.cos(a) * r * 0.68,
            x + Math.sin(a + 0.43) * r * 0.64,
            y + Math.cos(a + 0.43) * r * 0.64,
          );
        }
      wheel(iron, x, y, Math.round(r * 0.26));
    }
    stoker(p, 126, 255, 1, 1.36);
    stoker(p, 433, 250, 1, 1.14);
    stoker(p, 2309, 205, -1, 1);
  },
  ({ line }, t, f) => {
    for (const [i, [x, y, r]] of gears.entries())
      if (x > f.cam.x - 210 && x < f.cam.x + 690) {
        const a = ((i % 2 ? -1 : 1) * Math.floor(t * 6) * Math.PI) / 26;
        line(bone[2], 3, x, y, x + Math.cos(a) * r * 0.23, y + Math.sin(a) * r * 0.23);
      }
  },
);
