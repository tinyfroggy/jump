// JUMP Room editor: "Make a level", the steps from an empty room to one worth playing, checked
// against the room as it is painted now. Pure: tests import it (tests/editor/library.test.mjs).
//
// levelChecklist({ map, doors, doorways, wayBack, boss, played, saved, foeGlyphs, starter }) -> [step]
//   map        the room's rows of glyphs, as painted
//   doors      how many doors the room has
//   doorways   those doors ({ side, wall, a, b, deep, shutter }): the gates step judges the room
//              with them cut in, as the build makes it
//   wayBack    the real-physics way-back check (way-back.js): { pockets, entrances }, 'checking'
//              while it runs, or nothing when it has not run
//   boss       the game boss fighting here (rooms[id].boss), or nothing
//   played     whether it was played since its last change
//   saved      whether everything is saved
//   foeGlyphs  the glyphs of your own enemies ('1'…'9')
//   rewardFoes glyphs of your own foes that drop a heart piece where they fall (a mini-boss
//              whose reward is set in the Bosses/Enemies editor; foeReward in custom.js)
//   signTexts  the room's sign texts in reading order; a sign counts as a reward only when it
//              has words, because the game leaves out a sign with none (V6-beginner-4). Null
//              (the old callers) counts any painted sign.
//   starter    true when the room is still exactly as a new room starts (rock border and
//              floor, air inside — rooms.js isStarterMap). A new room also gets a door to
//              its nearest neighbour when placed, so on a starter room the door and floor
//              steps that are already done are marked `auto`: shown as "already fine"
//              (done for you), never silently pre-ticked as if the user did them (BEG-8).
// step: { id, label, hint, done, optional, auto?, fix }   fix: { brush } | { panel } | { play } | { save }
import { GAME_ENEMIES, bossRoomAdvice } from '../shared/game-things.js';
import { advertisedBrushKey } from '../shared/shortcut-table.js'; // honest paint keys (V4-BEG-3)
import { carvedLines, CARVE_DEPTH } from '../../js/works/world/door-carve.js'; // judge the room the build makes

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

// Whether a Boss gate painted at c,r lies across a floor or ceiling doorway, so it closes
// sideways and needs its rock left and right. Every other gate closes up and down.
export function gateAcross(c, r, doorways = []) {
  return doorways.some(d => (d.side === 'T' || d.side === 'B') && c >= d.a && c <= d.b && Math.abs(r - d.wall) <= CARVE_DEPTH);
}

// The way-back step: a pocket is a warning on the room, not a quiet to-do; it never refuses a
// save or a share here.
function wayBackStep(wayBack) {
  const base = { id: 'way-back', optional: true, warn: false, done: false, fix: { brush: '=' } };
  if (wayBack === 'checking') return { ...base, label: 'Checking the way back to a door…', hint: 'Trying every jump and sword dash from each way into the room.' };
  if (wayBack?.pockets.length) return { ...base, warn: true, label: 'Warning: a trap with no way back out', hint: `From somewhere in this room, jumps and sword dashes do not get you back to a door${wayBack.goal ? ' or the Goal' : ''}. Add steps or platforms there, then play-test it (P). A trap with no way out is refused by the game’s checks when the room is sent in.` };
  if (wayBack && !wayBack.entrances) return { ...base, label: 'Check the way back to a door', hint: 'This is checked once the room has a way in: add a door first (in a separate map’s first room, painting the Goal also counts).' };
  return { ...base, done: !!wayBack?.entrances, label: 'Check the way back to a door', hint: wayBack?.entrances ? 'Checked: from every spot you can reach, jumps and sword dashes get you back out.' : 'From the lowest ground you reach, you should be able to get back to a door with jumps and sword dashes. If a pit has no way back up, add steps or platforms there, and play-test it (P) before sharing.' };
}

export function levelChecklist({ map = [], doors = 0, doorways = [], wayBack = null, boss = null, played = false, saved = false, foeGlyphs = [], rewardFoes = [], signTexts = null, starter = false } = {}) {
  const foes = new Set([...Object.keys(GAME_ENEMIES), ...foeGlyphs]);
  const enemies = count(map, ch => foes.has(ch));
  const advice = bossRoomAdvice(boss, map);
  // Paint-key words come from the shortcut table with YOUR foes in context (V4-BEG-3): a digit
  // an own foe owns is never advertised for terrain.
  const keyOr = (ch, word) => { const k = advertisedBrushKey(ch, { ownFoes: foeGlyphs }); return k && /^[A-Za-z0-9]$/.test(k) ? `${word} (${k})` : word; }; // V4-BEG-3: glyph-char keys (#, =) read as punctuation, not keys
  const groundWords = `${keyOr('#', 'rock')} or ${keyOr('=', 'planks')}`;
  const doorDone = doors > 0, floorDone = standable(map) >= 8;
  // Every reward the game actually gives (V6-beginner-5): the heart/gun/module/Hook tiles, a
  // sign with words in it (an empty sign is left out by the game, V6-beginner-4), and a placed
  // mini-boss foe whose heart-piece reward is set in the Bosses editor. A shipped boss set for
  // the room gives no reward of its own — its room's heart/gun tile is the reward, counted above.
  const signHasWords = t => {
    const v = typeof t === 'string' ? t : t && (t.text || t.keys);
    return typeof v === 'string' && !!v.trim();
  };
  const rewardDone = count(map, ch => 'ogmk'.includes(ch)) > 0
    || (signTexts ? signTexts.some(signHasWords) : count(map, ch => ch === 'S') > 0)
    || count(map, ch => rewardFoes.includes(ch)) > 0;
  const painted = count(map, ch => ch === 'G') > 0;
  // Ticked only when the gate seals as painted (what sharing judges) and with the doors cut in
  // (what the game's checks judge), so the tick never stands beside either warning.
  const sealedAsPainted = bossGatesSealed(map), sealed = sealedAsPainted && bossGatesSealed(carvedLines(map, doorways));
  const steps = [
    { id: 'door', label: 'Link it with a door', hint: doorDone && starter ? 'Already fine: when a new room is placed next to another room, a door to it is made for you. Change it any time under Doors.' : !doorDone ? 'No doors yet: this room is unreachable — nobody can get into it. Under Doors: add a door to a room next to this one, or click a wall it shares with a neighbour.' : 'Under Doors: add a door to a room next to this one, or click a wall it shares with a neighbour.', done: doorDone, ...(doorDone && starter ? { auto: true } : {}), fix: { panel: 'doors' } },
    { id: 'floor', label: 'Give it ground to stand on', hint: floorDone && starter ? `Already fine: a new room starts with rock walls and a floor. Paint more ground (${groundWords}) wherever you like.` : `Paint ${groundWords} for the hero to walk and jump on.`, done: floorDone, ...(floorDone && starter ? { auto: true } : {}), fix: { brush: '#' } },
    wayBackStep(wayBack),
    { id: 'enemy', label: 'Add something to fight', hint: 'Paint an enemy: the game\'s, or one of yours.', done: enemies > 0, fix: { brush: 'c' } },
    { id: 'danger', label: 'Add a danger', hint: 'Spikes (6) or molten slag (7) make the jumps count.', done: count(map, ch => '^v<>~'.includes(ch)) > 0, optional: true, fix: { brush: '^' } },
    { id: 'rest', label: 'Add a rest lamp', hint: 'A checkpoint that heals. Good before a hard part.', done: count(map, ch => ch === 'r') > 0, optional: true, fix: { brush: 'r' } },
    { id: 'reward', label: 'Leave a reward', hint: 'A heart piece (3 make a heart), a gun, a module, the Hook, a sign with words, or a mini-boss whose heart piece drops where it falls.', done: rewardDone, optional: true, fix: { brush: 'o' } },
    ...(boss ? [
      { id: 'boss-anchor', label: 'Place the Boss anchor', hint: (advice.find(a => a.brush === 'K') || {}).text || 'The boss hangs at the Boss anchor (K).', done: count(map, ch => ch === 'K') === 1, fix: { brush: 'K' } },
    ] : []),
    // The gate step shows whenever a gate is painted, boss or not: painting the gate
    // first and the sealing rock next is a normal way to build, and the warning stays
    // visible on the room until it seals (saving is never refused for it — this is a
    // warning here, a sharing gate in share validation and the door audit).
    ...(boss || painted ? [
      { id: 'boss-gates', label: 'Close the arena with Boss gates', hint: painted && !sealed
        ? (sealedAsPainted
          ? 'This gate does not seal once the door is cut: a door clears the rock just inside it. Make the gate as tall as the doorway (as wide, for a floor doorway).'
          : 'This gate does not seal yet — paint rock directly past both ends of it (above and below, or at both ends for a floor doorway) so nobody can jump over it or stand on it.')
        : 'Boss gates (G) across the doorways close while the fight runs. Paint rock directly above and below each gate (or at both ends, for a gate across a floor doorway) so nobody can jump over it.', done: sealed, ...(boss ? {} : { optional: true }), fix: { brush: 'G' } },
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
