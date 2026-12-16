// The Room editor's "Play data" overlay: deaths and time spent over the room being edited, the
// summary card, and deadliest-room tinting on the world map. The log itself is read fresh from
// this browser's game log (the same keys js/works/playdata/analytics.js writes, read by the Play data
// viewer at editor/play-data/); all parsing and counting is editor/shared/play-data-logic.js.
// Hooks in editor/rooms/rooms.js: the toggle button (key D), drawPlayData() in the canvas draw,
// mapTintForRoom() in the world map, and refreshPlayData() on room change.
import { $, h, toast } from '../shared/common.js';
import { GAME_LOG_KEYS, parseGameLog, mergeGameLogs, aggregate, formatSummary, topDeadliest, heatCells, deathTiles, causeLabel } from '../shared/play-data-logic.js';

let on = false, mode = 'all', inited = false;
let log = null;         // merged game log ({ events, heat, roomStats }) or null
let agg = null;         // aggregate(log, mode)
let sourceName = '';    // where the log came from, for the card's small print
let opts = {};          // { roomId(), tileAt(c, r), redraw(), openRoom(id) }

const roomId = () => { try { return opts.roomId ? opts.roomId() : null; } catch { return null; } };
const redraw = () => { try { if (opts.redraw) opts.redraw(); } catch { /* editor still loading */ } };
const tileCharAt = (c, r) => { try { return opts.tileAt ? opts.tileAt(c, r) : undefined; } catch { return undefined; } };

function loadBrowserLogs() {
  const logs = [];
  for (const key of GAME_LOG_KEYS) {
    let text = null;
    try { text = localStorage.getItem(key); } catch { /* storage unavailable */ }
    if (!text) continue;
    const parsed = parseGameLog(text);
    if (parsed && !logs.some(l => JSON.stringify(l.events) === JSON.stringify(parsed.events))) logs.push(parsed);
  }
  log = logs.length ? mergeGameLogs(logs) : null;
  sourceName = logs.length ? "this browser's game log" : '';
  agg = aggregate(log, mode);
}

export function togglePlayData(force) {
  on = force !== undefined ? !!force : !on;
  const btn = $('#playDataBtn');
  if (btn) { btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on)); }
  if (on) loadBrowserLogs(); // fresh: a play-test may have logged more in another tab
  renderCard();
  redraw();
}
export const playDataOn = () => on;
export function refreshPlayData() { if (inited) renderCard(); }

// --- the summary card ----------------------------------------------------------------------------
const FILTER_LABELS = { all: 'All sessions', latest: 'Only the latest', playtest: 'Only play-tests' };

function renderCard() {
  const card = $('#playDataCard');
  if (!card) return;
  card.hidden = !on;
  if (!on) return;
  const id = roomId(), r = id && agg ? agg.rooms[id] : null;
  const tileChar = r && r.hottest ? tileCharAt(r.hottest.x, r.hottest.y) : undefined;
  const top = topDeadliest(agg, 3);
  const kids = [
    h('div', { class: 'pd-head' },
      h('b', { class: 'pd-title' }, `Play data${id ? ` · ${id}` : ''}`),
      h('select', { class: 'pd-filter', title: 'Which play sessions to show',
        onchange: e => { mode = e.target.value; agg = aggregate(log, mode); renderCard(); redraw(); } },
        Object.entries(FILTER_LABELS).map(([v, label]) => h('option', { value: v, selected: mode === v }, label)))),
  ];
  if (!agg || !agg.hasData) {
    kids.push(
      h('p', { class: 'pd-empty' }, 'No play data yet. Play the game (or press Play) and come back.'),
      h('p', { class: 'pd-note' }, 'This reads the log kept in this browser. You can also open a play-data file someone sent you.'));
  } else {
    kids.push(h('p', { class: 'pd-summary' }, formatSummary(agg, id, tileChar)));
    kids.push(h('p', { class: 'pd-top' },
      top.length
        ? ['Deadliest rooms: ', ...top.flatMap((t, i) => [
            i ? ' · ' : '',
            h('button', { class: 'pd-room', title: `Open ${t.id}`, onclick: () => { if (opts.openRoom) opts.openRoom(t.id); } }, `${t.id} (${t.deaths})`),
          ])]
        : 'No deaths recorded yet.'));
    kids.push(h('div', { class: 'pd-legend' },
      h('span', {}, h('i', { class: 'pd-dot dead' }), 'deaths'),
      r && r.heatTotal > 0 ? h('span', {}, h('i', { class: 'pd-dot time' }), 'time spent') : null));
    if (agg.heatScaled && agg.hasHeat) kids.push(h('p', { class: 'pd-note' }, 'Gold time-spent is scaled to the sessions you picked (the log keeps it for all sessions together).'));
    if (sourceName) kids.push(h('p', { class: 'pd-note' }, `From ${sourceName}.`));
  }
  kids.push(h('div', { class: 'pd-actions' },
    h('button', { 'data-icon': 'refresh', title: 'Read this browser’s game log again', onclick: () => { loadBrowserLogs(); renderCard(); redraw(); toast(log ? 'Play data reloaded from this browser.' : 'No play data in this browser yet.'); } }, 'Reload'),
    h('button', { 'data-icon': 'upload', title: 'Open a game play-data file (play-data/game.json or a title-menu export)', onclick: openFile }, 'Open file…')));
  card.replaceChildren(...kids);
}

function openFile() {
  const i = h('input', { type: 'file', accept: '.json,application/json' });
  i.onchange = async () => {
    const f = i.files[0];
    if (!f) return;
    const parsed = parseGameLog(await f.text());
    if (!parsed) return toast(`${f.name}: not a game play-data file.`, 3500);
    log = mergeGameLogs([parsed]);
    sourceName = `the file ${f.name}`;
    agg = aggregate(log, mode);
    renderCard(); redraw();
  };
  i.click();
}

// --- drawing on the room canvas ------------------------------------------------------------------
// Called by rooms.js with the canvas transform already moved to the room's top-left corner and
// s = pixels (screen) per tile, so everything here is in screen pixels.
export function drawPlayData(g, s) {
  if (!on || !agg || !s) return;
  const id = roomId(), r = id && agg.rooms[id];
  if (!r) return;
  // time spent: soft gold blobs over 2x2-tile cells, brighter where players stayed longer
  if (r.heatMax > 0) {
    for (const c of heatCells(agg, id)) {
      const a = 0.08 + 0.50 * Math.sqrt(Math.min(1, c.sec / r.heatMax));
      const cx = (c.cx * 2 + 1) * s, cy = (c.cy * 2 + 1) * s, rad = 1.6 * s;
      const grad = g.createRadialGradient && g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      if (!grad || !grad.addColorStop) continue;
      grad.addColorStop(0, `rgba(255,196,64,${a.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,196,64,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fill();
    }
  }
  const tiles = deathTiles(agg, id);
  // many deaths in one tile: a red heat blob under the skull
  for (const t of tiles) {
    if (t.count < 3) continue;
    const cx = (t.x + 0.5) * s, cy = (t.y + 0.5) * s, rad = Math.min(s * 3.4, s * (1.1 + 0.45 * Math.sqrt(t.count)));
    const grad = g.createRadialGradient && g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    if (!grad || !grad.addColorStop) continue;
    grad.addColorStop(0, 'rgba(255,36,36,0.62)');
    grad.addColorStop(0.6, 'rgba(255,36,36,0.30)');
    grad.addColorStop(1, 'rgba(255,36,36,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.fill();
  }
  for (const t of tiles) {
    const cx = (t.x + 0.5) * s, cy = (t.y + 0.5) * s;
    if (t.count === 2) { skull(g, cx - s * 0.24, cy, s * 0.28); skull(g, cx + s * 0.24, cy, s * 0.28); }
    else skull(g, cx, cy, s * (t.count >= 3 ? 0.32 : 0.37));
    if (t.count > 1) badge(g, cx + s * 0.36, cy - s * 0.36, Math.max(8, s * 0.24), t.count);
  }
}

// A red skull dot: round head, dark eyes, little teeth lines. r is the head radius in pixels.
function skull(g, cx, cy, r) {
  r = Math.max(4, r);
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, 7);
  g.fillStyle = '#ff3b30'; g.fill();
  g.lineWidth = Math.max(1, r * 0.16); g.strokeStyle = '#2a0d0d'; g.stroke();
  g.fillStyle = '#1c0606';
  for (const dx of [-0.34, 0.34]) { g.beginPath(); g.arc(cx + dx * r, cy - r * 0.08, Math.max(0.8, r * 0.20), 0, 7); g.fill(); }
  g.strokeStyle = '#1c0606'; g.lineWidth = Math.max(0.8, r * 0.12);
  g.beginPath();
  g.moveTo(cx - r * 0.28, cy + r * 0.52); g.lineTo(cx - r * 0.28, cy + r * 0.80);
  g.moveTo(cx + r * 0.28, cy + r * 0.52); g.lineTo(cx + r * 0.28, cy + r * 0.80);
  g.stroke();
  g.restore();
}
function badge(g, cx, cy, r, n) {
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, 7);
  g.fillStyle = '#0d0b12'; g.fill();
  g.lineWidth = 1.5; g.strokeStyle = '#ff3b30'; g.stroke();
  g.fillStyle = '#fff'; g.font = `bold ${Math.round(r * 1.15)}px monospace`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n), cx, cy + 0.5);
  g.restore();
}

// --- the world map tint ---------------------------------------------------------------------------
export function mapTintForRoom(id) {
  if (!on || !agg || !agg.maxDeaths) return null;
  const d = (agg.rooms[id] || {}).deaths || 0;
  if (!d) return null;
  return `rgba(255,48,48,${(0.28 + 0.62 * Math.sqrt(d / agg.maxDeaths)).toFixed(2)})`;
}

// Kept for callers that only need the label of a cause (tests, future hints).
export { causeLabel };

// --- setup -----------------------------------------------------------------------------------------
export function initPlayData(o = {}) {
  if (inited) { opts = o; renderCard(); return; }
  inited = true;
  opts = o;
  const btn = $('#playDataBtn');
  if (btn) { btn.onclick = () => togglePlayData(); btn.setAttribute('aria-pressed', 'false'); }
  if (!$('#playDataCard')) {
    const stage = $('#stage');
    if (stage) stage.append(h('div', { id: 'playDataCard', class: 'pd-card', hidden: true }));
  }
  loadBrowserLogs();
  renderCard();
  // a play-test in another tab updates the log there; notice it here
  addEventListener('storage', e => {
    if (e.key && GAME_LOG_KEYS.includes(e.key)) { loadBrowserLogs(); if (on) { renderCard(); redraw(); } }
  });
}
