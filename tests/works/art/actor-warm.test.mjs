// Cast frame warming (SPRITE-1): every registered sheet bakes in warmSheet()/idle slices, every
// room's own foes/boss are warm before the first draw after entry, and the idle neighbour warm
// bakes a neighbour's plates and cast under the exact grid signature entry looks up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, REAL_ROOMS } from '../../support/works-kit.mjs';
import * as actors from '../../../js/works/art/actors.js';
const { FOES, BOSSES, SHEETS, initActors, actorsReady, sheetWarmed, warmSheet } = actors;
import { parseRoom } from '../../../js/works/run.js';
import { ROOMS } from '../../../js/works/rooms.js';
import { SCENES, sceneTerrain, drawSceneBack } from '../../../js/works/view/look.js';

const noop = () => {};
const fakeG = () => new Proxy({}, {
  get: (t, k) => (k in t ? t[k] : noop),
  set: (t, k, v) => { t[k] = v; return true; },
});

function countCanvases(fn) {
  const real = globalThis.document.createElement;
  let n = 0;
  globalThis.document.createElement = function (tag, ...rest) {
    if (String(tag).toLowerCase() === 'canvas') n++;
    return real.call(this, tag, ...rest);
  };
  try { fn(); } finally { globalThis.document.createElement = real; }
  return n;
}
const roomCast = id => {
  const info = parseRoom(id), ids = new Set();
  for (const e of info.ents) if (e.type === 'enemy' && SHEETS[e.spawn.kind]) ids.add(e.spawn.kind);
  if (info.def.boss) for (const k of [info.def.boss, 'wk_' + info.def.boss]) if (SHEETS[k]) ids.add(k);
  return [...ids];
};
const warmSheetFrames = id => {
  const sh = SHEETS[id];
  for (const [state, count] of Object.entries(sh.states)) {
    for (let i = 0; i < count; i++) {
      sh.frame(state, i);
      if (typeof sh.warmExtra === 'function') sh.warmExtra(state, i);
    }
  }
};

initActors();

test('SPRITE-1: warming a sheet bakes every state × frame (+ extra variants); no frame bakes afterwards', () => {
  assert.equal(typeof warmSheet, 'function', 'actors.js exports warmSheet');
  assert.equal(typeof sheetWarmed, 'function', 'actors.js exports sheetWarmed');
  assert.equal(typeof actorsReady, 'function', 'actors.js exports actorsReady');
  assert.equal(actorsReady(), true, 'initActors ran');
  for (const id of Object.keys(SHEETS)) {
    assert.equal(warmSheet(id), true, `${id} warms`);
    assert.equal(sheetWarmed(id), true, `${id} marked warm`);
  }
  const n = countCanvases(() => { for (const id of Object.keys(SHEETS)) warmSheetFrames(id); });
  assert.equal(n, 0, `no sheet frame or flash/hot variant bakes on read after warming (${n} canvases created)`);
});

test('SPRITE-1: entering a room bakes its own foes and boss before the first draw', () => {
  const g = fakeG();
  for (const id of REAL_ROOMS) {
    const s = worksSim(id);
    try {
      const sheets = roomCast(id);
      const foes = s.world.enemies.filter(e => FOES[e.kind]);
      const bossHook = ROOMS[id].boss && BOSSES[ROOMS[id].boss];
      const created = countCanvases(() => {
        // Every frame of every sheet the room's cast can draw (a real draw picks one of these).
        for (const sid of sheets) warmSheetFrames(sid);
        // The actual foe draw hooks for the foes standing in the room at entry.
        for (const e of foes) FOES[e.kind](g, e, s.world, 0.5, { deadT: Infinity, bornT: Infinity });
        if (bossHook && s.run.boss && s.run.boss.st) bossHook(g, s.world, s.run.boss.st, 0.5);
      });
      assert.equal(created, 0, `${id}: foe/boss draw after entry bakes no canvas (${created} created)`);
    } finally { works.leaveWorks(s.world); }
  }
});

test('NEW-perf-1/SPRITE-1: idle neighbour warm pre-bakes the next room plates and cast under the entry key', () => {
  const captured = [];
  const prevRic = globalThis.requestIdleCallback;
  globalThis.requestIdleCallback = (cb, opts) => { captured.push({ cb, opts }); return captured.length; };
  let s = null;
  try {
    s = worksSim('B1');
    assert.ok(captured.length >= 1, 'entering B1 scheduled an idle neighbour warm');
    // Run idle slices freely (ample idle time) until the queue drains (the warm reschedules itself).
    for (let guard = 0; captured.length && guard < 200; guard++) {
      const batch = captured.splice(0);
      for (const { cb } of batch) cb({ timeRemaining: () => 1000, didTimeout: false });
    }
    // Enter B2 for the first time: its warm must have used the same signature entry uses
    // (gatesOpen etc.) and its cast must already be warm, so neither its plates nor its cast bake.
    works.devEnterRoom(s.world, 'B2');
    const g = fakeG();
    const created = countCanvases(() => {
      sceneTerrain(s.world.level, s.world, { x: 0, y: 0 }, SCENES.B2);
      drawSceneBack(g, s.world, { x: 0, y: 0 }, SCENES.B2);
      for (const sid of roomCast('B2')) warmSheetFrames(sid);
      for (const e of s.world.enemies) if (FOES[e.kind]) FOES[e.kind](g, e, s.world, 0.5, { deadT: Infinity, bornT: Infinity });
    });
    assert.equal(created, 0, `first entry into warmed B2 bakes nothing (${created} canvases created)`);
  } finally {
    if (prevRic === undefined) delete globalThis.requestIdleCallback; else globalThis.requestIdleCallback = prevRic;
    if (s) works.leaveWorks(s.world);
  }
});
