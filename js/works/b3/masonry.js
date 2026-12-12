import { makeCanvas } from '../../core/art.js';

export const ink = '#171931',
  gold = '#ffca42',
  milk = '#fffbd5',
  fire = '#ff4c26',
  ice = '#88fffa';
export function box(g, c, x, y, w = 1, h = 1) {
  g.fillStyle = c;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
export function plate(w, h, paint) {
  const canvas = makeCanvas(w, h);
  paint(canvas.getContext('2d'));
  return canvas;
}
export function stamp(g, x, y, rows, colors) {
  rows.forEach((line, i) => {
    for (let j = 0; j < line.length; j++) {
      const c = colors[line[j]];
      if (c) box(g, c, x + j, y + i);
    }
  });
}
export function cord(g, color, x, y, u, v, size = 1) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))));
  g.fillStyle = color;
  for (let i = 0; i <= n; i++)
    g.fillRect(Math.round(x + ((u - x) * i) / n), Math.round(y + ((v - y) * i) / n), size, size);
}

const live = { o: '#352239', d: '#691e38', b: '#b2483e', a: '#ea9065', w: '#ffe3ad' };
const stone = { o: '#303448', d: '#514152', b: '#88605c', a: '#ba8971', w: '#e0b68b' };
const skull = [
  '....ooooooo....',
  '..oowwwwaaaoo..',
  '.owwwaaaaaabdo.',
  '.owwaaaaaaabdo.',
  'owaaabbabbaabdo',
  'oaaooobabooobdo',
  'oaooooaaaoooodo',
  'oawwwbaabwwwbdo',
  '.oabbaaoaabbdo.',
  '.owaaoodooabdo.',
  '.oabooooooobdo.',
  '..oawwwwwwwbo..',
  '..obooooooobo..',
];

function brow(g, y, p) {
  g.save();
  g.translate(-15, y);
  g.scale(2, 2);
  stamp(g, 0, 0, skull, p);
  g.restore();
}

function bearer(g, base, lift, fossil) {
  const p = fossil ? stone : live;
  const roof = base - 60 - lift,
    head = roof + 6,
    jaw = base - 23;
  box(g, p.o, -51, roof - 9, 103, 11);
  box(g, '#596272', -48, roof - 7, 96, 5);
  box(g, p.w, -51, roof - 9, 103, 2);
  box(g, p.o, -31, base - 5, 62, 7);
  box(g, p.o, -12, head + 20, 24, jaw - head - 14);
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    // The knees buckle outwards, trapped under the fixed jaw.
    cord(g, p.o, 3, base - 14, 19, base - 22, 12);
    cord(g, p.b, 4, base - 14, 20, base - 21, 9);
    cord(g, p.o, 20, base - 17, 10, base - 8, 9);
    cord(g, p.a, 21, base - 17, 11, base - 7, 5);
    stamp(
      g,
      18,
      base - 23,
      [
        '..oooooooo..',
        '.owwwwaabbo.',
        'owwwaaaaabbo',
        'owwaaaaaabdo',
        'oaaaaaaabbdo',
        'oabaaaabbddo',
        '.obbbbbdddo.',
        '..oddddddo..',
      ],
      p,
    );
    box(g, p.o, 9, base - 9, 14, 5);
    box(g, p.a, 10, base - 8, 12);
    const elbow = 41 - Math.min(8, Math.floor(lift / 10));
    const height = roof + 18 + Math.min(20, Math.floor(lift / 4));
    cord(g, p.o, 11, head + 18, elbow, height, 10);
    cord(g, p.b, 12, head + 19, elbow + 1, height + 1, 7);
    cord(g, p.a, 13, head + 19, elbow + 1, height + 1, 3);
    cord(g, p.o, elbow, height, 29, roof + 2, 10);
    cord(g, p.b, elbow + 1, height + 1, 30, roof + 3, 7);
    cord(g, p.a, elbow + 1, height + 1, 30, roof + 3, 4);
    box(g, p.o, 25, roof - 2, 19, 10);
    box(g, p.a, 26, roof, 16, 6);
    for (let j = 0; j < 4; j++) {
      const x = 28 + j * 4,
        y = roof - 6 + Math.abs(j - 1);
      box(g, p.o, x - 1, y - 1, 5, 9);
      box(g, p.w, x, y, 3, 6);
      box(g, p.b, x, y + 5, 3, 2);
    }
    cord(g, p.o, 30, roof + 5, 23, roof + 1, 5);
    cord(g, p.w, 30, roof + 6, 24, roof + 2, 3);
    // The throat lengthens between the two sets of teeth.
    box(g, p.d, 4, head + 22, 8, jaw - head - 20);
    box(g, p.b, 9, head + 22, 5, jaw - head - 17);
    box(g, p.a, 10, head + 22, 2, jaw - head - 20);
    cord(g, p.o, 14, head + 25, 11, jaw, 3);
    for (let j = 0; j < 5; j++) {
      const y = head + 32 + j * 13,
        x = 26 - j * 2;
      if (y > jaw - 7) break;
      cord(g, p.o, 8, y, x, y - 9, 6);
      cord(g, p.a, 8, y, x, y - 9, 4);
      cord(g, p.w, 9, y, x, y - 9, 1);
    }
    g.restore();
  }
  brow(g, head, p);
  box(g, p.o, -13, roof, 26, 8);
  box(g, p.b, -10, roof + 2, 20, 3);
  box(g, p.o, -14, jaw, 28, 11);
  box(g, p.a, -11, jaw + 2, 22, 5);
  box(g, p.b, -9, jaw + 6, 18, 3);
  for (let x = -8; x < 8; x += 4) {
    box(g, p.w, x, head + 22, 3, 4);
    box(g, p.w, x, jaw - 3, 3, 5);
  }
  box(g, p.o, -19, jaw + 6, 38, 5);
  box(g, '#88909a', -17, jaw + 7, 34);
}

function pier(g, x, w, bottom, shade, face, edge) {
  const lip = Math.ceil(w / 7);
  box(g, shade, x, -5, w, bottom + 5);
  box(g, face, x, -5, w * 0.66, bottom + 5);
  box(g, edge, x, -5, 1, bottom + 5);
  for (let j = 0; j < 3; j++) box(g, shade, x + lip * (j + 1), 0, 1, bottom - lip);
  for (let y = bottom - 7; y > 0; y -= lip * 5 + 7) {
    box(g, shade, x - lip, y, w + 2 * lip, lip + 2);
    box(g, face, x - lip, y, w * 0.65 + lip, lip);
    box(g, edge, x - lip, y, w * 0.6, 1);
    for (let j = 0; j < w * 0.6; j += 3) box(g, edge, x + j, y + lip + 3, 1, 2);
  }
  for (let j = 0; j < 5; j++) box(g, shade, x + lip + j * lip, bottom, 1, 5 + ((j * 173 + x) % 43));
}

// Concentric decks recede to a common tangent. The supports are built upside down.
function deck(g, horizon, cx, radius, depth, dark, mid, light) {
  for (let x = 0; x < 820; x++) {
    const q = (x - cx) / radius;
    const y = horizon - Math.round(q * q * depth);
    const h = Math.round(3 + q * q * depth * 0.24);
    box(g, dark, x, y, 1, h);
    box(g, mid, x, y, 1, Math.ceil(h * 0.53));
    box(g, light, x, y, 1, 1);
    if (x % 4 === 0) box(g, light, x, y + 2);
    if (x % 11 === 0) box(g, dark, x, y - h * 0.6, 1, h * 0.6);
    if (x % 33 === 0) box(g, dark, x, y + h - 1, 1, h + 3);
  }
}
function distance(g, boss) {
  const sky = boss
    ? [
        [114, 121, 145],
        [222, 187, 134],
        [135, 158, 164],
      ]
    : [
        [131, 106, 124],
        [240, 204, 139],
        [123, 157, 162],
      ];
  for (let y = 0; y < 360; y += 2) {
    const t = Math.min(1.99, y / 165),
      i = Math.floor(t);
    const rgb = sky[i].map((v, k) => Math.round(v + (sky[i + 1][k] - v) * (t - i)));
    box(g, 'rgb(' + rgb.join(',') + ')', 0, y, 530, 2);
  }
  for (let i = -35; i <= 35; i++) {
    const w = Math.round(Math.sqrt(1225 - i * i));
    box(g, '#fff2bd', 302 - w, 124 + i, 2 * w + 1, 1);
  }
  for (let i = -31; i <= 31; i++) {
    const w = Math.round(Math.sqrt(961 - i * i));
    box(g, '#96777a', 299 - w, 120 + i, 2 * w + 1);
  }
  for (let i = 0; i < 64; i++) {
    const x = i * 9,
      y = 198 + ((i * 137) % 47);
    box(g, '#c3bfa9', x, y, 3 + (i % 5), 160);
    box(g, '#c3bfa9', x + 2, y - 9, 1, 11);
    if (i % 5 === 0 && i !== 30 && i !== 35)
      pier(g, x, 9, 58 + ((i * 41) % 77), '#a48b82', '#b9a087', '#d2b48b');
  }
  deck(g, 146, 280, 300, 52, '#d6b494', '#edcba1', '#ffe6b8');
  for (let i = 0; i < 13; i++) {
    const x = i * 45,
      y = 218 + ((i * 47) % 53);
    box(g, '#95a5a4', x, y, 24, 160);
    box(g, '#aab1a6', x, y, 15, 160);
    box(g, '#95a5a4', x + 7, y - 24, 5, 26);
    for (let k = 0; k < 4; k++) box(g, '#d6d0ae', x + 2 + k * 3, y + 4, 1, 24);
  }
}

function galleries(g, boss) {
  const offset = boss ? 105 : 0;
  g.translate(0, offset);
  for (const [x, w, y] of [
    [5, 48, 205],
    [90, 18, 123],
    [118, 6, 166],
    [364, 12, 121],
    [405, 53, 170],
    [552, 28, 133],
    [600, 12, 167],
  ]) {
    pier(g, x, w, y, '#85868a', '#ad9989', '#f6c391');
  }
  deck(g, 108, 252, 235, 89, '#767785', '#ad8d7b', '#ffe3af');
  deck(g, 92, 252, 235, 105, '#8b8181', '#c59478', '#ffe3af');
  for (let i = 0; i < 23; i++) {
    const x = 26 * i,
      y = 235 + ((i * 19) % 38);
    box(g, '#718592', x, y, 13, 200);
    box(g, '#879899', x + 2, y - 11, 7, 190);
    box(g, '#718592', x + 6, y - 40, 1, 41);
  }
  cord(g, '#847e80', 0, 134, 228, 193);
  cord(g, '#847e80', 228, 193, 659, 76);
  for (let i = 0; i < 19; i++) {
    const x = 38 * i,
      y = 193 - Math.abs(x - 228) * 0.27;
    box(g, '#777682', x, y, 1, 6);
    box(g, '#777682', x - 2, y + 5, 6, 3);
  }
}
// A whole district forms the next worker's brow. The mouth is an elevator shaft.
function colossus(g) {
  const district = { o: '#35364b', d: '#585364', b: '#846662', a: '#ab8573', w: '#d1ac8c' };
  const shadow = '#535b6c',
    dusk = '#757581',
    sun = '#cfac8c';
  g.save();
  g.translate(422, 60);
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    for (let i = 0; i < 90; i++) {
      const y = 220 + i,
        edge = Math.round(54 + Math.sqrt(8100 - i * i) * 0.9);
      box(g, shadow, 0, y, edge);
      box(g, dusk, 0, y, edge - 17);
      box(g, '#ae9181', 36, y, edge - 58);
    }
    for (let i = 0; i < 6; i++) {
      const x = i * 23;
      box(g, shadow, x, 0, 22, 230);
      box(g, dusk, x + 3, 0, 14, 228);
      box(g, sun, x + 3, 0, 2, 217);
      for (let y = 8; y < 220; y += 12) box(g, shadow, x + 6, y, 8, 6);
    }
    for (let j = 0; j < 3; j++) {
      const y = 183 + j * 15;
      box(g, shadow, 0, y, 163 - j * 8, 13);
      box(g, sun, 0, y, 164 - j * 8, 2);
      for (let k = 0; k < 24 - j; k++) box(g, dusk, 4 + k * 6, y + 4, 3, 5);
    }
    // Recess the workers in the arcade so the mouths continue the elevator void.
    for (let j = 0; j < 3; j++) {
      const x = 54 + j * 28,
        y = 264 - j * 10;
      g.save();
      g.translate(x, y);
      box(g, shadow, -14, -37 + j * 10, 28, 71 - j * 10);
      box(g, dusk, -11, -37 + j * 10, 21, 40 - j * 10);
      for (const u of [-9, 8]) box(g, sun, u, -37 + j * 10, 2, 40 - j * 10);
      brow(g, 0, district);
      if (j === 1) {
        box(g, district.o, -11, 10, 22, 5);
        box(g, dusk, -11, 11, 22, 2);
      }
      box(g, district.o, -10, 23, 20, 13);
      box(g, district.b, -8, 34, 16, 5);
      box(g, district.a, -7, 33, 14, 3);
      box(g, district.w, -5, 31, 10, 2);
      for (const u of [-13, 11]) box(g, shadow, u, 20, 2, 44 + j * 4);
      g.restore();
    }
    for (let j = 0; j < 62; j++) {
      const x = 10 + j,
        arc = Math.round(14 * Math.sin((Math.PI * j) / 61));
      box(g, shadow, x, 249 - arc, 1, 9 + arc * 2);
      box(g, district.o, x, 252 - arc, 1, 4 + arc * 2);
      box(g, sun, x, 257 + arc, 1, 2);
      if (s > 0) box(g, '#dcb58e', x, 254 - arc, 1, Math.max(0, arc * 2 - 2));
      else box(g, dusk, x, 250 - arc, 1, arc + 1);
    }
    if (s > 0) {
      box(g, shadow, 27, 241, 21, 21);
      box(g, district.o, 30, 242, 15, 22);
      box(g, sun, 32, 246, 4, 4);
    }
    for (let k = 0; k < 5; k++) {
      const x = 20 + k * 10;
      box(g, shadow, x, 226, 4, s < 0 ? 45 : 14 + Math.abs(k - 2) * 2);
      box(g, sun, x, 226, 1, s < 0 ? 42 : 12);
    }
    box(g, shadow, 0, 270, 13, 9);
    box(g, district.o, 4, 273, 7, 5);
    box(g, shadow, 0, 284, 40, 34);
    box(g, district.o, 0, 288, 34, 142);
    box(g, dusk, 34, 294, 5, 140);
    box(g, sun, 34, 300, 1, 135);
    for (let k = 0; k < 4; k++) {
      const x = k * 8,
        h = [16, 14, 8, 12][k];
      box(g, district.b, x, 285, 8, h + 3);
      box(g, sun, x, 289, 7, h);
      box(g, shadow, x, 290 + h, 1, 125);
    }
    box(g, shadow, 29, 308, 27, 7);
    box(g, sun, 29, 308, 27, 2);
    box(g, shadow, 51, 304, 6, 15);
    g.restore();
  }
  for (let y = 341; y < 437; y += 13) {
    box(g, shadow, -36, y, 72, 6);
    box(g, sun, -36, y, 72, 1);
  }
  g.restore();
}
function close(g, boss) {
  if (boss) colossus(g);
  for (const x of boss ? [25, 695] : [92, 438, 886]) {
    pier(g, x, 62, 91, '#394759', '#596272', '#c18b70');
    g.save();
    g.translate(x + 31, 0);
    bearer(g, 248, 96, true);
    g.restore();
    box(g, '#394759', x - 8, 250, 80, 260);
    for (let j = 0; j < 6; j++) box(g, '#61707b', x + j * 10, 253, 5, 220);
  }
  for (const x of [160, 437, 646]) {
    box(g, '#4c5365', x, 0, 1, 106);
    box(g, '#4c5365', x - 2, 95, 5, 13);
    box(g, '#4c5365', x, 107, 1, 16);
  }
}

export function scenery(boss) {
  return [
    plate(530, 360, (g) => distance(g, boss)),
    plate(660, 400, (g) => galleries(g, boss)),
    plate(910, 490, (g) => close(g, boss)),
  ];
}

export function spikes(g) {
  for (const x of [0, 8]) {
    for (let i = 0; i < 15; i++) {
      const d = Math.floor(i / 5);
      box(g, ink, x + 3 - d, i, 2 * d + 2, 1);
      box(g, fire, x + 3 - d, i, 2 * d + 1, 1);
      box(g, milk, x + 3 - d, i);
    }
  }
}
export function terrain(level, grid) {
  return plate(level.width, level.height, (g) => {
    for (let r = 0; r < grid.rows; r++)
      for (let c = 0; c < grid.cols; c++) {
        const kind = grid.kind(c, r),
          x = c * 16,
          y = r * 16;
        if (kind === 'spike') {
          g.save();
          g.translate(x, y);
          spikes(g);
          g.restore();
        } else if (kind === 'oneway') {
          box(g, ink, x, y, 16, 5);
          box(g, '#ffe299', x, y + 1, 15, 1);
          box(g, '#c47746', x, y + 2, 14, 1);
          box(g, ink, x + 1, y + 5, 4, 2);
          box(g, '#bc926a', x + 2, y + 4, 2, 2);
        } else if (kind === 'solid') {
          box(g, ink, x, y, 16, 16);
          box(g, '#2d3148', x + 1, y + 1, 14, 14);
          box(g, '#424258', x + 1, y + 1, 3, 14);
          for (let j = 0; j < 3; j++) box(g, ink, x + 6 + j * 3, y + 3, 2, 10);
          if (!grid.solid(c, r - 1)) {
            box(g, ink, x, y, 16, 7);
            box(g, '#ffe1aa', x, y, 16, 1);
            box(g, '#b77b59', x, y + 1, 15, 2);
            box(g, '#604452', x, y + 3, 14, 2);
          }
          if (!grid.solid(c, r + 1)) {
            box(g, ink, x, y + 8, 16, 8);
            box(g, '#674859', x, y + 10, 16, 1);
            box(g, '#ae785c', x + 1, y + 13, 4, 1);
          }
          for (const s of [-1, 1])
            if (!grid.solid(c + s, r)) {
              const u = x + (s > 0 ? 12 : 0);
              box(g, ink, u, y, 4, 16);
              box(g, '#97705c', u + 1, y + 1, 2, 13);
            }
        }
      }
  });
}
