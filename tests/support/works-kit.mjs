// Shared kit for the Works rule tests (tests/works/**/*.test.mjs). Not a test file itself.
//
// Anchored foes and "inside solid" soak checks (GAMEPLAY-5): anchored entities are placed by
// their owners and never moveBody'd. Most are airborne (turrets, sentries, boss cores). A few
// boss bodies (wm_body in A13, mt_body in B13) are deliberately centred on the floor line, so
// their rect straddles solid floor tiles; their kind definition carries `straddlesFloor: true`
// (copied to `e.straddlesFloor`). A generic no-foe-inside-solid invariant must exempt
// `e.anchored` (or, more narrowly, `e.straddlesFloor`) parts.
//
// Flat test rooms are injected into the Works room tables (ROOMS + RECTS) before js/works/run.js
// is imported, so the rule tests never depend on the designers' room geometry. Their ids start
// with 'Z' and are not in ROOM_ORDER, so a save never keeps a rest in them (the save validator
// only knows real rooms); save tests use real rooms through devEnterRoom.
import assert from 'node:assert/strict';
import { makeSim, STEP, TILE } from './harness.mjs';
import { ROOMS, ROOM_ORDER } from '../../js/works/rooms.js';
import { RECTS } from '../../js/works/world/layout.js';

const W = 60, H = 17;
function blank() {
  const rows = [];
  for (let r = 0; r < H; r++) rows.push(r === 0 || r === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`);
  return rows.map(l => l.split(''));
}
const put = (g, c, r, ch) => { g[r][c] = ch; };
const done = g => g.map(r => r.join(''));

// ZF: flat floor (row 16), rest at col 6, nothing else. Feet row 15.
// ZH: hazards: spikes at cols 20..22, slag pool cols 30..33 (floor row), a pit at cols 42..45.
//     A raised stone block at cols 12..14 (rows 12..15) and a tall pillar at col 52 (rows 3..15)
//     for the Hook. A salvager far right at col 56 for contact hits.
// ZP: pickups: pistol at col 20, sniper at col 26, the ring module at col 32, the hook at col 38,
//     rest at col 6.
// ZE: one salvager at col 30 (contact foe), rest at col 6.
// ZB: a boss arena (fake boss 'zboss'), gate tiles at col 8, spikes at cols 13..16 and 30..31.
const rooms = {};
{
  const g = blank(); put(g, 6, 15, 'r'); put(g, 4, 15, 'P'); rooms.ZF = { map: done(g) };
}
{
  const g = blank();
  put(g, 4, 15, 'P'); put(g, 6, 15, 'r');
  for (let c = 20; c <= 22; c++) put(g, c, 15, '^');
  for (let c = 30; c <= 33; c++) put(g, c, 16, '~');
  for (let c = 42; c <= 45; c++) put(g, c, 16, '.');
  for (let c = 12; c <= 14; c++) for (let r = 12; r <= 15; r++) put(g, c, r, '#');
  for (let r = 3; r <= 15; r++) put(g, 52, r, '#');
  put(g, 56, 15, 'c');
  rooms.ZH = { map: done(g) };
}
{
  const g = blank();
  put(g, 4, 15, 'P'); put(g, 6, 15, 'r');
  put(g, 20, 15, 'g'); put(g, 26, 15, 'g'); put(g, 32, 15, 'm'); put(g, 38, 15, 'k');
  rooms.ZP = { map: done(g), params: { g: ['pistol', 'sniper'], m: ['ring'] } };
}
{
  const g = blank(); put(g, 4, 15, 'P'); put(g, 6, 15, 'r'); put(g, 30, 15, 'c'); rooms.ZE = { map: done(g) };
}
{
  const g = blank();
  put(g, 4, 15, 'P');
  for (let r = 1; r <= 15; r++) put(g, 8, r, 'G');
  for (let c = 30; c <= 31; c++) put(g, c, 15, '^');
  for (let c = 13; c <= 16; c++) put(g, c, 15, '^');
  put(g, 40, 8, 'K');
  rooms.ZB = { map: done(g), boss: 'zboss' };
}
let cell = 40;
for (const [id, def] of Object.entries(rooms)) {
  ROOMS[id] = { name: `Test ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', ...def };
  RECTS[id] = [[cell, 40, 2, 1]];
  cell += 3;
}
export const TEST_ROOMS = Object.keys(rooms);
export const REAL_ROOMS = ROOM_ORDER.filter(id => !id.startsWith('Z'));

// A room test names the doors that room is built around. Other rooms may add doors to it later
// (a new side room off A7, say), so extra doors are allowed here; they are never unchecked, because
// works/world/doors.test.mjs checks every door in the table (real room, one door back, same world span).
export function assertDoorsInclude(s, room, want) {
  const have = s.world.works.info.doors.map(d => d.to);
  for (const to of want) assert.ok(have.includes(to), `${room} has a door to ${to} (its doors: ${have.join(', ')})`);
}

export const works = await import('../../js/works/run.js');
export const hookMod = await import('../../js/works/abilities/hook.js');
export const saveMod = await import('../../js/works/save.js');
export const analytics = await import('../../js/works/playdata/analytics.js');
export const modules = await import('../../js/works/abilities/modules.js');
export const bosses = await import('../../js/works/bosses/registry.js');

export const col = c => c * TILE + TILE / 2;
export const FEET = 16 * TILE; // feet y on the floor row of the test rooms

// A Works sim in a room. `dev` keeps the run's developer flag (no saving); by default the flag is
// cleared after devEnterRoom so the rules that persist are exercised like a normal run.
export function worksSim(room = 'ZF', { grant = null, save = true, mode = 'new' } = {}) {
  const s = makeSim('flat');
  works.startWorks(s.world, mode, { skipScene: true });
  if (room) {
    works.devEnterRoom(s.world, room, null, grant);
    if (save) { s.world.works.dev = false; s.world.works.flags.delete('dev'); }
  }
  s.run = s.world.works;
  s.at = (c, bottom = FEET) => { s.place(col(c), bottom); s.p.grounded = false; s.step(2); };
  // Steps until no fade / ui blocks the simulation.
  s.idle = (max = 240) => s.until(x => !x.world.works.fade, max);
  return s;
}

// The browser's frame loop (js/main.js frame()): real frame time into an accumulator, clamped
// at MAX_FRAME, drained in fixed STEP steps. `frames` are frame durations in seconds; `onStep(i)`
// runs before each simulation step (input scripted by step index, like tools/capture/framerate.mjs).
export const MAX_FRAME = 0.1;
export function runFrames(sim, frames, onStep, onFrame) {
  let acc = 0, steps = 0;
  for (const f of frames) {
    acc += Math.min(MAX_FRAME, f);
    if (onFrame) onFrame(steps);
    while (acc >= STEP) {
      if (onStep) onStep(steps);
      sim.step(1);
      acc -= STEP;
      steps++;
    }
  }
  return steps;
}

// A storage spy around the harness FakeStorage: records every write, remove and clear.
export function spyStorage() {
  const s = globalThis.localStorage, log = { set: [], remove: [], clear: 0 };
  const set = s.setItem.bind(s), rem = s.removeItem.bind(s), clr = s.clear.bind(s);
  s.setItem = (k, v) => { log.set.push(k); set(k, v); };
  s.removeItem = k => { log.remove.push(k); rem(k); };
  s.clear = () => { log.clear++; clr(); };
  log.restore = () => { s.setItem = set; s.removeItem = rem; s.clear = clr; };
  return log;
}
