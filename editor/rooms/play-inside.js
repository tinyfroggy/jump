// JUMP Room editor: "Play here" — the play-test game inside a panel over the canvas area,
// instead of a new tab. The editor page stays loaded underneath (undo history and view kept).
//
// Opening saves first through the editor's own save path (save(true): the same saveSections
// write Ctrl+S uses, but in place, with no page reload). If that save fails, the Checks panel
// already shows the problems and the panel never opens. While the panel is open, every later
// successful save reloads the game at the same room (debounced, never while typing) and a
// small "Updated" toast confirms it. Closing unloads the game (src=about:blank).
//
// Keys: the game gets the keys and the gamepad while the panel has focus. One Esc pauses the
// game as usual; pressing Esc again quickly (within ESC_WINDOW_MS) closes the panel (or use
// the "Back to editing" button — the game's own back button also closes the panel when the
// game runs embedded). P opens (or refocuses) the panel; Shift+P is the old new-tab play.
import { h, toast, openPlay, isTyping } from '../shared/common.js';

// --- pure logic (node-tested in tests/editor/play-inside.test.mjs) ----------------------------
// The game's grant values (js/main.js): grant=none starts with the sword only (no guns, no
// Hook); no grant param starts with every gun and the Hook.
export const GRANT_CHOICES = ['sword', 'everything'];
export function grantParam(choice) {
  return choice === 'sword' ? 'none' : null;
}

// The play-test URL for a room. `from` is the neighbour to arrive from ('' = default door).
// `embed: true` (the default) tells the game it runs inside this panel: its "Back to the
// editor" button then closes the panel instead of navigating away. `v` is a cache-buster the
// game ignores; a fresh value on every (re)load guarantees the newest saved maps are loaded.
export function buildPlayUrl(room, { from = '', grant = null, embed = true, v = null } = {}) {
  const q = new URLSearchParams();
  q.set('playtest', room);
  if (from) q.set('from', from);
  if (grant) q.set('grant', grant);
  if (embed) q.set('embed', '1');
  if (v !== null && v !== undefined) q.set('v', String(v));
  return `../../?${q}`;
}

export const ESC_WINDOW_MS = 1200;
// Two Esc presses this close together mean "back to editing". One Esc alone just pauses.
export function isDoubleEsc(lastEsc, now, windowMs = ESC_WINDOW_MS) {
  return lastEsc > 0 && now >= lastEsc && now - lastEsc <= windowMs;
}

// A hot reload may fire only while the panel is open, nobody is typing in the editor, and no
// dialog is in the way. `typing`/`dialogOpen` postpone it (the caller retries shortly after).
export function shouldHotReload({ open, typing = false, dialogOpen = false }) {
  return !!open && !typing && !dialogOpen;
}

// The game's first-frame signal (js/main.js posts { jump: 'playing' }): until it arrives the
// panel may still be showing a black canvas while the game boots — wide rooms especially —
// so the loading message stays on top and the host is only told "played" then (V2-beginner-1/9).
export function isPlayingSignal(data) {
  return !!data && data.jump === 'playing';
}
// Past this long without a first frame, the loading text says so plainly instead of implying
// all is well (the game may have failed to start in this panel).
export const PLAYING_WAIT_MS = 25000;

// --- the panel ---------------------------------------------------------------------------------
const RELOAD_MS = 600; // debounce after a save before reloading the game

export function createPlayPanel({ container, getRoom, getFrom, isDirty, saveNow, returnFocus = null, onPlaying = null }) {
  const frame = h('iframe', {
    class: 'playFrame', title: 'Game (play-test)',
    allow: 'autoplay; gamepad; fullscreen', allowfullscreen: '',
  });
  const title = h('span', { class: 'playTitle' }, 'Playing');
  const grantSelect = h('select', { title: 'Start with: Everything (all guns and the Hook) or Sword only' },
    h('option', { value: 'everything' }, 'Everything'),
    h('option', { value: 'sword' }, 'Sword only'));
  const restartBtn = h('button', { title: 'Start this room again' }, 'Restart room');
  const tabBtn = h('button', { title: 'Open this play-test in a new browser tab instead (Shift+P in the editor)' }, 'Open in a new tab');
  const backBtn = h('button', { class: 'primary', title: 'Close the game and go back to editing. Inside the game: press Esc twice, quickly' }, 'Back to editing (Esc twice)');
  const bar = h('div', { class: 'playBar' },
    title,
    h('label', { class: 'playStart' }, 'Start with: ', grantSelect),
    restartBtn, tabBtn,
    h('span', { class: 'grow' }),
    backBtn);
  const loadingEl = h('div', { class: 'playLoading' }, 'Starting the game…');
  const overlay = h('div', { class: 'playInside', hidden: '' },
    bar,
    h('div', { class: 'playFrameWrap' }, loadingEl, frame));
  container.append(overlay);

  const state = {
    open: false, opening: false, room: null, from: '', choice: 'everything',
    lastEsc: 0, reloadTimer: 0, pendingUpdated: false, playing: false, playingTimer: 0,
  };

  const gameUrl = (embed = true, v = Date.now()) => buildPlayUrl(state.room, {
    from: state.from, grant: grantParam(state.choice), embed, v,
  });

  function focusGame() {
    try { frame.focus(); } catch { /* not focusable yet */ }
    try { if (frame.contentWindow) frame.contentWindow.focus(); } catch { /* loading */ }
  }

  // Esc twice, quickly, inside the game closes the panel. The game itself still gets the first
  // Esc (it pauses), so nothing about normal play changes. Same-origin only; errors are ignored.
  function attachEscKeys() {
    try {
      const doc = frame.contentWindow && frame.contentWindow.document;
      if (doc && !doc.__jumpPlayEsc) {
        doc.__jumpPlayEsc = true;
        doc.addEventListener('keydown', e => {
          if (e.key !== 'Escape') return;
          const now = Date.now();
          if (isDoubleEsc(state.lastEsc, now)) { state.lastEsc = 0; close(); }
          else state.lastEsc = now;
        }, true);
      }
    } catch { /* the game is still loading, or not same-origin: the button still closes */ }
  }

  function loadGame() {
    if (!state.room) return;
    // Back to "starting" until the game's first frame says otherwise: the loading line sits
    // ABOVE the frame (play-inside.css) so a still-booting wide room never reads as a broken
    // black rectangle with no explanation.
    state.playing = false;
    loadingEl.hidden = false;
    loadingEl.textContent = 'Starting the game…';
    clearTimeout(state.playingTimer);
    state.playingTimer = setTimeout(() => {
      if (state.open && !state.playing) loadingEl.textContent = 'The preview is taking a long time — if the game does not appear, try “Open in a new tab” above.';
    }, PLAYING_WAIT_MS);
    frame.src = gameUrl(true, Date.now());
  }

  frame.addEventListener('load', () => {
    if (!state.open) return; // about:blank after closing
    attachEscKeys();
    focusGame(); // keys and the gamepad go to the game
  });

  // The game's own "Back to the editor" button (embedded mode) asks us to close the panel.
  // Its first rendered frame posts { jump: 'playing' }: only then is the room "played".
  addEventListener('message', e => {
    if (!state.open) return;
    if (e.source !== frame.contentWindow) return;
    if (e.data && e.data.jump === 'back-to-editing') close();
    if (isPlayingSignal(e.data) && !state.playing) {
      state.playing = true;
      clearTimeout(state.playingTimer); state.playingTimer = 0;
      loadingEl.hidden = true;
      if (state.pendingUpdated) { state.pendingUpdated = false; toast('Updated', 1400); }
      if (onPlaying) { try { onPlaying(state.room); } catch { /* host callback */ } }
    }
  });

  function close() {
    if (!state.open) return;
    state.open = false;
    state.lastEsc = 0;
    clearTimeout(state.reloadTimer); state.reloadTimer = 0;
    clearTimeout(state.playingTimer); state.playingTimer = 0;
    state.playing = false;
    state.pendingUpdated = false;
    frame.src = 'about:blank'; // unload the game so it costs no frames or sound while closed
    overlay.hidden = true;
    if (returnFocus) returnFocus();
    else { try { document.getElementById('play')?.focus(); } catch { /* no play button here */ } }
  }

  // Open the panel at the editor's current room. Unsaved work is saved first (in place, via
  // the editor's save path); a failed save shows its problems in Checks and opens nothing.
  async function open() {
    if (state.open) { focusGame(); return true; }
    if (state.opening) return false;
    const room = getRoom();
    if (!room) return false;
    if (isDirty && isDirty()) {
      state.opening = true;
      let ok = false;
      try { ok = await saveNow(); } catch { ok = false; }
      state.opening = false;
      if (!ok) { toast('Not playing yet: fix the problems (see Checks), then press P again.', 4000); return false; }
    }
    state.room = room;
    state.from = getFrom ? (getFrom() || '') : '';
    state.open = true;
    state.lastEsc = 0;
    title.textContent = `Playing: ${room}`;
    grantSelect.value = state.choice;
    overlay.hidden = false;
    loadGame();
    return true;
  }

  // After a successful save while the panel is open: reload the game at the same room, once
  // things settle. Typing in the editor (or an open dialog) postpones the reload, so the game
  // never restarts under someone's fingers; it fires as soon as they stop.
  function notifySaved() {
    if (!state.open) return;
    clearTimeout(state.reloadTimer);
    state.reloadTimer = setTimeout(fireReload, RELOAD_MS);
  }
  function fireReload() {
    state.reloadTimer = 0;
    const typing = isTyping(document.activeElement);
    const dialogOpen = !!document.querySelector('dialog[open]');
    if (!shouldHotReload({ open: state.open, typing, dialogOpen })) {
      if (state.open) state.reloadTimer = setTimeout(fireReload, RELOAD_MS);
      return;
    }
    state.pendingUpdated = true;
    loadGame();
  }

  restartBtn.onclick = () => { if (state.open) loadGame(); };
  backBtn.onclick = () => close();
  // The panel's own button: a new tab with exactly what the panel is playing.
  tabBtn.onclick = () => {
    openPlay(buildPlayUrl(state.room, { from: state.from, grant: grantParam(state.choice), embed: false }), null);
  };
  grantSelect.onchange = () => {
    state.choice = grantSelect.value;
    if (state.open) loadGame();
  };

  // The play-test as a new tab (Shift+P in the editor): always the editor's current room and
  // arrival door, with the panel's "Start with" choice; never embedded, so the tab's own
  // "Back to the editor" behaves as before.
  function tabUrl() {
    return buildPlayUrl(getRoom(), {
      from: getFrom ? (getFrom() || '') : '',
      grant: grantParam(state.choice), embed: false,
    });
  }

  return {
    open, close, notifySaved, focusGame, tabUrl,
    isOpen: () => state.open,
    choice: () => state.choice,
  };
}
