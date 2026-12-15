import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeSim, settled, hover, STEP, TILE } from '../support/helpers.mjs';
import { results } from '../support/measure.mjs';
import { MOVE } from '../../js/config.js';
import { playerSprite } from '../../js/entities/player.js';
import { ART } from '../../js/core/art.js';

const baseline = JSON.parse(readFileSync(new URL('../../reports/jump-movement-evolution/data/baseline.json', import.meta.url)));

// Core movement must match the original build exactly (same simulation, same inputs).
for (const key of ['jumpHeightFull', 'jumpHeightTap', 'doubleJumpHeight', 'wallJump', 'groundAccelToMax',
  'airAccelToMax', 'airDecayNoInput', 'airDecayHoldingForward', 'hookPullToWall', 'hookJumpCancel', 'pistolHorizontal', 'pistolVertical']) {
  test(`unchanged from baseline: ${key}`, () => {
    assert.deepEqual(results[key], baseline[key]);
  });
}

test('wall slide caps the fall speed', () => {
  const s = makeSim('wall');
  hover(s, 39 * TILE + 12, 20 * TILE);
  s.input.hold('right');
  s.step(Math.round(1 / STEP));
  assert.ok(s.p.touchR);
  assert.ok(Math.abs(s.p.vy - MOVE.wallSlide) < 1, `vy ${s.p.vy}`);
});

test('coyote time: a jump just after walking off a ledge still works', () => {
  const s = makeSim('t_ledge');
  s.settle();
  s.input.hold('right');
  s.until(t => !t.p.grounded, 600);
  s.step(Math.round(MOVE.coyote * 0.5 / STEP));
  s.input.hold('jump');
  s.step(1);
  assert.ok(s.p.vy < -MOVE.jumpV + 20, `vy ${s.p.vy}`);
  assert.equal(s.p.airJumps, MOVE.airJumps, 'it was a ground jump, not the double jump');
});

test('P5-2: coyote time expires during a long hook pull (release+jump spends the air jump)', () => {
  const s = makeSim('wall');
  const p = s.p;
  p.x = 40 * TILE - 180; p.y = 36 * TILE - p.h; p.vx = 0; p.vy = 0;
  s.step(30);
  assert.ok(p.grounded, 'settled on the floor');
  s.select('hook');
  const target = { x: 40 * TILE, y: 25 * TILE };
  const c = s.center();
  s.aim(target.x - c.x, target.y - c.y);
  s.input.tap('fire');
  let pullStep = -1;
  for (let k = 0; k < 400 && pullStep < 0; k++) {
    s.step(1);
    if (p.ability) pullStep = k;
  }
  assert.ok(pullStep >= 0, 'hook latched and pulling');
  s.step(36); // 0.3 s airborne in the pull: three times the coyote window
  assert.ok(p.ability, 'still pulling');
  assert.equal(p.grounded, false, 'airborne during the pull');
  assert.ok(p.coyoteT <= 0, `coyote expired during the pull (coyoteT=${p.coyoteT})`);
  const airBefore = p.airJumps;
  assert.equal(airBefore, MOVE.airJumps, 'air jump still available before release');
  s.input.tap('release'); s.input.hold('jump');
  s.step(1);
  assert.equal(p.airJumps, airBefore - 1, 'the air jump was spent, not a stale-coyote ground jump');
  assert.ok(p.vy > -MOVE.jumpV + 5, `vy ${p.vy} is the air jump (${-MOVE.airJumpV}), not the ground jump (${-MOVE.jumpV})`);
});

test('jump buffering: a press shortly before landing jumps on landing', () => {
  const s = settled();
  hover(s, s.p.x + 4, 36 * TILE - 20);
  s.p.airJumps = 0;
  s.until(t => t.p.y + t.p.h > 36 * TILE - 6, 120);
  s.input.hold('jump');
  s.step(1);
  s.until(t => t.p.vy < 0, 30);
  assert.ok(s.p.vy < -200, 'jumped after landing');
});

test('momentum is preserved through the air (no hidden braking)', () => {
  assert.deepEqual(results.airDecayNoInput, baseline.airDecayNoInput);
});

test('hook grabs an enemy and yanks it toward the player', () => {
  const s = makeSim('t_imp');
  s.settle();
  const e = s.world.enemies[0], x0 = e.x;
  s.select('hook');
  const c = s.center();
  s.aim(e.x + e.w / 2 - c.x, e.y + e.h / 2 - c.y);
  s.input.tap('fire');
  let grabbed = false;
  s.step(60, () => { grabbed = grabbed || e.grabbed; });
  assert.ok(grabbed || e.x < x0 - 20, `imp moved from ${x0} to ${e.x}`);
});

test('releasing the hook leaves no hook state behind', () => {
  const s = makeSim('wall');
  s.settle();
  s.select('hook');
  const c = s.center();
  s.aim(40 * TILE - c.x, 20 * TILE - c.y);
  s.input.tap('fire');
  s.until(t => t.p.ability, 240);
  s.input.tap('release');
  s.step(1);
  const st = s.world.arsenal.states.hook;
  assert.equal(st.pull, null);
  assert.equal(s.p.ability, null);
  assert.ok(!st.hook || st.hook.state === 'retract', 'the hook only animates back');
  s.step(Math.round(1 / STEP));
  assert.equal(st.hook, null, 'and is gone within a second');
});

test('collision: hard landings and fast dashes never end inside terrain', () => {
  const s = makeSim('tall');
  hover(s, 30 * TILE, 30 * TILE);
  s.p.vy = 900;
  s.until(t => t.p.grounded, 2000);
  assert.ok(s.p.y + s.p.h <= 196 * TILE + 1e-6);
  const level = s.world.level;
  for (let x = s.p.x + 0.5; x < s.p.x + s.p.w; x += 2) {
    for (let y = s.p.y + 0.5; y < s.p.y + s.p.h; y += 2) assert.ok(!level.isSolidAt(x, y));
  }
});

test('the simulation is deterministic at the fixed step', () => {
  const run = () => {
    const s = settled();
    s.input.hold('right');
    s.input.hold('jump');
    s.step(20);
    s.aimDeg(160);
    s.select('pistol');
    s.input.tap('fire');
    s.step(10);
    s.input.tap('sword');
    s.step(120);
    return [s.p.x, s.p.y, s.p.vx, s.p.vy];
  };
  assert.deepEqual(run(), run());
});

test('STEP is 1/120 s', () => {
  assert.equal(STEP, 1 / 120);
});

test('P3-5: jump/fall/wall-slide poses follow the gravity frame, not world space', () => {
  const s = makeSim('flat');
  const p = s.p;
  const pose = patch => {
    Object.assign(p, { grounded: false, vy: 0, vx: 0, touchL: false, touchR: false, ability: null, gravSign: 1, animT: 0 }, patch);
    return playerSprite(p).img;
  };
  // Normal gravity controls.
  assert.equal(pose({ vy: -200 }), ART.player_jump[0], 'rising shows the jump pose');
  assert.equal(pose({ vy: 200 }), ART.player_fall[0], 'falling shows the fall pose');
  assert.equal(pose({ vy: 70, touchR: true }), ART.player_wall[0], 'wall slide shows the wall pose');
  // Flipped gravity: world-up velocity is local up (away from the ceiling).
  assert.equal(pose({ vy: 200, gravSign: -1 }), ART.player_jump[0], 'flipped: rising away from the ceiling shows jump');
  assert.equal(pose({ vy: -200, gravSign: -1 }), ART.player_fall[0], 'flipped: falling toward the ceiling shows fall');
  assert.equal(pose({ vy: -70, touchR: true, gravSign: -1 }), ART.player_wall[0], 'flipped: sliding toward the ceiling shows wall');
});
