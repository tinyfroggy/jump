// Tile access for room art. Presentation only: reads the level, never writes it.
import { TILE } from '../../config.js';
import { MAPS } from '../room-maps.js';
import { CUSTOM } from '../custom/custom.js';

// B3's original glyph table (B6 stays pixel-identical to MV-03: do not change).
const B3_KIND = { '#': 'solid', '=': 'oneway', '^': 'spike', v: 'spike', '<': 'spike', '>': 'spike', G: 'gate', A: 'solid', '%': 'solid', X: 'solid', Y: 'solid', H: 'solid' };
export function b3Grid(level) {
  const map = level.glyph, cols = level.cols, rows = level.rows;
  const kind = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? 'solid' : B3_KIND[map[r][c]] || 'air';
  return { cols, rows, kind, solid: (c, r) => kind(c, r) === 'solid', id: level.def && level.def.id };
}

// The full tile vocabulary for MV-04 room art.
//   kind(c, r):
//     'solid'      stone (also the room's outside)
//     'oneway'     a plank you can jump up through (also a lowered ladder rung)
//     'crumble'    a block that breaks under the feet and returns (DRAWN LIVE by props.crumble or
//                  the default sprite: paint it as air in the terrain, or the hole will not show)
//     'cracked'    a secret wall any attack breaks (must stay discoverable: hairline cracks)
//     'reinforced' a wall only an RPG blast breaks (heavier, banded)
//     'spike'      a hazard; glyph(c, r) gives the direction: ^ up, v down, > right, < left
//     'slag'       a molten hazard pool (not pogo-able)
//     'anchor'     a Hook ring in solid rock: the player MUST be able to see every one
//     'gate'       a boss-arena gate (DRAWN LIVE by props.gate or the default; paint as air)
//     'air'        everything else (entity glyphs included: P S i r n g m k l j u c e a p t q K)
//   A broken cracked / reinforced wall reads 'air'.
//   solid(c, r): blocks movement (solid, cracked, reinforced, anchor; outside the room too)
//   glyph(c, r): the live map character ('#' outside); authored(c, r): the room's authored map
//     (shows 'H' shutter and ':' ladder cells, which the live map turns into '#'/'.' or '='/'.').
//     authored(c, r) reads MAPS[id] by default (the game's shipped maps, so live-only
//     conversions above still show their authored glyph); pass an authoredOverride — the
//     editor's current grid, as string rows or rows of characters — to preview edits
//     that are not in MAPS yet. Cells past the end of the authored map (a resized
//     editor grid) fall back to the live glyph instead of reading stale/short rows.
//   version: changes when a wall breaks (the terrain cache key)
const KIND = { '#': 'solid', '=': 'oneway', '%': 'crumble', X: 'cracked', Y: 'reinforced', '^': 'spike', v: 'spike', '<': 'spike', '>': 'spike', '~': 'slag', A: 'anchor', G: 'gate' };
const SOLIDS = new Set(['solid', 'cracked', 'reinforced', 'anchor']);

// T.CRUMBLE / T.GATE in js/chapter/room-level.js, mirrored here so the art grid stays off the
// chapter level class (the values are the tile-kind numbers every level's kind array uses).
const CRUMBLE_KIND = 3, GATE_KIND = 8;
// A signature of everything the room plates paint from: the live glyph map (shutters and
// ladder rungs already applied by liveMap, so flag changes show here), the tile kinds, and
// which cracked/reinforced walls are broken (by position, not just the count in `version`).
// Two level instances of the same room in the same state share a signature, so their plates
// can be shared; a shutter opening, a wall break or an editor map change cannot.
//
// Live tile state: a crumble breaking/returning (or a gate opening) flips only level.solid
// (kind and glyph stay), so by default the signature hashes the live solid flag of every
// crumble and gate cell (R2-6) — a painter that paints those cells must never reuse a plate
// across the flip. Pass liveCells (linear cell indices) to hash only those cells' live state
// instead; richGrid does, for the cells a custom '%'/G-base block is painted on, because
// every shipped painter draws crumble cells as air either way and hashing all of them would
// repaint identical plates on every crumble cycle. Cells with no live solid array count as
// solid. The gatesOpen boolean itself is always mixed (R7-5): the cache validation below
// already treated it as an input, so leaving it out of the hash made a gate flip recompute
// the identical signature — stale for any painter that reads grid.gateOpen() (which reads
// gatesOpen first), and a wasted rehash. It is one boolean, so a gate flip costs one plate
// repaint, never a per-cycle storm like the crumble flags would.
// Per-level signature cache (R4-3): richGrid() runs once per rendered frame, and hashing every
// glyph char + kind byte of B1 (90x170) cost ~0.3 ms of its ~1.2 ms frame. The cache is
// validated by the cheap signals that cover every mutation the Works performs on a level:
// the glyph array and its row references (a new live map or an edited row, never in-place
// edits), the kind array reference plus the broken-wall set (the only kind writer in the
// Works is breakWall/level refresh, both of which flip a wall's broken flag), gatesOpen, and
// the live solid flags of exactly the cells the signature hashes. A new level instance (built
// on every room entry) starts uncached.
const sigCache = new WeakMap();
function brokenKeyOf(level) {
  // Index + position per broken wall, mirroring exactly what the hash mixes below
  // (R7-5 sibling): indices alone let a replaced wall list with the same broken
  // indices validate as unchanged though the hashed c/r differ.
  let s = '';
  const cracked = level.cracked || [];
  for (let i = 0; i < cracked.length; i++) {
    const w = cracked[i];
    if (w && w.broken) s += i + ',' + (w.c || 0) + ',' + (w.r || 0) + ';';
  }
  return s;
}
function solidKeyOf(level, cells) {
  if (!level.solid) return '';
  let s = '';
  for (const i of cells) s += level.solid[i] === 1 ? '1' : '0';
  return s;
}
function sameRows(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
export function gridSignature(level, liveCells = null) {
  if (!level || !level.glyph) return '0';
  const painted = liveCells != null;
  const given = painted ? [...liveCells].sort((a, b) => a - b) : null;
  const mode = painted ? `p:${given.join(',')}` : 'full';
  let per = sigCache.get(level);
  if (!per) { per = new Map(); sigCache.set(level, per); }
  const hit = per.get(mode);
  if (hit && hit.glyph === level.glyph && hit.kind === level.kind && hit.cols === level.cols && hit.rows === level.rows
    && hit.brokenKey === brokenKeyOf(level) && hit.gatesOpen === level.gatesOpen
    && sameRows(hit.rowRefs, level.glyph) && hit.solidKey === solidKeyOf(level, hit.cells)) return hit.sig;
  let h = 5381;
  const mix = n => { h = (((h << 5) + h) ^ n) >>> 0; };
  mix(level.cols || 0); mix(level.rows || 0);
  mix(level.gatesOpen === undefined ? 3 : level.gatesOpen ? 1 : 7); // R7-5: see above
  const map = level.glyph;
  for (let r = 0; r < map.length; r++) {
    const row = map[r];
    if (typeof row === 'string') for (let c = 0; c < row.length; c++) mix(row.charCodeAt(c));
    else if (row) for (let c = 0; c < row.length; c++) mix(String(row[c]).charCodeAt(0) || 0);
    mix(31);
  }
  const kind = level.kind;
  if (kind) for (let i = 0; i < kind.length; i++) mix(kind[i] + 1);
  const cracked = level.cracked || [];
  for (let i = 0; i < cracked.length; i++) {
    const w = cracked[i];
    if (w && w.broken) { mix(i + 1); mix((w.c || 0) + 1); mix((w.r || 0) + 1); }
  }
  const solid = level.solid;
  let cells = given;
  if (solid) {
    cells = given ?? [...liveCellIndices(level)].sort((a, b) => a - b);
    for (const i of cells) { mix(i + 1); mix(solid[i] === 1 ? 1 : 7); }
  }
  const sig = h.toString(36);
  per.set(mode, {
    sig, glyph: level.glyph, rowRefs: [...level.glyph], kind: level.kind,
    cols: level.cols, rows: level.rows, brokenKey: brokenKeyOf(level),
    gatesOpen: level.gatesOpen, cells: cells ?? [], solidKey: solidKeyOf(level, cells ?? []),
  });
  return sig;
}
// A snapshot of the painted tile state (glyph rows, tile kinds, which cracked
// walls are broken), taken when a room plate is painted. When the grid signature
// later changes (a wall break, a shutter flip), gridDirtyCells diffs a snapshot
// against the live level to find the cells whose painting can differ, so the
// caller can patch just those tiles (plus their neighbours, whose exposed-edge
// painting reads them) into a copy of the old plate instead of repainting the
// whole room (R7-2). Returns null when patching is impossible (no snapshot, a
// resize, or a state the snapshot cannot describe); callers then repaint fully.
export function gridSnapshot(level) {
  if (!level || !level.glyph) return null;
  const broken = new Set();
  const cracked = level.cracked || [];
  for (let i = 0; i < cracked.length; i++) if (cracked[i] && cracked[i].broken) broken.add(i);
  return {
    cols: level.cols || 0, rows: level.rows || 0,
    glyph: level.glyph.map(row => typeof row === 'string' ? row : row ? [...row].join('') : ''),
    kind: level.kind ? Uint8Array.from(level.kind) : null,
    broken,
    cracked: cracked.map(w => (w && Number.isFinite(w.c) && Number.isFinite(w.r)) ? [w.c, w.r] : null),
  };
}
export function gridDirtyCells(snap, level) {
  if (!snap || !level || !level.glyph || snap.cols !== level.cols || snap.rows !== level.rows) return null;
  if (!!snap.kind !== !!level.kind) return null;
  const out = [], seen = new Set();
  const push = (c, r) => { const k = c + ',' + r; if (!seen.has(k)) { seen.add(k); out.push([c, r]); } };
  const kind = level.kind, snapKind = snap.kind;
  for (let r = 0; r < snap.rows; r++) {
    const a = snap.glyph[r] || '', row = level.glyph[r];
    const b = typeof row === 'string' ? row : row ? [...row].join('') : '';
    const n = Math.max(a.length, b.length);
    for (let c = 0; c < n; c++) {
      const i = r * snap.cols + c;
      if (a[c] !== b[c] || (snapKind && snapKind[i] !== kind[i])) push(c, r);
    }
  }
  // Broken-flag flips whose kind did not change (hand-built levels): the cell
  // comes from the snapshot's cracked list, or patching is impossible.
  const cracked = level.cracked || [];
  for (let i = 0; i < snap.cracked.length; i++) {
    if (snap.broken.has(i) === !!(cracked[i] && cracked[i].broken)) continue;
    const cell = snap.cracked[i];
    if (!cell) return null;
    push(cell[0], cell[1]);
  }
  return out;
}
function liveCellIndices(level) {
  const out = [], cols = level.cols || 0, kind = level.kind, map = level.glyph;
  const at = (c, r) => { const row = map && map[r]; return row ? row[c] : undefined; };
  for (let r = 0; r < (level.rows || 0); r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, ch = at(c, r);
    if ((kind && (kind[i] === CRUMBLE_KIND || kind[i] === GATE_KIND)) || ch === '%' || ch === 'G') out.push(i);
  }
  return out;
}
// Linear indices of live-state cells in this room that a custom block is painted on — '%'
// crumbles and G gates, whose solid flag flips without glyph/kind changing (paintBlocks
// draws those blocks into the terrain plate, so their live state is painted state; see
// gridSignature). Empty for shipped rooms with no such block.
function paintedLiveCells(level) {
  const id = level.def && level.def.id;
  const tiles = id && CUSTOM.scenery && CUSTOM.scenery[id] && CUSTOM.scenery[id].tiles;
  if (!tiles) return [];
  const cols = level.cols || 0, out = [];
  for (const [at, name] of Object.entries(tiles)) {
    const b = CUSTOM.blocks && CUSTOM.blocks[name];
    if (!b || (b.base !== '%' && b.base !== 'G')) continue;
    const [c, r] = at.split(',').map(Number);
    if (Number.isFinite(c) && Number.isFinite(r)) out.push(r * cols + c);
  }
  return out;
}
export function richGrid(level, authoredOverride = null) {
  const map = level.glyph, cols = level.cols, rows = level.rows, id = level.def?.id;
  // The editor may pass its current authored grid; gameplay uses the shipped map.
  const authoredMap = Array.isArray(authoredOverride) ? authoredOverride : (MAPS[id] || null);
  const out = (c, r) => c < 0 || r < 0 || c >= cols || r >= rows;
  const kind = (c, r) => {
    if (out(c, r)) return 'solid';
    const k = KIND[map[r][c]] || 'air';
    if ((k === 'cracked' || k === 'reinforced') && level.kind && level.kind[r * cols + c] === 0) return 'air';
    return k;
  };
  // Broken-wall count for the terrain cache key, counted in a plain loop (no per-call closure).
  let version = 0;
  if (level.cracked) for (const w of level.cracked) if (w.broken) version++;
  // A crumble cell that is currently gone (broken away, not yet returned): kind() still says
  // 'crumble' for it, so painters that draw into plates (custom blocks) ask here (R2-6).
  const crumbleDown = (c, r) => {
    if (out(c, r)) return false;
    const i = r * cols + c;
    if (!(map[r][c] === '%' || (level.kind && level.kind[i] === CRUMBLE_KIND))) return false;
    const cr = level.crumbles && level.crumbles.get(i);
    if (cr) return cr.state === 'gone';
    return level.solid ? level.solid[i] !== 1 : false;
  };
  // The same for a gate cell: gates are drawn live and painted as air in plates, but a
  // custom G-base block in a plate must vanish while its gate stands open (R2-6 sibling).
  const gateOpen = (c, r) => {
    if (out(c, r)) return false;
    const i = r * cols + c;
    if (!(map[r][c] === 'G' || (level.kind && level.kind[i] === GATE_KIND))) return false;
    if (level.gatesOpen !== undefined) return !!level.gatesOpen && !(level.solid && level.solid[i] === 1); // a fight may shut only some
    return level.solid ? level.solid[i] !== 1 : false;
  };
  return {
    cols, rows, id, tile: TILE,
    kind,
    solid: (c, r) => SOLIDS.has(kind(c, r)),
    crumbleDown,
    gateOpen,
    glyph: (c, r) => out(c, r) ? '#' : map[r][c],
    authored: (c, r) => {
      if (out(c, r)) return '#';
      const aRow = authoredMap ? authoredMap[r] : undefined;
      const ch = aRow ? aRow[c] : undefined;
      if (ch !== undefined) return ch;
      const liveRow = map ? map[r] : undefined;
      const live = liveRow ? liveRow[c] : undefined;
      return live !== undefined ? live : '#';
    },
    version,
    // Only live-state cells a custom '%'/G-base block is painted on contribute their state
    // (see gridSignature); shipped painters draw every crumble/gate as air either way.
    sig: gridSignature(level, paintedLiveCells(level)),
  };
}
