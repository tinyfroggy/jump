import { MOVE } from '../config.js';
import { approach, center, rand, pick } from '../core/math.js';
import { ART, frameOf, drawSprite } from '../core/art.js';
import { play } from '../core/audio.js';
import { moveBody } from '../world/physics.js';

const ENEMY = {
  w: 10, h: 13, hp: 3, walkSpeed: 25, walkAccel: 400,
  groundFriction: 500, airFriction: 60,
  hurtTime: 0.2, hitStun: 0.3, respawnTime: 2.5,
};

export function createEnemy({ x: cx, bottom }) {
  const e = {
    w: ENEMY.w, h: ENEMY.h, vx: 0, vy: 0, hitX: 0, hitY: 0, grounded: false,
    dir: -1, hp: ENEMY.hp, hurtT: 0, stunT: 0, grabbed: false,
    dead: false, respawnT: 0, animT: Math.random(),
    spawnX: cx - ENEMY.w / 2, spawnY: bottom - ENEMY.h,
  };
  e.x = e.spawnX;
  e.y = e.spawnY;
  return e;
}

function respawn(e) {
  Object.assign(e, { dead: false, hp: ENEMY.hp, x: e.spawnX, y: e.spawnY, vx: 0, vy: 0, stunT: 0 });
}

export function enemyAt(world, x, y, pad = 0) {
  return world.enemies.find(e => !e.dead
    && x >= e.x - pad && x <= e.x + e.w + pad
    && y >= e.y - pad && y <= e.y + e.h + pad);
}

export function damageEnemy(world, e, amount) {
  e.hp -= amount;
  e.hurtT = ENEMY.hurtTime;
  e.stunT = Math.max(e.stunT, ENEMY.hitStun);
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

export function updateEnemy(world, e, dt) {
  e.animT += dt;
  e.hurtT -= dt;
  e.stunT -= dt;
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

export function renderEnemy(g, e) {
  if (e.dead) return;
  const img = e.hurtT > 0 ? ART.enemy_hurt[0] : frameOf('enemy_idle', e.animT, 2);
  const flip = e.vx > 1 ? false : e.vx < -1 ? true : e.dir < 0;
  drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2, { flip });
}
