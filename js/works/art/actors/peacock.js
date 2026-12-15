// The Vesper Peacock (wk_peacock, District B — Long Gallery).
// A gilded reliquary bird wearing a porcelain funeral mask and a crown of votive candles. Its
// long train is a folded funeral fan in rest; when it notices you it unfurls into a tall fan of
// gold-rimmed eye feathers (its central ocelli flare like coals), fixes a single locked aim and
// looses a fan of five slow, deflectable quills from its brass beak. Spent, the fan wilts to the
// floor, the candles gutter out and its eyes shut: the opening.
import { FOES, FRAMES, onInit } from '../actors.js';
import { paint, put, box, cord, P } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';

const W = 104, H = 88;
const PX = 50, PY = 68; // fan pivot (behind the lower back)
const X = 58; // body centre x, the anchor ox
const Y = 88; // feet anchor row (painted ground row is 86; outline finishes row 87)

// Palette: shared ink, deep teal / indigo plumage, jade, brass-gold, bay-crimson eyes, porcelain bone.
const ink = '#171931';
const indigo0 = '#1c2540', indigo1 = '#273557', indigo2 = '#3a5380', indigo3 = '#5877a4';
const teal0 = '#143c46', teal1 = '#1f6568', teal2 = '#2f9389', jade = '#63c7a3', mint = '#9be8c4';
const brass0 = '#6b4a2c', brass1 = '#ad723b', brass2 = '#ebad48', gilt = '#ffca42', light = '#fffbd5';
const crimson0 = '#5c1e2f', crimson1 = '#9c2640', crimson2 = '#db4d48', fire = '#ff4c26', ember = '#ff9b63';
const bone0 = '#b0917d', bone1 = '#e0c6a4', ivory = '#fff1cf';
const smoke0 = '#596075', smoke1 = '#8d96aa';

const wave = [0, 1, 2, 1, 0, -1, -2, -1];

// Timing constants shared with js/works/foes/extra.js (seconds).
export const PEACOCK_SPREAD = 0.72;
export const PEACOCK_RELEASE = 0.26;
export const PEACOCK_SPENT = 1.25;
// Muzzle offset from the body anchor (px forward of centre, px above the feet): the beak tip.
export const PEACOCK_MUZZLE = { forward: 31, up: 54 };
export const PEACOCK_FAN = [-0.34, -0.17, 0, 0.17, 0.34];

// The 11 fan feathers, left to right, measured from straight up (negative = left).
const FAN_ANGLES = [-1.26, -1.054, -0.848, -0.642, -0.436, -0.23, -0.024, 0.182, 0.388, 0.594, 0.8];
const FAN_LENS = [38, 46, 53, 58, 61, 62, 61, 58, 54, 49, 43];
const FAN_WID = [4.0, 4.4, 4.6, 4.8, 4.8, 4.8, 4.8, 4.8, 4.6, 4.4, 4.0];
const FOLD = -2.06; // folded angle (down-left) the fan starts from when it opens
const OPEN = [0, 0.08, 0.24, 0.46, 0.7, 0.88, 0.97, 1]; // spread frame opening curve
// Spent: the fan wilts out sideways, leaving the sagging head clear.
const DROOP_L = [-2.02, -1.95, -1.88, -1.8, -1.73, -1.66];
const DROOP_R = [1.45, 1.55, 1.66, 1.76, 1.86, 1.94];
const DROOP_LEN = [30, 34, 38, 41, 43, 44, 42, 39, 36, 33, 30];

// --- feather primitives --------------------------------------------------------------------------
const bladeProf = t => Math.pow(Math.sin(Math.PI * Math.max(0, Math.min(1, t))), 0.62);
const STYLE = {
  teal: [teal0, teal1, teal2, jade, mint],
  indigo: [indigo0, indigo1, indigo2, indigo3, jade],
  dark: [indigo0, indigo1, teal1, teal2, jade],
  dim: [indigo0, indigo1, indigo2, teal1, brass1],
};

// One feather blade from (ox, oy) at angle `ang` (0 = up, negative = left) for `len` px.
// `eye` = null | 'calm' | 'hot' | 'dim' | 'peek'. `hot` spends the brightest marks on the ocellus.
function feather(b, ox, oy, ang, len, w, styleName, eye, opt = {}) {
  const dx = Math.sin(ang), dy = -Math.cos(ang), nx = Math.cos(ang), ny = Math.sin(ang);
  const Pt = (t, s) => [ox + dx * len * t + nx * s, oy + dy * len * t + ny * s];
  const c = STYLE[styleName] || STYLE.indigo;
  const N = 12;
  // Ink silhouette (a little wider, so overlapping feathers keep a dark seam).
  const inkPts = [];
  for (let j = 0; j <= N; j++) { const t = 0.03 + (j / N) * 0.97, [x, y] = Pt(t, bladeProf(t) * (w + 1.3)); inkPts.push(x, y); }
  for (let j = N; j >= 0; j--) { const t = 0.03 + (j / N) * 0.97, [x, y] = Pt(t, -bladeProf(t) * (w + 1.3)); inkPts.push(x, y); }
  b.poly(inkPts, ink);
  // Blade body.
  const pts = [];
  for (let j = 0; j <= N; j++) { const t = 0.03 + (j / N) * 0.97, [x, y] = Pt(t, bladeProf(t) * w); pts.push(x, y); }
  for (let j = N; j >= 0; j--) { const t = 0.03 + (j / N) * 0.97, [x, y] = Pt(t, -bladeProf(t) * w); pts.push(x, y); }
  b.poly(pts, c[0]);
  // Raised inner plane along the light side (-normal).
  const lit = [];
  for (let j = 0; j <= 7; j++) { const t = 0.16 + j * 0.105, [x, y] = Pt(t, -bladeProf(t) * w * 0.42); lit.push(x, y); }
  const shadow = [];
  for (let j = 0; j <= 7; j++) { const t = 0.16 + j * 0.105, [x, y] = Pt(t, bladeProf(t) * w * 0.46); shadow.push(x, y); }
  for (let j = 0; j < 7; j++) b.line(lit[j * 2], lit[j * 2 + 1], lit[j * 2 + 2], lit[j * 2 + 3], c[1], 2);
  for (let j = 0; j < 7; j++) b.line(shadow[j * 2], shadow[j * 2 + 1], shadow[j * 2 + 2], shadow[j * 2 + 3], c[0], 1);
  // Herringbone barbs: short diagonal ticks along the shaft.
  for (let j = 0; j < 7; j++) {
    const t = 0.22 + j * 0.095, p0 = Pt(t, 0), p1 = Pt(t + 0.06, -bladeProf(t) * w * 0.86);
    b.line(p0[0], p0[1], p1[0], p1[1], c[2], 1);
    const q0 = Pt(t + 0.03, 0), q1 = Pt(t + 0.085, bladeProf(t) * w * 0.72);
    b.line(q0[0], q0[1], q1[0], q1[1], c[1], 1);
  }
  // Gilded rim along the lit edge toward the tip.
  for (let j = 0; j < 4; j++) {
    const t = 0.56 + j * 0.1, a = Pt(t, -bladeProf(t) * w * 0.92), d = Pt(t + 0.09, -bladeProf(t + 0.09) * w * 0.9);
    b.line(a[0], a[1], d[0], d[1], opt.edge || c[3], 1);
  }
  // Shaft (quill) under the ocellus.
  const s0 = Pt(0.02, 0), s1 = Pt(0.7, 0);
  b.line(s0[0], s0[1], s1[0], s1[1], opt.shaft || c[3], 1);
  if (!eye) return;
  // Ocellus near the tip.
  const [ex, ey] = Pt(0.79, 0), r = Math.min(4.3, w * 0.8 + (eye === 'peek' ? -0.7 : 0.15));
  const ring = { calm: [brass2, crimson1, ink, gilt], hot: [light, fire, goldHot(), light], dim: [brass0, crimson0, ink, ink], peek: [brass1, crimson1, ink, brass2] }[eye];
  b.oval(ex, ey, r + 0.55, r + 0.55, ink, false).oval(ex, ey, r, r, ring[0]).oval(ex, ey, r - 1.05, r - 1.05, ring[1]);
  b.oval(ex, ey, Math.max(0.8, r - 2.35), Math.max(0.8, r - 2.35), ring[2]);
  b.set(Math.round(ex - 0.8), Math.round(ey - 0.8), eye === 'hot' ? light : ring[3]);
  if (eye === 'hot') {
    // Four tiny rays around the blazing ocellus.
    const ray = r + 2.2;
    b.set(Math.round(ex + dx * ray), Math.round(ey + dy * ray), opt.ray || gilt);
    b.set(Math.round(ex - dx * ray), Math.round(ey - dy * ray), opt.ray || gilt);
    b.set(Math.round(ex + nx * ray), Math.round(ey + ny * ray), opt.ray || gilt);
    b.set(Math.round(ex - nx * ray), Math.round(ey - ny * ray), opt.ray || light);
  }
}
const goldHot = () => gilt;

// A smooth curved plume made of a centreline (control points) and half-widths, with optional eye.
function plume(b, ctrl, ws, styleName, eye) {
  const c = STYLE[styleName] || STYLE.indigo;
  const SEG = 4, pts = [];
  for (let k = 0; k < ctrl.length - 1; k++) {
    const [x0, y0] = ctrl[k], [x1, y1] = ctrl[k + 1], w0 = ws[k], w1 = ws[k + 1];
    for (let s = 0; s < SEG; s++) {
      const t = s / SEG;
      pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w0 + (w1 - w0) * t]);
    }
  }
  const last = ctrl[ctrl.length - 1];
  pts.push([last[0], last[1], ws[ws.length - 1]]);
  const n = pts.length, left = [], right = [];
  for (let i = 0; i < n; i++) {
    const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)];
    let tx = q[0] - p[0], ty = q[1] - p[1];
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty, ny = tx, [x, y, w] = pts[i];
    left.push([x + nx * w, y + ny * w]); right.push([x - nx * w, y - ny * w]);
  }
  // Ink underlay.
  const inkPts = [];
  for (let i = 0; i < n; i++) inkPts.push(left[i][0] + (left[i][0] - pts[i][0]) * 0.22, left[i][1] + (left[i][1] - pts[i][1]) * 0.22);
  for (let i = n - 1; i >= 0; i--) { const [x, y, w] = pts[i]; inkPts.push(right[i][0], right[i][1]); }
  b.poly(inkPts, ink);
  const body = [];
  for (let i = 0; i < n; i++) body.push(left[i][0], left[i][1]);
  for (let i = n - 1; i >= 0; i--) body.push(right[i][0], right[i][1]);
  b.poly(body, c[0]);
  // Lit upper face and dark underside.
  for (let i = 0; i < n - 1; i++) {
    const p = pts[i], nx = left[i][0] - p[0], ny = left[i][1] - p[1], nl = Math.hypot(nx, ny) || 1;
    const a = [p[0] + nx / nl * p[2] * 0.42, p[1] + ny / nl * p[2] * 0.42];
    const p2 = pts[i + 1], nx2 = left[i + 1][0] - p2[0], ny2 = left[i + 1][1] - p2[1], nl2 = Math.hypot(nx2, ny2) || 1;
    const d = [p2[0] + nx2 / nl2 * p2[2] * 0.42, p2[1] + ny2 / nl2 * p2[2] * 0.42];
    b.line(a[0], a[1], d[0], d[1], c[1], Math.max(1, Math.round((p[2] + p2[2]) * 0.28)));
    b.line(p[0] + nx / nl * p[2] * 0.78, p[1] + ny / nl * p[2] * 0.78, d[0] + (d[0] - p2[0]) * 0.36, d[1] + (d[1] - p2[1]) * 0.36, c[2], 1);
  }
  // Shaft.
  b.line(pts[0][0], pts[0][1], pts[n - 8][0], pts[n - 8][1], c[3], 1);
  if (eye) {
    const e = pts[Math.round(n * 0.76)];
    const r = 3.6;
    const ring = eye === 'peek' ? [brass1, crimson1, ink, brass2] : eye === 'hot' ? [light, fire, gilt, light] : [brass2, crimson1, ink, gilt];
    b.oval(e[0], e[1], r + 0.5, r + 0.5, ink).oval(e[0], e[1], r, r, ring[0]).oval(e[0], e[1], r - 1, r - 1, ring[1]);
    b.oval(e[0], e[1], r - 2.3, r - 2.3, ring[2]);
    b.set(Math.round(e[0] - 0.8), Math.round(e[1] - 0.8), ring[3]);
  }
}

// The folded funeral-fan train: a dark pool of layered plumes sweeping down-left from the back,
// two folded slats rising behind the shoulder, and two half-hidden eyes.
function foldedTrain(b, sway, spent) {
  const s = spent ? 0.35 : 1, sw = Math.round(sway * 0.7);
  const slats = [
    [[52, 58], [49, 51], [45, 46], [40, 43 + sw]],
    [[53, 59], [52, 52], [50, 46], [46, 40 - sw]],
  ];
  for (let k = 0; k < slats.length; k++) {
    const path = slats[k].map(([x, y]) => [x, y]);
    plume(b, path, [1.4, 2.6, 2.2, 0.7], k ? 'teal' : 'indigo', null);
    const tip = path[3];
    b.set(tip[0], tip[1] - 1, k ? jade : brass2);
  }
  if (spent) return; // the folded train is replaced by the wilted fan when spent
  const blades = [
    { c: [[51, 58], [42, 59], [32, 62], [22, 65], [13, 68 + sw]], w: [1.2, 3.2, 4.4, 4.2, 1.4], st: 'teal', eye: 'peek' },
    { c: [[52, 61], [43, 66], [32, 71], [21, 76], [11, 80 + sw]], w: [1.2, 3.6, 4.9, 4.8, 1.5], st: 'indigo', eye: 'peek' },
    { c: [[54, 65], [45, 72], [36, 79], [27, 84], [18, 86]], w: [1.2, 3.8, 4.9, 4.4, 1.4], st: 'teal', eye: 'alert' },
    { c: [[56, 68], [49, 76], [42, 82], [34, 85], [27, 86]], w: [1.2, 3.4, 4.4, 3.8, 1.2], st: 'indigo', eye: null },
  ];
  for (const bl of blades) {
    const e = bl.eye === 'alert' ? 'calm' : bl.eye;
    plume(b, bl.c, bl.w, bl.st, e);
    // gold tip fringe
    const tip = bl.c[bl.c.length - 1];
    b.line(bl.c[3][0], bl.c[3][1] - 1, tip[0], tip[1] - 1, bl.st === 'teal' ? jade : brass2, 1);
  }
}

// Open fan for spread / release. `open` 0..1; `hot` flares the central five ocelli.
function openFan(b, open, hot, i) {
  const e = open, lenK = 0.62 + 0.38 * e, pulse = hot ? 1 + 0.025 * wave[i] : 1;
  // Dark under-feathers between the mains give the fan body and depth.
  for (let k = 0; k < 10; k++) {
    const target = (FAN_ANGLES[k] + FAN_ANGLES[k + 1]) / 2;
    const ang = FOLD + (target - FOLD) * e;
    const len = ((FAN_LENS[k] + FAN_LENS[k + 1]) / 2) * lenK * 0.56;
    feather(b, PX, PY, ang, len, 4.0, 'dark', null);
  }
  for (let k = 0; k < 11; k++) {
    const target = FAN_ANGLES[k];
    const wob = hot ? wave[(i + k) % 8] * 0.006 : 0;
    const ang = FOLD + (target - FOLD) * e + wob;
    const len = FAN_LENS[k] * lenK * pulse * (hot ? 1.02 : 1);
    const central = k >= 3 && k <= 7;
    const eye = !hot && e < 0.35 && k % 2 ? 'peek' : hot && central ? 'hot' : 'calm';
    feather(b, PX, PY, ang, len, FAN_WID[k], k % 2 ? 'indigo' : 'teal', eye, {
      shaft: k % 2 ? brass1 : teal2, edge: k % 2 ? teal2 : jade, ray: hot && k % 2 ? light : gilt,
    });
  }
}

// Wilted fan for spent: feathers collapsing sideways/down around the body, dull eyes.
function droopFan(b, i) {
  for (let k = 0; k < 11; k++) {
    const ang = k <= 5 ? DROOP_L[k] : DROOP_R[k - 6];
    const len = DROOP_LEN[k] * (1 + 0.035 * wave[(i + k) % 8]);
    feather(b, PX, PY, ang, len, FAN_WID[k] * 0.94, k % 2 ? 'dim' : 'dark', 'dim', { shaft: brass0, edge: k % 2 ? brass0 : teal1 });
  }
}

// --- body, legs, wing, reliquary, head and crown --------------------------------------------------
function foot(b, ax, y, near) {
  const c0 = near ? indigo2 : indigo1, c1 = near ? teal2 : teal1;
  // Rear toe
  b.line(ax, y - 1, ax - 5, y + 1, ink, 2).line(ax, y - 1, ax - 4, y + 1, c0).set(ax - 5, y + 1, brass1);
  // Two forward toes with gilded claws
  b.line(ax, y - 1, ax + 7, y + 1, ink, 3).line(ax, y - 1, ax + 7, y + 1, c0).line(ax + 1, y - 1, ax + 6, y, c1);
  b.line(ax, y, ax + 4, y + 1, ink, 2).line(ax, y, ax + 3, y + 1, c0);
  b.set(ax + 7, y + 1, gilt).set(ax + 6, y + 1, brass2).set(ax + 5, y + 1, brass1);
  b.set(ax + 5, y, brass1).set(ax + 4, y + 1, brass1);
}
function legs(b, cx, sag) {
  const hipY = 73 + sag, bend = Math.round(sag * 0.5);
  const farA = cx - 4 - bend, nearA = cx + 5 + bend;
  // Far leg (in shade)
  b.line(cx - 3, hipY, farA, 82, ink, 5).line(cx - 3, hipY, farA, 82, indigo0, 3).line(cx - 4, hipY + 1, farA - 1, 81, indigo1);
  b.rect(farA - 2, 79, 5, 2, brass1).set(farA - 1, 79, brass2);
  foot(b, farA, 85, false);
  // Near leg
  b.line(cx + 5, hipY, nearA, 82, ink, 5).line(cx + 5, hipY, nearA, 82, indigo1, 3).line(cx + 4, hipY + 1, nearA - 1, 81, indigo2);
  b.rect(nearA - 2, 79, 5, 2, brass2).set(nearA - 1, 79, gilt).set(nearA + 1, 80, brass1);
  foot(b, nearA, 84, true);
}

function reliquary(b, cx, cy, mode, i) {
  const px = cx, py = cy - 1;
  b.oval(px, py, 9.5, 11.5, ink);
  b.oval(px, py, 8.7, 10.7, brass0);
  b.oval(px, py, 7.7, 9.7, brass1);
  b.oval(px - 0.5, py - 0.5, 6.6, 8.5, brass2);
  // Sunken side plane of the gold plate
  b.oval(px + 2.5, py + 1, 4.2, 7.6, brass1, true);
  // Filigree ribs, rivets and lower scroll
  for (const s of [-1, 1]) {
    b.line(px + s * 6.5, py - 5, px + s * 6.6, py + 3, brass0);
    b.line(px + s * 5.2, py - 8, px + s * 5.8, py - 5, gilt);
  }
  b.set(px - 4, py - 8, gilt).set(px + 4, py - 8, light).set(px - 5, py + 6, brass2).set(px + 5, py + 6, brass0);
  b.line(px - 4, py + 9, px, py + 11, brass0).line(px, py + 11, px + 4, py + 9, brass0);
  // Central reliquary aperture with the heart ember.
  const hot = mode === 'hot', dim = mode === 'dim';
  b.oval(px, py, 4.4, 5.8, ink).oval(px, py, 3.6, 5.0, dim ? crimson0 : crimson1);
  if (dim) {
    b.oval(px, py, 1.8, 2.8, ink).set(px - 1, py - 1, crimson0);
  } else if (hot) {
    b.oval(px, py, 3.0, 4.2, crimson2).oval(px, py, 2.0, 3.0, fire).oval(px, py, 1.1, 1.8, gilt);
    b.set(px - 1, py - 1, light).set(px, py - 2, light);
    const r = 7 + (wave[i] > 0 ? 1 : 0);
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4, rx = Math.round(px + Math.cos(a) * r), ry = Math.round(py + Math.sin(a) * r);
      b.set(rx, ry, k % 2 ? gilt : light);
    }
  } else {
    b.oval(px, py, 1.9, 2.9, crimson2).oval(px, py, 1.0, 1.6, gilt).set(px - 1, py - 1, light);
  }
  // Tiny pendant drop below the plate.
  b.line(px, py + 11, px, py + 13, brass0).set(px - 1, py + 13, brass1).set(px, py + 13, goldHot());
  b.oval(px, py + 15, 1.6, 1.9, ink).oval(px, py + 15, 1, 1.2, hot ? fire : crimson1).set(px, py + 14, hot ? light : crimson2);
}

function torsoBase(b, cx, cy, sw) {
  b.oval(cx, cy, 12.5, 13.8, ink);
  b.oval(cx, cy, 11.5, 12.8, indigo0);
  b.oval(cx - 1, cy - 1, 9.8, 11.4, indigo1);
  b.oval(cx - 3, cy - 3, 6.5, 8.5, indigo2, true);
  // Layered belly / hip scallops.
  for (let r = 0; r < 3; r++) {
    const y = cy + 6 + r * 3;
    for (let c = -2; c <= 2; c++) {
      const x = cx + c * 5 + (r % 2 ? 2 : 0);
      b.oval(x, y, 3.4, 2.3, ink);
      b.oval(x, y - 0.5, 2.6, 1.5, r % 2 ? indigo2 : teal1);
      b.set(x - 1, y - 1, r % 2 ? indigo3 : jade);
    }
  }
}

function mantle(b, cx, cy) {
  for (let r = 0; r < 2; r++) {
    const y = cy - 10 + r * 3;
    for (let c = -2; c <= 3; c++) {
      const x = cx - 2 + c * 4 + (r % 2 ? 1 : 0);
      b.oval(x, y, 2.9, 2.1, ink).oval(x, y - 0.4, 2.2, 1.4, r ? teal1 : indigo2).set(x - 1, y - 1, r ? jade : indigo3);
    }
  }
}

function wing(b, cx, cy, lift, sw) {
  // Folded wing on the outer flank (indigo blades with jade edges); lifts in warning.
  const a0 = -3.02 + lift * 0.13, a1 = -2.82 + lift * 0.16, a2 = -2.62 + lift * 0.18;
  const ox = cx - 8, oy = cy - 7 + Math.round(sw * 0.3);
  feather(b, ox, oy, a0, 22, 4.2, 'indigo', null, { shaft: brass1, edge: teal2 });
  feather(b, ox, oy + 2, a1, 20, 4.4, 'teal', null, { shaft: teal2, edge: jade });
  feather(b, ox + 1, oy + 4, a2, 17, 3.8, 'indigo', null, { shaft: brass1, edge: jade });
  // Bronze wing-bow buckle at the shoulder.
  b.oval(ox, oy + 1, 3.2, 3.2, ink).oval(ox, oy + 1, 2.4, 2.4, brass1).set(ox - 1, oy, gilt);
}

const MASK = [
  '...dbbbb....',
  '..dbbiiib...',
  '.dbbiibbb...',
  'dbbiiibbbg..',
  'dbbbiibbbbx.',
  'dbbbbbbbbbx.',
  '.dbbbbbbbx..',
  '..dbbbbbx...',
  '...dbbbb....',
  '....ddd.....',
];
const MASK_PAL = { d: bone0, b: bone1, i: ivory, g: brass2, x: ink };

function beak(b, hx, hy, open, hot, sw) {
  const bx = hx + 5, by = hy - 1;
  const P = (pts) => pts.map(([x, y]) => [bx + x, by + y]);
  // Open mouth interior behind the mandibles.
  if (open > 0) {
    b.poly(P([[1, 0], [10, 0], [13 + (open > 2 ? 1 : 0), 1 + open], [7, 3 + open], [2, 2]]).flat(), ink);
    b.poly(P([[2, 0], [9, 0], [11, 2 + open], [6, 2 + open], [2, 2]]).flat(), crimson0);
    b.line(bx + 4, by + 2, bx + 9, by + 2 + Math.max(1, open - 1), crimson2, 1);
    if (hot) b.set(bx + 8, by + 2 + Math.max(1, open - 2), fire).set(bx + 7, by + 1, ember);
  }
  // Upper mandible: long brass blade with a hooked tip.
  b.poly(P([[-1, -3], [4, -4], [9, -3], [13, -1], [16, 1], [17, 3], [16, 4], [12, 3], [6, 2], [0, 2]]).flat(), ink);
  b.poly(P([[0, -2], [4, -3], [8, -2], [12, 0], [15, 2], [15, 3], [11, 2], [5, 2], [1, 1]]).flat(), brass1);
  b.line(bx + 1, by - 2, bx + 4, by - 2, brass2).line(bx + 4, by - 2, bx + 8, by - 1, gilt);
  b.line(bx + 8, by - 1, bx + 12, by + 1, brass2).set(bx + 15, by + 2, gilt).set(bx + 14, by + 1, light);
  b.line(bx + 2, by + 1, bx + 10, by + 1, brass0).set(bx + 3, by - 1, ink).set(bx + 4, by - 1, brass0);
  b.rect(bx, by - 2, 2, 4, brass2).set(bx, by - 1, gilt);
  // Lower mandible, hinged down by `open`.
  const lo = open * 0.9;
  b.poly(P([[-1, 3], [6, 4], [11 + open * 0.3, 3.6 + lo], [13.5 + open * 0.3, 4.6 + lo], [11, 6 + lo], [6, 5 + lo], [0, 5]]).flat(), ink);
  b.poly(P([[0, 3], [6, 4], [10 + open * 0.3, 4 + lo], [12 + open * 0.3, 4.6 + lo], [6, 5 + lo], [1, 4]]).flat(), brass0);
  b.line(bx + 2, by + 4, bx + 8, by + 4 + lo * 0.7, brass1);
  b.set(bx + 12 + Math.round(open * 0.3), by + 5 + Math.round(lo), brass2);
  // Crimson wattle hanging under the jaw (sways with the frame).
  const wx = bx + 1, wy = by + 5, swy = Math.round(sw * 0.5);
  b.line(wx, wy, wx - 1 + swy, wy + 5, ink, 4).line(wx, wy, wx - 1 + swy, wy + 4, crimson1, 2);
  b.oval(wx - 1 + swy, wy + 6, 2.4, 3.0, ink).oval(wx - 1 + swy, wy + 6, 1.6, 2.2, crimson1).set(wx - 2 + swy, wy + 5, crimson2);
  b.set(wx - 1 + swy, wy + 7, crimson0);
}

function flame(b, x, y, tall, hot, ph) {
  // y = wick tip row; the flame grows upward.
  const fh = tall + (ph % 2), lean = ph > 0 ? 1 : 0;
  const cx = x + lean * 0.5;
  b.oval(cx, y - fh * 0.45, 1.9 + (tall > 5 ? 0.5 : 0), fh * 0.62, hot ? fire : brass2);
  b.oval(cx, y - fh * 0.42, 1.2, fh * 0.42, gilt);
  b.set(Math.round(cx), y - Math.max(2, Math.round(fh * 0.5)), light);
  if (hot) { b.set(Math.round(cx) - 2, y - fh + 1, ember); b.set(Math.round(cx) + 2, y - fh + 2, fire); }
  return lean;
}

function candle(b, x, baseY, h, lit, boost, ph, hot, smoke) {
  b.rect(x - 2, baseY - 1, 5, 3, ink).rect(x - 2, baseY - 1, 5, 1, brass1).rect(x - 1, baseY, 3, 1, brass0);
  b.rect(x - 2, baseY - h, 4, h, ink);
  b.rect(x - 1, baseY - h, 3, h, bone1).line(x - 1, baseY - h, x - 1, baseY - 2, ivory).line(x + 1, baseY - h, x + 1, baseY - 2, bone0);
  // melted wax drip
  b.set(x + 1, baseY - h + 1, ivory).set(x + 1, baseY - h + 2, bone1).set(x + 1, baseY - Math.max(3, h - 2), bone0);
  b.set(x - 1, baseY - h + 2, ivory);
  const wy = baseY - h;
  if (lit) { b.line(x, wy, x, wy - 1, ink); return flame(b, x, wy - 1, 4 + boost, hot, ph); }
  b.line(x, wy, x, wy - 2, ink);
  if (smoke) {
    const ph0 = (ph + (x % 3) * 2) % 8;
    for (let k = 0; k < 10; k++) {
      const yy = wy - 4 - k;
      if (yy < 2) break;
      const xx = x + Math.round(Math.sin((k + ph0) * 0.62) * 1.8 + k * 0.12);
      const col = k < 3 ? smoke1 : smoke0;
      b.set(xx, yy, col);
      if (k < 4) b.set(xx + 1, yy, k < 2 ? smoke1 : smoke0);
    }
  }
  return 0;
}

function crown(b, hx, hy, lit, boost, hot, ph, smoke) {
  const top = hy - 6;
  // Band of gilded iron across the brow with three ruby studs.
  b.line(hx - 5, top, hx + 5, top - 1, ink, 4).line(hx - 5, top, hx + 5, top - 1, brass1, 2).line(hx - 4, top - 1, hx + 4, top - 2, brass2);
  b.set(hx - 3, top - 1, crimson1).set(hx, top - 1, crimson2).set(hx + 3, top - 2, gilt);
  candle(b, hx - 4, top, 5, lit, boost - 1, (ph + 1) % 8, hot, smoke);
  candle(b, hx, top - 1, 8, lit, boost + 1, ph, hot, smoke);
  candle(b, hx + 4, top, 5, lit, boost - 1, (ph + 3) % 8, hot, smoke);
}

// Mask, eye, beak and crown together. `opt`: { open, eye, ember, lit, boost, hot }
function head(b, hx, hy, opt, sw) {
  const mx = hx - 6, my = hy - 6;
  // Neck-side gorget feathers behind the mask.
  b.oval(hx - 3, hy + 4, 4, 3, ink).oval(hx - 3, hy + 4, 3, 2, teal1).set(hx - 3, hy + 4, jade);
  b.stamp(mx, my, MASK, MASK_PAL);
  // Brow gilt line and cheek crack.
  b.line(mx + 4, my + 3, mx + 8, my + 2, brass2).line(mx + 8, my + 2, mx + 10, my + 4, brass1);
  b.line(mx + 2, my + 5, mx + 4, my + 6, bone0).line(mx + 3, my + 7, mx + 5, my + 8, bone0);
  // Eye socket.
  const ex = hx + 2, ey = hy - 2;
  b.oval(ex, ey, 2.6, 2.6, ink);
  if (opt.eye === 'dim') {
    b.line(ex - 1, ey, ex + 1, ey + 1, ink, 2);
    b.set(ex - 1, ey - 1, bone0).set(ex + 1, ey - 1, bone0);
  } else if (opt.eye === 'hot') {
    b.set(ex, ey, light).set(ex - 1, ey, gilt).set(ex + 1, ey, fire).set(ex, ey - 1, gilt).set(ex, ey + 1, fire);
    b.set(ex - 1, ey - 1, light).set(ex + 1, ey - 1, ember);
    if (opt.ember === 'hot') b.line(ex + 2, ey - 1, ex + 4, ey - 2, fire).set(ex + 3, ey - 1, gilt);
  } else {
    b.oval(ex, ey, 1.4, 1.4, brass2).set(ex - 1, ey - 1, light).set(ex, ey - 1, gilt).set(ex - 1, ey, gilt).set(ex, ey, brass2);
  }
  // Slight crimson tear-mark under the socket while awake.
  if (opt.eye !== 'dim') b.set(ex + 1, ey + 3, crimson1).set(ex, ey + 4, crimson0);
  beak(b, hx, hy, opt.open, opt.hot, sw);
  crown(b, hx, hy, opt.lit, opt.boost, opt.hot, sw, opt.smoke || 0);
}

// --- composition --------------------------------------------------------------------------------
function neck(b, x0, y0, x1, y1, sw) {
  const mx = Math.round((x0 + x1) / 2) - 2, my = Math.round((y0 + y1) / 2);
  b.line(x0, y0, mx, my, ink, 7).line(mx, my, x1, y1, ink, 6);
  b.line(x0, y0, mx, my, indigo1, 5).line(mx, my, x1, y1, indigo1, 4);
  b.line(x0 - 1, y0, mx - 1, my, teal1, 3).line(mx - 1, my, x1 - 1, y1, teal1, 2);
  b.line(x0 - 2, y0, mx - 2, my, teal2, 1).line(mx - 2, my, x1 - 2, y1, teal2, 1);
  for (let k = 1; k <= 3; k++) {
    const t = k / 4, x = Math.round(x0 + (x1 - x0) * t + (t - 0.5) * 2), y = Math.round(y0 + (y1 - y0) * t);
    b.set(x - 1, y, jade).set(x, y + 1, teal2).set(x - 1, y + 2, indigo2);
  }
  // Gold torc at the neck base.
  b.oval(x0, y0, 4.5, 2.2, ink).oval(x0, y0, 3.5, 1.4, brass1).set(x0 - 1, y0 - 1, gilt).set(x0 + 1, y0, brass0);
}

function buildFrame(state, i) {
  return paint(W, H, (b) => {
    const sw = wave[i];
    if (state === 'watch') {
      foldedTrain(b, wave[(i + 3) % 8], false);
      legs(b, 58, 0);
      torsoBase(b, 58, 62, i);
      wing(b, 58, 62, 0, sw);
      reliquary(b, 58, 62, 'calm', i);
      mantle(b, 58, 62);
      neck(b, 62, 50, 66, 37, sw);
      head(b, 69, 32 + (sw > 0 ? 1 : 0), { open: 0, eye: 'calm', ember: 'calm', lit: true, boost: 0, hot: false }, i);
    } else if (state === 'spread') {
      const o = OPEN[i], dx = -Math.round(o * 1.5), sag = Math.round(o * 2);
      openFan(b, o, o >= 0.88, i);
      legs(b, 58, sag);
      torsoBase(b, 58 + dx, 62 + sag, i);
      wing(b, 58 + dx, 62 + sag, o, sw);
      reliquary(b, 58 + dx, 62 + sag, o > 0.6 ? 'hot' : 'calm', i);
      mantle(b, 58 + dx, 62 + sag);
      neck(b, 62 + dx, 50 + sag, 66 + dx, 37 + sag, sw);
      head(b, 69 + dx, 32 - Math.round(o * 1.5) + sag + (sw > 0 ? 1 : 0), {
        open: o > 0.55 ? 1 : 0, eye: o > 0.6 ? 'hot' : 'calm', ember: o > 0.6 ? 'hot' : 'calm',
        lit: true, boost: Math.round(o * 2), hot: o > 0.5,
      }, i);
    } else if (state === 'release') {
      const dx = [-1, -2, -2, -1, 0, 0, 0, 0][i], bob = [0, 0, 1, 1, 0, 0, -1, 0][i];
      openFan(b, 1, true, i);
      legs(b, 58, 1);
      torsoBase(b, 58 + dx, 63, i);
      wing(b, 58 + dx, 63, 1.2, sw);
      reliquary(b, 58 + dx, 63, 'hot', i);
      mantle(b, 58 + dx, 63);
      neck(b, 62 + dx, 51, 67 + dx, 38 + bob, sw);
      head(b, 72 + dx, 32 + bob, {
        open: [4, 4, 4, 3, 3, 2, 2, 1][i], eye: 'hot', ember: 'hot', lit: true, boost: 3, hot: true,
      }, i);
    } else {
      // spent: the fan wilts to the floor, the body sags and the crown smokes.
      droopFan(b, i);
      legs(b, 58, 3);
      torsoBase(b, 58, 65, i);
      wing(b, 58, 65, -1.1, sw);
      reliquary(b, 58, 65, 'dim', i);
      mantle(b, 58, 65);
      neck(b, 62, 53, 68, 44, sw);
      head(b, 71 + (wave[i] > 1 ? 1 : 0), 40 + (wave[i] > 0 ? 1 : 0), {
        open: 1, eye: 'dim', ember: 'dim', lit: false, boost: 0, hot: false, smoke: 1 + i * 0.25,
      }, i);
      // a couple of shed feathers settling
      const kx = 30 - i * 2, ky = 70 + Math.min(8, i);
      b.line(kx, ky, kx + 4, ky + 2, ink, 2).line(kx, ky, kx + 4, ky + 2, indigo2).set(kx + 4, ky + 2, brass2);
      const kx2 = 82 + (i % 3), ky2 = 75 + Math.min(5, i);
      b.line(kx2, ky2, kx2 + 3, ky2 - 2, ink, 2).line(kx2, ky2, kx2 + 3, ky2 - 2, teal2).set(kx2 + 3, ky2 - 2, jade);
    }
  }).outline(ink).canvas();
}

const cache = new Map();
export function peacockSprite(state, i) {
  const st = state || 'watch';
  const idx = ((i | 0) % 8 + 8) % 8;
  const key = st + idx;
  if (!cache.has(key)) cache.set(key, buildFrame(st, idx));
  return cache.get(key);
}

// --- quill projectile (24 x 10, 4 frames, hostile and returned ice variant) -----------------------
function quillFrame(idx, returned) {
  const c = returned
    ? { dark: '#1e3a52', body: '#2c7da0', hi: '#62d4e0', ice: '#88fffa', bright: '#e0ffff', white: '#ffffff' }
    : { dark: indigo1, body: indigo2, hi: teal2, ice: jade, bright: brass2, white: light };
  const w0 = idx % 4 < 2 ? 1 : -1;
  return paint(24, 10, (b) => {
    // trailing plume streamers on the left
    b.poly([1, 5 + w0, 5, 3, 8, 4, 8, 7, 5, 7, 3, 6 + w0], c.dark);
    b.line(2, 5 + w0, 7, 5, c.hi).line(3, 5 - w0, 7, 6, c.ice);
    // shaft
    b.line(5, 5, 18, 5, ink, 3).line(5, 5, 18, 5, c.body, 1).line(6, 4, 16, 4, c.hi);
    // ocellus eye
    b.oval(13, 5, 4.2, 4.2, ink).oval(13, 5, 3.4, 3.4, c.bright);
    b.oval(13, 5, 2.4, 2.4, returned ? c.hi : crimson1).oval(13, 5, 1.3, 1.3, ink);
    b.set(12, 4, c.white).set(13, 4, returned ? c.ice : gilt);
    // forward barbed tip
    b.poly([17, 3, 22, 5, 17, 7, 18, 5], ink);
    b.poly([18, 4, 21, 5, 18, 6], c.bright);
    b.line(19, 5, 21, 5, c.white);
    if (idx % 2) { b.set(9, 3, c.ice); b.set(9, 7, c.hi); }
    b.line(10, 3, 12, 4, c.hi).line(10, 7, 12, 6, c.dark);
  }).outline(ink).canvas();
}

let quillImgs = null;
onInit(() => {
  if (!quillImgs) {
    quillImgs = {
      enemy: [0, 1, 2, 3].map((i) => quillFrame(i, false)),
      returned: [0, 1, 2, 3].map((i) => quillFrame(i, true)),
    };
  }
  FRAMES.wk_peacock_quill = quillImgs.enemy;
  FRAMES.wk_peacock_quill_returned = quillImgs.returned;
});

// --- render hooks -------------------------------------------------------------------------------
FOES.wk_peacock = (g, e) => {
  let st = e.state || 'watch';
  if (e.stunT > 0 || e.grabbed) st = 'spent';
  let idx;
  if (ENV_OPTS.reduceMotion) {
    idx = st === 'spread' ? 7 : st === 'release' ? 2 : st === 'spent' ? 2 : 0;
  } else if (st === 'spread') {
    idx = Math.min(7, Math.max(0, Math.floor((e.t / PEACOCK_SPREAD) * 8)));
  } else if (st === 'release') {
    idx = Math.min(7, Math.max(0, Math.floor((e.t / PEACOCK_RELEASE) * 8)));
  } else if (st === 'spent') {
    idx = Math.min(7, Math.max(0, Math.floor((e.t / PEACOCK_SPENT) * 8)));
  } else {
    idx = Math.floor(e.animT * 6) % 8;
  }
  const cx = Math.round(e.x + e.w / 2), bottom = Math.round(e.y + e.h);
  put(g, peacockSprite(st, idx), cx, bottom, e.dir < 0, X, Y);
  if (e.hurtT > 0) for (const d of [-1, 1]) cord(g, P.m, cx + d * 9, bottom - 30, cx + d * 4, bottom - 24);
  return true;
};

// World-space telegraph: the five locked quill lanes fanning from the beak muzzle along e.aim.
// Drawn over any body art (custom reskins included) so the warning can never be hidden.
FOES.wk_peacock.warning = (g, e) => {
  if (e.state !== 'spread' || e.stunT > 0 || e.grabbed) return;
  const k = Math.min(1, Math.max(0, e.t / PEACOCK_SPREAD));
  const d = e.dir || 1;
  const mx = typeof e.muzzleX === 'number' ? e.muzzleX : e.x + e.w / 2 + d * PEACOCK_MUZZLE.forward;
  const my = typeof e.muzzleY === 'number' ? e.muzzleY : e.y + e.h - PEACOCK_MUZZLE.up;
  const aim = typeof e.aim === 'number' ? e.aim : d > 0 ? 0 : Math.PI;
  const len = 30 + 165 * k;
  const pulse = ENV_OPTS.reduceMotion ? 0 : Math.floor(e.t * 22) % 8;
  g.save();
  g.lineCap = 'butt';
  for (const off of PEACOCK_FAN) {
    const a = aim + off, ux = Math.cos(a), uy = Math.sin(a);
    g.strokeStyle = 'rgba(13,12,28,0.68)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(mx, my); g.lineTo(mx + ux * len, my + uy * len); g.stroke();
    g.strokeStyle = off === 0 ? '#fffbd5' : '#ffca42';
    g.lineWidth = 1;
    for (let s = (ENV_OPTS.reduceMotion ? 0 : pulse) + 3; s < len - 4; s += 12) {
      const e1 = Math.min(len - 3, s + 7);
      g.beginPath(); g.moveTo(mx + ux * s, my + uy * s); g.lineTo(mx + ux * e1, my + uy * e1); g.stroke();
    }
    const tx = Math.round(mx + ux * len), ty = Math.round(my + uy * len);
    box(g, '#141428', tx - 3, ty - 3, 7, 7);
    box(g, k >= 0.88 ? '#ffca42' : '#ad723b', tx - 2, ty - 2, 5, 5);
    box(g, k >= 0.88 ? '#ff4c26' : '#9c2640', tx - 1, ty - 1, 3, 3);
    box(g, '#fffbd5', tx, ty, 1, 1);
  }
  // Lock ring at the muzzle.
  const rx = Math.round(mx), ry = Math.round(my);
  box(g, '#141428', rx - 4, ry - 4, 9, 1); box(g, '#141428', rx - 4, ry + 4, 9, 1);
  box(g, '#141428', rx - 4, ry - 3, 1, 7); box(g, '#141428', rx + 4, ry - 3, 1, 7);
  box(g, '#ffca42', rx - 3, ry - 4, 7, 1); box(g, '#ffca42', rx - 3, ry + 4, 7, 1);
  box(g, '#ffca42', rx - 4, ry - 3, 1, 7); box(g, '#ffca42', rx + 4, ry - 3, 1, 7);
  g.restore();
};

FOES.wk_peacock.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.55) return true;
  const k = deadT / 0.55;
  const img = peacockSprite('spent', 2);
  const left = Math.round(e.x + e.w / 2) - X, top = Math.round(e.y + e.h) - Y;
  g.save();
  g.globalAlpha *= Math.max(0, 1 - k * k);
  for (let j = 0; j < 26; j++) {
    const fall = ENV_OPTS.reduceMotion ? 0 : Math.round(k * k * (6 + (j % 5)) * 3);
    g.drawImage(img, j * 4, 0, 4, H, left + j * 4, top + fall, 4, H);
  }
  // loose eye-feathers tumbling outward
  const cx = Math.round(e.x + e.w / 2), cy = Math.round(e.y + e.h / 2);
  const cols = ['#2f9389', '#63c7a3', '#ebad48', '#9c2640', '#fffbd5'];
  for (let n = 0; n < 7; n++) {
    const a = -Math.PI * 0.85 + n * 0.42;
    const r = 8 + k * (26 + (n % 3) * 10);
    const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r + (ENV_OPTS.reduceMotion ? 0 : k * k * 16);
    box(g, '#171931', px - 2, py - 2, 5, 2);
    box(g, cols[n % cols.length], px - 1, py - 2, 3, 1);
    box(g, '#fffbd5', px + 1, py - 1, 1, 1);
  }
  g.restore();
  return true;
};
