// The Revenant Engine (wk_revenant): a dev-preview foe, in the Foe Lab and the Bestiary only.
// Its blink behind you (on the floor and in the air), its five cuts and their combos, the rend's
// fire wave, the glitch through your shots, and the art that draws every cut.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, col, FEET } from '../../support/works-kit.mjs';
import { createEnemy, enemyKindDef } from '../../../js/entities/enemy.js';
import { REVENANT_GLYPH, CUTS } from '../../../js/works/foes/revenant.js';
import { MAPS } from '../../../js/works/room-maps.js';
import { ROOMS } from '../../../js/works/rooms.js';
import { CUT_FRAMES, FRAMES, revenantPose } from '../../../js/works/art/actors/revenant.js';
import '../../../js/works/foes/roles.js';

const KIND = 'wk_revenant';
function start(playerCol, foeCol) {
  const s = worksSim('ZF');
  for (const o of s.world.enemies) { o.dead = true; o.respawnT = Infinity; }
  const e = createEnemy({ kind: KIND, x: col(foeCol), bottom: FEET });
  s.world.enemies.push(e);
  s.at(playerCol);
  e.cool = 0;
  const hits = [];
  s.world.damagePlayer = (n, x, y, src) => hits.push({ t: s.world.time, src });
  return { s, e, p: s.world.player, hits };
}
// Run n steps; the player never dies; collect the cuts it swings, in order.
function run(s, e, n, each = () => {}) {
  const cuts = []; let last = '';
  for (let i = 0; i < n; i++) {
    s.world.player.invulnT = 99;
    each(i);
    s.step(1);
    const tag = e.state === 'slash' ? e.cut : e.state;
    if (e.state === 'slash' && tag !== last) cuts.push(e.cut);
    last = e.state === 'slash' ? tag : e.state;
  }
  return cuts;
}

test('the Revenant is registered under a glyph no real room uses', () => {
  assert.ok(enemyKindDef(KIND), 'wk_revenant is a registered kind');
  for (const [id, map] of Object.entries(MAPS)) {
    if (id.startsWith('Z')) continue;
    assert.ok(!map.some(row => row.includes(REVENANT_GLYPH)), `${id} does not place the preview foe`);
  }
  for (const [id, r] of Object.entries(ROOMS)) if (!id.startsWith('Z') && r.map) assert.ok(!r.map.some(row => row.includes(REVENANT_GLYPH)), `${id} map`);
});

test('at mid range it blinks to your far side and cuts', () => {
  const { s, e, p, hits } = start(6, 15);
  const side0 = Math.sign(e.x - p.x);
  let landed = null;
  run(s, e, 600, () => { if (e.state === 'blinkIn' && landed === null) landed = Math.sign(e.x - p.x); });
  assert.equal(landed, -side0, 'it reappears on the other side of the player');
  assert.ok(hits.length >= 1, 'the cut after the blink lands');
});

test('you jump: it blinks into the air beside you and hangs there to cut', () => {
  const { s, e, p, hits } = start(6, 15);
  let airCut = false, floorY = e.y;
  run(s, e, 360, () => {
    if (p.grounded) { p.vy = -330; p.grounded = false; }
    if (e.state === 'slash' && e.air && e.y < floorY - 16) airCut = true;
  });
  assert.ok(airCut, 'it swings while hanging in the air, well above the floor');
  assert.ok(hits.length >= 1, 'an air cut lands');
  run(s, e, 240, () => {});
  assert.ok(!e.air && e.grounded, 'after the cut it drops back to the floor');
});

test('close up it strings different cuts, never the same one twice running', () => {
  const { s, e } = start(6, 9);
  const cuts = run(s, e, 1200);
  assert.ok(new Set(cuts).size >= 3, `at least three different cuts (${cuts.join(' ')})`);
  for (let i = 1; i < cuts.length; i++) assert.notEqual(cuts[i], cuts[i - 1], `no repeat at ${i}: ${cuts.join(' ')}`);
});

test('you are above it: the rising cut', () => {
  const { s, e, p } = start(6, 9);
  const cuts = run(s, e, 600, i => { if (p.grounded && i % 90 === 0) { p.vy = -330; p.grounded = false; } });
  assert.ok(cuts.includes('rise'), `the rising cut answers a jump (${cuts.join(' ')})`);
});

test('the spin cuts on both sides', () => {
  const { s, e, p, hits } = start(6, 12);
  s.step(1);
  e.dir = -1; p.x = e.x + e.w / 2 + 20 - p.w / 2;        // the player is behind it
  Object.assign(e, { state: 'slashWind', stateT: 0, cut: 'sweep', windT: CUTS.sweep.wind, combo: 99 });
  run(s, e, 120);
  assert.ok(hits.length >= 1, 'the spin finds the player behind it');
});

test('the ground rend sends a fire wave along the floor that burns you', () => {
  const { s, e, p, hits } = start(4, 14);
  s.step(1);
  e.dir = -1;
  Object.assign(e, { state: 'slashWind', stateT: 0, cut: 'rend', windT: CUTS.rend.wind, combo: 99 });
  let x0 = null, crawled = 0;
  run(s, e, 240, () => {
    const w = e.waves && e.waves[0];
    if (w) { if (x0 === null) x0 = w.x; crawled = Math.max(crawled, x0 - w.x); }
  });
  assert.ok(crawled > 60, `the wave crawls toward the player (${Math.round(crawled)} px)`);
  assert.ok(hits.length >= 1, 'the wave burns a player standing in its path');
});

test('the thrust lunges in and stops at the player, not past', () => {
  const { s, e, p, hits } = start(6, 12);
  s.step(1);
  e.dir = -1; e.x = p.x + 90;
  Object.assign(e, { state: 'slashWind', stateT: 0, cut: 'thrust', windT: CUTS.thrust.wind, combo: 99 });
  const x0 = e.x;
  run(s, e, 120);
  assert.ok(x0 - e.x > 40, 'it covers ground');
  assert.ok(e.x + e.w / 2 > p.x + p.w / 2 - 8, 'it does not run through the player');
  assert.ok(hits.length >= 1, 'the thrust lands');
});

test('a shot about to hit it: it glitches through and takes no damage', () => {
  const { s, e, p } = start(6, 16);
  e.cool = 5; s.step(60);
  const st = Object.values(s.world.arsenal.states).find(x => Array.isArray(x && x.bullets));
  const c = { x: e.x + e.w / 2, y: e.y + e.h / 2 }, hp = e.hp;
  st.bullets.push({ x: c.x - 100, y: c.y, vx: 420, vy: 0, life: 1, ang: 0, dead: false });
  let phased = false;
  run(s, e, 60, () => { if (e.state === 'phase') phased = true; });
  assert.ok(phased, 'it phases');
  assert.equal(e.hp, hp, 'the shot passes through');
  void p;
});

test('every cut has windup, swing and follow-through frames the art draws', () => {
  for (const cut of Object.keys(CUTS)) {
    const f = CUT_FRAMES[cut];
    assert.ok(f, `${cut} has frames`);
    for (const part of ['wind', 'swing', 'after']) {
      assert.ok(f[part].length >= 1, `${cut} ${part}`);
      for (const i of f[part]) assert.ok(i >= 0 && i < FRAMES, `${cut} ${part} frame ${i} exists`);
    }
    for (const t of [0, 0.3, 0.6, 0.99]) {
      assert.ok(f.wind.includes(revenantPose({ state: 'slashWind', cut, stateT: t, windT: 1 })), `${cut} windup pose at ${t}`);
      assert.ok(f.swing.includes(revenantPose({ state: 'slash', cut, stateT: t, slashT: 1 })), `${cut} swing pose at ${t}`);
    }
  }
  // the swings differ: five moves, five different animations
  const swings = new Set(Object.values(CUT_FRAMES).map(f => f.swing.join()));
  assert.equal(swings.size, Object.keys(CUTS).length);
});
