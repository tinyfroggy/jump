// JUMP developer tool: the Text editor. Every sign, lore plate and NPC line in the game, grouped
// by room, with a live preview drawn by the game's own text functions. Editing writes params
// (your rooms, or shipped rooms you already repainted) through saveSections like the other editors.
import { $, h, toast, loadData, serverUp, autoSaver, loadGameSprites, EMPTY, toastSaveText } from '../shared/common.js';
import { textsSaver, textsSavePlan } from '../shared/save-paths.js';
import { createDraftStore } from '../shared/draft.js'; // reload draft (V2-coverage-1)
import { startIcons } from '../shared/icons.js';
import { startTracking, etrack } from '../shared/track.js';
import { collectTexts, searchTexts, spellHints, assessText, copyRoomOverride, pendingEdits, KIND_LABEL, FONT_SIZE, SIGN_BOX } from './texts-core.js';
import { ROOMS, ROOM_ORDER } from '../../js/works/rooms.js';
import { MAPS } from '../../js/works/room-maps.js';
import { LORE, NPCS } from '../../js/works/lore.js';
import { drawTextPanel } from '../../js/ui/text.js';
import { setFont } from '../../js/ui/theme.js';

const clone = o => JSON.parse(JSON.stringify(o));
let data = EMPTY();
let saver = null; // this editor's saves, merged with the Room editor's rooms/overrides (R-ROOMDATA-4)
let entries = [];
let edits = new Map(); // entry key -> { text?, padText? }
let selectedKey = null;
let dirty = false;
let dialogDraw = null; // the game's dialog box (js/works/view/render.js), loaded when it can be
let auto = null;

const shippedMeta = Object.fromEntries(Object.entries(ROOMS).map(([id, r]) => [id, { name: r.name, params: clone(r.params || {}) }]));
const entryByKey = key => entries.find(e => e.key === key);
const curText = e => { const x = edits.get(e.key); return x && x.text !== undefined ? x.text : e.text; };
const curPad = e => { const x = edits.get(e.key); return x && x.padText !== undefined ? x.padText : e.padText; };
const isEdited = e => edits.has(e.key);

// Measuring with the game's font, for the length checks (signs are bold, dialog text is not).
const measureCanvas = document.createElement('canvas');
const measureCtx = measureCanvas.getContext('2d');
function measureFor(kind) {
  setFont(measureCtx, FONT_SIZE, kind === 'sign' ? 'bold' : 'normal');
  return s => measureCtx.measureText(s).width;
}

function recollect() {
  entries = collectTexts({ shippedMaps: MAPS, shippedMeta, lore: LORE, npcs: NPCS, data, roomOrder: ROOM_ORDER });
  if (!entryByKey(selectedKey)) selectedKey = (entries[0] || {}).key || null;
}

// Reload draft (shared/draft.js, the Rooms rules): pending word edits are NOT in `data`
// until a save applies them, so the draft carries the edits map itself (+ the selection),
// keyed to the snapshot of the saved rooms/overrides it was taken against. The sections
// carry the other unsaved work, "my own copy" of a shipped room's words (V5-content-3);
// while a save is on its way `data` already has the words applied, so they come from
// `unsent`, the data as it was before that save.
const DRAFT_SECTIONS = ['rooms', 'overrides'];
let draftStore = null; // owns the saved marker (draft.js): advanced only to what a save SENT (V3-PER-1)
let unsent = null;
function draftPayload() { const d = unsent || data; return { savedSnapshot: draftStore.savedSnapshot, sections: { rooms: d.rooms, overrides: d.overrides }, extra: { edits: [...edits.entries()], selectedKey } }; }
function scheduleDraft() { if (draftStore) draftStore.schedule(draftPayload); }
function flushDraft() { if (draftStore) draftStore.flush(draftPayload); } // a made copy is durable NOW (V2-beginner-5)
function setDirty(v) {
  dirty = v;
  $('#state').innerHTML = v ? '<span style="color:var(--gold)">● unsaved changes</span>' : '<span style="color:var(--green)">saved</span>';
  if (v && auto) auto.poke();
  if (v) scheduleDraft();
}
function showMsg(text, ok = true) {
  $('#msg').replaceChildren(h('span', { class: ok ? 'ok' : 'err' }, text));
}

// --- the list -------------------------------------------------------------------------------------
function renderList() {
  const view = entries.map(e => ({ ...e, text: curText(e), padText: curPad(e) }));
  const found = searchTexts(view, $('#search').value);
  const out = [];
  const counts = {};
  for (const e of found) counts[e.room] = (counts[e.room] || 0) + 1;
  let room = null;
  for (const e of found) {
    if (e.room !== room) {
      room = e.room;
      const n = counts[room];
      out.push(h('div', { style: 'margin-top:8px' }, h('b', { style: 'color:var(--gold)' }, `${e.room} — ${e.roomName}`), h('span', { class: 'hint' }, ` · ${n} text${n === 1 ? '' : 's'}`)));
    }
    const edited = edits.has(e.key);
    out.push(h('div', { class: `item txtItem${e.key === selectedKey ? ' on' : ''}`, title: `${KIND_LABEL[e.kind]} at tile ${e.col}, ${e.row} in ${e.room}`, onclick: () => selectEntry(e.key) },
      h('div', {}, h('b', {}, e.kind === 'npc' ? `${e.speaker} — ${e.lineLabel}` : e.label),
        h('span', { class: 'badge' }, KIND_LABEL[e.kind]),
        edited ? h('span', { class: 'editedDot', title: 'Changed, not saved yet' }, ' ●') : ''),
      h('div', { class: 'snip' }, e.text || '(empty)'),
      h('div', { class: 'hint' }, `tile ${e.col}, ${e.row} · ${e.sourceLabel}`)));
  }
  if (!found.length) out.push(h('div', { class: 'hint' }, entries.length ? 'No writing matches that search.' : 'There is no writing in the game yet. Place a Sign, a lore plate or an NPC in a room first.'));
  $('#list').replaceChildren(...out);
  $('#count').textContent = `${found.length} of ${entries.length} texts`;
}

// --- preview ---------------------------------------------------------------------------------------
// Signs are drawn by drawTextPanel exactly as js/ui/hud.js draws them (280 wide, from the top).
// Lore plates and NPC talk reuse drawDialog from js/works/view/render.js (the game's dialog box);
// if that module cannot load here, a plain game panel stands in.
function drawPreview() {
  const cv = $('#preview'), g = cv.getContext('2d');
  const e = entryByKey(selectedKey);
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#12101c'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#1e1a29'; g.fillRect(0, cv.height - 34, cv.width, 34);
  g.fillStyle = '#2e2840'; g.fillRect(0, cv.height - 34, cv.width, 2);
  if (!e) return;
  const text = curText(e);
  if (!text.trim()) {
    setFont(g, FONT_SIZE, 'normal'); g.fillStyle = '#8d8599';
    g.fillText('Nothing here yet — the player would see an empty box.', 16, 120);
    renderWarn(e);
    return;
  }
  if (e.kind === 'sign') {
    setFont(g, FONT_SIZE, 'bold');
    drawTextPanel(g, text, cv.width / 2, SIGN_BOX.top, SIGN_BOX.maxWidth, FONT_SIZE);
  } else if (dialogDraw) {
    try {
      dialogDraw({ ctx: g, scale: 1, offX: 0, offY: 0 }, { t: 0 },
        { kind: 'dialog', name: e.speaker, lines: [text], line: 0, lore: e.kind === 'lore', npc: e.kind === 'npc' ? e.npcId : undefined },
        FONT_SIZE, false);
    } catch (err) {
      console.warn('dialog preview', err);
      setFont(g, FONT_SIZE, 'bold'); g.fillStyle = '#f2c46d'; g.fillText(e.speaker.toUpperCase(), 60, 60);
      setFont(g, FONT_SIZE, 'normal');
      drawTextPanel(g, text, cv.width / 2, 80, 380, FONT_SIZE);
    }
  } else {
    setFont(g, FONT_SIZE, 'bold'); g.fillStyle = '#f2c46d'; g.fillText(e.speaker.toUpperCase(), 60, 60);
    setFont(g, FONT_SIZE, 'normal');
    drawTextPanel(g, text, cv.width / 2, 80, 380, FONT_SIZE);
  }
  renderWarn(e);
}

function warningsFor(e) {
  const text = curText(e);
  const out = [];
  const a = assessText(e.kind, text, measureFor(e.kind));
  if (a.longWords.length) out.push({ cls: 'warn', message: `One word is too wide for the box: ${a.longWords.slice(0, 3).join(', ')}. It would stick out of the sides — break it up or shorten it.` });
  if (a.tooLong && !a.longWords.length) {
    out.push({
      cls: 'warn',
      message: e.kind === 'sign'
        ? `Too long: this needs ${a.lineCount} lines and runs past the bottom of the screen. Shorten it a little.`
        : `Too long: this needs ${a.lineCount} lines and the box would run off the top of the screen. Split it into shorter lines, or shorten it.`,
    });
  }
  for (const hint of spellHints(text)) if (hint.type !== 'empty') out.push({ cls: 'hint', message: hint.message });
  return out;
}
function renderWarn(e) {
  const box = $('#warn');
  if (!e) { box.replaceChildren(); return; }
  const ws = warningsFor(e);
  box.replaceChildren(...(ws.length ? ws.map(w => h('div', { class: w.cls === 'warn' ? 'row' : 'hint', style: 'display:block' },
    w.cls === 'warn' ? h('span', { class: 'warn' }, `⚠ ${w.message}`) : w.message)) : [h('div', { class: 'hint' }, 'Looks good: it fits the box, with nothing untidy spotted.')]));
}

// --- editor panel ------------------------------------------------------------------------------------
function undoChangeButton(e) {
  return h('button', { 'data-undo-change': '', onclick: () => { edits.delete(e.key); setDirty(edits.size > 0); renderList(); renderEditor(); drawPreview(); } }, 'Undo my change');
}
// V3-coverage-2: typing must reveal "Undo my change" at once, not only after some later
// re-render — but re-rendering the whole panel per keystroke would steal the caret from the
// textarea being typed in. So setEdit only syncs this one button in the links row: the
// textarea element (focus, caret, selection) is never touched.
function syncUndoButton(e) {
  const row = document.getElementById('editorLinks');
  if (!row || entryByKey(selectedKey) !== e) return;
  const btn = row.querySelector('[data-undo-change]');
  if (edits.has(e.key) && !btn) row.append(undoChangeButton(e));
  else if (!edits.has(e.key) && btn) btn.remove();
}
function setEdit(e, patch) {
  const cur = edits.get(e.key) || {};
  edits.set(e.key, { ...cur, ...patch });
  setDirty(true);
  drawPreview();
  renderList();
  syncUndoButton(e);
}
function renderEditor() {
  const box = $('#editor'), e = entryByKey(selectedKey);
  if (!e) { box.replaceChildren(h('div', { class: 'hint' }, 'Pick a text on the left.')); return; }
  const out = [];
  out.push(h('div', { class: 'row' }, h('b', {}, e.kind === 'npc' ? e.lineLabel : `${e.label} in ${e.room}`), h('span', { class: 'badge' }, KIND_LABEL[e.kind])));
  out.push(h('div', { class: 'hint' }, `${e.room} · ${e.roomName} · tile ${e.col}, ${e.row} · ${e.sourceLabel}`));
  if (e.kind === 'lore' && e.loreId) out.push(h('div', { class: 'hint' }, `Shipped plate “${e.loreId}”. Changing the words here keeps your version for this plate only.`));
  if (e.kind === 'sign' && (e.hasPadVariant || curPad(e) !== curText(e))) {
    out.push(h('label', { class: 'hint' }, 'Words (keyboard)'));
    out.push(h('textarea', { rows: 4, readonly: e.editable ? undefined : '', 'aria-label': 'Words (keyboard)', oninput: ev => setEdit(e, { text: ev.target.value }) }, curText(e)));
    out.push(h('label', { class: 'hint' }, 'Gamepad words (shown instead on a gamepad)'));
    out.push(h('textarea', { rows: 4, readonly: e.editable ? undefined : '', 'aria-label': 'Gamepad words', oninput: ev => setEdit(e, { padText: ev.target.value }) }, curPad(e)));
  } else if (e.editable) {
    out.push(h('textarea', { rows: 5, 'aria-label': 'Text', oninput: ev => setEdit(e, { text: ev.target.value }) }, curText(e)));
  } else {
    out.push(h('textarea', { rows: 5, readonly: '', 'aria-label': 'Text' }, e.text));
  }
  if (!e.editable) {
    if (e.kind === 'npc') {
      out.push(h('div', { class: 'hint' }, 'NPC lines come with the game and cannot be changed here. You can still read them, search them, and go to the room to meet them.'));
    } else {
      // BEG-12: the copy is made right here — no leaving to repaint the room first. The
      // override pins this room's own map + words (what a repaint would save); the shipped
      // room is untouched until the user edits and saves.
      out.push(h('div', { class: 'hint' }, `This room ships with the game, so its words are read-only here. Make your own copy of this room's words — the game's room stays exactly as shipped, and yours becomes editable here.`));
      out.push(h('div', { class: 'row' }, h('button', { class: 'primary', 'data-icon': 'copy', title: 'Copy this room\'s map and words into your work, ready to edit (the shipped room is not changed)', onclick: () => {
        const r = copyRoomOverride(data, e.room, { shippedMaps: MAPS, shippedMeta });
        if (!r.created) { toast('This room already has your own copy.'); return; }
        data = r.data;
        if (unsent) unsent = copyRoomOverride(unsent, e.room, { shippedMaps: MAPS, shippedMeta }).data;
        recollect();
        flushDraft();
        renderList(); renderEditor(); drawPreview();
        toast(`Your own copy of ${e.room}'s words is ready to edit. Change the words and press Save — the game's room is untouched.`, 5000);
      } }, 'Make my own copy of these words')));
    }
  }
  const links = [h('a', { href: `../rooms/#room=${e.room}&tile=${e.col},${e.row}`, target: '_blank', 'data-icon': 'room', title: 'Open this room in the Room editor, centred on this tile' }, 'Go to the room')];
  if (edits.has(e.key)) links.push(undoChangeButton(e));
  out.push(h('div', { class: 'row', id: 'editorLinks' }, ...links));
  box.replaceChildren(...out);
}
function selectEntry(key) {
  selectedKey = key;
  const e = entryByKey(key);
  if (e) etrack('select', { kind: e.kind, room: e.room });
  renderList(); renderEditor(); drawPreview();
}

// --- save ------------------------------------------------------------------------------------------------
// One save at a time: a Ctrl+S during an auto-save waits its turn, so `unsent` is only ever
// the data from before the one save in flight.
let saving = Promise.resolve();
function save(isAuto = false) {
  const run = saving.then(() => saveNow(isAuto));
  saving = run.catch(() => {});
  return run;
}
async function saveNow(isAuto) {
  if (!edits.size) { if (!isAuto) showMsg('No changes to save.'); return true; }
  const plan = textsSavePlan(data, entries, edits, { shippedMeta, lore: LORE });
  if (!Object.keys(plan.sections).length) { showMsg('Those texts cannot be changed here (see the note by the text).', false); return false; }
  showMsg(isAuto ? 'Auto-saving…' : 'Saving…');
  // Snapshot what this save sends (PER-2): words typed over while the save is on its way
  // are not in it, so afterwards only the sent edits are dropped — the rest stay pending
  // (and unsaved, honestly) for the next save.
  const sentEdits = new Map([...edits].map(([k, v]) => [k, { ...v }]));
  unsent = data;
  data = plan.data; // the save path sends the edited rooms/overrides over the loaded snapshot
  const sentSnapshot = draftStore ? draftStore.beginSave(data) : null; // what this save sends (V3-PER-1)
  const res = await saver.save({}, { deferWarnings: true }); // warnings fold into the toast below (V7-persistence-2)
  const before = unsent || data;
  unsent = null;
  etrack('save', { auto: !!isAuto, ok: !!res.ok, texts: plan.count, errors: (res.errors || []).length });
  if (!res.ok) {
    data = before;
    $('#msg').replaceChildren(...(res.errors || ['Save failed.']).slice(0, 20).map(line => h('div', { class: 'err' }, line)));
    $('#state').innerHTML = '<span style="color:var(--red)">● not saved: see Checks</span>';
    return false;
  }
  if (draftStore) draftStore.markSavedTo(saver.base, sentSnapshot);
  edits = pendingEdits(edits, sentEdits);
  setDirty(edits.size > 0);
  if (!edits.size && draftStore) draftStore.clear();
  recollect();
  if (res.conflictText || res.freshWarnings) toastSaveText(res, res.conflictText || '', 9000); // conflicts and fresh warnings together, spent only when shown
  if (edits.size) showMsg('Saved — but words changed while saving are not in yet; they save next. Still here, not lost.');
  else showMsg(isAuto ? `Auto-saved into the game at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : 'Saved into the game.');
  renderList(); renderEditor(); drawPreview();
  return true;
}

// --- boot --------------------------------------------------------------------------------------------------
startIcons();
startTracking('texts');
try {
  const m = await import('../../js/works/view/render.js');
  dialogDraw = m.drawDialog || null;
  // bake the game's sprites so NPC portraits appear in the dialog preview
  await loadGameSprites();
  const art = await import('../../js/core/art.js');
  if (art.bakeArt) art.bakeArt(window.SPRITES || {});
} catch (err) { console.warn('dialog preview unavailable', err); }

data = { ...EMPTY(), ...(await loadData()) };
saver = textsSaver(() => data);
draftStore = createDraftStore('jump-editor:draft:texts', { sections: DRAFT_SECTIONS, onFail: () => toast('Unsaved work could not be kept in this browser (storage full or blocked): with auto-save off, a reload would lose it.', 7000) });
draftStore.init(data);
draftStore.guardUnload(() => dirty, draftPayload);
const adoptedDraft = draftStore.adopt();
if (adoptedDraft) {
  for (const s of DRAFT_SECTIONS) if (adoptedDraft.sections[s]) data[s] = adoptedDraft.sections[s];
  const pairs = adoptedDraft.extra && Array.isArray(adoptedDraft.extra.edits) ? adoptedDraft.extra.edits : [];
  edits = new Map(pairs.filter(p => Array.isArray(p) && typeof p[0] === 'string' && p[1] && typeof p[1] === 'object').map(p => [p[0], p[1]]));
  if (adoptedDraft.extra && typeof adoptedDraft.extra.selectedKey === 'string') selectedKey = adoptedDraft.extra.selectedKey;
}
recollect();
renderList(); renderEditor(); drawPreview();

$('#search').addEventListener('input', () => renderList());
$('#save').onclick = () => save(false);
addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(false); }
});
const up = await serverUp();
$('#server').innerHTML = up ? '<span style="color:var(--green)">dev server: saving on</span>' : '<span style="color:var(--red)">dev server not found yet: you can look, search and copy now; saving starts by itself when the server is back</span>';
$('#save').disabled = !up;
// PER-4/BEG-7: autosave exists even when the server is down at boot — it retries until the
// server answers (common.js watchServerUp re-enables Save when it comes back).
auto = autoSaver(() => save(true));
setDirty(edits.size > 0);
if (edits.size) toast('Restored your unsaved writing from before the reload (it was kept only in this browser). Save to keep it in the game.', 8000);
