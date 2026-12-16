// Fast pixel-buffer -> canvas baking for the Works actor kits (SPRITE-1/PLAY-5).
// A sparse sprite buffer holds one colour string per pixel (null = transparent). Painting it with
// one fillRect per pixel took 3-12 ms for a big frame; one ImageData write is a small fraction of
// that. Colours are plain opaque #rrggbb (or #rgb) hex, the format every actor palette uses; any
// other colour (alpha, rgb(), unknown) falls back to the caller's per-pixel painter so the result
// is byte-identical. Without createImageData/putImageData (fake test canvases) bakeBits returns
// null and the caller also uses its own path.
import { makeCanvas } from '../../core/art.js';

const RGBA = new Map();
function hexRgb(c) {
  let v = RGBA.get(c);
  if (v !== undefined) return v;
  v = null;
  if (typeof c === 'string' && c[0] === '#') {
    const s = c.slice(1);
    if (s.length === 6 && /^[0-9a-fA-F]{6}$/.test(s)) {
      const n = parseInt(s, 16);
      v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    } else if (s.length === 3 && /^[0-9a-fA-F]{3}$/.test(s)) {
      v = [parseInt(s[0] + s[0], 16), parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16)];
    }
  }
  if (RGBA.size < 4096) RGBA.set(c, v);
  return v;
}

// Bake { w, h, px } (px[i] colour or null) into a new canvas. Returns null when the fast path is
// unavailable or a colour is not opaque hex, so the caller can paint pixel by pixel as before.
export function bakeBits(w, h, px) {
  const cv = makeCanvas(w, h), g = cv.getContext && cv.getContext('2d');
  if (!g || typeof g.createImageData !== 'function' || typeof g.putImageData !== 'function') return null;
  const im = g.createImageData(w, h), d = im && im.data;
  if (!d) return null;
  for (let i = 0; i < px.length; i++) {
    const c = px[i];
    if (!c) continue;
    const v = hexRgb(c);
    if (!v) return null;
    const o = i * 4;
    d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; d[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return cv;
}
