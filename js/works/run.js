// JUMP — The Unending Works: the metroidvania mode.
//
// The rooms of js/works/rooms.js (ROOM_ORDER) joined by edge doors, a lift and an arch hatch. Each room is its own
// WorksLevel; walking through an opening loads the neighbour and keeps momentum. Everything here
// runs only while world.mode is this mode (js/game.js calls hold / beforeMove / afterMove / busy /
// afterStep / retry / leave / flagDev); the Tutorial, the Sandbox and The First Trial never see it.
//
// Rules (from the design contract):
//   - start with the sword only and 3 HP; guns are found in the world and kept forever
//   - the Hook is an independent ability (js/works/abilities/hook.js), never a weapon slot
//   - combat death: back to the last activated rest (fallback: the wake cradle in A1), HP and
//     resources restored, the room's encounter reset, all permanent progress kept
//   - environmental hazards cost 1 heart: spikes and metronome bands hurt where you stand
//     (knockback + i-frames, no return; another heart if you are still on them when i-frames
//     expire); slag and pit falls also return you to the last stable foothold, the room is not
//     reset; during a boss attempt the foothold is always inside the arena
//   - progress is saved atomically at every meaningful change; pickups are keyed by id so a retry
//     or reload can never duplicate a reward; there is no currency and no corpse run
//   - modules (capacity 3) are changed only at a rest
import { TILE } from '../config.js';
import { center, norm, rand, pick } from '../core/math.js';
import { play } from '../core/audio.js';
import { Effects } from '../world/effects.js';
import { createProps } from '../world/props.js';
import { resetPlayer, refillAirCharges, endAbility } from '../entities/player.js';
import { playerHurtBoxes, attackBoxes, boxesOverlap } from '../entities/hitboxes.js';
import { createEnemy, enemyKindDef, foePoised } from '../entities/enemy.js';
import { WEAPONS, createArsenal, giveWeapon, resetArsenal } from '../weapons/arsenal.js';
import { createSword, resetSword, terrainPogo, inSlashArc } from '../abilities/sword.js';
import { SWORD } from '../tuning.js';
import { snapCamera } from '../render/camera.js';
import { addHitstop } from '../world/hitstop.js';
import { RoomLevel, T } from '../chapter/room-level.js';
import { bakeRoom } from '../chapter/render.js';
import { ROOMS, DOOR_TABLE, WORLDS, worldIdOf, START_ROOM, bossFlag } from './rooms.js';
import { roomBox } from './world/layout.js';
import { FOE_OF, AIR_FOES, AIR_CENTRED, foeHurts } from './foes/roles.js';
import { MODULES, MODULE_IDS, MODULE_TUNING, CAPACITY, canEquip, loadoutCost } from './abilities/modules.js';
import { NPCS, BANNERS, SCENES, LORE } from './lore.js';
import { createHookAbility, resetHook, updateHookInput, updateHookWorld, hookPulling } from './abilities/hook.js';
import { loadSave, loadSaveState, writeSave, clearSave, preserveUnsupportedSave, saveToken, restSpotKey } from './save.js';
import { track, flushAnalytics } from './playdata/analytics.js';
import { BOSSES } from './bosses/registry.js';
import './bosses/counterweight.js'; import './bosses/registrar.js'; // register B6 / C8 / C9
import './bosses/weighmaster.js'; // registers A13
import './bosses/matron.js'; // registers B13
import './bosses/abbess.js'; // registers C13
import './bosses/scrivener.js'; // registers B15
import { makeTraps, updateTraps, trapHazardHit, trapUnsafe, settleTraps } from './world/traps.js';
import { addPart, burst } from './bosses/counterweight.js';
import { crossedSortingJam } from './art/astra/sorting.js';
import { makeCanvas } from '../core/art.js';
import { SCENES as LOOK_SCENES, sceneTerrain, drawSceneBack, registerPlateWarmer, scheduleNeighbourWarm } from './view/look.js';
import { SHEETS, actorsReady, sheetWarmed, warmSheet, warmSheetSlice } from './art/actors.js';

export const HEALTH = {
  max: 3,
  iframes: 1.0, knockX: 150, knockY: 170, hitstop: 0.06,
  hazardFreeze: 0.3, hazardIframes: 1.0, // slag / pit return to the foothold (1 heart lost)
  deathFreeze: 0.3, deathFadeIn: 0.2,
  travelFade: 0.25, // lift / hatch
  entryIframes: 0.35,
};
export const GUN_IDS = ['pistol', 'machinegun', 'rpg', 'sniper'];
const BANNER_TIME = 3.2;
const SAFE_CLEAR = 30;       // px: no contact enemy this close to a foothold
const FOOT_MARGIN = 6;       // px of stone required beyond each foot for a foothold
const TOUCH = 16, INTERACT_R = 18;
// The sword in the Works: a slash one-shots only small fodder (max HP <= oneShotMaxHp: Salvager
// and Tracker at 2 HP, Carrier at 1 HP). Medium, big and elite foes (3 HP and up) take normal
// sword damage, 1 per slash, so they keep their real HP; bosses and their parts also take normal
// damage, and a shield still blocks. Grace is for that small fodder only: a foe the slash reached
// cannot hurt by contact for SWORD_RULES.grace s, so the sword dash never carries the player into
// a dying crawler. A living big foe gets NO grace for a side hit: its swing, rush or touch hurts
// a player who stands there spamming the sword (the grace once covered a whole 0.4 s sword
// cooldown). The one exception is a living airborne foe struck from below by an upward slash
// (onEnemyHit): the upward dash carries the player into it just as the dash invulnerability
// expires, so that foe gets the grace and the player bounces down/away (underBounce) instead
// of rising into it -- a hit from below never costs a heart from that foe's touch.
export const SWORD_RULES = { oneShot: true, oneShotMaxHp: 2, grace: 0.3, underBounce: 260 };
// A1 wake cradle clock (cradleTime): fresh A1 starts at 0, settles at 4 s. Visual only, never saved.
export const CRADLE_SETTLE_TIME = 4;
const CRADLE_CLICK_AT = 0.65;
// Small fodder the sword one-shots: a non-boss Works foe whose max HP is <= oneShotMaxHp.
// Most foes carry no maxHp field (createEnemy sets hp from the kind definition), so the kind's
// hp is the max; a foe that does set maxHp (custom boss-fight foes) uses that instead.
const smallFodder = e => {
  const k = enemyKindDef(e.kind);
  if (!k || k.boss || !(e.kind.startsWith('wk_') || !!k.base)) return false;
  const maxHp = e.maxHp ?? k.hp;
  return Number.isFinite(maxHp) && maxHp <= SWORD_RULES.oneShotMaxHp;
};

const WEAPON_IDS = new Set(GUN_IDS);
const MODULE_SET = new Set(MODULE_IDS);
const BY_ID = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
// What a save of map `w` may name: its own rooms only (each map has its own save, js/works/save.js),
// that world's real pickup ids (so fabricated vessel: ids grant no hearts), its boss names and
// the exact boss flags its rooms mint.
// Memoized per world: the title menu asks hasSave() several times a frame. The memo holds while the
// world's room list and every room definition are the same objects (the editors replace them).
const IDS_MEMO = new Map();
const idsOf = w => {
  const resolved = worldIdOf(w);
  const roomIds = WORLDS[resolved].rooms;
  const memo = IDS_MEMO.get(roomIds);
  if (memo && memo.defs.length === roomIds.length && memo.defs.every((d, i) => d === ROOMS[roomIds[i]])) return memo.ids;
  const ids = collectIds(roomIds, resolved);
  IDS_MEMO.set(roomIds, { defs: roomIds.map(id => ROOMS[id]), ids });
  return ids;
};
const collectIds = (roomIds, w) => {
  const pickups = new Set(), bosses = new Set(), bossFlags = new Set(), mintedFlags = new Set(), restSpots = new Set(), restOf = new Map();
  for (const id of roomIds) {
    const def = ROOMS[id];
    if (def && def.boss) { bosses.add(def.boss); const f = bossFlag(id, def); if (f) bossFlags.add(f); }
    // The exact event-minted flags this world can ever produce (S6-5): lever flags,
    // trial clears, kills (current and legacy keys; carriers revive, so never minted)
    // and cracked-wall breaks at their real tiles.
    if (TRIALS[id]) mintedFlags.add(`trial:${id}`);
    if (def && def.map) for (let r = 0; r < def.map.length; r++) for (let c = 0; c < def.map[r].length; c++) {
      const ch = def.map[r][c];
      if (ch === 'X' || ch === 'Y') mintedFlags.add(`wall:${id}:${c},${r}`);
    }
    try {
      for (const e of parseRoom(id).ents) {
        if (e.type === 'pickup') pickups.add(e.id);
        // The exact rest tuples this world can mint (S7-1), plus the legacy id-less shape at
        // the same real position (records written before rests carried an id).
        else if (e.type === 'rest') { restSpots.add(restSpotKey({ room: id, x: e.x, bottom: e.bottom, id: e.id })); restSpots.add(restSpotKey({ room: id, x: e.x, bottom: e.bottom, id: null })); if (!restOf.has(id)) restOf.set(id, { x: e.x, bottom: e.bottom, id: e.id }); }
        else if (e.type === 'lever' && typeof e.flag === 'string') mintedFlags.add(e.flag);
        else if (e.type === 'enemy' && !REVIVES.has(e.spawn.kind)) { mintedFlags.add(killKey(id, e.spawn)); mintedFlags.add(legacyKillKey(id, e.spawn)); }
      }
    } catch { /* an unparseable room contributes no pickups */ }
  }
  // The wake point is a rest this world mints too (sanitize healing writes it with id null).
  try { restSpots.add(restSpotKey(wakePoint(w))); } catch { /* an unparseable start room mints no wake rest */ }
  return { rooms: new Set(roomIds), weapons: WEAPON_IDS, modules: MODULE_SET, pickups, bosses, bossFlags, mintedFlags, restSpots, restOf };
};

// --- room parsing ------------------------------------------------------------------------
// Doors come from the author tool (DOOR_TABLE): per room { to, side, wall, a, b }. `wall` is the
// local column (L/R) or row (T/B) of the opening tiles; a..b the span along it. Walls can be inside
// an L-shaped room's bounding box, so doors are crossed by position, not by leaving the bounds.
const SOLIDS = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H']);
// Floor a saved rest may stand on forever: stone, cracked stone, an anchor block, a closed
// shutter (liveMap has already turned 'H' into '#' or '.') or a plank. '%' crumbles away
// 0.45 s after it is stood on (js/chapter/room-level.js CRUMBLE) and 'G' gates open —
// neither can hold a respawn point (S4-2).
const PERMANENT_FLOOR = new Set(['#', 'X', 'Y', 'A', 'H', '=']);

const parsed = new Map();
export function parseRoom(id) {
  if (parsed.has(id)) return parsed.get(id);
  const def = ROOMS[id];
  if (!def || !def.map) throw new Error(`unknown room ${id}`);
  const map = def.map, rows = map.length, cols = map[0].length;
  const ents = [], counters = {};
  const nth = ch => { counters[ch] = (counters[ch] || 0) + 1; return counters[ch] - 1; };
  const param = ch => { const list = def.params && def.params[ch]; return list ? list[nth(ch)] : undefined; };
  let spawn = null;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const ch = map[r][c], x = c * TILE + TILE / 2, bottom = (r + 1) * TILE, cy = r * TILE + TILE / 2, at = `${id}:${c},${r}`;
    if (ch === 'P') spawn = { x, bottom };
    // The Hanged (h) is centred on its glyph tile (bottom = cy + 8, half its 16 px body), so its
    // box top is flush under the ceiling tile above the glyph instead of 3 px inside it. Its
    // chain art probes up to that ceiling (art/actors/claude/hanged.js), so it still reaches.
    else if (FOE_OF[ch]) ents.push({ type: 'enemy', spawn: { kind: FOE_OF[ch], x, bottom: AIR_CENTRED[ch] ? cy + AIR_CENTRED[ch] : ch === 'h' ? cy + 8 : AIR_FOES.has(ch) ? cy + 5 : bottom } });
    else if (ch === 'r') ents.push({ type: 'rest', id: `rest:${id}`, x, bottom });
    // A glyph whose params entry is missing (or, for guns/modules, names nothing real)
    // produces no entity at all: kept, a gun/module would be a silent dud that collect()
    // consumes for nothing (S3-10), and the others crash or mislead at use. The param
    // counter still advances per glyph, so later glyphs keep their own params.
    else if (ch === 'n') { const v = param('n'); if (v !== undefined) ents.push({ type: 'npc', npc: v, x, bottom }); }
    else if (ch === 'g') { const w = param('g'); if (WEAPON_IDS.has(w)) ents.push({ type: 'pickup', item: `gun:${w}`, gun: w, id: `gun:${w}`, x, bottom }); }
    else if (ch === 'm') { const m = param('m'); if (MODULE_SET.has(m)) ents.push({ type: 'pickup', item: `module:${m}`, module: m, id: `module:${m}`, x, bottom }); }
    else if (ch === 'k') ents.push({ type: 'pickup', item: 'hook', id: 'hook', x, bottom });
    else if (ch === 'o') ents.push({ type: 'pickup', item: 'vessel', id: `vessel:${id}:${c},${r}`, x, bottom });
    else if (ch === 'l') { const v = param('l'); if (v !== undefined) ents.push({ type: 'lever', flag: v, id: at, x, bottom }); }
    else if (ch === 'j') { const to = (param('j') || {}).to; if (to) ents.push({ type: 'lift', to, x, bottom }); }
    else if (ch === 'u') { const to = (param('u') || {}).to; if (to) ents.push({ type: 'hatch', to, x, bottom }); }
    else if (ch === 'i') { const v = param('i'); if (v !== undefined) ents.push({ type: 'lore', lore: v, x, bottom }); }
    else if (ch === 'F') ents.push({ type: 'goal', x, bottom }); // the finish of a separate map (never in the Works)
    else if (ch === 'S') { const s = param('S'); const text = s && (s.text || s); if (text) ents.push({ type: 'sign', text, x, bottom }); }
    else if (ch === 'K') ents.push({ type: 'boss', x, y: cy });
  }
  const doors = (DOOR_TABLE[id] || []).map(d => ({ ...d }));
  const links = Object.fromEntries(doors.map(d => [d.to, d]));
  const box = roomBox(id);
  const info = { id, def, rows, cols, ents, spawn, doors, links, box };
  parsed.set(id, info);
  return info;
}

// The map as the player meets it now: shutters 'H' are rock until their flag, rungs ':' are planks
// after theirs. Entity glyphs stay (they are air to collision).
export function liveMap(info, flags) {
  const cond = info.def.cond || {};
  const hOpen = cond.H && flags.has(cond.H), rungs = cond[':'] && flags.has(cond[':']);
  return info.def.map.map(l => l.replace(/H/g, hOpen ? '.' : '#').replace(/:/g, rungs ? '=' : '.'));
}

export class WorksLevel extends RoomLevel {
  // A stable walkable landing (the Hook refresh and safe footholds): stone or plank under the feet.
  // Under flipped gravity the walkable surface is overhead, so stone above the head counts
  // instead of stone below the feet (standingOnOneway is already gravSign-aware).
  standingFirm(p) {
    if (!p.grounded) return false;
    return p.gravSign === -1
      ? (this.firmOver(p) || this.standingOnOneway(p))
      : (this.firmUnder(p) || this.standingOnOneway(p));
  }
}

// Where a player who came through the door from room `from` stands safely: explicit
// def.entries[from] = [col, row] (the feet cell), else the first floor just inside the opening.
export function entrySpawn(info, from) {
  const ex = info.def.entries && info.def.entries[from];
  // A saved entry is [col, row] of whole tiles inside the room; anything else (hand-saved
  // data the gates did not see) falls through to the door's own landing instead of
  // spawning the player outside the room or at NaN (E4-5).
  if (Array.isArray(ex) && ex.length >= 2 && Number.isInteger(ex[0]) && Number.isInteger(ex[1])
    && ex[0] >= 0 && ex[1] >= 0 && ex[0] < info.cols && ex[1] < info.rows)
    return { x: ex[0] * TILE + TILE / 2, bottom: (ex[1] + 1) * TILE };
  const d = info.links[from], map = info.def.map;
  if (!d) return null;
  const solid = (c, r) => r < 0 || c < 0 || r >= info.rows || c >= info.cols || SOLIDS.has(map[r][c]) || '^v<>~'.includes(map[r][c]);
  const floorBelow = (c, r0) => {
    for (let r = Math.max(0, r0); r < info.rows - 1; r++) {
      if (solid(c, r)) return null;
      if ((solid(c, r + 1) && !'^v<>~'.includes(map[r + 1][c])) || map[r + 1][c] === '=') return r;
    }
    return null;
  };
  if (d.side === 'L' || d.side === 'R') {
    const dir = d.side === 'L' ? 1 : -1;
    for (let k = 1; k <= 5; k++) {
      const r = floorBelow(d.wall + dir * k, d.a);
      if (r !== null) return { x: (d.wall + dir * k) * TILE + TILE / 2, bottom: (r + 1) * TILE };
    }
    return null;
  }
  for (let k = 0; k < 10; k++) for (const c of [d.a - k, d.b + k]) {
    if (c < 1 || c >= info.cols - 1) continue;
    const r = floorBelow(c, d.side === 'T' ? d.wall + 1 : Math.max(0, d.wall - 8));
    if (r !== null && (d.side === 'T' || r < d.wall)) return { x: c * TILE + TILE / 2, bottom: (r + 1) * TILE };
  }
  return null;
}

// --- run state ---------------------------------------------------------------------------
const REVIVES = new Set(['wk_carrier']);
const legacyKillKey = (room, spawn) => `kill:${room}:${Math.floor(spawn.x / TILE)},${Math.floor((spawn.bottom - 1) / TILE)}`;
// Air-centred foes (AIR_CENTRED glyphs in foes/roles.js: veil, spindle, moth, lantern) spawn
// centred below their glyph tile, so the tile key lands in the row UNDER the glyph — exactly the
// key of a foe glyph stacked there, and killing the air foe silently removed the other (W4-3).
// They key by their exact spawn bottom (one key per glyph); every other foe keeps the tile key,
// so existing saves keep matching.
const AIR_CENTRED_KINDS = new Set(Object.keys(AIR_CENTRED).map(g => FOE_OF[g]));
export const killKey = (room, spawn) => (AIR_CENTRED_KINDS.has(spawn.kind)
  ? `kill:${room}:${Math.floor(spawn.x / TILE)},${spawn.bottom}`
  : legacyKillKey(room, spawn));
// A foe that has just died is recorded and never respawns (in the room or on re-entry).
function noteKills(world) {
  const run = world.works;
  let any = false;
  for (const e of world.enemies) {
    if (!e.dead || !e.worksKey) continue;
    e.respawnT = Infinity;
    if (!run.flags.has(e.worksKey)) { run.flags.add(e.worksKey); any = true; }
  }
  if (any) persist(run);
}
// Where a new run of map `w` wakes: its start room's P, else a door entry into that
// room, else its centre floor — the same fallback chain devEnterRoom uses, so a custom
// map whose start room has no P is unstartable no longer (S3-9).
function wakePoint(w) {
  const start = WORLDS[worldIdOf(w)].start, info = parseRoom(start);
  const sp = info.spawn || info.doors.map(d => entrySpawn(info, d.to)).find(Boolean) || { x: info.cols * TILE / 2, bottom: (info.rows - 1) * TILE };
  return { room: start, x: sp.x, bottom: sp.bottom, id: null };
}

// Runs only in afterMove (active play), so UI, fades and hitstop freeze it. Monotonic, so
// crossing CRADLE_CLICK_AT plays the click once — no flag needed.
function advanceCradle(run, dt) {
  const prev = run.cradleTime;
  if (prev >= CRADLE_SETTLE_TIME) return;
  if (!Number.isFinite(prev)) { run.cradleTime = CRADLE_SETTLE_TIME; return; }
  const next = Math.min(CRADLE_SETTLE_TIME, prev + Math.max(0, dt));
  run.cradleTime = next;
  if (prev < CRADLE_CLICK_AT && next >= CRADLE_CLICK_AT) play('dry', { ev: 'cradle' });
}

function freshData() {
  return { rest: null, guns: [], hook: false, modules: [], equipped: [], taken: [], flags: [], visited: [], rests: [], seenExits: [], time: 0, deaths: 0, hits: 0, shieldUsed: false, complete: false, bestTime: null };
}

// map: 'main' (The Unending Works) or one of the editors' separate maps (WORLDS in ./rooms.js).
export function hasSave(map = 'main') { return !!loadSave(idsOf(map), worldIdOf(map)); }

// A record from a newer version of the game sits in the slot (S5-2): this build cannot
// load it, but a New Game would replace it (after backing it up), so the title must not
// treat it as "no save" and start over on a single click.
export function hasUnsupportedSave(map = 'main') { const w = worldIdOf(map); return loadSaveState(idsOf(w), w).status === 'unsupported'; }

// A damaged record sits in the slot (S6-8): the title must not treat it as "no save" —
// New Game over it asks first, and the corrupt bytes are backed up before replacement.
export function hasCorruptSave(map = 'main') { const w = worldIdOf(map); return loadSaveState(idsOf(w), w).status === 'invalid'; }

// The record could not be read at all (S6-1): unreadable is not absent, so the title
// asks before a New Game, and startWorks runs no-save rather than clearing blind.
export function hasUnreadableSave(map = 'main') { const w = worldIdOf(map); return loadSaveState(idsOf(w), w).status === 'unavailable'; }

// The editors' separate maps, for the title's "Your maps": [{ id, name, saved, complete, bestTime }].
export function worksMaps() {
  return Object.values(WORLDS).filter(w => w.id !== 'main').map(w => {
    const s = saveSummary(w.id);
    return { id: w.id, name: w.name, saved: !!s, complete: !!(s && s.complete), bestTime: s ? (s.bestTime != null ? s.bestTime : s.complete ? s.time : null) : null };
  });
}

export function saveSummary(map = 'main') {
  const w = worldIdOf(map), s = loadSave(idsOf(w), w);
  if (!s) return null;
  const at = s.rest || wakePoint(w);
  return { room: ROOMS[at.room].name, roomId: at.room, zone: ROOMS[at.room].zone, guns: [...s.guns], hook: s.hook, modules: s.modules.length, time: s.time, deaths: s.deaths, visited: s.visited.length, complete: s.complete, bestTime: s.bestTime };
}

// The captured main-slot token, or undefined when storage could not be read at capture
// time (S6-2, the settings siblings' S5-4 rule): an 'unavailable:' token never matches
// the recovered slot and would lock saving out for the whole session after one
// transient read failure. Undefined disarms the guard for the next write, which
// re-captures a live token below.
const liveSavedToken = w => { const t = saveToken(w); return t.startsWith('unavailable:') ? undefined : t; };

function persist(run) {
  if (run.dev) return false; // developer-assisted runs never touch the player's save
  // Two tabs share one save record: if the stored record moved since this run loaded
  // (or last wrote), this tab is stale — refuse rather than overwrite newer progress
  // with a whole stale snapshot. The run keeps playing session-only until it reloads.
  // A momentarily unreadable slot is not a conflict (S6-2): the token guard in
  // ssetJson refuses that write on its own, with the generic retry banner.
  const current = saveToken(run.world);
  const conflict = run.savedToken !== undefined && !current.startsWith('unavailable:') && current !== run.savedToken;
  const ok = !conflict && writeSave({
    rest: run.rest, guns: [...run.guns], hook: run.hook.owned, modules: [...run.modules], equipped: [...run.equipped],
    taken: [...run.taken], flags: [...run.flags], visited: [...run.visited], rests: [...run.rests], seenExits: [...run.seenExits],
    time: run.time, deaths: run.deaths, hits: run.hits, shieldUsed: run.shieldUsed, complete: run.complete, bestTime: run.bestTime,
  }, run.world, run.savedToken);
  if (ok) { run.savedToken = liveSavedToken(run.world); run.saveWarned = false; }
  else if (!run.saveWarned) {
    // Once per failure streak: the player must know this session's progress is not being
    // saved. Later persists keep retrying silently until a write lands again.
    run.saveWarned = true;
    banner(run, 'COULD NOT SAVE', conflict ? 'Another tab saved newer progress. This tab will not overwrite it' : 'Progress is kept only for this session. Saving will retry', 4);
    track('save_failed', { room: run.roomId, conflict });
  }
  return ok;
}

// Persist the live run without leaving it (js/main.js calls this when the tab is hidden or
// closed, so hits/time — and a just-made ending choice — survive an abrupt close).
export function persistWorks(world) {
  if (world && world.works) persist(world.works);
}

// mode: 'continue' (the save, or a new run if none) | 'new' (wipe the run)
// opts.map: which map ('main', The Unending Works, by default; or a separate map from the editors).
// A separate map starts in its start room with the sword only, and keeps its own save.
export function startWorks(world, mode = 'continue', opts = {}) {
  const w = worldIdOf(opts.map);
  let data = null, readFailed = false, unsupported = false, backupFailed = false, clearFailed = false, replacedUnsupported = false, corrupt = false, corruptFailed = false;
  if (mode === 'continue') {
    const st = loadSaveState(idsOf(w), w);
    if (st.status === 'ok') { data = st.value; if (st.backupFailed) backupFailed = true; } // a newer stage copy could not be backed up (S4-1): go no-save like a New Game over an unbacked record
    else if (st.status === 'unavailable') readFailed = true;
    else if (st.status === 'unsupported') unsupported = true; // already backed up by loadSaveState
    else if (st.status === 'invalid') { corrupt = true; corruptFailed = !!st.backupFailed; } // damaged bytes backed up by loadSaveState (S6-8)
  } else if (!opts.dev) {
    // An explicit New Game: probe the record before touching it (S6-1/B6-3). Unreadable
    // is not absent — clear nothing and run no-save, exactly like Continue. A damaged
    // record is backed up first (S6-8); a newer version's likewise (loadSaveState and
    // preserveUnsupportedSave both back up before anything may replace them).
    const st = loadSaveState(idsOf(w), w);
    if (st.status === 'unavailable') readFailed = true;
    else if (st.status === 'invalid') { corrupt = true; corruptFailed = !!st.backupFailed; }
    else if (st.status === 'unsupported') { backupFailed = !!st.backupFailed; replacedUnsupported = !backupFailed; }
    else { const preserved = preserveUnsupportedSave(w); backupFailed = preserved === false; replacedUnsupported = preserved === true; }
  }
  const fresh = !data;
  // A developer run (the debug overlay, the editors' play-test) starts fresh in memory and never
  // clears the player's save. Neither may a Continue whose record could not be read, or that a
  // newer version wrote: those run without saving (dev below) and leave the record untouched.
  // A New Game whose backup of a newer record failed likewise leaves that record in place.
  // So does a clear whose tombstone would not land (quota, S3-6): the old save would
  // resurface on relaunch, so this run goes no-save instead of pretending it is gone.
  if (!data && !opts.dev && !readFailed && !unsupported && !backupFailed && !corruptFailed) clearFailed = !clearSave(w);
  if (!data) data = freshData();
  const pieces = heartPieces(data.taken);
  const maxHp = HEALTH.max + Math.floor(pieces / PIECES_PER_HEART);
  const run = {
    hp: maxHp, maxHp, pieces, pieceFx: null,
    rest: data.rest, guns: new Set(data.guns), modules: new Set(data.modules), equipped: [...data.equipped],
    taken: new Set(data.taken), flags: new Set(data.flags), visited: new Set(data.visited), rests: new Set(data.rests),
    seenExits: new Set(data.seenExits), time: data.time, deaths: data.deaths, hits: data.hits,
    // Continue spawns at the saved rest (or wake point) with full HP, exactly like a
    // death respawn there — which recharges the plate (respawnAtRest). A spent plate
    // therefore never carries across a reload (S6-6).
    shieldUsed: false, complete: data.complete, bestTime: data.bestTime != null ? data.bestTime : null,
    hook: createHookAbility(),
    roomId: null, info: null, roomT: 0, safe: null, fade: null, banner: null, ui: null, boss: null, props: null,
    cradleTime: CRADLE_SETTLE_TIME,
    prompt: null, toastT: 0, dev: !!opts.dev || readFailed || unsupported || backupFailed || clearFailed || corruptFailed, attempt: 0, world: w,
    // The stored record as this run loaded it (after any New-Game clear): persist compares
    // against it so a stale tab cannot overwrite a newer tab's progress (see persist).
    savedToken: liveSavedToken(w),
    saveWarned: false, saveReadFailed: readFailed, saveUnsupported: unsupported, saveBackupFailed: backupFailed, saveClearFailed: clearFailed, saveCorrupt: corrupt,
  };
  run.hook.owned = data.hook;
  world.works = run;
  world.mode = MODE;
  world.chapter = null;
  world.damagePlayer = (amount, x, y, cause) => hurt(world, amount, x, y, cause);
  world.onEnemyHit = (e, amount, source) => onEnemyHit(world, e, amount, source);
  world.arsenal = createArsenal(world.player, [...run.guns]);
  createSword(world);
  world.showHelp = false;
  world.station = null;
  world.toast = null;
  world.hitstop = 0;
  world.player.aim = { x: 1, y: 0 };
  track('start', { mode: fresh ? 'new' : 'continue', guns: [...run.guns], hook: run.hook.owned });
  const at = run.rest ? sanitize(run.rest, w, run.flags) : wakePoint(w);
  if (run.rest && at !== run.rest) run.rest = at; // a rejected rest heals to the wake point in the saved record too
  enterRoom(world, at.room, { spawn: at, freshCradle: fresh && w === 'main' && at.room === START_ROOM });
  // The awakening is the Works' own story; a separate map starts without it.
  if (fresh && w === 'main' && !run.flags.has('scene:awakening') && !opts.skipScene) openScene(world, 'awakening');
  if (readFailed) {
    banner(run, 'SAVE UNAVAILABLE', 'Your saved progress could not be read. This run will not be saved', 5);
    track('save_unavailable', { map: w });
  } else if (corrupt) {
    banner(run, 'SAVE COULD NOT BE READ', corruptFailed ? 'A damaged save could not be copied yet. This run will not be saved over it' : 'A damaged save was kept as a backup copy. This run starts fresh', 5);
    track('save_corrupt', { map: w, backupFailed: corruptFailed });
  } else if (backupFailed) {
    banner(run, 'SAVE FROM A NEWER VERSION', 'That save could not be copied yet. This run will not be saved over it', 5);
    track('save_unsupported', { map: w, backupFailed: true });
  } else if (clearFailed) {
    banner(run, 'SAVE COULD NOT BE CLEARED', 'Your saved progress could not be removed yet. This run will not be saved', 5);
    track('save_clear_failed', { map: w });
  } else if (unsupported) {
    banner(run, 'SAVE FROM A NEWER VERSION', 'That save was kept safe. This run will not be saved', 5);
    track('save_unsupported', { map: w });
  } else if (replacedUnsupported) {
    // An explicit New Game replaced a newer version's record (backed up first, possibly
    // after the title's confirmation): say so, instead of replacing it silently (S5-2).
    banner(run, 'SAVE FROM A NEWER VERSION', 'That save was kept as a backup copy. This new game takes its place', 5);
    track('save_unsupported', { map: w, replaced: true });
  }
  persist(run);
  return run;
}

// Geometry only: whether a saved rest is one this world can mint is decided at load
// (validateSave's restSpots, S7-1); rests minted in memory (rest(), the wake healing
// below, dev placement) are trusted here and only checked for a safe floor.
function sanitize(cp, w, flags = null) {
  try {
    const info = parseRoom(cp.room);
    const map = flags ? liveMap(info, flags) : info.def.map;
    const cell = (cc, rr) => (cc >= 0 && rr >= 0 && cc < info.cols && rr < info.rows && typeof map[rr][cc] === 'string') ? map[rr][cc] : null;
    // The whole 8x14 player box (js/entities/player.js createPlayer) must be clear, not
    // just the centre column: an off-centre rest a few px into a neighbouring spike or
    // wall column otherwise spawns overlapping it and costs a heart on every load (S3-4).
    const PW = 8, PH = 14;
    if (!Number.isFinite(cp.x) || !Number.isFinite(cp.bottom)) return wakePoint(w);
    const c0 = Math.floor((cp.x - PW / 2) / TILE), c1 = Math.floor((cp.x + PW / 2 - 0.001) / TILE);
    const r0 = Math.floor((cp.bottom - PH) / TILE), r1 = Math.floor((cp.bottom - 1) / TILE);
    if (c1 - c0 > 1 || r1 - r0 > 1) return wakePoint(w); // a real box spans at most 2x2 tiles
    // Neither solid nor hazard in any overlapped tile: a rest saved on spikes/slag (or
    // under ceiling spikes) must not spawn the player into the hazard.
    const ok = (cc, rr) => { const t = cell(cc, rr); return t !== null && !SOLIDS.has(t) && !'^v<>~'.includes(t); };
    for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) if (!ok(cc, rr)) return wakePoint(w);
    // And there must be permanent floor directly under both feet (stone or plank, never a
    // crumble or a gate): a rest saved over open air — its floor removed by a later
    // redesign — would otherwise spawn the player into a fall (possibly onto a hazard two
    // rows down) on every respawn, forever (S4-2).
    for (let cc = c0; cc <= c1; cc++) {
      const under = cell(cc, r1 + 1);
      if (under === null || !PERMANENT_FLOOR.has(under)) return wakePoint(w);
    }
    return cp;
  } catch { /* fall through */ }
  return wakePoint(w);
}

export function leaveWorks(world) {
  const run = world.works;
  if (run) { persist(run); flushAnalytics(); }
  world.works = null;
  world.mode = null;
  world.camFocus = null;
  world.damagePlayer = null;
  world.onEnemyHit = null;
  if (world.player) { world.player.iframeT = 0; world.player.hurtT = 0; }
}

function clearShots(world, refund = false) {
  const a = world.arsenal;
  for (const w of WEAPONS) { if (w.release) w.release(world, a.states[w.id]); a.states[w.id] = w.createState(); }
  resetHook(world, world.works.hook, { refund });
  if (world.player.ability && world.player.ability.kind === 'hookPull') endAbility(world.player);
}

// Builds the room and its contents. how: { spawn } | { door: { side, from, to, key } } | { at: {x,bottom} } (travel)
function enterRoom(world, id, how) {
  const run = world.works, info = parseRoom(id), def = info.def, p = world.player;
  const prev = run.roomId;
  if (prev && prev !== id) track('room_exit', { room: prev, to: id, dur: +run.roomT.toFixed(2) });
  const level = buildLevel(world, info);
  world.level = level;
  world.levelId = `works:${id}`;
  world.camFocus = null;
  // Foes killed stay dead for the rest of the run (play-test: rooms refilling on re-entry was
  // annoying). Carriers are harmless pogo launchers, a tool rather than a fight: they keep
  // coming back. A kill is keyed by room and spawn (tile, or exact bottom for air-centred
  // foes), so adding foes later never revives others and killing one never removes another.
  world.enemies = [];
  // Pre-fix saves recorded air-centred kills under the tile key below the glyph. Where that key
  // named one foe only (every shipped room) the kill migrates to the new exact key on entry, so
  // it stays dead; where two glyphs shared it (an editor stack) the old flag is ambiguous — both
  // foes spawn and future kills key per glyph (W4-3).
  const legacyCounts = new Map();
  for (const e of info.ents) {
    if (e.type !== 'enemy' || REVIVES.has(e.spawn.kind)) continue;
    const l = legacyKillKey(id, e.spawn);
    legacyCounts.set(l, (legacyCounts.get(l) || 0) + 1);
  }
  for (const e of info.ents) {
    if (e.type !== 'enemy') continue;
    const key = REVIVES.has(e.spawn.kind) ? null : killKey(id, e.spawn);
    if (key && run.flags.has(key)) continue;
    const legacy = key && legacyKillKey(id, e.spawn);
    if (legacy && legacy !== key && run.flags.has(legacy) && legacyCounts.get(legacy) === 1) {
      run.flags.delete(legacy); run.flags.add(key); continue;
    }
    const foe = createEnemy(e.spawn);
    foe.worksKey = key;
    world.enemies.push(foe);
  }
  world.hostiles = [];
  world.podLaunch = null;
  world.props = createProps({ signs: info.ents.filter(e => e.type === 'sign').map(e => ({ x: e.x, bottom: e.bottom, text: e.text })) });
  world.effects = new Effects();
  world.hitstop = 0;
  world.latched.clear();
  world.debug.trail = [];
  run.props = {
    rests: info.ents.filter(e => e.type === 'rest').map(e => ({ ...e })),
    npcs: info.ents.filter(e => e.type === 'npc').map(e => ({ ...e })),
    pickups: info.ents.filter(e => e.type === 'pickup').map(e => ({ ...e, taken: run.taken.has(e.id) || (e.gun && run.guns.has(e.gun)) || (e.module && run.modules.has(e.module)) || (e.item === 'hook' && run.hook.owned) })),
    levers: info.ents.filter(e => e.type === 'lever').map(e => ({ ...e, on: run.flags.has(e.flag) })),
    lifts: info.ents.filter(e => e.type === 'lift').map(e => ({ ...e })),
    hatches: info.ents.filter(e => e.type === 'hatch').map(e => ({ ...e })),
    lore: info.ents.filter(e => e.type === 'lore').map(e => ({ ...e })),
    goals: info.ents.filter(e => e.type === 'goal').map(e => ({ ...e })),
  };
  run.roomId = id;
  run.info = info;
  run.roomT = 0;
  // Every entry settles the cradle, except a fresh A1 wake.
  run.cradleTime = how.freshCradle ? 0 : CRADLE_SETTLE_TIME;
  const B = def.boss && BOSSES[def.boss];
  const flag = bossFlag(id, def);
  run.boss = B && !run.flags.has(flag) ? { impl: B, name: def.boss, flag, custom: !!def.custom, st: B.create(world, run, info) } : null;
  run.trial = TRIALS[id] && !run.flags.has(`trial:${id}`) ? { id, def: TRIALS[id], active: false, wave: -1, t: 0 } : null;
  run.traps = makeTraps(id, def.traps); // a new room's own traps (editor), else the shipped room's
  settleTraps(world); // gravity is down again in every new room
  level.setGates(true);
  clearShots(world, !!how.spawn); // a spawn (respawn, continue) refreshes the Hook; a door never does
  if (how.spawn || how.at) {
    const s = how.spawn || how.at;
    resetPlayer(p, s);
    if (how.spawn) { resetArsenal(world); resetSword(world); refillAirCharges(p); }
    p.facing = s.facing || 1;
    run.safe = { x: s.x, bottom: s.bottom };
  } else {
    // World-aligned: keep the world position, then step just inside the destination's opening.
    const { from: src, door: d } = how.door;
    p.x += (src.box.ox - info.box.ox) * TILE;
    p.y += (src.box.oy - info.box.oy) * TILE;
    p.iframeT = Math.max(p.iframeT || 0, HEALTH.entryIframes);
    const named = entrySpawn(info, src.id);
    const sp = named || { x: p.x + p.w / 2, bottom: Math.min(level.height - TILE, p.y + p.h) };
    if (d.side === 'L') p.x = (d.wall + 1) * TILE + 2 - p.w / 2;
    else if (d.side === 'R') p.x = d.wall * TILE - 2 - p.w / 2;
    else if (d.side === 'B') {
      // Upward crossing (jumped/hooked up through the source ceiling): land on the entry ledge
      // beside the hole instead of popping up over the hole itself. The old pop (-320, cut to
      // ~-140 when jump was released) could not reach the ledge, so an unsteered player fell
      // straight back through ~42 steps later. The source-side climb to the hole is unchanged,
      // so Hook-gated ceiling doors (e.g. A2->B5) still gate on reaching the hole.
      if (named && !level.rectHitsSolid(sp.x - p.w / 2, sp.bottom - p.h, p.w, p.h)) {
        p.x = sp.x - p.w / 2; p.y = sp.bottom - p.h; p.vx = 0; p.vy = 0; p.jumping = false;
      } else { p.y = d.wall * TILE + 4 - p.h / 2; p.vy = Math.min(p.vy, -320); }
    }
    else if (d.side === 'T') p.y = (d.wall + 1) * TILE + 2 - p.h / 2;
    run.safe = { x: sp.x, bottom: sp.bottom };
    run.entry = { x: sp.x, bottom: sp.bottom };
  }
  run.entry = run.entry && how.door ? run.entry : { ...run.safe };
  if (!run.visited.has(id)) {
    run.visited.add(id);
    banner(run, def.name.toUpperCase(), def.zone);
  }
  noteExits(run, info);
  track('room_enter', { room: id, from: prev, how: how.spawn ? 'spawn' : how.at ? 'travel' : `door:${how.door.from.id}`, hp: run.hp });
  snapCamera(world);
  persist(run);
  warmRoomCastSync(id); // every foe/boss frame in this room before its first draw (SPRITE-1)
  scheduleAllCastWarm(); // the rest of the cast bakes in idle slices before it is ever met
  scheduleNeighbourWarm(world); // idle-time neighbour plate + cast warm (R5-3; no-op off-browser/idle-less)
}

function buildLevel(world, info) {
  const run = world.works;
  const level = new WorksLevel({ ...info.def, id: info.id, map: liveMap(info, run.flags) });
  if (LOOK_SCENES[info.id]) {
    // Scene room: the renderer draws the scene terrain plate and never presents
    // level.canvas, so the bakeRoom tile bake (and its full-room canvas) is skipped on
    // every entry. Keep the slag-surface list the live slag pass reads; bake() stays a
    // cheap no-op that only clears dirty (wall breaks re-bake through here too).
    level.slagTops = [];
    for (let r = 0; r < level.rows; r++) for (let cc = 0; cc < level.cols; cc++) {
      if (level.kindAt(cc, r) === T.SLAG && level.kindAt(cc, r - 1) !== T.SLAG) level.slagTops.push({ c: cc, r });
    }
    level.bakeWith = () => true;
  } else level.bakeWith = bakeRoom;
  level.onBreak = w => {
    play('explosion', { ev: 'wall', x: w.c * TILE + 8, y: w.r * TILE + 8, reinforced: !!w.reinforced });
    world.effects.addShake(3);
    for (let i = 0; i < 10; i++) world.effects.particle(w.c * TILE + 8, w.r * TILE + 8, rand(-90, 90), rand(-120, 20), rand(0.3, 0.6), pick(['#5a4a54', '#3b2d37', '#8a7f94']), 400);
    run.flags.add(`wall:${info.id}:${w.c},${w.r}`);
    persist(run);
  };
  for (const w of level.cracked) if (run.flags.has(`wall:${info.id}:${w.c},${w.r}`)) { w.broken = true; level.solid[w.r * level.cols + w.c] = 0; level.kind[w.r * level.cols + w.c] = T.EMPTY; }
  level.dirty = true;
  level.bake();
  // Entering a room always opens its gates (enterRoom calls setGates(true)); do it here too so
  // the idle neighbour warm (which only calls buildLevel) paints the plates under the same grid
  // signature the real entry will look up — gridSignature mixes gatesOpen, so a freshly built
  // level with gatesOpen=false never hit the warmed plates (NEW-perf-1). refreshLevel still
  // re-syncs the tiles to the old room's gate state right after.
  level.setGates(true);
  return level;
}

// Idle neighbour warming (R5-3): build the neighbour's level exactly as entry
// would — live map from the run's flags, broken walls applied — then bake its
// terrain plate (which also bakes its scene state) and run one back() pass onto a
// throwaway canvas so its intake/edge light plate is baked too. The warmed plates
// land under the same cache keys the real entry will look up. Nothing here touches
// the live world: the prefetched level is discarded after warming.
registerPlateWarmer((world, id) => {
  const scene = LOOK_SCENES[id];
  if (!scene) return;
  const level = buildLevel(world, parseRoom(id));
  const fake = { ...world, level, works: { ...world.works, roomId: id } };
  const cam = { x: 0, y: 0 };
  sceneTerrain(level, fake, cam, scene);
  drawSceneBack(makeCanvas(1, 1).getContext('2d'), fake, cam, scene);
  scheduleCastWarm(roomCastSheets(id)); // the neighbour's foes/boss bake in idle slices too
});

// Rebuild the current room's tiles in place (a lever changed a shutter or a ladder here).
function refreshLevel(world) {
  const run = world.works, old = world.level, p = world.player;
  const level = buildLevel(world, run.info);
  world.level = level;
  // The fresh level starts with gate tiles solid and pane tiles empty, so the
  // live state must be applied to the tiles, not just copied as booleans:
  // setGates(old.gatesOpen) opens/closes the new tiles to match, and each lit
  // lantern pane (run.traps survives the rebuild with pn.on set) goes solid
  // again. Without this a level whose gatesOpen copy says "open" keeps solid
  // gate tiles forever (setGates early-returns), and a lit pane falls through.
  level.setGates(old.gatesOpen, [p, ...world.enemies.filter(e => !e.dead)]);
  if (run.traps) for (const s of run.traps.list) {
    if (s.kind !== 'lantern') continue;
    for (const pn of s.panes) for (let c = pn.c0; c <= pn.c1; c++) level.solid[pn.r * level.cols + c] = pn.on ? 1 : 0;
  }
  // Crumbles are rebuilt idle/solid: carry each one's live state and timer
  // across, so a lever pull never instantly restores a broken block (and a
  // gone block never re-solidifies onto a body inside it) (P3-4).
  if (old.crumbles) for (const [i, cr] of old.crumbles) {
    const ncr = level.crumbles.get(i);
    if (!ncr) continue;
    ncr.state = cr.state;
    ncr.t = cr.t;
    level.solid[i] = cr.state === 'gone' ? 0 : 1;
  }
  // The rebuild may have opened the floor under the recorded footholds (an H
  // shutter floor, say): a hazard return to a point with no floor repeats
  // forever. Revalidate safe/entry against the new tiles and fall back to the
  // other point, else the nearest clear foothold, so a return always lands.
  const solidAt = (c, r) => c >= 0 && r >= 0 && c < level.cols && r < level.rows && (level.solid[r * level.cols + c] === 1 || level.kindAt(c, r) === T.ONEWAY);
  const validPoint = pt => {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.bottom)) return false;
    const r = Math.round(pt.bottom / TILE);
    if (Math.abs(pt.bottom - r * TILE) > 0.6 || r < 1 || r >= level.rows) return false;
    const x0 = pt.x - p.w / 2;
    if (level.rectHitsSolid(x0, pt.bottom - p.h, p.w, p.h)) return false;
    if (level.hazardAt(x0 - 8, pt.bottom - p.h - 4, p.w + 16, p.h + 4)) return false;
    const c0 = Math.floor(x0 / TILE), c1 = Math.floor((x0 + p.w - 0.001) / TILE);
    for (let c = c0; c <= c1; c++) if (!solidAt(c, r)) return false;
    return true;
  };
  const safeOk = validPoint(run.safe), entryOk = validPoint(run.entry);
  if (!safeOk && entryOk) run.safe = { ...run.entry };
  else if (!entryOk && safeOk) run.entry = { ...run.safe };
  else if (!safeOk && !entryOk) {
    let best = null, bestD = Infinity;
    const pcx = p.x + p.w / 2, pBottom = p.y + p.h;
    for (let r = 1; r < level.rows; r++) for (let c = 0; c < level.cols; c++) {
      if (!solidAt(c, r)) continue;
      const x = c * TILE + TILE / 2, bottom = r * TILE;
      if (level.rectHitsSolid(x - p.w / 2, bottom - p.h, p.w, p.h)) continue;
      if (level.hazardAt(x - p.w / 2 - 8, bottom - p.h - 4, p.w + 16, p.h + 4)) continue;
      const d = Math.hypot(x - pcx, bottom - pBottom);
      if (d < bestD) { bestD = d; best = { x, bottom }; }
    }
    if (best) { run.safe = best; run.entry = { ...best }; }
  }
}

// --- cast frame warming (SPRITE-1) -----------------------------------------------------------
// Every foe/boss frame a room can draw is baked before it is first drawn. A sheet id is the foe
// kind ('wk_hound') or boss name ('weighmaster'); a room's cast is every foe glyph in its map,
// the boss (and its sheet), and any trial wave foe. Entering a room bakes its own cast
// synchronously (so the very first draw never bakes); neighbours are warmed ahead in idle time by
// the same neighbour warm that prefetches their room plates. Frames the actor pre-bakes in onInit
// are already warm making warmSheet a no-op pass.
function roomCastSheets(id) {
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
function warmRoomCastSync(id) {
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
function scheduleAllCastWarm() {
  if (allCastScheduled) return;
  allCastScheduled = true;
  scheduleCastWarm(Object.keys(SHEETS).filter(id => SHEETS[id].group === 'foe' || SHEETS[id].group === 'boss'));
}
function scheduleCastWarm(ids) {
  if (!actorsReady() || typeof requestIdleCallback !== 'function') return;
  for (const id of ids) {
    if (SHEETS[id] && !sheetWarmed(id) && !castQueued.has(id)) { castQueued.add(id); castQueue.push(id); }
  }
  pumpCastWarm();
}

// Exits the player has seen (for the map: blocked exits, and the A8 module's unexplored marks).
function noteExits(run, info) {
  for (const d of info.doors) run.seenExits.add(`${info.id}>${d.to}`);
}

// Heart pieces (the 'o' pickups, saved as vessel:<room>:<c>,<r>): three make one new heart.
export const PIECES_PER_HEART = 3;
export const PIECE_FX_TIME = 1.2; // the HUD's flash when a piece is taken (s)
export const heartPieces = (taken) => [...taken].filter(t => t.startsWith('vessel:')).length;

function banner(run, title, sub = '', time = BANNER_TIME) { run.banner = { title, sub, t: time, max: time }; }

// --- where to go next (MV-04 play-test: the C district and the final boss were never found) -----
// The main goal first, then at most one optional one. `room` is where the map marks it (only
// drawn once that room has been visited: no spoilers by outline).
export function objectives(run) {
  const f = run.flags, v = run.visited, out = [];
  // A separate map has no story goals: only how much of it has been walked.
  if (run.world && run.world !== 'main') {
    const all = WORLDS[worldIdOf(run.world)].rooms;
    return [{ room: null, text: `${WORLDS[worldIdOf(run.world)].name}. Rooms walked: ${all.filter(id => v.has(id)).length} of ${all.length}.` }];
  }
  const inC = ['C4', 'C5', 'C6', 'C7', 'C8'].some(id => v.has(id));
  if (!f.has('boss:registrar')) {
    if (!run.hook.owned) out.push({ room: 'C3', text: "Find the Hook. It hangs in the Hook Cradle, up past the Keeper's Alcove (A4) and the Technician's Post." });
    else if (!inC) out.push({ room: 'C3', text: 'Cross the spike pit in the Hook Cradle: jump toward the ring over the pit, latch it, let go at the top of the swing.' });
    else if (!v.has('C7')) out.push({ room: 'C5', text: 'Climb through the Ledger Stacks to the Archive Gate. The Registrar waits beyond it.' });
    else out.push({ room: 'C8', text: 'The Registrar waits in Registrar Hall, through the Archive Gate. Rest first.' });
  }
  if (!f.has('boss:clerk') && (v.has('C5') || v.has('C6'))) out.push({ room: 'C6', optional: true, text: "A lesser machine, the Clerk, keeps an office past the Conduit Throat (C6)." });
  else if (!f.has('boss:counterweight') && v.has('B4')) out.push({ room: 'B4', optional: true, text: 'Something heavy swings in the pit west of the Vertebral Lift. It guards a launcher.' });
  else if (!f.has('boss:weighmaster') && v.has('A7')) out.push({ room: 'A7', optional: true, text: 'Something weighs a tithe in a hall off the bottom of the Freight Lift (A7). It keeps a heart piece.' });
  else if (!f.has('boss:matron') && v.has('B3')) out.push({ room: 'B3', optional: true, text: 'Red thread runs under a door at the far east of the Repair Bay (B3). Someone mends there. She keeps a heart piece.' });
  else if (!f.has('boss:abbess') && v.has('B1')) out.push({ room: 'B1', optional: true, text: 'A bell tolls behind the west wall at the foot of the spine (B1). A chapel; the Abbess keeps a heart piece.' });
  else if (!f.has('boss:scrivener') && v.has('B1')) out.push({ room: 'B1', optional: true, text: 'A metronome ticks behind the east wall of the spine (B1), above the chapel door. Past its traps something writes. It keeps a heart piece.' });
  if (!out.length) out.push({ room: null, text: `Nothing is asked of you now. Rooms walked: ${v.size} of ${WORLDS.main.rooms.length}.` });
  return out;
}
function nextBanner(run, delay = 0) {
  const o = objectives(run)[0];
  if (o) run.nextUp = { title: o.optional ? 'OPTIONAL' : 'NEXT', sub: o.text, wait: delay };
}

function setFlag(world, flag, opts = {}) {
  const run = world.works;
  if (run.flags.has(flag)) return false;
  run.flags.add(flag);
  const b = BANNERS[flag];
  if (b && !opts.quiet) { banner(run, b[0], b[1], 3.5); play('portal', { ev: 'banner', flag }); }
  if (flag.startsWith('shutter:') || flag.startsWith('ladder:') || flag.startsWith('lift:')) track('shortcut', { flag, room: run.roomId });
  const cond = run.info && run.info.def.cond;
  if (cond && (cond.H === flag || cond[':'] === flag)) refreshLevel(world);
  persist(run);
  return true;
}

// --- damage, hazards, death ---------------------------------------------------------------
// opts.environmental: a hazard hit (spikes) — never absorbed by the Ledger Plate, and opts.vy
// (signed) replaces the upward knockback when the hazard points another way (ceiling spikes
// knock down, away from their tips).
function hurt(world, amount, x, y, cause, opts = {}) {
  const run = world.works, p = world.player;
  if (!run || run.fade || run.ui) return false;
  if ((p.iframeT || 0) > 0 || p.invulnT > 0) return false;
  const c = center(p), dir = Math.sign(c.x - x) || -p.facing;
  // Ledger Plate: the first combat hit after a rest is absorbed (never a hazard).
  if (!opts.environmental && run.equipped.includes('plate') && !run.shieldUsed) {
    run.shieldUsed = true;
    p.iframeT = HEALTH.iframes;
    p.hurtT = 0.3;
    play('deflect', { src: 'plate' });
    world.effects.addShake(2);
    for (let i = 0; i < 12; i++) world.effects.particle(c.x, c.y, rand(-90, 90), rand(-110, 30), 0.35, pick(['#e8d8a0', '#ffffff', '#b89a5a']), 200);
    track('shield', { room: run.roomId, cause });
    banner(run, 'LEDGER PLATE', 'The plate took the hit. It returns at a rest', 1.8);
    persist(run);
    return true;
  }
  run.hp = Math.max(0, run.hp - amount);
  run.hits++;
  world.stats.hits++;
  p.iframeT = HEALTH.iframes;
  p.hurtT = HEALTH.iframes;
  if (p.ability) endAbility(p);
  resetHook(world, run.hook); // a hit interrupts the hook (the charge is not refunded once latched)
  p.vx = dir * HEALTH.knockX;
  // The default knockback is away from the gravity ground (local up): world-up
  // normally, world-down under flipped gravity, never into the surface stood on.
  const gs = p.gravSign === -1 ? -1 : 1;
  p.vy = opts.vy !== undefined ? opts.vy : -gs * HEALTH.knockY;
  p.jumping = false;
  p.wallLockT = 0.1;
  addHitstop(world, HEALTH.hitstop);
  world.effects.addShake(3);
  play('playerHit', { ev: 'hurt' });
  for (let i = 0; i < 10; i++) world.effects.particle(c.x, c.y, rand(-90, 90), rand(-110, 30), 0.35, pick(['#ff5fa0', '#ffffff', '#e0463c']), 200);
  track('damage', { room: run.roomId, cause, hp: run.hp, x: Math.round(c.x / TILE), y: Math.round(c.y / TILE), boss: !!(run.boss && run.boss.st.active) });
  if (run.hp <= 0) die(world, cause);
  return true;
}

// Environmental hazards cost 1 heart. Returns true when the hit landed (or a return started).
// Spikes (map tiles and metronome bands): hurt where you stand — knockback away from the spike
// and i-frames, no teleport back to the foothold. While i-frames run, standing on spikes costs
// nothing more (the escape window); still on them when they expire costs another heart, and a
// heart that reaches 0 is an ordinary death. A downward slash that just pogoed off these very
// spikes (hit.tile, the slash's terrainPogo flag) never hurts: the pogo already bounced you.
// Slag and pit falls: 1 heart and back to the last stable foothold (the room is not reset), or
// death at 0. I-frames never make these free — a fast repeat still costs its heart. Slag keeps
// the return because its pits are traps: in A8 and B14 the slag lies in a pit whose floor is a
// tile below the surface and whose lips are 4 tiles above that floor, past a single jump
// (3 tiles), and B14's pit is 18 tiles wide — a bounce alone can strand you in it.
function hazard(world, cause, hit = {}) {
  const run = world.works, p = world.player, c = center(p);
  if (run.fade) return false;
  if (cause === 'spikes') {
    if (hit.tile && world.sword && world.sword.slash && world.sword.slash.terrainPogo) return false;
    if (run.ui || (p.iframeT || 0) > 0 || p.invulnT > 0) return false; // the same gates as hurt()
    track('hazard', { room: run.roomId, cause, hp: run.hp - 1, x: Math.round(c.x / TILE), y: Math.round(c.y / TILE), boss: !!(run.boss && run.boss.st.active) });
    // Vertical spikes knock away from the spike box, toward the side the player is on:
    // the glyph alone points into a floating strip approached from its base side (a flipped
    // player rising into a ^ strip from below, say), while a simple gravity flip of the
    // glyph would break ceiling 'v' spikes under flipped gravity, which knock down correctly.
    // Side spikes keep hurt()'s gravSign-aware default (local up).
    let vy;
    if (hit.ch === '^' || hit.ch === 'v') {
      const dy = hit.cy !== undefined ? c.y - hit.cy : 0;
      vy = dy !== 0 ? Math.sign(dy) * HEALTH.knockY : (hit.ch === 'v' ? HEALTH.knockY : -HEALTH.knockY);
    }
    return hurt(world, 1, hit.cx !== undefined ? hit.cx : c.x, hit.cy !== undefined ? hit.cy : c.y, cause, { environmental: true, vy });
  }
  run.hp = Math.max(0, run.hp - 1);
  run.hits++;
  world.stats.hits++;
  play('playerHit', { ev: 'hazard' });
  world.effects.addShake(3);
  for (let i = 0; i < 12; i++) world.effects.particle(c.x, c.y, rand(-120, 120), rand(-140, 20), 0.4, pick(['#ffffff', cause === 'slag' ? '#ff8a3c' : '#c8c8d0']), 300);
  track('hazard', { room: run.roomId, cause, hp: run.hp, x: Math.round(c.x / TILE), y: Math.round(c.y / TILE), boss: !!(run.boss && run.boss.st.active) });
  track('damage', { room: run.roomId, cause, hp: run.hp, x: Math.round(c.x / TILE), y: Math.round(c.y / TILE), boss: !!(run.boss && run.boss.st.active) });
  if (run.hp <= 0) { die(world, cause); return true; }
  run.fade = {
    kind: 'hazard', t: 0, mid: HEALTH.hazardFreeze, end: HEALTH.hazardFreeze + 0.14,
    act() {
      const s = run.safe || run.entry;
      run.cradleTime = CRADLE_SETTLE_TIME; // a hazard return is a respawn
      endAbility(p);
      resetPlayer(p, s);
      settleTraps(world);
      resetSword(world);
      resetHook(world, run.hook, { refund: true }); // a hazard return is a respawn: the Hook is ready
      refillAirCharges(p);
      p.iframeT = HEALTH.hazardIframes;
      p.hurtT = 0;
      world.hostiles = [];
      snapCamera(world);
    },
  };
  return true;
}

function die(world, cause) {
  const run = world.works, p = world.player, c = center(p);
  run.deaths++;
  track('death', { room: run.roomId, cause, x: Math.round(c.x / TILE), y: Math.round(c.y / TILE), boss: run.boss ? run.boss.name : null });
  for (let i = 0; i < 24; i++) world.effects.particle(c.x, c.y, rand(-160, 160), rand(-200, 40), rand(0.3, 0.6), pick(['#5fb0ff', '#ffffff', '#ff5fa0']), 300);
  play('explosion', { ev: 'death' });
  run.fade = {
    kind: 'death', t: 0, mid: HEALTH.deathFreeze, end: HEALTH.deathFreeze + HEALTH.deathFadeIn, hide: true,
    act: () => {
      if (run.showMe) {
        openUi(world, { kind: 'showmeResult', won: false, target: run.showMe, time: run.time, hits: run.hits, sel: 0 });
      } else {
        respawnAtRest(world);
      }
    },
  };
  persist(run);
}

function respawnAtRest(world, keepHp = false) {
  const run = world.works;
  if (!keepHp) { run.hp = run.maxHp; run.shieldUsed = false; }
  const at = run.rest ? sanitize(run.rest, run.world, run.flags) : wakePoint(run.world);
  if (run.rest && at !== run.rest) run.rest = at; // rejected rest: respawn at (and keep) the wake point
  enterRoom(world, at.room, { spawn: at });
  run.hook.spent = 0;
  world.player.iframeT = HEALTH.entryIframes;
}

// R: return to the last rest (no heal, no death counted).
function retry(world) {
  const run = world.works;
  if (!run || run.fade || run.ui) return;
  track('retry', { room: run.roomId, hp: run.hp });
  run.fade = { kind: 'retry', t: 0, mid: 0.16, end: 0.32, hide: true, act: () => respawnAtRest(world, true) };
}

// --- modules ----------------------------------------------------------------------------
// Was this foe struck from below by an upward sword slash? Living (hp > 0 once the
// fodder one-shot in onEnemyHit has run), airborne, non-boss, mostly above the
// player, slash aimed mostly up. The upward sword dash reaches a flyer overhead, hits it, then carries
// the player on into it -- the dash invulnerability (0.125 s) expires before the dash
// (0.15 s) and its exit momentum, and no grace covered a big foe -- so the player
// took contact damage a few steps after a successful hit. Poised knockback on the foe
// (lift resisted, flyer AI braking/steering back) never separated them in time.
function hitFromBelow(world, e) {
  if (e.hp <= 0 || e.target || e.grounded) return false;
  const k = enemyKindDef(e.kind);
  if (!k || k.boss || e.boss) return false;
  const sl = world.sword && world.sword.slash;
  if (!sl || sl.dir.y >= -0.5) return false;
  const pc = center(world.player), ec = center(e), dy = pc.y - ec.y;
  return dy > 0 && dy >= Math.abs(pc.x - ec.x) * 0.5;
}

function onEnemyHit(world, e, amount, source) {
  const run = world.works;
  if (!run) return;
  e.lastHitBy = source; // for the kill record (js/works/playdata/observe.js)
  if (source === 'sword' && SWORD_RULES.oneShot && e.hp > 0 && smallFodder(e)) e.hp = 0;
  // Module stagger still stops small fodder; a poised big foe (3+ max HP) shrugs it off, so
  // even a staggered sword cannot cancel its telegraph or attack (js/entities/enemy.js).
  if (source === 'sword' && run.equipped.includes('edge') && !foePoised(e)) e.stunT = Math.max(e.stunT, MODULE_TUNING.swordStagger);
  else if (GUN_IDS.includes(source) && run.equipped.includes('gunjam') && !foePoised(e)) e.stunT = Math.max(e.stunT, MODULE_TUNING.gunStagger);
  // Struck from below (see hitFromBelow): the foe cannot hurt by contact for the grace,
  // and an airborne player bounces down/away from it instead of the upward dash (or the
  // jump that carried them up) driving them into it. A slash that kills needs neither:
  // the foe is already harmless, and the player passes through.
  if (source === 'sword' && hitFromBelow(world, e)) {
    e.swordSafeT = Math.max(e.swordSafeT || 0, SWORD_RULES.grace);
    const p = world.player;
    const ownMove = !p.ability || p.ability.kind === 'swordDash';
    if (p.ability && p.ability.kind === 'swordDash') endAbility(p);
    if (!p.grounded && ownMove) {
      const pc = center(p), ec = center(e), d = norm(pc.x - ec.x, pc.y - ec.y);
      p.vx = d.x * SWORD_RULES.underBounce;
      p.vy = d.y * SWORD_RULES.underBounce;
      p.jumping = false;
    }
  }
  if (run.boss && run.boss.impl.onHit) run.boss.impl.onHit(world, run.boss.st, e, amount, source);
}

export function equipModule(world, id) {
  const run = world.works;
  if (!run || !atRest(world)) return { ok: false, reason: 'Modules change only at a rest' };
  const v = canEquip(run.equipped, id, [...run.modules]);
  if (!v.ok) { play('dry', { ev: 'equip' }); return v; }
  run.equipped.push(id);
  play('swap');
  track('equip', { id, loadout: [...run.equipped] });
  persist(run);
  return v;
}
export function unequipModule(world, id) {
  const run = world.works;
  if (!run || !atRest(world)) return { ok: false, reason: 'Modules change only at a rest' };
  const i = run.equipped.indexOf(id);
  if (i < 0) return { ok: false, reason: 'Not fitted' };
  run.equipped.splice(i, 1);
  play('swap');
  track('unequip', { id, loadout: [...run.equipped] });
  persist(run);
  return { ok: true, reason: '' };
}
export const moduleState = world => {
  const run = world.works;
  return { capacity: CAPACITY, used: loadoutCost(run.equipped), owned: MODULE_IDS.filter(m => run.modules.has(m)), equipped: [...run.equipped] };
};
const atRest = world => !!(world.works.ui && world.works.ui.kind === 'rest');

// --- UI states (dialogue, rest, map, scene) ----------------------------------------------
export function openUi(world, ui) { world.works.ui = { t: 0, ...ui }; world.latched.clear(); }

// Typewriter (MV-04 play-test): a dialog line or a scene page appears letter by letter, with a soft
// tick. The first next-press shows the whole text at once; the press after that goes on.
export const TYPE_CPS = 42;                                 // letters per second
const TYPE_PAUSE = { '.': 0.2, '!': 0.2, '?': 0.2, ',': 0.07, ';': 0.1, ':': 0.1, '—': 0.1 };
export function typeText(ui) {
  if (!ui) return null;
  if (ui.kind === 'dialog') return String(ui.lines[Math.min(ui.line, ui.lines.length - 1)] || '');
  if (ui.kind === 'scene') { const p = ui.pages[Math.min(ui.page, ui.pages.length - 1)]; return String((p && p.text) || ''); }
  return null;
}
const typeKey = ui => (ui.kind === 'dialog' ? ui.line : ui.page);
// Letters of typeText(ui) on screen now (Infinity: everything, e.g. a UI state built without steps).
export function typeShown(ui) {
  const text = typeText(ui);
  if (text === null || ui.shown === undefined) return Infinity;
  return ui.typeAt === typeKey(ui) ? ui.shown : 0;
}
export function typeDone(ui) { const text = typeText(ui); return text === null || typeShown(ui) >= text.length; }
export function typeFinish(ui) { const text = typeText(ui); if (text === null) return; ui.typeAt = typeKey(ui); ui.shown = text.length; ui.typeWait = 0; }
export function typeStep(ui, dt) {
  const text = typeText(ui);
  if (text === null) return;
  if (ui.typeAt !== typeKey(ui) || ui.shown === undefined) { ui.typeAt = typeKey(ui); ui.shown = 0; ui.typeWait = 0; }
  let ticked = false;
  ui.typeWait -= dt;
  while (ui.typeWait <= 0 && ui.shown < text.length) {
    const ch = text[ui.shown++], nx = text[ui.shown];
    ui.typeWait += 1 / TYPE_CPS + (nx === undefined || nx === ' ' ? TYPE_PAUSE[ch] || 0 : 0);
    if (ch !== ' ' && !ticked && ui.shown % 3 === 1) { ticked = true; play('type'); }
  }
}
export function closeUi(world) {
  const run = world.works;
  const ui = run.ui;
  run.ui = null;
  // The press that closed the UI may still be held (a Mouse0 click-close is also held fire):
  // auto weapons must not fire on the next gameplay tick. needRepress holds them until the
  // trigger is released or freshly pressed (js/weapons/arsenal.js updateArsenal).
  if (world.arsenal) world.arsenal.needRepress = true;
  if (ui && ui.kind === 'rest') nextBanner(run, 0.3);
  if (ui && ui.kind === 'scene') { run.flags.add(`scene:${ui.id}`); if (ui.onDone) ui.onDone(); persist(run); }
}
function openScene(world, id) { openUi(world, { kind: 'scene', id, page: 0, pages: SCENES[id] }); }

function talk(world, npc) {
  const run = world.works, def = NPCS[npc.npc];
  if (!def) return;
  let lines = null;
  for (const r of def.react || []) {
    const key = `react:${npc.npc}:${r.flag}`;
    if (run.flags.has(r.flag) && !run.flags.has(key)) { run.flags.add(key); lines = r.lines; track('npc_react', { npc: npc.npc, flag: r.flag }); break; }
  }
  if (!lines) {
    const k = `met:${npc.npc}`, n = run.metCount || (run.metCount = {});
    const i = run.flags.has(k) ? 1 + ((n[npc.npc] = (n[npc.npc] || 0) + 1) - 1) % Math.max(1, def.talk.length - 1) : 0;
    run.flags.add(k);
    lines = def.talk[Math.min(i, def.talk.length - 1)];
  }
  play('swap', { ev: 'talk', npc: npc.npc });
  openUi(world, { kind: 'dialog', npc: npc.npc, name: def.name, lines, line: 0 });
  persist(run);
}

function rest(world, r) {
  const run = world.works, p = world.player;
  const fresh = !run.rests.has(r.id);
  run.rests.add(r.id);
  run.rest = { room: run.roomId, x: r.x, bottom: r.bottom, id: r.id };
  run.hp = run.maxHp;
  run.shieldUsed = false;
  resetHook(world, run.hook);
  run.hook.spent = 0;
  refillAirCharges(p);
  resetArsenal(world);
  play('checkpoint');
  track('rest', { room: run.roomId, fresh });
  persist(run);
  openUi(world, { kind: 'rest', room: run.roomId, fresh, sel: 0 });
}

function travel(world, to, kind) {
  const run = world.works;
  const dst = parseRoom(to), spot = dst.ents.find(e => e.type === kind);
  if (!spot) return;
  play('portal', { ev: 'travel', kind });
  track('travel', { from: run.roomId, to, kind });
  run.fade = { kind: 'travel', t: 0, mid: HEALTH.travelFade, end: HEALTH.travelFade * 2, hide: true, act: () => enterRoom(world, to, { at: { x: spot.x, bottom: spot.bottom } }) };
}

const near = (p, e, r = INTERACT_R) => Math.abs(p.x + p.w / 2 - e.x) <= r && p.y + p.h > e.bottom - 30 && p.y < e.bottom + 2;

// The interactable the player would use now (for the prompt and the 'interact' press).
function interactable(world) {
  const run = world.works, p = world.player, P = run.props;
  if (!P || !p.grounded) return null;
  for (const r of P.rests) if (near(p, r)) return { kind: 'rest', ent: r, label: 'Rest' };
  for (const n of P.npcs) if (near(p, n, 24)) return { kind: 'npc', ent: n, label: 'Talk' };
  for (const l of P.levers) if (near(p, l)) return { kind: 'lever', ent: l, label: l.on ? 'Lever (pulled)' : 'Pull lever' };
  for (const j of P.lifts) if (near(p, j, 22)) return { kind: 'lift', ent: j, label: run.flags.has('lift:C7') ? 'Ride lift' : 'Lift (locked)' };
  for (const u of P.hatches) if (near(p, u)) return { kind: 'hatch', ent: u, label: 'Crawl through the arch' };
  for (const i of P.lore) if (near(p, i)) return { kind: 'lore', ent: i, label: 'Read' };
  return null;
}

function interact(world, it) {
  const run = world.works;
  if (it.kind === 'rest') rest(world, it.ent);
  else if (it.kind === 'npc') talk(world, it.ent);
  else if (it.kind === 'lever') {
    if (it.ent.on) { play('dry', { ev: 'lever' }); return; }
    it.ent.on = true;
    play('explosion', { ev: 'lever' });
    world.effects.addShake(2);
    // A lever may carry several flags (C7: the lift key and the C2 shutter): all levers in the
    // room with unset flags are pulled together only if they share the spot; each flag is its own.
    setFlag(world, it.ent.flag);
    for (const o of run.props.levers) if (!o.on && Math.abs(o.x - it.ent.x) < 24 && Math.abs(o.bottom - it.ent.bottom) < 4) { o.on = true; setFlag(world, o.flag); }
  } else if (it.kind === 'lift') {
    if (!run.flags.has('lift:C7')) { play('dry', { ev: 'lift' }); banner(run, 'LIFT LOCKED', 'Its key is a lever at the Archive Gate, top of the C district. Pull it there and the lift runs', 4); track('blocked', { room: run.roomId, what: 'lift' }); return; }
    travel(world, it.ent.to, 'lift');
  } else if (it.kind === 'hatch') travel(world, it.ent.to, 'hatch');
  else if (it.kind === 'lore') openUi(world, { kind: 'dialog', name: 'Plate', lines: [LORE[it.ent.lore] || it.ent.lore], line: 0, lore: true });
}

function collect(world, pk) {
  const run = world.works;
  pk.taken = true;
  run.taken.add(pk.id);
  play('pickup', { gun: pk.gun, module: pk.module, item: pk.item });
  world.effects.addShake(2);
  if (pk.gun) {
    if (!run.guns.has(pk.gun)) {
      run.guns.add(pk.gun);
      giveWeapon(world, pk.gun);
      run.flags.add(`gun:${pk.gun}`);
      banner(run, `${BY_ID[pk.gun].name.toUpperCase()} FOUND`, GUN_TEXT[pk.gun], 5);
    }
  } else if (pk.module) {
    run.modules.add(pk.module);
    run.flags.add(`module:${pk.module}`);
    const m = MODULES[pk.module];
    banner(run, `MODULE: ${m.name.toUpperCase()}`, `Cost ${m.cost}. Fit it at a rest. ${m.text}`, 5);
  } else if (pk.item === 'vessel') {
    // A heart piece: three of them make one new heart.
    run.pieces += 1;
    const have = run.pieces % PIECES_PER_HEART || PIECES_PER_HEART, whole = have === PIECES_PER_HEART;
    if (whole) {
      run.maxHp += 1;
      run.hp = run.maxHp;
      banner(run, 'A NEW HEART', `Three pieces join. The frame holds one more blow. Health ${run.maxHp}`, 4.5);
    } else {
      run.hp = Math.min(run.maxHp, run.hp + 1);
      const left = PIECES_PER_HEART - have;
      banner(run, 'HEART PIECE', `${have} of ${PIECES_PER_HEART}. ${left === 1 ? 'One more piece makes' : `${left} more pieces make`} a new heart.`, 4);
    }
    run.banner.pieces = have;
    run.pieceFx = { t: 0, have, whole };
  } else if (pk.item === 'hook') {
    run.hook.owned = true;
    run.hook.spent = 0;
    run.flags.add('hook');
    banner(run, 'THE HOOK', 'Right click / B: latch to stone and be pulled. One latch per jump; land to recover', 6);
    nextBanner(run, 0.5);
  }
  track('pickup', { room: run.roomId, item: pk.item, t: +run.time.toFixed(1) });
  if (pk.module) track('module', { id: pk.module });
  persist(run);
}

// Touching a Goal (F) ends a separate-map run: the map is marked complete in its own save (its
// best time kept), and the results screen opens. A play-test (run.dev) shows the same screen
// but saves nothing (persist already refuses dev runs).
function finishGoal(world) {
  const run = world.works;
  if (!run || run.ui || run.toTitle) return; // once: not again while the results close
  const w = WORLDS[worldIdOf(run.world)];
  if (w.id === 'main') return;
  const rooms = w.rooms.filter(id => run.visited.has(id)).length;
  run.complete = true;
  if (!run.dev) run.bestTime = run.bestTime == null || run.time < run.bestTime ? run.time : run.bestTime;
  track('map_finish', { map: w.id, time: +run.time.toFixed(2), deaths: run.deaths, rooms, total: w.rooms.length, dev: run.dev });
  play('checkpoint');
  persist(run);
  openUi(world, { kind: 'finished', map: w.id, name: w.name, time: run.time, deaths: run.deaths, rooms, total: w.rooms.length, bestTime: run.bestTime });
}

const GUN_TEXT = {
  pistol: 'Kicks you away from your aim. Shoot the floor mid-jump to climb',
  machinegun: 'Hold to fire. The stream holds you up and pushes you along',
  rpg: 'A blast below you throws you high. Heavy, slow to ready',
  sniper: 'One shot, a long hard shove the other way',
};

// --- per-step hooks ----------------------------------------------------------------------
function hold(world, input, dt) {
  const run = world.works;
  // A banner waits behind a scene (the first room's card follows the awakening scene).
  if (run.pieceFx && (run.pieceFx.t += dt) > PIECE_FX_TIME) run.pieceFx = null;
  if (run.banner && !(run.ui && run.ui.kind === 'scene')) { run.banner.t -= dt; if (run.banner.t <= 0) run.banner = null; }
  if (run.nextUp && !run.banner && !run.ui && !run.fade && (run.nextUp.wait -= dt) <= 0) { banner(run, run.nextUp.title, run.nextUp.sub, 5); run.nextUp = null; }
  if (run.ui) {
    run.ui.t += dt;
    typeStep(run.ui, dt);
    uiInput(world, input);
    return true;
  }
  const f = run.fade;
  if (!f) {
    if (input.pressed('map')) { openUi(world, { kind: 'map' }); return true; }
    return false;
  }
  f.t += dt;
  world.effects.update(dt);
  if (!f.done && f.t >= f.mid) { f.done = true; f.act(); }
  if (f.t >= f.end) run.fade = null;
  return true;
}

// Default UI input (js/works/view/ui.js may replace a kind's handler through UI_INPUT).
export const UI_INPUT = {
  dialog(world, ui, input) {
    if (input.pressed('back')) { closeUi(world); return; }
    if (input.pressed('interact') || input.pressed('jump') || input.pressed('confirm')) {
      if (!typeDone(ui)) { typeFinish(ui); return; }
      ui.line++;
      if (ui.line >= ui.lines.length || input.pressed('back')) closeUi(world);
    }
  },
  scene(world, ui, input) {
    if (input.pressed('back') || input.pressed('menu')) { closeUi(world); return; } // skip
    const page = ui.pages[ui.page];
    if (page && page.choice) {
      if (input.pressed('up') || input.pressed('left')) ui.choice = 0;
      if (input.pressed('down') || input.pressed('right')) ui.choice = 1;
    }
    if (input.pressed('interact') || input.pressed('jump') || input.pressed('confirm')) {
      if (!typeDone(ui)) { typeFinish(ui); return; }
      if (page && page.choice) { world.works.flags.add(`ending:${ui.choice || 0}`); track('ending_choice', { choice: ui.choice || 0 }); }
      ui.page++;
      if (ui.page >= ui.pages.length) closeUi(world);
    }
  },
  map(world, ui, input) {
    if (input.pressed('map') || input.pressed('back') || input.pressed('interact')) closeUi(world);
  },
  finished(world, ui, input) {
    // Enter (confirm) goes back to the title; js/main.js carries the run there.
    if (input.pressed('confirm') || input.pressed('interact') || input.pressed('jump')) { world.works.toTitle = true; closeUi(world); }
  },
  rest(world, ui, input) {
    const opts = restOptions(world);
    if (input.pressed('up')) ui.sel = (ui.sel + opts.length - 1) % opts.length;
    if (input.pressed('down')) ui.sel = (ui.sel + 1) % opts.length;
    if (input.pressed('back')) { closeUi(world); return; }
    if (input.pressed('jump') || input.pressed('confirm')) {
      const o = opts[ui.sel];
      if (o.kind === 'leave') closeUi(world);
      else if (o.kind === 'map') openUi(world, { kind: 'map', back: { ...ui } });
      else if (o.kind === 'module') {
        const r = run(world).equipped.includes(o.id) ? unequipModule(world, o.id) : equipModule(world, o.id);
        ui.msg = r.ok ? '' : r.reason;
        ui.msgT = 2;
      }
    }
  },
};
const run = world => world.works;
export function restOptions(world) {
  const r = world.works;
  return [
    ...MODULE_IDS.filter(m => r.modules.has(m)).map(id => ({ kind: 'module', id, on: r.equipped.includes(id), ...MODULES[id] })),
    { kind: 'map', name: 'Map' },
    { kind: 'leave', name: 'Rise' },
  ];
}

function uiInput(world, input) {
  const run = world.works, ui = run.ui;
  if (ui.t < 0.12) return; // the press that opened it never closes it
  const h = UI_INPUT[ui.kind];
  if (h) h(world, ui, input);
  if (ui.msgT) ui.msgT = Math.max(0, ui.msgT - 1 / 120);
  // A map opened from the rest menu returns to it.
  if (!run.ui && ui.kind === 'map' && ui.back) run.ui = ui.back;
}

function beforeMove(world, input, dt) {
  const run = world.works;
  updateHookInput(world, run.hook, input, dt, track);
  run.prompt = interactable(world);
  if (run.prompt && input.pressed('interact')) interact(world, run.prompt);
}

function touches(p, x, bottom, w, h) {
  return p.x < x + w / 2 && p.x + p.w > x - w / 2 && p.y < bottom && p.y + p.h > bottom - h;
}
// Crossing an opening's wall tile (past its middle) moves to the neighbour.
function crossedDoor(world) {
  const run = world.works, info = run.info, p = world.player, c = center(p);
  if (run.boss && run.boss.st.active && !run.boss.impl.defeated(run.boss.st)) return false;
  for (const d of info.doors) {
    const vert = d.side === 'L' || d.side === 'R';
    const along = vert ? (p.y + p.h - 1) / TILE : c.x / TILE;
    if (along < d.a - 0.5 || along > d.b + 1.5) continue;
    const mid = (d.wall + 0.5) * TILE;
    const crossed = d.side === 'L' ? c.x < mid : d.side === 'R' ? c.x > mid : d.side === 'T' ? c.y < mid : c.y > mid;
    if (!crossed) continue;
    const dst = parseRoom(d.to);
    enterRoom(world, d.to, { door: { from: info, door: dst.links[info.id] } });
    return true;
  }
  return false;
}

// Scratch actor list for updateCrumbles, refilled each step (the callee only reads it
// synchronously): avoids a filter + spread allocation pair at 120 steps/s.
const crumbleActors = [];

function afterMove(world, dt) {
  const run = world.works, p = world.player, level = world.level;
  run.time += dt;
  const prevRoomT = run.roomT;
  run.roomT += dt;
  advanceCradle(run, dt); // active play only: hold (UI / fade) and hitstop never reach here
  if (run.roomId === 'A2' && crossedSortingJam(prevRoomT, run.roomT)) play('dry', { ev: 'sorting-jam' });
  p.iframeT = Math.max(0, (p.iframeT || 0) - dt);
  const cx = p.x + p.w / 2; // player centre, inlined: afterMove runs every step
  if (crossedDoor(world)) return;
  if (p.y > level.height + 8) { hazard(world, 'pit'); return; }
  const sl = world.sword.slash;
  if (sl) {
    if (!sl.terrainPogo && sl.dir.y > SWORD.pogoAimY && !p.grounded) {
      const pv = { x: cx, y: p.y + 6 };
      for (const s of level.spikes) {
        if (s.ch !== '^') continue;
        const qx = Math.max(s.x, Math.min(pv.x, s.x + s.w)), qy = Math.max(s.y, Math.min(pv.y, s.y + s.h));
        if (inSlashArc(world, qx, qy, 2)) { terrainPogo(world); world.stats.spikePogos = (world.stats.spikePogos || 0) + 1; break; }
      }
    }
    if (level.cracked.length && sl.t < 0.1) {
      for (const w of level.cracked) {
        if (w.broken || w.reinforced) continue;
        const qx = Math.max(w.c * TILE, Math.min(cx, w.c * TILE + TILE)), qy = Math.max(w.r * TILE, Math.min(p.y + 6, w.r * TILE + TILE));
        if (inSlashArc(world, qx, qy, 1)) level.breakWall(w);
      }
    }
  }
  if (run.traps) {
    updateTraps(world, dt, (x, y, pad) => inSlashArc(world, x, y, pad));
    const th = trapHazardHit(world);
    if (th && hazard(world, th.cause, th)) return;
  }
  if (p.gravSign === -1 && p.y + p.h < -8) { hazard(world, 'pit'); return; }
  const hz = level.hazardHit(p.x + 1, p.y + 2, p.w - 2, p.h - 2);
  if (hz) {
    hz.tile = true;
    if (hazard(world, hz.cause, hz)) return;
  }
  if (p.grounded || p.touchL || p.touchR) level.touchCrumbles(p);
  crumbleActors.length = 0;
  crumbleActors.push(p);
  for (const e of world.enemies) if (!e.dead) crumbleActors.push(e);
  level.updateCrumbles(dt, crumbleActors);
  if (level.dirty) level.bake();
  // Stable foothold: plain stone under both feet and FOOT_MARGIN beyond them (never the very lip of
  // a pit), no hazard around, no contact foe close.
  if (p.grounded && level.firmUnder({ x: p.x - FOOT_MARGIN, y: p.y, w: p.w + 2 * FOOT_MARGIN, h: p.h }) && !level.hazardAt(p.x - 8, p.y - 4, p.w + 16, p.h + 10) && !(run.traps && trapUnsafe(world))) {
    const cy = p.y + p.h / 2;
    const close = world.enemies.some(e => foeHurts(e) && Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy) < SAFE_CLEAR);
    if (!close) run.safe = { x: cx, bottom: p.y + p.h };
  }
}

const busy = world => !!world.works.fade || !!world.works.ui;

// A killing blow that has landed counts even when the player dies on the same step: the
// death fade must not skip recording the defeat (the respawn rebuilds the room, and only
// this flag keeps the rebuilt boss defeated). Called from the boss block below and from
// both fade early-returns in afterStep (a fade set by this step's contact loop, or already
// set by a hostile/enemy update earlier in the step).
function noteBossDefeat(world) {
  const run = world.works, B = run.boss;
  if (!B || !B.impl.defeated(B.st) || run.flags.has(B.flag)) return;
  run.flags.add(B.flag);
  track('boss_defeat', { boss: B.name, attempt: run.attempt, hp: run.hp });
  banner(run, B.impl.title || 'DEFEATED', B.impl.subtitle || '', 4);
  world.level.setGates(true);
  persist(run);
  // The Registrar in its own hall ends the game; one in a room from the editor is just a fight.
  const ending = B.name === 'registrar' && !B.custom;
  if (!ending) nextBanner(run, 0.5);
  if (ending) {
    run.complete = true;
    persist(run);
    openScene(world, 'registrar');
  }
}

function afterStep(world, dt) {
  if (world.podLaunch) { world.podLaunch(); world.podLaunch = null; }
  const run = world.works, p = world.player;
  noteKills(world);
  updateHookWorld(world, run.hook, dt, track);
  if (run.ui || !run.info) return;
  if (run.fade) { noteBossDefeat(world); return; }
  // 1v1 arena victory check (only when launched from the 1v1 menu with run.showMe set).
  if (run.showMe) {
    const won = run.boss
      ? run.boss.impl.defeated(run.boss.st)
      : (world.enemies.length > 0 && world.enemies.every(e => e.dead));
    if (won) {
      run.showMeWinT = (run.showMeWinT || 0) + dt;
      if (run.showMeWinT >= 0.55) {
        openUi(world, { kind: 'showmeResult', won: true, target: run.showMe, time: run.time, hits: run.hits, sel: 0 });
        return;
      }
    }
  }
  // Deflection modules (read the shared stats counter: no change to the sword).
  const d = world.stats.deflects || 0;
  if (run.lastDeflects !== undefined && d > run.lastDeflects) {
    if (run.equipped.includes('haste')) {
      const a = world.arsenal;
      for (const id of Object.keys(a.cd)) a.cd[id] = Math.max(0, a.cd[id] - MODULE_TUNING.hasteCut);
      a.cooldown = Math.max(0, a.cooldown - MODULE_TUNING.hasteCut);
    }
    if (run.equipped.includes('ring')) { run.ringFlash = 0.25; world.effects.addShake(1.5); }
  }
  run.lastDeflects = d;
  if (run.ringFlash) run.ringFlash = Math.max(0, run.ringFlash - dt);
  const slash = world.sword && world.sword.slash;
  const pHurt = playerHurtBoxes(p, world);
  for (const e of world.enemies) {
    if (slash && slash.hit.has(e) && smallFodder(e)) e.swordSafeT = SWORD_RULES.grace; // fodder refresh (under-hits set theirs in onEnemyHit)
    if (e.swordSafeT > 0) { e.swordSafeT -= dt; continue; }
    if (!foeHurts(e)) continue;
    const atk = attackBoxes(e, world);
    if (atk.length && boxesOverlap(pHurt, atk, 0)) {
      const c = center(e);
      if (hurt(world, e.damage || 1, c.x, c.y, e.kind)) break;
    }
  }
  if (run.fade) { noteBossDefeat(world); return; }
  const bossLocked = run.boss && !run.flags.has(run.boss.flag);
  if (run.trial) updateTrial(world, run.trial, dt);
  for (const pk of run.props.pickups) {
    if (pk.taken || (bossLocked && (pk.gun || pk.item === 'vessel')) || (trialLocked(run) && (pk.gun || pk.module))) continue; // a boss or trial room's reward appears after victory
    if (touches(p, pk.x, pk.bottom - 4, TOUCH, TOUCH + 8)) collect(world, pk);
  }
  if (run.world && run.world !== 'main') for (const gt of run.props.goals || []) {
    if (touches(p, gt.x, gt.bottom, TOUCH + 8, TILE + 16)) { finishGoal(world); break; }
  }
  // Keep a hovering boss in frame while its attempt runs (js/render/camera.js applyFocus).
  world.camFocus = run.boss && run.boss.st.active && !run.boss.impl.defeated(run.boss.st) && Number.isFinite(run.boss.st.cy)
    ? { x: run.boss.st.cx, y: run.boss.st.cy } : null;
  if (run.boss) {
    const B = run.boss, st = B.st;
    const wasActive = !!st.active;
    B.impl.update(world, st, dt);
    if (st.active && !wasActive) { run.attempt++; track('boss_start', { boss: B.name, attempt: run.attempt }); }
    world.level.setGates(!(st.active && !B.impl.defeated(st)), [p, ...world.enemies.filter(e => !e.dead)]);
    // Once the gates are shut for this attempt, the hazard foothold must be inside the arena.
    if (st.active && !world.level.gatesOpen && run.arenaChecked !== run.attempt) { run.arenaChecked = run.attempt; arenaFoothold(world); }
    noteBossDefeat(world);
  }
}

// --- trials -------------------------------------------------------------------------------------
// An optional room that shuts behind the player (its 'G' gate) once they are past `inside` (tile
// column the body center must be left of) and sends waves of foes; the room's gun and module
// appear when the last wave falls. A death ends the attempt (the room resets on the next visit).
// Foes come in at `spots` (tile cells in open air), never on top of the player.
export const TRIALS = {
  A8: {
    inside: 41,
    spots: [[12, 6], [30, 5], [38, 8], [27, 9], [14, 9], [35, 3], [6, 9], [22, 6]],
    waves: [[['wk_tracker', 3]], [['wk_flayer', 2], ['wk_tracker', 1]], [['wk_flayer', 2], ['wk_tracker', 2]]],
  },
};
export const trialLocked = (run) => !!(run.trial && !run.flags.has(`trial:${run.trial.id}`));

function spawnWave(world, st) {
  const p = world.player, pc = center(p), wave = st.def.waves[st.wave];
  const spots = st.def.spots.map(([c, r]) => ({ x: c * TILE + TILE / 2, y: (r + 1) * TILE }))
    .filter(s => Math.hypot(s.x - pc.x, s.y - pc.y) > 120);
  let i = st.wave * 3;
  for (const [kind, n] of wave) for (let k = 0; k < n; k++) {
    const s = spots[i++ % spots.length];
    const e = addPart(world, kind, s.x, s.y);
    e.trialAdd = st;
    burst(world, s.x, s.y - 8, 12, ['#ff5fa0', '#ffffff'], 90, 0.4);
  }
  play('portal');
}

function updateTrial(world, st, dt) {
  const run = world.works, p = world.player, level = world.level;
  if (run.flags.has(`trial:${st.id}`)) return;
  if (!st.active) {
    if (center(p).x >= st.def.inside * TILE) return;
    if (!level.setGates(false, [p, ...world.enemies.filter(e => !e.dead)])) return;
    st.active = true;
    st.wave = -1;
    st.t = 0.9;
    run.attempt++;
    arenaFoothold(world);
    track('trial_start', { room: st.id, attempt: run.attempt });
    banner(run, 'TRIAL', `The way out is shut. ${st.def.waves.length} waves`, 2.2);
    return;
  }
  // Trial foes hunt: their home (the leash anchor of trackers and flayers) follows the player, so
  // none idles out of reach over the pits and stalls the wave.
  const pc = center(p);
  for (const e of world.enemies) {
    if (e.trialAdd !== st) continue;
    if (e.dead) e.respawnT = Infinity;
    else if ('homeX' in e) { e.homeX = pc.x - e.w / 2; e.homeY = pc.y - 40; }
  }
  if (world.enemies.some(e => e.trialAdd === st && !e.dead)) return;
  st.t -= dt;
  if (st.t > 0) return;
  if (st.wave + 1 < st.def.waves.length) {
    st.wave++;
    st.t = 1.2;
    if (st.wave > 0) banner(run, `WAVE ${st.wave + 1}`, `of ${st.def.waves.length}`, 1.4);
    spawnWave(world, st);
    return;
  }
  run.flags.add(`trial:${st.id}`);
  level.setGates(true);
  track('trial_clear', { room: st.id, attempt: run.attempt, hp: run.hp });
  banner(run, 'TRIAL CLEARED', 'The bin gives up what it kept', 3);
  play('checkpoint');
  persist(run);
}

// A boss attempt that began mid-air (no landing inside yet) would leave the last foothold outside
// the closed gates: a hazard return there is a softlock (doors stay locked while the fight runs).
// Keep the foothold if the player's open region (gates closed) still reaches it, else take the
// nearest stone floor in that region that is clear of hazards.
function arenaFoothold(world) {
  const run = world.works, level = world.level, p = world.player, c = center(p);
  const cols = level.cols, rows = level.rows, open = (cc, rr) => cc >= 0 && rr >= 0 && cc < cols && rr < rows && !level.solid[rr * cols + cc];
  const c0 = Math.floor(c.x / TILE), r0 = Math.floor(c.y / TILE);
  if (!open(c0, r0)) return;
  const seen = new Uint8Array(cols * rows), stack = [r0 * cols + c0];
  seen[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop(), cc = i % cols, rr = (i - cc) / cols;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = cc + dc, nr = rr + dr, j = nr * cols + nc;
      if (open(nc, nr) && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
  }
  const s = run.safe, sc = s && Math.floor(s.x / TILE), sr = s && Math.floor((s.bottom - 1) / TILE);
  if (s && open(sc, sr) && seen[sr * cols + sc]) return;
  let best = null, bestD = Infinity;
  for (let r = 1; r < rows - 1; r++) for (let cc = 0; cc < cols; cc++) {
    if (!seen[r * cols + cc] || !open(cc, r - 1) || level.kindAt(cc, r + 1) !== T.SOLID) continue;
    const x = cc * TILE + TILE / 2, bottom = (r + 1) * TILE;
    if (level.hazardAt(x - p.w / 2 - 8, bottom - p.h - 4, p.w + 16, p.h + 4)) continue;
    const d = Math.hypot(x - c.x, bottom - (p.y + p.h));
    if (d < bestD) { bestD = d; best = { x, bottom }; }
  }
  if (best) run.safe = best;
}

// Developer room select (debug overlay only; never saved). owned: { guns, hook, modules } grant.
export function devEnterRoom(world, id, key = null, grant = null) {
  const run = world.works, info = parseRoom(id);
  if (!run || !info) return;
  run.dev = true;
  run.flags.add('dev');
  run.world = ROOMS[id] ? ROOMS[id].world : run.world; // a play-test runs on the room's own map
  track('dev_room', { room: id, key });
  if (grant) {
    if (grant.guns) { run.guns = new Set(grant.guns.filter(w => WEAPON_IDS.has(w))); world.arsenal = createArsenal(world.player, [...run.guns]); }
    if (grant.hook !== undefined) run.hook.owned = !!grant.hook;
    if (grant.flags) for (const f of grant.flags) run.flags.add(f);
  }
  const sp = (key && entrySpawn(info, key)) || info.spawn || info.doors.map(d => entrySpawn(info, d.to)).find(Boolean) || { x: info.cols * TILE / 2, bottom: (info.rows - 1) * TILE };
  run.rest = { room: id, x: sp.x, bottom: sp.bottom, id: null };
  // Only an untouched fresh A1 run keeps cradle 0; any other placement settles it.
  enterRoom(world, id, { spawn: sp, freshCradle: id === START_ROOM && run.cradleTime === 0 });
}

export const MODE = {
  id: 'works',
  hold, beforeMove, afterMove, busy, afterStep,
  retry,
  leave: leaveWorks,
  flagDev(world) { if (world.works) { world.works.flags.add('dev'); } },
};

export { clearSave as clearWorksSave, ROOMS as WORKS_ROOMS };
