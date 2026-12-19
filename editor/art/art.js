// JUMP developer tool: the art editor. Pixel art with palettes and animation frames in the game's
// sprite format (js/sprites*.js), saved into js/works/custom-data.js. Any drawing can become a new
// enemy or boss (a digit glyph 1-9 placed with the room editor), a block painted in rooms, a picture
// on a room's art layers (placed with the room editor), or the new look of a game sprite or enemy.
import { $, h, toast, download, downloadUrl, pickFile, loadData, serverUp, loadGameSprites, frameCanvas, rowsCanvas, BEHAVIOURS, EMPTY, KINDS, BLOCK_BASES, FOE_KINDS, keepInView, autoSaver, isPlayKey, openPlay, lastRoom, saveQueue, toastSaveText } from '../shared/common.js';
import { artSaver, saveArtEditor, saveFoeEraseFromRooms, adoptSavedFoeSections } from '../shared/save-paths.js';
import { createDraftStore } from '../shared/draft.js'; // reload draft (V2-coverage-1)
import { startIcons, infoTip } from '../shared/icons.js';
import { startTracking, etrack } from '../shared/track.js';
import { filterNames, filterGroups, KIND_EXAMPLES } from './art-search.js';
import { rememberRecent } from '../shared/recent.js';
import { openHistory } from '../shared/history.js';
import * as L from './art-logic.js';
import { parseShareFile, stripPersonal, unfinishedNote } from '../shared/share.js';
import { ANIM_STATES, ANIM_LABEL, ANIM_TAG_COLORS, frameIn, fpsOf, MIN_MS, MAX_MS, previewFrame, thumbFrameIndex, foeAnimWords } from '../../js/works/custom/art-anim.js';
// Tag colours generated from the one ANIM_TAG_COLORS list (ART-13), not hand-listed in index.html.
document.head.append(h('style', { id: 'animTagColors' }, Object.entries(ANIM_TAG_COLORS).map(([s, c]) => `.t-${s} { --tag: ${c}; }`).join('\n')));
// Dialogs instead of the browser's native ask boxes (ART-11 complete): every question this
// editor asks -- a name, or a yes/no with its reasons spelled out -- is one of these two, built
// on the shared #dlg. Both resolve only once; closing the dialog by Esc counts as Cancel.
function confirmDialog(title, text, okLabel = 'OK') {
  return new Promise(done => {
    const dlg = $('#dlg');
    let settled = false;
    const finish = v => { if (settled) return; settled = true; dlg.close(); done(v); };
    dlg.replaceChildren(h('h3', {}, title),
      h('p', { style: 'white-space:pre-line;max-width:480px' }, text),
      h('div', { class: 'row', style: 'margin-top:10px' },
        h('button', { class: 'primary', onclick: () => finish(true) }, okLabel),
        h('button', { onclick: () => finish(false) }, 'Cancel')));
    dlg.onclose = () => { dlg.onclose = null; if (!settled) { settled = true; done(false); } };
    dlg.showModal();
  });
}
function askTextDialog({ title, label, value = '', validate = null }) {
  return new Promise(done => {
    const dlg = $('#dlg');
    let settled = false;
    const finish = v => { if (settled) return; settled = true; dlg.close(); done(v); };
    const input = h('input', { value, style: 'width:260px' });
    const warn = h('div', { class: 'hint', style: 'color:var(--gold)' });
    const tryOk = () => {
      const why = validate ? validate(input.value) : '';
      if (why) { warn.textContent = why; input.focus(); return; }
      finish(input.value);
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); tryOk(); } });
    dlg.replaceChildren(h('h3', {}, title),
      h('div', { class: 'row' }, h('label', {}, label), input, infoTip('lower case letters, digits, _')),
      warn,
      h('div', { class: 'row', style: 'margin-top:10px' },
        h('button', { class: 'primary', onclick: tryOk }, 'OK'),
        h('button', { onclick: () => finish(null) }, 'Cancel')));
    dlg.onclose = () => { dlg.onclose = null; if (!settled) { settled = true; done(null); } };
    dlg.showModal();
    input.focus(); input.select();
  });
}
import { createHistory } from './art-history.js';
import { MAPS } from '../../js/works/room-maps.js';
import { markBooted } from '../shared/embed.js'; // Studio presses (#new) wait for boot (BEG-1)
import { humanSpriteName } from '../shared/words.js'; // plain drawing names first (V2-coverage-7)
import { FOE_GLYPH_POOL, foeTier, foeHpCap, foePlacement, deleteFoeWithErase, duplicateFoe, foeNameClash } from '../shared/foe-core.js';

const CHARS = L.CHARS;
const MAXPX = 512;
const NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;
const AIR = new Set(['sentry', 'pod', 'drifter']);
let data = EMPTY(), GAME = {};
let saver = null; // this editor's saves, merged with other editors' (sectionSaver, ART-9)
let name = null, frame = 0, colour = 'a', tool = 'pencil', mirror = false, onion = true, showGrid = true, dirty = false;
// Drawing options: pixel-perfect pencil lines, frame tools on every frame, the silhouette view.
let perfect = true, allFrames = false, silhouette = false;
// Frames picked in the strip (shift-click for a run), for tagging: [from, to].
let frameSel = null;
// The selection (tool S): a rectangle, and a piece lifted off the frame while it moves.
let sel = null; // { x, y, w, h, piece?, base? }  piece: rows; base: the frame without the piece
let clip = null; // { piece, palette } copied from any frame of any drawing
const UNDO_BYTES = 24e6;
// Undo and redo (art-history.js): per drawing, a step only when an action really changed
// something, and one step may hold several drawings (the hero's poses).
const hist = createHistory({
  maxBytes: UNDO_BYTES,
  read: n => n && Object.hasOwn(data.sprites, n) ? JSON.stringify(data.sprites[n]) : null,
  write: (n, json) => { if (json === null) delete data.sprites[n]; else data.sprites[n] = JSON.parse(json); },
});
const renamed = {}; // old name -> new name since the last save (room art layers follow on save)
const renamedBlocks = {}; // same-name blocks that moved with a drawing rename (E7-2): their tiles follow
const gone = new Set(); // drawings deleted or renamed here since the last save
// Drawings saved by someone else meanwhile (the Room editor cuts pieces of game art into drawings):
// take them in, so this editor's next save keeps them. Returns how many came in.
function adoptNew(latest) {
  let n = 0;
  for (const [k, v] of Object.entries(latest.sprites || {})) if (!Object.hasOwn(data.sprites, k) && !gone.has(k)) { data.sprites[k] = v; if (saver) saver.took('sprites', k, v); n++; }
  return n;
}
const view = { zoom: 16, x: 0, y: 0 };
let hover = null, drag = null, spaceDown = false;

const spr = () => data.sprites[name];
// Own-property check: a drawing may be called "constructor", and the inherited Object
// constructor must not make that (or any absent) name look taken.
const hasSprite = n => !!n && Object.hasOwn(data.sprites, n);
// The drawing a #sprite= link names, percent-decoded (_names that need encoding in a link,
// E3-12, never truncate at the encoded character the way [a-z0-9_]+ did).
const hashSprite = hash => {
  const m = /sprite=([^&#]+)/.exec(hash || '');
  if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
};
const rows = (f = frame) => spr().frames[f];
const W = () => rows(0)[0].length, H = () => rows(0).length;
const getPx = (x, y, f = frame) => rows(f)[y] && rows(f)[y][x];
function setPx(x, y, ch) {
  if (x < 0 || y < 0 || x >= W() || y >= H()) return;
  const r = rows()[y];
  if (r[x] === ch) return;
  rows()[y] = r.slice(0, x) + ch + r.slice(x + 1);
}
function put(x, y, ch) { setPx(x, y, ch); if (mirror) setPx(W() - 1 - x, y, ch); }

function blank(w, hh) { return Array.from({ length: hh }, () => '.'.repeat(w)); }
// A new drawing starts with the game's colours (js/works/b3/README.md): ink, milk, gold, fire, ice.
function newSprite(w = 14, hh = 12, kind) { return { palette: L.b3Palette(), frames: [blank(w, hh)], fps: 6, kind }; }
function newDialog() {
  const dlg = $('#dlg');
  let kindValue = Object.keys(KINDS)[0];
  const nm = h('input', { value: uniqueName('drawing'), style: 'width:200px' });
  const w = h('input', { type: 'number', min: 1, max: MAXPX, value: 16 }), hh = h('input', { type: 'number', min: 1, max: MAXPX, value: 16 });
  const hint = h('div', { class: 'hint', style: 'max-width:570px' });
  // Or exactly the size of one of the game's sprites.
  const dims = k => { const s = GAME[k]; return s && s.frames && s.frames[0] ? [s.frames[0][0].length, s.frames[0].length] : null; };
  const like = h('select', { onchange: () => { const d = dims(like.value); if (d) { w.value = d[0]; hh.value = d[1]; } } },
    h('option', { value: '' }, '(the size above)'),
    Object.keys(GAME).filter(k => dims(k)).sort().map(k => h('option', { value: k }, `${k} · ${dims(k).join(' x ')}`)));
  // What is it: one card per kind, with its size and an example picture from the game.
  const cards = Object.entries(KINDS).map(([k, info]) => {
    const exName = KIND_EXAMPLES[k], ex = exName && GAME[exName];
    const pic = ex && ex.frames && ex.frames[0] ? thumb(ex, 44) : h('span', { class: 'ae-kind-placeholder' }, '–');
    const card = h('button', { class: 'ae-kind-card', type: 'button', title: info.hint || info.label, 'aria-pressed': 'false', onclick: () => selectKind(k) },
      h('span', { class: 'ae-kind-thumb', title: exName ? `example: ${exName}` : '' }, pic),
      h('span', { class: 'ae-kind-label' }, info.label),
      h('span', { class: 'ae-kind-size' }, `${info.w} x ${info.h}`));
    card.dataset.kind = k;
    return card;
  });
  function selectKind(k) {
    kindValue = k;
    const info = KINDS[k];
    for (const c of cards) { const on = c.dataset.kind === k; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); }
    w.value = info.w; hh.value = info.h; like.value = ''; hint.textContent = info.hint;
    if (/^drawing/.test(nm.value) || Object.keys(KINDS).some(x => nm.value.startsWith(x))) nm.value = uniqueName(k);
  }
  dlg.replaceChildren(h('h3', {}, 'New drawing'),
    h('div', { class: 'ae-kind-title' }, 'What is it'), h('div', { class: 'ae-kind-grid' }, ...cards), hint,
    h('div', { class: 'row' }, h('label', {}, 'Name'), nm, infoTip('lower case, digits, _')),
    h('div', { class: 'row' }, h('label', {}, 'Size'), w, h('span', {}, 'x'), hh, infoTip(`pixels, up to ${MAXPX}; a tile is 16, the hero 12 x 16, the screen 480 x 270`)),
    h('div', { class: 'row' }, h('label', {}, 'Same size as'), like, infoTip('a sprite of the game: its exact width and height')),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => {
      const n = nm.value.trim().toLowerCase();
      if (!NAME_RE.test(n)) return toast('Name: lower case letters, digits and _, starting with a letter.');
      if (hasSprite(n)) return toast(`"${n}" already exists.`);
      const ww = Math.max(1, Math.min(MAXPX, +w.value | 0)), h2 = Math.max(1, Math.min(MAXPX, +hh.value | 0));
      dlg.close(); addSprite(n, newSprite(ww, h2, kindValue));
      etrack('new_drawing', { kind: kindValue, w: ww, h: h2, like: like.value || undefined });
      if (kindValue === 'block') { data.blocks[n] = { art: n, base: '#' }; renderUse(); renderList(); }
    } }, 'Create'), h('button', { onclick: () => dlg.close() }, 'Cancel')));
  selectKind(kindValue);
  dlg.showModal();
}
let auto = null, edits = 0;
const queueSave = saveQueue(); // manual + auto saves never overlap (V7-persistence-4)
// Reload draft (shared/draft.js, the Rooms rules): unsaved drawings (and the newest undo
// steps per drawing) kept in this browser only while dirty, adopted only if the saved
// sections are still exactly what the draft was taken against, cleared by any saved save.
const DRAFT_SECTIONS = ['sprites', 'foes', 'blocks', 'reskins', 'scenery'];
let draftStore = null; // owns the saved marker (draft.js): advanced only to what a save SENT (V3-PER-1)
function draftPayload() {
  const stacks = {};
  for (const [k, st] of Object.entries(hist.stacks)) {
    if (st && Array.isArray(st.undo) && Array.isArray(st.redo)) stacks[k] = { undo: st.undo.slice(-50), redo: st.redo.slice(-50) };
  }
  // The saved marker is the store's (V3-PER-1: advanced only to what a save SENT), and
  // deleteTrash rides along (wave 5, V3-content-3/6): the delete step itself is in the
  // stacks (its records carry __seq stamps, so adoption rebuilds the global order), and
  // its block/redraw links must survive the same reload or the Ctrl+Z promise breaks.
  // What was deleted or renamed here rides along too, or after a reload the save would not
  // know it: a deleted or renamed drawing would come back from the newest saved data.
  return { savedSnapshot: draftStore.savedSnapshot, sections: { sprites: data.sprites, foes: data.foes, blocks: data.blocks, reskins: data.reskins, scenery: data.scenery }, extra: { name, stacks, renamed, renamedBlocks, gone: [...gone], deleteTrash } };
}
function scheduleDraft() { if (draftStore) draftStore.schedule(draftPayload); }
function flushDraft() { if (draftStore) draftStore.flush(draftPayload); } // creation is durable NOW (V2-beginner-5)
function setDirty(v) {
  dirty = v; if (v) edits++;
  $('#state').innerHTML = v ? '<span style="color:var(--gold)">● unsaved changes</span>' : '<span style="color:var(--green)">saved</span>';
  if (v && auto) auto.poke();
  if (v) scheduleDraft();
}
// Before an edit: remember how this drawing (and `others` it also changes) looks now. The undo
// step is kept by changed() only if the edit really changed something (ART-3).
function snapshot(others = []) { hist.begin(name, others); }
function render() { renderFrames(); renderPalette(); renderList(); renderAnim(); draw(); }
// After an edit. Unsaved only when the drawing really changed; with nothing begun (an edit
// that keeps no undo step) it counts as a change, as before.
// What a delete removed beyond the drawing itself (its same-name block and redraw links), kept
// until the next real edit so an immediate Ctrl+Z can put those links back with the drawing
// (V2-coverage-5). The drawing itself comes back through its own undo step (below).
let deleteTrash = null;
function changed() {
  const begun = hist.pending, did = hist.commit();
  if (did) deleteTrash = null; // a new edit ends the immediate-restore window for collateral links
  if (did || !begun) setDirty(true);
  render();
  return did || !begun;
}
function undoRedo(redo) {
  if (name && sel) dropSel(); // a lifted selection is put down first: it is part of the step to undo
  // The newest step across all drawings (art-history stepLatest): after a delete switches the
  // open drawing, Ctrl+Z must undo the DELETE -- restoring that drawing -- not an older edit
  // of whichever drawing is open now (V2-coverage-5).
  const back = hist.stepLatest(redo);
  if (!back) { toast(redo ? 'Nothing to redo.' : 'Nothing to undo.'); return; }
  if (!redo && deleteTrash && back.includes(deleteTrash.name) && hasSprite(deleteTrash.name)) {
    for (const [k, v] of Object.entries(deleteTrash.blocks)) if (!Object.hasOwn(data.blocks, k)) data.blocks[k] = v;
    for (const [k, v] of Object.entries(deleteTrash.reskins)) if (!Object.hasOwn(data.reskins, k)) data.reskins[k] = v;
    // Opening the restored drawing makes the recovery visible at once (it was deleted, which
    // is why another drawing is open now).
    select(deleteTrash.name);
    setDirty(true);
    return;
  }
  if (name && hasSprite(name)) {
    frame = Math.min(frame, spr().frames.length - 1);
    sel = null; frameSel = null;
    setDirty(true); render(); renderSize();
  } else {
    select(back.find(n => hasSprite(n)) || Object.keys(data.sprites).sort()[0] || null);
    setDirty(true);
  }
  if (back.length > 1) toast(`${redo ? 'Redone' : 'Undone'} in ${back.length} drawings: ${back.join(', ')}.`, 3000);
}

// --- drawing view ----------------------------------------------------------------------------
const cv = $('#view'), g = cv.getContext('2d');
function resize() { const r = $('#stage').getBoundingClientRect(); cv.width = r.width * devicePixelRatio; cv.height = r.height * devicePixelRatio; draw(); }
function fit() {
  if (!name) return;
  const r = $('#stage').getBoundingClientRect();
  view.zoom = Math.max(1, Math.min(48, Math.floor(Math.min((r.width - 60) / W(), (r.height - 60) / H()))));
  view.x = Math.round((r.width - W() * view.zoom) / 2); view.y = Math.round((r.height - H() * view.zoom) / 2);
}
const toPx = (mx, my) => [Math.floor((mx - view.x) / view.zoom), Math.floor((my - view.y) / view.zoom)];
// Where in its pixel the pointer is (0..1 each way): an even brush centres on the nearest corner.
let hoverF = [0.5, 0.5];
const toFrac = (mx, my) => { const fx = (mx - view.x) / view.zoom, fy = (my - view.y) / view.zoom; return [fx - Math.floor(fx), fy - Math.floor(fy)]; };
let raf = 0;
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawNow(); }); }
const layer = document.createElement('canvas'), ghost = document.createElement('canvas');
let checker = null;
function checkerFor(w, hh) {
  if (!(w > 0) || !(hh > 0)) { w = 1; hh = 1; } // a zero-size drawing must not throw in createImageData (E3-3)
  if (checker && checker.width === w && checker.height === hh) return checker;
  checker = document.createElement('canvas'); checker.width = w; checker.height = hh;
  const cg = checker.getContext('2d'), img = cg.createImageData(w, hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = (x + y) % 2; img.data.set(v ? [0x4a, 0x46, 0x56, 255] : [0x3f, 0x3b, 0x4b, 255], i); }
  cg.putImageData(img, 0, 0);
  return checker;
}
// A frame tinted one colour (onion skins, the silhouette), drawn through a scratch canvas.
const tintC = document.createElement('canvas');
function tinted(src, colour) {
  tintC.width = src.width; tintC.height = src.height;
  const t = tintC.getContext('2d');
  t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, src.width, src.height); t.drawImage(src, 0, 0);
  t.globalCompositeOperation = 'source-in'; t.fillStyle = colour; t.fillRect(0, 0, src.width, src.height);
  return tintC;
}
const pieceC = document.createElement('canvas');
function drawNow() {
  if (name) { const r = $('#stage').getBoundingClientRect(); keepInView(view, W() * view.zoom, H() * view.zoom, r.width, r.height); }
  const d = devicePixelRatio;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = silhouette ? '#d8d2c0' : '#08070c'; g.fillRect(0, 0, cv.width, cv.height);
  if (!name) return;
  const z = view.zoom * d, ox = view.x * d, oy = view.y * d, w = W(), hh = H();
  g.imageSmoothingEnabled = false;
  if (!silhouette) g.drawImage(checkerFor(w, hh), ox, oy, w * z, hh * z);
  const pal = spr().palette, n = spr().frames.length;
  // Onion skin: the frame before in fire red, the frame after in ice blue, faint.
  if (onion && n > 1 && !silhouette) {
    const prev = (frame - 1 + n) % n, next = (frame + 1) % n;
    g.globalAlpha = .28; g.drawImage(tinted(rowsCanvas(rows(prev), pal, ghost), '#ff4c26'), ox, oy, w * z, hh * z);
    if (next !== prev) { g.globalAlpha = .22; g.drawImage(tinted(rowsCanvas(rows(next), pal, ghost), '#88fffa'), ox, oy, w * z, hh * z); }
    g.globalAlpha = 1;
  }
  const img = rowsCanvas(rows(), pal, layer);
  g.drawImage(silhouette ? tinted(img, L.INK) : img, ox, oy, w * z, hh * z);
  const pv = preview();
  if (pv) { g.fillStyle = drag.ch === '.' ? '#e0614b80' : pal[drag.ch] || '#00000000'; g.globalAlpha = drag.ch === '.' ? 1 : .8; for (const [x, y] of pv) g.fillRect(ox + x * z, oy + y * z, z, z); g.globalAlpha = 1; }
  if (showGrid && z >= 8) {
    g.strokeStyle = silhouette ? '#0000001a' : '#ffffff14'; g.lineWidth = 1; g.beginPath();
    for (let x = 0; x <= w; x++) { g.moveTo(ox + x * z + .5, oy); g.lineTo(ox + x * z + .5, oy + hh * z); }
    for (let y = 0; y <= hh; y++) { g.moveTo(ox, oy + y * z + .5); g.lineTo(ox + w * z, oy + y * z + .5); }
    g.stroke();
  }
  if (showGrid && w >= 32 && z >= 2) {
    // A faint 16 px guide: one game tile.
    g.strokeStyle = '#f2c46d22'; g.beginPath();
    for (let x = 16; x < w; x += 16) { g.moveTo(ox + x * z + .5, oy); g.lineTo(ox + x * z + .5, oy + hh * z); }
    for (let y = hh - 16; y > 0; y -= 16) { g.moveTo(ox, oy + y * z + .5); g.lineTo(ox + w * z, oy + y * z + .5); }
    g.stroke();
  }
  g.strokeStyle = '#f2c46d60'; g.lineWidth = 1; g.strokeRect(ox - .5, oy - .5, w * z + 1, hh * z + 1);
  if (mirror) { g.strokeStyle = '#7fb8e880'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(ox + w * z / 2, oy - 8); g.lineTo(ox + w * z / 2, oy + hh * z + 8); g.stroke(); g.setLineDash([]); }
  // The selection: marching ants, and the lifted piece where it is now.
  const box = sel || (drag && drag.selecting && hover ? L.rectOf(drag.start, hover, w, hh) : null);
  if (box) {
    if (sel && sel.piece) { const pc = rowsCanvas(sel.piece, pal, pieceC); g.drawImage(silhouette ? tinted(pc, L.INK) : pc, ox + sel.x * z, oy + sel.y * z, sel.w * z, sel.h * z); }
    const t = (performance.now() / 60) | 0;
    g.lineWidth = Math.max(1, d);
    g.strokeStyle = '#000'; g.setLineDash([]); g.strokeRect(ox + box.x * z + .5, oy + box.y * z + .5, box.w * z - 1, box.h * z - 1);
    g.strokeStyle = '#fffbd5'; g.setLineDash([5 * d, 4 * d]); g.lineDashOffset = -t; g.strokeRect(ox + box.x * z + .5, oy + box.y * z + .5, box.w * z - 1, box.h * z - 1);
    g.setLineDash([]); g.lineDashOffset = 0;
  }
  if (hover && hover[0] >= 0 && hover[1] >= 0 && hover[0] < w && hover[1] < hh && tool !== 'select') {
    g.strokeStyle = '#f2c46d'; g.lineWidth = Math.min(2, z / 4);
    for (const [x, y] of brushCells(...hover)) g.strokeRect(ox + x * z + 1, oy + y * z + 1, z - 2, z - 2);
  }
  $('#zoomv').textContent = `${view.zoom}x`;
}
// Marching ants need a slow redraw while a selection is up.
setInterval(() => { if (sel) draw(); }, 120);
const { lineCells, rectCells, ellipseCells } = L;
// The pencil and eraser paint a square of brush x brush pixels.
let brush = 1;
const brushCells = (x, y, f = hoverF) => L.brushCells(x, y, brush, f[0], f[1]);
function preview() {
  if (!drag || !drag.start || !hover || drag.selecting || drag.moving) return null;
  if (drag.tool === 'line') return lineCells(...drag.start, ...hover).flatMap(([x, y]) => brushCells(x, y));
  if (drag.tool === 'circle') return ellipseCells(...drag.start, ...hover, false);
  if (drag.tool === 'fcircle') return ellipseCells(...drag.start, ...hover, true);
  if (drag.tool === 'rect') return rectCells(...drag.start, ...hover, false);
  if (drag.tool === 'frect') return rectCells(...drag.start, ...hover, true);
  return null;
}
function flood(x, y, ch) { spr().frames[frame] = L.flood(rows(), x, y, ch); }
// The frames a frame tool works on: this one, or all of them ("all frames" ticked).
const targetFrames = () => allFrames ? spr().frames.map((_, i) => i) : [frame];
function eachFrame(fn) { for (const i of targetFrames()) spr().frames[i] = fn(spr().frames[i], i); }

// --- the selection (tool S) ----------------------------------------------------------------------
// Drag to pick a rectangle; drag inside it to move those pixels; Ctrl+C / Ctrl+X / Ctrl+V copy,
// cut and paste, also between frames and drawings; Delete clears it; Enter or Esc puts it down.
const inSel = (x, y) => sel && x >= sel.x && y >= sel.y && x < sel.x + sel.w && y < sel.y + sel.h;
function lift() {
  if (!sel || sel.piece) return;
  snapshot();
  sel.piece = L.extract(rows(), sel);
  sel.base = L.clearRect(rows(), sel);
  spr().frames[frame] = sel.base;
}
// Put the lifted piece down where it is now, and let go of the selection.
function dropSel() {
  if (!sel) return;
  const piece = sel.piece;
  if (piece) spr().frames[frame] = L.stamp(sel.base, piece, sel.x, sel.y);
  sel = null;
  if (piece) changed(); else draw();
}
function copySel(cutIt) {
  if (!sel) return toast('Pick an area first: the select tool (S), then drag.');
  clip = { piece: sel.piece ? sel.piece.slice() : L.extract(rows(), sel), palette: { ...spr().palette } };
  if (cutIt) { if (!sel.piece) snapshot(); spr().frames[frame] = sel.piece ? sel.base : L.clearRect(rows(), sel); sel = null; changed(); }
  toast(cutIt ? 'Cut. Ctrl+V puts it back, in any frame or drawing.' : 'Copied. Ctrl+V pastes it, in any frame or drawing.', 2200);
}
function pasteClip() {
  if (!clip || !name) return;
  dropSel();
  snapshot();
  const got = L.adoptPiece(clip.piece, clip.palette, spr().palette);
  if (Object.keys(got.palette).length !== Object.keys(spr().palette).length) spr().palette = got.palette;
  const pw = got.piece[0].length, ph = got.piece.length;
  // Where the mouse is, else the top left.
  const at = hover && hover[0] >= 0 && hover[1] >= 0 && hover[0] < W() && hover[1] < H() ? hover : [0, 0];
  sel = { x: Math.min(at[0], Math.max(0, W() - pw)), y: Math.min(at[1], Math.max(0, H() - ph)), w: pw, h: ph, piece: got.piece, base: rows().slice() };
  setTool('select'); changed();
  if (got.full) toast('The palette is full: some colours became the nearest one there is.', 4000);
}
function deleteSel() {
  if (!sel) return false;
  if (sel.piece) spr().frames[frame] = sel.base; else { snapshot(); spr().frames[frame] = L.clearRect(rows(), sel); }
  sel = null; changed(); return true;
}
function nudgeSel(dx, dy) { lift(); sel.x += dx; sel.y += dy; draw(); }

cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!name) return;
  cv.setPointerCapture(e.pointerId);
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (e.button === 1 || spaceDown) { drag = { pan: true, mx, my, vx: view.x, vy: view.y }; return; }
  const [x, y] = toPx(mx, my);
  // The press is where the pointer is now: a press and release with no move between them
  // (a pen tap, a synthesised click) must not finish a box or selection at an older spot (ART-17).
  hover = [x, y]; hoverF = toFrac(mx, my);
  if (tool === 'select') {
    if (inSel(x, y)) { lift(); drag = { moving: true, from: [x, y], sx: sel.x, sy: sel.y }; return; }
    dropSel();
    drag = { selecting: true, start: [x, y] };
    draw(); return;
  }
  if (sel) dropSel();
  if (e.altKey || tool === 'pick') { const ch = getPx(x, y); if (ch !== undefined) setColour(ch); return; }
  if (tool === 'shade') {
    snapshot();
    drag = { tool, dir: e.button === 2 || e.shiftKey ? 1 : -1, done: new Set(), last: [x, y] };
    shadeAt(x, y); draw(); return;
  }
  const ch = e.button === 2 || tool === 'erase' ? '.' : colour;
  snapshot();
  drag = { tool, ch, start: [x, y], last: [x, y], path: [[x, y]], before: rows().slice() };
  if (tool === 'pencil' || tool === 'erase') for (const [a, b] of brushCells(x, y)) put(a, b, ch);
  else if (tool === 'fill') {
    // Shift+click: that colour everywhere (in this frame, or every frame with "all frames").
    const from = getPx(x, y);
    if (e.shiftKey && from !== undefined) { eachFrame(f => L.replaceColour(f, from, ch)); etrack('recolour', { all: allFrames }); }
    else { flood(x, y, ch); if (mirror) flood(W() - 1 - x, y, ch); }
    drag = null; changed(); return;
  }
  draw();
});
// The shade brush: each pixel once per stroke, one step darker (left) or lighter (right or Shift)
// among the colours the palette already has.
function shadeAt(x, y) {
  for (const [a, b] of brushCells(x, y)) for (const [px, py] of mirror ? [[a, b], [W() - 1 - a, b]] : [[a, b]]) {
    const k = `${px},${py}`, ch = getPx(px, py);
    if (drag.done.has(k) || !ch || ch === '.') continue;
    drag.done.add(k);
    const to = L.shadeKey(spr().palette, ch, drag.dir);
    if (to) setPx(px, py, to);
  }
}
cv.addEventListener('pointermove', e => {
  if (!name) return;
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  hover = toPx(mx, my); hoverF = toFrac(mx, my);
  const ch = getPx(...hover);
  $('#at').textContent = ch === undefined ? '-' : `${hover[0]}, ${hover[1]}`;
  $('#what').textContent = ch === undefined ? '-' : ch === '.' ? 'transparent' : `${ch} ${spr().palette[ch] || '?'}`;
  cv.style.cursor = tool === 'select' && inSel(...hover) ? 'move' : spaceDown ? 'grab' : 'crosshair';
  if (drag && drag.pan) { view.x = drag.vx + mx - drag.mx; view.y = drag.vy + my - drag.my; }
  else if (drag && drag.moving) { sel.x = drag.sx + hover[0] - drag.from[0]; sel.y = drag.sy + hover[1] - drag.from[1]; }
  else if (drag && drag.tool === 'shade') { for (const [x, y] of lineCells(...drag.last, ...hover)) shadeAt(x, y); drag.last = hover; }
  else if (drag && (drag.tool === 'pencil' || drag.tool === 'erase')) {
    const cells = lineCells(...drag.last, ...hover).slice(1);
    drag.last = hover;
    if (perfect && brush === 1 && !mirror) {
      // Pixel-perfect: the stroke again from the start, without its L-shaped corners.
      drag.path.push(...cells);
      spr().frames[frame] = L.paint(drag.before, L.pixelPerfect(drag.path), drag.ch);
    } else for (const [x, y] of cells) for (const [a, b] of brushCells(x, y)) put(a, b, drag.ch);
  }
  draw();
});
cv.addEventListener('pointerup', () => {
  if (drag && drag.selecting) { sel = hover ? L.rectOf(drag.start, hover, W(), H()) : null; drag = null; draw(); return; }
  if (drag && drag.moving) { drag = null; draw(); return; }
  if (drag && !drag.pan) { const pv = preview(); if (pv) for (const [x, y] of pv) put(x, y, drag.ch); changed(); }
  else if (hist.pending && !sel) changed();
  drag = null; draw();
});
cv.addEventListener('pointerleave', () => { hover = null; draw(); });
// Zoom one step in (dir 1) or out (-1) around a point of the stage (its centre by default).
function zoomAt(dir, mx, my) {
  const r = $('#stage').getBoundingClientRect();
  if (mx === undefined) { mx = r.width / 2; my = r.height / 2; }
  const z = Math.max(1, Math.min(64, view.zoom + dir * Math.max(1, view.zoom >> 2)));
  view.x = Math.round(mx - (mx - view.x) * z / view.zoom); view.y = Math.round(my - (my - view.y) * z / view.zoom); view.zoom = z;
  draw();
}
// A touchpad sends many small wheel steps: they add up to one zoom step, never a jump.
let wheelSum = 0;
cv.addEventListener('wheel', e => {
  e.preventDefault();
  wheelSum += e.deltaMode ? e.deltaY * 40 : e.deltaY;
  if (Math.abs(wheelSum) < 60) return;
  const dir = wheelSum < 0 ? 1 : -1; wheelSum = 0;
  const r = cv.getBoundingClientRect();
  zoomAt(dir, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

const TOOLS = [['pencil', 'Pencil', 'B'], ['erase', 'Eraser', 'E'], ['fill', 'Bucket (Shift+click: that colour everywhere)', 'F'], ['select', 'Select and move (Ctrl+C, Ctrl+V)', 'S'], ['shade', 'Shade: darker (right-click: lighter)', 'D'], ['line', 'Line', 'L'], ['rect', 'Box', 'O'], ['frect', 'Fill rect', 'R'], ['circle', 'Circle', 'C'], ['fcircle', 'Fill circle', 'V'], ['pick', 'Pick a colour', 'I']];
const TOOL_ICON = { pencil: 'pencil', erase: 'eraser', fill: 'bucket', select: 'select', shade: 'shade', line: 'line', rect: 'box', frect: 'frect', circle: 'circle', fcircle: 'fcircle', pick: 'pick' };
function setTool(t) {
  if (t !== 'select' && sel) dropSel();
  tool = t; for (const b of document.querySelectorAll('.tool')) b.classList.toggle('on', b.dataset.t === t);
  draw();
}
function setColour(ch) {
  colour = ch;
  if (ch !== '.' && tool === 'erase') setTool('pencil');
  if (tool === 'pick') setTool('pencil');
  renderPalette();
}
function shift(dx, dy) {
  snapshot();
  eachFrame(f => L.shift(f, dx, dy));
  changed();
}
// An outline in the ink colour (#171931, added to the palette if missing) round the drawing.
async function addOutline(round) {
  if (!name) return;
  dropSel();
  const pal = spr().palette;
  let ink = Object.keys(pal).find(k => pal[k] && pal[k].toLowerCase() === L.INK);
  if (!ink) { ink = [...CHARS].find(c => !(c in pal)); if (!ink) return toast('The palette is full (62 colours): Tidy it first.'); }
  // The outline goes on the transparent pixels next to the shape, so a shape that touches the
  // canvas edge gets no outline on that side. Say so, and offer one more pixel of canvas there
  // (every frame, so they stay one size) in the same undo step (ART-18).
  const touch = L.edgesTouched(targetFrames().map(i => spr().frames[i]));
  const sides = Object.keys(touch).filter(k => touch[k]);
  const grow = sides.length > 0 && await confirmDialog('Outline at the edge', `The drawing touches the ${sides.join(', ')} edge${sides.length > 1 ? 's' : ''}, where there is no room for an outline.\n\nYes: make the canvas 1 pixel bigger on ${sides.length > 1 ? 'those sides' : 'that side'} first, so the outline goes all round.\nNo: outline without growing (no outline on ${sides.length > 1 ? 'those edges' : 'that edge'}).`, 'Grow the canvas');
  snapshot();
  if (grow) spr().frames = spr().frames.map(f => L.padRows(f, touch));
  pal[ink] = pal[ink] || L.INK;
  eachFrame(f => L.outline(f, ink, round));
  etrack('outline', { round: !!round, all: allFrames });
  changed();
  if (grow) { renderSize(); toast(`The canvas is now ${W()}x${H()}.`, 3000); }
  else if (sides.length) toast(`No outline on the ${sides.join(', ')} edge${sides.length > 1 ? 's' : ''}: the drawing reaches it.`, 4000);
}
// P: save, then play in the room last opened in the Room editor (the game's title if none).
async function play() {
  const room = lastRoom();
  etrack('play', { room: room || '' });
  const ok = await openPlay(room ? `../../?playtest=${room}` : '../../', dirty ? () => save() : null);
  if (!ok) toast('Fix the problems first (see Checks).');
}
addEventListener('keydown', e => {
  if (isPlayKey(e)) { e.preventDefault(); play(); return; }
  if (e.target.closest('input, textarea, select, dialog')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); undoRedo(e.shiftKey); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); undoRedo(true); return; }
  if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); save(); return; }
  if ((e.ctrlKey || e.metaKey) && name && (k === 'c' || k === 'x')) { if (sel) { e.preventDefault(); copySel(k === 'x'); } return; }
  if ((e.ctrlKey || e.metaKey) && name && k === 'v') { if (clip) { e.preventDefault(); pasteClip(); } return; }
  if ((e.ctrlKey || e.metaKey) && name && k === 'a') { e.preventDefault(); dropSel(); setTool('select'); sel = { x: 0, y: 0, w: W(), h: H() }; draw(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || !name) return;
  if (sel && (k === 'delete' || k === 'backspace')) { e.preventDefault(); deleteSel(); return; }
  if (sel && (k === 'enter' || k === 'escape')) { e.preventDefault(); dropSel(); return; }
  const nudge = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (sel && nudge) { e.preventDefault(); nudgeSel(...nudge); return; }
  if (k === 'h') { silhouette = !silhouette; $('#silhouette').checked = silhouette; draw(); return; }
  if (k === ' ') { spaceDown = true; e.preventDefault(); return; }
  const t = TOOLS.find(x => x[2].toLowerCase() === k);
  if (t) return setTool(t[0]);
  const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  if (arrows[k]) { e.preventDefault(); return shift(...arrows[k]); }
  if (k === '[' || k === ']') { brush = Math.max(1, Math.min(16, brush + (k === ']' ? 1 : -1))); $('#brush').value = brush; draw(); return; }
  if (k === 'm') { mirror = !mirror; $('#mirror').checked = mirror; draw(); }
  if (k === 'g') { showGrid = !showGrid; $('#grid').checked = showGrid; draw(); }
  if (k === '0') { fit(); draw(); }
  if (k === '+' || k === '=') zoomAt(1);
  if (k === '-') zoomAt(-1);
  if (k === ',' || k === '<') { dropSel(); frame = (frame - 1 + spr().frames.length) % spr().frames.length; renderFrames(); renderAnim(); draw(); }
  if (k === '.' || k === '>') { dropSel(); frame = (frame + 1) % spr().frames.length; renderFrames(); renderAnim(); draw(); }
  if (/^[1-9]$/.test(k)) { const keys = Object.keys(spr().palette).filter(c => c !== '.'); if (keys[+k - 1]) setColour(keys[+k - 1]); }
});
addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; });
addEventListener('resize', resize);
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

// --- panels ----------------------------------------------------------------------------------
// The Your drawings search box (#drawsearch): typed text only filters the list; the keydown
// handler already ignores typing in inputs, so tool shortcuts do not fire while searching.
let drawSearch = '';
function renderList() {
  const all = Object.keys(data.sprites).sort();
  const names = filterNames(all, drawSearch);
  const list = $('#list');
  if (!all.length) { list.replaceChildren(h('div', { class: 'hint' }, 'No drawings yet: + New, or copy one of the game\'s.')); return; }
  if (!names.length) { list.replaceChildren(h('div', { class: 'hint' }, `No drawings match “${drawSearch.trim()}”.`)); return; }
  list.replaceChildren(...names.map(n => {
    const s = data.sprites[n], c = thumb(s, 48);
    const badges = uses(n).map(u => h('span', { class: 'badge' }, u));
    return h('div', { class: 'item ae-drawing' + (n === name ? ' on' : ''), onclick: () => select(n), title: s.frames && s.frames[0] ? `${n} — ${s.frames[0][0].length} x ${s.frames[0].length}` : 'This drawing has no pictures' },
      h('span', { class: 'ae-drawing-thumb' }, c),
      h('span', { class: 'ae-drawing-meta' }, h('span', { class: 'ae-drawing-name' }, humanSpriteName(n)), badges.length ? h('span', { class: 'ae-drawing-badges' }, ...badges) : ''));
  }));
}
// Whole pixels for small drawings, shrunk to fit for big ones.
const thumbScale = (c, px) => { const m = Math.max(c.width, c.height); return m <= px ? Math.max(1, Math.floor(px / m)) : px / m; };
// One frame of a sprite as a crisp thumbnail whose longest side is about px pixels: the idle
// run's first frame (or the first drawn frame), never a blank frame 1 (ART-14).
function thumb(sprite, px = 48) {
  const c = frameCanvas(sprite, thumbFrameIndex(sprite)), k = thumbScale(c, px);
  c.style.width = `${c.width * k}px`; c.style.height = `${c.height * k}px`;
  return c;
}
// Where a drawing is used: short labels for the list.
function uses(n) {
  const out = [];
  for (const [gl, f] of Object.entries(data.foes)) if (f.sprite === n) out.push(f.boss ? `boss ${gl}` : `enemy ${gl}`);
  if (L.blocksUsingArt(data, n).length) out.push('block'); // any block whose art this drawing is (E4-10)
  if (Object.values(data.reskins).includes(n)) out.push('redraw');
  const rooms = Object.entries(data.scenery || {}).filter(([, sc]) => (sc.items || []).some(it => it.art === n)).map(([id]) => id);
  if (rooms.length) out.push(`in ${rooms.slice(0, 2).join(' ')}${rooms.length > 2 ? '…' : ''}`);
  return out;
}
function renderPalette() {
  if (!name) { $('#pal').replaceChildren(); const el0 = $('#colourNameSel'); if (el0) el0.textContent = '-'; return; }
  const pal = spr().palette;
  const sw = Object.entries(pal).map(([ch, col]) => h('div', { class: `sw${col ? '' : ' clear'}${ch === colour ? ' on' : ''}`, style: col ? `background:${col}` : '', title: col ? `${L.colourName(col)} (${ch}: ${col})` : 'transparent (erase)', 'aria-label': col ? `${L.colourName(col)}, key ${ch}` : 'transparent', onclick: () => { setColour(ch); if (col) $('#col').value = col; } }, ch === '.' ? '' : ch));
  $('#pal').replaceChildren(...sw);
  if (pal[colour]) $('#col').value = pal[colour];
  // The selected colour in words (V1-ARTANIM-6): names on hover alone left sighted beginners
  // reading bare palette letters, so the current colour is named beside the colour box too.
  const selEl = $('#colourNameSel');
  if (selEl) selEl.textContent = pal[colour] ? `${L.colourName(pal[colour])} · ${colour}` : 'transparent · .';
}
function renderFrames() {
  if (!name) { $('#frames').replaceChildren(); return; }
  const s = spr();
  const [a, b] = frameSel || [frame, frame];
  $('#frames').replaceChildren(...s.frames.map((_, i) => {
    const c = frameCanvas(s, i), k = thumbScale(c, 40);
    c.style.width = `${c.width * k}px`; c.style.height = `${c.height * k}px`;
    const tags = L.tagsOfFrame(s.tags, i), ms = s.durations && s.durations[i];
    return h('div', { class: 'fr' + (i === frame ? ' on' : '') + (frameSel && i >= a && i <= b ? ' picked' : ''), title: `Frame ${i + 1}${tags.length ? ` · ${tags.join(', ')}` : ''}${ms ? ` · ${ms} ms` : ''}\nShift+click: pick a run of frames to name it`,
      onclick: e => {
        dropSel();
        if (e.shiftKey) { const from = frameSel ? frameSel[0] : frame; frameSel = [Math.min(from, i), Math.max(from, i)]; }
        else frameSel = null;
        frame = i; renderFrames(); renderAnim(); draw();
      } },
      c, h('div', {}, String(i + 1), ms ? h('span', { class: 'fr-ms' }, `${ms}`) : ''),
      h('div', { class: 'fr-tags' }, ...tags.map(t => h('span', { class: `fr-tag t-${t}`, title: t })))); 
  }));
  $('#fps').value = fpsOf(s);
  $('#faces').checked = !!s.facesLeft;
}
function renderSize() { if (!name) return; $('#w').value = W(); $('#h').value = H(); }
function renderUse() {
  const box = $('#foe'), out = [];
  if (!name) { box.replaceChildren(h('div', { class: 'hint' }, 'Pick or make a drawing first.')); return; }
  const sec = (icon, title, tip, ...kids) => out.push(h('div', { class: 'item use' }, h('b', { 'data-icon': icon }, title, tip ? infoTip(tip) : ''), ...kids));
  // Enemy or boss
  const mine = Object.entries(data.foes).filter(([, f]) => f.sprite === name);
  const free = [...FOE_GLYPH_POOL].filter(gl => !data.foes[gl]);
  sec('skull', 'Enemy or boss', 'Placed in rooms with its paint key (Room editor › Your enemies). It moves and attacks like one of the game\'s enemies; you pick its name, health and size. Kind: Enemy (no bar), Mini-boss (bar), Boss (bar + fight plan).',
    ...mine.map(([gl, f]) => h('div', { class: 'row' }, h('span', {}, `${gl} · ${f.name}`), h('span', { class: 'hint' }, `${f.base}, ${f.hp} hp${f.size > 1 ? `, ${f.size}x big` : ''}${foeTier(f) === 'boss' ? ', boss' : foeTier(f) === 'mini' ? ', mini-boss' : ''}`), h('span', { class: 'grow' }),
      h('button', { onclick: () => editFoe(gl) }, 'Edit'),
      h('button', { onclick: () => { const r = duplicateFoe(data.foes, gl); if (!r) return toast('All enemy paint keys are in use.'); data.foes[r.glyph] = r.foe; setDirty(true); flushDraft(); renderUse(); renderList(); toast(`Copied with paint key ${r.glyph}.`); } }, 'Duplicate'),
      h('button', { class: 'danger', onclick: () => removeFoe(gl, f) }, 'Remove'))),
    mine.length ? '' : free.length ? h('button', { class: 'primary', onclick: () => editFoe(free[0], true) }, 'Make it an enemy or boss') : h('div', { class: 'hint' }, `All ${FOE_GLYPH_POOL.length} enemy paint keys are in use.`));
  // Block
  const blk = data.blocks[name];
  const baseSel = h('select', { onchange: e => { data.blocks[name].base = e.target.value; setDirty(true); } }, Object.entries(BLOCK_BASES).map(([b, label]) => h('option', { value: b, selected: blk && blk.base === b }, label)));
  sec('tiles', 'Block', 'A block is painted in rooms with the Room editor (Your blocks). It looks like your drawing and behaves like the tile you pick here.',
    blk ? h('div', { class: 'row' }, h('label', {}, 'Acts like'), baseSel) : h('button', { onclick: () => { data.blocks[name] = { art: name, base: '#' }; setDirty(true); renderUse(); renderList(); } }, 'Make it a block'),
    blk ? h('div', { class: 'row' }, h('span', { class: 'grow' }), h('button', { class: 'danger', onclick: async () => { if (blockUsed(name) && !await confirmDialog('Not a block?', 'Rooms use this block: they go back to plain tiles. Remove?', 'Remove')) return; delete data.blocks[name]; setDirty(true); renderUse(); renderList(); } }, 'Not a block')) : '',
    blk ? h('div', { class: 'hint' }, 'In the game this block animates with your frames and times: each tile starts at a different point of the loop, so a wall of blocks does not pulse in lockstep.') : '',
    W() !== 16 || H() !== 16 ? h('div', { class: 'hint', style: 'color:var(--gold)' }, 'A block is 16 x 16: this drawing will be squeezed to fit.') : '');
  // Redraw a game sprite or enemy
  const targets = Object.entries(data.reskins).filter(([, v]) => v === name);
  const pick = h('select', {}, h('option', { value: '' }, 'Pick what to replace…'),
    h('optgroup', { label: 'Enemies (their whole look)' }, Object.entries(FOE_KINDS).map(([k, label]) => h('option', { value: k }, `${label} (${k})`))),
    ...Object.entries(GAME_GROUPS).map(([label, keys]) => h('optgroup', { label }, keys.filter(k => !FOE_KINDS[k]).map(k => h('option', { value: k }, `${k} (${sizeOf(k)})`)))));
  const info = h('div', { class: 'hint' });
  pick.onchange = () => {
    const k = pick.value, gs = GAME[k];
    if (!k) { info.textContent = ''; return; }
    const ow = gs && gs.frames[0][0].length, oh = gs && gs.frames[0].length;
    info.replaceChildren(gs ? (ow === W() && oh === H() ? `Same size (${ow} x ${oh}).` : `The game's is ${ow} x ${oh}, yours ${W()} x ${H()}. Weapons, bullets and icons should keep their size.`) : 'The enemy keeps its body (hit box); your drawing stands on its feet.',
      gs && (ow !== W() || oh !== H()) ? h('button', { onclick: () => { $('#w').value = ow; $('#h').value = oh; $('#anchor').value = 'center'; resizeSprite(); pick.onchange(); } }, 'Match its size') : '');
  };
  sec('swap', 'Replace game art', 'Your drawing shows in the game in place of the original: the hero, a weapon, a shot, an enemy, anything. Redraw every player_ pose for a whole new hero.',
    ...targets.map(([k]) => h('div', { class: 'row' }, h('span', {}, `replaces ${FOE_KINDS[k] || k}`), h('span', { class: 'grow' }), h('button', { class: 'danger', title: 'Stop replacing it: the game shows the original again', onclick: () => { delete data.reskins[k]; setDirty(true); renderUse(); renderList(); } }, 'Undo'))),
    h('div', { class: 'row' }, pick, h('button', { onclick: async () => {
      const k = pick.value; if (!k) return toast('Pick what to replace first.');
      if (data.reskins[k] && data.reskins[k] !== name && !await confirmDialog('Replace it?', `${k} is already replaced by "${data.reskins[k]}". Use "${name}" instead?`, 'Use mine')) return;
      data.reskins[k] = name; setDirty(true); renderUse(); renderList();
      toast(`Saved, the game shows "${name}" in place of ${k} (in the Works).`, 4000);
    } }, 'Replace')), info,
    h('div', { class: 'hint' }, `${L.timingNote(spr())} For an enemy redraw, the run is picked from what the foe is doing (idle, move, wind-up, attack, hurt, death…).`));
  const artRooms = Object.entries(data.scenery || {}).filter(([, sc]) => (sc.items || []).some(it => it && it.art === name)).map(([id]) => id).sort();
  sec('building', 'Room art', 'Buildings, moons, machines, signs, anything: place it on a room\'s sky, back or front layer with the Room editor › Art layers. No setting needed here.',
    h('a', { href: '../rooms/#mode=art', 'data-icon': 'layers' }, 'Room editor › Art layers'),
    h('div', { class: 'hint' }, artRooms.length ? `Used in your rooms: ${artRooms.join(', ')}.` : 'Not placed in any of your rooms yet.'));
  box.replaceChildren(...out);
}
const blockUsed = n => Object.values(data.scenery || {}).some(sc => Object.values(sc.tiles || {}).includes(n));
let GAME_GROUPS = {};
const sizeOf = k => { const s = GAME[k]; return s ? `${s.frames[0][0].length}x${s.frames[0].length}` : '?'; };
// Removing a foe from here obeys the same guard as every foe editor (ENT-3): a placed glyph
// must be erased from its rooms in the same step, never deleted alone.
async function removeFoe(gl, f) {
  const where = foePlacement(data, gl, MAPS);
  if (!where.length) {
    if (!await confirmDialog('Remove enemy?', `Remove enemy ${gl} (${f.name})?`, 'Remove')) return;
    delete data.foes[gl]; setDirty(true); renderUse(); renderList(); return;
  }
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, `Remove “${f.name || 'Enemy'}”?`),
    h('p', {}, `Enemy ${gl} is placed in: ${where.join(', ')}. Removing it alone would break those rooms (every save would fail).`),
    h('div', { class: 'row' },
      h('button', { class: 'danger', onclick: async () => {
        dlg.close();
        // V1-entities-1: erased rooms ride in the SAME save as the deletion (artSaver owns no
        // rooms section), over the newest saved data — both land or neither does.
        const fresh = await loadData().catch(() => null);
        deleteFoeWithErase(data, gl, MAPS);
        const sentSnapshot = draftStore ? draftStore.beginSave(data) : null;
        const sentFoes = JSON.parse(JSON.stringify(data.foes));
        const mark = edits;
        const res = fresh && saver ? await saveFoeEraseFromRooms(saver, fresh, gl, MAPS, sentFoes) : null;
        const r = res && res.r;
        if (r && r.ok) {
          adoptSavedFoeSections(data, r, res.sent);
          if (draftStore) draftStore.markSavedTo({ ...saver.base, scenery: data.scenery }, sentSnapshot);
          if (edits === mark) { if (draftStore) draftStore.clear(); setDirty(false); }
          else setDirty(true);
          renderUse(); renderList();
          const deletedText = edits === mark ? `Removed, and erased from ${where.join(', ')}. Saved.` : `Removed, and erased from ${where.join(', ')}. Saved — but changes made while saving are not in yet; they save next.`;
          // V8-persistence-1: fresh server warnings (and any erased-placement conflict) ride in this toast.
          toastSaveText(r, [deletedText, r.conflictText].filter(Boolean).join('\n'), r.conflictText ? 9000 : 7000);
        }
        else {
          if (fresh) { data.foes = fresh.foes; data.rooms = fresh.rooms; data.overrides = fresh.overrides; }
          renderUse(); renderList();
          toast(`Erase-and-remove did not save (${(r && r.errors && r.errors[0]) || 'no server'}): nothing was changed.`, 6000);
        }
      } }, `Erase from ${where.join(', ')} and remove`),
      h('button', { onclick: () => dlg.close() }, 'Keep it')));
  dlg.showModal();
}
function editFoe(gl, fresh) {
  const f = fresh ? { name: name[0].toUpperCase() + name.slice(1).replace(/_/g, ' '), base: 'crawler', hp: spr().kind === 'boss' ? 60 : 3, sprite: name, size: 1, tier: spr().kind === 'boss' ? 'boss' : 'enemy' } : { size: 1, ...data.foes[gl] };
  const dlg = $('#dlg');
  const nm = h('input', { value: f.name, style: 'width:220px' });
  const base = h('select', {}, Object.keys(BEHAVIOURS).map(b => h('option', { value: b, selected: b === f.base }, b)));
  const desc = h('div', { class: 'hint', style: 'max-width:420px;min-height:34px' }, BEHAVIOURS[f.base]);
  base.onchange = () => { desc.textContent = BEHAVIOURS[base.value]; air.checked = AIR.has(base.value); };
  const hp = h('input', { type: 'number', min: 1, max: 999, value: f.hp });
  const air = h('input', { type: 'checkbox' }); air.checked = f.air ?? AIR.has(f.base);
  const tierSel = h('select', {}, [['enemy', 'Enemy (no health bar)'], ['mini', 'Mini-boss (health bar, optional reward)'], ['boss', 'Boss (health bar + fight plan)']].map(([v, l]) => h('option', { value: v, selected: v === foeTier(f) }, l)));
  const boss = tierSel; // the tier select carries the old boss checkbox's place
  const size = h('select', {}, [1, 2, 3, 4].map(n => h('option', { value: n, selected: n === (f.size || 1) }, n === 1 ? '1x (as drawn)' : `${n}x bigger`)));
  const look = h('select', {}, Object.keys(data.sprites).sort().map(n => h('option', { value: n, selected: n === f.sprite }, n)));
  const slot = h('select', {}, [...FOE_GLYPH_POOL].filter(x => x === gl || !data.foes[x]).map(x => h('option', { value: x, selected: x === gl }, x)));
  dlg.replaceChildren(h('h3', {}, fresh ? 'New enemy' : `Enemy ${gl}`),
    h('div', { class: 'row' }, h('label', {}, 'Name'), nm, infoTip('a boss shows it on its health bar')),
    h('div', { class: 'row' }, h('label', {}, 'Number'), slot, infoTip('the key used to place it in rooms')),
    h('div', { class: 'row' }, h('label', {}, 'Behaves'), base), desc,
    h('div', { class: 'row' }, h('label', {}, 'Health'), hp, infoTip('a sword hit does 1; the Salvager has 2, the Piston 5, the Choir 7; a boss 40-150')),
    h('div', { class: 'row' }, h('label', {}, 'Size'), size, infoTip('scales the drawing and its body; leave room around it')),
    h('div', { class: 'row' }, h('label', {}, 'Kind'), tierSel, infoTip('Enemy: no bar, up to 99 health. Mini-boss: health bar. Boss: health bar and a fight plan (Boss editor). Switching kind never loses a fight plan.')),
    h('div', { class: 'row' }, h('label', {}, 'Floats'), air, infoTip('drawn centred in its tile, not standing on the floor')),
    h('div', { class: 'row' }, h('label', {}, 'Looks'), look),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => {
      // Renumbering a placed enemy would leave its rooms naming a foe that no longer
      // exists there, and every save would fail (E5-5, as in the Enemies editor).
      if (!fresh && slot.value !== gl) {
        const where = L.roomsUsingGlyph(L.allMaps(data, MAPS), gl);
        if (where.length) return toast(`Enemy ${gl} is placed in ${where.join(', ')}: erase it there first, then change its number.`, 5000);
      }
      const keep = fresh ? {} : data.foes[gl] || {};
      if (!fresh && slot.value !== gl) delete data.foes[gl];
      const top = foeHpCap({ tier: tierSel.value });
      // Over the old foe, so its fight plan and speed/damage survive the edit; a fight plan on a
      // non-boss is kept dormant (ENT-2), never silently destroyed by this dialog.
      data.foes[slot.value] = L.buildArtFoe(keep, { name: nm.value.trim() || 'Enemy', base: base.value, hp: Math.max(1, Math.min(top, Math.round(+hp.value) || 3)), sprite: look.value, air: air.checked, size: +size.value, tier: tierSel.value, boss: tierSel.value !== 'enemy' });
      if (+hp.value > top) toast(`Health capped at ${top} (make it a Mini-boss or Boss for up to 999).`, 4000);
      const clash = foeNameClash(data.foes, nm.value, slot.value);
      if (clash) toast(`Another of your enemies is already called “${nm.value.trim()}” (glyph ${clash}) — both will show that name in brushes. Rename one of them.`, 6000);
      setDirty(true); dlg.close(); renderUse(); renderList();
      toast(`Enemy ${slot.value} ready: Save, then place it in the Room editor.`);
    } }, 'OK'), h('button', { onclick: () => dlg.close() }, 'Cancel')));
  dlg.showModal();
}

// --- animation preview: the drawing in the game, beside the hero ----------------------------------
// Played at the game's own pixel scale next to the hero (or your redrawn hero), on a choice of
// backgrounds, with the enemy's body (hit box) and one animation state at a time.
const an = $('#anim'), ag = an.getContext('2d');
let animStart = performance.now(), animState = 'all', animBg = 'night', animHero = true, animBody = true;
const BGS = { night: ['#14121b', '#2c2840', '#6d6488'], sky: ['#3d5a8a', '#2b2d52', '#8a8cb8'], works: ['#1d1a16', '#3a2f22', '#d99528'], light: ['#d8d2c0', '#a39f7d', '#fffbd5'] };
const heroSprite = () => { const r = data.reskins.player_idle; return (r && hasSprite(r) && data.sprites[r]) || GAME.player_idle || null; };
// Every foe use of a drawing (ART-6 complete): editor-made foes and game foe kinds it redraws
// (reskins), from art-logic drawingFoeUses. The same drawing can be a crawler in one slot and a
// sentry boss in another, with different bodies and different behaviour→run words. The preview
// shows the chosen use (Preview as, below the preview); it defaults to the first, as it always has.
let animFoeKey = null;
const foeUsesOf = n => L.drawingFoeUses(data, n);
const foeUseOf = n => { const uses = foeUsesOf(n); return uses.find(u => u.key === animFoeKey) || uses[0] || null; };
// The frame the preview shows t seconds in: previewFrame from js/works/custom/art-anim.js, the
// game's own hold/blink semantics (ART-2) -- one-shot runs hold their last frame here exactly as
// they do in the game, and ↻ Replay run restarts the clock to watch one again.
const allOf = s => s.frames.map((_, i) => i);
function animFrame(s, t) { return previewFrame(s, animState, t); }
function animLoop(t) {
  requestAnimationFrame(animLoop);
  const [bg, floor, edge] = BGS[animBg] || BGS.night;
  ag.fillStyle = bg; ag.fillRect(0, 0, an.width, an.height);
  ag.fillStyle = floor; ag.fillRect(0, an.height - 16, an.width, 16);
  ag.fillStyle = edge; ag.fillRect(0, an.height - 16, an.width, 2);
  if (!name) return;
  const s = spr(), secs = (t - animStart) / 1000, { i, hide } = animFrame(s, secs);
  const foe = foeUseOf(name), size = foe ? foe.size || 1 : 1, air = foe ? foe.air : false;
  const img = frameCanvas(s, i), hero = animHero ? heroSprite() : null;
  const heroImg = hero && hero.frames && hero.frames[0] ? frameCanvas(hero, frameIn(hero, allOf(hero), secs)) : null;
  // One scale for both, whole pixels: the sizes compare as in the game.
  const dw = img.width * size, dh = img.height * size;
  const needW = dw + (heroImg ? heroImg.width + 10 : 0), needH = Math.max(dh, heroImg ? heroImg.height : 0);
  const fitK = Math.min((an.width - 16) / needW, (an.height - 30) / needH), k = fitK >= 1 ? Math.min(6, Math.floor(fitK)) : fitK;
  ag.imageSmoothingEnabled = false;
  const groundY = an.height - 16, total = needW * k, x0 = Math.round((an.width - total) / 2);
  if (heroImg) ag.drawImage(heroImg, x0, Math.round(groundY - heroImg.height * k), Math.round(heroImg.width * k), Math.round(heroImg.height * k));
  const fx = x0 + (heroImg ? (heroImg.width + 10) * k : 0), fy = air ? Math.round(groundY - 24 * k - dh * k / 2) : Math.round(groundY - dh * k);
  if (!hide) ag.drawImage(img, Math.round(fx), fy, Math.round(dw * k), Math.round(dh * k));
  // The enemy's body: what hits and gets hit, under the drawing's feet (or round its middle in the air).
  const body = animBody && foe ? L.bodyBox(foe.base, size) : null;
  if (body) {
    const bx = fx + (dw * k - body.w * k) / 2, by = air ? fy + (dh * k - body.h * k) / 2 : groundY - body.h * k;
    ag.strokeStyle = '#88fffa'; ag.setLineDash([3, 2]); ag.lineWidth = 1;
    ag.strokeRect(Math.round(bx) + .5, Math.round(by) + .5, Math.round(body.w * k) - 1, Math.round(body.h * k) - 1); ag.setLineDash([]);
  }
  ag.fillStyle = animBg === 'light' ? '#2b2d52' : '#8a8296'; ag.font = '10px ui-monospace, monospace';
  ag.fillText(`${k >= 1 ? k : k.toFixed(2)}x · frame ${i + 1}${body ? ` · body ${body.w}x${body.h}` : ''}`, 5, 13);
}
requestAnimationFrame(animLoop);

// The animation panel: name runs of frames (idle, move, wind-up, attack, hurt) and give the frame
// shown its own time. The game plays the run that fits what the enemy is doing (js/works/custom/art-anim.js).
function renderAnim() {
  const box = $('#tagBox');
  if (!name || !box) return;
  const s = spr(), n = s.frames.length, [a, b] = frameSel || [frame, frame];
  const pickedText = a === b ? `frame ${a + 1}` : `frames ${a + 1}–${b + 1}`;
  box.replaceChildren(
    h('div', { class: 'hint tag-hint' }, `Picked: ${pickedText}. Shift+click frames to pick a run, then click a name.`),
    ...ANIM_STATES.map(st => {
      const run = s.tags && s.tags[st];
      return h('div', { class: `tag-row${animState === st ? ' on' : ''}` },
        h('button', { class: `tag-name t-${st}`, title: `${ANIM_LABEL[st]}\nClick: these frames are "${st}" (${pickedText})`, onclick: () => setTag(st, [a, b]) }, st),
        h('span', { class: 'tag-run', title: 'Watch this run in the preview', onclick: () => { if (run) { animState = st; $('#animState').value = st; renderAnim(); } } }, run ? (run[0] === run[1] ? `${run[0] + 1}` : `${run[0] + 1}–${run[1] + 1}`) : '—'),
        run ? h('button', { class: 'ic tag-x', 'data-icon': 'x', title: `Forget the "${st}" run`, onclick: () => setTag(st, null) }, 'Forget') : '');
    }));
  const notes = [];
  if (n === 1) notes.push('One frame: add frames to animate it.');
  else if (animState !== 'all' && !(s.tags && s.tags[animState])) notes.push(`No "${animState}" run yet: the game shows ${animState === 'hurt' ? 'a blink' : animState === 'death' ? 'nothing (it vanishes when it dies)' : 'a near one'}.`);
  // Overlapping runs stay legal, but say so (ART-10): frame N is in idle + move.
  const overlaps = L.overlappingTags(s.tags);
  if (overlaps.length) notes.push(overlaps.slice(0, 3).map(o => `Frame ${o.frame + 1} is also in ${o.states.join(' + ')}`).join('; ') + (overlaps.length > 3 ? `; and ${overlaps.length - 3} more frame${overlaps.length > 4 ? 's' : ''}` : '') + '.');
  // What this drawing's foe calls its warning and its attack (ART-6, "watch it fight" words),
  // for the chosen use -- an editor foe or a redrawn game foe kind alike.
  const uses = foeUsesOf(name), use = foeUseOf(name);
  if (use) {
    const words = foeAnimWords(use.kind || `wk_custom${use.glyph}`, use.base);
    const label = use.kind ? (FOE_KINDS[use.kind] || use.kind) : (use.name || 'your enemy');
    if (words) notes.push(`As ${label} (${use.base}): ${words}.`);
    notes.push(L.timingNote(s));
  }
  // Preview as (ART-6 complete): selector whenever this drawing is more than one foe (editor
  // foes and redrawn game kinds alike); size, body, air and words follow the choice.
  const foeWrap = $('#animFoeWrap');
  if (foeWrap) {
    if (uses.length > 1) {
      const selEl = h('select', { id: 'animFoe', 'aria-label': 'Preview as', title: 'Preview this drawing as this foe: its size, body, air and behaviour words change', onchange: e => { animFoeKey = e.target.value; animStart = performance.now(); renderAnim(); } },
        uses.map(u => h('option', { value: u.key, selected: u.key === (animFoeKey || uses[0].key) },
          u.kind ? `Preview as: ${FOE_KINDS[u.kind] || u.kind} redraw · ${u.base}`
            : `Preview as: enemy ${u.glyph} · ${u.name || 'enemy'} · ${u.base}${foeTier(u.foe) === 'mini' ? ' · mini-boss' : foeTier(u.foe) === 'boss' ? ' · boss' : ''}`)));
      foeWrap.replaceChildren(selEl);
    } else foeWrap.replaceChildren();
  }
  // The picked run's frame times over the whole run (V1-ARTANIM-4): one common value, or
  // "mixed" said out loud including interior frames (ART-9).
  const pickedVals = L.runDurationValues(s, a, b);
  const mixed = frameSel && L.isMixedRun(s, a, b);
  const ms = s.durations && s.durations[frame];
  $('#dur').value = mixed ? '' : (ms || '');
  $('#dur').placeholder = mixed ? 'mixed times' : `${Math.round(1000 / fpsOf(s))}`;
  if (mixed) notes.push(`Picked frames have mixed times (${pickedVals.join(', ')} ms): type a time to set them all.`);
  $('#animState').value = animState;
  $('#animNote').textContent = notes.join(' ');
}
function setTag(st, range) {
  const s = spr();
  snapshot();
  s.tags = { ...(s.tags || {}) };
  if (range) s.tags[st] = range; else delete s.tags[st];
  if (!Object.keys(s.tags).length) delete s.tags;
  if (range) { animState = st; etrack('anim_tag', { state: st, frames: range[1] - range[0] + 1 }); }
  changed(); // an undo step and unsaved only when the run or time really changed (ART-3)
}
function setDuration(v) {
  const s = spr(), ms = Math.round(+v);
  const cleared = v === '' || !Number.isFinite(ms) || ms <= 0;
  const clamped = !cleared && (ms < MIN_MS || ms > MAX_MS) ? Math.max(MIN_MS, Math.min(MAX_MS, ms)) : null;
  snapshot();
  const d = (s.durations || []).slice();
  while (d.length < s.frames.length) d.push(null);
  d[frame] = cleared ? null : Math.max(MIN_MS, Math.min(MAX_MS, ms));
  // Same time for the whole picked run.
  if (frameSel) for (let i = frameSel[0]; i <= frameSel[1]; i++) d[i] = d[frame];
  while (d.length && d[d.length - 1] == null) d.pop();
  if (d.length) s.durations = d; else delete s.durations;
  changed(); // an undo step and unsaved only when the run or time really changed (ART-3)
  if (clamped) toast(`Frame time clamped to ${clamped} ms (${MIN_MS} to ${MAX_MS}).`, 3500);
  else if (cleared && v !== '') toast('That was not a number of milliseconds: the frame uses fps again.', 3500);
  else if (cleared) toast('Frame time cleared: the frame uses fps again.', 2500);
}

// --- sprites: new, copy, rename, delete, resize ------------------------------------------------
function select(n) {
  if (sel) dropSel();
  name = n; frame = 0; frameSel = null; sel = null; animFoeKey = null;
  if (n) rememberRecent({ type: 'drawing', id: n });
  const keys = n ? Object.keys(spr().palette).filter(c => c !== '.') : [];
  colour = keys[0] || '.';
  location.hash = n ? `sprite=${n}` : '';
  renderList(); renderPalette(); renderFrames(); renderSize(); renderUse(); renderAnim(); fit(); draw();
}
// Why a name cannot be a new drawing's, or '' when it can.
const nameProblem = n => !NAME_RE.test(n) ? 'Use lower case letters, digits and _, starting with a letter.' : hasSprite(n) ? `"${n}" already exists.` : '';
async function askName(def) {
  const typed = await askTextDialog({
    title: 'Name',
    label: 'Name (lower case letters, digits, _):',
    value: def,
    validate: v => { const n = v.trim().toLowerCase(); return n ? nameProblem(n) : 'Type a name, or Cancel.'; },
  });
  return typed === null ? null : typed.trim().toLowerCase();
}
function uniqueName(base) {
  // Own-property based (art-logic): "constructor" is a free name until a drawing actually
  // has it, and suffixes stay inside the 32-char limit (NAME_RE).
  return L.uniqueSpriteName(data.sprites, base);
}
function addSprite(n, s) { data.sprites[n] = s; setDirty(true); select(n); flushDraft(); }
function resizeSprite() {
  const w = Math.max(1, Math.min(MAXPX, +$('#w').value | 0)), hh = Math.max(1, Math.min(MAXPX, +$('#h').value | 0));
  if (w === W() && hh === H()) return;
  snapshot();
  const anchor = $('#anchor').value, ow = W(), oh = H();
  const dx = anchor === 'topleft' ? 0 : Math.floor((w - ow) / 2), dy = anchor === 'topleft' ? 0 : anchor === 'bottom' ? hh - oh : Math.floor((hh - oh) / 2);
  spr().frames = spr().frames.map(f => Array.from({ length: hh }, (_, y) => Array.from({ length: w }, (_, x) => (f[y - dy] && f[y - dy][x - dx]) || '.').join('')));
  changed(); renderSize(); fit(); draw();
}
// Frame operations. Animation runs (tags) and frame times follow the frames they belong to.
// The work is art-logic.js applyFrameOp; here: the checks before, the undo step, what to say.
async function frameOp(op) {
  dropSel();
  const n = spr().frames.length;
  if (op === 'del' && n < 2) return toast('A drawing needs at least one frame.');
  // At the end of the strip there is nothing to move: no undo step, redo kept (ART-3).
  if ((op === 'left' && frame === 0) || (op === 'right' && frame === n - 1)) return toast(op === 'left' ? 'This is the first frame already.' : 'This is the last frame already.');
  // "Clear" with every frame ticked clears the whole animation: ask first (ART-16).
  if (op === 'clear' && allFrames && n > 1 && !await confirmDialog('Clear every frame?', `"All frames" is ticked: clear all ${n} frames? (Ctrl+Z undoes it.)`, 'Clear all')) return;
  const r = L.applyFrameOp(spr(), frame, op, targetFrames());
  if (r.noop) return;
  snapshot();
  data.sprites[name] = r.sprite; frame = r.frame;
  frameSel = null;
  changed(); renderAnim();
  // A run changed meaning: say so instead of doing it silently.
  if (r.crossed) toast('That swap moved a frame out of its animation run: the run now covers only the frames that stayed together. Tag the moved frame again if it should be in a run.', 6000);
  if (r.split.length) toast(`The new blank frame is not part of the ${r.split.join(', ')} run${r.split.length > 1 ? 's' : ''}: a run is one block of frames, so it now keeps its longer half. Draw the frame, then Shift+click the frames to name the run again.`, 7000);
}
function addColour() {
  const pal = spr().palette, ch = [...CHARS].find(c => !(c in pal));
  if (!ch) return toast('The palette is full (62 colours).');
  snapshot(); pal[ch] = $('#col').value; colour = ch; changed();
}
// Add colours the palette does not have yet (same hex = already there). Returns how many came in.
function addColours(hexes, why) {
  const pal = spr().palette, have = new Set(Object.values(pal).filter(Boolean).map(c => c.toLowerCase()));
  const want = hexes.map(c => c.toLowerCase()).filter((c, i, a) => !have.has(c) && a.indexOf(c) === i);
  const free = [...CHARS].filter(c => !(c in pal));
  if (!want.length) { toast('Those colours are all in the palette already.'); return 0; }
  if (!free.length) { toast('The palette is full (62 colours): Tidy it first.'); return 0; }
  snapshot();
  want.slice(0, free.length).forEach((c, i) => { pal[free[i]] = c; });
  if (want.length > free.length) toast(`Only ${free.length} fitted: the palette is full.`);
  etrack('palette_add', { why, n: Math.min(want.length, free.length) });
  changed();
  return want.length;
}
// A ramp: five shades of the colour in the box, dark to light, the way pixel artists shade (darks lean
// blue-violet, lights warm). The Shade tool (D) then steps along it.
function addRamp() {
  const base = $('#col').value;
  addColours(L.ramp(base, 5), 'ramp');
}
function changeColour(e) {
  const pal = spr().palette, old = pal[colour];
  if (!old) return;
  // The hero's poses share their colours: the same colour changes in every redrawn pose that
  // uses it, and undo puts all of them back in one step (ART-1).
  const inKit = heroPoseDrawings().includes(name);
  const usesOld = n => Object.values(data.sprites[n].palette).some(v => v && v.toLowerCase() === old.toLowerCase());
  const others = inKit ? heroPoseDrawings().filter(n => n !== name && usesOld(n)) : [];
  snapshot(others); pal[colour] = e.target.value;
  let n = 0;
  for (const o of others) {
    const p = data.sprites[o].palette;
    for (const k of Object.keys(p)) if (p[k] && p[k].toLowerCase() === old.toLowerCase()) { p[k] = e.target.value; n++; }
  }
  if (n) toast(`Also changed in the hero's other poses (${n}).`);
  changed();
}

// --- the hero kit: every pose of the player on one page -------------------------------------------
// The game draws the hero from the player_* sprites (js/sprites/hero.js). Each pose can be redrawn
// (a reskin): the kit shows them side by side, which are done, and starts the missing ones from the
// game's own picture.
const HERO_POSES = { player_idle: 'Standing', player_run: 'Running', player_jump: 'Jumping', player_fall: 'Falling', player_wall: 'On a wall', player_dash: 'Dashing' };
const heroPoses = () => [...new Set([...Object.keys(HERO_POSES), ...Object.keys(GAME).filter(k => k.startsWith('player_')).sort()])];
const heroPoseDrawings = () => heroPoses().map(k => data.reskins[k]).filter(n => hasSprite(n));
function openHeroKit() {
  const dlg = $('#dlg');
  if (location.hash.replace(/^#/, '') !== 'herokit') location.hash = 'herokit'; // the Studio follows (editor/shared/embed.js)
  const poses = heroPoses();
  const done = poses.filter(k => hasSprite(data.reskins[k]));
  const card = k => {
    const mine = hasSprite(data.reskins[k]) ? data.reskins[k] : null, game = GAME[k];
    const pic = sp => sp && sp.frames && sp.frames[0] ? thumb(sp, 64) : h('span', { class: 'hk-none' }, '?');
    return h('div', { class: `hk-card${mine ? ' done' : ''}` },
      h('div', { class: 'hk-title' }, h('b', {}, HERO_POSES[k] || k.replace(/^player_/, '').replace(/_/g, ' ')), h('span', { class: 'hint' }, k)),
      h('div', { class: 'hk-pics' },
        h('figure', {}, pic(game), h('figcaption', {}, 'the game\'s')),
        h('span', { class: 'hk-arrow', 'data-icon': 'right' }),
        h('figure', { class: mine ? '' : 'empty' }, mine ? pic(data.sprites[mine]) : h('span', { class: 'hk-none' }, 'not yet'), h('figcaption', {}, mine ? mine : 'yours'))),
      h('div', { class: 'hint' }, mine ? L.timingNote(data.sprites[mine]) : 'Draw it copies the pose with no timing of its own, so it plays at the game\'s speeds.'),
      h('div', { class: 'row' },
        mine ? h('button', { class: 'primary', 'data-icon': 'pencil', onclick: () => { closeKit(); select(mine); } }, 'Open')
          : h('button', { class: 'primary', 'data-icon': 'plus', title: 'Copy the game\'s picture into a new drawing that replaces it, and open it', disabled: !game, onclick: () => drawPose(k) }, 'Draw it'),
        mine ? h('button', { class: 'ic', 'data-icon': 'undo', title: 'Back to the game\'s own picture (your drawing is kept)', onclick: () => { delete data.reskins[k]; setDirty(true); renderUse(); renderList(); openHeroKit(); } }, 'Use the game\'s') : ''));
  };
  const closeKit = () => { dlg.close(); };
  dlg.onclose = () => { dlg.onclose = null; if (/herokit/.test(location.hash)) location.hash = name ? `sprite=${name}` : ''; };
  dlg.replaceChildren(h('div', { class: 'hk' },
    h('h3', { 'data-icon': 'hero' }, 'The hero'),
    h('p', { class: 'hint' }, `${done.length} of ${poses.length} poses redrawn. The poses you have not redrawn keep the game's look, so redraw them all for a whole new hero. A colour changed in one pose changes in all of them.`),
    h('div', { class: 'hk-meter' }, h('span', { style: `width:${Math.round(100 * done.length / poses.length)}%` })),
    h('div', { class: 'hk-grid' }, ...poses.map(card)),
    h('div', { class: 'row', style: 'margin-top:12px' }, h('span', { class: 'grow' }),
      done.length > 1 ? h('button', { 'data-icon': 'palette', title: 'Give every redrawn pose the same palette: every colour any of them uses, with the same keys', onclick: sharePalette }, 'One palette for all') : '',
      h('button', { onclick: closeKit }, 'Close'))));
  if (!dlg.open) dlg.showModal();
  startIcons();
}
function drawPose(k) {
  const g = GAME[k];
  if (!g) return;
  const n = uniqueName(k.replace(/^player_/, 'hero_'));
  // Every field the game reads (ART-13), then the hero kind label.
  const picked = {};
  for (const f of L.SPRITE_FIELDS) if (g[f] !== undefined) picked[f] = g[f];
  // No fps is stamped on (V1-ARTANIM-2): the game poses name none, so the copy plays at the
  // game's speeds -- idle 2.5 fps, run growing with speed -- until the artist sets a timing
  // in the fps box / frame ms, which the hero kit card and timingNote then name out loud.
  const copy = JSON.parse(JSON.stringify({ ...picked, kind: 'hero' }));
  // The first pose redrawn gives its colours to the next ones, so the hero stays one hero.
  const first = heroPoseDrawings()[0];
  // When the two together have more than 62 colours, the copy keeps its own palette rather than
  // silently losing colours (ART-6).
  let kept = false;
  if (first) {
    let pal = { ...data.sprites[first].palette };
    for (const f of copy.frames) { const r = L.adoptPiece(f, copy.palette, pal); pal = r.palette; if (r.lost.length) kept = true; }
    if (!kept) {
      copy.frames = copy.frames.map(f => L.adoptPiece(f, copy.palette, pal).piece);
      copy.palette = pal;
    }
  }
  data.sprites[n] = copy; data.reskins[k] = n;
  etrack('hero_pose', { pose: k });
  $('#dlg').close();
  setDirty(true); select(n);
  toast(`"${n}" now replaces ${k} in the game. Draw over it!${kept ? ` It keeps its own colours: with "${first}" it would need more than 62.` : ''}`, kept ? 7000 : 4000);
}
// Every redrawn pose gets the same palette (the union, one key per colour).
// One undo step puts every pose back (ART-1). More than 62 colours together: some would become
// their nearest colour, so ask first; Cancel (the default) changes nothing (ART-6).
async function sharePalette() {
  const names = heroPoseDrawings();
  if (!names.length) return;
  const r = L.sharedPalette(Object.fromEntries(names.map(n => [n, data.sprites[n]])));
  if (r.lost.length && !await confirmDialog('Share one palette?', `The poses use more than 62 colours together, so ${r.lost.length} colour${r.lost.length > 1 ? 's' : ''} (${r.lost.slice(0, 6).join(', ')}${r.lost.length > 6 ? ', …' : ''}) would become the nearest colour there is, and those pixels would change.\n\nShare anyway, or Cancel and change nothing (Tidy the palettes first).`, 'Share anyway')) {
    toast('Nothing changed: the poses have too many colours together. Tidy their palettes first.', 5000);
    return;
  }
  const main = names.includes(name) ? name : names[0];
  hist.begin(main, names);
  for (const n of names) data.sprites[n] = r.sprites[n];
  changed();
  toast(`${names.length} poses now share one palette of ${Object.keys(r.palette).length - 1} colours.${r.lost.length ? ` ${r.lost.length} colour${r.lost.length > 1 ? 's were' : ' was'} replaced by the nearest.` : ''}`, 5000);
}
function prune() {
  const pal = spr().palette;
  snapshot();
  for (const ch of Object.keys(pal)) if (ch !== '.' && !spr().frames.some(f => f.some(r => r.includes(ch)))) delete pal[ch];
  if (!(colour in pal)) colour = Object.keys(pal).find(c => c !== '.') || '.';
  changed();
}

// --- import / export -------------------------------------------------------------------------
function sheetCanvas(s, k = 1) {
  const w = s.frames[0][0].length, hh = s.frames[0].length;
  const c = h('canvas', { width: w * s.frames.length * k, height: hh * k });
  const cg = c.getContext('2d'); cg.imageSmoothingEnabled = false;
  s.frames.forEach((_, i) => cg.drawImage(frameCanvas(s, i), i * w * k, 0, w * k, hh * k));
  return c;
}
// The game sprite file keeps everything the game reads (speed, facing, kind, animation runs and
// frame times), and the Import reads it back (ART-11): art-logic.js spriteSnippet.
const snippet = (n, s) => L.spriteSnippet(n, s);
function exportDialog() {
  const dlg = $('#dlg'), close = () => dlg.close();
  const s = name && spr();
  dlg.replaceChildren(h('h3', {}, 'Export'),
    h('div', { class: 'list' },
      name ? h('button', { onclick: () => { downloadUrl(`${name}.png`, sheetCanvas(s, 1).toDataURL()); close(); } }, `${name}.png — frames side by side, 1 pixel = 1 pixel`) : '',
      name ? h('button', { onclick: () => { downloadUrl(`${name}@4x.png`, sheetCanvas(s, 4).toDataURL()); close(); } }, `${name}@4x.png — the same, 4x bigger (to share)`) : '',
      name ? h('button', { onclick: () => { download(`${name}.json`, JSON.stringify({ [name]: s }, null, 1)); close(); } }, `${name}.json — this drawing`) : '',
      name ? h('button', { onclick: () => { download(`${name}.sprites.js`, snippet(name, s), 'text/javascript'); close(); } }, `${name}.sprites.js — game sprite file (js/sprites*.js format)`) : '',
      h('button', { onclick: async () => { download('jump-editor-data.json', JSON.stringify({ ...(await loadData()), sprites: data.sprites, foes: data.foes, blocks: data.blocks, reskins: data.reskins }, null, 1)); close(); } }, 'jump-editor-data.json — everything (rooms, drawings, enemies, blocks)')),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: close }, 'Close')));
  dlg.showModal();
}
function importDialog() {
  const dlg = $('#dlg'), close = () => dlg.close();
  dlg.replaceChildren(h('h3', {}, 'Import'),
    h('div', { class: 'list' },
      h('button', { onclick: () => { close(); importPng(); } }, 'A PNG image (pixel art; frames side by side) → a new drawing'),
      h('button', { onclick: () => { close(); importJson(false); } }, 'A .json file (one character, or the editor data) → drawings, enemies and blocks'),
      h('button', { onclick: () => { close(); importJson(true); } }, 'A .sprites.js file (exported from here) → its drawing, with its speed and animation')),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: close }, 'Close')));
  dlg.showModal();
}
async function importJson(spriteFile = false) {
  const text = await pickFile(spriteFile ? '.js,text/javascript' : '.json,application/json');
  if (!text) return;
  // A game sprite file exported from here (ART-11): read as data, never run, then imported like
  // a .json of drawings (the same checks on every drawing). The menu item says which kind it is:
  // never sniff the accept string ('.json,...'.startsWith('.js') is true, R-ART-1).
  const fromJs = spriteFile ? L.parseSpriteSnippet(text) : null;
  if (spriteFile && !fromJs) return toast('That is not a sprite file exported from the Art editor (Object.assign(window.SPRITES, {...})).', 6000);
  // Editor data (a plain export or a shared-map wrapper) goes through the shared parser, so a
  // broken or unrelated file is refused with a plain message and imports nothing. A single
  // drawing file (one palette + frames) still imports as before.
  let d;
  const parsed = parseShareFile(text, { importing: true, knownSprites: Object.keys(data.sprites || {}), knownBlocks: Object.keys(data.blocks || {}), knownFoes: Object.keys(data.foes || {}), knownWorldStarts: Object.values(data.rooms || {}).filter(r => r && r.start === true && typeof r.world === 'string' && r.world !== 'main').map(r => r.world) });
  if (fromJs) d = { sprites: fromJs };
  else if (parsed.ok) d = parsed.data;
  else {
    let raw = null;
    try { raw = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { /* handled below */ }
    const looksLikeDrawing = raw && typeof raw === 'object' && !Array.isArray(raw)
      && (Array.isArray(raw.frames) || Object.values(raw).some(v => v && typeof v === 'object' && Array.isArray(v.frames)));
    // The fallback imports raw file content, so it gets the same personal-data strip the
    // shared-map path applies (E7-11); frame rows pass through untouched (E7-10).
    if (looksLikeDrawing) d = stripPersonal(raw);
    else return toast(parsed.errors.join('\n'), 6000);
  }
  // Renames are followed by imported foes/blocks/reskins (art-logic), and anything left out is
  // named, never silently pointed at your older drawing of the same name.
  const r = L.importArtSections({ sprites: data.sprites, foes: data.foes, blocks: data.blocks, reskins: data.reskins }, d);
  // A file holding only enemies/blocks/redrawn art (for drawings already yours) imports those
  // even though no drawing came in (E3-9): only a file that added nothing at all is refused.
  const addedSections = ['foes', 'blocks', 'reskins'].filter(k => Object.keys(r[k]).length !== Object.keys(data[k] || {}).length);
  if (!r.imported && !addedSections.length) return toast(['No drawings found in that file.', ...r.notes].join('\n'), 6000);
  data.sprites = r.sprites; data.foes = r.foes; data.blocks = r.blocks; data.reskins = r.reskins;
  setDirty(true); select(Object.keys(data.sprites).sort().pop());
  // Art import takes drawings, enemies and blocks, so only unfinished enemies are its business.
  const notes = [...r.notes, unfinishedNote((parsed.ok && !fromJs ? parsed.warnings : []).filter(w => w.startsWith('Enemy ')))].filter(Boolean);
  toast([r.imported ? `Imported ${r.imported} drawing${r.imported > 1 ? 's' : ''}.` : 'Imported enemies and blocks.', ...notes].join('\n'), notes.length ? 8000 : 3000);
}
// Asking about a PNG import in a dialog, not a native prompt box (ART-11): the frame count (with
// pngFramePlan's plain words live as it is typed, cut columns and all) and the drawing's name in
// one place. Resolves { nf, name } or null (Cancel imports nothing).
function askPngPlan(w, hh, guess, animated) {
  return new Promise(done => {
    const dlg = $('#dlg');
    let settled = false;
    const finish = v => { if (settled) return; settled = true; dlg.close(); done(v); };
    const count = h('input', { type: 'number', min: 1, max: 16, value: guess, style: 'width:70px' });
    const nm = h('input', { value: uniqueName('imported'), style: 'width:220px' });
    const plan = h('div', { class: 'hint' });
    const warn = h('div', { class: 'hint' });
    const show = () => {
      const p = L.pngFramePlan(w, hh, count.value, MAXPX);
      if (p.error) { plan.textContent = p.error; return null; }
      const fits = L.frameCountsFor(w).filter(n => n > 1);
      plan.textContent = `${p.nf} frame${p.nf > 1 ? 's' : ''}, each ${p.fw} pixels wide.`
        + (p.cut ? ` The last ${p.cut} column${p.cut > 1 ? 's' : ''} on the right will be left out${fits.length ? ` (counts that split it exactly: ${fits.join(', ')})` : ''}.` : ' It splits exactly.')
        + (w * hh > 300000 ? ' This is a big image: the editor stores every pixel.' : '');
      return p;
    };
    count.addEventListener('input', show);
    dlg.replaceChildren(h('h3', {}, 'Import a picture'),
      h('div', { class: 'hint' }, `${w} x ${hh} pixels, frames side by side.`),
      animated ? h('div', { class: 'hint', style: 'color:var(--gold)' }, 'This is an animated GIF/WebP: only its first picture will be imported. The later pictures are not kept.') : '',
      h('div', { class: 'row' }, h('label', {}, 'Frames side by side'), count),
      plan,
      h('div', { class: 'row' }, h('label', {}, 'Name'), nm, infoTip('lower case letters, digits, _')),
      warn,
      h('div', { class: 'row', style: 'margin-top:10px' },
        h('button', { class: 'primary', onclick: () => {
          const p = show();
          if (!p) return;
          const n = nm.value.trim().toLowerCase() || uniqueName('imported'), why = nameProblem(n);
          if (why) { warn.textContent = why; nm.focus(); return; }
          finish({ nf: p.nf, fw: p.fw, name: n });
        } }, 'Import'),
        h('button', { onclick: () => finish(null) }, 'Cancel')));
    dlg.onclose = () => { dlg.onclose = null; if (!settled) { settled = true; done(null); } };
    show();
    dlg.showModal();
    count.focus(); count.select();
  });
}
async function importPng() {
  const url = await pickFile('image/png,image/gif,image/webp', 'url');
  if (!url) return;
  const animated = /^data:image\/(gif|webp)/.test(url);
  const img = new Image();
  const ok = await new Promise(r => { img.onload = () => r(true); img.onerror = () => r(false); img.src = url; });
  if (!ok || !img.width || !img.height) return toast('That file could not be read as an image.');
  if (img.width > MAXPX * 16 || img.height > MAXPX) return toast(`Too big: at most ${MAXPX} pixels high (use a 1x image, not an upscaled one).`);
  const guess = img.width % img.height === 0 && img.width / img.height <= 16 ? img.width / img.height : 1;
  // One dialog for the frame count and the name (ART-11); Cancel imports nothing.
  const got = await askPngPlan(img.width, img.height, guess, animated);
  if (!got) return;
  const { nf, fw } = got;
  const c = h('canvas', { width: img.width, height: img.height }), cg = c.getContext('2d');
  cg.drawImage(img, 0, 0);
  const px = cg.getImageData(0, 0, img.width, img.height).data;
  // Every pixel's colour; near-identical colours (soft edges, compression noise) become one, and
  // past 62 the least used go to their nearest kept colour (editor/art/art-logic.js quantize).
  const hexAt = i => px[i + 3] < 128 ? null : '#' + [px[i], px[i + 1], px[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
  const all = [];
  for (let i = 0; i < px.length; i += 4) all.push(hexAt(i));
  const { palette, keyOf, merged } = L.quantize(all);
  const frames = [];
  for (let f = 0; f < nf; f++) {
    const fr = [];
    for (let y = 0; y < img.height; y++) {
      let row = '';
      for (let x = f * fw; x < (f + 1) * fw; x++) { const hex = all[y * img.width + x]; row += hex ? keyOf[hex] : '.'; }
      fr.push(row);
    }
    frames.push(fr);
  }
  addSprite(got.name, { palette, frames, fps: 6 });
  etrack('import_png', { w: img.width, h: img.height, frames: nf, colours: Object.keys(palette).length - 1, merged });
  if (merged) toast(`${Object.keys(palette).length - 1} colours: ${merged} near-identical or rare ones were merged into the nearest.`, 5000);
}

// --- save ------------------------------------------------------------------------------------
function showResult(r, okText) {
  $('#msg').replaceChildren(...(r.ok ? [h('span', { class: 'ok' }, okText)] : (r.errors || ['failed']).slice(0, 30).map(e => h('div', { class: 'err' }, e))));
}
async function saveNow(isAuto) {
  if (isAuto && !dirty) return true; // queued behind a save that just landed everything (V7-persistence-4)
  const mark = edits;
  $('#msg').textContent = isAuto ? 'Auto-saving…' : 'Saving…';
  const latest = await loadData(), got = adoptNew(latest);
  // Drawings, enemies, blocks and redrawn sprites are merged entry by entry with what other
  // editors saved since this one loaded (ART-9): the Enemy and Boss editors' newer enemies stay.
  // Renamed drawings' room art layers follow from the newest saved data (E4-9, R-ROOMDATA-5).
  // Names deleted or renamed away here and drawn again since the last save (R-ROOMDATA-14).
  const recreated = [...gone].filter(k => Object.hasOwn(data.sprites, k));
  const sentSnapshot = draftStore ? draftStore.beginSave(data) : null; // what this save sends; edits during the flight stay unsaved (V3-PER-1)
  const { r, extra } = await saveArtEditor(saver, latest, renamed, renamedBlocks, recreated);
  etrack('save', { auto: !!isAuto, ok: !!r.ok, errors: (r.errors || []).length, first: r.ok ? undefined : String((r.errors || [])[0] || '').slice(0, 120) });
  showResult(r, isAuto ? `Auto-saved into the game at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. In the Room editor, ↻ Newest gets new drawings.` : 'Saved into the game. Reload the Room editor to use new enemies, blocks and drawings there.');
  if (got) renderList();
  if (r.ok) {
    setDirty(edits !== mark); gone.clear(); for (const k of Object.keys(renamed)) delete renamed[k]; for (const k of Object.keys(renamedBlocks)) delete renamedBlocks[k]; data.scenery = (r.sections && r.sections.scenery) || extra.scenery || data.scenery;
    if (draftStore) draftStore.markSavedTo({ ...saver.base, scenery: data.scenery }, sentSnapshot);
    if (edits === mark && draftStore) draftStore.clear();
    renderList(); renderUse();
    if (edits === mark && auto) auto.absorb(); // V7-content-4: a clean landing absorbs the pending auto-save
    // Fresh server warnings ride in the same toast, marked shown only when it shows (V7-persistence-2).
    const main = r.conflictText || (!isAuto ? 'Saved.' : '');
    if (main || r.freshWarnings) toastSaveText(r, main, r.conflictText ? 9000 : 7000);
  }
  else $('#state').innerHTML = '<span style="color:var(--red)">● not saved: see Checks</span>';
  return r.ok;
}
// Manual and auto saves share one queue (V7-persistence-4): never two flights at once.
function save(isAuto) { return queueSave(() => saveNow(isAuto)); }
function help() {
  const rows = [['Left drag', 'paint'], ['Right drag', 'erase (transparent)'], ['Alt + click', 'pick a colour'], ['Wheel', 'zoom'], ['Space + drag, middle drag', 'pan'],
    ['B E F L O R C V I', 'pencil, eraser, bucket, line, box, filled rect, circle, filled circle, pick'], ['S', 'select: drag an area, drag it to move it'], ['Ctrl+C / Ctrl+X / Ctrl+V', 'copy, cut, paste: also into another frame or drawing'], ['Ctrl+A', 'select all'], ['Delete, Enter, Esc', 'clear the selection, put it down'],
    ['D', 'shade: one step darker; right-click one lighter, along the palette'], ['Shift + bucket', 'that colour everywhere in the frame (every frame with "all frames")'], ['[ and ]', 'smaller / bigger brush'], ['M', 'mirror (paint both halves)'], ['H', 'silhouette: is the shape readable?'], ['Arrows', 'shift the frame one pixel (or the selection)'], [', and .', 'previous / next frame'], ['Shift+click a frame', 'pick a run of frames, to name it (idle, move, …) or time it'],
    ['1-9', 'the first nine colours'], ['G, 0', 'grid, fit'], ['Ctrl+Z / Ctrl+Y', 'undo / redo'], ['Ctrl+S', 'save'], ['P', 'play: saves, then opens the game in the room last opened in the Room editor']];
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, 'Art editor'),
    h('table', { class: 'help' }, rows.map(([a, b]) => h('tr', {}, h('td', {}, h('span', { class: 'kbd' }, a)), h('td', {}, b)))),
    h('p', { class: 'hint', style: 'max-width:540px' }, 'Draw anything up to 512 x 512: characters, enemies, bosses, blocks, buildings, moons, weapons. "Use it in the game" on the right turns a drawing into an enemy or boss (placed in rooms with its number), a block (painted in rooms), or the new look of a game sprite or enemy. Pictures for the background and foreground are placed with the Room editor › Art layers. Draw ground enemies standing on the bottom row and facing right (or tick "drawn facing left"). Name runs of frames in Animation (idle, move, wind-up, attack, hurt) and the game plays the one that fits what the enemy is doing. Save writes everything into the game (js/works/custom-data.js); Export gives a PNG sheet, JSON, or a js/sprites*.js file.'),
    h('div', { class: 'row' }, h('button', { onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}

// --- copy a game sprite: the picture picker ---------------------------------------------------
// Exactly what the old header dropdown did, chosen from a grid of pictures instead.
function copyGameSprite(k) {
  const s = GAME[k];
  if (!s || !s.frames || !s.frames[0]) return;
  const w = s.frames[0][0].length, hh = s.frames[0].length;
  if (w > MAXPX || hh > MAXPX) return toast(`${k} is bigger than ${MAXPX} x ${MAXPX}.`);
  const { sprite: copy, flash } = L.copyForEditing(s, { allowGameFlash: true }); // without a game enemy's white hit-flash frame
  addSprite(uniqueName(k.replace(/^wk_|^en_|^ch_/, 'my_')), copy);
  if (flash) toast('Copied without its last frame (the white hit flash): the game blinks a hit enemy instead.', 5000);
}
// Redraw a game sprite: your copy of it takes its place in the game (data.reskins), so every room
// that shows it shows yours. Hero poses go through the hero kit's way (one palette for the hero).
function redrawGameSprite(k) {
  if (!GAME[k]) return toast(`${k} is not a game sprite.`);
  const old = data.reskins[k];
  if (hasSprite(old)) { select(old); return toast(`"${old}" already replaces ${k} in the game: draw over it.`, 4000); }
  if (/^player_/.test(k)) return drawPose(k);
  copyGameSprite(k);
  if (!name) return;
  data.reskins[k] = name;
  etrack('redraw_game', { key: k });
  setDirty(true); renderList();
  toast(`"${name}" now replaces ${k} in the game. Draw over it!`, 4500);
}
// The Library (or a link) asks: #copy=<game key> (a copy to draw on) or #redraw=<game key>. Done
// once: the address then names the new drawing, so a reload does not copy it again.
function askedFor(hash) {
  const c = /(?:^|[#&])copy=([a-z0-9_]+)/.exec(hash), r = /(?:^|[#&])redraw=([a-z0-9_]+)/.exec(hash);
  if (!c && !r) return false;
  if (r) redrawGameSprite(r[1]); else copyGameSprite(c[1]);
  location.hash = name ? `sprite=${name}` : '';
  return true;
}
function spritePickerDialog() {
  const dlg = $('#dlg');
  const search = h('input', { type: 'search', class: 'ae-picker-search', placeholder: 'Search game sprites…', 'aria-label': 'Search game sprites', title: 'Filter the game sprites by name', autocomplete: 'off', spellcheck: 'false' });
  const count = h('span', { class: 'hint' });
  const results = h('div', { class: 'ae-picker-results' });
  const card = k => h('button', { class: 'ae-sprite-card', type: 'button', title: `${humanSpriteName(k)} (${k}) · ${sizeOf(k)}`, 'aria-label': `Copy ${humanSpriteName(k)} (${k})`, onclick: () => { dlg.close(); copyGameSprite(k); } },
    h('span', { class: 'ae-sprite-thumb' }, thumb(GAME[k], 48)),
    h('span', { class: 'ae-sprite-name' }, humanSpriteName(k)),
    h('span', { class: 'ae-sprite-size' }, `${k} · ${sizeOf(k)}`));
  function renderResults() {
    const groups = filterGroups(Object.entries(GAME_GROUPS), search.value);
    const total = groups.reduce((n, [, keys]) => n + keys.length, 0);
    count.textContent = total ? `${total} sprite${total === 1 ? '' : 's'}` : 'no matches';
    if (!total) { results.replaceChildren(h('div', { class: 'hint' }, 'No game sprites match that search.')); return; }
    results.replaceChildren(...groups.map(([label, keys]) => h('div', {},
      h('h4', { class: 'ae-picker-group' }, label),
      h('div', { class: 'ae-sprite-grid' }, ...keys.map(card)))));
  }
  search.addEventListener('input', renderResults);
  dlg.replaceChildren(h('div', { class: 'ae-picker' },
    h('h3', {}, 'Copy a game sprite'),
    h('div', { class: 'ae-picker-bar' }, search, count),
    results,
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: () => dlg.close() }, 'Cancel'))));
  renderResults();
  dlg.showModal();
  search.focus();
}

// --- boot -----------------------------------------------------------------------------------
async function boot() {
  startIcons();
  startTracking('sprites', () => ({ art: name, tool }));
  [data, GAME] = await Promise.all([loadData(), loadGameSprites()]);
  GAME = { ...GAME };
  saver = artSaver(() => data);
  draftStore = createDraftStore('jump-editor:draft:art', { sections: DRAFT_SECTIONS, onFail: () => toast('Unsaved work could not be kept in this browser (storage full or blocked): with auto-save off, a reload would lose it.', 7000) });
  draftStore.init(data);
  draftStore.guardUnload(() => dirty, draftPayload);
  // Simple first (BEG-9): pencil, eraser and bucket open the editor; the rest wait behind More tools.
  $('#tools').replaceChildren(...TOOLS.map(([t, nm, key]) => h('button', { class: `tool ic${['pencil', 'erase', 'fill'].includes(t) ? '' : ' adv'}`, 'data-t': t, 'data-icon': TOOL_ICON[t], title: `${nm} (${key})`, onclick: () => setTool(t) }, nm)));
  // The preview state list is generated from ANIM_STATES (ART-13), one source with the game.
  $('#animState').replaceChildren(h('option', { value: 'all' }, 'All frames'),
    ...ANIM_STATES.map(s => h('option', { value: s }, ANIM_LABEL[s].split(':')[0])));
  const moreBtn = $('#moreToggle');
  const setMore = on => {
    document.body.classList.toggle('art-more', on);
    if (moreBtn) { moreBtn.textContent = on ? 'Fewer tools' : 'More tools'; moreBtn.setAttribute('aria-pressed', String(on)); }
    try { localStorage.setItem('jump-art-more', on ? 'on' : 'off'); } catch { /* private mode */ }
  };
  let moreOn = false;
  try { moreOn = localStorage.getItem('jump-art-more') === 'on'; } catch { /* private mode */ }
  setMore(moreOn);
  if (moreBtn) moreBtn.onclick = () => setMore(!document.body.classList.contains('art-more'));
  const replayBtn = $('#animReplay');
  if (replayBtn) replayBtn.onclick = () => { animStart = performance.now(); };
  setTool('pencil');
  const groups = { 'Works foes and people': k => k.startsWith('wk_'), 'Hero': k => k.startsWith('player_') || k.startsWith('hero_'), 'Weapons and shots': k => /^(weapon_|proj_|icon_)/.test(k), 'Chapter': k => k.startsWith('en_') || k.startsWith('ch_') || k.startsWith('boss_'), 'Others': () => true };
  const seen = new Set();
  GAME_GROUPS = {};
  for (const [label, test] of Object.entries(groups)) {
    const keys = Object.keys(GAME).filter(k => !seen.has(k) && test(k)).sort();
    keys.forEach(k => seen.add(k));
    GAME_GROUPS[label] = keys;
  }
  $('#fromgame').onclick = () => spritePickerDialog();
  $('#heroKit').onclick = () => openHeroKit();
  $('#outline').onclick = e => addOutline(e.shiftKey);
  $('#ramp').onclick = () => name && addRamp();
  $('#b3').onclick = () => name && addColours(L.B3_PALETTE, 'b3');
  $('#perfect').onchange = e => { perfect = e.target.checked; };
  $('#silhouette').onchange = e => { silhouette = e.target.checked; draw(); };
  // The Clear button says what it will clear: this frame, or (all frames ticked) every frame (ART-16).
  const clearLabel = () => {
    const b = $('#clear'); if (!b) return;
    const t = allFrames ? 'Clear every frame' : 'Clear this frame';
    b.title = t; b.setAttribute('aria-label', t);
    const lbl = b.querySelector('.lbl');
    if (lbl) lbl.textContent = allFrames ? 'Clear all frames' : 'Clear frame';
    else for (const n of b.childNodes) if (n.nodeType === 3 && n.textContent.trim()) n.textContent = allFrames ? 'Clear all frames' : 'Clear frame';
  };
  $('#allFrames').onchange = e => { allFrames = e.target.checked; clearLabel(); };
  clearLabel();
  $('#animState').onchange = e => { animState = e.target.value; animStart = performance.now(); renderAnim(); };
  $('#animBg').onchange = e => { animBg = e.target.value; };
  $('#animHero').onchange = e => { animHero = e.target.checked; };
  $('#animBody').onchange = e => { animBody = e.target.checked; };
  $('#dur').onchange = e => name && setDuration(e.target.value);
  $('#drawsearch').addEventListener('input', e => { drawSearch = e.target.value; renderList(); });
  $('#new').onclick = newDialog;
  $('#dup').onclick = async () => { if (!name) return; const n = await askName(uniqueName(name)); if (n) addSprite(n, JSON.parse(JSON.stringify(spr()))); };
  $('#rename').onclick = async () => {
    if (!name) return;
    const n = await askName(name); if (!n) return;
    // A block already has that name (E7-2): renaming onto it would land the drawing's
    // same-name block on another block, so choose a different name instead.
    if (data.blocks && Object.hasOwn(data.blocks, n)) return toast(`A block called "${n}" already exists. Choose another name for the drawing.`, 4000);
    // The name was freed by renaming its drawing away since the last save (a swap through a
    // temporary name): save that rename first, so other editors can follow both drawings
    // (R-ART-23, R-DEVX-31).
    if (L.renameNeedsSaveFirst(renamed, name, n) || L.renameNeedsSaveFirst(renamedBlocks, name, n)) {
      const from = name;
      toast(`Saving first: "${n}" was renamed a moment ago, and the game must record that before the name is used again.`, 4000);
      if (!(await save())) return toast(`Not renamed: the save before it failed (see Checks). "${from}" keeps its name.`, 6000);
      if (name !== from || !Object.hasOwn(data.sprites, from) || Object.hasOwn(data.sprites, n)) return toast(`Not renamed: the drawings changed while saving. Rename "${from}" again.`, 5000);
    }
    // Every reference follows (E4-9): foes, reskins, blocks under any name whose art this is,
    // the same-name block itself when it uses this drawing, and scenery already in memory.
    L.renameEditorDrawing(data, name, n, renamed, renamedBlocks, gone);
    hist.rename(name, n);
    setDirty(true); select(n);
  };
  $('#del').onclick = async () => {
    if (!name) return;
    const used = Object.entries(data.foes).filter(([, f]) => f.sprite === name);
    if (used.length) return toast(`${used.length > 1 ? 'Enemies' : 'Enemy'} ${L.foeNamesText(data, used.map(u => u[0]))} use${used.length > 1 ? '' : 's'} it: remove the enem${used.length > 1 ? 'ies' : 'y'} first.`);
    const where = uses(name).filter(u => u.startsWith('in '));
    if (where.length) return toast(`Rooms show it (${where.join(', ')}): remove it there with the Room editor › Art layers first.`, 5000);
    const otherBlocks = L.blocksUsingArt(data, name).filter(b => b !== name);
    if (otherBlocks.length) return toast(`Block${otherBlocks.length > 1 ? 's' : ''} ${otherBlocks.join(', ')} use${otherBlocks.length > 1 ? '' : 's'} this drawing as ${otherBlocks.length > 1 ? 'their' : 'its'} art: remove the block${otherBlocks.length > 1 ? 's' : ''} first, or the game would have a block with no drawing.`, 5000);
    if (blockUsed(name)) return toast('Rooms are painted with this block: paint them over first, or untick "block" to keep the rooms plain.', 5000);
    // Say what else goes with it (ART-12): the same-name block, and every redraw it carries.
    const collateral = L.drawingDeleteCollateral(data, name);
    const bits = [];
    if (collateral.sameNameBlock) bits.push(`its block "${name}"`);
    if (collateral.blocks.length) bits.push(`block${collateral.blocks.length > 1 ? 's' : ''} ${collateral.blocks.join(', ')} (they use this drawing)`);
    if (collateral.reskins.length) bits.push(`redraw${collateral.reskins.length > 1 ? 's' : ''} of ${collateral.reskins.join(', ')} (the game shows its own art there again)`);
    const recovery = bits.length
      ? ` This also removes ${bits.join(' and ')}. Press Ctrl+Z straight away to bring it and those links back.`
      : ' Nothing else uses it. Press Ctrl+Z to bring it back.';
    if (!await confirmDialog('Delete drawing?', `Delete "${name}"?${recovery}`, 'Delete')) return;
    // The delete is one undo step (V2-coverage-5): snapshot before, commit after, so Ctrl+Z
    // restores this drawing (stepLatest finds it even though another drawing opens next).
    // Its block/redraw links are stashed for an immediate restore (deleteTrash above).
    const goneName = name;
    deleteTrash = {
      name: goneName,
      blocks: data.blocks[goneName] && data.blocks[goneName].art === goneName ? { [goneName]: JSON.parse(JSON.stringify(data.blocks[goneName])) } : {},
      reskins: Object.fromEntries(Object.entries(data.reskins).filter(([, v]) => v === goneName)),
    };
    snapshot();
    if (data.blocks[goneName] && data.blocks[goneName].art === goneName) delete data.blocks[goneName];
    for (const k of Object.keys(data.reskins)) if (data.reskins[k] === goneName) delete data.reskins[k];
    gone.add(goneName); delete data.sprites[goneName];
    hist.commit();
    setDirty(true); select(Object.keys(data.sprites).sort()[0] || null);
    toast(`Deleted "${goneName}". Ctrl+Z brings it back.`, 5000);
  };
  $('#undo').onclick = () => undoRedo(false);
  $('#redo').onclick = () => undoRedo(true);
  $('#save').onclick = () => save();
  $('#play').onclick = play;
  $('#zin').onclick = () => zoomAt(1);
  $('#zout').onclick = () => zoomAt(-1);
  $('#fitv').onclick = () => { fit(); draw(); };
  $('#export').onclick = exportDialog;
  $('#import').onclick = importDialog;
  $('#historyBtn').onclick = () => openHistory('Art editor', { getData: async () => ({ ...(await loadData()), sprites: data.sprites, foes: data.foes, blocks: data.blocks, reskins: data.reskins }) });
  $('#help').onclick = help;
  $('#mirror').onchange = e => { mirror = e.target.checked; draw(); };
  $('#onion').onchange = e => { onion = e.target.checked; draw(); };
  $('#grid').onchange = e => { showGrid = e.target.checked; draw(); };
  $('#resize').onclick = () => name && resizeSprite();
  $('#addcol').onclick = () => name && addColour();
  $('#col').onchange = e => name && changeColour(e);
  $('#prune').onclick = () => name && prune();
  for (const [id, op] of [['fadd', 'add'], ['fdup', 'dup'], ['fdel', 'del'], ['fleft', 'left'], ['fright', 'right'], ['flipH', 'flipH'], ['flipV', 'flipV'], ['clear', 'clear']])
    $(`#${id}`).onclick = () => name && frameOp(op);
  // Speed and facing are part of the drawing: undoable like any edit (ART-10). Clearing the fps
  // box keeps the current speed and says so; a wild number clamps out loud (ART-9), never a silent 1.
  $('#fps').onchange = e => {
    if (!name) return;
    const prev = fpsOf(spr()), { fps, note } = L.fpsFromInput(e.target.value, prev);
    if (note === 'kept') { e.target.value = prev; toast(`fps kept at ${prev}: type a whole number from 1 to 30.`, 3500); return; }
    if (note === 'clamped') toast(`fps clamped to ${fps} (1 to 30 frames a second).`, 3500);
    snapshot(); spr().fps = fps; changed();
  };
  $('#faces').onchange = e => { if (!name) return; snapshot(); if (e.target.checked) spr().facesLeft = true; else delete spr().facesLeft; changed(); };
  const up = await serverUp();
  $('#server').innerHTML = up ? '<span style="color:var(--green)">dev server: saving on</span>' : '<span style="color:var(--red)">dev server not found: Export only</span>';
  $('#save').disabled = !up;
  setDirty(false);
  if (up) auto = autoSaver(() => save(true)); else $('#autosave').closest('label').hidden = true;
  // Back from the Room editor: show the pieces of game art cut there.
  if (up) window.addEventListener('focus', async () => {
    const n = adoptNew(await loadData());
    if (!n) return;
    if (!name) select(Object.keys(data.sprites).sort()[0]); else renderList();
    toast(`${n} new drawing${n > 1 ? 's' : ''} from the Room editor.`);
  });
  resize();
  $('#brush').onchange = e => { brush = Math.max(1, Math.min(16, +e.target.value | 0)); draw(); };
  const first = location.hash, want = hashSprite(first);
  const adoptedDraft = draftStore.adopt();
  if (adoptedDraft) {
    for (const s of DRAFT_SECTIONS) if (adoptedDraft.sections[s]) data[s] = adoptedDraft.sections[s];
    const x = adoptedDraft.extra || {};
    for (const k of Array.isArray(x.gone) ? x.gone : []) gone.add(k);
    Object.assign(renamed, x.renamed); Object.assign(renamedBlocks, x.renamedBlocks);
    const dst = adoptedDraft.extra && adoptedDraft.extra.stacks;
    // adoptStacks rebuilds the global step order from the records' __seq stamps, so the
    // restored history is fully undoable/redoable through stepLatest (V3-content-3) --
    // assigning stacks directly would leave stepLatest with an empty order and Ctrl+Z
    // answering "Nothing to undo" while the toast below promises otherwise.
    if (dst && typeof dst === 'object' && !Array.isArray(dst) && typeof hist.adoptStacks === 'function') hist.adoptStacks(dst);
    const dtrash = adoptedDraft.extra && adoptedDraft.extra.deleteTrash;
    if (dtrash && typeof dtrash.name === 'string' && dtrash.blocks && typeof dtrash.blocks === 'object' && dtrash.reskins && typeof dtrash.reskins === 'object') {
      deleteTrash = { name: dtrash.name, blocks: JSON.parse(JSON.stringify(dtrash.blocks)), reskins: JSON.parse(JSON.stringify(dtrash.reskins)) };
    }
    setDirty(true);
    toast('Restored your unsaved drawing work from before the reload (it was kept only in this browser). Save to keep it in the game; Ctrl+Z still undoes your last steps.', 8000);
  }
  const draftName = adoptedDraft && adoptedDraft.extra && adoptedDraft.extra.name;
  select(want && hasSprite(want) ? want : (draftName && hasSprite(draftName) ? draftName : Object.keys(data.sprites).sort()[0] || null));
  if (/herokit/.test(first)) openHeroKit();
  askedFor(first);
  markBooted(); // #new is bound above: a queued Studio press may land now (BEG-1)
  // The Studio (or a link) asks for another drawing (#sprite=x) or the hero kit (#herokit).
  addEventListener('hashchange', () => {
    if (askedFor(location.hash)) return;
    if (/herokit/.test(location.hash)) { if (!$('#dlg').open) openHeroKit(); return; }
    if ($('#dlg').open && $('#dlg').querySelector('.hk')) { $('#dlg').close(); return; }
    const w = hashSprite(location.hash);
    if (w && w !== name && hasSprite(w)) select(w);
  });
}
boot();
