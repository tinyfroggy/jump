// M4.1 scene kit: shared building blocks for the per-room scenes (js/env/scenes.js,
// js/env/scenes-rooms.js). Presentation only.
import { TILE } from '../config.js';
import { I, R, H } from './paint.js';
import * as A from './arch.js';

const T = TILE;
// --- shared building blocks -------------------------------------------------------------------------
// Far plane: haze gradient (top dark, glowing horizon) and the facility skyline.
export function farPlane(S, o = {}) {
  const p = S.far, hz = p.ly(o.horizon ?? S.H * 0.7);
  A.sky(p, p.x0, p.y0, p.x1 - p.x0, hz - p.y0 + 2, { ramp: o.sky || [H[0], H[1], H[2], H[3], H[4], H[5], H[6]] });
  p.rect(p.x0, hz, p.x1 - p.x0, p.y1 - hz, H[1]);
  if (o.skyline !== false) A.skyline(p, p.x0, p.x1, hz, { seed: o.seed || 3, tone: o.tone ?? 2, spireX: o.spireX != null ? p.lx(o.spireX) : null, spireH: o.spireH, groundH: p.y1 - hz });
  return hz;
}

// Back-wall masonry. Dead Cells rule: the background and the collision must contrast as much as
// possible, so the wall is a value below the terrain, quiet (no lit arrises, little jitter) and at a
// lower texture frequency (16x8 blocks against the terrain's 8x8 detail). Openings are cut afterwards.
export function wallMass(S, o = {}) {
  A.surface(S.wall, o.x ?? 0, o.y ?? 0, o.w ?? S.W, o.h ?? S.H, { v: o.v ?? 1, style: o.style || 'brick', seed: o.seed || 1, bw: o.bw || 16, bh: o.bh || 8, wear: o.wear ?? 0.3, quiet: o.quiet ?? true });
}

// Darken the wall toward the top and the bottom (the key light lives in the middle band), in
// coarse dithered steps: a value structure, not a vignette.
export function falloff(S, o = {}) {
  const p = S.wall, top = o.top ?? 0.3, bottom = o.bottom ?? 0.15;
  for (let y = 0; y < S.H; y++) {
    const t = y / S.H, k = t < top ? (top - t) / top : t > 1 - bottom ? (t - (1 - bottom)) / bottom : 0;
    if (k <= 0) continue;
    for (let x = 0; x < S.W; x++) {
      const c = p.at(x, y);
      if (c >= 3 && c <= 9 && k * 16 > ((x * 7 + y * 13) & 15)) p.set(x, y, c - 1);
    }
  }
}

// Tiles -> px helpers.
export const tx = c => c * T, ty = r => r * T;

// Foreground: dark girder silhouettes and hanging chains in the near plane (only visible inside
// solid terrain: js/env/scene.js masks them).
export function fgGirders(S, ys) {
  const f = S.fg;
  // Only a horizontal girder: vertical posts masked to the terrain interior read as pits.
  for (const y of ys) { const ly = f.ly(y); f.rect(f.x0, ly, f.x1 - f.x0, 6, R[0]); f.rect(f.x0, ly, f.x1 - f.x0, 1, R[1]); }
}


// Interior far plane: dark roof haze only (indoors should feel confined).
export function interiorFar(S, ramp) {
  const f = S.far; A.sky(f, f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0, { ramp: ramp || [H[0], H[0], H[1], H[1], H[2]] });
}

// A row of tall windows on the wall plane with their light shafts (cool counter-light).
export function lancets(S, cols, y, h, o = {}) {
  const w = o.w || 26;
  for (const c of cols) {
    const x = tx(c) + (o.dx || 0);
    A.window_(S.wall, x, y, w, h, { v: o.v ?? 3, glaze: o.glaze || 'sky', shape: o.shape || 'gothic', transom: o.transom ?? 0.55 });
    if (o.shaft !== false) S.light({ shape: 'shaft', x, y: y + 8, w, dir: o.dir || [0.5, 1], len: o.len || 220, k: o.k ?? 0.55, kind: 'cool' });
  }
}

// Mid-plane roof structure for halls: truss, columns, chains (dark, low contrast).
export function midHall(S, o = {}) {
  const m = S.mid, top = m.ly(o.top ?? T);
  A.truss(m, m.x0, m.x1, top, o.th || 20, { v: o.v ?? 1, step: 20 });
  for (let x = m.x0 + (o.off || 40); x < m.x1; x += o.every || 150) A.column(m, x, top + 2, 8, m.y1 - top, { v: o.v ?? 1 });
}

// Mid-plane loading line (rail, trestles, hanging crucibles) for the forge rooms.
export function midLoading(S, wx0, wx1, wRail, wGround, o = {}) {
  const m = S.mid;
  A.loadingLine(m, m.lx(wx0), m.lx(wx1), m.ly(wRail), { v: o.v ?? 2, groundY: m.ly(wGround), span: o.span, gap: o.gap });
}
