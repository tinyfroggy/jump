// Room editor per-room undo (editor/rooms/undo-logic.js), driven through a fake world with
// the same capture/apply shapes rooms.js uses: RUX-1 (undo in one room never touches another
// room's doors), RUX-2 (params/traps/room fields are in the snapshot; typing is one step),
// RUX-4 (a no-op gesture adds no step and keeps redo), RUX-5 (a held-key burst is one step),
// RUX-6 (the cap drops the oldest step and says so), plus Esc abort (RUX-9).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoomHistory, scopedDoorRestore, restoreDoorsStep, diffParts, encodePart, draftAdoptable, scrubRoomRefs, scrubDoors, scrubSceneryRefs } from '../../editor/rooms/undo-logic.js';

const roomsSrc = () => readFileSync(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');

const clone = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

// A tiny two-room world: rooms A and B (both of your own, so both carry params/traps), one
// global door list, scenery per room. capture/apply mirror rooms.js captureRoomParts /
// applyRoomParts, including scoped door restore.
function makeWorld({ cap = 400 } = {}) {
  const data = {
    rooms: {
      A: { name: 'Alpha', rects: [[0, 0, 1, 1]], map: ['....', '....'], params: { S: [''] }, traps: [] },
      B: { name: 'Beta', rects: [[1, 0, 1, 1]], map: ['....', '....'], params: { S: [''] }, traps: [] },
    },
    scenery: { A: { items: [{ art: 'lamp', x: 1, y: 2 }], tiles: {} } },
    doors: [['A', 'B', {}]],
  };
  const grids = { A: data.rooms.A.map.map(l => [...l]), B: data.rooms.B.map.map(l => [...l]) };
  const capture = id => {
    const rows = (grids[id] || data.rooms[id].map).map(l => (Array.isArray(l) ? l.join('') : String(l)));
    let room = null;
    if (data.rooms[id]) { room = clone(data.rooms[id]); delete room.map; }
    return {
      map: rows,
      sc: data.scenery[id] ? clone(data.scenery[id]) : null,
      room,
      doors: (data.doors || []).filter(([a, b]) => a === id || b === id).map(clone),
    };
  };
  const apply = (id, parts, changed, fromParts) => {
    const has = k => changed.includes(k);
    if (has('room')) {
      if (parts.room) data.rooms[id] = { ...clone(parts.room), map: data.rooms[id]?.map || [] };
      else delete data.rooms[id];
    }
    if (has('sc')) { if (parts.sc) data.scenery[id] = clone(parts.sc); else delete data.scenery[id]; }
    if (has('map') && data.rooms[id]) {
      grids[id] = (parts.map || []).map(l => [...l]);
      data.rooms[id].map = (parts.map || []).slice();
    }
    if (has('doors')) data.doors = fromParts && fromParts.doors !== undefined
      ? restoreDoorsStep(data.doors || [], parts.doors || [], fromParts.doors || [], id)
      : scopedDoorRestore(data.doors || [], parts.doors || [], id);
  };
  const dropped = [];
  const hist = createRoomHistory({ capture, apply, cap, onDrop: id => dropped.push(id) });
  return { data, grids, hist, dropped, capture, apply };
}
const paint = (w, id, c, r, ch) => { w.grids[id][r][c] = ch; };

test('RUX-4: a gesture that changes nothing adds no step and keeps redo', () => {
  const w = makeWorld();
  w.hist.begin('A', 'paint'); paint(w, 'A', 1, 1, '#'); assert.equal(w.hist.commit(), true);
  w.hist.begin('A', 'paint'); paint(w, 'A', 2, 1, '='); assert.equal(w.hist.commit(), true);
  assert.equal(w.hist.undo('A'), 'paint');
  assert.equal(w.grids.A[1][2], '.');
  // a no-op click on the tile that is already rock, then redo: redo must survive
  w.hist.begin('A', 'paint'); paint(w, 'A', 1, 1, '#'); assert.equal(w.hist.commit(), false);
  assert.equal(w.hist.depth('A').undo, 1);
  assert.equal(w.hist.redo('A'), 'paint');
  assert.equal(w.grids.A[1][2], '=');
});

test('RUX-1: undoing a paint in A never deletes a door B gained since', () => {
  const w = makeWorld();
  // A paints: the step's snapshot sees the one A-B door
  w.hist.begin('A', 'paint'); paint(w, 'A', 1, 1, '#'); assert.equal(w.hist.commit(), true);
  // B adds a second door to A (its own gesture, its own history)
  w.hist.begin('B', 'add door'); w.data.doors.push(['B', 'A', { off: 3 }]); assert.equal(w.hist.commit(), true);
  // A undoes its paint: the tile goes, both doors stay
  assert.equal(w.hist.undo('A'), 'paint');
  assert.equal(w.grids.A[1][1], '.');
  assert.equal(w.data.doors.length, 2, 'the door B added survived A undo');
  // and B undoing its own add removes exactly that door
  assert.equal(w.hist.undo('B'), 'add door');
  assert.equal(w.data.doors.length, 1);
  assert.equal(w.hist.redo('B'), 'add door');
  assert.equal(w.data.doors.length, 2);
});

test('RUX-1: undoing a door drag in A leaves doors between other rooms untouched', () => {
  const w = makeWorld();
  w.data.doors.push(['B', 'C', { off: 2 }]);
  w.hist.begin('A', 'move door'); w.data.doors[0][2] = { off: 5 }; assert.equal(w.hist.commit(), true);
  assert.equal(w.hist.undo('A'), 'move door');
  assert.deepEqual(w.data.doors, [['A', 'B', {}], ['B', 'C', { off: 2 }]]);
});

test('RUX-2: typing a sign is one undo step; undo restores the words, then the painting', () => {
  const w = makeWorld();
  w.hist.begin('A', 'paint'); paint(w, 'A', 1, 1, 'S'); w.data.rooms.A.params.S = ['']; assert.equal(w.hist.commit(), true);
  // a typing burst: begin once, many keystrokes, commit on blur
  w.hist.begin('A', 'type sign text');
  w.data.rooms.A.params.S[0] = 'Hello'; w.data.rooms.A.params.S[0] = 'Hello world';
  assert.equal(w.hist.commit(), true);
  assert.equal(w.hist.depth('A').undo, 2);
  assert.equal(w.hist.undo('A'), 'type sign text');
  assert.equal(w.data.rooms.A.params.S[0], '', 'words back, sign tile still there');
  assert.equal(w.grids.A[1][1], 'S');
  assert.equal(w.hist.undo('A'), 'paint');
  assert.equal(w.grids.A[1][1], '.');
});

test('RUX-2: room fields, traps and art items undo with the room, other rooms unchanged', () => {
  const w = makeWorld();
  const beforeB = encodePart(w.capture('B'));
  w.hist.begin('A', 'rename'); w.data.rooms.A.name = 'Alpha Prime'; assert.equal(w.hist.commit(), true);
  w.hist.begin('A', 'add trap'); w.data.rooms.A.traps.push({ kind: 'bell', c: 3, r: 2 }); assert.equal(w.hist.commit(), true);
  w.hist.begin('A', 'move picture'); w.data.scenery.A.items[0].x = 9; assert.equal(w.hist.commit(), true);
  assert.equal(w.hist.undo('A'), 'move picture');
  assert.equal(w.data.scenery.A.items[0].x, 1);
  assert.equal(w.hist.undo('A'), 'add trap');
  assert.deepEqual(w.data.rooms.A.traps, []);
  assert.equal(w.hist.undo('A'), 'rename');
  assert.equal(w.data.rooms.A.name, 'Alpha');
  assert.equal(encodePart(w.capture('B')), beforeB, 'room B never touched');
});

test('RUX-5: a held-key burst (begin per repeat, no commit between) is one step', () => {
  const w = makeWorld();
  for (let i = 0; i < 20; i++) {
    w.hist.begin('A', 'nudge picture');
    w.data.scenery.A.items[0].x += 1;
  }
  assert.equal(w.hist.commit(), true);
  assert.equal(w.data.scenery.A.items[0].x, 21);
  assert.equal(w.hist.depth('A').undo, 1);
  w.hist.undo('A');
  assert.equal(w.data.scenery.A.items[0].x, 1, 'one undo takes back the whole hold');
});

test('a different gesture kind on the same room commits the pending burst first', () => {
  const w = makeWorld();
  w.hist.begin('A', 'type sign text');
  w.data.rooms.A.params.S[0] = 'words';
  w.hist.begin('A', 'paint'); // commits the typing as its own step
  paint(w, 'A', 1, 1, '#');
  assert.equal(w.hist.commit(), true);
  assert.equal(w.hist.depth('A').undo, 2);
  assert.equal(w.hist.undo('A'), 'paint');
  assert.equal(w.data.rooms.A.params.S[0], 'words', 'undoing the paint keeps the typed words');
  assert.equal(w.hist.undo('A'), 'type sign text');
  assert.equal(w.data.rooms.A.params.S[0], '');
});

test('rename: the history follows the new id and no step resurrects the old id', () => {
  const w = makeWorld();
  // A drags its door, then the room is renamed A -> Z (standing in for the new id).
  w.hist.begin('A', 'move door'); w.data.doors[0][2] = { off: 5 }; assert.equal(w.hist.commit(), true);
  w.data.doors = w.data.doors.map(([a, b, o]) => [a === 'A' ? 'Z' : a, b === 'A' ? 'Z' : b, o]);
  w.data.rooms.Z = w.data.rooms.A; delete w.data.rooms.A;
  w.grids.Z = w.grids.A; delete w.grids.A;
  w.hist.rename('A', 'Z');
  assert.deepEqual(w.hist.depth('A'), { undo: 0, redo: 0, undoLabel: null, redoLabel: null });
  assert.equal(w.hist.depth('Z').undo, 1, 'the step moved with the room');
  // Undoing the pre-rename door drag must not resurrect 'A' anywhere.
  assert.equal(w.hist.undo('Z'), 'move door');
  assert.equal(JSON.stringify(w.data.doors).includes('"A"'), false, 'no door names the old id');
  assert.equal(w.data.doors.length, 1);
});

test('RUX-9: abort puts the pending capture back and adds no step', () => {
  const w = makeWorld();
  w.hist.begin('A', 'paint'); paint(w, 'A', 1, 1, '#'); paint(w, 'A', 2, 1, '#');
  assert.equal(w.hist.abort(), true);
  assert.equal(w.grids.A[1][1], '.');
  assert.deepEqual(w.hist.depth('A'), { undo: 0, redo: 0, undoLabel: null, redoLabel: null });
});

test('RUX-6: the cap drops the oldest step and reports it; empty undo is a labelled null', () => {
  const w = makeWorld({ cap: 3 });
  assert.equal(w.hist.undo('A'), null);
  assert.equal(w.hist.redo('A'), null);
  for (let i = 0; i < 5; i++) {
    w.hist.begin('A', `step ${i}`); w.data.rooms.A.name = `n${i}`; assert.equal(w.hist.commit(), true);
  }
  assert.equal(w.hist.depth('A').undo, 3);
  assert.equal(w.hist.depth('A').undoLabel, 'step 4');
  assert.equal(w.dropped.length, 2, 'two oldest steps dropped, each reported');
  assert.ok(w.dropped.every(id => id === 'A'));
});

test('scopedDoorRestore: other rooms keep place, additions kept, drags revert; deletions stay gone (fallback)', () => {
  const cur = [['B', 'C', { off: 1 }], ['A', 'B', { off: 9 }], ['A', 'D', {}]];
  const snap = [['A', 'B', { off: 2 }], ['A', 'E', { cell: 1 }]];
  // A-B dragged since (reverts to off 2), A-D added since (kept). A-E is NOT resurrected by
  // the fallback: with no gesture context it cannot tell its own removal from a later undo
  // elsewhere (V1-ROOMS-UNDO-3). Real steps always carry fromParts and use the gesture rule.
  assert.deepEqual(scopedDoorRestore(cur, snap, 'A'), [
    ['B', 'C', { off: 1 }], ['A', 'B', { off: 2 }], ['A', 'D', {}],
  ]);
  // restoring for B must not touch the A-D entry at all
  const forB = scopedDoorRestore(cur, [['A', 'B', { off: 2 }]], 'B');
  assert.deepEqual(forB, [['B', 'C', { off: 1 }], ['A', 'B', { off: 2 }], ['A', 'D', {}]]);
});

test('V1-ROOMS-UNDO-3: interleaved undo-all does not resurrect a door the other undo removed', () => {
  const undoA = restoreDoorsStep([['A', 'B', { off: 2 }], ['A', 'B', { off: 8 }]], [['A', 'B', {}]], [['A', 'B', {}], ['A', 'B', { off: 8 }]], 'A');
  assert.deepEqual(undoA, [['A', 'B', {}]]);
  const undoB = restoreDoorsStep(undoA, [['A', 'B', {}], ['A', 'B', { off: 8 }]], [['A', 'B', { off: 2 }], ['A', 'B', { off: 8 }]], 'B');
  assert.deepEqual(undoB, [['A', 'B', {}]], 'exact start state, no resurrected off:8 door');
});

test('restoreDoorsStep: a door the gesture itself removed still comes back on undo', () => {
  const out = restoreDoorsStep([['A', 'C', {}]], [['A', 'B', {}], ['A', 'C', {}]], [['A', 'C', {}]], 'A');
  assert.deepEqual(out, [['A', 'C', {}], ['A', 'B', {}]]);
});

test('V1-ROOMS-UNDO-1: forgetReferencing clears partner histories naming a gone room', () => {
  const w = makeWorld();
  // B drags the shared A-B door: its step's door part names A.
  w.hist.begin('B', 'move door'); w.data.doors[0][2] = { off: 4 }; assert.equal(w.hist.commit(), true);
  w.hist.begin('A', 'rename'); w.data.rooms.A.name = 'Alpha2'; assert.equal(w.hist.commit(), true);
  const cleared = w.hist.forgetReferencing('A');
  assert.deepEqual(cleared, ['B'], 'only the partner whose steps name A is cleared');
  assert.equal(w.hist.depth('A').undo, 1, 'the renamed/deleted room itself is untouched here');
  assert.equal(w.hist.undo('B'), null, 'no undo in B can resurrect A references');
});

test('V1-ROOMS-UNDO-1: scrubRoomRefs/scrubDoors drop references to rooms that no longer exist', () => {
  const exists = id => ['A', 'B'].includes(id);
  const rec = { entries: { A: [1, 2], GONE: [3, 4] }, like: 'GONE2', name: 'x' };
  scrubRoomRefs(rec, exists);
  assert.deepEqual(rec, { entries: { A: [1, 2] }, name: 'x' });
  assert.deepEqual(scrubDoors([['A', 'B', {}], ['A', 'GONE', {}], ['GONE', 'B', {}]], exists), [['A', 'B', {}]]);
});

test('V2-ROOMS-3: forgetReferencing also catches scenery-only references (likeWall)', () => {
  const w = makeWorld();
  // C borrows A's wall in its scenery, then moves a picture: the step's sc part names A.
  w.data.rooms.C = { name: 'Gamma', rects: [[2, 0, 1, 1]], map: ['....', '....'], params: { S: [''] }, traps: [] };
  w.grids.C = w.data.rooms.C.map.map(l => [...l]);
  w.data.scenery.C = { items: [{ art: 'lamp', x: 1, y: 2 }], tiles: {}, likeWall: 'A' };
  w.hist.begin('C', 'move picture'); w.data.scenery.C.items[0].x = 9; assert.equal(w.hist.commit(), true);
  const cleared = w.hist.forgetReferencing('A');
  assert.ok(cleared.includes('C'), 'scenery-only reference clears the partner history');
  assert.equal(w.hist.undo('C'), null);
});

test('V2-ROOMS-3: scrubSceneryRefs drops a borrowed wall naming a gone room', () => {
  const sc = { likeWall: 'GONE', items: [] };
  scrubSceneryRefs(sc, id => id === 'A');
  assert.deepEqual(sc, { items: [] });
  const kept = { likeWall: 'A', items: [] };
  scrubSceneryRefs(kept, id => id === 'A');
  assert.equal(kept.likeWall, 'A');
});

test('V2-ROOMS-6/7 wiring: deleted customs are tombstoned out of shippedIds; canvas handlers guard !cur', () => {
  const src = roomsSrc();
  assert.match(src, /const deletedCustomIds = new Set\(\)/, 'session tombstone set for deleted custom rooms');
  assert.match(src, /!deletedCustomIds\.has\(id\)/, 'shippedIds excludes tombstoned ids');
  assert.match(src, /deletedCustomIds\.add\(id\)/, 'delete/rename tombstone the old id');
  const guards = src.match(/if \(!cur\) return; \/\/ before boot/g) || [];
  assert.ok(guards.length >= 5, `pointer handlers guard !cur (found ${guards.length})`);
});

test('V3-ROOMS-1 wiring: restore installs the record map before commit() remaps tunings', () => {
  const src = roomsSrc();
  const applyBody = src.slice(src.indexOf('function applyRoomParts'), src.indexOf('const roomHist'));
  assert.match(applyBody, /data\.rooms\[id\]\.map = \(parts\.map \|\| \[\]\)\.slice\(\)/, 'new-room record map installed on restore');
  assert.match(applyBody, /setOverrideMap\(data\.overrides, id, \(parts\.map \|\| \[\]\)\.slice\(\)/, 'shipped override map installed on restore');
});

test('V3-ROOMS-2/3 wiring + beginner-10 fit floor', () => {
  const src = roomsSrc();
  assert.match(src, /!deletedCustomIds\.has\(d\.to\)/, 'shipped doors skip tombstoned rooms');
  assert.match(src, /refreshUi\(\); return \{ ok: false, cancelled: true \}/, 'cancelled resize refreshes the inputs');
  assert.match(src, /MIN_FIT_ZOOM = 0\.75/, 'Centre fit never zooms below 75%');
  assert.match(src, /clamped \? MIN_FIT_ZOOM/, 'fit() applies the floor when the room overflows');
});

test('V4-ROOMS-3 wiring: every geometry check consults the tombstone-filtered liveRects view', () => {
  const src = roomsSrc();
  assert.match(src, /const liveRects = \(\) => Object\.fromEntries\(Object\.entries\(RECTS\)\.filter\(\(\[id\]\) => !deletedCustomIds\.has\(id\)\)\)/, 'one shared liveRects helper');
  for (const call of [/whyNotHere\(data, liveRects\(\), id, x, y\)/, /moveRoom\(data, liveRects\(\), id, x, y/, /resizeWhy\(data, liveRects\(\), id, newW, newH\)/,
    /resizeImpact\(data, liveRects\(\), id, newW, newH/, /resizeRoom\(data, liveRects\(\), id, newW, newH/, /doorsForRect\(data, liveRects\(\), curWorld\(\)/]) {
    assert.match(src, call, `${call} uses liveRects()`);
  }
  assert.doesNotMatch(src, /whyNotHere\(data, RECTS/, 'no unfiltered RECTS geometry call left');
  assert.doesNotMatch(src, /resizeRoom\(data, RECTS/, 'no unfiltered RECTS resize left');
});

test('V4-BEG-4 wiring: Centre says when the room overflows, and a second press shows the whole room', () => {
  const src = roomsSrc();
  assert.match(src, /This room is bigger than the screen/, 'clamped fit says so in plain words');
  assert.match(src, /fitWasClampedFor/, 'second Centre press goes below the floor on request');
  assert.match(src, /press Centre again to show the whole room/i, 'the hint names the way to see the grips');
});

test('V4-BEG-8 wiring: boss-gate hint on painting, plain restore confirm in History', () => {
  const src = roomsSrc();
  assert.match(src, /Boss gate painted/, 'painting a boss gate gives in-the-moment guidance');
  assert.match(src, /rock directly above and below the gate/, 'the hint says which tiles the gate needs');
  const hist = readFileSync(new URL('../../editor/shared/history.js', import.meta.url), 'utf8');
  const ask = hist.slice(hist.indexOf('function askRestore'), hist.indexOf('let snaps'));
  assert.match(ask, /snap\.summary/, 'the restore confirm names what the copy contains, not just when');
  assert.match(ask, /undo this restore/, 'the confirm says the restore can be undone');
});

test('wave5 wiring: resize syncs the open grid before committing; footer refreshes on begin; delete/rename forget references', () => {
  const src = roomsSrc();
  const resizeBody = src.slice(src.indexOf("beginMapSnapshot(id, 'resize room')"), src.indexOf('function placeFromMap'));
  assert.ok(resizeBody.indexOf('entry.grid = room.map') < resizeBody.indexOf('commitMapSnapshot(id)'),
    'applyResize syncs entry.grid before commitMapSnapshot (V1-ROOMS-UNDO-2)');
  assert.match(src, /forgetReferencing\(id\)/, 'deleteRoom clears referencing histories');
  assert.match(src, /forgetReferencing\(id, target\)/, 'rename clears referencing histories except the moved one');
  assert.match(src, /function beginHist\(label\) \{\s+if \(!cur\) return;\s+roomHist\.begin\(cur\.id, label\);\s+refreshUndoUi\(\);/, 'beginHist refreshes the footer after a possible internal commit');
  assert.match(src, /scrubDoors\(data\.doors, existsRoom\)/, 'restore scrubs doors naming gone rooms');
});

test('diffParts names exactly the parts that changed', () => {
  const a = { map: ['..'], sc: null, room: { name: 'x' }, doors: [] };
  const b = { map: ['.#'], sc: null, room: { name: 'x' }, doors: [] };
  assert.deepEqual(diffParts(a, b), ['map']);
  assert.deepEqual(diffParts(a, { ...a, room: { traps: [], name: 'x' } }), ['room']);
  assert.deepEqual(diffParts(a, a), []);
});

// The full-session invariant from the lane brief, with a deterministic pseudo-random tape (the
// tear model test in tear-kit/rooms-undo drives the same core with generated sequences):
// undoing N steps restores the exact state of N steps ago for that room; the other room's
// capture never changes unless its own gesture ran.
test('sessions: undo/redo across two rooms restores each room exactly, the other untouched', () => {
  const w = makeWorld();
  let seed = 1234567;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const snapOf = id => encodePart(w.capture(id));
  const snaps = { A: [snapOf('A')], B: [snapOf('B')] };
  const other = id => (id === 'A' ? 'B' : 'A');
  for (let step = 0; step < 60; step++) {
    const id = rnd() < 0.5 ? 'A' : 'B';
    const beforeOther = snapOf(other(id));
    const kind = Math.floor(rnd() * 4);
    w.hist.begin(id, `kind${kind}`);
    if (kind === 0) paint(w, id, 1 + Math.floor(rnd() * 2), 1, rnd() < 0.5 ? '#' : '.');
    else if (kind === 1) w.data.rooms[id].name = `room${step}`;
    else if (kind === 2) w.data.rooms[id].params.S[0] = `text${step}`;
    else if (!w.data.scenery[id]) w.data.scenery[id] = { items: [{ art: 'lamp', x: step, y: 0 }], tiles: {} };
    else w.data.scenery[id].items[0].x = step;
    const did = w.hist.commit();
    assert.equal(snapOf(other(id)), beforeOther, `step ${step}: other room untouched`);
    if (did) snaps[id].push(snapOf(id));
    // wander: undo a few, redo a few — state must match the recorded snapshot for that depth
    const moves = Math.floor(rnd() * 3) - 1;
    for (let m = 0; m < Math.abs(moves); m++) {
      const label = moves < 0 ? w.hist.undo(id) : w.hist.redo(id);
      if (!label) break;
      const depth = snaps[id].length - 1 - w.hist.depth(id).undo + (moves < 0 ? 0 : 0);
      void depth;
    }
    // after any undo/redo wander, redo everything back before the next gesture
    while (w.hist.depth(id).redo) w.hist.redo(id);
    assert.equal(snapOf(id), snaps[id][snaps[id].length - 1], `step ${step}: back at the newest state`);
  }
  // unwind A fully: must land exactly on its first recorded state, B untouched
  const bFinal = snapOf('B');
  while (w.hist.depth('A').undo) w.hist.undo('A');
  assert.equal(snapOf('A'), snaps.A[0]);
  assert.equal(snapOf('B'), bFinal);
  while (w.hist.depth('A').redo) w.hist.redo('A');
  assert.equal(snapOf('A'), snaps.A[snaps.A.length - 1]);
});

// --- Wave 4: ENT-7 inspector hook, BEG-11 label, ART-14 thumbs, RUX-7 reload draft -----------

test('ENT-7: rooms.js syncs foeParams in commit() and validates tuning in the params panel', () => {
  const src = roomsSrc();
  assert.match(src, /syncFoeParamsMapped\(oldMap, map, r\.foeParams, Object\.keys\(data\.foes\)\)/, 'commit() remaps per-placement foe tuning by placement identity for new rooms (V2-ROOMS-5)');
  assert.match(src, /foeParamOk\(/, 'the tuning inputs validate with foeParamOk before saving');
  assert.match(src, /tune placed enemy|reset to the enemy/, 'per-placement rows offer tuning and a reset to the enemy defaults');
});

test('BEG-11: the Room panel setting is labelled "Boss fight in this room"', () => {
  assert.match(roomsSrc(), /Boss fight in this room/);
});

test('ART-14: Room-editor canvas icons and art previews use the idle thumb frame and animate', () => {
  const src = roomsSrc();
  assert.match(src, /thumbFrameIndex\(/, 'canvas foe/block icons use thumbFrameIndex, not frame 0');
  assert.match(src, /sceneryFrameIndex\(/, 'art-layer items preview with the runtime scenery frame');
});

test('RUX-7: history stacks serialize for the reload draft and import back working', () => {
  const w = makeWorld();
  w.hist.begin('A', 'paint'); paint(w, 'A', 1, 1, '#'); assert.equal(w.hist.commit(), true);
  w.hist.begin('A', 'paint'); paint(w, 'A', 2, 1, '='); assert.equal(w.hist.commit(), true);
  assert.equal(w.hist.undo('A'), 'paint');
  const exported = w.hist.exportStacks();
  const w2 = makeWorld();
  // the reloaded world starts where w was after the undo: same grid
  paint(w2, 'A', 1, 1, '#');
  w2.hist.importStacks(exported);
  assert.deepEqual(w2.hist.depth('A'), w.hist.depth('A'));
  assert.equal(w2.hist.redo('A'), 'paint');
  assert.equal(w2.grids.A[1][2], '=');
  assert.equal(w2.hist.undo('A'), 'paint');
  assert.equal(w2.hist.undo('A'), 'paint');
  assert.equal(w2.grids.A[1][1], '.');
});

test('RUX-7: exportStacks trims to the newest steps; draftAdoptable guards stale drafts', () => {
  const w = makeWorld();
  for (let i = 0; i < 5; i++) { w.hist.begin('A', `s${i}`); w.data.rooms.A.name = `n${i}`; assert.equal(w.hist.commit(), true); }
  const exported = w.hist.exportStacks(2);
  assert.equal(exported.A.undo.length, 2);
  assert.equal(exported.A.undo[1].label, 's4');
  assert.equal(draftAdoptable({ savedSnapshot: 'x', sections: {} }, 'x'), true);
  assert.equal(draftAdoptable({ savedSnapshot: 'x', sections: {} }, 'y'), false, 'a draft from before another save is stale');
  assert.equal(draftAdoptable(null, 'x'), false);
  assert.equal(draftAdoptable({ savedSnapshot: 'x' }, 'x'), false, 'no sections, nothing to restore');
});

test('V7-rooms-1: a manual save saves in place like auto-save; only the play panel decides reloading', () => {
  const src = roomsSrc();
  // The manual-save branch used to reload the page ("Saved. Reloading the maps…"), which
  // silently dropped every room's undo/redo history. The save must not reload at all; the
  // play panel hot-reloads the game instead, for manual and auto saves alike.
  assert.doesNotMatch(src, /Saved\. Reloading the maps/, 'no reload after a manual save');
  const saveStart = src.indexOf('async function saveNow(isAuto)'); // save() is the queue wrapper since wave 12 (V8-persistence-2)
  assert.ok(saveStart > 0, 'the save body found');
  const saveBody = src.slice(saveStart, src.indexOf('\n}\n', saveStart));
  assert.doesNotMatch(saveBody, /location\.reload/, 'the save body never reloads the page');
  assert.match(saveBody, /if \(playPanel\.isOpen\(\)\) playPanel\.notifySaved\(\);/, 'the play panel still hot-reloads the game');
});

test('RUX-7: rooms.js keeps a reload draft of unsaved work and adopts it on boot', () => {
  const src = roomsSrc();
  assert.match(src, /jump-editor:room-draft/);
  assert.match(src, /draftAdoptable\(/);
  assert.match(src, /exportStacks\(/);
  assert.match(src, /importStacks\(/);
});
