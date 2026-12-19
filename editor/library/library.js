// JUMP Studio › Library: every enemy, boss, person, block, item and picture in the game, and
// everything you made, in one place, with the inspector (editor/shared/inspector.js) on the right.
// The list itself is editor/library/catalog.js; the actions open the editor that does them
// (#brush= in Rooms, #copy= in Enemies, #redraw= / #copy= in Art).
import { $, h, loadData, loadGameSprites, frameCanvas, EMPTY } from '../shared/common.js';
import { startIcons } from '../shared/icons.js';
import { startTracking, etrack } from '../shared/track.js';
import { openView } from '../shared/embed.js';
import { renderInspector, spriteThumb } from '../shared/inspector.js';
import { loadLivePictures, livePictureFit } from '../shared/live-pictures.js';
import { buildCatalog, filterCatalog, countByCategory, CATEGORIES } from './catalog.js';
import { MAPS } from '../../js/works/room-maps.js';
import { ROOMS } from '../../js/works/rooms.js';

let data = EMPTY(), GAME = {}, entries = [];
let cat = 'all', query = '', only = 'all', selId = null;
const thumbs = new Map();

function spriteOf(e) {
  if (!e || !e.art || !e.art.key) return null;
  return e.art.from === 'mine' ? data.sprites[e.art.key] : GAME[e.art.key];
}
function picture(e, px) {
  const key = `${e.art && e.art.from}:${e.art && e.art.key}:${px}`;
  if (px <= 80 && thumbs.has(key)) return copyCanvas(thumbs.get(key));
  const c = e.art && e.art.from === 'live' ? livePictureFit(e.art.key, px) : spriteThumb(spriteOf(e), px, frameCanvas);
  if (c && px <= 80) thumbs.set(key, c);
  return c ? (px <= 80 ? copyCanvas(c) : c) : null;
}
function copyCanvas(c) { const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; d.getContext('2d').drawImage(c, 0, 0); return d; }

function rebuild() {
  entries = buildCatalog({ data, maps: MAPS, rooms: ROOMS, game: GAME });
  thumbs.clear();
}
const shown = () => filterCatalog(entries, { cat, query, only });

function renderCats() {
  const n = countByCategory(filterCatalog(entries, { query, only }));
  $('#cats').replaceChildren(
    h('button', { class: cat === 'all' ? 'on' : '', onclick: () => setCat('all') }, h('span', {}, 'Everything'), h('span', { class: 'n' }, n.all)),
    ...CATEGORIES.map(c => h('button', { class: cat === c.id ? 'on' : '', 'data-icon': c.icon, title: c.blurb, onclick: () => setCat(c.id) }, h('span', {}, c.label), h('span', { class: 'n' }, n[c.id] || 0))));
  startIcons();
}
function renderGrid() {
  const list = shown(), grid = $('#grid');
  $('#count').textContent = `${list.length} thing${list.length === 1 ? '' : 's'}`;
  const c = CATEGORIES.find(x => x.id === cat);
  $('#catHead').textContent = c ? c.blurb : 'Everything in the game, and everything you made.';
  // The card on the right is always one of those shown: the first, when the kind or search changes.
  if (list.length && !list.some(e => e.id === selId)) { selId = list[0].id; renderSide(); writeHash(); }
  if (!list.length) { grid.replaceChildren(h('div', { class: 'empty hint' }, query ? `Nothing matches "${query}".` : only === 'mine' ? 'Nothing of yours here yet. Make a copy of something from the game to start.' : 'Nothing here.')); return; }
  const out = [];
  let last = null;
  for (const e of list) {
    if (cat === 'all' && e.cat !== last) { last = e.cat; out.push(h('h3', {}, (CATEGORIES.find(x => x.id === e.cat) || {}).label || e.cat)); }
    const pic = picture(e, 72);
    const mine = e.mine || (e.art && e.art.from === 'mine');
    out.push(h('button', { class: `card${e.id === selId ? ' on' : ''}`, role: 'option', 'aria-selected': String(e.id === selId), 'data-id': e.id, title: `${e.label}: ${e.blurb || e.sub || ''}`,
      onclick: () => select(e.id), ondblclick: () => runFirst(e) },
      h('span', { class: 'pic' }, pic || h('span', { class: 'q' }, '?')),
      mine ? h('span', { class: 'tag' }, e.mine ? 'yours' : 'redrawn') : '',
      e.usedIn && e.usedIn.length ? h('span', { class: 'used', title: `In ${e.usedIn.length} room${e.usedIn.length > 1 ? 's' : ''}` }, `${e.usedIn.length}×`) : '',
      h('span', { class: 'nm' }, e.label), h('span', { class: 'sb' }, e.sub || '')));
  }
  grid.replaceChildren(...out);
}
function renderSide() {
  const e = entries.find(x => x.id === selId) || null;
  $('#inspector').replaceChildren(h('h2', { 'data-icon': 'info' }, 'About it'), renderInspector(e, {
    picture, run: a => run(a, e), room: id => { etrack('library_room', { id }); openView('rooms', { inner: `room=${id}` }); },
  }));
  startIcons();
}
function run(a, e) {
  etrack('library_action', { action: a.id, item: e && e.id });
  openView(a.view, { inner: a.inner || '' });
}
const runFirst = e => { if (e && e.actions && e.actions[0]) run(e.actions[0], e); };

function writeHash() {
  const parts = [];
  if (cat !== 'all') parts.push(`cat=${cat}`);
  if (selId) parts.push(`item=${encodeURIComponent(selId)}`);
  const want = parts.join('&');
  if (location.hash.replace(/^#/, '') !== want) location.hash = want;
}
function readHash() {
  const c = /(?:^|[#&])cat=([a-z]+)/.exec(location.hash), it = /(?:^|[#&])item=([^&]+)/.exec(location.hash);
  cat = c && CATEGORIES.some(x => x.id === c[1]) ? c[1] : 'all';
  try { selId = it ? decodeURIComponent(it[1]) : selId; } catch { selId = it ? it[1] : selId; }
}
function setCat(c) { cat = c; renderCats(); renderGrid(); writeHash(); $('#grid').scrollTop = 0; }
function select(id, scroll = false) {
  selId = id;
  for (const b of document.querySelectorAll('#grid .card')) { const on = b.dataset.id === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
  renderSide(); writeHash();
  if (scroll) { const b = [...document.querySelectorAll('#grid .card')].find(x => x.dataset.id === id); if (b) { b.scrollIntoView({ block: 'nearest' }); b.focus({ preventScroll: true }); } }
}
// Arrow keys move through the cards (up and down by a row), Enter does the first action.
function onKey(e) {
  if (e.target && e.target.closest && e.target.closest('input, textarea, select, dialog')) return;
  const cards = [...document.querySelectorAll('#grid .card')];
  if (!cards.length) return;
  const at = cards.findIndex(b => b.dataset.id === selId);
  const cols = Math.max(1, Math.round($('#grid').clientWidth / (cards[0].offsetWidth + 8)));
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
  if (step) { e.preventDefault(); const j = at < 0 ? 0 : Math.max(0, Math.min(cards.length - 1, at + step)); select(cards[j].dataset.id, true); return; }
  if (e.key === 'Enter') { e.preventDefault(); runFirst(entries.find(x => x.id === selId)); }
  if (e.key === '/') { e.preventDefault(); $('#q').focus(); }
}
function help() {
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, 'Library'),
    h('p', { class: 'hint', style: 'max-width:560px;line-height:1.5' }, 'Everything in the game is here: every enemy, boss, person, block, item, weapon, the hero and every other picture, and everything you made. Pick one to see what it is, its numbers and which rooms use it.'),
    h('ul', { class: 'hint', style: 'max-width:560px;line-height:1.6' },
      h('li', {}, h('b', {}, 'Place in a room'), ': picks it as the brush in the Room editor, in the room you have open.'),
      h('li', {}, h('b', {}, 'Make my own'), ': a new enemy of yours from a game enemy (its look, movement and health), ready to change.'),
      h('li', {}, h('b', {}, 'Redraw it'), ': a copy of its picture to draw over. Yours shows everywhere the game shows it.'),
      h('li', {}, h('b', {}, 'Put in my room'), ': one of the game\'s bosses fights in a room of yours.')),
    h('p', { class: 'hint' }, 'Keys: / search, arrows move, Enter does the first action, double-click too.'),
    h('div', { class: 'row' }, h('button', { onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}

async function boot() {
  startIcons();
  startTracking('library', () => ({ item: selId, cat }));
  [data, GAME] = await Promise.all([loadData(), loadGameSprites()]);
  GAME = { ...GAME };
  rebuild();
  readHash();
  if (!entries.some(e => e.id === selId)) selId = (shown()[0] || {}).id || null;
  $('#q').addEventListener('input', e => { query = e.target.value; renderCats(); renderGrid(); });
  $('#q').addEventListener('keydown', e => { if (e.key === 'Escape' && query) { e.target.value = ''; query = ''; renderCats(); renderGrid(); } if (e.key === 'Enter') { const f = shown()[0]; if (f) select(f.id, true); } });
  for (const b of document.querySelectorAll('#only button')) b.onclick = () => {
    only = b.dataset.only;
    for (const x of document.querySelectorAll('#only button')) x.classList.toggle('on', x === b);
    renderCats(); renderGrid();
  };
  $('#help').onclick = help;
  addEventListener('keydown', onKey);
  addEventListener('hashchange', () => { const before = `${cat}|${selId}`; readHash(); if (`${cat}|${selId}` !== before) { renderCats(); renderGrid(); renderSide(); select(selId, true); } });
  // Back from another editor: what you made there shows up here.
  addEventListener('focus', async () => { data = await loadData(); rebuild(); renderCats(); renderGrid(); renderSide(); });
  renderCats(); renderGrid(); renderSide();
  // The code-drawn bosses and enemies get their pictures once the game's art has loaded.
  loadLivePictures().then(ok => { if (ok) { thumbs.clear(); renderGrid(); renderSide(); } });
  if (selId) select(selId, true);
}
boot();
