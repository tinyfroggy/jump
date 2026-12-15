import { makeCanvas } from '../../../core/art.js';
import { sceneryOf } from '../../custom/art.js';
import { room } from '../astra/world.js';
import { pen } from '../astra/engraving.js';
import { scaleMotion } from '../astra/scale.js';

const ink = '#100e20', soot = '#1f172c', plum = '#382035';
const gold = [ink, '#543036', '#a35e3f', '#e3a459'];
const bone = ['#211324', '#68403d', '#b27a55', '#e9bf81'];
const cloth = [ink, '#35152b', '#69213a', '#a03b42'];
const iron = [ink, '#292439', '#454055', '#726173'];
const flame = '#fff1b9';

function candle({ box, oval }, x, y, h) {
  oval('#ff932514', x, y - h - 3, 8);
  oval('#ffb33329', x, y - h - 3, 4);
  box(gold[1], x - 2, y - h, 5, h);
  box(bone[2], x - 1, y - h, 3, h);
  box(bone[3], x - 1, y - h, 1, h - 2);
  box(gold[3], x - 1, y - h - 4, 3, 4);
  box(flame, x, y - h - 6, 1, 5);
  box(bone[3], x + 2, y - h + 1, 1, 3);
}

function chapel(p) {
  const { box, oval, line, shape, post, wheel } = p;
  box(ink, 0, 0, 480, 272);
  for (let i = 0; i < 20; i++) {
    const x = i * 25;
    box(soot, x, 0, 23, 258);
    box('#2d1a30', x + 2, 0, 2, 258);
    for (let j = 0; j < 6; j++) box(ink, x, 22 + j * 46 + (i % 2) * 23, 24, 2);
  }

  // A patched pull cord disappears through the upper arch.
  for (const x of [186, 211, 275]) {
    const end = x === 211 ? 89 : 67;
    line(ink, 3, x, 0, x, end);
    for (let y = 8; y < end; y += 7) {
      box(gold[1], x - 1, y, 3, 5);
      box(gold[2], x - 1, y, 1, 3);
    }
    oval(ink, x, end, 5);
    oval(gold[2], x, end, 4);
    oval(soot, x, end, 3);
    line(cloth[2], 3, x, end + 4, x - 2, end + 14);
    box(gold[2], x - 3, end + 8, 5, 2);
  }

  // Three lancets above the lamp. Lead seams converge on the empty centre.
  for (const x of [90, 144, 198]) {
    const top = x === 144 ? 66 : 101;
    for (const [r, c, inset] of [[28, ink, 0], [26, gold[1], 3], [24, ink, 6], [21, '#712c39', 10], [19, '#ab4334', 14]]) {
      shape(c, x, top + inset, x + r, top + 48, x + r, 195, x - r, 195, x - r, top + 48);
    }
    for (const d of [-1, 1]) {
      const a = x + 12 * d;
      line('#eb8d46', 3, x, top + 23, a, top + 48, a, 188);
      line(plum, 1, x, top + 17, x + d * 16, top + 48, x + d * 16, 194);
      for (let y = top + 49; y < 195; y += 17) {
        line(gold[1], 1, x, y - 9, a, y + 1, x, y + 10);
        box('#e57136', a + 2, y, 2, 6);
      }
    }
    box(gold[1], x - 1, top + 20, 3, 175 - top);
    if (x !== 144) {
      oval(gold[3], x, 156, 9);
      oval(plum, x, 156, 7);
      oval(bone[2], x, 158, 4, 6);
      shape(plum, x - 3, 161, x + 3, 161, x + 11, 192, x - 11, 192);
      line(gold[2], 1, x - 4, 169, x, 174, x + 5, 168);
    }
  }
  for (const x of [62, 117, 171, 226]) {
    post(iron, x - 4, 108, 9, 98);
    box(gold[2], x - 5, 179, 11, 2);
  }
  for (const [r, c] of [[33, ink], [30, gold[2]], [29, plum], [26, '#9c3535'], [24, '#d46939']])
    oval(c, 144, 133, r);
  for (let j = 0; j < 12; j++) {
    const a = Math.PI * j / 6;
    const x = r => 144 + Math.cos(a) * r, y = r => 133 + Math.sin(a) * r;
    line(plum, 9, x(12), y(12), x(20), y(20));
    line(j % 2 ? '#efa24b' : '#b04735', 6, x(12), y(12), x(20), y(20));
    line('#ffc661', 2, x(15), y(15), x(20), y(20));
    oval(gold[3], x(28), y(28), 1);
  }
  oval(ink, 144, 133, 12);
  oval(gold[3], 144, 133, 10);
  oval('#973934', 144, 133, 8);
  shape(flame, 144, 124, 148, 135, 144, 139, 140, 135);
  line(ink, 3, 144, 145, 144, 187);
  shape('#f6953626', 125, 148, 161, 148, 205, 255, 77, 255);

  // Brass name drawers and wax left by previous visitors.
  box(ink, 26, 191, 212, 66);
  box(gold[2], 28, 191, 210, 2);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 9; i++) {
      const x = 31 + i * 23, y = 196 + j * 14;
      box('#36202e', x, y, 21, 12);
      box('#472733', x + 1, y + 1, 19, 2);
      box(ink, x + 6, y + 4, 9, 5);
      box('#885142', x + 7, y + 5, 7, 2);
      if ((i * 3 + j * 2) % 7 === 0) box(bone[2], x + 8, y + 7, 4, 5);
    }
  }
  for (const x of [46, 51, 57, 76, 82, 96, 101, 108, 178, 183, 191, 202, 207, 212, 222])
    candle(p, x, 191, 4 + x * 7 % 13);
  for (const x of [30, 230, 428]) {
    post(iron, x - 7, 0, 15, 257);
    for (let y = 101; y < 247; y += 47) wheel(gold, x, y, 6);
  }
  // Light falls behind the Keeper and the rest lamp, leaving their silhouettes clear.
  for (const r of [63, 49, 38, 27, 19]) oval('#f1702416', 127, 248, r, Math.round(r * 0.82));
  for (let i = 0; i < 18; i++) {
    const x = 47 + (i * 37) % 175;
    line('#ae7051', 1, x, 193, x, 194 + (i * 13) % 6);
  }
  for (const x of [68, 73, 79, 180, 185, 197, 203, 210]) candle(p, x, 256, 3 + x * 5 % 11);
}

function shroud({ box, oval, line, shape, tendon, wheel }) {
  // A veiled witness stitched to the casing. One hand still supports the beam.
  oval(ink, 381, 135, 41, 46);
  oval(gold[2], 381, 135, 38, 43);
  oval(plum, 381, 135, 36, 41);
  for (let i = 0; i < 32; i++) {
    const a = i * Math.PI / 16;
    line(gold[2], 1, 381 + 34 * Math.cos(a), 135 + 39 * Math.sin(a), 381 + 26 * Math.cos(a), 135 + 28 * Math.sin(a));
  }
  shape(ink, 331, 221, 343, 177, 353, 127, 371, 103, 396, 108, 411, 134, 419, 181, 446, 229, 453, 260, 334, 260);
  shape(cloth[1], 337, 219, 350, 170, 357, 126, 374, 106, 394, 112, 407, 139, 415, 186, 439, 228, 442, 257, 348, 257);
  for (let i = 0; i < 6; i++) {
    const x = 375 + i * 5;
    line(cloth[2], 3, x, 112 + i * 4, x + 5, 144, x + 13, 184, x + 24, 211 + i * 5);
    line(cloth[3], 1, x, 115 + i * 4, x + 3, 141, x + 9, 165);
  }
  shape(ink, 351, 138, 367, 115, 383, 127, 392, 165, 379, 187, 356, 171);
  shape(bone[1], 353, 138, 369, 119, 378, 129, 378, 149, 368, 165, 354, 157);
  shape(bone[2], 354, 138, 368, 122, 375, 131, 367, 144, 359, 149, 354, 144);
  line(bone[3], 1, 355, 136, 367, 124, 372, 128);
  line(ink, 3, 351, 135, 362, 141, 374, 135);
  for (let i = 0; i < 5; i++) line(gold[3], 1, 354 + i * 4, 134 + i % 3, 355 + i * 4, 140 + i % 3);
  line(ink, 2, 353, 151, 360, 154, 367, 151);
  for (let i = 0; i < 4; i++) {
    const x = 354 + i * 4;
    line('#702333', 2, x, 152, x + 2, 160 + i, x + 6, 173 - i);
    box(bone[3], x, 149 + i % 2, 1, 3);
  }
  line(gold[2], 2, 346, 163, 352, 133, 369, 111, 384, 126, 398, 179, 416, 207);
  for (let j = 0; j < 12; j++) oval(gold[3], 386 + j * 2, 133 + j * 6, 1);
  tendon(iron, 419, 236, 22, 391, 207, 18, 363, 192, 13);
  for (let j = 0; j < 3; j++) {
    const y = 186 + j * 6;
    tendon(bone, 368, y, 4, 347, y - 4, 4, 329, y - 11, 3, 319 - j * 3, 173 + j * 4, 2);
  }
  // The sleeve is lined in red, with brass thread around the cuff.
  shape(ink, 370, 178, 391, 182, 423, 205, 447, 251, 442, 262, 401, 261, 382, 222, 360, 205);
  shape(cloth[1], 375, 182, 390, 187, 419, 207, 442, 252, 406, 258, 385, 220, 363, 204);
  for (let i = 0; i < 5; i++) {
    const x = 374 + i * 5, y = 204 - i * 4;
    line(cloth[2], 3, x, y, 390 + i * 6, 221 - i * 4, 407 + i * 7, 252);
    line(cloth[3], 1, x + 2, y, 392 + i * 6, 222 - i * 4);
  }
  line(ink, 7, 362, 207, 379, 181);
  for (let i = 0; i < 6; i++) {
    const x = 363 + i * 3, y = 206 - i * 5;
    box(gold[2], x - 2, y - 2, 5, 5);
    box(ink, x - 1, y - 1, 3, 3);
    box(gold[3], x, y, 1, 1);
  }
  wheel(gold, 371, 191, 8);
  oval(cloth[2], 371, 191, 3);
  box('#ffc692', 370, 189, 2, 2);
  for (let i = 0; i < 4; i++) {
    const x = 364 + i * 3;
    line(ink, 1, x, 192, x - 4, 195, x - 4, 199);
  }
  line(gold[2], 1, 387, 207, 406, 218, 418, 242);
  for (let i = 0; i < 5; i++) oval(gold[2], 393 + i * 5, 212 + i * 4, 1);
  // Stitches under the veil.
  line(ink, 1, 369, 124, 367, 131, 371, 138);
  for (let i = 0; i < 4; i++) line(bone[3], 1, 366, 124 + i * 3, 370, 126 + i * 3);
  line(cloth[3], 1, 359, 155, 362, 165, 368, 171);
}

function balance(p) {
  const { box, line, oval, wheel, post } = p;
  chapel(p);
  shroud(p);
  post(iron, 295, 0, 19, 78);
  for (let i = 0; i < 3; i++) {
    const x = 237 + 8 * i;
    line(ink, 3, x, 0, x, 48 + i * 11, 275, 90 + i * 5);
    line(gold[2], 1, x, 0, x, 48 + i * 11, 275, 90 + i * 5);
  }
  for (const [r, color] of [[47, ink], [44, gold[2]], [42, gold[1]], [39, gold[3]], [38, ink], [34, '#5a3032'], [31, '#a06244']])
    oval(color, 304, 111, r);
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18;
    const x = r => 304 + r * Math.cos(a), y = r => 111 + r * Math.sin(a);
    if (i % 3 === 0) oval(gold[3], x(41), y(41), 1);
    if (i < 4 || i > 14) line(bone[3], i % 3 ? 1 : 2, x(33), y(33), x(i % 3 ? 30 : 26), y(i % 3 ? 30 : 26));
  }
  for (let i = -2; i <= 2; i++) {
    box(ink, 302 + i * 5, 128, 4, 7);
    box(gold[3], 303 + i * 5, 130, 2, 3);
  }
  wheel(gold, 304, 111, 8);
  box(ink, 298, 152, 13, 23);
  box(gold[2], 301, 155, 3, 16);
  line(ink, 6, 267, 174, 342, 174);
  line(gold[2], 2, 267, 173, 342, 173);
  wheel(gold, 304, 174, 7);
  for (let i = 0; i < 4; i++) {
    const x = 315 + i * 6;
    p.tendon(bone, x + 5, 183 + i, 3, x - 1, 177, 3, x, 171, 3, x + 3, 170, 2);
    box(bone[3], x - 2, 171, 2, 4);
    line(bone[1], 1, x - 2, 178, x + 1, 177);
  }
  p.tendon(bone, 349, 181, 4, 343, 174, 3, 337, 172, 2);
  for (let i = 0; i < 5; i++) {
    const x = 344 + i * 4;
    line(ink, 1, x, 180 + i, x - 1, 184 + i);
  }
}

function foldedBlanket({ box, oval, line, shape }) {
  shape(ink, 0, 22, 88, 22, 74, 34, 55, 39, 32, 39, 13, 34);
  shape(gold[1], 5, 25, 83, 25, 73, 32, 54, 36, 34, 36, 15, 32);
  box(gold[3], 3, 23, 82, 2);
  for (let j = 0; j < 3; j++) {
    const x = 18 + 2 * j, y = 15 - j * 6;
    oval(ink, x, y + 3, 5, 5);
    box(ink, x, y - 2, 51, 10);
    box(cloth[2], x - 2, y, 51, 6);
    line(cloth[3], 1, x, y, x + 46, y);
    line(cloth[1], 2, x + 6, y + 4, x + 42, y + 4);
  }
  for (const x of [27, 58]) {
    box(gold[1], x, 3, 4, 19);
    box(bone[3], x + 1, 3, 2, 18);
  }
  for (let i = 0; i < 5; i++) line(bone[2], 1, 38 + 3 * i, 4, 40 + 3 * i, 8);
  box(ink, 39, 26, 11, 9);
  box(gold[2], 41, 27, 7, 6);
  box(ink, 43, 29, 3, 4);
}

let pan;
function settle({ g, line, oval, box }, t, f) {
  if (sceneryOf(f.id)?.hideWall) return;
  const { drop, angle } = scaleMotion(f.world?.works?.roomT ?? t, f.opts.reduceMotion);
  const y = 203 + Math.round(drop);
  if (!pan) {
    pan = makeCanvas(89, 40);
    foldedBlanket(pen(pan.getContext('2d')));
  }
  for (const x of [227, 307]) {
    line(ink, 3, 267, 174, x, y + 23);
    line(gold[2], 1, 267, 174, x, y + 23);
  }
  g.drawImage(pan, 223, y);
  const a = angle + 0.26;
  const x = 304 + 30 * Math.sin(a), tip = 111 - 30 * Math.cos(a);
  line(ink, 4, 304, 111, x, tip);
  line(flame, 1, 304, 111, x, tip);
  oval(ink, 304, 111, 5);
  oval(gold[3], 304, 111, 3);
  box(ink, 303, 110, 2, 2);
}

// chapel() floods its canvas with box(…, 0, 0, 480, 272) first: the wall plate is
// 100% opaque at the shipped size, so the far plate under it can never show (R5-4).
export default room(balance, settle, undefined, undefined, [480, 272]);
