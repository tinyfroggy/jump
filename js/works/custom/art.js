// The art editor's drawings in the game (./custom.js): room art layers (scenery), drawn blocks and
// redrawn game sprites / enemies (reskins). Presentation only: nothing here touches collision, AI
// or the map, so with the data empty the game draws exactly as shipped.
//
// Where an art layer item lands on the screen (x, y are room pixels):
//   sx = x - cam.x * depth - mid.x * (1 - depth)       (the same for y)
// mid is the camera position with the view in the middle of the room. So every item sits exactly
// where the room editor shows it while the camera is in the room's middle; depth 1 moves with the
// room, 0 stays put on the screen (a moon), in between is far away, above 1 is close foreground.
import { CUSTOM, spriteCanvas } from './custom.js';
import { blinkOn } from '../../core/flash.js';
import { drawSprite } from '../../core/art.js';
import { effectCanvas, EFFECTS } from '../art/astra/library.js';
import { ENV_OPTS } from '../../env/env.js';
import { pickFrame, foeFrame, foeDeathFrame } from './art-anim.js';
import { isHexColour } from './drawing-check.js';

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

// The camera position with the view in the middle of a room w x h pixels.
export const roomMid = (w, h) => ({ x: Math.max(0, (w - VW) / 2), y: Math.max(0, (h - VH) / 2) });

// The player's parallax setting: reduced halves the drift, off pins far layers like the shipped sky.
function depthOf(it, parallax) {
  const d = Number.isFinite(it.depth) ? it.depth : it.layer === 'sky' ? 0.2 : 1;
  if (parallax === 'off') return d < 1 ? 0 : 1;
  if (parallax === 'reduced') return 1 + (d - 1) * 0.5;
  return d;
}

// One item in screen space. g has the identity transform (screen pixels of the 480 x 270 view).
export function drawItem(g, it, cam, mid, t, parallax = 'full') {
  const effectSpec = typeof it.effect === 'string' ? EFFECTS[it.effect] : null;
  if (effectSpec?.light && (ENV_OPTS.highContrast || ENV_OPTS.detail === 'low')) return;
  const effect = effectCanvas(it);
  const a = effect ? null : artOf(it.art);
  if (!effect && !a) return;
  const img = effect || frameAt(a, t, it.fps);
  if (!img) return;
  const s = Math.max(0.05, Math.min(16, +it.scale || 1)), d = depthOf(it, parallax);
  const w = img.width * s, h = img.height * s;
  const sx = Math.round(it.x - cam.x * d - mid.x * (1 - d)), sy = Math.round(it.y - cam.y * d - mid.y * (1 - d));
  const alpha = Number.isFinite(it.alpha) ? Math.max(0, Math.min(1, it.alpha)) : 1;
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  g.imageSmoothingEnabled = false;
  const one = x => {
    if (x + w < 0 || x > VW || sy + h < 0 || sy > VH) return;
    if (it.flip) { g.save(); g.translate(x + w, sy); g.scale(-1, 1); g.drawImage(img, 0, 0, w, h); g.restore(); }
    else g.drawImage(img, x, sy, w, h);
  };
  const rep = +it.repeat > 0 ? Math.max(+it.repeat, 1) : 0;
  if (rep) { for (let x = ((sx % rep) + rep) % rep - rep * Math.ceil(w / rep); x < VW; x += rep) one(x); }
  else one(sx);
  g.restore();
}

// Every item of one layer of a room, in screen space (the caller's transform is set aside).
export function drawLayer(g, id, layer, cam, level, t, parallax) {
  const sc = sceneryOf(id);
  if (!sc || !Array.isArray(sc.items) || !sc.items.length) return;
  const mid = roomMid(level ? level.width || level.cols * TILE : VW, level ? level.height || level.rows * TILE : VH);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const it of sc.items) if (it && it.layer === layer) drawItem(g, it, cam, mid, t, parallax);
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

// Game sprites the art editor redrew: { ART key: [canvas] } for the Works' frame swap. Every
// frame of the drawing; a sprite with more frames than the drawing repeats the drawing's last.
// The drawing's own fps and frame times ride beside the frames (ART-3, js/core/art.js frameOf),
// so a redrawn hero pose or weapon plays at the speed its drawing says, not a caller's hardcoded
// one. (Blocks are the one path that still shows frame 1 only: paintBlocks bakes a static plate;
// the Art editor's Block section says so.)
export function reskinFrames() {
  const out = {};
  for (const [key, name] of Object.entries(CUSTOM.reskins || {})) {
    const a = artOf(name);
    if (a && !/^wk_(salvager|eye|carrier|piston|tracker|choir|hanged|flayer|crier|custom\d)$/.test(key)) {
      const fr = a.frames.slice();
      fr.timing = { fps: a.fps, durations: a.sprite && Array.isArray(a.sprite.durations) ? a.sprite.durations.slice() : undefined };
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
