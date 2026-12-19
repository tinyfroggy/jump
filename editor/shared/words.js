// JUMP Studio: plain words first (BEG-6). A beginner's first language must not be room ids,
// glyph letters and unexplained numbers: "A9 · glyph c · depth 0.2 · of 9 slots". This module
// is the one place that turns those codes into the words a first-time user sees, with the code
// kept as small secondary text. Pure (no DOM), so tests import it and panels share it.
//
//   roomLabel(id, name)       "Beginner Test Room (room A9)" — name first, id second
//   sizeText(w, h)            "2 screens wide, 1 screen tall (60 x 17 tiles)"
//   glyphKeyText(ch, name)    "Salvager — press c to paint it"
//   enemySlotText(used, max)  the honest explainer for the own-enemy paint keys (numbers AND letters: the pool grew past 9, V1-studio-1)
//   humanSpriteName(key)      "wk_eye" -> "Eye": a sprite key as a plain name, key kept as subtext by callers
//   DEPTH_CHOICES/depthName   named depths ("Far away (0.2)"), never a bare number
//   floatsText(air)           "Floats in the air" / "Walks on the ground"
//
// Consumers: Home stats and recent rooms, the Studio finder, the Library catalog, the Room
// editor's depth select and brush tooltips. Glyphs/ids stay in tooltips and details.

export const SCREEN_TILES = { w: 30, h: 17 };

const plural = (n, one, many) => (n === 1 ? one : many);

// A room's name first; its id (which the game keeps internally) as the smaller second word.
export function roomLabel(id, name) {
  const n = String(name || '').trim();
  return n && n !== id ? `${n} (room ${id})` : `Room ${id}`;
}

// Width/height in screens, with the tile count spelled out underneath for beginners.
export function sizeText(wScreens, hScreens) {
  const w = Math.max(1, Math.round(Number(wScreens) || 0));
  const h = Math.max(1, Math.round(Number(hScreens) || 0));
  return `${w} ${plural(w, 'screen', 'screens')} wide, ${h} ${plural(h, 'screen', 'screens')} tall (${w * SCREEN_TILES.w} x ${h * SCREEN_TILES.h} tiles)`;
}

// How to paint a thing, in words: the name (when known) and the key, never the bare glyph.
export function glyphKeyText(ch, name) {
  const c = String(ch ?? '').trim();
  const n = String(name || '').trim();
  if (n && c) return `${n} — press ${c} to paint it`;
  if (c) return `press ${c} to paint it`;
  return n;
}

// The own-enemy paint keys, explained where the limit bites (Home stats). The pool is not
// just digits any more (it grew to 22 keys: 1-9 then spare letters), so the words say "key
// (a number or a letter)" — never "number key" (V1-studio-1). The caller passes the real
// pool size so the count stays true if the pool ever moves again.
export function enemySlotText(used, max = 9) {
  const free = Math.max(0, max - Math.max(0, Math.round(Number(used) || 0)));
  if (!free) return 'no free paint keys left: each of your enemies is painted with its own key (a number or a letter)';
  return `${free} more you can make — each enemy is painted with its own key (a number or a letter) in a room`;
}

// A sprite key as a plain name (V1-studio-2): strip the coding prefixes (wk_, ch_, en_, …),
// underscores become spaces, first letter capitalised. Callers keep the raw key as small
// subtext so nothing is unfindable: "Eye (wk_eye)". One definition, used by the Library's
// Other-game-art cards, the finder and the share preview.
const SPRITE_PREFIXES = ['player_', 'weapon_', 'enemy_', 'boss_', 'hero_', 'proj_', 'icon_', 'tile_', 'obj_', 'wk_', 'ch_', 'en_', 'fx_'];
export function humanSpriteName(key) {
  let s = String(key ?? '');
  // Exactly one coding prefix comes off ("ch_tile_bg" is a chapter tile background, not "bg").
  for (const p of SPRITE_PREFIXES) if (s.startsWith(p)) { s = s.slice(p.length); break; }
  s = s.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return String(key ?? '');
  return s[0].toUpperCase() + s.slice(1);
}

// Depth (parallax) as named choices: plain name first, the number as small subtext. The values
// are the ones the Room editor has always offered; only their presentation changes.
export const DEPTH_CHOICES = [
  { value: 0, label: 'Fixed to the screen', sub: 'never moves (moons, stars)' },
  { value: 0.1, label: 'Very far away', sub: 'drifts very slowly' },
  { value: 0.2, label: 'Far away', sub: 'far hills and skyline' },
  { value: 0.5, label: 'Middle distance', sub: 'between far and the room' },
  { value: 1, label: 'Moves with the room', sub: 'sits in the room itself' },
  { value: 1.3, label: 'Close to the camera', sub: 'passes in front, faster' },
];

// The plain name for any depth value (saved data may hold values between the choices).
export function depthName(d) {
  const v = Number(d);
  if (!Number.isFinite(v)) return 'Moves with the room';
  const exact = DEPTH_CHOICES.find(c => c.value === v);
  if (exact) return exact.label;
  if (v <= 0) return 'Fixed to the screen';
  if (v < 0.35) return 'Far away';
  if (v < 0.85) return 'Middle distance';
  if (v <= 1.1) return 'Moves with the room';
  return 'Close to the camera';
}

// "Floats no" in the Library becomes a sentence about how the thing moves.
export const floatsText = air => (air ? 'Floats in the air' : 'Walks on the ground');

// A door's wall side as words, not the bare letter (L/R/T/B) the Doors panel used to print.
export const sideName = side => ({ L: 'left wall', R: 'right wall', T: 'top wall', B: 'bottom wall' })[side] || `side ${side}`;
