// After a death in C5 the bot respawns at its C2 rest and must detour back to C5.
// The shortest door path C2>C7>C5 is sealed by the shutter:C2 door (its lever is in C7
// itself), so the detour planner must not pick it: it has to go back the way it came,
// C2>C3>C4>C5, and retry C5>C7 at full health instead of spinning on "no plan".
import test from 'node:test';
import assert from 'node:assert/strict';
import { runRoute, ROUTE_PLANS, roomStep, MAX_GOAL_DEATHS } from '../../../tools/works/routes.mjs';

const assertGoalDeaths = trace => {
  for (const g of trace.goals) assert.ok((g.deaths || 0) <= MAX_GOAL_DEATHS,
    `${g.goal} used ${g.deaths} deaths (pre-r1 per-goal cap is ${MAX_GOAL_DEATHS + 1} attempts / ${MAX_GOAL_DEATHS} deaths)`);
};

test('runRoute: a death in C5 detours back via C3/C4 (not the sealed C7 shutter) and reaches C7', async () => {
  const G = ROUTE_PLANS['C-first'].goals;
  const goals = G.slice(0, G.indexOf('C5>C7') + 1);
  const { trace } = await runRoute(goals, { fightBoss: null });
  assert.deepEqual(trace.skipped || [], [], `no goal is skipped (got ${trace.skipped})`);
  assert.equal(trace.result, 'reached', `C5>C7 is reached (${trace.result})`);
  assert.equal(trace.final.room, 'C7', 'standing in C7 after C5>C7');
  assertGoalDeaths(trace);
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
  // RB-2: one death in the B5 shaft outweighs the doors it saves, and a death after entering
  // C4 from below (C1>C4) reroutes the detour to the other door into C4 (via C2/C3).
  const rb2 = { visited: new Set(['A1', 'A2', 'A3', 'A5', 'A7', 'B1', 'B2', 'B3', 'B5', 'C3', 'C4', 'C5']),
    done: new Set(['A1>A2', 'A2>A3', 'A2>B5', 'A3>A5', 'A5>A7', 'A7>B1', 'B1>B2', 'B2>B3', 'B3>C3', 'C3>C4', 'C4>C5']), flags: new Set() };
  assert.equal(roomStep('A2', 'C5', { ...rb2, deathRooms: new Map() }), 'B5', 'with no deaths the B5 shaft is the short way');
  assert.equal(roomStep('A2', 'C5', { ...rb2, deathRooms: new Map([['B5', 1]]) }), 'A3',
    'one death in B5 and A2->C5 goes via A3 (the C route), not the shaft again');
  assert.equal(roomStep('C1', 'C5', { ...rb2, visited: new Set([...rb2.visited, 'C1', 'C2']) }), 'C4',
    'with no deaths C1->C5 uses the direct C1>C4 door');
  assert.equal(roomStep('C1', 'C5', { ...rb2, visited: new Set([...rb2.visited, 'C1', 'C2']), deathExits: new Map([['C1>C4', 1]]) }), 'C2',
    'a death after entering C4 by C1>C4 reroutes C1->C5 via C2 (the other door into C4)');
});

// RB-2: after the campaign-3 game fixes (swept corner shots, a salvager that patrols instead of
// freezing at its wall), B-first's B2 crossing ends with the bot knocked onto the B2 spike strip
// at 141,15. That feet cell is not a planner node (spikes are no footing), so planPath found no
// plan from there and the run gave up ("no plan in B2 at 141,15 for B2>B4") even though a player
// simply jumps/walks off the spikes. The bot must escape to a standable cell and replan.
test('runRoute: B-first crosses B2 (knocked onto its spike strip) and reaches B4 (RB-2)', async () => {
  const G = ROUTE_PLANS['B-first'].goals;
  const goals = G.slice(0, G.indexOf('B2>B4') + 1);
  const { trace } = await runRoute(goals, { fightBoss: null });
  assert.deepEqual(trace.skipped || [], [], `no goal is skipped (got ${trace.skipped})`);
  assert.equal(trace.result, 'reached', `B2>B4 is reached (${trace.result})`);
  assert.equal(trace.final.room, 'B4', 'standing in B4 after B2>B4');
  assertGoalDeaths(trace);
});

// RB-2: skip-guns dies in C5 and respawns at A1 (it never rested on its route); the detour back
// chose the B5 shaft (A2>B5>B8>C5) and kept failing its hook moves there until the per-goal
// death cap ran out ("died 5 times on C5>C7"). A detour exit the bot cannot make progress
// toward must be blacklisted like a no-plan exit, so the bot backtracks via the C route, rests
// at C2 and retries C5>C7 from there.
test('runRoute: skip-guns detours back via the C route (not the B5 shaft) and reaches C7 (RB-2)', async () => {
  const G = ROUTE_PLANS['skip-guns'].goals;
  const goals = G.slice(0, G.indexOf('C5>C7') + 1);
  const { trace } = await runRoute(goals, { fightBoss: null });
  assert.deepEqual(trace.skipped || [], [], `no goal is skipped (got ${trace.skipped})`);
  assert.equal(trace.result, 'reached', `C5>C7 is reached (${trace.result})`);
  assert.equal(trace.final.room, 'C7', 'standing in C7 after C5>C7');
  assertGoalDeaths(trace);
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
  assertGoalDeaths(trace);
});

// After the owner-approved foe placement (D3-8), a salvager paces a ledge ~66 px above B1's
// floor, just out of jump-slash reach. The bot jump-slashed it over a thousand times without a
// hit; the attack loop also skipped the per-goal time check, so B-first spent its whole step
// budget standing there ("step budget spent", rooms 11). A foe attacked six times without
// losing hp is now ignored for a while, and the time budget bounds the fighting too.
test('runRoute: B-first climbs B1 past a ledge salvager it cannot reach (no endless attacks)', async () => {
  const G = ROUTE_PLANS['B-first'].goals;
  const goals = G.slice(0, G.indexOf('B1>B2') + 1);
  const { trace } = await runRoute(goals, { fightBoss: null, maxSteps: 120 * 60 * 8 });
  assert.deepEqual(trace.skipped || [], [], `no goal is skipped (got ${trace.skipped})`);
  assert.equal(trace.result, 'reached', `B1>B2 is reached (${trace.result})`);
  assert.equal(trace.final.room, 'B2', 'standing in B2 after B1>B2');
  assertGoalDeaths(trace);
});

// R-GAMEPLAY-4 / row 123: the route bot per-goal death cap must stay at its pre-r1 value (4 deaths,
// fail on the 5th). R1 had raised it to 9 to mask the unfair 1 px hero hurtbox sliver hits.
test('runRoute: per-goal death cap is restored to its pre-r1 value (R-GAMEPLAY-4, row 123)', () => {
  assert.equal(MAX_GOAL_DEATHS, 4);
});
