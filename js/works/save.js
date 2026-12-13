// The Unending Works: progress save. One record, 'jump.works.v1' (namespaced by js/core/storage.js),
// written atomically (ssetJson: staged copy first). Anything malformed is dropped field by field,
// so a corrupt or edited save can never break startup or grant duplicate rewards.
import { sgetJson, ssetJson, sremove } from '../core/storage.js';
import { MODULES, CAPACITY } from './modules.js';
export const SAVE_KEY = 'jump.works.v1';
const VERSION = 1;

const strList = v => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string'))] : [];
const num = (v, min = 0) => typeof v === 'number' && Number.isFinite(v) && v >= min;

// rooms / weapons / modules: Sets of valid ids.
export function validateSave(d, { rooms, weapons, modules }) {
  if (!d || typeof d !== 'object' || d.v !== VERSION) return null;
  const rest = d.rest && typeof d.rest === 'object' && rooms.has(d.rest.room) && num(d.rest.x) && num(d.rest.bottom)
    ? { room: d.rest.room, x: d.rest.x, bottom: d.rest.bottom, id: typeof d.rest.id === 'string' ? d.rest.id : null } : null;
  const modulesOwned = strList(d.modules).filter(m => modules.has(m));
  // Owned, unique and within capacity (a hand-edited save never fits more than the capacity).
  let used = 0;
  const equipped = strList(d.equipped).filter(m => {
    if (!modulesOwned.includes(m) || !MODULES[m] || used + MODULES[m].cost > CAPACITY) return false;
    used += MODULES[m].cost;
    return true;
  });
  return {
    v: VERSION,
    rest,
    guns: strList(d.guns).filter(w => weapons.has(w)),
    hook: d.hook === true,
    modules: modulesOwned,
    equipped,
    taken: strList(d.taken),       // pickup ids already collected (never respawn, never duplicate)
    flags: strList(d.flags),       // shortcuts, levers, bosses, npc reactions, scenes
    visited: strList(d.visited).filter(r => rooms.has(r)),
    rests: strList(d.rests),       // activated rest ids
    seenExits: strList(d.seenExits),
    time: num(d.time) ? d.time : 0,
    deaths: num(d.deaths) ? d.deaths : 0,
    hits: num(d.hits) ? d.hits : 0,
    shieldUsed: d.shieldUsed === true,
    complete: d.complete === true,
  };
}

let memo = { raw: null, value: null };
export function loadSave(ids) {
  const raw = sgetJson(SAVE_KEY);
  if (!raw) return null;
  const key = JSON.stringify(raw);
  if (key !== memo.raw) memo = { raw: key, value: validateSave(raw, ids) };
  return memo.value && JSON.parse(JSON.stringify(memo.value));
}

export function writeSave(data) {
  return ssetJson(SAVE_KEY, { ...data, v: VERSION });
}

export function clearSave() {
  sremove(SAVE_KEY);
  memo = { raw: null, value: null };
}
