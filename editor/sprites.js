// JUMP developer tool: the art editor. Pixel art with palettes and animation frames in the game's
// sprite format (js/sprites*.js), saved into js/works/custom-data.js. Any drawing can become a new
// enemy or boss (a digit glyph 1-9 placed with the room editor), a block painted in rooms, a picture
// on a room's art layers (placed with the room editor), or the new look of a game sprite or enemy.
import { $, h, toast, download, downloadUrl, pickFile, loadData, saveSections, serverUp, loadGameSprites, frameCanvas, rowsCanvas, BEHAVIOURS, EMPTY, KINDS, BLOCK_BASES, FOE_KINDS, keepInView, autoSaver, isPlayKey, openPlay, lastRoom } from './common.js';
import { startIcons, infoTip } from './icons.js';
import { startTracking, etrack } from './track.js';
import { filterNames, filterGroups, KIND_EXAMPLES } from './art-search.js';
import { rememberRecent } from './recent.js';
import { openHistory } from './history.js';

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAXPX = 512;
const NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;
const AIR = new Set(['sentry', 'pod', 'drifter']);
let data = EMPTY(), GAME = {};
let name = null, frame = 0, colour = 'a', tool = 'pencil', mirror = false, onion = true, showGrid = true, dirty = false;
const hist = {}; // per sprite: { undo: [json], redo: [json] }
const renamed = {}; // old name -> new name since the last save (room art layers follow on save)
const gone = new Set(); // drawings deleted or renamed here since the last save
// Drawings saved by someone else meanwhile (the Room editor cuts pieces of game art into drawings):
// take them in, so this editor's next save keeps them. Returns how many came in.
function adoptNew(latest) {
  let n = 0;
  for (const [k, v] of Object.entries(latest.sprites || {})) if (!data.sprites[k] && !gone.has(k)) { data.sprites[k] = v; n++; }
  return n;
}
const view = { zoom: 16, x: 0, y: 0 };
let hover = null, drag = null, spaceDown = false;

const spr = () => data.sprites[name];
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
function newSprite(w = 14, hh = 12, kind) { return { palette: { '.': null, a: '#1b1724', b: '#e8dcc0', c: '#d39953', d: '#e0614b' }, frames: [blank(w, hh)], fps: 6, kind }; }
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
      if (data.sprites[n]) return toast(`"${n}" already exists.`);
      const ww = Math.max(1, Math.min(MAXPX, +w.value | 0)), h2 = Math.max(1, Math.min(MAXPX, +hh.value | 0));
      dlg.close(); addSprite(n, newSprite(ww, h2, kindValue));
      etrack('new_drawing', { kind: kindValue, w: ww, h: h2, like: like.value || undefined });
      if (kindValue === 'block') { data.blocks[n] = { art: n, base: '#' }; renderUse(); renderList(); }
    } }, 'Create'), h('button', { onclick: () => dlg.close() }, 'Cancel')));
  selectKind(kindValue);
  dlg.showModal();
}
let auto = null, edits = 0;
function setDirty(v) {
  dirty = v; if (v) edits++;
  $('#state').innerHTML = v ? '<span style="color:var(--gold)">● unsaved changes</span>' : '<span style="color:var(--green)">saved</span>';
  if (v && auto) auto.poke();
}
function snapshot() {
  const hh = hist[name] || (hist[name] = { undo: [], redo: [] });
  hh.undo.push(JSON.stringify(spr())); if (hh.undo.length > 200) hh.undo.shift(); hh.redo.length = 0;
}
function changed() { setDirty(true); renderFrames(); renderPalette(); renderList(); draw(); }
function undoRedo(redo) {
  const hh = hist[name]; if (!hh) return;
  const from = redo ? hh.redo : hh.undo, to = redo ? hh.undo : hh.redo;
  if (!from.length) return;
  to.push(JSON.stringify(spr()));
  data.sprites[name] = JSON.parse(from.pop());
  frame = Math.min(frame, spr().frames.length - 1);
  changed(); renderSize();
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
let raf = 0;
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawNow(); }); }
const layer = document.createElement('canvas'), ghost = document.createElement('canvas');
let checker = null;
function checkerFor(w, hh) {
  if (checker && checker.width === w && checker.height === hh) return checker;
  checker = document.createElement('canvas'); checker.width = w; checker.height = hh;
  const cg = checker.getContext('2d'), img = cg.createImageData(w, hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, v = (x + y) % 2; img.data.set(v ? [0x4a, 0x46, 0x56, 255] : [0x3f, 0x3b, 0x4b, 255], i); }
  cg.putImageData(img, 0, 0);
  return checker;
}
function drawNow() {
  if (name) { const r = $('#stage').getBoundingClientRect(); keepInView(view, W() * view.zoom, H() * view.zoom, r.width, r.height); }
  const d = devicePixelRatio;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#08070c'; g.fillRect(0, 0, cv.width, cv.height);
  if (!name) return;
  const z = view.zoom * d, ox = view.x * d, oy = view.y * d, w = W(), hh = H();
  g.imageSmoothingEnabled = false;
  g.drawImage(checkerFor(w, hh), ox, oy, w * z, hh * z);
  const pal = spr().palette;
  if (onion && spr().frames.length > 1) {
    const prev = (frame - 1 + spr().frames.length) % spr().frames.length;
    g.globalAlpha = .25; g.drawImage(rowsCanvas(rows(prev), pal, ghost), ox, oy, w * z, hh * z); g.globalAlpha = 1;
  }
  g.drawImage(rowsCanvas(rows(), pal, layer), ox, oy, w * z, hh * z);
  const pv = preview();
  if (pv) { g.fillStyle = drag.ch === '.' ? '#e0614b80' : pal[drag.ch] || '#00000000'; g.globalAlpha = drag.ch === '.' ? 1 : .8; for (const [x, y] of pv) g.fillRect(ox + x * z, oy + y * z, z, z); g.globalAlpha = 1; }
  if (showGrid && z >= 8) {
    g.strokeStyle = '#ffffff14'; g.lineWidth = 1; g.beginPath();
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
  if (hover && hover[0] >= 0 && hover[1] >= 0 && hover[0] < w && hover[1] < hh) {
    g.strokeStyle = '#f2c46d'; g.lineWidth = Math.min(2, z / 4);
    for (const [x, y] of brushCells(...hover)) g.strokeRect(ox + x * z + 1, oy + y * z + 1, z - 2, z - 2);
  }
  $('#zoomv').textContent = `${view.zoom}x`;
}
function lineCells(x0, y0, x1, y1) {
  const out = [], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) out.push([Math.round(x0 + (x1 - x0) * i / (n || 1)), Math.round(y0 + (y1 - y0) * i / (n || 1))]);
  return out;
}
function rectCells(x0, y0, x1, y1, filled) {
  const out = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    if (filled || y === y0 || y === y1 || x === x0 || x === x1) out.push([x, y]);
  return out;
}
function ellipseCells(x0, y0, x1, y1, filled) {
  const l = Math.min(x0, x1), r = Math.max(x0, x1), t = Math.min(y0, y1), b = Math.max(y0, y1);
  const cx = (l + r) / 2, cy = (t + b) / 2, rx = (r - l) / 2 + .5, ry = (b - t) / 2 + .5;
  const inside = (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const out = [];
  for (let y = t; y <= b; y++) for (let x = l; x <= r; x++)
    if (inside(x, y) && (filled || !inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1))) out.push([x, y]);
  return out;
}
// The pencil and eraser paint a square of brush x brush pixels.
let brush = 1;
function brushCells(x, y) {
  if (brush === 1) return [[x, y]];
  const out = [], o = Math.floor((brush - 1) / 2);
  for (let j = 0; j < brush; j++) for (let i = 0; i < brush; i++) out.push([x - o + i, y - o + j]);
  return out;
}
function preview() {
  if (!drag || !drag.start || !hover) return null;
  if (drag.tool === 'line') return lineCells(...drag.start, ...hover).flatMap(([x, y]) => brushCells(x, y));
  if (drag.tool === 'circle') return ellipseCells(...drag.start, ...hover, false);
  if (drag.tool === 'fcircle') return ellipseCells(...drag.start, ...hover, true);
  if (drag.tool === 'rect') return rectCells(...drag.start, ...hover, false);
  if (drag.tool === 'frect') return rectCells(...drag.start, ...hover, true);
  return null;
}
function flood(x, y, ch) {
  const from = getPx(x, y);
  if (from === undefined || from === ch) return;
  const w = W(), hh = H(), grid = rows().map(r => [...r]), st = [x, y];
  while (st.length) {
    const b = st.pop(), a = st.pop();
    if (a < 0 || b < 0 || a >= w || b >= hh || grid[b][a] !== from) continue;
    grid[b][a] = ch;
    st.push(a + 1, b, a - 1, b, a, b + 1, a, b - 1);
  }
  spr().frames[frame] = grid.map(r => r.join(''));
}

cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!name) return;
  cv.setPointerCapture(e.pointerId);
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (e.button === 1 || spaceDown) { drag = { pan: true, mx, my, vx: view.x, vy: view.y }; return; }
  const [x, y] = toPx(mx, my);
  if (e.altKey || tool === 'pick') { const ch = getPx(x, y); if (ch !== undefined) setColour(ch); return; }
  const ch = e.button === 2 || tool === 'erase' ? '.' : colour;
  snapshot();
  drag = { tool, ch, start: [x, y], last: [x, y] };
  if (tool === 'pencil' || tool === 'erase') for (const [a, b] of brushCells(x, y)) put(a, b, ch);
  else if (tool === 'fill') { flood(x, y, ch); if (mirror) flood(W() - 1 - x, y, ch); drag = null; changed(); return; }
  draw();
});
cv.addEventListener('pointermove', e => {
  if (!name) return;
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  hover = toPx(mx, my);
  const ch = getPx(...hover);
  $('#at').textContent = ch === undefined ? '-' : `${hover[0]}, ${hover[1]}`;
  $('#what').textContent = ch === undefined ? '-' : ch === '.' ? 'transparent' : `${ch} ${spr().palette[ch] || '?'}`;
  if (drag && drag.pan) { view.x = drag.vx + mx - drag.mx; view.y = drag.vy + my - drag.my; }
  else if (drag && (drag.tool === 'pencil' || drag.tool === 'erase')) { for (const [x, y] of lineCells(...drag.last, ...hover)) for (const [a, b] of brushCells(x, y)) put(a, b, drag.ch); drag.last = hover; }
  draw();
});
cv.addEventListener('pointerup', () => {
  if (drag && !drag.pan) { const pv = preview(); if (pv) for (const [x, y] of pv) put(x, y, drag.ch); changed(); }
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

const TOOLS = [['pencil', 'Pencil', 'B'], ['erase', 'Eraser', 'E'], ['fill', 'Bucket', 'F'], ['line', 'Line', 'L'], ['rect', 'Box', 'O'], ['frect', 'Fill rect', 'R'], ['circle', 'Circle', 'C'], ['fcircle', 'Fill circle', 'V'], ['pick', 'Pick a colour', 'I']];
const TOOL_ICON = { pencil: 'pencil', erase: 'eraser', fill: 'bucket', line: 'line', rect: 'box', frect: 'frect', circle: 'circle', fcircle: 'fcircle', pick: 'pick' };
function setTool(t) { tool = t; for (const b of document.querySelectorAll('.tool')) b.classList.toggle('on', b.dataset.t === t); }
function setColour(ch) {
  colour = ch;
  if (ch !== '.' && tool === 'erase') setTool('pencil');
  if (tool === 'pick') setTool('pencil');
  renderPalette();
}
function shift(dx, dy) {
  snapshot();
  const w = W(), hh = H(), src = rows().slice();
  spr().frames[frame] = Array.from({ length: hh }, (_, y) => Array.from({ length: w }, (_, x) => { const sx = (x - dx + w) % w, sy = (y - dy + hh) % hh; return src[sy][sx]; }).join(''));
  changed();
}
// P: save, then play in the room last opened in the Room editor (the game's title if none).
async function play() {
  const room = lastRoom();
  etrack('play', { room: room || '' });
  const ok = await openPlay(room ? `../?playtest=${room}` : '../', dirty ? () => save() : null);
  if (!ok) toast('Fix the problems first (see Checks).');
}
addEventListener('keydown', e => {
  if (isPlayKey(e)) { e.preventDefault(); play(); return; }
  if (e.target.closest('input, textarea, select, dialog')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); undoRedo(e.shiftKey); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); undoRedo(true); return; }
  if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); save(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || !name) return;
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
  if (k === ',' || k === '<') { frame = (frame - 1 + spr().frames.length) % spr().frames.length; renderFrames(); draw(); }
  if (k === '.' || k === '>') { frame = (frame + 1) % spr().frames.length; renderFrames(); draw(); }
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
    return h('div', { class: 'item ae-drawing' + (n === name ? ' on' : ''), onclick: () => select(n), title: `${s.frames[0][0].length} x ${s.frames[0].length}` },
      h('span', { class: 'ae-drawing-thumb' }, c),
      h('span', { class: 'ae-drawing-meta' }, h('span', { class: 'ae-drawing-name' }, n), badges.length ? h('span', { class: 'ae-drawing-badges' }, ...badges) : ''));
  }));
}
// Whole pixels for small drawings, shrunk to fit for big ones.
const thumbScale = (c, px) => { const m = Math.max(c.width, c.height); return m <= px ? Math.max(1, Math.floor(px / m)) : px / m; };
// One frame of a sprite as a crisp thumbnail whose longest side is about px pixels.
function thumb(sprite, px = 48) {
  const c = frameCanvas(sprite, 0), k = thumbScale(c, px);
  c.style.width = `${c.width * k}px`; c.style.height = `${c.height * k}px`;
  return c;
}
// Where a drawing is used: short labels for the list.
function uses(n) {
  const out = [];
  for (const [gl, f] of Object.entries(data.foes)) if (f.sprite === n) out.push(f.boss ? `boss ${gl}` : `enemy ${gl}`);
  if (data.blocks[n]) out.push('block');
  if (Object.values(data.reskins).includes(n)) out.push('redraw');
  const rooms = Object.entries(data.scenery || {}).filter(([, sc]) => (sc.items || []).some(it => it.art === n)).map(([id]) => id);
  if (rooms.length) out.push(`in ${rooms.slice(0, 2).join(' ')}${rooms.length > 2 ? '…' : ''}`);
  return out;
}
function renderPalette() {
  if (!name) { $('#pal').replaceChildren(); return; }
  const pal = spr().palette;
  const sw = Object.entries(pal).map(([ch, col]) => h('div', { class: `sw${col ? '' : ' clear'}${ch === colour ? ' on' : ''}`, style: col ? `background:${col}` : '', title: col ? `${ch} ${col}` : 'transparent', onclick: () => { setColour(ch); if (col) $('#col').value = col; } }, ch === '.' ? '' : ch));
  $('#pal').replaceChildren(...sw);
  if (pal[colour]) $('#col').value = pal[colour];
}
function renderFrames() {
  if (!name) { $('#frames').replaceChildren(); return; }
  const s = spr();
  $('#frames').replaceChildren(...s.frames.map((_, i) => {
    const c = frameCanvas(s, i), k = thumbScale(c, 40);
    c.style.width = `${c.width * k}px`; c.style.height = `${c.height * k}px`;
    return h('div', { class: 'fr' + (i === frame ? ' on' : ''), onclick: () => { frame = i; renderFrames(); draw(); } }, c, h('div', {}, String(i + 1)));
  }));
  $('#fps').value = s.fps || 6;
  $('#faces').checked = !!s.facesLeft;
}
function renderSize() { if (!name) return; $('#w').value = W(); $('#h').value = H(); }
function renderUse() {
  const box = $('#foe'), out = [];
  if (!name) { box.replaceChildren(h('div', { class: 'hint' }, 'Pick or make a drawing first.')); return; }
  const sec = (icon, title, tip, ...kids) => out.push(h('div', { class: 'item use' }, h('b', { 'data-icon': icon }, title, tip ? infoTip(tip) : ''), ...kids));
  // Enemy or boss
  const mine = Object.entries(data.foes).filter(([, f]) => f.sprite === name);
  const free = [...'123456789'].filter(gl => !data.foes[gl]);
  sec('skull', 'Enemy or boss', 'Placed in rooms with its number (Room editor › Your enemies). It moves and attacks like one of the game\'s enemies; you pick its name, health and size. Tick Boss for a health bar and up to 999 health.',
    ...mine.map(([gl, f]) => h('div', { class: 'row' }, h('span', {}, `${gl} · ${f.name}`), h('span', { class: 'hint' }, `${f.base}, ${f.hp} hp${f.size > 1 ? `, ${f.size}x big` : ''}${f.boss ? ', boss' : ''}`), h('span', { class: 'grow' }),
      h('button', { onclick: () => editFoe(gl) }, 'Edit'),
      h('button', { class: 'danger', onclick: () => { if (confirm(`Remove enemy ${gl} (${f.name})? Rooms that still place it will fail the checks until you erase it there.`)) { delete data.foes[gl]; setDirty(true); renderUse(); renderList(); } } }, 'Remove'))),
    mine.length ? '' : free.length ? h('button', { class: 'primary', onclick: () => editFoe(free[0], true) }, 'Make it an enemy or boss') : h('div', { class: 'hint' }, 'All nine enemy slots (1-9) are in use.'));
  // Block
  const blk = data.blocks[name];
  const baseSel = h('select', { onchange: e => { data.blocks[name].base = e.target.value; setDirty(true); } }, Object.entries(BLOCK_BASES).map(([b, label]) => h('option', { value: b, selected: blk && blk.base === b }, label)));
  sec('tiles', 'Block', 'A block is painted in rooms with the Room editor (Your blocks). It looks like your drawing and behaves like the tile you pick here.',
    blk ? h('div', { class: 'row' }, h('label', {}, 'Acts like'), baseSel) : h('button', { onclick: () => { data.blocks[name] = { art: name, base: '#' }; setDirty(true); renderUse(); renderList(); } }, 'Make it a block'),
    blk ? h('div', { class: 'row' }, h('span', { class: 'grow' }), h('button', { class: 'danger', onclick: () => { if (blockUsed(name) && !confirm('Rooms use this block: they go back to plain tiles. Remove?')) return; delete data.blocks[name]; setDirty(true); renderUse(); renderList(); } }, 'Not a block')) : '',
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
    h('div', { class: 'row' }, pick, h('button', { onclick: () => {
      const k = pick.value; if (!k) return toast('Pick what to replace first.');
      if (data.reskins[k] && data.reskins[k] !== name && !confirm(`${k} is already replaced by "${data.reskins[k]}". Use "${name}" instead?`)) return;
      data.reskins[k] = name; setDirty(true); renderUse(); renderList();
      toast(`Saved, the game shows "${name}" in place of ${k} (in the Works).`, 4000);
    } }, 'Replace')), info);
  sec('building', 'Room art', 'Buildings, moons, machines, signs, anything: place it on a room\'s sky, back or front layer with the Room editor › Art layers. No setting needed here.', h('a', { href: 'rooms.html#mode=art', 'data-icon': 'layers' }, 'Room editor › Art layers'));
  box.replaceChildren(...out);
}
const blockUsed = n => Object.values(data.scenery || {}).some(sc => Object.values(sc.tiles || {}).includes(n));
let GAME_GROUPS = {};
const sizeOf = k => { const s = GAME[k]; return s ? `${s.frames[0][0].length}x${s.frames[0].length}` : '?'; };
function editFoe(gl, fresh) {
  const f = fresh ? { name: name[0].toUpperCase() + name.slice(1).replace(/_/g, ' '), base: 'crawler', hp: 3, sprite: name, size: 1, boss: spr().kind === 'boss' } : { size: 1, ...data.foes[gl] };
  if (fresh && f.boss) f.hp = 60;
  const dlg = $('#dlg');
  const nm = h('input', { value: f.name, style: 'width:220px' });
  const base = h('select', {}, Object.keys(BEHAVIOURS).map(b => h('option', { value: b, selected: b === f.base }, b)));
  const desc = h('div', { class: 'hint', style: 'max-width:420px;min-height:34px' }, BEHAVIOURS[f.base]);
  base.onchange = () => { desc.textContent = BEHAVIOURS[base.value]; air.checked = AIR.has(base.value); };
  const hp = h('input', { type: 'number', min: 1, max: 999, value: f.hp });
  const air = h('input', { type: 'checkbox' }); air.checked = f.air ?? AIR.has(f.base);
  const boss = h('input', { type: 'checkbox' }); boss.checked = !!f.boss;
  const size = h('select', {}, [1, 2, 3, 4].map(n => h('option', { value: n, selected: n === (f.size || 1) }, n === 1 ? '1x (as drawn)' : `${n}x bigger`)));
  const look = h('select', {}, Object.keys(data.sprites).sort().map(n => h('option', { value: n, selected: n === f.sprite }, n)));
  const slot = h('select', {}, [...'123456789'].filter(x => x === gl || !data.foes[x]).map(x => h('option', { value: x, selected: x === gl }, x)));
  dlg.replaceChildren(h('h3', {}, fresh ? 'New enemy' : `Enemy ${gl}`),
    h('div', { class: 'row' }, h('label', {}, 'Name'), nm, infoTip('a boss shows it on its health bar')),
    h('div', { class: 'row' }, h('label', {}, 'Number'), slot, infoTip('the key used to place it in rooms')),
    h('div', { class: 'row' }, h('label', {}, 'Behaves'), base), desc,
    h('div', { class: 'row' }, h('label', {}, 'Health'), hp, infoTip('a sword hit does 1; the Salvager has 2, the Piston 5, the Choir 7; a boss 40-150')),
    h('div', { class: 'row' }, h('label', {}, 'Size'), size, infoTip('scales the drawing and its body; leave room around it')),
    h('div', { class: 'row' }, h('label', {}, 'Boss'), boss, infoTip('a health bar with its name while it is on screen; up to 999 health')),
    h('div', { class: 'row' }, h('label', {}, 'Floats'), air, infoTip('drawn centred in its tile, not standing on the floor')),
    h('div', { class: 'row' }, h('label', {}, 'Looks'), look),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => {
      const keep = fresh ? {} : data.foes[gl] || {};
      if (!fresh && slot.value !== gl) delete data.foes[gl];
      const top = boss.checked ? 999 : 99;
      data.foes[slot.value] = { name: nm.value.trim() || 'Enemy', base: base.value, hp: Math.max(1, Math.min(top, Math.round(+hp.value) || 3)), sprite: look.value, air: air.checked, size: +size.value, boss: boss.checked || undefined, ...(keep.speed != null ? { speed: keep.speed } : {}), ...(keep.damage != null ? { damage: keep.damage } : {}) };
      if (+hp.value > top) toast(`Health capped at ${top} (tick Boss for up to 999).`, 4000);
      setDirty(true); dlg.close(); renderUse(); renderList();
      toast(`Enemy ${slot.value} ready: Save, then place it in the Room editor.`);
    } }, 'OK'), h('button', { onclick: () => dlg.close() }, 'Cancel')));
  dlg.showModal();
}

// --- animation preview -------------------------------------------------------------------------
const an = $('#anim'), ag = an.getContext('2d');
let animStart = performance.now();
function animLoop(t) {
  requestAnimationFrame(animLoop);
  ag.fillStyle = '#14121b'; ag.fillRect(0, 0, an.width, an.height);
  ag.fillStyle = '#2c2840'; ag.fillRect(0, an.height - 16, an.width, 16);
  ag.fillStyle = '#6d6488'; ag.fillRect(0, an.height - 16, an.width, 2);
  if (!name) return;
  const s = spr(), i = Math.floor((t - animStart) / 1000 * (s.fps || 6)) % s.frames.length;
  const img = frameCanvas(s, i), fitK = Math.min((an.width - 8) / img.width, (an.height - 24) / img.height), k = fitK >= 1 ? Math.min(4, Math.floor(fitK)) : fitK;
  ag.imageSmoothingEnabled = false;
  ag.drawImage(img, Math.round((an.width - img.width * k) / 2), Math.round(an.height - 16 - img.height * k), Math.round(img.width * k), Math.round(img.height * k));
  ag.fillStyle = '#8a8296'; ag.font = '10px monospace'; ag.fillText(`${k >= 1 ? k : k.toFixed(2)}x · frame ${i + 1}`, 4, 12);
}
requestAnimationFrame(animLoop);

// --- sprites: new, copy, rename, delete, resize ------------------------------------------------
function select(n) {
  name = n; frame = 0;
  if (n) rememberRecent({ type: 'drawing', id: n });
  const keys = n ? Object.keys(spr().palette).filter(c => c !== '.') : [];
  colour = keys[0] || '.';
  location.hash = n ? `sprite=${n}` : '';
  renderList(); renderPalette(); renderFrames(); renderSize(); renderUse(); fit(); draw();
}
function askName(def) {
  const n = (prompt('Name (lower case letters, digits, _):', def) || '').trim().toLowerCase();
  if (!n) return null;
  if (!NAME_RE.test(n)) { toast('Use lower case letters, digits and _, starting with a letter.'); return null; }
  if (data.sprites[n]) { toast(`"${n}" already exists.`); return null; }
  return n;
}
function uniqueName(base) { let n = base, i = 2; while (data.sprites[n]) n = `${base}_${i++}`; return n; }
function addSprite(n, s) { data.sprites[n] = s; setDirty(true); select(n); }
function resizeSprite() {
  const w = Math.max(1, Math.min(MAXPX, +$('#w').value | 0)), hh = Math.max(1, Math.min(MAXPX, +$('#h').value | 0));
  if (w === W() && hh === H()) return;
  snapshot();
  const anchor = $('#anchor').value, ow = W(), oh = H();
  const dx = anchor === 'topleft' ? 0 : Math.floor((w - ow) / 2), dy = anchor === 'topleft' ? 0 : anchor === 'bottom' ? hh - oh : Math.floor((hh - oh) / 2);
  spr().frames = spr().frames.map(f => Array.from({ length: hh }, (_, y) => Array.from({ length: w }, (_, x) => (f[y - dy] && f[y - dy][x - dx]) || '.').join('')));
  changed(); renderSize(); fit(); draw();
}
function frameOp(op) {
  const fr = spr().frames;
  snapshot();
  if (op === 'add') { fr.splice(frame + 1, 0, blank(W(), H())); frame++; }
  if (op === 'dup') { fr.splice(frame + 1, 0, fr[frame].slice()); frame++; }
  if (op === 'del') { if (fr.length < 2) return toast('A drawing needs at least one frame.'); fr.splice(frame, 1); frame = Math.min(frame, fr.length - 1); }
  if (op === 'left' && frame > 0) { [fr[frame - 1], fr[frame]] = [fr[frame], fr[frame - 1]]; frame--; }
  if (op === 'right' && frame < fr.length - 1) { [fr[frame + 1], fr[frame]] = [fr[frame], fr[frame + 1]]; frame++; }
  if (op === 'flipH') fr[frame] = fr[frame].map(r => [...r].reverse().join(''));
  if (op === 'flipV') fr[frame] = fr[frame].slice().reverse();
  if (op === 'clear') fr[frame] = blank(W(), H());
  changed();
}
function addColour() {
  const pal = spr().palette, ch = [...CHARS].find(c => !(c in pal));
  if (!ch) return toast('The palette is full (62 colours).');
  snapshot(); pal[ch] = $('#col').value; colour = ch; changed();
}
function changeColour(e) {
  const pal = spr().palette;
  if (!pal[colour]) return;
  snapshot(); pal[colour] = e.target.value; changed();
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
function snippet(n, s) {
  const pal = Object.entries(s.palette).map(([k, v]) => `${JSON.stringify(k)}: ${v ? JSON.stringify(v) : 'null'}`).join(', ');
  const frames = s.frames.map(f => `      [\n${f.map(r => `        ${JSON.stringify(r)},`).join('\n')}\n      ]`).join(',\n');
  return `// ${n}: made with the JUMP art editor (editor/sprites.html)\nObject.assign(window.SPRITES, {\n  ${n}: {\n    palette: { ${pal} },\n    frames: [\n${frames}\n    ],\n  },\n});\n`;
}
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
      h('button', { onclick: () => { close(); importJson(); } }, 'A .json file (one character, or the editor data) → drawings, enemies and blocks')),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: close }, 'Close')));
  dlg.showModal();
}
async function importJson() {
  const text = await pickFile('.json,application/json');
  if (!text) return;
  let d; try { d = JSON.parse(text); } catch (e) { return toast(`Not JSON: ${e.message}`); }
  const sprites = d.sprites || (d.frames ? { imported: d } : d), foes = d.sprites ? d.foes || {} : {};
  if (d.sprites) { for (const [k, b] of Object.entries(d.blocks || {})) if (!data.blocks[k] && d.sprites[k]) data.blocks[k] = b; for (const [k, v] of Object.entries(d.reskins || {})) if (!data.reskins[k]) data.reskins[k] = v; }
  let n = 0;
  for (const [k, s] of Object.entries(sprites)) {
    if (!s || !Array.isArray(s.frames) || !s.palette || !s.frames.length) continue;
    const nm = uniqueName(NAME_RE.test(k) ? k : 'imported');
    data.sprites[nm] = { palette: s.palette, frames: s.frames, fps: s.fps, facesLeft: s.facesLeft, kind: s.kind }; n++;
  }
  for (const [gl, f] of Object.entries(foes)) if (/^[1-9]$/.test(gl) && !data.foes[gl]) data.foes[gl] = f;
  if (!n) return toast('No drawings found in that file.');
  setDirty(true); select(Object.keys(data.sprites).sort().pop());
  toast(`Imported ${n} drawing${n > 1 ? 's' : ''}.`);
}
async function importPng() {
  const url = await pickFile('image/png,image/gif,image/webp', 'url');
  if (!url) return;
  const img = new Image();
  await new Promise(r => { img.onload = r; img.src = url; });
  if (img.width > MAXPX * 16 || img.height > MAXPX) return toast(`Too big: at most ${MAXPX} pixels high (use a 1x image, not an upscaled one).`);
  if (img.width * img.height > 300000 && !confirm(`${img.width} x ${img.height} is a big image: the editor stores every pixel. Go on?`)) return;
  const guess = img.width % img.height === 0 ? img.width / img.height : 1;
  const nf = Math.max(1, Math.min(16, +(prompt('How many frames side by side?', String(guess)) || 1) | 0));
  const fw = Math.floor(img.width / nf);
  if (fw > MAXPX) return toast(`Each frame may be at most ${MAXPX} pixels wide.`);
  const c = h('canvas', { width: img.width, height: img.height }), cg = c.getContext('2d');
  cg.drawImage(img, 0, 0);
  const px = cg.getImageData(0, 0, img.width, img.height).data;
  const palette = { '.': null }, of = {};
  const chars = [...CHARS];
  let over = false;
  const frames = [];
  for (let f = 0; f < nf; f++) {
    const fr = [];
    for (let y = 0; y < img.height; y++) {
      let row = '';
      for (let x = f * fw; x < (f + 1) * fw; x++) {
        const i = (y * img.width + x) * 4;
        if (px[i + 3] < 128) { row += '.'; continue; }
        const hex = '#' + [px[i], px[i + 1], px[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('');
        if (!of[hex]) { if (!chars.length) { over = true; row += '.'; continue; } of[hex] = chars.shift(); palette[of[hex]] = hex; }
        row += of[hex];
      }
      fr.push(row);
    }
    frames.push(fr);
  }
  const nm = askName('imported') || uniqueName('imported');
  addSprite(nm, { palette, frames, fps: 6 });
  if (over) toast('More than 62 colours: the extra ones became transparent.');
}

// --- save ------------------------------------------------------------------------------------
function showResult(r, okText) {
  $('#msg').replaceChildren(...(r.ok ? [h('span', { class: 'ok' }, okText)] : (r.errors || ['failed']).slice(0, 30).map(e => h('div', { class: 'err' }, e))));
}
async function save(isAuto) {
  const mark = edits;
  $('#msg').textContent = isAuto ? 'Auto-saving…' : 'Saving…';
  const latest = await loadData(), got = adoptNew(latest);
  const sections = { sprites: data.sprites, foes: data.foes, blocks: data.blocks, reskins: data.reskins };
  if (Object.keys(renamed).length) {
    // Renamed drawings: the room art layers (the Room editor's) follow, from the newest saved data.
    for (const sc of Object.values(latest.scenery || {})) for (const it of sc.items || []) if (renamed[it.art]) it.art = renamed[it.art];
    sections.scenery = latest.scenery;
  }
  const r = await saveSections(sections);
  etrack('save', { auto: !!isAuto, ok: !!r.ok, errors: (r.errors || []).length, first: r.ok ? undefined : String((r.errors || [])[0] || '').slice(0, 120) });
  showResult(r, isAuto ? `Auto-saved into the game at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. In the Room editor, ↻ Newest gets new drawings.` : 'Saved into the game. Reload the Room editor to use new enemies, blocks and drawings there.');
  if (got) renderList();
  if (r.ok) { setDirty(edits !== mark); gone.clear(); for (const k of Object.keys(renamed)) delete renamed[k]; data.scenery = sections.scenery || data.scenery; renderList(); if (!isAuto) toast('Saved.'); }
  else $('#state').innerHTML = '<span style="color:var(--red)">● not saved: see Checks</span>';
  return r.ok;
}
function help() {
  const rows = [['Left drag', 'paint'], ['Right drag', 'erase (transparent)'], ['Alt + click', 'pick a colour'], ['Wheel', 'zoom'], ['Space + drag, middle drag', 'pan'],
    ['B E F L O R C V I', 'pencil, eraser, bucket, line, box, filled rect, circle, filled circle, pick'], ['[ and ]', 'smaller / bigger brush'], ['M', 'mirror (paint both halves)'], ['Arrows', 'shift the frame one pixel'], [', and .', 'previous / next frame'],
    ['1-9', 'the first nine colours'], ['G, 0', 'grid, fit'], ['Ctrl+Z / Ctrl+Y', 'undo / redo'], ['Ctrl+S', 'save'], ['P', 'play: saves, then opens the game in the room last opened in the Room editor']];
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, 'Art editor'),
    h('table', { class: 'help' }, rows.map(([a, b]) => h('tr', {}, h('td', {}, h('span', { class: 'kbd' }, a)), h('td', {}, b)))),
    h('p', { class: 'hint', style: 'max-width:540px' }, 'Draw anything up to 512 x 512: characters, enemies, bosses, blocks, buildings, moons, weapons. "Use it in the game" on the right turns a drawing into an enemy or boss (placed in rooms with its number), a block (painted in rooms), or the new look of a game sprite or enemy. Pictures for the background and foreground are placed with the Room editor › Art layers. Draw ground enemies standing on the bottom row and facing right (or tick "drawn facing left"). Save writes everything into the game (js/works/custom-data.js); Export gives a PNG sheet, JSON, or a js/sprites*.js file.'),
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
  const copy = JSON.parse(JSON.stringify({ palette: s.palette, frames: s.frames, fps: s.fps || 6 }));
  // A game enemy's last frame is its white hit flash: custom enemies blink instead, so drop it.
  const last = copy.frames[copy.frames.length - 1];
  const flash = copy.frames.length > 1 && last.join('').split('').filter(c => copy.palette[c]).every(c => /^#fff(fff)?$/i.test(copy.palette[c]));
  if (flash) copy.frames.pop();
  addSprite(uniqueName(k.replace(/^wk_|^en_|^ch_/, 'my_')), copy);
  if (flash) toast('Copied without its last frame (the white hit flash): the game blinks a hit enemy instead.', 5000);
}
function spritePickerDialog() {
  const dlg = $('#dlg');
  const search = h('input', { type: 'search', class: 'ae-picker-search', placeholder: 'Search game sprites…', 'aria-label': 'Search game sprites', title: 'Filter the game sprites by name', autocomplete: 'off', spellcheck: 'false' });
  const count = h('span', { class: 'hint' });
  const results = h('div', { class: 'ae-picker-results' });
  const card = k => h('button', { class: 'ae-sprite-card', type: 'button', title: `${k} · ${sizeOf(k)}`, 'aria-label': `Copy ${k}`, onclick: () => { dlg.close(); copyGameSprite(k); } },
    h('span', { class: 'ae-sprite-thumb' }, thumb(GAME[k], 48)),
    h('span', { class: 'ae-sprite-name' }, k),
    h('span', { class: 'ae-sprite-size' }, sizeOf(k)));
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
  $('#tools').replaceChildren(...TOOLS.map(([t, nm, key]) => h('button', { class: 'tool ic', 'data-t': t, 'data-icon': TOOL_ICON[t], title: `${nm} (${key})`, onclick: () => setTool(t) }, nm)));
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
  $('#drawsearch').addEventListener('input', e => { drawSearch = e.target.value; renderList(); });
  $('#new').onclick = newDialog;
  $('#dup').onclick = () => { if (!name) return; const n = askName(uniqueName(name)); if (n) addSprite(n, JSON.parse(JSON.stringify(spr()))); };
  $('#rename').onclick = () => {
    if (!name) return;
    const n = askName(name); if (!n) return;
    data.sprites[n] = spr(); delete data.sprites[name];
    for (const f of Object.values(data.foes)) if (f.sprite === name) f.sprite = n;
    if (data.blocks[name]) { data.blocks[n] = { ...data.blocks[name], art: n }; delete data.blocks[name]; }
    for (const k of Object.keys(data.reskins)) if (data.reskins[k] === name) data.reskins[k] = n;
    for (const [from, to] of Object.entries(renamed)) if (to === name) renamed[from] = n;
    renamed[name] = n; gone.add(name); gone.delete(n);
    hist[n] = hist[name]; delete hist[name];
    setDirty(true); select(n);
  };
  $('#del').onclick = () => {
    if (!name) return;
    const used = Object.entries(data.foes).filter(([, f]) => f.sprite === name);
    if (used.length) return toast(`Enemy ${used.map(u => u[0]).join(', ')} uses it: remove the enemy first.`);
    const where = uses(name).filter(u => u.startsWith('in '));
    if (where.length) return toast(`Rooms show it (${where.join(', ')}): remove it there with the Room editor › Art layers first.`, 5000);
    if (blockUsed(name)) return toast('Rooms are painted with this block: paint them over first, or untick "block" to keep the rooms plain.', 5000);
    if (!confirm(`Delete "${name}"?`)) return;
    delete data.blocks[name];
    for (const k of Object.keys(data.reskins)) if (data.reskins[k] === name) delete data.reskins[k];
    gone.add(name); delete data.sprites[name]; setDirty(true); select(Object.keys(data.sprites).sort()[0] || null);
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
  $('#fps').onchange = e => { if (!name) return; spr().fps = Math.max(1, Math.min(30, +e.target.value | 0)); setDirty(true); };
  $('#faces').onchange = e => { if (!name) return; spr().facesLeft = e.target.checked || undefined; setDirty(true); };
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
  const want = /sprite=([a-z0-9_]+)/.exec(location.hash);
  select(want && data.sprites[want[1]] ? want[1] : Object.keys(data.sprites).sort()[0] || null);
}
boot();
