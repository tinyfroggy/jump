// JUMP editor home (/editor/): big cards for each editor, recent work, and one-file map
// sharing (share my work / open a shared map). Extra pages (enemies, bosses, texts,
// progress) only get a card when their file exists, so this page works before and after
// those branches merge.
import { $, h, toast, download, pickFile, loadData, saveSections, serverUp, frameCanvas } from './common.js';
import { startIcons } from './icons.js';
import { startTracking, etrack } from './track.js';
import { readRecent } from './recent.js';
import { parseShareFile, downloadShareFile } from './share.js';
import { mergeWork } from './merge.js';

const EXTRA_PAGES = [
  { file: 'enemies.html', title: 'Enemies', icon: 'skull', desc: 'Make new enemies for your rooms: pick how they move, how tough they are, and what they look like.' },
  { file: 'bosses.html', title: 'Bosses', icon: 'crown', desc: 'Make big boss fights with a health bar at the top of the screen.' },
  { file: 'texts.html', title: 'Texts', icon: 'text', desc: 'Write the signs and messages that players read in your rooms.' },
  { file: 'progress.html', title: 'Progress', icon: 'star', desc: 'See which rooms can be reached with which items, and whether the game can be finished.' },
];

const TILE_COLORS = {
  '#': '#554e75', '%': '#6d543c', 'X': '#554e75', 'Y': '#655f80', '=': '#b07a40', ':': '#8a6a3a',
  'A': '#f2c46d', '^': '#e0614b', 'v': '#e0614b', '<': '#e0614b', '>': '#e0614b', '~': '#ff6a20',
  'G': '#d39953', 'H': '#6b5f74', 'o': '#f2c46d', 'r': '#e0a050', 'S': '#c8a060', 'P': '#5fb0ff',
};

// A tiny picture of a room map (one pixel per tile, stretched by CSS).
function tileCanvas(map) {
  const rows = Array.isArray(map) ? map : [];
  const cols = rows.reduce((m, r) => Math.max(m, String(r).length), 0) || 1;
  const c = document.createElement('canvas');
  c.width = cols; c.height = Math.max(1, rows.length);
  const g = c.getContext('2d');
  g.fillStyle = '#08070c'; g.fillRect(0, 0, c.width, c.height);
  rows.forEach((row, y) => {
    [...String(row)].forEach((ch, x) => {
      if (ch === '.') return;
      g.fillStyle = TILE_COLORS[ch] || '#f2c46d';
      g.fillRect(x, y, 1, 1);
    });
  });
  return c;
}

async function fileExists(name) {
  try { return (await fetch(name, { method: 'HEAD', cache: 'no-store' })).ok; } catch { return false; }
}

async function renderExtraCards() {
  const box = $('#extraCards');
  if (!box) return;
  const present = [];
  for (const p of EXTRA_PAGES) if (await fileExists(p.file)) present.push(p);
  for (const p of present) {
    box.append(h('a', { class: 'card', href: p.file }, h('b', { 'data-icon': p.icon }, p.title), h('p', {}, p.desc)));
  }
  if (present.length) box.hidden = false;
}

async function renderRecent() {
  const box = $('#recent');
  if (!box) return;
  const list = readRecent();
  if (!list.length) { box.replaceChildren(h('p', { class: 'hint' }, 'Nothing here yet. Open the Room editor or the Art editor and your last rooms and drawings will show up here.')); return; }
  let data = null, maps = {};
  try { data = await loadData(); } catch { /* pictures just stay blank */ }
  try { maps = (await import('../js/works/room-maps.js')).MAPS || {}; } catch { /* shipped maps unavailable */ }
  let roomsMeta = {};
  try { roomsMeta = (await import('../js/works/rooms.js')).ROOMS || {}; } catch { /* names fall back to ids */ }

  const cards = list.map(entry => {
    let href = entry.type === 'room' ? `rooms.html#room=${encodeURIComponent(entry.id)}` : `sprites.html#sprite=${encodeURIComponent(entry.id)}`;
    let label = entry.label || entry.id;
    let kind = entry.type === 'room' ? 'Room' : 'Drawing';
    let pic = null;
    if (entry.type === 'room') {
      const roomData = data && data.rooms[entry.id];
      const over = data && data.overrides[entry.id] && data.overrides[entry.id].map;
      const map = (roomData && roomData.map) || over || maps[entry.id];
      label = entry.id + ((roomData && roomData.name) || (roomsMeta[entry.id] && roomsMeta[entry.id].name) ? ` · ${(roomData && roomData.name) || roomsMeta[entry.id].name}` : '');
      pic = map ? tileCanvas(map) : document.createElement('canvas');
      if (!map) { pic.width = 60; pic.height = 34; }
    } else {
      const spr = data && data.sprites[entry.id];
      pic = spr && spr.frames ? frameCanvas(spr, 0) : document.createElement('canvas');
      if (!spr) { pic.width = 60; pic.height = 34; }
      label = entry.id;
    }
    return h('a', { href }, pic, h('span', { class: 'rlabel' }, label), h('span', { class: 'rkind' }, kind));
  });
  box.replaceChildren(...cards);
}

async function shareMyWork() {
  const file = await downloadShareFile(null, { loadData, download });
  if (file) { etrack('share', { rooms: file.header.roomCount }); toast('Saved one file. Send it to a friend to add to their work.'); }
}

function previewDialog(parsed) {
  const { header, summary } = parsed;
  const dlg = document.createElement('dialog');
  dlg.className = 'share-preview';
  const lines = [
    `${summary.roomCount} room${summary.roomCount === 1 ? '' : 's'} (${summary.newRooms} new, ${summary.changedRooms} changed)`,
    `${summary.doors} door${summary.doors === 1 ? '' : 's'}`,
    `${summary.drawingCount} drawing${summary.drawingCount === 1 ? '' : 's'}`,
    `${summary.enemyCount} ${summary.enemyCount === 1 ? 'enemy' : 'enemies'}`,
    `${summary.blockCount} block${summary.blockCount === 1 ? '' : 's'}`,
    `art layers in ${summary.sceneryRooms} room${summary.sceneryRooms === 1 ? '' : 's'}`,
  ];
  const head = h('div', {},
    h('p', { class: 'hint' }, [header.name, header.author ? `by ${header.author}` : '', header.date ? new Date(header.date).toLocaleDateString() : ''].filter(Boolean).join(' · ')),
    h('p', {}, lines.join(' · ')));
  const roomList = h('div', { class: 'preview-list' });
  if (summary.rooms.length) {
    for (const r of summary.rooms) {
      const meta = r.kind === 'new' ? 'New room' : 'Changed room';
      roomList.append(h('div', { class: 'preview-room' }, r.map ? tileCanvas(r.map) : h('span', { class: 'hint' }, 'no picture'),
        h('span', {}, h('b', {}, `${r.id} · ${r.name}`), h('div', { class: 'hint' }, meta))));
    }
  } else roomList.append(h('p', { class: 'hint' }, 'No rooms in this file.'));
  if (summary.drawings.length) roomList.append(h('p', { class: 'preview-names' }, `Drawings: ${summary.drawings.join(', ')}`));
  if (summary.enemies.length) roomList.append(h('p', { class: 'preview-names' }, `Enemies: ${summary.enemies.map(e => `${e.glyph} ${e.name}`).join(', ')}`));
  if (summary.blocks.length) roomList.append(h('p', { class: 'preview-names' }, `Blocks: ${summary.blocks.join(', ')}`));

  const msg = h('div', { class: 'msg' });
  const addBtn = h('button', { class: 'primary' }, 'Add it to my work');
  const cancelBtn = h('button', {}, 'Cancel');
  const row = h('div', { class: 'row', style: 'margin-top:10px' }, addBtn, cancelBtn);
  dlg.append(h('h3', {}, 'Open a shared map'), head, roomList, msg, row);
  document.body.append(dlg);
  cancelBtn.onclick = () => dlg.close();
  addBtn.onclick = async () => {
    if (!(await serverUp())) { msg.textContent = 'Saving needs the server. Start it with npm start, then try again.'; return; }
    addBtn.disabled = true;
    msg.textContent = 'Adding the work…';
    let mine;
    try { mine = await loadData(); } catch (e) { msg.textContent = `Could not read your work: ${e.message}`; addBtn.disabled = false; return; }
    let shipped = [];
    try { shipped = Object.keys((await import('../js/works/layout.js')).RECTS).filter(id => !(mine.rooms || {})[id]); } catch { shipped = []; }
    let merged = mergeWork(mine, parsed.data, { shipped });
    if (merged.conflicts.length) {
      const take = confirm(`You both changed these rooms: ${merged.conflicts.join(', ')}.\n\nOK = use the shared file's version of them\nCancel = keep yours (the rest is still added)`);
      if (take) merged = mergeWork(mine, parsed.data, { shipped, takeTheirs: true });
    }
    const r = await saveSections(merged.data);
    etrack('open_shared', { ok: !!r.ok, rooms: summary.roomCount, conflicts: merged.conflicts.length, notes: merged.notes.length });
    if (!r.ok) {
      msg.replaceChildren(h('span', { class: 'err' }, ['Nothing was added: the combined work does not pass the checks.', ...(r.errors || [])].join('\n')));
      addBtn.disabled = false;
      return;
    }
    const notes = [...merged.notes];
    if (merged.conflicts.length) notes.push(`Rooms you both changed (${merged.conflicts.join(', ')}) kept yours.`);
    msg.replaceChildren(h('span', { class: 'ok' }, ['Added and saved.', ...notes].filter(Boolean).join('\n')));
    toast('Added to your work. Reloading…');
    setTimeout(() => location.reload(), 1500);
  };
  dlg.addEventListener('close', () => dlg.remove(), { once: true });
  dlg.showModal();
}

async function openSharedMap() {
  const text = await pickFile('.jump-map.json,.json,application/json');
  if (!text) return;
  const parsed = parseShareFile(text);
  if (!parsed.ok) {
    const dlg = document.createElement('dialog');
    dlg.append(h('h3', {}, 'Open a shared map'),
      h('p', { class: 'msg' }, parsed.errors.join('\n')),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => dlg.close() }, 'Close')));
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove(), { once: true });
    dlg.showModal();
    return;
  }
  previewDialog(parsed);
}

async function boot() {
  startIcons();
  startTracking('index');
  const up = await serverUp();
  const serverEl = $('#server');
  if (serverEl) serverEl.innerHTML = up
    ? '<span class="on">Saving works: the server is on.</span>'
    : '<span class="off">Server is off: start it with npm start</span>';
  const shareBtn = $('#shareWork');
  if (shareBtn) shareBtn.onclick = shareMyWork;
  const openBtn = $('#openShared');
  if (openBtn) openBtn.onclick = openSharedMap;
  renderExtraCards();
  renderRecent();
}
boot();
