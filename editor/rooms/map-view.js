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
