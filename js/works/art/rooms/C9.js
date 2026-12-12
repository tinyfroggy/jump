import { room } from '../astra/world.js';

const dusk = ['#10182a', '#172638', '#233749', '#39505c'];
const leaf = ['#172336', '#293e4b', '#3b555b', '#607873'];
const seal = ['#241c33', '#482b42', '#734156', '#a06469'];

// One roll keeps the original. The other breaks off halfway through an entry.
function roll({ shape, line, oval, box, wheel, tendon }, d) {
  const x = 264 + d * 119;
  const end = d < 0 ? 480 : 367;
  const drift = y => Math.round(10 * Math.sin((y - 120) / 43) + (y - 120) / 24);
  const edge = y => x + d * drift(y);
  for (let y = 113; y < end; y++) {
    const a = edge(y) - 30;

    box(dusk[0], a - 3, y, 67, 1);
    box(y < 152 || y > 313 ? leaf[1] : leaf[2], a, y, 60, 1);
    box(leaf[0], a + 7, y, 1, 1);
    box(leaf[2], a + 2, y, 1, 1);
    if (y % 8 < 3) box(leaf[0], a + 2, y, 3, 1);
  }
  if (d > 0) {
    const a = edge(end) - 30;
    for (let i = 0; i < 60; i++) {
      const length = 25 - Math.floor(i / 4) + Math.round(4 * Math.cos(i * 0.3)) + (i * 7) % 5;
      box(leaf[1], a + i, end, 1, length);
    }
    line(leaf[0], 1, a + 7, end, a + 7, end + 20);
    line(leaf[2], 1, a + 2, end, a + 2, end + 27, a - 1, end + 37);
    shape(leaf[2], a + 39, 384, a + 47, 368, a + 53, 375);
  }
  for (let i = 0; i < 6; i++) {
    const y = 159 + i * 55;
    if (y >= end) break;
    const a = edge(y);
    oval(seal[1], a + 15, y + 4, 7, 8);
    oval(seal[2], a + 14, y + 3, 5, 6);
    line(seal[1], 1, a + 11, y + 5, a + 14, y, a + 16, y + 3, a + 15, y + 6);
    for (let j = 0; j < 7; j++) {
      const b = y + j * 6;
      if (b >= end) break;
      const left = edge(b) - 17;
      const width = j < 3 ? 13 + (i + j) % 7 : 20 + ((j * 7 + i * 11) % 20);
      for (let k = 0; k < width; k += 7) {
        const n = (j * 11 + k + i) % 5;
        if (n === 0 && k > 0) continue;
        if (n === 3) box(leaf[0], left + k + 1, b - 3, 1, 5);
        line(leaf[0], 1, left + k, b, left + k + 2, b - (n % 3), left + k + 3 + n, b);
      }
    }
  }
  tendon(dusk, x - 35, 119, 16, x + 35, 119, 16);
  for (const s of [-1, 1]) wheel(leaf, x + s * 35, 119, 14);
  // The conduit branches into fingers that keep the copies in register.
  tendon(seal, x + d * 120, 165, 24, x + d * 67, 189, 16, x + d * 43, 220, 15);
  wheel(dusk, x + d * 66, 189, 15);
  for (let i = 0; i < 3; i++) {
    const y = 209 + i * 11;
    const tip = x + d * (16 + i * 3);
    tendon(seal, x + d * 48, y + 3, 7, x + d * 32, y - 2, 6, tip, y + 2, 5);
    line(seal[3], 2, tip, y + 1, tip + d * 5, y);
  }
}

export default room(
  (p) => {
    const { line, oval, tendon, wheel, post, box } = p;
    for (const d of [-1, 1]) {
      post(dusk, 254 + d * 173, 0, 21, 490);
      for (let i = 0; i < 6; i++) {
        const x = 264 + d * (76 + i * 22);
        tendon(dusk, 264 + d * 33, 150, 9, x, 52 + i * 35, 13, x + d * 56, i * 24, 8);
        line(dusk[2], 2, x, 52 + i * 35, x - d * 14, 155 + i * 37, x, 491);
      }
      tendon(dusk, 264 + d * 39, 114, 10, 264 + d * 93, 64, 14, 264 + d * 98, 0, 12);
      for (let j = 0; j < 5; j++) {
        const x = 264 + d * (74 + j * 11);
        tendon(dusk, x, 493, 10, x + d * 19, 445, 9, x + d * 77, 404 - j * 13, 6);
      }
      roll(p, d);
    }

    wheel(dusk, 264, 144, 75);
    oval(leaf[1], 264, 144, 60);
    oval(dusk[1], 264, 144, 49);
    for (let i = 0; i < 60; i++) {
      const angle = i * Math.PI / 30;
      const c = Math.cos(angle), s = Math.sin(angle);
      const r = i % 5 ? 55 : 48;
      line(i % 5 ? dusk[0] : leaf[3], i % 5 ? 1 : 3, 264 + r * c, 144 + r * s, 264 + 58 * c, 144 + 58 * s);
    }
    for (const [x, y, r] of [[291, 174, 21], [265, 188, 10], [299, 145, 11]]) wheel(dusk, x, y, r);
    for (const d of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = 264 + d * (71 + i * 6);
        line(leaf[2], 2, x, 82 - i * 7, x + d * 10, 89 - i * 7);
      }
    }
    line(leaf[3], 5, 264, 144, 234, 125);
    line(leaf[2], 2, 264, 144, 281, 102);

    // The appellant's chair has been put to work holding the files.
    box(dusk[0], 207, 425, 10, 62);
    box(leaf[2], 209, 427, 3, 52);
    line(leaf[1], 3, 214, 438, 222, 453, 248, 458, 248, 478);
    box(dusk[0], 214, 462, 38, 6);
    box(dusk[0], 245, 464, 6, 18);
    box(leaf[2], 246, 467, 2, 13);
    box(leaf[1], 212, 463, 38, 2);
    for (let i = 0; i < 4; i++) {
      const x = 217 + ((i * 7) % 5), y = 456 - i * 6;
      box(dusk[0], x, y, 32, 6);
      box(leaf[2], x + 1, y + 1, 27, 3);
      box(seal[2], x + 21, y, 4, 6);
    }
  },
  ({ line, oval }, t) => {
    const a = (Math.floor(t * 2) - 11) * Math.PI / 30;
    line(seal[3], 1, 264, 144, 264 + 54 * Math.cos(a), 144 + 54 * Math.sin(a));
    oval(dusk[0], 264, 144, 8);
    oval(leaf[2], 264, 144, 5);
    oval(leaf[3], 263, 143, 2);
  },
  ({ box, oval }, w, h) => {
    box(dusk[0], 0, 0, w, h);
    for (let x = 73; x < w; x += 13) {
      for (let y = 0; y < h; y += 55) {
        const top = y + (x * 7 + y) % 11;
        box(dusk[1], x, top, 10, y + 51 - top);
        box(dusk[2], x + 2, top + 6, 6, 3);
      }
    }
    for (let i = 0; i < 4; i++) oval(dusk[i % 2 + 1], 264, h / 2, 98 - i * 19, 199 - i * 31);
  },
);
