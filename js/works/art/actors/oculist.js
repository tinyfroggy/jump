// THE ASTROLABE OCULIST (wk_oculist) — self-contained 2.5D pixelship-pipeline actor art.
// Zero external dependencies, no Math.random(), deterministic presentation only.
//
// Pipeline:
//   1. Dual-layer 88x88 binary masks + material maps (bronze astrolabe wings + obsidian/bone body)
//   2. 3-4 chamfer distance transform -> bevel+dome height field -> normals, wrap diffuse,
//      concavity AO (summed-area table), rim, Blinn-Phong spec, centre ridge, Bayer-4 dithering
//   3. 2.5D height-field z-buffered banking (-28 deg .. +28 deg, 7 banked poses)
//   4. Map-cached composite canvases (plus cached milk-white hit-flash silhouettes)
//   5. Lightweight per-frame overlays: solid rotating bronze astrolabe halo, furnace vents,
//      recessed furnace-lens / exposed ice-blue cooling core, and sinuous cooling steam plumes.
import { registerActorPose } from '../../../entities/hitboxes.js';
import { makeCanvas } from '../../../core/art.js';
import { FOES, sheet, spriteSheet } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { ink, gold, milk, fire, ice } from '../../../core/palette.js';
import { clampIndex } from '../../../core/frames.js';

const SW = 88, SH = 88, SCX = 44, SCY = 44;
const BANK_COUNT = 7;
const BANK_MAX_DEG = 28;
const RAMP_STEPS = 5;

const MAT = {
  EMPTY: 0,
  HULL: 1,
  OUTLINE: 4,
  COCKPIT: 5,
  ACCENT: 6,
  NOZZLE: 7,
  GUN: 8,
  LAMP: 9,
};

const MAT_AMP = {
  [MAT.HULL]: 1.0,
  [MAT.COCKPIT]: 0.85,
  [MAT.ACCENT]: 0.80,
  [MAT.NOZZLE]: 0.90,
  [MAT.GUN]: 0.90,
  [MAT.LAMP]: 0.35,
};

// JUMP B3 palette
function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const COL = {
  ink,
  obs0: '#140f23', obs1: '#292135', obs2: '#47415a', obs3: '#685f78', obs4: '#82768b',
  brz0: '#3c1b29', brz1: '#633039', brz2: '#ad633a', brz3: '#ebac52', brz4: '#ffdf89',
  bone2: '#c59474', bone3: '#e4c194',
  tissue0: '#a72a39',
  fire,
  gold,
  milk,
  ice0: '#1a6a78', ice1: '#2fb8c4', ice2: ice, ice3: '#effffe',
};

const MILK_RGB = hex(COL.milk);

const PAL_BRONZE = {
  outline: hex(COL.ink),
  ramp: [hex(COL.brz0), hex(COL.brz1), hex(COL.brz2), hex(COL.brz3), hex(COL.brz4)],
  glow: hex(COL.fire),
  accent: hex(COL.gold),
  materials: {
    [MAT.ACCENT]: hex(COL.bone3),
    [MAT.GUN]: hex(COL.obs2),
    [MAT.COCKPIT]: hex(COL.gold),
    [MAT.NOZZLE]: hex(COL.brz1),
    [MAT.LAMP]: hex(COL.gold),
  },
};

const PAL_BRONZE_OVERHEAT = {
  outline: hex(COL.ink),
  ramp: [hex('#2d1b2c'), hex('#513344'), hex('#8a5a4e'), hex('#c49058'), hex(COL.bone3)],
  glow: hex(COL.ice2),
  accent: hex(COL.ice1),
  materials: {
    [MAT.ACCENT]: hex(COL.bone3),
    [MAT.GUN]: hex(COL.obs2),
    [MAT.COCKPIT]: hex(COL.ice2),
    [MAT.NOZZLE]: hex(COL.ice0),
    [MAT.LAMP]: hex(COL.ice2),
  },
};

const PAL_OBSIDIAN = {
  outline: hex(COL.ink),
  ramp: [hex(COL.obs0), hex(COL.obs1), hex(COL.obs2), hex(COL.obs3), hex(COL.obs4)],
  glow: hex(COL.fire),
  accent: hex(COL.gold),
  materials: {
    [MAT.ACCENT]: hex(COL.bone3),
    [MAT.GUN]: hex(COL.brz2),
    [MAT.COCKPIT]: hex(COL.fire),
    [MAT.NOZZLE]: hex(COL.brz1),
    [MAT.LAMP]: hex(COL.gold),
  },
};

const PAL_OBSIDIAN_OVERHEAT = {
  outline: hex(COL.ink),
  ramp: [hex(COL.obs0), hex(COL.obs1), hex(COL.obs2), hex(COL.obs3), hex(COL.obs4)],
  glow: hex(COL.ice2),
  accent: hex(COL.ice1),
  materials: {
    [MAT.ACCENT]: hex(COL.bone3),
    [MAT.GUN]: hex(COL.brz2),
    [MAT.COCKPIT]: hex(COL.ice2),
    [MAT.NOZZLE]: hex(COL.ice0),
    [MAT.LAMP]: hex(COL.ice2),
  },
};

// ---------------------------------------------------------------------------
// 1. Chamfer distance-field shading + Bayer-4 dithering (from pixelship/lab/shading.js)
// ---------------------------------------------------------------------------
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function clamp255(v) { v = Math.round(v); return v < 0 ? 0 : (v > 255 ? 255 : v); }

function distanceTransform(solid, W, H) {
  const d = new Float32Array(W * H);
  const INF = 1e9;
  for (let i = 0; i < W * H; i++) d[i] = solid[i] ? INF : 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (d[i] === 0) continue;
      let v = d[i];
      if (y > 0) {
        if (x > 0 && d[i - W - 1] + 4 < v) v = d[i - W - 1] + 4;
        if (d[i - W] + 3 < v) v = d[i - W] + 3;
        if (x < W - 1 && d[i - W + 1] + 4 < v) v = d[i - W + 1] + 4;
      }
      if (x > 0 && d[i - 1] + 3 < v) v = d[i - 1] + 3;
      if ((x === 0 || y === 0) && v > 3) v = 3;
      d[i] = v;
    }
  }
  for (let y = H - 1; y >= 0; y--) {
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      if (d[i] === 0) continue;
      let v = d[i];
      if (y < H - 1) {
        if (x < W - 1 && d[i + W + 1] + 4 < v) v = d[i + W + 1] + 4;
        if (d[i + W] + 3 < v) v = d[i + W] + 3;
        if (x > 0 && d[i + W - 1] + 4 < v) v = d[i + W - 1] + 4;
      }
      if (x < W - 1 && d[i + 1] + 3 < v) v = d[i + 1] + 3;
      if ((x === W - 1 || y === H - 1) && v > 3) v = 3;
      d[i] = v;
    }
  }
  for (let i = 0; i < W * H; i++) d[i] /= 3;
  return d;
}

function boxBlur(src, W, H, r) {
  if (r <= 0) return Float32Array.from(src);
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);
  const n = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        if (xx >= 0 && xx < W) s += src[y * W + xx];
      }
      tmp[y * W + x] = s / n;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) {
        const yy = y + k;
        if (yy >= 0 && yy < H) s += tmp[yy * W + x];
      }
      out[y * W + x] = s / n;
    }
  }
  return out;
}

function summedArea(field, W, H) {
  const sat = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let rowSum = 0;
    for (let x = 0; x < W; x++) {
      rowSum += field[y * W + x] ? 1 : 0;
      sat[(y + 1) * (W + 1) + (x + 1)] = sat[y * (W + 1) + (x + 1)] + rowSum;
    }
  }
  return sat;
}

function satWindow(sat, W, H, x0, y0, x1, y1) {
  x0 = clamp(x0, 0, W); y0 = clamp(y0, 0, H);
  x1 = clamp(x1, 0, W); y1 = clamp(y1, 0, H);
  const s = W + 1;
  return sat[y1 * s + x1] - sat[y0 * s + x1] - sat[y1 * s + x0] + sat[y0 * s + x0];
}

function roundProfile(u) {
  const t = 1 - u;
  return Math.sqrt(Math.max(0, 1 - t * t));
}

function shadeGrid(grid) {
  const W = grid.W, H = grid.H, N = W * H;
  const solid = grid.data;
  const mats = new Uint8Array(N);
  const steps = new Int8Array(N);
  const dist = distanceTransform(solid, W, H);

  let maxD = 0;
  for (let i = 0; i < N; i++) if (dist[i] > maxD) maxD = dist[i];
  if (maxD <= 0) maxD = 1;

  const S = Math.min(W, H);
  const T = Math.max(0.75, Math.min(0.16 * S, 0.24 * maxD));
  const z = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    if (!solid[i]) continue;
    const d = dist[i];
    z[i] = T * roundProfile(clamp(d / T, 0, 1)) + 0.75 * T * roundProfile(clamp(d / maxD, 0, 1));
  }
  const zs = boxBlur(z, W, H, Math.round(0.022 * S));

  // Light straight down the sprite's symmetry axis (azimuth 0, elevation 38 deg)
  const el = 38 * Math.PI / 180;
  const lx = 0, ly = -Math.cos(el), lz = Math.sin(el);
  const hx = lx, hy = ly, hz = lz + 1;
  const hn = Math.hypot(hx, hy, hz) || 1;
  const hxn = hx / hn, hyn = hy / hn, hzn = hz / hn;

  const aoR = Math.max(1, Math.round(0.13 * S));
  const sat = summedArea(solid, W, H);
  const winArea = (2 * aoR + 1) * (2 * aoR + 1);
  const rimW = Math.max(2.0, 0.07 * S);
  const cxAxis = (W - 1) / 2;
  const ridgeW = 0.055 * W;
  const slopeK = 0.5 * 0.90 * Math.sqrt(10 / T);

  const lightWrap = 0.25, ambient = 0.18, diffuse = 0.86, specStrength = 0.22, specPower = 16;
  const diffFlat = clamp((lz + lightWrap) / (1 + lightWrap), 0, 1);
  const specFlat = Math.pow(clamp(hzn, 0, 1), specPower);
  const lumFlat = ambient + diffuse * diffFlat + specStrength * specFlat;
  const gain = lumFlat > 1e-6 ? 0.48 / lumFlat : 1;
  const mid = (RAMP_STEPS - 1) / 2;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!solid[i]) continue;
      const d = dist[i];
      const zl = x > 0 ? zs[i - 1] : 0;
      const zr = x < W - 1 ? zs[i + 1] : 0;
      const zu = y > 0 ? zs[i - W] : 0;
      const zd = y < H - 1 ? zs[i + W] : 0;
      let nx = -(zr - zl) * slopeK, ny = -(zd - zu) * slopeK, nz = 1;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;

      const ndl = nx * lx + ny * ly + nz * lz;
      const diff = clamp((ndl + lightWrap) / (1 + lightWrap), 0, 1);
      const occ = satWindow(sat, W, H, x - aoR, y - aoR, x + aoR + 1, y + aoR + 1) / winArea;
      const expected = clamp(0.5 + 0.5 * (d / aoR), 0.5, 1);
      const ao = clamp((occ - expected) / 0.22, 0, 1);
      const ndr = clamp(nx * lx + ny * ly + nz * lz, 0, 1);
      const rim = Math.pow(ndr, 1.6) * clamp(1 - d / rimW, 0, 1);
      const ndh = clamp(nx * hxn + ny * hyn + nz * hzn, 0, 1);
      const spec = Math.pow(ndh, specPower);

      let ridge = 0;
      if (d >= 0.35 * T) {
        const u = (x - cxAxis) / ridgeW;
        ridge = 0.28 * Math.exp(-u * u);
      }

      let lum = ambient + diffuse * diff + 0.42 * rim + specStrength * spec + ridge - 0.65 * ao;
      lum = clamp((lum * gain - 0.5) * 1.45 + 0.5, 0, 1);

      const bm = grid.mat[i] || MAT.HULL;
      const amp = MAT_AMP[bm] != null ? MAT_AMP[bm] : 1;
      let t = mid + (lum * (RAMP_STEPS - 1) - mid) * amp;
      const bv = BAYER4[y & 3][x & 3] / 16;
      const dith = (bv - 0.5 + 0.5 / 16) * 0.38;
      steps[i] = clamp(Math.round(t + dith), 0, RAMP_STEPS - 1);
      mats[i] = bm;
    }
  }

  // Clean 1px ink outline around silhouette
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (mats[p] !== MAT.EMPTY) continue;
      if ((x > 0 && solid[p - 1]) || (x < W - 1 && solid[p + 1]) ||
          (y > 0 && solid[p - W]) || (y < H - 1 && solid[p + W])) {
        mats[p] = MAT.OUTLINE;
      }
    }
  }

  return { W, H, mats, steps, dist, rampSteps: RAMP_STEPS };
}

// ---------------------------------------------------------------------------
// 2. 2.5D height-field z-buffered banking (from pixelship/lab/bank.js)
// ---------------------------------------------------------------------------
function bankShip(ship, angle) {
  if (!angle) return { mats: ship.mats, steps: ship.steps, angle: 0 };
  const W = ship.W, H = ship.H, cx = (W - 1) / 2;
  const maxStep = ship.rampSteps - 1;
  const h = ship.dist;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const mats = new Uint8Array(W * H);
  const steps = new Int8Array(W * H);
  const zbuf = new Float32Array(W * H);
  zbuf.fill(Infinity);

  const heightScale = 1.15, lightGain = 1.1 * sin;
  function put(y, xi, z, mat, step) {
    if (xi < 0 || xi >= W) return;
    const q = y * W + xi;
    if (z >= zbuf[q]) return;
    zbuf[q] = z; mats[q] = mat; steps[q] = step;
  }

  for (let y = 0; y < H; y++) {
    let prevX = -1, prevZ = 0, prevMat = 0, prevStep = 0;
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      const mat = ship.mats[p];
      if (!mat || mat === MAT.OUTLINE) { prevX = -1; continue; }
      const dx = x - cx, hh = h[p] * heightScale;
      const xp = cx + dx * cos + hh * sin;
      const z = dx * sin - hh * cos;
      const st = clamp(Math.round(ship.steps[p] + lightGain * (dx / Math.max(1, W * 0.5))), 0, maxStep);
      if (prevX < 0) {
        put(y, Math.round(xp), z, mat, st);
      } else {
        const lo = Math.round(Math.min(prevX, xp)), hi = Math.round(Math.max(prevX, xp));
        const span = Math.max(1, hi - lo);
        for (let xi = lo; xi <= hi; xi++) {
          let u = (xi - Math.min(prevX, xp)) / span;
          if (prevX > xp) u = 1 - u;
          put(y, xi, prevZ + (z - prevZ) * u, u < 0.5 ? prevMat : mat, Math.round(prevStep + (st - prevStep) * u));
        }
      }
      prevX = xp; prevZ = z; prevMat = mat; prevStep = st;
    }
  }

  // Close 1px horizontal cracks
  for (let y = 0; y < H; y++) {
    for (let x = 1; x < W - 1; x++) {
      const p = y * W + x;
      if (mats[p] !== MAT.EMPTY) continue;
      const a = mats[p - 1], b = mats[p + 1];
      if (!a || !b || a === MAT.OUTLINE || b === MAT.OUTLINE) continue;
      mats[p] = zbuf[p - 1] <= zbuf[p + 1] ? a : b;
      steps[p] = Math.round((steps[p - 1] + steps[p + 1]) / 2);
      zbuf[p] = Math.min(zbuf[p - 1], zbuf[p + 1]);
    }
  }

  // Rebuild clean 1px ink outline
  const src = Uint8Array.from(mats);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (src[p] !== MAT.EMPTY) continue;
      if ((x > 0 && src[p - 1]) || (x < W - 1 && src[p + 1]) ||
          (y > 0 && src[p - W]) || (y < H - 1 && src[p + W])) {
        mats[p] = MAT.OUTLINE;
      }
    }
  }

  return { mats, steps, angle };
}

function bankPoses(ship) {
  const half = (BANK_COUNT - 1) / 2;
  const out = [];
  for (let i = 0; i < BANK_COUNT; i++) {
    const t = half ? (i - half) / half : 0;
    out.push(bankShip(ship, t * BANK_MAX_DEG * Math.PI / 180));
  }
  return out;
}

function colorFor(mat, step, pal) {
  if (mat === MAT.OUTLINE) return pal.outline;
  if (mat === MAT.HULL || !pal.materials || !pal.materials[mat]) {
    return pal.ramp[clamp(step, 0, pal.ramp.length - 1)];
  }
  const t = RAMP_STEPS > 1 ? step / (RAMP_STEPS - 1) : 0.5;
  const b = pal.materials[mat], k = 0.62 + 0.76 * t;
  return [clamp255(b[0] * k), clamp255(b[1] * k), clamp255(b[2] * k)];
}

// ---------------------------------------------------------------------------
// 3. Dual-layer custom Gothic masks (bronze wings + obsidian/bone ribcage)
// ---------------------------------------------------------------------------
function makeGrid() {
  return { W: SW, H: SH, data: new Uint8Array(SW * SH), mat: new Uint8Array(SW * SH) };
}

function setPx(g, x, y, v, m) {
  x = Math.round(x); y = Math.round(y);
  if (x < 2 || x >= g.W - 2 || y < 2 || y >= g.H - 2) return;
  const p = y * g.W + x;
  g.data[p] = v ? 1 : 0;
  g.mat[p] = v && m !== undefined ? m : 0;
}

function symPx(g, x, y, v, m) {
  setPx(g, x, y, v, m);
  setPx(g, (g.W - 1) - x, y, v, m);
}

function fillPoly(g, pts, v, m, symmetric) {
  let minY = g.H, maxY = 0;
  for (let i = 0; i < pts.length; i += 2) {
    if (pts[i + 1] < minY) minY = pts[i + 1];
    if (pts[i + 1] > maxY) maxY = pts[i + 1];
  }
  minY = Math.max(2, Math.floor(minY));
  maxY = Math.min(g.H - 3, Math.ceil(maxY));
  for (let y = minY; y <= maxY; y++) {
    const xs = [];
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      const x1 = pts[j], y1 = pts[j + 1], x2 = pts[i], y2 = pts[i + 1];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k < xs.length; k += 2) {
      const x0 = Math.floor(xs[k]), x1 = Math.ceil(xs[k + 1]);
      for (let x = x0; x <= x1; x++) {
        if (symmetric) symPx(g, x, y, v, m);
        else setPx(g, x, y, v, m);
      }
    }
  }
}

function fillEllipse(g, cx, cy, rx, ry, v, m, symmetric) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / Math.max(0.5, rx);
      const dy = (y - cy) / Math.max(0.5, ry);
      if (dx * dx + dy * dy <= 1.0) {
        if (symmetric) symPx(g, x, y, v, m);
        else setPx(g, x, y, v, m);
      }
    }
  }
}

function fillThickLine(g, x0, y0, x1, y1, r, v, m, symmetric) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fillEllipse(g, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, v, m, symmetric);
  }
}

// The sheet state/frame the Oculist draws (shared with the combat hurtbox, hitboxes.js): body
// pose family (hover/warn/attack/recover) and the banked frame 0..6.
export function oculistPose(e) {
  const rawState = e.stunT > 0 || e.grabbed ? 'recover' : (e.state || 'hover');
  const bank = Number.isFinite(e.bank) ? clamp(e.bank, -1, 1) : 0;
  return { rawState, state: normalizeState(rawState), bank, frame: clampIndex(Math.round(3 + bank * 3), BANK_COUNT) };
}
function normalizeState(state) {
  if (state === 'warn' || state === 'warning' || state === 'dash' || state === 'pulseWind') return 'warn';
  if (state === 'attack' || state === 'commit' || state === 'volleyWind' || state === 'volley' || state === 'pulse') return 'attack';
  if (state === 'recover' || state === 'recovery') return 'recover';
  return 'hover';
}

const POSE_SHIPS = new Map();

function getPoseShips(state) {
  const key = normalizeState(state);
  let pair = POSE_SHIPS.get(key);
  if (pair) return pair;

  const wGrid = makeGrid();
  const bGrid = makeGrid();

  // --- BODY (Obsidian Reliquary + Carved Bone Ribs) ---
  if (key === 'recover') {
    fillPoly(bGrid, [44, 15, 48, 22, 46, 28, 42, 28, 40, 22], 1, MAT.HULL, false);
    fillThickLine(bGrid, 44, 10, 44, 18, 1.3, 1, MAT.GUN, false);
    fillPoly(bGrid, [36, 26, 27, 29, 21, 38, 22, 52, 29, 60, 35, 57, 33, 46, 35, 34], 1, MAT.HULL, true);
    fillThickLine(bGrid, 35, 32, 24, 35, 1.5, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 33, 40, 22, 43, 1.6, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 33, 48, 23, 52, 1.5, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 34, 55, 27, 58, 1.3, 1, MAT.ACCENT, true);
    fillPoly(bGrid, [40, 58, 48, 58, 46, 70, 44, 76, 42, 70], 1, MAT.HULL, false);
    fillEllipse(bGrid, 44, 65, 3, 2, 1, MAT.NOZZLE, false);
  } else if (key === 'warn') {
    fillPoly(bGrid, [44, 11, 47, 21, 49, 27, 39, 27, 41, 21], 1, MAT.HULL, false);
    fillThickLine(bGrid, 44, 7, 44, 15, 1.1, 1, MAT.GUN, false);
    fillPoly(bGrid, [44, 24, 34, 29, 32, 42, 35, 56, 40, 67, 44, 75, 48, 67, 53, 56, 56, 42, 54, 29], 1, MAT.HULL, false);
    fillThickLine(bGrid, 35, 33, 39, 36, 1.4, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 33, 40, 38, 42, 1.5, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 34, 48, 39, 49, 1.4, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 37, 56, 41, 57, 1.2, 1, MAT.ACCENT, true);
    fillEllipse(bGrid, 44, 42, 5.2, 6.2, 1, MAT.COCKPIT, false);
    fillEllipse(bGrid, 41, 69, 2, 2, 1, MAT.NOZZLE, true);
  } else if (key === 'attack') {
    fillPoly(bGrid, [44, 14, 49, 23, 51, 29, 37, 29, 39, 23], 1, MAT.HULL, false);
    fillThickLine(bGrid, 44, 9, 44, 17, 1.2, 1, MAT.GUN, false);
    fillPoly(bGrid, [44, 25, 32, 31, 30, 44, 34, 57, 40, 66, 44, 72, 48, 66, 54, 57, 58, 44, 56, 31], 1, MAT.HULL, false);
    fillThickLine(bGrid, 33, 34, 38, 36, 1.5, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 31, 42, 37, 43, 1.6, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 33, 50, 38, 50, 1.5, 1, MAT.ACCENT, true);
    fillEllipse(bGrid, 44, 43, 6, 6.5, 1, MAT.COCKPIT, false);
    fillEllipse(bGrid, 40, 67, 2.2, 2, 1, MAT.NOZZLE, true);
  } else {
    fillPoly(bGrid, [44, 10, 48, 20, 47, 26, 41, 26, 40, 20], 1, MAT.HULL, false);
    fillThickLine(bGrid, 44, 6, 44, 14, 1.1, 1, MAT.GUN, false);
    fillPoly(bGrid, [44, 26, 35, 30, 31, 41, 34, 55, 39, 65, 44, 74, 49, 65, 54, 55, 57, 41, 53, 30], 1, MAT.HULL, false);
    fillThickLine(bGrid, 34, 33, 39, 36, 1.4, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 32, 41, 38, 42, 1.5, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 33, 49, 39, 49, 1.4, 1, MAT.ACCENT, true);
    fillThickLine(bGrid, 36, 56, 41, 56, 1.2, 1, MAT.ACCENT, true);
    fillEllipse(bGrid, 44, 42, 5.2, 5.8, 1, MAT.COCKPIT, false);
    fillEllipse(bGrid, 41, 67, 2, 2, 1, MAT.NOZZLE, true);
  }

  // --- WINGS (Bronze Astrolabe Blades & Calipers) ---
  if (key === 'hover') {
    fillPoly(wGrid, [33, 34, 21, 24, 10, 18, 6, 23, 12, 31, 24, 38, 32, 41], 1, MAT.HULL, true);
    fillPoly(wGrid, [21, 29, 14, 24, 16, 29, 23, 34], 0, 0, true);
    fillPoly(wGrid, [31, 43, 17, 41, 8, 47, 13, 52, 25, 49, 32, 49], 1, MAT.HULL, true);
    fillPoly(wGrid, [23, 49, 19, 61, 22, 66, 26, 60, 27, 50], 1, MAT.HULL, true);
    fillEllipse(wGrid, 10, 22, 1.6, 1.6, 1, MAT.LAMP, true);
    fillEllipse(wGrid, 11, 48, 1.5, 1.5, 1, MAT.LAMP, true);
  } else if (key === 'warn') {
    fillPoly(wGrid, [34, 30, 26, 22, 22, 28, 25, 39, 32, 40], 1, MAT.HULL, true);
    fillPoly(wGrid, [32, 36, 23, 40, 19, 55, 22, 71, 26, 75, 29, 62, 33, 49], 1, MAT.HULL, true);
    fillPoly(wGrid, [26, 46, 24, 57, 27, 56, 28, 47], 0, 0, true);
    fillEllipse(wGrid, 24, 72, 2.0, 2.0, 1, MAT.LAMP, true);
    fillEllipse(wGrid, 24, 26, 1.4, 1.4, 1, MAT.LAMP, true);
  } else if (key === 'attack') {
    fillPoly(wGrid, [32, 34, 18, 19, 7, 11, 5, 17, 14, 29, 26, 39, 32, 41], 1, MAT.HULL, true);
    fillPoly(wGrid, [19, 24, 12, 17, 14, 23, 21, 30], 0, 0, true);
    fillPoly(wGrid, [31, 44, 19, 48, 15, 62, 19, 67, 25, 58, 32, 51], 1, MAT.HULL, true);
    fillEllipse(wGrid, 17, 63, 2.1, 2.1, 1, MAT.LAMP, true);
    fillEllipse(wGrid, 8, 15, 1.6, 1.6, 1, MAT.LAMP, true);
  } else {
    fillPoly(wGrid, [23, 37, 10, 41, 4, 52, 6, 65, 12, 69, 16, 56, 24, 48], 1, MAT.HULL, true);
    fillPoly(wGrid, [24, 51, 16, 64, 18, 76, 23, 74, 28, 60], 1, MAT.HULL, true);
    fillEllipse(wGrid, 11, 46, 1.6, 1.6, 1, MAT.LAMP, true);
    fillEllipse(wGrid, 20, 72, 1.4, 1.4, 1, MAT.LAMP, true);
  }

  const wShip = shadeGrid(wGrid);
  const bShip = shadeGrid(bGrid);
  const isOverheat = key === 'recover';
  wShip.pal = isOverheat ? PAL_BRONZE_OVERHEAT : PAL_BRONZE;
  bShip.pal = isOverheat ? PAL_OBSIDIAN_OVERHEAT : PAL_OBSIDIAN;
  wShip.poses = bankPoses(wShip);
  bShip.poses = bankPoses(bShip);

  pair = { wShip, bShip };
  POSE_SHIPS.set(key, pair);
  return pair;
}

// ---------------------------------------------------------------------------
// 4. Cached sprite baking (Map-cached composite & milk-white hit-flash canvases)
// ---------------------------------------------------------------------------
const SPRITE_CACHE = new Map();

function bakeComposite(state, bankIdx, hitFlash) {
  const key = normalizeState(state);
  const idx = clamp(Math.round(bankIdx == null ? 3 : bankIdx), 0, BANK_COUNT - 1);
  const cacheKey = `${key}:${idx}:${hitFlash ? 1 : 0}`;
  let can = SPRITE_CACHE.get(cacheKey);
  if (can) return can;

  const { wShip, bShip } = getPoseShips(key);
  const wPose = wShip.poses[idx];
  const bPose = bShip.poses[idx];

  can = makeCanvas(SW, SH);
  const ctx = can.getContext('2d');
  const img = ctx && typeof ctx.createImageData === 'function' ? ctx.createImageData(SW, SH) : null;
  if (!img || !img.data) {
    SPRITE_CACHE.set(cacheKey, can);
    return can;
  }
  const data = img.data;

  function blitLayer(pose, pal) {
    for (let i = 0; i < SW * SH; i++) {
      const m = pose.mats[i];
      if (m === MAT.EMPTY) continue;
      const c = hitFlash ? (m === MAT.OUTLINE ? pal.outline : MILK_RGB) : colorFor(m, pose.steps[i], pal);
      const o = i * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = 255;
    }
  }

  blitLayer(wPose, wShip.pal);
  blitLayer(bPose, bShip.pal);
  ctx.putImageData(img, 0, 0);

  SPRITE_CACHE.set(cacheKey, can);
  return can;
}

export function oculistSprite(state, bankIdx = 3) {
  return bakeComposite(state, bankIdx, false);
}

// ---------------------------------------------------------------------------
// 5. Crisp pixel overlays (Astrolabe Halo, Furnace Vents, Eye Lens, Cooling Steam)
// ---------------------------------------------------------------------------
function pxRect(c, x, y, w, h, col) {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function pxLine(c, x0, y0, x1, y1, col, size = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0);
  x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  const half = Math.floor(size / 2);
  c.fillStyle = col;
  while (true) {
    c.fillRect(x0 - half, y0 - half, size, size);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}

function pxCircle(c, cx, cy, r, col) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  c.fillStyle = col;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r * r) c.fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
}

function drawAstrolabeRing(c, cx, cy, angle, tiltY, state, crackT, hot = false, now = 0) {
  const rx = state === 'pulseWind' ? 25
    : state === 'warn' ? 27
    : state === 'dash' ? 29
    : state === 'pulse' ? 38
    : state === 'volleyWind' || state === 'volley' ? 36
    : state === 'recover' ? 35
    : 33;
  const ry = Math.round(rx * (tiltY || 0.72));
  const hotPulse = hot && state !== 'recover' && Math.sin(now * 14) > 0;
  const colDark = COL.ink;
  const colMain = state === 'recover' ? COL.brz1 : hot ? COL.brz2 : COL.brz1;
  const colMid = state === 'recover' ? '#8a5a4e' : hot ? COL.brz3 : COL.brz2;
  const colLit = state === 'recover' ? '#c49058' : hot ? (hotPulse ? COL.milk : COL.gold) : COL.brz3;
  const colHi = state === 'recover' ? COL.brz4
    : hot ? (hotPulse ? COL.milk : COL.gold)
    : (state === 'warn' || state === 'pulseWind' || state === 'volleyWind' || state === 'pulse' ? COL.gold : COL.brz4);
  const segs = 28;

  function pt(i, extraR) {
    const a = (i / segs) * Math.PI * 2 + angle;
    return [Math.round(cx + Math.cos(a) * (rx + extraR)), Math.round(cy + Math.sin(a) * (ry + extraR * 0.72)), a];
  }

  for (let i = 0; i < segs; i++) {
    if (crackT > 0 && (i % 7 === 0 || i % 7 === 1)) continue;
    const exp = crackT > 0 ? crackT * 18 : 0;
    const [x0, y0] = pt(i, exp);
    const [x1, y1] = pt(i + 1, exp);
    pxLine(c, x0, y0, x1, y1, colDark, 4);
  }
  for (let i = 0; i < segs; i++) {
    if (crackT > 0 && (i % 7 === 0 || i % 7 === 1)) continue;
    const exp = crackT > 0 ? crackT * 18 : 0;
    const [x0, y0, a0] = pt(i, exp);
    const [x1, y1] = pt(i + 1, exp);
    const col = Math.sin(a0) < -0.2 ? colLit : Math.sin(a0) < 0.4 ? colMid : colMain;
    pxLine(c, x0, y0, x1, y1, col, 2);
    if (Math.sin(a0) < (hot && state !== 'recover' ? 0.15 : -0.45)) pxLine(c, x0, y0 - 1, x1, y1 - 1, colHi, 1);
  }
  for (let k = 0; k < 4; k++) {
    const idx = k * (segs / 4);
    const exp = crackT > 0 ? crackT * 20 : 0;
    const [mx, my] = pt(idx, exp);
    pxRect(c, mx - 2, my - 2, 5, 5, colDark);
    pxRect(c, mx - 1, my - 1, 3, 3, hot && state !== 'recover' ? (hotPulse ? COL.milk : COL.fire) : colLit);
    pxRect(c, mx, my - 1, 1, 1, hot && state !== 'recover' ? COL.milk : colHi);
  }
}

function drawFurnaceVents(c, cx, cy, state, bankOffX, t, hot = false) {
  const vents = state === 'recover' ? [0] : [-3, 3];
  const baseY = cy + (state === 'recover' ? 30 : 27);
  const thr = state === 'dash' ? 1.2
    : state === 'attack' || state === 'pulse' ? 1.05
    : state === 'volley' || state === 'volleyWind' ? 0.88
    : state === 'warn' || state === 'pulseWind' ? 0.8
    : state === 'recover' ? 0.25
    : (hot ? 0.68 : 0.48);
  const maxLen = Math.round(13 * thr * (hot && state !== 'recover' ? 1.15 : 1));
  const coreCol = state === 'recover' ? COL.ice3 : COL.milk;
  const midCol = state === 'recover' ? COL.ice2 : (hot ? COL.gold : COL.fire);
  const tailCol = state === 'recover' ? COL.ice1 : (hot ? COL.fire : COL.gold);

  for (let v = 0; v < vents.length; v++) {
    const vx = Math.round(cx + vents[v] + bankOffX * 0.7);
    const flicker = 0.75 + 0.25 * Math.sin(t * 22 + v * 2.3);
    const len = Math.max(2, Math.round(maxLen * flicker));
    for (let i = 0; i < len; i++) {
      const f = i / Math.max(1, len);
      const w = f < 0.35 ? 3 : f < 0.75 ? 2 : 1;
      const col = f < 0.22 ? coreCol : f < 0.6 ? midCol : tailCol;
      pxRect(c, vx - Math.floor(w / 2), baseY + i, w, 1, col);
    }
  }
}

function drawOculistLens(c, cx, cy, state, fNorm, bankOffX, hot = false) {
  const lx = Math.round(cx + bankOffX);
  const ly = Math.round(cy - 2);

  if (state === 'recover') {
    pxCircle(c, lx, ly, 8, COL.ink);
    pxCircle(c, lx, ly, 6, COL.ice0);
    pxCircle(c, lx, ly, 4, COL.ice1);
    const pulse = Math.sin(fNorm * Math.PI * 4) * 0.5 + 0.5;
    pxCircle(c, lx, ly, pulse > 0.4 ? 3 : 2, COL.ice2);
    pxRect(c, lx - 1, ly - 1, 2, 2, COL.ice3);
    pxRect(c, lx - 6, ly - 3, 12, 1, COL.ink);
    pxRect(c, lx - 6, ly + 3, 12, 1, COL.ink);
  } else if (state === 'warn' || state === 'pulseWind') {
    pxCircle(c, lx, ly, 7, COL.ink);
    pxCircle(c, lx, ly, 5, COL.tissue0);
    pxCircle(c, lx, ly, 4, COL.fire);
    pxCircle(c, lx, ly, 2, COL.gold);
    pxRect(c, lx - 1, ly - 1, 2, 2, COL.milk);
    const fl = Math.round(4 + fNorm * (state === 'pulseWind' ? 9 : 7));
    pxLine(c, lx - fl, ly, lx + fl, ly, COL.ink, 3);
    pxLine(c, lx, ly - fl, lx, ly + fl, COL.ink, 3);
    pxLine(c, lx - fl, ly, lx + fl, ly, state === 'pulseWind' ? COL.fire : COL.gold, 1);
    pxLine(c, lx, ly - fl, lx, ly + fl, state === 'pulseWind' ? COL.fire : COL.gold, 1);
    if (state === 'pulseWind') {
      const d = Math.round(fl * 0.7);
      pxLine(c, lx - d, ly - d, lx + d, ly + d, COL.gold, 1);
      pxLine(c, lx - d, ly + d, lx + d, ly - d, COL.gold, 1);
    }
    pxRect(c, lx - 1, ly - 1, 2, 2, COL.milk);
  } else if (state === 'attack' || state === 'pulse' || state === 'volley') {
    pxCircle(c, lx, ly, 8, COL.ink);
    pxCircle(c, lx, ly, 6, COL.fire);
    pxCircle(c, lx, ly, 4, COL.gold);
    pxCircle(c, lx, ly, 2, COL.milk);
  } else if (state === 'volleyWind') {
    pxCircle(c, lx, ly, 7, COL.ink);
    pxCircle(c, lx, ly, 5, COL.fire);
    pxCircle(c, lx, ly, 3, COL.gold);
    pxRect(c, lx - 1, ly - 1, 2, 2, COL.milk);
    const fl = Math.round(5 + fNorm * 6);
    pxLine(c, lx - fl, ly, lx + fl, ly, COL.ink, 3);
    pxLine(c, lx - fl, ly, lx + fl, ly, COL.gold, 1);
    pxRect(c, lx - 1, ly - 1, 2, 2, COL.milk);
  } else if (state === 'dash') {
    pxCircle(c, lx, ly, 6, COL.ink);
    pxCircle(c, lx, ly, 4, COL.fire);
    pxCircle(c, lx, ly, 2, COL.milk);
    pxLine(c, lx - 7, ly, lx + 7, ly, COL.gold, 1);
  } else {
    pxCircle(c, lx, ly, 6, COL.ink);
    pxCircle(c, lx, ly, 4, hot ? COL.fire : COL.brz1);
    pxCircle(c, lx, ly, 3, hot ? COL.gold : COL.brz2);
    const pulse = Math.sin(fNorm * Math.PI * 2) * 0.5 + 0.5;
    pxRect(c, lx - 1, ly - 2, 2, 4, hot ? COL.milk : COL.gold);
    if (pulse > 0.35) pxRect(c, lx, ly - 1, 1, 2, COL.milk);
    pxLine(c, lx - 5, ly - 5, lx + 5, ly - 5, hot ? COL.gold : COL.brz3, 1);
  }
}

function drawCoolingSteam(c, cx, cy, fNorm) {
  const vents = [
    { ox: 0, oy: -7, dir: 0, height: 38 },
    { ox: -15, oy: -2, dir: -1, height: 28 },
    { ox: 15, oy: -2, dir: 1, height: 28 },
  ];
  for (let v = 0; v < vents.length; v++) {
    const vt = vents[v];
    const pts = [];
    for (let s = 0; s <= 6; s++) {
      const u = s / 6;
      const sway = Math.sin(u * Math.PI * 2.2 - fNorm * Math.PI * 2 + v * 1.9) * (2.5 + u * 4.5) + vt.dir * u * 6;
      pts.push([Math.round(cx + vt.ox + sway), Math.round(cy + vt.oy - u * vt.height), u]);
    }
    for (let s = 0; s < pts.length - 1; s++) {
      const [x0, y0, u0] = pts[s], [x1, y1] = pts[s + 1];
      pxLine(c, x0, y0, x1, y1, COL.ink, u0 < 0.25 ? 5 : u0 < 0.7 ? 6 : 4);
    }
    for (let s = 0; s < pts.length - 1; s++) {
      const [x0, y0, u0] = pts[s], [x1, y1] = pts[s + 1];
      const col = u0 < 0.18 ? COL.ice3 : u0 < 0.50 ? COL.ice2 : u0 < 0.78 ? COL.ice1 : COL.ice0;
      pxLine(c, x0, y0, x1, y1, col, u0 < 0.25 ? 3 : u0 < 0.7 ? 4 : 2);
    }
    const [tx, ty] = pts[pts.length - 1];
    pxRect(c, tx - 1, ty - 4, 3, 3, COL.ink);
    pxRect(c, tx, ty - 3, 1, 1, COL.ice1);
  }
}

// ---------------------------------------------------------------------------
// 6. FOES.wk_oculist & FOES.wk_oculist.dead hooks
// ---------------------------------------------------------------------------
FOES.wk_oculist = (g, e, world, t) => {
  const still = !!ENV_OPTS.reduceMotion;
  const now = still ? 0 : (t || 0);
  const pose = oculistPose(e);
  const rawState = pose.rawState, poseState = pose.state, bank = pose.bank, bankIdx = pose.frame;
  const hot = !!e.hot;
  const bankOffX = (bankIdx - 3) * 1.2;

  const cx = Math.round(e.x + e.w / 2);
  const cy = Math.round(e.y + e.h / 2);

  // Dash afterimage silhouettes behind the construct
  if (!still && e.trails && e.trails.length && (rawState === 'dash' || e.trails[e.trails.length - 1].t > 0.04)) {
    g.save();
    for (let i = 0; i < e.trails.length; i++) {
      const tr = e.trails[i];
      const a = clamp(tr.t / 0.22, 0, 1) * 0.36;
      if (a <= 0.03) continue;
      const tIdx = clamp(Math.round(3 + clamp(tr.bank || 0, -1, 1) * 3), 0, BANK_COUNT - 1);
      g.globalAlpha = a;
      g.drawImage(bakeComposite('warn', tIdx, true), Math.round(tr.x - SCX), Math.round(tr.y - SCY));
    }
    g.restore();
  }

  const baseRingSpeed = rawState === 'dash' ? 4.4
    : rawState === 'pulseWind' || rawState === 'pulse' ? 4.0
    : rawState === 'attack' || rawState === 'volley' ? 3.2
    : rawState === 'volleyWind' ? 2.6
    : rawState === 'warn' ? 2.1
    : rawState === 'recover' ? 0.35
    : 0.95;
  const ringSpeed = baseRingSpeed * (hot && rawState !== 'recover' ? 1.55 : 1);
  const tiltY = rawState === 'dash' ? 0.50
    : rawState === 'warn' || rawState === 'pulseWind' ? 0.58
    : rawState === 'recover' ? 0.86
    : 0.72;
  drawAstrolabeRing(g, cx, cy, now * ringSpeed, tiltY, rawState, 0, hot, now);

  if (!still) drawFurnaceVents(g, cx, cy, rawState, bankOffX, now, hot);

  const hit = e.hurtT > 0 && !ENV_OPTS.reduceFlashes;
  const spr = bakeComposite(poseState, bankIdx, hit);
  g.drawImage(spr, Math.round(cx - SCX), Math.round(cy - SCY));

  const stT = e.stateT || 0;
  const fNorm = rawState === 'warn'
    ? clamp(stT / (hot ? 0.50 : 0.64), 0, 1)
    : rawState === 'attack'
      ? clamp(stT / 0.34, 0, 1)
      : rawState === 'volleyWind'
        ? clamp(stT / (hot ? 0.28 : 0.36), 0, 1)
        : rawState === 'pulseWind'
          ? clamp(stT / (hot ? 0.26 : 0.32), 0, 1)
          : rawState === 'pulse'
            ? clamp(stT / 0.26, 0, 1)
            : rawState === 'recover'
              ? (still ? 0.4 : (stT * 0.9) % 1)
              : (still ? 0.25 : (now * (hot ? 0.9 : 0.5)) % 1);

  if (!hit) {
    drawOculistLens(g, cx, cy, rawState, fNorm, bankOffX, hot);
    if (rawState === 'recover') drawCoolingSteam(g, cx + bankOffX, cy - 2, fNorm);
  } else {
    pxCircle(g, cx + bankOffX, cy - 2, 5, COL.milk);
  }
  // Reduced-flashes hurt indicator (matches astra/cast.js show()).
  if (e.hurtT > 0 && ENV_OPTS.reduceFlashes) {
    const top = Math.round(e.y) - 3;
    g.fillStyle = COL.milk;
    g.fillRect(cx - 3, top, 6, 1);
    g.fillRect(cx - 1, top - 1, 2, 3);
  }
  return true;
};

const DEATH_SHARDS = [
  { vx: -54, vy: -26, dx: -11, dy: 5, thick: 4, col: COL.brz2, hi: COL.brz3 },
  { vx: 50, vy: -30, dx: 12, dy: 4, thick: 4, col: COL.brz2, hi: COL.brz4 },
  { vx: -36, vy: -14, dx: -7, dy: -4, thick: 3, col: COL.bone2, hi: COL.bone3 },
  { vx: 32, vy: -18, dx: 8, dy: -3, thick: 3, col: COL.bone2, hi: COL.bone3 },
  { vx: -20, vy: -36, dx: -6, dy: 4, thick: 3, col: COL.brz3, hi: COL.brz4 },
  { vx: 24, vy: -32, dx: 6, dy: 5, thick: 3, col: COL.obs2, hi: COL.obs4 },
  { vx: -64, vy: -10, dx: -8, dy: 2, thick: 3, col: COL.brz1, hi: COL.brz2 },
  { vx: 60, vy: -12, dx: 9, dy: 2, thick: 3, col: COL.brz1, hi: COL.brz3 },
];

FOES.wk_oculist.dead = (g, e, world, t, life) => {
  const deadT = life ? life.deadT : 0;
  if (deadT >= 0.85) return true;
  const still = !!ENV_OPTS.reduceMotion;
  const cx = Math.round(e.x + e.w / 2);
  const cy = Math.round(e.y + e.h / 2);

  g.save();
  if (deadT < 0.22) {
    const k = deadT / 0.22;
    const jitterX = still ? 0 : (Math.floor(deadT * 45) % 2 === 0 ? -3 : 3);
    const sx = cx + jitterX;
    const sy = cy + Math.round(k * 4);
    const bankIdx = [1, 5, 0, 6][Math.floor(k * 4) & 3];
    drawAstrolabeRing(g, sx, sy, k * 2.2, 0.72, 'recover', k * 1.1);
    g.drawImage(bakeComposite('recover', bankIdx, k < 0.45), Math.round(sx - SCX), Math.round(sy - SCY));
    pxCircle(g, sx, sy - 2, Math.round(9 - k * 3), COL.ink);
    pxCircle(g, sx, sy - 2, Math.round(6 - k * 2), COL.fire);
    pxCircle(g, sx, sy - 2, 3, COL.milk);
    pxLine(g, sx - 15, sy - 11, sx + 15, sy + 9, COL.milk, 1);
    pxLine(g, sx - 13, sy + 11, sx + 13, sy - 9, COL.gold, 1);
  } else {
    const u = (deadT - 0.22) / 0.63;
    g.globalAlpha *= Math.max(0, 1 - u * u);
    const fall = still ? 0.35 : u;
    for (let i = 0; i < DEATH_SHARDS.length; i++) {
      const sh = DEATH_SHARDS[i];
      const sx = Math.round(cx + sh.vx * fall);
      const sy = Math.round(cy + sh.vy * fall + 120 * fall * fall);
      const rot = (i % 2 === 0 ? 1 : -1) * fall * 3.4;
      const ex = Math.round(sx + sh.dx * Math.cos(rot) - sh.dy * Math.sin(rot));
      const ey = Math.round(sy + sh.dx * Math.sin(rot) + sh.dy * Math.cos(rot));
      pxLine(g, sx, sy, ex, ey, COL.ink, sh.thick + 2);
      pxLine(g, sx, sy, ex, ey, sh.col, sh.thick);
      pxLine(g, sx, sy - 1, ex, ey - 1, sh.hi, 1);
    }
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + 0.3;
      const rad = 10 + fall * (34 + (i % 4) * 12);
      const ex = Math.round(cx + Math.cos(ang) * rad);
      const ey = Math.round(cy + Math.sin(ang) * rad * 0.7 + 20 * fall * fall);
      pxRect(g, ex - 1, ey - 1, 3, 3, COL.ink);
      pxRect(g, ex, ey, 1, 1, i % 3 === 0 ? COL.fire : i % 3 === 1 ? COL.gold : COL.ice2);
    }
  }
  g.restore();
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
// One frame per bank angle (0 = banked left, 3 = level, 6 = banked right).
sheet('wk_oculist', { group: 'foe', file: import.meta.url, hook: 'wk_oculist', ...spriteSheet((s, i) => oculistSprite(s, i), { hover: BANK_COUNT, warn: BANK_COUNT, attack: BANK_COUNT, recover: BANK_COUNT }, { anchor: { x: SCX, y: SCY, base: 'center' }, warmExtra: (s, i) => bakeComposite(s, i, true) }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_oculist', (e) => oculistPose(e));
