// Tile access for room art. Presentation only: reads the level, never writes it.
import { TILE } from '../../config.js';
import { MAPS } from '../room-maps.js';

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
//     (shows 'H' shutter and ':' ladder cells, which the live map turns into '#'/'.' or '='/'.')
//   version: changes when a wall breaks (the terrain cache key)
const KIND = { '#': 'solid', '=': 'oneway', '%': 'crumble', X: 'cracked', Y: 'reinforced', '^': 'spike', v: 'spike', '<': 'spike', '>': 'spike', '~': 'slag', A: 'anchor', G: 'gate' };
const SOLIDS = new Set(['solid', 'cracked', 'reinforced', 'anchor']);
export function richGrid(level) {
  const map = level.glyph, cols = level.cols, rows = level.rows, def = level.def || {};
  const authoredMap = MAPS[def.id] || null;
  const out = (c, r) => c < 0 || r < 0 || c >= cols || r >= rows;
  const kind = (c, r) => {
    if (out(c, r)) return 'solid';
    const k = KIND[map[r][c]] || 'air';
    if ((k === 'cracked' || k === 'reinforced') && level.kind && level.kind[r * cols + c] === 0) return 'air';
    return k;
  };
  return {
    cols, rows, id: def.id, tile: TILE,
    kind,
    solid: (c, r) => SOLIDS.has(kind(c, r)),
    glyph: (c, r) => out(c, r) ? '#' : map[r][c],
    authored: (c, r) => out(c, r) ? '#' : (authoredMap ? authoredMap[r][c] : map[r][c]),
    version: level.cracked ? level.cracked.reduce((n, w) => n + (w.broken ? 1 : 0), 0) : 0,
  };
}
