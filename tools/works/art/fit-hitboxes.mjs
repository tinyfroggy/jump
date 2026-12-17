#!/usr/bin/env node
// Fits the shared combat hurt/attack shapes (js/entities/hitboxes.js SHAPE_DATA) to the baked
// pixels of every artwork sheet the art tools know (cast.mjs: the Works cast, the hero and the B3
// figures). One rectangle cover per state frame. Rectangles hug the drawn silhouette: wings, limbs
// and bodies get separate boxes instead of one large box over transparent space.
//
// The owner's rule is that hurt rects represent the visible body, not transparent area
// (R-ART-ACTORS-14, R-GAMEPLAY-8): every chosen rectangle is at most 3% transparent cells, and
// EVERY opaque pixel of every built-in foe/boss frame is covered (100% cover, so visible
// outlines, chains, claws and robe edges never miss a slash or shot). The hero (and armed
// variant) additionally uses an opaque-only fit (0% transparent) because playerHurtBoxes
// applies a uniform 0.5 px inset (R-GAMEPLAY-4/5, R-ART-ACTORS-12); its rectangle cap is raised
// so every opaque pixel that belongs to a body part (any opaque 2x2 block) is covered, leaving
// only single-pixel ink protrusions that the uniform inset trims on purpose (R-6 row 212).
// Ceiling tethers are never hittable (owner rule 2026-12-17, R-ANIM-19): for tether-bearing
// sheets the hurt fit forbids every transparent sheet cell a live tether can draw on.
//
//   node tools/works/art/fit-hitboxes.mjs           # rewrite the data block in js/entities/hitboxes.js
//   node tools/works/art/fit-hitboxes.mjs --check   # exit 1 if the data block is stale
//   node tools/works/art/fit-hitboxes.mjs --stats   # print coverage / transparency stats only
//   node tools/works/art/fit-hitboxes.mjs --help    # usage; unknown options exit 2 and never write
// Plain Node, no dependencies; safe after any art change (the art-sheet tests verify the result).
import fs from 'node:fs';
import path from 'node:path';
import { loadCast, allArtSheets, ROOT } from './cast.mjs';
import { clipAttackRects } from '../../../js/entities/hitboxes.js';
import { tetherMask } from './tether-masks.mjs';

export const USAGE = `Usage: node tools/works/art/fit-hitboxes.mjs [--check | --stats] [--help]

Fits SHAPE_DATA in js/entities/hitboxes.js to the baked cast art.
  (no options)  rewrite the generated data block in js/entities/hitboxes.js
  --check       exit 1 if the data block is stale; never write
  --stats       print coverage / transparency stats only; never write
  --help, -h    show this text
Exit codes: 0 ok / current, 1 stale or error, 2 bad arguments.`;

export function parseArgs(argv) {
  const o = { check: false, statsOnly: false, help: false };
  for (const a of argv) {
    if (a === '--check') {
      if (o.check) throw new Error('--check given more than once');
      o.check = true;
    } else if (a === '--stats') {
      if (o.statsOnly) throw new Error('--stats given more than once');
      o.statsOnly = true;
    } else if (a === '--help' || a === '-h') {
      o.help = true;
    } else if (a.startsWith('-')) {
      throw new Error(`unknown option "${a}"`);
    } else {
      throw new Error(`unexpected argument "${a}"`);
    }
  }
  if (o.check && o.statsOnly) throw new Error('--check and --stats cannot be combined');
  return o;
}

// Built-in foes and bosses (R-ART-ACTORS-14, R-GAMEPLAY-8): a rectangle may cover at most 3%
// transparent cells (97% minimum opaque density), and the fit covers every opaque pixel.
// Greedy selection: for each column span we want the longest row interval covering the most
// remaining target pixels whose summed density B(y) = 100 * opaque - DENSE_MIN_PCT * width stays
// >= 0. Because the target score per row is non-negative, the best interval ending at a row is
// the earliest start whose prefix density is <= the end prefix: a prefix-min binary search per
// span, O(W^2 H) per rectangle. Phase 1 covers every interior opaque pixel (a fully opaque 3x3
// neighbourhood) and phase 2 dense rectangles over the outline up to the round-3 coverage point,
// keeping those dense rectangles stable (the route bot aims at the largest hurt rect and the art
// baseline pins the shape bbox); phase 3 then adds opaque-only rectangles for every remaining
// visible pixel until the cover is 100%. When the rect limit is reached before the cover is
// complete, a named FitLimitError is thrown (never an over-limit or silent partial cover;
// R-DEVX-14).
export const DENSE_MIN_PCT = 97;   // chosen rect opaque area / rect area >= 97% (transparent <= 3%)
export const MAX_TRANSPARENT = (100 - DENSE_MIN_PCT) / 100; // per-rect transparent ceiling
export const MAX_RECTS = 1024;     // hard bound per frame (measured cast max << 1024)
export const MAX_HERO_RECTS = 32;  // opaque-only fit cap (measured hero max << 32; row 212)
// Dense phase stops where the round-3 t2 fit stopped, so its interior rectangles (kept stable for
// the route bot's largest-rect aim and the recorded art baseline) are unchanged; the completion
// phase below adds opaque-only rectangles for every remaining visible pixel (no new transparent
// cells in the frame union).
const DENSE_PHASE_TARGET = 0.92;
const START = '// ---- generated shape data';
const END = '// ---- end shape data';

export class FitLimitError extends Error {
  constructor(maxRects, covered, total) {
    super(`fitDenseRects: rect limit ${maxRects} reached with ${total - covered}/${total} opaque pixels still uncovered`);
    this.name = 'FitLimitError';
    this.maxRects = maxRects;
    this.covered = covered;
    this.total = total;
  }
}

export function fitDenseParts(mask, W, H, MAXK = MAX_RECTS, MIN_DENSITY = DENSE_MIN_PCT, forbid = null) {
  const rem = mask.slice();
  let total = 0, minX = W, maxX = -1, minY = H, maxY = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) {
    total++;
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  if (!total) return { rects: [], denseCount: 0 };
  // Interior = opaque pixels whose whole 3x3 neighbourhood is opaque (>=2 px from transparency).
  const interior = new Uint8Array(W * H);
  let interiorLeft = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const k = y * W + x;
    if (!mask[k]) continue;
    let ok = true;
    for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (!mask[(y + dy) * W + (x + dx)]) { ok = false; break; }
    if (ok) { interior[k] = 1; interiorLeft++; }
  }
  const remInt = interior.slice();
  let covered = 0;
  const rects = [];
  const BH = maxY - minY + 1;
  const colOp = new Int32Array(H), colRem = new Int32Array(H), colInt = new Int32Array(H);
  const prefB = new Int32Array(BH + 1), prefMin = new Int32Array(BH + 1), prefV = new Int32Array(BH + 1);
  // Forbidden cells (tether-only transparent cells) may never be part of any rectangle: they
  // split the per-span row prefix search into independent vertical segments.
  const badCnt = forbid ? new Int32Array(H) : null;
  const pick = (targetInt, minDensity) => {
    let best = { score: 0, area: Infinity, x0: 0, x1: 0, y0: 0, y1: 0 };
    const vRow = targetInt ? colInt : colRem;
    for (let x0 = minX; x0 <= maxX; x0++) {
      colOp.fill(0); colRem.fill(0); colInt.fill(0);
      if (badCnt) badCnt.fill(0);
      for (let x1 = x0; x1 <= maxX; x1++) {
        for (let y = minY; y <= maxY; y++) {
          const i = y * W + x1;
          colOp[y] += mask[i] ? 1 : 0;
          colRem[y] += rem[i] ? 1 : 0;
          colInt[y] += remInt[i] ? 1 : 0;
          if (badCnt && forbid[i]) badCnt[y]++;
        }
        const w = x1 - x0 + 1;
        let segStart = 0;
        for (let k = 0; k <= BH; k++) {
          const y = minY + k;
          if (k < BH && !(badCnt && badCnt[y] > 0)) continue;
          const L = k - segStart;
          if (L > 0) {
            prefB[0] = 0; prefMin[0] = 0; prefV[0] = 0;
            for (let t = 0; t < L; t++) {
              const yy = minY + segStart + t;
              prefB[t + 1] = prefB[t] + (100 * colOp[yy] - minDensity * w);
              prefMin[t + 1] = Math.min(prefMin[t], prefB[t + 1]);
              prefV[t + 1] = prefV[t] + vRow[yy];
            }
            for (let t = 0; t < L; t++) {
              const limit = prefB[t + 1];
              if (prefMin[t] > limit) continue;
              let lo = 0, hi = t;
              while (lo < hi) { const mid = (lo + hi) >> 1; if (prefMin[mid] <= limit) hi = mid; else lo = mid + 1; }
              const iMin = lo;
              if (prefB[iMin] > limit) continue;
              const score = prefV[t + 1] - prefV[iMin];
              if (score <= 0) continue;
              // Trim leading rows with no remaining target (same score, smaller area / less overlap).
              let j = iMin;
              while (j <= t && vRow[minY + segStart + j] === 0) j++;
              if (j > t) continue;
              let i = iMin;
              for (let q = j; q >= iMin; q--) if (prefB[q] <= limit) { i = q; break; }
              const area = (x1 - x0 + 1) * (t - i + 1);
              if (score > best.score || (score === best.score && area < best.area)) {
                best = { score, area, x0, x1, y0: minY + segStart + i, y1: minY + segStart + t };
              }
            }
          }
          segStart = k + 1;
        }
      }
    }
    return best.score > 0 ? best : null;
  };
  const take = b => {
    const r = { x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 };
    rects.push(r);
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const i = y * W + x;
      if (rem[i]) { rem[i] = 0; covered++; }
      if (remInt[i]) { remInt[i] = 0; interiorLeft--; }
    }
  };
  // Phase 1: cover every interior opaque pixel with dense rectangles.
  while (interiorLeft > 0) {
    if (rects.length >= MAXK) throw new FitLimitError(MAXK, covered, total);
    const best = pick(true, MIN_DENSITY);
    if (!best) throw new Error(`fitDenseRects: cannot cover ${interiorLeft} interior opaque pixels at ${100 - MIN_DENSITY}% minimum opaque density`);
    take(best);
  }
  // Phase 2: dense rectangles over the outline up to the round-3 coverage point (kept stable).
  const denseStop = total * DENSE_PHASE_TARGET;
  while (covered < denseStop) {
    if (rects.length >= MAXK) throw new FitLimitError(MAXK, covered, total);
    const best = pick(false, MIN_DENSITY);
    if (!best) break;
    take(best);
  }
  // Keep the round-3 silhouette-extreme 1x1 helper rects in the dense prefix: the round-3 shapes
  // appended one at each outer side not already reached (so the sprite-vs-hurtbox bbox metric
  // sees the silhouette bounds). They are opaque pixels already inside the frame mask, so the
  // dense prefix is exactly the round-3 hurt/attack shape list and the completion phase below
  // still adds only the remaining opaque pixels.
  {
    let mnX = W, mxX = -1, mnY = H, mxY = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) {
      if (x < mnX) mnX = x; if (x > mxX) mxX = x; if (y < mnY) mnY = y; if (y > mxY) mxY = y;
    }
    const reach = { minX: false, maxX: false, minY: false, maxY: false };
    for (const r of rects) {
      if (r.x <= mnX) reach.minX = true;
      if (r.x + r.w - 1 >= mxX) reach.maxX = true;
      if (r.y <= mnY) reach.minY = true;
      if (r.y + r.h - 1 >= mxY) reach.maxY = true;
    }
    const addExtreme = (test, pred) => {
      if (test || rects.length >= MAXK) return;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x] && !(forbid && forbid[y * W + x]) && pred(x, y)) { rects.push({ x, y, w: 1, h: 1 }); return; }
    };
    addExtreme(reach.minX, x => x === mnX);
    addExtreme(reach.maxX, x => x === mxX);
    addExtreme(reach.minY, (x, y) => y === mnY);
    addExtreme(reach.maxY, (x, y) => y === mxY);
  }
  const denseCount = rects.length;
  // Phase 3: complete the cover of every remaining opaque pixel (outline, chains, claws, robe
  // edges, ...) with opaque-only rectangles (100% dense), so no new transparent cell is added to
  // the frame union. Every 1x1 opaque rect is valid, so a rectangle is always available while
  // pixels remain; the only stop is the explicit rect cap.
  while (covered < total) {
    if (rects.length >= MAXK) throw new FitLimitError(MAXK, covered, total);
    const best = pick(false, 100);
    if (!best) throw new Error(`fitDenseRects: cannot cover ${total - covered}/${total} opaque pixels with opaque-only rectangles`);
    take(best);
  }
  return { rects, denseCount };
}

// Complete 100% hurt cover for one frame; the dense prefix is the first denseCount rectangles.
export function fitDenseRects(mask, W, H, MAXK = MAX_RECTS, MIN_DENSITY = DENSE_MIN_PCT) {
  return fitDenseParts(mask, W, H, MAXK, MIN_DENSITY).rects;
}

// Opaque-only cover of one attack rectangle: every cell inside r must stay on drawn pixels (no
// transparent corner reaches the hero). Row runs of opaque cells are merged greedily whenever
// their bounding box is fully opaque, so near-solid rects become a few boxes. The cover keeps
// every opaque cell the raw attack rect covered; its area is no larger and every rect is 0%
// transparent (well inside the 3% ceiling).
function opaqueAttackCover(r, mask, W, H) {
  const w = r.w, h = r.h;
  const P = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += mask[(r.y + y) * W + (r.x + x)] ? 1 : 0;
      P[(y + 1) * (w + 1) + x + 1] = P[y * (w + 1) + x + 1] + row;
    }
  }
  const sum = (x0, y0, x1, y1) => P[(y1 + 1) * (w + 1) + x1 + 1] - P[y0 * (w + 1) + x1 + 1] - P[(y1 + 1) * (w + 1) + x0] + P[y0 * (w + 1) + x0];
  let rects = [];
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (!mask[(r.y + y) * W + (r.x + x)]) { x++; continue; }
      let x1 = x;
      while (x1 + 1 < w && mask[(r.y + y) * W + (r.x + x1 + 1)]) x1++;
      rects.push({ x, y, w: x1 - x + 1, h: 1 });
      x = x1 + 1;
    }
  }
  let changed = true;
  while (changed && rects.length > 1) {
    changed = false;
    let best = null;
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x + a.w, b.x + b.w);
      const y0 = Math.min(a.y, b.y), y1 = Math.max(a.y + a.h, b.y + b.h);
      const area = (x1 - x0) * (y1 - y0);
      if (sum(x0, y0, x1 - 1, y1 - 1) !== area) continue;
      const sc = -area;
      if (!best || sc > best.sc) best = { sc, i, j, u: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
    }
    if (best) { rects.splice(best.j, 1); rects.splice(best.i, 1, best.u); changed = true; }
  }
  return rects.map(q => ({ x: q.x + r.x, y: q.y + r.y, w: q.w, h: q.h }));
}

// Attack shapes are the clipped dense prefix only (never the completion rects). Every attack rect
// is kept at or below the 3% transparent ceiling; crucially no attack rect contains transparent
// cells at all (old round-3 rows had up to 3% transparent corners, and a contact hit could land on
// just such a transparent cell). A semi-transparent rect is replaced by an opaque-only cover of
// the same opaque pixels: opaque coverage equals the round-3 attack shapes, area is no larger.
function normalizeAttackRects(rects, mask, W, H) {
  const out = [];
  for (const r of rects) {
    let area = r.w * r.h, op = 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (mask[y * W + x]) op++;
    if (op === area) { out.push({ x: r.x, y: r.y, w: r.w, h: r.h }); continue; }
    out.push(...opaqueAttackCover(r, mask, W, H));
  }
  return out;
}

// Opaque-only cover for the hero hurtbox (R-GAMEPLAY-5, R-ART-ACTORS-12, row 212): greedy
// rectangles may only contain opaque pixels (no transparent corners), and only rectangles at
// least 2 px on each side are taken because playerHurtBoxes applies one uniform 0.5 px
// forgiveness inset to every part (a 1 px part collapses and is dropped, matching the pre-r1
// footprint). 1x1 opaque rects are still added at the four silhouette extremes for the
// art-metric baseline; those drop out in the inset too, so they can never become sliver hit
// zones. The cap (MAX_HERO_RECTS) is high enough that the greedy fit covers every opaque pixel
// that belongs to any 2x2 opaque body part (hands, hair, hilt, cape, feet); the pixels left
// uncovered are only single-pixel ink outline protrusions that cannot fit in any opaque 2x2
// rectangle and that the uniform 0.5 px inset trims on purpose (R-GAMEPLAY-4).
function fitOpaqueRects(mask, W, H, MAXK = MAX_HERO_RECTS) {
  const rem = mask.slice();
  let total = 0, covered = 0;
  for (let i = 0; i < rem.length; i++) total += rem[i];
  if (!total) return [];
  const rects = [];
  const colRem = new Array(H), colOp = new Array(H);
  const grow = maxN => {
    while (rects.length < maxN && covered < total) {
      let best = { score: 0 };
      for (let x0 = 0; x0 < W; x0++) {
        colRem.fill(0); colOp.fill(0);
        for (let x1 = x0; x1 < W; x1++) {
          for (let y = 0; y < H; y++) {
            const i = y * W + x1;
            colOp[y] += mask[i] ? 1 : 0;
            colRem[y] += rem[i] ? 1 : 0;
          }
          const w = x1 - x0 + 1;
          let cur = 0, start = 0;
          for (let y = 0; y < H; y++) {
            if (colOp[y] !== w) { cur = 0; start = y + 1; continue; }
            cur += colRem[y];
            if (w >= 2 && y - start + 1 >= 2 && cur > best.score) best = { score: cur, x0, x1, y0: start, y1: y };
          }
        }
      }
      if (best.score <= 0) break;
      const r = { x: best.x0, y: best.y0, w: best.x1 - best.x0 + 1, h: best.y1 - best.y0 + 1 };
      rects.push(r);
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        const i = y * W + x;
        if (rem[i]) { rem[i] = 0; covered++; }
      }
    }
  };
  grow(12);
  let minX = W, maxX = -1, minY = H, maxY = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) {
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const reach = { minX: false, maxX: false, minY: false, maxY: false };
  for (const r of rects) {
    if (r.x <= minX) reach.minX = true;
    if (r.x + r.w - 1 >= maxX) reach.maxX = true;
    if (r.y <= minY) reach.minY = true;
    if (r.y + r.h - 1 >= maxY) reach.maxY = true;
  }
  const addExtreme = (test, pick) => {
    if (test || rects.length >= MAXK) return;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x] && pick(x, y)) { rects.push({ x, y, w: 1, h: 1 }); return; }
  };
  addExtreme(reach.minX, (x) => x === minX);
  addExtreme(reach.maxX, (x) => x === maxX);
  addExtreme(reach.minY, (x, y) => y === minY);
  addExtreme(reach.maxY, (x, y) => y === maxY);
  grow(MAXK);
  return rects;
}

function stats(rects, mask, W, H) {
  const cov = new Uint8Array(W * H);
  let area = 0, op = 0, inOp = 0;
  let maxRectTp = 0, sumRectTp = 0;
  for (const r of rects) {
    let rectArea = 0, rectOp = 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const i = y * W + x;
      rectArea++;
      if (mask[i]) rectOp++;
      if (!cov[i]) { cov[i] = 1; area++; }
    }
    const tp = rectArea ? (rectArea - rectOp) / rectArea : 0;
    if (tp > maxRectTp) maxRectTp = tp;
    sumRectTp += tp;
  }
  for (let i = 0; i < W * H; i++) if (mask[i]) { op++; if (cov[i]) inOp++; }
  return {
    coverage: op ? inOp / op : 1,
    transparency: area ? (area - inOp) / area : 0,
    maxRectTp,
    avgRectTp: rects.length ? sumRectTp / rects.length : 0,
  };
}

export async function fitAll() {
  const cast = await loadCast();
  const sheets = allArtSheets(cast);
  const data = {};
  const mkSummary = () => ({ sheets: 0, states: 0, frames: 0, rects: 0, minCov: 1, avgCov: 0, maxTp: 0, avgTp: 0, maxRectTp: 0, avgRectTp: 0 });
  const summary = { ...mkSummary(), group: { foe: mkSummary(), boss: mkSummary(), hero: mkSummary() } };
  for (const [id, sh] of Object.entries(sheets)) {
    if (!['foe', 'boss', 'hero'].includes(sh.group)) continue;
    const out = {};
    const g = summary.group[sh.group];
    for (const [state, count] of Object.entries(sh.states)) {
      const list = [];
      for (let i = 0; i < count; i++) {
        const cv = sh.frame(state, i);
        const W = cv.width, H = cv.height, mask = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cv.data[(y * W + x) * 4 + 3]) mask[y * W + x] = 1;
        // The hero (and armed variant) gets an opaque-only cover: every rectangle lies entirely
        // on drawn pixels (no transparent corners), the sheathed sword hilt is included like any
        // other visible pixel (R-ART-ACTORS-12), and the uniform 0.5 px inset in playerHurtBoxes
        // trims every part so 1 px ink slivers never register a hit (R-GAMEPLAY-4).
        const heroSheet = id === 'hero' || id === 'hero-armed';
        let rects, denseCount, attackStr = '';
        if (heroSheet) {
          rects = fitOpaqueRects(mask, W, H);
          denseCount = rects.length;
        } else {
          // Tethers are never hittable: forbid any transparent sheet cell a live ceiling tether
          // can draw on, so the dense hurt rectangles never cover thread pixels beside the body.
          const tm = tetherMask(id, state, W, H);
          let forbid = null;
          if (tm) {
            forbid = new Uint8Array(W * H);
            for (let k = 0; k < W * H; k++) if (tm[k] && !mask[k]) forbid[k] = 1;
          }
          const shape = fitDenseParts(mask, W, H, MAX_RECTS, DENSE_MIN_PCT, forbid);
          rects = shape.rects;
          denseCount = shape.denseCount;
          const dense = rects.slice(0, denseCount);
          const atk = normalizeAttackRects(clipAttackRects(id, state, dense), mask, W, H);
          attackStr = atk.map(r => `${r.x},${r.y},${r.w},${r.h}`).join(' ');
        }
        const st = stats(rects, mask, W, H);
        for (const acc of [summary, g]) {
          acc.frames++;
          acc.rects += rects.length;
          acc.minCov = Math.min(acc.minCov, st.coverage);
          acc.avgCov += st.coverage;
          acc.maxTp = Math.max(acc.maxTp, st.transparency);
          acc.avgTp += st.transparency;
          acc.maxRectTp = Math.max(acc.maxRectTp, st.maxRectTp);
          acc.avgRectTp += st.avgRectTp;
        }
        list.push(`${denseCount}|${rects.map(r => `${r.x},${r.y},${r.w},${r.h}`).join(' ')}|${attackStr}`);
      }
      out[state] = list;
      summary.states++; g.states++;
    }
    data[id] = out;
    summary.sheets++; g.sheets++;
  }
  const finish = acc => {
    acc.avgCov = +(acc.avgCov / acc.frames).toFixed(4);
    acc.avgTp = +(acc.avgTp / acc.frames).toFixed(4);
    acc.minCov = +acc.minCov.toFixed(4);
    acc.maxTp = +acc.maxTp.toFixed(4);
    acc.maxRectTp = +acc.maxRectTp.toFixed(4);
    acc.avgRectTp = +(acc.avgRectTp / acc.frames).toFixed(4);
    acc.avgRects = +(acc.rects / acc.frames).toFixed(2);
    return acc;
  };
  finish(summary);
  for (const g of Object.values(summary.group)) finish(g);
  return { data, summary };
}

function encodeBlock(data) {
  const lines = [START + ' (run tools/works/art/fit-hitboxes.mjs) -------------------------------', 'const SHAPE_DATA = {'];
  for (const [id, states] of Object.entries(data)) {
    lines.push(`  ${JSON.stringify(id)}: {`);
    for (const [state, frames] of Object.entries(states)) {
      lines.push(`    ${JSON.stringify(state)}: [${frames.map(f => JSON.stringify(f)).join(',')}],`);
    }
    lines.push('  },');
  }
  lines.push('};', END + ' ---------------------------------------------------------------------------');
  return lines.join('\n');
}

async function main(argv) {
  let opt;
  try { opt = parseArgs(argv); }
  catch (e) { console.error(`fit-hitboxes: ${e.message}\n${USAGE}`); process.exitCode = 2; return; }
  if (opt.help) { console.log(USAGE); return; }
  const { check, statsOnly } = opt;
  const { data, summary } = await fitAll();
  const file = path.join(ROOT, 'js/entities/hitboxes.js');
  const src = fs.readFileSync(file, 'utf8');
  const a = src.indexOf(START), e0 = src.indexOf(END, a < 0 ? 0 : a);
  if (a < 0 || e0 < 0) { console.error('fit-hitboxes: markers not found in js/entities/hitboxes.js'); process.exitCode = 1; return; }
  const eol = src.indexOf('\n', e0), b = eol < 0 ? src.length : eol;
  const block = encodeBlock(data);
  const current = src.slice(a, b);
  const line = (label, acc) => `fit-hitboxes: ${label}${acc.sheets} sheets, ${acc.states} states, ${acc.frames} frames, ${acc.avgRects} rects/frame; coverage avg ${acc.avgCov} min ${acc.minCov}; transparent inside avg ${acc.avgTp} max ${acc.maxTp}; per-rect transparent avg ${acc.avgRectTp} max ${acc.maxRectTp}`;
  console.log(line('', summary));
  const fb = summary.group.foe, bb = summary.group.boss, hh = summary.group.hero;
  console.log(`fit-hitboxes: foes/bosses: ${fb.sheets + bb.sheets} sheets, ${fb.states + bb.states} states, ${fb.frames + bb.frames} frames, ${fb.rects + bb.rects} rects; coverage avg ${((fb.avgCov * fb.frames + bb.avgCov * bb.frames) / Math.max(1, fb.frames + bb.frames)).toFixed(4)} min ${Math.min(fb.minCov, bb.minCov)}; transparent inside avg ${((fb.avgTp * fb.frames + bb.avgTp * bb.frames) / Math.max(1, fb.frames + bb.frames)).toFixed(4)} max ${Math.max(fb.maxTp, bb.maxTp)}`);
  console.log(`fit-hitboxes: hero: ${hh.sheets} sheets, ${hh.states} states, ${hh.frames} frames, ${hh.rects} rects; coverage avg ${hh.avgCov} min ${hh.minCov}; transparent inside avg ${hh.avgTp} max ${hh.maxTp}; per-rect transparent avg ${hh.avgRectTp} max ${hh.maxRectTp}`);
  if (statsOnly) return;
  if (check) {
    if (current.replace(/\s+/g, '') !== block.replace(/\s+/g, '')) { console.error('fit-hitboxes: SHAPE_DATA is stale; run node tools/works/art/fit-hitboxes.mjs'); process.exitCode = 1; }
    else console.log('fit-hitboxes: SHAPE_DATA is current');
    return;
  }
  fs.writeFileSync(file, src.slice(0, a) + block + src.slice(b));
  console.log('fit-hitboxes: rewrote js/entities/hitboxes.js SHAPE_DATA');
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  main(process.argv.slice(2)).catch(e => { console.error(`fit-hitboxes: ${e && e.message || e}`); process.exitCode = 1; });
}
