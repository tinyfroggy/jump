// JUMP room editor: copy, paste and saved pieces — the pure logic (no DOM, no localStorage calls).
//
// A piece is { id, name, w, h, rows, tiles, starter? }: rows are equal-length strings of tile
// glyphs (the same alphabet as js/works/custom-data.js maps), and tiles maps a relative "x,y"
// position to a drawn-block name, exactly like data.scenery[room].tiles in room coordinates.
// Flipping turns spike tiles with the piece: '<' <-> '>' sideways, '^' <-> 'v' up/down.

export const PIECES_KEY = 'jump-editor:pieces';
const MAX_W = 240, MAX_H = 240, MAX_CELLS = 40000;

const FLIP_H = { '<': '>', '>': '<' };
const FLIP_V = { '^': 'v', v: '^' };
const flipChars = (row, map) => [...row].map(ch => map[ch] || ch).join('');

const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
export function pieceIdFor(name, taken = new Set()) {
  const base = slug(name) || 'piece';
  let id = base, n = 1;
  while (taken.has(id)) id = `${base}-${++n}`;
  return id;
}

// One piece, made safe: rectangular rows padded with air, a unique id, a plain name, valid skins.
export function normalizePiece(raw, taken = new Set()) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.rows) || !raw.rows.length) return null;
  if (raw.rows.some(r => typeof r !== 'string' || !r.length)) return null;
  const w = Math.max(...raw.rows.map(r => r.length)), h = raw.rows.length;
  if (w > MAX_W || h > MAX_H || w * h > MAX_CELLS) return null;
  const rows = raw.rows.map(r => r.padEnd(w, '.'));
  const tiles = {};
  for (const [k, name] of Object.entries(raw.tiles || {})) {
    const m = /^(\d+),(\d+)$/.exec(k);
    if (!m || typeof name !== 'string' || !name) continue;
    const [x, y] = [+m[1], +m[2]];
    if (x < w && y < h) tiles[`${x},${y}`] = name;
  }
  const name = String(raw.name || '').trim().replace(/\s+/g, ' ').slice(0, 48) || 'Unnamed piece';
  let id = slug(raw.id) || '';
  if (!id || taken.has(id)) id = pieceIdFor(name, taken);
  taken.add(id);
  return { id, name, w, h, rows, tiles, ...(raw.starter ? { starter: true } : {}) };
}

export function normalizePieces(list) {
  const taken = new Set(), out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const p = normalizePiece(raw, taken);
    if (p) out.push(p);
  }
  return out;
}

export function makePiece(rows, { name = 'Piece', tiles = {}, id = '', starter = false } = {}) {
  const p = normalizePiece({ id, name, rows, tiles, starter }, new Set());
  if (!p) throw new Error('A piece needs at least one row of tiles.');
  return p;
}

// The four starter pieces, built in code so every new user has useful favourites from the start.
export function starterPieces() {
  return normalizePieces([
    makePiece([
      '....=',
      '...==',
      '..===',
    ], { id: 'starter-staircase', name: '3-plank staircase', starter: true }),
    makePiece([
      '.......',
      '.=====.',
      '.#...#.',
      '.#^^^#.',
      '.#####.',
    ], { id: 'starter-spike-pit', name: 'Spike pit with a plank', starter: true }),
    makePiece([
      '.####.',
      '.#...#',
      '.#.r.#',
      '.====.',
    ], { id: 'starter-rest-alcove', name: 'Rest alcove', starter: true }),
    makePiece([
      '....A....',
      '.........',
      '.##...##.',
      '.##...##.',
      '.##...##.',
    ], { id: 'starter-hook-swing', name: 'Hook-anchor swing gap', starter: true }),
  ]);
}

// --- rectangles, copying, flipping, pasting ---------------------------------------------------

export function rectFromCorners(a, b) {
  return {
    c0: Math.min(a[0], b[0]), r0: Math.min(a[1], b[1]),
    c1: Math.max(a[0], b[0]), r1: Math.max(a[1], b[1]),
  };
}
export const rectW = r => r.c1 - r.c0 + 1;
export const rectH = r => r.r1 - r.r0 + 1;

// Copy the tiles inside rect from a grid (rows as strings or char arrays). skins is the room's
// "c,r" -> block map in grid coordinates; the piece stores them relative to the rect's top-left.
export function copyRect(grid, rect, skins = {}, name = 'Copied piece') {
  if (!Array.isArray(grid) || !grid.length) return null;
  const rowsOf = grid.map(l => (typeof l === 'string' ? l : [...l].join('')));
  const gh = rowsOf.length, gw = Math.max(...rowsOf.map(l => l.length));
  const r = {
    c0: Math.max(0, Math.min(rect.c0, rect.c1)), r0: Math.max(0, Math.min(rect.r0, rect.r1)),
    c1: Math.min(gw - 1, Math.max(rect.c0, rect.c1)), r1: Math.min(gh - 1, Math.max(rect.r0, rect.r1)),
  };
  if (r.c1 < r.c0 || r.r1 < r.r0) return null;
  const rows = [];
  for (let y = r.r0; y <= r.r1; y++) rows.push((rowsOf[y] || '').slice(r.c0, r.c1 + 1).padEnd(rectW(r), '.'));
  const tiles = {};
  for (let y = r.r0; y <= r.r1; y++) for (let x = r.c0; x <= r.c1; x++) {
    const skin = skins[`${x},${y}`];
    if (skin) tiles[`${x - r.c0},${y - r.r0}`] = skin;
  }
  return normalizePiece({ name, rows, tiles }, new Set());
}

// Several selected rectangles copied as one piece: the bounding box of them all, with air
// (and no skin) wherever no rectangle covers. Rectangles may overlap or be out of bounds.
export function copyRects(grid, rects, skins = {}, name = 'Copied piece') {
  const list = (rects || []).filter(r => r && Number.isFinite(r.c0));
  if (!list.length) return null;
  const box = {
    c0: Math.min(...list.map(r => Math.min(r.c0, r.c1))), r0: Math.min(...list.map(r => Math.min(r.r0, r.r1))),
    c1: Math.max(...list.map(r => Math.max(r.c0, r.c1))), r1: Math.max(...list.map(r => Math.max(r.r0, r.r1))),
  };
  const covered = (c, r) => list.some(rc => c >= Math.min(rc.c0, rc.c1) && c <= Math.max(rc.c0, rc.c1) && r >= Math.min(rc.r0, rc.r1) && r <= Math.max(rc.r0, rc.r1));
  const rowsOf = (Array.isArray(grid) ? grid : []).map(l => (typeof l === 'string' ? l : [...l].join('')));
  const rows = [];
  for (let r = box.r0; r <= box.r1; r++) {
    let row = '';
    for (let c = box.c0; c <= box.c1; c++) row += covered(c, r) ? (rowsOf[r] || '')[c] || '.' : '.';
    rows.push(row);
  }
  const tiles = {};
  for (let r = box.r0; r <= box.r1; r++) for (let c = box.c0; c <= box.c1; c++) {
    const skin = covered(c, r) && skins[`${c},${r}`];
    if (skin) tiles[`${c - box.c0},${r - box.r0}`] = skin;
  }
  return normalizePiece({ name, rows, tiles }, new Set());
}

// The distinct cells covered by a list of rectangles, row by row.
export function cellsOfRects(rects) {
  const seen = new Set(), out = [];
  for (const r of rects || []) {
    for (let y = Math.min(r.r0, r.r1); y <= Math.max(r.r0, r.r1); y++) for (let x = Math.min(r.c0, r.c1); x <= Math.max(r.c0, r.c1); x++) {
      const k = `${x},${y}`;
      if (!seen.has(k)) { seen.add(k); out.push([x, y]); }
    }
  }
  return out.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

export function flipH(piece) {
  const p = normalizePiece(piece, new Set());
  if (!p) return null;
  const tiles = {};
  for (const [k, name] of Object.entries(p.tiles)) {
    const [x, y] = k.split(',').map(Number);
    tiles[`${p.w - 1 - x},${y}`] = name;
  }
  return { ...p, rows: p.rows.map(row => flipChars(row, FLIP_H).split('').reverse().join('')), tiles };
}

export function flipV(piece) {
  const p = normalizePiece(piece, new Set());
  if (!p) return null;
  const tiles = {};
  for (const [k, name] of Object.entries(p.tiles)) {
    const [x, y] = k.split(',').map(Number);
    tiles[`${x},${p.h - 1 - y}`] = name;
  }
  return { ...p, rows: [...p.rows].reverse().map(row => flipChars(row, FLIP_V)), tiles };
}

// Where a piece's tiles would land with its top-left at (originC, originR), clipped to the room
// (when room {w,h} is given) and to wherever canPaste(c, r) allows. Row by row, top to bottom.
export function pasteCells(piece, originC, originR, canPaste = () => true, room = null) {
  const p = normalizePiece(piece, new Set());
  if (!p) return [];
  const out = [];
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const c = originC + x, r = originR + y;
    if (room && (c < 0 || r < 0 || c >= room.w || r >= room.h)) continue;
    if (!canPaste(c, r)) continue;
    out.push({ c, r, ch: p.rows[y][x], skin: p.tiles[`${x},${y}`] || null });
  }
  return out;
}

// Writes pasted cells into a room: the ground first, then the enemies, each judged against the
// room as the paste leaves it, not against what it overwrites. A grounded enemy that would end
// up walled in on both sides stays out, as the author would call it boxed in, and an enemy
// landing on a boss gate tile stays out too (V7-rooms-2: painting refuses it, paste must not
// sneak it past — a body standing in the gate can hold the gate open for a whole fight).
//   isFoe(ch), flies(ch), solid(c, r), isGate(c, r), setTile(c, r, ch, skin, opts) -> false where it refuses
// -> { walled, refused, gated }: enemies left out, other tiles left out, and enemies left out
// for landing on a gate tile
export function writePaste(cells, { isFoe, flies, solid, setTile, isGate = () => false }) {
  const foes = cells.filter(x => isFoe(x.ch));
  const spots = new Set(foes.map(x => `${x.c},${x.r}`));
  const wall = (c, r) => !spots.has(`${c},${r}`) && solid(c, r);
  let refused = 0, walled = 0, gated = 0;
  for (const x of cells) if (!isFoe(x.ch) && setTile(x.c, x.r, x.ch, x.skin) === false) refused++;
  for (const x of foes) {
    if (!flies(x.ch) && wall(x.c - 1, x.r) && wall(x.c + 1, x.r)) walled++;
    else if (isGate(x.c, x.r)) gated++;
    else if (setTile(x.c, x.r, x.ch, x.skin, { pasted: true }) === false) refused++;
  }
  return { walled, refused, gated };
}

// The paste message: what was dropped, and what could not come along.
export function pasteMessage(name, { walled = 0, refused = 0, gated = 0 } = {}) {
  const left = [
    walled ? `${walled} enem${walled === 1 ? 'y' : 'ies'} left out: rock on both sides would wall ${walled === 1 ? 'it' : 'them'} in` : '',
    gated ? `${gated} enem${gated === 1 ? 'y' : 'ies'} left out: ${gated === 1 ? 'it landed' : 'they landed'} on a boss gate tile — put enemies beside the gate, not on it` : '',
    refused ? `${refused} enem${refused === 1 ? 'y or item' : 'ies or items'} left out: the room's edge row has to stay rock` : '',
  ].filter(Boolean);
  return `Pasted "${name}"${left.length ? ` — ${left.join('; ')}` : ''}. Ctrl+Z undoes it in one step.`;
}

// --- storage: localStorage (any getItem/setItem store) and the export/import file ----------------

export function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(String(k), String(v)); } };
}

export function serializePieces(pieces) {
  return JSON.stringify({ version: 1, pieces: normalizePieces(pieces) }, null, 1);
}

// Accepts our export envelope or a bare list. Throws with a plain message when nothing usable is in it.
export function parsePieces(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new Error(`That is not a pieces file: ${e.message}`); }
  const list = Array.isArray(d) ? d : d && Array.isArray(d.pieces) ? d.pieces : null;
  if (!list) throw new Error('That file does not hold any saved pieces.');
  const pieces = normalizePieces(list);
  if (!pieces.length) throw new Error('That file does not hold any saved pieces.');
  return pieces;
}

export function savePieces(storage, pieces, key = PIECES_KEY) {
  const clean = normalizePieces(pieces);
  if (storage) storage.setItem(key, serializePieces(clean));
  return clean;
}

// The user's pieces. The first time (nothing stored yet) the starter pieces are seeded and saved;
// after that, the stored list is theirs — deleting a starter piece keeps it deleted.
export function loadPieces(storage, key = PIECES_KEY) {
  if (!storage) return starterPieces();
  let text = null;
  try { text = storage.getItem(key); } catch { return starterPieces(); }
  if (text === null || text === undefined) {
    const starters = starterPieces();
    try { savePieces(storage, starters, key); } catch { /* still usable for this visit */ }
    return starters;
  }
  // A stored empty list is the user's choice (every piece deleted), not a first run.
  try {
    const d = JSON.parse(text), list = Array.isArray(d) ? d : d && Array.isArray(d.pieces) ? d.pieces : null;
    return list ? normalizePieces(list) : starterPieces();
  } catch { return starterPieces(); }
}
