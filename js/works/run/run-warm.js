// Cast frame warming (SPRITE-1): bake a room's foes/boss before first draw, neighbours in idle time.
import { parseRoom } from './run-room.js';
import { TRIALS } from './run-trials.js';
import { SHEETS, actorsReady, sheetWarmed, warmSheet, warmSheetSlice } from '../art/actors.js';

// --- cast frame warming (SPRITE-1) -----------------------------------------------------------
// Every foe/boss frame a room can draw is baked before it is first drawn. A sheet id is the foe
// kind ('wk_hound') or boss name ('weighmaster'); a room's cast is every foe glyph in its map,
// the boss (and its sheet), and any trial wave foe. Entering a room bakes its own cast
// synchronously (so the very first draw never bakes); neighbours are warmed ahead in idle time by
// the same neighbour warm that prefetches their room plates. Frames the actor pre-bakes in onInit
// are already warm making warmSheet a no-op pass.
export function roomCastSheets(id) {
  const info = parseRoom(id);
  if (!info) return [];
  const ids = [], seen = new Set();
  const add = kind => { if (kind && SHEETS[kind] && !seen.has(kind)) { seen.add(kind); ids.push(kind); } };
  for (const e of info.ents) if (e.type === 'enemy') add(e.spawn.kind);
  if (info.def.boss) { add(info.def.boss); add('wk_' + info.def.boss); }
  const trial = TRIALS[id];
  if (trial && trial.waves) for (const wave of trial.waves) for (const [kind] of wave) add(kind);
  return ids;
}
export function warmRoomCastSync(id) {
  if (!actorsReady()) return; // art modules not initialised yet (headless simulation only)
  for (const sheetId of roomCastSheets(id)) warmSheet(sheetId);
}
const castQueue = [];
const castQueued = new Set();
let castIdleScheduled = false;
function pumpCastWarm() {
  if (castIdleScheduled || !castQueue.length || typeof requestIdleCallback !== 'function') return;
  castIdleScheduled = true;
  requestIdleCallback(deadline => {
    castIdleScheduled = false;
    while (castQueue.length) {
      const id = castQueue[0];
      if (sheetWarmed(id)) { castQueue.shift(); castQueued.delete(id); continue; }
      warmSheetSlice(id, deadline);
      if (sheetWarmed(id)) { castQueue.shift(); castQueued.delete(id); continue; }
      const noTime = deadline && !deadline.didTimeout && typeof deadline.timeRemaining === 'function' && deadline.timeRemaining() <= 0;
      if (noTime || (deadline && deadline.didTimeout)) break;
    }
    if (castQueue.length) pumpCastWarm();
  }, { timeout: 2000 });
}
let allCastScheduled = false;
export function scheduleAllCastWarm() {
  if (allCastScheduled) return;
  allCastScheduled = true;
  scheduleCastWarm(Object.keys(SHEETS).filter(id => SHEETS[id].group === 'foe' || SHEETS[id].group === 'boss'));
}
export function scheduleCastWarm(ids) {
  if (!actorsReady() || typeof requestIdleCallback !== 'function') return;
  for (const id of ids) {
    if (SHEETS[id] && !sheetWarmed(id) && !castQueued.has(id)) { castQueued.add(id); castQueue.push(id); }
  }
  pumpCastWarm();
}
