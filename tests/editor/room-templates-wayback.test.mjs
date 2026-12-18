// No room the editor hands out may hold a spot you can reach and never leave: every template at
// every offered size, and every shipped room, through the real-physics check the "Make a level"
// checklist runs (editor/rooms/way-back.js over tools/works/reach.mjs leaveCheck).
import test from 'node:test';
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { TEMPLATES, buildTemplate } from '../../editor/rooms/room-templates.js';
import { levelChecklist } from '../../editor/rooms/level-checklist.js';
import { MAPS } from '../../js/works/room-maps.js';
import '../support/harness.mjs';
import { DOOR_TABLE, ROOMS } from '../../js/works/rooms.js';
import { customRoomIds } from '../../js/works/custom/custom.js';

const CW = 30, CH = 17, SIZES = [1, 2, 3, 4, 5, 6]; // New room offers 1 to 6 screens each way

// Judge the rooms a few threads at a time; results come back in the order asked. Each thread
// loads the game once and is kept for the whole file.
const workers = Array.from({ length: Math.min(4, availableParallelism()) }, () => new Worker(new URL('../support/wayback-worker.mjs', import.meta.url)));
test.after(() => Promise.all(workers.map(w => w.terminate())));
async function judge(rooms) {
  const results = [];
  let next = 0;
  await Promise.all(workers.map(async worker => {
    while (next < rooms.length) {
      const i = next++;
      results[i] = await new Promise((done, fail) => {
        worker.once('error', fail);
        worker.once('message', r => { worker.off('error', fail); done(r); });
        worker.postMessage(rooms[i]);
      });
    }
  }));
  return results;
}
const traps = (names, results) => results.flatMap((r, i) => (r.pockets.length ? [`${names[i]}: ${r.pockets.length} spots, e.g. ${r.pockets[0]}`] : []));

// Doors where the editor puts them: side doors near the floor of the bottom screen, or a top
// and a bottom door.
function doorsFor(w, h, kind) {
  const a = (h - 1) * CH + CH - 5;
  return (kind === 'LR'
    ? [{ side: 'L', wall: 0, a, b: a + 3 }, { side: 'R', wall: w * CW - 1, a, b: a + 3 }]
    : [{ side: 'T', wall: 0, a: 13, b: 16 }, { side: 'B', wall: h * CH - 1, a: 13, b: 16 }]
  ).map(d => ({ ...d, deep: true }));
}

// Floor doors at every size; a top and a bottom door at the small ones, to keep the run short.
for (const [kind, sizes] of [['LR', SIZES], ['TB', [1, 2]]]) {
  test(`way back: every template, doors ${kind} at ${sizes.length}x${sizes.length} sizes, has no spot you cannot leave`, async () => {
    const names = [], rooms = [];
    for (const t of TEMPLATES) for (const w of sizes) for (const h of sizes) {
      const doorways = doorsFor(w, h, kind);
      names.push(`${t.id} ${w}x${h}`);
      rooms.push({ map: buildTemplate(t.id, { w, h, doors: doorways }), doorways });
    }
    const results = await judge(rooms);
    assert.deepEqual(names.filter((_, i) => results[i].entrances < 2), [], 'every room was judged from both doors');
    assert.deepEqual(traps(names, results), []);
  });
}

test('way back: no shipped room is flagged', async () => {
  // Shipped rooms only, as the name says: a beginner's own new room (no doors yet, or a trap
  // of their own) is theirs to fix in the checklist — it must not red this shipped-room test
  // (V6-beginner-1 family; the templates above still pin every editor-made shape).
  const own = new Set(customRoomIds());
  const ids = Object.keys(MAPS).filter(id => !own.has(id));
  const results = await judge(ids.map(id => ({ map: MAPS[id], doorways: DOOR_TABLE[id], def: { boss: ROOMS[id].boss, cond: ROOMS[id].cond, params: ROOMS[id].params } })));
  assert.deepEqual(ids.filter((_, i) => !results[i].entrances), [], 'every room was judged');
  assert.deepEqual(traps(ids, results), []);
});

test('way back: a trap under a platform is found and the checklist warns (V5-RM-3, V5-RM-5)', async () => {
  const doorways = doorsFor(1, 1, 'LR');
  const open = buildTemplate('hub', { w: 1, h: 1, doors: doorways });
  // The hub as it was: two short legs under the middle platform, over the planks of the pit.
  const mid = Math.floor(CH / 2), m0 = open[mid].indexOf('#', 1), m1 = open[mid].lastIndexOf('#', CW - 2);
  const legs = open.map((line, r) => (r < mid + 2 || r > mid + 4 ? line : [...line].map((ch, c) => (c === m0 || c === m0 + 1 || c === m1 - 1 || c === m1 ? '#' : ch)).join('')));
  const [fixed, trapped] = await judge([open, legs].map(map => ({ map, doorways })));
  assert.equal(fixed.pockets.length, 0);
  assert.ok(trapped.pockets.length > 0, 'the legs close a box you can jump into and never leave');
  const step = wayBack => levelChecklist({ map: legs, doors: 2, doorways, wayBack }).find(s => s.id === 'way-back');
  assert.equal(step(trapped).warn, true);
  assert.equal(step(trapped).done, false);
  assert.equal(step('checking').done, false, 'not ticked while the check runs');
  assert.equal(step(null).done, false, 'not ticked when the check cannot run');
  assert.equal(step({ pockets: [], entrances: 0 }).done, false, 'not ticked for a room with no way in');
  assert.match(step({ pockets: [], entrances: 0 }).hint, /add a door first/);
});

test('way back: a map’s start room counts its Goal as a way out, and a walled-off Goal is a certain trap (V5-TST-2)', async () => {
  // One room, no door: P on the floor, the Goal across it, optionally behind a full-height wall.
  const level = wall => Array.from({ length: CH }, (_, r) => Array.from({ length: CW }, (_, c) =>
    (r === 0 || r >= CH - 2 || c === 0 || c === CW - 1 || (wall && c === 15) ? '#' : r === CH - 3 && c === 3 ? 'P' : r === CH - 3 && c === 24 ? 'F' : '.')).join(''));
  const [open, walled, idle] = await judge([{ map: level(false), wakes: true }, { map: level(true), wakes: true }, { map: level(true), wakes: false }]);
  assert.deepEqual([open.entrances, open.pockets.length, open.goal], [1, 0, true], 'walking to the Goal is a way out');
  assert.ok(walled.pockets.length > 0, 'the wall leaves no way out from P');
  assert.equal(idle.entrances, 0, 'where the game starts nobody at P, P is not judged');
  const step = (map, wayBack) => levelChecklist({ map, wayBack }).find(s => s.id === 'way-back');
  assert.equal(step(level(false), open).done, true);
  const trap = step(level(true), walled);
  assert.equal(trap.warn, true);
  assert.match(trap.hint, /do not get you back to a door or the Goal\./);
  assert.match(trap.hint, /refused by the game’s checks when the room is sent in/);
  assert.doesNotMatch(`${trap.label} ${trap.hint}`, /\bmay\b/);
  assert.match(step(level(true), { pockets: [[1, 14]], entrances: 1, goal: false }).hint, /back to a door\. Add steps/, 'no Goal is promised where it does not count');
});
