// Jump guide overlay for the room editor: the toggle button and legend wiring,
// plus drawing the arcs computed by jump-guides.js (pure logic) on the room
// canvas. All ice-blue (#88fffa, the player's colour) at low opacity, one
// strength per move: faint for a plain jump, stronger for double jump and dash.
import { buildGuideGrid, guideMoves, GUIDE_KINDS } from './jump-guides.js';

const ICE = '136,255,250';
const STYLES = {
  jump: { fill: 0.10, line: 0.55, width: 1.4 },
  run: { fill: 0.16, line: 0.80, width: 1.8 },
  double: { fill: 0.22, line: 0.95, width: 2.2 },
  dash: { fill: 0.30, line: 1.0, width: 2.6 },
};
const ORDER = ['jump', 'run', 'double', 'dash'];
const LEGEND_LABEL = {
  jump: 'Jump (standing still)',
  run: 'Running jump, left and right',
  double: 'Jump + double jump',
  dash: 'Jump + sword dash',
};

let on = false;
let redraw = () => {};
let legendEl = null;
let buttonEl = null;
const cache = new Map(); // `${roomId}|${c},${r}|${hash}` -> guideMoves result (or null)
let builtFor = { key: '', grid: null };

function hashGrid(rows) {
  let h = 2166136261;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) { h ^= row[c].charCodeAt(0); h = Math.imul(h, 16777619); }
    h ^= 10; h = Math.imul(h, 16777619);
  }
  return `${rows.length}x${rows[0] ? rows[0].length : 0}:${(h >>> 0).toString(36)}`;
}

function guidesFor(roomId, rows, c, r) {
  const hash = hashGrid(rows);
  const key = `${roomId}|${c},${r}|${hash}`;
  if (cache.has(key)) return cache.get(key);
  if (builtFor.key !== `${roomId}|${hash}`) builtFor = { key: `${roomId}|${hash}`, grid: buildGuideGrid(rows) };
  const result = guideMoves(builtFor.grid, c, r);
  if (cache.size > 24) cache.clear();
  cache.set(key, result);
  return result;
}

export function setJumpGuides(v) {
  on = !!v;
  if (buttonEl) buttonEl.classList.toggle('on', on);
  if (legendEl) legendEl.hidden = !on;
  redraw();
}
export function toggleJumpGuides() { setJumpGuides(!on); }
export const jumpGuidesOn = () => on;

export function initJumpGuides(drawFn) {
  if (typeof drawFn === 'function') redraw = drawFn;
  buttonEl = document.querySelector('#jumpGuide');
  if (buttonEl) buttonEl.onclick = () => toggleJumpGuides();
  const stage = document.querySelector('#stage');
  if (stage && !legendEl) {
    legendEl = document.createElement('div');
    legendEl.className = 'jump-legend';
    legendEl.hidden = true;
    const title = document.createElement('div');
    title.className = 'jg-title';
    title.textContent = 'Jump guide';
    legendEl.append(title);
    for (const kind of ORDER) {
      const row = document.createElement('div');
      row.className = 'jg-row';
      const sw = document.createElement('span');
      sw.className = 'jg-sw';
      sw.style.background = `rgba(${ICE},${STYLES[kind].fill + 0.25})`;
      const label = document.createElement('span');
      label.textContent = GUIDE_KINDS[kind] ? LEGEND_LABEL[kind] : kind;
      row.append(sw, label);
      legendEl.append(row);
    }
    const hint = document.createElement('div');
    hint.className = 'jg-hint';
    hint.textContent = 'Hover a floor tile: the arcs show jumps from there, a dot shows where the hero lands. Planks can be jumped through from below.';
    legendEl.append(hint);
    stage.append(legendEl);
  }
  if (legendEl) legendEl.hidden = !on;
  if (buttonEl) buttonEl.classList.toggle('on', on);
}

// Drawn in room pixels (the canvas transform at this point is 1 unit = 1 room
// pixel); `scale` is zoom x devicePixelRatio so line widths stay constant on screen.
export function drawJumpGuides(g, { rows, roomId, hover, scale }) {
  if (!on || !hover || !rows) return;
  const [c, r] = hover;
  if (c < 0 || r < 0 || r >= rows.length || c >= (rows[0] ? rows[0].length : 0)) return;
  const guide = guidesFor(roomId, rows, c, r);
  if (!guide) return;
  const z = scale || 1;
  g.save();
  // shaded tiles the hero passes through, faint move first
  for (const m of guide.moves) {
    g.fillStyle = `rgba(${ICE},${STYLES[m.kind].fill})`;
    for (const [tc, tr] of m.tiles) g.fillRect(tc * 16, tr * 16, 16, 16);
  }
  // landing tiles, stronger
  for (const m of guide.moves) {
    if (!m.landing) continue;
    g.fillStyle = `rgba(${ICE},${STYLES[m.kind].fill + 0.3})`;
    g.fillRect(m.landing.c * 16, m.landing.r * 16, 16, 16);
  }
  // the arcs
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const m of guide.moves) {
    const st = STYLES[m.kind];
    g.strokeStyle = `rgba(${ICE},${st.line})`;
    g.lineWidth = st.width / z;
    if (m.kind === 'dash') g.setLineDash([7 / z, 4 / z]); else g.setLineDash([]);
    g.beginPath();
    m.points.forEach((pt, i) => { if (i === 0) g.moveTo(pt.x, pt.y); else g.lineTo(pt.x, pt.y); });
    g.stroke();
    g.setLineDash([]);
    // ghost hero at the top of the arc
    g.lineWidth = 1.2 / z;
    g.strokeRect(m.apexPoint.x - 4, m.apexPoint.y - 14, 8, 14);
    // landing dot at the feet
    if (m.landing) {
      g.fillStyle = `rgba(${ICE},${st.line})`;
      g.beginPath(); g.arc(m.landing.x, m.landing.y, 3 / z, 0, 7); g.fill();
    }
  }
  // the spot the jumps start from
  g.fillStyle = '#fffbd5';
  g.beginPath(); g.arc(guide.start.x, guide.start.y, 3 / z, 0, 7); g.fill();
  g.strokeStyle = `rgba(${ICE},0.9)`;
  g.lineWidth = 1.4 / z;
  g.strokeRect(guide.start.x - 4, guide.start.y - 14, 8, 14);
  g.restore();
}
