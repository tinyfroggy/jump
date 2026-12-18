// The rules for work the dev server could not load at start (tools/serve.mjs, JUMP_WORK). Pure: no
// files, no server (tests/editor/work-keeping.test.mjs).
//
// Two different things can go wrong, and they are handled differently:
//   - the map builder did not finish (too slow, killed, no disk or memory). That says nothing about
//     the work, so my-work.json stays as it is and nothing is saved until it has been loaded;
//   - the builder refused the work. It is set aside in a file of its own that saving never writes,
//     and tried again at every start.

export const WORK_SECTIONS = ['rooms', 'overrides', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];

const canon = v => {
  if (Array.isArray(v)) return v.map(canon);
  if (!v || typeof v !== 'object') return v;
  const o = {};
  for (const k of Object.keys(v).sort()) o[k] = canon(v[k]);
  return o;
};
const print = v => JSON.stringify(canon(v));
export const sameEntry = (a, b) => a === b || print(a) === print(b);
const entry = (data, section, key) => (data && data[section] && Object.hasOwn(data[section], key) ? data[section][key] : undefined);
const doorsOf = data => (data && Array.isArray(data.doors) ? data.doors : []);

// err: what execFile reported for the map builder; lines: what it wrote to stderr.
export function authorUnfinished(err, lines = []) {
  if (!err) return false;
  // Stopped or killed, or never started (its code is then a name such as ENOMEM, not an exit status).
  if (err.killed || err.signal || typeof err.code !== 'number') return true;
  return lines.some(l => /^(?:Error: )?(?:ENOSPC|ENOMEM|EMFILE|ENFILE|EAGAIN|EBUSY|EACCES|EPERM|EROFS)\b|heap out of memory/.test(l));
}

// The entries `after` has that `before` did not have in that form: what loading the work brought in.
export function changedEntries(before, after) {
  const out = [];
  for (const section of WORK_SECTIONS) for (const [key, value] of Object.entries((after && after[section]) || {}))
    if (!sameEntry(value, entry(before, section, key))) out.push({ section, key, value });
  const had = new Set(doorsOf(before).map(print));
  for (const value of doorsOf(after)) if (!had.has(print(value))) out.push({ section: 'doors', key: `${value[0]}-${value[1]}`, value });
  return out;
}

// Bring recovered entries up to what is on disk now (V6-persistence-1). The guard compares a
// save's base against the value as recovered; once an editor that had seen the work has saved a
// new form of it, that value is stale, and the next up-to-date save looks exactly like one that
// never saw it — refused until the server restarted, reload or not. Advancing the baseline to
// the saved value keeps the protection aimed at what is actually on disk: a page whose base
// holds the current form may change it, a page that never saw the current form still may not
// replace it. An entry no longer on disk (deleted by a page that had seen it) drops out: there
// is nothing left to protect.
export function advanceRecovered(recovered, disk) {
  const out = [];
  for (const x of recovered) {
    if (x.section === 'doors') {
      if (doorsOf(disk).some(d => sameEntry(d, x.value))) out.push(x);
      continue;
    }
    const now = entry(disk, x.section, x.key);
    if (now !== undefined) out.push({ ...x, value: now });
  }
  return out;
}

// Of the entries brought in while editors were open, those a save would replace or remove although
// its editor never saw them. ours: the sections sent; base: what that editor had loaded (null when
// the save carries no base); whole: the save replaces all the data, so a missing section is empty.
export function unseenChanges(recovered, ours, base, { whole = false } = {}) {
  return recovered.filter(({ section, key, value }) => {
    if (!whole && !(ours && ours[section])) return false;
    if (section === 'doors') {
      // With a base, the merge keeps a door only the saved data has.
      return !(base && base.doors) && !doorsOf(ours).some(d => sameEntry(d, value));
    }
    const mine = entry(ours, section, key);
    if (sameEntry(mine, value)) return false;
    if (!(base && base[section])) return true;
    // Deleted by an editor that loaded an older form: the merge keeps the recovered one.
    if (mine === undefined) return false;
    const seen = entry(base, section, key);
    return !sameEntry(seen, value) && !sameEntry(mine, seen);
  });
}

// The entries of set-aside work that cannot simply be added to the current data, because the same
// thing has been made, changed or removed since. Adding such work would lose one of the two.
export function setAsideClashes(current, aside, shipped) {
  const clashes = [];
  for (const section of WORK_SECTIONS) {
    for (const [key, value] of Object.entries((aside && aside[section]) || {})) {
      const now = entry(current, section, key), own = entry(shipped, section, key);
      if (sameEntry(now, value) || sameEntry(now, own)) continue;
      clashes.push({ section, key, value });
    }
    for (const key of (aside && aside.removed && aside.removed[section]) || []) {
      const now = entry(current, section, key);
      if (now !== undefined && !sameEntry(now, entry(shipped, section, key))) clashes.push({ section, key, value: now });
    }
  }
  return clashes;
}

// What to do next after unseenChanges refuses a save (V7-persistence-3). A save carrying its
// base (every editor's Save) is fixed by reloading: the reloaded page's base has seen the work.
// A save with NO base can never be fixed that way — that protocol never sends a starting copy,
// so reloading changes nothing and the refusal would repeat forever. Say so plainly, and name
// the two things that do help: saving through a freshly loaded editor (which sends its base),
// or restarting the dev server (the work then loads cleanly at start, nothing is recovered).
export function unseenRemedy(mergedReq, hasBase) {
  if (mergedReq && hasBase) return 'Reload the editor, then make your change again.';
  if (mergedReq) return 'This save did not say which saved copy it started from, so reloading cannot help it: save again through an editor that has just been loaded (its Save sends the copy it started from), or restart the dev server and try again.';
  return 'This whole-data save did not say which saved copy it started from, so reloading cannot help it: save through an editor that has just been loaded (its Save sends the copy it started from), or restart the dev server (npm start) and try again.';
}

const LABELS = { rooms: 'room', overrides: 'room', foes: 'enemy', sprites: 'drawing', scenery: 'decorations of room', blocks: 'block', reskins: 'new look for', doors: 'door' };
// An entry in plain words: its own name where it has one.
export function entryName({ section, key, value }) {
  const name = value && typeof value === 'object' && typeof value.name === 'string' ? value.name : null;
  return `${LABELS[section] || section} ${name ? `"${name}"` : key}`;
}
