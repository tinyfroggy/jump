// The First Trial: local development analytics. Events stay in this browser (localStorage) and
// are only ever exported by the player (pause menu > Export analytics, a JSON download).
// Nothing is transmitted anywhere. Recording never changes gameplay: it only reads state.
import { sget, sset } from '../core/storage.js';
export const ANALYTICS_KEY = 'jump.trial.analytics.v1';
const MAX_EVENTS = 4000;

let session = null;

function load() {
  try {
    const a = JSON.parse(sget(ANALYTICS_KEY) || 'null');
    // Same poisoned-record guard as the Works analytics (S2-5): only plain-object
    // events survive, so summary/export can never throw on a corrupt record.
    if (a && Array.isArray(a.events)) return {
      v: 1,
      created: typeof a.created === 'number' && Number.isFinite(a.created) ? a.created : Date.now(),
      events: a.events.filter(e => !!e && typeof e === 'object' && !Array.isArray(e)),
    };
  } catch { /* corrupt: start over */ }
  return { v: 1, created: Date.now(), events: [] };
}

function persist() {
  if (!session) return;
  sset(ANALYTICS_KEY, JSON.stringify(session)); // full / blocked: kept in memory
}

const FLUSH_ON = new Set(['room_enter', 'death', 'complete', 'pickup', 'relic', 'secret', 'boss_start', 'boss_defeat', 'chapter_start']);
let dirty = 0;
export function track(type, data = {}) {
  if (!session) session = load();
  session.events.push({ type, ...data, at: Date.now() });
  if (session.events.length > MAX_EVENTS) session.events.splice(0, session.events.length - MAX_EVENTS);
  if (++dirty >= 25 || FLUSH_ON.has(type)) { persist(); dirty = 0; }
}

export function flushAnalytics() {
  if (dirty) { persist(); dirty = 0; }
}

export function events() {
  if (!session) session = load();
  return session.events;
}

export function clearAnalytics() {
  session = { v: 1, created: Date.now(), events: [] };
  persist();
}

// Per-room summary from the event log (for the export and the validation reports).
export function summarize(list = events()) {
  const rooms = {}, room = id => rooms[id] || (rooms[id] = { entries: 0, completions: 0, time: 0, deaths: 0, damage: {}, hazards: 0, retries: 0 });
  const out = { rooms, pickups: [], relics: [], secrets: [], boss: { attempts: 0, defeats: 0, phases: [], damage: {} }, completions: [] };
  // Time and tool usage per room visit: every room_exit, and the final room's 'complete'.
  const visit = e => {
    const r = room(e.room);
    if (e.to !== e.room) r.completions++; // a respawn in the same room is an attempt, not a completion
    r.time += e.dur || 0;
    for (const [k, v] of Object.entries(e.use || {})) {
      const u = r.use || (r.use = {});
      if (k === 'fired') { const f = u.fired || (u.fired = {}); for (const [w, n] of Object.entries(v)) f[w] = (f[w] || 0) + n; }
      else u[k] = (u[k] || 0) + v;
    }
  };
  for (const e of list) {
    if (e.type === 'room_enter') room(e.room).entries++;
    else if (e.type === 'room_exit') visit(e);
    else if (e.type === 'damage') { const r = room(e.room); r.damage[e.cause] = (r.damage[e.cause] || 0) + 1; if (e.boss) out.boss.damage[e.cause] = (out.boss.damage[e.cause] || 0) + 1; }
    else if (e.type === 'hazard') room(e.room).hazards++;
    else if (e.type === 'death') room(e.room).deaths++;
    else if (e.type === 'retry') room(e.room).retries++;
    else if (e.type === 'pickup') out.pickups.push(e.weapon);
    else if (e.type === 'relic') out.relics.push(e.id);
    else if (e.type === 'secret') out.secrets.push(e.room);
    else if (e.type === 'boss_start') out.boss.attempts++;
    else if (e.type === 'boss_phase') out.boss.phases.push({ phase: e.phase, t: e.t }); // seconds into the arena
    else if (e.type === 'boss_defeat') out.boss.defeats++;
    else if (e.type === 'complete') {
      if (e.room) visit(e);
      out.completions.push({ time: e.time, deaths: e.deaths });
    }
  }
  return out;
}

export function exportJson() {
  return JSON.stringify({ exported: new Date().toISOString(), note: 'Local JUMP M3 analytics. Never transmitted.', summary: summarize(), events: events() }, null, 1);
}
