// Pure geometry for the Room editor's art-layer items (scenery): one rule shared by the game
// (js/works/custom/art.js), the editor's whole-room view and its game-camera preview, the save
// validator's bounds, and the tests. No DOM here, so Node can import it.
//
// An item is stored as room pixels (x, y = its top-left in the room) plus:
//   fit     'once' (default, as drawn) | 'stretch' (fill the whole room) |
//           'cover' (fill the room, cropping the overflow) | 'tile' (repeat to fill the room)
//   scale   how big the drawing is drawn (1 = as drawn); cover multiplies its fill scale by it
//   repeat / repeatY  legacy sideways/downward spacing in px for 'once' items (0 = only once)
//   depth   how far the picture is from the camera (see effectiveDepth)
//
// Where an item lands on the 480x270 screen (the game's formula, kept exactly):
//   sx = x - cam.x * d - mid.x * (1 - d)        (the same for y)
// mid is the camera position with the view in the middle of the room, so at that camera every
// depth lands at screen x = it.x - mid.x: exactly where the editor's whole-room view shows it.
// Depth 1 moves with the room, 0 stays put on the screen, in between is far away, above 1 is
// close foreground.
//
// Resize anchoring (for rooms-world's resizeRoom): an item's screen position at the room's
// left/top camera (cam = 0) is x - mid.x * (1 - d). Growing a room to the right/bottom keeps
// that entry view identical when x grows by (newMid - oldMid) * (1 - d) — depth 1 items keep
// their room x (they are pinned to the terrain), depth 0 items keep their screen position at
// every camera, and far items move part-way. resizeDelta/translatedForResize/anchoredForRoom
// below implement exactly that; grow-then-shrink-back is the identity (rounded to whole px).

export const VIEW_W = 480, VIEW_H = 270;
export const FIT_MODES = ['once', 'stretch', 'cover', 'tile'];
// Defence in depth against a pathological repeat (BGL-7): the editor's whole-room view never
// stamps more than MAX_ITEM_STAMPS copies of one item (stampInfo reports when that cap bites,
// and the view draws top-left first). On the game screen a *tiled* item is generated only for
// the visible window and never truncated, so however small the tile the screen cannot be left
// partly uncovered (V1-backdrops-5); a 'once' item repeating on both axes is capped at
// MAX_SCREEN_STAMPS visible copies — the editor hint names both caps (V2-BG-4).
export const MAX_ITEM_STAMPS = 8192;
export const MAX_SCREEN_STAMPS = 32768;
export const REPEAT_MAX = 4096;

const num = v => (Number.isFinite(+v) && v !== null && v !== undefined && v !== '' ? +v : NaN);
const dim = v => { const n = +v; return Number.isFinite(n) && n > 0 ? n : 0; };

// The camera position with the view in the middle of a room w x h pixels.
export const roomMid = (w, h) => ({ x: Math.max(0, (dim(w) - VIEW_W) / 2), y: Math.max(0, (dim(h) - VIEW_H) / 2) });

// The stored depth, or the layer's default (sky pictures sit far away at 0.2, the rest move
// with the room at 1).
export function rawDepth(it) {
  const d = num(it && it.depth);
  return Number.isFinite(d) ? d : it && it.layer === 'sky' ? 0.2 : 1;
}
export const defaultDepthForLayer = layer => (layer === 'sky' ? 0.2 : 1);

// The depth after the player's parallax setting: off pins far layers to the screen and near
// ones to the room, reduced halves the drift (the shipped behaviour in custom/art.js).
export function effectiveDepth(it, parallax = 'full') {
  const d = rawDepth(it);
  if (parallax === 'off') return d < 1 ? 0 : 1;
  if (parallax === 'reduced') return 1 + (d - 1) * 0.5;
  return d;
}

// How big the drawing is drawn: the game's clamp (0.05..16), with a missing/zero size meaning 1.
export function itemScale(it) {
  const s = +(it && it.scale) || 1;
  return Math.max(0.05, Math.min(16, s));
}

// One repeat rule everywhere (BGL-7): 0 (or missing/negative) means "only once"; any positive
// spacing is at least 1 px and at most REPEAT_MAX, so the editor, the game and the validator
// all stamp at the same spacing and a saved 0.5 cannot become a flood of half-pixel copies.
export function effectiveRepeat(v) {
  const n = +v;
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(1, Math.min(REPEAT_MAX, n));
}

export function normalizeFit(it) {
  const f = it && it.fit;
  return FIT_MODES.includes(f) ? f : 'once';
}
const fitsToRoom = fit => fit === 'stretch' || fit === 'cover' || fit === 'tile';

// The whole-room rects of one item, in room pixels: what the editor's whole-room view draws and
// what visibility/stamp counts are judged by. A 'once' item with repeat tiles across the room
// (anchored at its x/y, as the editor has always drawn it); fitting items fill the room, so a
// resize can never leave them covering only the patch they were dropped on (BGL-2).
export function roomRects(it, imgW, imgH, levelW, levelH) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  if (!it || !iw || !ih) return [];
  const fit = normalizeFit(it), s = itemScale(it);
  const bw = iw * s, bh = ih * s;
  const x = Number.isFinite(+it.x) ? +it.x : 0, y = Number.isFinite(+it.y) ? +it.y : 0;
  if (fit === 'stretch') return [{ x: 0, y: 0, w: W, h: H }];
  if (fit === 'cover') {
    const cs = Math.max(W / iw, H / ih) * s, w = iw * cs, h = ih * cs;
    return [{ x: (W - w) / 2, y: (H - h) / 2, w, h }];
  }
  let xs, ys;
  if (fit === 'tile') { xs = axisStarts(x, bw, 0, W, bw); ys = axisStarts(y, bh, 0, H, bh); }
  else {
    const rx = effectiveRepeat(it.repeat), ry = effectiveRepeat(it.repeatY);
    xs = rx ? axisStarts(x, rx, 0, W, bw) : [x];
    ys = ry ? axisStarts(y, ry, 0, H, bh) : [y];
  }
  const out = [];
  outer: for (const yy of ys) for (const xx of xs) {
    out.push({ x: xx, y: yy, w: bw, h: bh });
    if (out.length >= MAX_ITEM_STAMPS) break outer;
  }
  return out;
}

// axisStarts(anchor, step, lo, hi, size): every start p = anchor + k*step whose rect
// [p, p+size] intersects [lo, hi], smallest first, capped at MAX_ITEM_STAMPS entries.
export function axisStarts(anchor, step, lo, hi, size) {
  const [k0, k1] = axisRange(anchor, step, lo, hi, size);
  const out = [];
  for (let k = k0; k <= k1 && out.length < MAX_ITEM_STAMPS; k++) out.push(anchor + k * step);
  return out;
}
function axisRange(anchor, step, lo, hi, size) {
  if (!(step > 0) || hi <= lo) return [1, 0];
  const k0 = Math.floor((lo - size - anchor) / step) + 1;
  const k1 = Math.ceil((hi - anchor) / step) - 1;
  return [k0, k1];
}

// How many copies the whole-room view stamps for this item, without drawing them: { count,
// capped } where capped means the true count is over MAX_ITEM_STAMPS (the room view draws only
// the first MAX_ITEM_STAMPS copies, top-left first; the game screen draws every visible tile).
export function stampInfo(it, imgW, imgH, levelW, levelH) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  if (!it || !iw || !ih) return { count: 0, capped: false };
  const fit = normalizeFit(it);
  if (fitsToRoom(fit) && fit !== 'tile') return { count: 1, capped: false };
  const s = itemScale(it), bw = iw * s, bh = ih * s;
  const x = Number.isFinite(+it.x) ? +it.x : 0, y = Number.isFinite(+it.y) ? +it.y : 0;
  let nx = 1, ny = 1;
  if (fit === 'tile') {
    const [a, b] = axisRange(x, bw, 0, W, bw), [c, d] = axisRange(y, bh, 0, H, bh);
    nx = Math.max(0, b - a + 1); ny = Math.max(0, d - c + 1);
  } else {
    const rx = effectiveRepeat(it.repeat), ry = effectiveRepeat(it.repeatY);
    if (rx) { const [a, b] = axisRange(x, rx, 0, W, bw); nx = Math.max(0, b - a + 1); }
    if (ry) { const [a, b] = axisRange(y, ry, 0, H, bh); ny = Math.max(0, b - a + 1); }
  }
  const count = nx * ny;
  return { count, capped: count > MAX_ITEM_STAMPS };
}

// The item's rects on the 480 x 270 screen at camera `cam` (room pixels), culled to the view.
// Fitting items are generated only where they can be seen (a tiled wall in a huge room does not
// stamp the whole room every frame); 'once' items keep the game's long-standing screen tiling
// for repeat, so a repeating skyline fills the screen at every camera exactly as before.
export function screenRects(it, imgW, imgH, levelW, levelH, cam = {}, parallax = 'full') {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  if (!it || !iw || !ih) return [];
  const fit = normalizeFit(it), s = itemScale(it);
  const bw = iw * s, bh = ih * s;
  const d = effectiveDepth(it, parallax), mid = roomMid(W, H);
  const cx = Number.isFinite(+cam?.x) ? +cam.x : 0, cy = Number.isFinite(+cam?.y) ? +cam.y : 0;
  const toScreen = r => ({
    x: Math.round(r.x - cx * d - mid.x * (1 - d)),
    y: Math.round(r.y - cy * d - mid.y * (1 - d)),
    w: r.w, h: r.h,
  });
  // The game's long-standing cull (drawItem before layer-fit): a rect merely touching the
  // screen edge is still drawn (it paints nothing, but the call and its position are the
  // same as they always were — the mid-camera contract P1 pins exactly this edge).
  const onScreen = r => r.x + r.w >= 0 && r.x <= VIEW_W && r.y + r.h >= 0 && r.y <= VIEW_H;
  if (fit === 'once') {
    const x = Number.isFinite(+it.x) ? +it.x : 0, y = Number.isFinite(+it.y) ? +it.y : 0;
    const base = toScreen({ x, y, w: bw, h: bh });
    const rx = effectiveRepeat(it.repeat), ry = effectiveRepeat(it.repeatY);
    if (!rx && !ry) return onScreen(base) ? [base] : [];
    const xs = rx ? axisStarts(base.x, rx, 0, VIEW_W, bw) : [base.x];
    const ys = ry ? axisStarts(base.y, ry, 0, VIEW_H, bh) : [base.y];
    const out = [];
    outer: for (const yy of ys) for (const xx of xs) {
      const r = { x: xx, y: yy, w: bw, h: bh };
      if (onScreen(r)) out.push(r);
      if (out.length >= MAX_SCREEN_STAMPS) break outer;
    }
    return out;
  }
  if (fit === 'tile') {
    // The room window the screen can see, in room pixels (inverse of toScreen). Generated
    // only where it can be seen and never truncated: however small the tile, every visible
    // copy is drawn, so the screen is never left partly uncovered (V1-backdrops-5).
    const x = Number.isFinite(+it.x) ? +it.x : 0, y = Number.isFinite(+it.y) ? +it.y : 0;
    const loX = cx * d + mid.x * (1 - d), loY = cy * d + mid.y * (1 - d);
    const xs = axisStarts(x, bw, Math.max(0, loX), Math.min(W, loX + VIEW_W), bw);
    const ys = axisStarts(y, bh, Math.max(0, loY), Math.min(H, loY + VIEW_H), bh);
    const out = [];
    for (const yy of ys) for (const xx of xs) out.push(toScreen({ x: xx, y: yy, w: bw, h: bh }));
    return out;
  }
  return roomRects(it, iw, ih, W, H).map(toScreen).filter(onScreen);
}
// Is any copy of the item inside the room rect? (Seen by the editor's whole-room view; the
// shrink-prune in room-resize judges by this, so a repeating item whose origin fell outside
// but whose copies tile the retained room is kept — BGL-4.) Arithmetic form of the roomRects
// test (perf-editor-made): axisStarts only ever yields starts whose rect intersects the room
// on that axis, the Cartesian product therefore intersects on both axes whenever both axis
// lists are non-empty (the first stamp already does, so the stamp cap cannot hide it), and a
// single 'once' rect is a plain interval test — exactly the roomRects().some() result, with
// no rects materialised (the editor's item list calls this per item per render).
export function itemVisibleInRoom(it, imgW, imgH, levelW, levelH) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  if (!it || !iw || !ih) return false;
  const fit = normalizeFit(it), s = itemScale(it);
  if (fit === 'stretch') return true;
  if (fit === 'cover') return true; // centred with positive size: always overlaps the room
  const bw = iw * s, bh = ih * s;
  const x = Number.isFinite(+it.x) ? +it.x : 0, y = Number.isFinite(+it.y) ? +it.y : 0;
  const rangeCount = (anchor, step, size, span) => { const [a, b] = axisRange(anchor, step, 0, span, size); return Math.max(0, b - a + 1); };
  let xVis, yVis;
  if (fit === 'tile') {
    xVis = rangeCount(x, bw, bw, W) > 0;
    yVis = rangeCount(y, bh, bh, H) > 0;
  } else {
    const rx = effectiveRepeat(it.repeat), ry = effectiveRepeat(it.repeatY);
    xVis = rx ? rangeCount(x, rx, bw, W) > 0 : (x + bw > 0 && x < W);
    yVis = ry ? rangeCount(y, ry, bh, H) > 0 : (y + bh > 0 && y < H);
  }
  return xVis && yVis;
}

// Does any stamp of the item (roomRects, caps included) contain the room point (px, py)?
// The editor's hit test, without materialising up to MAX_ITEM_STAMPS rects per item per
// mousemove (perf-editor-made). The result is exactly roomRects(...).some(r => px >= r.x &&
// px < r.x + r.w && py >= r.y && py < r.y + r.h): per-axis stamp lists are axisStarts capped
// at MAX_ITEM_STAMPS entries, stamps are enumerated row-major (y outer, x inner) and the
// total is capped, so a containing stamp counts only when its row-major index is below the
// cap — dense tiny tiles over a huge room keep the old top-left-first reach.
export function itemContainsPoint(it, imgW, imgH, levelW, levelH, px, py) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  if (!it || !iw || !ih || !Number.isFinite(px) || !Number.isFinite(py)) return false;
  const fit = normalizeFit(it), s = itemScale(it);
  if (fit === 'stretch') return px >= 0 && px < W && py >= 0 && py < H;
  if (fit === 'cover') {
    const cs = Math.max(W / iw, H / ih) * s, w = iw * cs, h = ih * cs;
    const x = (W - w) / 2, y = (H - h) / 2;
    return px >= x && px < x + w && py >= y && py < y + h;
  }
  const bw = iw * s, bh = ih * s;
  const x = Number.isFinite(+it.x) ? +it.x : 0, y = Number.isFinite(+it.y) ? +it.y : 0;
  // The smallest stamp index on one axis whose rect contains p, as { rel, count } within the
  // capped axisStarts list (rel = index in that list), or null when no listed stamp contains p.
  const axisHit = (anchor, step, size, span, p) => {
    if (!step) return (p >= anchor && p < anchor + size) ? { rel: 0, count: 1 } : null;
    const [k0, k1] = axisRange(anchor, step, 0, span, size);
    const count = Math.min(Math.max(0, k1 - k0 + 1), MAX_ITEM_STAMPS);
    if (!count) return null;
    const kFloor = Math.floor((p - anchor) / step);
    const kLo = Math.floor((p - size - anchor) / step);
    let best = null;
    for (const k of [kLo - 1, kLo, kLo + 1, k0, kFloor - 1, kFloor, kFloor + 1]) {
      const start = anchor + k * step;
      if (p >= start && p < start + size) {
        const rel = k - k0;
        if (rel >= 0 && rel < count && (best === null || rel < best)) best = rel;
      }
    }
    return best === null ? null : { rel: best, count };
  };
  const rx = fit === 'tile' ? bw : effectiveRepeat(it.repeat);
  const ry = fit === 'tile' ? bh : effectiveRepeat(it.repeatY);
  const ax = axisHit(x, rx, bw, W, px), ay = axisHit(y, ry, bh, H, py);
  if (!ax || !ay) return false;
  return ay.rel * ax.count + ax.rel < MAX_ITEM_STAMPS;
}

// A complete, regular, non-overlapping stamp grid, as a pattern-fill plan — or null when the
// stamps are not one (perf-editor-made). The renderers (js/works/custom/art.js drawItem, the
// Room editor's game-camera preview) replace hundreds of drawImage stamps of a tiled or
// repeating picture with one pattern fill; that is pixel-identical only for an exact grid:
// every stamp the same integer size, starts on an integer lattice (row-major, as roomRects
// and screenRects emit) with step at least the stamp size on both axes (no overlap —
// overlapping copies paint over each other in stamp order, which a pattern cannot say).
// { x, y, w, h } is the union rect; a fill translated to (x, y) tiles the (stepX, stepY)
// pattern cell over exactly the stamp rects. Null (the stamp loop) for everything else:
// fractional sizes or anchors, gappy rows, different rect sizes, few stamps.
export const PATTERN_MIN_STAMPS = 12;
export function stampGridPlan(rects) {
  if (!Array.isArray(rects) || rects.length < PATTERN_MIN_STAMPS) return null;
  const bw = rects[0].w, bh = rects[0].h;
  if (!Number.isInteger(bw) || !Number.isInteger(bh) || bw <= 0 || bh <= 0) return null;
  let stepX = null, stepY = null, cols = null, rows = 0;
  let rowY = rects[0].y, rowStartX = null, rowCount = 0, prevX = null;
  for (const r of rects) {
    if (!r || r.w !== bw || r.h !== bh || !Number.isInteger(r.x) || !Number.isInteger(r.y)) return null;
    if (r.y !== rowY) {
      if (cols === null) cols = rowCount;
      else if (rowCount !== cols) return null;
      const dy = r.y - rowY;
      if (stepY === null) stepY = dy;
      else if (dy !== stepY) return null;
      rows++; rowY = r.y; rowCount = 0; prevX = null;
    }
    if (rowCount === 0) {
      if (rowStartX === null) rowStartX = r.x;
      else if (r.x !== rowStartX) return null;
    } else {
      const dx = r.x - prevX;
      if (stepX === null) stepX = dx;
      else if (dx !== stepX) return null;
    }
    prevX = r.x; rowCount++;
  }
  if (cols === null) cols = rowCount;
  else if (rowCount !== cols) return null;
  rows++;
  if (stepX === null) stepX = bw;
  if (stepY === null) stepY = bh;
  if (!(stepX >= bw) || !(stepY >= bh)) return null;
  return { x: rowStartX, y: rects[0].y, w: (cols - 1) * stepX + bw, h: (rows - 1) * stepY + bh, stepX, stepY, bw, bh, cols, rows };
}
// --- will the game ever show it? ---------------------------------------------------------------
// Being inside the room is not enough: a picture with depth below 1 moves slower than the camera,
// so near the ends of a wide or tall room no camera ever brings it on screen (and one above 1 can
// pass by from just outside). The editor's list and canvas, the save check, "Bring in" and the
// resize all ask this one question, judged with the player's parallax setting at its default.
export const MIN_SHOWN_PX = 8; // half a tile (all of a smaller picture) must reach the screen

// One axis: the screen position travels between its values at the two ends of the camera's run;
// with a repeat spacing, any copy (k * step away) will do.
function axisShown(p, step, size, span, view, d, minPx) {
  const maxCam = Math.max(0, span - view), mid = maxCam / 2;
  const a = Math.round(p - mid * (1 - d)), b = Math.round(p - maxCam * d - mid * (1 - d));
  const need = Math.min(minPx, size, view);
  const from = Math.min(a, b), to = Math.max(a, b), min = need - size, max = view - need;
  if (!step) return from <= max && to >= min;
  return Math.ceil((min - to) / step) <= Math.floor((max - from) / step);
}

// Does some camera position put at least minPx x minPx of the picture (or of a copy) on screen?
// Room-fitting pictures always show: they fill what the middle camera sees.
export function itemShownInGame(it, imgW, imgH, levelW, levelH, minPx = MIN_SHOWN_PX) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  if (!it || !iw || !ih) return false;
  const fit = normalizeFit(it), s = itemScale(it);
  if (fitsToRoom(fit)) return true;
  const x = Number.isFinite(+it.x) ? +it.x : 0, y = Number.isFinite(+it.y) ? +it.y : 0;
  const d = rawDepth(it);
  return axisShown(x, effectiveRepeat(it.repeat), iw * s, W, VIEW_W, d, minPx)
    && axisShown(y, effectiveRepeat(it.repeatY), ih * s, H, VIEW_H, d, minPx);
}

// The exact whole-pixel range of one axis position the shown rule accepts (no repeat):
// axisShown there, nowhere outside it. The formula ignores the game's screen rounding, so the
// ends are walked to the exact pixels the rule itself accepts (off by at most the padding).
function axisShownRange(size, span, view, d, minPx) {
  const maxCam = Math.max(0, span - view), mid = maxCam / 2;
  const c1 = mid * (1 - d), c2 = maxCam * d + mid * (1 - d);
  const need = Math.min(minPx, size, view);
  let lo = Math.ceil(need - size + Math.min(c1, c2)) - 2;
  let hi = Math.floor(view - need + Math.max(c1, c2)) + 2;
  while (lo <= hi && !axisShown(lo, 0, size, span, view, d, minPx)) lo++;
  while (hi >= lo && !axisShown(hi, 0, size, span, view, d, minPx)) hi--;
  while (axisShown(lo - 1, 0, size, span, view, d, minPx)) lo--;
  while (axisShown(hi + 1, 0, size, span, view, d, minPx)) hi++;
  return [lo, hi];
}

// The most of the picture reaching the screen on one axis, over every camera (and, with a
// repeat spacing, every copy): the screen position travels one interval, and the overlap is
// trapezoidal, peaking where the picture covers the screen's width (or is covered by it).
// The game rounds the screen position, so the travel is judged between the rounded ends
// (every whole position between them included: an upper bound when depth > 1 steps past some).
function axisMaxOverlap(p, step, size, span, view, d) {
  const maxCam = Math.max(0, span - view), mid = maxCam / 2;
  const c1 = mid * (1 - d), c2 = maxCam * d + mid * (1 - d);
  const sLo = p - Math.max(c1, c2), sHi = p - Math.min(c1, c2);
  const peak = Math.min(size, view);
  const pLo = Math.min(0, view - size), pHi = Math.max(0, view - size);
  const cover = s => Math.max(0, Math.min(view, s + size) - Math.max(0, s));
  const bestFor = (a, b) => (a <= pHi && b >= pLo ? peak : b < pLo ? cover(b) : cover(a));
  const bestAt = off => bestFor(Math.round(sLo + off), Math.round(sHi + off));
  if (!step) return bestAt(0);
  if (sHi - sLo >= step) return peak; // the copies' travel overlaps itself: every spot is reached
  let best = 0;
  const k0 = Math.floor((-size - sHi) / step), k1 = Math.ceil((view - sLo) / step);
  for (let k = k0; k <= k1 && best < peak; k++) best = Math.max(best, bestAt(k * step));
  return best;
}

// How much of a lost picture the game does show, in whole pixels on its thinnest axis: the
// largest share reaching the screen at any camera (copies included), rounded up so "at most
// N px" is always true. 0 when no camera shows any of it; a small positive number (under
// MIN_SHOWN_PX) for a sliver the old words called "never shown" (V6-backdrops-3). Shown
// pictures are not asked this; room-fitting ones cover the screen, so they report their
// full thinnest side.
export function itemShownPx(it, imgW, imgH, levelW, levelH) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  if (!it || !iw || !ih) return 0;
  const s = itemScale(it), bw = iw * s, bh = ih * s;
  if (fitsToRoom(normalizeFit(it))) return Math.ceil(Math.min(bw, bh, VIEW_W, VIEW_H) - 1e-9);
  const x = Number.isFinite(+it.x) ? +it.x : 0, y = Number.isFinite(+it.y) ? +it.y : 0;
  const d = rawDepth(it);
  const px = Math.min(
    axisMaxOverlap(x, effectiveRepeat(it.repeat), bw, W, VIEW_W, d),
    axisMaxOverlap(y, effectiveRepeat(it.repeatY), bh, H, VIEW_H, d));
  return px <= 0 ? 0 : Math.ceil(px - 1e-9);
}

// Why a picture is as good as lost, or '' when the game shows it (or its size is unknown):
// 'outside' (it is not in the room) or 'unseen' (in the room, but never on screen at its depth).
export function itemLost(it, imgW, imgH, levelW, levelH) {
  if (!it || !dim(imgW) || !dim(imgH) || itemShownInGame(it, imgW, imgH, levelW, levelH)) return '';
  return itemShownInGame({ ...it, depth: 1 }, imgW, imgH, levelW, levelH) ? 'unseen' : 'outside';
}
export const itemOutsideRoom = (it, imgW, imgH, levelW, levelH) => itemLost(it, imgW, imgH, levelW, levelH) === 'outside';

// The part of the room's picture coordinates that the screen passes over at this item's depth.
export function seenRect(it, levelW, levelH) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const d = rawDepth(it), mid = roomMid(W, H);
  const axis = (m, view) => {
    const a = m * (1 - d), b = m * (1 + d);
    return [Math.min(a, b), Math.max(a, b) - Math.min(a, b) + view];
  };
  const [x, w] = axis(mid.x, VIEW_W), [y, h] = axis(mid.y, VIEW_H);
  return { x, y, w, h };
}

// "Bring in" for a lost picture: the nearest spot where it is wholly inside the room and wholly
// on screen at some camera (centred when it is too big for that at its depth). A repeating axis
// that already shows is left alone; room-fitting pictures are never lost.
export function broughtIn(it, imgW, imgH, levelW, levelH) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  const x = Number.isFinite(+it?.x) ? +it.x : 0, y = Number.isFinite(+it?.y) ? +it.y : 0;
  if (!iw || !ih || fitsToRoom(normalizeFit(it))) return { x, y };
  const s = itemScale(it), d = rawDepth(it);
  const place = (v, step, size, span, view) => {
    if (step && axisShown(v, step, size, span, view, d, MIN_SHOWN_PX)) return v;
    const edge = Math.max(0, (span - view) / 2 * (1 - Math.abs(d)));
    const lo = Math.ceil(edge), hi = Math.floor(span - size - edge);
    const middle = Math.round((span - size) / 2);
    if (lo > hi) return middle;
    const near = Math.max(lo, Math.min(hi, v)), inward = near + Math.sign(middle - near);
    // Screen rounding can leave a sliver of a picture 1px short at the very edge of the range.
    return [near, inward].find(c => axisShown(c, 0, size, span, view, d, MIN_SHOWN_PX)) ?? middle;
  };
  return {
    x: place(x, effectiveRepeat(it.repeat), iw * s, W, VIEW_W),
    y: place(y, effectiveRepeat(it.repeatY), ih * s, H, VIEW_H),
  };
}

// Is a scenery entry carrying nothing at all? (The editor's tidy step drops such entries
// before saving.) A borrowed wall (likeWall) or custom sky colours are content on their own:
// a new room created with the dialog's wall ticked has exactly that and nothing else yet,
// and deleting the entry would silently take the promised wall with it (V1/BGL-5 wave 5).
export function sceneryEntryEmpty(sc) {
  if (!sc || typeof sc !== 'object') return true;
  return !(Array.isArray(sc.items) && sc.items.length)
    && !Object.keys(isObjShallow(sc.tiles) ? sc.tiles : {}).length
    && !sc.hideSky && !sc.hideWall && !sc.edgeShadows && !sc.likeWall && !sc.sky;
}
const isObjShallow = v => !!v && typeof v === 'object' && !Array.isArray(v);

// Clamp an item's position so it can be dragged/typed/pasted back into view (BGL-8): a 'once'
// picture may overhang an edge as long as MIN_SHOWN_PX of it stays in the room (a backdrop
// bleeding off an edge stays legal), a repeating picture's anchor is folded modulo its spacing into the room (the same
// copies, starting inside), and a room-fitting picture's position is left alone. When the
// spacing is wider than the room, a folded phase can still strand every copy outside (no
// representative intersects the room): that axis then falls back to clamping into
// the room — not the overhang range — accepting the phase shift only in that stranded
// case, and making the clamp idempotent: a rescued anchor in [0, span) folds to itself
// (stranded implies spacing > span), so re-clamping never teleports it (V3-BG-1).
//
// The clamp must agree with the shown-on-screen rule (V6-backdrops-1): a picture closer than
// the room (depth > 1) can sit outside the room and still pass the screen, and growing a room
// legitimately parks it there (x = -360 in a 6-screen room). The old clamp ignored depth and
// snapped it to the room's edge on any touch — a 1px nudge moved it 320px. So per axis the
// allowed range is the UNION of the room-overhang range and the shown range: at depth <= 1
// the shown range lies inside the room range, so the clamp is exactly the old one; above 1
// the shown range reaches past the room, and the clamp stops at its edge instead. A position
// the game shows is therefore never moved (a nudge moves by exactly the nudge), the nearest
// allowed spot wins, and the bounds are fixed points, so the clamp stays idempotent. A
// repeating axis keeps its phase-preserving fold (the same copies; at depth <= 1 a shown
// picture's fold is never stranded, since its on-screen copy lies in the room); only when a
// folded phase would strand every copy outside the room while the picture still shows on
// screen from outside (depth > 1) does the shown copy win over the stranded-phase rescue.
export function clampedPos(it, imgW, imgH, levelW, levelH) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  const x = Number.isFinite(+it?.x) ? +it.x : 0, y = Number.isFinite(+it?.y) ? +it.y : 0;
  if (!iw || !ih || fitsToRoom(normalizeFit(it))) return { x, y };
  const s = itemScale(it), bw = iw * s, bh = ih * s;
  const d = rawDepth(it);
  const place = (v, step, span, size, view) => {
    const need = Math.min(MIN_SHOWN_PX, size), last = Math.floor(span - need);
    if (!step) {
      const [sLo, sHi] = axisShownRange(size, span, view, d, MIN_SHOWN_PX);
      const lo = Math.min(Math.ceil(need - size), sLo), hi = Math.max(last, sHi);
      return Math.max(lo, Math.min(hi, v));
    }
    const f = ((v % step) + step) % step;
    const shown = q => axisShown(q, step, size, span, view, d, MIN_SHOWN_PX);
    if (f <= last || f - step + size >= need) // a copy still shows in the room
      return shown(v) && !shown(f) ? v : f; // folding keeps the copies; never lose a shown picture to rounding
    if (shown(v)) return shown(f) ? f : v; // stranded in the room, but on screen from outside: keep the phase
    return Math.max(0, Math.min(last, v)); // stranded phase: fold-stable rescue (V3-BG-1)
  };
  return {
    x: place(x, effectiveRepeat(it.repeat), W, bw, VIEW_W),
    y: place(y, effectiveRepeat(it.repeatY), H, bh, VIEW_H),
  };
}

// Where the Room editor's Game-camera preview frame (480x270 at the view zoom) must be drawn
// on the stage canvas so it is always wholly on screen (V6-backdrops-2): at its natural place
// (the room spot the camera is over) when that fits, slid into view when it would spill past
// an edge, and scaled down when the frame itself is bigger than the stage. Pure CSS pixels;
// `view` is {x, y, zoom} like the editor's. The returned rect is {x, y, w, h, scale}.
export function gameCamFrameRect(camX, camY, view, stageW, stageH) {
  const zoom = view && Number.isFinite(+view.zoom) && +view.zoom > 0 ? +view.zoom : 1;
  const vx = view && Number.isFinite(+view.x) ? +view.x : 0, vy = view && Number.isFinite(+view.y) ? +view.y : 0;
  const W = dim(stageW) || VIEW_W, H = dim(stageH) || VIEW_H;
  const fw = VIEW_W * zoom, fh = VIEW_H * zoom;
  const scale = Math.max(0, Math.min(1, (W - 16) / fw, (H - 16) / fh)) || 1;
  const w = fw * scale, h = fh * scale;
  const slide = (want, size, stage) => (size >= stage - 16 ? (stage - size) / 2 : Math.max(8, Math.min(stage - 8 - size, want)));
  return {
    x: slide(vx + camX * zoom, w, W),
    y: slide(vy + camY * zoom, h, H),
    w, h, scale,
  };
}

// --- captions on the art canvas (V7-backdrops-1) ---------------------------------------------
// One placement rule for every caption the Room editor draws in the art views: the text box
// must lie inside its frame and inside the canvas, and must not overlap a caption already
// placed. Text is wrapped to the room it is given and scaled down only when wrapping alone
// does not fit, so at a fitted zoom (where the 480px middle-screen frame is ~130 stage px
// wide) the words stay at full size on a few lines instead of spilling over the frame's
// border. `measure(text, size)` returns the width of `text` at `size` in the caller's units
// (the canvas's measureText in the editor, a monospace approximation in tests). All rects are
// {x, y, w, h} in one unit system: room pixels in the whole-room view, CSS pixels in the
// Game-camera preview. Placement returns {lines, fontSize, x, y, w, h} or null when the
// frame ∩ canvas intersection (after padding) has no room at a readable size — the caption's
// frame is off screen, covered by earlier captions, or visible only as a sliver then.
export const CAPTION_LINE_H = 1.25;

// Wrap `text` into lines of at most `innerW`, at the largest font size up to `baseSize`
// whose wrapped block also fits `innerH` (rewrapping at each smaller size, so a narrow
// frame gets fewer, shorter lines at a readable size instead of one shrunken block). A
// single word wider than `innerW` shrinks with the font rather than breaking mid-word.
// "Fits at this size" is monotone in the size, so a binary search finds the largest fit.
// `minSize` (in the caller's units, default 0) is a readable floor: when even the minimum
// does not fit, the result is null instead of a sub-pixel size nobody can read (V8-BG-2) —
// the caller then omits the caption, which also frees its slot for later captions.
export function fitCaptionText(text, innerW, innerH, baseSize, measure, minSize = 0) {
  const W = dim(innerW), H = dim(innerH), base = dim(baseSize);
  const min = Math.min(dim(minSize), base);
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  if (!W || !H || !base || !words.length || typeof measure !== 'function') return null;
  const at = font => {
    const lines = [];
    let line = words[0];
    for (const word of words.slice(1)) {
      const joined = `${line} ${word}`;
      if (measure(joined, font) <= W) line = joined;
      else { lines.push(line); line = word; }
    }
    lines.push(line);
    const w = Math.max(...lines.map(l => measure(l, font)));
    const h = lines.length * font * CAPTION_LINE_H;
    return w <= W && h <= H ? { lines, fontSize: font, w, h } : null;
  };
  const full = at(base);
  if (full) return full;
  if (min > 0 && !at(min)) return null;
  let lo = min, hi = base;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid)) lo = mid; else hi = mid;
  }
  return lo > 0 ? at(lo) : null;
}

const captionRect = r => {
  if (!r || !Number.isFinite(+r.x) || !Number.isFinite(+r.y) || !Number.isFinite(+r.w) || !Number.isFinite(+r.h)) return null;
  const rect = { x: +r.x, y: +r.y, w: +r.w, h: +r.h };
  return rect.w > 0 && rect.h > 0 ? rect : null;
};
const captionOverlap = (a, b) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;
// The pieces of `region` left after removing every occupied box (guillotine cuts), so a
// caption placed in one piece is inside the region and clear of everything already placed.
function captionFreePieces(region, occupied) {
  let pieces = [region];
  for (const o of occupied) {
    const next = [];
    for (const p of pieces) {
      if (!captionOverlap(p, o)) { next.push(p); continue; }
      const x0 = Math.max(p.x, o.x), x1 = Math.min(p.x + p.w, o.x + o.w);
      const y0 = Math.max(p.y, o.y), y1 = Math.min(p.y + p.h, o.y + o.h);
      if (x0 > p.x) next.push({ x: p.x, y: p.y, w: x0 - p.x, h: p.h });
      if (x1 < p.x + p.w) next.push({ x: x1, y: p.y, w: p.x + p.w - x1, h: p.h });
      if (y0 > p.y) next.push({ x: x0, y: p.y, w: x1 - x0, h: y0 - p.y });
      if (y1 < p.y + p.h) next.push({ x: x0, y: y1, w: x1 - x0, h: p.y + p.h - y1 });
    }
    pieces = next;
  }
  return pieces.filter(p => p.w > 0 && p.h > 0);
}

// Place one caption: `frame` is the rect it belongs to, `canvas` the visible stage rect,
// `occupied` the boxes of captions already placed this frame. `corner` ('tl' default, 'tr',
// 'bl', 'br', 'cc') is where in frame ∩ canvas the block prefers to sit; `at` overrides with a
// preferred top-left point (clamped into the space). `minSize` is the readable floor in the
// caller's units (default half the base size): a caption that only fits below it — a sliver
// of visible frame — is omitted (null) instead of drawn unreadably small (V8-BG-2).
// Candidates (the preferred spot, the frame's other corners at full fit, and the text
// refitted into each free piece left by the occupied boxes) are ranked by the distance from
// the preferred point to the box, so a blocked ghost label steps just past the label in its
// way instead of flying to a far canvas corner (V8-BG-1); ties prefer the larger font. The first clear
// candidate wins; free-piece candidates are clear by construction. Since wave 11 (V9-BG-2)
// the ranked set also holds the text refitted SMALLER — at the readable minimum, the floor
// kept — at the preferred spot and slid to each occupied box's edges (the nearest readable
// spot is often the small box tucked against the block, where the full-size box is blocked
// only at its far edge); the full-size fit slid to those edges is ranked alongside, so a
// same-spot full-size box still wins its tie.
export function placeCaption(text, { frame, canvas, baseSize, measure, pad = 0, at = null, corner = 'tl', occupied = [], minSize = null } = {}) {
  const F = captionRect(frame), C = captionRect(canvas);
  if (!F || !C) return null;
  const p = Math.max(0, +pad || 0);
  const x0 = Math.max(F.x, C.x) + p, y0 = Math.max(F.y, C.y) + p;
  const region = { x: x0, y: y0, w: Math.min(F.x + F.w, C.x + C.w) - p - x0, h: Math.min(F.y + F.h, C.y + C.h) - p - y0 };
  if (region.w <= 0 || region.h <= 0) return null;
  const occ = (occupied || []).map(captionRect).filter(Boolean);
  const min = minSize == null ? dim(baseSize) / 2 : Math.min(Math.max(0, +minSize || 0), dim(baseSize));
  const fitIn = r => fitCaptionText(text, r.w, r.h, baseSize, measure, min);
  const clampInto = (w, h, r, wx, wy) => ({
    x: Math.min(Math.max(Number.isFinite(wx) ? wx : r.x, r.x), r.x + r.w - w),
    y: Math.min(Math.max(Number.isFinite(wy) ? wy : r.y, r.y), r.y + r.h - h),
  });
  const cornerAt = (fit, r, c) => ({
    x: c[1] === 'r' ? r.x + r.w - fit.w : c[1] === 'c' ? r.x + (r.w - fit.w) / 2 : r.x,
    y: c[0] === 'b' ? r.y + r.h - fit.h : c[0] === 'c' ? r.y + (r.h - fit.h) / 2 : r.y,
  });
  const fit = fitIn(region);
  if (!fit) return null;
  const pref = at ? clampInto(fit.w, fit.h, region, +at.x, +at.y) : cornerAt(fit, region, corner);
  const anchor = {
    x: at && Number.isFinite(+at.x) ? +at.x : pref.x,
    y: at && Number.isFinite(+at.y) ? +at.y : pref.y,
  };
  const bySpot = new Map();
  const add = box => {
    const key = `${box.x},${box.y},${box.w},${box.h}`;
    if (!bySpot.has(key)) {
      // Distance from the preferred point to the BOX (0 when the box covers the point),
      // not to its top-left corner: a wide small-font box tucked against a block can cover
      // the point while its top-left sits far away, and it is the box's nearness that the
      // reader sees (V9-BG-2). The squared distance is weighted toward larger type (the
      // size ratio, capped): a full-size step to the next free spot beats a shrunken
      // sideways hop at a comparable distance, so stacked labels keep stacking in their
      // column instead of fanning out at the minimum size, while a clearly nearer small
      // box still wins. Ties still prefer the larger font.
      const dx = Math.max(box.x - anchor.x, 0, anchor.x - (box.x + box.w));
      const dy = Math.max(box.y - anchor.y, 0, anchor.y - (box.y + box.h));
      const ratio = box.fontSize > 0 ? Math.min(4, Math.max(1, fit.fontSize / box.fontSize)) : 1;
      bySpot.set(key, { box, d2: (dx * dx + dy * dy) * ratio });
    }
  };
  add({ ...fit, ...pref });
  for (const c of ['tl', 'tr', 'bl', 'br', 'cc']) add({ ...fit, ...cornerAt(fit, region, c) });
  for (const piece of captionFreePieces(region, occ)) {
    const f2 = fitIn(piece);
    if (f2) add({ ...f2, ...clampInto(f2.w, f2.h, piece, anchor.x, anchor.y) });
  }
  // V9-BG-2: the smaller refit at the preferred spot, and both refits slid to the edges of
  // the occupied boxes. A box there is clamped back inside the region, and the ranking
  // loop below still rejects any candidate that overlaps an occupied box, so these can only
  // move a label nearer its spot, never into a block or off the frame.
  const smallerCap = min > 0 ? min : fit.fontSize / 2;
  const small = smallerCap > 0 && smallerCap < fit.fontSize
    ? fitCaptionText(text, region.w, region.h, smallerCap, measure, min)
    : null;
  for (const refit of [fit, small].filter(Boolean)) {
    const atRefit = clampInto(refit.w, refit.h, region, anchor.x, anchor.y);
    add({ ...refit, ...atRefit });
    if (!at) add({ ...refit, ...cornerAt(refit, region, corner) });
    if (occ.length <= 8) {
      // Every slid pair: an x slid to one box's edge against a y slid to (another) box's
      // edge — the nearest clear spot can sit in the crook between two blocks. Bounded to
      // small occupied sets (the editor's stacking is a handful of captions); past that the
      // per-box slides below keep the cost linear.
      const xs = new Set([region.x, region.x + region.w - refit.w, atRefit.x]);
      const ys = new Set([region.y, region.y + region.h - refit.h, atRefit.y]);
      for (const o of occ) { xs.add(o.x + o.w); xs.add(o.x - refit.w); ys.add(o.y + o.h); ys.add(o.y - refit.h); }
      for (const wx of xs) for (const wy of ys) add({ ...refit, ...clampInto(refit.w, refit.h, region, wx, wy) });
    } else {
      for (const o of occ) {
        const slideX = [o.x + o.w, o.x - refit.w], slideY = [o.y + o.h, o.y - refit.h];
        for (const wx of slideX) add({ ...refit, ...clampInto(refit.w, refit.h, region, wx, atRefit.y) });
        for (const wy of slideY) add({ ...refit, ...clampInto(refit.w, refit.h, region, atRefit.x, wy) });
        for (const wx of slideX) for (const wy of slideY) add({ ...refit, ...clampInto(refit.w, refit.h, region, wx, wy) });
      }
    }
  }
  const ranked = [...bySpot.values()].sort((a, b) => a.d2 - b.d2 || b.box.fontSize - a.box.fontSize);
  for (const { box } of ranked) {
    if (!occ.some(o => captionOverlap(box, o))) return box;
  }
  return null;
}

// How far a resize from oldW x oldH to newW x newH moves this item (see the header: the
// screen position at the room's top-left camera is preserved). Whole pixels, like stored x/y.
export function resizeDelta(it, oldW, oldH, newW, newH) {
  const d = rawDepth(it), mo = roomMid(oldW, oldH), mn = roomMid(newW, newH);
  return {
    dx: Math.round((mn.x - mo.x) * (1 - d)),
    dy: Math.round((mn.y - mo.y) * (1 - d)),
  };
}
// A copy of the item translated for the resize (the input is not touched).
export function translatedForResize(it, oldW, oldH, newW, newH) {
  const { dx, dy } = resizeDelta(it, oldW, oldH, newW, newH);
  const x = Number.isFinite(+it?.x) ? +it.x : 0, y = Number.isFinite(+it?.y) ? +it?.y : 0;
  return { ...it, x: x + dx, y: y + dy };
}
// The translated copy with its anchor folded/clamped back inside the new room, so a shrink
// never leaves a kept item stranded outside (its copies are unchanged by folding).
export function anchoredForRoom(it, imgW, imgH, oldW, oldH, newW, newH) {
  const moved = translatedForResize(it, oldW, oldH, newW, newH);
  const { x, y } = clampedPos(moved, imgW, imgH, newW, newH);
  return { ...moved, x, y };
}
