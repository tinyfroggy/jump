// V6-rooms-1: undo and redo put one room back while the other rooms have moved on, and must never
// leave a map that cannot be saved. This drives the Room editor's own capture, restore and history
// wiring (cut out of editor/rooms/rooms.js) with the real move, resize and history code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRoomHistory, restoreDoorsStep, scrubDoors, scrubRoomRefs, scrubSceneryRefs } from '../../editor/rooms/undo-logic.js';
import { moveRoom, wallBetween, deleteRoomData } from '../../editor/rooms/room-move.js';
import { resizeRoom } from '../../editor/rooms/room-resize.js';

// (The catch lets this file run, and fail on behaviour, against the editor before the fix.)
const fix = await import('../../editor/rooms/undo-world.js').catch(() => ({}));

const src = readFileSync(new URL('../../editor/rooms/rooms.js', import.meta.url), 'utf8');
const wiring = src.slice(src.indexOf('function captureRoomParts'), src.indexOf('function beginHist'));
const before = src.indexOf('let doorFit');
const head = before >= 0 && before < src.indexOf('function captureRoomParts') ? src.slice(before, src.indexOf('\n', before) + 1) : '';

const blank = (w, h) => Array.from({ length: h * 17 }, (_, r) => Array.from({ length: w * 30 }, (_, c) => (r === 0 || c === 0 || c === w * 30 - 1 || r >= h * 17 - 2 ? '#' : '.')).join(''));
const SHIPPED = { A1: [[0, 0, 1, 1]] };

function editor(places) {
  const data = { rooms: {}, overrides: {}, scenery: {}, doors: [], foes: {} };
  for (const [id, x, y] of places) data.rooms[id] = { name: id, rects: [[x, y, 1, 1]], map: blank(1, 1) };
  const deps = {
    data, cur: null, open: {}, MAPS: {}, UNDO_CAP: 400, capNotified: new Set(), toast: () => {},
    clonePart: v => (v === undefined ? null : JSON.parse(JSON.stringify(v))),
    cellsOf: () => [], setOverrideMap: () => {}, roomExists: id => !!data.rooms[id] || id in SHIPPED, liveRects: () => SHIPPED,
    createRoomHistory, restoreDoorsStep, scrubDoors, scrubRoomRefs, scrubSceneryRefs,
    brokenDoors: fix.brokenDoors, fitDoors: fix.fitDoors, undoBlocked: fix.undoBlocked,
  };
  const hist = new Function(...Object.keys(deps), `${head}${wiring}\nreturn { roomHist, fit: () => (typeof doorFit === 'undefined' ? null : doorFit) };`)(...Object.values(deps));
  const gesture = (id, run) => { hist.roomHist.begin(id, 'change'); const r = run(); hist.roomHist.commit(); return r; };
  return {
    data,
    hist: hist.roomHist,
    fit: hist.fit,
    move: (id, x, y) => gesture(id, () => moveRoom(data, SHIPPED, id, x, y)),
    resize: (id, w, h) => gesture(id, () => resizeRoom(data, SHIPPED, id, w, h)),
    retitle: (id, name) => gesture(id, () => { data.rooms[id].name = name; }),
    removeDoor: (id, to) => gesture(id, () => { data.doors = data.doors.filter(d => !(d.includes(id) && d.includes(to))); }),
    // As New room does: no undo step of its own, and a door to every room it touches.
    create(id, x, y, doorsTo = []) {
      data.rooms[id] = { name: id, rects: [[x, y, 1, 1]], map: blank(1, 1) };
      for (const to of doorsTo) data.doors.push([to, id, {}]);
    },
    delete(id) { deleteRoomData(data, id); hist.roomHist.forget(id); hist.roomHist.forgetReferencing(id); },
    at: id => data.rooms[id].rects[0].slice(0, 2),
    doors: () => data.doors.map(d => [d[0], d[1]].sort().join('-')).sort(),
  };
}

const rectsOf = (data, id) => (data.rooms[id] ? data.rooms[id].rects : SHIPPED[id]);
function assertCanBeSaved(ed, when) {
  const ids = [...Object.keys(SHIPPED), ...Object.keys(ed.data.rooms)];
  for (const [i, a] of ids.entries()) for (const b of ids.slice(i + 1)) {
    const hit = rectsOf(ed.data, a).some(([x, y, w, h]) => rectsOf(ed.data, b).some(([u, v, m, n]) => x < u + m && u < x + w && y < v + n && v < y + h));
    assert.ok(!hit, `${when}: ${a} and ${b} overlap`);
  }
  for (const [a, b, o = {}] of ed.data.doors) assert.ok(wallBetween(rectsOf(ed.data, a), rectsOf(ed.data, b), o.orient), `${when}: door ${a}-${b} has no wall`);
}

test('V6-rooms-1: Undo of a move waits while another room sits in the old place, then works', () => {
  const ed = editor([['A9', 1, 0]]);
  ed.move('A9', 1, 1);
  ed.create('A10', 1, 0);
  const res = ed.hist.undo('A9');
  assertCanBeSaved(ed, 'after Undo');
  assert.deepEqual(ed.at('A9'), [1, 1], 'nothing moved');
  assert.match(res.refused, /on top of A10\. Move or delete A10 first, then Undo again/);
  assert.equal(ed.hist.depth('A9').undo, 1, 'the step is still there');
  ed.delete('A10');
  assert.equal(ed.hist.undo('A9'), 'change');
  assert.deepEqual(ed.at('A9'), [1, 0]);
});

test('V6-rooms-1: Redo is held back the same way', () => {
  const ed = editor([['A9', 1, 0]]);
  ed.move('A9', 1, 1);
  ed.hist.undo('A9');
  ed.create('A10', 1, 1);
  const res = ed.hist.redo('A9');
  assertCanBeSaved(ed, 'after Redo');
  assert.match(res.refused, /then Redo again/);
  assert.equal(ed.hist.depth('A9').redo, 1);
});

test('V6-rooms-1: Undo of a shrink waits while another room sits where the room would grow back', () => {
  const ed = editor([['A9', 3, 0]]);
  ed.resize('A9', 2, 1);
  ed.resize('A9', 1, 1);
  ed.create('A10', 4, 0, ['A9']);
  const res = ed.hist.undo('A9');
  assertCanBeSaved(ed, 'after Undo');
  assert.equal(ed.data.rooms.A9.map[0].length, 30, 'the tiles did not change either');
  assert.ok(res.refused);
});

test('V6-rooms-1: a door made since the move is left out by Undo, said so, and Redo brings it back', () => {
  const ed = editor([['A9', 1, 0]]);
  ed.move('A9', 3, 0);
  ed.create('A10', 4, 0, ['A9']);
  const withDoor = ed.doors();
  ed.hist.undo('A9');
  assertCanBeSaved(ed, 'after Undo');
  assert.deepEqual(ed.at('A9'), [1, 0]);
  assert.deepEqual(ed.fit(), { left: ['A10'], reset: [] });
  ed.hist.redo('A9');
  assertCanBeSaved(ed, 'after Redo');
  assert.deepEqual(ed.doors(), withDoor);
});

test('V6-rooms-1: Undo cannot bring back a door to a room that has since moved away', () => {
  const ed = editor([['A9', 1, 0], ['A10', 2, 0]]);
  ed.data.doors.push(['A9', 'A10', {}]);
  ed.removeDoor('A9', 'A10');
  ed.move('A10', 5, 0);
  ed.hist.undo('A9');
  assertCanBeSaved(ed, 'after Undo');
  assert.deepEqual(ed.doors(), []);
});

test('V6-rooms-1: a door that was already broken is not the step\'s to remove', () => {
  const ed = editor([['A9', 1, 0], ['A10', 5, 0]]);
  ed.data.doors.push(['A9', 'A10', {}]);
  ed.retitle('A9', 'Cellar');
  ed.hist.undo('A9');
  assert.equal(ed.data.rooms.A9.name, 'A9');
  assert.deepEqual(ed.doors(), ['A10-A9']);
  assert.ok(!ed.fit());
});

test('a wide door that a move or resize takes from a floor to a side wall still fits', () => {
  const fits = (ed, when) => {
    const [[, , o = {}]] = ed.data.doors;
    assert.ok((o.off ?? 12) <= 17 - 6 - 1, `${when}: off ${o.off ?? '12 (the usual place)'} is past the last place a 6-wide door fits (10)`);
    assert.equal(o.size, 6, `${when}: it keeps its width`);
  };
  const moved = editor([['A9', 2, 2], ['A10', 2, 3]]);
  moved.data.doors.push(['A9', 'A10', { size: 6 }]);
  moved.move('A9', 1, 3);
  fits(moved, 'after the move');
  const resized = editor([['A9', 2, 2], ['A10', 3, 3]]);
  resized.data.rooms.A9.rects = [[2, 2, 2, 1]];
  resized.data.rooms.A9.map = blank(2, 1);
  resized.data.doors.push(['A9', 'A10', { size: 6 }]);
  resized.resize('A9', 1, 2);
  fits(resized, 'after the resize');
});

test('V6-rooms-1: the page says why a step was held back', () => {
  assert.match(src, /if \(label\.refused\) \{ toast\(label\.refused, \d+\); refreshUndoUi\(\); return; \}/);
});
