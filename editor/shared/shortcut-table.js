// JUMP Studio, Room editor (Tiles mode): the single source of truth for plain-key shortcuts
// (V2-beginner-3). Brush tiles used to advertise "press r to paint it" for Rest while the
// same key selected the Fill-rect tool, and "press 2" for your own enemy while it selected
// Plank — every advertised shortcut must be true, and no two actions may share a key in the
// same context. This module owns that contract:
//
//   resolveTilesKey(key)     the ONE action a key press does in Tiles mode (canvas focus)
//   advertisedBrushKey(ch)   the key a brush tile may claim, or null when its key is taken
//                            by a higher-precedence action (then the tile shows no key)
//
// Precedence in Tiles mode (first match wins):
//   1. play (P, via isPlayKey in rooms.js — listed here so collisions are visible)
//   2. editor toggles: D play data, G grid, J jump guide, 0 fit, + / − zoom
//   3. tool keys: B pencil, S select, R fill-rect, O box, L line, F bucket, I pick, H pan
//   4. YOUR OWN foes that exist (ownFoes, data-dependent): pressing an existing own foe's
//      paint key selects it — it wins over the terrain key on the same digit, and that
//      terrain tile then advertises no digit (advertisedBrushKey says so). Letters match
//      case-insensitively here (V4-CON-1): the natural unshifted press of an own 'C' foe is
//      'c', and it must select YOUR C, not the game's Salvager — and the game 'c' tile then
//      advertises no key. With no ownFoes context (pure defaults/tests) this rank is empty
//      and terrain keys stand as they were.
//   5. explicit brush keys (GLYPHS .key: E air, 1–7 terrain/hazard)
//   6. your own enemies' pool paint keys (FOE_GLYPH_POOL) when unclaimed
//   7. glyph-character brushes (game foes/items whose tile shows their glyph letter)
// One key still does exactly one thing in a context; whose thing it is depends on the data,
// and every advertisement is re-derived from this table with that same data.
// Typing in a field, an open dialog, or a focused select never reaches here (rooms.js
// keeps its existing guards), and paste-mode H/V flips still win over the pan tool there.
//
// Pure data + functions over GLYPHS/FOE_GLYPH_POOL: node tests import it directly.
import { GLYPHS } from './common.js';
import { FOE_GLYPH_POOL } from './foe-core.js';
import { glyphKeyText } from './words.js';

export const TOOL_KEYS = [
  ['pencil', 'Pencil', 'B'],
  ['select', 'Select', 'S'],
  ['rect', 'Fill rect', 'R'],
  ['box', 'Box', 'O'],
  ['line', 'Line', 'L'],
  ['fill', 'Bucket', 'F'],
  ['pick', 'Pick a tile', 'I'],
  ['pan', 'Move the view', 'H'],
];
export const TOOL_KEY_OF = Object.fromEntries(TOOL_KEYS.map(([t, , k]) => [t, k]));
export const TOOL_FOR_KEY = Object.fromEntries(TOOL_KEYS.map(([t, , k]) => [k.toLowerCase(), t]));

// Editor toggles in the same context (lowercase key -> action name). 'p' is play (rooms.js
// handles it through isPlayKey before this table); it is listed so the collision check sees it.
export const EDITOR_KEYS = { p: 'play', d: 'playdata', g: 'grid', j: 'jumpguide', '0': 'fit', '+': 'zoomin', '=': 'zoomin', '-': 'zoomout' };

// The one action a plain key press performs in Tiles mode. `key` is KeyboardEvent.key as
// typed (case matters for explicit brush keys and uppercase paint keys).
export function resolveTilesKey(key, { glyphs = GLYPHS, ownPool = FOE_GLYPH_POOL, ownFoes = null } = {}) {
  if (!key) return null;
  const lower = key.toLowerCase();
  if (EDITOR_KEYS[lower]) return { action: 'editor', id: EDITOR_KEYS[lower], via: key };
  if (TOOL_FOR_KEY[lower]) return { action: 'tool', id: TOOL_FOR_KEY[lower], via: key };
  if (ownFoes) {
    const own = new Set(ownFoes);
    if (own.has(key)) return { action: 'brush', id: key, via: key, ch: key, own: true }; // rank 4: your foe, if it exists
    if (/^[a-z]$/.test(key) && own.has(key.toUpperCase())) return { action: 'brush', id: key.toUpperCase(), via: key, ch: key.toUpperCase(), own: true }; // natural press of an uppercase own foe (V4-CON-1)
  }
  const explicit = Object.entries(glyphs).find(([, g]) => g && g.key && (g.key === key || (g.key.length === 1 && g.key.toLowerCase() === lower)));
  if (explicit) return { action: 'brush', id: explicit[0], via: key, ch: explicit[0] };
  if (ownPool.includes(key)) return { action: 'brush', id: key, via: key, ch: key, own: true };
  if (glyphs[key]) return { action: 'brush', id: key, via: key, ch: key };
  return null;
}

// The key a brush tile may advertise for glyph `ch` (a game glyph char or your own enemy's
// paint key): its explicit .key if it has one, else the glyph char itself — but only when
// pressing that key really selects this brush. Null means "show no key on the tile".
export function advertisedBrushKey(ch, { glyphs = GLYPHS, ownPool = FOE_GLYPH_POOL, ownFoes = null } = {}) {
  const candidates = [];
  const g = glyphs[ch];
  if (g && g.key) candidates.push(g.key);
  candidates.push(ch);
  for (const k of candidates) {
    const r = resolveTilesKey(k, { glyphs, ownPool, ownFoes });
    if (!r || r.action !== 'brush' || r.ch !== ch) continue;
    // V4-CON-1: the press a beginner actually makes must land here too — digits as typed,
    // letters unshifted (no Shift). "press C" is only honest if the plain C key selects C.
    const natural = /^[A-Z]$/.test(k) ? k.toLowerCase() : k;
    const rn = resolveTilesKey(natural, { glyphs, ownPool, ownFoes });
    if (rn && rn.action === 'brush' && rn.ch === ch) return k;
  }
  return null;
}

// Every advertised brush key in Tiles mode, as [key, ch] pairs (own enemies included when
// their paint key is unclaimed). Tests assert the keys are unique: one key, one action.
export function advertisedBrushKeys({ glyphs = GLYPHS, ownPool = FOE_GLYPH_POOL, ownFoes = null } = {}) {
  const out = [];
  for (const ch of Object.keys(glyphs)) {
    const k = advertisedBrushKey(ch, { glyphs, ownPool, ownFoes });
    if (k !== null) out.push([k, ch]);
  }
  for (const ch of ownPool) {
    const k = advertisedBrushKey(ch, { glyphs, ownPool, ownFoes });
    if (k !== null) out.push([k, ch]);
  }
  return out;
}

// Honest "how to paint it" words for catalogs and explainers: the press-this-key sentence
// when the key really selects the brush, otherwise the click-the-tile instruction (never a
// false "press X").
export function paintKeyText(ch, name = '', opts = {}) {
  // V4-coverage-1: claim the ADVERTISED key, never the glyph char. Plank's advertised key
  // is 2 ("press 2 to paint it" is true), while "=" itself zooms in — glyphKeyText(ch)
  // would have printed the false "press = to paint it". The advertised key is only
  // returned when it resolves back to this brush, so no editor-owned key is ever claimed.
  const adv = advertisedBrushKey(ch, opts);
  if (adv !== null) {
    const r = resolveTilesKey(adv, opts);
    if (r && r.action === 'brush' && r.ch === ch) return glyphKeyText(adv, name);
  }
  return name ? `${name} — pick its tile in the Room editor to paint it` : 'pick its tile in the Room editor to paint it';
}
