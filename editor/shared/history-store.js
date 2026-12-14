// JUMP developer editors: version history storage, in this browser only (IndexedDB).
//
// Every successful save stores a whole copy of the editor data here, so nothing made in the
// editors is ever lost: a copy can be looked at, downloaded or put back from the History dialog
// (editor/shared/history.js). Copies identical to the newest are skipped. Old copies are pruned by
// editor/shared/history-logic.js: the newest 200, plus at least one a day for the last 30 days.
// Nothing here may break a save: callers treat a failure as "no history this time".
import { normalizeData, pruneSnapshots, sameData, summarizeDiff } from './history-logic.js';

export const HISTORY_DB = 'jump-editor-history';
const STORE = 'snapshots';

let dbPromise = null;
function openDb() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB is not available in this browser'));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(HISTORY_DB, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) {
          const store = req.result.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('time', 'time');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function allSnapshots(db) {
  const list = await request(db.transaction(STORE).objectStore(STORE).getAll());
  return (Array.isArray(list) ? list : []).filter(s => s && Number.isFinite(s.time)).sort((x, y) => y.time - x.time);
}

// The newest copy only, without reading them all (a save should stay quick).
function newestSnapshot(db) {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).index('time').openCursor(null, 'prev');
    req.onsuccess = () => resolve(req.result ? req.result.value : null);
    req.onerror = () => reject(req.error);
  });
}

// Every saved copy, newest first.
export async function listSnapshots() {
  return allSnapshots(await openDb());
}

// Store one copy of the whole editor data. Returns the snapshot, or null when the newest copy
// is already the same (unless `force`, used for the "Before restore" copy). `label` replaces
// the summary of what changed.
export async function recordSnapshot(data, editor = 'Room editor', { label = null, force = false, time = Date.now() } = {}) {
  const copy = normalizeData(data);
  const db = await openDb();
  const before = await newestSnapshot(db);
  if (!force && before && sameData(before.data, copy)) return null;
  const snap = {
    id: `${time}-${Math.random().toString(36).slice(2, 10)}`,
    time,
    editor: editor || 'Room editor',
    summary: label || (before ? summarizeDiff(before.data, copy) : 'First saved copy'),
    data: copy,
  };
  await request(db.transaction(STORE, 'readwrite').objectStore(STORE).put(snap));
  // Prune copies the keeping rule no longer needs.
  const existing = await allSnapshots(db);
  const kept = new Set(pruneSnapshots(existing, Date.now()).map(s => s.id));
  const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE);
  for (const old of existing) if (!kept.has(old.id)) store.delete(old.id);
  await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
  return snap;
}
