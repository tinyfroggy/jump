// Room B5, Chute Sluice (The Vertebrae · The Bellows). See BIBLE.md §6 B5.
// The map puts the Intake (A2) BELOW this room and B4 above it, so the BIBLE's bands are read the
// way the map runs: the bottom cells carry the Intake's cold grey and the top cells glow. The sluice
// is a lock staircase: rendered material is lifted from lock to lock up the chute toward the
// furnaces, and what spills over runs back down behind the thick glass as a cascade that cools as it
// falls (molten at the top, congealed grey at the bottom).
// Landmark: the sluice gates, numbered 1 (bottom) to 7 (top), across the glass. Gates 2, 4 and 6 are
// shut, with material pooled above them; the others are raised into their housings.
// Human traces: handholds worn bright up the left wall; a glove caught under shut gate 4.
// The lever (bottom) has the sluice-keeper's board beside it: a gauge and the chalked gate chart.
import { room, pal, seg, chain, digits, plaque, vertebra } from '../districts/vertebrae.js';
import { intake } from '../palette.js';
import { box, line, poly, oval, ring, band, dither, hash, plate, time, still, ink, milk, TILE } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const copper = '#a2563f', web = '#16101d';
const CELL = 272, H = 1904;
const WIN = { x0: 296, x1: 424, y0: 30, y1: 1876 };      // the glass
const GATES = Array.from({ length: 7 }, (_, gy) => ({ n: 7 - gy, y: gy * CELL + 236, shut: (7 - gy) % 2 === 0 }));
const mixc = (a, b, u) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)); const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * u).toString(16).padStart(2, '0')).join(''); };
// Temperature by height: u = 0 at the top (hot), 1 at the bottom (cold).
const HOT = ['#170e15', '#24161e', '#36222a', '#523434', '#7e4e40'];
const COLD = ['#121318', '#1a1c24', '#262a34', '#3a4050', '#5a6474'];
const tone = y => { const u = Math.max(0, Math.min(1, y / H)); return HOT.map((c, i) => mixc(c, COLD[i], u)); };
const melt = y => { const u = Math.max(0, Math.min(1, y / H)); return [mixc('#ed9d64', '#8a8e94', u), mixc('#ba6150', '#5a6070', u), mixc('#6a2a36', '#343a48', u)]; };

// --- far: the hall behind the glass; the cascade, static ---------------------------------------
function far(g, P) {
  for (let y = 0; y < P.h; y += 4) box(g, mixc('#2a1622', intake.sky[1], y / P.h), 0, y, P.w, 4);
  const cx = P.x(360), w = 70;
  for (let y = 0; y < P.h; y++) {
    const wy = (y - P.margin) / P.ky, [lit, body, deep] = melt(wy);
    box(g, deep, cx - w / 2 - 4, y, w + 8, 1); box(g, body, cx - w / 2, y, w, 1);
    for (let k = 0; k < 5; k++) { const x = cx - w / 2 + 6 + k * 14 + ((y >> 3) % 2); if (((y + k * 13) % 23) < 9) box(g, lit, x, y, 2, 1); }
  }
}

// --- the wall ------------------------------------------------------------------------------------
function wallBase(g, P) {
  for (let y = 0; y < P.h; y += 8) { const T = tone(y); box(g, T[1], 0, y, P.w, 8); }
  // coursed masonry: heavy blocks, joints hashed so no two courses align
  for (let y = 0, r = 0; y < P.h; y += 32, r++) {
    const T = tone(y);
    box(g, T[0], 0, y, P.w, 1); box(g, T[2], 0, y + 1, P.w, 1);
    for (let x = Math.floor(hash(r, 7) * 60), i = 0; x < P.w; x += 56 + Math.floor(hash(r, i, 8) * 40), i++) { box(g, T[0], x, y, 1, 32); box(g, T[2], x + 1, y + 1, 1, 31); }
  }
}
function glass(g) {
  const { x0, x1, y0, y1 } = WIN;
  g.globalCompositeOperation = 'destination-out'; box(g, '#000', x0, y0, x1 - x0, y1 - y0); g.globalCompositeOperation = 'source-over';
  // the frame: heavy iron jambs, riveted
  for (const x of [x0 - 10, x1]) {
    box(g, ink, x, y0 - 8, 10, y1 - y0 + 16); box(g, m0, x + 1, y0 - 8, 8, y1 - y0 + 16); box(g, m1, x + (x < x0 ? 7 : 1), y0 - 8, 1, y1 - y0 + 16);
    for (let y = y0; y < y1; y += 20) box(g, ink, x + 4, y, 2, 2);
  }
  // the glass: thick, a few long reflections down it (sparse pixels, never a wash)
  for (let i = 0; i < 40; i++) {
    const x = x0 + 8 + Math.floor(hash(i, 9) * (x1 - x0 - 30)), y = y0 + Math.floor(hash(i, 10) * (y1 - y0 - 80)), l = 20 + Math.floor(hash(i, 11) * 40);
    for (let j = 0; j < l; j += 2) box(g, '#8a8090', x + Math.floor(j / 6), y + j, 1, 1);
  }
}
// A gate across the glass: shut (a plate, with the pool above it), or raised into its housing.
function gate(g, G) {
  const { x0, x1 } = WIN, y = G.y, T = tone(y), [lit, body, deep] = melt(y);
  // the housing above, and the rack up to the winch
  const hy = y - 64;
  // (kept dark and without a lit top: across the play space it must never read as a ledge)
  box(g, ink, x0 - 12, hy, x1 - x0 + 24, 22); box(g, T[1], x0 - 11, hy + 1, x1 - x0 + 22, 20); box(g, T[2], x0 - 11, hy + 17, x1 - x0 + 22, 3);
  for (let x = x0 - 6; x < x1 + 8; x += 18) box(g, ink, x, hy + 8, 3, 3);
  plaque(g, x1 + 18, hy + 2, String(G.n));
  if (G.shut) {
    // the pool: material held behind the gate, its surface lit
    box(g, deep, x0, y - 30, x1 - x0, 30); dither(g, body, x0, y - 22, x1 - x0, 22, 0); box(g, body, x0, y - 30, x1 - x0, 2);
    for (let x = x0 + 4; x < x1; x += 11) box(g, lit, x, y - 22 + ((x * 3) % 7), 4, 1);
    // the plate
    box(g, ink, x0 - 4, y - 2, x1 - x0 + 8, 14); box(g, T[2], x0 - 3, y, x1 - x0 + 6, 11); box(g, T[3], x0 - 3, y + 9, x1 - x0 + 6, 1);
    for (let x = x0; x < x1; x += 16) { box(g, ink, x, y + 3, 2, 2); }
    // the rack, run down
    box(g, ink, x0 + 58, hy + 22, 5, y - hy - 22); box(g, m2, x0 + 59, hy + 22, 3, y - hy - 22); for (let yy = hy + 24; yy < y; yy += 4) box(g, ink, x0 + 63, yy, 2, 2);
  } else {
    // raised: the plate hangs in the housing, its lip just below, dripping
    box(g, ink, x0 - 4, hy + 22, x1 - x0 + 8, 12); box(g, T[2], x0 - 3, hy + 22, x1 - x0 + 6, 10); box(g, T[3], x0 - 3, hy + 31, x1 - x0 + 6, 1);
    for (let x = x0 + 9; x < x1; x += 23) { box(g, body, x, hy + 34, 2, 4); box(g, lit, x, hy + 34, 2, 1); }
  }
  // the winch on the right jamb
  const wx = x1 + 26, wy = hy - 14;
  ring(g, ink, wx, wy, 10, 3); ring(g, m2, wx, wy, 9, 1); oval(g, ink, wx, wy, 3, 3); box(g, ink, wx - 1, wy + 9, 3, 18); box(g, m1, wx, wy + 9, 1, 18);
}
function glove(g, G) {
  // a leather work glove pinched under the shut plate, fingers hanging down over the glass
  const x = WIN.x0 + 84, y = G.y + 11;
  box(g, ink, x - 1, y - 1, 16, 8); box(g, '#5e3833', x, y, 14, 6); box(g, '#8a5a46', x, y, 14, 1);
  for (let i = 0; i < 4; i++) { const fx = x + 1 + i * 3, l = 7 + (i === 1 ? 2 : i === 3 ? -2 : 0); box(g, ink, fx - 1, y + 6, 4, l + 1); box(g, '#5e3833', fx, y + 6, 2, l); }
  box(g, ink, x + 13, y + 3, 5, 4); box(g, '#5e3833', x + 14, y + 4, 3, 2);   // the thumb
}
// Handholds: iron grab handles bolted up the left wall; the most used are polished bright.
function handholds(g, y0, y1, seed) {
  for (let y = y0, i = 0; y < y1; y += 34 + Math.floor(hash(i, seed) * 10), i++) {
    const x = 22 + Math.floor(hash(i, seed, 2) * 6), worn = hash(i, seed, 3) < 0.6;
    box(g, ink, x - 1, y - 1, 14, 9); box(g, tone(y)[3], x, y, 12, 7); box(g, ink, x + 3, y + 3, 6, 4);
    box(g, ink, x - 2, y + 5, 3, 3); box(g, ink, x + 11, y + 5, 3, 3);
    box(g, worn ? '#e0b88c' : tone(y)[4], x + 1, y, 10, 2); if (worn) box(g, '#f2d2a8', x + 3, y, 5, 1);
  }
}
// The sluice-keeper's board by the lever: a pressure gauge and the gate chart in chalk.
function keeper(g) {
  const x = 40, y = 1690, chalk = '#a8a6a4';
  box(g, ink, x - 1, y - 1, 70, 64); box(g, '#22252e', x, y, 68, 62); box(g, '#343a48', x, y, 68, 1);
  oval(g, ink, x + 18, y + 18, 13, 13); oval(g, '#c9c4aa', x + 18, y + 18, 11, 11); oval(g, '#a2abab', x + 18, y + 20, 10, 8);
  for (let i = 0; i < 7; i++) { const q = Math.PI * (0.8 + i * 0.233); box(g, ink, Math.round(x + 18 + Math.cos(q) * 9), Math.round(y + 18 + Math.sin(q) * 9), 1, 1); }
  seg(g, x + 18, y + 18, x + 25, y + 12, 1, '#a2302a'); box(g, ink, x + 17, y + 17, 3, 3);
  // the chart: seven gates, a box for each, the shut ones filled
  for (let i = 0; i < 7; i++) { const yy = y + 4 + i * 8; digits(g, x + 38, yy, String(7 - i), chalk); box(g, chalk, x + 46, yy, 12, 1); box(g, chalk, x + 46, yy + 5, 12, 1); box(g, chalk, x + 46, yy, 1, 6); box(g, chalk, x + 57, yy, 1, 6); if ((7 - i) % 2 === 0) box(g, '#7e7c7a', x + 48, yy + 2, 8, 2); }
  seg(g, x + 6, y + 40, x + 30, y + 54, 1, chalk); seg(g, x + 6, y + 54, x + 30, y + 40, 1, chalk);   // a crossed tally
}

function wall(g, P) {
  wallBase(g, P);
  glass(g);
  for (const G of GATES) gate(g, G);
  glove(g, GATES.find(G => G.n === 4));
  for (const [x, w] of [[150, 12], [176, 8]]) for (let y = 0; y < H; y += 8) {
    const T = tone(y); box(g, ink, x - 1, y, w + 2, 8); box(g, T[2], x, y, w, 8); box(g, T[3], x + 1, y, 1, 8);
    if (y % 136 === 0) { box(g, ink, x - 3, y, w + 6, 5); box(g, T[3], x - 2, y + 1, w + 4, 1); }
  }
  handholds(g, 300, 760, 3); handholds(g, 1100, 1560, 5);
  keeper(g);
  plaque(g, 360, 214, 'B5');
  // the doors: the hot breath from B8 on the right, a cast vertebra over it
  vertebra(g, 448, 170, 0.8, [ink, '#2e1f2b', '#4a3439', '#6e5048', '#9a7258']);
}

// --- live: the cascade's falling streaks, clipped to the glass between the gates ---------------
function backLive(g, f) {
  if (still(f)) return;
  const cam = f.cam, t = time(f), { x0, x1, y0, y1 } = WIN;
  const top = Math.max(y0, Math.floor(cam.y)), bot = Math.min(y1, Math.ceil(cam.y) + 272);
  if (bot <= top) return;
  g.save(); g.beginPath();
  // segments between the gate housings (a gate spans housing top .. plate bottom)
  let s = y0;
  for (const G of [...GATES].reverse().sort((a, b) => a.y - b.y)) { const a = G.y - 64, b = G.shut ? G.y + 12 : G.y - 30; if (a > s) g.rect(x0 - Math.round(cam.x), s - Math.round(cam.y), x1 - x0, a - s); s = b; }
  if (y1 > s) g.rect(x0 - Math.round(cam.x), s - Math.round(cam.y), x1 - x0, y1 - s);
  g.clip();
  for (let i = 0; i < 46; i++) {
    const sp = 60 + hash(i, 21) * 70, len = 6 + Math.floor(hash(i, 22) * 10), x = x0 + 4 + Math.floor(hash(i, 23) * (x1 - x0 - 8));
    const wy = top + ((Math.floor(hash(i, 24) * 2000 + t * sp)) % (bot - top + 40)) - 20;
    const c = melt(wy)[hash(i, 25) < 0.3 ? 0 : 1];
    box(g, c, x - Math.round(cam.x), wy - Math.round(cam.y), hash(i, 26) < 0.3 ? 2 : 1, len);
  }
  g.restore();
}

export default room({ far, wall, k: { far: [0.2, 0.1], mid: [0.5, 0.4] }, live: { back: backLive } });
