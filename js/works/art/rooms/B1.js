import { makeCanvas } from '../../../core/art.js';
import { room } from '../astra/world.js';
import { bone, iron, vein, stoker, pen } from '../astra/engraving.js';

// An ascending sectional view. Vertebrae shed their cast-iron casings towards the crown.
export default room(
  (p) => {
    const { g, line, tendon, post } = p;
    const axle = makeCanvas(96, 96),
      hub = pen(axle.getContext('2d'));
    hub.wheel(iron, 48, 48, 46);
    hub.wheel(bone, 48, 48, 24);
    const ribs = new Map();
    for (const [r, a] of [
      [bone, 116],
      [vein, 129],
      [iron, 145],
    ]) {
      const rib = makeCanvas(420, 216);
      const brush = pen(rib.getContext('2d'));
      for (const d of [-1, 1]) {
        brush.tendon(r, 210, 151, 32, 210 + d * a, 102, 21, 210 + d * (a + 54), 21, 9);
        brush.tendon(iron, 210, 182, 20, 210 + d * a, 135, 12, 210 + d * (a + 35), 108, 5);
      }
      ribs.set(r, rib);
    }
    for (const x of [1015, 1367]) post(iron, x, 0, 26, 2510);
    for (let j = 0; j < 10; j++) {
      const y = 101 + j * 264,
        x = 1191 + Math.round(Math.sin(j * 0.9) * 54);
      const r = j < 3 ? bone : j < 6 ? vein : iron;
      g.drawImage(ribs.get(r), x - 210, y - 151);
      for (const d of [-1, 1]) {
        const a = x + d * (j < 3 ? 116 : j < 6 ? 129 : 145);
        line(iron[0], 3, a, y - 59, a, y - 210);
        if (j % 3 === 1) stoker(p, a - d * 34, y - 56, d, 0.77);
      }
      tendon(r, x, y, 44, x - 6, y + 97, 28, 1191 + Math.round(Math.sin((j + 1) * 0.9) * 54), y + 260, 40);
      for (let i = 0; i < 4; i++) {
        const b = y + 55 + i * 18;
        line(r[0], 5, x - 31, b, x, b + 9, x + 23, b);
        line(r[2], 2, x - 31, b - 3, x, b + 6, x + 23, b - 3);
      }
      if (j === 3 || j === 7) {
        for (let i = 0; i < 4; i++)
          tendon(vein, x - 28 + i * 12, y + 23, 4, x - 39 + i * 16, y + 95, 6, x - 12 + i * 9, y + 158, 3);
      }
      g.drawImage(axle, x - 48, y - 48);
    }
  },
  ({ box }, t, f) => {
    for (let i = 0; i < 12; i++)
      box('#cc8762', 1030 + ((i * 139) % 317), f.cam.y + 270 - ((i * 71 + t * 19) % 270), 1, 3);
  },
  null,
  (p) => {
    const { box, line, post, wheel } = p;
    // A tiny inspection bridge laid across the furnace gulf.
    for (const x of [53, 380, 820, 1100]) {
      post(iron, x, 2448, 19, 265);
      wheel(iron, x + 9, 2600, 22);
    }
    line(iron[0], 6, 60, 2600, 390, 2631, 834, 2600, 1110, 2627);
    for (let i = 0; i < 27; i++) {
      line(iron[1], 2, 70 + i * 30, 2607, 100 + i * 30, 2646, 130 + i * 30, 2607);
      box(bone[2], 70 + i * 30, 2616, 3, 3);
    }
    for (let i = 0; i < 7; i++) stoker(p, 105 + i * 33, 2603 + i * 3, 1, 0.42, iron);
    for (let i = 0; i < 3; i++) line(bone[2], 1, 111, 2574 + i * 4, 138, 2577 + i * 4);
  },
);
