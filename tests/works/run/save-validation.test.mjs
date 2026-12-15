// The Unending Works: save-record validation hardening (js/works/save.js).
// Reconciling taken[] with ownership, real vessel ids only, room/boss-named flags checked
// against the world, memo keyed on the id sets, stage fallback, unsupported-version backup,
// integer counters. Regression tests for the 2026-12-15 saves QA findings S2/S3/S4/S5/S6/S8/S10/S11.
import test from 'node:test';
import assert from 'node:assert/strict';
import { works, saveMod, modules } from '../../support/works-kit.mjs';
import { ROOM_ORDER } from '../../../js/works/rooms.js';

const KEY = saveMod.SAVE_KEY;
const reset = () => { globalThis.localStorage.clear(); saveMod.clearSave(); globalThis.localStorage.clear(); };
const fullIds = (extra = {}) => ({
  rooms: new Set(ROOM_ORDER), weapons: new Set(works.GUN_IDS), modules: new Set(modules.MODULE_IDS), ...extra,
});

test('S2: taken[] is reconciled with ownership in both directions', () => {
  const ids = fullIds();
  // Taken but not owned: the entries go, so the pickups can be collected again.
  const dropped = saveMod.validateSave({ v: 1, guns: [], modules: [], hook: false, taken: ['gun:pistol', 'module:ring', 'hook'] }, ids);
  assert.deepEqual(dropped.taken, [], 'taken entries without ownership are dropped');
  // Owned but not taken: the entries are added, so nothing can be collected twice.
  const added = saveMod.validateSave({ v: 1, guns: ['pistol'], modules: ['ring'], hook: true, taken: [] }, ids);
  assert.deepEqual(added.taken, ['gun:pistol', 'module:ring', 'hook']);
  // Idempotent: validating the result again changes nothing.
  assert.deepEqual(saveMod.validateSave(added, ids), added);
  // Consistent records pass through untouched.
  const ok = saveMod.validateSave({ v: 1, guns: ['pistol'], modules: ['ring'], hook: true, taken: ['hook', 'gun:pistol', 'module:ring', 'vessel:A1:1,2'] }, ids);
  assert.deepEqual(ok.taken, ['hook', 'gun:pistol', 'module:ring', 'vessel:A1:1,2']);
});

test('S3: only real vessel pickup ids count as heart pieces', () => {
  const ids = fullIds({ pickups: new Set(['vessel:A1:1,2', 'vessel:B2:3,4', 'gun:pistol']) });
  const v = saveMod.validateSave({ v: 1, taken: ['vessel:fake:0,0', 'vessel:', 'vessel:A1:999,999', 'vessel:A1:1,2'] }, ids);
  assert.deepEqual(v.taken, ['vessel:A1:1,2'], 'fabricated vessel ids are dropped');
  assert.equal(works.heartPieces(new Set(v.taken)), 1);
  // Old callers that pass no pickup set keep working (no vessel filtering).
  const legacy = saveMod.validateSave({ v: 1, taken: ['vessel:whatever:1,2'] }, fullIds());
  assert.deepEqual(legacy.taken, ['vessel:whatever:1,2'], 'no pickup set: vessel ids are kept');
});

test('S5: flags naming rooms or bosses are checked against the world; other flags are kept', () => {
  const bossFlags = new Set(['boss:counterweight', 'boss:registrar', 'boss:clerk', 'boss:weighmaster', 'boss:matron', 'boss:abbess', 'boss:scrivener']);
  const ids = fullIds({ bossFlags });
  const legit = ['shutter:B1', 'ladder:A2', 'lift:C7', 'trial:A8', 'wall:B6:10,5', 'kill:A1:2,3',
    'boss:counterweight', 'boss:registrar', 'gun:pistol', 'module:ring', 'hook', 'ending:1',
    'scene:registrar', 'met:keeper', 'react:keeper:boss:counterweight', 'dev', 'some-custom-flag'];
  const fake = ['boss:fakeboss', 'boss:registrar@ZZ', 'boss:counterweight@B6', 'shutter:ZZ', 'ladder:NOWHERE',
    'lift:XX', 'trial:ZZ', 'wall:ZZ:1,2', 'kill:NOROOM:1,1', 'shutter:'];
  const v = saveMod.validateSave({ v: 1, flags: [...legit, ...fake] }, ids);
  assert.deepEqual(v.flags, legit, 'every legitimately minted flag survives, every fake room/boss flag goes');
  // With only boss names (no exact bossFlags set): name and @room are checked.
  const byName = saveMod.validateSave({ v: 1, flags: ['boss:registrar', 'boss:nope', 'boss:registrar@C8', 'boss:registrar@ZZ'] },
    fullIds({ bosses: new Set(['registrar', 'counterweight']) }));
  assert.deepEqual(byName.flags, ['boss:registrar', 'boss:registrar@C8']);
  // Old callers passing neither set: boss flags are kept (progress is never dropped on missing info).
  const blind = saveMod.validateSave({ v: 1, flags: ['boss:whatever'] }, fullIds());
  assert.deepEqual(blind.flags, ['boss:whatever']);
});

test('S11: deaths/hits must be integers and bestTime must be positive', () => {
  const ids = fullIds();
  const v = saveMod.validateSave({ v: 1, deaths: 2.5, hits: 0.5, bestTime: 0, time: 1.25 }, ids);
  assert.equal(v.deaths, 0);
  assert.equal(v.hits, 0);
  assert.equal(v.bestTime, null, 'bestTime 0 means no finished time');
  assert.equal(v.time, 1.25, 'elapsed time may be fractional');
  const ok = saveMod.validateSave({ v: 1, deaths: 3, hits: 2, complete: true, bestTime: 12.5 }, ids); // bestTime only with complete (S2-10)
  assert.equal(ok.deaths, 3);
  assert.equal(ok.hits, 2);
  assert.equal(ok.bestTime, 12.5);
});

test('S6: loadSave revalidates when the id sets change and never aliases its memo', () => {
  reset();
  globalThis.localStorage.setItem(KEY, JSON.stringify({
    v: 1, guns: ['pistol'], modules: ['ring'], equipped: ['ring'], visited: ['A1'],
    rest: { room: 'A1', x: 16, bottom: 16, id: null },
  }));
  const idsA = { rooms: new Set(['A1']), weapons: new Set(['pistol']), modules: new Set(['ring']) };
  const idsB = { rooms: new Set(['B1']), weapons: new Set(['sniper']), modules: new Set(['sense']) };
  const a = saveMod.loadSave(idsA);
  assert.deepEqual(a.guns, ['pistol']);
  assert.deepEqual(a.visited, ['A1']);
  const b = saveMod.loadSave(idsB);
  assert.deepEqual(b.guns, [], 'second load must not reuse the first caller validation');
  assert.deepEqual(b.modules, []);
  assert.deepEqual(b.visited, []);
  assert.equal(b.rest, null);
  // Mutating a returned record cannot poison the memo for the next caller.
  a.guns.push('sniper');
  a.visited.push('B1');
  const a2 = saveMod.loadSave({ rooms: new Set(['A1']), weapons: new Set(['pistol']), modules: new Set(['ring']) });
  assert.deepEqual(a2.guns, ['pistol']);
  assert.deepEqual(a2.visited, ['A1']);
});

test('S8: a parseable-but-unusable main record falls back to the stage copy', () => {
  reset();
  globalThis.localStorage.setItem(`${KEY}~stage`, JSON.stringify({ v: 1, guns: ['pistol'] }));
  for (const main of ['42', '"x"', '[]', '{}', 'true', 'null', '{torn']) {
    globalThis.localStorage.setItem(KEY, main);
    saveMod.clearSave(); // clears the memo (and both keys) - reseed below via raw writes
    globalThis.localStorage.setItem(`${KEY}~stage`, JSON.stringify({ v: 1, guns: ['pistol'] }));
    globalThis.localStorage.setItem(KEY, main);
    const v = saveMod.loadSave(fullIds());
    assert.deepEqual(v && v.guns, ['pistol'], `main ${main} recovers the stage save`);
  }
  // A usable main record wins over stage.
  globalThis.localStorage.setItem(KEY, JSON.stringify({ v: 1, guns: ['sniper'] }));
  assert.deepEqual(saveMod.loadSave(fullIds()).guns, ['sniper']);
});

test('S4: clearSave removes the stage copy too, so a deleted save cannot resurrect', () => {
  reset();
  globalThis.localStorage.setItem(`${KEY}~stage`, JSON.stringify({ v: 1, guns: ['pistol'] }));
  globalThis.localStorage.setItem(KEY, '{"v":1,"guns":["pis');
  assert.deepEqual(saveMod.loadSave(fullIds()).guns, ['pistol'], 'stage recovery before clear');
  saveMod.clearSave();
  assert.equal(globalThis.localStorage.getItem(`${KEY}~stage`), null, 'stage copy removed');
  assert.equal(saveMod.loadSave(fullIds()), null, 'nothing left to load');
  // Stage-only leftover (crash after staging the first ever write).
  globalThis.localStorage.setItem(`${KEY}~stage`, JSON.stringify({ v: 1, guns: ['sniper'] }));
  saveMod.clearSave();
  assert.equal(saveMod.loadSave(fullIds()), null);
});

test('S10: an unsupported save version is backed up, not silently overwritten', () => {
  reset();
  globalThis.localStorage.setItem(KEY, JSON.stringify({ v: 2, guns: ['pistol'], time: 42 }));
  const st = saveMod.loadSaveState(fullIds());
  assert.equal(st.status, 'unsupported');
  assert.equal(st.value, null);
  assert.equal(saveMod.loadSave(fullIds()), null);
  const backup = JSON.parse(globalThis.localStorage.getItem(`${KEY}~backup-v2`) || 'null');
  assert.equal(backup && backup.v, 2);
  assert.deepEqual(backup && backup.guns, ['pistol']);
  assert.equal(backup && backup.time, 42);
  // The unsupported record itself is still there, untouched.
  assert.equal(JSON.parse(globalThis.localStorage.getItem(KEY)).v, 2);
});

test('S10: an unsupported version in the stage copy is backed up too', () => {
  reset();
  globalThis.localStorage.setItem(KEY, '{torn');
  globalThis.localStorage.setItem(`${KEY}~stage`, JSON.stringify({ v: 3, guns: ['rpg'] }));
  const st = saveMod.loadSaveState(fullIds());
  assert.equal(st.status, 'unsupported');
  const backup = JSON.parse(globalThis.localStorage.getItem(`${KEY}~backup-v3`) || 'null');
  assert.deepEqual(backup && backup.guns, ['rpg']);
});
