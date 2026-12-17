import { updateHostiles } from '../../../js/entities/hostile.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { damageEnemy } from '../../../js/entities/enemy.js';
import { installShowMeArena, showMeRoster } from '../../../js/works/world/showme.js';
import { vesperSprite } from '../../../js/works/art/actors/vesper.js';

function arena(grant) {
  const sim = worksSim(null);
  const item = showMeRoster().find(r => r.boss === 'vesper');
  assert.equal(item.group, 'boss');
  works.devEnterRoom(sim.world, installShowMeArena(item), null, grant);
  sim.run.showMe = item;
  sim.step(150);
  const { st, impl } = sim.run.boss;
  assert.equal(st.state, 'hunt');
  return { sim, world: sim.world, st, impl };
}

test('Regent banks through a committed arc and keeps the smaller body centered', () => {
  const { world, st, impl } = arena();
  const goal = st.goalX;
  world.player.x = goal < st.x ? st.A.right - 30 : st.A.left + 30;
  let peak = st.y, bank = 0;
  while (st.state === 'hunt' && st.t < 1) {
    impl.update(world, st, 1 / 120);
    peak = Math.min(peak, st.y);
    bank = Math.max(bank, Math.abs(st.bank));
    assert.equal(st.body.x + st.body.w / 2, st.x);
    assert.equal(st.body.y + st.body.h / 2, st.y);
  }
  assert.deepEqual([st.body.w, st.body.h], [20, 42]);
  assert.equal(st.x, goal);
  assert.ok(peak < st.y - 15);
  assert.ok(bank > 0.1);
});

test('Vesper Regent locks each cast, telegraphs all eight moves and keeps its wing clearance', () => {
  const { world, st, impl } = arena();
  const seen = new Set();
  world.damagePlayer = () => {};
  const g = document.createElement('canvas').getContext('2d');
  for (const phase of [1, 2, 3]) {
    assert.equal(st.phase, phase);
    let lock;
    for (let i = 0; i < 2400; i++) {
      const state = st.state;
      impl.update(world, st, 1 / 120);
      assert.ok(st.x >= st.A.left + 84 && st.x <= st.A.right - 84);
      if (state !== 'wind' && st.state === 'wind') {
        assert.ok(st.wind >= 0.5);
        lock = [st.end, st.lineY, ...st.angles, ...st.lanes];
        world.player.x = world.player.x < 300 ? 390 : 180;
        impl.render(g, world, st);
      }
      if (state === 'wind' && st.state === 'strike') {
        assert.deepEqual([st.end, st.lineY, ...st.angles, ...st.lanes], lock);
        seen.add(st.move);
        impl.render(g, world, st);
      }
    }
    damageEnemy(world, st.body, st.max, 'sword');
    assert.equal(world.hostiles.length, 0);
    if (phase < 3) {
      assert.equal(st.state, 'molt');
      const hp = st.hp;
      damageEnemy(world, st.body, st.max, 'sword');
      assert.equal(st.hp, hp, 'no skipping phases');
    }
  }
  assert.deepEqual(seen, new Set(['rain', 'fan', 'bloom', 'tide', 'rush', 'shears', 'eclipse', 'curtain']));
  assert.equal(vesperSprite('head'), vesperSprite('head'));
});

test('Regent volleys unfold from the locked origin and stop when the phase breaks', () => {
  const { world, st, impl } = arena();
  const tick = () => impl.update(world, st, 1 / 120);
  for (let i = 0; i < 220 && st.state !== 'strike'; i++) tick();
  assert.equal(st.move, 'fan');
  assert.equal(world.hostiles.length, 1);
  const first = world.hostiles[0];
  assert.ok(Math.abs(Math.atan2(first.vy, first.vx) - st.angle) < 1e-6);
  for (let i = 0; i < 6; i++) tick();
  assert.equal(world.hostiles.length, 3);
  assert.ok(world.hostiles.every(o => o.x === first.x && o.y === first.y));
  assert.ok(st.volley.length > 0);
  damageEnemy(world, st.body, st.max, 'sword');
  assert.equal(st.volley.length, 0);
  for (let i = 0; i < 30; i++) tick();
  assert.equal(world.hostiles.length, 0);
});

test('Regent alternates bloom petals, accelerates rain and sends mirrored tide crests', () => {
  for (const [phase, step, move] of [[1, 3, 'bloom'], [3, 5, 'rain'], [2, 3, 'tide']]) {
    const { world, st, impl } = arena();
    Object.assign(st, { phase, step });
    const tick = () => impl.update(world, st, 1 / 120);
    for (let i = 0; i < 220 && st.state !== 'strike'; i++) tick();
    assert.equal(st.move, move);
    const shots = world.hostiles;
    if (move === 'bloom') {
      assert.equal(shots.length, st.angles.length / 2);
      for (let i = 0; i < 20; i++) tick();
      assert.equal(shots.length, st.angles.length);
    } else if (move === 'rain') {
      assert.deepEqual(shots.map(o => o.x), [st.target]);
      for (let i = 0; i < 26; i++) tick();
      assert.deepEqual(shots.map(o => o.x).sort((a, b) => a - b), st.lanes);
      assert.ok(shots.every(o => o.grav > 0 && o.vy > 0));
    } else {
      for (const d of [-1, 1]) {
        const crest = shots.filter(o => o.vx * d > 0);
        assert.ok(crest.some(o => o.vy < 0 && o.grav > 0));
        assert.ok(crest.some(o => o.vy === 0 && o.grav === 0));
      }
    }
  }
});

test('Vesper Regent rewards deflections, clears the arena and can be fought again', () => {
  const { sim, world, st } = arena();
  st.body.hitBy = 'reflect';
  damageEnemy(world, st.body, 1, 'reflect');
  st.body.hitBy = null;
  assert.equal(st.hp, st.max - 5);
  for (let i = 0; i < 3; i++) {
    damageEnemy(world, st.body, st.max, 'sword');
    sim.step(145);
  }
  assert.equal(st.body.dead, true);
  assert.equal(sim.run.ui?.won, true);
  assert.equal(sim.run.complete, false);
  const retry = arena().st;
  assert.equal(retry.hp, retry.max);
  assert.equal(retry.phase, 1);
});

test('Vesper Regent beams allow a dodge and only hit once per cast', () => {
  const { world, st, impl } = arena();
  let hits = 0;
  world.damagePlayer = () => hits++;
  for (const move of ['shears', 'eclipse']) {
    const p = world.player;
    Object.assign(st, { state: 'strike', move, t: 0, duration: 0.3, hit: false,
      lanes: [p.x + 4], lineY: p.y + 5 });
    const { x, y } = p;
    p.x += 50;
    p.y -= 50;
    impl.update(world, st, 1 / 120);
    assert.equal(st.hit, false);
    Object.assign(p, { x, y });
    for (let i = 0; i < 12; i++) impl.update(world, st, 1 / 120);
    assert.equal(st.hit, true);
  }
  assert.equal(hits, 2);
});

// Drive the same movement, aim, sword and fire inputs available in the arena.
function duel(sim, tick) {
  const { input, world } = sim;
  const p = world.player, s = world.works.boss.st;
  const dx = s.x - p.x - 6, dy = s.y - p.y - 7;
  const casting = s.state === 'wind' || s.state === 'strike';
  let move = dx;
  if (casting && (s.move === 'shears' || s.move === 'rain')) {
    const gap = s.move === 'rain' ? 21 : 32;
    move = s.target + (s.target < s.A.kx ? gap : -gap) - p.x - 5;
  }
  const curtain = casting && s.move === 'curtain';
  if (curtain) move = (s.lanes[0] + s.lanes[1]) / 2 - p.x - p.w / 2;
  input.release('left');
  input.release('right');
  if (Math.abs(move) > 5) input.hold(move < 0 ? 'left' : 'right');
  if (casting && s.move === 'shears') return;
  if (curtain) {
    sim.aim(Math.sign(move), 0);
    if (Math.abs(move) > 78 && world.sword.cooldown <= 0) input.tap('sword');
    return;
  }
  const remaining = s.wind - s.t;
  if (casting && s.move === 'eclipse') {
    sim.aim(0, -1);
    if (remaining < 0.56) input.hold('jump');
    if (s.state === 'wind' && remaining < 0.22 && world.sword.cooldown <= 0) input.tap('sword');
    return;
  }
  if (s.state === 'wind' && ['rush', 'tide'].includes(s.move) && remaining < 0.23) input.hold('jump');
  else input.release('jump');
  sim.aim(dx, dy);
  if (tick % 12 === 0) input.tap('fire');
  const parry = s.state === 'wind' && ['fan', 'bloom', 'tide'].includes(s.move);
  if (world.sword.cooldown <= 0 && (!parry || remaining > 0.2 || remaining < 0.065)) input.tap('sword');
}

test('Vesper Regent can be beaten through player inputs in 1v1', () => {
  const sim = worksSim(null);
  const item = showMeRoster().find(r => r.boss === 'vesper');
  works.devEnterRoom(sim.world, installShowMeArena(item), null, { guns: works.GUN_IDS, hook: true });
  sim.run.showMe = item;
  for (let i = 0; i < 120 * 90 && !sim.run.ui; i++) {
    duel(sim, i);
    sim.step();
  }
  assert.equal(sim.run.ui?.won, true);
  assert.equal(sim.run.deaths, 0);
});

test('Regent shears and rain reach the top of the tall arena', () => {
  for (const [phase, step] of [[2, 0], [1, 2]]) {
    const { world, st, impl } = arena();
    Object.assign(st, { phase, step });
    const p = world.player;
    p.y = 32;
    let hits = 0;
    world.damagePlayer = () => hits++;
    const tick = () => impl.update(world, st, 1 / 120);
    for (let i = 0; i < 220 && st.state !== 'strike'; i++) tick();
    assert.equal(st.A.ceiling, 16);
    if (phase === 2) {
      tick();
      assert.equal(hits, 1);
    } else {
      const feather = world.hostiles[0];
      assert.equal(feather.y - feather.r, st.A.ceiling);
      p.y = st.A.floorY - p.h;
      for (let i = 0; i < 180; i++) updateHostiles(world, 1 / 120);
      assert.equal(hits, 1);
    }
  }
});

test('Gun swaps share a cap until the next hunt, while sword and returns still land', () => {
  const { world, st, impl } = arena();
  const hit = (source, amount) => damageEnemy(world, st.body, amount, source);
  world.player.grounded = true;
  hit('sniper', 5);
  assert.equal(st.hp, st.max - 1.75);
  world.player.grounded = false;
  hit('pistol', 3);
  assert.equal(st.hp, st.max - 3.7);
  hit('rpg', 2);
  for (let i = 0; i < 50; i++) hit('machinegun', 0.14);
  assert.equal(st.hp, st.max - 4);
  hit('sword', 1);
  hit('reflect', 2);
  assert.equal(st.hp, st.max - 10);
  for (let i = 0; i < 240 && !st.gunLeft; i++) impl.update(world, st, 1 / 120);
  hit('sniper', 5);
  assert.equal(st.hp, st.max - 13.25);
});

test('Eclipse requires extra height from the flat floor', () => {
  for (const action of ['jump', 'sword', 'fire']) {
    const { sim, world, st } = arena({ guns: ['pistol'] });
    Object.assign(st, { phase: 3, step: 0 });
    world.player.x = st.A.kx;
    for (let i = 0; i < 100 && st.state !== 'wind'; i++) sim.step();
    assert.equal(st.move, 'eclipse');
    sim.aim(0, action === 'sword' ? -1 : 1);
    for (let i = 0; i < 170; i++) {
      if (i === 65) sim.input.hold('jump');
      if (i === 98) sim.input.release('jump');
      if (i === 100) sim.input.hold('jump');
      if (i === 113 && action !== 'jump') sim.input.tap(action);
      sim.step();
    }
    assert.equal(st.hit, action === 'jump', action);
  }
});

test('Curtain leaves a locked escape lane reachable by dashing from either wall', () => {
  for (const direction of [-1, 1]) {
    const { sim, world, st } = arena();
    Object.assign(st, { phase: 2, step: 4 });
    const p = world.player;
    p.x = direction > 0 ? st.A.left : st.A.right - p.w;
    for (let i = 0; i < 100 && st.state !== 'wind'; i++) sim.step();
    assert.equal(st.move, 'curtain');
    const [lo, hi] = st.lanes;
    assert.ok(p.x + p.w < lo || p.x > hi);
    sim.aim(direction, 0);
    for (let i = 0; i < 165; i++) {
      if (i === 24) sim.input.tap('sword');
      const key = direction > 0 ? 'right' : 'left';
      if (i >= 24 && direction * ((lo + hi - p.w) / 2 - p.x) > 5) sim.input.hold(key);
      else sim.input.release(key);
      sim.step();
    }
    assert.equal(st.hit, false);
    assert.ok(p.x >= lo && p.x + p.w <= hi);
  }
});
