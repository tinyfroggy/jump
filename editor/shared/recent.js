// JUMP developer editors: the last rooms and drawings the user worked on, kept in this
// browser (localStorage 'jump-editor:recent') so the editor home page can show them with
// little pictures. One tiny hook in each editor writes entries (openRoom / select).
// Pure helpers are exported for tests; storage is only touched in the browser.

export const RECENT_KEY = 'jump-editor:recent';
export const RECENT_MAX = 12;

// Newest first, no repeats (same type + id moves to the front), capped at RECENT_MAX.
export function addRecent(listIn, entry, now = Date.now()) {
  if (!entry || (entry.type !== 'room' && entry.type !== 'drawing') || typeof entry.id !== 'string' || !entry.id.trim()) return [...(listIn || [])];
  const clean = {
    type: entry.type,
    id: entry.id.trim().slice(0, 64),
    label: typeof entry.label === 'string' ? entry.label.trim().slice(0, 80) : '',
    at: Number.isFinite(entry.at) ? entry.at : now,
  };
  const rest = (Array.isArray(listIn) ? listIn : []).filter(e => e && !(e.type === clean.type && e.id === clean.id));
  return [clean, ...rest].slice(0, RECENT_MAX);
}

export function readRecent() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return (Array.isArray(list) ? list : []).filter(e => e && (e.type === 'room' || e.type === 'drawing') && typeof e.id === 'string').slice(0, RECENT_MAX);
  } catch { return []; }
}

// Remember one room or drawing. Never throws (private mode, full storage…).
export function rememberRecent(entry) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(addRecent(readRecent(), entry))); } catch { /* nothing to do */ }
}
