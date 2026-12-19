// Entry fairness: an idle player who has just arrived in a room must not take damage in the
// first 2.0 s — whatever way they came in. Every shipped room is entered every way there is:
// through each door from each neighbour (at that door's entry spot, works.entrySpawn, the same
// spot entries.test.mjs and doors.test.mjs arrive at), at the room's rest point, at its wake
// point (the P spawn, where there is one), and at a lift/hatch arrival spot. The arrival is
// simulated the way entries.test.mjs does it (devEnterRoom, then idle steps) with the door /
// respawn entry grace (HEALTH.entryIframes) the real crossing grants, and nothing else: no
// input, no invulnerability beyond that. 2.0 s at the 120 Hz simulation step is 240 steps.
//
// A foe that can reach, shoot or dive onto an idle arrival inside that window is moved away
// from the entry (its spawn in the room source / authored list), never by slowing the foe or
// protecting the player. Per-room foe pins for the rooms that change live in their own tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works, REAL_ROOMS } from '../../support/works-kit.mjs';
import { TILE } from '../../support/harness.mjs';
import { DOOR_TABLE } from '../../../js/works/room-maps.js';
import { ROOMS } from '../../../js/works/rooms.js';

const SHUTTER_FLAGS = ['shutter:B1', 'shutter:C2'];
// Every room's arrivals are checked — shipped rooms, editor rooms on the main map and
// rooms of separate maps alike: an idle arrival hurt within 2.0 s is unfair wherever
// it happens (DEC-1 reversed in wave 2). A doorless room simply has no arrivals to
// enumerate; the shipped-room presence assert below stays shipped-only.
const SHIPPED_ROOMS = REAL_ROOMS.filter(id => !ROOMS[id].custom);
const STEPS = 240; // 2.0 s at STEP = 1/120 (js/config.js)

// Every way into every shipped room: { room, how, from, pt: {x, bottom} | null }.
function arrivals() {
  const out = [];
  for (const room of REAL_ROOMS) {
    const info = works.parseRoom(room);
    for (const d of DOOR_TABLE[room] || [])
      out.push({ room, how: `door ${d.side} from ${d.to}`, from: d.to, pt: works.entrySpawn(info, d.to), grace: true });
    for (const e of info.ents.filter(x => x.type === 'rest'))
      out.push({ room, how: 'rest', from: null, pt: { x: e.x, bottom: e.bottom }, grace: true });
    if (info.spawn) out.push({ room, how: 'wake', from: null, pt: info.spawn, grace: false });
    for (const e of info.ents.filter(x => x.type === 'lift' || x.type === 'hatch'))
      out.push({ room, how: `${e.type} from ${e.to}`, from: e.to, pt: { x: e.x, bottom: e.bottom }, grace: false });
  }
  return out;
}

test('entry fairness: idle arrival takes no damage for 2.0 s at any door, rest or wake', () => {
  const all = arrivals();
  assert.ok(all.length > 0, 'arrivals enumerated');
  assert.ok(SHIPPED_ROOMS.every(r => all.some(a => a.room === r)), 'every shipped room has an arrival');
  const fails = [];
  for (const a of all) {
    const tag = `${a.room} (${a.how})`;
    if (!a.pt) { fails.push(`${tag}: no entry spot (entrySpawn returned null)`); continue; }
    const s = worksSim(a.room, { grant: { flags: SHUTTER_FLAGS } });
    if (a.from && a.how.startsWith('door')) works.devEnterRoom(s.world, a.room, a.from, { flags: SHUTTER_FLAGS });
    else {
      works.devEnterRoom(s.world, a.room, null, { flags: SHUTTER_FLAGS });
      s.place(a.pt.x, a.pt.bottom);
      s.p.grounded = false;
    }
    s.run.dev = false;
    if (a.grace) s.p.iframeT = Math.max(s.p.iframeT || 0, works.HEALTH.entryIframes);
    const hp0 = s.run.hp;
    let hitAt = -1;
    for (let i = 0; i < STEPS; i++) {
      s.step(1);
      if (s.run.hp < hp0) { hitAt = i + 1; break; }
      if (s.run.roomId !== a.room) { fails.push(`${tag}: left the room for ${s.run.roomId} without taking damage (bounced back?)`); hitAt = -2; break; }
    }
    if (hitAt > 0) fails.push(`${tag} at tile ${Math.floor(a.pt.x / TILE)},${Math.floor((a.pt.bottom - 1) / TILE)}: idle arrival hurt after ${hitAt} steps (${(hitAt / 120).toFixed(2)} s), hp ${hp0} -> ${s.run.hp}`);
  }
  assert.deepEqual(fails, [], `unfair arrivals:\n${fails.join('\n')}`);
});
