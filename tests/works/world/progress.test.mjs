// Progress page logic (js/works/world/progress.js): door-and-lock reachability on the shipped
// world, built from the game's own tables (ROOMS, DOOR_TABLE, RECTS).
//
// The hook gates asserted below are the named bypasses in tools/works/reach.mjs (tableD,
// comfortable tier): sword, pistol and all-guns fail C3->C4, A2->B5 without the B5 lever,
// C1->C4 without the C4 lever and reaching the A8 sniper; only the hook passes. The same
// analyzer's leaveCheck shows leaving C6 for C5/C7/C9 also needs the hook comfortably,
// while every other shipped door exit is sword-easy. Note what this does NOT claim:
// the shipped game can also be finished without the hook, via the B-first pistol route
// (reach.mjs tableC, asserted in works/world/reach.test.mjs), so removing the hook pickup
// blocks the hook doors and the rooms behind them (C9, the A8 pickups) and names the
// hook, but the final boss stays reachable. A synthetic world where the hook gate is
// the only way on asserts the full stuck wording.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worldFromGame, analyze, finishCheck } from '../../../js/works/world/progress.js';
import { ROOMS, ROOM_ORDER } from '../../../js/works/rooms.js';
import { customRoomIds } from '../../../js/works/custom/custom.js';

// The shipped world only, as these tests say: a beginner's own rooms join the main-map model
// (worldFromGame), and an unlinked or hook-gated one of theirs must not red the shipped game's
// reachability assertions (V6-beginner-1 family). Their rooms are judged by the per-map model
// tests in tests/editor/rooms-world.test.mjs.
const shipped = (() => {
  const world = worldFromGame();
  const own = new Set(customRoomIds());
  if (!own.size) return world;
  world.rooms = Object.fromEntries(Object.entries(world.rooms).filter(([id]) => !own.has(id)));
  for (const room of Object.values(world.rooms)) room.links = (room.links || []).filter(l => !own.has(l.to));
  return world;
})();
// The expected shipped universe, derived independently of the model under test (from the
// game's own room tables, not from worldFromGame or the filter above): if the filter (or
// worldFromGame) ever drops a shipped room, the sizes and reachable sets below are measured
// against this list and go red, instead of agreeing with the model about the smaller world.
const EXPECTED_SHIPPED = ROOM_ORDER.filter(id => !ROOMS[id].custom);
const ALL_ROOMS = EXPECTED_SHIPPED;

test('progress: the shipped model holds exactly the shipped rooms', () => {
  assert.deepEqual(Object.keys(shipped.rooms).sort(), [...EXPECTED_SHIPPED].sort());
});

test('progress: the shipped game can be finished, collecting everything', () => {
  const r = finishCheck(shipped);
  assert.equal(r.finishable, true, `stuck: ${r.stuck.join('; ')} warnings: ${r.warnings.join('; ')}`);
  assert.deepEqual(r.unreachableRooms, []);
  assert.deepEqual(r.unreachableItems, []);
  assert.equal(r.rooms.size, ALL_ROOMS.length);
  for (const item of ['hook', 'pistol', 'machinegun', 'rpg', 'sniper']) assert.ok(r.items.has(item), `walk should collect ${item}`);
  for (const m of ['ring', 'sense', 'gunjam', 'edge', 'plate', 'haste']) assert.ok(r.items.has(m), `walk should collect module ${m}`);
});

test('progress: removing the hook pickup blocks the hook doors and names the hook', () => {
  const world = JSON.parse(JSON.stringify(shipped));
  world.rooms.C3.pickups = world.rooms.C3.pickups.filter(p => p.kind !== 'hook');
  const r = finishCheck(world);
  // The hook doors are shut, and the warnings say why, naming the hook.
  const blocked = r.blockedDoors.map(b => `${b.from}>${b.to}`);
  assert.ok(blocked.includes('C3>C4'), `C3->C4 should be blocked, got ${blocked.join(' ')}`);
  assert.ok(blocked.includes('C6>C9'), `C6->C9 should be blocked, got ${blocked.join(' ')}`);
  assert.ok(r.warnings.some(w => w.includes('C3 → C4') && w.includes('hook')), `warnings should name the hook for C3->C4: ${r.warnings.join('; ')}`);
  // What only the hook opens is now unreachable: the Clerk's room and the A8 pickups.
  assert.deepEqual(r.unreachableRooms, ['C9']);
  assert.deepEqual(r.unreachableItems.map(u => `${u.label}@${u.room}`).sort(), ['Sniper@A8', 'Survey Lens@A8']);
  // But the end itself is still reachable without the hook: the B-first pistol route
  // (tools/works/reach.mjs tableC) finishes the game. The A2->B5 and C1->C4 doors are
  // in fact open again by then, because reaching B5/C4 on that route pulls the ladder
  // levers those doors accept as the alternative.
  assert.equal(r.finishable, true, 'shipped game finishes without the hook via the B route');
  assert.ok(r.flags.has('ladder:A2') && r.flags.has('ladder:C1'));
});

test('progress: reachable sets for fixed item sets', () => {
  const sword = analyze(shipped, { items: ['sword'] });
  assert.ok(sword.rooms.has('C8'), 'sword alone reaches the final hall (door level)');
  assert.ok(!sword.rooms.has('C9'), 'C9 needs the hook (C6->C9 gate)');
  assert.ok(sword.rooms.has('C6'), 'C6 itself is reached without the hook');
  assert.deepEqual(ALL_ROOMS.filter(id => !sword.rooms.has(id)), ['C9'], 'the sword alone reaches every room but C9');
  const hooked = analyze(shipped, { items: ['sword', 'hook'] });
  assert.equal(hooked.rooms.size, ALL_ROOMS.length, 'sword and hook reach every room');
  assert.ok(hooked.rooms.has('C9'));
  // Guns and modules open no doors in the door model (they help with jumps and fights):
  // carrying them changes no room set, and pickups touched are not used in this mode.
  const all = analyze(shipped, { items: ['sword', 'hook', 'pistol', 'machinegun', 'rpg', 'sniper', 'ring', 'sense', 'gunjam', 'edge', 'plate', 'haste'] });
  assert.deepEqual([...all.rooms].sort(), [...hooked.rooms].sort());
  const modulesOnly = analyze(shipped, { items: ['sword', 'ring', 'plate'] });
  assert.deepEqual([...modulesOnly.rooms].sort(), [...sword.rooms].sort());
  // The A8 pickups are touched only with the hook in hand.
  assert.ok(!sword.pickups.has('gun:sniper') && !sword.pickups.has('module:sense'));
  assert.ok(hooked.pickups.has('gun:sniper') && hooked.pickups.has('module:sense'));
  // Fixed-set mode never spends a pickup it merely touches: sword-only does not gain the hook.
  assert.ok(!sword.items.has('hook'));
});

// A tiny world where the hook gate is the only way to the final room.
function tinyWorld(withHookPickup) {
  const room = (id, extra = {}) => ({ id, name: id, district: id[0], rects: [[0, 0, 1, 1]], boss: null, trial: false, cond: {}, pickups: [], levers: [], links: [], ...extra });
  const link = (to, extra = {}) => ({ to, kind: 'door', ...extra });
  return {
    start: 'A1', finalRoom: 'D4',
    rooms: {
      A1: room('A1', { links: [link('B2')] }),
      B2: room('B2', {
        pickups: withHookPickup ? [{ id: 'hook', kind: 'hook', item: 'hook', label: 'The hook' }] : [],
        links: [link('A1'), link('D4', { needsAny: [{ item: 'hook' }] })],
      }),
      D4: room('D4', { boss: 'registrar', links: [link('B2')] }),
    },
  };
}

test('progress: a sole hook gate with no hook pickup is stuck and names the hook', () => {
  const r = finishCheck(tinyWorld(false));
  assert.equal(r.finishable, false);
  assert.ok(r.stuck.some(s => s.includes('hook') && s.includes('B2 → D4')), `stuck should name the hook: ${r.stuck.join('; ')}`);
  assert.equal(finishCheck(tinyWorld(true)).finishable, true);
});

test('progress: C6 back-outs are open with the sword, the way on needs the hook', () => {
  // Physics facts (tools/works/reach.mjs leaveCheck, comfortable tier; pinned in
  // works/world/reach.test.mjs): entering C6 from C5/C7/C9 with the sword alone, the
  // only way out is back the way you came; with the hook, all three exits open.
  // The door model must not report C6->C5 / C6->C7 as hook-blocked for a sword-only
  // player who reached C6 (each is somebody's way back out), while C6->C9 stays gated.
  for (const items of [['sword'], ['sword', 'pistol'], ['sword', 'pistol', 'machinegun', 'rpg', 'sniper']]) {
    const r = analyze(shipped, { items });
    assert.ok(r.rooms.has('C6'), `C6 reached with ${items.join('+')}`);
    const blocked = r.blockedDoors.map(b => `${b.from}>${b.to}`);
    assert.ok(!blocked.includes('C6>C5'), `C6->C5 is a back-out, not hook-blocked (${items.join('+')}): ${blocked.join(' ')}`);
    assert.ok(!blocked.includes('C6>C7'), `C6->C7 is a back-out, not hook-blocked (${items.join('+')}): ${blocked.join(' ')}`);
    assert.ok(blocked.includes('C6>C9'), `C6->C9 (the clerk) needs the hook (${items.join('+')}): ${blocked.join(' ')}`);
  }
  const hooked = analyze(shipped, { items: ['sword', 'hook'] });
  assert.ok(!hooked.blockedDoors.some(b => b.from === 'C6'), 'with the hook no C6 exit is blocked');
});

test('progress: a backOut need opens only back the way the room was entered', () => {
  // Synthetic per-entrance room modelled on C6: X entered from A, so X->A is open with
  // the sword (back-out) while X->B needs the hook; entered from B instead, X->B opens
  // and X->A is the gated one. The shipped world reaches X both ways, so neither shows
  // blocked there; here each world reaches it only one way.
  const mk = entry => ({
    start: 'A1', finalRoom: 'Z9',
    rooms: {
      A1: { id: 'A1', name: 'A1', district: 'A', rects: [], boss: null, trial: false, cond: {}, pickups: [], levers: [], links: [{ to: 'X1', kind: 'door' }] },
      X1: {
        id: 'X1', name: 'X1', district: 'A', rects: [], boss: null, trial: false, cond: {}, pickups: [], levers: [],
        links: [
          { to: 'A1', kind: 'door', needsAny: [{ item: 'hook', backOut: true }] },
          { to: 'B2', kind: 'door', needsAny: [{ item: 'hook', backOut: true }] },
          { to: 'Z9', kind: 'door', needsAny: [{ item: 'hook', backOut: true }] },
        ],
      },
      B2: { id: 'B2', name: 'B2', district: 'A', rects: [], boss: null, trial: false, cond: {}, pickups: [], levers: [], links: entry === 'B2' ? [{ to: 'X1', kind: 'door' }] : [] },
      Z9: { id: 'Z9', name: 'Z9', district: 'A', rects: [], boss: 'registrar', trial: false, cond: {}, pickups: [], levers: [], links: [] },
    },
  });
  const fromA = analyze(mk('A1'), { items: ['sword'] });
  assert.ok(fromA.rooms.has('X1'));
  assert.ok(!fromA.blockedDoors.some(b => b.from === 'X1' && b.to === 'A1'), 'back out to A1 is open');
  assert.ok(fromA.blockedDoors.some(b => b.from === 'X1' && b.to === 'B2'), 'onward to B2 needs the hook');
  if (fromA.rooms.has('B2')) { /* B2 is only linked from somewhere reachable through X1 */ }
  const worldFromB = mk('B2');
  worldFromB.rooms.A1.links = [];
  worldFromB.start = 'B2';
  const fromB = analyze(worldFromB, { items: ['sword'] });
  assert.ok(fromB.rooms.has('X1'));
  assert.ok(!fromB.blockedDoors.some(b => b.from === 'X1' && b.to === 'B2'), 'back out to B2 is open');
  assert.ok(fromB.blockedDoors.some(b => b.from === 'X1' && b.to === 'A1'), 'onward to A1 needs the hook');
});

test('progress: shutter, lift and lever flags gate their links', () => {
  const room = (id, extra = {}) => ({ id, name: id, district: 'A', rects: [[0, 0, 1, 1]], boss: null, trial: false, cond: {}, pickups: [], levers: [], links: [], ...extra });
  const world = {
    start: 'A1', finalRoom: 'C8',
    rooms: {
      A1: room('A1', { links: [{ to: 'B2', kind: 'door', shutterFlag: 'shutter:B1' }, { to: 'C8', kind: 'lift' }] }),
      B2: room('B2', { levers: [{ flag: 'shutter:B1' }, { flag: 'lift:C7' }], links: [{ to: 'A1', kind: 'door', shutterFlag: 'shutter:B1' }] }),
      C8: room('C8', { boss: 'registrar', links: [{ to: 'A1', kind: 'lift' }] }),
    },
  };
  const r = analyze(world, { items: ['sword'] });
  // B2 is behind the shutter its own lever opens, so from A1 alone nothing opens:
  // the lever is on the far side in this synthetic world.
  assert.ok(!r.rooms.has('B2') && !r.rooms.has('C8'));
  assert.ok(r.blockedDoors.some(b => b.from === 'A1' && b.to === 'B2'));
  assert.ok(r.blockedDoors.some(b => b.from === 'A1' && b.to === 'C8'));
  // Reach B2 by an open door and both flags appear, opening the shutter and the lift.
  world.rooms.A1.links.push({ to: 'B2', kind: 'door', id: 'open-way' });
  const r2 = analyze(world, { items: ['sword'] });
  assert.ok(r2.rooms.has('B2') && r2.rooms.has('C8'));
  assert.ok(r2.flags.has('shutter:B1') && r2.flags.has('lift:C7'));
});
