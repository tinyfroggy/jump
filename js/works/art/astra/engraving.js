// All contours are scan-converted on the native grid, including the tapered strokes.
import { makeCanvas } from '../../../core/art.js';

export function pen(g) {
  function box(c, x, y, w, h) {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function oval(c, x, y, a, b = a) {
    g.fillStyle = c;
    let start = -b,
      last = -1;
    for (let j = -b; j <= b; j++) {
      const dx = Math.round(a * Math.sqrt(1 - (j / b) ** 2));
      if (dx !== last) {
        if (last >= 0) g.fillRect(Math.round(x) - last, Math.round(y + start), last * 2 + 1, j - start);
        last = dx;
        start = j;
      }
    }
    g.fillRect(Math.round(x) - last, Math.round(y + start), last * 2 + 1, b - start + 1);
  }
  function shape(c, ...p) {
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 1; i < p.length; i += 2) {
      lo = Math.min(lo, p[i]);
      hi = Math.max(hi, p[i]);
    }
    g.fillStyle = c;
    const cuts = [];
    for (let y = Math.ceil(lo); y < hi; y++) {
      cuts.length = 0;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const a = p[i + 1],
          b = p[j + 1];
        if (a <= y !== b <= y) cuts.push(Math.round(p[i] + ((p[j] - p[i]) * (y - a)) / (b - a)));
      }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i < cuts.length; i += 2) g.fillRect(cuts[i], y, cuts[i + 1] - cuts[i], 1);
    }
  }
  function line(c, d, ...p) {
    g.fillStyle = c;
    for (let i = 2; i < p.length; i += 2) {
      const x = p[i - 2],
        y = p[i - 1],
        a = p[i] - x,
        b = p[i + 1] - y,
        n = Math.ceil(Math.max(Math.abs(a), Math.abs(b)));
      if (a === 0 || b === 0) {
        g.fillRect(
          Math.round(Math.min(x, x + a)) - (d >> 1),
          Math.round(Math.min(y, y + b)) - (d >> 1),
          Math.round(Math.abs(a)) + d,
          Math.round(Math.abs(b)) + d,
        );
        continue;
      }
      for (let j = 0; j <= n; j++)
        g.fillRect(
          Math.round(x + (a * j) / (n || 1)) - (d >> 1),
          Math.round(y + (b * j) / (n || 1)) - (d >> 1),
          d,
          d,
        );
    }
  }
  // Triples of x, y, radius. Give each joint a round end and join tangentially.
  function tendon(r, ...p) {
    for (let k = 0; k < 4; k++) {
      const ox = [0, 0, -0.18, -0.34][k],
        oy = [0, 0, -0.18, -0.47][k],
        scale = [1, 0.85, 0.57, 0.16][k];
      let prev;
      for (let i = 0; i < p.length; i += 3) {
        const z = p[i + 2],
          x = p[i] + ox * z,
          y = p[i + 1] + oy * z,
          w = Math.round(z * scale);
        if (w < 1) continue;
        oval(r[k], x, y, w);
        if (prev) {
          const [a, b, v] = prev,
            dist = Math.hypot(y - b, x - a) || 1,
            u = (b - y) / dist,
            h = (x - a) / dist;
          shape(r[k], a + u * v, b + h * v, x + u * w, y + h * w, x - u * w, y - h * w, a - u * v, b - h * v);
        }
        prev = [x, y, w];
      }
    }
  }
  function wheel(r, x, y, s) {
    for (const [i, f] of [
      [0, 1],
      [3, 0.95],
      [2, 0.91],
      [1, 0.82],
      [0, 0.71],
      [2, 0.36],
      [0, 0.24],
      [3, 0.14],
    ])
      oval(r[i], x, y, Math.max(1, Math.round(s * f)));
    if (s > 15)
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        oval(r[0], x + Math.sin(a) * s * 0.82, y + Math.cos(a) * s * 0.82, 1);
      }
  }
  function post(r, x, y, w, h) {
    box(r[0], x, y, w, h);
    box(r[1], x + 2, y, w * 0.71, h);
    box(r[2], x + 3, y, w * 0.21, h);
    box(r[3], x + 3, y, 1, h);
    for (let j = y + 12; j < y + h - 6; j += 52) {
      box(r[0], x - 3, j, w + 6, 7);
      box(r[2], x - 2, j + 1, w + 4, 2);
      box(r[1], x - 2, j + 3, w + 3, 2);
      box(r[3], x, j + 1, 4, 1);
    }
  }
  return { g, box, oval, shape, line, tendon, wheel, post };
}

export const iron = ['#19192f', '#313049', '#54516a', '#918282'];
export const bone = ['#271c35', '#67394a', '#aa645c', '#e0a373'];
export const vein = ['#24162f', '#55213f', '#912f50', '#cf6366'];
export const wax = ['#211c34', '#593650', '#936072', '#d7a39a'];
export const salt = ['#171b34', '#333954', '#53637a', '#91a4aa'];
export const reed = ['#121c2c', '#233746', '#456067', '#84a298'];

// Paint recurring figures once. Nearest-neighbour scaling preserves the cut edges at a distance.
const figures = new Map();
function figure(p, key, x, y, s, d, draw) {
  if (!figures.has(key)) {
    const c = makeCanvas(96, 145),
      g = c.getContext('2d');
    g.translate(52, 85);
    draw(pen(g));
    figures.set(key, c);
  }
  const { g } = p;
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.scale(d, 1);
  g.imageSmoothingEnabled = false;
  g.drawImage(figures.get(key), -Math.round(52 * s), -Math.round(85 * s), Math.round(96 * s), Math.round(145 * s));
  g.restore();
}

// Abandoned work clothes. The load hangs from the nape, both knees folded.
export function sack(p, x, y, s = 1, r = iron, dir = 1) {
  figure(p, 'sack' + r, x, y, s, dir, ({ line, oval, shape, box }) => {
    line(r[0], 2, 0, -70, 0, 4);
    box(r[2], -3, -4, 6, 5);
    shape(r[0], -5, 0, 6, 1, 10, 16, 7, 28, 1, 34, -9, 27, -10, 14);
    shape(r[1], -4, 1, 4, 2, 7, 16, 4, 26, 0, 31, -7, 25, -8, 12);
    shape(r[2], -4, 2, 0, 3, -3, 12, 0, 18, -6, 16, -7, 9);
    oval(r[0], 7, 6, 6, 7);
    oval(r[2], 8, 5, 4, 5);
    box(r[1], 8, 7, 5, 3);
    line(r[0], 5, -4, 26, 8, 33, 7, 46, 10, 47);
    line(r[2], 2, -5, 25, 7, 33, 6, 41);
    line(r[0], 4, 3, 28, 14, 30, 12, 42, 15, 43);
    line(r[1], 2, 3, 27, 14, 30, 12, 39);
    line(r[0], 4, -3, 8, -2, 19, 6, 28);
    line(r[2], 2, -4, 8, -3, 19, 5, 27);
    line(r[3], 1, -9, 11, 7, 17, 0, 20, -9, 22);
  });
}

// A stoker pushing with both hands. The wrist is pinned to the work.
export function stoker(p, x, y, d = 1, s = 1, r = bone) {
  figure(p, 'stoker' + r, x, y, s, d, ({ line, oval, shape, tendon, wheel, box }) => {
    tendon(iron, -20, -34, 8, -5, -29, 6, -14, -4, 4, -6, -3, 3);
    tendon(r, -24, -39, 10, -20, -55, 12, -5, -66, 13, 4, -66, 8);
    tendon(vein, -31, -39, 4, -30, -55, 5, -17, -67, 5, -6, -71, 4);
    for (let i = 0; i < 5; i++) line(r[0], 1, -23 + i * 2, -48 - i * 4, -14 + i * 2, -45 - i * 4);
    oval(r[0], 11, -66, 10, 12);
    oval(r[2], 12, -68, 8, 9);
    shape(r[1], 7, -68, 21, -69, 19, -57, 11, -56);
    box(r[0], 15, -68, 6, 3);
    box(r[3], 16, -63, 3, 1);
    tendon(r, -5, -61, 7, 12, -50, 5, 32, -58, 4);
    wheel(iron, 32, -58, 5);
    tendon(r, -26, -36, 8, -29, -24, 6, -47, -6, 4, -41, -3, 3);
    line(iron[0], 3, -37, -39, -16, -32);
  });
}
