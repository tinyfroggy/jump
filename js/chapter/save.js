// The First Trial: chapter progress, kept apart from every other saved setting.
//   jump.trial.v1          the current run (validated on load; anything malformed is ignored,
//                          so a corrupt or outdated save can never break startup)
//   jump.trial.records.v1  completions and best results (kept across "New run")
// Weapon order (jump.loadout) and the switching mode (jump.switchMode) are never touched here.
import { sget, sset, sremove, sgetJsonState, ssetJson } from '../core/storage.js';
export const SAVE_KEY = 'jump.trial.v1';
export const RECORDS_KEY = 'jump.trial.records.v1';
const VERSION = 1;

function get(key) {
  return sget(key);
}
function set(key, value) {
  return sset(key, value);
}
function del(key) {
  sremove(key);
}

const strList = (v, ok) => Array.isArray(v) && v.every(x => typeof x === 'string' && (!ok || ok(x)));
const num = (v, min = 0) => typeof v === 'number' && Number.isFinite(v) && v >= min;

// Returns a clean save object or null. `rooms` and `weapons` are the valid ids.
export function validateSave(data, rooms, weapons) {
  if (!data || typeof data !== 'object' || data.v !== VERSION) return null;
  const cp = data.checkpoint;
  if (!cp || typeof cp !== 'object' || !rooms.has(cp.room) || !num(cp.x) || !num(cp.bottom) || typeof cp.key !== 'string') return null;
  if (!strList(data.owned, id => weapons.has(id))) return null;
  for (const k of ['relics', 'broken', 'bells', 'pedestals', 'visited', 'flags']) if (!strList(data[k] || [])) return null;
  if (!num(data.time) || !num(data.deaths)) return null;
  return {
    v: VERSION,
    checkpoint: { room: cp.room, x: cp.x, bottom: cp.bottom, key: cp.key },
    owned: [...new Set(data.owned)],
    // Copies, never the caller's arrays: a validated record must not alias the stored data.
    relics: [...(data.relics || [])], broken: [...(data.broken || [])], bells: [...(data.bells || [])],
    pedestals: [...(data.pedestals || [])], visited: (data.visited || []).filter(r => rooms.has(r)), flags: [...(data.flags || [])],
    time: data.time, deaths: data.deaths, hits: Number.isInteger(data.hits) && data.hits >= 0 ? data.hits : 0,
    bossDone: data.bossDone === true, complete: data.complete === true,
  };
}

// The title screen asks for the save every step and frame: parse and validate only when the stored
// text changes. Callers get their own copy of the top level, the checkpoint and every list, so
// mutating a returned save can never poison the memo (mirrors the Works save's deep clone).
let memo = { raw: null, rooms: null, weapons: null, value: null };
const isRecord = v => !!v && typeof v === 'object' && !Array.isArray(v);
export function loadSave(rooms, weapons) {
  // Staged read like the Works save: an unparseable main record falls back to the stage copy.
  const rec = sgetJsonState(SAVE_KEY, isRecord);
  if (rec.status !== 'ok') return null;
  const raw = JSON.stringify(rec.value);
  if (raw !== memo.raw || rooms !== memo.rooms || weapons !== memo.weapons) {
    let value = null;
    try { value = validateSave(rec.value, rooms, weapons); } catch { value = null; }
    memo = { raw, rooms, weapons, value };
  }
  const v = memo.value;
  return v && {
    ...v, checkpoint: { ...v.checkpoint },
    owned: [...v.owned], relics: [...v.relics], broken: [...v.broken], bells: [...v.bells],
    pedestals: [...v.pedestals], visited: [...v.visited], flags: [...v.flags],
  };
}

export function writeSave(data) {
  return ssetJson(SAVE_KEY, { ...data, v: VERSION }); // staged, like the Works save
}

export function clearSave() {
  del(SAVE_KEY);
  del(`${SAVE_KEY}~stage`);
  memo = { raw: null, rooms: null, weapons: null, value: null };
}

export function loadRecords() {
  try {
    const r = JSON.parse(get(RECORDS_KEY) || 'null');
    if (r && num(r.completions)) return { completions: r.completions, bestTime: num(r.bestTime) ? r.bestTime : null, bestDeaths: num(r.bestDeaths) ? r.bestDeaths : null, allRelics: r.allRelics === true };
  } catch { /* ignore */ }
  return { completions: 0, bestTime: null, bestDeaths: null, allRelics: false };
}

export function writeRecords(r) {
  return set(RECORDS_KEY, JSON.stringify(r));
}
