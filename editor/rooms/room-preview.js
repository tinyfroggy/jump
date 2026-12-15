// Pure helpers for the room editor's picture pickers (editor/rooms/rooms.js): the three districts shown
// when a new room is made, the colours a room's tile-map thumbnail is painted in, the search filter
// for the visual room browser, and the size of a new room in screens. No DOM here, so it is tested
// in Node (tests/editor/room-preview.test.mjs).
//
// `like` is the shipped room whose painted look a new room in that district borrows: the same
// districts as LIKE in js/works/custom/custom.js (A2, B2, C5).

export const DISTRICT_INFO = {
  A: { district: 'A', name: 'The Intake', desc: 'cold iron, daylight', like: 'A2', rock: '#5f87ad', air: '#131c28' },
  B: { district: 'B', name: 'The Vertebrae', desc: 'furnace, bone', like: 'B2', rock: '#a06a42', air: '#281a12' },
  C: { district: 'C', name: 'The Registry', desc: 'paper, membrane', like: 'C5', rock: '#8a6aa8', air: '#1e1628' },
};
export const DISTRICT_PREVIEWS = [DISTRICT_INFO.A, DISTRICT_INFO.B, DISTRICT_INFO.C];

export const districtOf = id => (DISTRICT_INFO[String(id || '')[0]] ? String(id)[0] : 'A');

// One colour per tile glyph in a thumbnail: rock and air in the district's colours, hazards in the
// threat red, everything else (planks, gates, items, foes) in a shared colour that stands out
// from both. Doors painted over the room's edges are added by the caller.
export function thumbColor(ch, district) {
  const d = DISTRICT_INFO[district] || DISTRICT_INFO.A;
  switch (ch) {
    case '.': return d.air;
    case '#': return d.rock;
    case '=': return '#c98a4b';
    case '%': return '#9a7a5a';
    case 'X': return '#6d6488';
    case 'Y': return '#56506a';
    case 'A': return '#f2c46d';
    case '^': case 'v': case '<': case '>': return '#e0614b';
    case '~': return '#ff6a20';
    case ':': return '#8a6a3a';
    case 'G': return '#d39953';
    case 'H': return '#8d8599';
    case undefined: case null: case '': return d.air;
    default: return '#c8bca8';
  }
}

// Rooms (objects with at least id, name and district) whose id, name or district matches every
// word of the query, case-insensitively. An empty query matches everything.
export function filterRooms(rooms, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [...(rooms || [])];
  const words = q.split(/\s+/);
  return (rooms || []).filter(room => {
    const info = DISTRICT_INFO[room.district] || DISTRICT_INFO[districtOf(room.id)];
    const hay = `${room.id || ''} ${room.name || ''} ${room.district || ''} ${info ? info.name : ''}`.toLowerCase();
    return words.every(w => hay.includes(w));
  });
}

// District letter first, then the room number as a number (A2 before A10).
export function compareRoomIds(a, b) {
  const da = String(a)[0], db = String(b)[0];
  if (da !== db) return da < db ? -1 : 1;
  return (parseInt(String(a).slice(1), 10) || 0) - (parseInt(String(b).slice(1), 10) || 0);
}
export const sortRoomIds = ids => [...ids].sort(compareRoomIds);

// A new room is 1-6 screens each way; one screen is 30 x 17 tiles (CW x CH in js/works/world/layout.js).
export const SCREEN = { cols: 30, rows: 17 };
export function clampScreens(v, fallback = 1) {
  const n = Math.round(Number(v));
  if (Number.isFinite(n)) return Math.max(1, Math.min(6, n));
  const fb = Math.round(Number(fallback));
  return Number.isFinite(fb) ? Math.max(1, Math.min(6, fb)) : 1;
}
export function screenSize(w, h) {
  const ww = clampScreens(w), hh = clampScreens(h);
  const cols = ww * SCREEN.cols, rows = hh * SCREEN.rows;
  return { w: ww, h: hh, cols, rows, text: `${ww} × ${hh} screens (${cols} × ${rows} tiles)` };
}

// A short fingerprint of a tile map, so a cached thumbnail is rebuilt once the room changes.
export function thumbHash(rows) {
  let hash = 5381;
  const s = (rows || []).join('\n');
  for (let i = 0; i < s.length; i++) hash = (((hash << 5) + hash) ^ s.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}
