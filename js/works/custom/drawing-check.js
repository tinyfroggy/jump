// What a drawing's palette and pixels must be, in one place for every gate: the Art editor's
// import (editor/art/art-logic.js), the share-file check (editor/shared/share.js) and the save
// gate (tools/works/custom-apply.mjs). Pure, no DOM.
//
// A frame row holds one character per pixel, so every palette key must be exactly one character:
// a two-character key painted into a row grows it by a pixel (ART-2). '.' is transparent: the
// eraser paints it and the outline treats it as empty, so it must never carry a colour. Every
// character a frame uses must be '.' or a palette key, or it would show as nothing in the game.

export const PALETTE_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export const MAX_PALETTE_COLOURS = PALETTE_CHARS.length; // 62, plus '.' transparent

const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);

// Every hex colour the editor and the game's rgba() paint: #rgb, #rgba, #rrggbb or #rrggbbaa
// (SPRITE-7). One rule for the Art import, share preview, save gate and sky/tint checks (R-ART-4).
export const HEX_COLOUR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
export const isHexColour = v => typeof v === 'string' && HEX_COLOUR_RE.test(v);
// An opaque white: the hit-flash spellings #fff, #ffff, #ffffff and #ffffffff (not #fff0, which is
// transparent, nor a 4-digit colour with a short alpha).
export const isWhiteColour = v => typeof v === 'string' && /^#(?:fff|ffff|ffffff|ffffffff)$/i.test(v);

// Problems with a drawing's palette keys and frame characters, in plain words. Colour values,
// frame sizes and animation are checked by the callers' own rules; this adds what they missed.
export function drawingKeyErrors(name, s) {
  const out = [];
  if (!isObj(s) || !isObj(s.palette)) return out;
  const keys = Object.keys(s.palette);
  // One UTF-16 unit, as a row is indexed: the editors mint keys from PALETTE_CHARS, but older
  // hand-made drawings may use another single character (a space), which paints just as well.
  const odd = keys.filter(k => k.length !== 1);
  if (odd.length) out.push(`drawing ${name}: each palette key must be a single character (not ${odd.slice(0, 3).map(k => JSON.stringify(k)).join(', ')})`);
  if (s.palette['.'] != null) out.push(`drawing ${name}: '.' is see-through and cannot have a colour (it has ${JSON.stringify(s.palette['.'])})`);
  if (keys.filter(k => k !== '.').length > MAX_PALETTE_COLOURS) out.push(`drawing ${name}: at most ${MAX_PALETTE_COLOURS} colours`);
  if (Array.isArray(s.frames)) {
    const missing = new Set();
    for (const f of s.frames) if (Array.isArray(f)) for (const r of f) if (typeof r === 'string') for (const c of r) if (c !== '.' && !Object.hasOwn(s.palette, c)) missing.add(c);
    if (missing.size) out.push(`drawing ${name}: pixels use ${[...missing].slice(0, 5).map(c => JSON.stringify(c)).join(', ')}, which ${missing.size > 1 ? 'are' : 'is'} not in its palette`);
  }
  return out;
}
