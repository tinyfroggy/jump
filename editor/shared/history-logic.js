// JUMP developer editors: version history, pure logic (no browser access).
//
// Two things live here so they can be tested without a browser:
//   - a plain summary of what changed between two saved copies of the editor data, and
//   - which snapshots to keep (the newest 200, plus at least one a day for the last 30 days).

export const HISTORY_KEEP = 200;
export const HISTORY_DAYS = 30;

export const EMPTY_DATA = () => ({
  version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {},
});

// A whole copy of the editor data with every section present, whatever was saved.
export function normalizeData(data) {
  const d = data && typeof data === 'object' ? data : {};
  const out = EMPTY_DATA();
  out.version = d.version || 1;
  for (const k of ['rooms', 'overrides', 'foes', 'sprites', 'scenery', 'blocks', 'reskins']) {
    out[k] = d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) ? d[k] : {};
  }
  out.doors = Array.isArray(d.doors) ? d.doors : [];
  return JSON.parse(JSON.stringify(out));
}

// JSON with object keys sorted, so two copies compare equal however their keys are ordered.
export function stableKey(value) {
  if (Array.isArray(value)) return `[${value.map(stableKey).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stableKey(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value === undefined ? null : value);
}

export const sameData = (a, b) => stableKey(normalizeData(a)) === stableKey(normalizeData(b));

// --- what changed -----------------------------------------------------------------------------
// Parts, in a fixed order. Each entry has a plain way to say it.
const SECTIONS = [
  { key: 'rooms', one: 'room', many: 'rooms', ids: true },
  { key: 'overrides', one: 'room', many: 'rooms', ids: true },
  { key: 'sprites', one: 'drawing', many: 'drawings' },
  { key: 'foes', one: 'enemy', many: 'enemies' },
  { key: 'doors', one: 'door', many: 'doors', list: true },
  { key: 'scenery', one: 'room with art layers', many: 'rooms with art layers', ids: true },
  { key: 'blocks', one: 'block', many: 'blocks' },
  { key: 'reskins', one: 'redrawn game picture', many: 'redrawn game pictures' },
];

// The ids added, removed or changed between two { id: thing } sections.
function dictParts(prev, next, spec) {
  const a = prev && typeof prev === 'object' ? prev : {}, b = next && typeof next === 'object' ? next : {};
  const added = Object.keys(b).filter(k => !Object.hasOwn(a, k)), removed = Object.keys(a).filter(k => !Object.hasOwn(b, k));
  const changed = Object.keys(b).filter(k => Object.hasOwn(a, k) && stableKey(a[k]) !== stableKey(b[k]));
  return [
    ...named(added, spec, 'added'),
    ...named(removed, spec, 'removed'),
    ...named(changed, spec, 'changed'),
  ];
}

// A list section by ids when there are few ("A9 changed"), else a count ("5 rooms changed").
// Scenery is said as art layers, so only its counts are used.
function named(list, spec, word) {
  if (!list.length) return [];
  if (spec.ids && list.length <= 3 && spec.key !== 'scenery') {
    const ids = list.slice().sort((x, y) => x.localeCompare(y, undefined, { numeric: true })).join(', ');
    return [`${ids} ${word}`];
  }
  const n = list.length;
  if (spec.key === 'scenery') return [`${n} ${n === 1 ? 'room' : 'rooms'} with art layers ${word}`];
  return [`${n} ${n === 1 ? spec.one : spec.many} ${word}`];
}

// Doors are a list of [a, b, opts]; count the entries only in the new copy and only in the old one.
function doorParts(prev, next) {
  const count = list => { const m = new Map(); for (const d of list || []) { const k = stableKey(d); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const a = count(prev), b = count(next);
  let added = 0, removed = 0;
  for (const [k, n] of b) added += Math.max(0, n - (a.get(k) || 0));
  for (const [k, n] of a) removed += Math.max(0, n - (b.get(k) || 0));
  const say = (n, word) => `${n} ${n === 1 ? 'door' : 'doors'} ${word}`;
  return [...(added ? [say(added, 'added')] : []), ...(removed ? [say(removed, 'removed')] : [])];
}

// One short line about what changed from `prev` to `next` ("A9 changed · 2 drawings added").
// Nothing changed says so; no previous copy is a first saved copy. At most three parts are
// named, the rest are counted ("· +2 more"), so the line stays short in the history list.
export function summarizeDiff(prev, next) {
  if (prev === null || prev === undefined) return 'First saved copy';
  const a = normalizeData(prev), b = normalizeData(next);
  if (sameData(a, b)) return 'No changes';
  const parts = [];
  for (const spec of SECTIONS) {
    if (spec.list) parts.push(...doorParts(a.doors, b.doors));
    else parts.push(...dictParts(a[spec.key], b[spec.key], spec));
  }
  if (!parts.length) return 'Saved changes';
  const shown = parts.slice(0, 3);
  if (parts.length > 3) shown.push(`+${parts.length - 3} more`);
  return shown.join(' · ');
}

// The save that puts an old copy back (PER-5): the copy's sections sent over the newest
// saved data as their base, so the dev server merges them inside its save queue against
// whatever is newest when it processes the save. Work another editor saved after the
// newest read (or between the check and the save) is merged — kept, or reported as a
// conflict — instead of being wiped by a whole-data replace sent with no base.
export function restoreSave(target, newest) {
  return { sections: normalizeData(target), base: normalizeData(newest) };
}

// --- keeping and pruning ------------------------------------------------------------------------
// Local calendar day of a time, as YYYY-MM-DD.
export function dayKey(time) {
  const d = new Date(time);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Snapshots to keep, newest first: the newest `keep`, plus the newest snapshot of each calendar
// day in the last `days` days (today and the days before it). The input is not changed, and
// snapshots without a usable time are dropped.
export function pruneSnapshots(snapshots, now = Date.now(), { keep = HISTORY_KEEP, days = HISTORY_DAYS } = {}) {
  const list = (Array.isArray(snapshots) ? snapshots : [])
    .filter(s => s && Number.isFinite(s.time))
    .slice().sort((x, y) => y.time - x.time);
  const kept = new Set(list.slice(0, Math.max(0, keep)));
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  // Calendar days, not fixed milliseconds (E3-10): across a DST fall-back a fixed-ms
  // window starts an hour into the boundary day, pruning that day's keeper a day early.
  const firstDate = new Date(today); firstDate.setDate(firstDate.getDate() - (days - 1));
  const firstDay = firstDate.getTime();
  const seenDays = new Set();
  for (const s of list) {
    // A snapshot from the future (a clock that ran ahead) is never a day's keeper: it would take
    // that day's place and push out the real newest one (ART-15). The newest-`keep` rule above
    // still keeps it when it is among the newest.
    if (s.time > now) continue;
    const day = dayKey(s.time);
    if (seenDays.has(day)) continue;
    seenDays.add(day);
    const d = new Date(s.time); d.setHours(0, 0, 0, 0);
    if (d.getTime() >= firstDay && d.getTime() <= today.getTime()) kept.add(s);
  }
  return list.filter(s => kept.has(s));
}

// Snapshots grouped by local day, newest day first, newest in each day first. The label is
// "Today" / "Yesterday" / "Mon 14 Dec 2026"-style, in plain words.
export function groupByDay(snapshots, now = Date.now()) {
  const list = (Array.isArray(snapshots) ? snapshots : [])
    .filter(s => s && Number.isFinite(s.time))
    .slice().sort((x, y) => y.time - x.time);
  const todayKey = dayKey(now);
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const yesterdayKey = dayKey(y.getTime());
  const groups = [], byKey = new Map();
  for (const s of list) {
    const key = dayKey(s.time);
    if (!byKey.has(key)) {
      const d = new Date(s.time);
      const pretty = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
      byKey.set(key, { day: key, label: key === todayKey ? `Today · ${pretty}` : key === yesterdayKey ? `Yesterday · ${pretty}` : pretty, items: [] });
      groups.push(byKey.get(key));
    }
    byKey.get(key).items.push(s);
  }
  return groups;
}
