import { makeCanvas } from '../../../core/art.js';
import { room } from '../astra/world.js';
import { pen, salt, wax } from '../astra/engraving.js';
import { sceneryOf } from '../../custom/art.js';

const ink = '#14172f', brass = '#cd9164', glint = '#ffe4a1', frost = '#b9eee0';
const steel = [ink, '#293552', '#506784', '#91aeb7'];

// Behind the intake, the shift viaduct cuts across the sunrise.
function skyline({ box, oval, line }, w, h) {
  box('#3d5876', 0, 0, w, h);
  for (const [y, color] of [[68, '#577b93'], [98, '#7e9fa8'], [126, '#acc1ba'], [158, '#dec9a4']])
    box(color, 0, y, w, h - y);
  oval('#fff2c6', 121, 132, 34);
  for (let i = 0; i < 28; i++) box('#fff3cd55', (i * 71) % w, 87 + (i * 37) % 90, 6 + i % 11 * 3, 1);
  for (let i = 0; i < 42; i++) {
    const x = i * 12, y = 139 + (i * 31) % 51;
    box('#758e98', x, y, 10, 119);
    box('#758e98', x + 3, y - 13, 3, 14);
  }
  for (const [x, y] of [[31, 103], [87, 148], [151, 117], [280, 153], [317, 77], [398, 106], [439, 140]]) {
    box('#364c6b', x, y, 19, 210);
    box('#506d80', x + 2, y, 9, 208);
    box('#364c6b', x - 3, y + 4, 25, 4);
    for (let j = 0; j < 3; j++) {
      box('#364c6b', x + 3 + j * 5, y - 19 + j * 4, 3, 22);
      for (let k = 0; k < 6; k++) box('#a8c2bb', x + 3 + j * 5, y + 13 + k * 9, 1, 4);
    }
  }
  for (let i = 0; i < 2; i++) {
    const y = 178 + i * 8;
    line('#30405c', 1, 0, y - 46, 83, y - 4, 126, y, 171, y - 9, 317, y - 74, 395, y - 35, 480, y - 27);
  }
  box('#263451', 0, 201, w, 71);
  for (let i = 0; i < 10; i++) {
    const x = 26 + i * 51;
    oval('#445b72', x, 229, 19, 21);
    box('#445b72', x - 19, 229, 39, 44);
    for (let j = 0; j < 5; j++) box('#263451', x - 20 + j * 10, 195, 1, 7);
  }
  box('#263451', 0, 196, w, 1);
  box('#19213999', 0, 218, w, 54);
}

const lamps = [105, 295, 350, 422];

function cast({ box, oval, line, shape, wheel, post, tendon }) {
  for (const x of lamps) {
    line(ink, 1, x - 6, 0, x - 6, 178);
    line(ink, 1, x + 6, 0, x + 6, 178);
  }
  for (const d of [-1, 1]) {
    const x = 224 + d * 103;
    post(steel, x - 7, 0, 15, 92);
    line(ink, 5, x, 90, x, 116, x - d * 32, 149);
    line(steel[2], 2, x, 90, x, 116, x - d * 32, 149);
    for (let i = 0; i < 3; i++) {
      const a = 224 + d * (66 + i * 7);
      line(ink, 3, a, 0, a, 64 + i * 8, a - d * 31, 102 + i * 8);
      line(steel[2], 1, a, 0, a, 64 + i * 8, a - d * 31, 102 + i * 8);
    }
    tendon(steel, 224 + d * 42, 0, 13, 224 + d * 42, 68, 14, 224 + d * 62, 103, 10, 224 + d * 61, 165, 11, 224 + d * 37, 203, 14);
    for (let j = 0; j < 3; j++)
      tendon(wax, 224 + d * (64 - j * 3), 154 + j * 12, 5, 224 + d * 42, 175 + j * 10, 5, 224 + d * 27, 208, 3);
    wheel(steel, 224 + d * 62, 112, 16);
    wheel(steel, x, 94, 8);
  }
  // Nested pressure seals around the negative impression of unit 0417.
  for (const [color, r] of [[ink, 46], [steel[2], 43], [steel[1], 41], [ink, 37], [brass, 35], [ink, 34], ['#396077', 31], ['#659698', 28], [frost, 25]]) {
    oval(color, 224, 112, r);
    box(color, 224 - r, 112, r * 2 + 1, 88);
  }
  for (let j = 0; j < 13; j++) {
    const a = (j - 6) * Math.PI / 12;
    oval(ink, 224 + Math.sin(a) * 40, 112 - Math.cos(a) * 40, 2);
    box(brass, 224 + Math.sin(a) * 40, 111 - Math.cos(a) * 40, 2, 1);
  }
  for (const d of [-1, 1]) {
    for (let j = 0; j < 9; j++) {
      box(ink, 222 + d * 40, 119 + j * 9, 5, 6);
      box(steel[3], 222 + d * 40, 119 + j * 9, 5, 1);
    }
    line('#e4ffdf', 2, 224 + d * 22, 142, 224 + d * 22, 112, 224 + d * 19, 101);
  }
  // A compressed gasket follows the temples and the shoulder sockets.
  for (const d of [-1, 1]) {
    line('#497184', 3, 224 + d * 9, 129, 224 + d * 15, 121, 224 + d * 15, 111, 224 + d * 9, 101);
    line('#619491', 2, 224 + d * 9, 130, 224 + d * 22, 136, 224 + d * 25, 144);
    for (let j = 0; j < 6; j++) box('#497184', 223 + d * 17, 111 + j * 3, 3, 1);
  }
  oval(ink, 224, 116, 12, 16);
  box(ink, 217, 124, 15, 14);
  shape(ink, 217, 131, 231, 131, 244, 138, 248, 146, 244, 178, 239, 189, 209, 189, 204, 178, 200, 146, 204, 138);
  for (const d of [-1, 1]) {
    const x = 224 + d * 20;
    line('#2b344d', 2, x, 144, x - d * 2, 155, x, 169);
    line(steel[2], 1, x - d * 6, 137, x - d * 14, 140);
    line(steel[1], 1, x - d * 12, 104, x - d * 10, 109, x - d * 10, 119);
    for (let i = 0; i < 3; i++) line('#354055', 1, x - d * 4, 168 + i * 4, x - d * 12, 174 + i * 3);
  }
  for (let i = 0; i < 4; i++) line('#e4ae87', 1, 215 + i * 5, 149, 218 + i * 5, 163);
  line(glint, 1, 213, 161, 235, 150);
  line(wax[2], 1, 219, 168, 228, 167, 232, 169);
  box(ink, 178, 189, 93, 9);
  box(steel[2], 179, 190, 91, 2);
  for (let i = 0; i < 8; i++) box(steel[1], 182 + i * 11, 193, 8, 3);
  box(ink, 206, 78, 37, 13);
  box('#553d42', 208, 79, 33, 10);
  const stamp = ['111010100100111', '101010101100001', '101011100100010', '101000100100010', '111000100100010'];
  stamp.forEach((row, y) => [...row].forEach((bit, x) => {
    if (bit === '1') box(glint, 210 + x * 2, 82 + y, 2, 1);
  }));
}

// Draw each half once. The piston, grip and locking teeth move as one casting.
function jaw(d) {
  const canvas = makeCanvas(76, 84);
  const { g, box, line, shape, wheel } = pen(canvas.getContext('2d'));
  if (d < 0) { g.translate(76, 0); g.scale(-1, 1); }
  line(ink, 12, 36, 22, 70, 22);
  line(steel[2], 6, 37, 21, 70, 21);
  line(steel[3], 1, 38, 19, 70, 19);
  shape(ink, 0, 0, 26, 4, 48, 20, 42, 62, 15, 82, 0, 80);
  shape(steel[1], 2, 3, 24, 6, 44, 21, 38, 60, 13, 78, 2, 78);
  line(steel[2], 4, 4, 5, 23, 8, 42, 22, 36, 57, 14, 74);
  line(steel[3], 1, 3, 3, 24, 6, 43, 21);
  box(brass, 2, 9, 2, 60);
  for (let j = 0; j < 4; j++) {
    const y = 27 + 10 * j;
    line(ink, 8, 9, y, 26, y - 6);
    line(wax[2], 4, 9, y, 26, y - 6);
    line(wax[3], 1, 8, y - 2, 25, y - 8);
  }
  wheel(salt, 36, 22, 9);
  box(glint, 35, 21, 3, 2);
  return canvas;
}

function lampBeam() {
  const canvas = makeCanvas(57, 74);
  const { box, shape } = pen(canvas.getContext('2d'));
  box(glint, 22, 0, 13, 2);
  shape('#ffd69324', 22, 2, 34, 2, 56, 73, 0, 73);
  shape('#ffe9ab14', 24, 2, 32, 2, 41, 73, 15, 73);
  return canvas;
}

// Baked once when the room art module loads (when a canvas exists), never on a draw frame: the
// lamp beam and both jaw halves are static canvases (R-ANIM-10: the first live run used to bake
// the beam lazily). The fallbacks keep a DOM-less module import (pure tools/tests) working.
let beam = null;
const jaws = new Map();
function warmBackdrop() {
  if (!beam) beam = lampBeam();
  for (const d of [-1, 1]) if (!jaws.has(d)) jaws.set(d, jaw(d));
}
if (typeof document !== 'undefined' && typeof document.createElement === 'function') warmBackdrop();
function ramp(t, start, duration) {
  const u = Math.max(0, Math.min(1, (t - start) / duration));
  return u * u * (3 - 2 * u);
}

function release(p, t, f) {
  if (sceneryOf(f.id)?.hideWall) return;
  const { g, box, line, oval } = p;
  const { reduceMotion, particles, detail, reduceFlashes } = f.opts;
  const age = reduceMotion ? 4 : f.world?.works?.cradleTime ?? 4;
  for (const d of [-1, 1]) {
    const u = d < 0 ? ramp(age, 0.25, 0.62) :
      0.22 * ramp(age, 0.34, 0.19) + 0.78 * ramp(age, 0.65, 0.43);
    const dx = Math.round(38 * u);
    if (!jaws.has(d)) jaws.set(d, jaw(d));
    g.drawImage(jaws.get(d), 224 + d * dx - (d < 0 ? 76 : 0), 99 + Math.round(8 * u));

    const elapsed = Math.max(0, age - (d < 0 ? 0.38 : 0.65));
    const length = d < 0 ? 75 : 91;
    const swing = Math.cos(elapsed * (d < 0 ? 6 : 5)) * Math.exp(-1.45 * elapsed);
    const angle = d * (0.025 * Math.sin(t * 1.6) - (d < 0 ? 0.86 : 0.7) * swing);
    const x = 224 + d * 103, end = x + Math.sin(angle) * length, y = 94 + Math.cos(angle) * length;
    line(ink, 3, x, 97, end, y);
    line(steel[2], 1, x, 97, end, y);
    box(ink, end - 3, y - 2, 7, 10);
    box(brass, end - 2, y, 5, 3);
    box(steel[3], end - 1, y + 8, 2, 4);
  }
  for (const [i, x] of lamps.entries()) {
    const light = reduceFlashes ? 1 : ramp(age, 0.65 + i * 0.33, 0.45);
    box(ink, x - 10, 178, 21, 7);
    box(steel[2], x - 8, 179, 17, 1);
    if (!light) continue;
    g.globalAlpha = light;
    if (!beam) beam = lampBeam();
    g.drawImage(beam, x - 28, 182);
    g.globalAlpha = 1;
  }
  if (particles === 'off' || detail === 'low' || reduceMotion) return;
  for (const d of [-1, 1]) {
    for (let i = 0; i < 17; i += particles === 'reduced' ? 3 : 1) {
      const s = (age - 0.64 - i * 0.042) / 1.45;
      if (s <= 0 || s >= 1) continue;
      g.globalAlpha = (1 - s) * 0.32;
      oval('#c4ece4', 224 + d * (37 + s * (52 + i * 3)), 199 + 44 * s - (i % 5) * s * 8, 3 + Math.round(s * 16), 2 + Math.round(s * 7));
    }
  }
  g.globalAlpha = 1;
  for (const x of [121, 327]) box(frost, x, 192 + (t * 34 + x) % 61, 1, 3);
}

const cradle = room(cast, release, skyline);
export default {
  ...cradle,
  terrain(f) {
    const canvas = cradle.terrain(f);
    const { box, line, wheel } = pen(canvas.getContext('2d'));
    // Keep the landing lips intact and fit the service hatch inside the plinth.
    for (let y = 13; y <= 15; y++)
      for (let x = 12; x <= 14; x++)
        if (f.grid.authored(x, y) !== '#') return canvas;
    box(ink, 195, 208, 42, 48);
    for (const d of [-1, 1]) {
      const x = 216 + d * 18;
      line(steel[1], 4, x, 210, 216, 229, x, 250);
      line(steel[2], 1, x, 208, 216, 227, x, 248);
      box(steel[1], x - 1, 213, 3, 29);
      box(brass, x - 1, 214, 3, 3);
      box(steel[2], x - 1, 241, 3, 3);
    }
    wheel(steel, 216, 229, 12);
    for (let i = 0; i < 7; i++) box(steel[1], 203 + i * 4, 248, 2, 5);
    return canvas;
  },
};
