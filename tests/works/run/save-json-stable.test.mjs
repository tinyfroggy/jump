// GAMEPLAY-2: every value validateSave keeps must survive a JSON round-trip unchanged.
// -0 (JSON writes it as 0), NaN, ±Infinity, sparse arrays and non-string list entries must
// come out of validateSave already in the form JSON would give back, so a save read from
// storage is deep-equal (Object.is on every number) to the one validated in memory.
import test from 'node:test';
import assert from 'node:assert/strict';
import { works, saveMod, modules } from '../../support/works-kit.mjs';
import { ROOM_ORDER } from '../../../js/works/rooms.js';

const ids = { rooms: new Set(ROOM_ORDER), weapons: new Set(works.GUN_IDS), modules: new Set(modules.MODULE_IDS) };
const jsonStable = (v, path = 'save') => {
  if (typeof v === 'number') {
    assert.ok(Number.isFinite(v), `${path} is finite (${v})`);
    assert.ok(!Object.is(v, -0), `${path} is not -0`);
  } else if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      assert.ok(i in v, `${path}[${i}] is not a hole`);
      jsonStable(v[i], `${path}[${i}]`);
    }
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      assert.notEqual(x, undefined, `${path}.${k} is not undefined (JSON drops it)`);
      jsonStable(x, `${path}.${k}`);
    }
  }
};

test('GAMEPLAY-2: -0 counters, time and rest position are normalised to 0', () => {
  const room = ROOM_ORDER[0];
  const v = saveMod.validateSave({ v: 1, deaths: -0, hits: -0, time: -0, bestTime: -0, rest: { room, x: -0, bottom: -0 } }, ids);
  jsonStable(v);
  assert.ok(Object.is(v.deaths, 0) && Object.is(v.hits, 0) && Object.is(v.time, 0));
  assert.ok(Object.is(v.rest.x, 0) && Object.is(v.rest.bottom, 0));
});

test('GAMEPLAY-2: NaN, Infinity, sparse and mixed arrays never reach the validated save', () => {
  const sparse = ['pistol'];
  sparse[3] = 'sniper';
  const odd = {
    v: 1, deaths: NaN, hits: Infinity, time: -Infinity, bestTime: NaN, complete: true,
    guns: sparse, flags: [1, null, undefined, 'x', NaN], taken: [, 'hook'], visited: [ROOM_ORDER[0], , -0],
    rest: { room: ROOM_ORDER[0], x: NaN, bottom: 5 }, modules: [Infinity], equipped: [{}],
  };
  const v = saveMod.validateSave(odd, ids);
  jsonStable(v);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(v)), v, 'JSON round-trip is exact');
});

test('GAMEPLAY-2: writeSave/loadSave returns exactly the validated save', () => {
  globalThis.localStorage.clear();
  const room = ROOM_ORDER[0];
  const rec = { v: 1, deaths: -0, hits: 3, time: -0, rest: { room, x: -0, bottom: 64 }, guns: ['pistol'] };
  const v = saveMod.validateSave(rec, ids);
  saveMod.writeSave(v);
  const back = saveMod.loadSave(ids);
  assert.deepStrictEqual(back, v);
  for (const k of ['deaths', 'hits', 'time']) assert.ok(Object.is(back[k], v[k]), `${k} identical`);
  saveMod.clearSave();
  globalThis.localStorage.clear();
});
