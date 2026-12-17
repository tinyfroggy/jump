// JUMP developer tool: the Progress page (editor/progress/). Read-only: it draws the
// world map from the game's own data (js/works/world/progress.js holds the rules) and shows
// which rooms are reachable with a chosen set of items, and whether a walk that picks
// up everything it can reach can finish the game. It never saves anything.
import { worldFromGame, finishCheck, analyze, linkNeedText, itemLabel } from '../../js/works/world/progress.js';
import { WORLDS } from '../../js/works/rooms.js';
import { doorItemChoices } from './progress-logic.js'; // only sword + hook can change the answer (BEG-13)
import { $, h } from '../shared/common.js';
import { startIcons } from '../shared/icons.js';

startIcons();

// One map at a time (RDA-7): the picker below switches between the game's map and your
// separate maps, each judged from its own start room (a separate map finishes at its Goal).
let worldId = 'main';
let world = worldFromGame({ world: worldId });
let finish = finishCheck(world);
let roomIds = Object.keys(world.rooms);

// --- the item checkboxes -------------------------------------------------------------------
const homeOf = item => {
  const rooms = [];
  for (const room of Object.values(world.rooms)) if (room.pickups.some(p => p.item === item)) rooms.push(room.id);
  return rooms.join(', ');
};
// Only the sword and the hook open doors in this model, so only they get tick-boxes
// (progress-logic.js, BEG-13); guns and modules changed nothing when ticked and stay listed
// under "Every item in the world" below. Rebuilt per map (renderItemChoices) so the hook's
// "found in" home follows the map in the picker.
let itemChoices = [];
function buildItemChoices() {
  itemChoices = doorItemChoices({ label: itemLabel, homeOf });
}
let checked = new Set();
function renderItemChoices() {
  buildItemChoices();
  checked = new Set(itemChoices.map(c => c.id));
  const itemsBox = $('#items');
  itemsBox.replaceChildren();
  for (const c of itemChoices) {
    const input = h('input', { type: 'checkbox', id: `item-${c.id}`, checked: c.locked || checked.has(c.id) || undefined, disabled: c.locked || undefined, title: c.locked ? 'You always start with the sword' : '' });
    input.addEventListener('change', () => { input.checked ? checked.add(c.id) : checked.delete(c.id); row.classList.toggle('off', !input.checked); render(); });
    const row = h('label', { class: `checkrow${input.checked ? '' : ' off'}`, for: `item-${c.id}` },
      input,
      h('span', {}, c.label),
      h('span', { class: 'where', title: c.kind }, c.locked ? c.kind : `${c.kind} · ${homeOf(c.id)}`));
    itemsBox.append(row);
  }
}
renderItemChoices();
const setChecked = ids => {
  checked.clear(); for (const id of ids) checked.add(id);
  for (const c of itemChoices) {
    const box = document.getElementById(`item-${c.id}`);
    if (box && !c.locked) { box.checked = checked.has(c.id); box.closest('.checkrow').classList.toggle('off', !box.checked); }
  }
  render();
};
$('#presetSword').onclick = () => setChecked(['sword']);
$('#presetHook').onclick = () => setChecked(['sword', 'hook']);

// --- modes --------------------------------------------------------------------------------
let mode = 'reach'; // 'reach': the ticked items, no picking up | 'finish': collect on the way
let pinnedRoom = null, hoverRoom = null;
$('#modeReach').onclick = () => { mode = 'reach'; syncMode(); render(); };
$('#modeFinish').onclick = () => { mode = 'finish'; syncMode(); render(); };
function syncMode() {
  $('#modeReach').classList.toggle('on', mode === 'reach');
  $('#modeFinish').classList.toggle('on', mode === 'finish');
  $('#modeHint').textContent = mode === 'reach'
    ? 'Tick the items you carry. Rooms you can reach stay bright; the rest go dim.'
    : 'As if the player walks from the start and picks up everything they can reach, again and again until nothing changes.';
}
function current() {
  if (mode === 'finish') return finish;
  return analyze(world, { items: [...checked], collect: false });
}

// --- the finish check (always shown at the top) -------------------------------------------
function renderFinish() {
  const box = $('#finishStatus');
  if (!world.finalRoom) {
    box.className = 'status';
    box.replaceChildren(
      h('h2', {}, 'No finish in this map yet'),
      h('div', {}, worldId === 'main' ? 'The walk above still shows what can be reached.' : 'This map has no Goal tile (F) yet, so there is no finish to reach. Paint an F in one of its rooms (Room editor: Items, in your own map), save, and come back.'),
    );
    return;
  }
  const name = world.finalRoom && world.rooms[world.finalRoom] ? `${world.finalRoom} (${world.rooms[world.finalRoom].name})` : 'the end';
  if (finish.finishable) {
    const bits = [`The walk reaches ${name}.`];
    if (finish.unreachableRooms.length) bits.push(`Rooms never reached: ${finish.unreachableRooms.map(id => `${id} (${world.rooms[id].name})`).join(', ')}.`);
    if (finish.unreachableItems.length) bits.push(`Items never picked up: ${finish.unreachableItems.map(u => `${u.label} in ${u.room}`).join(', ')}.`);
    box.className = 'status ok';
    box.replaceChildren(
      h('h2', {}, '✓ Can be finished'),
      h('div', {}, ...bits),
      ...(finish.warnings.length ? [h('ul', {}, ...finish.warnings.map(w => h('li', { class: 'warntext' }, `⚠ ${w}`)))] : []),
    );
  } else {
    box.className = 'status bad';
    box.replaceChildren(
      h('h2', {}, '⚠ Stuck — the end cannot be reached'),
      h('div', {}, `The walk never reaches ${name}.`),
      h('ul', {}, ...finish.stuck.map(s => h('li', {}, s))),
    );
  }
}

// --- lists under the map -------------------------------------------------------------------
const shortNeed = (world_, b) => {
  const n = b.missing[0];
  return n && n.item ? `needs ${itemLabel(n.item).replace(/^The /, '').toLowerCase()}` : b.text;
};
function renderLists(res) {
  const blocked = $('#blockedList');
  if (!res.blockedDoors.length) blocked.replaceChildren(h('span', { class: 'hint' }, 'No locked doors.'));
  else blocked.replaceChildren(h('div', { class: 'list' }, res.blockedDoors.map(b =>
    h('div', { class: 'item' }, `${b.from} → ${b.to}`, h('span', { class: 'errtext' }, ` — ${shortNeed(world, b)}`)))));
  const un = $('#unreachableList');
  const rooms = roomIds.filter(id => !res.rooms.has(id));
  const items = [];
  for (const room of Object.values(world.rooms)) for (const pk of room.pickups) if (!res.pickups.has(pk.id)) items.push({ room: room.id, pk });
  const kids = [];
  if (rooms.length) kids.push(h('div', {}, `Rooms: ${rooms.map(id => `${id} (${world.rooms[id].name})`).join(', ')}`));
  if (items.length) kids.push(h('div', { style: 'margin-top:6px' }, 'Items:', h('ul', { style: 'margin:4px 0;padding-left:18px' },
    items.map(({ room, pk }) => h('li', {}, `${pk.label} in ${room}`)))));
  un.replaceChildren(...(kids.length ? kids : [h('span', { class: 'hint' }, 'Every room and item is reachable.')]));
  const pl = $('#pickupList');
  pl.replaceChildren(h('div', { class: 'list' }, Object.values(world.rooms).flatMap(room => room.pickups.map(pk => {
    const got = res.pickups.has(pk.id);
    return h('div', { class: 'item', style: got ? '' : 'opacity:.45' },
      h('b', {}, pk.label), ` — ${room.id} (${room.name})`,
      h('span', { class: got ? 'oktext' : 'dim' }, got ? (mode === 'finish' ? ' · picked up' : ' · reachable') : ' · not reached'));
  }))));
}

// --- the map -------------------------------------------------------------------------------
const cv = $('#map'), g = cv.getContext('2d');
const CELL = 64, PAD = 0.7;
function bounds() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const room of Object.values(world.rooms)) for (const [x, y, w, hh] of room.rects) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + hh);
  }
  return { x0, y0, w: x1 - x0, h: y1 - y0 };
}
let B = bounds();
function sizeCanvas() {
  cv.width = (B.w + PAD * 2) * CELL;
  cv.height = (B.h + PAD * 2) * CELL;
}
sizeCanvas();
const X = cx => (cx - B.x0 + PAD) * CELL, Y = cy => (cy - B.y0 + PAD) * CELL;
const roomBox = id => {
  const rs = world.rooms[id].rects;
  if (!rs.length) return null;
  const x0 = Math.min(...rs.map(r => r[0])), y0 = Math.min(...rs.map(r => r[1]));
  const x1 = Math.max(...rs.map(r => r[0] + r[2])), y1 = Math.max(...rs.map(r => r[1] + r[3]));
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
};
const DISTRICT_FILL = { A: '#33506e', B: '#6e4a33', C: '#503a66' };
const PICK_COLOR = { gun: '#f2c46d', module: '#b48cd8', hook: '#7fd8ff', vessel: '#7fcf8f' };
const shortLabel = pk => pk.kind === 'hook' ? 'Hook' : pk.kind === 'gun' ? itemLabel(pk.item) : pk.kind === 'module' ? pk.item[0].toUpperCase() + pk.item.slice(1) : 'Heart piece';
function sharedEdge(a, b) {
  for (const [ax, ay, aw, ah] of world.rooms[a].rects) for (const [bx, by, bw, bh] of world.rooms[b].rects) {
    if (ax + aw === bx || bx + bw === ax) {
      const y0 = Math.max(ay, by), y1 = Math.min(ay + ah, by + bh);
      if (y1 > y0) return { edgeX: ax + aw === bx ? bx : ax, y: (y0 + y1) / 2, vert: true, dirX: ax + aw === bx ? 1 : -1, span: y1 - y0 };
    }
    if (ay + ah === by || by + bh === ay) {
      const x0 = Math.max(ax, bx), x1 = Math.min(ax + aw, bx + bw);
      if (x1 > x0) return { edgeY: ay + ah === by ? by : ay, x: (x0 + x1) / 2, vert: false, dirY: ay + ah === by ? 1 : -1, span: x1 - x0 };
    }
  }
  return null;
}
function draw(res) {
  g.fillStyle = '#08070c'; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = '#ffffff0d'; g.lineWidth = 1;
  for (let x = 0; x <= B.w; x++) { g.beginPath(); g.moveTo(X(B.x0 + x), Y(B.y0)); g.lineTo(X(B.x0 + x), Y(B.y0 + B.h)); g.stroke(); }
  for (let y = 0; y <= B.h; y++) { g.beginPath(); g.moveTo(X(B.x0), Y(B.y0 + y)); g.lineTo(X(B.x0 + B.w), Y(B.y0 + y)); g.stroke(); }
  const focus = hoverRoom || pinnedRoom;
  // rooms
  for (const id of roomIds) {
    const room = world.rooms[id], seen = res.rooms.has(id);
    for (const [x, y, w, hh] of room.rects) {
      g.globalAlpha = seen ? 0.92 : 0.22;
      g.fillStyle = seen ? DISTRICT_FILL[id[0]] || '#555' : '#4a4658';
      g.fillRect(X(x) + 1, Y(y) + 1, w * CELL - 2, hh * CELL - 2);
    }
    g.globalAlpha = 1;
    for (const [x, y, w, hh] of room.rects) {
      g.strokeStyle = id === focus ? '#f2c46d' : seen ? '#ddd5c466' : '#8d859955';
      g.lineWidth = id === focus ? 3 : 1.5;
      g.strokeRect(X(x) + 1, Y(y) + 1, w * CELL - 2, hh * CELL - 2);
    }
    if (id === world.finalRoom) {
      const b = roomBox(id);
      g.strokeStyle = '#f2c46d'; g.lineWidth = 2.5;
      g.strokeRect(X(b.x0) - 3, Y(b.y0) - 3, (b.x1 - b.x0) * CELL + 6, (b.y1 - b.y0) * CELL + 6);
    }
    const b = roomBox(id);
    if (!b) continue;
    // Label at the first rectangle (a room's bounding box can start inside another room).
    const [fx0, fy0, fw] = room.rects[0];
    g.textAlign = 'left'; g.textBaseline = 'top';
    g.font = 'bold 17px monospace';
    g.fillStyle = seen ? '#fff' : '#8d8599';
    g.fillText(id, X(fx0) + 6, Y(fy0) + 5);
    const tags = [];
    if (id === world.start) tags.push('START');
    if (id === world.finalRoom) tags.push('END');
    if (room.boss) tags.push('BOSS');
    if (room.trial) tags.push('TRIAL');
    if (tags.length) {
      g.font = 'bold 11px monospace'; g.fillStyle = room.boss ? '#ff8a7a' : '#f2c46d';
      g.fillText(tags.join(' '), X(fx0) + 6, Y(fy0) + 27);
    }
    g.font = '12px monospace';
    if (g.measureText(room.name).width <= fw * CELL - 12) {
      g.fillStyle = seen ? '#ddd5c4cc' : '#8d8599';
      g.fillText(room.name, X(fx0) + 6, Y(fy0) + (tags.length ? 43 : 27));
    }
    if (room.custom) { g.font = 'bold 10px monospace'; g.fillStyle = '#f2c46d'; g.fillText('YOURS', X(fx0 + fw) - 42, Y(fy0) + 6); }
  }
  // lift / hatch dashed links
  const blockedSet = new Set(res.blockedDoors.map(b => `${b.from}>${b.to}`));
  for (const room of Object.values(world.rooms)) for (const link of room.links) {
    if (link.kind === 'door') continue;
    const a = roomBox(room.id), b = roomBox(link.to);
    if (!a || !b) continue;
    const blocked = blockedSet.has(`${room.id}>${link.to}`);
    g.save();
    g.strokeStyle = blocked ? '#e0614b' : link.kind === 'lift' ? '#7fd8ff' : '#f2c46d';
    g.lineWidth = 2.5; g.setLineDash([8, 6]);
    g.beginPath(); g.moveTo(X(a.cx), Y(a.cy)); g.lineTo(X(b.cx), Y(b.cy)); g.stroke();
    g.setLineDash([]);
    g.font = 'bold 11px monospace';
    const tagText = link.kind === 'lift' ? 'LIFT' : 'ARCH';
    const tx = (X(a.cx) + X(b.cx)) / 2 + 6, ty = (Y(a.cy) + Y(b.cy)) / 2 - 6;
    g.fillStyle = 'rgba(8,7,12,.85)'; g.fillRect(tx - 3, ty - 2, g.measureText(tagText).width + 6, 15);
    g.fillStyle = g.strokeStyle;
    g.fillText(tagText, tx, ty);
    g.restore();
  }
  // door bars (one per pair)
  const pairs = new Map();
  for (const room of Object.values(world.rooms)) for (const link of room.links) {
    if (link.kind !== 'door') continue;
    const key = [room.id, link.to].sort().join('|');
    if (!pairs.has(key)) pairs.set(key, { a: room.id, b: link.to, links: [] });
    pairs.get(key).links.push({ from: room.id, ...link });
  }
  for (const { a, b, links } of pairs.values()) {
    const e = sharedEdge(a, b);
    if (!e) continue;
    const blockedLink = res.blockedDoors.find(bd => (bd.from === a && bd.to === b) || (bd.from === b && bd.to === a));
    const shutter = links.some(l => l.shutterFlag);
    const px = e.vert ? X(e.edgeX) : X(e.x), py = e.vert ? Y(e.y) : Y(e.edgeY);
    const len = Math.min(e.span, 0.9) * CELL * 0.55;
    g.strokeStyle = blockedLink ? '#e0614b' : shutter ? '#d97fd8' : '#f2e8d0';
    g.lineWidth = 5;
    g.beginPath();
    if (e.vert) { g.moveTo(px, py - len / 2); g.lineTo(px, py + len / 2); } else { g.moveTo(px - len / 2, py); g.lineTo(px + len / 2, py); }
    g.stroke();
    // a directed gate (needs an item one way) gets an arrow pointing the gated way
    for (const l of links) if (l.needsAny) {
      const dir = e.vert ? { x: (l.from === a ? e.dirX : -e.dirX), y: 0 } : { x: 0, y: (l.from === a ? e.dirY : -e.dirY) };
      const tipX = px + dir.x * 13, tipY = py + dir.y * 13;
      g.fillStyle = blockedSet.has(`${l.from}>${l.to}`) ? '#e0614b' : '#f2c46d';
      g.beginPath();
      g.moveTo(tipX, tipY);
      g.lineTo(tipX - dir.x * 11 - dir.y * 6, tipY - dir.y * 11 - dir.x * 6);
      g.lineTo(tipX - dir.x * 11 + dir.y * 6, tipY - dir.y * 11 + dir.x * 6);
      g.closePath(); g.fill();
    }
    if (blockedLink) {
      const short = blockedLink.missing && blockedLink.missing[0] && blockedLink.missing[0].item
        ? `needs ${itemLabel(blockedLink.missing[0].item).replace(/^The /, '').toLowerCase()}` : 'locked';
      g.font = 'bold 11px monospace';
      const tw = g.measureText(short).width;
      g.fillStyle = 'rgba(8,7,12,.88)'; g.fillRect(px + 6, py - 16, tw + 8, 16);
      g.fillStyle = '#e0614b';
      g.fillText(short, px + 10, py - 13);
    }
  }
  // pickups
  for (const room of Object.values(world.rooms)) {
    const b = roomBox(room.id);
    if (!b) continue;
    for (const pk of room.pickups) {
      const got = res.pickups.has(pk.id);
      const px = X(b.x0 + pk.fx * (b.x1 - b.x0)), py = Y(b.y0 + pk.fy * (b.y1 - b.y0));
      g.globalAlpha = got ? 1 : 0.35;
      g.fillStyle = got ? PICK_COLOR[pk.kind] : '#8d8599';
      g.strokeStyle = '#0d0b12'; g.lineWidth = 1.5;
      g.beginPath();
      if (pk.kind === 'module') { g.arc(px, py, 7, 0, 7); }
      else if (pk.kind === 'hook') { g.moveTo(px, py - 9); g.lineTo(px + 8, py); g.lineTo(px, py + 9); g.lineTo(px - 8, py); g.closePath(); }
      else if (pk.kind === 'vessel') { g.rect(px - 6, py - 6, 12, 12); }
      else { g.moveTo(px, py - 8); g.lineTo(px + 8, py + 6); g.lineTo(px - 8, py + 6); g.closePath(); }
      g.fill(); g.stroke();
      if (pk.kind === 'vessel') { g.fillStyle = '#0d0b12'; g.font = 'bold 11px monospace'; g.textAlign = 'center'; g.fillText('+', px, py - 5); g.textAlign = 'left'; }
      g.globalAlpha = got ? 0.95 : 0.4;
      g.font = 'bold 11px monospace'; g.fillStyle = got ? '#fffbd5' : '#8d8599';
      const label = shortLabel(pk), lw = g.measureText(label).width;
      const roomRight = X(b.x1), roomBottom = Y(b.y1);
      let lx = null, ly = null;
      if (px + 11 + lw < roomRight - 4) { lx = px + 11; ly = py - 6; }
      else if (lw < (b.x1 - b.x0) * CELL - 8 && py + 16 < roomBottom - 4) { lx = Math.max(X(b.x0) + 4, Math.min(px - lw / 2, roomRight - lw - 4)); ly = py + 10; }
      if (lx !== null) {
        g.fillStyle = 'rgba(8,7,12,.82)'; g.fillRect(lx - 3, ly - 2, lw + 6, 15);
        g.fillStyle = got ? '#fffbd5' : '#8d8599';
        g.fillText(label, lx, ly);
      }
      g.globalAlpha = 1;
    }
  }
}
$('#legend').replaceChildren(
  h('span', {}, h('i', { style: 'background:#33506e' }), 'District A'),
  h('span', {}, h('i', { style: 'background:#6e4a33' }), 'District B'),
  h('span', {}, h('i', { style: 'background:#503a66' }), 'District C'),
  h('span', {}, h('i', { style: 'background:#f2e8d0' }), 'open door'),
  h('span', {}, h('i', { style: 'background:#e0614b' }), 'locked now'),
  h('span', {}, h('i', { style: 'background:#d97fd8' }), 'shutter door'),
  h('span', {}, h('i', { style: 'background:#f2c46d' }), 'gun / one-way item gate →'),
  h('span', {}, h('i', { style: 'background:#b48cd8;border-radius:50%' }), 'module'),
  h('span', {}, h('i', { style: 'background:#7fd8ff;border-radius:50%' }), 'the hook'),
  h('span', {}, 'Dim rooms and items cannot be reached with the current check.'),
);

// --- hover / click readout -------------------------------------------------------------------
function roomAt(clientX, clientY) {
  const r = cv.getBoundingClientRect();
  const cx = B.x0 - PAD + (clientX - r.left) / r.width * (B.w + PAD * 2);
  const cy = B.y0 - PAD + (clientY - r.top) / r.height * (B.h + PAD * 2);
  return roomIds.find(id => world.rooms[id].rects.some(([x, y, w, hh]) => cx >= x && cx < x + w && cy >= y && cy < y + hh)) || null;
}
function readout(id, res) {
  const box = $('#readout');
  if (!id) { box.replaceChildren(h('span', { class: 'hint' }, 'Point at a room to see its items and doors.')); return; }
  const room = world.rooms[id];
  const doorLines = room.links.map(l => `${room.id} → ${l.to}: ${linkNeedText(world, room.id, l)}`);
  box.replaceChildren(
    h('div', {}, h('b', {}, `${id} — ${room.name}`),
      h('span', { class: 'dim' }, res.rooms.has(id) ? ' · reachable in this check' : ' · NOT reachable in this check'),
      room.boss ? h('span', { class: 'errtext' }, ` · boss: ${room.boss} (doors open after the boss)`) : '',
      room.trial ? h('span', {}, ' · trial room (its gun and module appear after the trial)') : ''),
    ...(room.pickups.length ? [h('div', { style: 'margin-top:4px' }, `Items: ${room.pickups.map(p => p.label).join(', ')}`)] : []),
    ...(room.levers.length ? [h('div', {}, `Levers: ${room.levers.map(l => l.flag).join(', ')}`)] : []),
    h('div', { class: 'dim', style: 'margin-top:4px' }, doorLines.join('  ·  ')),
  );
}
cv.addEventListener('pointermove', e => {
  const id = roomAt(e.clientX, e.clientY);
  if (id !== hoverRoom) { hoverRoom = id; draw(current()); readout(id || pinnedRoom, current()); }
});
cv.addEventListener('click', e => {
  pinnedRoom = roomAt(e.clientX, e.clientY);
  draw(current()); readout(pinnedRoom, current());
});

// --- render ----------------------------------------------------------------------------------
function render() {
  const res = current();
  draw(res);
  renderLists(res);
  readout(hoverRoom || pinnedRoom, res);
  const hint = $('#modeHint');
  if (mode === 'reach') hint.textContent = `With these items: ${res.rooms.size} of ${roomIds.length} rooms reachable. Guns and modules do not open doors, so they are not part of this check.`;
}
// --- the map picker ----------------------------------------------------------------------------
// Mirrors the Room editor's map picker: the game's map first, then your separate maps by name.
const worldPick = $('#worldPick');
{
  const opts = [WORLDS.main, ...Object.values(WORLDS).filter(w => w.id !== 'main').sort((a, b) => a.name.localeCompare(b.name))];
  worldPick.replaceChildren(...opts.map(w => h('option', { value: w.id }, w.id === 'main' ? 'Map: The Unending Works (the game)' : `Map: ${w.name}`)));
  worldPick.addEventListener('change', () => buildWorld(worldPick.value));
}
function buildWorld(id) {
  worldId = WORLDS[id] ? id : 'main';
  world = worldFromGame({ world: worldId });
  finish = finishCheck(world);
  roomIds = Object.keys(world.rooms);
  pinnedRoom = null; hoverRoom = null;
  renderItemChoices();
  B = bounds(); sizeCanvas();
  worldPick.value = worldId;
  $('#worldNote').textContent = worldId === 'main' ? 'Judged from A1, finishing at the Registrar.' : `Judged from its start room ${world.start}, finishing at its Goal tile (F).`;
  renderFinish();
  syncMode();
  render();
}
buildWorld('main');
