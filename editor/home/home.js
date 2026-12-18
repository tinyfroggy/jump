// JUMP Studio › Home (editor/home/): what to make, what you have made, your recent work, sharing,
// and where everything is. Inside the Studio (editor/index.html) its buttons open the other views;
// opened alone (?solo) they open the pages.
import { $, h, toast, toastSaveText, download, pickFile, loadData, serverUp, frameCanvas, lastRoom } from '../shared/common.js';
import { startIcons, icon } from '../shared/icons.js';
import { startTracking, etrack } from '../shared/track.js';
import { readRecent } from '../shared/recent.js';
import { parseShareFile, downloadShareFile, shareFlow, unfinishedNote } from '../shared/share.js';
import { planWorkAddition, saveWorkAddition } from '../shared/save-paths.js';
import { conflictText } from '../shared/save-merge.js';
import { openView, markBooted } from '../shared/embed.js'; // markBooted: Find presses (#shareWork…) wait for boot (BEG-1)
import { roomLabel, enemySlotText, humanSpriteName } from '../shared/words.js'; // plain words first (BEG-6)
import { confirmAction } from '../shared/confirm-dialog.js'; // shared custom dialogs (V2-coverage-4)
import { FOE_GLYPH_POOL, foeTier } from '../shared/foe-core.js'; // the real paint-key pool + tiers (entities ADR-1)
import { WORKSPACES } from '../studio/workspaces.js';

// The big buttons: each opens its view and starts the thing (presses that page's button).
const MAKE = [
  { label: 'Make a level', blurb: 'A new room, with a checklist that shows the next step.', icon: 'tiles', view: 'rooms', press: '#new', tone: 'gold' },
  { label: 'Reuse from the game', blurb: 'Every enemy, boss, block and item: put it in your rooms or copy it.', icon: 'grid', view: 'library', tone: 'ice' },
  { label: 'New drawing', blurb: 'Pixel art for a character, block, item or background.', icon: 'image', view: 'art', press: '#new', tone: 'ice' },
  { label: 'New enemy', blurb: 'Pick how it moves, how tough it is and how it looks.', icon: 'skull', view: 'enemies', press: '#new', tone: 'fire' },
  { label: 'New boss', blurb: 'A big fight in phases, with a health bar.', icon: 'crown', view: 'bosses', press: '#new', tone: 'fire' },
  { label: 'Redraw the hero', blurb: 'Every pose of the player on one page.', icon: 'hero', view: 'hero', tone: 'ice' },
  { label: 'Write a sign', blurb: 'Signs, lore plates and what people say.', icon: 'text', view: 'texts', tone: 'milk' },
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

async function renderRecent() {
  const box = $('#recent');
  if (!box) return;
  const list = readRecent();
  if (!list.length) { box.replaceChildren(h('p', { class: 'hint' }, 'Nothing here yet. Open the Room editor or the Art editor and your last rooms and drawings will show up here.')); return; }
  let data = null, maps = {};
  try { data = await loadData(); } catch { /* pictures just stay blank */ }
  try { maps = (await import('../../js/works/room-maps.js')).MAPS || {}; } catch { /* shipped maps unavailable */ }
  let roomsMeta = {};
  try { roomsMeta = (await import('../../js/works/rooms.js')).ROOMS || {}; } catch { /* names fall back to ids */ }

  const cards = list.map(entry => {
    const view = entry.type === 'room' ? 'rooms' : 'art', inner = entry.type === 'room' ? `room=${encodeURIComponent(entry.id)}` : `sprite=${encodeURIComponent(entry.id)}`;
    const href = `../${view}/#${inner}`;
    let label = entry.label || entry.id;
    let kind = entry.type === 'room' ? 'Room' : 'Drawing';
    let pic = null;
    if (entry.type === 'room') {
      const roomData = data && data.rooms[entry.id];
      const over = data && data.overrides[entry.id] && data.overrides[entry.id].map;
      const map = (roomData && roomData.map) || over || maps[entry.id];
      label = roomLabel(entry.id, (roomData && roomData.name) || (roomsMeta[entry.id] && roomsMeta[entry.id].name) || '');
      pic = map ? tileCanvas(map) : document.createElement('canvas');
      if (!map) { pic.width = 60; pic.height = 34; }
    } else {
      const spr = data && Object.hasOwn(data.sprites, entry.id) ? data.sprites[entry.id] : null;
      pic = spr && spr.frames ? frameCanvas(spr, 0) : document.createElement('canvas');
      if (!spr) { pic.width = 60; pic.height = 34; }
      label = entry.id;
    }
    return h('a', { href, onclick: e => { e.preventDefault(); openView(view, { inner }); } }, pic, h('span', { class: 'rlabel' }, label), h('span', { class: 'rkind' }, kind));
  });
  box.replaceChildren(...cards);
}


function renderMake() {
  $('#make').replaceChildren(...MAKE.map(m => h('button', { class: `make-card tone-${m.tone}`, onclick: () => { etrack('home_make', { view: m.view }); openView(m.view, { press: m.press }); } },
    h('span', { class: 'make-ic' }, icon(m.icon)),
    h('span', { class: 'make-text' }, h('b', {}, m.label), h('span', {}, m.blurb)),
    h('span', { class: 'make-go' }, icon('right')))));
}

// What you have made so far, each a way in.
const HERO = ['player_idle', 'player_run', 'player_jump', 'player_fall', 'player_wall', 'player_dash'];
function renderStats(data) {
  const foes = Object.values(data.foes || {}), poses = HERO.filter(k => (data.reskins || {})[k]).length;
  const n = o => Object.keys(o || {}).length;
  const tiles = [
    { label: 'new rooms', value: n(data.rooms), sub: `${n(data.overrides)} shipped rooms changed`, view: 'rooms' },
    { label: 'drawings', value: n(data.sprites), sub: `${Object.values(data.sprites || {}).filter(s => s && s.tags).length} animated by state`, view: 'art' },
    { label: 'enemies', value: foes.filter(f => f && foeTier(f) === 'enemy').length, sub: enemySlotText(n(data.foes), FOE_GLYPH_POOL.length), view: 'enemies' },
    { label: 'bosses', value: foes.filter(f => f && foeTier(f) !== 'enemy').length, sub: `${foes.filter(f => f && foeTier(f) === 'boss' && f.fight).length} with a fight plan`, view: 'bosses' },
    { label: 'hero poses', value: `${poses}/${HERO.length}`, sub: poses ? 'redrawn' : 'all the game\'s own', view: 'hero' },
    { label: 'blocks', value: n(data.blocks), sub: `${n(data.reskins)} game pictures replaced`, view: 'art' },
  ];
  $('#stats').replaceChildren(...tiles.map(t => h('button', { class: 'stat', title: 'Open', onclick: () => openView(t.view) },
    h('span', { class: 'stat-value' }, String(t.value)), h('span', { class: 'stat-label' }, t.label), h('span', { class: 'stat-sub' }, t.sub))));
}

// The Studio's map: each workspace, its views and its key.
function renderPlaces() {
  $('#places').replaceChildren(...WORKSPACES.filter(w => w.id !== 'home').map((w, i) => h('div', { class: 'place' },
    h('div', { class: 'place-head' }, icon(w.icon), h('b', {}, w.label), h('span', { class: 'kbd', title: 'Keyboard: open it from anywhere' }, `Alt+${i + 2}`)),
    h('p', {}, w.blurb),
    h('div', { class: 'place-views' }, ...w.views.map(v => h('button', { onclick: () => openView(v.id) }, v.label))))));
}

async function shareMyWork() {
  // Sharing gate, not a save gate: quality problems (an unsealed boss gate, a foe
  // boxed in rock) save freely while being painted, but are not shared. shareFlow
  // owns the busy button and the unchecked refusal (V7-coverage-1/2): a slow
  // check shows on the button and cannot be started twice, and a map whose play
  // checks could not run is refused, never downloaded as if checked. What was
  // checked is what is downloaded.
  await shareFlow($('#shareWork'), {
    getData: () => loadData(),
    proceed: async full => {
      const file = await downloadShareFile(full, { download });
      if (file) { etrack('share', { rooms: file.header.roomCount }); toast('Saved one file. Send it to a friend to add to their work.'); }
      return file;
    },
    notify: (text, ms) => toast(text, ms),
  });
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
  if (summary.drawings.length) roomList.append(h('p', { class: 'preview-names' }, `Drawings: ${summary.drawings.map(humanSpriteName).join(', ')}`));
  if (summary.enemies.length) roomList.append(h('p', { class: 'preview-names' }, `Enemies: ${summary.enemies.map(e => `${e.glyph} ${e.name}`).join(', ')}`));
  if (summary.blocks.length) roomList.append(h('p', { class: 'preview-names' }, `Blocks: ${summary.blocks.join(', ')}`));

  const msg = h('div', { class: 'msg' });
  const addBtn = h('button', { class: 'primary' }, 'Add it to my work');
  const cancelBtn = h('button', {}, 'Cancel');
  const row = h('div', { class: 'row', style: 'margin-top:10px' }, addBtn, cancelBtn);
  const unfinished = unfinishedNote(parsed.warnings);
  if (unfinished) head.append(h('p', { class: 'msg' }, h('span', { class: 'warn' }, unfinished)));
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
    try { shipped = Object.keys((await import('../../js/works/world/layout.js')).RECTS).filter(id => !(mine.rooms || {})[id]); } catch { shipped = []; }
    let plan, merged, tookTheirs = false;
    try {
      plan = planWorkAddition(mine, parsed.data, { shipped });
      merged = plan.merged;
      if (merged.conflicts.length) {
        const take = await confirmAction({ title: 'You both changed these rooms', message: `Rooms changed in both files: ${merged.conflicts.join(', ')}.\n\nUse the shared file's version of those rooms, or keep yours? The rest of the shared file is added either way.`, confirmLabel: "Use the shared file's version", cancelLabel: 'Keep mine' });
        if (take) { plan = planWorkAddition(mine, parsed.data, { shipped, takeTheirs: true }); merged = plan.merged; tookTheirs = true; }
      }
    } catch (e) {
      msg.textContent = `That file could not be added: ${e.message}. Nothing was changed.`;
      addBtn.disabled = false;
      return;
    }
    // Base is the snapshot the merged work was built from: other editors' newer saves made
    // while the dialog was open are merged instead of overwritten (R-ART-7).
    // V9-COV-3: fresh server warnings are deferred into this dialog's outcome instead of
    // saveSections' own toast — that toast was overwritten in the same tick by the success
    // toast below (its once-per-page marker already spent), and the reload wiped the rest.
    plan.opts.deferWarnings = true;
    const r = await saveWorkAddition(plan);
    etrack('open_shared', { ok: !!r.ok, rooms: summary.roomCount, conflicts: merged.conflicts.length, notes: merged.notes.length });
    const warn = r.freshWarnings || '';
    if (!r.ok) {
      msg.replaceChildren(h('span', { class: 'err' }, ['Nothing was added: the combined work does not pass the checks.', ...(r.errors || []), warn].filter(Boolean).join('\n')));
      addBtn.disabled = false;
      return;
    }
    const notes = [...merged.notes];
    if (merged.conflicts.length) notes.push(tookTheirs
      ? `Rooms you both changed (${merged.conflicts.join(', ')}) took the shared file's version.`
      : `Rooms you both changed (${merged.conflicts.join(', ')}) kept yours.`);
    if (r.conflicts && r.conflicts.length) notes.push(conflictText(r.conflicts));
    msg.replaceChildren(
      h('span', { class: 'ok' }, ['Added and saved.', ...notes].filter(Boolean).join('\n')),
      warn ? h('span', { class: 'warn' }, `\n${warn}`) : '');
    if (warn) {
      // Hold the reload until the warning has been read: it stays in this dialog and in
      // the toast; the buttons become the way onward (reload now, or close and reload later).
      toastSaveText(r, 'Added to your work. Please read the warning in the dialog first.', 9000);
      addBtn.disabled = false;
      addBtn.textContent = 'Reload the page now';
      addBtn.onclick = () => location.reload();
      cancelBtn.textContent = 'Close';
    } else {
      toast('Added to your work. Reloading…');
      setTimeout(() => location.reload(), 1500);
    }
  };
  dlg.addEventListener('close', () => dlg.remove(), { once: true });
  dlg.showModal();
}

async function openSharedMap() {
  const text = await pickFile('.jump-map.json,.json,application/json');
  if (!text) return toast('No file picked — nothing changed.', 3500);
  // With this copy's own rooms, drawings and blocks known, the preview refuses what the
  // save checks would refuse (E4-4), instead of showing a fine preview for a broken file.
  let mine = null, shippedRooms = null;
  try { mine = await loadData(); } catch { /* preview still works with the game's own rooms */ }
  try { shippedRooms = Object.keys((await import('../../js/works/world/layout.js')).RECTS).filter(id => !(mine && mine.rooms && mine.rooms[id])); } catch { shippedRooms = null; }
  const parsed = parseShareFile(text, {
    importing: true,
    shippedRooms: shippedRooms || undefined,
    knownRooms: [...(shippedRooms || []), ...Object.keys((mine && mine.rooms) || {})],
    knownSprites: Object.keys((mine && mine.sprites) || {}),
    knownBlocks: Object.keys((mine && mine.blocks) || {}),
    knownFoes: Object.keys((mine && mine.foes) || {}),
    knownWorldStarts: Object.values((mine && mine.rooms) || {}).filter(r => r && r.start === true && typeof r.world === 'string' && r.world !== 'main').map(r => r.world),
  });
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
  renderMake();
  renderPlaces();
  const room = lastRoom();
  if (room) { $('#playLast').href = `../../?playtest=${encodeURIComponent(room)}`; $('#playLast').lastChild.textContent = `Play-test ${room} (Everything)`; }
  $('#shareWork').onclick = shareMyWork;
  $('#openShared').onclick = openSharedMap;
  loadData().then(renderStats, () => $('#stats').replaceChildren(h('p', { class: 'hint' }, 'Your work shows here once the server is on.')));
  renderRecent();
  const up = await serverUp();
  $('#server').innerHTML = up
    ? '<span class="on">● Saving works: the server is on.</span>'
    : '<span class="off">● The server is off: start it with <code>npm start</code>, or nothing you make is saved.</span>';
  markBooted(); // #shareWork/#openShared are bound above: a queued Find press may land now (BEG-1)
}
boot();
