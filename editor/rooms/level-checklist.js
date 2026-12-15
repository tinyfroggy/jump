// JUMP Room editor: "Make a level", the steps from an empty room to one worth playing, checked
// against the room as it is painted now. Pure: tests import it (tests/editor/library.test.mjs).
//
// levelChecklist({ map, doors, boss, played, saved, foeGlyphs }) -> [step]
//   map        the room's rows of glyphs
//   doors      how many doors the room has
//   boss       the game boss fighting here (rooms[id].boss), or nothing
//   played     whether it was played since its last change
//   saved      whether everything is saved
//   foeGlyphs  the glyphs of your own enemies ('1'…'9')
// step: { id, label, hint, done, optional, fix }   fix: { brush } | { panel } | { play } | { save }
import { GAME_ENEMIES, bossRoomAdvice } from '../shared/game-things.js';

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

export function levelChecklist({ map = [], doors = 0, boss = null, played = false, saved = false, foeGlyphs = [] } = {}) {
  const foes = new Set([...Object.keys(GAME_ENEMIES), ...foeGlyphs]);
  const enemies = count(map, ch => foes.has(ch));
  const advice = bossRoomAdvice(boss, map);
  const steps = [
    { id: 'door', label: 'Link it with a door', hint: 'Under Doors: add a door to a room next to this one, or click a wall it shares with a neighbour.', done: doors > 0, fix: { panel: 'doors' } },
    { id: 'floor', label: 'Give it ground to stand on', hint: 'Paint rock (1) or planks (2) for the hero to walk and jump on.', done: standable(map) >= 8, fix: { brush: '#' } },
    { id: 'enemy', label: 'Add something to fight', hint: 'Paint an enemy: the game\'s, or one of yours.', done: enemies > 0, fix: { brush: 'c' } },
    { id: 'danger', label: 'Add a danger', hint: 'Spikes (6) or molten slag (7) make the jumps count.', done: count(map, ch => '^v<>~'.includes(ch)) > 0, optional: true, fix: { brush: '^' } },
    { id: 'rest', label: 'Add a rest lamp', hint: 'A checkpoint that heals. Good before a hard part.', done: count(map, ch => ch === 'r') > 0, optional: true, fix: { brush: 'r' } },
    { id: 'reward', label: 'Leave a reward', hint: 'A heart piece (3 make a heart), a gun, a module, the Hook or a sign at the end.', done: count(map, ch => 'ogmkS'.includes(ch)) > 0, optional: true, fix: { brush: 'o' } },
    ...(boss ? [
      { id: 'boss-anchor', label: 'Place the Boss anchor', hint: (advice.find(a => a.brush === 'K') || {}).text || 'The boss hangs at the Boss anchor (K).', done: count(map, ch => ch === 'K') === 1, fix: { brush: 'K' } },
      { id: 'boss-gates', label: 'Close the arena with Boss gates', hint: 'Boss gates (G) across the doorways close while the fight runs.', done: count(map, ch => ch === 'G') > 0, fix: { brush: 'G' } },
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
