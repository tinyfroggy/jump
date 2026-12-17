// The Room editor's world-map panel: draw the rooms, drag your new rooms to move them, drag a
// new room's right or bottom edge to resize it, drag empty space to pan, mouse wheel to zoom
// around the cursor, and a tooltip naming the room under the cursor. All room data and actions
// come from the host page (editor/rooms/rooms.js) through `env`:
//
//   env.rooms()                 [{ id, rects, isNew, name }]   env.selected()  current room id
//   env.placing()               placement in progress, or null
//   env.canPlace(x, y, w, h)    can a new room go there
//   env.neighboursAt(x, y, w, h) optional: rooms a rect there would share a wall with (placement preview)
//   env.placeDoors(x, y, w, h) optional: { linked, refused } — the doors the build would accept
//                                  for a new room there (the same gate placement applies, V1-6)
//   env.whyNotHere(id, x, y)    why room id cannot move there (null = it can)
//   env.shiftedRects(rects, x, y)
//   env.onOpen(id)              a plain click on a room
//   env.onPlace(x, y)           a click while placing a room
//   env.onMove(id, x, y)        a dragged room, dropped at (x, y)
//   env.onResize(id, w, h)      a dragged edge, dropped at w x h screens
//   env.roomTint(id)            optional: a colour laid over the room, or null
//   env.drawBadge(g, id, rect, s)  optional: draw a marker on a room (map units at scale s, origin at the map's corner)
//
// The view maths is pure (editor/rooms/map-view.js). A plain click still opens a room: a drag only
// counts once the cursor moves a few pixels.
import { fitView, zoomView, panView, toWorld, toScreen, cellAt, clampScale, MIN_CELL, MAX_CELL } from './map-view.js';
import { toast } from '../shared/common.js';

const DRAG_PX = 5; // pixels the cursor must move before a press becomes a drag (not a click)
const DC = { A: '#5a7a9a', B: '#9a6a4a', C: '#7a5a8a' };
const clampScreens = n => Math.max(1, Math.min(6, n));
const overlap = ([ax, ay, aw, ah], [bx, by, bw, bh]) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

export function attachWorldMap(canvas, env) {
  const g = canvas.getContext('2d');
  let view = null, drag = null, hoverCell = null, hoverRoom = null, hoverEdge = null, lastClient = null;
  canvas.style.touchAction = 'none';

  const tip = document.createElement('div');
  tip.className = 'map-tip';
  tip.hidden = true;
  document.body.append(tip);

  const fitBtn = document.getElementById('mapFit');
  if (fitBtn) fitBtn.addEventListener('click', () => { fit(); draw(); });
  // Zoom buttons beside Fit (BEG-5): zoom around the canvas centre, like the wheel at its middle.
  const zoomByBtn = (id, f) => { const b = document.getElementById(id); if (b) b.addEventListener('click', () => { ensureView(); view = zoomView(view, f, canvas.width / 2, canvas.height / 2); draw(); }); };
  zoomByBtn('mapZoomIn', 1.35);
  zoomByBtn('mapZoomOut', 1 / 1.35);

  function box(room) {
    const rs = room.rects;
    const x0 = Math.min(...rs.map(r => r[0])), y0 = Math.min(...rs.map(r => r[1]));
    return { x: x0, y: y0, w: Math.max(...rs.map(r => r[0] + r[2])) - x0, h: Math.max(...rs.map(r => r[1] + r[3])) - y0 };
  }
  function contentSize() {
    let w = 10, h = 10;
    for (const room of env.rooms()) for (const [x, y, rw, rh] of room.rects) { w = Math.max(w, x + rw + 2); h = Math.max(h, y + rh + 2); }
    return [w, h];
  }
  function fit() { const [w, h] = contentSize(); view = fitView(w, h, canvas.width, canvas.height); }
  function ensureView() { if (!view) fit(); }
  const roomAt = cell => cell && env.rooms().find(r => r.rects.some(([x, y, w, h]) => cell[0] >= x && cell[0] < x + w && cell[1] >= y && cell[1] < y + h)) || null;
  const byId = id => env.rooms().find(r => r.id === id) || null;

  // Which handle of `room` is under pixel (px, py): 'r', 'b', 'rb' (the corner) or null.
  function edgeOf(room, px, py) {
    if (!room.isNew) return null;
    const b = box(room), tol = Math.max(7, view.s * 0.45);
    const [x0, y0] = toScreen(view, b.x, b.y), [x1, y1] = toScreen(view, b.x + b.w, b.y + b.h);
    const onR = Math.abs(px - x1) <= tol && py >= y0 - tol * 0.5 && py <= y1 + tol * 0.5;
    const onB = Math.abs(py - y1) <= tol && px >= x0 - tol * 0.5 && px <= x1 + tol * 0.5;
    return onR && onB ? 'rb' : onR ? 'r' : onB ? 'b' : null;
  }
  const edgeRoomAt = (px, py) => { for (const room of env.rooms()) { const e = edgeOf(room, px, py); if (e) return { room, edge: e }; } return null; };
  const resizeHit = (id, w, h) => env.rooms().find(o => o.id !== id && o.rects.some(r => overlap([box(byId(id)).x, box(byId(id)).y, w, h], r))) || null;
  // What placing at (x, y) would do, in one line for the ghost label and the tooltip.
  function placeLabel(x, y) {
    const p = env.placing();
    if (!p) return null;
    if (p.move) {
      const near = env.neighboursAt ? env.neighboursAt(x, y, p.w, p.h).filter(id => id !== p.move) : [];
      const why = env.whyNotHere(p.move, x, y);
      return why || `Move ${p.move} here${near.length ? ` — next to ${near.join(', ')}` : ''}`;
    }
    if (p.duplicateFrom) return `Copy of ${p.duplicateFrom} here — starts with no doors`;
    if (!env.canPlace(x, y, p.w, p.h)) return 'Too close: overlaps a room';
    // Promise only the doors the build will accept (V1-rooms-world-6): env.placeDoors runs the
    // same candidate check placement applies, so thick rock says so here, not after the click.
    if (env.placeDoors) {
      const { linked, refused } = env.placeDoors(x, y, p.w, p.h);
      const bits = [];
      if (linked.length) bits.push(`door${linked.length === 1 ? '' : 's'} to ${linked.join(', ')}`);
      if (refused.length) bits.push(`no door to ${refused.join(', ')} (rock behind the wall is too thick)`);
      return `New room here${bits.length ? ` — ${bits.join('; ')}` : ' — no door (not next to a room)'}`;
    }
    const near = env.neighboursAt ? env.neighboursAt(x, y, p.w, p.h) : [];
    return near.length ? `New room here — door${near.length === 1 ? '' : 's'} to ${near.join(', ')}` : 'New room here — no door (not next to a room)';
  }

  function draw() {
    ensureView();
    const [W, H] = [canvas.width, canvas.height], s = view.s;
    g.fillStyle = '#08070c'; g.fillRect(0, 0, W, H);
    const [cw, ch] = contentSize();
    const [wx0, wy0] = toWorld(view, 0, 0), [wx1, wy1] = toWorld(view, W, H);
    g.strokeStyle = '#ffffff0c'; g.lineWidth = 1; g.beginPath();
    for (let x = Math.max(0, Math.floor(wx0)); x <= Math.min(cw, Math.ceil(wx1)); x++) { const px = Math.round(x * s + view.x) + .5; g.moveTo(px, Math.max(0, view.y)); g.lineTo(px, Math.min(H, view.y + ch * s)); }
    for (let y = Math.max(0, Math.floor(wy0)); y <= Math.min(ch, Math.ceil(wy1)); y++) { const py = Math.round(y * s + view.y) + .5; g.moveTo(Math.max(0, view.x), py); g.lineTo(Math.min(W, view.x + cw * s), py); }
    g.stroke();
    const sel = env.selected();
    for (const room of env.rooms()) {
      const mine = room.isNew, isSel = room.id === sel;
      for (const [x, y, w, h] of room.rects) {
        g.fillStyle = isSel ? '#f2c46d' : mine ? '#c8a050' : DC[room.id[0]] || '#666';
        g.globalAlpha = isSel ? 1 : .75;
        g.fillRect(x * s + view.x + 1, y * s + view.y + 1, w * s - 1, h * s - 1);
        const tint = env.roomTint && env.roomTint(room.id);
        if (tint) { g.globalAlpha = 1; g.fillStyle = tint; g.fillRect(x * s + view.x + 1, y * s + view.y + 1, w * s - 1, h * s - 1); }
      }
      g.globalAlpha = 1;
      const [lx, ly] = room.rects[0];
      g.fillStyle = isSel ? '#0d0b12' : '#fff';
      g.font = `${Math.round(clampScale(s * .45, 9, 16))}px monospace`; // labels stay readable at any zoom
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(room.id, lx * s + view.x + 2, ly * s + view.y + 2);
      if (env.drawBadge) { g.save(); g.translate(view.x, view.y); env.drawBadge(g, room.id, room.rects[0], s); g.restore(); }
    }
    // The room under the cursor, and a new room's resize edges.
    const shown = (drag && drag.id && byId(drag.id)) || hoverRoom;
    if (shown && !env.placing()) {
      const b = box(shown), [x0, y0] = toScreen(view, b.x, b.y), [x1, y1] = toScreen(view, b.x + b.w, b.y + b.h);
      g.strokeStyle = '#f2c46d'; g.lineWidth = 2; g.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2);
      if (shown.isNew && !(drag && drag.kind === 'room')) {
        g.strokeStyle = '#f2c46daa'; g.lineWidth = 3; g.beginPath();
        g.moveTo(x1, y0); g.lineTo(x1, y1); g.moveTo(x0, y1); g.lineTo(x1, y1); g.stroke();
        // Visible grip squares on the resize edges (BEG-3): right-mid, bottom-mid, corner.
        const grip = (gx, gy) => { g.fillStyle = '#ffca42'; g.strokeStyle = '#171931'; g.lineWidth = 2; g.fillRect(gx - 5, gy - 5, 10, 10); g.strokeRect(gx - 5 + 1, gy - 5 + 1, 8, 8); };
        grip(x1, (y0 + y1) / 2); grip((x0 + x1) / 2, y1); grip(x1, y1);
      }
    }
    // Ghosts: the dragged room or size, green where it fits, red where it does not.
    if (drag && drag.moved && drag.kind === 'room') {
      const room = byId(drag.id);
      const why = env.whyNotHere(drag.id, drag.cand[0], drag.cand[1]);
      g.fillStyle = why ? '#e0614b88' : '#7fcf8f88';
      for (const [x, y, w, h] of env.shiftedRects(room.rects, drag.cand[0], drag.cand[1])) g.fillRect(x * s + view.x, y * s + view.y, w * s, h * s);
    } else if (drag && drag.moved && drag.kind === 'resize') {
      const b = drag.box0, hit = resizeHit(drag.id, drag.newW, drag.newH);
      const same = drag.newW === b.w && drag.newH === b.h;
      g.fillStyle = same ? '#f2c46d33' : hit ? '#e0614b88' : '#7fcf8f88';
      g.fillRect(b.x * s + view.x, b.y * s + view.y, drag.newW * s, drag.newH * s);
    } else if (env.placing() && hoverCell) {
      const p = env.placing();
      if (p.move) {
        const room = byId(p.move);
        g.fillStyle = env.whyNotHere(p.move, hoverCell[0], hoverCell[1]) ? '#e0614b88' : '#7fcf8f88';
        for (const [x, y, w, h] of env.shiftedRects(room.rects, hoverCell[0], hoverCell[1])) g.fillRect(x * s + view.x, y * s + view.y, w * s, h * s);
      } else {
        const fits = env.canPlace(hoverCell[0], hoverCell[1], p.w, p.h);
        g.fillStyle = fits ? '#7fcf8f88' : '#e0614b88';
        g.fillRect(hoverCell[0] * s + view.x, hoverCell[1] * s + view.y, p.w * s, p.h * s);
        // Placement preview (BEG-4): say, before the click, what will happen here — a copy
        // starts doorless; a new room gets a door to each room it touches.
        const label = placeLabel(hoverCell[0], hoverCell[1]);
        if (label) {
          g.font = 'bold 11px monospace'; g.textAlign = 'left'; g.textBaseline = 'bottom';
          const tw = g.measureText(label).width;
          const lx = Math.max(4, Math.min(hoverCell[0] * s + view.x, W - tw - 10));
          const ly = Math.max(16, hoverCell[1] * s + view.y - 4);
          g.fillStyle = 'rgba(8,7,12,.88)'; g.fillRect(lx - 4, ly - 15, tw + 8, 18);
          g.fillStyle = fits ? '#b8e6c3' : '#ffb0a0';
          g.fillText(label, lx, ly);
        }
      }
    }
  }

  function cursor() {
    if (drag && drag.moved) { canvas.style.cursor = 'grabbing'; return; }
    if (hoverEdge === 'r') canvas.style.cursor = 'ew-resize';
    else if (hoverEdge === 'b') canvas.style.cursor = 'ns-resize';
    else if (hoverEdge === 'rb') canvas.style.cursor = 'nwse-resize';
    else if (env.placing()) canvas.style.cursor = 'crosshair';
    else if (hoverRoom) canvas.style.cursor = hoverRoom.isNew ? 'grab' : 'pointer';
    else canvas.style.cursor = 'grab';
  }

  function showTip(text) {
    if (!text || !lastClient) { tip.hidden = true; return; }
    tip.textContent = text;
    tip.hidden = false;
    tip.style.left = `${Math.min(lastClient[0] + 14, innerWidth - 260)}px`;
    tip.style.top = `${Math.min(lastClient[1] + 14, innerHeight - 96)}px`;
  }
  function tipText() {
    if (drag && drag.moved) {
      if (drag.kind === 'room') { const why = env.whyNotHere(drag.id, drag.cand[0], drag.cand[1]); return `${drag.id}\n${why || `Release to move it to ${drag.cand[0]}, ${drag.cand[1]}.`}`; }
      if (drag.kind === 'resize') { const hit = resizeHit(drag.id, drag.newW, drag.newH); return `${drag.id}: ${drag.newW} x ${drag.newH} screens\n${hit ? `That would overlap ${hit.id}.` : 'Release to resize.'}`; }
      if (drag.kind === 'shipped') return `${drag.id} is a shipped room, so it stays put.\nOnly your new rooms can be dragged.`;
      return null;
    }
    if (env.placing()) return hoverCell ? placeLabel(hoverCell[0], hoverCell[1]) : null;
    if (hoverEdge && hoverRoom) return `${hoverRoom.id}\nDrag to resize it (${box(hoverRoom).w} x ${box(hoverRoom).h} screens now, 1 to 6).`;
    if (!hoverRoom) return null;
    const b = box(hoverRoom);
    return [`${hoverRoom.id} · ${hoverRoom.name}`, `${b.w} x ${b.h} screens · ${hoverRoom.isNew ? 'your new room' : 'shipped room'}`,
      hoverRoom.isNew ? 'Drag to move it, or drag its right or bottom edge to resize. Click opens it.' : 'Click to open it. Shipped rooms stay where the game puts them.'].join('\n');
  }

  const pos = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height]; };

  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.button !== 1) return;
    ensureView();
    const [px, py] = pos(e);
    lastClient = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
    if (e.button === 1 || env.placing()) { drag = { kind: 'place', startPx: [px, py], view0: { ...view }, moved: false }; cursor(); return; }
    const er = edgeRoomAt(px, py);
    if (er) { const b = box(er.room); drag = { kind: 'resize', id: er.room.id, edge: er.edge, startPx: [px, py], box0: b, newW: b.w, newH: b.h, moved: false }; cursor(); showTip(tipText()); return; }
    const cell = cellAt(view, px, py), room = roomAt(cell);
    if (room) {
      const b = box(room);
      drag = room.isNew
        ? { kind: 'room', id: room.id, startPx: [px, py], startWorld: toWorld(view, px, py), box0: b, cand: [b.x, b.y], moved: false }
        : { kind: 'shipped', id: room.id, startPx: [px, py], moved: false, toasted: false };
    } else drag = { kind: 'pan', startPx: [px, py], view0: { ...view }, moved: false };
    cursor(); showTip(tipText());
  });

  canvas.addEventListener('pointermove', e => {
    ensureView();
    const [px, py] = pos(e);
    lastClient = [e.clientX, e.clientY];
    hoverCell = cellAt(view, px, py);
    hoverRoom = roomAt(hoverCell);
    hoverEdge = hoverRoom ? edgeOf(hoverRoom, px, py) : null;
    if (!hoverEdge && !drag) { const er = edgeRoomAt(px, py); if (er) { hoverRoom = er.room; hoverEdge = er.edge; } }
    if (drag) {
      const dist = Math.hypot(px - drag.startPx[0], py - drag.startPx[1]);
      if (dist > DRAG_PX) drag.moved = true;
      if (drag.moved && (drag.kind === 'pan' || drag.kind === 'place')) view = panView(drag.view0, px - drag.startPx[0], py - drag.startPx[1]);
      else if (drag.moved && drag.kind === 'room') { const [wx, wy] = toWorld(view, px, py); drag.cand = [Math.round(drag.box0.x + wx - drag.startWorld[0]), Math.round(drag.box0.y + wy - drag.startWorld[1])]; }
      else if (drag.moved && drag.kind === 'resize') { const [wx, wy] = toWorld(view, px, py); if (drag.edge.includes('r')) drag.newW = clampScreens(Math.round(wx - drag.box0.x)); if (drag.edge.includes('b')) drag.newH = clampScreens(Math.round(wy - drag.box0.y)); if (drag.edge === 'r') drag.newH = drag.box0.h; if (drag.edge === 'b') drag.newW = drag.box0.w; }
      else if (drag.moved && drag.kind === 'shipped' && !drag.toasted) { drag.toasted = true; toast(`${drag.id} is a shipped room, so it stays put. Only your new rooms can be dragged.`, 3200); }
    }
    cursor(); showTip(tipText()); draw();
  });

  canvas.addEventListener('pointerup', e => {
    if (!drag) return;
    const [px, py] = pos(e);
    const d = drag; drag = null;
    hoverCell = cellAt(view, px, py);
    if (d.kind === 'place') { if (!d.moved && env.placing()) env.onPlace(hoverCell[0], hoverCell[1]); }
    else if (d.kind === 'room') { if (d.moved) env.onMove(d.id, d.cand[0], d.cand[1]); else env.onOpen(d.id); }
    else if (d.kind === 'resize') { if (d.moved) env.onResize(d.id, d.newW, d.newH); else env.onOpen(d.id); }
    else if (d.kind === 'shipped') { if (!d.moved) env.onOpen(d.id); }
    // Re-read the room under the cursor after the drop: a resize just changed its size.
    hoverRoom = roomAt(hoverCell); hoverEdge = hoverRoom ? edgeOf(hoverRoom, px, py) : null;
    if (!hoverRoom) { const er = edgeRoomAt(px, py); if (er) { hoverRoom = er.room; hoverEdge = er.edge; } }
    cursor(); showTip(tipText()); draw();
  });

  canvas.addEventListener('pointerleave', () => { if (drag) return; hoverCell = null; hoverRoom = null; hoverEdge = null; tip.hidden = true; cursor(); draw(); });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    ensureView();
    const [px, py] = pos(e);
    const dy = Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 40 : e.deltaY));
    view = zoomView(view, Math.exp(-dy * 0.0012), px, py);
    // Keep the label-size clamp in draw(): nothing else to do at the zoom limits but stay put.
    if (view.s >= MIN_CELL && view.s <= MAX_CELL) { hoverCell = cellAt(view, px, py); hoverRoom = roomAt(hoverCell); hoverEdge = hoverRoom ? edgeOf(hoverRoom, px, py) : null; }
    cursor(); showTip(tipText()); draw();
  }, { passive: false });

  return { draw, fit };
}
