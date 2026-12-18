// Room editor tool state (editor/rooms/tool-state.js + the door marker in
// editor/rooms/door-drag.js): the decisions behind V7BEGIN-3 (a room switch
// ends a paste and the Select tool, back to the last painting tool) and
// V7BEGIN-4 (with a paint tool, a press on the tile just inside a door
// paints; only the door's wall tile and its handles/x grab the door).
// The browser half of both findings is tests/editor/rooms-tools.browser.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isPaintTool, toolOnRoomChange, doorPressGrabsDoor } from '../../editor/rooms/tool-state.js';
import { doorMarkerRect, doorHitRects } from '../../editor/rooms/door-drag.js';

test('tool-state V7BEGIN-3: a room switch ends Select and any paste, back to the last painting tool', () => {
  // The beginner's sequence: paint with Rect, select/copy/paste with Select,
  // change room — painting must be the Rect tool again, not Select.
  assert.equal(toolOnRoomChange({ tool: 'select', pasting: false, lastPaintTool: 'rect' }), 'rect');
  assert.equal(toolOnRoomChange({ tool: 'select', pasting: true, lastPaintTool: 'fill' }), 'fill');
  assert.equal(toolOnRoomChange({ tool: 'pencil', pasting: true, lastPaintTool: 'line' }), 'line', 'a paste ghost ending alone also restores');
  assert.equal(toolOnRoomChange({ tool: 'select', pasting: false, lastPaintTool: 'pencil' }), 'pencil');
  // No painting tool chosen yet (or a stale one): fall back to Pencil.
  assert.equal(toolOnRoomChange({ tool: 'select', pasting: true, lastPaintTool: 'select' }), 'pencil');
  assert.equal(toolOnRoomChange({ tool: 'select', pasting: true, lastPaintTool: undefined }), 'pencil');
  // Tools that were not Select stay put across a room switch.
  for (const t of ['pencil', 'rect', 'box', 'line', 'fill', 'pick', 'pan']) {
    assert.equal(toolOnRoomChange({ tool: t, pasting: false, lastPaintTool: 'pencil' }), t, `${t} survives a room switch`);
  }
});

test('tool-state: paint tools are the ones that put tiles down', () => {
  for (const t of ['pencil', 'rect', 'box', 'line', 'fill']) assert.equal(isPaintTool(t), true, t);
  for (const t of ['select', 'pick', 'pan', undefined, '']) assert.equal(isPaintTool(t), false, String(t));
});

test('tool-state V7BEGIN-4: with a paint tool only the door wall tile (and its controls) grab the door', () => {
  for (const tool of ['pencil', 'rect', 'box', 'line', 'fill']) {
    assert.equal(doorPressGrabsDoor({ type: 'body', onMarker: false, tool }), false, `${tool}: the tile just inside paints`);
    assert.equal(doorPressGrabsDoor({ type: 'body', onMarker: true, tool }), true, `${tool}: the wall tile still moves the door`);
  }
  // The door's own controls grab it whatever the tool and wherever pressed.
  for (const type of ['x', 'a', 'b']) {
    assert.equal(doorPressGrabsDoor({ type, onMarker: false, tool: 'pencil' }), true, `${type} handle`);
    assert.equal(doorPressGrabsDoor({ type, onMarker: true, tool: 'rect' }), true, `${type} handle on the marker`);
  }
  // Without a paint tool the whole frame grabs the door, as it always has.
  for (const tool of ['select', 'pick', 'pan', undefined]) {
    assert.equal(doorPressGrabsDoor({ type: 'body', onMarker: false, tool }), true, `${tool}: frame body grabs`);
  }
  assert.equal(doorPressGrabsDoor({ type: 'elsewhere', onMarker: false, tool: 'pencil' }), false, 'no hit, no grab');
});

test('door-drag V7BEGIN-4: the marker is the wall tile only, on every side', () => {
  assert.deepEqual(doorMarkerRect({ side: 'R', wall: 29, a: 12, b: 15 }), { vert: true, x0: 29, y0: 12, x1: 30, y1: 16 });
  assert.deepEqual(doorMarkerRect({ side: 'L', wall: 0, a: 12, b: 15 }), { vert: true, x0: 0, y0: 12, x1: 1, y1: 16 });
  assert.deepEqual(doorMarkerRect({ side: 'T', wall: 0, a: 13, b: 16 }), { vert: false, x0: 13, y0: 0, x1: 17, y1: 1 });
  assert.deepEqual(doorMarkerRect({ side: 'B', wall: 16, a: 13, b: 16 }), { vert: false, x0: 13, y0: 16, x1: 17, y1: 17 });
  // In stage pixels the marker sits inside the two-tile frame body, on the wall side.
  const hit = doorHitRects({ side: 'L', wall: 0, a: 12, b: 15, k: 0, to: 'A9' }, { x: 100, y: 50 }, 20, 0.35, 0.4);
  assert.equal(hit.body.w, 40, 'frame body is two tiles wide');
  assert.deepEqual(hit.marker, { x: 100, y: 50 + 12 * 20, w: 20, h: 80 }, 'marker is the one wall tile');
  const right = doorHitRects({ side: 'R', wall: 29, a: 12, b: 15, k: 0, to: 'A1' }, { x: 100, y: 50 }, 20, 0.35, 0.4);
  assert.deepEqual(right.marker, { x: 100 + 29 * 20, y: 50 + 12 * 20, w: 20, h: 80 }, 'right wall: the marker is the last column, not the inside tile');
});
