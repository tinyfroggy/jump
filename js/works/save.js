// The Unending Works: progress save. One record per map: 'jump.works.v1' for The Unending Works
// (namespaced by js/core/storage.js), 'jump.works.v1@<map>' for each of the editors' separate maps;
// written atomically (ssetJson: staged copy first). Anything malformed is dropped field by field,
// so a corrupt or edited save can never break startup or grant duplicate rewards.
//
// loadSaveState says how the record fared: 'ok', 'absent', 'invalid' (present but unusable),
// 'unavailable' (storage could not be read) or 'unsupported' (a newer version's record, copied
// to a backup key before anything may overwrite it). Callers that overwrite on load (Continue)
// must treat 'unavailable'/'unsupported' as "do not touch the stored record".
import { sget, sgetJsonState, ssetJson, sset, sremove, storageToken } from '../core/storage.js';
import { MODULES, CAPACITY } from './abilities/modules.js';
export const SAVE_KEY = 'jump.works.v1';
export const saveKey = (world = 'main') => (world && world !== 'main' ? `${SAVE_KEY}@${world}` : SAVE_KEY);
const VERSION = 1;

// The exact tuple of a rest record this world can mint (S7-1): room, position and id.
// save.js (validateSave) and run.js (collectIds) must agree on the encoding, so it lives here.
export const restSpotKey = r => `${r.room}|${r.x}|${r.bottom}|${typeof r.id === 'string' ? r.id : ''}`;
const strList = v => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string'))] : [];
const num = (v, min = 0) => typeof v === 'number' && Number.isFinite(v) && v >= min;
// Every number the validated save keeps must survive JSON unchanged (GAMEPLAY-2): NaN and
// ±Infinity are refused by num/int, and -0 (which JSON writes as 0) becomes 0 here, so
// loadSave(writeSave(validateSave(x))) is deep-equal to validateSave(x).
const z = v => (v === 0 ? 0 : v);
const int = v => Number.isInteger(v) && v >= 0 ? z(v) : 0;
const inSet = (set, x) => !set || typeof set.has !== 'function' || set.has(x);

// A flag whose shape names a room or a boss must name one this world has: boss:<name> (or the
// exact per-room form boss:<name>@<room> when the world supplies its boss flags), and
// trial|shutter|ladder|lift|wall|kill:<room>… . When the world supplies its exact mintable
// flags (mintedFlags, S6-5 — every flag one of its levers, trials, cracked walls or foes can
// actually mint), those shapes must match one exactly: a room-shaped instance this world
// never mints (trial:A1 in a room with no trial, wall:B1:999,999) grants progress no event
// ever earned. A hand-edited flag the world *does* mint is the client-side save contract
// (the same trust as a forged boss:<name>) and is kept. Every other flag shape is kept
// untouched — losing real progress to an over-strict check is worse than honouring an odd flag.
function flagOk(f, rooms, bosses, bossFlags, mintedFlags) {
  if (f.startsWith('boss:')) {
    if (bossFlags) return inSet(bossFlags, f);
    if (!bosses) return true; // the caller supplied no boss information: keep it
    const m = f.match(/^boss:([^@]+?)(?:@(.+))?$/);
    if (!m || !bosses.has(m[1])) return false;
    return !m[2] || inSet(rooms, m[2]);
  }
  const m = f.match(/^(trial|shutter|ladder|lift|wall|kill):([^:]*)(?::[\s\S]*)?$/);
  if (m) {
    if (mintedFlags && typeof mintedFlags.has === 'function') return mintedFlags.has(f);
    return inSet(rooms, m[2]);
  }
  return true;
}

// rooms / weapons / modules: Sets of valid ids. pickups (the world's real pickup ids), bosses
// (its boss names), bossFlags (its exact boss flags), restSpots (the exact rest tuples it
// can mint, S7-1) and restOf (room -> its real rest, to heal a moved rest) are optional:
// when one is not passed (older callers and tests) the matching check is skipped rather
// than dropping progress.
export function validateSave(d, ids = {}) {
  if (!d || typeof d !== 'object' || d.v !== VERSION) return null;
  const { rooms, weapons, modules, pickups, bosses, bossFlags, mintedFlags, restSpots, restOf } = ids || {};
  const rest0 = d.rest && typeof d.rest === 'object' && inSet(rooms, d.rest.room) && num(d.rest.x) && num(d.rest.bottom)
    ? { room: d.rest.room, x: z(d.rest.x), bottom: z(d.rest.bottom), id: typeof d.rest.id === 'string' ? d.rest.id : null } : null;
  // S7-1: a rest on any safe floor teleports past every lock, so (like the minted flags and
  // vessel ids above) the record must be one this world can mint — a real rest entity's exact
  // tuple (or its legacy id-less shape), or the wake point sanitize itself mints. Anything
  // else heals to the wake point on load (rest: null makes startWorks wake there).
  // A record that names its room's real rest (by id, or the legacy id-less shape) at a
  // position that is no longer the rest's (a room edit moved it) is kept and moved to where
  // the rest stands now, so moving a rest never sends the players who rested there back to
  // the start. It can only ever name a rest this world mints, so it opens no new spot.
  const real = rest0 && restOf instanceof Map ? restOf.get(rest0.room) : null;
  const rest = !rest0 ? null
    : inSet(restSpots, restSpotKey(rest0)) ? rest0
    : real && (rest0.id === null || rest0.id === real.id) ? { room: rest0.room, x: real.x, bottom: real.bottom, id: real.id }
    : null;
  const modulesOwned = strList(d.modules).filter(m => inSet(modules, m));
  // Owned, unique and within capacity (a hand-edited save never fits more than the capacity).
  let used = 0;
  const equipped = strList(d.equipped).filter(m => {
    // Own-property check (S5-6): '__proto__'/'constructor' name inherited values, not modules.
    const mod = Object.hasOwn(MODULES, m) ? MODULES[m] : null;
    if (!modulesOwned.includes(m) || !mod || used + mod.cost > CAPACITY) return false;
    used += mod.cost;
    return true;
  });
  const guns = strList(d.guns).filter(w => inSet(weapons, w));
  const hook = d.hook === true;
  // taken[] reconciled with ownership: an entry for a reward that is not owned would hide its
  // pickup forever, and a missing entry would let an owned reward be collected again. Vessel
  // pieces count only when they are real pickups of this world (when the set is supplied).
  const taken = strList(d.taken).filter(t => {
    if (t === 'hook') return hook;
    if (t.startsWith('gun:')) return guns.includes(t.slice(4));
    if (t.startsWith('module:')) return modulesOwned.includes(t.slice(7));
    if (t.startsWith('vessel:')) return inSet(pickups, t);
    return true;
  });
  for (const g of guns) { const id = `gun:${g}`; if (!taken.includes(id)) taken.push(id); }
  for (const m of modulesOwned) { const id = `module:${m}`; if (!taken.includes(id)) taken.push(id); }
  if (hook && !taken.includes('hook')) taken.push('hook');
  const flags = strList(d.flags).filter(f => flagOk(f, rooms, bosses, bossFlags, mintedFlags));
  // Cross-field invariants (each of these is minted together with its cause, never alone):
  // on the main map `complete` only comes with the Registrar flag (a separate map mints it
  // at its Goal, and its bossFlags carry no exact 'boss:registrar'); `bestTime` only comes
  // with `complete` on a separate map (minted together in finishGoal, which returns early
  // on the main world); `shieldUsed` only with the plate fitted
  // (it is set by the plate absorbing a hit, and refitted only at a rest, which recharges it).
  let complete = d.complete === true;
  const mainWorld = !!(bossFlags && typeof bossFlags.has === 'function' && bossFlags.has('boss:registrar'));
  if (complete && mainWorld && !flags.includes('boss:registrar')) complete = false;
  // `bestTime` is minted only at a separate map's Goal (finishGoal returns early on the main
  // world), so on the main world it is never legitimate and is dropped (S6-5). Blind
  // callers (no bossFlags, so mainWorld is unknown) keep current behaviour.
  const bestTime = complete && !mainWorld && num(d.bestTime) && d.bestTime > 0 ? d.bestTime : null;
  const shieldUsed = d.shieldUsed === true && equipped.includes('plate');
  return {
    v: VERSION,
    rest,
    guns,
    hook,
    modules: modulesOwned,
    equipped,
    taken,
    flags,
    visited: strList(d.visited).filter(r => inSet(rooms, r)),
    // Activated rest ids and seen exits naming rooms of this world (unknown shapes kept).
    rests: strList(d.rests).filter(r => {
      const m = r.match(/^rest:([^:]+)$/);
      return !m || inSet(rooms, m[1]);
    }),
    seenExits: strList(d.seenExits).filter(e => {
      const m = e.match(/^([^>]+)>([^>]+)$/);
      return !m || (inSet(rooms, m[1]) && inSet(rooms, m[2]));
    }),
    time: num(d.time) ? z(d.time) : 0,
    deaths: int(d.deaths),
    hits: int(d.hits),
    shieldUsed,
    complete,
    bestTime, // fastest finish of a separate map (its Goal tile)
  };
}

const isVersionedRecord = v => !!v && typeof v === 'object' && !Array.isArray(v) && 'v' in v;

// Copies an unsupported-version record to a backup key before anything clears or overwrites
// it, once per distinct record — but the memo is only a shortcut: the backup slot is re-read
// and must still hold the record, or it is rewritten. Returns true when every such record is
// backed up (or already was), false when a backup write failed — the record is then NOT
// marked done, so the next call retries — and null when there is nothing unsupported to
// preserve. Both slots are scanned (main, then stage): a complete newer stage copy left by
// an interrupted write must be backed up even while a valid main record is the one that
// loads. The two slots get distinct backup keys (main: <save>~backup-v<n>, stage:
// <save>~backup-v<n>~stage, S4-4): two different newer records, one in each slot, must not
// overwrite each other's single backup.
const backupDone = new Map(); // backup key -> raw text last backed up
function backupRecord(k, d, slot = 'main') {
  let raw;
  try { raw = JSON.stringify(d); } catch { return false; }
  const v = String(d.v).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 32) || 'unknown';
  const bk = slot === 'stage' ? `${k}~backup-v${v}~stage` : `${k}~backup-v${v}`;
  // Already preserved (this session or an earlier one) needs no write at all (S5-3):
  // re-reading the slot is the check, so blocked writes cannot lock the session out
  // over a backup copy that is already there.
  if (sget(bk) === raw) { backupDone.set(bk, raw); return true; }
  const ok = sset(bk, raw) || sget(bk) === raw;
  if (ok) backupDone.set(bk, raw); else backupDone.delete(bk);
  return ok;
}
export function preserveUnsupportedSave(world = 'main', rec = null) {
  const k = saveKey(world);
  const candidates = [], seen = new Set();
  let unavailable = false;
  const add = (d, slot = 'main') => {
    if (!d || typeof d !== 'object' || d.v === VERSION) return;
    let raw;
    try { raw = JSON.stringify(d); } catch { return; }
    if (seen.has(raw)) return;
    seen.add(raw);
    candidates.push({ d, slot });
  };
  add(rec);
  for (const [slotKey, slot] of [[k, 'main'], [`${k}~stage`, 'stage']]) {
    const r = sgetJsonState(slotKey, isVersionedRecord);
    // An unreadable slot proves nothing about what is in it (S6-1): "nothing found"
    // must never be reported for a scan that could not read. Callers treat false as
    // "do not clear or overwrite yet".
    if (r.status === 'unavailable') unavailable = true;
    if (r.status === 'ok') add(r.value, slot);
  }
  if (!candidates.length) return unavailable ? false : null;
  let ok = true;
  for (const c of candidates) if (!backupRecord(k, c.d, c.slot)) ok = false;
  return ok && !unavailable;
}

// Copies a corrupt (present but unusable: unparseable, or parseable but no version field)
// record's raw bytes to '<save>~backup-invalid' (stage: '…~backup-invalid~stage') before
// anything may replace it, the same rule as unsupported versions (S6-8). Returns true when
// there is nothing invalid to preserve or every invalid record is backed up, false when a
// backup write failed — the bytes are then NOT marked done, so the next call retries.
export function preserveInvalidSave(world = 'main') {
  const k = saveKey(world);
  let ok = true;
  for (const [slotKey, slot] of [[k, 'main'], [`${k}~stage`, 'stage']]) {
    if (sgetJsonState(slotKey, isVersionedRecord).status !== 'invalid') continue;
    const raw = sget(slotKey);
    if (!raw) continue; // empty bytes carry nothing worth preserving
    const bk = slot === 'stage' ? `${k}~backup-invalid~stage` : `${k}~backup-invalid`;
    if (sget(bk) === raw) continue;
    if (!(sset(bk, raw) || sget(bk) === raw)) ok = false;
  }
  return ok;
}

const memo = new Map(); // save key -> { raw, fp, value }
// What a validation depended on: the id sets, fingerprinted by content, so the same stored
// text validated against a different world/id set is never served from another caller's memo.
const fingerprint = ids => {
  try {
    return JSON.stringify(Object.keys(ids || {}).sort().map(key => {
      const v = ids ? ids[key] : null;
      return [key, v instanceof Set ? [...v].sort() : v ?? null];
    }));
  } catch { return ''; }
};

export function loadSaveState(ids, world = 'main') {
  const k = saveKey(world);
  const rec = sgetJsonState(k, isVersionedRecord);
  if (rec.status !== 'ok') {
    // A corrupt record is preserved before anything may replace it (S6-8), like an
    // unsupported version's: backupFailed tells the caller to go no-save this session.
    if (rec.status === 'invalid') {
      const preserved = preserveInvalidSave(world);
      return { status: 'invalid', value: null, ...(preserved === false ? { backupFailed: true } : {}) };
    }
    return { status: rec.status, value: null };
  }
  const d = rec.value;
  if (d.v !== VERSION) {
    const preserved = preserveUnsupportedSave(world, d);
    return { status: 'unsupported', value: null, version: d.v, ...(preserved === false ? { backupFailed: true } : {}) };
  }
  // The main record loads, but a newer-version stage copy may sit beside it (an interrupted
  // write by a newer build): back it up now, before any later write overwrites that slot.
  // If that backup cannot land, say so (S4-1): callers that start a saving run must go
  // no-save, and writeSave below refuses while it is still unbacked.
  const preserved = preserveUnsupportedSave(world);
  const raw = JSON.stringify(d), fp = fingerprint(ids), m = memo.get(k);
  if (!m || m.raw !== raw || m.fp !== fp) memo.set(k, { raw, fp, value: validateSave(d, ids) });
  const value = memo.get(k).value;
  return { status: 'ok', value: value ? JSON.parse(JSON.stringify(value)) : null, ...(preserved === false ? { backupFailed: true } : {}) };
}

export function loadSave(ids, world = 'main') {
  return loadSaveState(ids, world).value;
}

// The main-slot token of the stored record (see storageToken): a run captures it when it
// loads and passes it back to writeSave, so a stale tab refuses to overwrite newer progress.
export function saveToken(world = 'main') {
  return storageToken(saveKey(world));
}

export function writeSave(data, world = 'main', expectedToken = undefined) {
  // Never overwrite a newer-version record whose backup has not landed (S4-1): the staged
  // write below would tombstone the stage slot holding the only copy. Re-scanning here also
  // catches a newer stage copy another tab left after this session loaded.
  if (preserveUnsupportedSave(world) === false) return false;
  if (preserveInvalidSave(world) === false) return false; // never overwrite unbacked corrupt bytes (S6-8)
  return ssetJson(saveKey(world), { ...data, v: VERSION }, expectedToken);
}

export function clearSave(world = 'main') {
  // Never destroy a newer-version record whose backup has not landed (S2-4): try to
  // preserve it first, and refuse the clear while that write keeps failing.
  if (preserveUnsupportedSave(world) === false) return false;
  if (preserveInvalidSave(world) === false) return false; // never destroy unbacked corrupt bytes (S6-8)
  // Report success only when both removals hold: a failed tombstone (quota) leaves the
  // record — or, with no namespace, a leftover stage copy — to resurface on relaunch.
  const mainOk = sremove(saveKey(world));
  const stageOk = sremove(`${saveKey(world)}~stage`); // a leftover staging copy must not resurrect the save
  memo.delete(saveKey(world));
  return mainOk && stageOk;
}
