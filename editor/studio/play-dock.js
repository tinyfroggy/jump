// JUMP Studio: play the game right beside the editors. The Play button opens the game in a panel
// on the right of the Studio, at the room you are working on; every save in any editor reloads it
// there (after a short pause), so you change something on the left and try it on the right. The
// game's own "Back to editing" button (it runs with embed=1) closes the panel. Drag its left edge
// to make it wider or narrower; the width is remembered.

import { h, toast } from '../shared/common.js';
import { playChoiceLabel } from './play-options.js'; // one gear vocabulary everywhere (BEG-16)

// --- pure (tests/editor/studio.test.mjs) ----------------------------------------------------------
// The game's address from the Studio (editor/index.html): the room to start in, embed=1 (its back
// button then closes the panel) and v, a number that changes on every reload so the newest saved
// maps load (the game ignores it).
export function dockUrl(room, { v = null, grant = null, embed = true } = {}) {
  const q = new URLSearchParams();
  q.set('playtest', room || 'A1');
  if (grant) q.set('grant', grant);
  if (embed) q.set('embed', '1');
  if (v !== null && v !== undefined) q.set('v', String(v));
  return `../?${q}`;
}
export const DOCK_MIN = 320;
export const clampDock = (w, total) => Math.round(Math.max(DOCK_MIN, Math.min(Math.max(DOCK_MIN, total * 0.7), Number(w) || 0)));
const WIDTH_KEY = 'jump-studio:dock-width';

// --- the panel ---------------------------------------------------------------------------------------
//   host      the element the panel sits in (the Studio's #frames)
//   rooms     async () -> [[id, name]] for the room picker
export function createPlayDock({ host, rooms }) {
  let room = 'A1', v = 0, openNow = false, reloadT = 0;
  const frame = h('iframe', { class: 'dock-frame', title: 'The game', allow: 'autoplay; gamepad; fullscreen', allowfullscreen: '' });
  const pick = h('select', { class: 'dock-room', title: 'The room the game starts in', 'aria-label': 'Start in room', onchange: () => { room = pick.value; load(); } });
  const grant = h('select', { class: 'dock-grant', title: 'Start with: everything (all guns and the Hook) or sword only', 'aria-label': 'Start with', onchange: () => load() },
    h('option', { value: 'everything' }, playChoiceLabel('everything')), h('option', { value: 'sword' }, playChoiceLabel('sword')));
  const grip = h('div', { class: 'dock-grip', title: 'Drag to make the game wider or narrower', role: 'separator', 'aria-orientation': 'vertical' });
  const panel = h('aside', { class: 'playdock', hidden: true, 'aria-label': 'Play the game' },
    grip,
    h('div', { class: 'dock-bar' },
      h('span', { class: 'dock-title', 'data-icon': 'play' }, 'Play'), pick, grant, h('span', { class: 'grow' }),
      h('button', { class: 'ic', 'data-icon': 'refresh', title: 'Start the room again (with what is saved now)', onclick: () => load() }, 'Again'),
      h('button', { class: 'ic', 'data-icon': 'right', title: 'Open the game in its own tab', onclick: () => window.open(dockUrl(room, { grant: grantNow(), embed: false }), 'jump-playtest') }, 'Tab'),
      h('button', { class: 'ic', 'data-icon': 'x', title: 'Close the game (or the game\'s own Back to editing button)', onclick: () => close() }, 'Close')),
    h('div', { class: 'dock-game' }, frame),
    h('div', { class: 'dock-foot' }, 'Click the game to play. Every save reloads it here.'));
  host.append(panel);
  const grantNow = () => (grant.value === 'sword' ? 'none' : null);
  const setWidth = w => { const px = clampDock(w, host.clientWidth || innerWidth); host.style.setProperty('--dockw', `${px}px`); return px; };
  setWidth(Number(localStorage.getItem(WIDTH_KEY)) || 560);

  grip.addEventListener('pointerdown', e => {
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    host.classList.add('dock-dragging');
    const right = host.getBoundingClientRect().right;
    const move = ev => setWidth(right - ev.clientX);
    const up = ev => {
      grip.releasePointerCapture(ev.pointerId);
      host.classList.remove('dock-dragging');
      grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up);
      try { localStorage.setItem(WIDTH_KEY, String(setWidth(right - ev.clientX))); } catch { /* private window */ }
    };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up);
  });

  async function fillRooms() {
    const list = await rooms().catch(() => []);
    if (!list.some(([id]) => id === room)) list.unshift([room, '']);
    pick.replaceChildren(...list.map(([id, name]) => h('option', { value: id, selected: id === room }, name ? `${id} · ${name}` : id)));
  }
  function load() {
    clearTimeout(reloadT); reloadT = 0;
    frame.src = dockUrl(room, { v: ++v, grant: grantNow() });
    setTimeout(() => { try { frame.focus(); frame.contentWindow.focus(); } catch { /* loading */ } }, 300);
  }
  async function open(at, { choice = null } = {}) {
    if (at) room = at;
    if (choice === 'sword' || choice === 'everything') grant.value = choice; // the Play popover's "Start with"
    openNow = true;
    panel.hidden = false; host.classList.add('docked');
    setWidth(Number(localStorage.getItem(WIDTH_KEY)) || 560);
    await fillRooms();
    load();
  }
  function close() {
    openNow = false; clearTimeout(reloadT); reloadT = 0;
    panel.hidden = true; host.classList.remove('docked');
    frame.src = 'about:blank';
  }
  // A save somewhere: the game reloads at the same room, once the saves settle.
  function notifySaved() {
    if (!openNow) return;
    clearTimeout(reloadT);
    reloadT = setTimeout(() => { load(); toast('Saved: the game is up to date.', 1600); }, 700);
  }
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
    if (e.data && e.data.jump === 'back-to-editing') close();
  });
  return { open, close, notifySaved, isOpen: () => openNow, room: () => room };
}
