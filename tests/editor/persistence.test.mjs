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

test('V5-coverage-5: unchanged save warnings are toasted once, not on every auto-save', async () => {
  const { freshWarnings } = await import('../../editor/shared/common.js');
  assert.equal(freshWarnings(['room warning']), 'room warning', 'first time: toast it');
  assert.equal(freshWarnings(['room warning']), '', 'unchanged: still showing, do not re-toast over the action');
  assert.equal(freshWarnings(['room warning', 'other warning']), 'room warning\nother warning', 'changed warnings toast again');
  assert.equal(freshWarnings([]), '', 'a clean save says nothing');
  assert.equal(freshWarnings(['room warning']), 'room warning', 'after a clean save the same warning is news again');
  assert.equal(freshWarnings(undefined), '');
});
