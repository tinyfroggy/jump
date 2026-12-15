// The Unending Works: saves QA campaign 3 regression tests (S3-1 .. S3-10).
// Each test names the finding it pins. Plain node:test only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, saveMod } from '../../support/works-kit.mjs';
import { makeSim } from '../../support/harness.mjs';
import { ROOMS, ROOM_ORDER, WORLDS } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { setStorageNs, DEFAULT_NS, sget, ssetJson, sgetJson } from '../../../js/core/storage.js';
import { SETTINGS_KEY, loadSettings, setSetting, saveSettings, SETTINGS } from '../../../js/core/settings.js';
import { AUDIO_KEY, AUDIO, loadWorksAudio, setLevel as setAudioLevel, toggleMute as toggleAudioMute } from '../../../js/works/audio/settings.js';

const KEY = saveMod.SAVE_KEY, LS = globalThis.localStorage;
const base = { rest: null, guns: [], hook: false, modules: [], equipped: [], taken: [], flags: [], visited: [], rests: [], seenExits: [], time: 0, deaths: 0, hits: 0, shieldUsed: false, complete: false, bestTime: null };
const ids = () => ({ rooms: new Set(ROOM_ORDER), weapons: new Set(works.GUN_IDS), modules: new Set(['ring', 'sense', 'gunjam', 'edge', 'plate', 'haste']) });
const reset = () => { LS.clear(); saveMod.clearSave(); LS.clear(); setStorageNs(''); };

test('S3-1: a save that fits alone but not beside its stage copy still lands (direct-write fallback)', () => {
  reset();
  const rec1 = { v: 1, guns: ['pistol'], pad: 'x'.repeat(400) };
  const rec2 = { v: 1, guns: ['pistol', 'sniper'], pad: 'y'.repeat(400) };
  ssetJson('wk.q3', rec1);
  LS.setItem('filler', 'f'.repeat(200));
  const totalNow = () => [...LS.map.entries()].reduce((s, [k, v]) => s + k.length + v.length, 0);
  const used = totalNow();
  const stageSize = JSON.stringify(rec2).length + 'wk.q3~stage'.length;
  const CAP = used + stageSize + 2; // the stage write fits; stage + new main together do not; new main alone does
  const origSet = LS.setItem.bind(LS);
  LS.setItem = (k, v) => {
    const nv = String(v), old = LS.map.get(k);
    const newTotal = totalNow() - (old !== undefined ? k.length + old.length : 0) + k.length + nv.length;
    if (newTotal > CAP) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
    origSet(k, nv);
  };
  let ok;
  try { ok = ssetJson('wk.q3', rec2); } finally { LS.setItem = origSet; }
  assert.equal(ok, true, 'the write lands by dropping the stage copy and writing main directly');
  assert.deepEqual(sgetJson('wk.q3').guns, ['pistol', 'sniper'], 'the reload view sees the new record');
  reset();
});

test('S3-2: a corrupt or deleted namespaced save does not resurrect the legacy seed', () => {
  reset();
  setStorageNs(DEFAULT_NS);
  try {
    // Corrupt namespaced main, legacy seed present: no rollback.
    LS.setItem(KEY, JSON.stringify({ v: 1, guns: ['pistol'], time: 111 }));
    LS.setItem(DEFAULT_NS + KEY, '{"v":1,"guns":["sniper"],');
    LS.removeItem(`${DEFAULT_NS}${KEY}~stage`);
    assert.equal(saveMod.loadSave(ids()), null, 'corrupt namespaced main must not fall back to the legacy save');
    // Namespaced main deleted after a real namespaced write (the stage tombstone of
    // that write remains): the deleted save stays deleted.
    reset();
    setStorageNs(DEFAULT_NS);
    LS.setItem(KEY, JSON.stringify({ v: 1, guns: ['pistol'], time: 111 }));
    assert.equal(ssetJson(KEY, { v: 1, guns: ['sniper', 'rpg'] }), true);
    LS.removeItem(DEFAULT_NS + KEY);
    assert.equal(saveMod.loadSave(ids()), null, 'a deleted namespaced save must not resurrect the legacy seed');
    // Control: the legacy seed still carries over on a genuine first upgrade.
    LS.clear();
    LS.setItem(KEY, JSON.stringify({ v: 1, guns: ['pistol'], time: 111 }));
    assert.deepEqual(saveMod.loadSave(ids())?.guns, ['pistol'], 'the legacy seed still seeds a fresh upgrade');
  } finally { reset(); }
});

test('S3-3: a newer-version settings record is backed up and never overwritten', () => {
  reset();
  setStorageNs(DEFAULT_NS);
  try {
    LS.setItem(DEFAULT_NS + SETTINGS_KEY, JSON.stringify({ v: 99, values: { master: 2, music: 3 }, futureField: { important: 1 }, controls: {} }));
    loadSettings();
    assert.equal(SETTINGS.master, 2);
    assert.equal(setSetting('music', 5), false, 'an unsupported settings version refuses the save');
    const stored = JSON.parse(LS.getItem(DEFAULT_NS + SETTINGS_KEY));
    assert.equal(stored.v, 99, 'the newer settings record is still intact');
    assert.deepEqual(stored.futureField, { important: 1 }, 'unknown fields survive');
    const backup = JSON.parse(sget(`${SETTINGS_KEY}~backup-v99`) || 'null');
    assert.equal(backup && backup.v, 99, 'a backup copy of the newer record was made');
  } finally { reset(); loadSettings(); }
});

test('S3-3: a newer-version audio record is backed up and never overwritten', () => {
  reset();
  setStorageNs(DEFAULT_NS);
  try {
    LS.setItem(DEFAULT_NS + AUDIO_KEY, JSON.stringify({ v: 99, levels: { master: 1 }, mutes: { music: true }, future: 1 }));
    loadWorksAudio();
    assert.equal(AUDIO.levels.master, 1);
    assert.equal(setAudioLevel('master', 4), false, 'an unsupported audio version refuses the save');
    const stored = JSON.parse(LS.getItem(DEFAULT_NS + AUDIO_KEY));
    assert.equal(stored.v, 99, 'the newer audio record is still intact');
    assert.equal(stored.future, 1, 'unknown fields survive');
    const backup = JSON.parse(sget(`${AUDIO_KEY}~backup-v99`) || 'null');
    assert.equal(backup && backup.v, 99, 'a backup copy of the newer record was made');
  } finally { reset(); loadWorksAudio(); }
});

test('S3-4: a forged rest straddling spikes is rejected by the whole player box, not just its centre', () => {
  reset();
  saveMod.writeSave({ ...base, rest: { room: 'B2', x: 2223, bottom: 256, id: null }, visited: ['B2'] });
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  assert.equal(run.roomId, 'A1', 'the spike-straddling rest falls back to the wake point');
  t.step(300);
  assert.equal(run.hits, 0, 'no heart is lost on load');
  assert.equal(run.hp, run.maxHp);
  works.leaveWorks(t.world);
  // Control: a real shipped rest is still honoured exactly.
  reset();
  let real = null;
  for (const id of ROOM_ORDER) {
    const map = ROOMS[id].map;
    if (!map) continue;
    for (let r = 0; r < map.length && !real; r++) for (let c = 0; c < map[r].length; c++) {
      if (map[r][c] === 'r') real = { room: id, x: c * 16 + 8, bottom: (r + 1) * 16, id: `rest:${id}` };
    }
    if (real) break;
  }
  assert.ok(real, 'a shipped rest exists');
  saveMod.writeSave({ ...base, rest: real, visited: [real.room] });
  const t2 = makeSim('flat');
  const run2 = works.startWorks(t2.world, 'continue', { skipScene: true });
  assert.equal(run2.roomId, real.room, 'a real rest is kept');
  t2.step(120);
  assert.equal(run2.hits, 0);
  works.leaveWorks(t2.world);
  reset();
});

test('S3-5: settings and audio save failures are reported, not claimed as success', () => {
  reset();
  loadSettings();
  loadWorksAudio();
  const set = LS.setItem.bind(LS);
  LS.setItem = () => { throw new Error('quota'); };
  let r1, r2, r3, r4;
  try {
    r1 = setSetting('master', 3);
    r2 = saveSettings();
    r3 = setAudioLevel('master', 2);
    r4 = toggleAudioMute('music');
  } finally { LS.setItem = set; }
  assert.equal(r1, false, 'setSetting reports the failed write');
  assert.equal(r2, false, 'saveSettings reports the failed write');
  assert.equal(r3, false, 'setLevel reports the failed write');
  assert.equal(r4, false, 'toggleMute reports the failed write');
  assert.equal(SETTINGS.master, 3, 'the setting still applies for this session');
  // The next successful change persists everything held in memory.
  assert.equal(setSetting('music', 4), true);
  const stored = JSON.parse(LS.getItem(SETTINGS_KEY));
  assert.equal(stored.values.master, 3);
  assert.equal(stored.values.music, 4);
  reset();
  loadSettings();
  loadWorksAudio();
});

test('S3-6: clearSave reports failure when the tombstone cannot land, and New Game then runs no-save', () => {
  reset();
  setStorageNs(DEFAULT_NS);
  try {
    LS.setItem(KEY, JSON.stringify({ v: 1, guns: ['pistol'] }));
    const set = LS.setItem.bind(LS);
    LS.setItem = (k, v) => { if (String(k).startsWith(DEFAULT_NS)) throw new Error('quota'); set(k, v); };
    let clearedNew, run, t;
    try {
      assert.equal(saveMod.clearSave(), false, 'clearSave must not claim success when the removal does not hold');
      clearedNew = saveMod.clearSave();
      t = makeSim('flat');
      run = works.startWorks(t.world, 'new', { skipScene: true });
    } finally { LS.setItem = set; }
    assert.equal(clearedNew, false);
    assert.equal(run.dev, true, 'New Game runs without saving when the old save could not be cleared');
    works.leaveWorks(t.world);
  } finally { reset(); }
});

test('S3-7: an unsupported-save backup is re-verified, so a lost backup is rewritten before clearing', () => {
  reset();
  LS.setItem(KEY, JSON.stringify({ v: 2, guns: ['pistol'], time: 424242 }));
  assert.equal(saveMod.preserveUnsupportedSave('main'), true);
  assert.ok(LS.getItem(`${KEY}~backup-v2`), 'backup present after the first preserve');
  LS.removeItem(`${KEY}~backup-v2`);
  assert.equal(saveMod.preserveUnsupportedSave('main'), true);
  assert.ok(LS.getItem(`${KEY}~backup-v2`), 'the backup is rewritten, not merely remembered');
  assert.equal(saveMod.clearSave(), true);
  assert.ok(LS.getItem(`${KEY}~backup-v2`), 'the backup survives the clear');
  assert.equal(LS.getItem(KEY), null, 'the unsupported main record is cleared once backed up');
  reset();
});

test('S3-8: a newer-version staged record is backed up even while a valid main record loads', () => {
  reset();
  LS.setItem(KEY, JSON.stringify({ v: 1, guns: ['pistol'] }));
  LS.setItem(`${KEY}~stage`, JSON.stringify({ v: 2, guns: ['pistol', 'sniper'], time: 999 }));
  const st = saveMod.loadSaveState(ids());
  assert.equal(st.status, 'ok', 'the valid v1 main still loads');
  assert.deepEqual(st.value.guns, ['pistol']);
  // S4-4: stage records get their own backup slot, so a newer main record can never
  // overwrite this backup (the test's intent is unchanged; the key scheme moved).
  const backup = JSON.parse(LS.getItem(`${KEY}~backup-v2~stage`) || 'null');
  assert.equal(backup && backup.v, 2, 'the v2 stage record was backed up before it can be destroyed');
  assert.equal(backup && backup.time, 999);
  assert.equal(saveMod.clearSave(), true);
  assert.ok(LS.getItem(`${KEY}~backup-v2~stage`), 'the v2 backup survives New Game clearing');
  reset();
});

test('S3-9: a custom map whose start room has no spawn starts at a fallback instead of crashing', () => {
  reset();
  const W = 60, H = 17, rows = [];
  for (let r = 0; r < H; r++) rows.push(r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`);
  ROOMS.ZS3 = { name: 'No Spawn Test', district: 'A', zone: 'Test', zoneId: 'wk_intake', map: rows };
  RECTS.ZS3 = [[200, 40, 2, 1]];
  WORLDS.zq3map = { id: 'zq3map', name: 'No Spawn Map', start: 'ZS3', rooms: ['ZS3'] };
  try {
    const t = makeSim('flat');
    let run;
    assert.doesNotThrow(() => { run = works.startWorks(t.world, 'new', { skipScene: true, map: 'zq3map' }); }, 'startWorks must not throw on a spawnless start room');
    assert.equal(run.roomId, 'ZS3');
    t.step(60);
    assert.equal(run.hp, run.maxHp, 'the player stands somewhere safe');
    assert.equal(run.deaths, 0);
    assert.doesNotThrow(() => works.saveSummary('zq3map'));
    works.leaveWorks(t.world);
  } finally {
    delete ROOMS.ZS3;
    delete RECTS.ZS3;
    delete WORLDS.zq3map;
    reset();
  }
});

test('S3-10: a gun/module glyph with no matching params entry is dropped at parse, not collected as a dud', () => {
  reset();
  const W = 60, H = 17, g = [];
  for (let r = 0; r < H; r++) g.push((r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`).split(''));
  const put = (c, r, ch) => { g[r][c] = ch; };
  put(4, 15, 'P'); put(6, 15, 'r');
  put(20, 15, 'g'); put(26, 15, 'g'); // the second gun glyph has no params.g entry
  put(32, 15, 'm'); put(38, 15, 'm'); // the second module glyph has no params.m entry
  // Sibling glyphs with no params entry at all (npc, lever, lift, hatch, lore, sign).
  put(44, 15, 'n'); put(46, 15, 'l'); put(48, 15, 'j'); put(50, 15, 'u'); put(52, 15, 'i'); put(54, 15, 'S');
  ROOMS.ZQ3 = { name: 'Dud Pickup Test', district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(l => l.join('')), params: { g: ['pistol'], m: ['ring'] } };
  RECTS.ZQ3 = [[210, 40, 2, 1]];
  try {
    const info = works.parseRoom('ZQ3');
    const pickupIds = info.ents.filter(e => e.type === 'pickup').map(e => e.id);
    assert.deepEqual(pickupIds, ['gun:pistol', 'module:ring'], 'param-less gun/module glyphs produce no pickup');
    const paramLess = info.ents.filter(e => ['npc', 'lever', 'lift', 'hatch', 'lore', 'sign'].includes(e.type));
    assert.deepEqual(paramLess, [], 'param-less npc/lever/lift/hatch/lore/sign glyphs produce no entity (siblings of S3-10)');
    const s = worksSim('ZQ3');
    s.place(26 * 16 + 8, 256); s.p.grounded = false; s.step(30);
    assert.equal(s.run.taken.has('gun:undefined'), false, 'no dud pickup is recorded as taken');
    assert.equal(s.run.guns.has('pistol'), false, 'standing where the dud glyph was grants nothing');
    works.leaveWorks(s.world);
  } finally {
    delete ROOMS.ZQ3;
    delete RECTS.ZQ3;
    reset();
  }
});
