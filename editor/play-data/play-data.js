// Play data viewer: the game's log (js/works/playdata/analytics.js + observe.js) and the editors' log
// (editor/shared/track.js) as a tester sends them (JUMP-work/play-data/*.json or the title menu export).
// Everything is read in the page; nothing is sent anywhere.
import { MAPS } from '../../js/works/room-maps.js';
import { $, h, toast } from '../shared/common.js';
import { startIcons } from '../shared/icons.js';
import { logKind, mergeGameLogs, splitSessions } from '../shared/play-data-logic.js';
import { humanSpriteName } from '../shared/words.js'; // plain drawing names in the counts (V2-coverage-7)
import { sampleGameLog, SAMPLE_NAME } from './sample-log.js'; // made-up example log (BEG-14)

startIcons();
const GAME_KEY = 'jump-mv:jump.works.analytics.v1', EDITOR_KEY = 'jump.editor.analytics.v1';
let files = []; // { name, kind: 'game' | 'editor', data }

// --- loading ---------------------------------------------------------------------------------
const kindOf = logKind; // shared with the Room editor's play data (editor/shared/play-data-logic.js)
function add(name, text) {
  let d;
  try { d = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return toast(`${name}: not JSON (${e.message})`, 3500); }
  const kind = kindOf(d);
  if (!kind) return toast(`${name}: not a JUMP play log`, 3500);
  files = files.filter(f => f.name !== name);
  files.push({ name, kind, data: d });
}
async function readFiles(list) {
  for (const f of list) {
    if (/\.zip$/i.test(f.name)) { toast('Unzip it first, then open the files in play-data.', 3500); continue; }
    add(f.name, await f.text());
  }
  show();
}
$('#open').onclick = () => {
  const i = h('input', { type: 'file', accept: '.json,application/json', multiple: true });
  i.onchange = () => readFiles([...i.files]);
  i.click();
};
$('#mine').onclick = () => {
  // V2-COV-11: switching to your own logs drops the made-up sample everywhere (chips and
  // sections must show only what is actually on screen now — the sample's Nov 2023 sessions
  // must not merge into your own game section).
  files = files.filter(f => f.name !== SAMPLE_NAME);
  let n = 0;
  for (const [key, name] of [[GAME_KEY, 'this browser: game'], [EDITOR_KEY, 'this browser: editors']]) {
    const t = localStorage.getItem(key);
    if (t) { add(name, t); n++; }
  }
  if (!n) toast('Nothing logged in this browser yet.');
  show();
};
$('#sample').onclick = () => { add(SAMPLE_NAME, sampleGameLog()); show(); };
$('#clear').onclick = () => { files = []; show(); };
const drop = $('#drop');
addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); readFiles([...e.dataTransfer.files]); });

// --- helpers ---------------------------------------------------------------------------------
const fmtDur = s => { s = Math.round(s || 0); if (s < 60) return `${s}s`; const m = Math.floor(s / 60); if (m < 60) return `${m}m ${s % 60}s`; return `${Math.floor(m / 60)}h ${m % 60}m`; };
const fmtWhen = ms => new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const count = (list, key) => { const o = {}; for (const e of list) { const k = typeof key === 'function' ? key(e) : e[key]; if (k !== undefined && k !== null && k !== '') o[k] = (Object.hasOwn(o, k) ? o[k] : 0) + 1; } return o; };
const top = (o, n = 99) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
const sum = o => Object.values(o || {}).reduce((a, v) => a + (typeof v === 'number' ? v : sum(v)), 0);
function addInto(into, d) { for (const [k, v] of Object.entries(d || {})) { if (k === '__proto__') continue; if (typeof v === 'number') into[k] = (Object.hasOwn(into, k) ? into[k] : 0) + v; else if (v && typeof v === 'object') { const cur = Object.hasOwn(into, k) ? into[k] : null; addInto(cur && typeof cur === 'object' ? cur : (into[k] = {}), v); } } return into; }
const tile = (label, value) => h('div', { class: 'tile' }, h('b', {}, String(value)), h('span', {}, label));
const box = (title, ...kids) => h('div', { class: 'box' }, h('h3', {}, title), ...kids);
const none = text => h('p', { class: 'empty' }, text || 'nothing yet');
const chips = (pairs, cls = '') => pairs.length ? h('div', { class: 'chips' }, pairs.map(([k, v]) => h('span', { class: `chip ${cls}` }, v === undefined ? k : `${k} ×${v}`))) : none();
// A table with sortable columns: cols [{ key, label, num, fmt }], rows [{...}].
function table(cols, rows, { onPick, picked } = {}) {
  let by = cols.find(c => c.sort) || null, dir = -1;
  const t = h('table');
  function fill() {
    const list = by ? [...rows].sort((a, b) => { const x = a[by.key], y = b[by.key]; return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * dir; }) : rows;
    t.replaceChildren(h('tr', {}, cols.map(c => h('th', { class: c.num ? 'n' : '', title: 'Sort', onclick: () => { dir = by === c ? -dir : -1; by = c; fill(); } }, c.label + (by === c ? (dir < 0 ? ' ▾' : ' ▴') : '')))),
      ...list.map(r => h('tr', { class: `${onPick ? 'pick' : ''} ${picked && picked === r.id ? 'on' : ''}`, onclick: onPick ? () => onPick(r) : null },
        cols.map(c => h('td', { class: c.num ? 'n' : '' }, c.fmt ? c.fmt(r[c.key], r) : String(r[c.key] ?? ''))))));
  }
  fill();
  return t;
}
const barFmt = (max, f = v => v) => v => h('span', {}, h('i', { class: 'bar', style: `width:${max ? Math.round(60 * v / max) : 0}px` }), String(f(v)));

// --- the game ---------------------------------------------------------------------------------
// Merging logs and splitting sessions lives in editor/shared/play-data-logic.js, shared with the Room
// editor's play data overlay; the viewer only draws it.
function gameData() {
  const g = files.filter(f => f.kind === 'game');
  if (!g.length) return null;
  return mergeGameLogs(g.map(f => f.data));
}
const sessions = splitSessions;
function rooms(events, roomStats, heat) {
  const r = {}, of = id => (id === '__proto__' || id == null)
    ? { id, entries: 0, time: 0, deaths: 0, damage: 0, hazards: 0, kills: 0, shots: 0, idle: 0, causes: {}, killed: {} }
    : (Object.hasOwn(r, id) ? r[id] : (r[id] = { id, entries: 0, time: 0, deaths: 0, damage: 0, hazards: 0, kills: 0, shots: 0, idle: 0, causes: {}, killed: {} }));
  for (const e of events) {
    if (!e || typeof e !== 'object') continue;
    if (e.type === 'room_enter') of(e.room).entries++;
    else if (e.type === 'room_exit') of(e.room).time += e.dur || 0;
    else if (e.type === 'death') of(e.room).deaths++;
    else if (e.type === 'damage') { const x = of(e.room); x.damage++; x.causes[e.cause] = (Object.hasOwn(x.causes, e.cause) ? x.causes[e.cause] : 0) + 1; }
    else if (e.type === 'hazard') { const x = of(e.room); x.hazards++; x.causes[e.cause] = (Object.hasOwn(x.causes, e.cause) ? x.causes[e.cause] : 0) + 1; }
    else if (e.type === 'kill') { const x = of(e.room); x.kills++; x.killed[e.kind] = (Object.hasOwn(x.killed, e.kind) ? x.killed[e.kind] : 0) + 1; }
    else if (e.type === 'idle' && e.room) of(e.room).idle++;
  }
  for (const [id, s] of Object.entries(roomStats)) { const x = of(id); x.shots = sum(s.fired || {}); x.stats = s; }
  for (const id of Object.keys(heat)) { const x = of(id); if (!x.time) x.time = sum(heat[id]); }
  return Object.values(r).filter(x => x.id && x.id !== 'null');
}

function heatmap(id, heat, events) {
  const map = MAPS[id];
  const cells = heat[id] || {};
  const pts = events.filter(e => e.room === id && Number.isFinite(e.x) && Number.isFinite(e.y) && ['death', 'damage', 'hazard', 'kill'].includes(e.type));
  let cols = map ? map[0].length : 30, rows = map ? map.length : 17;
  if (!map) for (const k of Object.keys(cells)) { const [x, y] = k.split(',').map(Number); cols = Math.max(cols, x * 2 + 2); rows = Math.max(rows, y * 2 + 2); }
  const s = Math.max(3, Math.min(24, Math.floor(860 / cols)));
  const c = h('canvas', { width: cols * s, height: rows * s }), g = c.getContext('2d');
  g.fillStyle = '#1a1622'; g.fillRect(0, 0, c.width, c.height);
  if (map) for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const ch = map[r][q];
    const col = '#XY'.includes(ch) ? '#4a4458' : ch === '=' ? '#6e5a3a' : '^v<>~'.includes(ch) ? '#7a3030' : null;
    if (!col) continue;
    g.fillStyle = col;
    if (ch === '=') g.fillRect(q * s, r * s, s, Math.max(1, s / 4)); else g.fillRect(q * s, r * s, s, s);
  }
  const max = Math.max(0, ...Object.values(cells));
  for (const [k, v] of Object.entries(cells)) {
    const [x, y] = k.split(',').map(Number), a = Math.sqrt(v / max);
    g.fillStyle = `rgba(255,${Math.round(200 - 150 * a)},40,${0.15 + 0.6 * a})`;
    g.fillRect(x * 2 * s, y * 2 * s, 2 * s, 2 * s);
  }
  const mark = { kill: '#7fcf8f', damage: '#f2a040', hazard: '#ff5fa0', death: '#ff3030' };
  for (const e of pts) {
    const x = e.x * s + s / 2, y = e.y * s;
    g.fillStyle = g.strokeStyle = mark[e.type];
    if (e.type === 'death') { g.lineWidth = 2; const d = Math.max(4, s * 0.7); g.beginPath(); g.moveTo(x - d, y - d); g.lineTo(x + d, y + d); g.moveTo(x + d, y - d); g.lineTo(x - d, y + d); g.stroke(); }
    else { g.beginPath(); g.arc(x, y - (e.type === 'kill' ? s / 2 : 0), Math.max(2, s * 0.35), 0, 7); g.fill(); }
  }
  return c;
}

function showGame(G, out) {
  const ev = G.events, ss = sessions(ev);
  const deaths = ev.filter(e => e.type === 'death'), kills = ev.filter(e => e.type === 'kill');
  const playTime = ev.filter(e => e.type === 'room_exit').reduce((a, e) => a + (e.dur || 0), 0);
  const R = rooms(ev, G.roomStats, G.heat);
  const visited = new Set(ev.filter(e => e.type === 'room_enter').map(e => e.room));
  const idle = ev.filter(e => e.type === 'active').reduce((a, e) => a + (e.idle || 0), 0);
  const pauses = ev.filter(e => e.type === 'resume').reduce((a, e) => a + (e.dur || 0), 0);
  out.append(
    h('h2', { 'data-icon': 'play' }, 'The game'),
    // V2-coverage-11: name the source files under the section heading, so a sample still on
    // screen next to this browser's own editor log can never read as the same source.
    h('div', { class: 'hint' }, `From: ${files.filter(f => f.kind === 'game').map(f => f.name).join(', ') || 'game log'}`),
    h('div', { class: 'tiles' },
      tile('sessions', ss.length), tile('time in rooms', fmtDur(playTime)), tile('rooms seen', `${visited.size}/${Object.keys(MAPS).length}`),
      tile('deaths', deaths.length), tile('enemies killed', kills.length), tile('bosses beaten', ev.filter(e => e.type === 'boss_defeat').length),
      tile('items picked up', ev.filter(e => e.type === 'pickup').length), tile('time idle (no input)', fmtDur(idle)), tile('time paused', fmtDur(pauses)),
      tile('errors', ev.filter(e => e.type === 'error').length)));

  // sessions
  out.append(h('h2', { 'data-icon': 'film' }, 'Sessions'), table([
    { key: 'when', label: 'started', fmt: (v, r) => fmtWhen(r.start) },
    { key: 'len', label: 'length', num: true, fmt: fmtDur },
    { key: 'rooms', label: 'rooms', num: true }, { key: 'deaths', label: 'deaths', num: true }, { key: 'kills', label: 'kills', num: true },
    { key: 'path', label: 'route (rooms in order; red: died there)', fmt: v => v },
  ], ss.slice().reverse().map((s, i) => {
    const route = [];
    for (const e of s.events) {
      if (e.type === 'room_enter' && route[route.length - 1]?.id !== e.room) route.push({ id: e.room, d: 0 });
      else if (e.type === 'death' && route.length) route[route.length - 1].d++;
    }
    return { id: i, start: s.start, len: (s.end - s.start) / 1000, rooms: new Set(route.map(r => r.id)).size, deaths: s.events.filter(e => e.type === 'death').length,
      kills: s.events.filter(e => e.type === 'kill').length,
      path: h('div', { class: 'chips' }, route.slice(0, 80).map(r => h('span', { class: `chip ${r.d ? 'd' : ''}`, title: r.d ? `died ${r.d}x` : '' }, r.d ? `${r.id} ✕${r.d}` : r.id)), route.length > 80 ? h('span', { class: 'hint' }, `+${route.length - 80}`) : null) };
  })));

  // rooms + heatmap
  const maxT = Math.max(0, ...R.map(r => r.time)), maxD = Math.max(0, ...R.map(r => r.deaths));
  const right = h('div'), mapBox = h('div', { class: 'mapbox' }), side = h('div');
  let picked = (R.slice().sort((a, b) => b.time - a.time)[0] || {}).id;
  function pick(id) {
    picked = id;
    const r = R.find(x => x.id === id);
    mapBox.replaceChildren(heatmap(id, G.heat, ev));
    side.replaceChildren(
      h('h3', { style: 'color:var(--gold);margin:0 0 6px' }, `${id}${MAPS[id] ? '' : ' (no map in this copy)'}`),
      box('hurt by', chips(top(r ? r.causes : {}))),
      box('killed', chips(top(r ? r.killed : {}))),
      box('the game\'s counters here', r && r.stats ? h('div', { class: 'chips' }, Object.entries(r.stats).map(([k, v]) => h('span', { class: 'chip' }, typeof v === 'number' ? `${k} ${+v.toFixed(1)}` : `${k}: ${Object.entries(v).map(([a, b]) => `${a} ${b}`).join(', ')}`))) : none()));
    renderTable();
  }
  function renderTable() {
    right.replaceChildren(table([
      { key: 'id', label: 'room' },
      { key: 'time', label: 'time', num: true, sort: true, fmt: barFmt(maxT, fmtDur) },
      { key: 'entries', label: 'visits', num: true },
      { key: 'deaths', label: 'deaths', num: true, fmt: barFmt(maxD) },
      { key: 'damage', label: 'hits taken', num: true }, { key: 'hazards', label: 'hazards', num: true },
      { key: 'kills', label: 'kills', num: true }, { key: 'shots', label: 'shots', num: true }, { key: 'idle', label: 'went idle', num: true },
    ], R, { onPick: r => pick(r.id), picked }));
  }
  out.append(h('h2', { 'data-icon': 'room' }, 'Rooms (click one for its heatmap)'), right,
    h('div', { class: 'legend', style: 'margin:12px 0 6px' }, h('span', {}, h('i', { style: 'background:#ffa028' }), 'time spent (brighter: longer)'), h('span', {}, h('i', { style: 'background:#ff3030' }), '✕ death'),
      h('span', {}, h('i', { style: 'background:#f2a040' }), 'hit by an enemy'), h('span', {}, h('i', { style: 'background:#ff5fa0' }), 'hazard (spikes, slag)'), h('span', {}, h('i', { style: 'background:#7fcf8f' }), 'enemy killed')),
    h('div', { class: 'split' }, mapBox, side));
  if (picked) pick(picked); else renderTable();

  // everything else
  const ui = {}; for (const e of ev.filter(e => e.type === 'ui_close')) ui[e.kind] = (Object.hasOwn(ui, e.kind) ? ui[e.kind] : 0) + (e.dur || 0);
  const bosses = {}; for (const e of ev) if ((e.type === 'boss_start' || e.type === 'boss_defeat') && e.boss !== '__proto__') { const b = Object.hasOwn(bosses, e.boss) ? bosses[e.boss] : (bosses[e.boss] = { tries: 0, wins: 0 }); if (e.type === 'boss_start') b.tries++; else b.wins++; }
  const bossDeaths = count(deaths.filter(e => e.boss), 'boss');
  const hook = count(ev.filter(e => /^hook_/.test(e.type)), e => e.type.slice(5));
  const perf = ev.filter(e => e.type === 'perf');
  const sess = ev.filter(e => e.type === 'session');
  out.append(h('h2', { 'data-icon': 'info' }, 'Details'), h('div', { class: 'cols' },
    box('deaths by cause', chips(top(count(deaths, 'cause')), 'd')),
    box('bosses (tries / beaten / deaths)', Object.keys(bosses).length ? h('div', { class: 'chips' }, Object.entries(bosses).map(([k, b]) => h('span', { class: 'chip b' }, `${k}: ${b.tries} / ${b.wins} / ${bossDeaths[k] || 0}`))) : none()),
    box('kills by enemy', chips(top(count(kills, 'kind')))),
    box('kills by weapon (last hit)', chips(top(count(kills, e => e.by || '?')))),
    box('items, in order', chips(ev.filter(e => e.type === 'pickup').map(e => [`${e.item} (${e.room})`]))),
    box('modules equipped', chips(top(count(ev.filter(e => e.type === 'equip' || e.type === 'module'), e => e.id || e.module)))),
    box('grappling hook', chips(top(hook))),
    box('windows opened (total time)', chips(top(ui).map(([k, v]) => [`${k} ${fmtDur(v)}`]))),
    box('menu screens', chips(top(count(ev.filter(e => e.type === 'menu'), 'screen')))),
    box('settings changed', chips(ev.filter(e => e.type === 'setting').slice(-30).map(e => [`${e.key} → ${e.value}`]))),
    box('controls', chips([...top(count(ev.filter(e => e.type === 'device'), 'to')).map(([k, v]) => [`aimed with ${k}`, v]), ...(ev.some(e => e.type === 'pad') ? [['controller connected']] : [])])),
    box('window size, how it was opened', chips(top(count(sess, e => `${e.w}x${e.h}${e.file ? ' · JUMP.html' : ''}${e.playtest ? ' · play-test' : ''}`)))),
    box('frames a second (each minute)', perf.length ? h('div', {}, `average ${Math.round(perf.reduce((a, e) => a + e.fps, 0) / perf.length)}, worst ${Math.min(...perf.map(e => e.worst))}`,
      h('div', { class: 'hint' }, `slow minutes (under 50): ${perf.filter(e => e.fps < 50).length} of ${perf.length}`)) : none()),
    box('retries, rests, shortcuts', chips([['retries', ev.filter(e => e.type === 'retry').length], ['rests', ev.filter(e => e.type === 'rest').length], ['shortcuts opened', ev.filter(e => e.type === 'shortcut').length], ['blocked (locked)', ev.filter(e => e.type === 'blocked').length]])),
    box('errors', ev.filter(e => e.type === 'error').length ? h('div', { class: 'msg' }, top(count(ev.filter(e => e.type === 'error'), 'msg'), 20).map(([m, n]) => h('div', { class: 'err' }, `${n}× ${m}`))) : none('none'))));
}

// --- the editors -------------------------------------------------------------------------------
function showEditor(out) {
  const ed = files.filter(f => f.kind === 'editor');
  if (!ed.length) return;
  const seen = new Set(), ev = [], minutes = {};
  for (const f of ed) {
    for (const e of f.data.events) { const k = JSON.stringify(e); if (!seen.has(k)) { seen.add(k); ev.push(e); } }
    addInto(minutes, f.data.minutes || {});
  }
  ev.sort((a, b) => a.t - b.t);
  const of = t => ev.filter(e => e.type === t);
  const saves = of('save'), failed = saves.filter(e => !e.ok);
  const days = {}; for (const [k, v] of Object.entries(minutes)) { const [day, page] = k.split(' '); if (day === '__proto__') continue; (Object.hasOwn(days, day) ? days[day] : (days[day] = {}))[page] = v; }
  out.append(
    h('h2', { 'data-icon': 'tiles' }, 'The editors'),
    h('div', { class: 'hint' }, `From: ${ed.map(f => f.name).join(', ') || 'editor log'}`),
    h('div', { class: 'tiles' },
      tile('active time', fmtDur(sum(minutes) * 60)), tile('days used', Object.keys(days).length), tile('saves', saves.length), tile('saves that failed a check', failed.length),
      tile('new rooms', of('new_room').length), tile('new drawings', of('new_drawing').length), tile('play-tests', of('playtest').length), tile('cuts from game art', of('cut').length)),
    h('div', { class: 'cols', style: 'margin-top:14px' },
      box('active minutes per day', table([{ key: 'day', label: 'day' }, { key: 'rooms', label: 'Room editor', num: true }, { key: 'sprites', label: 'Art editor', num: true }],
        Object.entries(days).sort().reverse().map(([day, p]) => ({ day, rooms: p.rooms || 0, sprites: p.sprites || 0 })))),
      box('rooms worked on (clicks)', chips(top(count(ev.filter(e => e.page === 'rooms'), 'room'), 30))),
      box('drawings worked on (clicks)', chips(top(count(ev.filter(e => e.page === 'sprites'), 'art'), 30).map(([k, v]) => [humanSpriteName(k), v]))),
      box('most used buttons', chips(top(count(of('click'), e => e.text || e.id), 30))),
      box('art tools used', chips(top(count(ev.filter(e => e.page === 'sprites' && e.type === 'click'), 'tool')))),
      box('shortcuts', chips(top(count(of('key'), 'key'), 25))),
      box('new drawings (kind, size)', chips(of('new_drawing').map(e => [`${e.kind} ${e.w}x${e.h}${e.like ? ` like ${e.like}` : ''}`]))),
      box('new rooms', chips(of('new_room').map(e => [`${e.id} ${e.w}x${e.h}`]))),
      box('check failures (newest first)', failed.length ? h('div', { class: 'msg' }, failed.slice(-15).reverse().map(e => h('div', { class: 'err' }, `${fmtWhen(e.t)} · ${e.page} · ${e.first || `${e.errors} problems`}`))) : none('none')),
      box('imports', chips(of('import').map(e => [`${e.how}${e.conflicts ? ` (${e.conflicts} rooms both changed)` : ''}${e.ok === false ? ' failed' : ''}`]))),
      box('errors', of('error').length ? h('div', { class: 'msg' }, top(count(of('error'), 'msg'), 15).map(([m, n]) => h('div', { class: 'err' }, `${n}× ${m}`))) : none('none'))));
}

function show() {
  const out = $('#out');
  $('#files').replaceChildren(...files.map(f => h('span', { class: 'chip' }, `${f.kind === 'game' ? '▶' : '✎'} ${f.name} · ${f.data.events.length} records`)));
  out.replaceChildren();
  if (!files.length) return out.append(none('No data open yet. Open a tester\'s files above, look at this browser\'s own logs, or press “See a sample” for a made-up example.'));
  const G = gameData();
  if (G) showGame(G, out);
  showEditor(out);
}
show();
