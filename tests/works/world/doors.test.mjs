// The Unending Works: door connectivity (js/works/room-maps.js DOOR_TABLE) and real crossings.
// Only the door table and the opening tiles are used, never the designers' interior geometry:
// the player is placed just inside each opening and driven through it with real input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, REAL_ROOMS } from '../../support/works-kit.mjs';
import { TILE } from '../../support/harness.mjs';
import { DOOR_TABLE, DOORS } from '../../../js/works/room-maps.js';
import { roomBox } from '../../../js/works/world/layout.js';
import { ROOMS } from '../../../js/works/rooms.js';

const OPP = { L: 'R', R: 'L', T: 'B', B: 'T' };
// World line (tile index of the boundary) and world span of a door.
function worldDoor(room, d) {
  const b = roomBox(room), vert = d.side === 'L' || d.side === 'R';
  const line = vert ? b.ox + d.wall + (d.side === 'R' ? 1 : 0) : b.oy + d.wall + (d.side === 'B' ? 1 : 0);
  const off = vert ? b.oy : b.ox;
  return { line, a: d.a + off, b: d.b + off, vert };
}
const allDoors = () => REAL_ROOMS.flatMap(room => (DOOR_TABLE[room] || []).map(d => ({ room, d })));
const SHUTTER_FLAGS = ['shutter:B1', 'shutter:C2'];

test('doors: every room has doors and every door pairs with one back (same world span)', () => {
  // Every shipped room has a door. Your own rooms may be doorless works in progress (a
  // duplicated room starts with no doors until it is placed and connected), so the
  // pairing check below — every door that exists pairs with one back — is the rule for
  // them, and it applies to shipped and editor-made rooms alike.
  for (const room of REAL_ROOMS.filter(id => !ROOMS[id].custom)) assert.ok((DOOR_TABLE[room] || []).length > 0, `${room} has a door`);
  for (const { room, d } of allDoors()) {
    assert.ok(REAL_ROOMS.includes(d.to), `${room} -> ${d.to} is a real room`);
    const back = (DOOR_TABLE[d.to] || []).filter(x => x.to === room);
    assert.equal(back.length, 1, `${d.to} has exactly one door back to ${room}`);
    const e = back[0];
    assert.equal(e.side, OPP[d.side], `${room}>${d.to}: opposite sides`);
    assert.equal(e.shutter, d.shutter, `${room}>${d.to}: same shutter`);
    const w1 = worldDoor(room, d), w2 = worldDoor(d.to, e);
    assert.deepEqual(w1, w2, `${room}>${d.to}: same world line and span`);
    assert.ok(d.b - d.a >= 2, `${room}>${d.to}: opening is at least 3 tiles`);
  }
  // DOORS (the contract list) and the table agree, both directions.
  for (const [a, b] of DOORS) {
    assert.ok(DOOR_TABLE[a].some(d => d.to === b) && DOOR_TABLE[b].some(d => d.to === a), `${a}-${b}`);
  }
  assert.equal(allDoors().length, DOORS.length * 2);
});

test('doors: the lift (A7-C7) and the arch hatch (B3-C3) pair both ways', () => {
  const ent = (room, type) => works.parseRoom(room).ents.filter(e => e.type === type);
  assert.deepEqual(ent('A7', 'lift').map(e => e.to), ['C7']);
  assert.deepEqual(ent('C7', 'lift').map(e => e.to), ['A7']);
  assert.deepEqual(ent('B3', 'hatch').map(e => e.to), ['C3']);
  assert.deepEqual(ent('C3', 'hatch').map(e => e.to), ['B3']);
});

// Places the player just inside the opening of door `d` in `room` and drives through it.
function cross(room, d, { hook = false } = {}) {
  const s = worksSim(room, { grant: { flags: SHUTTER_FLAGS, hook } });
  works.devEnterRoom(s.world, room, d.to, { flags: SHUTTER_FLAGS });
  s.run.dev = false;
  const mid = (d.a + d.b + 1) / 2 * TILE, ob = roomBox(room);
  let n = -1, last = null;
  // Remembers the player's world centre on the last step spent in `room` (crossing check).
  const left = x => {
    if (x.run.roomId !== room) return true;
    const c = x.center();
    last = { x: c.x + ob.ox * TILE, y: c.y + ob.oy * TILE };
    return false;
  };
  if (d.side === 'L' || d.side === 'R') {
    const c = d.side === 'R' ? d.wall - 1 : d.wall + 1;
    s.place(c * TILE + TILE / 2, (d.b + 1) * TILE);
        s.input.hold(d.side === 'R' ? 'right' : 'left');
    n = s.until(left, 240);
    s.input.release(d.side === 'R' ? 'right' : 'left');
  } else if (d.side === 'B') {
    s.place(mid, d.wall * TILE);
        n = s.until(left, 240);
  } else {
    // Under a ceiling opening: an air jump (always owned) up through it.
    s.place(mid, (d.wall + 3) * TILE);
    s.p.grounded = false;
        s.input.hold('jump');
    n = s.until(left, 120);
    s.input.release('jump');
  }
  return { s, n, last };
}

test('doors: walking through any door lands inside the neighbour, at the matching opening', () => {
  const fails = [];
  for (const { room, d } of allDoors()) {
    const { s, n, last } = cross(room, d);
    const tag = `${room} -> ${d.to} (${d.side})`;
    if (n < 0) { fails.push(`${tag}: did not cross (still in ${s.run.roomId})`); continue; }
    if (s.run.roomId !== d.to) { fails.push(`${tag}: arrived in ${s.run.roomId}`); continue; }
    const p = s.p, lv = s.world.level, nb = roomBox(d.to);
    if (lv.rectHitsSolid(p.x, p.y, p.w, p.h)) fails.push(`${tag}: inside rock at ${p.x | 0},${p.y | 0}`);
    if (p.x < 0 || p.y + p.h < 0 || p.x + p.w > lv.width || p.y > lv.height) fails.push(`${tag}: outside the room`);
    // World-aligned arrival: within 2 tiles of the last position before the crossing (no teleport).
    // Exception: an upward crossing (destination side B) arrives on the entry ledge beside the
    // hole (entrySpawn, the spot the run already records as run.entry), because the pop over
    // the hole cannot reach it unsteered and the player falls straight back through.
    const e = DOOR_TABLE[d.to].find(x => x.to === room), vert = e.side === 'L' || e.side === 'R';
    if (e.side === 'B') {
      const sp = s.run.entry;
      const atLedge = sp && Math.hypot(p.x + p.w / 2 - sp.x, p.y + p.h - sp.bottom) <= TILE;
      if (!atLedge) fails.push(`${tag}: upward arrival not on the entry ledge beside the hole`);
    } else {
      const wx = p.x + p.w / 2 + nb.ox * TILE, wy = p.y + p.h / 2 + nb.oy * TILE;
      const jump = Math.hypot(wx - last.x, wy - last.y);
      if (jump > 2 * TILE) fails.push(`${tag}: arrived ${jump | 0}px away from where it left`);
      // At the matching opening of the neighbour.
      const along = vert ? (p.y + p.h) / TILE : (p.x + p.w / 2) / TILE;
      if (along < e.a - 1 || along > e.b + 2) fails.push(`${tag}: ${along.toFixed(1)} outside the opening ${e.a}..${e.b}`);
    }
    // Not bounced straight back: 90 steps later (no input) still in the neighbour. The old
    // 8-step wait missed the fall back through the hole, which happens at ~42 steps.
    s.step(90);
    if (s.run.roomId !== d.to) fails.push(`${tag}: bounced back to ${s.run.roomId}`);
    if (!s.run.visited.has(d.to)) fails.push(`${tag}: neighbour not marked visited`);
  }
  assert.deepEqual(fails, []);
});

test('doors: a door never refreshes a spent Hook, and it keeps the run state', () => {
  const { room, d } = allDoors().find(x => x.d.side === 'R');
  const s0 = worksSim(room, { grant: { hook: true, guns: ['pistol'] } });
  const H = s0.run.hook;
  works.devEnterRoom(s0.world, room, d.to, { hook: true, guns: ['pistol'] });
  s0.run.dev = false;
  s0.place((d.wall - 1) * TILE + TILE / 2, (d.b + 1) * TILE);
  H.spent = 1; H.spentSeq = H.landSeq + 100; // spent in this airborne chain
  s0.run.hp = 2;
  s0.input.hold('right');
  s0.until(x => x.run.roomId !== room, 240);
  s0.input.release('right');
  assert.equal(s0.run.roomId, d.to);
  assert.equal(H.spent, 1, 'the door did not refund the latch');
  assert.equal(s0.run.hp, 2, 'no heal through a door');
  assert.deepEqual(s0.world.arsenal.slots.map(w => w.id), ['pistol']);
  assert.ok(s0.p.iframeT > 0, 'short entry grace');
});

test('doors: shutters stay rock until opened from their side', () => {
  for (const [room, flag] of [['B1', 'shutter:B1'], ['C2', 'shutter:C2']]) {
    const info = works.parseRoom(room);
    if (!info.def.map.some(l => l.includes('H'))) continue; // shutter drawn in the neighbour only
    const closed = works.liveMap(info, new Set()), open = works.liveMap(info, new Set([flag]));
    assert.ok(closed.join('').split('#').length > open.join('').split('#').length, `${room}: the shutter opens with ${flag}`);
    assert.ok(!closed.join('').includes('H') && !open.join('').includes('H'));
  }
  assert.ok(ROOMS.B8.cond.H === 'shutter:B1' && ROOMS.C7.cond.H === 'shutter:C2');
});
