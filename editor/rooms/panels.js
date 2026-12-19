// JUMP Room editor: the page's panels. The right side is four tabs (Selected, Room, Doors,
// Checks) instead of one long column; the world map floats over the stage and folds away; the
// header's rarely used buttons live in the More menu. DOM only; rooms.js owns what is in them.

export const TAB_KEY = 'jump-editor:right-tab';
export const MAP_KEY = 'jump-editor:map-folded';
export const TABS = ['sel', 'room', 'doors', 'checks'];
const tabOk = t => TABS.includes(t);

let current = 'sel', chosen = false;
export const currentTab = () => current;
// Has the person picked a tab themselves (this visit or an earlier one)? Until then the editor
// may open the tab that matters (Checks, for a room of your own with steps left).
export const tabChosen = () => chosen;

// Show one tab of the right panel. A tab the person picks (remember) is kept for the next visit.
export function showTab(id, remember = true) {
  current = tabOk(id) ? id : 'sel';
  for (const b of document.querySelectorAll('#rtabs [data-tab]')) {
    const on = b.dataset.tab === current;
    b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on));
  }
  for (const p of document.querySelectorAll('.rpane')) p.hidden = p.dataset.pane !== current;
  if (!remember) return;
  chosen = true;
  try { localStorage.setItem(TAB_KEY, current); } catch { /* private window: not remembered */ }
}
// A small count on a tab (the Checks tab: steps left), or none.
export function tabBadge(id, text) {
  const b = document.querySelector(`#rtabs [data-tab="${id}"]`);
  if (!b) return;
  let n = b.querySelector('.tab-n');
  if (!text) { if (n) n.remove(); return; }
  if (!n) { n = document.createElement('span'); n.className = 'tab-n'; b.append(n); }
  n.textContent = text;
}

// Fold or open the floating world map. Placing a room on the map opens it.
export function setMapFolded(folded) {
  const box = document.getElementById('mapFloat'), btn = document.getElementById('mapToggle');
  if (!box) return;
  box.classList.toggle('folded', !!folded);
  if (btn) { btn.setAttribute('aria-expanded', String(!folded)); btn.classList.toggle('on', !folded); btn.title = folded ? 'Show the world map' : 'Hide the world map'; }
  try { localStorage.setItem(MAP_KEY, folded ? '1' : ''); } catch { /* private window */ }
}

export function initPanels() {
  let saved = null;
  try { saved = localStorage.getItem(TAB_KEY); } catch { /* private window */ }
  for (const b of document.querySelectorAll('#rtabs [data-tab]')) b.onclick = () => showTab(b.dataset.tab);
  if (saved && tabOk(saved)) showTab(saved); else showTab('sel', false);
  let folded = false;
  try { folded = localStorage.getItem(MAP_KEY) === '1'; } catch { /* private window */ }
  setMapFolded(folded);
  const toggle = document.getElementById('mapToggle');
  if (toggle) toggle.onclick = () => setMapFolded(!document.getElementById('mapFloat').classList.contains('folded'));
  // The More menu closes after a pick and on a click anywhere else.
  const more = document.getElementById('moreMenu');
  if (more) {
    more.addEventListener('click', e => { if (e.target.closest('.more-pop button, .more-pop a')) more.open = false; });
    addEventListener('pointerdown', e => { if (more.open && !more.contains(e.target)) more.open = false; });
  }
}
