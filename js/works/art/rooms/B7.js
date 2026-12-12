// Room B7, Gear Teeth (The Vertebrae · The Bellows). See BIBLE.md §6 B7.
// The main transmission that drives the bellows. The floor is a belt of dark gum carrying the
// teeth (the spike runs); at both ends of the room the rim of a colossal wheel rises out of the
// floor, where the belt goes round it. A line shaft runs under the ceiling and every cell taps it
// for a different section of the drive. Walking order (from B4 on the left, cell = 480 px):
//   0  THE LEFT WHEEL   the rim rising out of the floor, the drop to B8 in front of it
//   1  SPLIT PULLEY     a great pulley cast in two halves, bolted at the split; it turns a notch
//                      with every clunk of the mesh
//   2  BELT CROSSING    two pulleys and a crossed belt; an old boot wedged at the crossing.
//                      A calm dark recess behind the carrier.
//   3  BROKEN TOOTH     the one gear that does not move: a tooth missing, the broken tooth hung on
//                      the wall under a chalk mark, the drive belt slack. Calm behind the carrier.
//   4  THE RIGHT WHEEL  the rim rising again behind the module ledge; a charm tied to an anchor.
// The meter: every 1.5 s the mesh clunks (wheels and the split pulley step a notch); small gears
// tick at four times that rate. All motion is stepped between pre-baked frames.
import { room, pal, gear, seg, chain, digits, plaque, vertebra, LEATHER } from '../districts/vertebrae.js';
import { box, line, poly, oval, ring, band, dither, hash, plate, spikeTeeth, time, ink, milk, TILE } from '../districts/common.js';

const [m0, m1, m2, m3] = pal.metal;
const [f0, f1, f2, f3] = pal.far;
const copper = '#a2563f', web = '#16101d';
const WALL = ['#110a15', '#181019', '#211623', '#2c1e2c'];
const FLOOR = 256, W = 2400, H = 272;
const CLUNK = 1.5, TICK = CLUNK / 4;
const GUM = ['#140c12', '#24141c', '#341c24', '#4a2a2e'];
const WHEEL = [ink, '#2a1d2a', '#3e2a36', '#5e3e40'];       // the great wheels: dark iron, heat on the lower rim

// --- sky, far and mid ------------------------------------------------------------------------------
function sky(g) {
  const s = pal.sky;
  band(g, [[s[0], 80], [s[1], 60], [s[2], 50], [s[3], 40], [s[4], 24], [s[5], 12], [s[6], 4]], 0, 0, 480);
}
// Far: the drive hall beyond, huge wheels in silhouette with belts between them, heat at the ground.
function far(g, P) {
  const base = P.margin + 220;
  for (let i = 0, x = 20; x < P.w + 80; i++) {
    const r = 30 + Math.floor(hash(i, 71) * 30), cy = base - r + 8 + Math.floor(hash(i, 72) * 18);
    gear(g, x, cy, r, 14 + (r >> 2), hash(i, 73) * 3, { ramp: ['#2b1a2c', '#2b1a2c', '#33202f', '#3d2434'], spokes: 5, hole: '#241526' });
    // belt to the next wheel, a thin dark diagonal
    const nx = x + 90 + Math.floor(hash(i, 74) * 60);
    seg(g, x, cy - r + 2, nx, base - 60 - Math.floor(hash(i + 1, 72) * 10), 2, '#2b1a2c');
    x = nx;
  }
  band(g, [['#3a1f2e', 5], ['#5a2a36', 3], ['#844451', 3], ['#2b1a2c', 60]], 0, base, P.w);
}
// Mid: a line of gear housings, darker and closer; their slots glow faintly.
function mid(g, P) {
  const y = P.y(238);
  box(g, '#1c1220', 0, y, P.w, P.h - y);
  for (let x = 0, i = 0; x < P.w; i++) {
    const w = 60 + Math.floor(hash(i, 81) * 50), h = 34 + Math.floor(hash(i, 82) * 30);
    box(g, '#1c1220', x, y - h, w, h); box(g, '#2a1a2a', x, y - h, w, 2); box(g, '#2a1a2a', x + w - 3, y - h, 2, h);
    if (hash(i, 83) < 0.6) box(g, '#5a2a36', x + 8, y - 10, w - 16, 2);
    x += w + 20 + Math.floor(hash(i, 84) * 40);
  }
}

// --- the wall -------------------------------------------------------------------------------------
function wallBase(g, P) {
  box(g, WALL[1], 0, 0, P.w, P.h);
  // tall cast panels with a horizontal girder at mid height; seams hashed
  for (let x = 0, i = 0; x < P.w; i++) {
    const w = 64 + Math.floor(hash(i, 91) * 3) * 24;
    box(g, WALL[0], x, 0, 1, P.h); box(g, WALL[2], x + 1, 0, 1, P.h);
    if (hash(i, 92) < 0.5) for (let y = 96; y < 240; y += 32) { box(g, ink, x + 4, y, 2, 2); box(g, ink, x + w - 6, y, 2, 2); }
    x += w;
  }
  box(g, WALL[0], 0, 150, P.w, 3); box(g, WALL[2], 0, 153, P.w, 1);
  // the heat of the mesh creeping up from the floor
  dither(g, '#2a1420', 0, FLOOR - 30, P.w, 10, 0);
  box(g, '#2a1420', 0, FLOOR - 20, P.w, 20); dither(g, '#3a1a26', 0, FLOOR - 12, P.w, 6, 1); box(g, '#3a1a26', 0, FLOOR - 6, P.w, 6);
}

// The line shaft under the ceiling (y 40), hung from bearings, with couplings and pulleys.
const SHAFT_Y = 40;
const TAPS = [[650, 14], [1065, 12], [1560, 14], [2200, 16]];     // pulleys on the shaft: [x, r]
function lineShaft(g) {
  const x0 = 208, x1 = W;
  box(g, ink, x0, SHAFT_Y - 4, x1 - x0, 8); box(g, m1, x0, SHAFT_Y - 3, x1 - x0, 6); box(g, m2, x0, SHAFT_Y - 3, x1 - x0, 1); box(g, '#3d2a3d', x0, SHAFT_Y + 2, x1 - x0, 1);
  // bearings: hangers from the ceiling, uneven spacing
  for (let x = 260, i = 0; x < x1 - 20; x += 150 + Math.floor(hash(i, 95) * 70), i++) {
    box(g, ink, x - 3, 16, 7, SHAFT_Y - 20); box(g, m0, x - 2, 16, 5, SHAFT_Y - 20);
    box(g, ink, x - 8, SHAFT_Y - 8, 17, 16); box(g, m1, x - 7, SHAFT_Y - 7, 15, 14); box(g, m2, x - 7, SHAFT_Y - 7, 15, 1); box(g, copper, x - 7, SHAFT_Y + 6, 15, 1);
    box(g, ink, x - 5, SHAFT_Y - 5, 2, 2); box(g, ink, x + 4, SHAFT_Y - 5, 2, 2);
  }
  // couplings: flanged collars
  for (const x of [470, 940, 1420, 1900]) { box(g, ink, x - 5, SHAFT_Y - 8, 11, 16); box(g, m2, x - 4, SHAFT_Y - 7, 9, 14); box(g, m3, x - 4, SHAFT_Y - 7, 1, 14); for (const dy of [-5, 3]) box(g, ink, x - 1, SHAFT_Y + dy, 3, 2); }
  for (const [x, r] of TAPS) { oval(g, ink, x, SHAFT_Y, r + 1, r + 1); oval(g, m1, x, SHAFT_Y, r, r); oval(g, m0, x, SHAFT_Y, r - 3, r - 3); oval(g, ink, x, SHAFT_Y, 3, 3); for (let i = -r; i < 0; i++) { const u = Math.round(Math.sqrt(r * r - i * i)); box(g, m0, x - u, SHAFT_Y - i, 1, 1); box(g, '#7a4a40', x - u, SHAFT_Y - i, 1, 1); } }
}
// A belt: two straight runs between the tangents of two pulleys (open), or crossed.
function belt(g, a, b, crossed, w = 3, c = GUM[2], lit = GUM[3]) {
  const [ax, ay, ar] = a, [bx, by, br] = b;
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d, nx = -uy, ny = ux;
  const runs = crossed ? [[ar, -br], [-ar, br]] : [[ar, br], [-ar, -br]];
  for (const [s0, s1] of runs) {
    const p0 = [ax + nx * s0, ay + ny * s0], p1 = [bx + nx * s1, by + ny * s1];
    seg(g, Math.round(p0[0]), Math.round(p0[1]), Math.round(p1[0]), Math.round(p1[1]), w + 2, ink);
    seg(g, Math.round(p0[0]), Math.round(p0[1]), Math.round(p1[0]), Math.round(p1[1]), w, c);
    seg(g, Math.round(p0[0]), Math.round(p0[1]) + 1, Math.round(p1[0]), Math.round(p1[1]) + 1, 1, lit);
  }
}

// Cell 0 and 4: the great wheels. Only the upper rim rises above the floor.
const WHEELS = [{ cx: 290, cy: 430, r: 270, n: 64 }, { cx: 2180, cy: 430, r: 270, n: 64 }];
function wheel(g, Wh, a) {
  const { cx, cy, r, n } = Wh;
  gear(g, cx, cy, r, n, a, { ramp: WHEEL, depth: 16, spokes: 8, hub: 60, hole: '#0e0811' });
  // the rim band: a broad cast ring inside the teeth, bolted
  ring(g, ink, cx, cy, r - 18, 2); ring(g, ink, cx, cy, r - 34, 2); ring(g, '#4e3438', cx, cy, r - 21, 1);
  for (let i = 0; i < 48; i++) { const q = a + (i / 48) * Math.PI * 2, x = Math.round(cx + Math.cos(q) * (r - 26)), y = Math.round(cy + Math.sin(q) * (r - 26)); if (y < FLOOR) { box(g, ink, x - 1, y - 1, 3, 3); box(g, '#6e4a44', x - 1, y - 1, 1, 1); } }
  // the heat: a hot line along the lower edge of each visible tooth gap near the floor
  for (let i = 0; i < n; i++) {
    const q = a + ((i + 0.5) / n) * Math.PI * 2, x = Math.round(cx + Math.cos(q) * (r - 14)), y = Math.round(cy + Math.sin(q) * (r - 14));
    if (y < FLOOR - 4 && y > FLOOR - 70) box(g, '#5a2a30', x - 1, y, 3, 1);
  }
}
const wheelPlate = (Wh, k) => {
  const x0 = Wh.cx - Wh.r - 4, y0 = Wh.cy - Wh.r - 4, w = 2 * Wh.r + 8, h = H - y0;
  return { x0, y0, c: plate(w, h, g => { g.translate(-x0, -y0); wheel(g, Wh, Math.PI / 8 + (k / 4) * (Math.PI * 2 / Wh.n)); }) };
};

// Cell 1: the split pulley. Two cast halves bolted across the split, six spokes, a keyed hub.
const SPLIT = { cx: 650, cy: 148, r: 64 };
function splitPulley(g, P, a) {
  const { cx, cy, r } = P;
  oval(g, ink, cx, cy, r + 2, r + 2); oval(g, m1, cx, cy, r, r); oval(g, m0, cx, cy, r - 6, r - 6); oval(g, ink, cx, cy, r - 8, r - 8); oval(g, web, cx, cy, r - 9, r - 9);
  // the lit lower rim
  for (let i = 0; i <= 40; i++) { const q = 0.35 + (i / 40) * (Math.PI - 0.7); box(g, '#8a5446', Math.round(cx + Math.cos(q) * (r - 1)), Math.round(cy + Math.sin(q) * (r - 1)), 2, 1); }
  for (let i = 0; i < 6; i++) {
    const q = a + (i / 6) * Math.PI * 2, ex = Math.round(cx + Math.cos(q) * (r - 8)), ey = Math.round(cy + Math.sin(q) * (r - 8));
    seg(g, cx, cy, ex, ey, 9, ink); seg(g, cx, cy, ex, ey, 7, m0); seg(g, cx, cy + 1, ex, ey + 1, 1, m1);
  }
  // the split: a dark line through the hub with a bolted lug at each end, on both halves
  const sx = Math.cos(a + Math.PI / 6), sy = Math.sin(a + Math.PI / 6);
  seg(g, Math.round(cx - sx * r), Math.round(cy - sy * r), Math.round(cx + sx * r), Math.round(cy + sy * r), 3, ink);
  for (const s of [-1, 1]) for (const d of [r - 16, 20]) {
    const lx = Math.round(cx + s * sx * d), ly = Math.round(cy + s * sy * d);
    box(g, ink, lx - 5, ly - 5, 11, 11); box(g, m2, lx - 4, ly - 4, 9, 9); box(g, m1, lx - 4, ly + 1, 9, 4);
    box(g, ink, lx - 2, ly - 3, 2, 2); box(g, ink, lx + 1, ly + 1, 2, 2); box(g, m3, lx - 2, ly - 3, 1, 1);
  }
  oval(g, ink, cx, cy, 15, 15); oval(g, m1, cx, cy, 13, 13); oval(g, m2, cx, cy - 1, 11, 11); oval(g, m1, cx, cy + 1, 10, 10);
  oval(g, ink, cx, cy, 5, 5); box(g, ink, Math.round(cx + Math.cos(a) * 6) - 1, Math.round(cy + Math.sin(a) * 6) - 1, 3, 3);
}
const SPLIT_FRAMES = 12;      // 15 degrees a notch; the pulley repeats every half turn

// Cell 2: the belt crossing. Two pulleys, a crossed belt, the boot at the crossing.
const CROSS = [{ cx: 1010, cy: 132, r: 30 }, { cx: 1140, cy: 132, r: 30 }];
function crossPulley(g, p, a) {
  const { cx, cy, r } = p;
  oval(g, ink, cx, cy, r + 1, r + 1); oval(g, m1, cx, cy, r, r); oval(g, ink, cx, cy, r - 4, r - 4); oval(g, '#1e1420', cx, cy, r - 5, r - 5);
  for (let i = 0; i < 4; i++) { const q = a + (i / 4) * Math.PI * 2; seg(g, cx, cy, Math.round(cx + Math.cos(q) * (r - 5)), Math.round(cy + Math.sin(q) * (r - 5)), 5, m0); seg(g, cx, cy, Math.round(cx + Math.cos(q) * (r - 5)), Math.round(cy + Math.sin(q) * (r - 5)), 1, m1); }
  for (let i = -r; i < 0; i++) { const u = Math.round(Math.sqrt(r * r - i * i)); box(g, '#7a4a40', cx - u, cy - i, 1, 1); box(g, '#7a4a40', cx + u, cy - i, 1, 1); }
  oval(g, ink, cx, cy, 7, 7); oval(g, m2, cx, cy, 5, 5); oval(g, ink, cx, cy, 2, 2);
}
function boot(g, x, y) {
  // a worn work boot, sole up, jammed into the belts where they cross; the lace trailing
  poly(g, ink, [x - 9, y - 3, x + 7, y - 6, x + 10, y + 2, x + 6, y + 9, x - 2, y + 8, x - 10, y + 3]);
  poly(g, '#3a2626', [x - 8, y - 2, x + 6, y - 5, x + 9, y + 2, x + 5, y + 7, x - 2, y + 6, x - 9, y + 3]);
  box(g, '#5a3a32', x - 8, y - 2, 14, 2); box(g, '#1e1418', x - 8, y + 1, 16, 1);
  for (let i = 0; i < 4; i++) box(g, '#8a6a52', x - 6 + i * 4, y - 3, 2, 1);
  seg(g, x + 6, y + 8, x + 9, y + 20, 1, '#8a6a52'); seg(g, x + 9, y + 20, x + 7, y + 26, 1, '#8a6a52');
}

// Cell 3: the broken gear. It does not turn. A tooth is gone; the tooth hangs on the wall.
const BROKEN = { cx: 1560, cy: 150, r: 84, n: 20, a: Math.PI + 0.36 };
function brokenGear(g) {
  const { cx, cy, r, n, a } = BROKEN;
  gear(g, cx, cy, r, n, a, { ramp: [ink, '#2a1d2a', '#3a2834', '#54383c'], depth: 12, spokes: 5, hub: 22, hole: '#0e0811' });
  // the missing tooth: cut back to the root, the fracture bright and raw
  const q = a, tx = cx + Math.cos(q) * (r - 6), ty = cy + Math.sin(q) * (r - 6);
  oval(g, WALL[1], Math.round(tx), Math.round(ty), 9, 8);
  const rx = Math.round(cx + Math.cos(q) * (r - 13)), ry = Math.round(cy + Math.sin(q) * (r - 13));
  box(g, ink, rx - 6, ry - 2, 12, 4); box(g, '#9a7258', rx - 5, ry - 1, 10, 1); box(g, '#c99a74', rx - 2, ry - 1, 3, 1);
  // the drive is uncoupled: the shaft pulley above has no belt; a pin chained to the hub
  box(g, ink, cx - 3, cy - 3, 7, 7); box(g, '#c99a74', cx - 2, cy - 2, 5, 1); chain(g, cx + 3, cy + 2, cx + 18, cy + 40, m2);
  box(g, ink, cx + 16, cy + 40, 5, 9); box(g, m2, cx + 17, cy + 41, 3, 7);
  // the broken tooth, hung tip-down on a wire under a chalk ring; the fracture face raw at the top
  const hx = 1702, hy = 128;
  box(g, ink, hx - 1, hy - 30, 3, 3); seg(g, hx, hy - 28, hx - 8, hy - 12, 1, m2); seg(g, hx, hy - 28, hx + 8, hy - 12, 1, m2);
  poly(g, ink, [hx - 12, hy - 13, hx + 12, hy - 13, hx + 12, hy - 7, hx + 6, hy + 12, hx - 6, hy + 12, hx - 12, hy - 7]);
  poly(g, '#3e2a36', [hx - 11, hy - 11, hx + 11, hy - 11, hx + 11, hy - 7, hx + 5, hy + 11, hx - 5, hy + 11, hx - 11, hy - 7]);
  box(g, '#54383c', hx - 11, hy - 7, 6, 1); seg(g, hx - 10, hy - 6, hx - 5, hy + 10, 1, '#54383c');
  box(g, ink, hx - 5, hy + 11, 11, 2); box(g, '#c99a74', hx - 4, hy + 11, 9, 1);
  // the fracture: jagged, bright
  for (let i = -11; i <= 11; i++) { const d = (i * 7 + 3) % 3; box(g, ink, hx + i, hy - 14 - d, 1, 2 + d); box(g, i % 4 ? '#9a7258' : '#c99a74', hx + i, hy - 12, 1, 1); }
  for (let i = 0; i < 26; i++) { const q = (i / 26) * Math.PI * 2; if (i % 9 !== 4) box(g, '#a89a80', Math.round(hx + Math.cos(q) * 24), Math.round(hy - 1 + Math.sin(q) * 22), 2, 1); }
  for (const [x, y] of [[hx - 36, hy - 14], [hx - 32, hy - 6], [hx - 36, hy + 2]]) box(g, '#8a7e6c', x, y, 6, 1);
  box(g, ink, hx + 13, hy - 2, 7, 9); box(g, '#b8a88e', hx + 14, hy - 1, 5, 7); box(g, ink, hx + 15, hy + 1, 3, 1); box(g, ink, hx + 15, hy + 3, 2, 1); seg(g, hx + 9, hy - 6, hx + 15, hy - 2, 1, '#8a7e6c');
}

// The small ticking gears: a meshing pair at each shaft tap. 4 frames (a quarter tooth each).
const TICKERS = [[372, 80], [520, 108], [1300, 108], [1990, 116]];
function tickBracket(g, x, y) {
  box(g, ink, x - 2, SHAFT_Y + 4, 5, y - SHAFT_Y - 4); box(g, m0, x - 1, SHAFT_Y + 4, 3, y - SHAFT_Y - 4);
  box(g, ink, x - 14, y - 12, 46, 26); box(g, '#22172a', x - 13, y - 11, 44, 24); box(g, m0, x - 13, y - 11, 44, 1);
  for (const [bx, by] of [[x - 11, y - 9], [x + 28, y - 9], [x - 11, y + 10], [x + 28, y + 10]]) box(g, ink, bx, by, 2, 2);
}
function tickPair(g, x, y, k) {
  const a = (k / 4) * (Math.PI * 2 / 10);
  gear(g, x, y, 10, 10, a, { ramp: [ink, m0, m1, m2], depth: 3, spokes: 0 }); oval(g, ink, x, y, 2, 2);
  gear(g, x + 17, y + 2, 8, 8, -a * 10 / 8 + Math.PI / 8, { ramp: [ink, m0, m1, m2], depth: 3, spokes: 0 }); oval(g, copper, x + 17, y + 2, 1, 1);
}

// A cast plate per cell: the drive's ratio stamped in the iron (the being's machinery was numbered).
function plates(g) {
  plaque(g, 300, 104, 'B7');
  plaque(g, 760, 140, '1/4');
  plaque(g, 1170, 196, '1/1');
  plaque(g, 1440, 104, 'O');
  plaque(g, 1990, 146, '4/1');
}

function wall(g, P) {
  wallBase(g, P);
  // the calm openings behind the carriers: the wall gives way to the drive hall beyond (far and mid
  // planes), barred, plain; nothing for a pod to hide in
  for (const cx of [1224, 1848]) {
    box(g, ink, cx - 52, 96, 104, 150);
    g.save(); g.globalCompositeOperation = 'destination-out'; box(g, '#000', cx - 50, 98, 100, 146); g.restore();
    box(g, ink, cx - 50, 98, 100, 3); box(g, WALL[2], cx - 50, 101, 100, 1);
    for (let x = cx - 50 + 24; x < cx + 50; x += 25) { box(g, ink, x, 98, 3, 146); box(g, WALL[2], x, 98, 1, 146); }
  }
  lineShaft(g);
  // cell 1: the split pulley's belt up to the shaft
  belt(g, [TAPS[0][0], SHAFT_Y, TAPS[0][1]], [SPLIT.cx, SPLIT.cy, SPLIT.r - 2], false, 4);
  // cell 2: the crossing belts, then the drive up to the shaft from the left pulley
  belt(g, [TAPS[1][0], SHAFT_Y, TAPS[1][1]], [CROSS[0].cx, CROSS[0].cy, CROSS[0].r], false, 3);
  belt(g, [CROSS[0].cx, CROSS[0].cy, CROSS[0].r], [CROSS[1].cx, CROSS[1].cy, CROSS[1].r], true, 4);
  // cell 3
  brokenGear(g);
  // cell 4: the right wheel takes its drive from the shaft through a long belt
  belt(g, [TAPS[3][0], SHAFT_Y, TAPS[3][1]], [WHEELS[1].cx, 200, 24], false, 4);
  for (const [x, y] of TICKERS) tickBracket(g, x, y);
  plates(g);
  // a cast vertebra on the column at the B4 door: the district's mark
  vertebra(g, 262, 112, 1, [ink, '#2e1f2b', '#4a3439', '#6e5048', '#9a7258']);
}

// --- the terrain: the gum belt under the teeth; the charm on the anchor at col 130 --------------
const tiles = {
  spike(g, x, y, dir) {
    spikeTeeth(g, x, y, dir, gg => {
      box(gg, ink, 0, 11, 16, 5); box(gg, GUM[2], 0, 12, 16, 4); box(gg, GUM[3], 0, 12, 16, 1);
      // tread: the belt's ribs, every 4 px, offset per tile so the run never stripes
      for (let i = (x >> 4) & 1; i < 16; i += 4) box(gg, GUM[1], i, 13, 2, 3);
    });
  },
};
function terrain(g) {
  // the charm: a knot of red thread and a carved bone bead tied under the anchor ring (col 130, row 7)
  const x = 130 * TILE + 8, y = 8 * TILE + 1;
  box(g, '#8a2a2a', x - 1, y, 1, 7); box(g, '#b8463a', x, y + 1, 1, 6);
  box(g, ink, x - 3, y + 7, 6, 6); box(g, '#c9a27e', x - 2, y + 8, 4, 4); box(g, '#ead2a8', x - 2, y + 8, 2, 1); box(g, '#6a4a40', x - 1, y + 10, 2, 1);
  box(g, '#b8463a', x - 1, y + 13, 1, 3); box(g, '#8a2a2a', x + 1, y + 13, 1, 2);
}

// --- bake and live --------------------------------------------------------------------------------
function bake(f, S) {
  S.wheels = WHEELS.map(Wh => [0, 1, 2, 3].map(k => wheelPlate(Wh, k)));
  const sr = SPLIT.r + 3;
  S.split = Array.from({ length: SPLIT_FRAMES }, (_, k) => plate(2 * sr, 2 * sr, g => { g.translate(sr - SPLIT.cx, sr - SPLIT.cy); splitPulley(g, SPLIT, (k / SPLIT_FRAMES) * Math.PI); }));
  S.cross = [0, 1, 2, 3].map(k => plate(224, 80, g => {
    g.translate(-960, -92);
    for (const p of CROSS) crossPulley(g, p, (k / 4) * (Math.PI / 2));
    // the crossing belt runs over the pulley faces; then the boot, wedged where the belts cross
    belt(g, [CROSS[0].cx, CROSS[0].cy, CROSS[0].r], [CROSS[1].cx, CROSS[1].cy, CROSS[1].r], true, 4);
    boot(g, 1075, 130);
  }));
  S.tick = [0, 1, 2, 3].map(k => plate(40, 28, g => tickPair(g, 12, 13, k)));
}
function backLive(g, f, S) {
  const cam = f.cam, t = time(f), clunk = Math.floor(t / CLUNK), tick = Math.floor(t / TICK);
  const on = (x, y, w, h) => x + w > cam.x && x < cam.x + 480 && y + h > cam.y && y < cam.y + 272;
  for (let i = 0; i < 2; i++) {
    const fr = S.wheels[i][(i ? 4 - (clunk % 4) : clunk) % 4];
    if (on(fr.x0, fr.y0, fr.c.width, fr.c.height)) g.drawImage(fr.c, fr.x0 - Math.round(cam.x), fr.y0 - Math.round(cam.y));
  }
  const sr = SPLIT.r + 3;
  if (on(SPLIT.cx - sr, SPLIT.cy - sr, 2 * sr, 2 * sr)) g.drawImage(S.split[clunk % SPLIT_FRAMES], SPLIT.cx - sr - Math.round(cam.x), SPLIT.cy - sr - Math.round(cam.y));
  if (on(960, 92, 224, 80)) g.drawImage(S.cross[tick % 4], 960 - Math.round(cam.x), 92 - Math.round(cam.y));
  for (const [x, y] of TICKERS) if (on(x - 12, y - 13, 40, 28)) g.drawImage(S.tick[tick % 4], x - 12 - Math.round(cam.x), y - 13 - Math.round(cam.y));
}

export default room({ sky, far, mid, wall, terrain, tiles, bake, k: { far: [0.2, 0.1], mid: [0.5, 0.4] }, live: { back: backLive } });
