// The Vesper Regent. The mask and robe take hits, the wings are harmless.
// Every cast locks its geometry once. The painter reads those same lanes.
import { TILE } from '../../config.js';
import { play } from '../../core/audio.js';
import { center } from '../../core/math.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { registerBoss } from './registry.js';
import { addPart, arenaOf, banner, burst, clearEnemyShots, drawBossBar, place, wellInside } from './counterweight.js';
import { playerOverlapsBox } from '../../entities/hitboxes.js';
import { renderVesper, drawSeed } from '../art/actors/vesper.js';

const phases = [
  { name: 'Silk', order: ['fan', 'rush', 'rain', 'bloom'] },
  { name: 'Glass', order: ['shears', 'eclipse', 'rush', 'tide', 'curtain', 'rain', 'bloom'] },
  { name: 'Coronation', order: ['eclipse', 'tide', 'curtain', 'shears', 'rush', 'rain', 'bloom', 'fan'] },
];
const colors = ['#95c2aa', '#df6657', '#ffe295', '#438587'];
const health = 120;
const guns = new Set(['pistol', 'sniper', 'machinegun', 'rpg']);
const gunBudget = 4;
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));

function enter(s, state) {
  if (state === 'hunt') s.gunLeft = gunBudget;
  s.startX = s.x;
  s.startY = s.y;
  s.state = state;
  s.t = 0;
}

function create(world, run, info) {
  const A = arenaOf(world, info);
  let row = 0;
  const column = Math.floor(A.kx / TILE);
  while (row < A.floorRow - 1 && world.level.isSolidTile(column, row)) row++;
  A.ceiling = row * TILE;
  const s = {
    gunLeft: gunBudget,
    name: 'vesper', info, A, x: A.kx, y: A.floorY - 60,
    bank: 0, facing: -1, active: false, defeated: false, hp: health, max: health, phase: 1,
    state: 'dormant', time: 0, t: 0, flash: 0, step: 0, move: null,
  };
  s.body = addPart(world, 'vs_regent', s.x, s.y, { boss: s });
  return s;
}

registerEnemyKind('vs_regent', {
  w: 20, h: 42, hp: Infinity, anchored: true,
  init(e) { e.contact = false; },
  update() {},
  render() {},
  block(world, e, amount, source) {
    const s = e.boss;
    if (!s?.active || s.state === 'molt' || s.state === 'intro' || !(amount > 0)) return true;
    const floor = health * (3 - s.phase) / 3;
    // Switching guns shares one allowance per attack. Save recoil for the climb.
    if (guns.has(source)) {
      amount = Math.min(s.gunLeft, amount * (world.player.grounded ? 0.35 : 0.65));
      if (amount <= 0) return true;
      s.gunLeft -= amount;
    }
    s.hp = Math.max(floor, s.hp - (source === 'reflect' ? 5 : amount));
    s.flash = 0.055;
    if (s.hp > floor) return false;

    clearEnemyShots(world);
    s.volley = [];
    s.move = null;
    burst(world, s.x, s.y, 28, colors, 130);
    world.effects.addShake(3);
    if (s.hp === 0) {
      s.active = false;
      s.defeated = true;
      e.dead = true;
      e.respawnT = Infinity;
      enter(s, 'dying');
      play('explosion', { e });
    } else {
      s.phase++;
      s.step = 0;
      enter(s, 'molt');
      play('portal', { e });
      banner(world, 'THE VESPER REGENT', s.phase === 2 ? 'Glass · Dash up or fire down' : 'Coronation · Dash up or fire down', 1.35);
    }
    return false;
  },
});

function lock(s, pc) {
  const { left, right, floorY } = s.A;
  const order = phases[s.phase - 1].order;
  s.move = order[s.step++ % order.length];
  s.wind = 0.86 - 0.09 * (s.phase - 1);
  s.from = s.x;
  s.castY = s.y;
  s.target = clamp(pc.x, left + 12, right - 12);
  s.end = clamp(pc.x + (pc.x < s.x ? -72 : 72), left + 84, right - 84);
  // If the wall blocks the charge, cross back into the arena instead.
  if (Math.abs(s.end - s.x) < 42) s.end = s.x + (s.x < s.A.kx ? 128 : -128);
  s.angle = Math.atan2(pc.y - s.y, pc.x - s.x);
  s.lanes = [];
  s.angles = [];
  if (s.move === 'fan' || s.move === 'bloom') {
    const ring = s.move === 'bloom';
    const n = ring ? 8 + s.phase * 2 : 3 + s.phase * 2;
    for (let i = 0; i < n; i++) {
      s.angles.push(s.angle + (ring ? i * Math.PI * 2 / n : (i - (n - 1) / 2) * 0.24));
    }
  } else if (s.move === 'rain' || s.move === 'shears') {
    const rain = s.move === 'rain';
    const count = rain ? s.phase + 1 : 1;
    for (let i = -count; i <= count; i++) {
      const x = s.target + i * (rain ? 42 : 64);
      if (x > left && x < right) s.lanes.push(x);
    }
  } else if (s.move === 'curtain') {
    s.wind = 1.05;
    const direction = s.target < (left + right) / 2 ? 1 : -1;
    const gap = clamp(s.target + direction * 136, left + 36, right - 36);
    s.lanes = [gap - 32, gap + 32];
  } else if (s.move === 'eclipse') {
    s.wind = 1.1;
    s.depth = Math.min(100, (floorY - s.A.ceiling) / 2);
    s.lineY = floorY - s.depth;
  }
  enter(s, 'wind');
  play('enemyCharge', { e: s.body, dur: s.wind });
}

function fire(world, s) {
  enter(s, 'strike');
  s.hit = false;
  s.duration = s.move === 'rush' ? 0.38 : s.move === 'shears' ? 0.34 : 0.25;
  const speed = 112 + s.phase * 17;
  s.volley = [];
  function seed(delay, x, y, vx, vy, grav = 0) {
    s.volley.push({ delay, x, y, vx, vy, grav });
  }
  // Keep the origin fixed while the caster recoils between volleys.
  s.angles.forEach((a, i) => {
    const bloom = s.move === 'bloom';
    const delay = bloom ? (i % 2) * 0.16 : Math.abs(i - (s.angles.length - 1) / 2) * 0.045;
    const v = speed + (bloom ? 0 : 30);
    seed(delay, s.x, s.y, v * Math.cos(a), v * Math.sin(a));
  });
  if (s.move === 'rain') {
    for (const x of s.lanes) seed(Math.abs(x - s.target) / 840, x, s.A.ceiling + 4, 0, 98, 470);
  } else if (s.move === 'tide') {
    for (const d of [-1, 1]) {
      for (let j = 0; j < 3; j++) seed(0, s.x, s.A.floorY - 6 - j * 9, d * (speed + 44 - j * 14), -j * 29, j * 91);
    }
  } else if (s.move === 'shears') {
    for (const x of s.lanes) burst(world, x, s.A.floorY, 14, colors, 110, 0.36);
  } else if (s.move === 'eclipse') {
    for (const x of [s.A.left, s.A.right]) burst(world, x, s.lineY, 20, colors, 155, 0.4);
  }
  release(world, s);
  if (!s.angles.length) play('slash', { e: s.body });
  burst(world, s.x, s.y, 10, colors, 90, 0.28);
}

function release(world, s) {
  while (s.volley?.length) {
    const i = s.volley.findIndex(shot => shot.delay <= s.t);
    if (i < 0) break;
    const [shot] = s.volley.splice(i, 1);
    const rain = s.move === 'rain';
    // Rain crosses intermediate ledges and expires at the arena floor.
    const life = rain ? (Math.sqrt(shot.vy ** 2 + 2 * shot.grav * (s.A.floorY - shot.y)) - shot.vy) / shot.grav : 4;
    fireHostile(world, s.body, shot.x, shot.y, shot.vx, shot.vy, life, {
      ghost: rain,
      r: 4, damage: 1, draw: drawSeed, burstColors: colors, grav: shot.grav, form: s.move,
    });
  }
}

function strike(world, s) {
  release(world, s);
  const p = world.player, floor = s.A.floorY;
  let hit = false;
  if (s.move === 'rush') {
    const k = Math.min(1, s.t / s.duration);
    s.x = s.from + (s.end - s.from) * ease(k);
    s.y = floor - 26 - 8 * k ** 4;
    hit = playerOverlapsBox(p, world, s.x - 16, floor - 40, 32, 40);
  } else if (s.move === 'shears') {
    hit = s.lanes.some(x => playerOverlapsBox(p, world, x - 8, s.A.ceiling, 16, floor - s.A.ceiling));
  } else if (s.move === 'curtain') {
    // Everything outside the escape gap burns, at any height.
    const [lo, hi] = s.lanes, far = 1e5;
    hit = playerOverlapsBox(p, world, lo - far, -far, far, 2 * far) || playerOverlapsBox(p, world, hi, -far, far, 2 * far);
  } else if (s.move === 'eclipse') {
    hit = playerOverlapsBox(p, world, s.A.left, s.lineY, s.A.width, floor - s.lineY);
  }
  if (hit && !s.hit) {
    s.hit = true;
    world.damagePlayer(1, s.x, s.y, 'vesper');
  }
  if (s.t >= s.duration) {
    if (s.move === 'rush') burst(world, s.end, floor, 22, colors, 135, 0.34);
    enter(s, 'hunt');
    s.move = null;
  }
}

function ease(k) {
  return k * k * (3 - 2 * k);
}

// Commit to a curved pass so crossing under the Regent never flips its path mid-flight.
function hunt(s, pc) {
  const { left, right, floorY, kx } = s.A;
  const duration = 0.82 - 0.1 * s.phase;
  const k = Math.min(1, s.t / duration);
  if (s.goalX == null) {
    const side = Math.sign(pc.x - s.x) || 1;
    let goal = pc.x - side * 65;
    if (Math.abs(goal - s.x) < 56) goal = pc.x + side * 66;
    if (goal < left + 84 || goal > right - 84) goal = pc.x + (pc.x < kx ? 110 : -110);
    s.goalX = clamp(s.x + clamp(goal - s.x, -154, 154), left + 84, right - 84);
    s.goalY = clamp(pc.y - 31, floorY - 125, floorY - 38);
  }
  s.x = s.startX + (s.goalX - s.startX) * ease(k);
  s.y = s.startY + (s.goalY - s.startY) * ease(k) - 31 * Math.sin(Math.PI * k) ** 2;
  if (k === 1) {
    s.goalX = null;
    lock(s, pc);
  }
}

function gather(s) {
  const k = Math.min(1, s.t / s.wind);
  const floor = s.A.floorY;
  const height = { rush: 26, rain: 98, shears: 84, tide: 31, eclipse: 69 }[s.move];
  const endY = height ? floor - height : s.castY;
  const lift = s.move === 'rush' || s.move === 'tide' ? 26 : 13;
  s.y = s.castY + (endY - s.castY) * ease(k) - lift * Math.sin(Math.PI * k) ** 2;
}

function update(world, s, dt) {
  s.t += dt;
  s.time += dt;
  s.flash = Math.max(0, s.flash - dt);
  const pc = center(world.player);
  if (s.defeated) {
    if (s.state === 'dying' && s.t >= 0.55) enter(s, 'dead');
    return;
  }
  if (!s.active) {
    if (!wellInside(world, s.info, s.A, 3)) return;
    s.active = true;
    enter(s, 'intro');
    banner(world, 'THE VESPER REGENT', 'Strike the mask. Return the seeds.', 1.7);
    play('portal', { e: s.body });
  }
  const prevX = s.x;
  if (s.state === 'intro' || s.state === 'molt') {
    const k = Math.min(1, s.t / 1.05);
    s.y = s.startY + (s.A.floorY - 62 - s.startY) * ease(k) - 33 * Math.sin(Math.PI * k) ** 2;
    if (k === 1) enter(s, 'hunt');
  } else if (s.state === 'hunt') hunt(s, pc);
  else if (s.state === 'wind') {
    gather(s);
    if (s.t >= s.wind) fire(world, s);
  } else if (s.state === 'strike') {
    if (s.move !== 'rush') s.y = s.startY - 9 * Math.sin(Math.PI * Math.min(1, s.t / s.duration));
    strike(world, s);
  }
  const velocity = (s.x - prevX) / Math.max(dt, 0.001);
  const turn = Math.abs(velocity) > 55 ? velocity : pc.x - s.x;
  s.facing += (clamp(turn / 35, -1, 1) - s.facing) * (1 - Math.exp(-10 * dt));
  s.bank += (clamp(velocity / 620, -0.54, 0.54) - s.bank) * (1 - Math.exp(-16 * dt));
  place(s.body, s.x, s.y);
}

registerBoss('vesper', {
  create, update, defeated: s => s.defeated, render: renderVesper,
  title: 'THE VESPER REGENT FALLS', subtitle: 'The last thread comes loose',
  drawBar(ctx, world, s, view) {
    if (s.active) drawBossBar(ctx, view, 'VESPER REGENT · ' + phases[s.phase - 1].name.toUpperCase(),
      s.hp / health, s.phase, 3, s.state !== 'intro' && s.state !== 'molt');
  },
});
