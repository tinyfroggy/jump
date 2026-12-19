// A work file the game accepted before the editor quality rules existed (origin/main at the start
// of the editor campaign): every entry below passed that version's map author, so a later rule
// about any of it may warn, but must never make the editors refuse the file.
import { RECTS, CW, CH } from '../../js/works/world/layout.js';

// A bordered room of one screen (rock shell, two-row floor) with the given tiles.
function roomMap(tiles) {
  const g = Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) =>
    (r === 0 || c === 0 || c === CW - 1 || r >= CH - 2 ? '#' : '.')));
  for (const { c, r, ch } of tiles) g[r][c] = ch;
  return g.map(l => l.join(''));
}

// Two free cells side by side (or one above the other), never shipped and never held by this
// copy, and not in `taken`.
function freeCellPair([dx, dy] = [1, 0], taken = []) {
  const cells = [...Object.values(RECTS).flat(), ...taken.map(([x, y]) => [x, y, 1, 1])];
  const overlaps = ([x, y, w, h]) => cells.some(([a, b, aw, bh]) => x < a + aw && a < x + w && y < b + bh && b < y + h);
  for (let y = 30; y < 60; y++) for (let x = 30; x < 70; x++) {
    if (!overlaps([x, y, 1, 1]) && !overlaps([x + dx, y + dy, 1, 1])) return [[x, y], [x + dx, y + dy]];
  }
  throw new Error('no two adjacent free cells for the legacy rooms');
}

// `base` is this copy's editor data, `maps` its generated MAPS, `ids` two free room ids.
export function legacyWork(base, maps, [gateId, boxId, upperId, lowerId]) {
  const pair = freeCellPair();
  const stack = freeCellPair([0, 1], pair);
  const rockFill = [];
  // Behind every row of the box room's side door (the floor row aside): no way through.
  for (let r = 12; r <= 14; r++) for (let c = 1; c <= 9; c++) rockFill.push({ c, r, ch: '#' });
  // The first shipped room repainted with one reinforced tile just inside its side door to A2.
  const repaint = maps.A1.map(row => String(row).replace(/[0-9]/g, '.').split(''));
  repaint[12][repaint[12].length - 2] = 'Y';
  return {
    ...base,
    rooms: {
      ...base.rooms,
      [gateId]: { name: 'Gate Room', rects: [[...pair[0], 1, 1]], map: roomMap([{ c: 5, r: 14, ch: 'G' }]), params: {} },
      [boxId]: {
        name: 'Box Room', rects: [[...pair[1], 1, 1]],
        // The boxed foe sits clear of the door tunnel (which carves the floor row's first
        // tiles inward from the wall).
        map: roomMap([{ c: 15, r: 15, ch: '2' }, ...rockFill]),
        params: {}, foeParams: { 2: [{ hp: 9 }, { hp: 9 }] },
      },
      // A wall one tile wide from floor to ceiling, under the door from the room above.
      [upperId]: { name: 'Upper Room', rects: [[...stack[0], 1, 1]], map: roomMap([]), params: {} },
      [lowerId]: {
        name: 'Pillar Room', rects: [[...stack[1], 1, 1]],
        map: roomMap(Array.from({ length: CH }, (_, r) => ({ c: 15, r, ch: '#' }))), params: {},
      },
    },
    overrides: { ...base.overrides, A1: { map: repaint.map(r => r.join('')) } },
    doors: [...(base.doors || []), [boxId, gateId, {}], [upperId, lowerId, {}]],
    foes: {
      ...base.foes,
      2: { name: 'Big', base: 'crawler', hp: 500, sprite: 'bell_flayed' },
      3: { name: 'Odd', base: 'charger', hp: 20, sprite: 'bell_flayed', tier: 'giant', reward: 'gold', hpDormant: 5000 },
    },
    scenery: {
      ...base.scenery,
      [boxId]: {
        likeWall: 'Z9', likeWallFit: 'wallpaper',
        items: [
          { art: 'bell_flayed', layer: 'back', x: 10, y: 10, fit: 'wallpaper', repeat: 0.5, repeatY: 'x' },
          { art: 'bell_flayed', layer: 'back', x: 99999, y: 10 },
        ],
        tiles: {},
      },
    },
  };
}

// One pattern per quality problem legacyWork() holds, as the author tool words it.
export const LEGACY_WARNINGS = [
  /does not seal/, /boxed in by solid rock/, /health must be 1 to 99/, /kind must be enemy, mini or boss/,
  /reward must be a heart piece/, /dormant health must be 1 to 999/, /tiles thick/,
  /rock behind door R->A2/, /likeWall 'Z9'/, /likeWallFit must be/, /fit must be/, /repeat must be/,
  /repeatY must be a number/, /outside the room/, /foeParams/,
];
