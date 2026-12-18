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
export function clampedPos(it, imgW, imgH, levelW, levelH) {
  const W = dim(levelW) || VIEW_W, H = dim(levelH) || VIEW_H;
  const iw = dim(imgW), ih = dim(imgH);
  const x = Number.isFinite(+it?.x) ? +it.x : 0, y = Number.isFinite(+it?.y) ? +it.y : 0;
  if (!iw || !ih || fitsToRoom(normalizeFit(it))) return { x, y };
  const s = itemScale(it), bw = iw * s, bh = ih * s;
  const place = (v, step, span, size) => {
    const need = Math.min(MIN_SHOWN_PX, size), last = Math.floor(span - need);
    if (!step) return Math.max(Math.ceil(need - size), Math.min(last, v));
    const f = ((v % step) + step) % step;
    if (f <= last || f - step + size >= need) return f; // a copy still shows in the room
    return Math.max(0, Math.min(last, v)); // stranded phase: fold-stable rescue (V3-BG-1)
  };
  return {
    x: place(x, effectiveRepeat(it.repeat), W, bw),
    y: place(y, effectiveRepeat(it.repeatY), H, bh),
  };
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
