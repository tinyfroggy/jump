import { makeCanvas } from '../../../core/art.js';
import { sceneryOf } from '../../custom/art.js';
import { room } from '../astra/world.js';
import { pen } from '../astra/engraving.js';
import { sortingMotion } from '../astra/sorting.js';

const ink = '#100f20', voidColor = '#090a16';
const iron = [ink, '#262437', '#494054', '#83707a'];
const brass = [ink, '#51303a', '#976044', '#d8a36a'];
const gut = ['#190f21', '#44152b', '#82273a', '#c25850'];
const skin = ['#211324', '#603042', '#a45b53', '#be896e'];
const bone = '#e6cca0', steel = '#726377';

// A stationary colonnade behind the moving line. The windows share a pitch
// with the teeth of the ceiling, so each load passes through a pool of light.
function hall({ box, line, shape, oval }) {
  box('#191928', 0, 0, 960, 272);
  for (let x = 136; x < 960; x += 112) {
    for (const [r, color] of [[47, ink], [44, '#51404a'], [41, ink], [36, '#4c3840'], [33, '#653b40'], [28, '#99604b']]) {
      const y = 109 - r * 2;
      shape(color, x, y, x + r, 109, x + r, 228, x - r, 228, x - r, 109);
    }
    for (let i = -2; i <= 2; i++) {
      const a = x + i * 12;
      box('#462737', a - 2, 49 + Math.abs(i) * 21, 4, 161);
      line('#462737', 2, a - 6, 126, a, 110, a + 6, 126);
      line('#c58a58', 1, a + 3, 95 + Math.abs(i) * 11, a + 3, 156);
    }
    // Soldered panes, soot and a few missing pieces of glass.
    for (let j = 0; j < 5; j++) {
      const y = 76 + 21 * j;
      const span = Math.min(31, 14 + j * 8);
      line('#392331', 1, x - span, y, x + span, y);
      for (let i = -2; i <= 2; i++) {
        const a = x + 12 * i;
        if (Math.abs(i) * 12 > span) continue;
        if ((x + i * 3 + j) % 7 === 0) shape('#341d2b', a + 2, y, a + 9, y, a + 8, y + 17, a + 5, y + 8, a + 2, y + 14);
        line('#63333a', 1, a + 2, y + 2, a + 7, y + 10, a + 2, y + 19);
      }
    }
    for (let j = 0; j < 11; j++) {
      const a = x - 36 + j * 7, y = 159 + (j * 29 + x) % 34;
      box('#582f3b', a, y, 9, 72);
      box('#582f3b', a + 3, y - 15, 2, 16);
      box('#a2634e', a + 4, y + 4, 1, 6);
    }
    for (const d of [-1, 1]) {
      const a = x + d * 44;
      box('#342334', a - 3, 98, 7, 148);
      box('#936053', a - 1, 103, 1, 124);
      for (let i = 0; i < 4; i++) {
        box(ink, a - 6, 125 + i * 24, 13, 4);
        oval('#8f5947', a, 126 + i * 24, 1);
      }
    }
    line(ink, 2, x - 57, 140, x - 25, 164, x + 10, 169, x + 38, 151, x + 55, 129);
    shape('#f6ae5725', x - 10, 40, x + 14, 40, x - 16, 214, x - 74, 214);
  }
  for (let j = 0; j < 9; j++) box('#100e202a', 0, 154 + j * 7, 960, 120);
  box('#141426', 0, 220, 960, 54);
  for (let x = 18; x < 940; x += 34) {
    box('#211d2d', x, 217, 27, 55);
    box(ink, x + 3, 220, 21, 45);
    for (let j = 0; j < 5; j++) box('#2b2330', x + 5, 223 + j * 6, 17, 2);
  }
}

// A toothed reliquary around the listener. The spindle goes through the ear.
function housing({ box, line, oval, tendon, wheel }) {
  const cx = 758, cy = 119;
  for (const [radius, color] of [[138, ink], [135, brass[1]], [132, ink], [126, brass[2]], [124, '#312032'], [115, ink], [111, brass[3]], [110, '#291524'], [104, voidColor]])
    oval(color, cx, cy, radius);
  for (let i = 0; i < 88; i++) {
    const a = i * Math.PI / 44;
    const x = r => cx + Math.cos(a) * r, y = r => cy + Math.sin(a) * r;
    line(i % 2 ? brass[1] : brass[2], 2, x(123), y(123), x(114), y(114));
    line(i % 4 ? '#492133' : '#713138', 1, x(108), y(108), x(i % 4 ? 92 : 66), y(i % 4 ? 92 : 66));
    if (i % 4 === 0) {
      wheel(brass, x(130), y(130), 5);
      line(brass[3], 1, x(109), y(109), x(96), y(96));
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = 748 + i * 18;
    tendon(i % 2 ? iron : gut, x, 0, 6, x - 4, 32 + i * 4, 6, 771 + i * 9, 68 + i * 8, 4);
    for (let j = 0; j < 3; j++) box(ink, x - 9, 19 + 6 * j, 13, 2);
  }
  tendon(skin, 883, 252, 63, 844, 177, 49, 801, 104, 32);
  for (let i = 0; i < 10; i++) {
    const x = 762 + i * 6;
    tendon(i % 3 ? gut : skin, x, 110, 5, x + 25, 167 - i * 2, 5, x + 83, 232 - i * 3, 7);
  }
  for (let j = 0; j < 7; j++) {
    const x = 814 + 9 * j, y = 119 + 12 * j;
    tendon(brass, x, y, 5, x + 19, y - 7, 7, x + 21, y - 18, 4);
    line(bone, 1, x + 6, y - 4, x + 16, y - 9);
  }
  for (let j = 0; j < 3; j++) tendon(iron, 805, 90 + 9 * j, 4, 852, 74 + j * 15, 4, 892, 39 + j * 18, 5, 916, 0, 5);
}

function listener(p) {
  const { shape, line, box, oval, wheel, tendon } = p;
  housing(p);
  // A mask of dried skin pulled back from the temple and sewn to the hub.
  shape(ink, 691, 122, 709, 98, 705, 78, 715, 53, 747, 34, 784, 31, 813, 51, 828, 91, 799, 135, 763, 156, 707, 139);
  shape(skin[1], 695, 122, 712, 98, 708, 79, 718, 54, 749, 37, 783, 34, 810, 52, 813, 94, 775, 136, 769, 118, 737, 129, 710, 130);
  shape(skin[2], 709, 82, 719, 55, 748, 39, 778, 35, 794, 47, 762, 65, 746, 69, 730, 83, 712, 103);
  shape(skin[3], 712, 79, 721, 56, 748, 40, 770, 37, 735, 54, 728, 72, 720, 73, 714, 87);
  line(bone, 2, 718, 65, 725, 54, 749, 41, 760, 39);
  for (let i = 0; i < 7; i++) {
    const x = 738 + i * 6, y = 60 - i * 3;
    line(skin[1], 1, x - 8, y + 10, x, y, x + 9, y - 3);
    line(skin[3], 1, x - 3, y + 5, x + 2, y + 1, x + 10, y - 2);
  }
  for (let i = 0; i < 6; i++) {
    const x = 719 + i * 11, y = 64 - i * 5 + Math.floor(i * i / 3);
    line(ink, 3, x, y, x - 11 + 3 * i, y - 23);
    line(brass[3], 1, x - 1, y - 1, x - 12 + 3 * i, y - 22);
    box(brass[2], x - 14 + 3 * i, y - 24, 7, 3);
    line(gut[2], 1, x, y, x - 2, y + 8, x, y + 11);
  }

  // Asymmetric orbital rim, with a split along the bridge of the nose.
  shape(gut[0], 710, 89, 729, 78, 756, 76, 778, 89, 760, 110, 736, 117, 721, 109);
  shape(gut[2], 712, 89, 731, 81, 751, 79, 770, 89, 748, 111, 726, 105);
  shape(voidColor, 713, 88, 744, 82, 764, 90, 748, 107, 728, 109);
  line(skin[3], 2, 709, 86, 730, 76, 748, 74, 762, 77);
  line(skin[1], 1, 710, 80, 727, 71, 740, 69);
  shape(skin[3], 714, 93, 719, 108, 712, 121, 695, 122);
  shape(brass[1], 701, 122, 712, 116, 718, 111, 713, 125);
  line(bone, 1, 696, 121, 708, 106, 711, 101);
  line(ink, 2, 705, 123, 714, 120, 719, 121);
  shape(skin[2], 720, 112, 750, 109, 774, 97, 759, 117, 737, 122, 730, 127, 711, 129);
  line(skin[3], 2, 726, 111, 748, 110, 769, 100);
  for (let i = 0; i < 7; i++) {
    line(gut[1], 1, 745 + i * 4, 116 - i, 739 + i * 3, 121 + i, 731 + i * 4, 126 + i);
    line(gut[3], 1, 749 + i * 4, 122 + i, 761 + i * 3, 119 + i, 781, 113 + i);
  }
  shape(voidColor, 705, 137, 716, 128, 738, 126, 765, 137, 782, 127, 770, 165, 718, 172);
  line(gut[2], 4, 709, 131, 724, 128, 742, 128, 761, 134);
  for (let i = 0; i < 10; i++) {
    const x = 709 + i * 5, y = 129 + Math.round((i - 3) ** 2 / 6);
    const h = [7, 9, 11, 7, 8, 5, 7, 8, 4, 5][i];
    shape(skin[2], x, y, x + 5, y - 1, x + 4, y + h, x, y + h - 1);
    box(bone, x, y + 1, 3, h - 2);
  }
  for (let i = 0; i < 7; i++) {
    const x = 758 + i * 4;
    tendon(i % 2 ? skin : gut, x, 139 - i, 2, x - 3, 148 + i, 2, x - 11, 164 + i, 1);
  }
  for (let i = 0; i < 9; i++) {
    const y = 54 + i * 5;
    line(gut[0], 4, 774 + i, y, 787, y + 3, 803, 84);
    line(gut[3], 1, 774 + i, y - 1, 787, y + 2, 803, 82);
    line(brass[3], 1, 771 + i, y + 2, 779 + i, y - 3);
  }
  // Pitting and short engraved strokes follow the brow and the cheek.
  for (let j = 0; j < 13; j++) {
    const x = 722 + j * 4, y = 64 - Math.round((j * 16) / 12);
    box(skin[1], x, y, 1 + j % 2, 1);
    box(skin[3], x + 2, y + 2, 1, 1);
    line(gut[1], 1, x, 83 - j % 4, x + 3, 79 - j % 4);
    if (j < 8) line(skin[1], 1, x, 114, x - 4, 118 + j % 4);
  }
  line(gut[1], 2, 748, 40, 742, 53, 744, 55, 738, 64, 739, 68);
  line(skin[3], 1, 749, 41, 744, 52, 746, 55, 740, 64);
  for (let i = 0; i < 4; i++) line(ink, 1, 737 + i * 2, 62 - i * 5, 743 + i * 2, 64 - i * 5);
  line(gut[2], 2, 723, 103, 727, 114, 724, 120, 725, 127);
  line(gut[3], 1, 724, 106, 728, 114, 725, 121);
  line(skin[1], 1, 707, 112, 714, 108, 716, 102);
  for (let i = 0; i < 5; i++) {
    const x = 711 + 9 * i;
    line(brass[1], 1, x, 130, x + 1, 133);
    line(gut[1], 1, x - 1, 128, x + 1, 125);
  }
  wheel(iron, 803, 91, 24);
  wheel(brass, 803, 91, 15);
  oval(ink, 803, 91, 8);
  line(brass[2], 2, 797, 89, 808, 95);
  for (let i = 0; i < 3; i++) {
    const x = 786 + i * 7;
    tendon(iron, x, 114, 4, x - 5, 141 + i * 5, 3, x - 20, 173 + i * 5, 4);
  }
}

// Keep the eye between the shortcut rungs when the ladder drops.
const listenerY = -14;

function foundry(p) {
  const { box, line, post, wheel, tendon } = p;
  hall(p);
  p.g.save();
  p.g.translate(0, listenerY);
  listener(p);
  p.g.restore();
  for (const x of [54, 532, 896]) {
    post(iron, x - 12, 0, 25, 270);
    for (let i = 0; i < 3; i++) {
      const y = 109 + i * 41;
      box(ink, x - 18, y, 37, 9);
      box(brass[2], x - 16, y + 1, 33, 1);
      for (const d of [-1, 1]) wheel(brass, x + d * 12, y + 4, 3);
    }
  }
  box(ink, 50, 113, 500, 14);
  box(brass[2], 50, 114, 500, 2);
  box(iron[2], 50, 124, 500, 1);
  for (let i = 0; i < 31; i++) box(iron[1], 52 + i * 16, 118, 11, 4);
  for (const x of [184, 296, 408, 520]) {
    box(ink, x - 5, 85, 11, 31);
    wheel(brass, x, 112, 7);
  }
  for (let i = 0; i < 4; i++)
    tendon(i % 2 ? iron : gut, 544, 116 + i * 6, 3, 567 + i * 5, 141, 4, 574 + i * 6, 176, 4, 598, 203, 3);
  for (let i = 0; i < 5; i++) {
    const x = 518 + i * 5;
    line(ink, 4, x, 118, x, 202 + i * 4);
    line(iron[2], 1, x - 1, 119, x - 1, 200 + i * 4);
    for (let j = 0; j < 7; j++) box(brass[1], x - 2, 137 + j * 10, 4, 2);
  }
  wheel(iron, 542, 121, 19);
  wheel(brass, 542, 121, 10);
  p.g.save();
  p.g.translate(0, listenerY);
  line(ink, 10, 537, 222 - listenerY, 558, 164, 612, 174, 671, 173);
  // The tongue is stretched over the return rollers. Only the wet ridges move.
  tendon(gut, 542, 131 - listenerY, 5, 569, 171, 7, 607, 147, 8, 663, 157, 6, 714, 147, 7, 749, 148, 5);
  for (let i = 0; i < 4; i++) {
    line(gut[1], 1, 570, 168 + i * 2, 605, 145 + i * 2, 662, 155 + i * 2, 714, 144 + i * 2);
    line(gut[2], 1, 715, 144 + i * 2, 740, 145 + i * 2, 751, 148);
  }
  wheel(iron, 610, 176, 25);
  wheel(brass, 610, 176, 16);
  wheel(iron, 667, 176, 14);
  for (const x of [581, 597, 632, 651]) {
    const y = x < 608 ? 170 - (x - 570) * 0.6 : 148 + (x - 608) * 0.18;
    line(gut[1], 1, x, y + 4, x - 3, y + 16, x - 2, y + 31);
  }
  p.g.restore();
}

function sprite(w, h, draw) {
  const canvas = makeCanvas(w, h);
  draw(pen(canvas.getContext('2d')));
  return canvas;
}

function mandible({ shape, line, box, wheel }) {
  shape(ink, 0, 14, 41, 16, 73, 0, 91, 13, 57, 39, 28, 35, 5, 28);
  shape(skin[2], 2, 16, 41, 18, 73, 3, 79, 12, 51, 32, 25, 31, 9, 26);
  line(skin[3], 2, 5, 18, 17, 24, 44, 27, 63, 17);
  line(gut[2], 4, 4, 15, 35, 13, 54, 12, 73, 4);
  for (let i = 0; i < 10; i++) {
    const h = 3 + (i * 3) % 5, x = 5 + i * 5, y = 14 - Math.floor(i / 3);
    box(skin[2], x, y - h, 4, h);
    box(bone, x + 1, y - h, 2, h - 1);
    line(gut[1], 1, x, y + 3, x + 2, y + 7);
  }
  wheel(iron, 74, 12, 10);
  wheel(brass, 74, 12, 6);
}

// The sorting harness passes through the ribs. Hands and feet hang clear
// of the landing edge even at full recoil.
function worker(p, kind) {
  const { box, line, oval, shape, tendon } = p;
  const pale = ['#170f1e', '#4e2733', '#87504a', '#ca8c65'];
  const x = 31, y = kind === 1 ? 15 : 11;
  tendon(pale, 29, 36, 8, 25, 22, 9, 28, 9, 9, 37, y, 5);
  for (const [a, b, c, d] of kind === 1 ? [[11, 50, 19, 63], [31, 56, 28, 71]] :
    kind === 2 ? [[45, 49, 36, 65], [39, 55, 50, 69]] : [[24, 56, 17, 70], [47, 43, 44, 59]]) {
    tendon(pale, 29, 37, 6, a, b, 4, c, d, 2);
    line(ink, 4, c, d, c + 4, d + 4);
    box(iron[2], c - 3, d - 4, 6, 3);
    box(brass[2], c - 2, d - 4, 4, 1);
  }
  oval(ink, 39, y, 8, 10);
  oval(pale[2], 40, y - 1, 6, 8);
  oval(pale[3], 41, y - 3, 4, 5);
  shape(ink, 36, y, 46, y - 3, 47, y + 1, 39, y + 4);
  box(gut[1], 40, y + 5, 6, 6);
  for (let i = 0; i < 3; i++) box(pale[3], 40 + i * 2, y + 5, 1, 2);
  line(gut[2], 2, 44, y + 8, 47, y + 14, 45, y + 21);
  line(ink, 3, 23, 10, 21, 21, 26, 32);
  for (let i = 0; i < 5; i++) {
    const b = 12 + i * 3;
    line(ink, 2, 23, b, 28, b + 3, 34, b + 3);
    line(pale[3], 1, 23, b - 1, 28, b + 2, 33, b + 2);
  }
  tendon(pale, 21, 11, 4, 14, 28, 3, kind === 2 ? 8 : 25, 42, 2);
  for (let i = 0; i < 4; i++) line(pale[2], 1, (kind === 2 ? 6 : 23) + i, 42, (kind === 2 ? 5 : 24) + i, 46 + i % 3);
  for (const b of [8, 29, 34]) {
    line(ink, 4, 19, b, 35, b + 4);
    line(iron[2], 1, 19, b - 1, 35, b + 3);
    box(brass[2], x, b + 2, 3, 3);
  }
  if (kind === 1) {
    line(ink, 3, 43, 7, 50, 12, 50, 23, 47, 31, 40, 35, 26, 32);
    line(gut[2], 1, 43, 7, 50, 12, 50, 23, 47, 31, 40, 35, 26, 32);
    box(iron[1], 32, 11, 14, 4);
    box(brass[2], 34, 12, 10, 1);
  } else if (kind === 2) {
    line(gut[2], 3, 29, 20, 35, 32, 37, 44, 42, 50);
    line(gut[3], 1, 30, 21, 36, 32, 38, 44);
    for (let i = 0; i < 4; i++) box(ink, 36 + i * 2, 5 - i, 1, 5);
  } else {
    line(ink, 3, 29, 2, 39, 4, 46, 19);
    line(brass[2], 1, 29, 2, 39, 4, 46, 19);
    box('#cc9462', 29, 33, 5, 6);
    box(ink, 31, 35, 1, 3);
  }
  box(ink, 26, 0, 5, 11);
  box(brass[2], 27, 1, 1, 8);
  line(ink, 1, 28, 1, 34, 4, 38, y - 4);
}

function loadSprites(kind) {
  const body = sprite(64, 80, p => worker(p, kind));
  const shadow = sprite(64, 80, ({ g, box }) => {
    g.drawImage(body, 0, 0);
    g.globalCompositeOperation = 'source-in';
    box(voidColor, 0, 0, 64, 80);
  });
  return { body, shadow };
}

const loads = [];
let lowerJaw;
function lineTwo({ g, box, line, oval }, m) {
  // Clip the ends inside the two transfer columns.
  g.save();
  g.beginPath();
  g.rect(66, 112, 450, 110);
  g.clip();
  for (let x = 52 - Math.round(m.travel) % 16; x < 530; x += 16) box(brass[2], x, 120, 6, 1);
  const first = Math.floor(m.travel / 104);
  for (let i = first; i < first + 6; i++) {
    const x = Math.round(112 + i * 104 - m.travel);
    const kind = i % 3;
    const sway = Math.round(2 * Math.sin(m.travel / 12 + i) + 9 * m.jolt);
    const y = 134 + (i % 2) * 5 + Math.round(m.jolt * 3);
    const { body, shadow } = loads[kind] ??= loadSprites(kind);
    const facing = kind === 1 ? -1 : 1;
    g.save();
    g.translate(x + sway, y);
    g.scale(facing, 1);
    g.globalAlpha = 0.22;
    g.drawImage(shadow, -16, 5);
    g.globalAlpha = 1;
    g.drawImage(body, -28, 0);
    g.restore();
    line(ink, 3, x, 122, x + sway, y + 3);
    line(steel, 1, x, 122, x + sway, y + 3);
    oval(ink, x, 120, 8);
    oval(iron[2], x, 120, 6);
    oval(ink, x, 120, 4);
    box(brass[3], x - 1, 119, 3, 3);
  }
  g.restore();
}

function animate(p, t, f) {
  if (sceneryOf(f.id)?.hideWall) return;
  const { g, box, line } = p;
  const player = f.world?.player;
  const m = sortingMotion(f.world?.works?.roomT ?? t, player?.x ?? 737, player ? player.y - listenerY : 96, f.opts.reduceMotion);
  if (f.cam.x < 524) lineTwo(p, m);
  if (f.cam.x + f.view.w < 534) return;

  g.save();
  g.translate(0, listenerY);
  lowerJaw ??= sprite(92, 40, mandible);
  const rise = Math.round(9 * m.bite);
  g.drawImage(lowerJaw, 705, 154 - rise);
  for (const x of [709, 723, 741, 752]) {
    const y = x === 752 ? 140 : 137;
    line('#ba8065', 1, x, y, x - 1, 147, x + 2, 166 - rise);
    box(bone, x - 1, 147, 1, 2);
  }
  for (let i = 0; i < 11; i++) {
    const x = 748 - (i * 16 + Math.floor(m.travel)) % 176;
    const y = x < 607 ? 147 + (607 - x) * 0.63 : x < 663 ? 147 + (x - 607) * 0.18 : x < 714 ? 157 - (x - 663) * 0.2 : 147;
    line(gut[3], 1, x, y - 4, x + 2, y - 1, x + 2, y + 2);
  }
  for (const [x, y, r] of [[542, 121 - listenerY, 8], [610, 176, 13], [667, 176, 9]]) {
    for (let j = 0; j < 5; j++) {
      const a = j * Math.PI * 0.4 - m.travel / r;
      box(brass[3], x + Math.cos(a) * r - 1, y + Math.sin(a) * r - 1, 2, 2);
    }
  }

  // Taper the eye at both corners. Crop iris and glint with the eyelids.
  const lid = Math.round(6 * (1 - m.blink));
  const x = 737 + Math.round(m.gazeX * 7), y = 96 + Math.round(m.gazeY * 4);
  for (let i = -15; i <= 15; i++) {
    const height = Math.round(lid * (1 - i * i / 225));
    const center = 96 - Math.round(i / 6);
    const top = center - height, bottom = center + height;
    box(gut[2], 737 + i, top - 2, 1, 2);
    box(skin[2], 737 + i, bottom, 1, 2);
    if (!height) continue;
    box(Math.abs(i) > 10 ? skin[3] : bone, 737 + i, top, 1, height * 2);
    const dx = 737 + i - x;
    for (let j = top; j < bottom; j++) {
      const r = dx * dx + (j - y) ** 2;
      if (r <= 32) box(r < 12 ? voidColor : r < 22 ? brass[2] : gut[1], 737 + i, j, 1, 1);
    }
    if (dx >= -2 && dx <= -1 && top <= y - 2 && bottom > y - 2) box('#fff5cf', 737 + i, y - 2, 1, 1);
  }
  g.restore();
}

// hall() floods its canvas with box(…, 0, 0, 960, 272) first: the wall plate is
// 100% opaque at the shipped size, so the far plate under it can never show (R5-4).
export default room(foundry, animate, undefined, undefined, [960, 272]);
