// Play data, shared by the Play data viewer (editor/play-data/) and the Room editor's
// "Play data" overlay (editor/rooms/play-data.js): pure parsing and counting of the game's log
// (js/works/playdata/analytics.js + observe.js). No DOM, no localStorage here, so node can test it
// (tests/editor/play-data.test.mjs).
//
// A game log (the stored copy, a title-menu export, or the dev server's play-data/game.json):
//   { created, events: [...], heat: { A2: { "12,4": seconds } }, roomStats: {...} }
// Events carry room ids, times and tile positions. Of interest here:
//   session    a play session started; playtest: 'A2' when it was an editor play-test, else null
//   room_enter / room_exit (dur seconds in that room)  visits and time per room
//   death      room, x, y (tiles), cause
//   damage / hazard / kill  room, x, y, cause/kind

export const GAME_LOG_KEYS = ['jump-mv:jump.works.analytics.v1', 'jump.works.analytics.v1'];
const SESSION_GAP_MS = 30 * 60e3;
// A record is a plain object; anything else in a hand-edited or truncated log is skipped (E4-8).
const isRecord = e => !!e && typeof e === 'object' && !Array.isArray(e);
const recordsOf = events => (Array.isArray(events) ? events.filter(isRecord) : []);

// 'game' | 'editor' | null for a parsed log object (the viewer's rule, shared).
export function logKind(d) {
  return d && Array.isArray(d.events) ? (d.minutes || (d.events[0] && d.events[0].page !== undefined) ? 'editor' : 'game') : null;
}

// A game log from JSON text or a parsed object; null when it is not one.
export function parseGameLog(input) {
  let d = input;
  if (typeof input === 'string') {
    try { d = JSON.parse(input); } catch { return null; }
  }
  if (logKind(d) !== 'game') return null;
  const events = recordsOf(d.events);
  if (d.events.length && !events.length) return null; // only garbage records: not a game log (E4-8)
  return { events, heat: isRecord(d.heat) ? d.heat : {}, roomStats: isRecord(d.roomStats) ? d.roomStats : {}, created: d.created };
}

function addInto(into, d) {
  for (const [k, v] of Object.entries(d || {})) {
    // A crafted log keyed "__proto__" must never land on Object.prototype (E5-2);
    // own-property reads keep "constructor" counting as data, not the inherited function.
    if (k === '__proto__') continue;
    if (typeof v === 'number') into[k] = (Object.hasOwn(into, k) ? into[k] : 0) + v;
    else if (v && typeof v === 'object') {
      const cur = Object.hasOwn(into, k) ? into[k] : null;
      addInto(cur && typeof cur === 'object' ? cur : (into[k] = {}), v);
    }
  }
  return into;
}

// Several game logs as one: identical records once, in time order; heat and room counters added
// (exactly what the Play data viewer did inline). The identical log supplied twice (the browser
// log and its own export) is recognised as a whole, so its heat and counters are added only once
// too — not just its events.
export function mergeGameLogs(logs) {
  const seen = new Set(), seenLogs = new Set(), events = [], heat = {}, roomStats = {};
  for (const f of logs || []) {
    const d = f && Array.isArray(f.events) ? f : null;
    if (!d) continue;
    const whole = JSON.stringify({ events: d.events, heat: d.heat || {}, roomStats: d.roomStats || {} });
    if (seenLogs.has(whole)) continue;
    seenLogs.add(whole);
    for (const e of recordsOf(d.events)) {
      const k = JSON.stringify(e);
      if (!seen.has(k)) { seen.add(k); events.push(e); }
    }
    for (const [r, cells] of Object.entries(d.heat || {})) {
      if (r === '__proto__') continue;
      addInto(Object.hasOwn(heat, r) && heat[r] && typeof heat[r] === 'object' ? heat[r] : (heat[r] = {}), cells);
    }
    addInto(roomStats, d.roomStats || {});
  }
  events.sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));
  return { events, heat, roomStats };
}

// Sessions: a 'session' record starts one, and so does a gap of 30 minutes (older logs).
// Each session knows whether it was a play-test (its 'session' record says which room).
export function splitSessions(events) {
  const out = [];
  let cur = null;
  for (const e of recordsOf(events).sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0))) {
    const at = Number(e.at) || 0;
    if (!cur || e.type === 'session' || at - cur.end > SESSION_GAP_MS) {
      cur = { start: at, end: at, events: [], playtest: null, isPlaytest: false };
      out.push(cur);
    }
    cur.end = at;
    cur.events.push(e);
    if (e.type === 'session' && e.playtest) { cur.playtest = e.playtest; cur.isPlaytest = true; }
  }
  return out;
}

export const FILTERS = ['all', 'latest', 'playtest'];

// The events a filter keeps, and the sessions they came from.
export function filterSessions(sessions, mode) {
  if (mode === 'latest') return sessions.length ? [sessions[sessions.length - 1]] : [];
  if (mode === 'playtest') return sessions.filter(s => s.isPlaytest);
  return sessions;
}

// Seconds as a clock: 41 -> "0:41", 3725 -> "1:02:05".
export function fmtClock(sec) {
  let s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  s %= 60;
  const pad = n => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// A plain-words name for what killed the player, given the cause code (and the tile, when known).
export function causeLabel(cause, tileChar) {
  if (tileChar === '^' || tileChar === 'v' || tileChar === '<' || tileChar === '>') return 'spikes';
  if (tileChar === '~') return 'slag';
  if (!cause || cause === 'unknown') return '';
  const known = {
    spikes: 'spikes', spike: 'spikes', slag: 'slag', pit: 'a fall', fall: 'a fall', lava: 'slag',
    cw_sweep: 'Counterweight sweep', cw_crush: 'Counterweight crush',
  };
  if (known[cause]) return known[cause];
  return String(cause).replace(/^wk_/, '').replace(/_/g, ' ');
}

// Aggregate one merged log (or an array of logs) for a filter mode.
// Per room: visits, seconds (room_exit durations, falling back to the heat total), average visit,
// deaths with a count per tile (the hottest tile and its usual cause), and time-spent heat cells
// ("x,y" 2x2-tile cells, seconds). The log stores heat for all sessions together, so for a
// filtered view each room's heat is scaled by that filter's share of the room's time (or visits),
// keeping the shape but matching the sessions shown.
export function aggregate(log, mode = 'all') {
  const raw = Array.isArray(log) ? mergeGameLogs(log) : (isRecord(log) && Array.isArray(log.events) ? log : { events: [], heat: {} });
  const merged = { ...raw, events: recordsOf(raw.events), heat: isRecord(raw.heat) ? raw.heat : {} };
  const allSessions = splitSessions(merged.events);
  const picked = filterSessions(allSessions, FILTERS.includes(mode) ? mode : 'all');
  const pickedEvents = picked.flatMap(s => s.events);

  const allTime = {}, allEntries = {};
  for (const e of merged.events) {
    if (e.room === '__proto__') continue;
    if (e.type === 'room_exit') allTime[e.room] = (Object.hasOwn(allTime, e.room) ? allTime[e.room] : 0) + (Number(e.dur) || 0);
    else if (e.type === 'room_enter') allEntries[e.room] = (Object.hasOwn(allEntries, e.room) ? allEntries[e.room] : 0) + 1;
  }

  const rooms = {};
  const of = id => Object.hasOwn(rooms, id) ? rooms[id] : (rooms[id] = {
    id, entries: 0, timeSec: 0, avgSec: 0, deaths: 0, kills: 0,
    deathTiles: {}, hottest: null, deathCauses: {}, heat: {}, heatTotal: 0, heatMax: 0,
  });
  for (const e of pickedEvents) {
    if (!e.room || e.room === '__proto__') continue;
    if (e.type === 'room_enter') of(e.room).entries++;
    else if (e.type === 'room_exit') of(e.room).timeSec += Number(e.dur) || 0;
    else if (e.type === 'kill') of(e.room).kills++;
    else if (e.type === 'death') {
      const r = of(e.room);
      r.deaths++;
      const cause = e.cause || 'unknown';
      r.deathCauses[cause] = (Object.hasOwn(r.deathCauses, cause) ? r.deathCauses[cause] : 0) + 1;
      if (Number.isFinite(Number(e.x)) && Number.isFinite(Number(e.y))) {
        const x = Math.round(Number(e.x)), y = Math.round(Number(e.y)), key = `${x},${y}`;
        const t = Object.hasOwn(r.deathTiles, key) ? r.deathTiles[key] : (r.deathTiles[key] = { x, y, count: 0, causes: {} });
        t.count++;
        t.causes[cause] = (Object.hasOwn(t.causes, cause) ? t.causes[cause] : 0) + 1;
      }
    }
  }

  // time-spent heat, scaled to the picked sessions (see the note above)
  for (const [id, cells] of Object.entries(merged.heat || {})) {
    if (id === '__proto__') continue;
    const r = of(id);
    let scale = 1;
    if (mode !== 'all') {
      if ((Object.hasOwn(allTime, id) ? allTime[id] : 0) > 0) scale = Math.min(1, (r.timeSec || 0) / allTime[id]);
      else if ((Object.hasOwn(allEntries, id) ? allEntries[id] : 0) > 0) scale = r.entries ? Math.min(1, r.entries / allEntries[id]) : 0;
      else scale = r.entries ? 1 : 0;
    }
    if (!scale) continue;
    for (const [k, v] of Object.entries(cells || {})) {
      const sec = (Number(v) || 0) * scale;
      if (sec > 0) { r.heat[k] = (Object.hasOwn(r.heat, k) ? r.heat[k] : 0) + sec; r.heatTotal += sec; r.heatMax = Math.max(r.heatMax, r.heat[k]); }
    }
  }

  let maxDeaths = 0;
  for (const r of Object.values(rooms)) {
    // hottest death tile: most deaths, then the topmost, then the leftmost (steady when tied)
    let best = null;
    for (const t of Object.values(r.deathTiles)) {
      if (!best || t.count > best.count || (t.count === best.count && (t.y < best.y || (t.y === best.y && t.x < best.x)))) best = t;
    }
    if (best) {
      const cause = Object.entries(best.causes).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
      r.hottest = { x: best.x, y: best.y, count: best.count, cause: cause ? cause[0] : '' };
    }
    const effective = r.timeSec > 0 ? r.timeSec : r.heatTotal;
    r.avgSec = r.entries > 0 ? effective / r.entries : effective;
    maxDeaths = Math.max(maxDeaths, r.deaths);
  }

  const heatAny = Object.values(merged.heat || {}).some(cells => Object.values(cells || {}).some(v => Number(v) > 0));
  return {
    mode, rooms, maxDeaths,
    sessionCount: picked.length, sessionCountAll: allSessions.length,
    totalDeaths: pickedEvents.filter(e => e.type === 'death').length,
    hasData: merged.events.length > 0 || heatAny,
    hasHeat: Object.values(rooms).some(r => r.heatTotal > 0),
    heatScaled: mode !== 'all',
  };
}

// The deadliest rooms: most deaths first (room id breaks ties, so the order never flickers).
export function topDeadliest(agg, n = 3) {
  if (!agg) return [];
  return Object.values(agg.rooms)
    .filter(r => r.deaths > 0)
    .sort((a, b) => b.deaths - a.deaths || a.id.localeCompare(b.id))
    .slice(0, n)
    .map(r => ({ id: r.id, deaths: r.deaths }));
}

// Heat cells of a room as a list, brightest first: { cx, cy, sec } in 2x2-tile cells.
export function heatCells(agg, roomId) {
  const r = agg && agg.rooms && Object.hasOwn(agg.rooms, roomId) ? agg.rooms[roomId] : null;
  if (!r) return [];
  return Object.entries(r.heat).map(([k, sec]) => {
    const [cx, cy] = k.split(',').map(Number);
    return { cx, cy, sec };
  }).filter(c => Number.isFinite(c.cx) && Number.isFinite(c.cy)).sort((a, b) => b.sec - a.sec);
}

// Death tiles of a room as a list: { x, y, count, cause }.
export function deathTiles(agg, roomId) {
  const r = agg && agg.rooms && Object.hasOwn(agg.rooms, roomId) ? agg.rooms[roomId] : null;
  if (!r) return [];
  return Object.values(r.deathTiles).sort((a, b) => b.count - a.count || a.y - b.y || a.x - b.x);
}

// The summary sentence for one room, e.g.
// "12 deaths here · most at 34,9 (spikes) ×5 · average time in this room 0:41 · from 5 play sessions"
export function formatSummary(agg, roomId, tileChar) {
  const r = agg && agg.rooms && Object.hasOwn(agg.rooms, roomId) ? agg.rooms[roomId] : null;
  const sessions = agg ? agg.sessionCount : 0;
  const from = sessions ? ` · from ${sessions} play session${sessions === 1 ? '' : 's'}` : '';
  if (!r || !r.deaths) return `0 deaths here${from}`;
  let out = `${r.deaths} death${r.deaths === 1 ? '' : 's'} here`;
  if (r.hottest) {
    const label = causeLabel(r.hottest.cause, tileChar);
    out += ` · most at ${r.hottest.x},${r.hottest.y}${label ? ` (${label})` : ''}${r.hottest.count > 1 ? ` ×${r.hottest.count}` : ''}`;
  }
  const t = r.timeSec > 0 ? r.timeSec : r.heatTotal;
  if (t > 0 && r.entries > 0) out += ` · average time in this room ${fmtClock(r.avgSec)}`;
  return out + from;
}
