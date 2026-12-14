import { makeCanvas } from '../../../core/art.js';
import { sceneryOf } from '../../custom/art.js';
import { room } from '../astra/world.js';
import { pen } from '../astra/engraving.js';
import { hoistMotion } from '../astra/hoist.js';

const ink = '#100e21', hollow = '#080918';
const iron = [ink, '#242337', '#43405a', '#787688'];
const bronze = ['#1b1223', '#50303a', '#956044', '#d5a86b'];
const flesh = ['#1c1023', '#532539', '#90444a', '#cb8063'];
const cord = ['#160e20', '#41122b', '#75213a', '#b54246'];
const ivory = ['#231523', '#62403d', '#ae7960', '#e2bd85'];

// The shaft opens onto the city through a long slit between the hoist rails.
function sky({ box, line, oval }, w, h) {
  box('#202137', 0, 0, w, h);
  for (const [r, c] of [[145, '#30354a'], [103, '#415269'], [74, '#617c84'], [44, '#99a598']]) {
    oval(c, 220, 84, r, r * 2);
    box(c, 220 - r, 84, 2 * r, h);
  }
  for (let i = 0; i < 30; i++) {
    const x = 8 + 16 * i, y = h - 110 - (i * 41) % 106;
    box('#36465c', x, y, 14, 230);
    box('#36465c', x + 5, y - 25, 3, 26);
    box('#293247', x + 1, y + 5, 6, 216);
    for (let j = 0; j < 9; j++) box('#90958b', x + 9, y + 7 + j * 13, 1, 4);
  }
  for (let y = 98; y < h; y += 92) {
    line('#242838', 1, 0, y - 59, 145, y, 238, y + 13, 341, y - 12, 480, y - 84);
    for (let x = 149; x < 235; x += 12) box('#242838', x, y + (x - 145) / 7, 1, 6);
  }
}

function shaft({ box, line, shape, post, wheel }) {
  for (const d of [-1, 1]) {
    const x = 222 + d * 137;
    post(iron, x - 13, 0, 27, 544);
    for (let i = 0; i < 5; i++) {
      const a = x + d * (21 + i * 11);
      box(ink, a, 0, 8, 544);
      box(iron[1], a + 1, 0, 4, 544);
      for (let y = 8 + i * 13; y < 544; y += 61) box(iron[2], a - 1, y, 10, 2);
    }
    for (let y = 36; y < 544; y += 93) {
      const end = x - d * 92;
      shape('#202235', x, y, end, y + 65, end, y + 82, x, y + 23);
      line(iron[2], 2, x, y, end, y + 65);
      line(ink, 3, x, y + 17, end, y + 79);
      wheel(iron, x, y + 12, 12);
      for (let j = 0; j < 3; j++) {
        box(ink, x - 5 + j * 4, y + 31, 3, 28);
        box('#805242', x - 5 + j * 4, y + 34, 2, 15);
        box('#d38a54', x - 5 + j * 4, y + 35, 1, 6);
      }
      for (let j = 0; j < 5; j++) box(ink, x - d * j * 16, y + j * 11 + 6, 3, 4);
    }
    box('#29283d', 222 + d * 25, 0, 4, 544);
    box('#4f5264', 222 + d * 25, 0, 1, 544);
  }
  for (let i = 0; i < 4; i++) {
    const x = 142 + i * 9;
    line(ink, 3, x, 0, x, 121 + i * 8, 71 + i * 6, 229, 114 + i * 6, 331, 40, 536);
    line(iron[2], 1, x - 1, 0, x - 1, 121 + i * 8, 70 + i * 6, 229, 113 + i * 6, 331, 39, 536);
  }
  // Cool down the distant structure so that it never reads as a landing.
  box('#1010244d', 0, 0, 480, 544);
}

function cuff({ line, wheel, box }, x, y, width) {
  for (const [offset, size, color] of [[0, 12, ink], [0, 8, bronze[1]], [-3, 2, bronze[3]], [2, 1, bronze[2]]])
    line(color, size, x - width, y + offset, x + width, y + offset);
  for (const d of [-1, 1]) wheel(bronze, x + d * width, y, 6);
  for (let i = -3; i <= 3; i++) {
    box(ink, x + i * 9 - 2, y - 2, 5, 4);
    box(bronze[2], x + i * 9 - 1, y - 2, 3, 1);
  }
  box(ink, x - 3, y - 4, 7, 9);
  box(bronze[2], x - 1, y - 3, 3, 6);
}

function palm(p) {
  const { box, line, shape, oval, tendon, wheel } = p;
  // Tendons rise into separate capstans. The fingertips are pinned to the runs.
  const fingers = [
    [138, 397, 106, 378, 95, 352, 101, 340],
    [153, 381, 133, 345, 128, 312, 137, 285],
    [175, 369, 164, 330, 169, 294, 184, 268],
    [201, 371, 210, 342, 226, 311, 232, 283],
    [219, 380, 240, 363, 259, 344, 264, 329],
  ];
  for (const [i, [x, y, a, b, c, d, e, f]] of fingers.entries()) {
    const pulley = 305 + i * 7;
    line(ink, 4, e, f, pulley, 175 + i * 5);
    line(bronze[2], 1, e, f, pulley, 174 + i * 5);
    tendon(flesh, x, y, 14, a, b, 11, c, d, 9, e, f, 6);
    line(ivory[2], 2, x - 5, y, a - 5, b, c - 4, d, e - 2, f);
    line(cord[1], 2, x + 3, y, a + 4, b, c + 4, d, e + 2, f);
    line(ink, 2, a - 6, b + 1, a + 3, b - 2);
    line(flesh[3], 1, a - 6, b + 3, a, b + 1);
    for (let j = 0; j < 4; j++) {
      const u = 0.24 + j * 0.1;
      const px = x + (a - x) * u, py = y + (b - y) * u;
      line(cord[1], 1, px - 3, py + 1, px + 4, py - 2);
      box(flesh[3], px + 2, py, 2, 1);
    }
    wheel(iron, c, d, 7);
    wheel(bronze, e, f, 6);
    box(ivory[3], e - 1, f - 2, 2, 3);
  }
  tendon(flesh, 255, 547, 56, 222, 468, 38, 181, 393, 51);
  for (let i = 0; i < 8; i++) {
    const x = 173 + i * 8;
    tendon(i % 3 ? cord : ivory, x, 421, 5, x + 7, 449, 5, x + 36, 500, 6, x + 54, 555, 8);
  }
  // Steel ties bite across the tendons where the wrist enters the drum.
  for (let i = 0; i < 8; i++) {
    const x = 188 + 8 * i;
    for (let j = 0; j < 3; j++) {
      const y = 465 + j * 6, a = x + j * 4;
      line(cord[1], 1, a, y, a + 5, y - 2);
      line(flesh[3], 1, a + 2, y + 1, a + 4, y);
    }
    line(ink, 1, x + 24, 497, x + 31, 504, x + 30, 510, x + 45, 537);
    box(bronze[2], x + 30, 509, 3, 3);
  }
  for (let i = 0; i < 4; i++) {
    const x = 251 + 6 * i;
    tendon(iron, x, 478 + i * 6, 4, x + 23, 494 + i * 4, 4, x + 37, 533, 3);
    wheel(bronze, x, 478 + i * 6, 5);
  }
  cuff(p, 214, 457, 40);
  cuff(p, 231, 491, 42);
  for (const d of [-1, 1]) {
    tendon(flesh, 189 + d * 33, 375, 16, 189 + d * 41, 405, 15, 204 + d * 25, 437, 15);
    for (let i = 0; i < 5; i++) {
      const x = 190 + d * (38 + i * 3);
      line(flesh[1], 1, x - 3, 388, x + 2, 401, x - d * 6, 416);
      line(flesh[3], 1, x, 402, x - d * 4, 411);
    }
  }
  // The palm has grown a second mouth, prised open with two iron staples.
  oval(cord[0], 185, 398, 41, 29);
  oval(cord[2], 185, 398, 38, 26);
  shape(hollow, 148, 396, 162, 379, 182, 373, 208, 380, 222, 394, 211, 415, 186, 423, 163, 414);
  for (let i = -6; i <= 6; i++) {
    const x = 183 + i * 5, arch = Math.round(i * i * 0.34);
    for (const d of [-1, 1]) {
      const y = 398 + d * (21 - arch), h = 5 + ((i + 7) * 7 + d) % 6;
      shape(ivory[2], x - 1, y, x + 4, y, x + 3, y - h * d, x + 1, y - (h + 1) * d);
      line(ivory[3], 1, x, y - d, x + 1, y - (h - 2) * d);
      box(cord[1], x, y + d, 3, 2);
    }
  }
  tendon(cord, 190, 409, 6, 170, 410, 6, 164, 422, 5, 169, 440, 3, 158, 451, 1);
  line(flesh[3], 1, 190, 406, 170, 407, 162, 421, 165, 431);
  for (let i = 0; i < 5; i++) line(cord[1], 1, 165, 418 + 3 * i, 168, 417 + 3 * i);
  for (let i = 0; i < 9; i++) {
    const x = 154 + i * 7;
    const y = 374 - Math.round(10 * Math.sin(i * Math.PI / 8));
    line(cord[1], 1, x - 3, y - 2, x, y + 4, x + 4, y + 6);
    line(flesh[3], 1, x, y - 1, x + 2, y + 4);
  }
  for (const x of [164, 175, 194, 201]) {
    line('#aa6655', 1, x, 385, x + 1, 398, x + 3, 412);
    box(ivory[3], x + 1, 397, 1, 2);
  }
  for (const d of [-1, 1]) {
    const x = 185 + d * 36;
    line(ink, 5, x - d * 4, 382, x + d * 5, 390, x + d * 4, 405, x - d * 5, 411);
    line(iron[3], 2, x - d * 4, 382, x + d * 5, 390, x + d * 4, 405, x - d * 5, 411);
    wheel(bronze, x - d * 4, 382, 4);
    wheel(bronze, x - d * 5, 411, 4);
  }
}

// The diverter splits the two halves of the skull around its drive shaft.
function diverter(p) {
  const { box, line, shape, wheel, oval, tendon } = p;
  p.g.save();
  p.g.translate(6, 16);
  for (const d of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = 351 + d * (16 + i * 9);
      tendon(i % 2 ? iron : cord, x, -16, 5, x, 49 + i * 7, 6, x + d * 16, 90 + i * 8, 4, 360 + d * 56, 176, 4);
    }
    tendon(iron, 352, 180, 34, 352 + d * 62, 221, 20, 352 + d * 101, 276, 16);
    for (let i = 0; i < 6; i++) {
      const a = 351 + d * (24 + i * 9), b = 201 + i * 7;
      tendon(i % 2 ? bronze : ivory, a, b - 11, 4, a - d * 14, b + 5, 4, a - d * 32, b + 11, 2);
    }
  }
  wheel(iron, 350, 173, 56);
  wheel(bronze, 350, 173, 40);
  box(ink, 337, 0, 27, 193);
  for (let i = 0; i < 16; i++) {
    const y = 12 * i;
    box(bronze[1], 341, y, 19, 10);
    box(bronze[3], 342, y, 16, 2);
    box(ink, 346, y + 4, 9, 3);
  }
  for (const d of [-1, 1]) {
    p.g.save();
    p.g.translate(350, 27);
    p.g.scale(d, 1);
    shape(ink, 4, 137, 10, 74, 18, 55, 42, 63, 64, 91, 63, 120, 51, 145, 34, 161, 23, 166);
    shape(ivory[1], 8, 132, 14, 74, 20, 59, 40, 66, 60, 92, 60, 119, 45, 139, 36, 155, 24, 162);
    shape(ivory[2], 12, 105, 16, 71, 20, 62, 40, 67, 57, 94, 48, 104, 41, 131, 23, 137);
    shape(ivory[3], 16, 94, 21, 63, 36, 68, 44, 78, 32, 75, 25, 89);
    shape(ink, 14, 99, 38, 91, 54, 95, 49, 115, 26, 126, 11, 117);
    line(ivory[3], 2, 15, 96, 36, 88, 49, 91);
    line(cord[2], 2, 16, 113, 28, 119, 41, 116, 50, 106);
    shape(ivory[2], 16, 125, 35, 125, 54, 115, 50, 128, 39, 133, 32, 149, 19, 147);
    line(ivory[3], 2, 23, 126, 37, 126, 53, 117);
    for (let i = 0; i < 5; i++) {
      const x = 16 + i * 5, y = 143 - i;
      line(ivory[1], 4, x, y, x + 6, y + 14);
      line(ivory[3], 2, x, y, x + 5, y + 10 - i % 2 * 4);
      line(ivory[1], 1, 23 + i * 4, 84 - i, 25 + i * 4, 77 + i);
    }
    line(ink, 1, 37, 67, 35, 72, 39, 75, 37, 83, 44, 89);
    for (let i = 0; i < 6; i++) {
      const y = 74 + i * 10;
      line(cord[2], 3, 7, y, 14, y - 4);
      box(ivory[3], 12, y - 5, 3, 1);
    }
    if (d > 0) {
      oval(cord[1], 31, 106, 11, 10);
      oval(ivory[3], 31, 107, 8, 7);
      oval(ink, 28, 110, 4, 4);
      box('#fff2ce', 26, 107, 2, 2);
      line(cord[2], 2, 32, 116, 35, 129, 33, 135);
    } else {
      wheel(bronze, 31, 107, 12);
      for (let i = 0; i < 3; i++) tendon(cord, 31 + i * 4, 112, 2, 39 + i * 5, 134, 2, 43 + i * 4, 153, 1);
    }
    for (let i = 0; i < 5; i++) {
      line(ivory[1], 1, 25 + i * 3, 130, 24 + i * 3, 134);
      line(ink, 1, 44 + i, 108 + i, 46 + i, 106 + i);
    }
    line(ink, 2, 49, 82, 42, 78, 40, 68);
    wheel(iron, 55, 90, 9);
    p.g.restore();
  }
  wheel(iron, 350, 192, 24);
  wheel(bronze, 350, 192, 16);
  p.g.restore();
}

function sling({ box, line, oval, tendon, wheel }) {
  // The single strap has tightened around the worker's shoulders.
  tendon(flesh, 31, 34, 13, 26, 54, 10, 39, 69, 10);
  tendon(flesh, 40, 67, 8, 52, 83, 6, 33, 102, 3, 25, 103, 3);
  tendon(flesh, 35, 69, 7, 34, 88, 6, 46, 108, 3, 42, 116, 3);
  oval(ink, 19, 31, 12, 15);
  oval(ivory[2], 18, 32, 9, 12);
  oval(ivory[3], 17, 29, 7, 8);
  line(ink, 4, 9, 31, 18, 36, 23, 35);
  box(cord[1], 12, 39, 7, 7);
  for (let i = 0; i < 3; i++) box(ivory[3], 13 + i * 2, 39, 1, 3);
  for (let i = 0; i < 6; i++) {
    const y = 36 + i * 4;
    line(ink, 3, 20, y, 30, y + 5, 40, y + 2);
    line(ivory[2], 1, 20, y, 30, y + 4, 40, y + 1);
  }
  tendon(flesh, 34, 31, 6, 49, 48, 4, 53, 69, 3);
  for (let i = 0; i < 4; i++) line(ivory[2], 1, 51 + i, 68, 50 + i, 74 + i % 3);
  for (let i = 0; i < 4; i++) {
    const y = 38 + i * 9;
    line(ink, 6, 17 + i * 3, y - 9, 42 + i * 2, y + 4);
    line(iron[2], 2, 17 + i * 3, y - 10, 42 + i * 2, y + 3);
    box(bronze[3], 30 + i * 2, y - 5, 3, 4);
  }
  line(ink, 4, 32, 1, 41, 11, 45, 34, 40, 42);
  line(bronze[2], 1, 31, 1, 40, 11, 44, 34, 39, 42);
  wheel(bronze, 32, 5, 6);
}

function layer(w, h, draw) {
  const canvas = makeCanvas(w, h);
  draw(pen(canvas.getContext('2d')));
  return canvas;
}

let mechanism, captive;
function motion(p, t, f) {
  if (sceneryOf(f.id)?.hideWall) return;
  const { g, box, line, oval } = p;
  const m = hoistMotion(f.world?.works?.roomT ?? t, f.opts.reduceMotion);
  const y = Math.round(m.liftY);
  box('#242536', 204, y - 34, 39, 70);
  for (let i = 0; i < 6; i++) box('#414254', 207 + i * 6, y - 30, 3, 60);
  line('#161629', 3, 205, y - 28, 240, y + 28);
  line('#161629', 3, 240, y - 28, 205, y + 28);
  for (const dy of [-30, 24]) {
    box('#1a192e', 200, y + dy, 46, 6);
    box('#726158', 204, y + dy, 36, 1);
  }
  box('#85624e', 218, y - 3, 9, 6);
  box('#c89b67', 220, y - 2, 5, 2);
  mechanism ??= layer(480, 544, plate => { palm(plate); diverter(plate); });
  g.drawImage(mechanism, 0, 0);

  const x = Math.round(191 + 14 * m.pull + 18 * m.swing);
  const hookY = Math.round(194 - 13 * m.pull + 3 * m.swing);
  line(ink, 6, 356, 208, 285, 208, x, hookY);
  line(bronze[2], 2, 356, 207, 285, 207, x, hookY - 1);
  for (let j = 0; j < 6; j++) {
    const a = j * Math.PI / 3 - m.pull * 0.7 + m.swing * 0.35;
    oval(bronze[3], 356 + Math.cos(a) * 11, 208 + Math.sin(a) * 11, 1);
  }
  captive ??= layer(64, 120, sling);
  g.drawImage(captive, x - 32, hookY - 5);
  if (m.dust < 0 || f.opts.particles === 'off' || f.opts.detail === 'low') return;
  for (let j = 0; j < 24; j += f.opts.particles === 'reduced' ? 3 : 1) {
    const a = m.dust - (j % 6) / 21;
    if (a < 0 || a > 0.7) continue;
    box(j % 3 ? '#bda39099' : '#78665b', 286 + (j * 53) % 61 - a * 28, 210 + a * a * (93 + j * 4), 1, j % 2 + 1);
  }
}

export default room(shaft, motion, sky);
