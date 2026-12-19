// Boss gates (G) around a boss made in the editors, entered the way a player enters: through the
// room's door (V5-RM-1 / V5-content-1: they used to shut in front of the hero, or never). The
// gates must shut behind the hero, with them on the boss's side. Also V5-RM-7: a boss with no
// fight plan shuts them too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col } from '../../support/works-kit.mjs';
import { damageEnemy } from '../../../js/entities/enemy.js';
import { registerCustomFoe, FOE_OF } from '../../../js/works/foes/roles.js';
import { ROOMS, DOOR_TABLE } from '../../../js/works/rooms.js';
import { RECTS } from '../../../js/works/world/layout.js';
import { richGrid } from '../../../js/works/art/grid.js';

const T = 16;
const FIGHT = { phases: [{ from: 1, moves: [{ move: 'wait', wait: 2 }] }] };
const BOSS = { name: 'Gate Boss', base: 'charger', hp: 80, size: 2, boss: true, tier: 'boss', air: false };
for (const [glyph, foe] of [['6', { ...BOSS, fight: FIGHT }], ['5', { ...BOSS, name: 'Plain Boss' }], ['8', { name: 'Hover Boss', base: 'pod', hp: 80, size: 2, boss: true, tier: 'boss', air: true }], ['9', { name: 'Big Pod', base: 'pod', hp: 20, size: 2, boss: false, tier: 'enemy', air: true }]]) {
  FOE_OF[glyph] = `wk_custom${glyph}`;
  registerCustomFoe(glyph, foe);
}

// A 30 x 17 room: a rock ring, two rows of floor at the bottom.
function blank() {
  const g = [];
  for (let r = 0; r < 17; r++) g.push((r === 0 || r >= 15 ? '#'.repeat(30) : `#${'.'.repeat(28)}#`).split(''));
  return g;
}
const fill = (g, c0, c1, r0, r1, ch) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g[r][c] = ch; };

let cell = 3000, n = 0;
// Two rooms joined by one door; returns a sim standing in the first ("hall") room.
function pair(hall, arena, side, a, b, boss) {
  const A = `ZGH${n}`, B = `ZGA${n}`;
  n++;
  const back = { L: 'R', R: 'L', T: 'B', B: 'T' }[side]; // `side` is the arena wall the door is in
  const wall = s => ({ L: 0, R: 29, T: 0, B: 16 })[s];
  for (const [id, g] of [[A, hall], [B, arena]]) {
    ROOMS[id] = { name: id, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  }
  DOOR_TABLE[A] = [{ to: B, side: back, wall: wall(back), a, b }];
  DOOR_TABLE[B] = [{ to: A, side, wall: wall(side), a, b }];
  const [dx, dy] = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] }[side]; // where the hall lies
  RECTS[B] = [[cell, 40, 1, 1]];
  RECTS[A] = [[cell + dx, 40 + dy, 1, 1]];
  cell += 4;
  const sim = worksSim(A);
  sim.world.damagePlayer = () => {};
  sim.idle();
  sim.arena = B;
  sim.boss = () => (sim.run.roomId === B ? sim.world.enemies.find(e => e.kind === `wk_custom${boss}`) : null);
  return sim;
}

// A side doorway (rows 11-14) with the gate `gateCol` tiles in; rock above it unless `unsealed`.
function sideArena(side, gateCol, { boss = '6', unsealed = false, extra = null } = {}) {
  const at = c => (side === 'L' ? c : 29 - c);
  const hall = blank(), arena = blank();
  const out = side === 'L' ? 'R' : 'L';
  for (let r = 11; r <= 14; r++) { hall[r][out === 'L' ? 0 : 29] = '.'; arena[r][at(0)] = '.'; }
  hall[14][out === 'L' ? 24 : 5] = 'P';
  arena[14][at(20)] = boss;
  fill(arena, at(gateCol), at(gateCol), 11, 14, 'G');
  if (!unsealed) fill(arena, at(gateCol), at(gateCol), 1, 10, '#');
  if (extra) extra(arena, at); // after the gate fill, so a case can paint onto the gate itself
  const sim = pair(hall, arena, side, 11, 14, boss);
  sim.place(col(out === 'L' ? 4 : 24), 15 * T);
  sim.step(5);
  // Tiles the hero is in from the arena's door: the far edge of the body, and the near one.
  sim.lead = () => (side === 'L' ? (sim.p.x + sim.p.w) / T : 30 - sim.p.x / T);
  sim.tail = () => (side === 'L' ? sim.p.x / T : 30 - (sim.p.x + sim.p.w) / T);
  sim.gateSolid = () => sim.world.level.isSolidAt(at(gateCol) * T + 8, 13 * T + 8);
  sim.inKey = side === 'L' ? 'right' : 'left';
  sim.outKey = side === 'L' ? 'left' : 'right';
  return sim;
}

// Walks in through the door and on; fails if the gates are ever shut with the hero not past them.
function walkIn(sim, gateCol, what) {
  sim.input.hold(sim.inKey);
  let inside = 0;
  for (let i = 0; i < 900 && inside < 150; i++) {
    sim.step(1);
    if (sim.run.roomId !== sim.arena) continue;
    inside++;
    if (!sim.world.level.gatesOpen) assert.ok(sim.tail() >= gateCol + 1, `${what}: the gates shut with the hero ${sim.tail().toFixed(2)} tiles in, not past them`);
  }
  sim.input.release(sim.inKey);
  sim.step(20);
  assert.ok(sim.boss(), `${what}: walked into the arena`);
  assert.ok(sim.tail() >= gateCol + 1, `${what}: the hero got past the gate (${sim.tail().toFixed(2)} tiles in)`);
  assert.equal(sim.world.level.gatesOpen, false, `${what}: the gates shut behind the hero`);
  assert.equal(sim.gateSolid(), true, `${what}: the shut gate is solid`);
}

for (const side of ['L', 'R']) {
  for (const gateCol of [0, 1, 2, 3, 6]) {
    test(`boss gates: in by the ${side} door with the gate ${gateCol} tiles in, they shut behind the hero and keep them in`, () => {
      const sim = sideArena(side, gateCol);
      walkIn(sim, gateCol, `${side} door, gate ${gateCol}`);
      sim.input.hold(sim.outKey);
      sim.step(300);
      sim.input.release(sim.outKey);
      assert.equal(sim.run.roomId, sim.arena, 'no walking back out during the fight');
      assert.ok(sim.tail() >= gateCol + 1, 'stopped by the shut gate');
      assert.ok(side === 'L' ? sim.run.safe.x > (gateCol + 1) * T : sim.run.safe.x < (29 - gateCol) * T, 'a hazard return lands inside the arena');
      damageEnemy(sim.world, sim.boss(), 999, 'sword');
      sim.step(2);
      assert.equal(sim.world.level.gatesOpen, true, 'gates open when the boss dies');
    });
  }
}

test('boss gates: standing between the door and the gate, the hero is never shut out', () => {
  const sim = sideArena('L', 6);
  sim.input.hold('right');
  sim.until(s => s.run.roomId === sim.arena, 600);
  sim.until(() => sim.p.x + sim.p.w / 2 >= 3 * T, 600);
  sim.input.release('right');
  sim.step(240);
  assert.ok(sim.boss(), 'the hero is in the boss room');
  assert.ok(sim.lead() < 6, 'and still in front of the gate');
  assert.equal(sim.world.level.gatesOpen, true, 'the gates wait');
  walkIn(sim, 6, 'after waiting');
});

test('boss gates: a boss with no fight plan shuts them too', () => {
  const sim = sideArena('L', 2, { boss: '5' });
  walkIn(sim, 2, 'no fight plan');
  assert.equal(sim.boss().fightPhases, undefined);
  damageEnemy(sim.world, sim.boss(), 999, 'sword');
  sim.step(2);
  assert.equal(sim.world.level.gatesOpen, true, 'and open them when it dies');
});

test('boss gates: a gate with no rock above it still shuts only once the hero is past it', () => {
  for (const side of ['L', 'R']) walkIn(sideArena(side, 3, { unsealed: true }), 3, `${side} door, open above`);
});

test('boss gates: gates that come open again under a live boss are shut again', () => {
  const sim = sideArena('L', 2);
  walkIn(sim, 2, 'first');
  sim.world.level.setGates(true); // what a level rebuild can leave when a body is in the way
  sim.step(2);
  assert.equal(sim.world.level.gatesOpen, false);
});

// A charger can run out through the open gate while the hero is still at the door. The gates must
// not then shut around the corridor, with the arena behind them.
test('boss gates: a boss that ran out to the door does not shut the hero out of the arena', () => {
  for (const unsealed of [false, true]) {
    const sim = sideArena('L', 6, { unsealed });
    sim.input.hold('right');
    sim.until(s => s.run.roomId === sim.arena, 600);
    sim.input.release('right');
    const boss = sim.boss();
    boss.x = 3 * T; // out in front of the gate, beside the hero
    sim.step(2);
    assert.equal(sim.world.level.gatesOpen, true, `the gates wait (${unsealed ? 'open above' : 'sealed'})`);
  }
});

// setGates refuses while a body stands in a gate tile; the shut must not count until it works.
test('boss gates: a body in the gate delays the shut, and it shuts once the body is out', () => {
  const sim = sideArena('L', 3);
  sim.input.hold('right');
  sim.until(s => s.run.roomId === sim.arena, 600);
  const boss = sim.boss(), home = boss.x;
  for (let i = 0; i < 240 && sim.tail() < 7; i++) {
    boss.x = 3 * T;
    sim.p.iframeT = 9;
    sim.step(1);
    assert.equal(sim.world.level.gatesOpen, true, 'not shut on a body');
  }
  sim.input.release('right');
  assert.ok(sim.tail() >= 7, `the hero walked past the gate (${sim.tail().toFixed(2)} tiles in)`);
  boss.x = home;
  sim.step(2);
  assert.equal(sim.world.level.gatesOpen, false, 'shut as soon as the gate is clear');
});

test('boss gates: a hero still partly over an open-topped gate is not past it', () => {
  const sim = sideArena('L', 3, { unsealed: true });
  sim.input.hold('right');
  sim.until(s => s.run.roomId === sim.arena, 600);
  sim.input.release('right');
  const above = x => { sim.p.x = x; sim.p.y = 6 * T; sim.p.vx = sim.p.vy = 0; sim.step(1); };
  above(4 * T - 3); // the gate is column 3: the middle of the body is past it, its back edge is not
  assert.equal(sim.world.level.gatesOpen, true, 'the gate waits');
  above(4 * T);
  assert.equal(sim.world.level.gatesOpen, false, 'and shuts once the whole body is past');
});

// A floor doorway: the gate lies flat across a hole (cols 12-17) with rock at both ends.
for (const row of [1, 3]) {
  test(`boss gates: dropping in through a ceiling door, a flat gate ${row} tiles down shuts above the hero`, () => {
    const hall = blank(), arena = blank();
    fill(hall, 12, 17, 15, 16, '.');
    hall[14][4] = 'P';
    fill(arena, 12, 17, 0, 0, '.');
    fill(arena, 11, 11, 1, row, '#');
    fill(arena, 18, 18, 1, row, '#');
    fill(arena, 12, 17, row, row, 'G');
    arena[14][24] = '6';
    const sim = pair(hall, arena, 'T', 12, 17, '6');
    sim.place(col(14), 15 * T);
    for (let i = 0; i < 600; i++) {
      sim.step(1);
      if (sim.run.roomId === sim.arena && !sim.world.level.gatesOpen) assert.ok(sim.p.y >= (row + 1) * T - 0.01, `shut with the hero's head at ${sim.p.y}, above the gate`);
    }
    assert.ok(sim.boss(), 'fell into the arena');
    assert.equal(sim.world.level.gatesOpen, false, 'the gate shut above the hero');
    assert.equal(sim.world.level.isSolidAt(14 * T, row * T + 8), true);
  });
}

// A floor door: the hero climbs up through the hole and lands beside it.
function floorDoorArena(gates, bossCol = 27) {
  const hall = blank(), arena = blank();
  fill(hall, 12, 17, 0, 0, '.');
  fill(hall, 12, 17, 4, 4, '='); // a ledge under the hole to jump from
  hall[14][4] = 'P';
  fill(arena, 12, 17, 15, 16, '.');
  gates(arena);
  arena[14][bossCol] = '6';
  const sim = pair(hall, arena, 'B', 12, 17, '6');
  sim.place(col(16), 4 * T);
  sim.step(5);
  sim.p.vy = -500;
  sim.p.grounded = false;
  sim.until(s => s.run.roomId === sim.arena, 240);
  assert.equal(sim.run.roomId, sim.arena, 'came up through the floor');
  sim.step(60);
  return sim;
}

test('boss gates: climbing in through a floor door, a flat gate across the hole shuts under the hero', () => {
  const sim = floorDoorArena(g => fill(g, 12, 17, 15, 15, 'G'));
  assert.ok(sim.p.y + sim.p.h <= 15 * T + 0.01, 'the hero is above the gate');
  assert.equal(sim.world.level.gatesOpen, false, 'the gate shut under the hero');
  assert.equal(sim.world.level.isSolidAt(14 * T, 15 * T + 8), true);
});

test('boss gates: climbing in through a floor door, an upright gate further on waits for the hero', () => {
  const sim = floorDoorArena(g => { fill(g, 6, 6, 11, 14, 'G'); fill(g, 6, 6, 1, 10, '#'); }, 2); // left of the landing
  assert.ok(sim.p.x > 7 * T, 'the hero landed in front of the gate');
  assert.equal(sim.world.level.gatesOpen, true, 'the gate waits');
  sim.input.hold('left');
  sim.step(200);
  sim.input.release('left');
  assert.ok(sim.p.x + sim.p.w < 6 * T, `the hero got past the gate (at ${(sim.p.x / T).toFixed(2)})`);
  assert.equal(sim.world.level.gatesOpen, false, 'and it shut behind them');
});

// V6-rooms-2: the gates used to stay shut until every boss in the room was dead, so killing the
// first of two left the hero shut in with nothing to fight and the second out of reach.
// Two chambers, each behind its own gate: the door, a gate 2 in, boss A, a gate 19 in, boss B.
function twoChambers(side) {
  const sim = sideArena(side, 2);
  const at = c => (side === 'L' ? c : 29 - c);
  const map = ROOMS[sim.arena].map.map(r => [...r]);
  fill(map, at(19), at(19), 11, 14, 'G');
  fill(map, at(19), at(19), 1, 10, '#');
  map[14][at(20)] = '.';
  map[14][at(14)] = '6';
  map[14][at(24)] = '6';
  ROOMS[sim.arena].map = map.map(r => r.join(''));
  sim.bosses = () => sim.world.enemies.filter(e => e.tier === 'boss' && !e.dead);
  return sim;
}

for (const side of ['L', 'R']) {
  test(`boss gates: two bosses behind gates of their own, in by the ${side} door: each fight shuts and opens its way`, () => {
    const sim = twoChambers(side);
    walkIn(sim, 2, 'first chamber');
    assert.equal(sim.bosses().length, 2);
    const inFirst = sim.bosses().find(b => Math.abs(b.x - sim.p.x) < 14 * T);
    damageEnemy(sim.world, inFirst, 999, 'sword');
    sim.step(3);
    assert.equal(sim.world.level.gatesOpen, true, 'the first fight is over: its gates open');
    sim.input.hold(sim.inKey);
    sim.until(() => !sim.world.level.gatesOpen, 900);
    sim.step(30);
    sim.input.release(sim.inKey);
    assert.ok(sim.tail() >= 20, `the gates shut behind the hero in the second chamber (${sim.tail().toFixed(2)} tiles in)`);
    sim.input.hold(sim.outKey);
    sim.step(300);
    sim.input.release(sim.outKey);
    assert.ok(sim.tail() >= 20, 'no walking out of the second fight');
    damageEnemy(sim.world, sim.bosses()[0], 999, 'sword');
    sim.step(3);
    assert.equal(sim.world.level.gatesOpen, true, 'and they open when the second boss dies');
  });
}

test('boss gates: a second boss that got into the arena keeps the gates shut until it dies too', () => {
  const sim = twoChambers('L');
  walkIn(sim, 2, 'first chamber');
  const [first, second] = sim.bosses().sort((a, b) => a.x - b.x);
  second.x = first.x + 48; // it broke through into this chamber
  damageEnemy(sim.world, first, 999, 'sword');
  sim.step(1);
  assert.equal(sim.world.level.gatesOpen, false);
  damageEnemy(sim.world, second, 999, 'sword');
  sim.step(3);
  assert.equal(sim.world.level.gatesOpen, true);
});

// V5-coverage-9: setGates shuts all or nothing, so one boss standing in one gate kept every gate
// open. The clear ones shut now, and the blocked one is retried.
test('boss gates: a boss standing in one gate does not keep the other gates open', () => {
  const sim = sideArena('L', 2);
  const map = ROOMS[sim.arena].map.map(r => [...r]);
  fill(map, 25, 25, 11, 14, 'G');
  fill(map, 25, 25, 1, 10, '#');
  ROOMS[sim.arena].map = map.map(r => r.join(''));
  sim.input.hold('right');
  sim.until(s => s.run.roomId === sim.arena, 600);
  const boss = sim.boss(), home = boss.x, level = () => sim.world.level;
  const pin = () => { boss.x = 24 * T + 8; sim.p.iframeT = 9; };
  for (let i = 0; i < 300 && sim.tail() < 6; i++) { pin(); sim.step(1); }
  sim.input.release('right');
  assert.ok(sim.tail() >= 6, `the hero walked past the first gate (${sim.tail().toFixed(2)} tiles in)`);
  pin();
  sim.step(1);
  const solid = c => level().isSolidAt(c * T + 8, 13 * T + 8);
  assert.equal(solid(2), true, 'the gate with nobody in it shut');
  assert.equal(solid(25), false, 'not shut on the boss');
  assert.equal(level().gatesOpen, true, 'not all shut yet');
  // What is drawn follows each gate.
  const grid = richGrid(level());
  for (const [c, open] of [[2, false], [25, true]]) {
    assert.equal(level().gateOpenAt(c, 13), open, `gate at column ${c}`);
    assert.equal(grid.gateOpen(c, 13), open, `art grid at column ${c}`);
  }
  boss.x = home;
  sim.step(2);
  assert.equal(solid(25), true, 'the other shut once it was clear');
  assert.equal(level().gatesOpen, false);
  damageEnemy(sim.world, boss, 999, 'sword');
  sim.step(2);
  assert.equal(solid(2) || solid(25), false, 'all open when the boss dies');
});

test('boss gates: a fight that ends with only some gates shut opens them', () => {
  const sim = sideArena('L', 2);
  const map = ROOMS[sim.arena].map.map(r => [...r]);
  fill(map, 25, 25, 11, 14, 'G');
  fill(map, 25, 25, 1, 10, '#');
  ROOMS[sim.arena].map = map.map(r => r.join(''));
  sim.input.hold('right');
  sim.until(s => s.run.roomId === sim.arena, 600);
  const boss = sim.boss();
  for (let i = 0; i < 300 && sim.tail() < 6; i++) { boss.x = 24 * T + 8; sim.p.iframeT = 9; sim.step(1); }
  sim.input.release('right');
  assert.equal(sim.world.level.isSolidAt(2 * T + 8, 13 * T + 8), true);
  damageEnemy(sim.world, boss, 999, 'sword');
  sim.step(2);
  assert.equal(sim.world.level.isSolidAt(2 * T + 8, 13 * T + 8), false);
});

// The probe's case: a boss with a wait-only plan painted beside the gate, overlapping it, for good.
for (const side of ['L', 'R']) {
  test(`boss gates: a boss that never leaves the ${side} door's gate is stepped clear and it shuts`, () => {
    const sim = sideArena(side, 1);
    const at = c => (side === 'L' ? c : 29 - c);
    const map = ROOMS[sim.arena].map.map(r => [...r]);
    map[14][at(20)] = '.';
    map[14][at(2)] = '6';
    ROOMS[sim.arena].map = map.map(r => r.join(''));
    walkIn(sim, 1, `${side} door, boss beside the gate`);
    const boss = sim.boss();
    assert.ok(side === 'L' ? boss.x >= 2 * T : boss.x + boss.w <= 28 * T, `the boss stands on its own side of the gate (x ${boss.x})`);
    sim.input.hold(sim.outKey);
    for (let i = 0; i < 300; i++) { sim.p.iframeT = 9; sim.step(1); } // the boss there must not kill them
    sim.input.release(sim.outKey);
    assert.equal(sim.run.roomId, sim.arena, 'no walking back out through the shut gate');
    assert.ok(sim.tail() >= 2, `stopped by the gate (${sim.tail().toFixed(2)} tiles in)`);
    damageEnemy(sim.world, boss, 999, 'sword');
    sim.step(2);
    assert.equal(sim.world.level.gatesOpen, true);
  });
}

// Like walkIn, but keeps walking until the gates actually shut (a gate blocked for the 1 s
// linger shuts later than walkIn's fixed budget).
function walkInUntilShut(sim, gateCol, what) {
  sim.input.hold(sim.inKey);
  let shut = false;
  for (let i = 0; i < 900 && !shut; i++) {
    sim.step(1);
    if (sim.run.roomId !== sim.arena) continue;
    if (!sim.world.level.gatesOpen) {
      assert.ok(sim.tail() >= gateCol + 1, `${what}: the gates shut with the hero ${sim.tail().toFixed(2)} tiles in, not past them`);
      shut = true;
    }
  }
  sim.input.release(sim.inKey);
  sim.step(20);
  assert.ok(sim.boss(), `${what}: walked into the arena`);
  assert.ok(sim.tail() >= gateCol + 1, `${what}: the hero got past the gate (${sim.tail().toFixed(2)} tiles in)`);
  assert.equal(sim.world.level.gatesOpen, false, `${what}: the gates shut behind the hero`);
  assert.equal(sim.gateSolid(), true, `${what}: the shut gate is solid`);
}

// V7-content-2: a plain stationary foe painted beside the gate, its body overlapping the gate
// tile, used to hold the gate open for the whole fight (the hero simply walked back out). Like
// the boss case, it is stepped clear (its spawn anchor with it, or it would snap back), and the
// gate shuts behind the hero.
for (const side of ['L', 'R']) {
  test(`boss gates: a pod painted beside the ${side} door's gate is stepped clear and the gate shuts`, () => {
    const sim = sideArena(side, 3, { extra: (g, at) => { g[14][at(4)] = '9'; } });
    walkInUntilShut(sim, 3, `${side} door, pod beside the gate`);
    const pod = sim.world.enemies.find(e => e.kind === 'wk_custom9');
    assert.ok(pod, 'the pod is in the arena');
    assert.ok(side === 'L' ? pod.x >= 4 * T : pod.x + pod.w <= 26 * T, `the pod stands clear of the gate (x ${pod.x})`);
    assert.ok(Math.abs(pod.x - pod.spawnX) < 1, 'the pod spawn anchor moved with it, so it stays clear');
    sim.input.hold(sim.outKey);
    for (let i = 0; i < 300; i++) { sim.p.iframeT = 9; sim.step(1); }
    sim.input.release(sim.outKey);
    assert.equal(sim.run.roomId, sim.arena, 'no walking back out through the shut gate');
    assert.ok(sim.tail() >= 4, `stopped by the gate (${sim.tail().toFixed(2)} tiles in)`);
    damageEnemy(sim.world, sim.boss(), 999, 'sword');
    sim.step(2);
    assert.equal(sim.world.level.gatesOpen, true, 'gates open when the boss dies');
  });
}

// V7-rooms-2: a boss painted with its centre inside the gate block (reachable by pasting a boss
// piece onto a gate tile, or from an imported file) skipped the step-out forever (side 0). It is
// stepped to the hero's side, the side it is shut in with, and the gate shuts.
for (const side of ['L', 'R']) {
  test(`boss gates: a boss spawned with its centre in the ${side} door's gate is stepped into the arena and the gate shuts`, () => {
    const sim = sideArena(side, 1, { extra: (g, at) => { g[14][at(20)] = '.'; g[12][at(1)] = '6'; } }); // on a middle gate tile: a floor-row glyph would leave a hole in the gate itself
    walkInUntilShut(sim, 1, `${side} door, boss centre in the gate`);
    const boss = sim.boss();
    assert.ok(side === 'L' ? boss.x >= 2 * T : boss.x + boss.w <= 28 * T, `the boss stands on the hero's side of the gate (x ${boss.x})`);
    sim.input.hold(sim.outKey);
    for (let i = 0; i < 300; i++) { sim.p.iframeT = 9; sim.step(1); }
    sim.input.release(sim.outKey);
    assert.equal(sim.run.roomId, sim.arena, 'no walking back out through the shut gate');
    assert.ok(sim.tail() >= 2, `stopped by the gate (${sim.tail().toFixed(2)} tiles in)`);
    damageEnemy(sim.world, boss, 999, 'sword');
    sim.step(2);
    assert.equal(sim.world.level.gatesOpen, true, 'gates open when the boss dies');
  });
}

// V8-rooms-2: a planless boss spawned with its centre inside the gate block (only reachable
// through imported/legacy data; the editor refuses creating it now) walks out through the open
// gate before the 1 s linger steps it clear. The gates must not then shut with the hero inside
// the arena and the boss sealed in the vestibule behind them — they wait until the boss is on
// the hero's side (stepped in if it comes back to the gate), and never shut before the hero has
// crossed either (no fight in the vestibule). Damage is held off so a death-respawn cannot mask
// the shut moment (the verifier's gates-separate property, gate 3 centre-in-gate replayed).
for (const side of ['L', 'R']) {
  for (const gateCol of [1, 3]) {
    test(`boss gates: a planless boss spawned with its centre in the ${side} door's gate never seals the hero and the boss apart`, () => {
      const sim = sideArena(side, gateCol, { boss: '5', extra: (g, at) => { g[14][at(20)] = '.'; g[12][at(gateCol)] = '5'; } }); // on a middle gate tile
      sim.input.hold(sim.inKey);
      let shut = false;
      for (let i = 0; i < 3000 && !shut; i++) {
        sim.p.iframeT = 9;
        sim.step(1);
        if (sim.run.roomId !== sim.arena || sim.world.level.gatesOpen) continue;
        const boss = sim.boss();
        assert.ok(sim.tail() >= gateCol + 1, `the gates shut with the hero ${sim.tail().toFixed(2)} tiles in, not past them`);
        assert.ok(boss, 'the boss is shut in with the hero');
        assert.ok(side === 'L' ? boss.x >= (gateCol + 1) * T : boss.x + boss.w <= (29 - gateCol) * T,
          `the boss is on the hero's side of the gate at the shut (x ${boss.x})`);
        shut = true;
      }
      sim.input.release(sim.inKey);
      assert.ok(shut, 'the gates shut once the boss is on the hero\'s side');
      sim.input.hold(sim.outKey);
      for (let i = 0; i < 300; i++) { sim.p.iframeT = 9; sim.step(1); }
      sim.input.release(sim.outKey);
      assert.equal(sim.run.roomId, sim.arena, 'no walking back out through the shut gate');
      damageEnemy(sim.world, sim.boss(), 999, 'sword');
      sim.step(2);
      assert.equal(sim.world.level.gatesOpen, true, 'gates open when the boss dies');
    });
  }
}

// V9-content-1: a planless boss spawned with its centre inside the gate block (only reachable
// through imported/legacy data) must still get its gates shut once the hero and boss are on the
// same side, for every entry geometry. The arena side used to be derived as "away from the
// nearest door", which flips when that door is itself in the arena (a ceiling door beside an
// upright gate, a side door below a flat gate): the gates then never shut at all. The hero is
// placed in the arena and left idle, boss damage held off (the tear oracle's shape).
function centreInGateArena(label, build, doorsB, gate, heroAt, glyph = '5') {
  test(`boss gates: planless centre-in-gate boss, ${label}: gates shut with hero and boss together`, () => {
    const arena = blank(), hall = blank();
    build(arena);
    for (const d of doorsB) for (let i = d.a; i <= d.b; i++) {
      const across = d.side === 'L' || d.side === 'R';
      arena[across ? i : d.wall][across ? d.wall : i] = '.';
    }
    const A = `ZGC${n}`, B = `ZGD${n}`; n++;
    for (const [id, g] of [[A, hall], [B, arena]]) {
      ROOMS[id] = { name: id, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
    }
    DOOR_TABLE[A] = [{ to: B, side: 'R', wall: 29, a: 11, b: 14 }];
    DOOR_TABLE[B] = doorsB.map(d => ({ ...d, to: A }));
    RECTS[B] = [[cell, 40, 1, 1]]; RECTS[A] = [[cell - 1, 40, 1, 1]]; cell += 4;
    const sim = worksSim(B);
    sim.world.damagePlayer = () => {};
    sim.idle();
    sim.place(col(heroAt[0]), heroAt[1]);
    sim.step(2);
    const boss = () => sim.world.enemies.find(e => e.kind === `wk_custom${glyph}` && !e.dead);
    assert.ok(boss(), `${label}: boss spawned centre-in-gate`);
    const whollySide = box => {
      const from = box[gate.axis], size = gate.axis === 'x' ? box.w : box.h;
      return from + size <= gate.lo ? -1 : from >= gate.hi ? 1 : 0;
    };
    let shut = false;
    for (let i = 0; i < 1800 && !shut; i++) {
      sim.p.iframeT = 9;
      sim.step(1);
      if (!sim.world.level.gatesOpen) {
        const b = boss();
        assert.ok(b, `${label}: a boss is shut in with the hero`);
        assert.equal(whollySide(b), whollySide(sim.p), `${label}: boss and hero wholly on the same side at the shut (boss ${whollySide(b)}, hero ${whollySide(sim.p)})`);
        assert.notEqual(whollySide(b), 0, `${label}: boss not straddling the gate at the shut`);
        shut = true;
      }
    }
    assert.ok(shut, `${label}: gates shut within 1800 steps with the hero in the arena`);
    damageEnemy(sim.world, boss(), 999, 'sword');
    sim.step(3);
    assert.equal(sim.world.level.gatesOpen, true, `${label}: gates reopen when the boss dies`);
  });
}

const uprightCentre = gateCol => g => { fill(g, gateCol, gateCol, 11, 14, 'G'); fill(g, gateCol, gateCol, 1, 10, '#'); g[12][gateCol] = '5'; };
const flatCentre = g => { fill(g, 13, 16, 2, 2, 'G'); fill(g, 12, 12, 1, 2, '#'); fill(g, 17, 17, 1, 2, '#'); g[2][14] = '5'; };

centreInGateArena('upright gate by the left wall, ceiling entry in the arena',
  uprightCentre(3), [{ side: 'T', wall: 0, a: 13, b: 16 }], { axis: 'x', lo: 3 * T, hi: 4 * T }, [20, 15 * T]);
centreInGateArena('upright gate by the right wall, ceiling entry in the arena',
  uprightCentre(26), [{ side: 'T', wall: 0, a: 13, b: 16 }], { axis: 'x', lo: 26 * T, hi: 27 * T }, [5, 15 * T]);
centreInGateArena('upright gate by the left wall, floor entry in the arena',
  uprightCentre(3), [{ side: 'B', wall: 16, a: 13, b: 16 }], { axis: 'x', lo: 3 * T, hi: 4 * T }, [20, 15 * T]);
centreInGateArena('upright gate by the right wall, floor entry in the arena',
  uprightCentre(26), [{ side: 'B', wall: 16, a: 13, b: 16 }], { axis: 'x', lo: 26 * T, hi: 27 * T }, [5, 15 * T]);
centreInGateArena('flat gate, ceiling entry above it',
  flatCentre, [{ side: 'T', wall: 0, a: 13, b: 16 }], { axis: 'y', lo: 2 * T, hi: 3 * T }, [20, 15 * T]);
centreInGateArena('flat gate, side entry below from the left',
  flatCentre, [{ side: 'L', wall: 0, a: 11, b: 14 }], { axis: 'y', lo: 2 * T, hi: 3 * T }, [20, 15 * T]);
centreInGateArena('flat gate, side entry below from the right',
  flatCentre, [{ side: 'R', wall: 29, a: 11, b: 14 }], { axis: 'y', lo: 2 * T, hi: 3 * T }, [5, 15 * T]);
// The hatch case uses an anchored air boss: a walking boss spawned centre-in a floor hatch
// falls straight through the door hole beneath it (out of the room), so it can never linger
// in the gate for the step-out the way the other geometries' bosses do.
centreInGateArena('flat floor hatch, floor entry below it',
  g => { fill(g, 12, 17, 15, 15, 'G'); g[15][14] = '8'; },
  [{ side: 'B', wall: 16, a: 12, b: 17 }], { axis: 'y', lo: 15 * T, hi: 16 * T }, [24, 14 * T], '8');

// The other half of V8-rooms-2/V9-content-1: while the hero is still in front of the gate (the
// vestibule side, door behind them), the gates must wait even if the boss comes to stand there
// with them — no fight shut in the vestibule. Pinned positions make this deterministic (the
// walk-in tests cross too fast for the linger to fire in the vestibule either way).
test('boss gates: planless centre-in-gate boss waits while hero and boss are both in front of the upright gate', () => {
  const sim = sideArena('L', 3, { boss: '5', extra: (g, at) => { g[14][at(20)] = '.'; g[12][at(3)] = '5'; } });
  sim.input.hold('right');
  sim.until(s => s.run.roomId === sim.arena, 600);
  sim.input.release('right');
  const boss = sim.boss();
  sim.place(col(1), 15 * T);
  for (let i = 0; i < 300; i++) {
    boss.x = 1 * T; boss.vx = 0;
    sim.p.iframeT = 9;
    sim.step(1);
    assert.equal(sim.world.level.gatesOpen, true, 'the gates wait in the vestibule');
  }
});

test('boss gates: planless centre-in-gate boss waits while hero and boss are both above the flat gate', () => {
  const arena = blank(), hall = blank();
  flatCentre(arena);
  for (let i = 13; i <= 16; i++) arena[0][i] = '.';
  const A = `ZGE${n}`, B = `ZGF${n}`; n++;
  for (const [id, g] of [[A, hall], [B, arena]]) {
    ROOMS[id] = { name: id, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  }
  DOOR_TABLE[A] = [{ to: B, side: 'R', wall: 29, a: 11, b: 14 }];
  DOOR_TABLE[B] = [{ to: A, side: 'T', wall: 0, a: 13, b: 16 }];
  RECTS[B] = [[cell, 40, 1, 1]]; RECTS[A] = [[cell - 1, 40, 1, 1]]; cell += 4;
  const sim = worksSim(B);
  sim.world.damagePlayer = () => {};
  sim.idle();
  const boss = () => sim.world.enemies.find(e => e.kind === 'wk_custom5' && !e.dead);
  assert.ok(boss(), 'boss spawned centre-in-gate');
  // The pocket above the flat gate has no floor (the open gate is it), so both bodies are held
  // in it by hand for the check.
  for (let i = 0; i < 300; i++) {
    const b = boss();
    b.x = 13.5 * T; b.y = 1 * T; b.vx = 0; b.vy = 0;
    sim.p.x = 15 * T; sim.p.y = 1 * T; sim.p.vx = 0; sim.p.vy = 0;
    sim.p.iframeT = 9;
    sim.step(1);
    assert.equal(sim.world.level.gatesOpen, true, 'the gates wait above the flat gate');
  }
});

// V9-coverage-2: a boss PAINTED between the door and the gate (in the vestibule, body clear of
// the gate tiles) used to define the vestibule as its arena (arena side taken from its home
// side), so the gates shut IN FRONT of the entering hero — hero and boss sealed in the doorway
// pocket, the real arena empty beyond the shut gate. The gates must wait until the hero is past
// the gate (and the boss with them); a boss that never crosses keeps the gates open rather than
// shutting the hero in front of the gate.
for (const side of ['L', 'R']) {
  test(`boss gates: a planless boss painted in the ${side} door's vestibule waits until hero and boss are past the gate`, () => {
    const gateCol = 4;
    const sim = sideArena(side, gateCol, { boss: '5', extra: (g, at) => { g[14][at(20)] = '.'; g[14][at(1)] = '5'; } });
    sim.input.hold(sim.inKey);
    let shut = false;
    for (let i = 0; i < 3000 && !shut; i++) {
      sim.p.iframeT = 9;
      sim.step(1);
      if (sim.run.roomId !== sim.arena || sim.world.level.gatesOpen) continue;
      const boss = sim.boss();
      assert.ok(sim.tail() >= gateCol + 1, `the gates shut with the hero ${sim.tail().toFixed(2)} tiles in, not past the gate`);
      assert.ok(boss, 'the boss is shut in with the hero');
      assert.ok(side === 'L' ? boss.x >= (gateCol + 1) * T : boss.x + boss.w <= (29 - gateCol) * T,
        `the boss is past the gate on the hero's side at the shut (x ${boss.x})`);
      shut = true;
    }
    sim.input.release(sim.inKey);
    assert.ok(shut, 'the gates shut once hero and boss are past the gate');
    damageEnemy(sim.world, sim.boss(), 999, 'sword');
    sim.step(2);
    assert.equal(sim.world.level.gatesOpen, true, 'gates open when the boss dies');
  });
}

test('boss gates: a fight-plan boss painted in the vestibule never shuts the hero out of the arena', () => {
  const sim = sideArena('L', 4, { boss: '6', extra: (g, at) => { g[14][at(20)] = '.'; g[14][at(1)] = '6'; } });
  sim.input.hold('right');
  let past = false;
  for (let i = 0; i < 900 && !past; i++) {
    sim.p.iframeT = 9;
    sim.step(1);
    past = sim.run.roomId === sim.arena && sim.tail() >= 6;
    assert.equal(sim.world.level.gatesOpen, true, `gates shut in front of the hero (step ${i}, tail ${sim.tail().toFixed(2)})`);
  }
  sim.input.release('right');
  assert.ok(past, 'the hero got past the gate into the arena');
  // The wait-plan boss stays in the vestibule: the gates wait (open, hero free to retreat).
  sim.step(240);
  assert.equal(sim.world.level.gatesOpen, true, 'the gates wait while the boss stays in front of the gate');
  sim.input.hold('left');
  let back = false;
  for (let i = 0; i < 900 && !back; i++) {
    sim.p.iframeT = 9;
    sim.step(1);
    back = sim.tail() < 4;
    assert.equal(sim.world.level.gatesOpen, true, 'the gates shut while the hero retreats');
  }
  sim.input.release('left');
  assert.ok(back, 'the hero retreated past the gate (never locked out)');
});

test('boss gates: a boss painted above a flat gate (in the ceiling-door pocket) waits', () => {
  const arena = blank(), hall = blank();
  fill(arena, 13, 16, 5, 5, 'G');
  fill(arena, 12, 12, 1, 5, '#'); fill(arena, 17, 17, 1, 5, '#');
  arena[4][14] = '5'; // painted in the pocket above the gate, between the ceiling door and it
  for (let i = 13; i <= 16; i++) arena[0][i] = '.';
  const A = `ZGG${n}`, B = `ZGH${n}`; n++;
  for (const [id, g] of [[A, hall], [B, arena]]) {
    ROOMS[id] = { name: id, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  }
  DOOR_TABLE[A] = [{ to: B, side: 'R', wall: 29, a: 11, b: 14 }];
  DOOR_TABLE[B] = [{ to: A, side: 'T', wall: 0, a: 13, b: 16 }];
  RECTS[B] = [[cell, 40, 1, 1]]; RECTS[A] = [[cell - 1, 40, 1, 1]]; cell += 4;
  const sim = worksSim(B);
  sim.world.damagePlayer = () => {};
  sim.idle();
  const boss = () => sim.world.enemies.find(e => e.kind === 'wk_custom5' && !e.dead);
  assert.ok(boss(), 'boss spawned in the pocket above the gate');
  // Both bodies are held in the pocket (above the open gate) by hand for the check.
  for (let i = 0; i < 300; i++) {
    const b = boss();
    assert.ok(b, 'boss still in the pocket');
    b.x = 13.5 * T; b.y = 3.5 * T; b.vx = 0; b.vy = 0;
    sim.p.x = 16 * T; sim.p.y = 3 * T; sim.p.vx = 0; sim.p.vy = 0;
    sim.p.iframeT = 9;
    sim.step(1);
    assert.equal(sim.world.level.gatesOpen, true, 'the gates wait above the flat gate');
  }
});

// A foe that keeps coming back into the gate (a patroller crossing it, or an anchored kind
// pinned to a spawn inside it) is stepped clear a few times, then the gate shuts without it:
// the hero inside is shut in either way, never crushed into the gate tile.
test('boss gates: a foe that keeps returning to the gate is shut out anyway, hero inside', () => {
  const sim = sideArena('L', 3, { extra: g => { g[14][4] = '9'; } });
  sim.input.hold('right');
  sim.until(s => s.run.roomId === sim.arena, 600);
  sim.until(() => sim.tail() >= 5, 600);
  sim.input.release('right');
  const pod = sim.world.enemies.find(e => e.kind === 'wk_custom9');
  const homeX = pod.spawnX, homeY = pod.spawnY;
  let shut = false;
  for (let i = 0; i < 600 && !shut; i++) {
    pod.x = homeX; pod.y = homeY; pod.spawnX = homeX; pod.spawnY = homeY; // back in the gate, as a patroller would
    sim.p.iframeT = 9;
    sim.step(1);
    if (!sim.world.level.gatesOpen) {
      assert.ok(sim.tail() >= 4, `shut only with the hero past the gate (${sim.tail().toFixed(2)} tiles in)`);
      shut = true;
    }
  }
  assert.ok(shut, 'the gate shut despite the foe returning to it');
  assert.equal(sim.world.level.isSolidAt(3 * T + 8, 13 * T + 8), true, 'the gate tile is solid');
});
