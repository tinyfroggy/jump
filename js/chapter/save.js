// The First Trial: chapter progress, kept apart from every other saved setting.
//   jump.trial.v1          the current run (validated on load; anything malformed is ignored,
//                          so a corrupt or outdated save can never break startup)
//   jump.trial.records.v1  completions and best results (kept across "New run")
// Weapon order (jump.loadout) and the switching mode (jump.switchMode) are never touched here.
export const SAVE_KEY = 'jump.trial.v1';
export const RECORDS_KEY = 'jump.trial.records.v1';
const VERSION = 1;

function get(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function set(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
function del(key) {
  try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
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
    relics: data.relics || [], broken: data.broken || [], bells: data.bells || [],
    pedestals: data.pedestals || [], visited: (data.visited || []).filter(r => rooms.has(r)), flags: data.flags || [],
    time: data.time, deaths: data.deaths, hits: num(data.hits) ? data.hits : 0,
    bossDone: data.bossDone === true, complete: data.complete === true,
  };
}

// The title screen asks for the save every step and frame: parse and validate only when the stored
// text changes. Callers get their own copy of the top level and the checkpoint.
let memo = { raw: null, rooms: null, weapons: null, value: null };
export function loadSave(rooms, weapons) {
  const raw = get(SAVE_KEY);
  if (!raw) return null;
  if (raw !== memo.raw || rooms !== memo.rooms || weapons !== memo.weapons) {
    let value = null;
    try { value = validateSave(JSON.parse(raw), rooms, weapons); } catch { value = null; }
    memo = { raw, rooms, weapons, value };
  }
  const v = memo.value;
  return v && { ...v, checkpoint: { ...v.checkpoint } };
}

export function writeSave(data) {
  return set(SAVE_KEY, JSON.stringify({ ...data, v: VERSION }));
}

export function clearSave() {
  del(SAVE_KEY);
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
