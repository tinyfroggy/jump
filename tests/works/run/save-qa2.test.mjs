// The Unending Works: saves QA campaign 2 regression tests (S2-1 .. S2-10 except the stick
// record, which lives in tests/engine/stick-config.test.mjs). Each test names the finding it pins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { works, saveMod, modules } from '../../support/works-kit.mjs';
import { makeSim } from '../../support/harness.mjs';
import { ROOMS, ROOM_ORDER } from '../../../js/works/rooms.js';
import { setStorageNs, DEFAULT_NS, sget, sgetState, sremove, ssetJson, sgetJson } from '../../../js/core/storage.js';
import { AUDIO_KEY, loadWorksAudio, setLevel as setAudioLevel } from '../../../js/works/audio/settings.js';
import { SETTINGS_KEY, loadSettings, setSetting } from '../../../js/core/settings.js';

const KEY = saveMod.SAVE_KEY, LS = globalThis.localStorage;
const base = { rest: null, guns: [], hook: false, modules: [], equipped: [], taken: [], flags: [], visited: [], rests: [], seenExits: [], time: 0, deaths: 0, hits: 0, shieldUsed: false, complete: false, bestTime: null };
const ids = () => ({ rooms: new Set(ROOM_ORDER), weapons: new Set(works.GUN_IDS), modules: new Set(modules.MODULE_IDS) });
const reset = () => { LS.clear(); saveMod.clearSave(); LS.clear(); setStorageNs(''); };
const stored = () => JSON.parse(LS.getItem(KEY));

test('S2-5: a poisoned analytics record cannot freeze heat/room-stats recording', async () => {
  const shapes = [
    ['heat/roomStats strings', { v: 1, created: 1, events: [], heat: 'x', roomStats: 'y' }],
    ['heat/roomStats numbers', { v: 1, created: 1, events: [], heat: 5, roomStats: 5 }],
    ['heat arrays', { v: 1, created: 1, events: [], heat: [1, 2], roomStats: [] }],
    ['per-room strings', { v: 1, created: 1, events: [], heat: { A1: 'x' }, roomStats: { A1: 5 } }],
    ['non-numeric cells', { v: 1, created: 1, events: [null, 'junk'], heat: { A1: { '1,2': 'deep' } }, roomStats: { A1: { shots: 'many' } } }],
  ];
  for (let i = 0; i < shapes.length; i++) {
    const [label, rec] = shapes[i];
    LS.clear();
    LS.setItem('jump.works.analytics.v1', JSON.stringify(rec));
    // A fresh module instance per shape: the analytics session is cached in-module.
    const fresh = await import(`../../../js/works/playdata/analytics.js?qa2=${i}`);
    assert.doesNotThrow(() => fresh.heatAdd('A1', '3,4'), `${label}: heatAdd`);
    assert.doesNotThrow(() => fresh.roomStatsAdd('A1', { shots: { pistol: 1 } }), `${label}: roomStatsAdd`);
    assert.doesNotThrow(() => fresh.track('rest', {}), `${label}: track`);
    assert.doesNotThrow(() => fresh.exportJson(), `${label}: exportJson`);
    assert.ok(Array.isArray(fresh.events()), `${label}: events is an array`);
  }
  LS.clear();
});

test('S2-1: a floorless rest over a hazard falls back to the wake point instead of looping deaths', () => {
  reset();
  const SOLIDS = new Set(['#', '%', 'X', 'Y', 'A', 'G', 'H']);
  const pass = ch => ch !== undefined && !SOLIDS.has(ch) && !'^v<>~'.includes(ch);
  let drop = null;
  for (const id of ROOM_ORDER) {
    const map = ROOMS[id].map;
    if (!map) continue;
    outer: for (let r = 2; r < map.length; r++) for (let c = 1; c < map[r].length - 1; c++) {
      const at = (cc, rr) => map[rr] && map[rr][cc];
      if (at(c, r) === '~' && pass(at(c, r - 1)) && pass(at(c, r - 2)) && pass(at(c, r - 3))) {
        drop = { room: id, rest: { room: id, x: c * 16 + 8, bottom: (r - 1) * 16, id: null } };
        break outer;
      }
    }
    if (drop) break;
  }
  assert.ok(drop, 'a floorless-over-slag column exists in the shipped rooms');
  saveMod.writeSave({ ...base, rest: drop.rest, visited: [drop.room] });
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.notEqual(run.roomId, drop.room, `floorless rest in ${drop.room} must not be the spawn`);
  t.step(300);
  assert.equal(run.deaths, 0, 'no death loop at the rejected rest');
  works.leaveWorks(t.world);

  // Control: a real rest (on a stone floor) still spawns exactly there.
  reset();
  let real = null;
  for (const id of ROOM_ORDER) {
    const m = ROOMS[id].map;
    if (!m) continue;
    for (let r = 0; r < m.length && !real; r++) for (let c = 0; c < m[r].length; c++) {
      if (m[r][c] === 'r') real = { room: id, x: c * 16 + 8, bottom: (r + 1) * 16, id: `rest:${id}` };
    }
    if (real) break;
  }
  assert.ok(real, 'a shipped rest exists');
  saveMod.writeSave({ ...base, rest: real, visited: [real.room] });
  const t2 = makeSim('flat');
  const run2 = works.startWorks(t2.world, 'continue', { skipScene: true });
  assert.equal(run2.roomId, real.room, 'a floor-backed rest is kept');
  t2.step(120);
  assert.equal(run2.deaths, 0);
  assert.equal(run2.hits, 0);
  works.leaveWorks(t2.world);
  reset();
});

test('S2-2: a stale tab does not overwrite a newer tab\'s saved progress', () => {
  reset();
  saveMod.writeSave({ ...base, guns: ['pistol'], taken: ['gun:pistol'] });
  const a = makeSim('flat'), b = makeSim('flat');
  const runA = works.startWorks(a.world, 'continue', { skipScene: true });
  const runB = works.startWorks(b.world, 'continue', { skipScene: true });
  // Tab A earns the sniper and persists; tab B (loaded before that) earns a module.
  runA.guns.add('sniper'); runA.taken.add('gun:sniper');
  works.persistWorks(a.world);
  assert.deepEqual(stored().guns, ['pistol', 'sniper'], 'tab A\'s progress is stored');
  runB.modules.add('ring'); runB.taken.add('module:ring'); runB.equipped.push('ring');
  works.persistWorks(b.world);
  const afterB = stored();
  assert.deepEqual(afterB.guns, ['pistol', 'sniper'], 'stale tab B must not erase tab A\'s sniper');
  assert.deepEqual(afterB.modules, [], 'stale tab B\'s snapshot is not written over newer progress');
  assert.ok(runB.modules.has('ring'), 'tab B keeps playing in-memory (session-only progress)');
  // Closing the older tab last (pagehide) must not clobber either.
  works.persistWorks(a.world);
  const afterA = stored();
  assert.deepEqual(afterA.guns, ['pistol', 'sniper']);
  assert.deepEqual(afterA.modules, [], 'tab A\'s pagehide persist does not resurrect its own stale snapshot over... nor lose the sniper');
  works.leaveWorks(a.world);
  works.leaveWorks(b.world);
  reset();
});

test('S2-3: a staged write falls back to a direct main write when the stage copy cannot fit', () => {
  reset();
  assert.equal(ssetJson('wk.qa2', { a: 1 }), true);
  const set = LS.setItem.bind(LS);
  // The stage key is rejected (quota for a second copy); the main key still fits.
  LS.setItem = (k, v) => { if (k.endsWith('~stage')) throw new Error('quota'); set(k, v); };
  try {
    assert.equal(ssetJson('wk.qa2', { a: 2 }), true, 'direct write succeeds when only the stage copy fails');
  } finally { LS.setItem = set; }
  assert.deepEqual(sgetJson('wk.qa2'), { a: 2 });
  // Both copies failing still reports failure and keeps the old record.
  LS.setItem = () => { throw new Error('quota'); };
  try {
    assert.equal(ssetJson('wk.qa2', { a: 3 }), false);
  } finally { LS.setItem = set; }
  assert.deepEqual(sgetJson('wk.qa2'), { a: 2 });
  reset();
});

test('S2-4: a failed unsupported-save backup is retried, and New Game does not destroy the record without one', () => {
  reset();
  LS.setItem(KEY, JSON.stringify({ v: 2, guns: ['pistol'], time: 424242 }));
  const set = LS.setItem.bind(LS);
  let failBackup = true;
  LS.setItem = (k, v) => { if (failBackup && k.includes('~backup-')) throw new Error('quota'); set(k, v); };
  let first;
  try { first = saveMod.preserveUnsupportedSave('main'); } finally {}
  failBackup = false;
  let second;
  try { second = saveMod.preserveUnsupportedSave('main'); } finally { LS.setItem = set; }
  assert.equal(first, false, 'first backup fails under quota');
  assert.equal(second, true, 'the retry actually writes');
  assert.equal(JSON.parse(LS.getItem(`${KEY}~backup-v2`)).time, 424242, 'backup key holds the newer record after retry');

  // New Game over a newer record whose backup cannot be written: the original survives untouched.
  reset();
  LS.setItem(KEY, JSON.stringify({ v: 2, guns: ['pistol'], time: 313131 }));
  failBackup = true;
  LS.setItem = (k, v) => { if (failBackup && k.includes('~backup-')) throw new Error('quota'); set(k, v); };
  const t = makeSim('flat');
  let run;
  try { run = works.startWorks(t.world, 'new', { skipScene: true }); } finally { LS.setItem = set; failBackup = false; }
  assert.equal(JSON.parse(LS.getItem(KEY)).v, 2, 'the newer record is not cleared when its backup failed');
  assert.equal(run.dev, true, 'the run does not save over a record it could not preserve');
  works.leaveWorks(t.world);
  reset();
});

test('S2-6: a namespaced stage copy wins over the legacy bare main after upgrade', () => {
  reset();
  setStorageNs(DEFAULT_NS);
  try {
    LS.setItem(KEY, JSON.stringify({ v: 1, guns: ['pistol'] }));
    LS.setItem(`${DEFAULT_NS}${KEY}~stage`, JSON.stringify({ v: 1, guns: ['sniper'] }));
    assert.deepEqual(saveMod.loadSave(ids())?.guns, ['sniper'], 'the new build\'s staged write is newer than the legacy seed');
    // Control: the legacy seed still carries over when the new build has nothing.
    LS.clear();
    LS.setItem(KEY, JSON.stringify({ v: 1, guns: ['pistol'] }));
    assert.deepEqual(saveMod.loadSave(ids())?.guns, ['pistol'], 'legacy main still seeds a fresh upgrade');
    // Control: a legacy stage copy (old build interrupted) still recovers when nothing else exists.
    LS.clear();
    LS.setItem(`${KEY}~stage`, JSON.stringify({ v: 1, guns: ['rpg'] }));
    assert.deepEqual(saveMod.loadSave(ids())?.guns, ['rpg']);
  } finally { setStorageNs(''); LS.clear(); }
  reset();
});

test('S2-7: a failed tombstone write does not let the legacy value resurface', () => {
  reset();
  setStorageNs(DEFAULT_NS);
  try {
    LS.setItem('wk.qa2legacy', 'OLDLEGACY');
    const set = LS.setItem.bind(LS);
    LS.setItem = () => { throw new Error('quota'); };
    let removed;
    try { removed = sremove('wk.qa2legacy'); } finally { LS.setItem = set; }
    assert.equal(removed, false, 'sremove reports the failed tombstone write');
    assert.equal(sget('wk.qa2legacy'), null, 'the legacy value does not resurface this session');
    assert.equal(sgetState('wk.qa2legacy').status, 'tombstone');
    assert.equal(LS.getItem('wk.qa2legacy'), 'OLDLEGACY', 'the legacy record itself is untouched');

    // A transient failure: freeing the namespaced slot lets the tombstone land on retry inside sremove.
    LS.setItem('wk2.qa2legacy', 'OLD2');
    let calls = 0;
    LS.setItem = (k, v) => { if (++calls === 1) throw new Error('quota'); set(k, v); };
    let removed2;
    try { removed2 = sremove('wk2.qa2legacy'); } finally { LS.setItem = set; }
    assert.equal(removed2, true, 'the tombstone lands after a transient failure');
    assert.equal(sget('wk2.qa2legacy'), null);
    assert.ok(LS.getItem(`${DEFAULT_NS}wk2.qa2legacy`) !== null, 'the tombstone is stored under the namespace');
  } finally { setStorageNs(''); LS.clear(); }
  reset();
});

test('S2-8: Works audio settings fall back to the stage copy when main is parseable but wrong-shaped', () => {
  reset();
  LS.setItem(`${AUDIO_KEY}~stage`, JSON.stringify({ v: 1, levels: { master: 2, music: 3 }, mutes: { ui: true } }));
  LS.setItem(AUDIO_KEY, '42');
  const a = loadWorksAudio();
  assert.equal(a.levels.master, 2, 'staged master level wins over a wrong-shaped main');
  assert.equal(a.levels.music, 3);
  assert.equal(a.mutes.ui, true);
  // Control: torn main also recovers the stage.
  LS.setItem(AUDIO_KEY, '{"v":1,"lev');
  const a2 = loadWorksAudio();
  assert.equal(a2.levels.master, 2);
  reset();
  loadWorksAudio(); // back to defaults in memory
});

test('S2-2 siblings: settings and audio records refuse a stale tab\'s write', () => {
  reset();
  LS.setItem(SETTINGS_KEY, JSON.stringify({ v: 1, values: { master: 3 }, controls: {} }));
  loadSettings();
  // Another tab rewrites the record underneath this one.
  LS.setItem(SETTINGS_KEY, JSON.stringify({ v: 1, values: { master: 9, music: 7 }, controls: {} }));
  setSetting('music', 5);
  assert.equal(JSON.parse(LS.getItem(SETTINGS_KEY)).values.master, 9, 'stale settings write does not overwrite the newer record');
  loadSettings(); // reload picks up the newer record and re-arms the guard
  assert.equal(setSetting('music', 5), true);
  assert.equal(JSON.parse(LS.getItem(SETTINGS_KEY)).values.music, 5);
  assert.equal(JSON.parse(LS.getItem(SETTINGS_KEY)).values.master, 9);

  LS.setItem(AUDIO_KEY, JSON.stringify({ v: 1, levels: { master: 4 }, mutes: {} }));
  loadWorksAudio();
  LS.setItem(AUDIO_KEY, JSON.stringify({ v: 1, levels: { master: 8, music: 6 }, mutes: {} }));
  setAudioLevel('music', 1);
  assert.equal(JSON.parse(LS.getItem(AUDIO_KEY)).levels.master, 8, 'stale audio write does not overwrite the newer record');
  loadWorksAudio();
  setAudioLevel('music', 1);
  assert.equal(JSON.parse(LS.getItem(AUDIO_KEY)).levels.music, 1);
  reset();
  loadWorksAudio();
  loadSettings();
});

test('S2-10: complete / bestTime / shieldUsed must agree with the rest of the record', () => {
  const mainIds = { ...ids(), bossFlags: new Set(['boss:registrar', 'boss:counterweight']) };
  const forged = saveMod.validateSave({ v: 1, complete: true, bestTime: 0.001, shieldUsed: true, flags: [], modules: [], equipped: [] }, mainIds);
  assert.equal(forged.complete, false, 'main-map complete without the registrar flag is dropped');
  assert.equal(forged.bestTime, null, 'bestTime without a (valid) complete is dropped');
  assert.equal(forged.shieldUsed, false, 'shieldUsed without the plate equipped is dropped');

  const legitMain = saveMod.validateSave({ v: 1, complete: true, flags: ['boss:registrar'] }, mainIds);
  assert.equal(legitMain.complete, true, 'main complete with the registrar flag is kept');

  const mapIds = { ...ids(), bossFlags: new Set(['boss:clerk']) };
  const legitMap = saveMod.validateSave({ v: 1, complete: true, bestTime: 12.5 }, mapIds);
  assert.equal(legitMap.complete, true, 'a separate map mints complete at its Goal');
  assert.equal(legitMap.bestTime, 12.5, 'its best time is kept with complete');
  const forgedTime = saveMod.validateSave({ v: 1, complete: false, bestTime: 12.5 }, mapIds);
  assert.equal(forgedTime.bestTime, null, 'bestTime is only minted together with complete');

  const plated = saveMod.validateSave({ v: 1, shieldUsed: true, modules: ['plate'], equipped: ['plate'] }, mainIds);
  assert.equal(plated.shieldUsed, true, 'shieldUsed with the plate fitted is kept');

  // The title summary must not show a forged completion.
  reset();
  saveMod.writeSave({ ...base, complete: true, bestTime: 0.001, time: 12 });
  const summary = works.saveSummary();
  assert.equal(summary.complete, false);
  assert.equal(summary.bestTime, null);
  reset();
});
