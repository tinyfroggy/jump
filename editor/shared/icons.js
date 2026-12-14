// Icons and hover tips for the developer editors. Hand-drawn 16 x 16 line icons (no files, no fonts).
//
// - Any element with data-icon="name" gets that icon in front of its text.
// - Buttons without data-icon get one from their text when it is a common action (Save, Delete, …).
// - class "ic" (icon only) hides the text: it shows when the pointer rests on the button, with the
//   button's title (keys like "Ctrl+Z" are shown as keys).
// - data-noicon on an element keeps it as it is (no icon, no label span).
// - Every title in the page becomes a quick styled tip instead of the browser's slow one.
// - <div class="hint" data-fold> moves into an (i) tip on the heading before it.

const P = {
  plus: '<path d="M8 3v10M3 8h10"/>',
  x: '<path d="M4 4l8 8M12 4l-8 8"/>',
  check: '<path d="M3 8.5l3 3 7-7"/>',
  undo: '<path d="M5 3L2 6l3 3"/><path d="M2 6h7a3.8 3.8 0 010 7.6H6"/>',
  redo: '<path d="M11 3l3 3-3 3"/><path d="M14 6H7a3.8 3.8 0 000 7.6h3"/>',
  save: '<path d="M2.5 2.5h8.5l2.5 2.5v8.5h-11z"/><path d="M5 2.5v3.5h5V2.5"/><rect x="5" y="9" width="6" height="4.5"/>',
  play: '<path d="M5 2.8l8 5.2-8 5.2z" fill="currentColor"/>',
  download: '<path d="M8 2v8M4.5 6.5L8 10l3.5-3.5"/><path d="M2.5 11v2.5h11V11"/>',
  upload: '<path d="M8 10.5V2.5M4.5 6L8 2.5 11.5 6"/><path d="M2.5 11v2.5h11V11"/>',
  help: '<circle cx="8" cy="8" r="6"/><path d="M6.2 6.3a1.9 1.9 0 113 1.5c-.8.5-1.2.9-1.2 1.7"/><circle cx="8" cy="11.6" r=".35" fill="currentColor"/>',
  info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.2v4"/><circle cx="8" cy="4.9" r=".35" fill="currentColor"/>',
  trash: '<path d="M2.5 4.5h11M6 4.5v-2h4v2"/><path d="M4 4.5l.7 9h6.6l.7-9"/><path d="M6.8 7v4M9.2 7v4"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1"/><path d="M10.5 5.5V3a.5.5 0 00-.5-.5H3a.5.5 0 00-.5.5v7a.5.5 0 00.5.5h2.5"/>',
  rename: '<path d="M2.5 5h7M6 5v7.5"/><path d="M12 3v10M10.5 3h3M10.5 13h3"/>',
  pencil: '<path d="M10.5 2.5l3 3L6 13H3v-3z"/><path d="M9 4l3 3"/>',
  eraser: '<path d="M9.5 2.5l4 4-6.5 6.5H4l-1.5-1.5a1 1 0 010-1.4z"/><path d="M6 6l4 4M7.5 13.5h6"/>',
  bucket: '<path d="M7 2.5l5.5 5.5-4.5 4.5a1 1 0 01-1.4 0L2.5 8.4a1 1 0 010-1.4z"/><path d="M3 7.5h9"/><path d="M13.8 10.5c.4.8.7 1.4.7 1.9a.8.8 0 01-1.5 0c0-.5.3-1.1.8-1.9z" fill="currentColor"/>',
  line: '<path d="M3.5 12.5l9-9"/><circle cx="3" cy="13" r="1.3" fill="currentColor" stroke="none"/><circle cx="13" cy="3" r="1.3" fill="currentColor" stroke="none"/>',
  box: '<rect x="2.5" y="3.5" width="11" height="9" rx=".5"/>',
  frect: '<rect x="2.5" y="3.5" width="11" height="9" rx=".5" fill="currentColor"/>',
  circle: '<circle cx="8" cy="8" r="5.5"/>',
  fcircle: '<circle cx="8" cy="8" r="5.5" fill="currentColor"/>',
  pick: '<path d="M12.9 3.1a1.6 1.6 0 00-2.3 0L9.2 4.5l2.3 2.3 1.4-1.4a1.6 1.6 0 000-2.3z"/><path d="M8.4 3.7l3.9 3.9M10.3 5.7L4.4 11.6l-.4 1.9 1.9-.4 5.9-5.9"/>',
  pan: '<path d="M8 1.8v12.4M1.8 8h12.4"/><path d="M6.2 3.6L8 1.8l1.8 1.8M6.2 12.4L8 14.2l1.8-1.8M3.6 6.2L1.8 8l1.8 1.8M12.4 6.2L14.2 8l-1.8 1.8"/>',
  mirror: '<path d="M8 2v12" stroke-dasharray="1.6 1.6"/><path d="M6 4.5L2.5 12H6z" fill="currentColor"/><path d="M10 4.5l3.5 7.5H10z"/>',
  onion: '<rect x="2" y="2" width="8" height="8" rx="1" stroke-dasharray="1.6 1.4"/><rect x="6" y="6" width="8" height="8" rx="1"/>',
  grid: '<rect x="2.5" y="2.5" width="11" height="11"/><path d="M6.2 2.5v11M9.8 2.5v11M2.5 6.2h11M2.5 9.8h11" stroke-width="1"/>',
  flipH: '<path d="M8 2v12" stroke-dasharray="1.6 1.6"/><path d="M6 4.5L2.5 8 6 11.5z" fill="currentColor"/><path d="M10 4.5l3.5 3.5-3.5 3.5z"/>',
  flipV: '<path d="M2 8h12" stroke-dasharray="1.6 1.6"/><path d="M4.5 6L8 2.5 11.5 6z" fill="currentColor"/><path d="M4.5 10L8 13.5l3.5-3.5z"/>',
  clear: '<rect x="2.5" y="2.5" width="11" height="11" rx="1"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5"/>',
  resize: '<path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9"/>',
  palette: '<path d="M8 2a6 6 0 100 12c1 0 1.3-.7 1-1.5-.4-1 .2-2 1.3-2H12a2 2 0 002-2C14 4.9 11.3 2 8 2z"/><circle cx="5" cy="7.5" r=".7" fill="currentColor"/><circle cx="7.5" cy="5" r=".7" fill="currentColor"/><circle cx="10.5" cy="5.6" r=".7" fill="currentColor"/>',
  broom: '<path d="M13.5 2.5L9 7"/><path d="M8.2 6.2l1.6 1.6c.4.4.4 1 0 1.4L6 13H2.5c0-2 .6-3.6 2-5l2.3-1.8c.4-.4 1-.4 1.4 0z"/><path d="M5 13l1.5-2.5M3.5 11l2-1.5"/>',
  film: '<rect x="2.5" y="3" width="11" height="10" rx="1"/><path d="M5.5 3v10M10.5 3v10M2.5 6.3h3M2.5 9.7h3M10.5 6.3h3M10.5 9.7h3"/>',
  left: '<path d="M10 3L5 8l5 5"/>',
  right: '<path d="M6 3l5 5-5 5"/>',
  up: '<path d="M8 13.5v-11M3.5 7L8 2.5 12.5 7"/>',
  down: '<path d="M8 2.5v11M3.5 9L8 13.5 12.5 9"/>',
  refresh: '<path d="M13.2 8.5a5.2 5.2 0 11-1.6-4.2"/><path d="M12.5 1.8v3h-3"/>',
  moon: '<path d="M12.8 10.2A5.5 5.5 0 015.8 3.2a5.5 5.5 0 107 7z"/>',
  building: '<path d="M1.5 13.5h13M3 13.5V6h4.5v7.5M7.5 13.5V2.5H13v11"/><path d="M9.3 5h2M9.3 7.5h2M9.3 10h2M4.5 8.5h1.5"/>',
  leaf: '<path d="M8 14.5V8"/><path d="M8 10C5 10 2.5 8 2.5 4.5 5.5 4.5 8 6.5 8 10zM8 8.5c0-3.2 2.2-5.5 5.5-5.5 0 3.3-2.2 5.5-5.5 5.5z"/>',
  eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  tiles: '<rect x="2.5" y="2.5" width="11" height="11"/><path d="M2.5 6.2h11M2.5 9.8h11M7 2.5v3.7M10.5 6.2v3.6M5.5 9.8v3.7M10 9.8v3.7"/>',
  layers: '<path d="M8 2l6 3-6 3-6-3z"/><path d="M2 8l6 3 6-3M2 11l6 3 6-3"/>',
  image: '<rect x="2" y="3" width="12" height="10" rx="1"/><circle cx="5.5" cy="6.5" r="1.2"/><path d="M2.5 12l4-4 3 3 2-2 2.5 2.5"/>',
  map: '<path d="M2 4l4-1.5 4 1.5 4-1.5v9.5L10 13.5 6 12l-4 1.5z"/><path d="M6 2.5V12M10 4v9.5"/>',
  door: '<path d="M3.5 13.5V3a.5.5 0 01.5-.5h8a.5.5 0 01.5.5v10.5M2 13.5h12"/><circle cx="10" cy="8.5" r=".7" fill="currentColor"/>',
  room: '<rect x="2" y="3" width="12" height="10" rx="1"/><path d="M2 10.5h4.5V13M9.5 6.5H14"/>',
  crown: '<path d="M2.5 12.5h11L14 4.8l-3.5 3L8 3.2 5.5 7.8 2 4.8z"/>',
  skull: '<path d="M8 2a5 5 0 00-5 5c0 1.7.8 2.8 2 3.5V13h6v-2.5c1.2-.7 2-1.8 2-3.5a5 5 0 00-5-5z"/><circle cx="6" cy="7.5" r="1" fill="currentColor"/><circle cx="10" cy="7.5" r="1" fill="currentColor"/><path d="M7 13v-1.5M9 13v-1.5"/>',
  swap: '<path d="M2.5 5.5h10M10 3l2.5 2.5L10 8M13.5 10.5h-10M6 8l-2.5 2.5L6 13"/>',
  text: '<path d="M3 4h10M3 8h10M3 12h6"/>',
  sparkle: '<path d="M8 1.8l1.5 4.7 4.7 1.5-4.7 1.5L8 14.2l-1.5-4.7L1.8 8l4.7-1.5z"/>',
  target: '<path d="M3 3l4 10 1.6-4.2L13 7z"/>',
  dot: '<circle cx="8" cy="8" r="2.2" fill="currentColor"/><circle cx="8" cy="8" r="5.5" stroke-dasharray="1.6 1.6"/>',
  file: '<path d="M3.5 1.5h6l3 3v10h-9z"/><path d="M9.5 1.5v3h3M5.5 8h5M5.5 10.5h5"/>',
  faceLeft: '<path d="M13 8H3M7 4L3 8l4 4"/>',
  wall: '<path d="M2 3.5h12v9H2z"/><path d="M2 6.5h12M2 9.5h12M6 3.5v3M10 6.5v3M6 9.5v3"/><path d="M1.5 14.5l13-13"/>',
  warn: '<path d="M8 2.2L14.3 13.3H1.7z"/><path d="M8 6.5v3.2"/><circle cx="8" cy="11.6" r=".35" fill="currentColor"/>',
  gem: '<path d="M4.5 2.5h7L14 6l-6 7.5L2 6z"/><path d="M2 6h12M6.5 2.5L5.5 6 8 13.5 10.5 6l-1-3.5"/>',
  star: '<path d="M8 2l1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 11.3l-3.7 2 .8-4.1L2 6.3l4.2-.5z"/>',
  minus: '<path d="M3 8h10"/>',
  cut: '<circle cx="4.5" cy="11.5" r="2"/><circle cx="11.5" cy="11.5" r="2"/><path d="M6 10 12.5 2.5M10 10 3.5 2.5"/>',
  fit: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/><rect x="5.5" y="5.5" width="5" height="5" rx=".5"/>',
  anchor: '<path d="M8 4v10M4.5 7h7M2.5 9.5a5.5 5 0 0011 0"/><circle cx="8" cy="3" r="1.3"/>',
  home: '<path d="M2.5 7.5L8 3l5.5 4.5"/><path d="M4 6.5v6.5h3v-3.5h2V13h3V6.5"/>',
  search: '<circle cx="7" cy="7" r="4.2"/><path d="M10.2 10.2l3.3 3.3"/>',
  hero: '<circle cx="8" cy="4" r="2"/><path d="M8 6.2v4.3M5 8.2l3-1 3 1M6 14l2-3.5 2 3.5"/>',
  select: '<path d="M2.5 5V2.5H5M11 2.5h2.5V5M13.5 11v2.5H11M5 13.5H2.5V11" /><path d="M7 2.5h2M7 13.5h2M2.5 7v2M13.5 7v2"/>',
  move: '<path d="M8 2v12M2 8h12"/><path d="M6.2 3.8L8 2l1.8 1.8M6.2 12.2L8 14l1.8-1.8M3.8 6.2L2 8l1.8 1.8M12.2 6.2L14 8l-1.8 1.8"/>',
  shade: '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5v11" /><path d="M8 4h3M8 6.5h4.8M8 9h4.8M8 11.5h3"/>',
  outline: '<rect x="3" y="3" width="10" height="10" rx="1.5" stroke-dasharray="2 1.6"/><rect x="5.5" y="5.5" width="5" height="5" fill="currentColor" stroke="none"/>',
  wand: '<path d="M2.5 13.5l7-7"/><path d="M11 2v2M14 5h-2M13 3l-1.2 1.2M9.5 3.6l.9.9M12.4 6.5l.9.9"/>',
  keyboard: '<rect x="1.5" y="4" width="13" height="8.5" rx="1.2"/><path d="M4 6.5h.01M6.3 6.5h.01M8.6 6.5h.01M10.9 6.5h.01M4 9.2h.01M12 9.2h.01M6 10h4"/>',
  silhouette: '<path d="M8 2.5a2 2 0 110 4 2 2 0 010-4zM4.5 13.5c0-3 1.5-5.5 3.5-5.5s3.5 2.5 3.5 5.5z" fill="currentColor"/>',
  tag: '<path d="M2.5 2.5h5.3l5.7 5.7-5.3 5.3-5.7-5.7z"/><circle cx="5.3" cy="5.3" r=".9" fill="currentColor"/>',
  ramp: '<rect x="2" y="5" width="3" height="6" fill="currentColor" opacity=".35" stroke="none"/><rect x="5" y="5" width="3" height="6" fill="currentColor" opacity=".6" stroke="none"/><rect x="8" y="5" width="3" height="6" fill="currentColor" opacity=".85" stroke="none"/><rect x="2" y="5" width="12" height="6"/>',
  frames: '<rect x="2" y="4" width="4" height="8"/><rect x="6" y="4" width="4" height="8"/><rect x="10" y="4" width="4" height="8"/>',
  bolt: '<path d="M9 1.8L3.5 9H8l-1 5.2L12.5 7H8z"/>',
  history: '<path d="M2.8 8a5.2 5.2 0 115.2 5.2M2.8 12.8v-3h3"/><path d="M8 5.3V8l2.1 1.3"/>',
};

const NS = 'http://www.w3.org/2000/svg';
export function icon(name, cls = 'ic') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 16 16');
  s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = P[name] || P.dot;
  return s;
}
export const hasIcon = name => !!P[name];

// Buttons made in code: [text pattern, icon, icon only?]
const GUESS = [
  [/^delete$|^remove$/i, 'trash', true],
  [/^not a block$/i, 'trash', true],
  [/^duplicate$/i, 'copy', true],
  [/^edit$/i, 'pencil', true],
  [/^undo$/i, 'undo', true],
  [/^send back$/i, 'down', true],
  [/^bring forward$/i, 'up', true],
  [/^delete|^remove/i, 'trash'],
  [/^revert/i, 'undo'],
  [/^(cancel|close)$/i, 'x'],
  [/^(create|ok|place on the map)$/i, 'check'],
  [/^make .* enemy/i, 'skull'],
  [/^make it a block/i, 'tiles'],
  [/^replace$/i, 'swap'],
  [/^match its size/i, 'resize'],
  [/^a png/i, 'image'],
  [/^a \.json/i, 'file'],
  [/\.(png|json|js)\b/i, 'download'],
  [/^\+ |^add\b|^new\b/i, 'plus'],
];
const clean = t => t.replace(/^[+▶↻←]\s*/, '').replace(/\s*[→…]$/, '').trim();

function decorate(el) {
  if (el.hasAttribute('data-noicon')) return; // laid out by its page (a checklist row)
  if (el.tagName === 'DIV' && el.classList.contains('hint') && el.hasAttribute('data-fold')) return fold(el);
  // it already has an icon of its own (maybe inside its own layout; an (i) tip does not count)
  if ([...el.querySelectorAll('svg.ic')].some(s => !s.closest('.info'))) return;
  const text = clean(el.textContent || '');
  let name = el.dataset.icon, only = el.classList.contains('ic');
  if (!name && el.tagName === 'BUTTON') {
    const g = GUESS.find(([re]) => re.test(text));
    if (!g) return;
    [, name] = g; only = only || !!g[2];
    if (only) el.classList.add('ic');
  }
  if (!name) return;
  // the text (keeping inputs, e.g. a toggle's checkbox) goes into a label span
  const kids = [...el.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && !/^(INPUT|SELECT|SVG)$/i.test(n.tagName) && !n.classList.contains('info')));
  const lbl = document.createElement('span');
  lbl.className = 'lbl';
  if (kids.length) {
    kids[0].before(lbl);
    for (const k of kids) lbl.append(k);
    const a = lbl.firstChild, z = lbl.lastChild;
    if (a.nodeType === 3) a.data = a.data.replace(/^\s*[+▶↻←]?\s*/, '');
    if (z.nodeType === 3) z.data = z.data.replace(/\s*[→…]?\s*$/, '');
  }
  el.insertBefore(icon(name), el.querySelector(':scope > .lbl') || el.firstChild);
  if (only) {
    const title = el.getAttribute('title') || el.dataset.tip || '';
    el.dataset.tip = !title ? text : title.length <= 12 && text && !title.startsWith(text) ? `${text} (${title})` : title.startsWith(text) || !text ? title : `${text}: ${title}`;
    el.removeAttribute('title');
    if (text) el.setAttribute('aria-label', text);
  }
}
// Hints marked data-fold become one (i) on the nearest heading before them (looking outwards through
// their containers). A container that renders again reuses its (i), so they never pile up.
const folded = new WeakMap();
function fold(hint) {
  const box = hint.parentElement;
  if (!box) return;
  const hints = [...box.querySelectorAll(':scope > div.hint[data-fold]')];
  const text = hints.map(x => x.textContent.trim()).join('\n');
  let head = null;
  for (let el = hint; el && !head && !/^(ASIDE|DIALOG|BODY)$/.test(el.tagName); el = el.parentElement) {
    head = el.previousElementSibling;
    while (head && !/^H[23]$/.test(head.tagName)) head = head.previousElementSibling;
  }
  let i = folded.get(box);
  if (!i || !i.isConnected) { i = infoTip(text); folded.set(box, i); if (head) head.append(i); else hint.before(i); }
  else i.dataset.tip = text;
  for (const x of hints) x.remove();
}
// A small (i) that shows `text` on hover.
export function infoTip(text) {
  const s = document.createElement('span');
  s.className = 'info';
  s.dataset.tip = text;
  s.tabIndex = 0;
  s.append(icon('info'));
  return s;
}

const SEL = 'button, [data-icon], div.hint[data-fold]';
function scan(root) {
  if (root.nodeType !== 1) return;
  if (root.matches(SEL)) decorate(root);
  for (const el of root.querySelectorAll(SEL)) decorate(el);
}

// --- tips ------------------------------------------------------------------------------------------
let tipEl = null, tipFor = null, tipT = 0;
function tipBox() {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'tip'; document.body.append(tipEl); }
  return tipEl;
}
function showTip(el) {
  if (!el.isConnected) return;
  const raw = el.dataset.tip;
  if (!raw) return;
  const box = tipBox();
  const m = /^(.*?)\s*\(([^()]{1,14})\)$/.exec(raw);  // "Undo (Ctrl+Z)": the key as a key cap
  box.replaceChildren(m ? m[1] : raw);
  if (m) { const k = document.createElement('span'); k.className = 'kbd'; k.textContent = m[2]; box.append(' ', k); }
  box.classList.add('show');
  const r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
  let x = r.left + r.width / 2 - b.width / 2, y = r.bottom + 6;
  if (y + b.height > innerHeight - 4) y = r.top - b.height - 6;
  x = Math.max(4, Math.min(innerWidth - b.width - 4, x));
  box.style.left = `${x}px`; box.style.top = `${y}px`;
}
function hideTip() { clearTimeout(tipT); tipFor = null; if (tipEl) tipEl.classList.remove('show'); }
function over(e) {
  const el = e.target.closest && e.target.closest('[title], [data-tip]');
  if (!el || el.tagName === 'IFRAME') return;   // a frame's title is for screen readers, not a tip
  if (el.hasAttribute('title')) { if (el.title) el.dataset.tip = el.title; el.removeAttribute('title'); }
  if (el === tipFor) return;
  hideTip();
  if (!el.dataset.tip) return;
  tipFor = el;
  tipT = setTimeout(() => showTip(el), el.classList.contains('info') ? 80 : 350);
}

let started = false;
export function startIcons() {
  if (started) return; started = true;
  scan(document.body);
  new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) scan(n); }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('pointerover', over);
  document.addEventListener('pointerout', e => { if (tipFor && !tipFor.contains(e.relatedTarget)) hideTip(); });
  document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('.info'); if (el) { hideTip(); tipFor = el; showTip(el); } });
  document.addEventListener('focusout', hideTip);
  for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, hideTip, true);
}
