// JUMP developer tool: the character editor. Pixel art with palettes and animation frames in the
// game's sprite format (js/sprites*.js), saved into js/works/custom-data.js; any character can become a
// new enemy type (a digit glyph 1-9 placed with the room editor) that borrows a proven behaviour.
import { $, h, toast, download, downloadUrl, pickFile, loadData, saveSections, serverUp, loadGameSprites, frameCanvas, BEHAVIOURS, EMPTY } from './common.js';

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const MAXPX = 64;
const NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;
const AIR = new Set(['sentry', 'pod', 'drifter']);
let data = EMPTY(), GAME = {};
let name = null, frame = 0, colour = 'a', tool = 'pencil', mirror = false, onion = true, showGrid = true, dirty = false;
const hist = {}; // per sprite: { undo: [json], redo: [json] }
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
function newSprite() { return { palette: { '.': null, a: '#1b1724', b: '#e8dcc0', c: '#d39953', d: '#e0614b' }, frames: [blank(14, 12)], fps: 6 }; }
function setDirty(v) { dirty = v; $('#state').innerHTML = v ? '<span style="color:var(--gold)">● unsaved changes</span>' : '<span style="color:var(--green)">saved</span>'; }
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
  view.zoom = Math.max(2, Math.floor(Math.min((r.width - 60) / W(), (r.height - 60) / H())));
  view.x = Math.round((r.width - W() * view.zoom) / 2); view.y = Math.round((r.height - H() * view.zoom) / 2);
}
const toPx = (mx, my) => [Math.floor((mx - view.x) / view.zoom), Math.floor((my - view.y) / view.zoom)];
let raf = 0;
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawNow(); }); }
function drawNow() {
  const d = devicePixelRatio;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#08070c'; g.fillRect(0, 0, cv.width, cv.height);
  if (!name) return;
  const z = view.zoom * d, ox = view.x * d, oy = view.y * d, w = W(), hh = H();
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { g.fillStyle = (x + y) % 2 ? '#4a4656' : '#3f3b4b'; g.fillRect(ox + x * z, oy + y * z, z, z); }
  const pal = spr().palette;
  if (onion && spr().frames.length > 1) {
    const prev = (frame - 1 + spr().frames.length) % spr().frames.length;
    g.globalAlpha = .25;
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const c = pal[getPx(x, y, prev)]; if (c) { g.fillStyle = c; g.fillRect(ox + x * z, oy + y * z, z, z); } }
    g.globalAlpha = 1;
  }
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const c = pal[getPx(x, y)]; if (c) { g.fillStyle = c; g.fillRect(ox + x * z, oy + y * z, z, z); } }
  const pv = preview();
  if (pv) { g.fillStyle = pal[drag.ch] || '#00000000'; g.globalAlpha = drag.ch === '.' ? 1 : .8; for (const [x, y] of pv) { if (drag.ch === '.') { g.fillStyle = '#e0614b80'; } g.fillRect(ox + x * z, oy + y * z, z, z); } g.globalAlpha = 1; }
  if (showGrid && z >= 8) {
    g.strokeStyle = '#ffffff14'; g.lineWidth = 1; g.beginPath();
    for (let x = 0; x <= w; x++) { g.moveTo(ox + x * z + .5, oy); g.lineTo(ox + x * z + .5, oy + hh * z); }
    for (let y = 0; y <= hh; y++) { g.moveTo(ox, oy + y * z + .5); g.lineTo(ox + w * z, oy + y * z + .5); }
    g.stroke();
  }
  g.strokeStyle = '#f2c46d60'; g.strokeRect(ox - .5, oy - .5, w * z + 1, hh * z + 1);
  if (mirror) { g.strokeStyle = '#7fb8e880'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(ox + w * z / 2, oy - 8); g.lineTo(ox + w * z / 2, oy + hh * z + 8); g.stroke(); g.setLineDash([]); }
  if (hover && hover[0] >= 0 && hover[1] >= 0 && hover[0] < w && hover[1] < hh) { g.strokeStyle = '#f2c46d'; g.lineWidth = 2; g.strokeRect(ox + hover[0] * z + 1, oy + hover[1] * z + 1, z - 2, z - 2); }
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
function preview() {
  if (!drag || !drag.start || !hover) return null;
  if (drag.tool === 'line') return lineCells(...drag.start, ...hover);
  if (drag.tool === 'rect') return rectCells(...drag.start, ...hover, false);
  if (drag.tool === 'frect') return rectCells(...drag.start, ...hover, true);
  return null;
}
function flood(x, y, ch) {
  const from = getPx(x, y);
  if (from === undefined || from === ch) return;
  const st = [[x, y]];
  while (st.length) {
    const [a, b] = st.pop();
    if (getPx(a, b) !== from) continue;
    setPx(a, b, ch);
    st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
  }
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
  if (tool === 'pencil' || tool === 'erase') put(x, y, ch);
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
  else if (drag && (drag.tool === 'pencil' || drag.tool === 'erase')) { for (const [x, y] of lineCells(...drag.last, ...hover)) put(x, y, drag.ch); drag.last = hover; }
  draw();
});
cv.addEventListener('pointerup', () => {
  if (drag && !drag.pan) { const pv = preview(); if (pv) for (const [x, y] of pv) put(x, y, drag.ch); changed(); }
  drag = null; draw();
});
cv.addEventListener('pointerleave', () => { hover = null; draw(); });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  const z = Math.max(1, Math.min(64, view.zoom + (e.deltaY < 0 ? Math.max(1, view.zoom >> 2) : -Math.max(1, view.zoom >> 2))));
  view.x = Math.round(mx - (mx - view.x) * z / view.zoom); view.y = Math.round(my - (my - view.y) * z / view.zoom); view.zoom = z;
  draw();
}, { passive: false });

const TOOLS = [['pencil', 'Pencil', 'B'], ['erase', 'Eraser', 'E'], ['fill', 'Bucket', 'F'], ['line', 'Line', 'L'], ['rect', 'Box', 'O'], ['frect', 'Fill rect', 'R'], ['pick', 'Pick', 'I']];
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
addEventListener('keydown', e => {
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
  if (k === 'm') { mirror = !mirror; $('#mirror').checked = mirror; draw(); }
  if (k === 'g') { showGrid = !showGrid; $('#grid').checked = showGrid; draw(); }
  if (k === '0') { fit(); draw(); }
  if (k === ',' || k === '<') { frame = (frame - 1 + spr().frames.length) % spr().frames.length; renderFrames(); draw(); }
  if (k === '.' || k === '>') { frame = (frame + 1) % spr().frames.length; renderFrames(); draw(); }
  if (/^[1-9]$/.test(k)) { const keys = Object.keys(spr().palette).filter(c => c !== '.'); if (keys[+k - 1]) setColour(keys[+k - 1]); }
});
addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; });
addEventListener('resize', resize);
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

// --- panels ----------------------------------------------------------------------------------
function renderList() {
  const names = Object.keys(data.sprites).sort();
  $('#list').replaceChildren(...(names.length ? names.map(n => {
    const s = data.sprites[n], c = frameCanvas(s, 0), k = Math.max(1, Math.floor(28 / Math.max(c.width, c.height)));
    c.style.width = `${c.width * k}px`; c.style.height = `${c.height * k}px`;
    const foe = Object.entries(data.foes).find(([, f]) => f.sprite === n);
    return h('div', { class: 'item' + (n === name ? ' on' : ''), onclick: () => select(n) }, c, h('span', {}, n), foe ? h('span', { class: 'badge' }, `enemy ${foe[0]}`) : '');
  }) : [h('div', { class: 'hint' }, 'No characters yet: + New, or copy one of the game\'s.')]));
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
    const c = frameCanvas(s, i), k = Math.max(1, Math.floor(40 / Math.max(c.width, c.height)));
    c.style.width = `${c.width * k}px`; c.style.height = `${c.height * k}px`;
    return h('div', { class: 'fr' + (i === frame ? ' on' : ''), onclick: () => { frame = i; renderFrames(); draw(); } }, c, h('div', {}, String(i + 1)));
  }));
  $('#fps').value = s.fps || 6;
  $('#faces').checked = !!s.facesLeft;
}
function renderSize() { if (!name) return; $('#w').value = W(); $('#h').value = H(); }
function renderFoe() {
  const out = [];
  const glyphs = '123456789';
  const mine = Object.entries(data.foes).filter(([, f]) => f.sprite === name);
  for (const [gl, f] of Object.entries(data.foes).sort()) {
    out.push(h('div', { class: 'item' },
      h('div', { class: 'row' }, h('b', {}, `${gl} · ${f.name}`), h('span', { class: 'hint' }, `${f.base}, ${f.hp} hp, looks like ${f.sprite}`), h('span', { class: 'grow' }),
        h('button', { onclick: () => editFoe(gl) }, 'Edit'),
        h('button', { class: 'danger', onclick: () => { if (confirm(`Remove enemy ${gl} (${f.name})? Rooms that still place it will fail the checks until you erase it there.`)) { delete data.foes[gl]; setDirty(true); renderFoe(); renderList(); } } }, 'Remove'))));
  }
  if (name && !mine.length) {
    const free = [...glyphs].filter(gl => !data.foes[gl]);
    if (free.length) out.push(h('button', { class: 'primary', onclick: () => editFoe(free[0], true) }, `Make "${name}" an enemy`));
    else out.push(h('div', { class: 'hint' }, 'All nine enemy slots (1-9) are in use.'));
  }
  out.push(h('div', { class: 'hint' }, 'An enemy is placed in rooms with its number (the Room editor lists it under "Your enemies"). It borrows the movement and attacks of one of the game\'s enemies.'));
  $('#foe').replaceChildren(...out);
}
function editFoe(gl, fresh) {
  const f = fresh ? { name: name[0].toUpperCase() + name.slice(1).replace(/_/g, ' '), base: 'crawler', hp: 3, sprite: name } : { ...data.foes[gl] };
  const dlg = $('#dlg');
  const nm = h('input', { value: f.name, style: 'width:220px' });
  const base = h('select', {}, Object.keys(BEHAVIOURS).map(b => h('option', { value: b, selected: b === f.base }, b)));
  const desc = h('div', { class: 'hint', style: 'max-width:420px;min-height:34px' }, BEHAVIOURS[f.base]);
  base.onchange = () => { desc.textContent = BEHAVIOURS[base.value]; air.checked = AIR.has(base.value); };
  const hp = h('input', { type: 'number', min: 1, max: 99, value: f.hp });
  const air = h('input', { type: 'checkbox' }); air.checked = f.air ?? AIR.has(f.base);
  const look = h('select', {}, Object.keys(data.sprites).sort().map(n => h('option', { value: n, selected: n === f.sprite }, n)));
  const slot = h('select', {}, [...'123456789'].filter(x => x === gl || !data.foes[x]).map(x => h('option', { value: x, selected: x === gl }, x)));
  dlg.replaceChildren(h('h3', {}, fresh ? 'New enemy' : `Enemy ${gl}`),
    h('div', { class: 'row' }, h('label', {}, 'Name'), nm),
    h('div', { class: 'row' }, h('label', {}, 'Number'), slot, h('span', { class: 'hint' }, 'the key used to place it in rooms')),
    h('div', { class: 'row' }, h('label', {}, 'Behaves'), base), desc,
    h('div', { class: 'row' }, h('label', {}, 'Health'), hp, h('span', { class: 'hint' }, 'a sword hit does 1; the Salvager has 2, the Piston 5, the Choir 7')),
    h('div', { class: 'row' }, h('label', {}, 'Floats'), air, h('span', { class: 'hint' }, 'drawn centred in its tile, not standing on the floor')),
    h('div', { class: 'row' }, h('label', {}, 'Looks'), look),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => {
      if (!fresh && slot.value !== gl) delete data.foes[gl];
      data.foes[slot.value] = { name: nm.value.trim() || 'Enemy', base: base.value, hp: Math.max(1, Math.min(99, Math.round(+hp.value) || 3)), sprite: look.value, air: air.checked };
      setDirty(true); dlg.close(); renderFoe(); renderList();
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
  const img = frameCanvas(s, i), k = Math.max(1, Math.min(4, Math.floor(Math.min((an.width - 8) / img.width, (an.height - 24) / img.height))));
  ag.imageSmoothingEnabled = false;
  ag.drawImage(img, (an.width - img.width * k) >> 1, an.height - 16 - img.height * k, img.width * k, img.height * k);
  ag.fillStyle = '#8a8296'; ag.font = '10px monospace'; ag.fillText(`${k}x · frame ${i + 1}`, 4, 12);
}
requestAnimationFrame(animLoop);

// --- sprites: new, copy, rename, delete, resize ------------------------------------------------
function select(n) {
  name = n; frame = 0;
  const keys = n ? Object.keys(spr().palette).filter(c => c !== '.') : [];
  colour = keys[0] || '.';
  location.hash = n ? `sprite=${n}` : '';
  renderList(); renderPalette(); renderFrames(); renderSize(); renderFoe(); fit(); draw();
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
  if (op === 'del') { if (fr.length < 2) return toast('A character needs at least one frame.'); fr.splice(frame, 1); frame = Math.min(frame, fr.length - 1); }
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
  return `// ${n}: made with the JUMP character editor (editor/sprites.html)\nObject.assign(window.SPRITES, {\n  ${n}: {\n    palette: { ${pal} },\n    frames: [\n${frames}\n    ],\n  },\n});\n`;
}
function exportDialog() {
  const dlg = $('#dlg'), close = () => dlg.close();
  const s = name && spr();
  dlg.replaceChildren(h('h3', {}, 'Export'),
    h('div', { class: 'list' },
      name ? h('button', { onclick: () => { downloadUrl(`${name}.png`, sheetCanvas(s, 1).toDataURL()); close(); } }, `${name}.png — frames side by side, 1 pixel = 1 pixel`) : '',
      name ? h('button', { onclick: () => { downloadUrl(`${name}@4x.png`, sheetCanvas(s, 4).toDataURL()); close(); } }, `${name}@4x.png — the same, 4x bigger (to share)`) : '',
      name ? h('button', { onclick: () => { download(`${name}.json`, JSON.stringify({ [name]: s }, null, 1)); close(); } }, `${name}.json — this character`) : '',
      name ? h('button', { onclick: () => { download(`${name}.sprites.js`, snippet(name, s), 'text/javascript'); close(); } }, `${name}.sprites.js — game sprite file (js/sprites*.js format)`) : '',
      h('button', { onclick: async () => { download('jump-editor-data.json', JSON.stringify({ ...(await loadData()), sprites: data.sprites, foes: data.foes }, null, 1)); close(); } }, 'jump-editor-data.json — everything (rooms, characters, enemies)')),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: close }, 'Close')));
  dlg.showModal();
}
function importDialog() {
  const dlg = $('#dlg'), close = () => dlg.close();
  dlg.replaceChildren(h('h3', {}, 'Import'),
    h('div', { class: 'list' },
      h('button', { onclick: () => { close(); importPng(); } }, 'A PNG image (pixel art; frames side by side) → a new character'),
      h('button', { onclick: () => { close(); importJson(); } }, 'A .json file (one character, or the editor data) → characters and enemies')),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { onclick: close }, 'Close')));
  dlg.showModal();
}
async function importJson() {
  const text = await pickFile('.json,application/json');
  if (!text) return;
  let d; try { d = JSON.parse(text); } catch (e) { return toast(`Not JSON: ${e.message}`); }
  const sprites = d.sprites || (d.frames ? { imported: d } : d), foes = d.sprites ? d.foes || {} : {};
  let n = 0;
  for (const [k, s] of Object.entries(sprites)) {
    if (!s || !Array.isArray(s.frames) || !s.palette || !s.frames.length) continue;
    const nm = uniqueName(NAME_RE.test(k) ? k : 'imported');
    data.sprites[nm] = { palette: s.palette, frames: s.frames, fps: s.fps, facesLeft: s.facesLeft }; n++;
  }
  for (const [gl, f] of Object.entries(foes)) if (/^[1-9]$/.test(gl) && !data.foes[gl]) data.foes[gl] = f;
  if (!n) return toast('No characters found in that file.');
  setDirty(true); select(Object.keys(data.sprites).sort().pop());
  toast(`Imported ${n} character${n > 1 ? 's' : ''}.`);
}
async function importPng() {
  const url = await pickFile('image/png,image/gif,image/webp', 'url');
  if (!url) return;
  const img = new Image();
  await new Promise(r => { img.onload = r; img.src = url; });
  if (img.width > MAXPX * 16 || img.height > MAXPX) return toast(`Too big: at most ${MAXPX} pixels high (use a 1x image, not an upscaled one).`);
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
async function save() {
  $('#msg').textContent = 'Saving…';
  const r = await saveSections({ sprites: data.sprites, foes: data.foes });
  showResult(r, 'Saved into the game. New enemies appear in the Room editor (reload it).');
  if (r.ok) { setDirty(false); toast('Saved.'); }
  return r.ok;
}
function help() {
  const rows = [['Left drag', 'paint'], ['Right drag', 'erase (transparent)'], ['Alt + click', 'pick a colour'], ['Wheel', 'zoom'], ['Space + drag, middle drag', 'pan'],
    ['B E F L O R I', 'pencil, eraser, bucket, line, box, filled rect, pick'], ['M', 'mirror (paint both halves)'], ['Arrows', 'shift the frame one pixel'], [', and .', 'previous / next frame'],
    ['1-9', 'the first nine colours'], ['G, 0', 'grid, fit'], ['Ctrl+Z / Ctrl+Y', 'undo / redo'], ['Ctrl+S', 'save']];
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, 'Character editor'),
    h('table', { class: 'help' }, rows.map(([a, b]) => h('tr', {}, h('td', {}, h('span', { class: 'kbd' }, a)), h('td', {}, b)))),
    h('p', { class: 'hint', style: 'max-width:540px' }, 'Characters are stored in the game\'s own sprite format: a palette of letters and rows of text per frame. Draw ground enemies standing on the bottom row and facing right (or tick "drawn facing left"). "Use as an enemy" turns a character into a new enemy type with one of the game\'s proven behaviours; place it in rooms with its number. Save writes everything to js/works/custom-data.js; Export gives a PNG sheet, JSON, or a js/sprites*.js file for the real sprite files.'),
    h('div', { class: 'row' }, h('button', { onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}

// --- boot -----------------------------------------------------------------------------------
async function boot() {
  [data, GAME] = await Promise.all([loadData(), loadGameSprites()]);
  GAME = { ...GAME };
  $('#tools').replaceChildren(...TOOLS.map(([t, nm, key]) => h('button', { class: 'tool', 'data-t': t, title: `${nm} (${key})`, onclick: () => setTool(t) }, nm)));
  setTool('pencil');
  const pick = $('#fromgame');
  const groups = { 'Works foes and people': k => k.startsWith('wk_'), 'Chapter': k => k.startsWith('en_') || k.startsWith('ch_') || k.startsWith('boss_'), 'Hero and others': () => true };
  const seen = new Set();
  pick.replaceChildren(h('option', { value: '' }, 'Copy a game sprite…'), ...Object.entries(groups).map(([label, test]) => h('optgroup', { label }, Object.keys(GAME).filter(k => !seen.has(k) && test(k)).sort().map(k => { seen.add(k); return h('option', { value: k }, k); }))));
  pick.onchange = () => {
    const k = pick.value; pick.value = '';
    if (!k) return;
    const s = GAME[k], w = s.frames[0][0].length, hh = s.frames[0].length;
    if (w > MAXPX || hh > MAXPX) return toast(`${k} is bigger than ${MAXPX} x ${MAXPX}.`);
    const copy = JSON.parse(JSON.stringify({ palette: s.palette, frames: s.frames, fps: s.fps || 6 }));
    // A game enemy's last frame is its white hit flash: custom enemies blink instead, so drop it.
    const last = copy.frames[copy.frames.length - 1];
    const flash = copy.frames.length > 1 && last.join('').split('').filter(c => copy.palette[c]).every(c => /^#fff(fff)?$/i.test(copy.palette[c]));
    if (flash) copy.frames.pop();
    addSprite(uniqueName(k.replace(/^wk_|^en_|^ch_/, 'my_')), copy);
    if (flash) toast('Copied without its last frame (the white hit flash): the game blinks a hit enemy instead.', 5000);
  };
  $('#new').onclick = () => { const n = askName(uniqueName('critter')); if (n) addSprite(n, newSprite()); };
  $('#dup').onclick = () => { if (!name) return; const n = askName(uniqueName(name)); if (n) addSprite(n, JSON.parse(JSON.stringify(spr()))); };
  $('#rename').onclick = () => {
    if (!name) return;
    const n = askName(name); if (!n) return;
    data.sprites[n] = spr(); delete data.sprites[name];
    for (const f of Object.values(data.foes)) if (f.sprite === name) f.sprite = n;
    hist[n] = hist[name]; delete hist[name];
    setDirty(true); select(n);
  };
  $('#del').onclick = () => {
    if (!name) return;
    const used = Object.entries(data.foes).filter(([, f]) => f.sprite === name);
    if (used.length) return toast(`Enemy ${used.map(u => u[0]).join(', ')} uses it: remove the enemy first.`);
    if (!confirm(`Delete "${name}"?`)) return;
    delete data.sprites[name]; setDirty(true); select(Object.keys(data.sprites).sort()[0] || null);
  };
  $('#undo').onclick = () => undoRedo(false);
  $('#redo').onclick = () => undoRedo(true);
  $('#save').onclick = save;
  $('#export').onclick = exportDialog;
  $('#import').onclick = importDialog;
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
  resize();
  const want = /sprite=([a-z0-9_]+)/.exec(location.hash);
  select(want && data.sprites[want[1]] ? want[1] : Object.keys(data.sprites).sort()[0] || null);
}
boot();
