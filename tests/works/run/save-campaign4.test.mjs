// The Unending Works: saves QA campaign 4 regression tests (S4-1, S4-2, S4-4, S4-5).
// S4-3 (forged flags naming real bosses/rooms, a forged rest on a safe floor) is
// invalid-by-design for a client-side save: see the fix log. Each test below names its finding.
import test from 'node:test';
import assert from 'node:assert/strict';
import { works, saveMod, modules } from '../../support/works-kit.mjs';
import { makeSim } from '../../support/harness.mjs';
import { ROOM_ORDER } from '../../../js/works/rooms.js';
import { setStorageNs } from '../../../js/core/storage.js';
import { SETTINGS_KEY } from '../../../js/core/settings.js';
import { AUDIO_KEY } from '../../../js/works/audio/settings.js';

const KEY = saveMod.SAVE_KEY, LS = globalThis.localStorage;
const base = { rest: null, guns: [], hook: false, modules: [], equipped: [], taken: [], flags: [], visited: [], rests: [], seenExits: [], time: 0, deaths: 0, hits: 0, shieldUsed: false, complete: false, bestTime: null };
const ids = () => ({ rooms: new Set(ROOM_ORDER), weapons: new Set(works.GUN_IDS), modules: new Set(modules.MODULE_IDS) });
const reset = () => { LS.clear(); saveMod.clearSave(); LS.clear(); setStorageNs(''); };
// Fails only new backup keys (the realistic quota case: replacing an existing slot fits,
// adding a backup key does not), like the QA probes.
const failBackups = () => {
  const set = LS.setItem.bind(LS);
  LS.setItem = (k, v) => { if (String(k).includes('~backup-')) throw new Error('QuotaExceeded'); return set(k, v); };
  return () => { LS.setItem = set; };
};

test('S4-1: a failed backup of a newer stage record blocks the Works save instead of destroying it', () => {
  reset();
  LS.setItem(KEY, JSON.stringify({ v: 1, ...base, time: 12, visited: ['A1'] }));
  const stageRaw = JSON.stringify({ v: 2, marker: 'NEWER-STAGE-PROGRESS', time: 424242 });
  LS.setItem(`${KEY}~stage`, stageRaw);
  const restore = failBackups();
  const t = makeSim('flat');
  let run;
  try {
    const st = saveMod.loadSaveState(ids());
    assert.equal(st.status, 'ok', 'the valid v1 main still loads');
    assert.equal(st.backupFailed, true, 'the failed stage backup is reported, not discarded');
    run = works.startWorks(t.world, 'continue', { skipScene: true });
  } finally { restore(); }
  assert.equal(run.dev, true, 'the run goes no-save while the newer stage record is unbacked');
  assert.equal(LS.getItem(`${KEY}~stage`), stageRaw, 'the v2 stage record survives the first persist');
  assert.equal(LS.getItem(`${KEY}~backup-v2~stage`), null, 'no backup landed while writes fail');
  assert.equal(JSON.parse(LS.getItem(KEY)).time, 12, 'the v1 main record is untouched');
  works.leaveWorks(t.world);
  // Once the backup can land, the next load reports success and backs the stage record up.
  const st2 = saveMod.loadSaveState(ids());
  assert.equal(st2.status, 'ok');
  assert.notEqual(st2.backupFailed, true);
  assert.equal(JSON.parse(LS.getItem(`${KEY}~backup-v2~stage`)).marker, 'NEWER-STAGE-PROGRESS');
  reset();
});

test('S4-1: settings refuse to overwrite a newer stage record whose backup failed', async () => {
  reset();
  const fresh = await import(`../../../js/core/settings.js?c4=s41settings`);
  LS.setItem(SETTINGS_KEY, JSON.stringify({ v: 1, values: { master: 3 }, controls: {} }));
  const stageRaw = JSON.stringify({ v: 2, marker: 'NEWER', values: { master: 9 } });
  LS.setItem(`${SETTINGS_KEY}~stage`, stageRaw);
  const restore = failBackups();
  let r;
  try {
    fresh.loadSettings();
    assert.equal(fresh.SETTINGS.master, 3, 'the v1 main record loads');
    r = fresh.setSetting('master', 5);
  } finally { restore(); }
  assert.equal(r, false, 'the save is refused while the stage backup has not landed');
  assert.equal(LS.getItem(`${SETTINGS_KEY}~stage`), stageRaw, 'the v2 stage record is preserved');
  assert.equal(LS.getItem(`${SETTINGS_KEY}~backup-v2`), null, 'no backup landed while writes fail');
  // A later save retries the backup; with quota freed it lands and saves proceed.
  assert.equal(fresh.setSetting('master', 6), true, 'the retry backs the stage record up and saves');
  assert.equal(JSON.parse(LS.getItem(`${SETTINGS_KEY}~backup-v2`)).marker, 'NEWER');
  assert.equal(JSON.parse(LS.getItem(SETTINGS_KEY)).values.master, 6);
  reset();
  fresh.loadSettings();
});

test('S4-1: audio refuses to overwrite a newer stage record whose backup failed', async () => {
  reset();
  const fresh = await import(`../../../js/works/audio/settings.js?c4=s41audio`);
  LS.setItem(AUDIO_KEY, JSON.stringify({ v: 1, levels: { master: 4 }, mutes: {} }));
  const stageRaw = JSON.stringify({ v: 2, marker: 'NEWER', levels: { master: 7 }, mutes: {} });
  LS.setItem(`${AUDIO_KEY}~stage`, stageRaw);
  const restore = failBackups();
  let r;
  try {
    fresh.loadWorksAudio();
    assert.equal(fresh.AUDIO.levels.master, 4, 'the v1 main record loads');
    r = fresh.setLevel('master', 6);
  } finally { restore(); }
  assert.equal(r, false, 'the save is refused while the stage backup has not landed');
  assert.equal(LS.getItem(`${AUDIO_KEY}~stage`), stageRaw, 'the v2 stage record is preserved');
  assert.equal(LS.getItem(`${AUDIO_KEY}~backup-v2`), null, 'no backup landed while writes fail');
  assert.equal(fresh.setLevel('master', 6), true, 'the retry backs the stage record up and saves');
  assert.equal(JSON.parse(LS.getItem(`${AUDIO_KEY}~backup-v2`)).marker, 'NEWER');
  assert.equal(JSON.parse(LS.getItem(AUDIO_KEY)).levels.master, 6);
  reset();
  fresh.loadWorksAudio();
});

test('S4-2: a rest standing on a crumbling tile is rejected like a mid-air rest', () => {
  reset();
  // B2: crumble '%' at col 140, row 12, spikes three rows below (probe10-crumble).
  const rest = { room: 'B2', x: 140 * 16 + 8, bottom: 12 * 16, id: null };
  saveMod.writeSave({ ...base, rest, visited: ['B2'] });
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.equal(run.roomId, 'A1', 'the crumble rest falls back to the wake point');
  // S7-1: a rest this world cannot mint is dropped at load (rest: null means the wake
  // point on every spawn path), so the rejected rest is gone from the saved record too.
  assert.equal(run.rest, null, 'the rejected rest is dropped, so respawns use the wake point');
  assert.equal(JSON.parse(LS.getItem(KEY)).rest, null, 'the rejected rest is not re-persisted');
  t.step(300);
  assert.equal(run.deaths, 0, 'no death at the rejected rest');
  assert.equal(run.hits, 0, 'no heart lost standing still (the crumble never breaks underfoot)');
  works.leaveWorks(t.world);
  reset();
});

test('S4-4: two different newer records in main and stage are both backed up, in distinct slots', () => {
  reset();
  const mainRaw = JSON.stringify({ v: 2, marker: 'MAIN', time: 111001 });
  const stageRaw = JSON.stringify({ v: 2, marker: 'STAGE', time: 222002 });
  LS.setItem(KEY, mainRaw);
  LS.setItem(`${KEY}~stage`, stageRaw);
  const st = saveMod.loadSaveState(ids());
  assert.equal(st.status, 'unsupported');
  assert.equal(st.version, 2);
  assert.equal(JSON.parse(LS.getItem(`${KEY}~backup-v2`)).marker, 'MAIN', 'the main record keeps the primary backup slot');
  assert.equal(JSON.parse(LS.getItem(`${KEY}~backup-v2~stage`)).marker, 'STAGE', 'the stage record gets its own backup slot');
  assert.equal(saveMod.clearSave(), true, 'New Game may clear once both backups have landed');
  assert.equal(JSON.parse(LS.getItem(`${KEY}~backup-v2`)).marker, 'MAIN', 'both backups survive the clear');
  assert.equal(JSON.parse(LS.getItem(`${KEY}~backup-v2~stage`)).marker, 'STAGE');
  reset();
});

test('S4-5: core settings saved before the initial load load first and never overwrite a newer record', async () => {
  reset();
  const fresh = await import(`../../../js/core/settings.js?c4=s45settings`);
  const before = JSON.stringify({ v: 2, marker: 'NEWER', values: { master: 9 }, controls: {} });
  LS.setItem(SETTINGS_KEY, before);
  const r = fresh.setSetting('master', 3); // no loadSettings() first
  assert.equal(r, false, 'the save is refused: the loaded record is a newer version');
  assert.equal(LS.getItem(SETTINGS_KEY), before, 'the newer record is untouched (not overwritten, no token bypass)');
  assert.equal(LS.getItem(`${SETTINGS_KEY}~backup-v2`), before, 'the newer record was backed up byte-identical');
  assert.equal(fresh.SETTINGS.master, 3, 'the change still applies for this session');
  reset();
});

test('S4-5: audio reset before the initial load loads first and never overwrites a newer record', async () => {
  reset();
  const fresh = await import(`../../../js/works/audio/settings.js?c4=s45audio`);
  const before = JSON.stringify({ v: 2, marker: 'NEWER', levels: { master: 1 }, mutes: {} });
  LS.setItem(AUDIO_KEY, before);
  const ok = fresh.resetWorksAudio(); // no loadWorksAudio() first (the sibling entry points ensure())
  assert.equal(ok, false, 'the reset is refused: the loaded record is a newer version');
  assert.equal(LS.getItem(AUDIO_KEY), before, 'the newer record is untouched');
  assert.equal(LS.getItem(`${AUDIO_KEY}~backup-v2`), before, 'the newer record was backed up byte-identical');
  reset();
});
