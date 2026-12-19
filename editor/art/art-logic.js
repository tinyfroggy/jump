// The Art editor's drawing logic, pure: no DOM, so the tests import it (tests/editor/art-logic.test.mjs).
// A frame is an array of strings, one per row, one character per pixel: a palette key or '.' for
// transparent. Functions here never change their arguments; they return new frames.

// The palette keys (js/works/custom/drawing-check.js: one list for the editor and every gate).
export const CHARS = PALETTE_CHARS;
export const MAX_COLOURS = CHARS.length; // 62, plus '.' transparent

import { BOSS_MOVES, BOSS_FIGHT_LIMITS } from '../../js/works/bosses/moves.js';
import { ANIM_STATES } from '../../js/works/custom/art-anim.js';
import { AIR_BASES } from '../../js/works/custom/custom.js';
export { ANIM_STATES };
import { stripPersonal } from '../shared/share.js';
import { drawingKeyErrors, PALETTE_CHARS, isHexColour, isWhiteColour } from '../../js/works/custom/drawing-check.js';
import { foeToSave as foeCoreToSave, foeHpCap, isFoeGlyph, allMaps as foeAllMaps, roomsUsingGlyph as foeRoomsUsingGlyph } from '../shared/foe-core.js';

// The game's art direction (js/works/b3/README.md): the ink outline, the accents, and ramps around
// them. A new drawing starts with these.
export const INK = '#171931';
export const B3_PALETTE = [
  INK, '#2b2d52', '#4a4c7d', '#8a8cb8',   // ink and its night blues
  '#fffbd5', '#d8d2a8', '#a39f7d',         // milk
  '#ffca42', '#d99528', '#8f5a1a',         // gold
  '#ff4c26', '#b8261b', '#6e1417',         // fire: threats
  '#88fffa', '#3cb6c4', '#1f6b80',         // ice: the player's side
  '#5f8f4a', '#2e4f2d',                    // moss
];
export function b3Palette() {
  const pal = { '.': null };
  B3_PALETTE.forEach((c, i) => { pal[CHARS[i]] = c; });
  return pal;
}
// Plain names for the game's colours (BEG-9), keyed by hex: a palette swatch can say "gold"
// instead of only its letter key. A colour with no name here shows its hex.
const B3_NAMES = ['ink', 'night blue (dark)', 'night blue', 'night blue (light)', 'milk', 'milk (dark)', 'milk grey',
  'gold', 'gold (dark)', 'gold brown', 'fire', 'fire (dark)', 'fire (deep)', 'ice', 'ice (dark)', 'ice (deep)', 'moss', 'moss (dark)'];
export const COLOUR_NAMES = Object.fromEntries(B3_PALETTE.map((c, i) => [c, B3_NAMES[i] || c]));
export const colourName = hex => COLOUR_NAMES[String(hex || '').toLowerCase()] || hex;
// Everything the game reads from a drawing, in the order art-anim.js documents it. One list for
// copying a game sprite, drawing a hero pose and the js/sprites*.js export (ART-13).
export const SPRITE_FIELDS = ['palette', 'frames', 'fps', 'facesLeft', 'kind', 'tags', 'durations'];

// --- frames ------------------------------------------------------------------------------------
export const blank = (w, h) => Array.from({ length: h }, () => '.'.repeat(w));
export const sizeOf = rows => [rows[0] ? rows[0].length : 0, rows.length];
const grid = rows => rows.map(r => [...r]);
const join = g => g.map(r => r.join(''));
const inside = (rows, x, y) => y >= 0 && y < rows.length && x >= 0 && x < rows[y].length;

// Set pixels: cells [[x, y], ...] to ch. Cells outside are ignored.
export function paint(rows, cells, ch) {
  const g = grid(rows);
  for (const [x, y] of cells) if (inside(rows, x, y)) g[y][x] = ch;
  return join(g);
}

export function lineCells(x0, y0, x1, y1) {
  const out = [], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) out.push([Math.round(x0 + (x1 - x0) * i / (n || 1)), Math.round(y0 + (y1 - y0) * i / (n || 1))]);
  return out;
}
export function rectCells(x0, y0, x1, y1, filled) {
  const out = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    if (filled || y === y0 || y === y1 || x === x0 || x === x1) out.push([x, y]);
  return out;
}
export function ellipseCells(x0, y0, x1, y1, filled) {
  const l = Math.min(x0, x1), r = Math.max(x0, x1), t = Math.min(y0, y1), b = Math.max(y0, y1);
  const cx = (l + r) / 2, cy = (t + b) / 2, rx = (r - l) / 2 + .5, ry = (b - t) / 2 + .5;
  const In = (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const out = [];
  for (let y = t; y <= b; y++) for (let x = l; x <= r; x++)
    if (In(x, y) && (filled || !In(x + 1, y) || !In(x - 1, y) || !In(x, y + 1) || !In(x, y - 1))) out.push([x, y]);
  return out;
}
// A square brush of size x size pixels around (x, y). An odd brush is centred on the pixel. An
// even brush has no centre pixel, so it is centred on the pixel corner nearest the pointer (ART-12):
// (fx, fy) is where in the pixel the pointer is, 0..1 (0.5, 0.5 when unknown), so a 2 x 2 brush
// grows towards the side of the pixel the pointer is on instead of always down and right.
export function brushCells(x, y, size = 1, fx = 0.5, fy = 0.5) {
  if (size <= 1) return [[x, y]];
  const start = (p, f) => size % 2 ? p - (size - 1) / 2 : Math.round(p + (Number.isFinite(f) ? f : 0.5) - size / 2);
  const x0 = start(x, fx), y0 = start(y, fy), out = [];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) out.push([x0 + i, y0 + j]);
  return out;
}

// Pixel-perfect strokes: a freehand line makes L-shaped corners (two pixels where one diagonal step
// was meant). Drop the corner pixel so a one-pixel line stays one pixel thin.
//   path: the cells of a stroke in the order they were painted (no repeats in a row)
export function pixelPerfect(path) {
  const out = [];
  for (const p of path) {
    const last = out[out.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    out.push(p);
    if (out.length >= 3) {
      const [a, b, c] = out.slice(-3);
      const corner = (a[0] === b[0] || a[1] === b[1]) && (b[0] === c[0] || b[1] === c[1]) && a[0] !== c[0] && a[1] !== c[1];
      if (corner) out.splice(out.length - 2, 1);
    }
  }
  return out;
}

// Bucket fill: the area of one colour touching (x, y), 4-way, becomes ch.
export function flood(rows, x, y, ch) {
  if (!inside(rows, x, y)) return rows;
  const from = rows[y][x];
  if (from === ch) return rows;
  const g = grid(rows), st = [x, y];
  while (st.length) {
    const b = st.pop(), a = st.pop();
    if (a < 0 || b < 0 || b >= g.length || a >= g[b].length || g[b][a] !== from) continue;
    g[b][a] = ch;
    st.push(a + 1, b, a - 1, b, a, b + 1, a, b - 1);
  }
  return join(g);
}
// Every pixel of one colour becomes another, in one frame.
export const replaceColour = (rows, from, to) => from === to ? rows : rows.map(r => r.split(from).join(to));

// An outline of ch around every opaque pixel, outside the drawing (only transparent pixels change).
//   corners: also the diagonal neighbours (a thicker, rounder outline)
export function outline(rows, ch, corners = false) {
  const g = grid(rows);
  const dirs = corners ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    if (rows[y][x] !== '.') continue;
    if (dirs.some(([dx, dy]) => inside(rows, x + dx, y + dy) && rows[y + dy][x + dx] !== '.' && rows[y + dy][x + dx] !== ch)) g[y][x] = ch;
  }
  return join(g);
}

// The sides of the drawing an opaque pixel touches, in any of the frames: there the outline has no
// transparent pixel to go on (ART-18). { left, right, top, bottom } (booleans).
export function edgesTouched(frames) {
  const out = { left: false, right: false, top: false, bottom: false };
  for (const f of frames || []) {
    if (!f || !f.length) continue;
    const w = f[0].length, hh = f.length;
    if ([...f[0]].some(c => c !== '.')) out.top = true;
    if ([...f[hh - 1]].some(c => c !== '.')) out.bottom = true;
    if (f.some(r => r[0] !== '.')) out.left = true;
    if (f.some(r => r[w - 1] !== '.')) out.right = true;
  }
  return out;
}
// Rows grown by one transparent pixel on the given sides ({ left, right, top, bottom }).
export function padRows(rows, sides) {
  const w = rows[0] ? rows[0].length : 0, l = sides.left ? 1 : 0, r = sides.right ? 1 : 0;
  const line = '.'.repeat(w + l + r);
  const body = rows.map(row => '.'.repeat(l) + row + '.'.repeat(r));
  return [...(sides.top ? [line] : []), ...body, ...(sides.bottom ? [line] : [])];
}

export const flipH = rows => rows.map(r => [...r].reverse().join(''));
export const flipV = rows => rows.slice().reverse();
// Move the picture by (dx, dy), wrapping round the edges.
export function shift(rows, dx, dy) {
  if (!rows.length) return [];
  const h = rows.length;
  // Rotate the rows, then each row by its own width (identical on a rectangular frame, and
  // safe on an empty or ragged one: no row is read through another row's width).
  return rows.map((_, y) => rows[((y - dy) % h + h) % h]).map(r => {
    const w = r.length;
    return w ? Array.from({ length: w }, (_, x) => r[((x - dx) % w + w) % w]).join('') : r;
  });
}
// A new size, keeping the feet (bottom), the centre or the top left in place.
export function resizeRows(rows, w, h, anchor = 'bottom') {
  const [ow, oh] = sizeOf(rows);
  const dx = anchor === 'topleft' ? 0 : Math.floor((w - ow) / 2), dy = anchor === 'topleft' ? 0 : anchor === 'bottom' ? h - oh : Math.floor((h - oh) / 2);
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (rows[y - dy] && rows[y - dy][x - dx]) || '.').join(''));
}

// --- selection ---------------------------------------------------------------------------------
// A rectangle from two corners, inside the frame: { x, y, w, h } or null.
export function rectOf(a, b, w, h) {
  const x0 = Math.max(0, Math.min(a[0], b[0])), y0 = Math.max(0, Math.min(a[1], b[1]));
  const x1 = Math.min(w - 1, Math.max(a[0], b[0])), y1 = Math.min(h - 1, Math.max(a[1], b[1]));
  if (x1 < x0 || y1 < y0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
// The pixels inside a rectangle, as rows of their own. Pixels outside the frame (or past a short
// row) are transparent, so the piece always has the rectangle's size.
export function extract(rows, r) {
  const x = Math.trunc(r.x) || 0, y = Math.trunc(r.y) || 0, w = Math.max(0, Math.trunc(r.w) || 0), h = Math.max(0, Math.trunc(r.h) || 0);
  return Array.from({ length: h }, (_, j) => {
    const row = rows[y + j] || '';
    return Array.from({ length: w }, (_, i) => { const c = row[x + i]; return c === undefined ? '.' : c; }).join('');
  });
}
// The rectangle made transparent, clamped to the frame: row lengths never change.
export function clearRect(rows, r) {
  const x = Math.trunc(r.x) || 0, y = Math.trunc(r.y) || 0, w = Math.trunc(r.w) || 0, h = Math.trunc(r.h) || 0;
  return rows.map((s, ry) => {
    if (ry < y || ry >= y + h) return s;
    const a = Math.max(0, x), b = Math.min(s.length, x + w);
    return b <= a ? s : s.slice(0, a) + '.'.repeat(b - a) + s.slice(b);
  });
}
// A piece laid on a frame at (x, y). Transparent pixels of the piece leave the frame as it is.
export function stamp(rows, piece, x, y) {
  const g = grid(rows);
  piece.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && inside(rows, x + i, y + j)) g[y + j][x + i] = ch; }));
  return join(g);
}
// A piece from another drawing uses that drawing's palette: give it this palette's keys, adding the
// colours that are missing. Returns { piece, palette, full } (full: no room for some colours, which
// became the nearest one there is).
export function adoptPiece(piece, fromPal, toPal) {
  const palette = { ...toPal }, map = { '.': '.' }, lost = [];
  let full = false;
  const byHex = Object.fromEntries(Object.entries(palette).filter(([, v]) => v).map(([k, v]) => [v.toLowerCase(), k]));
  for (const ch of new Set(piece.join(''))) {
    if (ch === '.') continue;
    const src = fromPal[ch];
    // The gates allow a null colour on any key and the editor and game paint it transparent
    // (rgba(null) is null): keep it transparent, never opaque black (R-ART-5). A missing key
    // keeps the historical black fallback that the adoptPiece property test pins.
    if (src === null || src === '') { map[ch] = '.'; continue; }
    const hex = (src || '#000000').toLowerCase();
    if (byHex[hex]) { map[ch] = byHex[hex]; continue; }
    const free = [...CHARS].find(c => !(c in palette));
    if (free) { palette[free] = hex; byHex[hex] = free; map[ch] = free; continue; }
    full = true; map[ch] = nearestKey(palette, hex);
    if (!lost.includes(hex)) lost.push(hex);
  }
  // lost: the colours that did not fit and became their nearest (ART-6: callers must say so).
  return { piece: piece.map(r => [...r].map(c => map[c] || '.').join('')), palette, full, lost };
}
// One palette for several drawings (the hero's poses): every colour any of them uses, one key
// each, and their pixels moved to those keys. lost: colours that did not fit in 62 and would
// become their nearest; a caller must ask before using such a result (ART-6). Pure.
export function sharedPalette(sprites) {
  let palette = { '.': null };
  const lost = [];
  for (const s of Object.values(sprites)) for (const f of s.frames) {
    const r = adoptPiece(f, s.palette, palette);
    palette = r.palette;
    for (const hx of r.lost) if (!lost.includes(hx)) lost.push(hx);
  }
  const out = {};
  for (const [n, s] of Object.entries(sprites)) out[n] = { ...JSON.parse(JSON.stringify(s)), palette: { ...palette }, frames: s.frames.map(f => adoptPiece(f, s.palette, palette).piece) };
  return { sprites: out, palette, lost };
}

// --- colour ------------------------------------------------------------------------------------
export const hexToRgb = hex => { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
// How far apart two colours look (a cheap weighted RGB distance; 0 = the same).
export function colourDistance(a, b) {
  const [r1, g1, b1] = hexToRgb(a), [r2, g2, b2] = hexToRgb(b), rm = (r1 + r2) / 2;
  return Math.sqrt((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2);
}
export function nearestKey(pal, hex) {
  let best = null, d = Infinity;
  for (const [k, v] of Object.entries(pal)) { if (!v) continue; const x = colourDistance(v, hex); if (x < d) { d = x; best = k; } }
  return best || '.';
}
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
// A lighter (step > 0) or darker (step < 0) colour, the way pixel artists shade: darker shades lean
// towards blue-violet, lighter ones towards warm yellow, and the midtones keep their colour.
export function shadeHex(hex, step) {
  const [h, s, l] = rgbToHsl(...hexToRgb(hex));
  const hueTo = step < 0 ? 245 : 55, k = Math.min(1, Math.abs(step) * 0.12);
  const dh = ((hueTo - h + 540) % 360) - 180;
  const nl = Math.max(0.03, Math.min(0.97, l + step * 0.11));
  const ns = Math.max(0, Math.min(1, s * (step < 0 ? 1 + 0.06 * -step : 1 - 0.08 * step)));
  return rgbToHex(...hslToRgb(h + dh * k, ns, nl));
}
// A ramp of n colours from dark to light around a colour (the colour itself in the middle).
export function ramp(hex, n = 5) {
  const mid = Math.floor(n / 2);
  return Array.from({ length: n }, (_, i) => i === mid ? hex.toLowerCase() : shadeHex(hex, i - mid));
}
// The palette key one step lighter or darker than ch, among the colours a palette already has:
// the shade brush. Lightness order; null at the end of the line.
export function shadeKey(pal, ch, dir) {
  if (!pal[ch]) return null;
  const light = k => rgbToHsl(...hexToRgb(pal[k]))[2];
  const keys = Object.keys(pal).filter(k => pal[k]).sort((a, b) => light(a) - light(b) || (a < b ? -1 : 1));
  // Only colours close in hue (or greys) count as the same ramp.
  const [h0, s0] = rgbToHsl(...hexToRgb(pal[ch]));
  const near = keys.filter(k => { const [h, s] = rgbToHsl(...hexToRgb(pal[k])); return k === ch || s < 0.12 || s0 < 0.12 || Math.abs(((h - h0 + 540) % 360) - 180) < 50; });
  const i = near.indexOf(ch), j = i + (dir > 0 ? 1 : -1);
  return j >= 0 && j < near.length ? near[j] : null;
}

// PNG import: pixels as '#rrggbb' (or null for transparent), at most maxColours colours. Colours
// closer than `merge` become one (anti-aliased edges, JPEG noise); if there are still too many, the
// least used ones go to their nearest kept colour. Returns { palette, keyOf: hex -> key, merged }.
export function quantize(pixels, { maxColours = MAX_COLOURS, merge = 12 } = {}) {
  // One colour is one colour whatever its case (ART-14), and the palette holds 1 to 62 colours:
  // 0 would leave every pixel without a key, more than 62 runs out of key characters.
  const mc = Math.floor(Number(maxColours));
  maxColours = Number.isFinite(mc) ? Math.max(1, Math.min(MAX_COLOURS, mc)) : MAX_COLOURS;
  const spellings = new Set(Array.from(pixels || []).filter(Boolean).map(String));
  pixels = Array.from(pixels || [], p => p ? String(p).toLowerCase() : p);
  const count = new Map();
  for (const p of pixels) if (p) count.set(p, (count.get(p) || 0) + 1);
  const byUse = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || (a < b ? -1 : 1));
  const kept = [], to = new Map();
  for (const c of byUse) {
    const near = merge > 0 ? kept.find(k => colourDistance(k, c) <= merge * 3) : null;
    if (near) to.set(c, near); else { kept.push(c); to.set(c, c); }
  }
  const final = kept.slice(0, maxColours);
  for (const c of kept.slice(maxColours)) {
    let best = final[0], d = Infinity;
    for (const k of final) { const x = colourDistance(k, c); if (x < d) { d = x; best = k; } }
    for (const [src, dst] of to) if (dst === c) to.set(src, best);
  }
  const palette = { '.': null }, keyOf = {};
  final.forEach((c, i) => { palette[CHARS[i]] = c; });
  const keyByHex = Object.fromEntries(final.map((c, i) => [c, CHARS[i]]));
  for (const [src, dst] of to) keyOf[src] = keyByHex[dst];
  // Every spelling the caller passed resolves too ('#FF0000' and '#ff0000' alike).
  for (const sp of spellings) if (!(sp in keyOf)) keyOf[sp] = keyOf[sp.toLowerCase()];
  return { palette, keyOf, merged: count.size - final.length };
}

// --- animation tags ------------------------------------------------------------------------------
// The tags with frame i removed (or inserted at i), so runs keep pointing at the same pictures.
// A broken run (inverted, not whole numbers, or not two numbers) from hand-edited data is left
// as it is for the save gate to name, never a crash in a frame button (ART-13).
const validRun = run => Array.isArray(run) && run.length >= 2 && Number.isInteger(run[0]) && Number.isInteger(run[1]) && run[0] <= run[1];
export function tagsAfterDelete(tags, i) {
  if (!tags) return tags;
  const out = {};
  for (const [k, run] of Object.entries(tags)) {
    if (!validRun(run)) { out[k] = run; continue; }
    const [a, b] = run;
    if (a === i && b === i) continue;
    out[k] = [a > i ? a - 1 : a, b >= i ? b - 1 : b];
  }
  return Object.keys(out).length ? out : undefined;
}
export function tagsAfterInsert(tags, i) {
  if (!tags) return tags;
  const out = {};
  for (const [k, run] of Object.entries(tags)) {
    if (!validRun(run)) { out[k] = run; continue; }
    const [a, b] = run;
    out[k] = [a >= i ? a + 1 : a, b >= i ? b + 1 : b];
  }
  return out;
}
// A new BLANK frame inserted at i (ART-4). Runs move with their pictures as in tagsAfterInsert,
// but a blank frame never joins a run: if it lands strictly inside one, the run keeps the larger
// of its two halves (the earlier on a tie) and `split` names the runs that changed, so the
// editor can say so. A duplicated frame is a copy of a tagged picture and uses tagsAfterInsert.
export function tagsAfterInsertBlank(tags, i) {
  if (!tags) return { tags, split: [] };
  const out = {}, split = [];
  for (const [k, run] of Object.entries(tags)) {
    if (!validRun(run)) { out[k] = run; continue; }
    const [a, b] = run;
    if (a < i && i <= b) {
      const before = [a, i - 1], after = [i + 1, b + 1];
      out[k] = before[1] - before[0] >= after[1] - after[0] ? before : after;
      split.push(k);
    } else out[k] = [a >= i ? a + 1 : a, b >= i ? b + 1 : b];
  }
  return { tags: out, split };
}
// Frames i and j swapped: a run follows its pictures wherever they land. When both swapped
// frames are in (or out of) the run, or the moved frame lands beside the run, its pictures are
// still one contiguous range and the run is exactly that range. Otherwise no single range can
// hold them without also tagging the frames in between, so the run keeps the largest contiguous
// piece of its pictures and the moved frame becomes untagged -- never mis-tagging the picture
// that took its place.
export function tagsAfterSwap(tags, i, j) {
  if (!tags) return tags;
  const out = {};
  for (const [k, run] of Object.entries(tags)) {
    if (!validRun(run)) { out[k] = run; continue; }
    const [a, b] = run;
    const frames = [];
    for (let p = a; p <= b; p++) frames.push(p === i ? j : p === j ? i : p);
    frames.sort((x, y) => x - y);
    if (frames[frames.length - 1] - frames[0] === frames.length - 1) { out[k] = [frames[0], frames[frames.length - 1]]; continue; }
    const landed = i >= a && i <= b ? j : j >= a && j <= b ? i : null;
    let best = null;
    for (let s = 0, e = 0; s < frames.length; s = ++e) {
      while (e + 1 < frames.length && frames[e + 1] === frames[e] + 1) e++;
      const piece = [frames[s], frames[e]], len = e - s + 1, hasLanded = landed !== null && landed >= piece[0] && landed <= piece[1];
      if (!best || len > best.len || (len === best.len && best.hasLanded && !hasLanded)) best = { piece, len, hasLanded };
    }
    out[k] = best.piece;
  }
  return out;
}
// Sparse holes become explicit nulls ("use fps"), so the in-memory list is exactly what a save
// (JSON round-trip) would hold: [100, <hole>] in memory must not become [100, null] only on save.
const fillHoles = d => { for (let k = 0; k < d.length; k++) if (!(k in d)) d[k] = null; return d; };
export const durationsAfterDelete = (d, i) => { if (!Array.isArray(d)) return d; const out = d.slice(); out.splice(i, 1); fillHoles(out); return out.some(x => x != null) ? out : undefined; };
export const durationsAfterInsert = (d, i) => { if (!Array.isArray(d)) return d; const out = d.slice(); out.splice(i, 0, null); return fillHoles(out); };
// n: the number of frames; a swap with a frame that does not exist changes nothing (ART-13), so
// the list never grows past the frames. Within the frames, a swap past a short list extends it
// with nulls (the default time), and the list keeps its length and trailing nulls exactly: the
// editor's setDuration trims trailing nulls when the person edits a time, not a frame move.
export const durationsAfterSwap = (d, i, j, n = Infinity) => {
  if (!Array.isArray(d)) return d;
  const ok = k => Number.isInteger(k) && k >= 0 && k < n;
  if (!ok(i) || !ok(j)) return d;
  const out = d.slice(); [out[i], out[j]] = [out[j] ?? null, out[i] ?? null];
  return fillHoles(out);
};
// A frame button (art.js frameOp) on a drawing, without changing it: returns
//   { sprite, frame, noop, crossed, split }
// sprite: the new drawing; frame: the frame shown after it; noop: nothing to do (move left on the
// first frame, delete the only frame); crossed: a move took a frame out of its run; split: runs a
// new blank frame cut in two (tagsAfterInsertBlank). targets: the frames flip and clear work on.
export function applyFrameOp(sprite, frame, op, targets = [frame]) {
  const s = JSON.parse(JSON.stringify(sprite)), fr = s.frames, n = fr.length;
  const w = fr[0][0].length, hh = fr[0].length;
  const res = { sprite: s, frame, noop: false, crossed: false, split: [] };
  if ((op === 'del' && n < 2) || (op === 'left' && frame <= 0) || (op === 'right' && frame >= n - 1)) return { ...res, sprite, noop: true };
  const done = () => { if (!s.tags) delete s.tags; if (!s.durations) delete s.durations; return res; };
  const swap = (i, j) => {
    res.crossed = !!s.tags && Object.values(s.tags).some(([a, b]) => a < b && (i >= a && i <= b) !== (j >= a && j <= b));
    [fr[i], fr[j]] = [fr[j], fr[i]]; s.tags = tagsAfterSwap(s.tags, i, j); s.durations = durationsAfterSwap(s.durations, i, j, n);
  };
  if (op === 'add') {
    const t = tagsAfterInsertBlank(s.tags, frame + 1);
    s.tags = t.tags; res.split = t.split; s.durations = durationsAfterInsert(s.durations, frame + 1);
    fr.splice(frame + 1, 0, blank(w, hh)); res.frame = frame + 1;
  } else if (op === 'dup') {
    s.tags = tagsAfterInsert(s.tags, frame + 1); s.durations = durationsAfterInsert(s.durations, frame + 1);
    fr.splice(frame + 1, 0, fr[frame].slice()); res.frame = frame + 1;
  } else if (op === 'del') {
    s.tags = tagsAfterDelete(s.tags, frame); s.durations = durationsAfterDelete(s.durations, frame);
    fr.splice(frame, 1); res.frame = Math.min(frame, fr.length - 1);
  } else if (op === 'left') { swap(frame - 1, frame); res.frame = frame - 1; }
  else if (op === 'right') { swap(frame + 1, frame); res.frame = frame + 1; }
  else if (op === 'flipH' || op === 'flipV' || op === 'clear') {
    for (const i of targets) if (fr[i]) fr[i] = op === 'flipH' ? flipH(fr[i]) : op === 'flipV' ? flipV(fr[i]) : blank(w, hh);
  } else return { ...res, sprite, noop: true };
  return done();
}
// The tags a frame belongs to.
export const tagsOfFrame = (tags, i) => Object.entries(tags || {}).filter(([, run]) => validRun(run) && i >= run[0] && i <= run[1]).map(([k]) => k);
// Frames in more than one run (ART-10): legal (each state plays its own range, and a shared
// transition frame can be intended), but the editor names it so a beginner is not surprised:
// [{ frame, states }], frame-ordered.
export function overlappingTags(tags) {
  const out = [];
  if (!tags || typeof tags !== 'object') return out;
  const byFrame = new Map();
  for (const [k, run] of Object.entries(tags)) {
    if (!validRun(run)) continue;
    for (let i = run[0]; i <= run[1]; i++) {
      if (!byFrame.has(i)) byFrame.set(i, []);
      byFrame.get(i).push(k);
    }
  }
  for (const frame of [...byFrame.keys()].sort((a, b) => a - b)) {
    const states = byFrame.get(frame);
    if (states.length > 1) out.push({ frame, states });
  }
  return out;
}
// The timing a drawing itself names (V1-ARTANIM-2): an fps the artist set (a valid number on
// the sprite) and/or frame times that say something. A copied game sprite names neither, so it
// plays at the game's speeds; a drawing saved from this editor with an fps in its box has one.
export function ownTiming(sprite) {
  const f = Number(sprite && sprite.fps);
  const fps = Number.isFinite(f) && f > 0 ? Math.max(1, Math.min(30, f)) : null;
  const durations = !!(sprite && Array.isArray(sprite.durations) && sprite.durations.some(d => Number.isFinite(d) && d > 0));
  return { fps, durations };
}
// Which timing plays for this drawing, in plain words for the hero kit / Replace section.
export function timingNote(sprite) {
  const { fps, durations } = ownTiming(sprite);
  if (fps != null && durations) return `Your timing plays: fps ${fps} and your frame times.`;
  if (fps != null) return `Your fps (${fps}) plays for this drawing.`;
  if (durations) return 'Your frame times play; frames without one use the game\'s speed.';
  return 'No timing of its own: the game\'s speeds play (hero idle 2.5 fps, run grows with speed).';
}
// The distinct frame times in frames a..b (V1-ARTANIM-4): the whole picked run, interior
// frames included -- endpoints alone can look uniform while a middle frame differs.
export function runDurationValues(sprite, a, b) {
  const out = [], d = sprite && Array.isArray(sprite.durations) ? sprite.durations : [];
  const lo = Math.max(0, Math.min(a | 0, b | 0)), hi = Math.min(Math.max(a | 0, b | 0), d.length - 1);
  for (let i = lo; i <= hi; i++) if (d[i] != null && !out.includes(d[i])) out.push(d[i]);
  return out;
}
export const isMixedRun = (sprite, a, b) => runDurationValues(sprite, a, b).length > 1;
// What the fps box should store (ART-9): clearing it keeps the drawing's current speed ('kept'),
// a wild number clamps with a 'clamped' note for the editor to say out loud, never a silent 1.
export function fpsFromInput(value, previous) {
  // The kept value is a whole fps too (wave 3): clamped into 1..30 even if a caller hands a
  // fractional or wild previous speed, so the box can never show a speed the game would clamp.
  const prevN = Number(previous);
  const prev = Number.isFinite(prevN) && prevN > 0 ? Math.max(1, Math.min(30, Math.trunc(prevN))) : 6;
  const text = String(value ?? '').trim();
  if (!text) return { fps: prev, note: 'kept' };
  const n = Number(text);
  if (!Number.isFinite(n)) return { fps: prev, note: 'kept' };
  const fps = Math.trunc(n);
  if (fps < 1) return { fps: 1, note: 'clamped' };
  if (fps > 30) return { fps: 30, note: 'clamped' };
  return { fps, note: '' };
}

// --- the body (hit box) of an enemy ---------------------------------------------------------------
// js/chapter/enemies.js: each behaviour's body, multiplied by the enemy's size.
export const BODY = { crawler: [12, 9], drifter: [10, 10], sentry: [10, 10], charger: [16, 12], bulwark: [14, 17], pod: [12, 12] };
export function bodyBox(base, size = 1) {
  const b = BODY[base];
  return b ? { w: b[0] * size, h: b[1] * size } : null;
}

// --- undo ------------------------------------------------------------------------------------------
// Keep the newest undo steps while they fit in maxBytes (a 512 x 512 drawing is big), and at least one.
export function trimHistory(list, maxBytes) {
  let total = 0, keep = list.length;
  for (let i = list.length - 1; i >= 0; i--) {
    total += list[i].length;
    if (total > maxBytes && i < list.length - 1) break;
    keep = i;
  }
  if (keep > 0) list.splice(0, keep);
  return list;
}

// --- importing drawings (the Art editor's JSON import) ------------------------------------------
// A name free in `sprites`, or the next _2/_3... (kept inside the 32-char limit). Own-property
// checks only: a drawing may be called "constructor", and the inherited Object constructor must
// not make that name look taken.
export function uniqueSpriteName(sprites, base) {
  const has = n => !!sprites && Object.hasOwn(sprites, n);
  if (!has(base)) return base;
  const stem = base.replace(/_\d+$/, '');
  for (let i = 2; ; i++) { const suf = `_${i}`; const n = stem.slice(0, Math.max(0, 32 - suf.length)) + suf; if (!has(n)) return n; }
}

const NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
// The catalogues and ranges the author gate enforces (js/works/custom/custom.js,
// tools/works/custom-apply.mjs): an imported foe/block/reskin the gate would refuse is
// left out here with a note, never imported silently into an unsaveable editor (E4-6).
const FOE_BASES = ['crawler', 'sentry', 'pod', 'charger', 'drifter', 'bulwark'];
const BLOCK_BASES = ['#', '=', 'X', 'Y', '^', 'v', '<', '>', '~', '.'];
// Lower-case only (no /i): the game only looks reskins up by exact lower-case key (E6-9).
const RESKIN_TARGET_RE = /^[a-z][a-z0-9_]*$/;
const foeRangeBad = f => !FOE_BASES.includes(f.base)
  || (f.name != null && typeof f.name !== 'string')
  || (f.size != null && !(Number.isInteger(f.size) && f.size >= 1 && f.size <= 4))
  || (f.hp != null && !(Number.isFinite(f.hp) && f.hp >= 1 && f.hp <= foeHpCap(f)))
  || (f.speed != null && !(Number.isFinite(f.speed) && f.speed >= 0.5 && f.speed <= 2))
  || (f.damage != null && !(Number.isInteger(f.damage) && f.damage >= 1 && f.damage <= 3))
  || (f.hpDormant != null && !(Number.isInteger(f.hpDormant) && f.hpDormant >= 1 && f.hpDormant <= 999))
  || (f.reward != null && f.reward !== 'vessel');
const fightBad = f => {
  if (f.fight == null) return false;
  // A fight plan on an enemy/mini-boss is dormant, not broken (ENT-2): kept, unused by the game,
  // and only its shape is judged — exactly as the author gate now judges it.
  const ph = f.fight && f.fight.phases;
  if (!isObj(f.fight) || !Array.isArray(ph) || ph.length < 1 || ph.length > BOSS_FIGHT_LIMITS.maxPhases) return true;
  let prev = Infinity;
  for (let i = 0; i < ph.length; i++) {
    const p = ph[i];
    if (!isObj(p) || !Number.isFinite(p.from) || (i === 0 && p.from !== 1)
      || (i > 0 && !(p.from >= BOSS_FIGHT_LIMITS.minFrom && p.from <= BOSS_FIGHT_LIMITS.maxFrom)) || !(p.from < prev)) return true;
    prev = p.from;
    if (!Array.isArray(p.moves) || !p.moves.length || p.moves.length > BOSS_FIGHT_LIMITS.maxMoves) return true;
    // Move counts follow the same catalogue the author gate enforces (E5-6): a move with
    // a count takes it only in its range, a move without one takes none.
    if (p.moves.some(m => {
      if (!isObj(m) || !Object.hasOwn(BOSS_MOVES, m.move)) return true;
      const spec = BOSS_MOVES[m.move];
      if (m.wait != null && !(Number.isFinite(m.wait) && m.wait >= 0 && m.wait <= BOSS_FIGHT_LIMITS.maxPause)) return true;
      if (spec.nLabel) return m.n != null && (!(spec.integer ? Number.isInteger(m.n) : Number.isFinite(m.n)) || m.n < spec.min || m.n > spec.max);
      return m.n != null;
    })) return true;
  }
  return false;
};
// A drawing the game and this editor can both paint: frames are non-empty grids of one size
// (E3-3: a zero-width row made createImageData throw every frame), palette colours are hex or
// transparent, and fps is a usable number when named (E3-12).
const animOk = s => {
  const n = Array.isArray(s.frames) ? s.frames.length : 0;
  if (s.tags != null) {
    if (!isObj(s.tags)) return false;
    for (const [k, v] of Object.entries(s.tags))
      if (!ANIM_STATES.includes(k) || !Array.isArray(v) || v.length !== 2 || !v.every(Number.isInteger) || v[0] < 0 || v[1] < v[0] || v[1] >= n) return false;
  }
  if (s.durations != null) {
    if (!Array.isArray(s.durations) || s.durations.length > n) return false;
    if (s.durations.some(d => d != null && !(Number.isInteger(d) && d >= 20 && d <= 5000))) return false;
  }
  return true;
};
const isSprite = s => isObj(s) && isObj(s.palette)
  && Object.values(s.palette).every(v => v === null || isHexColour(v))
  && (s.fps === undefined || (Number.isFinite(s.fps) && s.fps > 0))
  && animOk(s)
  && Array.isArray(s.frames) && s.frames.length > 0
  && s.frames.every(f => Array.isArray(f) && f.length > 0 && f.every(r => typeof r === 'string' && r.length > 0 && r.length === f[0].length))
  && s.frames.every(f => f[0].length === s.frames[0][0].length && f.length === s.frames[0].length)
  // The documented 512 x 512 drawing limit (E6-8); the checks above have already
  // established non-empty string rows, so f[0] is safe here.
  && s.frames.every(f => f.length <= 512 && f[0].length <= 512);
const cloneJson = o => JSON.parse(JSON.stringify(o));
// Deep equality ignoring object key order (a saved drawing may list its fields in a
// different order than the copy built here).
const sameJson = (a, b) => {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameJson(v, b[i]));
  if (isObj(a) && isObj(b)) {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every(k => Object.hasOwn(b, k) && sameJson(a[k], b[k]));
  }
  return false;
};

// Add an imported file's drawings, enemies, blocks and reskins to the current sections, without
// changing either input. A drawing whose name is taken lands under the next free name, and every
// imported foe/block/reskin that named it follows the rename (never silently pointing at your
// older drawing of the same name). A block is imported by its own art: it must name a drawing
// that is either already yours or was imported here. Anything left out is named in `notes`.
export function importArtSections(current, incoming) {
  const cur = isObj(current) ? current : {}, d = isObj(incoming) ? incoming : {};
  const spritesIn = isObj(d.sprites) ? d.sprites : (d.frames !== undefined ? { imported: d } : d);
  const sprites = { ...(isObj(cur.sprites) ? cur.sprites : {}) };
  const foes = { ...(isObj(cur.foes) ? cur.foes : {}) };
  const blocks = { ...(isObj(cur.blocks) ? cur.blocks : {}) };
  const reskins = { ...(isObj(cur.reskins) ? cur.reskins : {}) };
  const notes = [], rename = new Map();
  let imported = 0;
  for (const [k, s] of Object.entries(isObj(spritesIn) ? spritesIn : {})) {
    if (k === '__proto__') { notes.push('drawing "__proto__" was left out: that name cannot be used'); continue; }
    if (!isSprite(s)) { notes.push(`drawing "${k}" was left out: it is broken`); continue; }
    // Palette keys and pixel characters (ART-2): a coloured '.', a two-letter key or a pixel with
    // no colour would load, then paint wrongly or grow rows. Say exactly what is wrong.
    const keyErr = drawingKeyErrors(k, s);
    if (keyErr.length) {
      const prefix = `drawing ${k}: `;
      notes.push(`drawing "${k}" was left out: ${keyErr[0].startsWith(prefix) ? keyErr[0].slice(prefix.length) : keyErr[0]}`);
      continue;
    }
    const copy = {};
    for (const f of ['palette', 'frames', 'fps', 'facesLeft', 'kind', 'tags', 'durations']) if (s[f] !== undefined) copy[f] = cloneJson(s[f]);
    // `kind` is free text shown as a label, and the single-drawing import path hands this
    // function raw file content: strip addresses/paths from it like every other shared
    // string, so a crafted file cannot land them in saved work (E7-11).
    if (typeof copy.kind === 'string') copy.kind = stripPersonal(copy.kind);
    const baseName = NAME_RE.test(k) ? k : 'imported';
    // Re-importing the same file is a no-op for drawings (E6-5): an identical drawing already
    // here — under this name, or under the _2/_3 name an earlier import chose for it — is
    // recognised instead of minting a fresh duplicate each time. References follow to it.
    let existing = null;
    if (Object.hasOwn(sprites, baseName) && sameJson(sprites[baseName], copy)) existing = baseName;
    else if (Object.hasOwn(sprites, baseName)) {
      const stem = baseName.replace(/_\d+$/, '');
      for (let i = 2; ; i++) {
        const suf = `_${i}`, cand = stem.slice(0, Math.max(0, 32 - suf.length)) + suf;
        if (!Object.hasOwn(sprites, cand)) break;
        if (sameJson(sprites[cand], copy)) { existing = cand; break; }
      }
    }
    if (existing) {
      rename.set(k, existing);
      if (existing !== k) notes.push(`drawing "${k}" is already here as "${existing}"`);
      continue;
    }
    const nm = uniqueSpriteName(sprites, baseName);
    sprites[nm] = copy;
    if (nm !== k) notes.push(`drawing "${k}" was imported as "${nm}"`);
    rename.set(k, nm);
    imported++;
  }
  // What an imported name for a drawing becomes here: its renamed self, a drawing you already
  // had, or null when the file's drawing was broken/left out and the name would silently come
  // to mean your older drawing instead.
  const follows = name => {
    if (typeof name !== 'string') return null;
    if (rename.has(name)) return rename.get(name);
    if (isObj(spritesIn) && Object.hasOwn(spritesIn, name)) return null;
    return Object.hasOwn(sprites, name) ? name : null;
  };
  if (isObj(d.sprites)) {
    for (const [k, b] of Object.entries(isObj(d.blocks) ? d.blocks : {})) {
      if (k === '__proto__') { notes.push('block "__proto__" was left out: that name cannot be used'); continue; }
      if (!isObj(b) || typeof b.art !== 'string') { notes.push(`block "${k}" was left out: it is broken`); continue; }
      if (!NAME_RE.test(k)) { notes.push(`block "${k}" was left out: that name cannot be used`); continue; }
      if (!BLOCK_BASES.includes(b.base)) { notes.push(`block "${k}" was left out: it acts like '${b.base}', which is not a known tile`); continue; }
      if (Object.hasOwn(blocks, k)) { notes.push(`block "${k}" was left out: you already have a block with that name`); continue; }
      const art = follows(b.art);
      if (!art || !Object.hasOwn(sprites, art)) { notes.push(`block "${k}" was left out: its drawing "${b.art}" was not imported`); continue; }
      blocks[k] = { ...cloneJson(b), art };
    }
    for (const [k, v] of Object.entries(isObj(d.reskins) ? d.reskins : {})) {
      if (k === '__proto__') { notes.push(`redrawn game art "${k}" was left out: that name cannot be used`); continue; }
      if (typeof v !== 'string') { notes.push(`redrawn game art "${k}" was left out: it is broken`); continue; }
      if (!RESKIN_TARGET_RE.test(k)) { notes.push(`redrawn game art "${k}" was left out: that is not a game picture or enemy name`); continue; }
      if (Object.hasOwn(reskins, k)) { notes.push(`redrawn game art "${k}" was left out: you already redraw that`); continue; }
      const art = follows(v);
      if (!art) { notes.push(`redrawn game art "${k}" was left out: its drawing "${v}" was not imported`); continue; }
      reskins[k] = art;
    }
    for (const [gl, f] of Object.entries(isObj(d.foes) ? d.foes : {})) {
      if (!isFoeGlyph(gl) || !isObj(f)) { notes.push(`enemy ${gl} was left out: it is broken`); continue; }
      if (Object.hasOwn(foes, gl)) { notes.push(`enemy ${gl} (${f.name || 'theirs'}) was left out: you already have an enemy in slot ${gl}`); continue; }
      if (foeRangeBad(f)) { notes.push(`enemy ${gl} (${f.name || 'theirs'}) was left out: its behaviour, health, size, speed or damage would not pass the checks`); continue; }
      if (fightBad(f)) { notes.push(`enemy ${gl} (${f.name || 'theirs'}) was left out: its boss fight plan would not pass the checks`); continue; }
      const copy = cloneJson(f);
      if (copy.sprite != null && typeof copy.sprite !== 'string') { notes.push(`enemy ${gl} (${f.name || 'theirs'}) was left out: its drawing should be a name`); continue; }
      if (copy.sprite === '') delete copy.sprite; // "" means keep the base art: no drawing named (E4-6)
      else if (typeof copy.sprite === 'string') {
        const art = follows(copy.sprite);
        if (!art) { notes.push(`enemy ${gl} (${f.name || 'theirs'}) was left out: its drawing "${copy.sprite}" was not imported`); continue; }
        copy.sprite = art;
      }
      foes[gl] = copy;
    }
  }
  return { sprites, foes, blocks, reskins, imported, notes, rename: Object.fromEntries(rename) };
}

// The foe the Art editor's Edit-foe dialog saves: the dialog's fields over the old foe, through
// the one foe contract (ENT-9, editor/shared/foe-core.js), so fields it does not offer
// (speed/damage, a fight plan) survive the edit — dormant if the tier is no longer boss.
export function buildArtFoe(keep, fields) {
  return foeCoreToSave(isObj(keep) ? keep : {}, { ...(isObj(keep) ? keep : {}), ...(fields || {}) });
}

// Rooms (new, repainted and shipped) whose map places a foe digit (E5-5): the same check
// the Enemies editor makes before a number changes, so the Art editor cannot renumber a
// placed enemy into a state no save can pass.
export const allMaps = foeAllMaps;
export const roomsUsingGlyph = foeRoomsUsingGlyph;

// What deleting drawing `n` also removes (ART-12), for the confirm text: blocks under other
// names whose art it is, every game sprite it redraws, and whether the same-name block goes too.
export function drawingDeleteCollateral(data, n) {
  const blocks = blocksUsingArt(data, n);
  const same = isObj(data && data.blocks) && Object.hasOwn(data.blocks, n) && isObj(data.blocks[n]) && data.blocks[n].art === n;
  return {
    blocks: blocks.filter(b => b !== n),
    reskins: Object.keys((data && isObj(data.reskins)) ? data.reskins : {}).filter(k => data.reskins[k] === n),
    sameNameBlock: same,
  };
}

// The foe uses of a drawing (ART-6 complete): editor-made foes (by glyph) and game foe kinds it
// redraws (reskins), each with the base behaviour and air/ground standing the preview needs.
// RESKIN_FOE_BASE/AIR mirror js/works/foes/roles.js (BASE_OF / AIR_FOES) for the shipped kinds;
// a test pins the six base kinds against roles so the table cannot drift from the game.
export const RESKIN_FOE_INFO = {
  wk_salvager: { base: 'crawler', air: false }, wk_eye: { base: 'sentry', air: true },
  wk_carrier: { base: 'pod', air: true }, wk_piston: { base: 'charger', air: false },
  wk_tracker: { base: 'drifter', air: true }, wk_choir: { base: 'bulwark', air: false },
  wk_hanged: { base: 'pod', air: true }, wk_flayer: { base: 'drifter', air: true },
  wk_crier: { base: 'crier', air: false }, wk_veil: { base: 'drifter', air: true },
  wk_hound: { base: 'crawler', air: false }, wk_cantor: { base: 'sentry', air: false },
  wk_mimic: { base: 'bulwark', air: false }, wk_censer: { base: 'bulwark', air: false },
  wk_spindle: { base: 'drifter', air: true }, wk_reaver: { base: 'bulwark', air: false },
  wk_moth: { base: 'drifter', air: true }, wk_kiln: { base: 'bulwark', air: false },
  wk_lantern: { base: 'drifter', air: true },
};
export function drawingFoeUses(data, n) {
  const out = [];
  const foes = (data && isObj(data.foes)) ? data.foes : {};
  for (const gl of Object.keys(foes).sort()) {
    const f = foes[gl];
    if (isObj(f) && f.sprite === n) out.push({
      key: `foe:${gl}`, glyph: gl, foe: f, name: f.name || 'Enemy', base: f.base,
      air: f.air ?? AIR_BASES.has(f.base), size: Math.max(1, Math.min(4, Math.round(f.size) || 1)),
    });
  }
  const reskins = (data && isObj(data.reskins)) ? data.reskins : {};
  // Table order (the FOE_KINDS order the Replace list uses), not alphabetical.
  for (const kind of Object.keys(RESKIN_FOE_INFO)) {
    const info = RESKIN_FOE_INFO[kind];
    if (reskins[kind] === n) out.push({ key: `reskin:${kind}`, kind, name: kind, base: info.base, air: info.air, size: 1 });
  }
  return out;
}

// Enemy names for a list of paint keys, shortened sensibly (V4-coverage-2): one name, two
// names joined with "and", or the first two "and N more" -- so a guard toast reads
// "Salvager, Cogling and 5 more" instead of a raw glyph list ("1, 2, E, D, I"). An unnamed
// foe falls back to its paint key (the only name it has); missing data degrades the same way.
export function foeNamesText(data, glyphs) {
  const names = (glyphs || []).map(g => {
    const f = data && isObj(data.foes) ? data.foes[g] : null;
    const n = f && typeof f.name === 'string' ? f.name.trim() : '';
    return n || g;
  });
  if (!names.length) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

// Blocks whose picture is the drawing `n` (E4-10): any block, whatever it is called, whose art
// is this drawing. (The same-name block is included; the delete guard treats it separately,
// since deleting the drawing already deletes that block.)
export function blocksUsingArt(data, n) {
  const blocks = (data && isObj(data.blocks)) ? data.blocks : {};
  return Object.keys(blocks).filter(k => isObj(blocks[k]) && blocks[k].art === n);
}

// Renames may leave saved scenery pointing at the old name (E4-9): scenery pictures named by
// their art, and scenery tiles named by their block (a same-name block follows its drawing).
// `tileRenamed` (optional) is the block-name rename map for tiles when it differs from the
// drawing rename map (E7-2: a block that keeps its name keeps its tiles too).
export function followRenamesInScenery(scenery, renamed, tileRenamed) {
  if (!isObj(scenery) || !renamed || typeof renamed !== 'object') return scenery;
  // Own-property lookup only (a Map works too): a drawing/block called "constructor" is legal,
  // and renamed['constructor'] on a plain object would be the inherited Object function (E6-4).
  const lookup = map => name => typeof name !== 'string' ? null
    : map instanceof Map ? (map.has(name) ? map.get(name) : null)
    : Object.hasOwn(map, name) ? map[name] : null;
  const to = lookup(renamed), toTile = lookup(tileRenamed === undefined ? renamed : tileRenamed);
  for (const sc of Object.values(scenery)) {
    if (!isObj(sc)) continue;
    if (Array.isArray(sc.items)) for (const it of sc.items) { const n = isObj(it) ? to(it.art) : null; if (typeof n === 'string' && n) it.art = n; }
    if (isObj(sc.tiles)) for (const k of Object.keys(sc.tiles)) { const n = toTile(sc.tiles[k]); if (typeof n === 'string' && n) sc.tiles[k] = n; }
  }
  return scenery;
}

// The Art editor's Rename button: rename drawing `name` to `n` and every reference in the
// editor's data, recording the pending renames room art layers follow on save (E4-9, E7-2).
// `renamed`/`renamedBlocks` are old name -> new name maps since the last save: the name each
// drawing was loaded under -> its name now. `gone` holds drawings deleted or renamed since then.
// Returns { blockMoves, blockStays }.
// R-ART-24 (r8): a drawing deleted and drawn again under `name` since the last save is a new
// drawing, not the one loaded as `name`: renaming it records no move of that loaded drawing.
// A drawing renamed in already carries its loaded name (`from -> name`), so only that entry moves.
export function renameEditorDrawing(data, name, n, renamed, renamedBlocks, gone) {
  const blockMoves = blockFollowsDrawingRename(data, name, n);
  const blockStays = !blockMoves && isObj(data.blocks) && Object.hasOwn(data.blocks, name);
  const loadedHere = !(gone && gone.has(name));
  applyDrawingRename(data, name, n);
  let followed = false, followedBlock = false;
  for (const [from, to] of Object.entries(renamed || {})) if (to === name) { renamed[from] = n; followed = true; }
  for (const [from, to] of Object.entries(renamedBlocks || {})) if (to === name) { renamedBlocks[from] = n; followedBlock = true; }
  if (renamed && !followed && loadedHere) renamed[name] = n;
  if (renamedBlocks) { if (!blockStays && !followedBlock && loadedHere) renamedBlocks[name] = n; else if (blockStays) delete renamedBlocks[name]; }
  if (gone) { gone.add(name); gone.delete(n); }
  return { blockMoves, blockStays };
}

// R-ART-23 / R-DEVX-31 (r8): whether renaming `name` to `n` would give `n` to another drawing
// while the drawing loaded as `n` was renamed away in this same unsaved session (the middle step
// of a swap through a temporary name, or a takeover). One save's rename map cannot say both
// "n moved away" and "another drawing moved to n", so the editor saves between the two steps.
// Renaming a drawing back to the name it was loaded under needs no save.
export function renameNeedsSaveFirst(renamed, name, n) {
  return !!renamed && Object.hasOwn(renamed, n) && renamed[n] !== n && renamed[n] !== name;
}

// Room art layers to save after drawing renames (E4-9): computed from the newest saved scenery
// by `followRenamesInScenery`, plus the snapshot they were loaded from as the save's base.
// The server merges scenery entry by entry against that base, so the base must be the scenery
// before following the renames, never the same mutated object as both sides (R-ROOMDATA-5).
export function renameSceneryForSave(scenery, renamed, tileRenamed) {
  const base = cloneJson(scenery || {});
  const next = cloneJson(scenery || {});
  followRenamesInScenery(next, renamed, tileRenamed);
  return { scenery: next, base };
}

// Whether the block sharing the drawing's name moves with a rename (E7-2): only when that
// block actually uses the drawing as its art, and its new name is not already a block (a
// rename never overwrites another block). A same-named block using different art keeps its
// name and its art; blocks using the drawing under any name still follow via their art.
export function blockFollowsDrawingRename(data, oldName, newName) {
  return isObj(data) && isObj(data.blocks) && Object.hasOwn(data.blocks, oldName)
    && isObj(data.blocks[oldName]) && data.blocks[oldName].art === oldName
    && !Object.hasOwn(data.blocks, newName);
}

// Renames drawing `oldName` to `newName` in place (E4-9): the drawing itself, every foe/reskin
// using it, every block whose art is it (a block named like the drawing keeps its place under
// the new name, as before), and any scenery already in memory.
export function applyDrawingRename(data, oldName, newName) {
  if (!isObj(data) || !oldName || !newName || oldName === newName) return data;
  if (isObj(data.sprites) && Object.hasOwn(data.sprites, oldName)) {
    data.sprites[newName] = data.sprites[oldName];
    delete data.sprites[oldName];
  }
  if (isObj(data.foes)) for (const f of Object.values(data.foes)) if (isObj(f) && f.sprite === oldName) f.sprite = newName;
  // Decided before the loop rewrites arts (E7-2): the same-name block moves only when it
  // uses this drawing and the new name is free; otherwise it stays put, and tiles naming
  // that kept block stay with it. With no same-name block, tiles follow the drawing rename
  // as they always have (E4-9/E6-4).
  const blockMoves = blockFollowsDrawingRename(data, oldName, newName);
  const blockStays = isObj(data.blocks) && Object.hasOwn(data.blocks, oldName) && !blockMoves;
  if (isObj(data.blocks)) {
    const sameName = Object.hasOwn(data.blocks, oldName) ? data.blocks[oldName] : undefined;
    for (const b of Object.values(data.blocks)) if (isObj(b) && b.art === oldName) b.art = newName;
    if (blockMoves) {
      delete data.blocks[oldName];
      data.blocks[newName] = { ...sameName, art: newName };
    }
  }
  if (isObj(data.reskins)) for (const k of Object.keys(data.reskins)) if (data.reskins[k] === oldName) data.reskins[k] = newName;
  if (isObj(data.scenery)) followRenamesInScenery(data.scenery, { [oldName]: newName }, blockStays ? {} : { [oldName]: newName });
  return data;
}

// A game sprite as a drawing of your own: a deep copy of every field the game reads
// (SPRITE_FIELDS: palette, frames, fps, facing, kind, animation runs and frame times, ART-13).
// A game enemy's last frame is its white hit flash, and drawings of your own blink when hit
// instead, so a last frame that is all white is dropped (`flash` says so) -- with its run and
// its frame time dropped or clamped to match, never left pointing past the new last frame.
export function copyForEditing(src, { allowGameFlash = false } = {}) {
  const picked = {};
  for (const f of SPRITE_FIELDS) if (src && src[f] !== undefined) picked[f] = src[f];
  // No fps is invented for a source that names none (V1-ARTANIM-2): a copied game sprite then
  // plays at the game's speeds unless the artist sets a timing in the editor, where the fps
  // box shows the effective 6 and any change is saved explicitly.
  const sprite = JSON.parse(JSON.stringify({ palette: {}, frames: [], ...picked }));
  if (!Array.isArray(sprite.frames) || !sprite.frames.length) return { sprite, flash: false };
  const last = sprite.frames[sprite.frames.length - 1];
  // The flash is a white opaque frame: at least one pixel, and every pixel a palette colour that
  // is white (ART-5). A transparent '.' or a character with no colour is not white, so an
  // all-transparent spacer, a partly transparent pose or an unknown-char frame is kept.
  // allowGameFlash: a game sprite's hit-flash frame is a white silhouette over the transparent
  // background (the Art/Enemy editors copy game enemies with this), which is the one case where
  // transparent pixels around white ones still count as the flash.
  const cells = last.join('').split(''), opaque = cells.filter(c => c !== '.');
  const white = c => c !== '.' && Object.hasOwn(sprite.palette, c) && isWhiteColour(sprite.palette[c]);
  const flash = sprite.frames.length > 1 && opaque.length > 0 && opaque.every(white) && (allowGameFlash ? true : opaque.length === cells.length);
  if (flash) {
    sprite.frames.pop();
    const n = sprite.frames.length;
    if (Array.isArray(sprite.durations)) {
      sprite.durations = sprite.durations.slice(0, n);
      if (!sprite.durations.length) delete sprite.durations;
    }
    if (sprite.tags && typeof sprite.tags === 'object') {
      const tags = {};
      for (const [k, run] of Object.entries(sprite.tags)) {
        if (!Array.isArray(run) || run.length !== 2 || !Number.isInteger(run[0])) continue;
        if (run[0] >= n) continue; // the run was only the flash frame
        tags[k] = [Math.max(0, run[0]), Math.min(n - 1, run[1] | 0)];
        if (tags[k][1] < tags[k][0]) delete tags[k];
      }
      if (Object.keys(tags).length) sprite.tags = tags; else delete sprite.tags;
    }
  }
  return { sprite, flash };
}

// --- PNG import: how a sheet splits into frames (ART-8) ---------------------------------------------
// answer: what the person typed for "how many frames side by side" (null = Cancel). Returns
//   { cancel: true }                      Cancel: import nothing
//   { error }                              nothing sensible to import; say why
//   { nf, fw, cut }                        nf frames fw pixels wide; cut: columns left over at the
//                                          right that a frame count dividing the width would keep
export function pngFramePlan(width, height, answer, maxPx = 512) {
  if (answer === null || answer === undefined) return { cancel: true };
  const text = String(answer).trim();
  if (!width || !height) return { error: 'That image has no pixels.' };
  const nf = text === '' ? 1 : Number(text);
  if (!Number.isInteger(nf) || nf < 1 || nf > 16) return { error: 'The number of frames should be a whole number from 1 to 16.' };
  if (nf > width) return { error: `${width} pixels wide cannot hold ${nf} frames: each would be less than 1 pixel wide.` };
  const fw = Math.floor(width / nf);
  if (fw > maxPx) return { error: `Each frame may be at most ${maxPx} pixels wide.` };
  const cut = width - fw * nf;
  return { nf, fw, cut };
}
// Frame counts from 1 to 16 that split `width` exactly, to suggest when one does not.
export const frameCountsFor = width => Array.from({ length: 16 }, (_, i) => i + 1).filter(n => n <= width && width % n === 0);

// --- the js/sprites*.js export and its import (ART-11) ------------------------------------------
// Everything the game reads from a drawing (SPRITE_FIELDS, above), in the order art-anim.js documents it.
// A game sprite file: Object.assign(window.SPRITES, {...}) whose object is plain JSON (one row
// per line), so it both runs as a classic script and reads back with parseSpriteSnippet.
export function spriteSnippet(n, s) {
  const out = {};
  for (const f of SPRITE_FIELDS) if (s[f] !== undefined && s[f] !== null) out[f] = s[f];
  const field = (k, v) => {
    if (k === 'frames') return `    "frames": [\n${v.map(f => `      [\n${f.map(r => `        ${JSON.stringify(r)}`).join(',\n')}\n      ]`).join(',\n')}\n    ]`;
    return `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`;
  };
  const body = Object.entries(out).map(([k, v]) => field(k, v)).join(',\n');
  return `// ${n}: made with the JUMP art editor (editor/art/)\nObject.assign(window.SPRITES, {\n  ${JSON.stringify(n)}: {\n${body}\n  }\n});\n`;
}
// The drawings of a file made by spriteSnippet, as { name: drawing }, or null when the text is
// not one. Read as JSON, never run.
export function parseSpriteSnippet(text) {
  const m = /Object\.assign\(\s*window\.SPRITES\s*,\s*([\s\S]*)\)\s*;?\s*$/.exec(String(text || '').replace(/^﻿/, '').trim());
  if (!m) return null;
  try { const o = JSON.parse(m[1]); return isObj(o) ? o : null; } catch { return null; }
}
