import { room } from '../astra/world.js';
import { ink } from '../../../core/palette.js';

const stone = [ink, '#203046', '#345262', '#588084'];
const bronze = [ink, '#36424b', '#7f705b', '#c39f6b'];
const glass = ['#264358', '#34646a', '#54887e', '#8fb090'];

// Slivers of sea glass in the high lancets of the Registry.
function lancets({ box, shape, line }, w, h) {
  box('#192338', 0, 0, w, h);
  for (let x = 18; x < w + 36; x += 70) {
    const y = 34 + Math.floor(Math.abs(228 - x) / 3);
    for (let i = 0; i < 4; i++) {
      const a = 31 - 5 * i, b = y + i * 12;
      shape(glass[i], x, b, x + a, b + 45, x + a, h, x - a, h, x - a, b + 45);
    }
    for (let b = y + 51; b < h; b += 32) {
      for (const d of [-1, 1]) line(stone[1], 2, x, b, x + d * 16, b + 16, x, b + 32);
      box(stone[2], x - 25, b + 16, 50, 1);
    }
    box(ink, x - 1, y + 4, 3, h);
  }
}

function choir({ box, line, oval, post, wheel, tendon }, d) {
  // The mouths of the organ pipes are held open by the choir's own jaws.
  for (let i = 0; i < 5; i++) {
    const x = 228 + d * (109 + i * 17), y = 146 - i * 19;
    post(stone, x - 7, y, 15, 257 - y);
    oval(ink, x, y, 8, 4);
    oval(stone[3], x, y - 1, 7, 3);
    oval(stone[1], x, y - 2, 5, 2);
    box(ink, x - 5, y + 23, 11, 12);
    box(bronze[2], x - 4, y + 23, 9, 2);
    for (let j = -1; j <= 1; j++) box(bronze[3], x + j * 3, y + 24, 1, 3);
    line(bronze[2], 2, x - 6, y + 29, x - 4, y + 35, x + 4, y + 35, x + 6, y + 29);
  }
  for (let i = 0; i < 3; i++) {
    const x = 228 + d * (69 + i * 15);
    tendon(stone, x, 251, 9, x + d * 6, 206, 7, x + d * 27, 180, 5, x + d * 46, 168 - i * 17, 3);
    wheel(bronze, x + d * 6, 206, 7);
  }
}

function chapel(p) {
  const { box, oval, line, shape, wheel, post } = p;
  const x = 228;
  // The rose window is also the great gear behind the bell.
  for (const [r, c] of [[98, ink], [94, stone[2]], [91, stone[1]], [83, ink], [78, glass[1]], [64, glass[2]]])
    oval(c, x, 106, r);
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, u = Math.sin(a), v = Math.cos(a);
    line(ink, 8, x + u * 95, 106 + v * 95, x + u * 100, 106 + v * 100);
    line(stone[2], 4, x + u * 95, 106 + v * 95, x + u * 99, 106 + v * 99);
    line(stone[1], 3, x, 106, x + u * 80, 106 + v * 80);
    oval(i % 2 ? bronze[2] : glass[3], x + u * 87, 106 + v * 87, 2);
    if (i % 2) {
      oval(stone[1], x + u * 63, 106 + v * 63, 11);
      oval(glass[3], x + u * 63, 106 + v * 63, 8);
      oval(glass[1], x + u * 63, 106 + v * 63, 4);
    }
  }
  for (const d of [-1, 1]) {
    post(stone, x + d * 68 - 6, 0, 13, 68);
    line(ink, 10, x + d * 68, 64, x, 30);
    line(stone[2], 4, x + d * 68, 64, x, 30);
    wheel(bronze, x + d * 68, 64, 11);
    choir(p, d);
  }
  box(ink + '77', 0, 193, 480, 79);
  for (let i = 0; i < 4; i++) box('#74a89419', 0, 197 + i * 13, 480, 59 - i * 13);
  // Deep scalloped casting. A fracture runs the full length of its skirt.
  wheel(bronze, x, 31, 14);
  for (let j = 0; j < 72; j++) {
    const r = Math.round(33 - 21 * Math.exp(-j / 5) + 24 * (j / 71) ** 4);
    const y = 40 + j;
    box(ink, x - r, y, 2 * r + 1, 1);
    box(bronze[1], x - r + 3, y, 2 * r - 5, 1);
    box(bronze[2], x - r + 5, y, r + 2, 1);
    box(bronze[3], x - r + 9, y, 4, 1);
    box(stone[2], x + r - 10, y, 5, 1);
    if ([15, 19, 54, 58, 67].includes(j)) box(ink, x - r, y, 2 * r + 1, 2);
  }
  for (let i = -2; i <= 2; i++) {
    const a = x + 11 * i;
    shape(bronze[1], a, 65, a + 5, 74, a, 84, a - 5, 74);
    line(bronze[3], 1, a, 68, a + 3, 74, a, 80);
  }
  oval(ink, x, 111, 58, 10);
  oval(bronze[2], x, 111, 55, 7);
  oval(ink, x, 112, 50, 5);
  line(ink, 3, 249, 59, 244, 75, 251, 85, 244, 96, 254, 110);
  line(ink, 1, 246, 94, 235, 87, 230, 88);
  // The clapper is caught to one side, clear of the Abbess's starting halo.
  line(ink, 9, 215, 112, 191, 131);
  line(bronze[2], 4, 215, 112, 191, 131);
  oval(ink, 191, 133, 11, 12);
  oval(bronze[2], 191, 131, 8, 9);
  for (const d of [-1, 1]) oval(ink, 191 + d * 4, 132, 2, 3);
  box(ink, 187, 137, 9, 4);
}

export default room(chapel, null, lancets);
