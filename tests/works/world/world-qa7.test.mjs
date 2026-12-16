// Campaign 7 world findings W7-1..W7-4 regression tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { makeSim, resetStorage } from '../../support/harness.mjs';
import { startWorks, devEnterRoom } from '../../../js/works/run.js';
import { createEnemy } from '../../../js/entities/enemy.js';
import { foeHurts } from '../../../js/works/foes/roles.js';

function pistonBehind() {
  const s = worksSim('ZF', { grant: { hook: true } });
  s.idle(240);
  const e = createEnemy({ kind: 'wk_piston', x: col(30), bottom: FEET });
  s.world.enemies = [e];
  s.world.hostiles = [];
  // Player 6 tiles to the RIGHT of the piston, which spawns facing left (dir=-1): behind it.
  s.place(col(36) - 4, FEET);
  s.p.grounded = false; s.p.vx = 0; s.p.vy = 0;
  s.step(2);
  return { s, e };
}

test('W7-1: a piston turns and winds up for a player behind it', () => {
  const { s, e } = pistonBehind();
  // Grounding steps may already have run the foe; reset to the spawn-facing case:
  // piston facing left (its spawn dir), player stationary behind it to the right.
  e.dir = -1; e.state = 'patrol'; e._lastAct = null; e._actRepeat = 0;
  let turnedAt = -1, windupAt = -1;
  for (let i = 0; i < 360; i++) {
    s.step(1);
    if (s.run.hp < s.run.maxHp) s.run.hp = s.run.maxHp;
    if (turnedAt < 0 && e.dir === 1) turnedAt = i;
    if (windupAt < 0 && (e.state === 'windup' || e.state === 'charge')) windupAt = i;
  }
  assert.ok(turnedAt >= 0 && turnedAt < 240, `piston never turned toward the player behind it (turnedAt=${turnedAt}, dir=${e.dir}, state=${e.state})`);
  assert.ok(windupAt >= 0, `piston never wound up for the player behind it (state=${e.state})`);
});

test('W7-4: a hook grab / drop-stun cancels a piston windup and charge', () => {
  for (const phase of ['windup', 'charge']) {
    const s = worksSim('ZF', { grant: { hook: true } });
    s.idle(240);
    const e = createEnemy({ kind: 'wk_piston', x: col(30), bottom: FEET });
    s.world.enemies = [e];
    s.place(col(24) - 4, FEET);
    s.p.grounded = false; s.p.vx = 0; s.p.vy = 0;
    s.step(2);
    e.state = phase;
    e.stateT = phase === 'windup' ? 0.55 : 1.8;
    e.dir = -1; e.vx = phase === 'charge' ? -200 : 0;
    // Held by the Hook for 0.25 s.
    e.grabbed = true;
    for (let i = 0; i < 30; i++) { s.step(1); if (s.run.hp < s.run.maxHp) s.run.hp = s.run.maxHp; }
    assert.notEqual(e.state, 'windup', `${phase}: grab must cancel the windup (state=${e.state})`);
    assert.notEqual(e.state, 'charge', `${phase}: grab must cancel the charge (state=${e.state})`);
    assert.equal(foeHurts(e), false, `${phase}: a grabbed piston must not hurt on contact`);
    // The reel-drop values (js/weapons/hook.js): stunT=0.6, toss vx=+60.
    e.grabbed = false; e.stunT = 0.6; e.vx = 60; e.vy = -60;
    s.step(1);
    assert.equal(foeHurts(e), false, `${phase}: a drop-stunned piston must not hurt on contact`);
    assert.notEqual(e.state, phase, `${phase}: drop-stun must cancel the ${phase} (state=${e.state})`);
    for (let i = 0; i < 30; i++) { s.step(1); if (s.run.hp < s.run.maxHp) s.run.hp = s.run.maxHp; }
    assert.ok(Math.abs(e.vx) < 100, `${phase}: piston must not resume at full charge speed through the player (vx=${e.vx.toFixed(0)}, state=${e.state})`);
  }
});

test('W7-2: a kiln mortar can hit a grounded player at the range it holds', () => {
  const s = worksSim('ZF', { grant: { hook: true } });
  s.idle(240);
  const e = createEnemy({ kind: 'wk_kiln', x: col(20), bottom: FEET });
  s.world.enemies = [e];
  // 160 px away: inside the kiln hold band (atkMin..atkMax = 58..165), where it sits and erupts.
  const playerCx = col(20) + 160;
  s.place(playerCx - 4, FEET);
  s.p.grounded = false; s.p.vx = 0; s.p.vy = 0;
  s.step(2);
  let eruptions = 0, prevState = e.state;
  for (let i = 0; i < 1440; i++) {
    s.step(1);
    if (e.state === 'erupt' && prevState !== 'erupt') eruptions++;
    prevState = e.state;
    if (s.run.hp < s.run.maxHp) s.run.hp = s.run.maxHp;
    // Keep the stationary player pinned like the QA probe (knockback may move them).
    if (i % 30 === 0 && Math.abs((s.p.x + s.p.w / 2) - playerCx) > 24) {
      s.place(playerCx - 4, FEET); s.p.vx = 0; s.p.vy = 0;
    }
  }
  assert.ok(eruptions >= 3, `kiln erupted ${eruptions} times in 12 s (expected several)`);
  assert.ok(s.run.hits >= 1, `kiln mortars never hit a grounded player at its held range (hits=${s.run.hits}, eruptions=${eruptions}, endDist=${Math.abs((e.x + e.w / 2) - (s.p.x + s.p.w / 2)).toFixed(0)})`);
});

test('W7-3: the counterweight weight never passes through solid rock in B6', () => {
  resetStorage();
  const sim = makeSim('flat');
  startWorks(sim.world, 'new', { skipScene: true, dev: true });
  devEnterRoom(sim.world, 'B6');
  sim.until(() => !sim.world.works.fade, 600);
  const run = sim.world.works, st = run.boss.st;
  sim.place(st.A.kx - 40, st.A.floorY);
  sim.p.grounded = false;
  sim.step(2);
  const n = sim.until(() => st.active, 20 * 120);
  assert.ok(n >= 0, 'counterweight never activated');
  let sawTele = false, sawSweep = false, firstHit = null;
  for (let i = 0; i < 3600; i++) {
    sim.step(1);
    if (run.hp < run.maxHp) run.hp = run.maxHp;
    if (st.state === 'sweep_tele') sawTele = true;
    if (st.state === 'sweep') sawSweep = true;
    const w = st.weight;
    if (!firstHit && sim.world.level.rectHitsSolid(w.x, w.y, w.w, w.h)) {
      firstHit = `step=${i} state=${st.state} weight=(${w.x | 0},${w.y | 0})`;
    }
    if (run.roomId !== 'B6') break;
  }
  assert.ok(sawTele && sawSweep, `fight never reached a sweep (tele=${sawTele}, sweep=${sawSweep})`);
  assert.equal(firstHit, null, `counterweight weight overlapped solid rock: ${firstHit}`);
});
