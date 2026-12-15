// The Pall Worm (wk_pall, glyph W). A grave-worm that swims under the sorting floor with a
// coffin's stone lid on its back. At rest it is a low grave slab with one hot seam and a tail
// curling out behind. When it feels footsteps it sinks; the lid's carved ridge cuts along under
// the floor to where you stood; the floor cracks there; then it erupts: brass ring-mouth open
// and hot, the lid thrown back. Stuck half out, the ember dies and the body sags: that is the
// opening. Only the eruption (state `rise`) strikes.
import { FOES } from '../actors.js';
import { paint, P, put, cord, box } from '../astra/cast.js';
import { ENV_OPTS } from '../../../env/env.js';

const ink = '#171931',
  slag = '#292135', slate = '#47415a', ash = '#82768b', pale = '#b3a8b8',
  bone = '#e4c194', shadow = '#936054', ivory = '#fff0c6',
  rust = '#633039', bronze = '#ad633a', gilt = '#ebac52', light = '#ffdf89',
  gold = '#ffca42', deep = '#1d1b29';

const W = 96, H = 88, X = 48, Y = 70;
const beat = [0, 1, 2, 1, 0, -1, -2, -1];

// A point on the lid: `px` along the slab from its hinge, `py` across it (negative = the lid's
// face, positive = its underside), turned `a` radians up and back around the hinge.
function along(hx, hy, a, px, py) {
  const c = Math.cos(a), s = Math.sin(a);
  return [hx + px * c + py * s, hy - px * s + py * c];
}

// The coffin lid: a heavy beveled stone slab, chiselled name dashes in gold, a brass ring boss
// near the hinge, a split notch bitten out of the far end. Its lit edge faces whoever reads it.
function lid(b, hx, hy, a, lit) {
  const L = 40, T = 11;
  const p = (px, py) => along(hx, hy, a, px, py);
  const quad = (c, x0, y0, x1, y1, x2, y2, x3, y3) => b.poly([...p(x0, y0), ...p(x1, y1), ...p(x2, y2), ...p(x3, y3)], c);
  quad(slate, 0, 0, L, 0, L - 3, -T, 2, -T);              // slab body
  quad(slag, 0, 0, L, 0, L - 2, -2, 2, -2);               // shadowed underside edge
  quad(ash, 2, -T, L - 3, -T, L - 2, -T + 2, 4, -T + 2);  // lit chamfer along the top
  quad(pale, 8, -T, 20, -T, 20, -T + 1, 9, -T + 1);       // worn bright stretch of stone
  quad(ink, 2, -T + 4, L - 4, -T + 4, L - 4, -T + 5, 2, -T + 5); // the chiselled groove
  // Carved epitaph dashes and the brass boss ring, laid along the slab.
  for (let j = 0; j < 5; j++) {
    const px = 15 + j * 4, py = -Math.round(T / 2) - (j % 2);
    const [x0, y0] = p(px, py), [x1, y1] = p(px + 2, py);
    b.line(x0, y0, x1, y1, j < 3 ? gilt : gold);
  }
  {
    // A raised skull boss let into the lid near its hinge.
    const [cx, cy] = p(9, -6);
    b.oval(cx, cy, 4, 4, ink).oval(cx, cy, 3, 3, bronze);
    b.set(cx - 1, cy, ink).set(cx + 1, cy, ink).set(cx, cy + 2, ash);
    b.set(cx - 2, cy - 2, gilt).set(cx, cy + 1, lit ? P.f : gold);
    const [c2, d2] = p(L - 6, -6);
    b.set(c2, d2, ash).set(c2 - 1, d2 + 1, deep);
  }
  // The bitten notch at the lid's foot.
  {
    const [nx, ny] = p(L - 1, -3), [mx, my] = p(L - 5, -T + 1);
    b.line(nx, ny, mx, my, ink);
  }
  // The pivot: a bronze hinge block at the slab's head, so the lid reads as bolted to the body.
  b.rect(hx - 3, hy - 6, 7, 6, ink);
  b.rect(hx - 2, hy - 5, 5, 4, bronze).set(hx - 2, hy - 5, gilt).set(hx + 1, hy - 2, rust).set(hx, hy - 3, light);
}

// The body column: a chain of pale wax-bone plates rising `len` px out of the floor, with the
// brass dorsal seam and the short ribs that hold them.
function column(b, cx, floorY, len, sag, i, hot) {
  const n = 6, pts = [];
  for (let j = 0; j < n; j++) {
    const k = (j + 0.5) / n;
    const y = Math.round(floorY - len * k);
    const x = Math.round(cx + Math.sin(k * 2.1 + i * 0.35) * 1.7 + sag * 4 * k * k);
    pts.push([x, y]);
    const rx = Math.round(11 - k * 3), ry = 4.6;
    b.oval(x, y, rx + 1, ry + 1, ink);
    b.oval(x, y, rx, ry, shadow);
    b.oval(x - 1, y - 1, rx, ry - 1, bone);
    b.oval(x - 2, y - 1, rx - 4, ry - 2, ivory);
    // Ribs: two short shadow lines per plate, breaking the pale mass.
    b.line(x - rx + 3, y + 1, x - rx + 7, y + 2, shadow);
    b.line(x + rx - 6, y + 1, x + rx - 2, y + 2, shadow);
    b.set(x + rx - 1, y + 1, shadow).set(x - rx + 2, y - 2, ivory);
    if (hot && j % 2 === 1) b.set(x + rx - 3, y, gold);
  }
  // The dorsal seam: stone studs down the front of the column.
  for (let j = 0; j < n; j++) {
    const [x, y] = pts[j];
    b.set(x + 2, y - 2, j % 2 ? bronze : gold);
  }
  const k = 1, topY = Math.round(floorY - len * k), topX = Math.round(cx + Math.sin(k * 2.1 + i * 0.35) * 1.7 + sag * 4);
  return [topX, topY];
}

// The head: a brass lamp-ring mouth with stone teeth, two brass feelers and a hot core.
function head(b, x, y, gape, hot, i) {
  const rx = 10, ry = 5 + Math.round(gape * 5);
  // Feelers: bent brass rods rising and leaning out, tipped with an ember when awake.
  for (const d of [-1, 1]) {
    const sway = beat[(i + (d > 0 ? 2 : 6)) % 8];
    const ey = y - ry - 10 - (sway > 0 ? 1 : 0), ex = x + d * (7 + Math.abs(sway));
    b.line(x + d * 4, y - ry + 1, x + d * 7, y - ry - 4, ink, 3);
    b.line(x + d * 4, y - ry + 1, x + d * 7, y - ry - 4, bronze, 2);
    b.line(x + d * 7, y - ry - 4, ex, ey, ink, 3);
    b.line(x + d * 7, y - ry - 4, ex, ey, gilt, 2);
    b.set(ex, ey, hot ? P.m : gilt).set(ex, ey + 1, hot ? P.f : rust);
  }
  // Brow: a slate hood-plate riveted over the ring.
  b.poly([x - 9, y - ry + 1, x + 9, y - ry + 1, x + 6, y - ry - 3, x - 6, y - ry - 3], ink);
  b.poly([x - 8, y - ry, x + 8, y - ry, x + 5, y - ry - 2, x - 5, y - ry - 2], slate);
  b.line(x - 6, y - ry - 2, x + 5, y - ry - 2, ash).set(x - 6, y - ry, gold).set(x + 6, y - ry, gold);
  // The brass ring.
  b.oval(x, y, rx + 1, ry + 1, ink);
  b.oval(x, y, rx, ry, bronze);
  b.oval(x - 1, y - 1, rx - 2, ry - 1, gilt, true);
  b.oval(x, y, rx - 3, Math.max(2, ry - 3), deep);
  // Stone teeth round the bore.
  for (let t = 0; t < 8; t++) {
    const a = (t / 8) * Math.PI * 2 + 0.2;
    const px = x + Math.cos(a) * (rx - 2), py = y + Math.sin(a) * (ry - 1);
    const qx = x + Math.cos(a) * (rx - 5), qy = y + Math.sin(a) * Math.max(1, ry - 3);
    b.line(px, py, qx, qy, bone);
  }
  b.set(x - rx + 3, y - ry + 1, bone).set(x + rx - 3, y - ry + 1, ivory);
  // The core: the bright mark that tells the player where the danger is.
  if (hot) {
    b.oval(x, y, 4, Math.min(ry - 2, 4), P.f);
    b.oval(x, y, 2, Math.min(ry - 3, 2), gold);
    b.rect(x, y - 1, 1, 2, ivory);
  } else {
    b.oval(x, y, 2, Math.min(ry - 3, 2), rust).set(x, y, gilt);
  }
}

// The tail curling out behind the hinge, with two links of the broken grave-chain.
function tail(b, hx, floorY, i, lift) {
  let px = hx + 2, py = floorY - 4;
  for (let j = 1; j <= 4; j++) {
    const tx = hx - 2 - j * 4, ty = Math.round(floorY - 4 - j * 1.4 - Math.sin(j * 0.7 + i * 0.5) * 1.2 - lift * j * 0.4);
    b.line(px, py, tx, ty, ink, 4);
    b.line(px, py, tx, ty, j % 2 ? bone : shadow, 2);
    b.set(tx, ty - 1, ivory);
    px = tx; py = ty;
  }
  for (let j = 0; j < 3; j++) b.set(px - 2 - j * 2, py + 2 + (j % 2) * 2, j % 2 ? bronze : gold);
}

// A low mound of floor stone and the clamped lid: the resting pose, and the sink into the floor.
function mound(b, cx, floorY, close, i) {
  const breath = beat[i];
  const a = 0.24 - close * 0.24, drop = Math.round(close * 5);
  const hx = cx - 20, hy = floorY - 1 + drop;
  tail(b, hx, floorY, i, close);
  // Two kerb stones: the grave's low lip, broken in the middle where the lid lifts.
  for (const d of [-1, 1]) {
    const kx = cx + d * 23;
    b.rect(kx - 3, floorY - 4, 7, 4, ink);
    b.rect(kx - 2, floorY - 4, 5, 3, slate).set(kx - 2, floorY - 4, ash).set(kx + 1, floorY - 3, slag);
  }
  // A little of the pale body shows in the seam under the lid's foot while it is open.
  const seam = Math.round((1 - close) * 4);
  if (seam > 1) {
    b.poly([hx + 24, hy - seam, hx + 41, hy - seam - 1, hx + 39, hy + 1, hx + 22, hy + 1], deep);
    b.line(hx + 27, hy - 1, hx + 37, hy - 2, close < 0.5 ? P.f : rust);
    if (close < 0.25) b.set(hx + 31, hy - 2, P.m);
    b.line(hx + 26, hy - 2, hx + 36, hy - 3, close < 0.5 ? gold : rust);
  }
  // Dust coughed up round the hinge as it clamps shut.
  if (close > 0.15) {
    for (let j = 0; j < 4; j++) {
      const d = Math.round(2 + close * (5 + j * 3));
      b.set(cx - 16 + j * 9, floorY - 1 - Math.round(close * (2 + j % 3) + breath * 0.4), j % 2 ? ash : pale);
      b.set(cx - 20 - d, floorY - 1 - (j % 2), ash);
    }
  }
  lid(b, hx, hy - 1 - Math.round(breath * 0.9 * (1 - close)), a, close < 0.5);
  // A sliver of light under the lifted lip.
  if (close < 0.4) b.set(hx + 38, floorY - 3, P.f).set(hx + 36, floorY - 3, gold);
  // It breathes: grave-damp steam off the seam on the inhale, and the ember under the lid flaring.
  if (close < 0.25 && breath >= 1) {
    for (let j = 0; j < 3; j++) {
      const sx = hx + 29 + j * 3, sy = hy - 5 - breath - j * 2;
      b.set(sx, sy, j === 0 ? pale : ash);
      if (j === 2) b.set(sx, sy - 1, pale);
    }
    if (breath === 2) b.set(hx + 31, hy - 2, P.m);
  }
}

// The buried crest: the lid's broken, toothed ridge cutting through the floor. It rises as the
// worm arrives (`rise`), so at the mark it stands and listens, with one hot ember on top.
function crest(b, cx, floorY, i, rise, moving) {
  const bob = moving ? beat[i] * 0.5 : 0;
  const h = Math.round(9 + 9 * rise + bob), y = floorY;
  // The cut the ridge makes in the floor.
  b.poly([cx - 18, y, cx - 14, y - 4, cx + 15, y - 4, cx + 19, y], deep);
  b.line(cx - 15, y - 1, cx + 15, y - 1, slag);
  b.line(cx - 12, y - 1, cx + 12, y - 1, moving ? ash : pale);
  // The stone fin: a heavy slab end tipped forward, three teeth along its leading edge.
  b.poly([cx - 16, y, cx - 13, y - 5, cx - 6, y - h + 2, cx + 2, y - h, cx + 8, y - h + 4, cx + 14, y - 6, cx + 17, y], slate);
  b.poly([cx - 12, y - 1, cx - 9, y - 5, cx - 4, y - h + 4, cx + 1, y - h + 2, cx + 5, y - h + 6, cx + 9, y - 7, cx + 12, y - 1], ash);
  b.line(cx - 10, y - 2, cx - 4, y - h + 5, pale).line(cx + 1, y - h + 2, cx + 6, y - h + 5, pale);
  b.line(cx + 12, y - 2, cx - 2, y - h + 3, ink);
  for (let j = 0; j < 3; j++) {
    const tx = cx - 8 + j * 7, ty = y - Math.round(h * (j === 1 ? 0.92 : 0.7));
    b.line(tx, ty, tx + 2, ty - 3, bone);
  }
  // Gold name-dashes sliding over the ridge as it travels; the point where it listens burns.
  const slide = moving ? i % 4 : 0;
  for (let j = 0; j < 3; j++) {
    const dx = cx - 8 + ((j * 6 + slide) % 17);
    b.set(dx, y - 6 - Math.round((dx > cx - 3 && dx < cx + 5 ? 3 : 0) + rise * 2), rise > 0.5 ? gold : gilt);
  }
  if (rise > 0.5) {
    b.set(cx + 4, y - h - 2, P.f).set(cx + 5, y - h - 3, P.m).set(cx + 3, y - h - 1, gold);
  }
}

// The eruption: the lid thrown back on its hinge, the column out, the ring-mouth open.
function erupt(b, cx, floorY, ext, gape, hot, i, sag) {
  const len = 46 * ext;
  const hx = cx - 18;
  lid(b, hx, floorY - 1, 0.2 + ext * 1.65, hot);
  // A dark hole where it breaks the floor.
  const gap = Math.round(6 + 8 * ext);
  b.poly([cx - gap - 3, floorY, cx - gap, floorY - 3, cx + gap, floorY - 3, cx + gap + 3, floorY], deep);
  b.line(cx - gap + 2, floorY - 1, cx + gap - 2, floorY - 1, P.f);
  const [tx, ty] = column(b, cx, floorY, len, sag, i, hot);
  if (ext > 0.28) head(b, tx, Math.round(ty - 8), gape, hot, i);
}

function pallFrame(state, i) {
  return paint(W, H, b => {
    const cx = X, floorY = Y;
    if (state === 'watch') {
      mound(b, cx, floorY, 0, i);
    } else if (state === 'sink') {
      mound(b, cx, floorY, (i + 1) / 8, i);
    } else if (state === 'back') {
      mound(b, cx, floorY, 1 - (i + 1) / 8, i);
    } else if (state === 'hunt') {
      crest(b, cx, floorY, i, 0.34, true);
    } else if (state === 'mark') {
      crest(b, cx, floorY, i, Math.min(1, 0.35 + (i + 1) * 0.09), false);
    } else if (state === 'rise') {
      const k = (i + 1) / 8;
      erupt(b, cx, floorY, k, k, true, i, 0);
    } else if (state === 'open') {
      const hot = i < 3, sag = Math.min(1, i / 7);
      erupt(b, cx, floorY, 1, 0.35 + sag * 0.65, hot, i, sag * 0.6);
    } else if (state === 'spit') {
      // Rearing back to spit: the column leans away, the ring-mouth wide and hot.
      erupt(b, cx, floorY, 1, 0.85, true, i, -0.18 - 0.08 * (i % 2));
    }
  }).outline(ink).canvas();
}

const frames = new Map();
export function pallSprite(state, i) {
  const key = state + i;
  if (!frames.has(key)) frames.set(key, pallFrame(state, i));
  return frames.get(key);
}

// The live draw hook (registered by js/works/art/actors/index.js → foes-extra.js behavior):
// dust behind a travelling crest, the heat at the cut, and the hurt-cross.
FOES.wk_pall = (g, e) => {
  const state = e.state, still = ENV_OPTS.reduceMotion;
  const x = Math.round(e.x + e.w / 2), y = Math.round(e.floorY ?? e.y + e.h);
  let i = 0;
  if (!still) {
    if (state === 'rise') i = Math.min(7, Math.floor(e.t * 34));
    else if (state === 'sink') i = Math.min(7, Math.floor(e.t * 32));
    else if (state === 'back') i = Math.min(7, Math.floor(e.t * 26));
    else if (state === 'open') i = Math.min(7, Math.floor(e.t * 13)); // the ember cools once, over the whole state
    else if (state === 'spit') i = Math.floor(e.t * 16) % 8;
    else if (state === 'mark') i = Math.floor(e.animT * 20) % 8;
    else if (state === 'hunt') i = Math.floor(e.animT * 18) % 8;
    else i = Math.floor(e.animT * 9) % 8; // the resting slab breathes
  }
  // Dust streaming off a travelling crest, and the cut glowing under it.
  if (state === 'hunt' || state === 'mark') {
    for (let j = 0; j < 6; j++) {
      const u = (j * 9 + (still ? 0 : Math.floor(e.animT * 90))) % 34;
      const px = x - e.dir * (8 + u), py = y - 1 - ((j * 3 + u) % 5);
      const c = j % 3 === 0 ? pale : j % 3 === 1 ? ash : slate;
      box(g, c, px, py, 2, j % 2 ? 1 : 2);
    }
    if (!still && state === 'hunt') box(g, P.f, x - e.dir * 10, y - 2, 2, 1);
  }
  // The spit: a hot flare in the ring-mouth as each ember leaves.
  if (state === 'spit' && !still && (e.embers || 0) < 2) {
    const flare = Math.max(0, 1 - Math.abs(e.t - [0.1, 0.28][e.embers || 0]) * 6);
    if (flare > 0) {
      box(g, P.m, x - 2, y - 30, 5, 4);
      box(g, P.f, x - 1, y - 29, 3, 2);
    }
  }
  put(g, pallSprite(state, i), x, y, e.dir < 0, X, Y);
  if (e.hurtT > 0) {
    for (const d of [-1, 1]) {
      cord(g, P.m, x + d * 4, y - 20, x + d * 11, y - 24);
      cord(g, P.m, x + d * 4, y - 16, x + d * 11, y - 11);
    }
  }
  return true;
};

// World-space telegraph: the floor cracks at the locked spot and stones jump before it breaks.
FOES.wk_pall.warning = (g, e) => {
  if (e.state !== 'mark') return; // in the rise the eruption itself is the warning: no crack needed
  const k = Math.min(1, e.t / Math.max(0.01, e.markT || 0.34));
  const x = Math.round(e.markX), y = Math.round(e.targetY);
  const reach = Math.round(4 + 16 * k);
  for (let d = -1; d <= 1; d += 2) {
    // A jagged crack running out along the floor from the locked spot.
    cord(g, ink, x, y - 2, x + d * reach, y - 2, 2);
    cord(g, k > 0.55 ? gold : P.f, x + d * 2, y - 2, x + d * reach, y - 2, 1);
    cord(g, ink, x + d * (reach - 6), y - 2, x + d * (reach + 2), y - 5, 1);
    // Outward chevrons: the floor on both sides is giving way.
    const cx = x + d * Math.round(reach + 5 + 4 * k);
    cord(g, ink, cx, y - 9, cx + d * 5, y - 5, 3);
    cord(g, P.m, cx, y - 9, cx + d * 5, y - 5, 1);
  }
  // Stones and embers hopping off the crack.
  if (!ENV_OPTS.reduceMotion) {
    for (let j = 0; j < 5; j++) {
      const ph = (e.t * 6 + j * 0.37) % 1, px = x - 12 + j * 6, h = Math.round(4 + 7 * k);
      box(g, ink, px, y - 3 - Math.round(ph * h), 2, 2);
      box(g, j % 2 ? ash : gold, px, y - 3 - Math.round(ph * h), 1, 1);
    }
  }
  box(g, P.m, x - 1, y - 4 - Math.round(3 * k), 3, 2);
};

FOES.wk_pall.dead = (g, e, world, t, { deadT }) => {
  if (deadT >= 0.55) return true;
  const k = deadT / 0.55, still = ENV_OPTS.reduceMotion;
  const x = Math.round(e.x + e.w / 2), y = Math.round(e.floorY ?? e.y + e.h);
  g.save();
  g.globalAlpha *= 1 - k * k;
  // The column breaks into falling rings; the lid settles half over the hole.
  const img = pallSprite('open', 7);
  const drop = still ? 0 : Math.round(30 * k * k);
  put(g, img, x, y + drop, e.dir < 0, X, Y);
  for (let j = 0; j < 10; j++) {
    const a = (j / 10) * Math.PI * 2, r = 6 + (still ? 8 : 20 * k);
    box(g, j % 3 === 0 ? gold : j % 3 === 1 ? bone : ash, x + Math.cos(a) * r, y - 14 - (still ? 0 : 16 * k) + Math.sin(a) * r * 0.6, 2, 2);
  }
  g.restore();
  return true;
};
