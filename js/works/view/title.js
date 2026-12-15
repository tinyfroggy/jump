// The caller. His shift ended long ago. The chain still runs over his temple and
// through his mouth. A broken strand hangs at the height of the surveyor's hand.
import { VIEW_W, VIEW_H } from '../../config.js';
import { ART, drawSprite, makeCanvas } from '../../core/art.js';
import { hash01, makeRng } from '../../env/rng.js';
import { ENV_OPTS, drawVignette } from '../../env/env.js';

export const TITLE_SCENE = {
  ledge: { x: 285, y: 224, w: 195 },
  hero: { x: 304 },
  lamp: { x: 337 },
  shaft: { x: 222, w: 19 },
  mark: { x: 387, y: 77 },
};
const night = '#0c101e',
  iron = '#1c2336',
  tin = '#37465a',
  zinc = '#718289';
const bruise = '#422c40',
  clay = '#71404a',
  rust = '#a96156',
  skin = '#d28b69',
  bone = '#efc28c';

// Scan conversion keeps the outside edge hard, including on the shallow diagonals.
function pen(g) {
  const box = (c, x, y, w = 1, h = 1) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  function cut(c, ...p) {
    const ys = p.filter((_, i) => i % 2);
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      const xs = [];
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const dy = p[j + 1] - p[i + 1];
        if (p[i + 1] > y !== p[j + 1] > y) xs.push(Math.round(p[i] + ((y - p[i + 1]) * (p[j] - p[i])) / dy));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i < xs.length; i += 2) box(c, xs[i], y, xs[i + 1] - xs[i]);
    }
  }
  function disc(c, x, y, r) {
    for (let i = -r; i <= r; i++) {
      const d = Math.round(Math.sqrt(r * r - i * i));
      box(c, x - d, y + i, d * 2 + 1);
    }
  }
  return { box, cut, disc };
}

function caller({ box, cut, disc }) {
  // The back of the skull is part of the cable drum.
  for (let j = 0; j < 6; j++) {
    const x = 335 + j * 19;
    box(night, x, 0, 7, 78);
    box(tin, x, 0, 2, 72);
    for (let y = j * 4; y < 62; y += 16) box(iron, x - 1, y, 9, 4);
  }
  cut(night, 324, 47, 356, 22, 412, 18, 480, 39, 480, 212, 440, 183, 410, 139, 362, 134);
  for (let i = 0; i < 7; i++) {
    const y = 44 + i * 15;
    cut(i % 2 ? iron : tin, 392, y, 452, y + 10, 480, y + 28, 480, y + 34, 445, y + 17, 395, y + 8);
    box(zinc, 442, y + 11, 7);
  }
  // Forehead, eyelid, nose and the cut under the cheekbone.
  cut(
    night,
    307,
    71,
    316,
    48,
    348,
    28,
    392,
    29,
    414,
    62,
    405,
    111,
    379,
    144,
    341,
    169,
    312,
    169,
    304,
    162,
    308,
    148,
    322,
    142,
    302,
    141,
    299,
    134,
    306,
    127,
    294,
    126,
    289,
    120,
    308,
    98,
    312,
    90,
    305,
    87,
  );
  cut(
    clay,
    310,
    70,
    318,
    50,
    347,
    31,
    381,
    31,
    402,
    68,
    383,
    122,
    357,
    144,
    329,
    155,
    319,
    150,
    355,
    130,
    342,
    127,
    311,
    136,
    302,
    135,
    309,
    123,
    294,
    121,
    314,
    94,
  );
  cut(rust, 309, 83, 312, 65, 322, 48, 354, 32, 382, 34, 373, 63, 354, 82, 321, 88);
  cut(skin, 309, 82, 314, 62, 326, 46, 357, 33, 373, 35, 344, 48, 326, 66, 343, 65, 358, 74, 325, 71);
  cut(bone, 310, 75, 316, 59, 330, 45, 349, 38, 328, 50, 319, 62, 316, 74);
  cut(clay, 311, 84, 333, 74, 363, 79, 340, 79, 320, 86);
  cut(night, 311, 90, 327, 84, 359, 82, 339, 98, 319, 102);
  cut(skin, 315, 91, 329, 86, 348, 86, 337, 90, 321, 93);
  cut(bone, 318, 95, 337, 92, 329, 97, 320, 97);
  box(night, 322, 94, 5, 4);
  box('#ffdfa3', 323, 94, 2);
  cut(rust, 318, 101, 337, 97, 358, 86, 365, 101, 342, 110, 323, 121);
  cut(skin, 328, 106, 358, 91, 353, 101, 336, 109);
  cut(bone, 331, 105, 355, 94, 341, 103);
  cut(skin, 294, 119, 311, 99, 316, 94, 312, 110, 322, 115, 316, 122, 298, 123);
  cut(bone, 293, 120, 313, 98, 309, 110, 300, 118, 302, 122);
  cut(night, 305, 122, 313, 117, 319, 119, 314, 122);
  cut(rust, 310, 126, 318, 123, 332, 128, 321, 128, 309, 134, 303, 134);
  box(bone, 303, 133, 8);
  cut(bruise, 322, 119, 352, 108, 380, 96, 354, 119, 336, 126);
  // The lower jaw was re-hung on a hinge. A few teeth still meet the chain.
  cut(rust, 309, 151, 317, 150, 333, 155, 376, 128, 351, 155, 333, 165, 313, 166, 307, 161);
  cut(skin, 307, 160, 311, 153, 316, 155, 318, 161, 333, 164, 313, 165);
  for (let i = 0; i < 6; i++) {
    const x = 306 + i * 5;
    box(i < 3 ? bone : skin, x, 137 - i, 4, 5 - (i % 3));
    box(i < 3 ? skin : rust, x + 5, 149 - Math.abs(i - 2), 4, 4);
  }
  for (let i = 0; i < 4; i++) {
    const x = 330 + i * 7;
    cut(bruise, x, 132 - i * 4, x + 3, 131 - i * 4, x + 1, 152 - i * 3, x - 2, 152 - i * 3);
  }
  // Sutures pulled into different angles by the chain.
  for (let i = 0; i < 5; i++) {
    const x = 330 + 4 * i,
      y = 112 - 2 * i;
    box(bruise, x, y, 2, 4);
    box(skin, x, y, 1, 3);
  }
  cut(clay, 322, 59, 344, 48, 340, 52, 347, 53, 328, 56);
  cut(skin, 326, 60, 336, 57, 346, 59);
  box(bone, 310, 156, 4);
  box(rust, 313, 157, 5);
  // Index wheel with twelve punched positions and a broken minute hand.
  const { x, y } = TITLE_SCENE.mark;
  for (const [r, c] of [
    [43, night],
    [40, tin],
    [38, iron],
    [35, zinc],
    [34, night],
    [30, clay],
    [28, bruise],
    [24, night],
  ])
    disc(c, x, y, r);
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30,
      dx = Math.cos(a),
      dy = Math.sin(a);
    if (i % 5 === 0) {
      disc(iron, x + dx * 34, y + dy * 34, 4);
      disc(skin, x + dx * 34, y + dy * 34, 2);
      disc(night, x + dx * 34, y + dy * 34, 1);
    }
    box(i % 5 ? tin : bone, x + dx * 21, y + dy * 21, 1, 2);
  }
  cut(skin, 381, 78, 389, 77, 373, 60);
  cut(zinc, 388, 73, 404, 87, 385, 80);
  disc(clay, x, y, 8);
  disc(night, x, y, 6);
  disc(bone, x, y, 3);
  box(night, x - 3, y, 7);
  for (let i = 0; i < 5; i++) {
    const ax = 362 + i * 6,
      ay = 114 + Math.floor((i - 3) ** 2 / 2);
    box(tin, ax, ay, 4, 3);
    box(zinc, ax, ay, 2);
  }
  for (let i = 0; i < 4; i++) {
    const y0 = 107 + 10 * i;
    cut(night, 423, y0, 439, y0, 393, y0 + 39, 388, y0 + 36);
    cut(tin, 423, y0, 428, y0, 393, y0 + 35, 389, y0 + 35);
    box(zinc, 390, y0 + 34, 6);
  }
}

// Four cast letterforms with tapered feet, chipped counters and a shared strike line.
function lettering({ box, cut }) {
  const forms = [
    [
      29, 13, 63, 13, 59, 18, 59, 46, 49, 55, 33, 55, 24, 46, 24, 35, 35, 39, 35, 45, 39, 49, 44, 49, 48, 45, 48, 20, 35,
      20,
    ],
    [
      62, 13, 82, 13, 78, 18, 78, 44, 83, 49, 88, 49, 93, 44, 93, 18, 89, 13, 107, 13, 103, 18, 103, 46, 93, 55, 77, 55, 67,
      46, 67, 18,
    ],
    [
      106, 13, 123, 13, 133, 32, 143, 13, 160, 13, 155, 18, 155, 49, 160, 55, 139, 55, 144, 49, 144, 28, 132, 50, 120, 28,
      120, 49, 125, 55, 106, 55, 110, 49, 110, 18,
    ],
    [159, 13, 190, 13, 201, 22, 201, 34, 192, 42, 174, 42, 174, 49, 180, 55, 159, 55, 163, 49, 163, 18],
  ];
  for (const p of forms) {
    cut('#673946', ...p.map((v, i) => v + (i % 2 ? 3 : 1)));
    cut('#e7c48e', ...p);
  }
  cut(night, 174, 19, 185, 19, 190, 24, 190, 32, 185, 36, 174, 36);
  for (const x of [48, 67, 93, 110, 144, 163, 190]) {
    box('#fff2c4', x, 20, 2, 13);
    box('#ac7259', x + 8, 20, 2, 13);
  }
  for (const x of [29, 62, 89, 106, 143, 159]) box('#fff2c4', x, 13, 16);
  for (const x of [48, 67, 93, 110, 144, 163]) {
    box('#b68161', x, 39, 10, 1);
    box('#ffdf9c', x, 40, 10, 1);
    box('#bd885f', x + 2, 42, 2, 2);
  }
  box('#ba835f', 24, 60, 178);
  for (let i = 0; i < 8; i++) box('#ce986a', 94 + i * 5, 59, 2, 3);
}

let baked;
function bake() {
  const c = makeCanvas(VIEW_W, VIEW_H),
    g = c.getContext('2d'),
    p = pen(g),
    rnd = makeRng(417);
  const { box, disc, cut } = p;
  box('#34475b', 0, 0, 480, 270);
  for (const [y, col] of [
    [43, '#536677'],
    [81, '#788686'],
    [120, '#ab9b87'],
    [162, '#d79a75'],
    [202, '#f2b576'],
  ]) {
    box(col, 0, y, 480, 270 - y);
    for (let x = 0; x < 480; x += 2) box(col, x, y - 1);
  }
  disc('#dcb48a', 325, 103, 76);
  disc('#ffe3aa', 325, 103, 70);
  for (let i = 0; i < 4; i++) {
    const y = 144 + i * 24;
    box('#91796e', 196, y, 284, 2);
    for (let x = 199; x < 480; x += 13) box('#91796e', x, y, 1, 100);
  }
  for (let i = 0; i < 64; i++) {
    const x = 180 + Math.floor(rnd() * 300),
      w = 3 + Math.floor(rnd() * 11),
      y = 166 + Math.floor(rnd() * 90);
    box('#856570', x, y, w, 120);
    box('#b58270', x, y, 1, 110);
    box('#856570', x + 2, y - 9, 1, 9);
  }
  for (const [x, w, h] of [
    [200, 20, 85],
    [242, 14, 33],
    [422, 37, 100],
    [455, 25, 3],
    [261, 9, 197],
    [360, 25, 178],
  ]) {
    box(iron, x, h, w, 270);
    box(tin, x + 1, h, 3, 270);
    box(zinc, x + w - 1, h, 1, 270);
    for (let y = h; y < 270; y += 19) {
      box(night, x - 2, y, w + 4, 4);
      box(zinc, x - 2, y, w + 4);
      for (let j = 6; j < w - 2; j += 4) box(tin, x + j, y + 5, 2, 9);
    }
  }
  for (let i = 0; i < 3; i++)
    for (let x = 178; x <= 354; x++) {
      const q = (x - 178) / 176;
      box(iron, x, 14 + i * 7 + (70 + i * 16) * 4 * q * (1 - q), 1, 2);
    }
  caller(p);
  cut(night, 0, 0, 212, 0, 212, 82, 197, 105, 197, 166, 217, 186, 217, 270, 0, 270);
  for (let i = 0; i < 6; i++) {
    const x = i * 35;
    box(iron, x, 0, 2, 270);
    box('#151a2a', x + 6, 0, 20, 270);
    for (let y = 0; y < 270; y += 75) box(iron, x, y, 35, 4);
  }
  for (let i = 0; i < 8; i++) {
    const y = 225 + i * 5;
    box(iron, 0, y, 227 - i * 5, 3);
    if (i === 0) box(tin, 0, y, 215);
  }
  for (let x = 8; x < 206; x += 8) {
    box(night, x, 226, 3, 45);
    box(tin, x, 226, 2, 2);
  }
  lettering(p);
  const { x, y, w } = TITLE_SCENE.ledge;
  box(night, x, y, w, 48);
  box('#edce9b', x, y, w);
  box(tin, x, y + 1, w, 4);
  for (let j = x; j < 480; j += 18) {
    box(iron, j, y + 6, 15, 6);
    box(zinc, j + 1, y + 2, 2);
    box(iron, j + 2, y + 13, 12, 40);
    box(tin, j + 2, y + 13, 1, 40);
  }
  cut(night, x, y + 6, x + 72, y + 6, x + 72, 270, x + 55, 270);
  for (let j = 355; j < 480; j += 15) box(night, j, 209, 2, 15);
  box(night, 355, 209, 125, 2);
  box(zinc, 355, 209, 125);
  return c;
}

export function drawWorksTitle(g, t) {
  const tt = ENV_OPTS.reduceMotion ? 0 : t;
  // The bake is made at the current view size; switching camera mode (480x270 <->
  // 384x216) must rebake or the smaller canvas leaves the rest of the view black
  // (and the reverse crops). Painting coordinates stay the 480x270 composition,
  // clipped by the canvas at smaller view sizes, exactly as a fresh A-mode bake was.
  if (!baked || baked.width !== VIEW_W || baked.height !== VIEW_H) baked = bake();
  g.drawImage(baked, 0, 0);
  // High contrast darkens the backdrop behind play in rooms (the veil in each room's back());
  // the title gets the same veil over its baked backdrop, applied live so toggling the
  // setting needs no rebake. The hero and lamp drawn after it stay at full contrast, like
  // actors over a room's veil (R2-3).
  if (ENV_OPTS.highContrast) { g.fillStyle = '#090c20a6'; g.fillRect(0, 0, VIEW_W, VIEW_H); }
  // The vignette setting frames the title backdrop too (it did nothing here before: paired
  // on/off title captures were pixel-identical). Over the baked backdrop only — the hero and
  // lamp drawn below stay at full contrast, like actors over a room's vignette.
  drawVignette(g);
  const { box } = pen(g),
    { hero, lamp, ledge, shaft } = TITLE_SCENE;
  for (let j = 0; j < 10; j++) {
    const x = 309 + Math.round((Math.sin(tt * 0.55) * j * j) / 30),
      y = 143 + 6 * j;
    box(night, x - 2, y, 5, 7);
    box('#bd815f', x - 1, y + 1, 3, 4);
    box(iron, x, y + 2, 1, 2);
  }
  const cy = Math.round((tt * 6 + 143) % 310) - 30;
  for (const x of [shaft.x, shaft.x + 16]) box(iron, x, 0, 1, 270);
  box(night, shaft.x - 1, cy, shaft.w, 21);
  box(zinc, shaft.x - 1, cy, shaft.w);
  for (let j = 0; j < 4; j++) box('#ffc382', shaft.x + 1 + 4 * j, cy + 5, 2, 8);
  for (let i = 0; i < 33; i++) {
    const q = (hash01(i, 1) + tt / (12 + (i % 7))) % 1;
    box(i % 3 ? '#efbc8b' : '#ffe6b9', 208 + hash01(i, 2) * 260 + Math.sin(tt * 0.6 + i) * 4, 270 - q * 270);
  }
  const idle = ART.player_idle,
    light = ART.wk_rest?.[1];
  if (light) drawSprite(g, light, lamp.x, ledge.y - light.height / 2);
  if (idle?.length) {
    const img = idle[Math.floor(tt * 2.5) % idle.length];
    drawSprite(g, img, hero.x, ledge.y - img.height / 2, { flip: true });
  }
}
