import { loopFrame, clampIndex, loopTimedFrame } from './frames.js';
import { ART_DEFAULTS } from './sprite-defaults.js';

export const ART = {};

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const isCanvas = v => !!v && typeof v === 'object' && Number.isFinite(v.width) && Number.isFinite(v.height) && v.width > 0 && v.height > 0 && typeof v.getContext === 'function';
// Estimated backing-store bytes of every canvas reachable from v: a canvas itself, or a plain
// object/array/Map/Set holding canvases (room bake state). Every reachable canvas is counted
// exactly once (the seen set dedupes aliases and cycles), including a second canvas stored
// beside a .canvas and canvases held in a Map/Set, which Object.values() cannot see (R6-2).
// The one deliberate blind spot is a plane helper's frame/context refs: a plane helper (the
// shape the old district painters used) carries its canvas plus `f` (the frame, which references
// the whole world) and `g` (its 2d context, which points back at the same canvas), so those two
// keys are never walked into. Their canvas is still counted through the .canvas entry.
// Used to cap plate caches by bytes rather than by entry count.
export function canvasBytes(v, seen = new Set()) {
  if (!v || typeof v !== 'object' || seen.has(v)) return 0;
  seen.add(v);
  let n = isCanvas(v) ? v.width * v.height * 4 : 0;
  let children;
  if (Array.isArray(v)) children = v;
  else if (v instanceof Map) children = [...v.keys(), ...v.values()];
  else if (v instanceof Set) children = v.values();
  else {
    children = [];
    for (const [k, child] of Object.entries(v)) {
      if (k === 'f' || k === 'g') continue; // plane-helper frame/context refs: see above
      children.push(child);
    }
  }
  for (const child of children) n += canvasBytes(child, seen);
  return n;
}

function rowsToCanvas(rows, palette) {
  const h = rows.length, w = rows[0].length;
  const c = makeCanvas(w, h), g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const color = palette[rows[y][x]];
      if (color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); }
    }
  }
  return c;
}

function placeholder(key, w, h, color) {
  const c = makeCanvas(w, h), g = c.getContext('2d');
  if (key.startsWith('tile_')) {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, 7, w, 1); g.fillRect(0, 15, w, 1); g.fillRect(7, 0, 1, 7); g.fillRect(15, 8, 1, 7);
    if (key === 'tile_wall') { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, 0, w, 1); }
  } else if (key.startsWith('fx_') || key.startsWith('proj_')) {
    g.fillStyle = color; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = '#1a1423'; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(1, 1, w - 2, h - 2);
  }
  return c;
}

// M4.1: the hero set overrides the M4 player sprites; ?hero=m4 shows the M4 hero (comparison only).
// Exported so the editors load the same hero the game plays (ART-5): editor/shared/common.js
// loadGameSprites merges SPRITES_HERO through here, dash pose included.
export function heroSource(source) {
  if (typeof window === 'undefined') return source;
  if (window.SPRITES_HERO_TITLE) source = { ...source, ...window.SPRITES_HERO_TITLE }; // title-screen portrait (M4.1)
  if (!window.SPRITES_HERO) return source;
  if (typeof location !== 'undefined' && /[?&]hero=m4\b/.test(location.search)) {
    const m4 = { ...source };
    m4.player_dash = source.player_jump; // M4 had no dash pose
    return m4;
  }
  return { ...source, ...window.SPRITES_HERO };
}

export function bakeArt(source = window.SPRITES || {}) {
  source = heroSource(source);
  const missing = [];
  for (const [key, [w, h, count, color]] of Object.entries(ART_DEFAULTS)) {
    const def = source[key] || (key.startsWith('ui_zone_') && typeof window !== 'undefined' && window.SPRITES_ENV?.[key]);
    let frames = null;
    try {
      if (def && def.frames && def.frames.length) frames = def.frames.map(rows => rowsToCanvas(rows, def.palette));
    } catch (e) {
      console.warn('bad sprite', key, e);
    }
    if (!frames) {
      missing.push(key);
      frames = Array.from({ length: count }, () => placeholder(key, w, h, color));
    }
    // A sprite that names its own speed or frame times (an editor drawing; shipped sprites
    // name neither) carries them beside its frames, so frameOf honours the drawing's timing
    // instead of the caller's hardcoded fps (ART-3). The timing rides on the frames array
    // itself, so the Works look's ART swap (js/works/view/look.js) carries and restores it
    // with the frames it swaps.
    if (def && frames.length && (def.fps != null || Array.isArray(def.durations))) {
      frames.timing = { fps: def.fps, durations: Array.isArray(def.durations) ? def.durations.slice() : undefined };
    }
    ART[key] = frames;
  }
  if (missing.length) console.info('Using placeholders for:', missing.join(', '));
}

// Unknown keys and empty frame lists return undefined instead of throwing on
// frames.length (R6-1): callers that guard !img (Effects.render) stay safe, and a
// sprite removed from ART_DEFAULTS degrades to "draw nothing" here rather than
// crashing every frame that asks for it. A NaN progress/time indexes to undefined
// the same way. A timer or progress out of range (negative, NaN, Infinity, huge) always lands on a
// real frame (ANIM-4): frameOf wraps, frameAt clamps (js/core/frames.js).
export function frameOf(key, t, fps) {
  const frames = ART[key];
  if (!frames?.length) return undefined;
  // The sprite's own timing, when it carries one (ART-3): its fps, or its per-frame times,
  // win over the caller's hardcoded speed. Shipped sprites carry neither and are unchanged.
  const timing = frames.timing;
  if (timing) {
    // Only a timing the artist actually named wins (V1-ARTANIM-2): a valid fps replaces the
    // caller's; without one, the caller's own speed (the hero run's speed-derived pace, the
    // idle's tuned 2.5) still paces frames that have no frame time of their own.
    const f = Number(timing.fps);
    const ownFps = Number.isFinite(f) && f > 0 ? Math.max(1, Math.min(30, f)) : null;
    if (Array.isArray(timing.durations) && timing.durations.some(d => Number.isFinite(d) && d > 0)) {
      const fallbackFps = ownFps || (Number.isFinite(Number(fps)) && Number(fps) > 0 ? Number(fps) : 6);
      const times = frames.map((_, i) => {
        const d = timing.durations[i];
        return Number.isFinite(d) && d > 0 ? Math.max(20, Math.min(5000, d)) / 1000 : 1 / fallbackFps;
      });
      return frames[loopTimedFrame(times, t, frames.length)];
    }
    if (ownFps) return frames[loopFrame(t, ownFps, frames.length)];
    // Timing object with neither a valid fps nor a valid duration: the caller's speed rules.
  }
  return frames[loopFrame(t, fps, frames.length)];
}

export function frameAt(key, progress) {
  const frames = ART[key];
  if (!frames?.length) return undefined;
  return frames[clampIndex(progress * frames.length, frames.length)];
}

export function drawSprite(g, img, x, y, { flip = false, ang = 0 } = {}) {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (ang) g.rotate(ang);
  if (flip) g.scale(-1, 1);
  // Whole-pixel blit for odd and even sizes: never a half-pixel destination.
  g.drawImage(img, Math.round(-img.width / 2), Math.round(-img.height / 2));
  g.restore();
}

export function drawPivoted(g, img, x, y, ang, flipY, dx, dy) {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.rotate(ang);
  if (flipY) g.scale(1, -1);
  g.drawImage(img, Math.round(dx), Math.round(dy));
  g.restore();
}
