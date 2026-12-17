// Cast frame warming (SPRITE-1): bake a room's foes/boss before first draw, neighbours in idle time.
import { parseRoom } from './run-room.js';
import { TRIALS } from './run-trials.js';
import { SHEETS, actorsReady, initActors, onActorsReady, sheetWarmed, warmSheet, warmSheetSlice } from '../art/actors.js';
import '../art/actors/index.js';

// --- cast frame warming (SPRITE-1) -----------------------------------------------------------
// Every foe/boss frame a room can draw is baked before it is first drawn. A sheet id is the foe
// kind ('wk_hound') or boss name ('weighmaster'); a room's cast is every foe glyph in its map,
// the boss (and its sheet), and any trial wave foe. Entering a room bakes its own cast
// synchronously once the actors are ready; a room entered before that (cold boot, headless
// simulation) is remembered and warmed the moment initActors runs, before the first frame draws
// it (R-ANIM-17). Neighbours are warmed ahead in idle time by the same neighbour warm that
// prefetches their room plates. Frames the actor pre-bakes in onInit are already warm making
// warmSheet a no-op pass.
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
// Rooms entered before the actors were ready (cold boot: worksEnterRoom runs before the boot
// pre-warm or the first Works look; headless simulation: never ready). They are remembered and
// warmed synchronously the moment initActors runs, before the first frame draws them (R-ANIM-17),
// instead of returning early and leaving the first frame to bake the cast lazily.
const pendingRoomCasts = new Set();
let pendingRoomHook = false;
function warmRooms(ids) {
  for (const roomId of ids) for (const sheetId of roomCastSheets(roomId)) warmSheet(sheetId);
}
export function warmRoomCastSync(id) {
  if (!actorsReady()) {
    pendingRoomCasts.add(id);
    if (!pendingRoomHook) {
      pendingRoomHook = true;
      onActorsReady(() => {
        pendingRoomHook = false;
        const ids = [...pendingRoomCasts];
        pendingRoomCasts.clear();
        warmRooms(ids);
      });
    }
    return;
  }
  warmRooms([id]);
}
// The idle cast queue is ordered by priority: next-door casts first, then the heavy boss sheets
// (the ones a cold boss-room entry would otherwise bake synchronously), then the rest. A single
// idle pass is sliced by a real millisecond budget so a big sheet advances a frame or two per
// pass instead of stalling one callback for hundreds of milliseconds (R-PLAY-2).
const castQueue = [];
const castQueued = new Set();
const castRank = new Map();
const SLICE_MS = 8;
const HEAVY_BOSS = ['scrivener', 'abbess', 'weighmaster', 'matron', 'clerk', 'registrar'];
function castPriority(id, tier) {
  const sh = SHEETS[id];
  if (sh && sh.group === 'hero') return tier * 100 - 20; // ahead of the heavy bosses on boot (R-ANIM-7)
  if (sh && sh.group === 'boss') {
    const k = HEAVY_BOSS.indexOf(id);
    return tier * 100 + (k >= 0 ? k : 50);
  }
  return tier * 100 + 60;
}
// Hero sheets (R-ANIM-10): they are drawn from the first live step (run/jump/fall/slash), so a
// busy page must not leave them to requestIdleCallback, which can wait seconds for idle time.
// The title screen warms them over short timer slices (a few ms each, between title frames), and
// the player's New Game/Continue action (and direct boot URLs) finish them synchronously before
// the first Works frame, so the first input never lazily bakes hero art. The boot idle cast queue
// still keeps its hero ordering (R-ANIM-7) for callers that never show the title (tests/tools).
function heroSheetIds() {
  return Object.keys(SHEETS).filter(id => SHEETS[id] && SHEETS[id].group === 'hero');
}
export function heroSheetsWarmed() {
  const ids = heroSheetIds();
  return ids.length > 0 && ids.every(id => sheetWarmed(id));
}
export function warmHeroSheetsSync() {
  // Every Works entry path calls this before play (js/main.js): initialise the actors here,
  // synchronously and before the first Works frame, so a room entered before the first look has
  // its pending cast warmed now rather than lazily baked while that frame draws it (R-ANIM-17).
  initActors();
  const wasWarm = heroSheetsWarmed();
  for (const id of heroSheetIds()) warmSheet(id);
  return !wasWarm;
}
const TITLE_HERO_SLICE_MS = 8; // same small budget as the cast warm slice
let titleHeroRunning = false;
export function warmHeroOnTitle() {
  initActors(); // title is still before the first Works frame: pending room casts warm now
  if (heroSheetsWarmed()) { if (!titleHeroRunning) scheduleAllCastWarm(); return; }
  if (titleHeroRunning) return;
  if (typeof setTimeout !== 'function') { warmHeroSheetsSync(); return; }
  titleHeroRunning = true;
  const slice = () => {
    if (heroSheetsWarmed()) { titleHeroRunning = false; scheduleAllCastWarm(); return; }
    for (const id of heroSheetIds()) {
      if (sheetWarmed(id)) continue;
      const done = warmSheetSlice(id, { didTimeout: true, timeRemaining: () => 0 }, TITLE_HERO_SLICE_MS);
      if (!done) {
        if (typeof setTimeout === 'function') setTimeout(slice, 0);
        else { titleHeroRunning = false; warmHeroSheetsSync(); scheduleAllCastWarm(); }
        return;
      }
    }
    titleHeroRunning = false;
    // The hero sheets are ready; while the title stays up, warm the foe/boss cast in idle slices
    // too, so New Game/Continue does not bake a saved room's cast inside its first frame.
    scheduleAllCastWarm();
  };
  setTimeout(slice, 0);
}
let castIdleScheduled = false;
let castTimerNext = false;
function pumpCastWarm() {
  if (castIdleScheduled || !castQueue.length || !actorsReady()) return;
  const useTimer = castTimerNext && typeof setTimeout === 'function';
  if (!useTimer && typeof requestIdleCallback !== 'function') return;
  castIdleScheduled = true;
  const run = deadline => {
    castIdleScheduled = false;
    const start = performance.now();
    const forced = !!(deadline && deadline.didTimeout);
    while (castQueue.length) {
      const id = castQueue[0];
      if (sheetWarmed(id)) { castQueue.shift(); castQueued.delete(id); castRank.delete(id); continue; }
      const left = performance.now() - start;
      if (left >= SLICE_MS) break;
      const done = warmSheetSlice(id, deadline, SLICE_MS - left);
      if (done) { castQueue.shift(); castQueued.delete(id); castRank.delete(id); }
      else if (performance.now() - start >= SLICE_MS) break;
    }
    // After a timed-out idle callback the page is busy; keep warming on short timers (each a
    // forced slice with its own real-time budget, R-PLAY-6) instead of waiting 2 s per pass.
    castTimerNext = forced && castQueue.length > 0;
    if (castQueue.length) pumpCastWarm();
  };
  if (useTimer) setTimeout(() => run({ didTimeout: true, timeRemaining: () => 0 }), 16);
  else requestIdleCallback(run, { timeout: 2000 });
}
let allCastScheduled = false, allCastWanted = false, allCastWaitHooked = false;
export function scheduleAllCastWarm() {
  allCastWanted = true;
  if (allCastScheduled) return;
  if (!actorsReady()) {
    // Do not latch before the actor modules are ready: the first real boot enterRoom runs before
    // initActors, and latching here used to lose the all-cast queue forever (R-PLAY-2).
    if (!allCastWaitHooked) {
      allCastWaitHooked = true;
      onActorsReady(() => { if (allCastWanted) scheduleAllCastWarm(); });
    }
    return;
  }
  if (typeof requestIdleCallback !== 'function') return; // no idle-time warmer here; try again later
  allCastScheduled = true;
  const ids = Object.keys(SHEETS);
  // Hero sheets (run, jump, slash, ghosts) are drawn from the first step of play: queue them
  // ahead of the heavy bosses so the first live run/jump/slash never bakes (R-ANIM-7). Small
  // prop/npc/trap sheets are left to bake on first use: the boot idle work stays on the hero
  // and foe/boss cast so the first Works frames are not slowed by extra slices.
  scheduleCastWarm(ids.filter(id => SHEETS[id].group === 'hero'), 1);
  // A `measure` sheet only feeds the hurtbox fit (the Vesper Regent's): the game never draws it.
  scheduleCastWarm(ids.filter(id => (SHEETS[id].group === 'foe' || SHEETS[id].group === 'boss') && !SHEETS[id].measure), 1);
}
// tier 0: the next-door cast (scheduled by the neighbour warm); tier 1: the rest of the cast on
// boot. Lower priority numbers warm first.
export function scheduleCastWarm(ids, tier = 1) {
  if (typeof requestIdleCallback !== 'function') return;
  let changed = false;
  for (const id of ids) {
    if (!SHEETS[id] || sheetWarmed(id)) continue;
    const rank = castPriority(id, tier);
    if (!castQueued.has(id)) { castQueued.add(id); castQueue.push(id); castRank.set(id, rank); changed = true; }
    else if (rank < (castRank.get(id) ?? Infinity)) { castRank.set(id, rank); changed = true; }
  }
  if (changed) castQueue.sort((a, b) => (castRank.get(a) ?? 999) - (castRank.get(b) ?? 999));
  if (actorsReady()) pumpCastWarm();
}
