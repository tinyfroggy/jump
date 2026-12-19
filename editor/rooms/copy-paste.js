// JUMP room editor: select one or more rectangles (Shift+drag adds another area), copy / cut /
// paste them (also across rooms), flip a paste while it follows the mouse, clear them, and keep
// favourite pieces in the Pieces panel (localStorage, export/import).
// The room editor (rooms.js) owns the tiles and the canvas; this module owns the selection, the
// clipboard and the saved pieces, and talks to the room through the small api object it is given:
//   getTool(), setTool(t), roomSize(), grid(), skinAt(c,r), canPaste(c,r), beginHistory(label),
//   endHistory(), stamp(), commit(), setTile(c,r,ch,skin,opts), isFoe(ch), flies(ch), solid(c,r),
//   paintPiece(g, piece, x, y), draw()
// canPaste is the room editor's safety rule: tiles outside the room's cells, door openings and
// the outer rock ring are never overwritten, so a paste can never break the game's checks.
import { $, h, toast, download, pickFile } from '../shared/common.js';
import { confirmAction, promptAction } from '../shared/confirm-dialog.js'; // shared custom dialogs (V2-coverage-4)
import { etrack } from '../shared/track.js';
import {
  PIECES_KEY, memoryStorage, loadPieces, savePieces, serializePieces, parsePieces,
  normalizePieces, copyRect, copyRects, cellsOfRects, flipH, flipV, pasteCells, writePaste, pasteMessage, rectFromCorners, rectW, rectH,
} from './copy-paste-logic.js';

const T = 16; // layer pixels per tile, as in rooms.js

function safeStorage() {
  try {
    const s = window.localStorage;
    s.getItem(PIECES_KEY);
    return s;
  } catch { return memoryStorage(); }
}

export function createCopyPaste(api) {
  const storage = safeStorage();
  let pieces = loadPieces(storage);
  let selections = [];       // [{ c0, r0, c1, r1 }] inclusive areas, in the open room (RUX-12)
  let selectDrag = null;     // { start: [c, r], index } while the mouse is down with the Select tool
  let selectionStamp = 0;    // when the tile selection last changed, on the room editor's clock
  let clipboard = null;      // last copied / cut piece
  let pasting = null;        // { piece, name, canvas } — follows the mouse until click / Esc
  let pasteHover = null;     // tile under the mouse while pasting
  let blockedCache = null;   // { key, cells: Set<"x,y"> } clipped cells of the paste preview

  const clampTile = ([c, r]) => {
    const { w, h: hh } = api.roomSize();
    return [Math.max(0, Math.min(w - 1, c)), Math.max(0, Math.min(hh - 1, r))];
  };
  const skinsIn = rect => {
    const skins = {};
    for (let r = rect.r0; r <= rect.r1; r++) for (let c = rect.c0; c <= rect.c1; c++) {
      const skin = api.skinAt(c, r);
      if (skin) skins[`${c},${r}`] = skin;
    }
    return skins;
  };
  const stampSelection = () => { selectionStamp = api.stamp ? api.stamp() : selectionStamp + 1; };
  const boundingBox = () => ({
    c0: Math.min(...selections.map(r => r.c0)), r0: Math.min(...selections.map(r => r.r0)),
    c1: Math.max(...selections.map(r => r.c1)), r1: Math.max(...selections.map(r => r.r1)),
  });
  // One area copies as itself; several areas copy as their bounding box with air between them.
  const copyOfSelection = name => {
    if (!selections.length) return null;
    return selections.length === 1
      ? copyRect(api.grid(), selections[0], skinsIn(selections[0]), name)
      : copyRects(api.grid(), selections, skinsIn(boundingBox()), name);
  };
  const describeSelection = () => {
    if (!selections.length) return '';
    const cells = cellsOfRects(selections);
    const filled = cells.filter(([c, r]) => api.grid()[r]?.[c] !== '.').length;
    return `${selections.length} ${selections.length === 1 ? 'area' : 'areas'}, ${cells.length} tiles${filled ? `, ${filled} filled` : ''}`;
  };
  const persist = () => {
    try { pieces = savePieces(storage, pieces); }
    catch { toast('Pieces could not be saved in this browser.', 3500); }
  };
  const saveBtn = () => $('#savePiece');

  // --- selection ------------------------------------------------------------------------------
  function clearSelection() {
    selections = []; selectDrag = null;
    stampSelection();
    const b = saveBtn(); if (b) b.disabled = true;
    renderPieces();
    api.draw();
  }
  function onRoomChanged() {
    // A selection belongs to the room it was dragged in, and so does a paste
    // ghost: changing rooms ends the paste (V7BEGIN-3 — the ghost following
    // you into the next room turned the next paint drag into a paste drop).
    // The clipboard itself carries over on purpose, so Ctrl+V in the new
    // room pastes the copied piece again; rooms.js also returns the tool to
    // the last painting tool here (editor/rooms/tool-state.js).
    const wasPasting = !!pasting, hadSelection = selections.length > 0;
    selections = []; selectDrag = null; pasting = null; pasteHover = null; blockedCache = null;
    const b = saveBtn(); if (b) b.disabled = true;
    if (wasPasting || hadSelection) renderPieces(); // no stale Copy/Cut row or pasting highlight from the last room
  }
  // After a drag ends: stamp it (newer than any door click before it), show the action buttons.
  function finishSelectionDrag() {
    stampSelection();
    const el = $('#what');
    if (el && selections.length) el.textContent = `Selection: ${describeSelection()} · Delete clears, Ctrl+C copies, Shift+drag adds an area`;
    renderPieces();
  }
  function cancelPaste() {
    if (!pasting) return;
    pasting = null; pasteHover = null;
    if (api.refreshHint) api.refreshHint(); // the footer stops promising a paste at once (V9-BEG-2)
    renderPieces();
    api.draw();
  }

  function copySelection(cut) {
    const piece = copyOfSelection(cut ? 'Cut piece' : 'Copied piece');
    if (!piece) return toast('Drag a rectangle with the Select tool first, then copy. Shift+drag adds another area.');
    clipboard = piece;
    if (cut) clearTiles('cut');
    else toast(`Copied ${piece.w} x ${piece.h}. Press Ctrl+V, then click to drop it.`);
    etrack(cut ? 'cut_tiles' : 'copy_tiles', { w: piece.w, h: piece.h });
    api.draw();
  }

  // Fill every selected area with air (cut / Delete). Door openings, the outer rock ring and
  // tiles outside the room's cells are left alone, one undo step covers the whole clear.
  function clearTiles(how) {
    if (!selections.length) return;
    const cells = cellsOfRects(selections).filter(([c, r]) => api.canPaste(c, r) && (api.grid()[r]?.[c] !== '.' || api.skinAt(c, r)));
    if (!cells.length) return toast('That selection is already empty air.', 2500);
    api.beginHistory('clear tiles');
    for (const [c, r] of cells) api.setTile(c, r, '.', null);
    api.commit(); // sync sign texts to the new sign count, then capture the step (see rooms.js)
    api.endHistory();
    if (how === 'cut') toast('Cut. Press Ctrl+V, then click to drop the piece.');
    else toast('Cleared to air. Ctrl+Z brings it back.');
  }
  // Duplicate the selection: it follows the mouse like a paste, ready to drop anywhere.
  function duplicateSelection() {
    const piece = copyOfSelection('Copy of selection');
    if (!piece) return toast('Drag a rectangle with the Select tool first, then duplicate.');
    startPaste(piece, 'Duplicate');
  }

  // --- pasting ----------------------------------------------------------------------------------
  function rebuildPreview() {
    if (!pasting || !pasting.canvas) return;
    const p = pasting.piece, cv2 = pasting.canvas, g2 = cv2.getContext('2d');
    cv2.width = p.w * T; cv2.height = p.h * T;
    g2.clearRect(0, 0, cv2.width, cv2.height);
    api.paintPiece(g2, p, 0, 0);
  }
  function startPaste(piece, name) {
    const clean = normalizePieces([piece])[0];
    if (!clean) return toast('That piece is empty.');
    pasting = { piece: clean, name: name || clean.name, canvas: document.createElement('canvas') };
    pasteHover = null;
    rebuildPreview();
    if (api.getTool() !== 'select') api.setTool('select');
    renderPieces();
    toast(`Pasting "${pasting.name}": move the mouse, click to drop it. H flips it sideways, V flips it up and down, Esc cancels.`, 4000);
    api.draw();
  }
  function flipPaste(dir) {
    if (!pasting) return;
    pasting.piece = dir === 'h' ? flipH(pasting.piece) : flipV(pasting.piece);
    rebuildPreview();
    toast(dir === 'h' ? 'Flipped sideways.' : 'Flipped up and down.', 1400);
    api.draw();
  }
  function dropPaste(origin) {
    const cells = pasteCells(pasting.piece, origin[0], origin[1], (c, r) => api.canPaste(c, r), api.roomSize());
    if (!cells.length) {
      toast('That piece does not fit there: it is all outside the room, on a door, or on the rock border. Move the mouse to a clear spot inside the room.', 4000);
      return;
    }
    api.beginHistory('paste piece');
    const left = writePaste(cells, api);
    api.commit();
    api.endHistory();
    const name = pasting.name;
    etrack('paste_piece', { w: pasting.piece.w, h: pasting.piece.h, cells: cells.length });
    pasting = null; pasteHover = null;
    if (api.refreshHint) api.refreshHint(); // dropped: the footer stops promising a paste at once (V9-BEG-2)
    renderPieces();
    toast(pasteMessage(name, left), left.walled || left.refused || left.gated ? 5500 : undefined);
    api.draw();
  }

  // --- saved pieces: the panel --------------------------------------------------------------------
  function thumb(piece) {
    const full = document.createElement('canvas');
    full.width = piece.w * T; full.height = piece.h * T;
    api.paintPiece(full.getContext('2d'), piece, 0, 0);
    const scale = Math.min(56 / full.width, 28 / full.height, 2);
    const cv2 = document.createElement('canvas');
    cv2.width = Math.max(1, Math.round(full.width * scale));
    cv2.height = Math.max(1, Math.round(full.height * scale));
    const g2 = cv2.getContext('2d');
    g2.imageSmoothingEnabled = false;
    g2.drawImage(full, 0, 0, cv2.width, cv2.height);
    cv2.title = `${piece.name} (${piece.w} x ${piece.h})`;
    return cv2;
  }

  async function saveAsPiece() {
    const piece = copyOfSelection('New piece');
    if (!piece) return toast('Drag a rectangle with the Select tool first, then save it as a piece. Shift+drag adds another area.');
    const name = await promptAction({ title: 'Name for this saved piece', message: `${piece.w} x ${piece.h} tiles.`, initial: `Piece ${pieces.length + 1}`, confirmLabel: 'Save piece' });
    if (name === null) return;
    if (!name.trim()) return toast('Give the piece a name, or press Cancel.');
    piece.name = name.trim();
    delete piece.id;
    pieces = normalizePieces([...pieces, piece]);
    persist();
    renderPieces();
    etrack('save_piece', { w: piece.w, h: piece.h });
    toast(`Saved "${piece.name}". Click it any time you want to paste it into a room.`);
  }
  async function renamePiece(piece) {
    const name = await promptAction({ title: 'New name for this piece', initial: piece.name, confirmLabel: 'Rename piece' });
    if (name === null) return;
    if (!name.trim()) return toast('Give the piece a name, or press Cancel.');
    piece.name = name.trim();
    persist();
    renderPieces();
  }
  async function deletePiece(piece) {
    if (!(await confirmAction({ title: `Delete the saved piece "${piece.name}"?`, message: 'Saved pieces live only in this panel (and in piece exports). Deleting it here cannot be undone.', confirmLabel: 'Delete piece', cancelLabel: 'Keep it', danger: true }))) return;
    pieces = pieces.filter(p => p.id !== piece.id);
    persist();
    renderPieces();
    toast('Piece deleted.');
  }
  async function exportPieces() {
    download('jump-pieces.json', serializePieces(pieces));
    toast('Saved pieces exported as jump-pieces.json.');
  }
  async function importPieces() {
    const text = await pickFile('.json,application/json');
    if (!text) return;
    let imported;
    try { imported = parsePieces(text); } catch (e) { return toast(e.message, 4000); }
    pieces = normalizePieces([...pieces, ...imported]);
    persist();
    renderPieces();
    toast(`Imported ${imported.length} ${imported.length === 1 ? 'piece' : 'pieces'}. Click one to paste it.`);
  }

  function renderPieces() {
    const box = $('#pieces');
    if (!box) return;
    const saveB = h('button', { id: 'savePiece', 'data-icon': 'plus', title: 'Save the selected area as a piece you can paste any time', disabled: !selections.length || undefined, onclick: saveAsPiece }, 'Save as piece…');
    const selRow = selections.length ? h('div', { class: 'row pieceActions' },
      h('span', { class: 'hint' }, describeSelection()),
      h('button', { title: 'Copy the selected tiles (Ctrl+C)', onclick: () => copySelection(false) }, 'Copy'),
      h('button', { title: 'Cut the selected tiles (Ctrl+X)', onclick: () => copySelection(true) }, 'Cut'),
      h('button', { title: 'Duplicate the selected tiles: click where to drop the copy', onclick: duplicateSelection }, 'Duplicate…'),
      h('button', { class: 'danger', title: 'Clear the selected tiles to air (Delete)', onclick: () => clearTiles('delete') }, 'Delete')) : '';
    const item = p => h('div', { class: 'pieceItem' + (pasting && pasting.piece.id === p.id ? ' on' : '') },
      h('button', { class: 'pieceMain', title: `Paste "${p.name}" — click in the room to drop it`, onclick: () => startPaste(p) },
        thumb(p),
        h('span', { class: 'pieceText' },
          h('span', { class: 'pieceName' }, p.name),
          h('span', { class: 'pieceMeta' }, `${p.w} x ${p.h}`, p.starter ? h('span', { class: 'badge' }, 'starter') : ''))),
      h('div', { class: 'pieceBtns' },
        h('button', { class: 'ic', 'data-icon': 'rename', title: 'Rename this piece', 'aria-label': `Rename ${p.name}`, onclick: () => renamePiece(p) }, 'Rename'),
        h('button', { class: 'ic danger', 'data-icon': 'trash', title: 'Delete this piece', 'aria-label': `Delete ${p.name}`, onclick: () => deletePiece(p) }, 'Delete')));
    box.replaceChildren(
      selRow,
      ...(pieces.length ? pieces.map(item) : [h('div', { class: 'hint' }, 'No saved pieces yet. Drag a rectangle with the Select tool, then choose Save as piece.…')]),
      h('div', { class: 'row pieceActions' }, saveB),
      h('div', { class: 'row pieceActions' },
        h('button', { 'data-icon': 'download', title: 'Download all your saved pieces as a .json file', onclick: exportPieces }, 'Export pieces'),
        h('button', { 'data-icon': 'upload', title: 'Load saved pieces from a .json file', onclick: importPieces }, 'Import pieces')));
  }

  // --- hooks from rooms.js --------------------------------------------------------------------------
  // Pointer down on the room canvas (tiles mode). Returns true when the event is ours.
  function handleDown(e, tile) {
    if (e.altKey) return false; // Alt+click stays "pick a tile"
    if (pasting) {
      if (e.button === 0) { dropPaste(tile); return true; }
      if (e.button === 2) { cancelPaste(); toast('Paste cancelled.'); return true; }
      return false;
    }
    if (api.getTool() !== 'select') return false;
    if (e.button === 2) { clearSelection(); return true; }
    if (e.button !== 0) return false;
    selectDrag = { start: clampTile(tile) };
    const rect = rectFromCorners(selectDrag.start, selectDrag.start);
    if (e.shiftKey && selections.length) { selections = [...selections, rect]; selectDrag.index = selections.length - 1; }
    else { selections = [rect]; selectDrag.index = 0; }
    const b = saveBtn(); if (b) b.disabled = false;
    return true;
  }
  function handleMove(tile) {
    if (pasting) {
      pasteHover = tile;
      const el = $('#what');
      if (el) el.textContent += ' · click to paste (H / V flip, Esc cancel)';
      return true;
    }
    if (selectDrag) {
      selections[selectDrag.index] = rectFromCorners(selectDrag.start, clampTile(tile));
      return true;
    }
    return false;
  }
  function handleUp() {
    if (!selectDrag) return false;
    selectDrag = null;
    const b = saveBtn(); if (b) b.disabled = false;
    finishSelectionDrag();
    return true;
  }
  function handleKey(e, k) {
    if (pasting) {
      if (k === 'escape') { e.preventDefault(); cancelPaste(); return true; }
      if (k === 'h') { e.preventDefault(); flipPaste('h'); return true; }
      if (k === 'v') { e.preventDefault(); flipPaste('v'); return true; }
      return false;
    }
    if (selections.length && k === 'escape') { e.preventDefault(); clearSelection(); return true; }
    if (selections.length && (k === 'delete' || k === 'backspace')) {
      e.preventDefault();
      clearTiles('delete');
      return true;
    }
    return false;
  }
  function copyKey(k) { // Ctrl+C / Ctrl+X / Ctrl+V; true when the key is ours
    if (k === 'c') { copySelection(false); return true; }
    if (k === 'x') { copySelection(true); return true; }
    if (k === 'v') {
      if (!clipboard) toast('Nothing copied yet: use the Select tool, drag a rectangle, then Ctrl+C.');
      else startPaste(clipboard, clipboard.name);
      return true;
    }
    return false;
  }
  function cancelSelectionDrag() { selectDrag = null; }

  // Drawn on the room canvas after the doors, in device pixels (s = one tile on screen, the same
  // units rooms.js uses for its door boxes). Returns true while the marching ants need a redraw.
  function drawOverlay(g, s) {
    let anim = false;
    for (const selection of selections) {
      const x = selection.c0 * s, y = selection.r0 * s, w = rectW(selection) * s, hh = rectH(selection) * s;
      g.fillStyle = '#f2c46d18'; g.fillRect(x, y, w, hh);
      g.strokeStyle = '#f2c46d'; g.lineWidth = Math.max(1.5, s * 0.06);
      g.setLineDash([s * 0.45, s * 0.3]);
      g.lineDashOffset = -(performance.now() / 90) % (s * 0.75);
      g.strokeRect(x + 1, y + 1, w - 2, hh - 2);
      g.setLineDash([]);
      anim = true;
    }
    if (pasting && pasteHover) {
      const p = pasting.piece, ox = pasteHover[0] * s, oy = pasteHover[1] * s;
      g.save();
      g.globalAlpha = 0.55;
      if (pasting.canvas && pasting.canvas.width) g.drawImage(pasting.canvas, ox, oy, p.w * s, p.h * s);
      g.restore();
      // Where the paste would be clipped (outside the room, a door, or the rock border), say so.
      // canPaste walks the room's doors, so the clipped cells are worked out once per spot.
      const { w: rw, h: rh } = api.roomSize();
      const key = `${pasteHover[0]},${pasteHover[1]}@${rw}x${rh}:${p.rows.join('/')}`;
      if (!blockedCache || blockedCache.key !== key) {
        const cells = new Set();
        for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++)
          if (!api.canPaste(pasteHover[0] + x, pasteHover[1] + y)) cells.add(`${x},${y}`);
        blockedCache = { key, cells };
      }
      g.fillStyle = '#e0614b59';
      for (const ck of blockedCache.cells) {
        const [x, y] = ck.split(',').map(Number);
        g.fillRect(ox + x * s, oy + y * s, s, s);
      }
      g.strokeStyle = '#f2c46d'; g.lineWidth = Math.max(1.5, s * 0.06);
      g.setLineDash([s * 0.45, s * 0.3]);
      g.lineDashOffset = -(performance.now() / 90) % (s * 0.75);
      g.strokeRect(ox + 1, oy + 1, p.w * s - 2, p.h * s - 2);
      g.setLineDash([]);
      g.fillStyle = '#f2c46d';
      g.font = `bold ${Math.max(10, Math.min(16, s * 0.8))}px monospace`;
      g.textAlign = 'left'; g.textBaseline = 'bottom';
      g.fillText(pasting.name, ox + 2, oy - 2);
      anim = true;
    }
    return anim;
  }

  // The panel is drawn by renderPieces(), called by rooms.js once the editor data is loaded
  // (so block skins can be painted), and again after every change to the saved pieces.
  return {
    handleDown, handleMove, handleUp, handleKey, copyKey, drawOverlay,
    clearSelection, cancelPaste, cancelSelectionDrag, onRoomChanged, renderPieces,
    get selection() { return selections[0] || null; },
    get selections() { return selections.slice(); },
    get selectionStamp() { return selectionStamp; },
    get pasting() { return !!pasting; },
    get pieces() { return pieces; },
  };
}
