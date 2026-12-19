// The art editor's drawings in the game (./custom.js): room art layers (scenery), drawn blocks and
// redrawn game sprites / enemies (reskins). Presentation only: nothing here touches collision, AI
// or the map, so with the data empty the game draws exactly as shipped.
//
// Where an art layer item lands on the screen (x, y are room pixels):
//   sx = x - cam.x * depth - mid.x * (1 - depth)       (the same for y)
// mid is the camera position with the view in the middle of the room. So every item sits exactly
// where the room editor shows it while the camera is in the room's middle; depth 1 moves with the
// room, 0 stays put on the screen (a moon), in between is far away, above 1 is close foreground.
import { CUSTOM, spriteCanvas, FOE_GLYPH_POOL } from './custom.js';
import { blinkOn } from '../../core/flash.js';
import { drawSprite, makeCanvas } from '../../core/art.js';
import { effectCanvas, EFFECTS } from '../art/astra/library.js';
import { ENV_OPTS } from '../../env/env.js';
import { pickFrame, foeFrame, foeDeathFrame } from './art-anim.js';
import { isHexColour } from './drawing-check.js';
import { screenRects, roomMid, stampGridPlan } from '../view/layer-fit.js';

export { roomMid };

const VW = 480, VH = 270, TILE = 16;
const cache = new Map();

// A drawing as canvases: { frames, fps, facesLeft, w, h } or null when it does not exist.
export function artOf(name) {
  if (cache.has(name)) return cache.get(name);
  const s = CUSTOM.sprites && Object.hasOwn(CUSTOM.sprites, name) ? CUSTOM.sprites[name] : null;
  let a = null;
  if (s && Array.isArray(s.frames) && typeof document !== 'undefined') {
    const frames = s.frames.map((_, i) => spriteCanvas(s, i)).filter(Boolean);
    if (frames.length) a = { frames, fps: Number.isFinite(Number(s.fps)) && Number(s.fps) > 0 ? Number(s.fps) : 6, facesLeft: !!s.facesLeft, w: frames[0].width, h: frames[0].height, sprite: s };
  }
  cache.set(name, a);
  return a;
}
// The editors change drawings live: forget every cached canvas.
export function forgetArt() { cache.clear(); }
// A scenery drawing's frame index t seconds in (ART-3), pure so tests can pin it: its idle run
// when it has animation tags, its own frame times either way. An item's own fps replaces the
// drawing's fps for frames without their own time; it no longer drops tags and durations (the
// old own-fps path looped every frame flat). A non-numeric item fps falls back (E3-4/E3-12).
export function sceneryFrameIndex(sprite, t, fps) {
  const n = sprite && Array.isArray(sprite.frames) ? sprite.frames.length : 0;
  if (!n) return 0;
  if (n < 2) return 0;
  const fpsN = Number(fps);
  const view = Number.isFinite(fpsN) && fpsN > 0 ? { ...sprite, fps: fpsN } : sprite;
  return pickFrame(view, 'idle', Math.max(0, t)).i;
}
// A picture's frame t seconds in, through sceneryFrameIndex.
const frameAt = (a, t, fps) => {
  if (a.frames.length < 2) return a.frames[0];
  if (!a.sprite) {
    const fpsN = Number(fps), speed = Number.isFinite(fpsN) && fpsN > 0 ? fpsN : a.fps;
    return a.frames[Math.floor(Math.max(0, t) * (speed || 6)) % a.frames.length] || a.frames[0];
  }
  return a.frames[sceneryFrameIndex(a.sprite, t, fps)] || a.frames[0];
};

export const sceneryOf = id => (CUSTOM.scenery && CUSTOM.scenery[id]) || null;
export const hasCustomArt = () => Object.keys(CUSTOM.sprites || {}).length > 0;

// One pattern fill for a whole stamp grid (perf-editor-made): a tiled or repeating picture
// stamps the same image hundreds of times per frame (270 for a 28x19 tile over one screen),
// and each drawImage pays call, clip and transform setup in software rendering. When the
// stamps form an exact integer grid (stampGridPlan) and the item is fully opaque, one
// CanvasPattern fill over the union rect paints the identical pixels — verified by pixel
// diffs at identity transform (the game screen and the editor's game-camera canvas); alpha
// below 1 is excluded because pattern compositing rounds 1-unit differently from stamped
// drawImages, and overlapping/fractional grids keep the stamp loop. The pattern cell is the
// stamp step: the image itself at native size, else a cached tile canvas holding one scaled
// (and for flipped items, mirrored) copy. Returns false (caller stamps) when no pattern is
// available — a context without createPattern, or no document to build a tile canvas.
const patternTiles = new WeakMap(); // img -> Map key -> tile canvas
const patternOf = new WeakMap(); // tile canvas -> WeakMap ctx -> CanvasPattern
function patternFor(g, img, plan, flip) {
  const { bw, bh, stepX, stepY } = plan;
  let byKey = patternTiles.get(img);
  if (!byKey) { byKey = new Map(); patternTiles.set(img, byKey); }
  const key = `${bw}x${bh}@${stepX}x${stepY}${flip ? 'f' : ''}`;
  let tile = byKey.get(key);
  if (!tile) {
    if (!flip && bw === img.width && bh === img.height && stepX === bw && stepY === bh) tile = img;
    else {
      if (typeof document === 'undefined' || typeof makeCanvas !== 'function') return null;
      try {
        tile = makeCanvas(stepX, stepY);
        const tg = tile.getContext('2d');
        tg.imageSmoothingEnabled = false;
        if (flip) { tg.translate(bw, 0); tg.scale(-1, 1); }
        tg.drawImage(img, 0, 0, bw, bh);
      } catch { return null; }
    }
    byKey.set(key, tile);
  }
  let byCtx = patternOf.get(tile);
  if (!byCtx) { byCtx = new WeakMap(); patternOf.set(tile, byCtx); }
  let pat = byCtx.get(g);
  if (!pat) {
    try { pat = g.createPattern(tile, 'repeat'); } catch { pat = null; }
    if (pat) byCtx.set(g, pat);
  }
  return pat || null;
}
export function drawPatternGrid(g, img, rects, flip = false) {
  if (!g || !img || typeof g.createPattern !== 'function') return false;
  const plan = stampGridPlan(rects);
  if (!plan) return false;
  const pat = patternFor(g, img, plan, flip);
  if (!pat) return false;
  g.save();
  g.translate(plan.x, plan.y);
  g.fillStyle = pat;
  g.fillRect(0, 0, plan.w, plan.h);
  g.restore();
  return true;
}

// One item in screen space. g has the identity transform (screen pixels of the 480 x 270 view).
// All placement maths (depth, fit modes, repeat spacing and its floor, the stamp cap) lives in
// js/works/view/layer-fit.js, shared with the editor. `level` (the room's {width, height}) is
// what fit-to-room modes measure against; without it the room size is recovered from `mid`
// (rooms are at least one screen, so mid pins the size exactly), keeping old callers working.
export function drawItem(g, it, cam, mid, t, parallax = 'full', level = null) {
  const effectSpec = typeof it.effect === 'string' ? EFFECTS[it.effect] : null;
  if (effectSpec?.light && (ENV_OPTS.highContrast || ENV_OPTS.detail === 'low')) return;
  const effect = effectCanvas(it);
  const a = effect ? null : artOf(it.art);
  if (!effect && !a) return;
  const img = effect || frameAt(a, t, it.fps);
  if (!img) return;
  const alpha = Number.isFinite(it.alpha) ? Math.max(0, Math.min(1, it.alpha)) : 1;
  if (alpha <= 0) return;
  const W = level ? (level.width || level.w || 0) : 0, H = level ? (level.height || level.h || 0) : 0;
  const rects = screenRects(it, img.width, img.height,
    W || VW + 2 * (mid ? mid.x : 0), H || VH + 2 * (mid ? mid.y : 0), cam, parallax);
  g.save();
  g.globalAlpha *= alpha;
  g.imageSmoothingEnabled = false;
  // A tiled/repeating grid at full opacity fills as one pattern (identical pixels, far fewer
  // draw calls); everything else keeps the stamp loop above exactly as before.
  if (!(alpha === 1 && drawPatternGrid(g, img, rects, !!it.flip))) {
    for (const r of rects) {
      if (it.flip) { g.save(); g.translate(r.x + r.w, r.y); g.scale(-1, 1); g.drawImage(img, 0, 0, r.w, r.h); g.restore(); }
      else g.drawImage(img, r.x, r.y, r.w, r.h);
    }
  }
  g.restore();
}

// Every item of one layer of a room, in screen space (the caller's transform is set aside).
export function drawLayer(g, id, layer, cam, level, t, parallax) {
  const sc = sceneryOf(id);
  if (!sc || !Array.isArray(sc.items) || !sc.items.length) return;
  const mid = roomMid(level ? level.width || level.cols * TILE : VW, level ? level.height || level.rows * TILE : VH);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const it of sc.items) if (it && it.layer === layer) drawItem(g, it, cam, mid, t, parallax, level);
  g.restore();
}

// The room's own sky in place of the shipped one: a top to bottom gradient.
export function drawSky(g, sc) {
  // Defence in depth (E3-2): a bogus saved stop makes addColorStop throw every frame, so any
  // stop that is not a hex colour falls back before it reaches the canvas.
  const okColor = isHexColour;
  const [topRaw, bottomRaw] = Array.isArray(sc.sky) ? sc.sky : [];
  const top = okColor(topRaw) ? topRaw : '#0b0d1e';
  const bottom = okColor(bottomRaw) ? bottomRaw : top;
  // Gradient-less contexts (the Node test harness's stub ctx) hand back undefined:
  // skip the sky fill there, like drawVignette does (R5-5).
  const grad = g.createLinearGradient && g.createLinearGradient(0, 0, 0, VH);
  if (!grad || !grad.addColorStop) return;
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = grad;
  g.fillRect(0, 0, VW, VH);
  g.restore();
}

// Drawn blocks over the baked terrain canvas (world pixels): a block shows only while the tile
// under it still is the block's base (a broken cracked wall loses its drawing, and so does a
// '%'-base block while its crumble is gone or a G-base block while its gate is open — the
// plate key tracks that live state, R2-6).
// `cells` (a Set of "c,r") restricts painting to those tiles: the terrain
// patch in look.js repaints only the dirty tiles of a plate copy, so blocks on
// untouched tiles keep the copy's pixels and only dirty-tile blocks repaint.
// A block drawing's frame index t seconds in, plus a phase offset (seconds) so neighbouring
// tiles do not pulse in lockstep (ART-3 complete): its idle run when tagged, its own frame
// times, looping like scenery. Pure, so tests pin it without a canvas.
export function blockFrameIndex(sprite, t, phase = 0) {
  const n = sprite && Array.isArray(sprite.frames) ? sprite.frames.length : 0;
  if (n < 2) return 0;
  return pickFrame(sprite, 'idle', Math.max(0, t) + Math.max(0, phase)).i;
}
// The phase for a tile: a fixed spread over one loop, from its coordinates alone, so the same
// tile always sits at the same point of its loop and repaints never jump.
const blockPhase = (c, r, sprite) => {
  const frames = sprite && Array.isArray(sprite.frames) ? sprite.frames : [];
  if (frames.length < 2) return 0;
  // Spread over one loop (frame times when named, else fps) from the tile's coordinates alone.
  const fps = Number(sprite.fps) > 0 ? Number(sprite.fps) : 6;
  const total = frames.reduce((a, _, i) => a + (Number.isFinite(sprite.durations && sprite.durations[i]) ? Math.max(20, Math.min(5000, sprite.durations[i])) / 1000 : 1 / fps), 0);
  return total > 0 ? (((c * 31 + r * 17) % 16) / 16) * total : 0;
};

// Animated blocks, drawn live over the baked terrain plate (ART-3 complete): paintBlocks bakes
// frame 1 into the plate (right for still blocks and for the plate the editor/warm paths reuse);
// a block whose drawing has more than one frame is redrawn here every frame at its current
// frame, in world space (the caller's transform is the room's), culled to the view rect
// {x,y} (480x270). The same live-state guards as paintBlocks decide whether a tile shows.
// reduceMotion freezes every block on its baked frame (nothing drawn live).
export function drawAnimatedBlocks(g, id, grid, t, view) {
  const sc = sceneryOf(id);
  if (!sc || !sc.tiles || !g || typeof g.drawImage !== 'function') return;
  if (ENV_OPTS.reduceMotion) return;
  const tt = Math.max(0, Number(t) || 0);
  const vx = view && Number.isFinite(view.x) ? view.x : 0, vy = view && Number.isFinite(view.y) ? view.y : 0;
  const c0 = Math.floor(vx / TILE) - 1, c1 = Math.floor((vx + VW) / TILE) + 1;
  const r0 = Math.floor(vy / TILE) - 1, r1 = Math.floor((vy + VH) / TILE) + 1;
  g.save();
  g.imageSmoothingEnabled = false;
  for (const [at, name] of Object.entries(sc.tiles)) {
    const b = CUSTOM.blocks && Object.hasOwn(CUSTOM.blocks, name) ? CUSTOM.blocks[name] : null, a = b && artOf(b.art);
    if (!a || a.frames.length < 2) continue; // still blocks: the baked frame already shows
    const [c, r] = at.split(',').map(Number);
    if (!(c >= c0 && c <= c1 && r >= r0 && r <= r1)) continue;
    const glyph = grid && grid.glyph(c, r);
    if (grid && (glyph !== b.base || ((b.base === 'X' || b.base === 'Y') && grid.kind(c, r) === 'air') || (b.base === '%' && grid.crumbleDown && grid.crumbleDown(c, r)) || (b.base === 'G' && grid.gateOpen && grid.gateOpen(c, r)))) continue;
    const img = a.frames[blockFrameIndex(a.sprite, tt, blockPhase(c, r, a.sprite))] || a.frames[0];
    if (!img) continue;
    if (b.base !== '.') g.clearRect(c * TILE, r * TILE, TILE, TILE);
    g.drawImage(img, c * TILE, r * TILE, TILE, TILE);
  }
  g.restore();
}

export function paintBlocks(canvas, id, grid, cells = null) {
  const sc = sceneryOf(id);
  if (!sc || !sc.tiles || !canvas || typeof canvas.getContext !== 'function') return canvas;
  const g = canvas.getContext('2d');
  g.save();
  g.imageSmoothingEnabled = false;
  for (const [at, name] of Object.entries(sc.tiles)) {
    if (cells && !cells.has(at)) continue;
    const b = CUSTOM.blocks && Object.hasOwn(CUSTOM.blocks, name) ? CUSTOM.blocks[name] : null, a = b && artOf(b.art);
    if (!a) continue;
    const [c, r] = at.split(',').map(Number);
    const glyph = grid && grid.glyph(c, r);
    if (grid && (glyph !== b.base || ((b.base === 'X' || b.base === 'Y') && grid.kind(c, r) === 'air') || (b.base === '%' && grid.crumbleDown && grid.crumbleDown(c, r)) || (b.base === 'G' && grid.gateOpen && grid.gateOpen(c, r)))) continue;
    if (b.base !== '.') g.clearRect(c * TILE, r * TILE, TILE, TILE);
    g.drawImage(a.frames[0], c * TILE, r * TILE, TILE, TILE);
  }
  g.restore();
  return canvas;
}

// Foe kinds drawn through drawCustomFoe/customFoeDef, never through the generic ART swap:
// the shipped Works kinds plus every editor-made kind in the glyph pool (digits and the spare
// letters, V1-ARTANIM-3 -- a `\d` regex missed wk_customC and friends).
const FOE_RESKIN_KEYS = new Set([
  'wk_salvager', 'wk_eye', 'wk_carrier', 'wk_piston', 'wk_tracker', 'wk_choir', 'wk_hanged',
  'wk_flayer', 'wk_crier', 'wk_cantor', 'wk_veil', 'wk_hound', 'wk_mimic', 'wk_censer',
  'wk_spindle', 'wk_reaver', 'wk_moth', 'wk_kiln', 'wk_lantern',
  ...FOE_GLYPH_POOL.split('').map(g => `wk_custom${g}`),
]);
export const isFoeReskinKey = key => FOE_RESKIN_KEYS.has(key);

// Game sprites the art editor redrew: { ART key: [canvas] } for the Works' frame swap. Every
// frame of the drawing; a sprite with more frames than the drawing repeats the drawing's last.
// Only a timing the artist actually named rides beside the frames (V1-ARTANIM-2): an explicit
// fps and/or explicit frame times. A redraw copied from the game names neither, so it plays at
// the game's speeds (frameOf falls back to its caller) instead of silently retiming to a
// default 6. Animated blocks no longer freeze either: paintBlocks bakes frame 1 and
// drawAnimatedBlocks redraws multi-frame blocks live over the plate.
export function reskinFrames() {
  const out = {};
  for (const [key, name] of Object.entries(CUSTOM.reskins || {})) {
    const a = artOf(name);
    if (a && !isFoeReskinKey(key)) {
      const fr = a.frames.slice();
      const s = a.sprite || {};
      const timing = {};
      if (Number.isFinite(Number(s.fps)) && Number(s.fps) > 0) timing.fps = Number(s.fps);
      if (Array.isArray(s.durations) && s.durations.some(d => Number.isFinite(d) && d > 0)) timing.durations = s.durations.slice();
      if (timing.fps != null || timing.durations) fr.timing = timing;
      out[key] = fr;
    }
  }
  return out;
}

// The hero redrawn (any player_* sprite): the Works draw the hero from the ART sprites then.
export const heroRedrawn = () => Object.keys(CUSTOM.reskins || {}).some(k => k.startsWith('player_') && artOf(CUSTOM.reskins[k]));

// An enemy kind the art editor redrew, drawn on the foe's body: true when it drew.
export function drawCustomFoe(g, e, kind, air) {
  const name = CUSTOM.reskins && CUSTOM.reskins[kind], a = name && artOf(name);
  if (!a) return false;
  const fr = foeFrame(a.sprite, e), img = a.frames[fr.i] || a.frames[0];
  if (fr.blink && !blinkOn(e.hurtT, 30)) return true; // hurt blink (none when flashes are reduced)
  // Air foes flip with their facing too (ART-7): the ground expression, in the air.
  if (air) drawSprite(g, img, e.x + e.w / 2, e.y + e.h / 2, { flip: e.dir > 0 === a.facesLeft });
  else drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2 + 1, { flip: e.dir > 0 === a.facesLeft });
  return true;
}

// A redrawn foe's death (ART-4): its death run for as long as the run plays, in the same place
// and facing as drawCustomFoe. False when the drawing has no death run (or it has finished), so
// the caller falls back to the shipped death look exactly as before.
export function drawCustomFoeDead(g, e, kind, air) {
  const name = CUSTOM.reskins && CUSTOM.reskins[kind], a = name && artOf(name);
  if (!a) return false;
  const d = foeDeathFrame(a.sprite, e);
  if (d.hide) return false;
  const img = a.frames[d.i] || a.frames[0];
  if (!img) return false;
  if (air) drawSprite(g, img, e.x + e.w / 2, e.y + e.h / 2, { flip: e.dir > 0 === a.facesLeft });
  else drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2 + 1, { flip: e.dir > 0 === a.facesLeft });
  return true;
}
