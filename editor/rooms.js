// JUMP developer tool: the room editor. Paint the tile maps of The Unending Works, place foes and
// items, add new rooms to the world grid with their doors, validate with the game's own map checks,
// save into the game and play-test. See editor/README.md.
import { MAPS, DOOR_TABLE } from '../js/works/room-maps.js';
import { RECTS, CW, CH } from '../js/works/layout.js';
import { ROOMS } from '../js/works/rooms.js';
import { $, h, toast, download, pickFile, loadData, saveSections, serverUp, loadGameSprites, frameCanvas, GLYPHS, PARAM_GLYPHS, EMPTY } from './common.js';

const T = 16; // layer pixels per tile
let data = EMPTY();
let SPR = {};
const savedNew = new Set(); // new rooms already in the generated maps (saved)
let cur = null;             // { id, isNew, grid: [[ch]], w, h, cells, hist, redo }
const open = {};            // per-room editing state, kept while switching rooms
let dirty = false;
let brush = '#', tool = 'pencil', brushSize = 1, showGrid = true;
const view = { zoom: 2, x: 0, y: 0 };
let hover = null, drag = null, spaceDown = false, placing = null, flash = null;

const isNewId = id => !!data.rooms[id];
const shippedIds = () => Object.keys(RECTS).filter(id => !data.rooms[id] && !savedNew.has(id));
const allIds = () => [...shippedIds(), ...Object.keys(data.rooms)];
const rectsOf = id => (data.rooms[id] ? data.rooms[id].rects : RECTS[id]) || [];
function boxOf(id) {
  const rs = rectsOf(id);
  const x0 = Math.min(...rs.map(r => r[0])), y0 = Math.min(...rs.map(r => r[1]));
  const x1 = Math.max(...rs.map(r => r[0] + r[2])), y1 = Math.max(...rs.map(r => r[1] + r[3]));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cols: (x1 - x0) * CW, rows: (y1 - y0) * CH };
}
const cellsOf = id => { const b = boxOf(id); return rectsOf(id).map(([x, y, w, hh]) => ({ c0: (x - b.x) * CW, r0: (y - b.y) * CH, c1: (x - b.x + w) * CW - 1, r1: (y - b.y + hh) * CH - 1 })); };
const inCells = (c, r) => cur.cells.some(k => c >= k.c0 && c <= k.c1 && r >= k.r0 && r <= k.r1);

// --- doors -----------------------------------------------------------------------------------
// The same geometry as tools/works/author-works.mjs: the shared wall of two rooms' cell rectangles.
function sharedWall(a, b) {
  for (const ra of rectsOf(a)) for (const rb of rectsOf(b)) {
    const [ax, ay, aw, ah] = ra, [bx, by, bw, bh] = rb;
    if (ax + aw === bx || bx + bw === ax) {
      const y0 = Math.max(ay, by), y1 = Math.min(ay + ah, by + bh);
      if (y1 > y0) return { orient: 'V', line: ax + aw === bx ? bx : ax, aLeft: ax + aw === bx, cells: range(y0, y1) };
    }
    if (ay + ah === by || by + bh === ay) {
      const x0 = Math.max(ax, bx), x1 = Math.min(ax + aw, bx + bw);
      if (x1 > x0) return { orient: 'H', line: ay + ah === by ? by : ay, aTop: ay + ah === by, cells: range(x0, x1) };
    }
  }
  return null;
}
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const neighbours = id => allIds().filter(o => o !== id && sharedWall(id, o));
// Openings of the editor's own doors in room `id`: { to, side, wall, a, b, k (index in data.doors) }.
function editorDoors(id) {
  const out = [];
  (data.doors || []).forEach(([a, b, o = {}], k) => {
    if (a !== id && b !== id) return;
    const w = sharedWall(a, b);
    if (!w) return;
    const size = o.size || 4, bx = boxOf(id), mine = a === id;
    if (w.orient === 'V') {
      const cell = w.cells[o.cell ?? w.cells.length - 1], top = cell * CH + (o.off ?? CH - 5);
      const side = (w.aLeft === mine) ? 'R' : 'L';
      const wall = side === 'R' ? w.line * CW - bx.x * CW - 1 : w.line * CW - bx.x * CW;
      out.push({ to: mine ? b : a, side, wall, a: top - bx.y * CH, b: top - bx.y * CH + size - 1, k, w });
    } else {
      const cell = w.cells[o.cell ?? 0], left = cell * CW + (o.off ?? 13);
      const side = (w.aTop === mine) ? 'B' : 'T';
      const wall = side === 'B' ? w.line * CH - bx.y * CH - 1 : w.line * CH - bx.y * CH;
      out.push({ to: mine ? b : a, side, wall, a: left - bx.x * CW, b: left - bx.x * CW + size - 1, k, w });
    }
  });
  return out;
}
const shippedDoors = id => (DOOR_TABLE[id] || []).filter(d => !(data.doors || []).some(([a, b]) => (a === id && b === d.to) || (b === id && a === d.to)));
const doorsOf = id => [...shippedDoors(id).map(d => ({ ...d, shipped: true })), ...editorDoors(id)];
const isDoorTile = (c, r) => doorsOf(cur.id).some(d => (d.side === 'L' || d.side === 'R') ? c === d.wall && r >= d.a && r <= d.b : r === d.wall && c >= d.a && c <= d.b);

// --- tiles -----------------------------------------------------------------------------------
const ROCK = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H']);
const solidAt = (c, r) => { const ch = cur.grid[r] && cur.grid[r][c]; return ch === undefined || ROCK.has(ch); };
function tri(g, pts, col) { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
function icon(g, ch, x, y) {
  const G = GLYPHS[ch] || {};
  const foe = data.foes[ch];
  const spr = foe ? data.sprites[foe.sprite] : G.sprite && SPR[G.sprite];
  if (spr) {
    const img = frameCanvas(spr, 0), s = Math.min(1, 15 / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * s)), hh = Math.max(1, Math.round(img.height * s));
    g.drawImage(img, x + ((T - w) >> 1), y + (G.air || (foe && foe.air) ? (T - hh) >> 1 : T - hh), w, hh);
    return;
  }
  g.fillStyle = foe ? '#f2c46d' : G.color || '#ccc';
  if (G.group === 'foe' || foe) { g.beginPath(); g.arc(x + 8, y + 8, 6, 0, 7); g.fill(); }
  else g.fillRect(x + 3, y + 3, 10, 10);
  g.fillStyle = '#0d0b12'; g.font = 'bold 10px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(ch, x + 8, y + 8.5);
}
function paintTile(g, ch, x, y, c, r) {
  g.clearRect(x, y, T, T);
  g.fillStyle = ((c / CW | 0) + (r / CH | 0)) % 2 ? '#100e17' : '#0e0c14';
  g.fillRect(x, y, T, T);
  if (ch === undefined) return;
  const edge = (dc, dr) => c === undefined ? false : !solidAt(c + dc, r + dr);
  const rockish = (base, lit) => {
    g.fillStyle = base; g.fillRect(x, y, T, T);
    g.fillStyle = lit;
    if (edge(0, -1)) g.fillRect(x, y, T, 2);
    if (edge(-1, 0)) g.fillRect(x, y, 1, T);
    if (edge(1, 0)) g.fillRect(x + T - 1, y, 1, T);
    if (edge(0, 1)) g.fillRect(x, y + T - 1, T, 1);
  };
  switch (ch) {
    case '.': return;
    case '#': rockish('#2c2840', '#6d6488'); return;
    case 'Y': rockish('#3a3448', '#8a82a0'); g.fillStyle = '#56506a'; g.fillRect(x, y + 5, T, 2); g.fillRect(x, y + 11, T, 2); return;
    case '%': rockish('#4a3c34', '#9a7a5a'); g.fillStyle = '#2a221e'; for (let i = 0; i < 4; i++) g.fillRect(x + 2 + i * 4, y + 5 + (i % 2) * 5, 2, 2); return;
    case 'X': rockish('#2c2840', '#6d6488'); g.strokeStyle = '#c8bca8'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 4, y + 2); g.lineTo(x + 8, y + 8); g.lineTo(x + 6, y + 14); g.moveTo(x + 8, y + 8); g.lineTo(x + 13, y + 10); g.stroke(); return;
    case 'G': g.fillStyle = '#3a2e14'; g.fillRect(x, y, T, T); g.fillStyle = '#d39953'; for (let i = 0; i < 3; i++) g.fillRect(x + 2 + i * 5, y, 2, T); return;
    case 'H': g.fillStyle = '#2a2632'; g.fillRect(x, y, T, T); g.fillStyle = '#6b5f74'; for (let i = 0; i < 4; i++) g.fillRect(x, y + 1 + i * 4, T, 2); return;
    case '=': g.fillStyle = '#b07a40'; g.fillRect(x, y, T, 4); g.fillStyle = '#e0b070'; g.fillRect(x, y, T, 1); g.fillStyle = '#5a3c20'; g.fillRect(x + 2, y + 4, 2, 3); g.fillRect(x + 12, y + 4, 2, 3); return;
    case ':': g.strokeStyle = '#8a6a3a'; g.setLineDash([3, 2]); g.strokeRect(x + 1.5, y + 1.5, T - 3, 3); g.setLineDash([]); return;
    case 'A': g.strokeStyle = '#f2c46d'; g.lineWidth = 2; g.beginPath(); g.arc(x + 8, y + 8, 5, 0, 7); g.stroke(); g.lineWidth = 1; return;
    case '~': g.fillStyle = '#9a2030'; g.fillRect(x, y, T, T); if (c === undefined || cur.grid[r - 1]?.[c] !== '~') { g.fillStyle = '#ff6a20'; g.fillRect(x, y, T, 6); g.fillStyle = '#ffe08a'; g.fillRect(x, y, T, 2); } return;
    case '^': for (let i = 0; i < 2; i++) tri(g, [x + i * 8, y + T, x + i * 8 + 4, y + 3, x + i * 8 + 8, y + T], '#e0614b'); g.fillStyle = '#fff2c0'; g.fillRect(x + 3, y + 4, 2, 2); g.fillRect(x + 11, y + 4, 2, 2); return;
    case 'v': for (let i = 0; i < 2; i++) tri(g, [x + i * 8, y, x + i * 8 + 4, y + T - 3, x + i * 8 + 8, y], '#e0614b'); return;
    case '<': for (let i = 0; i < 2; i++) tri(g, [x + T, y + i * 8, x + 3, y + i * 8 + 4, x + T, y + i * 8 + 8], '#e0614b'); return;
    case '>': for (let i = 0; i < 2; i++) tri(g, [x, y + i * 8, x + T - 3, y + i * 8 + 4, x, y + i * 8 + 8], '#e0614b'); return;
    default: icon(g, ch, x, y);
  }
}
function brushSwatch(ch) {
  const c = h('canvas', { width: T, height: T });
  const g = c.getContext('2d');
  const saved = cur; cur = { grid: [[ch]] };
  paintTile(g, ch, 0, 0, 0, 0);
  cur = saved;
  return c;
}

// --- room state ------------------------------------------------------------------------------
function openRoom(id) {
  if (!open[id]) {
    const src = data.rooms[id] ? data.rooms[id].map : (data.overrides[id] && data.overrides[id].map) || MAPS[id];
    const b = boxOf(id);
    const grid = src ? src.map(l => [...l]) : Array.from({ length: b.rows }, () => Array(b.cols).fill('#'));
    open[id] = { id, grid, w: b.cols, h: b.rows, hist: [], redo: [], view: null };
  }
  cur = open[id];
  cur.isNew = !!data.rooms[id];
  cur.cells = cellsOf(id);
  layer = h('canvas', { width: cur.w * T, height: cur.h * T });
  lg = layer.getContext('2d');
  for (let r = 0; r < cur.h; r++) for (let c = 0; c < cur.w; c++) paintTile(lg, cur.grid[r][c], c * T, r * T, c, r);
  if (cur.view) Object.assign(view, cur.view); else fit();
  location.hash = `room=${id}`;
  refreshUi();
}
let layer = null, lg = null;
function repaint(c, r) {
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    const cc = c + dc, rr = r + dr;
    if (cc >= 0 && rr >= 0 && cc < cur.w && rr < cur.h) paintTile(lg, cur.grid[rr][cc], cc * T, rr * T, cc, rr);
  }
}
function commit() {
  const map = cur.grid.map(l => l.join(''));
  if (cur.isNew) data.rooms[cur.id].map = map;
  else if (map.join('\n') === (MAPS[cur.id] || []).join('\n') && !(data.overrides[cur.id])) return;
  else data.overrides[cur.id] = { ...(data.overrides[cur.id] || {}), map };
  setDirty(true);
  renderParams();
}
function setDirty(v) { dirty = v; $('#state').innerHTML = v ? '<span style="color:var(--gold)">● unsaved changes</span>' : '<span style="color:var(--green)">saved</span>'; }
function snapshot() { cur.hist.push(cur.grid.map(l => l.join(''))); if (cur.hist.length > 200) cur.hist.shift(); cur.redo.length = 0; }
function restore(from, to) {
  if (!from.length) return;
  to.push(cur.grid.map(l => l.join('')));
  const s = from.pop();
  cur.grid = s.map(l => [...l]);
  for (let r = 0; r < cur.h; r++) for (let c = 0; c < cur.w; c++) paintTile(lg, cur.grid[r][c], c * T, r * T, c, r);
  commit(); draw();
}
function setTile(c, r, ch) {
  if (c < 0 || r < 0 || c >= cur.w || r >= cur.h || !inCells(c, r)) return;
  if (cur.grid[r][c] === ch) return;
  cur.grid[r][c] = ch;
  repaint(c, r);
}
function stamp(c, r, ch) {
  const n = GLYPHS[ch] && GLYPHS[ch].group !== 'terrain' && GLYPHS[ch].group !== 'hazard' || data.foes[ch] ? 1 : brushSize;
  for (let dr = 0; dr < n; dr++) for (let dc = 0; dc < n; dc++) setTile(c + dc, r + dr, ch);
}
function lineCells(c0, r0, c1, r1) {
  const out = [], n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
  for (let i = 0; i <= n; i++) out.push([Math.round(c0 + (c1 - c0) * i / (n || 1)), Math.round(r0 + (r1 - r0) * i / (n || 1))]);
  return out;
}
function rectCells(c0, r0, c1, r1, hollow) {
  const out = [];
  for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++)
    if (!hollow || r === r0 || r === r1 || c === c0 || c === c1) out.push([c, r]);
  return out;
}
function flood(c, r, ch) {
  const from = cur.grid[r] && cur.grid[r][c];
  if (from === undefined || from === ch) return;
  const st = [[c, r]];
  let n = 0;
  while (st.length && n < 40000) {
    const [x, y] = st.pop();
    if (x < 0 || y < 0 || x >= cur.w || y >= cur.h || cur.grid[y][x] !== from || !inCells(x, y)) continue;
    setTile(x, y, ch); n++;
    st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
}

// --- view ------------------------------------------------------------------------------------
const cv = $('#view'), g = cv.getContext('2d');
function resize() { const r = $('#stage').getBoundingClientRect(); cv.width = r.width * devicePixelRatio; cv.height = r.height * devicePixelRatio; draw(); }
function fit() {
  const r = $('#stage').getBoundingClientRect();
  view.zoom = Math.max(0.25, Math.min(4, Math.min((r.width - 40) / (cur.w * T), (r.height - 40) / (cur.h * T))));
  view.x = (r.width - cur.w * T * view.zoom) / 2; view.y = (r.height - cur.h * T * view.zoom) / 2;
}
const toTile = (mx, my) => [Math.floor((mx - view.x) / (T * view.zoom)), Math.floor((my - view.y) / (T * view.zoom))];
let raf = 0;
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawNow(); }); }
function drawNow() {
  if (!cur) return;
  const d = devicePixelRatio, z = view.zoom * d, s = T * z;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#08070c'; g.fillRect(0, 0, cv.width, cv.height);
  g.imageSmoothingEnabled = false;
  g.setTransform(z, 0, 0, z, view.x * d, view.y * d);
  g.drawImage(layer, 0, 0);
  // outside the room's cells: locked rock
  g.fillStyle = '#000000a0';
  for (let r = 0; r < cur.h; r += CH) for (let c = 0; c < cur.w; c += CW) if (!inCells(c, r)) g.fillRect(c * T, r * T, CW * T, CH * T);
  g.setTransform(1, 0, 0, 1, view.x * d, view.y * d);
  if (showGrid && s >= 10) {
    g.strokeStyle = '#ffffff10'; g.lineWidth = 1; g.beginPath();
    for (let c = 0; c <= cur.w; c++) { g.moveTo(c * s + .5, 0); g.lineTo(c * s + .5, cur.h * s); }
    for (let r = 0; r <= cur.h; r++) { g.moveTo(0, r * s + .5); g.lineTo(cur.w * s, r * s + .5); }
    g.stroke();
  }
  // camera cells (one screen each)
  g.strokeStyle = '#f2c46d40'; g.setLineDash([6, 4]); g.beginPath();
  for (let c = 0; c <= cur.w; c += CW) { g.moveTo(c * s, 0); g.lineTo(c * s, cur.h * s); }
  for (let r = 0; r <= cur.h; r += CH) { g.moveTo(0, r * s); g.lineTo(cur.w * s, r * s); }
  g.stroke(); g.setLineDash([]);
  // doors
  for (const dd of doorsOf(cur.id)) {
    const vert = dd.side === 'L' || dd.side === 'R';
    const x = (vert ? dd.wall : dd.a) * s, y = (vert ? dd.a : dd.wall) * s, w = (vert ? 1 : dd.b - dd.a + 1) * s, hh = (vert ? dd.b - dd.a + 1 : 1) * s;
    g.fillStyle = dd.shipped ? '#7fcf8f30' : '#7fb8e840'; g.fillRect(x, y, w, hh);
    g.strokeStyle = dd.shipped ? '#7fcf8f' : '#7fb8e8'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, hh - 2);
    g.fillStyle = g.strokeStyle; g.font = `bold ${Math.max(10, Math.min(16, s * .8))}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lx = x + w / 2 + (dd.side === 'L' ? s * 1.6 : dd.side === 'R' ? -s * 1.6 : 0), ly = y + hh / 2 + (dd.side === 'T' ? s * 1.4 : dd.side === 'B' ? -s * 1.4 : 0);
    g.fillText(`→ ${dd.to}`, lx, ly);
  }
  // tool preview
  const pv = preview();
  if (pv) { g.fillStyle = '#f2c46d55'; for (const [c, r] of pv) g.fillRect(c * s, r * s, s, s); }
  if (hover && hover[0] >= 0 && hover[1] >= 0 && hover[0] < cur.w && hover[1] < cur.h) {
    const n = brushSize;
    g.strokeStyle = '#f2c46d'; g.lineWidth = 1.5; g.strokeRect(hover[0] * s + .5, hover[1] * s + .5, s * n - 1, s * n - 1);
  }
  if (flash && performance.now() < flash.until) {
    g.strokeStyle = '#e0614b'; g.lineWidth = 3; g.strokeRect((flash.c - 1) * s, (flash.r - 1) * s, s * 3, s * 3); draw();
  }
  $('#zoomv').textContent = `${Math.round(view.zoom * 100)}%`;
}
function preview() {
  if (!drag || !drag.start || !hover) return null;
  const [c0, r0] = drag.start, [c1, r1] = hover;
  if (drag.tool === 'rect') return rectCells(c0, r0, c1, r1, false);
  if (drag.tool === 'box') return rectCells(c0, r0, c1, r1, true);
  if (drag.tool === 'line') return lineCells(c0, r0, c1, r1);
  return null;
}

// --- input -----------------------------------------------------------------------------------
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  if (e.button === 1 || spaceDown || (e.button === 0 && tool === 'pan')) { drag = { pan: true, mx, my, vx: view.x, vy: view.y }; return; }
  const [c, rr] = toTile(mx, my);
  if (e.altKey || tool === 'pick') { const ch = cur.grid[rr] && cur.grid[rr][c]; if (ch !== undefined) setBrush(ch); return; }
  const ch = e.button === 2 ? '.' : brush;
  snapshot();
  drag = { tool, ch, start: [c, rr], last: [c, rr] };
  if (tool === 'pencil') stamp(c, rr, ch);
  else if (tool === 'fill') { flood(c, rr, ch); drag = null; commit(); }
  draw();
});
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  hover = toTile(mx, my);
  const [c, rr] = hover;
  const ch = cur.grid[rr] && cur.grid[rr][c];
  $('#at').textContent = ch === undefined ? '-' : `${c}, ${rr}`;
  $('#what').textContent = ch === undefined ? '-' : `${ch === '.' ? 'Air' : (data.foes[ch] ? `${data.foes[ch].name} (new enemy)` : (GLYPHS[ch] || {}).name || ch)}${isDoorTile(c, rr) ? ' · door' : ''}${inCells(c, rr) ? '' : ' · locked (outside the room)'}`;
  if (drag && drag.pan) { view.x = drag.vx + mx - drag.mx; view.y = drag.vy + my - drag.my; }
  else if (drag && drag.tool === 'pencil') { for (const [x, y] of lineCells(...drag.last, c, rr)) stamp(x, y, drag.ch); drag.last = [c, rr]; }
  draw();
});
cv.addEventListener('pointerup', () => {
  if (drag && !drag.pan) {
    const pv = preview();
    if (pv) for (const [c, r] of pv) setTile(c, r, drag.ch);
    commit();
  }
  if (drag && !drag.pan) cur.view = { ...view };
  drag = null; draw();
});
cv.addEventListener('pointerleave', () => { hover = null; draw(); });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
  const z = Math.max(0.15, Math.min(8, view.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
  view.x = mx - (mx - view.x) * z / view.zoom; view.y = my - (my - view.y) * z / view.zoom; view.zoom = z;
  cur.view = { ...view }; draw();
}, { passive: false });

const TOOLS = [['pencil', 'Pencil', 'B'], ['rect', 'Fill rect', 'R'], ['box', 'Box', 'O'], ['line', 'Line', 'L'], ['fill', 'Bucket', 'F'], ['pick', 'Pick', 'I'], ['pan', 'Pan', 'H']];
function setTool(t) { tool = t; for (const b of document.querySelectorAll('.tool')) b.classList.toggle('on', b.dataset.t === t); }
function setBrush(ch) { brush = ch; for (const b of document.querySelectorAll('.brush')) b.classList.toggle('on', b.dataset.ch === ch); if (tool === 'pick' || tool === 'pan') setTool('pencil'); }
addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select, dialog')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? restore(cur.redo, cur.hist) : restore(cur.hist, cur.redo); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); restore(cur.redo, cur.hist); return; }
  if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); save(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === ' ') { spaceDown = true; e.preventDefault(); return; }
  const t = TOOLS.find(x => x[2].toLowerCase() === k);
  if (t) return setTool(t[0]);
  if (k === 'e') return setBrush('.');
  const b = Object.entries(GLYPHS).find(([, gg]) => gg.key === e.key);
  if (b) return setBrush(b[0]);
  if (k === 'g') { showGrid = !showGrid; $('#grid').checked = showGrid; draw(); }
  if (k === '0') { fit(); draw(); }
  if (k === '+' || k === '=') { view.zoom = Math.min(8, view.zoom * 1.25); draw(); }
  if (k === '-') { view.zoom = Math.max(0.15, view.zoom / 1.25); draw(); }
  if (k === 'p') playtest();
});
addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; });
addEventListener('resize', resize);
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

// --- panels ----------------------------------------------------------------------------------
function buildTools() {
  $('#tools').replaceChildren(...TOOLS.map(([t, name, key]) => h('button', { class: 'tool', 'data-t': t, title: `${name} (${key})`, onclick: () => setTool(t) }, `${name}`)));
  setTool(tool);
  $('#size').onchange = e => { brushSize = +e.target.value; };
  $('#grid').onchange = e => { showGrid = e.target.checked; draw(); };
}
function buildBrushes() {
  const groups = [['terrain', 'Terrain'], ['hazard', 'Hazards'], ['foe', 'Enemies'], ['custom', 'Your enemies'], ['item', 'Items'], ['special', 'Shipped-room pieces']];
  const out = [];
  for (const [grp, title] of groups) {
    let list = grp === 'custom' ? Object.keys(data.foes).sort() : Object.keys(GLYPHS).filter(ch => GLYPHS[ch].group === grp);
    if (grp === 'special' && cur && cur.isNew) continue;
    if (grp === 'custom' && !list.length) { out.push(h('h2', {}, title), h('div', { class: 'hint' }, 'None yet. Draw a character in the ', h('a', { href: 'sprites.html' }, 'Character editor'), ' and use it as an enemy.')); continue; }
    out.push(h('h2', {}, title));
    out.push(h('div', { class: 'brushes' }, list.map(ch => {
      const G = GLYPHS[ch] || {}, f = data.foes[ch];
      return h('div', { class: 'brush' + (ch === brush ? ' on' : ''), 'data-ch': ch, title: f ? `${f.name}: ${f.base}, ${f.hp} hp (glyph ${ch})` : `${G.name} (glyph ${ch})`, onclick: () => setBrush(ch) },
        brushSwatch(ch), h('span', {}, f ? f.name : G.name), h('span', { class: 'k' }, G.key || ch));
    })));
  }
  $('#brushes').replaceChildren(...out);
}
function roomLabel(id) {
  const n = data.rooms[id] ? data.rooms[id].name : ROOMS[id] ? ROOMS[id].name : id;
  return `${id} · ${n}${data.rooms[id] ? ' (new)' : data.overrides[id] ? ' (edited)' : ''}`;
}
function refreshUi() {
  const sel = $('#room');
  const ship = shippedIds(), mine = Object.keys(data.rooms);
  sel.replaceChildren(h('optgroup', { label: 'Shipped rooms' }, ship.map(id => h('option', { value: id }, roomLabel(id)))),
    ...(mine.length ? [h('optgroup', { label: 'New rooms' }, mine.map(id => h('option', { value: id }, roomLabel(id))))] : []));
  sel.value = cur.id;
  const from = $('#from');
  from.replaceChildren(h('option', { value: '' }, 'arrive: default'), ...doorsOf(cur.id).map(d => h('option', { value: d.to }, `from ${d.to}`)));
  buildBrushes(); renderProps(); renderDoors(); renderParams(); drawMap(); draw();
}
function renderProps() {
  const id = cur.id, out = [];
  const b = boxOf(id);
  if (data.rooms[id]) {
    const r = data.rooms[id];
    out.push(h('div', { class: 'row' }, h('label', {}, 'Id'), h('b', {}, id), h('span', { class: 'badge' }, 'new')));
    out.push(h('div', { class: 'row' }, h('label', {}, 'Name'), h('input', { value: r.name || '', oninput: e => { r.name = e.target.value; setDirty(true); }, onchange: refreshUi })));
    out.push(h('div', { class: 'row' }, h('label', {}, 'Sounds'), h('select', { onchange: e => { r.like = e.target.value || undefined; setDirty(true); } },
      h('option', { value: '' }, 'district default'), ...shippedIds().map(s => h('option', { value: s, selected: r.like === s }, `like ${s} ${ROOMS[s] ? ROOMS[s].name : ''}`)))));
    out.push(h('div', { class: 'row' }, h('label', {}, 'Size'), `${b.w} x ${b.h} screens (${b.cols} x ${b.rows} tiles)`));
    out.push(h('div', { class: 'row' }, h('button', { class: 'danger', onclick: () => deleteRoom(id) }, 'Delete room')));
    out.push(h('div', { class: 'hint' }, 'A new room uses its district\'s sky and terrain look. Its back wall is bare until an artist paints it (js/works/art/rooms/).'));
  } else {
    out.push(h('div', { class: 'row' }, h('label', {}, 'Id'), h('b', {}, id), data.overrides[id] ? h('span', { class: 'badge' }, 'edited') : ''));
    out.push(h('div', { class: 'row' }, h('label', {}, 'Name'), ROOMS[id] ? ROOMS[id].name : id));
    out.push(h('div', { class: 'row' }, h('label', {}, 'Size'), `${b.w} x ${b.h} screens (${b.cols} x ${b.rows} tiles)`));
    if (data.overrides[id]) out.push(h('div', { class: 'row' }, h('button', { class: 'danger', onclick: () => revert(id) }, 'Revert to the shipped map')));
    out.push(h('div', { class: 'hint' }, 'A shipped room keeps its painted background, so big changes may not match the art. Doors are kept open by the build.'));
  }
  $('#props').replaceChildren(...out);
}
function renderDoors() {
  const id = cur.id, out = [];
  for (const d of shippedDoors(id)) out.push(h('div', { class: 'item' }, `→ ${d.to} `, h('span', { class: 'hint' }, `side ${d.side}, shipped`)));
  for (const d of editorDoors(id)) {
    const o = data.doors[d.k][2] || (data.doors[d.k][2] = {});
    const vert = d.w.orient === 'V', max = (vert ? CH : CW) - (o.size || 4) - 1;
    const def = vert ? CH - 5 : 13;
    out.push(h('div', { class: 'item' },
      h('div', { class: 'row' }, h('b', {}, `→ ${d.to}`), h('span', { class: 'hint' }, `side ${d.side}`), h('span', { class: 'grow' }),
        h('button', { class: 'danger', onclick: () => { data.doors.splice(d.k, 1); setDirty(true); refreshUi(); } }, 'Remove')),
      d.w.cells.length > 1 ? h('div', { class: 'row' }, h('label', {}, 'Screen'), h('select', { onchange: e => { o.cell = +e.target.value; setDirty(true); refreshUi(); } },
        d.w.cells.map((_, i) => h('option', { value: i, selected: (o.cell ?? (vert ? d.w.cells.length - 1 : 0)) === i }, `${i + 1} of ${d.w.cells.length}`)))) : '',
      h('div', { class: 'row' }, h('label', {}, vert ? 'From top' : 'From left'), h('input', { type: 'number', min: 1, max, value: o.off ?? def, onchange: e => { o.off = Math.max(1, Math.min(max, +e.target.value)); setDirty(true); refreshUi(); } }),
        h('label', { style: 'min-width:0' }, 'Size'), h('input', { type: 'number', min: 2, max: 8, value: o.size || 4, onchange: e => { o.size = Math.max(2, Math.min(8, +e.target.value)); setDirty(true); refreshUi(); } }))));
  }
  const linked = new Set(doorsOf(id).map(d => d.to));
  const can = neighbours(id).filter(n => !linked.has(n) && (data.rooms[id] || data.rooms[n]));
  if (can.length) out.push(h('div', { class: 'row' }, h('select', { id: 'addto' }, can.map(n => h('option', { value: n }, `${n} ${data.rooms[n] ? data.rooms[n].name : ROOMS[n] ? ROOMS[n].name : ''}`))),
    h('button', { onclick: () => { data.doors.push([id, $('#addto').value, {}]); setDirty(true); refreshUi(); } }, '+ Add door')));
  else if (data.rooms[id]) out.push(h('div', { class: 'hint' }, 'No free neighbour. A door needs a room next to this one on the world map.'));
  out.push(h('div', { class: 'hint' }, 'A new door also tunnels through up to 6 tiles of rock behind it on both sides.'));
  $('#doors').replaceChildren(...out);
}
function readingOrder(ch) { const out = []; cur.grid.forEach((row, r) => row.forEach((x, c) => { if (x === ch) out.push([c, r]); })); return out; }
function renderParams() {
  const id = cur.id, out = [];
  if (data.rooms[id]) {
    const r = data.rooms[id], signs = readingOrder('S');
    r.params = r.params || {};
    r.params.S = (r.params.S || []).slice(0, signs.length);
    while (r.params.S.length < signs.length) r.params.S.push('');
    if (!signs.length) out.push(h('div', { class: 'hint' }, 'Place a Sign (S) to write a message for the player.'));
    signs.forEach(([c, rr], i) => out.push(h('div', { class: 'item' }, h('div', { class: 'hint' }, `Sign ${i + 1} at ${c}, ${rr}`),
      h('textarea', { rows: 2, oninput: e => { r.params.S[i] = e.target.value; setDirty(true); } }, r.params.S[i]))));
  } else {
    const params = (ROOMS[id] && ROOMS[id].params) || {};
    for (const ch of PARAM_GLYPHS) {
      const n = readingOrder(ch).length, want = (params[ch] || []).length;
      if (!n && !want) continue;
      const ok = n === want;
      out.push(h('div', { class: ok ? 'hint' : 'msg' }, h('span', { class: ok ? '' : 'warn' }, `${GLYPHS[ch].name}: ${n} on the map, ${want} described${ok ? '' : ' — they must match; extra ones get no settings'}`)));
    }
    if (!out.length) out.push(h('div', { class: 'hint' }, 'Nothing here needs settings.'));
  }
  $('#params').replaceChildren(...out);
}

// --- world map -------------------------------------------------------------------------------
const mapCv = $('#map'), mg = mapCv.getContext('2d');
let mapScale = 8, mapHover = null;
function mapBounds() {
  const rs = allIds().flatMap(id => rectsOf(id));
  return { w: Math.max(...rs.map(r => r[0] + r[2])) + 3, h: Math.max(...rs.map(r => r[1] + r[3])) + 3 };
}
function drawMap() {
  const B = mapBounds();
  mapScale = Math.floor(Math.min(270 / B.w, 300 / B.h));
  const s = mapScale;
  mg.fillStyle = '#08070c'; mg.fillRect(0, 0, mapCv.width, mapCv.height);
  mg.strokeStyle = '#ffffff0c';
  for (let x = 0; x <= B.w; x++) { mg.beginPath(); mg.moveTo(x * s + .5, 0); mg.lineTo(x * s + .5, B.h * s); mg.stroke(); }
  for (let y = 0; y <= B.h; y++) { mg.beginPath(); mg.moveTo(0, y * s + .5); mg.lineTo(B.w * s, y * s + .5); mg.stroke(); }
  const DC = { A: '#5a7a9a', B: '#9a6a4a', C: '#7a5a8a' };
  for (const id of allIds()) {
    const mine = !!data.rooms[id], sel = cur && id === cur.id;
    for (const [x, y, w, hh] of rectsOf(id)) {
      mg.fillStyle = sel ? '#f2c46d' : mine ? '#c8a050' : DC[id[0]] || '#666';
      mg.globalAlpha = sel ? 1 : .75;
      mg.fillRect(x * s + 1, y * s + 1, w * s - 1, hh * s - 1);
    }
    mg.globalAlpha = 1;
    const [x, y] = rectsOf(id)[0];
    mg.fillStyle = sel ? '#0d0b12' : '#fff'; mg.font = `${Math.max(8, s * .45)}px monospace`; mg.textAlign = 'left'; mg.textBaseline = 'top';
    mg.fillText(id, x * s + 2, y * s + 2);
  }
  if (placing && mapHover) {
    const ok = canPlace(mapHover[0], mapHover[1], placing.w, placing.h);
    mg.fillStyle = ok ? '#7fcf8f88' : '#e0614b88';
    mg.fillRect(mapHover[0] * s, mapHover[1] * s, placing.w * s, placing.h * s);
  }
}
function canPlace(x, y, w, hh) {
  if (x < 0 || y < 0) return false;
  for (const id of allIds()) for (const [rx, ry, rw, rh] of rectsOf(id)) if (x < rx + rw && x + w > rx && y < ry + rh && y + hh > ry) return false;
  return true;
}
mapCv.addEventListener('pointermove', e => { const r = mapCv.getBoundingClientRect(); mapHover = [Math.floor((e.clientX - r.left) / mapScale), Math.floor((e.clientY - r.top) / mapScale)]; if (placing) drawMap(); });
mapCv.addEventListener('click', () => {
  if (!mapHover) return;
  const [x, y] = mapHover;
  if (placing) {
    if (!canPlace(x, y, placing.w, placing.h)) return toast('That spot overlaps a room.');
    createRoom({ ...placing, x, y });
    placing = null; $('#maphint').textContent = 'Click a room to open it.';
    return;
  }
  const id = allIds().find(i => rectsOf(i).some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh));
  if (id) openRoom(id);
});

// --- rooms: new, delete, revert ----------------------------------------------------------------
function nextId(d) {
  for (let n = 1; n < 100; n++) if (!RECTS[`${d}${n}`] && !data.rooms[`${d}${n}`]) return `${d}${n}`;
  return null;
}
function newRoomDialog() {
  const dlg = $('#dlg');
  const pick = h('select', {}, h('option', { value: 'A' }, 'A · The Intake (cold iron, daylight)'), h('option', { value: 'B' }, 'B · The Vertebrae (furnace, bone)'), h('option', { value: 'C' }, 'C · The Registry (paper, membrane)'));
  const name = h('input', { value: 'New Room', style: 'width:220px' });
  const w = h('input', { type: 'number', min: 1, max: 6, value: 1 }), hh = h('input', { type: 'number', min: 1, max: 6, value: 1 });
  dlg.replaceChildren(h('h3', {}, 'New room'),
    h('div', { class: 'row' }, h('label', {}, 'District'), pick),
    h('div', { class: 'row' }, h('label', {}, 'Name'), name),
    h('div', { class: 'row' }, h('label', {}, 'Width'), w, h('span', { class: 'hint' }, 'screens (30 tiles each)')),
    h('div', { class: 'row' }, h('label', {}, 'Height'), hh, h('span', { class: 'hint' }, 'screens (17 tiles each)')),
    h('p', { class: 'hint' }, 'Next you click a free spot on the world map, next to the room it should connect to.'),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => {
      placing = { district: pick.value, name: name.value.trim() || 'New Room', w: Math.max(1, Math.min(6, +w.value)), h: Math.max(1, Math.min(6, +hh.value)) };
      $('#maphint').innerHTML = '<b style="color:var(--gold)">Click a free spot on the world map</b> (Esc to cancel).';
      dlg.close(); drawMap();
    } }, 'Place on the map'), h('button', { onclick: () => dlg.close() }, 'Cancel')));
  dlg.showModal();
}
addEventListener('keydown', e => { if (e.key === 'Escape' && placing) { placing = null; $('#maphint').textContent = 'Click a room to open it.'; drawMap(); } });
function createRoom({ district, name, w, h: hh, x, y }) {
  const id = nextId(district);
  if (!id) return toast('No free room id in that district.');
  const cols = w * CW, rows = hh * CH;
  const map = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => r === 0 || c === 0 || c === cols - 1 || r >= rows - 2 ? '#' : '.').join(''));
  data.rooms[id] = { name, rects: [[x, y, w, hh]], map, params: {} };
  const n = neighbours(id)[0];
  if (n) data.doors.push([id, n, {}]);
  setDirty(true);
  openRoom(id);
  toast(n ? `${id} created with a door to ${n}` : `${id} created: it has no neighbour yet, so no door`);
}
function deleteRoom(id) {
  if (!confirm(`Delete ${id} (${data.rooms[id].name}) and its doors?`)) return;
  delete data.rooms[id]; delete open[id];
  data.doors = data.doors.filter(([a, b]) => a !== id && b !== id);
  setDirty(true);
  openRoom(shippedIds()[0]);
}
function revert(id) {
  if (!confirm(`Throw away your changes to ${id}? It goes back to the shipped map when you save.`)) return;
  delete data.overrides[id]; delete open[id];
  setDirty(true);
  openRoom(id);
  toast('Reverted. Save to apply.');
}

// --- save, validate, play-test, files ------------------------------------------------------------
const mine = () => ({ rooms: data.rooms, overrides: data.overrides, doors: data.doors });
function showResult(r, okText) {
  const box = $('#msg');
  if (r.ok) { box.replaceChildren(h('span', { class: 'ok' }, okText)); return; }
  box.replaceChildren(...(r.errors || ['failed']).slice(0, 40).map(line => {
    const m = /^([ABC]\d{1,2}):.* at (\d+),(\d+)/.exec(line);
    return h('div', { class: 'err', title: m ? 'Show it' : '', onclick: () => { if (!m) return; openRoom(m[1]); focusTile(+m[2], +m[3]); } }, line);
  }));
}
function focusTile(c, r) {
  const rr = $('#stage').getBoundingClientRect();
  view.zoom = Math.max(view.zoom, 2);
  view.x = rr.width / 2 - (c + .5) * T * view.zoom; view.y = rr.height / 2 - (r + .5) * T * view.zoom;
  flash = { c, r, until: performance.now() + 2500 }; draw();
}
async function validate() {
  $('#msg').textContent = 'Checking…';
  const r = await saveSections(mine(), { check: true });
  showResult(r, 'All checks passed. Save to put it in the game.');
  return r.ok;
}
async function save() {
  $('#msg').textContent = 'Saving…';
  const r = await saveSections(mine());
  showResult(r, 'Saved into the game.');
  if (r.ok) { setDirty(false); toast('Saved. Reloading the maps…'); setTimeout(() => location.reload(), 500); }
  return r.ok;
}
async function playtest() {
  if (dirty && !(await save())) return toast('Fix the problems first (see Checks).');
  const from = $('#from').value;
  window.open(`../?playtest=${cur.id}${from ? `&from=${from}` : ''}`, 'jump-playtest');
}
async function exportJson() {
  download('jump-editor-data.json', JSON.stringify({ ...(await loadData()), ...mine() }, null, 1));
}
async function importJson() {
  const text = await pickFile('.json,application/json');
  if (!text) return;
  let d;
  try { d = JSON.parse(text); } catch (e) { return toast(`Not JSON: ${e.message}`); }
  if (!d || typeof d !== 'object') return toast('Not editor data.');
  if (!confirm('Replace the rooms, room edits and doors with the file\'s? (Characters and enemies are imported in the Character editor.)')) return;
  data.rooms = d.rooms || {}; data.overrides = d.overrides || {}; data.doors = d.doors || [];
  for (const k of Object.keys(open)) delete open[k];
  setDirty(true);
  openRoom(cur.id in RECTS || data.rooms[cur.id] ? cur.id : shippedIds()[0]);
  toast('Imported. Validate, then Save.');
}
function help() {
  const rows = [['Left drag', 'paint with the brush'], ['Right drag', 'erase (air)'], ['Alt + click', 'pick the tile under the cursor'], ['Wheel', 'zoom'], ['Space + drag, middle drag', 'pan'],
    ['B R O L F I H', 'pencil, filled rect, box, line, bucket, pick, pan'], ['1-7, E', 'rock, plank, crumble, cracked, anchor, spikes, slag; E = air'], ['G, 0, + -', 'grid, fit, zoom'],
    ['Ctrl+Z / Ctrl+Y', 'undo / redo'], ['Ctrl+S', 'save'], ['P', 'play-test']];
  const dlg = $('#dlg');
  dlg.replaceChildren(h('h3', {}, 'Room editor'),
    h('table', { class: 'help' }, rows.map(([a, b]) => h('tr', {}, h('td', {}, h('span', { class: 'kbd' }, a)), h('td', {}, b)))),
    h('p', { class: 'hint', style: 'max-width:520px' }, 'Rooms are made of screens of 30 x 17 tiles. The hero is about one tile big (8 x 14 pixels); a jump rises about 3 tiles and a double jump about 5; a running jump clears a gap of about 4. Keep a rock border round the room: only doors may open it. Save runs the game\'s own map checks; if one fails nothing is changed and the problem is listed under Checks (click it to see it). Everything you make is stored in js/works/custom-data.js; Export JSON gives you the same data as a file.'),
    h('div', { class: 'row' }, h('button', { onclick: () => dlg.close() }, 'Close')));
  dlg.showModal();
}

// --- boot -----------------------------------------------------------------------------------
async function boot() {
  [data, SPR] = await Promise.all([loadData(), loadGameSprites()]);
  for (const id of Object.keys(data.rooms)) if (MAPS[id]) savedNew.add(id);
  buildTools();
  $('#room').onchange = e => openRoom(e.target.value);
  $('#new').onclick = newRoomDialog;
  $('#undo').onclick = () => restore(cur.hist, cur.redo);
  $('#redo').onclick = () => restore(cur.redo, cur.hist);
  $('#validate').onclick = validate;
  $('#save').onclick = save;
  $('#play').onclick = playtest;
  $('#export').onclick = exportJson;
  $('#import').onclick = importJson;
  $('#help').onclick = help;
  const up = await serverUp();
  $('#server').innerHTML = up ? '<span style="color:var(--green)">dev server: saving on</span>' : '<span style="color:var(--red)">dev server not found: Export JSON only</span>';
  for (const b of ['#validate', '#save', '#play']) $(b).disabled = !up;
  const want = /room=([ABC]\d{1,2})/.exec(location.hash);
  setDirty(false);
  resize();
  openRoom(want && (RECTS[want[1]] || data.rooms[want[1]]) ? want[1] : 'A1');
  setBrush('#');
}
boot();
