// JUMP Studio (editor/index.html): every editor in one window. A rail of workspaces on the left
// (Home, World, Art, Characters, Writing, Play data), the views of the open workspace on top, and
// the editor pages in frames below. A page is loaded the first time it is shown and then kept, so
// switching back is instant and nothing is lost. editor/shared/embed.js is the page side.
//
// - Find anything (Ctrl+K): rooms, drawings, enemies, bosses and actions (editor/studio/search.js).
// - One save light for all editors: what is unsaved, and where.
// - When one editor saves, the others that have nothing unsaved reload before they show again, so
//   no editor ever saves over newer work with an old copy.

import { WORKSPACES, VIEWS, viewById, workspaceOf, viewForPage, studioHash, parseStudioHash, pageUrl } from './workspaces.js';
import { buildIndex, search, KIND_LABEL } from './search.js';
import { $, h, loadData, serverUp, lastRoom, frameCanvas, toast } from '../shared/common.js';
import { startIcons, icon } from '../shared/icons.js';
import { startTracking, etrack } from '../shared/track.js';
import { createPlayDock } from './play-dock.js';
import { PLAY_CHOICES, PLAY_WHERE, playTabUrl } from './play-options.js'; // one Play concept (BEG-16)

const frames = new Map(); // page -> { el, ready, dirty, stale, hash, queue: [msg] }
let current = null;       // the view shown
const lastViewOf = {};    // workspace -> the view last shown in it
let serverOn = null;

// --- the frames ---------------------------------------------------------------------------------
function frameFor(page, inner) {
  let f = frames.get(page);
  if (f) return f;
  const el = h('iframe', { class: 'page', src: pageUrl(page, inner), title: `${(viewForPage(page) || { label: page }).label} editor`, allow: 'fullscreen' });
  f = { el, ready: false, booted: false, dirty: false, stale: false, hash: inner || '', queue: [], page };
  frames.set(page, f);
  $('#frames').append(el);
  return f;
}
const pageOfCurrent = () => current && viewById(current).page;
function send(f, msg) {
  if (!f.ready) { f.queue.push(msg); return; }
  f.el.contentWindow.postMessage(msg, location.origin);
}

// First-visit cards for the workspaces the Room tour does not cover (BEG-15): shown once per
// view, dismissible, above the page (never over its controls). The Room editor keeps its own
// guided tour (editor/rooms/tour.js); these are the 3-step equivalent for a first look around.
const FIRST_VISIT = {
  art: { key: 'jump-studio:first-art2', text: 'First time in Art? Draw with the pencil, pick a colour on the right, and use Frames (right side) to make it move. “New drawing” (top) starts blank — Save puts your drawing in the game.' },
  hero: { key: 'jump-studio:first-hero', text: 'First time at the hero? Every pose of the player is on this page. Pick a pose, redraw it, and Save — the new look appears everywhere in the game.' },
  enemies: { key: 'jump-studio:first-enemies2', text: 'First time making an enemy? Pick its drawing, choose how it moves (the picture cards), set its name and toughness, then Save. Paint it into any room with its paint key — a number (1–9) or a letter.' },
  library: { key: 'jump-studio:first-library', text: 'First time in the Library? Everything in the game and everything you made is here. Pick a thing and the panel on the right says what it is, where it is used, and how to place it in your room.' },
};
function maybeFirstVisit(viewId) {
  const bar = $('#firstVisit'), fv = FIRST_VISIT[viewId];
  if (!fv) { bar.hidden = true; return; }
  let seen = true;
  try { seen = localStorage.getItem(fv.key) === 'done'; } catch { seen = true; }
  if (seen) { bar.hidden = true; return; }
  $('#firstVisitText').textContent = fv.text;
  bar.hidden = false;
  $('#firstVisitDismiss').onclick = () => {
    try { localStorage.setItem(fv.key, 'done'); } catch { /* private window */ }
    bar.hidden = true;
  };
}

function showView(id, inner = '', { press = null, push = true } = {}) {
  const v = viewById(id) || VIEWS[0];
  const want = inner || v.hash || '';
  const fresh = !frames.has(v.page);
  const f = frameFor(v.page, want);
  // An editor that is behind (another one saved since) and has nothing unsaved starts again.
  if (!fresh && f.stale && !f.dirty) { f.stale = false; f.ready = false; showLoading(true, v.page); f.el.contentWindow.location.reload(); }
  // One that is behind but has unsaved work is left alone, with a word about it.
  else if (!fresh && f.stale && f.dirty && !f.warned) { f.warned = true; toast(`${v.label}: unsaved changes here, and another editor saved since. Saving keeps both, unless both changed the same thing.`); }
  if (!fresh && want) send(f, { type: 'studio:go', inner: want });
  // Back from a view that is a place inside the page (Hero is the Art editor's hero kit): leave it.
  else if (!fresh && f.hash && VIEWS.some(x => x.page === v.page && x.hash === f.hash)) send(f, { type: 'studio:go', inner: '', reset: true });
  if (press) send(f, { type: 'studio:press', selector: press });
  for (const g of frames.values()) g.el.classList.toggle('on', g === f);
  showLoading(!f.ready, v.page);
  current = v.id;
  lastViewOf[v.workspace] = v.id;
  renderChrome();
  maybeFirstVisit(v.id);
  const hash = studioHash(v.id, want && want !== v.hash ? want : (f.page === v.page && !v.hash ? f.hash : ''));
  if (location.hash !== hash) history[push ? 'pushState' : 'replaceState'](null, '', hash);
  document.title = `${v.workspace === 'home' ? 'JUMP Studio' : `${titleOf(v)} · JUMP Studio`}`;
  etrack('studio_view', { view: v.id });
  // Keys go to the page shown, so its shortcuts work without a click first.
  setTimeout(() => { try { f.el.contentWindow.focus(); } catch { /* not ready */ } }, 0);
}
const titleOf = v => { const w = WORKSPACES.find(x => x.id === v.workspace); return w.views.length > 1 ? `${w.label} › ${v.label}` : w.label; };

function showLoading(on, page) {
  const box = $('#loading');
  box.hidden = !on;
  if (on) $('#loadingText').textContent = `Opening ${(viewForPage(page) || {}).label || 'the editor'}…`;
}

// --- messages from the pages (editor/shared/embed.js) ---------------------------------------------
addEventListener('message', e => {
  if (e.origin !== location.origin) return;
  const f = [...frames.values()].find(x => x.el.contentWindow === e.source);
  if (!f) return;
  const m = e.data || {};
  if (m.type === 'studio:hello') {
    f.ready = true; f.hash = m.hash || '';
    // Queued go/press messages flush now; the page's own press queue (embed.js) holds a press
    // until the page is booted, so it never lands on a handler-less button (BEG-1).
    for (const q of f.queue.splice(0)) send(f, q);
    if (f.page === pageOfCurrent()) { showLoading(false); syncAddress(f); }
  }
  if (m.type === 'studio:ready') { f.booted = true; }
  if (m.type === 'studio:hash') {
    f.hash = m.hash || '';
    if (f.page === pageOfCurrent()) {
      // A page can move between two views of itself (Art › Drawings and Characters › Hero).
      const v = VIEWS.find(x => x.page === f.page && x.hash && x.hash === f.hash) || viewForPage(f.page);
      if (v && v.id !== current) { current = v.id; lastViewOf[v.workspace] = v.id; renderChrome(); }
      syncAddress(f);
    }
  }
  if (m.type === 'studio:dirty') { f.dirty = !!m.dirty; renderChrome(); }
  if (m.type === 'studio:saved') {
    // Everyone else is now behind.
    for (const g of frames.values()) if (g !== f) { g.stale = true; g.warned = false; }
    renderChrome();
    if (dock) dock.notifySaved();
  }
  if (m.type === 'studio:open') {
    const v = viewById(m.target) || viewForPage(m.target);
    if (v) showView(v.id, m.inner || '', { press: m.press || null });
  }
  if (m.type === 'studio:find') openFinder();
  if (m.type === 'studio:keys') openKeys(); // ? pressed inside a frame (V2-coverage-3)
  if (m.type === 'studio:workspace') goWorkspace(m.n);
});
// The address follows the page (a room opened, a drawing picked) without a new history step.
function syncAddress(f) {
  const v = viewById(current);
  if (!v) return;
  const hash = studioHash(v.id, v.hash ? '' : f.hash);
  if (location.hash !== hash) history.replaceState(null, '', hash);
}
addEventListener('popstate', () => { const { view, inner } = parseStudioHash(location.hash); showView(view, inner, { push: false }); });

// --- rail, view tabs, save light ------------------------------------------------------------------
function renderChrome() {
  const v = viewById(current), ws = workspaceOf(current);
  $('#railItems').replaceChildren(...WORKSPACES.map((w, i) => {
    const dirty = w.views.some(x => (frames.get(x.page) || {}).dirty);
    return h('button', { class: `rail-item${w.id === ws.id ? ' on' : ''}`, role: 'tab', 'aria-selected': String(w.id === ws.id), title: `${w.label}: ${w.blurb} (Alt+${i + 1})`, onclick: () => goWorkspace(i + 1) },
      icon(w.icon), h('span', { class: 'rail-label' }, w.label), dirty ? h('span', { class: 'rail-dot', title: 'Unsaved changes' }) : '');
  }));
  $('#wsTitle').textContent = ws.label;
  $('#wsTitle').prepend(icon(ws.icon));
  $('#viewTabs').replaceChildren(...(ws.views.length > 1 ? ws.views.map(x => h('button', { class: `viewtab${x.id === v.id ? ' on' : ''}`, role: 'tab', 'aria-selected': String(x.id === v.id), onclick: () => showView(x.id) },
    x.icon ? icon(x.icon) : '', x.label, (frames.get(x.page) || {}).dirty && !x.hash ? h('span', { class: 'rail-dot' }) : '')) : []));
  renderSavePill();
}
function renderSavePill() {
  const pill = $('#savePill'), dirty = [...frames.values()].filter(f => f.dirty);
  let cls = 'ok', text = 'All saved';
  if (serverOn === false) { cls = 'off'; text = 'Server stopped — work kept here'; }
  else if (dirty.length) { cls = 'dirty'; text = `Unsaved: ${dirty.map(f => (viewForPage(f.page) || {}).label || f.page).join(', ')}`; }
  else if (serverOn === null) { cls = ''; text = 'Checking the server…'; }
  pill.className = `savepill ${cls}`;
  pill.querySelector('.txt').textContent = text;
  pill.title = serverOn === false ? 'The game server stopped. Your unsaved work is kept in the editors and saves by itself when the server is back: restart it (npm start) and keep this page open.' : dirty.length ? 'Auto-save keeps up within seconds; Ctrl+S saves now.' : 'Everything you made is in the game.';
}
function goWorkspace(n) {
  const w = WORKSPACES[n - 1];
  if (w) showView(lastViewOf[w.id] || w.views[0].id);
}

// --- find anything (Ctrl+K) -------------------------------------------------------------------------
let index = [], results = [], pick = 0, shippedRooms = null;
async function openFinder(text = '') {
  const dlg = $('#finder');
  if (!dlg.open) dlg.showModal();
  const input = $('#findInput');
  input.value = text; input.focus();
  renderFinder();
  try {
    const [data, rooms] = await Promise.all([loadData(), roomNames()]);
    index = buildIndex(data, rooms);
    index.data = data;
  } catch { index = buildIndex({}, await roomNames().catch(() => ({}))); }
  renderFinder();
}
async function roomNames() {
  if (shippedRooms) return shippedRooms;
  const [{ ROOMS }, { RECTS }] = await Promise.all([import('../../js/works/rooms.js'), import('../../js/works/world/layout.js')]);
  shippedRooms = Object.fromEntries(Object.keys(RECTS).map(id => [id, (ROOMS[id] && ROOMS[id].name) || '']));
  return shippedRooms;
}
const KIND_ICON = { action: 'bolt', view: 'right', room: 'room', drawing: 'image', enemy: 'skull', boss: 'crown' };
function renderFinder() {
  const q = $('#findInput').value;
  results = index.length ? search(index, q, 60) : [];
  pick = Math.min(pick, Math.max(0, results.length - 1));
  if (!q) pick = 0;
  const list = $('#findList');
  if (!index.length) { list.replaceChildren(h('div', { class: 'finder-empty' }, 'Reading your work…')); return; }
  if (!results.length) { list.replaceChildren(h('div', { class: 'finder-empty' }, `Nothing called “${q}”. Try a room id (A4), a drawing's name, or what you want to do (“new enemy”).`)); $('#findCount').textContent = ''; return; }
  let lastKind = null;
  const rows = [];
  results.forEach((r, i) => {
    if (!q && r.kind !== lastKind) rows.push(h('div', { class: 'finder-group' }, r.kind === 'action' ? 'Make or do' : 'Go to'));
    lastKind = r.kind;
    const pic = r.sprite && index.data && Object.hasOwn(index.data.sprites, r.sprite) ? thumb(index.data.sprites[r.sprite]) : icon(KIND_ICON[r.kind] || 'dot');
    rows.push(h('div', { class: `finder-row${i === pick ? ' on' : ''}`, role: 'option', 'aria-selected': String(i === pick), onclick: () => choose(r), onpointermove: () => { if (pick !== i) { pick = i; markPick(); } } },
      h('span', { class: 'finder-pic' }, pic),
      h('span', { class: 'finder-text' }, h('span', { class: 'finder-label' }, r.label), r.sub ? h('span', { class: 'finder-sub' }, r.sub) : ''),
      h('span', { class: `finder-kind k-${r.kind}` }, KIND_LABEL[r.kind] || r.kind)));
  });
  list.replaceChildren(...rows);
  $('#findCount').textContent = q ? `${results.length}${results.length === 60 ? '+' : ''} found` : '';
  markPick();
}
function markPick() {
  const rows = [...document.querySelectorAll('.finder-row')];
  rows.forEach((r, i) => { r.classList.toggle('on', i === pick); r.setAttribute('aria-selected', String(i === pick)); });
  if (rows[pick]) rows[pick].scrollIntoView({ block: 'nearest' });
}
function thumb(sprite) {
  const c = frameCanvas(sprite, 0), m = Math.max(c.width, c.height), k = m <= 28 ? Math.max(1, Math.floor(28 / m)) : 28 / m;
  c.style.width = `${c.width * k}px`; c.style.height = `${c.height * k}px`;
  return c;
}
function choose(r) {
  $('#finder').close();
  etrack('studio_find', { kind: r.kind, id: r.id });
  if (r.play) return play();
  if (r.keys) return openKeys();
  showView(r.view, r.inner || '', { press: r.click || null });
}
$('#findInput').addEventListener('input', () => { pick = 0; renderFinder(); });
$('#findInput').addEventListener('keydown', e => {
  // V2-coverage-2: a type=search field eats the first Esc to clear the text, so the dialog
  // never saw a cancel and stayed open. Esc always closes, query or not (as the footer says).
  if (e.key === 'Escape') { e.preventDefault(); $('#finder').close(); return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); pick = Math.min(results.length - 1, pick + 1); markPick(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); pick = Math.max(0, pick - 1); markPick(); }
  else if (e.key === 'Enter') { e.preventDefault(); if (results[pick]) choose(results[pick]); }
});
$('#finder').addEventListener('click', e => { if (e.target === $('#finder')) $('#finder').close(); });

// --- keys and play ----------------------------------------------------------------------------------
const KEYS = [
  ['Ctrl+K', 'Find anything: a room, a drawing, an enemy, an action'],
  [`Alt+1 … Alt+${WORKSPACES.length}`, WORKSPACES.map(w => w.label).join(', ')],
  ['Ctrl+S', 'Save now (the editors also save by themselves a few seconds after a change)'],
  ['P', 'Play this room here in the Room editor (over the canvas); Shift+P plays it in a new tab'],
  ['Ctrl+K › Play the game', 'Choose where to play (beside the editors or a new tab), which room, and start with Everything or Sword only'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / redo, in the Room and Art editors'],
  ['?', 'This list'],
];
function openKeys() {
  const dlg = $('#keysDlg');
  dlg.replaceChildren(h('h3', { 'data-icon': 'keyboard' }, 'Keyboard shortcuts'),
    h('table', { class: 'help' }, KEYS.map(([k, d]) => h('tr', {}, h('td', {}, ...k.split(' / ').flatMap((x, i) => [i ? ' / ' : '', h('span', { class: 'kbd' }, x)])), h('td', {}, d)))),
    h('p', { class: 'hint' }, 'Each editor has its own keys too: press its Help button.'),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}
// Play opens the game in a panel beside the editors (editor/studio/play-dock.js), at the room open
// in the Room editor, else the room you last opened. Work still unsaved saves by itself within a
// few seconds, and the game reloads then.
let dock = null;
const safeDecode = s => { try { return decodeURIComponent(s); } catch { return s; } };
const roomOf = f => { const m = /(?:^|[#&])room=([^&]+)/.exec((f && f.hash) || ''); return m ? safeDecode(m[1]) : null; };
async function dockRooms() {
  const [shipped, data] = await Promise.all([roomNames(), loadData().catch(() => ({ rooms: {} }))]);
  const mine = Object.entries(data.rooms || {}).filter(([id]) => !(id in shipped)).map(([id, r]) => [id, (r && r.name) || 'yours']);
  return [...Object.entries(shipped), ...mine];
}
// One Play concept (BEG-16): Ctrl+K › Play the game opens (the topbar button is gone: the Room editor has its own Play) a small popover — Where (beside the
// editors / in a new tab) · Which room · Start with (Everything / Sword only) — instead of
// three different Play buttons meaning three different things. The Room editor's P key still
// plays the room being painted over its canvas; the popover says so.
let playBuilt = false;
function buildPlayDialog() {
  if (playBuilt) return;
  playBuilt = true;
  $('#playWhere').replaceChildren(...PLAY_WHERE.map(w => h('option', { value: w.id }, w.label)));
  $('#playChoice').replaceChildren(...PLAY_CHOICES.map(c => h('option', { value: c.id }, c.label)));
  $('#playGo').onclick = playFromDialog;
  $('#playCancel').onclick = () => $('#playDlg').close();
  $('#playCloseDock').onclick = () => { $('#playDlg').close(); if (dock) dock.close(); };
}
async function play() {
  buildPlayDialog();
  const room = (current === 'rooms' && roomOf(frames.get('rooms'))) || lastRoom() || 'A1';
  const sel = $('#playRoom');
  sel.replaceChildren(...(await dockRooms().catch(() => [[room, '']])).map(([id, name]) =>
    h('option', { value: id, selected: id === room }, name ? `${id} · ${name}` : id)));
  $('#playCloseDock').hidden = !(dock && dock.isOpen());
  $('#playDlg').showModal();
}
async function playFromDialog() {
  const dlg = $('#playDlg');
  const room = $('#playRoom').value || 'A1';
  const choice = $('#playChoice').value || 'everything';
  const where = $('#playWhere').value || 'beside';
  dlg.close();
  if (where === 'tab') {
    window.open(playTabUrl(room, choice), 'jump-playtest');
    etrack('studio_play', { room, where, choice });
    return;
  }
  if (!dock) dock = createPlayDock({ host: $('#frames'), rooms: dockRooms });
  await dock.open(room, { choice });
  const dirty = [...frames.values()].filter(f => f.dirty).map(f => (viewForPage(f.page) || {}).label);
  if (dirty.length) toast(`${dirty.join(', ')}: your latest change saves in a moment, and the game reloads then.`, 4000);
  etrack('studio_play', { room, where, choice });
}

addEventListener('keydown', e => {
  const k = String(e.key || '').toLowerCase();
  if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 'k') { e.preventDefault(); openFinder(); return; }
  if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key) && +e.key <= WORKSPACES.length) { e.preventDefault(); goWorkspace(+e.key); return; }
  if (e.key === '?' && !e.target.closest('input, textarea, dialog')) { e.preventDefault(); openKeys(); }
});
addEventListener('beforeunload', e => { if ([...frames.values()].some(f => f.dirty)) { e.preventDefault(); e.returnValue = ''; } });

// PER-4/BEG-7: the save pill must not keep yesterday's server answer. Re-ping on an
// interval and whenever the window becomes visible again (and let a page's jump:server
// event, from common.js's watcher, update it at once).
async function recheckServer() { serverOn = await serverUp(true); renderSavePill(); }
addEventListener('jump:server', e => { if (e.detail && typeof e.detail.up === 'boolean') { serverOn = e.detail.up; renderSavePill(); } });
addEventListener('visibilitychange', () => { if (!document.hidden) recheckServer().catch(() => {}); });
setInterval(() => { recheckServer().catch(() => {}); }, 15000);

// --- start ------------------------------------------------------------------------------------------
async function boot() {
  startIcons();
  startTracking('studio', () => ({ view: current }));
  $('#findBox').onclick = () => openFinder();
  $('#railFind').onclick = () => openFinder();
  $('#railKeys').onclick = openKeys;
  const { view, inner } = parseStudioHash(location.hash);
  showView(view, inner, { push: false });
  serverOn = await serverUp();
  renderSavePill();
}
boot();
