// JUMP Studio: plain words first (BEG-6). A beginner's first language must not be room ids,
// glyph letters and unexplained numbers: "A9 · glyph c · depth 0.2 · of 9 slots". This module
// is the one place that turns those codes into the words a first-time user sees, with the code
// kept as small secondary text. Pure (no DOM), so tests import it and panels share it.
//
//   roomLabel(id, name)       "Beginner Test Room (room A9)" — name first, id second
//   sizeText(w, h)            "2 screens wide, 1 screen tall (60 x 17 tiles)"
//   glyphKeyText(ch, name)    "Salvager — press c to paint it"
//   enemySlotText(used, max)  the honest explainer for the own-enemy number keys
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

// The own-enemy number keys, explained where the limit bites (Home stats). The current game
// paints your enemies with keys 1-9; the caller passes the real maximum so the words stay
// true if that ceiling ever moves.
export function enemySlotText(used, max = 9) {
  const free = Math.max(0, max - Math.max(0, Math.round(Number(used) || 0)));
  if (!free) return 'no free number keys left: each of your enemies is painted with its own number key';
  return `${free} more you can make — each enemy is painted with its number key in a room`;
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
