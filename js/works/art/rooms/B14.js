import { room } from '../astra/world.js';
import { ink } from '../../../core/palette.js';

const iron = [ink, '#2b2037', '#47314a', '#795063'];
const copper = [ink, '#50283d', '#894449', '#bb7252'];

// Furnace light rises through a bank of flues. Keep the glass bridge and
// the two paths through the gravity vault free of bright uprights.
function flues({ box, line }, w, h) {
  box('#24172c', 0, 0, w, h);
  for (const [a, c] of [[68, '#38203a'], [122, '#54263e'], [172, '#823343'], [204, '#aa4941'], [224, '#d36a47']])
    box(c, 0, a, w, h - a);
  for (let x = -12; x < w; x += 32) {
    const y = 20 + (x + 12) * 7 % 159;
    box('#271930', x, y, 15, h - y);
    box('#39213a', x + 2, y, 4, h - y);
    line('#24172c', 2, x + 7, y, x + 7, y - 25);
    for (let b = y + 3; b < h; b += 27) {
      box(ink, x - 3, b, 21, 5);
      box('#563047', x - 1, b, 17, 1);
      box(b > 160 ? '#8e4047' : '#48243c', x + 5, b + 10, 3, 7);
    }
  }
}

function gear({ oval, line, wheel }, x, y, r) {
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, u = Math.cos(a), v = Math.sin(a);
    line(ink, 7, x + u * (r - 5), y + v * (r - 5), x + u * (r + 4), y + v * (r + 4));
    line(iron[2], 3, x + u * r, y + v * r, x + u * (r + 4), y + v * (r + 4));
  }
  for (const [inset, c] of [[0, ink], [2, iron[3]], [3, iron[2]], [6, ink], [9, iron[1]]])
    oval(c, x, y, r - inset);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.2, u = Math.cos(a), v = Math.sin(a);
    line(ink, 7, x, y, x + u * (r - 9), y + v * (r - 9));
    line(iron[2], 3, x, y, x + u * (r - 9), y + v * (r - 9));
  }
  wheel(copper, x, y, Math.round(r / 3));
}

// An escapement above the metronome. Its three drive belts terminate
// between the rising spike bands in the low tunnel.
function clock(p) {
  const { box, line, oval, wheel, post } = p;
  for (const x of [266, 398, 510, 622, 691]) post(iron, x - 6, 132, 13, 66);
  for (const x of [344, 456, 568]) {
    box(iron[1], x - 40, 142, 80, 56);
    for (let i = -2; i <= 2; i++) {
      const a = x + i * 15;
      box(ink, a - 3, 144, 7, 47);
      box(iron[2], a - 1, 145, 2, 46);
      box(copper[1], a - 4, 153 + (i % 2) * 4, 9, 6);
    }
    for (const d of [-1, 1]) {
      line(iron[2], 3, x + d * 25, 139, x + d * 56, 171);
      wheel(iron, x + d * 56, 171, 9);
    }
  }
  gear(p, 63, 88, 47);
  gear(p, 236, 118, 30);
  gear(p, 125, 22, 31);
  const x = 177, y = 52;
  for (const [r, c] of [[57, ink], [54, copper[2]], [52, ink], [47, copper[3]], [46, copper[2]], [32, ink], [30, iron[1]]])
    oval(c, x, y, r);
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30, u = Math.cos(a), v = Math.sin(a), r = i % 5 ? 42 : 35;
    line(ink, i % 5 ? 1 : 3, x + r * u, y + r * v, x + 45 * u, y + 45 * v);
    if (i % 5 === 0) oval(copper[3], x + u * 50, y + v * 50, 1);
  }
  line(ink, 5, 154, y - 12, x, y, 206, y - 26);
  line(copper[3], 2, 154, y - 13, x, y - 1, 206, y - 27);
  wheel(copper, x, y, 9);
}

// The long ribbed shaft opens up to leave the moving lantern alone in
// the centre. The two sets of ribs carry its drive chains over the pit.
function shaft(p) {
  const { line, box, post, tendon, wheel } = p;
  for (const d of [-1, 1]) {
    const x = 880 + d * 155;
    post(iron, x - 11, 0, 23, 254);
    for (let i = 0; i < 5; i++) {
      const y = 21 + i * 29, b = x - d * (89 - i * 9);
      tendon(iron, x, y + 36, 11, x - d * 43, y + 23, 8, b, y, 4, b - d * 9, y - 19, 2);
      line(copper[1], 2, x, y + 24, x - d * 39, y + 15, b, y - 6);
      wheel(copper, x, y + 30, 8);
    }
    gear(p, x - d * 43, 25, 40);
    for (const a of [x - d * 78, x - d * 8]) {
      box(ink, a - 2, 24, 5, 220);
      for (let j = 25; j < 240; j += 9) {
        box(iron[2], a - 2, j, 4, 5);
        box(ink, a, j + 1, 1, 3);
      }
    }
    line(ink, 6, x - d * 44, 31, 880, 10);
    line(copper[2], 1, x - d * 44, 29, 880, 8);
  }
}

// Two banks of counter-rotating drums, one mounted upside down. The
// playable bells are the only gold in this stretch.
function vault(p) {
  const { box, line, post, wheel } = p;
  for (const x of [1096, 1384]) {
    box(iron[1], x - 40, 93, 80, 104);
    for (const d of [-1, 1]) {
      post(iron, x + d * 34 - 6, 91, 12, 104);
      line(iron[2], 3, x + d * 34, 140, x, 92);
    }
  }
  for (const d of [-1, 1]) {
    const x = 1240 + d * 69;
    gear(p, x, 166 + d * 58, 38);
    gear(p, x - d * 55, 166 + d * 26, 22);
    line(ink, 7, x + d * 35, 166 + d * 35, x - d * 31, 166 - d * 16, x - d * 70, 166 - d * 29);
    line(iron[2], 3, x + d * 35, 166 + d * 35, x - d * 31, 166 - d * 16, x - d * 70, 166 - d * 29);
    wheel(iron, x - d * 31, 166 - d * 16, 8);
  }
}

export default room(p => {
  clock(p);
  shaft(p);
  vault(p);
  // Heat haze behind both walkways, below the moving machinery.
  for (const [x, y, r] of [[38, 80, 71], [408, 192, 380], [1080, 192, 87], [1400, 192, 75]]) {
    for (let i = 0; i < 4; i++) p.oval('#ea80551c', x, y, r - 7 * i, 51 - 9 * i);
  }
}, null, flues);
