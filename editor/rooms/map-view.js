// World-map view maths for the Room editor (editor/rooms/world-map.js): fitting, zooming around the
// cursor and turning screen pixels into world cells. Pure data, no page needed, so the tests run
// it in node. A view is { s, x, y }: one world cell is `s` pixels wide, and world (0, 0) sits at
// screen pixel (x, y).

export const MIN_CELL = 4, MAX_CELL = 96;

export const clampScale = (s, lo = MIN_CELL, hi = MAX_CELL) => Math.max(lo, Math.min(hi, s));

// A view that shows the whole `contentW` x `contentH` cell map centred on a canvasW x canvasH
// canvas. The scale may end up below MIN_CELL here: fitting everything always wins.
export function fitView(contentW, contentH, canvasW, canvasH) {
  const s = Math.min(canvasW / Math.max(1, contentW), canvasH / Math.max(1, contentH));
  return { s, x: (canvasW - contentW * s) / 2, y: (canvasH - contentH * s) / 2 };
}

export const toWorld = (v, px, py) => [(px - v.x) / v.s, (py - v.y) / v.s];
export const toScreen = (v, wx, wy) => [wx * v.s + v.x, wy * v.s + v.y];
export const cellAt = (v, px, py) => { const [wx, wy] = toWorld(v, px, py); return [Math.floor(wx), Math.floor(wy)]; };

export function panView(v, dx, dy) { return { ...v, x: v.x + dx, y: v.y + dy }; }

// Zoom by `factor` around screen pixel (px, py): the world point under the cursor stays put.
export function zoomView(v, factor, px, py) {
  const s = clampScale(v.s * factor);
  const [wx, wy] = toWorld(v, px, py);
  return { s, x: px - wx * s, y: py - wy * s };
}

// The resize grips of your new rooms (the right edge, the bottom edge and their corner).
// A grip reaches `tol` pixels outwards, but at most a quarter of the room's own size inwards,
// and the middle half of whatever room is under the pointer is never a grip: so dragging the
// middle of even the smallest room moves it, at every zoom (V6-rooms-4).
// gripUnder(view, [{ rects, isNew }], px, py) -> { room, edge: 'r' | 'b' | 'rb' } or null
export function gripUnder(v, rooms, px, py) {
  const screen = ([x, y, w, h]) => [...toScreen(v, x, y), ...toScreen(v, x + w, y + h)];
  const inside = ([x0, y0, x1, y1]) => px >= x0 && px < x1 && py >= y0 && py < y1;
  const middle = ([x0, y0, x1, y1]) => inside([x0 + (x1 - x0) / 4, y0 + (y1 - y0) / 4, x1 - (x1 - x0) / 4, y1 - (y1 - y0) / 4]);
  const under = rooms.find(r => r.rects.some(rc => inside(screen(rc))));
  if (under && under.rects.some(rc => middle(screen(rc)))) return null;
  const tol = Math.max(7, v.s * 0.45);
  // The room under the pointer first: its own grip beats a neighbour's reaching over.
  for (const room of under ? [under, ...rooms] : rooms) {
    if (!room.isNew) continue;
    const rs = room.rects.map(screen);
    const x0 = Math.min(...rs.map(r => r[0])), y0 = Math.min(...rs.map(r => r[1]));
    const x1 = Math.max(...rs.map(r => r[2])), y1 = Math.max(...rs.map(r => r[3]));
    const onR = px >= x1 - Math.min(tol, (x1 - x0) / 4) && px <= x1 + tol && py >= y0 - tol / 2 && py <= y1 + tol / 2;
    const onB = py >= y1 - Math.min(tol, (y1 - y0) / 4) && py <= y1 + tol && px >= x0 - tol / 2 && px <= x1 + tol / 2;
    if (onR || onB) return { room, edge: onR && onB ? 'rb' : onR ? 'r' : 'b' };
  }
  return null;
}
