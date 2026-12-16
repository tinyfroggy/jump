// The Unending Works: saves QA campaign 7 regression tests (S7-1, S7-2, S7-3, B7-2).
// S7-1: only a rest this world can mint (a real rest entity, or the wake point) may spawn
// the player on Continue; a forged safe-floor rest heals to the wake point like other
// never-minted instances (fabricated vessels, unminted flags).
// S7-2: inherited-property map ids (__proto__ & co) fall back to the main world.
// S7-3: a complete newer staged record left by a faulted write is recovered, while a
// stale staged copy never beats a newer main record.
// B7-2: the pagehide persistence listener is registered on window (where pagehide fires).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { works, saveMod, modules } from '../../support/works-kit.mjs';
import { makeSim } from '../../support/harness.mjs';
import { worldIdOf } from '../../../js/works/rooms.js';
import { setStorageNs } from '../../../js/core/storage.js';
import { setDirection, direction } from '../../../js/env/direction.js';

const KEY = saveMod.SAVE_KEY, LS = globalThis.localStorage;
const base = { rest: null, guns: [], hook: false, modules: [], equipped: [], taken: [], flags: [], visited: [], rests: [], seenExits: [], time: 0, deaths: 0, hits: 0, shieldUsed: false, complete: false, bestTime: null };
const reset = () => { LS.clear(); saveMod.clearSave(); LS.clear(); setStorageNs(''); };
const seed = obj => saveMod.writeSave({ ...base, ...obj });
const record = () => JSON.parse(LS.getItem(KEY));
function continueRun() {
  const t = makeSim('flat');
  const run = works.startWorks(t.world, 'continue', { skipScene: true });
  return { t, run };
}
const restEntOf = room => works.parseRoom(room).ents.find(e => e.type === 'rest');

test('S7-1: a forged rest on a safe floor in a room with no rest entity heals to the wake point', () => {
  // Preconditions (QA campaign 7, forgery2 F1/F1b): C8 and A5 hold no rest entity, and the
  // forged spots stand on permanent floor (geometry alone accepts them today).
  assert.equal(restEntOf('C8'), undefined, 'C8 has no rest entity');
  assert.equal(restEntOf('A5'), undefined, 'A5 has no rest entity');
  for (const forged of [
    { room: 'C8', x: 72, bottom: 256, id: null },
    { room: 'A5', x: 72, bottom: 256, id: 'rest:A5' },
  ]) {
    reset();
    seed({ rest: forged, visited: [forged.room] });
    assert.equal(works.saveSummary().roomId, 'A1', `${forged.room}: the title summary must not adopt the forged rest`);
    const { t, run } = continueRun();
    assert.equal(run.roomId, 'A1', `${forged.room}: Continue wakes at the wake point, not the forged floor`);
    assert.ok(!run.rest || run.rest.room === 'A1', 'the forged rest is not kept as the respawn point');
    assert.notEqual(record().rest && record().rest.room, forged.room, 'the forged rest is not re-persisted');
    t.step(30);
    assert.equal(run.hp, run.maxHp, 'alive at the wake point');
    assert.ok(t.p.grounded, 'grounded at the wake point');
    works.leaveWorks(t.world);
  }
});

test('S7-1: a real rest position with a mismatched rest id is rejected; the exact minted rest is kept', () => {
  const ent = restEntOf('A4');
  assert.ok(ent, 'A4 has a real rest entity to forge against');
  // Right position, wrong room's id (forgery2 F4): never minted that way.
  reset();
  seed({ rest: { room: 'A4', x: ent.x, bottom: ent.bottom, id: 'rest:B4' } });
  let { t, run } = continueRun();
  assert.equal(run.roomId, 'A1', 'a mismatched rest id does not spawn at the rest');
  works.leaveWorks(t.world);
  // The exact minted rest (rest() writes exactly this tuple) is honoured, as is the
  // legacy shape with no id yet at the same real position.
  for (const id of [ent.id, null]) {
    reset();
    seed({ rest: { room: 'A4', x: ent.x, bottom: ent.bottom, id } });
    ({ t, run } = continueRun());
    assert.equal(run.roomId, 'A4', `rest id ${JSON.stringify(id)} at the real rest spawns there`);
    assert.ok(Math.abs(t.p.x + t.p.w / 2 - ent.x) < 1 && Math.abs(t.p.y + t.p.h - ent.bottom) < 1, 'at the real rest');
    works.leaveWorks(t.world);
  }
  // The wake point itself (minted by sanitize healing a rejected rest, id null) is kept.
  const spawn = works.parseRoom('A1').spawn;
  reset();
  seed({ rest: { room: 'A1', x: spawn.x, bottom: spawn.bottom, id: null } });
  ({ t, run } = continueRun());
  assert.equal(run.roomId, 'A1');
  assert.deepEqual(run.rest, { room: 'A1', x: spawn.x, bottom: spawn.bottom, id: null }, 'the wake-point rest round-trips');
  works.leaveWorks(t.world);
});

test('S7-2: inherited-property map ids fall back to the main world instead of crashing', () => {
  for (const m of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
    assert.equal(worldIdOf(m), 'main', `worldIdOf(${JSON.stringify(m)})`);
    reset();
    assert.doesNotThrow(() => works.hasSave(m), `hasSave(${m})`);
    const t = makeSim('flat');
    let run;
    assert.doesNotThrow(() => { run = works.startWorks(t.world, 'continue', { skipScene: true, map: m }); }, `startWorks map=${m}`);
    assert.equal(run.world, 'main', `map=${m} plays the main world`);
    assert.equal(run.roomId, 'A1', `map=${m} starts at the main wake point`);
    works.leaveWorks(t.world);
  }
  assert.equal(worldIdOf('main'), 'main');
  assert.equal(worldIdOf('nope'), 'main', 'plain unknown ids still fall back');
  assert.equal(worldIdOf(''), 'main');
  assert.equal(worldIdOf(undefined), 'main');
  // Same pattern, sibling site: ?artdir=__proto__ reached setDirection through a plain
  // object and would have made it the current art direction.
  const before = direction().id;
  try {
    setDirection('__proto__');
    assert.equal(direction().id, before, 'an inherited-property direction id is ignored');
  } finally { setDirection('A'); }
});

test('S7-3: a complete newer staged record from a faulted write is recovered, not rolled back', () => {
  const ids = { rooms: new Set(['A1', 'A2']), weapons: new Set(['pistol']), modules: new Set(['ring']), pickups: new Set(), bosses: new Set(['registrar']), bossFlags: new Set(['boss:registrar']), mintedFlags: new Set() };
  reset();
  assert.equal(saveMod.writeSave({ ...base, time: 100, visited: ['A1'] }), true);
  // The next write faults exactly where a quota refusal lands after the staged copy is
  // complete (storage.js restores the stage copy): main keeps the older valid record.
  const set = LS.setItem.bind(LS);
  LS.setItem = (k, v) => { if (k === KEY) throw new Error('QuotaExceeded'); return set(k, v); };
  let ok;
  try { ok = saveMod.writeSave({ ...base, time: 200, guns: ['pistol'], taken: ['gun:pistol'], visited: ['A1'] }); }
  finally { LS.setItem = set; }
  assert.equal(ok, false, 'the faulted write reports failure');
  assert.equal(JSON.parse(LS.getItem(KEY)).time, 100, 'main still holds the older record');
  assert.ok(LS.getItem(`${KEY}~stage`), 'the complete newer staged copy survived');
  const st = saveMod.loadSaveState(ids);
  assert.equal(st.status, 'ok');
  assert.equal(st.value.time, 200, 'the newer staged record is recovered');
  assert.deepEqual(st.value.guns, ['pistol']);
  // Persisting the recovered run (what startWorks does on Continue) keeps it.
  assert.equal(saveMod.writeSave(st.value), true);
  assert.equal(saveMod.loadSaveState(ids).value.time, 200);
});

test('S7-3: a stale staged copy never beats a newer main record', () => {
  const ids = { rooms: new Set(['A1']), weapons: new Set(['pistol']), modules: new Set(['ring']), pickups: new Set(), bosses: new Set(), bossFlags: new Set(), mintedFlags: new Set() };
  reset();
  assert.equal(saveMod.writeSave({ ...base, time: 1, visited: ['A1'] }), true);
  assert.equal(saveMod.writeSave({ ...base, time: 2, guns: ['pistol'], taken: ['gun:pistol'], visited: ['A1'] }), true);
  const mainSeq = Number(LS.getItem(`${KEY}~seq`));
  assert.ok(Number.isInteger(mainSeq) && mainSeq > 0, 'the completed main write carries a sequence');
  // A leftover staged copy of an older write, with its older sequence beside it.
  LS.setItem(`${KEY}~stage`, JSON.stringify({ v: 1, ...base, time: 1, visited: ['A1'] }));
  LS.setItem(`${KEY}~stage~seq`, String(mainSeq - 1));
  let st = saveMod.loadSaveState(ids);
  assert.equal(st.value.time, 2, 'the newer main record wins over the stale stage');
  assert.deepEqual(st.value.guns, ['pistol']);
  // With no sequence information at all (records seeded by hand), the long-standing
  // precedence is unchanged: a usable main record wins over the stage copy.
  LS.removeItem(`${KEY}~seq`); LS.removeItem(`${KEY}~stage~seq`);
  LS.setItem(`${KEY}~stage`, JSON.stringify({ v: 1, ...base, time: 999, visited: ['A1'] }));
  st = saveMod.loadSaveState(ids);
  assert.equal(st.value.time, 2, 'unsequenced records keep main-first precedence');
});

test('B7-2: js/main.js registers the pagehide persistence listener on window', () => {
  const main = readFileSync(fileURLToPath(new URL('../../../js/main.js', import.meta.url)), 'utf8');
  assert.ok(/window\.addEventListener\('pagehide'/.test(main), 'pagehide is delivered to the window; the listener must live there');
  assert.ok(!/document\.addEventListener\('pagehide'/.test(main), 'a document pagehide listener never fires in Chromium');
  assert.ok(/document\.addEventListener\('visibilitychange'/.test(main), 'visibilitychange correctly stays on document');
});

test('S7-1 follow-up: a real rest saved before its room moved the rest resumes at the rest, not the wake point', () => {
  // A room edit that moves a rest must not send every player who rested there back to the
  // start: the record still names this world's real rest (by id, or the legacy id-less shape
  // in a room that has one), so it is kept and moved to where that rest stands now. Forged
  // records (wrong id, a room with no rest) still heal to the wake point (tests above).
  const ent = restEntOf('A4');
  for (const id of [ent.id, null]) {
    reset();
    seed({ rest: { room: 'A4', x: ent.x + 37, bottom: ent.bottom - 16, id } });
    const { t, run } = continueRun();
    assert.equal(run.roomId, 'A4', `rest id ${JSON.stringify(id)} at an old position still resumes in A4`);
    assert.ok(Math.abs(t.p.x + t.p.w / 2 - ent.x) < 1 && Math.abs(t.p.y + t.p.h - ent.bottom) < 1, 'at the rest where it stands now');
    assert.deepEqual(run.rest, { room: 'A4', x: ent.x, bottom: ent.bottom, id: ent.id }, 'the record is healed to the real rest');
    works.leaveWorks(t.world);
  }
});
