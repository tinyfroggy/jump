// JUMP developer editors: shared data access, the dev server API, files and the tile legend.
//
// The editors' data is js/works/custom-data.js (see js/works/custom/custom.js for its shape). The dev server
// (tools/serve.mjs) saves it with POST /__dev/custom and runs the map author tool, which validates
// it and regenerates js/works/room-maps.js. Without the dev server the editors still work and can
// export / import the same data as JSON.

import { recordSnapshot } from './history-store.js';
import { adoptSavedDetailed, applyInPlace, conflictText, adoptHeldGens } from './save-merge.js';
import { heroSource } from '../../js/core/art.js';
import { FOE_OF, FOE_NAMES, AIR_FOES, GAME_FOE_GLYPHS } from '../../js/works/foes/glyphs.js';

export const EMPTY = () => ({ version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} });
const clone = o => JSON.parse(JSON.stringify(o));

// The newest saved data, never a cached copy.
// R-ROOMDATA-16/-17/-18: with the dev server on, the data is read between two equal answers of
// /__dev/names, so `loadedGens()` says which drawing each name held in exactly this data. A save
// sends them back and the server refuses one that would put an edit or a reference on a drawing
// that has changed identity since (renamed away and its name reused, swapped, drawn again).
let lastGens = null;
export function loadedGens() { return lastGens ? clone(lastGens) : null; }
export function setLoadedGens(gens) { lastGens = gens ? clone(gens) : null; }
async function fetchGens() {
  try {
    const r = await fetch('/__dev/names', { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.ok && j.gens && typeof j.gens === 'object' ? j.gens : null;
  } catch { return null; }
}
let lastLoadedData = null;
export async function loadData() {
  const done = d => { lastLoadedData = clone(d); return d; };
  const importData = async () => {
    const m = await import(`../../js/works/custom-data.js?t=${Date.now()}`);
    return done({ ...EMPTY(), ...clone(m.default || {}) });
  };
  if (!(await serverUp())) { lastGens = null; return importData(); }
  for (let tries = 0; tries < 4; tries++) {
    const before = await fetchGens();
    const data = await importData();
    const after = before && await fetchGens();
    if (before && after && JSON.stringify(before) === JSON.stringify(after)) { lastGens = before; return done(data); }
    if (!before) { lastGens = null; return done(data); }
  }
  lastGens = null; // saves kept landing in between: no generations, the server's history applies
  return importData();
}

// Server liveness (PER-4, BEG-7): a successful ping is trusted for a short while, a failed
// one is never cached — so a server started (or restarted) after this page loaded is seen on
// the next check instead of "not running" for the page's whole life. Concurrent probes share
// one ping. `serverUp(true)` always re-pings.
let up = null, upCheckedAt = 0, upProbe = null;
const UP_CACHE_MS = 30000;
export const SERVER_DOWN_HINT = 'The dev server is not running: the game server stopped, but your work is still here in this editor and has not been lost. Restart the server (npm start, or PORT=8080 node tools/serve.mjs), keep this page open, and press Save again — saving retries on its own when the server is back. (Export JSON also keeps a copy.)';
export function noteServerDown() { up = false; upCheckedAt = 0; }
// The server's news about the person's work (it could not be loaded, or part of it is set aside):
// said once per page, not on every re-ping.
let noticeSaid = null;
function tellNotice(notice) {
  if (!notice || notice === noticeSaid || typeof document === 'undefined') return;
  noticeSaid = notice;
  try { toast(notice, 15000); } catch { noticeSaid = null; /* page not ready: say it on the next ping */ }
}
export async function serverUp(force = false) {
  if (upProbe) return upProbe;
  if (!force && up === true && Date.now() - upCheckedAt < UP_CACHE_MS) return true;
  upProbe = (async () => {
    try {
      const r = await fetch('/__dev/ping', { cache: 'no-store' });
      const answer = r.ok ? await r.json() : null;
      up = !!answer && answer.ok === true;
      tellNotice(answer && answer.notice);
      upCheckedAt = up ? Date.now() : 0;
    } catch { up = false; upCheckedAt = 0; }
    return up;
  })();
  watchServerUp();
  try { return await upProbe; } finally { upProbe = null; }
}

// The shared "is this editor unsaved?" wording of every editor's #state footer (PER-8:
// embed.js uses the same reading for its solo-page beforeunload guard).
export const stateSaysUnsaved = text => /unsaved|not saved/i.test(text || '');

// Watching the server in a browser page (BEG-7): re-ping every 15 s and whenever the page
// becomes visible again, and when the answer changes, repaint the shared #server footer (and
// re-enable the Save buttons a down-at-boot page disabled) plus fire a `jump:server` window
// event the Studio pill listens to. One watcher per page, started by the first serverUp()
// call in a real browser document; a no-op in Node tests.
let serverWatchStarted = false;
function paintServerState(isUp) {
  try {
    const el = document.getElementById('server');
    if (el) el.innerHTML = isUp
      ? '<span style="color:var(--green)">dev server: saving on</span>'
      : '<span style="color:var(--red)">dev server stopped: your work is kept here and will save when the server is back (restart it with npm start, keep this page open)</span>';
    if (isUp) {
      for (const sel of ['#save', '#validate', '#play']) {
        const b = document.querySelector(sel);
        if (b) b.disabled = false;
      }
      const a = document.getElementById('autosave');
      const label = a && a.closest && a.closest('label');
      if (label) label.hidden = false;
    }
    window.dispatchEvent(new CustomEvent('jump:server', { detail: { up: isUp } }));
  } catch { /* a footer that cannot be painted must never break a save */ }
}
export function watchServerUp() {
  if (serverWatchStarted || typeof document === 'undefined' || typeof window === 'undefined' || typeof setInterval !== 'function') return;
  if (typeof document.getElementById !== 'function') return;
  serverWatchStarted = true;
  let last = up;
  const check = async () => {
    const nowUp = await serverUp(true);
    if (last === null || last === undefined) { last = nowUp; return; }
    if (nowUp !== last) { last = nowUp; paintServerState(nowUp); }
  };
  // Baseline from the probe already in flight when the watcher started, so the first
  // later change (server back, or server stopped) is painted instead of being silently
  // taken as the starting point.
  serverUp().then(v => { if (last === null || last === undefined) last = v; }).catch(() => {});
  const timer = setInterval(() => { check().catch(() => {}); }, 15000);
  if (timer && typeof timer.unref === 'function') timer.unref();
  try { document.addEventListener('visibilitychange', () => { if (!document.hidden) check().catch(() => {}); }); } catch { /* older/stub documents */ }
}

// Save (or with check: only validate) this editor's sections over the newest saved data, so two
// editors open at once never undo each other's work. Returns { ok, saved, errors, out }.
// Every successful real save also keeps a copy in this browser's history (editor/shared/history-store.js);
// a history failure must never fail the save itself.
//
// base (optional): the sections as this editor last loaded or saved them. With it, the editor
// sends { sections, base } and the dev server merges each section entry by entry against the file
// as it is inside its save queue (editor/shared/save-merge.js), so another editor's newer work in
// a shared section (foes, sprites, ...) is kept and two overlapping saves cannot overwrite one
// another with stale copies (ART-9, R-ART-2). Without a base the sent sections still replace only
// those sections on the server, leaving every other section from the newest saved file intact.
// The result has `sections` (exactly what was saved, for the editor to adopt and use as its next
// base) and `conflicts` (entries changed on both sides).
function editorName(editor) {
  return editor || (typeof location !== 'undefined' && location.pathname.includes('/art/') ? 'Art editor' : location.pathname.includes('/enemies/') ? 'Enemy editor' : location.pathname.includes('/bosses/') ? 'Boss editor' : location.pathname.includes('/texts/') ? 'Text editor' : 'Room editor');
}
// BEG-7: a save that cannot reach the server is not lost — keep the attempted work as a
// browser-local History copy ("Kept here — not saved") so it can be looked at, downloaded or
// put back even if this page is closed before the server returns.
// V1-PER-2: the backup must not depend on reaching the (dead) server: when loadData's
// cache-busted import fails, merge over the last data this page successfully loaded, and
// failing that keep the attempted sections alone (History normalizes partial data) —
// never throw the attempted work away with only a console line.
export function backupData(sections, loaded) {
  return loaded ? { ...clone(loaded), ...clone(sections) } : clone(sections);
}
async function keepLocalBackup(sections, editor) {
  let loaded = null;
  try { loaded = await loadData(); } catch { loaded = lastLoadedData; }
  try {
    await recordSnapshot(backupData(sections, loaded), editorName(editor), { label: 'Kept here — not saved (server stopped)' });
  } catch (e) {
    console.warn('local backup of an unsaved save failed', e);
    if (typeof document !== 'undefined') {
      try { toast('Your work is safe in this editor, but the local backup copy could not be kept. Use Export JSON to keep a copy before closing.', 9000); } catch { /* no toast here */ }
    }
  }
}
// V5-coverage-5: the warnings a save answers with ride on every save until the thing behind
// them is fixed (room quality warnings, the outside copy that cannot be written). Toasting the
// same text on every auto-save kept a 9 s warning over whatever the person just did, while the
// header chip / Checks already show room warnings. Toast each distinct warning set once; a
// clean save (or a different set) makes the next occurrence news again.
let warningsToasted = '';
const warningTextOf = warnings => typeof warnings === 'string' ? warnings : (Array.isArray(warnings) ? warnings.join('\n') : '');
// The fresh warning text ('' when this exact set was already shown), WITHOUT spending it:
// an editor that will fold the warnings into its own "Saved." toast peeks here, and only
// marks them shown once that combined toast is actually on screen (V7-persistence-2: a
// manual "Saved." used to replace the warnings toast in the same tick, marker spent, so a
// manual-first page never showed the warnings at all).
export function freshWarningText(warnings) {
  const text = warningTextOf(warnings);
  return text === warningsToasted ? '' : text;
}
export function markWarningsShown(warnings) { warningsToasted = warningTextOf(warnings); }
export function freshWarnings(warnings) {
  const text = freshWarningText(warnings);
  markWarningsShown(warnings);
  return text;
}
// Toast `mainText` together with a deferred save's fresh server warnings (the result's
// `freshWarnings`, set by saveSections when the caller passed deferWarnings), marking the
// warnings shown only when the toast really happens. With no main text this toasts the
// warnings alone; with neither it says nothing (and spends nothing).
export function toastSaveText(result, mainText, ms = 9000) {
  const warn = result && typeof result.freshWarnings === 'string' ? result.freshWarnings : '';
  const text = [mainText, warn].filter(Boolean).join('\n');
  if (!text) return false;
  toast(text, ms);
  if (warn) markWarningsShown(warn);
  return true;
}
export async function saveSections(sections, { check = false, editor = null, base = null, renames = null, renamedBlocks = null, recreated = null, gens = null, deferWarnings = false } = {}) {
  if (!(await serverUp())) {
    if (!check) await keepLocalBackup(sections, editor);
    return { ok: false, serverDown: true, errors: [SERVER_DOWN_HINT] };
  }
  const payload = base ? { sections: clone(sections), base: clone(base), check } : { sections: clone(sections), check };
  // R-ROOMDATA-7: an Art drawing/block rename carries its rename maps so the dev server can
  // update scenery/foes/blocks that another editor saved meanwhile against the old names.
  if (base && renames && typeof renames === 'object' && !Array.isArray(renames)) payload.renames = clone(renames);
  if (base && renamedBlocks && typeof renamedBlocks === 'object' && !Array.isArray(renamedBlocks)) payload.renamedBlocks = clone(renamedBlocks);
  // R-ROOMDATA-14: names deleted and drawn again since the last save are new drawings.
  if (base && Array.isArray(recreated) && recreated.length) payload.recreated = [...recreated];
  if (base && gens && typeof gens === 'object') payload.gens = clone(gens);
  let answered = false;
  try {
    const r = await fetch('/__dev/custom', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    answered = true;
    const result = await r.json();
    if (result.ok && !check && result.saved !== false) {
      try {
        await recordSnapshot(result.data || await loadData(), editorName(editor));
      } catch (e) { console.warn('history snapshot failed', e); }
      tellStudio({ type: 'studio:saved', sections: Object.keys(sections) });
    }
    // PER-11: server warnings (rename history / outside-work copy trouble) must reach the
    // person, in every editor, not ride invisibly on the response. PER-7: an oversize save
    // says how big and what to do instead of a bare refusal.
    // A check (the live one runs after every edit) shows its warnings in Checks, not as a toast.
    // deferWarnings (V7-persistence-2): the caller folds the fresh set into its own success
    // toast via toastSaveText, so it is neither toasted here nor marked shown here — it
    // comes back on the result as `freshWarnings` and is spent only when actually shown.
    let freshText = '';
    if (!check && Array.isArray(result.warnings) && result.warnings.length) {
      console.warn('save warnings', result.warnings);
      freshText = freshWarningText(result.warnings); // unchanged warnings were already toasted (V5-coverage-5)
      if (!deferWarnings) {
        if (freshText && typeof document !== 'undefined') { try { toast(freshText, 9000); } catch { /* no toast here */ } }
        markWarningsShown(result.warnings);
      }
    } else if (!check) freshWarnings([]); // a clean save: the next warning is news again
    result.freshWarnings = freshText;
    if (result.code === 'too-large' && typeof document !== 'undefined') {
      try { toast((result.errors || ['Your work is too large to save.'])[0], 9000); } catch { /* no toast here */ }
    }
    return base ? { ...result, sections: result.sections ?? clone(sections), conflicts: result.conflicts || [] } : result;
  } catch (e) {
    // The server answered but unreadably (a 500 page): that is not "server stopped".
    if (answered) return { ok: false, errors: [`save failed: the server answered but its answer could not be read (${e.message}). Nothing was saved; try saving again.`] };
    noteServerDown();
    if (!check) await keepLocalBackup(sections, editor);
    return { ok: false, serverDown: true, errors: [`${SERVER_DOWN_HINT} (save failed: ${e.message})`] };
  }
}

// An editor's saves of shared sections, merged with what other editors saved since (ART-9).
//   const saver = sectionSaver(['foes'], () => data);  after loading data
//   const r = await saver.save(extra?, opts?)          saves those sections (plus `extra`, whole)
// It keeps the base (the sections as last loaded or saved), and after a good save brings the
// editor's data up to what was saved (other editors' entries in, the person's newer edits kept).
// r.conflictText says, in plain words, which entries were changed on both sides ('' if none).
// saver.took(section, key, value): an entry taken from the saved data outside a save (the Art
// editor picking up drawings made in another editor), so the base knows it too.
export function sectionSaver(names, get) {
  const pick = d => Object.fromEntries(names.map(n => [n, d[n] ?? {}]));
  let base = clone(pick(get()));
  // The generations of the data this base came from (null without the dev server's answer).
  let gens = loadedGens();
  const LABEL = { sprites: 'drawings', blocks: 'blocks' };
  // Refresh generations from a save made outside this saver (the Room editor's cut-piece save,
  // V1-backdrops-3): only names whose saved entry is exactly what this editor holds adopt their
  // new generation, so the next save of ours is not refused for a drawing WE saved.
  const adoptGens = r => { if (r && r.gens && typeof r.gens === 'object') gens = adoptHeldGens(gens, r.gens, get(), r.sections || {}); };
  return {
    get base() { return base; },
    get gens() { return gens; },
    adoptGens,
    reset() { base = clone(pick(get())); gens = loadedGens(); },
    // An entry taken from newer saved data (loaded right before) carries that data's generation.
    took(section, key, value) {
      if (base[section]) base[section][key] = clone(value);
      const label = LABEL[section], g = lastGens && label && lastGens[label] ? lastGens[label][key] : undefined;
      if (gens && label) { gens[label] = { ...(gens[label] || {}) }; if (g) gens[label][key] = g; else delete gens[label][key]; }
    },
    async save(extra = {}, opts = {}) {
      const sent = clone(pick(get()));
      // extra sections derived from the newest saved data (the Art editor's scenery after a
      // rename) carry that snapshot as their base too, so another editor's change made
      // meanwhile is merged instead of replaced (R-ART-7).
      const sentBase = opts.extraBase ? { ...clone(base), ...clone(opts.extraBase) } : base;
      const r = await saveSections({ ...sent, ...extra }, {
        check: !!opts.check, editor: opts.editor || null, base: sentBase,
        renames: opts.renames || null, renamedBlocks: opts.renamedBlocks || null, recreated: opts.recreated || null,
        gens, deferWarnings: !!opts.deferWarnings,
      });
      let adoptConflicts = [];
      if (r.ok && r.sections && !opts.check) {
        if (opts.adopt === false) {
          // The Room editor keeps live state tied to its own copy (the open room's grid): its
          // next base is what this save sent. Entries another editor added meanwhile stay
          // absent from both ours and base, so later merges keep them.
          base = clone({ ...sent, ...extra });
          // Our own save moved the server's generations on (V1-backdrops-3): adopt the ones
          // for entries we hold exactly as saved, or the NEXT save would be refused for a
          // drawing this editor itself saved (the cut-piece sequence).
          adoptGens(r);
        } else {
          const saved = pick(r.sections);
          // Entries changed while this save was in flight keep the person's version (PER-1,
          // deletions included); where the saved side changed the same entry too, say so
          // instead of dropping the conflict on the floor.
          const adopted = adoptSavedDetailed(pick(get()), sent, saved);
          applyInPlace(get(), adopted.value);
          adoptConflicts = adopted.conflicts;
          base = clone(saved);
          // The editor now holds what was saved: the server's generations for it.
          gens = r.gens && typeof r.gens === 'object' ? clone(r.gens) : null;
        }
      }
      const conflicts = [...(r.conflicts || []),
        ...adoptConflicts.filter(c => !(r.conflicts || []).some(s => s.section === c.section && s.key === c.key))];
      return { ...r, conflicts, conflictText: conflictText(conflicts) };
    },
  };
}

// Inside the Studio (editor/index.html), tell it: the other editors are now behind this save.
function tellStudio(msg) {
  try { if (typeof window !== 'undefined' && window.parent && window.parent !== window) window.parent.postMessage(msg, window.location.origin); }
  catch { /* not in the Studio */ }
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function downloadUrl(name, href) { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); }

export function pickFile(accept, as = 'text') {
  return new Promise(done => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept;
    // PER-10: cancelling the picker must settle the promise (with null), not leave the
    // caller's import flow pending forever. `cancel` where supported, plus a window-focus
    // fallback for engines without it; settling is once-only either way.
    let settled = false;
    const onFocus = () => setTimeout(() => { if (!settled && !(i.files && i.files[0])) finish(null); }, 400);
    const finish = v => {
      if (settled) return;
      settled = true;
      try { window.removeEventListener('focus', onFocus); } catch { /* no window here */ }
      done(v);
    };
    i.onchange = () => {
      const f = i.files && i.files[0];
      if (!f) return finish(null);
      const r = new FileReader();
      r.onload = () => finish(r.result);
      r.onerror = () => finish(null);
      if (as === 'url') r.readAsDataURL(f); else r.readAsText(f);
    };
    i.oncancel = () => finish(null);
    try { window.addEventListener('focus', onFocus); } catch { /* no window here */ }
    i.click();
  });
}

// A modal dialog is drawn in the browser's top layer, above every z-index, and dims the page
// below it. The toast joins that layer, above any dialog open now (V5-beginner-10).
function raiseToast(el) {
  if (!el.showPopover) return;
  el.popover = 'manual';
  if (el.matches(':popover-open')) {
    if (!document.querySelector('dialog:modal')) return;
    el.hidePopover(); // to come back on top of the dialog
  }
  el.showPopover();
  void el.offsetWidth; // so it still fades in
}

let toastT = 0;
export function toast(text, ms = 2200) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.append(el); }
  el.textContent = text;
  raiseToast(el);
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), ms);
}

// --- the play key -----------------------------------------------------------------------------
// P starts the game from either editor. It never fires while typing (a text or number box, a
// text area, an open dialog), but a dropdown, checkbox or button that still has the focus after a
// click does not swallow it.
const NOT_TYPING = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image']);
export function isTyping(target) {
  if (!target || !target.closest) return false;
  if (target.closest('textarea, dialog, [contenteditable=""], [contenteditable="true"]')) return true;
  const input = target.closest('input');
  return !!input && !NOT_TYPING.has(String(input.type || 'text').toLowerCase());
}
export const isPlayKey = e => !e.ctrlKey && !e.metaKey && !e.altKey && String(e.key || '').toLowerCase() === 'p' && !isTyping(e.target);

// One-step delete recovery for editors without an undo stack (Enemies, Bosses; wave 4,
// V2-coverage-5): stash what a delete removed, name the way back in the toast, and let the
// next Ctrl/Cmd+Z bring it back -- once, and only while its place is still free. The Art and
// Room editors recover through their real undo stacks; this is the same promise in editors
// whose edits otherwise apply directly. Typing in a text box keeps its own Ctrl+Z (isTyping).
export function makeDeleteTrash({ label, restore, canRestore = null, notify = null }) {
  let pending = null;
  const say = notify || ((t, ms) => toast(t, ms));
  const labelOf = entry => typeof label === 'function' ? label(entry) : label;
  return {
    get pending() { return pending; },
    stash(entry) {
      pending = entry;
      say(`${labelOf(entry)} deleted. Press Ctrl+Z to bring it back.`, 7000);
    },
    clear() { pending = null; },
    // Re-stash an entry restored from a reload draft (wave 5, V3-content-6): the delete's
    // Ctrl+Z promise must survive the reload that adopted the draft, silently -- the draft
    // toast already told the user their work is back, and canRestore still gates the press.
    restorePending(entry) { if (entry && typeof entry === 'object') pending = entry; },
    // True when the keypress was a recovery (caller preventDefaults). Restores at most once.
    key(e) {
      if (!pending || !e || !(e.ctrlKey || e.metaKey) || e.shiftKey || String(e.key || '').toLowerCase() !== 'z') return false;
      if (isTyping(e.target)) return false;
      const entry = pending;
      pending = null;
      if (canRestore && !canRestore(entry)) {
        say(`${labelOf(entry)} was not brought back: its place was taken by something new. History (Art/Room editors) may hold an earlier saved copy.`, 7000);
        return true;
      }
      restore(entry);
      return true;
    },
  };
}

// The last room opened in the Room editor: the Art editor's play key starts there.
const LAST_ROOM = 'jump-editor:last-room';
export function rememberRoom(id) { try { localStorage.setItem(LAST_ROOM, id); } catch { /* private mode */ } }
export function lastRoom() { try { return localStorage.getItem(LAST_ROOM); } catch { return null; } }

// Opens the game in its play tab. The tab opens at once, while the key press or click still counts
// as the user's: browsers (Firefox above all) block a tab opened after waiting for a save. `ready`
// (a save) runs meanwhile; the tab goes to the game only when it succeeds, else it says why.
export const PLAY_TAB = 'jump-playtest';
export async function openPlay(url, ready, win = window) {
  const href = new URL(url, win.location.href).href;
  if (!ready) { win.open(href, PLAY_TAB); return true; }
  const tab = win.open('', PLAY_TAB);
  // A tab that already runs the game is left as it is until the save is done.
  const say = text => { try { if (tab && tab.location.href === 'about:blank') { tab.document.title = 'JUMP'; tab.document.body.textContent = text; } } catch { /* not ours to write */ } };
  say('Saving your work, then starting the game…');
  if (!(await ready())) { say('Not started: the editor found problems. Fix them (see Checks in the editor), then press P again.'); return false; }
  if (tab && !tab.closed) tab.location.href = href; else win.open(href, PLAY_TAB);
  return true;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

// The sprites the game ships (classic scripts that fill window.SPRITES), for icons and as starting points.
// Returned through heroSource (js/core/art.js), exactly as the game bakes them (ART-5): the hero
// set in SPRITES_HERO (including player_dash, which only exists there) replaces the base player_*
// art, so Copy a game sprite, the hero kit and Replace game art start from the art the player sees.
export async function loadGameSprites() {
  const files = ['sprites/base.js', 'sprites/chapter.js', 'sprites/works.js', 'sprites/hero.js'];
  window.SPRITES = window.SPRITES || {};
  // In order, one at a time: sprites/base.js assigns window.SPRITES and the chapter/Works files
  // Object.assign into it, so loaded together a late base.js would wipe the Works sprites.
  for (const f of files) await new Promise(done => {
    const s = document.createElement('script');
    s.src = `../../js/${f}`; s.onload = s.onerror = done;
    document.head.append(s);
  });
  return heroSource(window.SPRITES);
}

// '#rgb', '#rgba', '#rrggbb' or '#rrggbbaa' as [r, g, b, a] (0-255); null for transparent, and
// null for anything else: a 7- or 9-digit typo, or a non-hex digit, is not a colour (SPRITE-7).
export function rgba(col) {
  if (typeof col !== 'string' || !/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(col)) return null;
  let x = col.slice(1);
  if (x.length === 3 || x.length === 4) x = [...x].map(c => c + c).join('');
  return [0, 2, 4, 6].map(i => parseInt(x.slice(i, i + 2) || 'ff', 16));
}
// Rows of palette characters painted into `into` (a canvas of the same size) or a new canvas, fast
// enough for big drawings (one ImageData write instead of a fillRect per pixel).
export function rowsCanvas(rows, palette, into = null) {
  const c = into || document.createElement('canvas');
  if (!rows || !rows.length || typeof rows[0] !== 'string' || !rows[0].length) { if (!into) c.width = c.height = 1; return c; }
  const w = rows[0].length, hh = rows.length;
  if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; }
  const g = c.getContext('2d'), img = g.createImageData(w, hh), px = img.data;
  const lut = {};
  for (const [ch, col] of Object.entries(palette || {})) lut[ch] = rgba(col);
  for (let y = 0; y < hh; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const v = lut[row[x]];
      if (!v) continue;
      const i = (y * w + x) * 4;
      px[i] = v[0]; px[i + 1] = v[1]; px[i + 2] = v[2]; px[i + 3] = v[3];
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
// A sprite frame ({ palette, frames }) drawn into a new canvas. A drawing with no
// frames (only reachable from hand-edited data, which the gates would never save)
// draws as a blank 1x1 canvas instead of throwing (E7-12: the Studio finder died
// on every keystroke over such a drawing).
export function frameCanvas(sprite, i = 0) {
  const frames = sprite && Array.isArray(sprite.frames) ? sprite.frames : [];
  return rowsCanvas(frames[i] || frames[0], sprite && sprite.palette);
}

// What a drawing is for (only a label and a starting size; any drawing can be used for anything).
// What a new drawing is, with the game's own size for it (the hero 12 x 16, the screen 480 x 270).
export const KINDS = {
  character: { label: 'Character (hero size)', w: 12, h: 16, hint: 'the hero is 12 x 16' },
  enemy: { label: 'Enemy', w: 14, h: 12, hint: 'the game\'s enemies: Salvager 14 x 10, Eye 12 x 12, Carrier 16 x 14, Choir 16 x 18' },
  boss: { label: 'Boss', w: 48, h: 40, hint: 'the game\'s bosses are about 48 x 40; as an enemy, size 2-4 makes it bigger still' },
  block: { label: 'Block (16 x 16 tile)', w: 16, h: 16, hint: 'one tile; painted in rooms like rock or planks' },
  item: { label: 'Pickup / item', w: 16, h: 16, hint: 'the game\'s pickups are 16 x 16, module icons 12 x 12' },
  weapon: { label: 'Weapon', w: 14, h: 6, hint: 'the game\'s guns are 9-18 x 5-6 (pistol 9 x 5, rifle 18 x 5)' },
  scenery: { label: 'Background / scenery', w: 64, h: 64, hint: 'buildings, moons, pipes, signs: placed on a room\'s art layers' },
  backdrop: { label: 'Whole-screen backdrop', w: 480, h: 270, hint: 'one screen of the game (480 x 270)' },
  other: { label: 'Other', w: 32, h: 32, hint: '' },
};
// What a drawn block behaves like (js/works/custom/custom.js BLOCK_BASES): the tile it is painted as.
export const BLOCK_BASES = {
  '#': 'Solid (like rock)', '=': 'Plank (jump through from below)', X: 'Cracked wall (breaks, a secret)', Y: 'Reinforced wall',
  '^': 'Spikes pointing up', v: 'Spikes pointing down', '<': 'Spikes pointing left', '>': 'Spikes pointing right', '~': 'Molten slag (hurts)', '.': 'Decoration (no collision)',
};
// Enemy kinds whose look a drawing can replace (js/works/custom/art.js drawCustomFoe).
export const FOE_KINDS = { wk_salvager: 'Salvager', wk_eye: 'Eye', wk_carrier: 'Carrier', wk_piston: 'Piston', wk_tracker: 'Tracker', wk_choir: 'Choir', wk_hanged: 'Hanged', wk_flayer: 'Flayer', wk_crier: 'Crier', wk_veil: 'Veil Saint', wk_hound: 'Bell Hound', wk_cantor: 'Marrow Cantor', wk_mimic: 'Ossuary Mimic', wk_censer: 'Censer Warden', wk_spindle: 'Spindle Weaver', wk_reaver: 'Ink Reaver', wk_moth: 'Ink Nautilus', wk_kiln: 'Tithe-Bearer', wk_lantern: 'Spine Lantern' };

// The tile legend: every glyph a room map may hold (tools/works/world.mjs has the authoritative list).
// group: terrain | hazard | foe | item | special (shipped rooms only: they need room parameters).
export const GLYPHS = {
  '.': { name: 'Air', group: 'terrain', key: 'E' },
  '#': { name: 'Rock', group: 'terrain', key: '1' },
  '=': { name: 'Plank (jump through)', group: 'terrain', key: '2' },
  '%': { name: 'Crumbling floor', group: 'terrain', key: '3' },
  X: { name: 'Cracked wall (secret)', group: 'terrain', key: '4' },
  Y: { name: 'Reinforced wall', group: 'terrain' },
  A: { name: 'Hook anchor ring', group: 'terrain', key: '5' },
  // Spike tips hurt only where the player's body actually reaches them (the danger box is
  // the pointed half of the tile): spikes painted on the floor bite walkers who stand in
  // them, while standing UNDER a raised spike strip is safe — the same rule as the shipped
  // rooms' spikes (V2-beginner-8). Said plainly in the brush tooltip.
  '^': { name: 'Spikes (up)', group: 'hazard', key: '6', tip: 'hurts when you touch the tips: spikes on a floor bite anyone standing or landing in them, but standing under a raised spike strip is safe' },
  v: { name: 'Spikes (down)', group: 'hazard', tip: 'hurts when you touch the tips: spikes hanging into your path bite jumpers, but walking under a raised strip is safe' },
  '<': { name: 'Spikes (left)', group: 'hazard', tip: 'hurts when you touch the tips: put them where the player\'s body will reach — on a floor, a wall edge or a landing spot' },
  '>': { name: 'Spikes (right)', group: 'hazard', tip: 'hurts when you touch the tips: put them where the player\'s body will reach — on a floor, a wall edge or a landing spot' },
  '~': { name: 'Molten slag', group: 'hazard', key: '7' },
  c: { name: 'Salvager (crawls)', group: 'foe', sprite: 'wk_salvager' },
  e: { name: 'Eye (shoots)', group: 'foe', sprite: 'wk_eye', air: true },
  a: { name: 'Carrier (pogo pod)', group: 'foe', sprite: 'wk_carrier', air: true },
  p: { name: 'Piston (charges)', group: 'foe', sprite: 'wk_piston' },
  t: { name: 'Tracker (hovers, hunts)', group: 'foe', sprite: 'wk_tracker', air: true },
  q: { name: 'Choir (shielded front)', group: 'foe', sprite: 'wk_choir' },
  h: { name: 'Hanged (drops)', group: 'foe', air: true, color: '#b48cd8' },
  f: { name: 'Flayer (dives)', group: 'foe', air: true, color: '#e0614b' },
  w: { name: 'Crier (volleys)', group: 'foe', color: '#7fb8e8' },
  z: { name: 'Veil Saint (floats)', group: 'foe', sprite: 'wk_veil', air: true, color: '#e8e0f0' },
  d: { name: 'Bell Hound (prowls the floor)', group: 'foe', sprite: 'wk_hound', color: '#d9a441' },
  b: { name: 'Marrow Cantor (ground mage)', group: 'foe', sprite: 'wk_cantor', color: '#c9b8e8' },
  y: { name: 'Ossuary Mimic (ambushes from the floor)', group: 'foe', sprite: 'wk_mimic', color: '#d8cfa8' },
  x: { name: 'Censer Warden (sweeps a flaming censer)', group: 'foe', sprite: 'wk_censer', color: '#f0b64d' },
  s: { name: 'Spindle Weaver (ceiling web, needle barrage)', group: 'foe', sprite: 'wk_spindle', air: true, color: '#ec6a5e' },
  R: { name: 'Ink Reaver (Registry duelist, ink crescents)', group: 'foe', sprite: 'wk_reaver', color: '#83bca0' },
  M: { name: 'Ink Nautilus (siphon-jet cephalopod, quill darts)', group: 'foe', sprite: 'wk_moth', air: true, color: '#5ca38e' },
  B: { name: 'Tithe-Bearer (hopper penitent, arcing skull-relics)', group: 'foe', sprite: 'wk_kiln', color: '#ebac52' },
  L: { name: 'Spine Lantern (catacomb lantern, pinwheel nova)', group: 'foe', sprite: 'wk_lantern', air: true, color: '#ff4c26' },
  o: { name: 'Heart piece (3 = +1 max health)', group: 'item', color: '#f2c46d' },
  F: { name: 'Goal (finish the map)', group: 'item', sprite: 'wk_goal', color: '#ffca42' },
  r: { name: 'Rest (checkpoint)', group: 'item', color: '#e0a050' },
  S: { name: 'Sign (text)', group: 'item', color: '#c8a060', param: 'S' },
  G: { name: 'Boss gate', group: 'special', color: '#d39953' },
  H: { name: 'Shutter', group: 'special', color: '#6b5f74' },
  ':': { name: 'Ladder rung (after a lever)', group: 'special', color: '#8a6a3a' },
  n: { name: 'NPC', group: 'special', param: 'n', color: '#9fd0c0' },
  g: { name: 'Gun pickup', group: 'special', param: 'g', color: '#f6cf75' },
  m: { name: 'Module pickup', group: 'special', param: 'm', color: '#9fd0c0' },
  k: { name: 'Hook pickup', group: 'special', color: '#d39953' },
  l: { name: 'Lever', group: 'special', param: 'l', color: '#d39953' },
  j: { name: 'Lift', group: 'special', param: 'j', color: '#6b5f74' },
  u: { name: 'Arch hatch', group: 'special', param: 'u', color: '#6b5f74' },
  i: { name: 'Lore plate', group: 'special', param: 'i', color: '#e8dcc0' },
  K: { name: 'Boss anchor', group: 'special', color: '#ff5fa0' },
  P: { name: 'Wake spawn (start room)', group: 'special', color: '#5fb0ff' },
};
// Every other game enemy (js/works/foes/glyphs.js: the Foe Lab's three, and any enemy given a glyph
// there later) joins the enemy brushes by itself, named as the game names it. Those have no sprite
// sheet: the Room editor draws them with the game's art (editor/shared/live-pictures.js).
for (const ch of GAME_FOE_GLYPHS) if (!GLYPHS[ch]) GLYPHS[ch] = { name: FOE_NAMES[ch] || FOE_OF[ch], group: 'foe', sprite: FOE_OF[ch], ...(AIR_FOES.has(ch) ? { air: true } : {}), color: '#c9b8e8' };
export const PARAM_GLYPHS = Object.entries(GLYPHS).filter(([, g]) => g.param).map(([ch]) => ch);

// Proven behaviours a new enemy can borrow (js/chapter/enemies.js), in plain words.
export const BEHAVIOURS = {
  crawler: 'Walks along the floor and turns at edges and walls. Hurts on touch. (like the Salvager)',
  charger: 'Spots you, winds up, then charges; stunned when it hits a wall. (like the Piston)',
  bulwark: 'Slow walker with a shield in front: hit it from above or behind. (like the Choir)',
  drifter: 'Floats toward you when you come near, goes home when you leave. (like the Tracker)',
  sentry: 'Hangs in place and fires slow orbs you can deflect with the sword. (like the Eye)',
  pod: 'Hangs and sways, harmless: bounce off it with a downward strike. (like the Carrier)',
};

// Keep at least `keep` pixels of the content (cw x ch screen pixels at view.x, view.y) inside the
// stage (sw x sh), so zooming and panning can never lose the drawing or the room.
export function keepInView(view, cw, ch, sw, sh, keep = 48) {
  const kx = Math.min(keep, cw, sw / 2), ky = Math.min(keep, ch, sh / 2);
  view.x = Math.max(kx - cw, Math.min(sw - kx, view.x));
  view.y = Math.max(ky - ch, Math.min(sh - ky, view.y));
}

// One save at a time (V7-persistence-4): manual and auto saves share one queue, so a Ctrl+S
// during an auto-save flight (or the reverse) waits its turn instead of running beside it —
// two overlapping saves of the same editor could otherwise be misread by the merge as another
// editor's work. A failed save never wedges the queue. (The Texts editor's own chain, made shared.)
export function saveQueue() {
  let tail = Promise.resolve();
  return fn => {
    const run = tail.then(fn);
    tail = run.then(() => {}, () => {});
    return run;
  };
}

// Auto-save: `save()` runs a few seconds after the last change (never while a mouse button is
// held), and at least once a minute while changes keep coming. A failed save (a check fails) waits
// for the next change. The footer toggle (#autosave) is remembered in this browser.
export function autoSaver(save, { delay = 2500, every = 60000 } = {}) {
  const KEY = 'jump-editor-autosave', box = document.getElementById('autosave');
  let on = localStorage.getItem(KEY) !== 'off', t = 0, first = 0, saving = false, again = false, pending = false, held = false;
  if (box) box.checked = on, box.onchange = () => { on = box.checked; localStorage.setItem(KEY, on ? 'on' : 'off'); if (on && pending) poke(); };
  addEventListener('pointerdown', () => { held = true; }, true);
  addEventListener('pointerup', () => { held = false; }, true);
  addEventListener('pointercancel', () => { held = false; }, true);
  async function run() {
    clearTimeout(t); t = 0;
    if (!on || !pending) return;
    if (held || document.querySelector('dialog[open]')) { t = setTimeout(run, 700); return; }
    if (saving) { again = true; return; }
    saving = true; pending = false; first = 0;
    let ok = true;
    try { ok = await save(); } catch { ok = false; /* shown by save() */ }
    saving = false;
    // BEG-7: a save that failed because the server stopped is retried on its own until the
    // server is back (the person's work stays put); a save the server refused for a real
    // problem (server up) waits for the next change, as before.
    if (ok === false && !(await serverUp(true))) { pending = true; clearTimeout(t); t = setTimeout(run, 8000); return; }
    if (again) { again = false; pending = true; poke(); }
  }
  function poke() {
    pending = true;
    if (!on) return;
    const now = Date.now();
    if (!first) first = now;
    clearTimeout(t);
    t = setTimeout(run, now - first > every ? 0 : delay);
  }
  // A save that just landed everything (manual, or auto) absorbs the pending auto-save it
  // makes pointless (V7-content-4: Ctrl+S inside the debounce used to fire the same save
  // again seconds later). Changes made during that save poke again afterwards, so they
  // still save next; an auto-save already queued behind it skips itself as clean.
  function absorb() {
    pending = false; again = false; first = 0;
    clearTimeout(t); t = 0;
  }
  return { poke, absorb, get on() { return on; }, get pending() { return pending; } };
}
