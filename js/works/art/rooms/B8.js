// Room B8, Shutter Works (The Vertebrae · The Bellows). See BIBLE.md §6 B8.
// The district's heat and air are distributed through banks of louvre shutters along the back wall.
// They open and close in waves that roll left to right, like eyelids; behind some there is an eye.
// Walking order (from B5 on the left; cell = 480 px):
//   0  THE PLENUM     a small high vent bank; the hatch to B7 above, the drop to C5 below
//   1  HEAT BANK      four panels of heat behind slats (the tracker's air: no eye here)
//   2  THE EYE        the landmark: a long bank over the pillars, a great eye behind its middle panels
//   3  JAMMED BANK    a bank chained shut; the rhythm stops (the runner's floor: no eye here)
//   4  THE OPERATOR   the lever as a tendon pull up to the ceiling and across to the B1 shutter;
//                     the operator's chalked schedule and a stool; a small eye watching the lever
// The waves: each panel's opening follows sin(t - x), quantised to 4 baked slat states.
import { room, pal, louvre, seg, chain, plaque, digits, vertebra } from '../districts/vertebrae.js';
import { box, line, poly, oval, ring, band, dither, hash, plate, time, ink, milk, TILE } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2, f3] = pal.far;
const copper = '#a2563f', web = '#16101d';
const WALL = ['#120b14', '#1a111b', '#231724', '#2e1f2e'];
const FLOOR = 256;
const WAVE = 5, SPAN = 900;            // seconds per wave; px of wall per wave length
const TENDON = ['#4a2c30', '#a8786a', '#d8b49a', '#f0d2b4'];

// --- far and mid ----------------------------------------------------------------------------------
function mid(g, P) {
  // big ducts running along behind the wall, with branch drops; dark, quiet
  const y = P.y(60);
  for (const [yy, r] of [[y, 14], [y + 40, 9]]) { box(g, '#1c1220', 0, yy - r, P.w, 2 * r); box(g, '#2a1a2a', 0, yy + r - 3, P.w, 2); box(g, '#140c18', 0, yy - r, P.w, 2); }
  for (let x = 30, i = 0; x < P.w; x += 120 + Math.floor(hash(i, 51) * 90), i++) { box(g, '#1c1220', x, y, 16, P.h - y); box(g, '#2a1a2a', x + 13, y, 2, P.h - y); for (let yy = y + 30; yy < P.h; yy += 40) box(g, '#140c18', x - 2, yy, 20, 3); }
}

// --- the wall -------------------------------------------------------------------------------------
function wallBase(g, P) {
  box(g, WALL[1], 0, 0, P.w, P.h);
  for (let x = 0, i = 0; x < P.w; i++) {
    const w = 48 + Math.floor(hash(i, 61) * 4) * 16;
    box(g, WALL[0], x, 0, 1, P.h); box(g, WALL[2], x + 1, 0, 1, P.h);
    const yb = 170 + Math.floor(hash(i, 62) * 3) * 16;
    box(g, WALL[0], x, yb, w, 2); box(g, WALL[2], x, yb + 2, w, 1);
    x += w;
  }
  // warm air at the foot of the wall: the heat this room distributes
  dither(g, '#2a1420', 0, FLOOR - 26, P.w, 8, 0); box(g, '#2a1420', 0, FLOOR - 18, P.w, 18); dither(g, '#3a1a26', 0, FLOOR - 9, P.w, 5, 1);
}

// A shutter bank: an iron frame, panels side by side, each a louvre over what is behind it.
// bg: 'heat' (the duct glowing), 'eye' (part of an eye; e = the eye's box in world px), 'dead'.
const BANKS = [
  { id: 'plenum', x: 56, y: 44, pw: 40, ph: 72, n: 2, bg: 'heat', heat: 0.4 },
  { id: 'heat', x: 548, y: 36, pw: 48, ph: 120, n: 4, bg: 'heat', heat: 0.8 },
  { id: 'eye', x: 992, y: 28, pw: 56, ph: 120, n: 6, bg: 'eye', heat: 1, e: { cx: 1160, cy: 90, rx: 116, ry: 44, gaze: [-10, 10] } },
  { id: 'jammed', x: 1572, y: 40, pw: 44, ph: 96, n: 3, bg: 'dead', heat: 0 },
  { id: 'lever', x: 2208, y: 36, pw: 40, ph: 104, n: 3, bg: 'eye', heat: 0.7, e: { cx: 2268, cy: 84, rx: 34, ry: 15, gaze: [-14, 6] } },
];
function bankFrame(g, B) {
  const w = B.pw * B.n;
  box(g, ink, B.x - 6, B.y - 8, w + 12, B.ph + 16); box(g, m0, B.x - 5, B.y - 7, w + 10, B.ph + 14); box(g, m1, B.x - 5, B.y - 7, w + 10, 2); box(g, copper, B.x - 5, B.y + B.ph + 5, w + 10, 1);
  for (let i = 0; i <= B.n; i++) { const x = B.x + i * B.pw; box(g, ink, x - 2, B.y - 4, 4, B.ph + 8); box(g, m1, x - 1, B.y - 4, 1, B.ph + 8); }
  for (let i = 0; i < B.n; i++) { const x = B.x + i * B.pw + B.pw / 2; box(g, ink, x - 1, B.y - 6, 3, 3); box(g, ink, x - 1, B.y + B.ph + 3, 3, 3); }
}
// What a panel shows behind its slats.
function behind(g, B, x, y, w, h) {
  if (B.bg === 'dead') { box(g, '#0e0810', x, y, w, h); return; }
  if (B.bg === 'eye') { box(g, '#1a0c14', x, y, w, h); box(g, '#2a121a', x, y + h - 20, w, 20); eye(g, B.e); return; }
  // the duct: dark at the top, heat rising from below
  const hb = Math.round(h * (0.35 + 0.4 * B.heat));
  box(g, '#1e1018', x, y, w, h); box(g, '#3a1a26', x, y + h - hb, w, hb);
  box(g, f1, x, y + h - Math.round(hb * 0.55), w, Math.round(hb * 0.55)); box(g, B.heat > 0.6 ? f2 : '#6a2a36', x, y + h - Math.round(hb * 0.25), w, Math.round(hb * 0.25));
}
// The eye: a lidded almond, wet rim, a warm iris and a dark pupil; it looks down toward the floor.
function eye(g, e) {
  const { cx, cy, rx, ry, gaze } = e;
  const top = u => Math.round(cy - ry * (1 - u * u) ** 0.8), bot = u => Math.round(cy + ry * 0.8 * (1 - u * u) ** 0.9);
  // the socket shadow and lids
  for (let x = -rx - 6; x <= rx + 6; x++) { const u = Math.max(-1, Math.min(1, x / (rx + 6))); box(g, '#2a121a', cx + x, top(u) - 6, 1, bot(u) - top(u) + 12); }
  for (let x = -rx; x <= rx; x++) {
    const u = x / rx, t = top(u), b = bot(u);
    box(g, '#8e7266', cx + x, t, 1, b - t);
    box(g, '#5e4644', cx + x, t, 1, Math.max(1, Math.round((b - t) * 0.35)));     // the upper lid's shadow on the ball
    box(g, '#4a2228', cx + x, t - 2, 1, 2); box(g, '#8a4a40', cx + x, b, 1, 2); box(g, '#4a2228', cx + x, b + 2, 1, 1);
  }
  const ix = cx + gaze[0], iy = cy + gaze[1] * ry / 40, ir = Math.round(ry * 0.78);
  // the iris, clipped to the almond
  for (let y = -ir; y <= ir; y++) for (let x = -ir; x <= ir; x++) {
    const d = Math.hypot(x, y), px = ix + x, py = Math.round(iy + y), u = (px - cx) / rx;
    if (d > ir || Math.abs(u) >= 1 || py < top(u) + 1 || py >= bot(u)) continue;
    box(g, d > ir - 2 ? '#2e1218' : d > ir * 0.55 ? (((x * 3 + y * 5) & 7) < 2 ? '#ac4145' : '#7a2e36') : '#4a1c2c', px, py, 1, 1);
  }
  const pr = Math.round(ir * 0.42);
  oval(g, ink, ix, Math.round(iy), pr, pr);
  box(g, '#f6d6b0', ix - pr + 1, Math.round(iy) - pr + 1, 2, 2);
}
const panelOpen = k => [0, 0.36, 0.7, 1][k];
function panel(g, B, i, k) {
  // drawn at the panel's own origin (0, 0); the eye is drawn in world coordinates, so translate
  const x = B.x + i * B.pw + 2, w = B.pw - 4;
  g.save(); g.translate(-x, -B.y);
  behind(g, B, x, B.y, w, B.ph);
  louvre(g, x, B.y, w, B.ph, panelOpen(k), { ramp: [ink, m0, m1, m2], step: 8 });
  g.restore();
}

// A damper regulator on the duct drop between the plenum and the heat bank: a hand wheel on a
// threaded spindle, the spindle polished bright where it has been wound up and down.
function damper(g, x, y) {
  box(g, ink, x - 11, 30, 23, y - 30 + 40); box(g, '#2a1a26', x - 10, 30, 21, y - 30 + 40); box(g, '#3a2430', x + 7, 30, 2, y - 30 + 40);
  box(g, ink, x - 14, y + 34, 29, 10); box(g, m1, x - 13, y + 35, 27, 8); box(g, m2, x - 13, y + 35, 27, 1);
  box(g, ink, x - 2, y - 40, 5, 76); box(g, m1, x - 1, y - 40, 3, 76); for (let v = y - 36; v < y + 30; v += 4) box(g, m0, x - 1, v, 3, 1);
  box(g, '#c9a27e', x - 1, y - 6, 1, 18);
  ring(g, ink, x, y - 40, 14, 3); ring(g, m2, x, y - 40, 13, 1); for (let i = 0; i < 4; i++) { const q = i * Math.PI / 2 + 0.4; seg(g, x, y - 40, Math.round(x + Math.cos(q) * 13), Math.round(y - 40 + Math.sin(q) * 13), 2, m1); }
  oval(g, ink, x, y - 40, 3, 3); box(g, '#e0a676', x - 12, y - 41, 3, 2);
  plaque(g, x + 16, y + 10, 'II');
}

// The jammed bank: a chain woven through the slats, a padlock, a painted bar.
function jammed(g, B) {
  const w = B.pw * B.n;
  for (let i = 0; i < B.n; i++) louvre(g, B.x + i * B.pw + 2, B.y, B.pw - 4, B.ph, 0, { ramp: [ink, m0, m1, m2], step: 8 });
  // one slat bent out, showing black behind
  poly(g, ink, [B.x + 50, B.y + 40, B.x + 82, B.y + 38, B.x + 84, B.y + 46, B.x + 52, B.y + 50]); poly(g, m2, [B.x + 52, B.y + 40, B.x + 82, B.y + 39, B.x + 82, B.y + 41, B.x + 52, B.y + 42]);
  for (let x = B.x - 4; x < B.x + w + 4; x += 6) { const y = B.y + 56 + Math.round(Math.sin((x - B.x) / w * Math.PI) * 10); box(g, ink, x, y, 5, 4); box(g, m2, x + 1, y + 1, 3, 1); }
  const lx = B.x + w / 2, ly = B.y + 70;
  box(g, ink, lx - 6, ly, 13, 12); box(g, m2, lx - 5, ly + 1, 11, 10); box(g, m3, lx - 5, ly + 1, 11, 1); box(g, ink, lx - 1, ly + 4, 3, 4);
  ring(g, ink, lx, ly - 1, 4, 2);
  // a painted diagonal bar and a stencilled number: out of service
  for (let i = 0; i < 4; i++) seg(g, B.x + 8 + i * 30, B.y + B.ph - 8, B.x + 22 + i * 30, B.y + 8, 2, '#5a2a2a');
  plaque(g, B.x + w + 10, B.y + 6, '0');
}

// The operator's post: the tendon from the lever to the B1 shutter, the schedule, the stool.
const LEVER = { x: 130 * TILE + 8, y: 10 * TILE + 2 };
function tendon(g, pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    seg(g, x0, y0, x1, y1, 7, ink); seg(g, x0, y0, x1, y1, 5, TENDON[1]); seg(g, x0, y0, x1, y1, 2, TENDON[2]);
    // fibres: short darker dashes along the run
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 7));
    for (let j = 1; j < n; j++) { const u = j / n; box(g, TENDON[0], Math.round(x0 + (x1 - x0) * u) - (y1 === y0 ? 0 : 1), Math.round(y0 + (y1 - y0) * u) - (y1 === y0 ? 1 : 0), y1 === y0 ? 3 : 1, y1 === y0 ? 1 : 3); }
  }
}
function sheave(g, x, y) { oval(g, ink, x, y, 9, 9); oval(g, m1, x, y, 8, 8); oval(g, m0, x, y, 5, 5); oval(g, ink, x, y, 2, 2); box(g, ink, x - 1, y - 14, 3, 6); }
function operator(g) {
  const lx = LEVER.x, top = 30, sx = 2372;
  // the run: lever -> ceiling sheave -> along the ceiling -> down to the shutter housing
  tendon(g, [[lx, LEVER.y - 6], [lx, top + 8]]); tendon(g, [[lx + 8, top], [sx - 8, top]]); tendon(g, [[sx, top + 8], [sx, 150]]);
  sheave(g, lx, top); sheave(g, sx, top);
  for (const x of [lx, sx]) { box(g, ink, x - 5, top + 40, 11, 6); box(g, m2, x - 4, top + 41, 9, 2); }
  // the shutter housing over the B1 door: a heavy iron box, the tendon clamped into its top
  box(g, ink, 2336, 150, 52, 42); box(g, m0, 2337, 151, 50, 40); box(g, m1, 2337, 151, 50, 2); box(g, copper, 2337, 190, 50, 1);
  for (let y = 158; y < 190; y += 8) box(g, '#1e1420', 2340, y, 44, 2);
  box(g, ink, sx - 6, 144, 13, 10); box(g, m2, sx - 5, 145, 11, 8);
  plaque(g, 2346, 128, 'B1');
  // the chalked schedule: a ruled grid, shifts down the side, ticks and a few crossed out
  const cx = 2128, cy = 92, chalk = '#a8988a', dim = '#6e6460';
  box(g, chalk, cx, cy, 64, 1); for (let r = 0; r < 6; r++) box(g, dim, cx, cy + 10 + r * 9, 64, 1);
  box(g, chalk, cx + 14, cy, 1, 64);
  for (let r = 0; r < 6; r++) { digits(g, cx + 2, cy + 3 + r * 9, String(r + 1), chalk); for (let c = 0; c < 6; c++) if (hash(r, c, 7) < 0.75) box(g, chalk, cx + 18 + c * 8, cy + 4 + r * 9, 1, 4); }
  seg(g, cx + 17, cy + 40, cx + 60, cy + 44, 1, chalk); seg(g, cx + 17, cy + 49, cx + 52, cy + 51, 1, chalk);
  // a stick figure? no: a single word-shape, a tally of five, and the operator's mark (a ring)
  ring(g, chalk, cx + 54, cy - 10, 5, 1); box(g, chalk, cx + 40, cy - 12, 8, 1);
}
// The stool on the block by the lever (terrain pass, so it stands on the step's top).
function stool(g) {
  const x = 125 * TILE + 4, y = 13 * TILE;
  box(g, ink, x - 1, y - 12, 16, 3); box(g, '#5e3833', x, y - 11, 14, 1); box(g, '#3d2429', x, y - 10, 14, 1);
  for (const lx of [x + 1, x + 11]) { box(g, ink, lx - 1, y - 9, 3, 9); box(g, '#3d2429', lx, y - 9, 1, 9); }
  box(g, ink, x + 1, y - 5, 12, 1);
  // a cup left on it
  box(g, ink, x + 4, y - 17, 6, 6); box(g, '#8a7a6a', x + 5, y - 16, 4, 4); box(g, '#c9b39a', x + 5, y - 16, 4, 1);
}

// The header duct under the ceiling: the hot air from B7 runs along it and drops into every bank.
function header(g) {
  const y = 18, h = 12;
  box(g, ink, 0, y - 1, 2400, h + 2); box(g, '#2a1a26', 0, y, 2400, h); box(g, '#3a2430', 0, y + h - 3, 2400, 2); box(g, '#1e1420', 0, y, 2400, 2);
  for (let x = 40, i = 0; x < 2400; x += 96 + Math.floor(hash(i, 64) * 3) * 16, i++) { box(g, ink, x, y - 1, 4, h + 2); box(g, '#4a2e36', x + 1, y, 2, h); }
  // the duct opens up into the B7 hatch: an open flange, the hot air comes down through here
  box(g, WALL[1], 364, y - 1, 72, h + 2); box(g, ink, 360, y - 1, 4, h + 6); box(g, ink, 436, y - 1, 4, h + 6); box(g, m1, 361, y + h + 1, 3, 3); box(g, m1, 437, y + h + 1, 3, 3);
  for (const B of BANKS) {
    const w = B.pw * B.n, dx = B.x + Math.round(w / 2) - 10;
    if (B.y - 8 > y + h) { box(g, ink, dx - 1, y + h, 22, B.y - 8 - y - h); box(g, '#2a1a26', dx, y + h, 20, B.y - 8 - y - h); box(g, '#3a2430', dx + 16, y + h, 2, B.y - 8 - y - h); }
  }
}
// Openings in the back wall between banks: the ducts behind (mid) and the district beyond (far).
function opening(g, x, y, w, h) {
  box(g, ink, x - 2, y - 2, w + 4, h + 4);
  g.save(); g.globalCompositeOperation = 'destination-out'; box(g, '#000', x, y, w, h); g.restore();
  box(g, ink, x - 2, y + h, w + 4, 4); box(g, m1, x - 1, y + h, w + 2, 1);
  for (let bx = x + 22; bx < x + w - 6; bx += 24) box(g, ink, bx, y, 2, h);
  box(g, ink, x, y + Math.floor(h / 2), w, 2);
}
function wall(g, P) {
  wallBase(g, P);
  opening(g, 1386, 46, 100, 78);
  opening(g, 1834, 46, 136, 94);
  header(g);
  for (const B of BANKS) bankFrame(g, B);
  jammed(g, BANKS[3]);
  damper(g, 492, 112);
  operator(g);
  // the plenum: where the hot air drops in from B7 above; a cast mark and the district number
  plaque(g, 116, 140, 'B8');
  vertebra(g, 168, 100, 0.8, [ink, '#2e1f2b', '#4a3439', '#6e5048', '#9a7258']);
  // vent grilles at the floor under each working bank: where the air goes out to the district
  for (const B of BANKS) if (B.bg !== 'dead') { const w = B.pw * B.n; for (let x = B.x; x < B.x + w; x += 6) { box(g, ink, x, FLOOR - 14, 4, 8); box(g, '#4a1e26', x + 1, FLOOR - 13, 2, 6); } }
}
function terrain(g) { stool(g); }

// --- bake and live --------------------------------------------------------------------------------
function bake(f, S) {
  S.panels = [];
  for (const B of BANKS) {
    if (B.bg === 'dead') continue;
    for (let i = 0; i < B.n; i++) S.panels.push({ x: B.x + i * B.pw + 2, y: B.y, w: B.pw - 4, h: B.ph, frames: [0, 1, 2, 3].map(k => plate(B.pw - 4, B.ph, g => panel(g, B, i, k))) });
  }
}
function backLive(g, f, S) {
  const cam = f.cam, t = time(f);
  for (const p of S.panels) {
    if (p.x + p.w < cam.x || p.x > cam.x + 480 || p.y + p.h < cam.y || p.y > cam.y + 272) continue;
    const o = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (t / WAVE - (p.x + p.w / 2) / SPAN));
    g.drawImage(p.frames[Math.min(3, Math.floor(o * 4))], p.x - Math.round(cam.x), p.y - Math.round(cam.y));
  }
}

export default room({ mid, wall, terrain, bake, k: { far: [0.2, 0.1], mid: [0.5, 0.4] }, live: { back: backLive } });
