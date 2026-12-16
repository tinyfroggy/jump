// The Unending Works: saves QA campaign 5 regression tests (S5-1 .. S5-6).
// Each test names the finding it pins. Plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { works, saveMod, modules } from '../../support/works-kit.mjs';
import { makeSim } from '../../support/harness.mjs';
import { ROOM_ORDER } from '../../../js/works/rooms.js';
import { setStorageNs, ssetJson, sgetJson, storageToken } from '../../../js/core/storage.js';
import { SETTINGS_KEY, loadSettings, setSetting, stepSetting, resetSettings, SETTINGS } from '../../../js/core/settings.js';
import { AUDIO_KEY, loadWorksAudio, setLevel as setAudioLevel, AUDIO } from '../../../js/works/audio/settings.js';

const KEY = saveMod.SAVE_KEY, LS = globalThis.localStorage;
const base = { rest: null, guns: [], hook: false, modules: [], equipped: [], taken: [], flags: [], visited: [], rests: [], seenExits: [], time: 0, deaths: 0, hits: 0, shieldUsed: false, complete: false, bestTime: null };
const ids = () => ({ rooms: new Set(ROOM_ORDER), weapons: new Set(works.GUN_IDS), modules: new Set(modules.MODULE_IDS) });
const reset = () => { LS.clear(); saveMod.clearSave(); LS.clear(); setStorageNs(''); };

test('S5-1: the stale-tab token is re-checked after the stage write, before the main write', () => {
  reset();
  assert.equal(ssetJson('wk.s51', { v: 1, deaths: 1 }), true);
  const tok = storageToken('wk.s51');
  const origSet = LS.setItem.bind(LS);
  // Another tab lands a newer main record while this tab's stage copy is being written.
  let landed = false;
  LS.setItem = (k, v) => {
    origSet(k, v);
    if (!landed && k === 'wk.s51~stage') { landed = true; origSet('wk.s51', JSON.stringify({ v: 1, deaths: 2 })); }
  };
  let ok;
  try { ok = ssetJson('wk.s51', { v: 1, deaths: 1, stale: true }, tok); }
  finally { LS.setItem = origSet; }
  assert.equal(ok, false, 'a write whose token moved during the stage write is refused');
  assert.deepEqual(sgetJson('wk.s51'), { v: 1, deaths: 2 }, 'the newer record is not overwritten');
  reset();
});
test('S5-3: preserveUnsupportedSave succeeds when the backup copy already exists and writes are blocked', () => {
  reset();
  const v2 = JSON.stringify({ v: 2, guns: ['pistol'], future: 'stuff' });
  LS.setItem(KEY, v2);
  LS.setItem(`${KEY}~backup-v2`, v2); // backed up by a previous session
  const origSet = LS.setItem.bind(LS);
  LS.setItem = () => { throw new Error('quota'); };
  let pres;
  try { pres = saveMod.preserveUnsupportedSave('main'); }
  finally { LS.setItem = origSet; }
  assert.equal(pres, true, 'the record is already preserved; a redundant write must not block the session');
  // Control: with no backup in place, blocked writes still refuse.
  reset();
  LS.setItem(KEY, v2);
  LS.setItem = () => { throw new Error('quota'); };
  let pres2;
  try { pres2 = saveMod.preserveUnsupportedSave('main'); }
  finally { LS.setItem = origSet; }
  assert.equal(pres2, false, 'a genuinely missing backup still blocks');
  reset();
});

test('S5-4: settings saves recover after a transient storage-read failure at load', () => {
  reset();
  loadSettings();
  const origGet = LS.getItem.bind(LS);
  LS.getItem = () => { throw new Error('storage read blocked'); };
  try { loadSettings(); } // defaults, token captured while unavailable
  finally { LS.getItem = origGet; }
  assert.equal(setSetting('parallax', 'off'), true, 'the first save after recovery persists');
  assert.equal(setSetting('shake', 5), true, 'later saves keep working (the guard re-arms)');
  const stored = JSON.parse(LS.getItem(SETTINGS_KEY));
  assert.equal(stored.values.parallax, 'off');
  assert.equal(stored.values.shake, 5);
  // Sibling: the Works audio settings share the pattern.
  reset();
  loadWorksAudio();
  LS.getItem = () => { throw new Error('storage read blocked'); };
  try { loadWorksAudio(); }
  finally { LS.getItem = origGet; }
  assert.equal(setAudioLevel('master', 4), true, 'audio settings also recover');
  assert.equal(JSON.parse(LS.getItem(AUDIO_KEY)).levels.master, 4);
  assert.equal(AUDIO.levels.master, 4);
  reset();
  loadSettings();
  loadWorksAudio();
});

test('S5-5: a torn direct main write leaves the complete new record in the stage slot when it fits there', () => {
  reset();
  const rec1 = { v: 1, guns: ['pistol'], pad: 'x'.repeat(400) };
  const rec2 = { v: 1, guns: ['pistol', 'sniper'], pad: 'y'.repeat(400) };
  assert.equal(ssetJson('wk.s55', rec1), true);
  const totalNow = () => [...LS.map.entries()].reduce((s, [k, v]) => s + k.length + v.length, 0);
  const mainLen = JSON.stringify(rec1).length;
  const CAP = totalNow() + Math.floor(mainLen / 2) + 48; // stage+main(full old) do not fit; torn main + stage do
  const origSet = LS.setItem.bind(LS);
  LS.setItem = (k, v) => {
    const nv = String(v), old = LS.map.get(k);
    const newTotal = totalNow() - (old !== undefined ? k.length + old.length : 0) + k.length + nv.length;
    if (k === 'wk.s55') { origSet(k, nv.slice(0, Math.floor(nv.length / 2))); throw new Error('torn main write'); }
    if (newTotal > CAP) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
    origSet(k, nv);
  };
  let ok;
  try { ok = ssetJson('wk.s55', rec2); }
  finally { LS.setItem = origSet; }
  assert.equal(ok, false, 'the torn write itself reports failure');
  assert.deepEqual(sgetJson('wk.s55'), rec2, 'the complete new record survives in the stage copy and the reader recovers it');
  reset();
});

test('S5-6: prototype-named keys are refused cleanly and cannot bypass module capacity', () => {
  reset();
  loadSettings();
  assert.equal(setSetting('__proto__', 'x'), false, 'setSetting(__proto__) refuses instead of throwing');
  assert.equal(setSetting('constructor', 'x'), false);
  assert.equal(setSetting('toString', 'x'), false);
  assert.equal(stepSetting('__proto__', 1), false, 'stepSetting(__proto__) refuses instead of throwing');
  assert.doesNotThrow(() => resetSettings(['__proto__', 'master']), 'resetSettings skips inherited names');
  assert.equal({}.polluted, undefined, 'no prototype pollution');
  // Capacity invariant holds in blind mode (no id sets supplied, the older-caller mode).
  const evil = ['__proto__', 'constructor', ...modules.MODULE_IDS];
  const blind = saveMod.validateSave({ v: 1, modules: [...evil], equipped: [...evil] }, {});
  assert.deepEqual(blind.equipped, ['ring', 'sense'], 'inherited names never equip');
  assert.equal(modules.loadoutCost(blind.equipped), 2);
  assert.equal(modules.loadoutCost(['__proto__', 'constructor']), 0, 'loadoutCost ignores inherited names (never NaN)');
  assert.equal(modules.canEquip([], '__proto__', ['__proto__']).ok, false, 'canEquip refuses inherited names');
  assert.equal(SETTINGS.master, 8, 'the real key in the reset list still resets');
  reset();
  loadSettings();
});

test('S5-2: a newer-version save is distinguishable at the title and a New Game over it says so', () => {
  reset();
  assert.equal(works.hasUnsupportedSave(), false, 'no record: nothing unsupported');
  LS.setItem(KEY, JSON.stringify({ v: 2, guns: ['pistol'], deaths: 99 }));
  assert.equal(works.hasUnsupportedSave(), true, 'a newer-version record is reported, not conflated with no save');
  assert.equal(works.hasSave(), false, 'and it is still not a loadable save');
  // Continue over it stays a no-save run that leaves the record alone (existing behaviour).
  const s0 = makeSim('flat');
  const run0 = works.startWorks(s0.world, 'continue', { skipScene: true });
  assert.equal(run0.dev, true);
  assert.match(run0.banner.title, /NEWER VERSION/);
  assert.equal(JSON.parse(LS.getItem(KEY)).v, 2, 'Continue leaves the newer record untouched');
  works.leaveWorks(s0.world);
  // Explicit New Game (backup lands): the player is told the newer save was kept as a backup copy.
  const s = makeSim('flat');
  const run = works.startWorks(s.world, 'new', { skipScene: true });
  assert.equal(run.banner.title, 'SAVE FROM A NEWER VERSION', 'New Game over a newer save carries a warning banner');
  assert.ok(LS.getItem(`${KEY}~backup-v2`), 'the newer record was backed up first');
  assert.equal(JSON.parse(LS.getItem(KEY)).v, 1, 'the confirmed new game then takes the slot');
  works.leaveWorks(s.world);
  reset();
});
