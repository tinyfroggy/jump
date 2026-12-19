// JUMP developer editors: a first-time tour of the Room editor. 6 short steps, each a
// small gold-bordered bubble pointing at a real part of the page (brushes, painting, the
// world map, New room, Save, Play). Shown once (localStorage 'jump-editor:tour' = 'done');
// Help › Tour shows it again. Skip / Next / Back, Esc closes. Self-contained: its styles are
// added by the tour itself, so rooms/index.html needs no extra line for it.

export const TOUR_KEY = 'jump-editor:tour';
export const TOUR_STEPS = [
  // Step 1 highlights the Rock brush itself (data-ch="#"), not the first brush in the list
  // (Air): the text talks about painting rock, so the outline must sit on rock (BEG-15).
  { selector: '#brushes .brush[data-ch="#"]', title: 'Pick a brush', text: 'Choose what to paint: rock (highlighted here), planks, spikes, enemies, items, or your own drawings. A brush with a key shows it in its corner: press it to pick that brush.' },
  { selector: '#view', title: 'Paint on the room', text: 'Click and drag on the room to paint. Right-drag erases. Alt-click picks up the tile under your mouse.' },
  { selector: '#map', title: 'The world map', text: 'This is the whole world. Click a room here to open it. New rooms are placed here too.' },
  { selector: '#new', title: 'New room', text: 'Make a brand new room here, then click a free spot next to a room on the world map.' },
  { selector: '#save', title: 'Save', text: 'Save puts your work into the game — or leave auto-save on (bottom of the page) and it saves for you.' },
  { selector: '#play', title: 'Play', text: 'Play test your room in the real game. Nothing in your saved game is touched.' },
];

let tourEl = null, step = 0;
let onKey = null, onResize = null, tourObs = null;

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

// Where the bubble goes: on screen, and (whenever the window allows) not over the thing it
// points at (BEG-15). Pure so tests can check every placement: candidates hug the target on
// four sides plus the four viewport corners; the winner is the least overlap with the target
// (ties keep candidate order), always clamped inside the window.
export function bubbleSpot(bw, bh, rect, vw, vh, pad = 12) {
  const clampX = x => Math.max(8, Math.min(Math.max(8, vw - bw - 8), x));
  const clampY = y => Math.max(8, Math.min(Math.max(8, vh - bh - 8), y));
  const overlap = (x, y) => {
    const ox = Math.max(0, Math.min(x + bw, rect.right + 4) - Math.max(x, rect.left - 4));
    const oy = Math.max(0, Math.min(y + bh, rect.bottom + 4) - Math.max(y, rect.top - 4));
    return ox * oy;
  };
  const candidates = [
    [rect.left, rect.bottom + pad], [rect.left, rect.top - bh - pad],
    [rect.right + pad, rect.top], [rect.left - bw - pad, rect.top],
    [8, 8], [vw - bw - 8, 8], [8, vh - bh - 8], [vw - bw - 8, vh - bh - 8],
    [rect.right - bw, rect.bottom + pad], [rect.right - bw, rect.top - bh - pad],
  ].map(([x, y]) => [clampX(x), clampY(y)]);
  let best = candidates[0], bestOverlap = Infinity;
  for (const [x, y] of candidates) {
    const o = overlap(x, y);
    if (o < bestOverlap) { bestOverlap = o; best = [x, y]; if (o === 0) break; }
  }
  return { x: best[0], y: best[1], overlap: bestOverlap };
}

function placeBubble() {
  if (!tourEl) return;
  // On the Make-a-level arrival path the new-room modal opens over the page while the tour
  // is already showing: the bubble would sit dimmed and unreadable behind the backdrop
  // (V1-studio-5). Hide it while any modal dialog is open; the observer in startTour
  // re-runs this when the dialog closes.
  const dlg = document.querySelector('#dlg');
  if (dlg && dlg.open) { tourEl.style.visibility = 'hidden'; return; }
  tourEl.style.visibility = '';
  const found = targetRect();
  document.querySelectorAll('.tour-target').forEach(e => e.classList.remove('tour-target'));
  if (!found) return;
  found.el.classList.add('tour-target');
  const bw = tourEl.offsetWidth || 300, bh = tourEl.offsetHeight || 160;
  const { x, y } = bubbleSpot(bw, bh, found.rect, innerWidth, innerHeight);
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
  if (tourObs) { tourObs.disconnect(); tourObs = null; }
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
  // Opening a modal (the new-room dialog on Studio arrival) fires no event, so watch the
  // dialog's open attribute and re-place (which hides/shows the bubble) as it changes.
  const dlg = document.querySelector('#dlg');
  if (dlg && typeof MutationObserver !== 'undefined') {
    tourObs = new MutationObserver(() => placeBubble());
    tourObs.observe(dlg, { attributes: true, attributeFilter: ['open'] });
  }
  renderStep();
}

// First visit only: returns true when the tour was shown.
export function maybeStartTour() {
  if (seen()) return false;
  startTour();
  return true;
}
