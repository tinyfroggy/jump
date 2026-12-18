// JUMP developer editors: version history dialog.
//
// Every successful save keeps a copy in this browser (editor/shared/history-store.js, hooked into
// saveSections in editor/shared/common.js). From here a copy can be looked at (read-only), downloaded
// as the same JSON Export gives, or put back. Putting a copy back asks first, keeps a
// "Before restore" copy of the current work, and saves through the normal save path, so the
// game's own checks run; a copy that fails them is not restored.
import { $, h, toast, download, loadData, saveSections, frameCanvas, GLYPHS } from './common.js';
import { groupByDay, normalizeData, restoreSave } from './history-logic.js';
import { conflictText } from './save-merge.js';
import { listSnapshots, recordSnapshot } from './history-store.js';

const timeText = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const whenText = t => `${new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} at ${timeText(t)}`;
const byRoomId = (a, b) => a.localeCompare(b, undefined, { numeric: true });

// --- a small picture of a room's tiles ---------------------------------------------------------
const TILE_COLORS = {
  '.': '#171221', '#': '#6e6480', '=': '#b07a3a', '%': '#9a865e', X: '#c0a068', Y: '#4c465e', A: '#88fffa',
  '^': '#e0614b', v: '#e0614b', '<': '#e0614b', '>': '#e0614b', '~': '#ff4c26',
};
function tileColor(ch, data) {
  if (TILE_COLORS[ch]) return TILE_COLORS[ch];
  if (/^[1-9]$/.test(ch)) return '#e0614b'; // a custom enemy digit
  const g = GLYPHS[ch];
  if (g && g.color) return g.color;
  if (g && g.group === 'item') return '#f2c46d';
  if (g && g.group === 'foe') return '#e0614b';
  if (g && g.group === 'hazard') return '#e0614b';
  if (g && g.group === 'special') return '#d39953';
  return (data.blocks && data.blocks[ch] && '#7fb8e8') || '#8d8599';
}

export function roomRows(data, id) {
  const room = (data.rooms && data.rooms[id]) || (data.overrides && data.overrides[id]);
  const map = room && room.map;
  if (!Array.isArray(map) || !map.length) return null;
  return map.map(row => Array.isArray(row) ? row.join('') : String(row));
}

function drawRoom(canvas, rows, data) {
  const cols = Math.max(...rows.map(r => r.length)), cell = Math.max(2, Math.min(14, Math.floor(600 / Math.max(1, cols))));
  canvas.width = cols * cell; canvas.height = rows.length * cell;
  canvas.style.width = `${canvas.width}px`; canvas.style.height = `${canvas.height}px`;
  const g = canvas.getContext('2d');
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) { g.fillStyle = tileColor(row[c], data); g.fillRect(c * cell, r * cell, cell, cell); }
  });
}

// --- look at one copy (read-only) ---------------------------------------------------------------
function lookAt(snap, previewEl) {
  const data = normalizeData(snap.data);
  const newRooms = Object.keys(data.rooms).sort(byRoomId);
  const changedRooms = Object.keys(data.overrides).sort(byRoomId);
  const drawings = Object.keys(data.sprites).sort();
  const roomName = id => `${id}${data.rooms[id] && data.rooms[id].name ? ` (${data.rooms[id].name})` : ''}`;
  const listText = (label, names, pretty = x => x) =>
    h('div', { class: 'hist-names' }, names.length ? `${label}: ${names.map(pretty).join(', ')}` : `${label}: none`);

  const thumbs = h('div', { class: 'hist-thumbs' });
  for (const name of drawings.slice(0, 24)) {
    const spr = data.sprites[name];
    if (!spr || !Array.isArray(spr.frames) || !spr.frames.length) continue;
    try { const c = frameCanvas(spr, 0); c.title = name; thumbs.append(c); } catch { /* a broken drawing shows no picture */ }
  }

  const roomIds = [...newRooms, ...changedRooms.filter(id => !data.rooms[id])].sort(byRoomId);
  let showRoom = null;
  const demo = h('div', {});
  const canvas = h('canvas', { class: 'hist-map' });
  const pick = h('select', { title: 'Room to look at' });
  if (roomIds.length) {
    pick.replaceChildren(...roomIds.map(id => h('option', { value: id }, `${roomName(id)}${data.rooms[id] ? ' · new' : ' · changed'}`)));
    const show = () => {
      const rows = roomRows(data, pick.value);
      demo.replaceChildren();
      if (!rows) { demo.append(h('p', { class: 'hint' }, `Room ${pick.value} has no tile map in this copy.`)); return; }
      drawRoom(canvas, rows, data);
      demo.append(canvas, h('div', { class: 'hint' }, `${rows.length} rows × ${Math.max(...rows.map(r => r.length))} tiles`));
    };
    pick.onchange = show;
    pick.value = roomIds[0];
    showRoom = show;
  }

  previewEl.replaceChildren(
    h('h4', {}, `Saved copy · ${whenText(snap.time)} · ${snap.editor || ''}`),
    h('div', { class: 'hist-names' }, snap.summary || ''),
    h('div', { class: 'hist-names' }, `${newRooms.length} new room${newRooms.length === 1 ? '' : 's'} · ${changedRooms.length} changed room${changedRooms.length === 1 ? '' : 's'} · ${(data.doors || []).length} door${(data.doors || []).length === 1 ? '' : 's'} · ${drawings.length} drawing${drawings.length === 1 ? '' : 's'} · ${Object.keys(data.foes).length} enem${Object.keys(data.foes).length === 1 ? 'y' : 'ies'} · ${Object.keys(data.blocks).length} block${Object.keys(data.blocks).length === 1 ? '' : 's'}`),
    listText('New rooms', newRooms, roomName),
    listText('Changed shipped rooms', changedRooms),
    listText(`Drawings (${drawings.length})`, drawings),
    thumbs.childNodes.length ? thumbs : '',
    roomIds.length
      ? h('div', {}, h('h4', {}, 'Room tiles'), h('div', { class: 'row' }, h('label', {}, 'Room'), pick), demo)
      : h('p', { class: 'hint' }, 'This copy has no room maps to show.'),
  );
  if (roomIds.length && showRoom) showRoom();
  previewEl.scrollTop = 0;
}

// --- open the dialog -----------------------------------------------------------------------------
export async function openHistory(editor = 'Room editor', { getData = null } = {}) {
  const dlg = $('#dlg');
  if (!dlg) return toast('History needs the editor dialog, which is missing here.');
  const listEl = h('div', { class: 'hist-list' }, h('p', { class: 'hint' }, 'Loading history…'));
  const msgEl = h('div', { class: 'hist-names' });
  const errorEl = h('div', { class: 'hist-errors' });
  const confirmEl = h('div', {});
  const previewEl = h('div', { class: 'hist-preview' },
    h('p', { class: 'hint' }, 'Choose Look on a copy to see what was in it. Nothing changes until you choose Restore.'));
  dlg.replaceChildren(h('div', { class: 'hist-box' },
    h('h3', { 'data-icon': 'history' }, 'History'),
    h('p', { class: 'hint', style: 'max-width:640px' }, 'Every save from the Room and Art editors keeps a copy here, in this browser. Put an old copy back any time: your current work is saved first, so nothing is lost.'),
    listEl, msgEl, errorEl, confirmEl, previewEl,
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { 'data-icon': 'x', onclick: () => dlg.close() }, 'Close'))));
  if (!dlg.open) dlg.showModal();

  const downloadSnap = snap => {
    const stamp = new Date(snap.time).toISOString().replace(/[:.]/g, '-').slice(0, 19);
    download(`jump-history-${stamp}.json`, JSON.stringify(normalizeData(snap.data), null, 1));
    toast(`Downloaded the copy from ${timeText(snap.time)}.`);
  };

  async function restoreSnap(snap) {
    confirmEl.replaceChildren();
    errorEl.textContent = '';
    const target = normalizeData(snap.data);
    msgEl.textContent = 'Checking that copy…';
    // PER-5: restore through the merged path, never a whole-data replace. The newest saved
    // data read now is the merge base; the server merges the copy over whatever is newest
    // when it processes the save, so another editor's work saved meanwhile is kept or
    // reported as a conflict instead of being wiped between a check and a blind save.
    const newest = await loadData().catch(() => null);
    if (!newest) {
      msgEl.textContent = '';
      errorEl.textContent = 'This copy was not restored: the newest saved work could not be read, so nothing was risked.';
      return;
    }
    const plan = restoreSave(target, newest);
    const check = await saveSections(plan.sections, { check: true, editor, base: plan.base });
    if (!check.ok) {
      msgEl.textContent = '';
      errorEl.textContent = ['This copy did not pass the checks, so nothing was restored:', ...(check.errors || ['Save failed.'])].join('\n');
      return;
    }
    try {
      const current = getData ? await getData() : newest;
      await recordSnapshot(current, editor, { label: 'Before restore', force: true });
    } catch (e) { console.warn('Before-restore copy failed', e); }
    msgEl.textContent = 'Putting that copy back…';
    const r = await saveSections(plan.sections, { editor, base: plan.base });
    if (!r.ok) {
      msgEl.textContent = '';
      errorEl.textContent = ['This copy could not be saved, so nothing was restored:', ...(r.errors || ['Save failed.'])].join('\n');
      return;
    }
    const conflicts = conflictText(r.conflicts);
    if (conflicts) {
      msgEl.textContent = '';
      errorEl.textContent = ['Restored, and another editor had also changed some of the same things — this copy won for those; the other versions are in History:', conflicts].join('\n');
      toast('Restored. Reloading the editor…');
      setTimeout(() => location.reload(), 6000);
      return;
    }
    toast('Restored. Reloading the editor…');
    setTimeout(() => location.reload(), 600);
  }

  function askRestore(snap) {
    errorEl.textContent = ''; msgEl.textContent = '';
    confirmEl.replaceChildren(h('div', { class: 'hist-row' },
      h('div', { class: 'hist-what' },
        `Put back the copy from ${whenText(snap.time)} (${snap.summary || 'Saved copy'})? `,
        h('div', { class: 'hist-from' }, 'This replaces your saved work with that copy: rooms, drawings and settings go back to how they were then, and anything added since will be gone. Your work as it is now is saved first as “Before restore”, so you can undo this restore any time by choosing that copy here. Unsaved changes in this editor that have not been saved yet are kept in that copy too.')),
      h('div', { class: 'hist-actions' },
        h('button', { class: 'primary', 'data-icon': 'check', onclick: () => restoreSnap(snap) }, 'Yes, put it back'),
        h('button', { 'data-icon': 'x', onclick: () => confirmEl.replaceChildren() }, 'Cancel'))));
  }

  let snaps;
  try { snaps = await listSnapshots(); }
  catch (e) {
    listEl.replaceChildren(h('p', { class: 'hint' }, `History is not available in this browser (${e.message}). Your work still saves into the game as usual.`));
    return;
  }
  if (!snaps.length) {
    listEl.replaceChildren(h('p', { class: 'hint' }, 'No saved copies yet. When you save in either editor, a copy is kept here.'));
    return;
  }
  const body = [];
  for (const group of groupByDay(snaps)) {
    body.push(h('div', { class: 'hist-day' }, group.label));
    for (const snap of group.items) {
      body.push(h('div', { class: 'hist-row' },
        h('span', { class: 'hist-when' }, timeText(snap.time)),
        h('div', { class: 'hist-what' }, snap.summary || 'Saved copy', h('div', { class: 'hist-from' }, snap.editor || '')),
        h('div', { class: 'hist-actions' },
          h('button', { 'data-icon': 'eye', title: 'Look at this copy (read-only)', onclick: () => lookAt(snap, previewEl) }, 'Look'),
          h('button', { 'data-icon': 'undo', title: 'Put this copy back as your work', onclick: () => askRestore(snap) }, 'Restore'),
          h('button', { 'data-icon': 'download', title: 'Download this copy as a JSON file', onclick: () => downloadSnap(snap) }, 'Download'))));
    }
  }
  listEl.replaceChildren(...body);
}
