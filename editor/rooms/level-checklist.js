// JUMP Room editor: "Make a level", the steps from an empty room to one worth playing, checked
// against the room as it is painted now. Pure: tests import it (tests/editor/library.test.mjs).
//
// levelChecklist({ map, doors, boss, played, saved, foeGlyphs, starter }) -> [step]
//   map        the room's rows of glyphs
//   doors      how many doors the room has
//   boss       the game boss fighting here (rooms[id].boss), or nothing
//   played     whether it was played since its last change
//   saved      whether everything is saved
//   foeGlyphs  the glyphs of your own enemies ('1'…'9')
//   starter    true when the room is still exactly as a new room starts (rock border and
//              floor, air inside — rooms.js isStarterMap). A new room also gets a door to
//              its nearest neighbour when placed, so on a starter room the door and floor
//              steps that are already done are marked `auto`: shown as "already fine"
//              (done for you), never silently pre-ticked as if the user did them (BEG-8).
// step: { id, label, hint, done, optional, auto?, fix }   fix: { brush } | { panel } | { play } | { save }
import { GAME_ENEMIES, bossRoomAdvice } from '../shared/game-things.js';
import { advertisedBrushKey } from '../shared/shortcut-table.js'; // honest paint keys (V4-BEG-3)

const SOLID = new Set(['#', '=', '%', 'X', 'Y']);
const count = (map, test) => (map || []).reduce((n, row) => n + [...String(row)].filter(test).length, 0);

// Tiles a hero can stand on: solid or a plank, with air (or a walk-through glyph) above it.
export function standable(map) {
  let n = 0;
  const rows = map || [];
  for (let r = 1; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
    if (SOLID.has(rows[r][c]) && !SOLID.has(rows[r - 1][c]) && !'^v<>~'.includes(rows[r - 1][c])) n++;
  }
  return n;
}

// Every boss gate (G) flush wall to wall, as tools/works/door-audit.mjs judges it: each
// maximal run of G tiles (vertical or horizontal) has solid rock (or the room's edge)
// directly past both ends, so a shut gate cannot be jumped over or stood on. A beginner
// who paints a single G tile gets this warning in plain words instead of a fence that
// quietly fails to close the arena (V2-BEG-12).
const GATE_SOLID = new Set(['#', '%', 'X', 'Y', 'A', 'H']);
export function bossGatesSealed(map) {
  const rows = (map || []).map(r => String(r));
  const H = rows.length, W = H ? rows[0].length : 0;
  const at = (c, r) => (c < 0 || r < 0 || c >= W || r >= H ? '#' : rows[r][c]);
  let gates = 0;
  for (let c = 0; c < W; c++) for (let r = 0; r < H; r++) {
    if (rows[r][c] !== 'G' || (r > 0 && rows[r - 1][c] === 'G')) continue;
    let r1 = r; while (r1 + 1 < H && rows[r1 + 1][c] === 'G') r1++;
    // A lone tile inside a longer horizontal run is that run, not a vertical gate.
    if (r1 === r && (at(c - 1, r) === 'G' || at(c + 1, r) === 'G')) continue;
    gates++;
    // A single tile is a gate in whichever direction rock closes it on both ends.
    const lone = r1 === r && GATE_SOLID.has(at(c - 1, r)) && GATE_SOLID.has(at(c + 1, r));
    if (!lone && (!GATE_SOLID.has(at(c, r - 1)) || !GATE_SOLID.has(at(c, r1 + 1)))) return false;
  }
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (rows[r][c] !== 'G' || (c > 0 && rows[r][c - 1] === 'G')) continue;
    let c1 = c; while (c1 + 1 < W && rows[r][c1 + 1] === 'G') c1++;
    if (c1 === c) continue; // part of a vertical run, or a single tile: judged above
    gates++;
    if (!GATE_SOLID.has(at(c - 1, r)) || !GATE_SOLID.has(at(c1 + 1, r))) return false;
  }
  return gates > 0;
}

// A pocket with no way back out, judged on the painted grid: standable cells
// (ground with air above) you can reach by entering at a door opening, from which
// no door opening can be reached again — climbing at most 4 tiles and crossing at
// most 6 between footholds (the comfortable double jump), dropping any distance,
// and jumping out through an opening at most 5 tiles above your foothold. Door
// openings are passed in by the editor (it knows them from the door table; the
// painted border alone hides top/bottom doors, which the build carves later); when
// omitted, air gaps in the border stand in. This is a plain-words warning in the
// editor, not the gate: tools/works/reach.mjs (real physics, every entrance × gear
// × tier) stays the authority in `npm run check`. A hook-only climb reads as a
// pocket here, so the hint says to play-test it.
const POCKET_SOLID = new Set(['#', '=', '%', 'X', 'Y', 'A', 'H']);
export function hasPocket(map, openingsIn = null) {
  const rows = (map || []).map(r => String(r));
  const H = rows.length, W = H ? rows[0].length : 0;
  if (!H || !W) return false;
  const at = (c, r) => (c < 0 || r < 0 || c >= W || r >= H ? '#' : rows[r][c]);
  const standableCell = (c, r) => r >= 1 && POCKET_SOLID.has(at(c, r)) && !POCKET_SOLID.has(at(c, r - 1)) && !'^v<>~'.includes(at(c, r - 1));
  let openings = openingsIn;
  if (!openings) {
    openings = [];
    for (let c = 0; c < W; c++) for (const r of [0, H - 1]) if (rows[r][c] === '.') openings.push([c, r]);
    for (let r = 0; r < H; r++) for (const c of [0, W - 1]) if (rows[r][c] === '.') openings.push([c, r]);
  }
  if (!openings.length) return false;
  const cells = [], byRow = new Map();
  for (let r = 1; r < H; r++) for (let c = 0; c < W; c++) if (standableCell(c, r)) {
    const cell = { c, r, id: cells.length };
    cells.push(cell);
    if (!byRow.has(r)) byRow.set(r, []);
    byRow.get(r).push(cell);
  }
  if (!cells.length) return false;
  const key = (c, r) => r * W + c;
  const cellAt = new Map(cells.map(x => [key(x.c, x.r), x]));
  // Where entering at an opening lands: the first foothold below it, or the first
  // foothold inside it from the nearer wall.
  const seeds = new Set();
  const seedAt = (c, r) => { const x = cellAt.get(key(c, r)); if (x) seeds.add(x.id); };
  for (const [oc, orr] of openings) {
    for (let c = oc - 1; c <= oc + 1; c++) for (let r = Math.max(1, orr); r < H; r++) if (standableCell(c, r)) { seedAt(c, r); break; }
    for (let r = orr - 1; r <= orr + 1; r++) {
      for (let c = 0; c < W; c++) if (standableCell(c, r)) { seedAt(c, r); break; }
      for (let c = W - 1; c >= 0; c--) if (standableCell(c, r)) { seedAt(c, r); break; }
    }
    for (const x of cells) if (Math.abs(x.c - oc) <= 2 && Math.abs(x.r - orr) <= 2) seeds.add(x.id);
  }
  if (!seeds.size) return false;
  // Footholds that can jump back out through an opening.
  const exits = new Set(cells.filter(x => openings.some(([oc, orr]) => Math.abs(oc - x.c) <= 6 && orr >= x.r - 5 && orr <= x.r)).map(x => x.id));
  const canStep = (a, b) => {
    const dc = b.c - a.c, dr = b.r - a.r;
    if (Math.abs(dc) > 6 || dr < -4) return false;
    // No wall through the body row between here and there.
    const step = Math.sign(dc);
    for (let c = a.c + step; c !== b.c + step; c += step) if (POCKET_SOLID.has(at(c, a.r - 1)) && !cellAt.has(key(c, a.r))) return false;
    return true;
  };
  const edges = new Map(), reverse = new Map();
  for (const a of cells) {
    const outs = [];
    for (let r = Math.max(1, a.r - 4); r < H; r++) for (const b of byRow.get(r) || []) {
      if (b === a || Math.abs(b.c - a.c) > 6 || !canStep(a, b)) continue;
      outs.push(b.id);
      if (!reverse.has(b.id)) reverse.set(b.id, []);
      reverse.get(b.id).push(a.id);
    }
    edges.set(a.id, outs);
  }
  const spread = (from, graph) => {
    const seen = new Set(from), queue = [...from];
    for (let i = 0; i < queue.length; i++) for (const n of graph.get(queue[i]) || []) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    return seen;
  };
  const forward = spread(seeds, edges), canReturn = spread(exits, reverse);
  for (const id of forward) if (!canReturn.has(id)) return true;
  return false;
}

export function levelChecklist({ map = [], doors = 0, boss = null, played = false, saved = false, foeGlyphs = [], starter = false, openings = null } = {}) {
  const foes = new Set([...Object.keys(GAME_ENEMIES), ...foeGlyphs]);
  const enemies = count(map, ch => foes.has(ch));
  const advice = bossRoomAdvice(boss, map);
  // Paint-key words come from the shortcut table with YOUR foes in context (V4-BEG-3): a digit
  // an own foe owns is never advertised for terrain.
  const keyOr = (ch, word) => { const k = advertisedBrushKey(ch, { ownFoes: foeGlyphs }); return k && /^[A-Za-z0-9]$/.test(k) ? `${word} (${k})` : word; }; // V4-BEG-3: glyph-char keys (#, =) read as punctuation, not keys
  const groundWords = `${keyOr('#', 'rock')} or ${keyOr('=', 'planks')}`;
  const doorDone = doors > 0, floorDone = standable(map) >= 8;
  const pocket = hasPocket(map, openings);
  const steps = [
    { id: 'door', label: 'Link it with a door', hint: doorDone && starter ? 'Already fine: when a new room is placed next to another room, a door to it is made for you. Change it any time under Doors.' : !doorDone ? 'No doors yet: this room is unreachable — nobody can get into it. Under Doors: add a door to a room next to this one, or click a wall it shares with a neighbour.' : 'Under Doors: add a door to a room next to this one, or click a wall it shares with a neighbour.', done: doorDone, ...(doorDone && starter ? { auto: true } : {}), fix: { panel: 'doors' } },
    { id: 'floor', label: 'Give it ground to stand on', hint: floorDone && starter ? `Already fine: a new room starts with rock walls and a floor. Paint more ground (${groundWords}) wherever you like.` : `Paint ${groundWords} for the hero to walk and jump on.`, done: floorDone, ...(floorDone && starter ? { auto: true } : {}), fix: { brush: '#' } },
    // A detected pit is a warning on the room, not a quiet to-do; it never refuses a save
    // or a share (a hook-only climb reads as a pit here too).
    { id: 'way-back', label: pocket ? 'Warning: a pit may have no way back to a door' : 'Check the way back to a door', hint: pocket ? 'From somewhere in this room jumps alone do not get you back to a door. Add steps or platforms there, or play-test it (P) to make sure: a room with no way out cannot be added to the game.' : 'From the lowest ground you reached, you should be able to climb back to a door with jumps alone. If a pit has no way back up, add steps or platforms there — and play-test it (P) before sharing.', done: !pocket, optional: true, warn: pocket, fix: { brush: '=' } },
    { id: 'enemy', label: 'Add something to fight', hint: 'Paint an enemy: the game\'s, or one of yours.', done: enemies > 0, fix: { brush: 'c' } },
    { id: 'danger', label: 'Add a danger', hint: 'Spikes (6) or molten slag (7) make the jumps count.', done: count(map, ch => '^v<>~'.includes(ch)) > 0, optional: true, fix: { brush: '^' } },
    { id: 'rest', label: 'Add a rest lamp', hint: 'A checkpoint that heals. Good before a hard part.', done: count(map, ch => ch === 'r') > 0, optional: true, fix: { brush: 'r' } },
    { id: 'reward', label: 'Leave a reward', hint: 'A heart piece (3 make a heart), a gun, a module, the Hook or a sign at the end.', done: count(map, ch => 'ogmkS'.includes(ch)) > 0, optional: true, fix: { brush: 'o' } },
    ...(boss ? [
      { id: 'boss-anchor', label: 'Place the Boss anchor', hint: (advice.find(a => a.brush === 'K') || {}).text || 'The boss hangs at the Boss anchor (K).', done: count(map, ch => ch === 'K') === 1, fix: { brush: 'K' } },
    ] : []),
    // The gate step shows whenever a gate is painted, boss or not: painting the gate
    // first and the sealing rock next is a normal way to build, and the warning stays
    // visible on the room until it seals (saving is never refused for it — this is a
    // warning here, a sharing gate in share validation and the door audit).
    ...(boss || count(map, ch => ch === 'G') > 0 ? [
      { id: 'boss-gates', label: 'Close the arena with Boss gates', hint: count(map, ch => ch === 'G') > 0 && !bossGatesSealed(map)
        ? 'This gate does not seal yet — paint rock directly past both ends of it (above and below, or at both ends for a floor doorway) so nobody can jump over it or stand on it.'
        : 'Boss gates (G) across the doorways close while the fight runs. Paint rock directly above and below each gate (or at both ends, for a gate across a floor doorway) so nobody can jump over it.', done: bossGatesSealed(map), ...(boss ? {} : { optional: true }), fix: { brush: 'G' } },
    ] : []),
    { id: 'save', label: 'Save it into the game', hint: 'Ctrl+S, or leave auto-save on.', done: !!saved, fix: { save: true } },
    { id: 'play', label: 'Play it', hint: 'Play here (P) and try every jump.', done: !!played, fix: { play: true } },
  ];
  return steps;
}
// How far along: the steps that are not optional.
export function checklistProgress(steps) {
  const must = steps.filter(s => !s.optional);
  return { done: must.filter(s => s.done).length, total: must.length, next: steps.find(s => !s.done && !s.optional) || steps.find(s => !s.done) || null };
}
