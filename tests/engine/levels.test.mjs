// Level validation: each sandbox station and each tutorial segment does what its signs claim,
// under the real simulation. Negative cases prove gaps are sized from measured reach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, TILE, game } from '../support/helpers.mjs';
import { MACHINEGUN } from '../../js/tuning.js';
import { runJump, climb, at, all, fire, sword, dj, feetRow, col, FLOOR, BAYS } from '../support/sandbox-routes.mjs';
import { tutorialAt, play } from '../support/tutorial-routes.mjs';

// Grounded feet sit within a hair of the surface (collision epsilon).
const near = (a, b) => Math.abs(a - b) < 0.05;
const onRow = (s, row) => assert.ok(near(feetRow(s), row), `feet at row ${feetRow(s).toFixed(3)}, want ${row}`);

// ---- Sandbox --------------------------------------------------------------------------------
test('sandbox keeps stations A-H, adds the M2 stations, and the station menu moves the player', () => {
  const s = makeSim('test');
  const list = game.stations(s.world);
  assert.deepEqual(list.map(x => x.id).slice(0, 8), ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
  assert.ok(list.some(x => x.id === 'I'), 'training dummy station');
  for (let i = 0; i < list.length; i++) {
    game.goToStation(s.world, i);
    s.settle(600);
    assert.ok(s.p.grounded, `station ${list[i].id} spawn is on solid ground`);
    assert.ok(Math.abs(s.p.x + s.p.w / 2 - list[i].x) < 2);
    assert.equal(s.world.station, list[i].id);
  }
});

test('A: the 9-tile gap needs the pistol (a running double jump falls short)', () => {
  assert.ok(col(runJump(10, at(40, dj))) < 20 || feetRow(runJump(10, at(40, dj))) > FLOOR);
  const s = runJump(10, at(30, fire('pistol', 160)));
  assert.ok(col(s) >= 20 && near(feetRow(s), FLOOR));
});

test('A: the 7-tile ledge needs the pistol (double jump is not enough)', () => {
  assert.ok(feetRow(climb(20, at(40, dj), { driftAt: 40 })) > FLOOR - 7);
  onRow(climb(20, at(30, fire('pistol', 90)), { driftAt: 50 }), FLOOR - 7);
});

test('B: the 26-tile gap: pistol + double jump falls short, sniper + double jump makes it', () => {
  const p = runJump(BAYS.B + 8, all(at(30, fire('pistol', 165)), at(80, dj)));
  assert.ok(feetRow(p) > FLOOR, 'pistol lands in the pit');
  const s = runJump(BAYS.B + 8, all(at(30, fire('sniper', 170)), at(80, dj)));
  onRow(s, FLOOR);
  assert.ok(col(s) > BAYS.B + 35);
});

test('B: vertical comparison: pistol climbs the 7-tile block, sniper cannot', () => {
  onRow(climb(BAYS.B + 42, at(30, fire('pistol', 90)), { driftAt: 50 }), FLOOR - 7);
  assert.ok(feetRow(climb(BAYS.B + 42, all(at(30, fire('sniper', 90)), at(60, dj)), { driftAt: 50 })) > FLOOR - 7);
});

test('C: a floor blast reaches the 11-tile platform; firing down from the high ledge in open air gives no boost', () => {
  const s = makeSim('test');
  s.place((BAYS.C + 2) * TILE + 8, FLOOR * TILE);
  s.settle();
  s.select('rpg');
  s.aimDeg(90);
  s.input.tap('fire');
  for (let t = 0; t < 400; t++) { if (t === 40) s.input.hold('right'); s.step(1); if (t > 10 && s.p.grounded) break; }
  onRow(s, FLOOR - 11);

  const a = makeSim('test');
  // Stand on the high ledge (cols C+25..C+40, row FLOOR-16) and walk off its right end.
  // (Before M2 this started past the ledge and walked into the 1-tile hole at the C/D
  // doorway, which the doorway floor now closes.)
  a.place((BAYS.C + 38) * TILE + 8, (FLOOR - 16) * TILE);
  a.settle();
  a.input.hold('right');
  a.until(t => !t.p.grounded, 200);
  assert.ok(a.p.y + a.p.h < (FLOOR - 10) * TILE, 'left the high ledge, far above the floor');
  a.input.release('right');
  a.select('rpg');
  a.aimDeg(90);
  a.input.tap('fire');
  a.step(12);
  assert.ok(a.p.vy > 0, 'still falling after an open-air shot');
});

// M2.1: run for both the M1 'current' mode (settles near 110 px/s) and the approved default
// 'ground' (open-air support settles near 80 px/s; the ground effect only acts near terrain).
for (const [mode, lo, hi] of [['current', 80, 140], ['ground', 60, 100]]) {
  test(`D: the machine gun turns a 430 px/s fall into a slow glide (MG ${mode})`, () => {
    const was = MACHINEGUN.airMode;
    MACHINEGUN.airMode = mode;
    try {
      const s = makeSim('test');
      game.goToStation(s.world, 3);
      s.settle();
      s.input.hold('right');
      s.until(t => !t.p.grounded, 300);
      s.input.release('right');
      s.select('machinegun');
      s.aimDeg(90);
      s.input.hold('fire');
      s.step(110);
      assert.ok(s.p.vy < hi && s.p.vy > lo, `vy ${s.p.vy}`);
    } finally {
      MACHINEGUN.airMode = was;
    }
  });
}

test('E: jump + sword dash crosses the gap; dash up-diagonal reaches the ledge', () => {
  const g = runJump(BAYS.E + 9, at(36, sword(0)));
  onRow(g, FLOOR);
  assert.ok(col(g) > BAYS.E + 19);
  onRow(climb(BAYS.E + 2, at(30, sword(-80)), { driftAt: 45 }), FLOOR - 7);
  onRow(climb(BAYS.E + 19, at(15, sword(-50)), { driftAt: 40 }), FLOOR - 6);
});

// Held-right pogo controller: slash down whenever a dummy is just below.
function pogoRun(s, maxPogos, onPogo) {
  for (let t = 0; t < 1500; t++) {
    const p = s.p, cx = p.x + p.w / 2, feet = p.y + p.h;
    if (!p.grounded && p.vy > 0 && s.world.stats.pogos < maxPogos) {
      const d = s.world.enemies.find(e => e.kind === 'dummy' && Math.abs(e.x + e.w / 2 - cx) < 12 && e.y - feet > -2 && e.y - feet < 14);
      if (d && s.world.sword.cooldown <= 0) { s.aimDeg(90); s.input.tap('sword'); }
    }
    if (onPogo) onPogo(s, t);
    s.step(1);
    if (t > 30 && s.p.grounded) return t;
  }
  return -1;
}

test('F: a held-right pogo chain hits all seven dummies, then the refreshed jump + dash reach the high ledge', () => {
  const s = makeSim('test');
  s.place((BAYS.F + 3) * TILE, FLOOR * TILE);
  s.settle();
  s.input.hold('right');
  s.until(t => t.p.x + t.p.w / 2 > (BAYS.F + 5.6) * TILE, 200);
  s.input.hold('jump');
  let t7 = null;
  pogoRun(s, 7, (s, t) => {
    if (s.world.stats.pogos === 7 && t7 === null) t7 = t;
    if (t7 !== null && t === t7 + 20) s.input.tap('jump');
    if (t7 !== null && t === t7 + 35) { s.aimDeg(-45); s.input.tap('sword'); }
  });
  assert.equal(s.world.stats.pogos, 7);
  onRow(s, FLOOR - 12);
});

test('G: a timed slash deflects the turret orb; facing away gets hit', () => {
  for (const [deg, want] of [[0, 'deflects'], [180, 'hits']]) {
    const s = makeSim('test');
    s.place((BAYS.G + 28) * TILE, FLOOR * TILE);
    s.settle();
    s.aimDeg(deg);
    for (let t = 0; t < 120 * 4; t++) {
      const cx = s.p.x + s.p.w / 2;
      if (s.world.hostiles.some(h => h.owner !== 'player' && h.x > cx && h.x - cx < 16) && s.world.sword.cooldown <= 0) s.input.tap('sword');
      s.step(1);
    }
    assert.ok(s.world.stats[want] >= 1, `${want} with aim ${deg}`);
    assert.equal(s.world.stats[want === 'hits' ? 'deflects' : 'hits'], 0);
  }
});

test('H: pistol jump + mid-air dummy hit + double jump crosses the 18-tile pit', () => {
  const s = runJump(BAYS.H + 6, (s, t) => {
    if (t === 10) fire('pistol', 160)(s);
    const p = s.p, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    const d = s.world.enemies.find(e => e.kind === 'dummy' && Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy) < 24);
    if (!s.world.stats.swordHits && d && s.world.sword.cooldown <= 0) { s.aim(d.x + d.w / 2 - cx, d.y + d.h / 2 - cy); s.input.tap('sword'); }
    if (s.world.stats.swordHits && !s._dj && s.p.vy > 0) { s._dj = 1; s.input.tap('jump'); }
  });
  assert.equal(s.world.stats.swordHits, 1);
  assert.ok(col(s) >= BAYS.H + 25 && near(feetRow(s), FLOOR));
});

// ---- Tutorial -------------------------------------------------------------------------------
test('tutorial: the sword is an ability (no sword pickup), the sniper is a pickup', () => {
  const s = makeSim('tutorial');
  const picks = s.world.props.pickups.map(p => p.weapon);
  assert.ok(!picks.includes('sword'));
  assert.deepEqual(picks, ['rpg', 'hook', 'pistol', 'machinegun', 'sniper']);
  const text = JSON.stringify(game.LEVELS.tutorial.signs);
  assert.ok(!/second boost/i.test(text), 'no artificial RPG air boost instructions');
  assert.ok(/SHIFT/.test(text) && /LT/.test(text), 'sword taught for keyboard and pad');
});

test('tutorial: RPG climb works without the old air boost', () => {
  const s = tutorialAt(51, 18, ['rpg']);
  s.select('rpg');
  s.aimDeg(90);
  s.input.tap('fire');
  const r = play(s, (s, t) => { if (t === 45) s.input.hold('right'); });
  assert.ok(r.landed && near(r.row, 8));
});

test('tutorial: hook pull across to the ledge', () => {
  const s = tutorialAt(56, 8, ['rpg', 'hook']);
  s.select('hook');
  const c = s.center();
  s.aim(70 * TILE + 2 - c.x, 11 * TILE + 2 - c.y);
  s.input.tap('fire');
  const r = play(s, (s, t) => { if (t === 80) s.input.hold('right'); });
  assert.ok(r.landed && near(r.row, 11) && r.col > 70);
});

test('tutorial: the pistol gap with one round', () => {
  const s = tutorialAt(76, 11, ['rpg', 'hook', 'pistol']);
  s.input.hold('right');
  let j = 0;
  const r = play(s, (s, t) => {
    if (!j && s.p.x + s.p.w >= 82 * TILE - 1) { j = t; s.input.hold('jump'); }
    if (j && t === j + 20) { s.select('pistol'); s.aimDeg(160); s.input.tap('fire'); }
  });
  assert.ok(r.landed && near(r.row, 11) && r.col > 91);
});

test('tutorial: the pogo pit needs pogo + double jump', () => {
  const plain = tutorialAt(105, 11, []);
  plain.input.hold('right');
  let j = 0;
  assert.ok(!play(plain, (s, t) => { if (!j && s.p.x + s.p.w >= 111 * TILE - 1) { j = t; s.input.hold('jump'); } if (j && t === j + 45) s.input.tap('jump'); }).landed);

  const s = tutorialAt(105, 11, []);
  s.input.hold('right');
  let jumped = false, doubled = false;
  const r = play(s, () => {
    const p = s.p, cx = p.x + p.w / 2, feet = p.y + p.h;
    if (!jumped && p.x + p.w >= 111 * TILE - 1) { jumped = true; s.input.hold('jump'); }
    if (jumped && p.vy > 0) {
      const d = s.world.enemies.find(e => e.kind === 'dummy' && Math.abs(e.x + e.w / 2 - cx) < 12 && e.y - feet > -2 && e.y - feet < 14);
      if (d && s.world.sword.cooldown <= 0) { s.aimDeg(90); s.input.tap('sword'); }
    }
    if (s.world.stats.pogos === 2 && !doubled && p.vy > 0) { doubled = true; s.input.tap('jump'); }
  });
  assert.equal(s.world.stats.pogos, 2);
  assert.ok(r.landed && near(r.row, 11) && r.col >= 126);
});

test('tutorial: the machine gun drop needs the glide', () => {
  const plain = tutorialAt(142, 11);
  plain.input.hold('right');
  const st = {};
  assert.ok(!play(plain, s => {
    if (!st.j && s.p.x > 145.5 * TILE) { st.j = 1; s.input.hold('jump'); }
    if (st.j && !st.a && s.p.vy > 50) { st.a = 1; s.input.tap('jump'); }
  }).landed);

  const s = tutorialAt(142, 11);
  s.input.hold('right');
  const g = {};
  const r = play(s, s => {
    if (!g.f && !s.p.grounded) { g.f = 1; s.select('machinegun'); s.aimDeg(90); s.input.hold('fire'); }
    if (g.f && !g.d && s.p.charges.machinegun === 0) { g.d = 1; s.input.release('fire'); s.input.tap('jump'); }
  });
  assert.ok(r.landed && near(r.row, 24));
});

test('tutorial: the sniper pit needs the sniper and leads to the exit', () => {
  for (const [id, ok] of [['pistol', false], ['sniper', true]]) {
    const s = tutorialAt(170, 24);
    s.input.hold('right');
    let j = 0;
    const r = play(s, (s, t) => {
      if (!j && s.p.x + s.p.w >= 176 * TILE - 1) { j = t; s.input.hold('jump'); }
      if (j && t === j + 30) { s.select(id); s.aimDeg(170); s.input.tap('fire'); }
      if (j && t === j + 80) s.input.tap('jump');
    });
    assert.equal(!!r.landed, ok, id);
  }
  const exit = game.LEVELS.tutorial.exit;
  assert.ok(exit.x > 200 * TILE && exit.bottom === 24 * TILE);
});

test('every bay doorway has a floor: walking between neighbouring bays never drops the player', () => {
  for (const col of Object.values(BAYS).filter(c => c > 0)) {
    const s = makeSim('test');
    const L = s.world.level;
    for (let c = col - 2; c <= col + 1; c++) assert.ok(L.isSolidTile(c, FLOOR), `floor at col ${c}`);
    s.place((col - 2) * TILE + 8, FLOOR * TILE);
    s.settle();
    s.input.hold('right');
    let deepest = 0;
    for (let t = 0; t < 80; t++) { s.step(1); deepest = Math.max(deepest, s.p.y + s.p.h); }
    assert.ok(deepest <= FLOOR * TILE + 0.01, `seam at ${col}: feet reached ${deepest}`);
  }
});
