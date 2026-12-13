// Tileable Works halls. Both planes wrap vertically as well as horizontally in lift shafts.
import { Pix, I, R, h01 } from './paint.js';

const W = 576, H = 320;

function hall(p, zone) {
  p.vgrad(0, 0, W, H, [R[2], R[3], R[5], R[4], R[2]]);
  for (let x = 0; x < W; x += 48) {
    const y = 80 + Math.floor(h01(x, 2) * 130);
    p.rect(x, 0, 5, H, R[3]);
    p.rect(x + 9, 0, 1, H, R[3]);
    p.rect(x + 15, y - 40, 7, 40, R[3]);
    p.rect(x + 12, y - 39, 13, 3, R[3]);
    p.rect(x + 7, y, 34, H - y, R[2]);
    p.rect(x + 8, y + 2, 6, H - y, R[3]);
    for (let dy = y + 8; dy < H - 10; dy += 17) {
      p.rect(x + 6, dy, 36, 2, R[1]);
      if (h01(x, dy) < 0.24) p.rect(x + 26, dy - 5, 3, 2, I.E);
    }
    if (zone === 'registry') {
      for (let i = 0; i < 6; i++) p.rect(x + 12, i * 12, 31, 9, R[2]);
    } else if (zone === 'vertebrae') {
      p.rect(x + 33, 0, 2, H, R[2]);
      p.rect(x + 30, y - 68, 8, 41, R[2]);
    } else {
      p.poly([[x, 0], [x + 38, 0], [x + 24, y / 3], [x + 12, y / 3]], R[2]);
    }
  }
  for (const y of [72, 235]) {
    p.rect(0, y, W, 5, R[2]);
    for (let x = 0; x < W; x += 24) p.line(x, y + 5, x + 12, y + 17, R[2], 2);
  }
  // Let the silhouettes dissolve into the same soot at either end of the repeat.
  for (let y = 0; y < 24; y++) {
    const level = Math.ceil((24 - y) * 2 / 3);
    p.dither(0, y, W, 1, R[2], level);
    p.dither(0, H - y - 1, W, 1, R[2], level);
  }
}

function intake(p) {
  for (const [x, y] of [[74, 60], [263, 23], [440, 84]]) {
    p.rect(x - 49, 0, 98, y, R[1]);
    p.poly([[x - 49, y], [x + 49, y], [x + 14, y + 48], [x - 14, y + 48]], R[1]);
    for (let i = -4; i <= 4; i++) {
      p.rect(x + i * 11, 0, 3, y, R[2]);
      p.line(x + i * 11, y, x + i * 3, y + 47, R[2], 3);
    }
    p.rect(x - 52, y - 6, 104, 9, R[0]);
    p.rect(x - 52, y - 6, 104, 2, I.A);
    p.rect(x - 15, y + 44, 30, 12, R[0]);
    p.rect(x - 10, y + 55, 20, 2, I.E);
    p.rect(x - 5, y + 55, 10, 1, I.F);
    for (const side of [-1, 1]) {
      p.rect(x + side * 38, y, 2, 117, R[1]);
      p.line(x + side * 38, y + 117, x + side * 29, y + 136, R[1], 4);
    }
    p.rect(x - 31, y + 133, 62, 6, R[1]);
    p.rect(x - 25, y + 133, 50, 1, I.A);
  }
  p.rect(0, 0, W, 6, R[0]);
  for (const y of [203, 285]) {
    p.rect(0, y, W, 13, R[1]);
    p.rect(0, y + 2, W, 2, I.A);
    for (let x = 0; x < W; x += 16) {
      p.disc(x + 7, y + 7, 5, R[0]);
      p.ring(x + 7, y + 7, 4, R[3]);
      p.set(x + 7, y + 7, I.B);
      if (x % 96 === 0) p.line(x, y + 14, x + 35, y + 49, R[1], 4);
    }
  }
}

function vertebrae(p) {
  for (const x of [83, 306, 492]) {
    p.rect(x - 14, 0, 28, H, R[0]);
    p.rect(x - 9, 0, 4, H, R[3]);
    for (let y = -40 + x % 40; y < H; y += 40) {
      for (const s of [-1, 1]) {
        const rib = [[0, 6], [24, 1], [41, 5], [63, 22], [69, 38], [56, 25], [36, 16], [16, 23], [0, 20]];
        p.poly(rib.map(([u, v]) => [x + s * u, y + v]), R[2]);
        p.line(x + s * 24, y + 2, x + s * 41, y + 6, R[4], 2);
        p.line(x + s * 41, y + 6, x + s * 62, y + 22, R[3], 2);
      }
      p.rect(x - 16, y + 9, 32, 16, R[1]);
      p.rect(x - 13, y + 10, 26, 2, I.C);
      p.rect(x - 3, y + 14, 6, 4, (y + 80) % 80 < 40 ? I.E : R[0]);
    }
  }
  for (const [x, y] of [[185, 32], [211, 158], [405, 91], [565, 202]]) {
    for (let i = 0; i < H; i += 10) {
      p.rect(x - 2, i, 5, 7, R[0]);
      p.rect(x, i + 1, 1, 5, R[3]);
      p.rect(x - 1, i + 5, 3, 5, R[1]);
    }
    p.rect(x - 9, y, 19, 76, R[0]);
    for (let i = 0; i < 6; i++) {
      p.rect(x - 11, y + 3 + i * 12, 23, 10, R[2]);
      p.rect(x - 10, y + 3 + i * 12, 3, 9, I.C);
    }
    p.rect(x - 4, y + 72, 9, 2, I.E);
  }
}

function registry(p) {
  for (const [x, n] of [[8, 3], [151, 2], [248, 4], [448, 3]]) {
    p.rect(x - 4, 0, n * 26 + 8, H, R[0]);
    for (let y = 0; y < H; y += 16) for (let i = 0; i < n; i++) {
      const u = x + 26 * i, noise = h01(u, y);
      if (noise < 0.08) continue;
      p.rect(u, y, 24, 14, noise < 0.5 ? R[1] : R[2]);
      p.rect(u, y, 24, 1, R[3]);
      p.rect(u + 8, y + 4, 8, 4, noise > 0.96 ? I.E : I.A);
      p.rect(u + 9, y + 5, 6, 1, noise > 0.96 ? I.F : I.B);
      p.rect(u + 7, y + 9, 10, 2, R[0]);
    }
  }
  for (const [x, y] of [[111, 41], [388, 147], [227, 265]]) {
    p.rect(0, y, W, 8, R[0]);
    p.rect(0, y + 1, W, 1, I.A);
    for (let i = 0; i < W; i += 8) p.rect(i, y + 4, 2, 3, R[3]);
    p.rect(x - 22, y - 3, 44, 15, R[1]);
    p.rect(x - 16, y + 12, 32, 6, R[0]);
    p.rect(x - 11, y + 17, 22, 2, I.E);
    p.rect(x - 6, y + 17, 12, 1, I.F);
    for (let i = 0; i < 36; i++) p.dither(x - 11 - (i >> 2), y + 19 + i, 22 + 2 * (i >> 2), 1, I.E, 5 - (i >> 3));
  }
}

// Large quiet plates keep the per-tile decoration from competing with the drawer pulls and rollers.
export function worksPlates(zone, pal, makeCanvas) {
  return Array.from({ length: 8 }, (_, i) => {
    const p = new Pix(16, 16);
    p.rect(0, 0, 16, 16, R[2]);
    p.rect(1, 1, 15, 15, R[3]);
    p.rect(1, 1, 15, 1, R[4]);
    if (i % 3 === 0) {
      p.rect(2, 2, 2, 2, R[1]);
      p.set(2, 2, R[5]);
      p.rect(12, 12, 2, 2, R[1]);
      p.set(12, 12, R[5]);
    }
    if (i === 1 || i === 6) {
      for (let j = 0; j < 3; j++) {
        if (zone === 'registry') p.rect(4, 5 + j * 3, 8, 1, R[2]);
        else p.line(4 + j * 4, 9, 6 + j * 4, 5, R[2], 2);
      }
    }
    for (let j = 0; j < 5; j++) {
      const x = 2 + Math.floor(h01(i, j) * 12);
      p.rect(x, 2, 1, Math.floor(h01(j, i) * 7), R[2]);
    }
    return p.toCanvas([null, pal.k, ...pal.ramp], makeCanvas);
  });
}

const machinery = { intake, vertebrae, registry };

export function worksLayer(zone, plane, pal, makeCanvas) {
  const p = new Pix(W, H);
  if (plane === 'far') hall(p, zone);
  else machinery[zone](p);
  return p.toCanvas([null, pal.k, ...pal.ramp, pal.a, pal.b, pal.c, pal.d, pal.e, pal.f], makeCanvas);
}
