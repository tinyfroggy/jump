import { room } from '../astra/world.js';
import { salt, sack } from '../astra/engraving.js';
import { ink } from '../../../core/palette.js';

const brass = [ink, '#513748', '#98614c', '#d3a369'];
const iron = [ink, '#303148', '#454e64', '#778997'];

// The suspended intake balance. A shift of workers on one side, their fuel on the other.
function pan(p, x, y, coal) {
  const { box, oval, line, shape, wheel } = p;
  wheel(brass, x, y - 69, 9);
  for (const d of [-1, 1]) {
    const a = x + d * 37;
    line(ink, 3, x, y - 63, a, y);
    for (let i = 0; i < 12; i++) {
      const u = x + d * (1 + i * 3), v = y - 62 + i * 5;
      line(iron[3], 1, u - 1, v, u + d - 1, v + 2);
    }
  }
  if (coal) {
    for (let j = 2; j >= 0; j--) {
      for (let i = j; i < 7 - j; i++) {
        const a = x + i * 10 - 30, b = y - j * 6 - ((i * 7 + j) % 4);
        shape(ink, a - 8, b, a - 4, b - 7, a + 2, b - 8, a + 8, b, a + 4, b + 5, a - 6, b + 4);
        line(iron[2], 2, a - 6, b - 2, a - 3, b - 6, a + 1, b - 6);
        box(brass[2], a + 3, b - 2, 2, 1);
      }
    }
  } else {
    sack(p, x + 9, y - 33, 0.68, iron, -1);
    sack(p, x - 8, y - 41, 0.85, salt);
  }
  shape(ink, x - 43, y - 2, x + 44, y - 2, x + 32, y + 11, x + 10, y + 18, x - 10, y + 18, x - 32, y + 11);
  shape(iron[2], x - 37, y + 2, x + 38, y + 2, x + 27, y + 10, x - 19, y + 12);
  box(brass[2], x - 40, y, 81, 2);
  for (let i = -3; i <= 3; i++) {
    line(ink, 2, x + i * 10, y + 3, x + i * 7, y + 13);
    box(brass[3], x + i * 10, y, 2, 1);
  }
  oval(ink, x, y + 17, 6, 4);
  box(brass[2], x - 2, y + 16, 5, 2);
}

function hall(p) {
  const { box, line, post, wheel, shape } = p;
  // Keep the Intake skyline in the steelwork's openings.
  box('#22223966', 0, 0, 480, 272);
  for (const x of [64, 393]) {
    post(iron, x, 0, 16, 232);
    line(ink, 8, x + 8, 111, x < 200 ? 177 : 286, 16);
    line(iron[2], 3, x + 8, 108, x < 200 ? 177 : 286, 13);
    for (let y = 36; y < 222; y += 31) wheel(iron, x + 8, y, 6);
  }
  for (const x of [177, 287]) post(iron, x - 5, 0, 10, 74);
  // A toothed sector gauge, its needle well off centre.
  for (const [r, c] of [[66, ink], [62, brass[2]], [60, ink], [56, iron[2]], [40, iron[1]]]) {
    for (let j = 0; j <= r; j++) {
      const dx = Math.round(Math.sqrt(r * r - j * j));
      box(c, 232 - dx, 82 - j, dx * 2 + 1, 1);
    }
  }
  for (let i = -12; i <= 12; i++) {
    const a = i * 0.12, u = Math.sin(a), v = -Math.cos(a), r = i % 3 ? 50 : 44;
    line(i % 3 ? ink : brass[3], i % 3 ? 1 : 2, 232 + r * u, 82 + r * v, 232 + 55 * u, 82 + 55 * v);
  }
  shape(ink, 225, 78, 259, 36, 237, 86);
  line(brass[3], 2, 231, 80, 258, 37);
  line(ink, 16, 122, 72, 342, 90);
  line(iron[2], 9, 122, 71, 342, 89);
  line(brass[2], 2, 122, 67, 342, 85);
  for (let i = 0; i < 17; i++) box(ink, 134 + i * 12, 70 + i, 3, 3);
  wheel(brass, 232, 81, 15);
  pan(p, 122, 141, false);
  pan(p, 342, 159, true);
  // A low parapet, coal dust against the foot of the wall.
  for (let i = 0; i < 11; i++) {
    const x = i * 45, y = 192 + (i * 7) % 13;
    box(iron[2], x, y, 45, 36);
    box(iron[1], x + 2, y + 2, 41, 3);
    for (let j = 0; j < 4; j++) box(iron[1], x + 6 + 3 * j, y + 7, 1, 6);
    box(iron[3], x + 38, y + 7, 2, 2);
    box(ink, x, y, 2, 36);
  }
  for (const x of [85, 382]) {
    for (let i = 0; i < 3; i++) {
      const b = 166 + i * 8;
      line(ink, 3, x, 144, x, b, x + (x < 200 ? 16 : -16), b + 20);
      box(iron[3], x - 2, b - 1, 5, 1);
    }
  }
  box('#8297ab38', 0, 207, 480, 18);
}

export default room(hall);
