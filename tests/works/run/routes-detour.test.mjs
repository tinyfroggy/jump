// After a death in C5 the bot respawns at its C2 rest and must detour back to C5.
// The shortest door path C2>C7>C5 is sealed by the shutter:C2 door (its lever is in C7
// itself), so the detour planner must not pick it: it has to go back the way it came,
// C2>C3>C4>C5, and retry C5>C7 at full health instead of spinning on "no plan".
import test from 'node:test';
import assert from 'node:assert/strict';
import { runRoute, ROUTE_PLANS, roomStep } from '../../../tools/works/routes.mjs';

test('runRoute: a death in C5 detours back via C3/C4 (not the sealed C7 shutter) and reaches C7', async () => {
  const G = ROUTE_PLANS['C-first'].goals;
  const goals = G.slice(0, G.indexOf('C5>C7') + 1);
  const { trace } = await runRoute(goals, { fightBoss: null });
  assert.deepEqual(trace.skipped || [], [], `no goal is skipped (got ${trace.skipped})`);
  assert.equal(trace.result, 'reached', `C5>C7 is reached (${trace.result})`);
  assert.equal(trace.final.room, 'C7', 'standing in C7 after C5>C7');
});

// The detour planner itself: a sealed shutter door is not a way back, a blacklisted exit is
// not a way back, and once the shutter flag is held the short way through it wins again.
test('roomStep: detours avoid sealed shutters and blacklisted exits, prefer traversed exits', async () => {
  await runRoute(['A1>A2'], { fightBoss: null }); // initialises the room parser roomStep uses
  const known = { visited: new Set(['A2', 'A3', 'A4', 'A5', 'A7', 'B1', 'B2', 'B4', 'B5', 'B8', 'C1', 'C2', 'C3', 'C4', 'C5', 'C7']) };
  assert.equal(roomStep('C2', 'C5', { ...known, flags: new Set(), done: new Set(['C2>C3', 'C3>C4', 'C4>C5']) }), 'C3',
    'C2->C5 goes via C3 while shutter:C2 is sealed (not via C7)');
  assert.equal(roomStep('C2', 'C5', { ...known, flags: new Set(['shutter:C2']), done: new Set(['C2>C7', 'C7>C5', 'C2>C3', 'C3>C4', 'C4>C5']) }), 'C7',
    'with shutter:C2 held, the two-door way via C7 wins');
  assert.notEqual(roomStep('A2', 'B4', { ...known, flags: new Set(), bad: new Map([['A2>B5', 0]]), done: new Set() }), 'B5',
    'an exit blacklisted at the current flag count is not chosen');
  assert.equal(roomStep('A2', 'B4', { ...known, flags: new Set(['ladder:A2']), bad: new Map([['A2>B5', 0]]), done: new Set() }), 'B5',
    'the blacklist expires once flags change (the ladder lever may have opened it)');
});

// B-first reaches B1 at low health (veil orb in A5) and the B1 floor is guarded by a piston
// (5 hp), a tracker and an eye shooting orbs. A sword-only pass dies at the bottom of the
// shaft five times without ever climbing; with its pistol (3 damage a shot) the bot shoots
// the foes blocking its path, like a player, and climbs to the B2 door.
test('runRoute: B-first shoots the B1 floor guards with the pistol and climbs to B2', async () => {
  const G = ROUTE_PLANS['B-first'].goals;
  const goals = G.slice(0, G.indexOf('B1>B2') + 1);
  const { trace } = await runRoute(goals, { fightBoss: null });
  assert.deepEqual(trace.skipped || [], [], `no goal is skipped (got ${trace.skipped})`);
  assert.equal(trace.result, 'reached', `B1>B2 is reached (${trace.result})`);
  assert.equal(trace.final.room, 'B2', 'standing in B2 after B1>B2');
});
