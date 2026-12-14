// JUMP developer editors: a first-time tour of the Room editor. 6 short steps, each a
// small gold-bordered bubble pointing at a real part of the page (brushes, painting, the
// world map, New room, Save, Play). Shown once (localStorage 'jump-editor:tour' = 'done');
// Help › Tour shows it again. Skip / Next / Back, Esc closes. Self-contained: its styles are
// added by the tour itself, so rooms/index.html needs no extra line for it.

export const TOUR_KEY = 'jump-editor:tour';
export const TOUR_STEPS = [
  { selector: '#brushes .brush', title: 'Pick a brush', text: 'Choose what to paint: rock, planks, spikes, enemies, items, or your own drawings. Number keys 1 to 7 pick the first ones.' },
  { selector: '#view', title: 'Paint on the room', text: 'Click and drag on the room to paint. Right-drag erases. Alt-click picks up the tile under your mouse.' },
  { selector: '#map', title: 'The world map', text: 'This is the whole world. Click a room here to open it. New rooms are placed here too.' },
  { selector: '#new', title: 'New room', text: 'Make a brand new room here, then click a free spot next to a room on the world map.' },
  { selector: '#save', title: 'Save', text: 'Save puts your work into the game — or leave auto-save on (bottom of the page) and it saves for you.' },
  { selector: '#play', title: 'Play', text: 'Play test your room in the real game. Nothing in your saved game is touched.' },
];

let tourEl = null, step = 0;
let onKey = null, onResize = null;

function seen() {
  try { return localStorage.getItem(TOUR_KEY) === 'done'; } catch { return true; }
}
function markSeen() {
  try { localStorage.setItem(TOUR_KEY, 'done'); } catch { /* nothing to do */ }
}

function ensureStyle() {
  if (document.getElementById('tour-style')) return;
  const st = document.createElement('style');
  st.id = 'tour-style';
  st.textContent = [
    '.tour-target { outline: 2px solid var(--gold) !important; outline-offset: 2px; }',
    '#tourBubble { position: fixed; z-index: 200; width: 300px; max-width: calc(100vw - 16px); padding: 12px 14px; background: var(--panel); color: var(--text); border: 2px solid var(--gold); border-radius: 8px; box-shadow: 0 6px 24px #000c; font: 13px/1.45 ui-monospace, "DejaVu Sans Mono", monospace; }',
    '#tourBubble h3 { margin: 0 0 6px; color: var(--gold); font-size: 14px; }',
    '#tourBubble p { margin: 0 0 10px; }',
    '#tourBubble .tour-count { color: var(--dim); font-size: 11px; }',
    '#tourBubble .tour-row { display: flex; gap: 6px; justify-content: space-between; align-items: center; }',
    '#tourBubble .tour-btns { display: flex; gap: 6px; }',
  ].join('\n');
  document.head.append(st);
}

function targetRect() {
  const s = TOUR_STEPS[step];
  const el = s && document.querySelector(s.selector);
  return el ? { el, rect: el.getBoundingClientRect() } : null;
}

function placeBubble() {
  if (!tourEl) return;
  const found = targetRect();
  document.querySelectorAll('.tour-target').forEach(e => e.classList.remove('tour-target'));
  if (!found) return;
  found.el.classList.add('tour-target');
  const bw = tourEl.offsetWidth || 300, bh = tourEl.offsetHeight || 160, r = found.rect, pad = 12;
  const clampX = x => Math.max(8, Math.min(innerWidth - bw - 8, x));
  const clampY = y => Math.max(8, Math.min(innerHeight - bh - 8, y));
  const spots = [
    [r.left, r.bottom + pad], [r.left, r.top - bh - pad],
    [r.right + pad, r.top], [r.left - bw - pad, r.top],
  ].map(([x, y]) => [clampX(x), clampY(y)]);
  // first spot (kept on screen) that does not cover the thing it points at
  const [x, y] = spots.find(([sx, sy]) => sx + bw <= r.left - 4 || sx >= r.right + 4 || sy + bh <= r.top - 4 || sy >= r.bottom + 4) || spots[0];
  tourEl.style.left = `${x}px`; tourEl.style.top = `${y}px`;
}

function renderStep() {
  if (!tourEl) return;
  const s = TOUR_STEPS[step];
  const last = step === TOUR_STEPS.length - 1;
  tourEl.replaceChildren();
  const h3 = document.createElement('h3'); h3.textContent = s.title;
  const p = document.createElement('p'); p.textContent = s.text;
  const row = document.createElement('div'); row.className = 'tour-row';
  const count = document.createElement('span'); count.className = 'tour-count';
  count.textContent = `Step ${step + 1} of ${TOUR_STEPS.length}`;
  const btns = document.createElement('span'); btns.className = 'tour-btns';
  const mk = (label, fn, primary = false) => {
    const b = document.createElement('button'); b.textContent = label; if (primary) b.className = 'primary';
    b.onclick = fn; return b;
  };
  btns.append(mk('Skip', () => endTour()));
  if (step > 0) btns.append(mk('Back', () => { step--; renderStep(); }));
  btns.append(mk(last ? 'Done' : 'Next', () => { if (last) endTour(); else { step++; renderStep(); } }, true));
  row.append(count, btns);
  tourEl.append(h3, p, row);
  placeBubble();
  // after layout settles (fonts, scrollbars) place once more so the bubble hugs the target
  requestAnimationFrame(placeBubble);
}

export function endTour() {
  document.querySelectorAll('.tour-target').forEach(e => e.classList.remove('tour-target'));
  if (tourEl) { tourEl.remove(); tourEl = null; }
  if (onKey) removeEventListener('keydown', onKey, true);
  if (onResize) removeEventListener('resize', onResize, true);
  onKey = onResize = null;
  markSeen();
}

// Show the tour now (also used by Help › Tour to replay it).
export function startTour() {
  if (tourEl) endTour();
  ensureStyle();
  step = 0;
  tourEl = document.createElement('div');
  tourEl.id = 'tourBubble';
  tourEl.setAttribute('role', 'dialog');
  tourEl.setAttribute('aria-label', 'Room editor tour');
  document.body.append(tourEl);
  onKey = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endTour(); }
  };
  onResize = () => placeBubble();
  addEventListener('keydown', onKey, true);
  addEventListener('resize', onResize);
  renderStep();
}

// First visit only: returns true when the tour was shown.
export function maybeStartTour() {
  if (seen()) return false;
  startTour();
  return true;
}
