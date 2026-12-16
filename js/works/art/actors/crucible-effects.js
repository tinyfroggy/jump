// Eclipse seals and fractured glass. All coordinates are native world pixels.
import { ENV_OPTS } from '../../../env/env.js';

const night = '#100d21', wine = '#7d1847', ruby = '#e72b54', rose = '#ff7865';
const brass = '#c97c43', gold = '#ffcf67', ivory = '#fff7d6';
const tau = Math.PI * 2;

function dot(g, x, y, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), 1, 1);
}

function line(g, x, y, dx, dy, color) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= n; i++) dot(g, x + dx * i / n, y + dy * i / n, color);
}

function star(g, x, y, r, color = gold) {
  line(g, x - r, y, 2 * r, 0, color);
  line(g, x, y - r * 1.5, 0, r * 3, color);
  if (r >= 4) {
    line(g, x - 2, y - 2, 4, 4, color);
    line(g, x + 2, y - 2, -4, 4, color);
  }
  line(g, x - 1, y, 2, 0, ivory);
  line(g, x, y - 1, 0, 2, ivory);
}

function seal(g, x, y, rx, ry, phase, color) {
  const n = Math.ceil(tau * Math.max(rx, ry));
  for (let i = 0; i < n; i++) {
    const a = tau * i / n + phase;
    const u = Math.cos(a) * rx, v = Math.sin(a) * ry;
    dot(g, x + u, y + v, color);
    if ((i * 8 / n) % 1 < 0.64) dot(g, x + u * 0.82, y + v * 0.82, brass);
  }
  for (let i = 0; i < 8; i++) {
    const a = phase + tau * i / 8;
    const u = Math.cos(a) * rx, v = Math.sin(a) * ry;
    line(g, x + u * 0.9, y + v * 0.9, u * 0.23, v * 0.23, gold);
    if (i % 2 === 0) dot(g, x + u, y + v, ivory);
  }
}

// Faceted lance with a split reflection, a dark heart and a gilded cutting edge.
function lance(g, x, y, dx, dy, width, color = rose) {
  // Fill whole scanlines so diagonal facets never develop pinholes.
  const vertical = Math.abs(dy) >= Math.abs(dx);
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const r = Math.round(width * Math.min(0.6 + t * 2, 1, (1 - t) * 2.2));
    for (let j = -r; j <= r; j++) {
      const c = j === -r ? color : j === r ? ruby : j === 0 ? gold
        : j < 0 ? night : j < r * t ? rose : wine;
      dot(g, x + dx * t + (vertical ? j : 0), y + dy * t + (vertical ? 0 : j), c);
    }
  }
}

export function drawEclipseBolt(g, o) {
  const d = Math.sign(o.vx), { x, y } = o;
  const edge = o.owner === 'enemy' ? rose : '#88fffa';
  for (const side of [-1, 1]) {
    for (let j = 0; j <= 11; j++) {
      const u = 6 - j * j / 9;
      line(g, x + d * u, y + side * j, -d * (11 - j), 0, night);
      dot(g, x + d * u, y + side * j, edge);
      dot(g, x + d * (u - 1), y + side * j, ivory);
      dot(g, x + d * (u + j - 11), y + side * j, edge);
    }
    line(g, x - d * 7, y + side * 3, -d * 11, side * 2, brass);
  }
  star(g, x, y, 4, edge);
}

export function eclipseHalo(g, x, y, t) {
  seal(g, x, y - 32, 21, 21, ENV_OPTS.reduceMotion ? 0 : t * 0.7, brass);
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.43;
    const u = Math.sin(a), v = -Math.cos(a);
    lance(g, x + u * 21, y - 32 + v * 21, u * 8, v * 8, 2, gold);
  }
}

// Sweep around the grip, tapering toward the previous blade angle.
export function bladeCut(g, x, y, dir, state, i, pose) {
  if (i < 1 || i > 3) return;
  const rising = state === 'upper' || state === 'returnCut';
  const angle = pose.swordAng * Math.PI / 180;
  const sweep = state === 'returnCut' ? [0, 0.32, 1.05, 1.14][i]
    : (rising ? 1 : -1) * [0, 0.84, 1.65, 1.14][i];
  const reach = pose.swordLen + 4;
  const hx = x + dir * pose.hand[0], hy = y + pose.hand[1];
  for (let j = 96; j >= 0; j--) {
    const t = j / 96, a = angle + sweep * t;
    const u = dir * Math.cos(a), v = Math.sin(a);
    const r = reach + 2 * Math.sin(t * Math.PI) - 7 * t * t;
    const width = Math.round((i === 2 ? 8 : 4) * (1 - t) ** 2);
    for (let k = 0; k <= width; k++) {
      const c = t > 0.7 ? ruby : k < 2 ? ivory : k < 4 ? gold : k === width ? wine : ruby;
      dot(g, hx + u * (r - k), hy + v * (r - k), c);
    }
    if (j > 8 && j < 62) dot(g, hx + u * (r + 3), hy + v * (r + 3), rose);
    if (j < 48 && j % 14 < 7) dot(g, hx + u * (r - width - 4), hy + v * (r - width - 4), gold);
  }
  if (i === 2) {
    const tx = hx + dir * Math.cos(angle) * reach, ty = hy + Math.sin(angle) * reach;
    const u = dir * Math.cos(angle), v = Math.sin(angle);
    line(g, tx - u * 24, ty - v * 24, u * 33, v * 33, ivory);
    star(g, tx, ty, 4);
  }
}

function floorSeal(g, x, y, radius, t) {
  seal(g, x, y - 2, radius, 4, 0, ruby);
  for (const d of [-1, 1]) {
    const edge = x + d * radius;
    line(g, edge, y - 2, 0, -8, gold);
    line(g, edge, y - 10, -d * 4, 4, rose);
    dot(g, edge, y - 10, ivory);
  }
  star(g, x, y - 4, 2 + 3 * t);
}

export function knightEffects(g, e, tuning, heights, heightAt) {
  const x = e.x + e.w / 2, y = e.y + e.h, d = e.dir;
  const s = e.state, t = ENV_OPTS.reduceMotion ? 0 : e.stateT;
  const charge = Math.min(1, e.stateT / (e.windT || 0.3));
  if (s === 'guard' || s === 'bash') {
    const bash = s === 'bash';
    const u = bash ? Math.min(1, t / e.bashT) : 0;
    const sx = x + d * (17 + 10 * u);
    seal(g, sx, y - 20, 8 + u * 5, 19 + u * 5, t * 3, bash ? ivory : gold);
    if (bash) {
      for (let i = -2; i <= 2; i++) {
        lance(g, sx, y - 20 + i * 5, d * (19 - Math.abs(i) * 5) * (1 - u), i * 4, 2, gold);
      }
    }
    star(g, sx, y - 20, bash ? 5 : 3);
  }
  if (s === 'cleaveWind' || s === 'upperWind' || s === 'waveSlashWind') {
    const upper = s === 'upperWind';
    const reach = upper ? 16 : s === 'cleaveWind' ? tuning.cleaveReach : 78;
    const endY = upper ? e.y - tuning.upperReachUp : y - 20;
    const endX = x + d * reach;
    for (let i = 0; i <= 24; i++) {
      const k = i / 24;
      const px = endX - d * (upper ? -14 * Math.sin(Math.PI * k) : k * (reach - 17));
      const py = endY + (upper ? k * 74 : s === 'cleaveWind' ? k * 17 : 0);
      if (i % 4 !== 3) dot(g, px, py, k < charge ? gold : ruby);
    }
    star(g, endX, endY, 2 + 3 * charge, rose);
  }
  if (s === 'leapWind') floorSeal(g, x, y, 19 - 9 * charge, charge);
  if (s === 'leap' || (s === 'plunge' && !e.impact)) {
    const floor = e.plungeFloorY ?? y;
    floorSeal(g, x, floor, tuning.plungeRadius, s === 'leap' ? 0 : 1);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const dive = s === 'plunge';
        lance(g, x + side * (10 + i * 4), y - 10 - i * 4,
          side * (dive ? 3 : 17 - i * 4), dive ? -46 + i * 8 : 15 - i * 3, 2);
      }
    }
  }
  if (s === 'slamWind') {
    for (const w of e.slamWarns || []) {
      line(g, w.x0, y - 1, w.x1 - w.x0, 0, wine);
      for (let j = 0; j < Math.abs(w.x1 - w.x0); j += 18) {
        line(g, w.x0 + j * w.dir, y - 1, w.dir * 4, -2 - 4 * charge, rose);
      }
    }
  }
  if ((s === 'plunge' || s === 'slam') && e.impact) {
    const u = Math.min(1, s === 'slam' ? t / tuning.slamDur : e.plungeLandT / tuning.plungeLandDur);
    const ox = s === 'slam' ? x + 22 * d : x;
    for (let j = -4; j <= 4; j++) {
      const h = (1 - u) * (j % 2 ? 34 : 23);
      lance(g, ox + j * 3, y - 1, j * 6, -h, 3, gold);
    }
  }
  for (const w of e.waves || []) {
    for (let i = 3; i >= 0; i--) {
      const h = tuning.waveH * (1 - i / 4);
      lance(g, w.x - w.dir * (i * 6 + 5), w.y - 1, w.dir * h * 0.52, -h, 5 - i);
    }
    star(g, w.x + w.dir * 5, w.y - 18, 3);
  }
  if (s === 'crownWind') {
    floorSeal(g, e.crownX, e.crownY, 20, charge);
    const cy = e.crownY - 52;
    seal(g, e.crownX, cy, 15 - charge * 9, 15 - charge * 9, t * 3, gold);
    star(g, e.crownX, cy, 3 + charge * 3, rose);
    for (let j = 0; j < 8; j++) dot(g, e.crownX, cy + 10 + j * 4, ruby);
  }
  if (s === 'crown') {
    for (let i = 0; i < heights.length; i++) {
      const h = heightAt(i, e.stateT);
      if (!h) continue;
      const px = e.crownX + (i - 2) * 8, py = e.crownY;
      lance(g, px, py - 1, 0, -h, 4, gold);
      if (h > 12) {
        star(g, px, py - h, i === 2 ? 4 : 2, rose);
        line(g, px - 3, py - 7, 3, -4, ivory);
        line(g, px + 3, py - 7, -3, -4, ivory);
      }
    }
  }
}
