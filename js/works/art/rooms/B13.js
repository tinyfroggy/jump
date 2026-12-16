import { room } from '../astra/world.js';
import { ink } from '../../../core/palette.js';

const plum = [ink, '#372039', '#603047', '#945064'];
const wood = [ink, '#4b293e', '#89504d', '#bf8260'];
const silk = [ink, '#5b203f', '#9b3756', '#cd6065'];

// Warps and swags in the loft behind the Matron's frame.
function drapery({ box, shape, line }, w, h) {
  box('#623148', 0, 0, w, h);
  for (let x = 0; x < w; x += 36) {
    const y = 112 + (x * 7) % 83;
    shape('#67334d', x, 0, x + 27, 0, x + 19, y, x + 7, y + 46);
    line('#864454', 2, x + 20, 0, x + 14, y - 23);
    box('#291c34', x, 0, 6, y + 76);
    box('#51253e', x + 2, 0, 2, h);
  }
  for (const d of [-1, 1]) for (let i = 0; i < 6; i++) {
    const y = 24 + 9 * i;
    line(plum[1], 5, 230, y, 230 + d * 80, y + 55, 230 + d * 144, y + 65, 230 + d * 240, y + 27);
  }
}

function bobbin({ box, oval, line, post }, x, y, thread) {
  post(wood, x - 4, 0, 9, y + 54);
  box(ink, x - 16, y, 33, 39);
  for (let j = 0; j < 13; j++) {
    const b = y + j * 3;
    box(thread[2], x - 14, b, 29, 2);
    box(thread[1], x + 6 + j % 3, b, 8, 2);
    box(thread[3], x - 10 + j % 4, b, 6, 1);
  }
  line(thread[1], 2, x - 13, y + 5, x + 14, y + 25, x - 13, y + 32);
  for (const b of [y, y + 39]) {
    oval(ink, x, b, 22, 5);
    oval(wood[2], x, b - 1, 20, 3);
    box(wood[3], x - 14, b - 2, 11, 1);
    box(ink, x - 4, b - 4, 9, 3);
  }
}

// A skin stretched like linen. The broken seam opens onto whalebone stays
// and the hooked fingers that are still doing the lacing.
function frame({ oval, line, box, shape, tendon, wheel }) {
  for (const [r, c] of [[82, ink], [79, wood[3]], [77, wood[1]], [73, wood[2]], [71, ink], [67, '#9b5861']])
    oval(c, 222, 109, r);
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16, u = Math.cos(a), v = Math.sin(a);
    line(i % 4 ? plum[1] : wood[3], 2, 222 + u * 63, 109 + v * 63, 222 + u * 72, 109 + v * 72);
    if (!(i % 4)) oval(ink, 222 + u * 76, 109 + v * 76, 2);
    const r = 51 + i % 7;
    line('#803d55', 1, 222 + u * r, 109 + v * r, 222 + u * 66, 109 + v * 66);
  }
  shape(plum[1], 214, 47, 239, 72, 252, 101, 230, 140, 224, 173, 208, 145, 187, 106, 195, 75);
  shape(ink, 216, 56, 232, 76, 239, 104, 223, 155, 198, 107, 202, 79);
  for (let i = 0; i < 9; i++) {
    const y = 65 + i * 10, x = 217 + Math.floor(i / 2);
    box(wood[1], x - 5, y, 11, 9);
    box(wood[2], x - 4, y, 6, 3);
  }
  for (const d of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const y = 75 + i * 10, x = 219 + d * (27 - Math.abs(i - 2) * 4);
      line(wood[2], 3, 219 + d * 4, y, x, y - 5, x + d * 7, y + 5, x, y + 10);
      line(wood[3], 1, 219 + d * 5, y - 1, x, y - 6, x + d * 5, y);
      line(silk[1], 2, x + d * 9, y + 5, x + d * 19, y - 2);
    }
    const x = 222 + d * 43, y = d < 0 ? 82 : 127;
    tendon(plum, x + d * 57, y - 43, 11, x + d * 30, y - 17, 8, x, y, 10);
    wheel(wood, x + d * 57, y - 43, 11);
    for (let i = 0; i < 4; i++) {
      const b = y + i * 5 - 8;
      tendon(wood, x, b, 3, x - d * (12 + i), b - 4, 3, x - d * (17 + i), b + 2, 2);
    }
    wheel(wood, x + d * 32, y - 19, 9);
  }
  for (let i = 0; i < 4; i++) {
    const y = 122 + 8 * i, r = 22 - 3 * i;
    for (const d of [-1, 1]) {
      oval(ink, 222 + d * r, y, 3);
      line(silk[3], 1, 222 + d * r, y, 222 - d * (r - 3), y + 8);
    }
  }
}

function loft(p) {
  const { box, line, post, wheel } = p;
  for (const x of [188, 256]) post(wood, x - 5, 0, 11, 45);
  for (const [x, y, thread] of [[98, 100, silk], [334, 71, wood], [399, 110, silk]]) {
    line(thread[2], 2, x - 12, y + 16, x, y + 62, (x + 222) / 2, 179, 222, 131);
    bobbin(p, x, y, thread);
  }
  frame(p);
  box(ink, 199, 20, 47, 13);
  box(wood[2], 202, 22, 41, 5);
  for (const x of [210, 234]) wheel(wood, x, 26, 8);
  for (const x of [78, 150, 311, 380]) {
    const y = 203 + (x % 17);
    line(ink, 2, x, 154, x + 14, y - 21, x + 43, y - 14, x + 75, 158);
    for (let i = 0; i < 5; i++) box(plum[1], x + 34 + i * 3, y - 16, 1, 25 + (i * 13) % 29);
    box(ink, x + 32, y - 19, 17, 6);
    box(wood[3], x + 34, y - 18, 12, 1);
  }
  for (let i = 0; i < 4; i++) box('#de785810', 0, 204 + i * 12, 480, 52 - i * 12);
}

export default room(loft, null, drapery);
