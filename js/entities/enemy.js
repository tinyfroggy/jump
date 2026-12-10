import { MOVE } from '../config.js';
import { TURRET } from '../tuning.js';
import { approach, center, rand, pick } from '../core/math.js';
import { ART, frameOf, drawSprite } from '../core/art.js';
import { play } from '../core/audio.js';
import { moveBody } from '../world/physics.js';
import { fireHostile } from './hostile.js';

const ENEMY = {
  w: 10, h: 13, hp: 3, walkSpeed: 25, walkAccel: 400,
  groundFriction: 500, airFriction: 60,
  hurtTime: 0.2, hitStun: 0.3, respawnTime: 2.5,
};

// Kinds:
//   imp    - the original walking enemy (default)
//   dummy  - anchored floating training target for pogo practice; never dies
//   turret - anchored training turret that fires slow, deflectable orbs; never dies
const KINDS = {
  imp: { w: ENEMY.w, h: ENEMY.h, hp: ENEMY.hp, anchored: false },
  dummy: { w: 10, h: 12, hp: Infinity, anchored: true },
  turret: { w: 10, h: 10, hp: Infinity, anchored: true },
};

export function createEnemy(spawn) {
  const kind = spawn.kind || 'imp', k = KINDS[kind];
  const cx = spawn.x, bottom = spawn.bottom;
  const e = {
    kind, w: k.w, h: k.h, vx: 0, vy: 0, hitX: 0, hitY: 0, grounded: false, anchored: k.anchored,
    dir: -1, hp: k.hp, hurtT: 0, stunT: 0, grabbed: false,
    dead: false, respawnT: 0, animT: Math.random(),
    spawnX: cx - k.w / 2, spawnY: bottom - k.h,
  };
  if (kind === 'turret') {
    const ang = (spawn.angle || 0) * Math.PI / 180;
    Object.assign(e, {
      aimMode: spawn.aim || 'fixed', fireDir: { x: Math.cos(ang), y: Math.sin(ang) },
      interval: spawn.interval || TURRET.interval, speed: spawn.speed || TURRET.speed,
      range: spawn.range || 240, phase: spawn.phase || 0, fireT: spawn.phase || 0,
    });
    e.fireT = e.interval - (spawn.phase || 0);
  }
  e.x = e.spawnX;
  e.y = e.spawnY;
  return e;
}

export function resetEnemy(e) {
  Object.assign(e, { dead: false, x: e.spawnX, y: e.spawnY, vx: 0, vy: 0, stunT: 0, hurtT: 0, grabbed: false });
  e.hp = KINDS[e.kind].hp;
  if (e.kind === 'turret') e.fireT = e.interval - (e.phase || 0);
}

function respawn(e) {
  resetEnemy(e);
}

export function enemyAt(world, x, y, pad = 0) {
  return world.enemies.find(e => !e.dead
    && x >= e.x - pad && x <= e.x + e.w + pad
    && y >= e.y - pad && y <= e.y + e.h + pad);
}

export function damageEnemy(world, e, amount) {
  e.hp -= amount;
  e.hurtT = ENEMY.hurtTime;
  e.stunT = Math.max(e.stunT, e.kind === 'turret' ? TURRET.stun : ENEMY.hitStun);
  play('hurt');
  if (e.hp > 0) return;
  e.dead = true;
  e.respawnT = ENEMY.respawnTime;
  e.grabbed = false;
  const c = center(e);
  for (let i = 0; i < 14; i++) {
    world.effects.particle(c.x, c.y, rand(-120, 120), rand(-160, 20), rand(0.4, 0.8), pick(['#d0503c', '#7a2e3a', '#f2c49b']), 500);
  }
}

function patrol(world, e, dt) {
  e.vx = approach(e.vx, e.dir * ENEMY.walkSpeed, ENEMY.walkAccel * dt);
  const aheadX = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
  const ledge = !world.level.isSolidAt(aheadX, e.y + e.h + 2);
  const wall = world.level.isSolidAt(aheadX, e.y + e.h / 2);
  if (ledge || wall) e.dir *= -1;
}

export function turretAim(world, e) {
  if (e.aimMode !== 'player') return e.fireDir;
  const c = center(e), pc = center(world.player);
  const dx = pc.x - c.x, dy = pc.y - c.y, l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

function updateTurret(world, e, dt) {
  if (world.turretsOn === false || e.stunT > 0) {
    e.fireT = Math.max(e.fireT, Math.min(e.interval, TURRET.telegraph + 0.2));
    return;
  }
  const c = center(e), pc = center(world.player);
  if (Math.hypot(pc.x - c.x, pc.y - c.y) > e.range) return;
  e.fireT -= dt;
  if (e.fireT > 0) return;
  e.fireT += e.interval;
  const d = turretAim(world, e);
  fireHostile(world, e, c.x + d.x * 7, c.y + d.y * 7, d.x * e.speed, d.y * e.speed);
}

export function updateEnemy(world, e, dt) {
  e.animT += dt;
  e.hurtT -= dt;
  e.stunT -= dt;
  if (e.anchored) {
    // Anchored training targets ignore knockback and gravity.
    e.x = e.spawnX;
    e.y = e.spawnY;
    e.vx = 0;
    e.vy = 0;
    e.grabbed = false;
    if (e.kind === 'turret') updateTurret(world, e, dt);
    return;
  }
  if (e.dead) {
    e.respawnT -= dt;
    if (e.respawnT <= 0) respawn(e);
    return;
  }
  if (e.grabbed) { moveBody(world.level, e, dt); return; }
  e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall);
  if (e.stunT > 0 || !e.grounded) e.vx = approach(e.vx, 0, (e.grounded ? ENEMY.groundFriction : ENEMY.airFriction) * dt);
  else patrol(world, e, dt);
  moveBody(world.level, e, dt);
  if (world.level.isBelowWorld(e.y)) Object.assign(e, { x: e.spawnX, y: e.spawnY, vx: 0, vy: 0 });
}

function drawTurretAim(g, world, e) {
  const c = center(e), d = turretAim(world, e);
  const warn = e.fireT < TURRET.telegraph && world.turretsOn !== false && e.stunT <= 0;
  g.fillStyle = warn ? '#ff5fa0' : 'rgba(255,95,160,0.45)';
  const len = warn ? 16 : 9;
  for (let i = 7; i < len; i += 2) g.fillRect(Math.round(c.x + d.x * i), Math.round(c.y + d.y * i), 1, 1);
}

export function renderEnemy(g, e, world) {
  if (e.dead) return;
  if (e.kind === 'dummy') {
    const img = ART.enemy_dummy[e.hurtT > 0 ? 1 : 0];
    const bob = Math.round(Math.sin(e.animT * 2.5) * 1);
    drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2 + bob);
    return;
  }
  if (e.kind === 'turret') {
    const warn = e.fireT < TURRET.telegraph && world && world.turretsOn !== false && e.stunT <= 0;
    const img = ART.enemy_turret[e.hurtT > 0 ? 2 : warn ? 1 : 0];
    drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2 + 1);
    if (world) drawTurretAim(g, world, e);
    return;
  }
  const img = e.hurtT > 0 ? ART.enemy_hurt[0] : frameOf('enemy_idle', e.animT, 2);
  const flip = e.vx > 1 ? false : e.vx < -1 ? true : e.dir < 0;
  drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2, { flip });
}
