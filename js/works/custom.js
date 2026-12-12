// The developer editors' additions (editor/rooms.html, editor/sprites.html), read by the game and the
// map author tool. Data lives in ./custom-data.js; with it empty, the game is exactly as shipped.
//
//   rooms     { [id]: { name, rects: [[x, y, w, h]] (world cells), map: [rows], params?, entries?,
//               cond?, like? } }   new rooms. id = district letter + number (A9, B12, C10...).
//               `like`: the shipped room whose ambience the new room borrows (default per district).
//   overrides { [id]: { map: [rows], params? } }   a shipped room repainted in the editor (same size).
//   doors     [[a, b, { cell?, off?, size? }]]     extra doors (at least one room is new); the author
//               tool carves them like the shipped ones (tools/works/author-works.mjs).
//   foes      { [glyph]: { name, base, hp, sprite, air } }   new enemy types; glyph is a digit 1-9;
//               base is a proven behaviour (crawler, sentry, pod, charger, drifter, bulwark).
//   sprites   { [name]: { palette: { ch: '#rrggbb' | null }, frames: [[rows]], fps? } }   pixel art in
//               the js/sprites*.js format.
import DATA from './custom-data.js';

export const CUSTOM = {
  version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {},
  ...(DATA || {}),
};
export const FOE_BASES = ['crawler', 'sentry', 'pod', 'charger', 'drifter', 'bulwark'];
export const AIR_BASES = new Set(['sentry', 'pod', 'drifter']);
export const FOE_GLYPHS = '123456789';
export const BASE_SOUND = { crawler: 'salvager', sentry: 'eye', pod: 'carrier', charger: 'piston', drifter: 'tracker', bulwark: 'choir' };
export const LIKE = { A: 'A2', B: 'B2', C: 'C5' };

export const customKind = glyph => `wk_custom${glyph}`;
export const customFoes = () => Object.entries(CUSTOM.foes)
  .filter(([g, f]) => FOE_GLYPHS.includes(g) && g.length === 1 && f && FOE_BASES.includes(f.base))
  .map(([glyph, f]) => ({ glyph, kind: customKind(glyph), ...f, air: f.air ?? AIR_BASES.has(f.base) }));
export const customRoomIds = () => Object.keys(CUSTOM.rooms).filter(id => /^[ABC][0-9]{1,2}$/.test(id));
export const likeOf = id => (CUSTOM.rooms[id] && CUSTOM.rooms[id].like) || LIKE[id[0]] || 'A2';

// A sprite frame (rows of palette characters) as a canvas; null outside a browser.
export function spriteCanvas(sprite, frame = 0) {
  if (!sprite || typeof document === 'undefined') return null;
  const rows = sprite.frames[frame] || sprite.frames[0];
  if (!rows || !rows.length) return null;
  const c = document.createElement('canvas');
  c.width = rows[0].length; c.height = rows.length;
  const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const col = sprite.palette[ch];
    if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
  }));
  return c;
}
