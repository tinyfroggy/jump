// Persistence lane (PER-*): a server that comes back is seen again, cancelling a file
// picker settles its promise, the solo-page unsaved guard reads the shared #state wording,
// and the Bosses editor does not mark saved over edits made during its save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');

test('PER-4: a failed server ping is not cached for the page lifetime — the next check sees the server back', async () => {
  const { serverUp, stateSaysUnsaved } = await import('../../editor/shared/common.js');
  const native = globalThis.fetch;
  let down = true;
  globalThis.fetch = async () => {
    if (down) throw new TypeError('Failed to fetch');
    return { ok: true, json: async () => ({ ok: true }) };
  };
  try {
    assert.equal(await serverUp(true), false, 'server down at first ping');
    down = false;
    assert.equal(await serverUp(), true, 'same session, no force: a down answer is re-pinged, not remembered (PER-4)');
    down = true;
    assert.equal(await serverUp(true), false, 'forced re-check sees the server stop (BEG-7)');
    assert.equal(stateSaysUnsaved('● unsaved changes'), true);
    assert.equal(stateSaysUnsaved('● not saved: see Checks'), true);
    assert.equal(stateSaysUnsaved('saved'), false);
  } finally { globalThis.fetch = native; }
});

test('PER-10: cancelling a file picker settles pickFile with null instead of pending forever', async () => {
  const { pickFile } = await import('../../editor/shared/common.js');
  const listeners = {};
  let input = null;
  globalThis.window = {
    addEventListener: (name, fn) => { listeners[name] = fn; },
    removeEventListener: (name) => { delete listeners[name]; },
  };
  globalThis.document = {
    createElement: () => {
      input = { type: '', accept: '', files: [], click() {} };
      return input;
    },
  };
  try {
    const cancelled = pickFile('.json');
    assert.equal(typeof input.oncancel, 'function', 'the picker has a cancel handler');
    input.oncancel();
    assert.equal(await Promise.race([cancelled, new Promise(r => setTimeout(() => r('pending'), 300))]), null, 'cancel resolves null');

    const focused = pickFile('.json');
    assert.equal(typeof listeners.focus, 'function', 'a window-focus fallback is armed for engines without cancel');
    listeners.focus();
    assert.equal(await Promise.race([focused, new Promise(r => setTimeout(() => r('pending'), 900))]), null, 'focus with no file chosen resolves null');
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});

test('PER-8/PER-9: solo editors get the unsaved guard from embed.js; Bosses keeps dirty over in-flight edits', () => {
  const embed = srcOf('editor/shared/embed.js');
  assert.match(embed, /addEventListener\('beforeunload'/, 'embed.js (loaded by every editor page) installs the guard');
  assert.match(embed, /getElementById\('state'\)/, 'the guard reads the shared #state footer wording');
  assert.match(embed, /unsaved\|not saved/i, 'the guard triggers on the unsaved/not-saved states');
  const bosses = srcOf('editor/bosses/bosses.js');
  assert.match(bosses, /const mark = changeCount;/, 'Bosses captures its change counter at save start');
  assert.match(bosses, /changeCount !== mark/, 'Bosses only clears dirty when nothing changed during the save (PER-9)');
});

test('PER-12: duplicate JSON keys are named instead of silently last-wins (imports and saves)', async () => {
  const { duplicateJsonKeys } = await import('../../editor/shared/json-keys.js');
  assert.deepEqual(duplicateJsonKeys('{"a":1,"a":2}').length, 1);
  assert.match(duplicateJsonKeys('{"a":1,"a":2}')[0], /"a" appears twice/);
  assert.deepEqual(duplicateJsonKeys('{"a":{"b":1},"c":[{"b":1},{"b":2}]}'), [], 'same key in different objects is fine');
  assert.equal(duplicateJsonKeys('{"sprites":{"tree":{"v":1},"tree":{"v":2}}}').length, 1, 'a nested duplicate is found');
  assert.deepEqual(duplicateJsonKeys('{"a":"x\\"y } , { \\"z"}'), [], 'braces inside strings do not confuse the scan');
  const { parseShareFile } = await import('../../editor/shared/share.js');
  const dup = parseShareFile('{"version":1,"sprites":{"tree":{"palette":{".":null,"a":"#112233"},"frames":[["aa"]],"fps":6},"tree":{"palette":{".":null,"a":"#445566"},"frames":[["aa"]],"fps":6}}}');
  assert.equal(dup.ok, false, 'a shared file with a repeated drawing is refused, not merged half-lost');
  assert.match(dup.errors.join('\n'), /repeated name|appears twice/);
});

test('PER-5: a History restore is planned as a merged save over the newest data as base', async () => {
  const { restoreSave } = await import('../../editor/shared/history-logic.js');
  const { mergeSections } = await import('../../editor/shared/save-merge.js');
  const art = c => ({ palette: { '.': null, a: c }, frames: [['aa']], fps: 6 });
  const target = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: { tree: art('#111111') }, scenery: {}, blocks: {}, reskins: {} };
  const newest = { ...target, sprites: { tree: art('#222222') } };
  const plan = restoreSave(target, newest);
  assert.deepEqual(plan.base.sprites, newest.sprites, 'the base is the newest saved data, so the server merges instead of replacing');
  assert.deepEqual(plan.sections.sprites, target.sprites);
  // Another editor saves a new drawing after the newest read but before the restore lands:
  const latest = { sprites: { tree: art('#222222'), late: art('#333333') } };
  const merged = mergeSections(latest, plan.sections, plan.base);
  assert.ok(merged.sections.sprites.late, 'work saved meanwhile survives the restore merge (not wiped)');
  assert.equal(merged.sections.sprites.tree.palette.a, '#111111', 'the restored copy wins the entry it meant to put back');
});

test('V1-PER-4: duplicate keys are found at depths the save gate allows (scanner cap >= gate depth)', async () => {
  const { duplicateJsonKeys } = await import('../../editor/shared/json-keys.js');
  const nest = (inner, n) => { let s = inner; for (let i = 0; i < n; i++) s = `{"n":${s}}`; return s; };
  assert.equal(duplicateJsonKeys(nest('{"dup":1,"dup":2}', 60)).length, 1, 'duplicate ~60 deep (inside the shape gate\'s depth-100 allowance) must be found');
  assert.equal(duplicateJsonKeys(nest('{"dup":1,"dup":2}', 120)).length, 1, 'duplicate ~120 deep must be found (the gate refuses beyond ~100 anyway)');
});

test('V1-PER-2: the server-down local backup merges over the last loaded data, and keeps sections when nothing loaded', async () => {
  const { backupData } = await import('../../editor/shared/common.js');
  const sections = { foes: { '1': { name: 'Serverdown Bug' } } };
  const loaded = { version: 1, rooms: { A9: { name: 'Keep' } }, overrides: {}, doors: [], foes: { '1': { name: 'Old' } }, sprites: { tree: { v: 1 } }, scenery: {}, blocks: {}, reskins: {} };
  assert.deepEqual(backupData(sections, loaded).foes, sections.foes, 'attempted sections win over the last loaded data');
  assert.deepEqual(backupData(sections, loaded).sprites, loaded.sprites, 'other sections survive from the last loaded data');
  assert.deepEqual(backupData(sections, null), sections, 'no loaded data (server dead at boot): the attempted sections alone are kept, not thrown away');
  assert.deepEqual(backupData(sections, undefined), sections);
});

test('V7-persistence-2: deferred save warnings are spent only when the combined toast actually shows', async () => {
  const { saveSections, freshWarnings, freshWarningText, markWarningsShown, toastSaveText } = await import('../../editor/shared/common.js');
  freshWarnings([]); // known marker for this test: nothing shown yet
  assert.equal(freshWarningText(['w']), 'w');
  assert.equal(freshWarningText(['w']), 'w', 'peeking does not spend the warning');
  markWarningsShown(['w']);
  assert.equal(freshWarningText(['w']), '', 'marked shown: no longer fresh');
  freshWarnings([]);

  const nativeFetch = globalThis.fetch;
  const el = { textContent: '', showPopover: undefined, classList: { add() {}, remove() {} } };
  globalThis.document = { getElementById: () => el, createElement: () => el, body: { append() {} }, querySelector: () => null };
  globalThis.fetch = async url => String(url).includes('/__dev/ping')
    ? { ok: true, json: async () => ({ ok: true }) }
    : { ok: true, json: async () => ({ ok: true, saved: false, warnings: ['server warning one', 'server warning two'], sections: { foes: {} }, data: { version: 1, foes: {} } }) };
  try {
    const base = { foes: {} };
    const r1 = await saveSections({ foes: {} }, { base, deferWarnings: true });
    assert.equal(r1.ok, true);
    assert.equal(r1.freshWarnings, 'server warning one\nserver warning two');
    assert.equal(el.textContent, '', 'deferred: saveSections toasted nothing itself');
    const r2 = await saveSections({ foes: {} }, { base, deferWarnings: true });
    assert.equal(r2.freshWarnings, 'server warning one\nserver warning two', 'still fresh: nothing has been shown yet');
    assert.equal(toastSaveText(r2, 'Saved.', 9000), true);
    assert.equal(el.textContent, 'Saved.\nserver warning one\nserver warning two', 'the combined toast carries Saved and the warnings together');
    const r3 = await saveSections({ foes: {} }, { base, deferWarnings: true });
    assert.equal(r3.freshWarnings, '', 'shown now: the set is spent and will not toast again');
    freshWarnings([]);
    const r4 = await saveSections({ foes: {} }, { base }); // the non-deferred path (other editors) is unchanged
    assert.equal(el.textContent, 'server warning one\nserver warning two', 'non-deferred saves still toast the warnings themselves');
    const r5 = await saveSections({ foes: {} }, { base });
    assert.equal(r5.freshWarnings, '', 'and not again while the set is unchanged');
    assert.equal(toastSaveText({}, '', 9000), false, 'nothing to say: no toast, nothing spent');
  } finally {
    globalThis.fetch = nativeFetch;
    delete globalThis.document;
    freshWarnings([]);
  }
});

test('V7-persistence-4/V7-content-4: saveQueue runs one at a time in order; autoSaver absorb drops the pending save', async () => {
  const { saveQueue, autoSaver } = await import('../../editor/shared/common.js');
  const queue = saveQueue();
  const order = [];
  let active = 0, maxActive = 0;
  const task = (name, ms, fail = false) => async () => {
    active++; maxActive = Math.max(maxActive, active);
    await new Promise(r => setTimeout(r, ms));
    active--; order.push(name);
    if (fail) throw new Error(name);
    return name;
  };
  const p1 = queue(task('a', 40)), p2 = queue(task('b', 5)), p3 = queue(task('boom', 5, true)), p4 = queue(task('c', 5));
  const boom = assert.rejects(p3, /boom/);
  assert.deepEqual(await Promise.all([p1, p2, p4]), ['a', 'b', 'c']);
  await boom;
  assert.deepEqual(order, ['a', 'b', 'boom', 'c'], 'strict call order; a failure does not wedge the queue');
  assert.equal(maxActive, 1, 'never two saves in flight together');

  const nativeDoc = globalThis.document, nativeLs = globalThis.localStorage, nativeAdd = globalThis.addEventListener;
  globalThis.document = { getElementById: () => null, querySelector: () => null };
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  globalThis.addEventListener = () => {};
  try {
    let calls = 0;
    const auto = autoSaver(async () => { calls++; return true; }, { delay: 25, every: 60000 });
    auto.poke(); auto.absorb();
    await new Promise(r => setTimeout(r, 90));
    assert.equal(calls, 0, 'an absorbed pending auto-save never fires (the manual save already sent it)');
    auto.poke();
    await new Promise(r => setTimeout(r, 140));
    assert.equal(calls, 1, 'an unabsorbed poke still saves');
  } finally {
    if (nativeDoc === undefined) delete globalThis.document; else globalThis.document = nativeDoc;
    if (nativeLs === undefined) delete globalThis.localStorage; else globalThis.localStorage = nativeLs;
    if (nativeAdd === undefined) delete globalThis.addEventListener; else globalThis.addEventListener = nativeAdd;
  }
});

test('V7-persistence-2/4 + V7-content-4: Enemies, Bosses and Art queue their saves, absorb on a clean landing, and fold warnings into Saved', () => {
  for (const rel of ['editor/enemies/enemies.js', 'editor/bosses/bosses.js', 'editor/art/art.js']) {
    const src = srcOf(rel);
    assert.match(src, /function save\(isAuto\) \{ return queueSave\(\(\) => saveNow\(isAuto\)\); \}/, `${rel}: manual and auto saves share one queue`);
    assert.match(src, /auto\.absorb\(\)/, `${rel}: a clean manual landing absorbs the pending auto-save`);
    assert.match(src, /toastSaveText\(r,/, `${rel}: fresh server warnings ride in the save toast`);
  }
  for (const rel of ['editor/enemies/enemies.js', 'editor/bosses/bosses.js']) {
    assert.match(srcOf(rel), /if \(isAuto && !dirty\) return true;/, `${rel}: a queued auto-save behind a clean landing sends nothing`);
  }
  assert.match(srcOf('editor/shared/save-paths.js'), /deferWarnings: true/, 'the foe editors\' save paths defer warnings to their combined toast');
});

test('V8-persistence-1: an erase-and-delete save defers server warnings until the caller toast shows them', async () => {
  const { freshWarningText, freshWarnings, toastSaveText } = await import('../../editor/shared/common.js');
  const { enemiesSaver, saveFoeEraseFromRooms } = await import('../../editor/shared/save-paths.js');
  freshWarnings([]); // known marker: nothing shown yet this page
  const warnings = ['C90: a boss gate at 10,12 does not seal'];
  const el = { textContent: '', classList: { add() {}, remove() {} } };
  const nativeFetch = globalThis.fetch, nativeDoc = globalThis.document;
  globalThis.document = { getElementById: id => (id === 'toast' ? el : null), createElement: () => el, body: { append() {} }, querySelector: () => null };
  const data = { foes: {} }; // the caller has already deleted foe 2 in its own data
  globalThis.fetch = async url => String(url).includes('/__dev/ping')
    ? { ok: true, json: async () => ({ ok: true }) }
    : {
      ok: true,
      json: async () => ({
        ok: true, saved: true, warnings,
        sections: { foes: {}, rooms: { C90: { name: 'First', map: ['....', '....', '####'] } }, overrides: {} },
        data: { version: 1, foes: {}, rooms: {}, overrides: {} },
      }),
    };
  try {
    const saver = enemiesSaver(() => data);
    const fresh = {
      rooms: { C90: { name: 'First', map: ['....', '.2..', '####'] } },
      overrides: {}, foes: { 2: { name: 'Two' } },
    };
    const { r } = await saveFoeEraseFromRooms(saver, fresh, '2', {});
    assert.equal(r.ok, true);
    assert.equal(r.freshWarnings, warnings[0], 'the erase save carries the fresh warnings back, deferred');
    assert.equal(el.textContent, '', 'nothing was toasted by the save itself: the caller owns this toast');
    assert.equal(freshWarningText(warnings), warnings[0], 'deferred warnings are not spent before anyone has shown them');
    assert.equal(toastSaveText(r, 'Enemy 2 deleted, and erased from C90. Saved.', 7000), true);
    assert.equal(el.textContent, `Enemy 2 deleted, and erased from C90. Saved.\n${warnings[0]}`, 'the deleted… Saved toast carries the warning with it, readable');
    assert.equal(freshWarningText(warnings), '', 'shown now: spent, so later saves do not re-toast the same set');
  } finally {
    globalThis.fetch = nativeFetch;
    if (nativeDoc === undefined) delete globalThis.document; else globalThis.document = nativeDoc;
    freshWarnings([]);
  }
});

test('V8-persistence-1/2: erase handlers fold warnings into their toast; Rooms saves queue and absorb', () => {
  const paths = srcOf('editor/shared/save-paths.js');
  const eraseBody = paths.slice(
    paths.indexOf('export async function saveFoeEraseFromRooms'),
    paths.indexOf('// After a good erase save'),
  );
  assert.match(eraseBody, /deferWarnings: true/, 'erase-and-delete saves defer warnings to the caller toast (V8-persistence-1)');
  assert.doesNotMatch(eraseBody, /setTimeout\(\(\) => \{ try \{ toast\(text/, 'an erased meanwhile placement rides in the caller toast now, not a delayed second toast that would cover the warnings');
  for (const rel of ['editor/enemies/enemies.js', 'editor/bosses/bosses.js', 'editor/art/art.js']) {
    assert.match(srcOf(rel), /toastSaveText\(r, \[deletedText, r\.conflictText\]/, `${rel}: the erased… Saved toast folds in the conflict text and the fresh warnings`);
  }
  const rooms = srcOf('editor/rooms/rooms.js');
  assert.match(rooms, /saveQueue.*from '\.\.\/shared\/common\.js'/, 'rooms.js imports the shared save queue');
  assert.match(rooms, /function save\(isAuto\) \{ return queueSave\(\(\) => saveNow\(isAuto\)\); \}/, 'Rooms manual and auto saves share one queue (V8-persistence-2)');
  assert.match(rooms, /async function saveNow\(isAuto\) \{\s*if \(isAuto && !dirty\) return true;/, 'a queued Rooms auto-save behind a clean landing sends nothing');
  assert.match(rooms, /if \(!dirty && auto\) auto\.absorb\(\);/, 'a clean Rooms landing absorbs the pending auto-save');
});

test('V5-coverage-5: unchanged save warnings are toasted once, not on every auto-save', async () => {
  const { freshWarnings } = await import('../../editor/shared/common.js');
  assert.equal(freshWarnings(['room warning']), 'room warning', 'first time: toast it');
  assert.equal(freshWarnings(['room warning']), '', 'unchanged: still showing, do not re-toast over the action');
  assert.equal(freshWarnings(['room warning', 'other warning']), 'room warning\nother warning', 'changed warnings toast again');
  assert.equal(freshWarnings([]), '', 'a clean save says nothing');
  assert.equal(freshWarnings(['room warning']), 'room warning', 'after a clean save the same warning is news again');
  assert.equal(freshWarnings(undefined), '');
});
