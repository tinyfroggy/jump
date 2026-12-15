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

const strList = v => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string'))] : [];
const num = (v, min = 0) => typeof v === 'number' && Number.isFinite(v) && v >= min;
const int = v => Number.isInteger(v) && v >= 0 ? v : 0;
const inSet = (set, x) => !set || typeof set.has !== 'function' || set.has(x);

// A flag whose shape names a room or a boss must name one this world has: boss:<name> (or the
// exact per-room form boss:<name>@<room> when the world supplies its boss flags), and
// trial|shutter|ladder|lift|wall|kill:<room>… . Every other flag shape is kept untouched —
// losing real progress to an over-strict check is worse than honouring an odd flag.
function flagOk(f, rooms, bosses, bossFlags) {
  if (f.startsWith('boss:')) {
    if (bossFlags) return bossFlags.has(f);
    if (!bosses) return true; // the caller supplied no boss information: keep it
    const m = f.match(/^boss:([^@]+?)(?:@(.+))?$/);
    if (!m || !bosses.has(m[1])) return false;
    return !m[2] || inSet(rooms, m[2]);
  }
  const m = f.match(/^(trial|shutter|ladder|lift|wall|kill):([^:]*)(?::[\s\S]*)?$/);
  if (m) return inSet(rooms, m[2]);
  return true;
}

// rooms / weapons / modules: Sets of valid ids. pickups (the world's real pickup ids), bosses
// (its boss names) and bossFlags (its exact boss flags) are optional: when a set is not passed
// (older callers and tests) the matching check is skipped rather than dropping progress.
export function validateSave(d, ids = {}) {
  if (!d || typeof d !== 'object' || d.v !== VERSION) return null;
  const { rooms, weapons, modules, pickups, bosses, bossFlags } = ids || {};
  const rest = d.rest && typeof d.rest === 'object' && inSet(rooms, d.rest.room) && num(d.rest.x) && num(d.rest.bottom)
    ? { room: d.rest.room, x: d.rest.x, bottom: d.rest.bottom, id: typeof d.rest.id === 'string' ? d.rest.id : null } : null;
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
  const flags = strList(d.flags).filter(f => flagOk(f, rooms, bosses, bossFlags));
  // Cross-field invariants (each of these is minted together with its cause, never alone):
  // on the main map `complete` only comes with the Registrar flag (a separate map mints it
  // at its Goal, and its bossFlags carry no exact 'boss:registrar'); `bestTime` only comes
  // with `complete` (minted together in finishGoal); `shieldUsed` only with the plate fitted
  // (it is set by the plate absorbing a hit, and refitted only at a rest, which recharges it).
  let complete = d.complete === true;
  const mainWorld = !!(bossFlags && typeof bossFlags.has === 'function' && bossFlags.has('boss:registrar'));
  if (complete && mainWorld && !flags.includes('boss:registrar')) complete = false;
  const bestTime = complete && num(d.bestTime) && d.bestTime > 0 ? d.bestTime : null;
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
    time: num(d.time) ? d.time : 0,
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
    if (r.status === 'ok') add(r.value, slot);
  }
  if (!candidates.length) return null;
  let ok = true;
  for (const c of candidates) if (!backupRecord(k, c.d, c.slot)) ok = false;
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
  if (rec.status !== 'ok') return { status: rec.status, value: null };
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
  return ssetJson(saveKey(world), { ...data, v: VERSION }, expectedToken);
}

export function clearSave(world = 'main') {
  // Never destroy a newer-version record whose backup has not landed (S2-4): try to
  // preserve it first, and refuse the clear while that write keeps failing.
  if (preserveUnsupportedSave(world) === false) return false;
  // Report success only when both removals hold: a failed tombstone (quota) leaves the
  // record — or, with no namespace, a leftover stage copy — to resurface on relaunch.
  const mainOk = sremove(saveKey(world));
  const stageOk = sremove(`${saveKey(world)}~stage`); // a leftover staging copy must not resurrect the save
  memo.delete(saveKey(world));
  return mainOk && stageOk;
}
