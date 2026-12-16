// The Unending Works: local analytics. Events stay in this browser (namespaced storage key
// 'jump.works.analytics.v1') and leave it only when the player exports them (a JSON download).
// No personal data: room ids, times, counts, causes and positions in tiles. Read-only on gameplay.
import { sget, sset } from '../../core/storage.js';
export const ANALYTICS_KEY = 'jump.works.analytics.v1';
const MAX_EVENTS = 12000;
let session = null, dirty = 0;
const FLUSH_ON = new Set(['room_enter', 'death', 'pickup', 'module', 'rest', 'boss_start', 'boss_defeat', 'start', 'shortcut', 'complete']);

const isPlain = v => !!v && typeof v === 'object' && !Array.isArray(v);
// Only finite numbers survive, nested as plain objects: a poisoned heat/roomStats
// ('x', 5, arrays...) becomes an empty map instead of throwing on the next add.
function cleanStats(v, depth = 0) {
  if (!isPlain(v) || depth > 3) return {};
  const out = {};
  for (const [k, val] of Object.entries(v)) {
    if (typeof val === 'number' && Number.isFinite(val)) out[k] = val;
    else if (isPlain(val)) { const c = cleanStats(val, depth + 1); if (Object.keys(c).length) out[k] = c; }
  }
  return out;
}
function load() {
  try {
    const a = JSON.parse(sget(ANALYTICS_KEY) || 'null');
    if (a && Array.isArray(a.events)) return {
      v: 1,
      created: typeof a.created === 'number' && Number.isFinite(a.created) ? a.created : Date.now(),
      events: a.events.filter(e => isPlain(e)),
      heat: cleanStats(a.heat),
      roomStats: cleanStats(a.roomStats),
    };
  } catch { /* corrupt: start over */ }
  return fresh();
}
const fresh = () => ({ v: 1, created: Date.now(), events: [], heat: {}, roomStats: {} });
function persist() { if (session) sset(ANALYTICS_KEY, JSON.stringify(session)); }

export function track(type, data = {}) {
  if (!session) session = load();
  if (!Array.isArray(session.events)) session.events = [];
  session.events.push({ type, ...data, at: Date.now() });
  if (session.events.length > MAX_EVENTS) session.events.splice(0, session.events.length - MAX_EVENTS);
  if (++dirty >= 50 || FLUSH_ON.has(type)) { persist(); dirty = 0; }
}
export function flushAnalytics() { if (dirty) { persist(); dirty = 0; } }
export function events() { if (!session) session = load(); return session.events; }
export function clearAnalytics() { session = fresh(); persist(); }
// Where the player spends time: seconds per room cell (2 x 2 tiles), and per-room totals of the game's
// own counters (shots per weapon, hits, pogos, deflects, switches...). Kept beside the events.
export function heatAdd(room, cell, s = 1) {
  if (!session) session = load();
  if (!isPlain(session.heat)) session.heat = {};
  if (!isPlain(session.heat[room])) session.heat[room] = {};
  const h = session.heat[room], cur = h[cell];
  h[cell] = +(((typeof cur === 'number' && Number.isFinite(cur) ? cur : 0) + s)).toFixed(2);
}
export function roomStatsAdd(room, delta) {
  if (!session) session = load();
  if (!isPlain(session.roomStats)) session.roomStats = {};
  if (!isPlain(session.roomStats[room])) session.roomStats[room] = {};
  const add = (into, d) => { for (const [k, v] of Object.entries(d)) { if (typeof v === 'number' && Number.isFinite(v)) into[k] = (typeof into[k] === 'number' && Number.isFinite(into[k]) ? into[k] : 0) + v; else if (isPlain(v)) add(isPlain(into[k]) ? into[k] : (into[k] = {}), v); } };
  add(session.roomStats[room], delta);
}
export function created() { if (!session) session = load(); return session.created; }

export function summarize(list = events()) {
  const rooms = {}, room = id => rooms[id] || (rooms[id] = { entries: 0, deaths: 0, hazards: 0, damage: {}, time: 0, kills: {} });
  const out = { rooms, pickups: [], modules: [], shortcuts: [], rests: 0, bosses: {}, hook: { fired: 0, latched: 0, missed: 0, cancelled: 0, spent: 0 } };
  for (const e of list) {
    if (e.type === 'room_enter') room(e.room).entries++;
    else if (e.type === 'room_exit') room(e.room).time += e.dur || 0;
    else if (e.type === 'kill') { const r = room(e.room); r.kills[e.kind] = (r.kills[e.kind] || 0) + 1; }
    else if (e.type === 'death') room(e.room).deaths++;
    else if (e.type === 'hazard') room(e.room).hazards++;
    else if (e.type === 'damage') { const r = room(e.room); r.damage[e.cause] = (r.damage[e.cause] || 0) + 1; }
    else if (e.type === 'pickup') out.pickups.push(e.item);
    else if (e.type === 'module') out.modules.push(e.id);
    else if (e.type === 'shortcut') out.shortcuts.push(e.flag);
    else if (e.type === 'rest') out.rests++;
    else if (e.type === 'boss_start' || e.type === 'boss_defeat') {
      const b = out.bosses[e.boss] || (out.bosses[e.boss] = { attempts: 0, defeats: 0 });
      if (e.type === 'boss_start') b.attempts++; else b.defeats++;
    } else if (e.type === 'hook_fire') out.hook.fired++;
    else if (e.type === 'hook_latch') out.hook.latched++;
    else if (e.type === 'hook_miss') out.hook.missed++;
    else if (e.type === 'hook_cancel') out.hook.cancelled++;
    else if (e.type === 'hook_spent') out.hook.spent++;
  }
  return out;
}

export function exportJson() {
  if (!session) session = load();
  return JSON.stringify({ exported: new Date().toISOString(), created: session.created, note: 'Local JUMP: The Unending Works analytics. Never transmitted. No personal data.', summary: summarize(), heat: session.heat, roomStats: session.roomStats, events: events() });
}
