// What a tester does in the editors, kept in this browser (localStorage 'jump.editor.analytics.v1')
// for the developer to study (editor/analytics.html). Nothing leaves the computer: with the dev
// server started by START-EDITOR.bat it is copied, like the game's log, into the work folder
// (JUMP_WORK/play-data/editor.json). No personal data: only which buttons, tools and rooms are used.
//   open / leave / back   a page opened, left (hidden), back
//   click     a button or other control (its id or title, the page's current room or drawing)
//   change    a select or tick box changed (id and value)
//   key       a keyboard shortcut (key only, not text typed in fields)
//   minute    one minute with any input (active time)
//   plus what the editors report themselves (save, new_room, new_drawing, playtest, cut, import...)
const KEY = 'jump.editor.analytics.v1', MAX = 8000;
// Each open editor page adds its own new records to the stored log (pages never overwrite each other).
let pending = [], minutes = {}, page = '', ctx = () => ({}), busy = false, lastInput = 0, sentAt = 0;

function load() {
  try { const l = JSON.parse(localStorage.getItem(KEY)); if (l && Array.isArray(l.events)) return { minutes: {}, ...l }; } catch { /* broken or none */ }
  return { created: new Date().toISOString(), events: [], minutes: {} };
}
function persist() {
  if (!pending.length && !Object.keys(minutes).length) return;
  const log = load();
  log.events.push(...pending);
  if (log.events.length > MAX) log.events.splice(0, log.events.length - MAX);
  for (const [k, v] of Object.entries(minutes)) log.minutes[k] = (log.minutes[k] || 0) + v;
  try { localStorage.setItem(KEY, JSON.stringify(log)); pending = []; minutes = {}; } catch { /* full or off */ }
}
export function etrack(type, data = {}) {
  pending.push({ t: Date.now(), page, type, ...ctx(), ...data });
  if (pending.length >= 20) persist();
}
export function editorLog() { persist(); return { ...load(), note: 'Local JUMP editor log. No personal data.' }; }

function label(el) {
  const id = el.id || el.getAttribute('data-t') || el.getAttribute('data-icon') || '';
  const text = (el.getAttribute('title') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  return { id, text };
}
async function send() {
  if (busy || !(await fetch('/__dev/ping', { cache: 'no-store' }).then(r => r.ok, () => false))) return;
  busy = true; sentAt = Date.now();
  try { await fetch('/__dev/analytics', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'editor', data: editorLog() }) }); }
  catch { /* server gone */ }
  busy = false;
}

// pageName: 'rooms' | 'sprites' | 'index'; context(): what is open, added to every record ({ room } or { art }).
export function startTracking(pageName, context = () => ({})) {
  page = pageName; ctx = () => { try { return context() || {}; } catch { return {}; } };
  etrack('open', { w: innerWidth, h: innerHeight });
  const input = () => { lastInput = Date.now(); };
  addEventListener('pointerdown', input, true);
  addEventListener('keydown', input, true);
  addEventListener('wheel', input, { capture: true, passive: true });
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('button, a, summary, [data-icon], .tool, [role=button]');
    if (el) etrack('click', label(el));
  }, true);
  document.addEventListener('change', e => {
    const el = e.target;
    if (!el || !el.matches('select, input[type=checkbox], input[type=radio], input[type=range], input[type=number]')) return;
    etrack('change', { id: el.id || el.name || '', value: el.type === 'checkbox' ? el.checked : String(el.value).slice(0, 40) });
  }, true);
  addEventListener('keydown', e => {
    if (e.repeat || e.target.closest && e.target.closest('input, textarea, select')) return;
    if (e.key.length === 1 || /^(Tab|Escape|Delete|Backspace|Enter|Arrow\w+|F\d+)$/.test(e.key)) etrack('key', { key: (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.shiftKey && e.key.length > 1 ? 'Shift+' : '') + e.key });
  }, true);
  // Active minutes: a minute counts when there was any input in it.
  setInterval(() => {
    if (Date.now() - lastInput > 60000 || document.hidden) return;
    const day = new Date().toISOString().slice(0, 10);
    minutes[`${day} ${page}`] = (minutes[`${day} ${page}`] || 0) + 1;
    etrack('minute');
    if (Date.now() - sentAt > 120000) send(); else persist();
  }, 60000);
  let away = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { away = Date.now(); etrack('leave'); persist(); send(); }
    else if (away) { etrack('back', { away: Math.round((Date.now() - away) / 1000) }); away = 0; }
  });
  addEventListener('pagehide', () => persist());
  addEventListener('error', e => etrack('error', { msg: String(e.message || 'error').slice(0, 200) }));
  addEventListener('unhandledrejection', e => etrack('error', { msg: String((e.reason && e.reason.message) || e.reason).slice(0, 200) }));
}
