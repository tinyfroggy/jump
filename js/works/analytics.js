// The Unending Works: local analytics. Events stay in this browser (namespaced storage key
// 'jump.works.analytics.v1') and leave it only when the player exports them (a JSON download).
// No personal data: room ids, times, counts, causes and positions in tiles. Read-only on gameplay.
import { sget, sset } from '../core/storage.js';
export const ANALYTICS_KEY = 'jump.works.analytics.v1';
const MAX_EVENTS = 6000;
let session = null, dirty = 0;
const FLUSH_ON = new Set(['room_enter', 'death', 'pickup', 'module', 'rest', 'boss_start', 'boss_defeat', 'start', 'shortcut', 'complete']);

function load() {
  try {
    const a = JSON.parse(sget(ANALYTICS_KEY) || 'null');
    if (a && Array.isArray(a.events)) return a;
  } catch { /* corrupt: start over */ }
  return { v: 1, created: Date.now(), events: [] };
}
function persist() { if (session) sset(ANALYTICS_KEY, JSON.stringify(session)); }

export function track(type, data = {}) {
  if (!session) session = load();
  session.events.push({ type, ...data, at: Date.now() });
  if (session.events.length > MAX_EVENTS) session.events.splice(0, session.events.length - MAX_EVENTS);
  if (++dirty >= 25 || FLUSH_ON.has(type)) { persist(); dirty = 0; }
}
export function flushAnalytics() { if (dirty) { persist(); dirty = 0; } }
export function events() { if (!session) session = load(); return session.events; }
export function clearAnalytics() { session = { v: 1, created: Date.now(), events: [] }; persist(); }

export function summarize(list = events()) {
  const rooms = {}, room = id => rooms[id] || (rooms[id] = { entries: 0, deaths: 0, hazards: 0, damage: {} });
  const out = { rooms, pickups: [], modules: [], shortcuts: [], rests: 0, bosses: {}, hook: { fired: 0, latched: 0, missed: 0, cancelled: 0, spent: 0 } };
  for (const e of list) {
    if (e.type === 'room_enter') room(e.room).entries++;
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
  return JSON.stringify({ exported: new Date().toISOString(), note: 'Local JUMP: The Unending Works analytics. Never transmitted. No personal data.', summary: summarize(), events: events() }, null, 1);
}
