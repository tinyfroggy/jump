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

// Capability: a practice TARGET. One explicit profile instead of special cases at
// every hit site. A target
//   - is anchored: never moved by knockback, gravity, blasts or the hook (pushEnemy
//     ignores it; updateEnemy pins it to its spawn point),
//   - is immortal (hp Infinity) and has no AI and no attacks,
//   - still participates in every hit test (enemyAt / sword / blasts / reflected orbs),
//   - counts hits and damage taken (dev overlay) and gives local feedback.
// For the hook a target is an ANCHOR: the hook latches to it like terrain and pulls
// the player; the target itself is never dragged. Rockets that touch a target explode
// with cause 'enemy', so a target is not RPG terrain (no self-launch).
const TARGET = { anchored: true, target: true, hp: Infinity };

// Kinds:
//   imp           - the original walking enemy (default)
//   dummy         - floating pogo target from M1 (target capability, keeps its bob)
//   turret        - anchored training turret that fires slow, deflectable orbs; never dies
//   training      - straw training dummy on a post, standing on the ground (no motion)
//   training_hang - the same dummy suspended on a rope (no motion)
const KINDS = {
  imp: { w: ENEMY.w, h: ENEMY.h, hp: ENEMY.hp, anchored: false },
  dummy: { w: 10, h: 12, ...TARGET, art: 'enemy_dummy', bob: true },
  turret: { w: 10, h: 10, hp: Infinity, anchored: true },
  training: { w: 10, h: 13, ...TARGET, art: 'enemy_training', artBelow: 7 },
  training_hang: { w: 10, h: 13, ...TARGET, art: 'enemy_training_hang', artBelow: 0 },
};

export const isTarget = e => !!KINDS[e.kind].target;

// Max HP of a foe: its own maxHp (custom boss fights) or its kind's hp. Infinity (targets,
// turrets) stays Infinity.
export const foeMaxHp = e => {
  const m = e.maxHp ?? (KINDS[e.kind] ? KINDS[e.kind].hp : undefined);
  return m === undefined ? Infinity : m;
};

// Poise: a medium, big or elite foe (3+ max HP) shrugs off hit-stun. A landed hit still
// damages it, but it never cancels or resets its telegraph, attack or cooldown, so sword
// (or gun) spam cannot stun-lock it still. Small fodder (<= 2 HP) stuns as before. The Hook
// (grabbed), a hook-drop stun and a charger's wall-stun can still stop a poised foe: those
// are positional commitments, not landed-hit stun.
export const foePoised = e => Number.isFinite(foeMaxHp(e)) && foeMaxHp(e) >= 3;

// Extra kinds registered by a mode (The First Trial: js/chapter/enemies.js). A registered kind
// owns its behaviour through optional hooks; the hit tests (enemyAt, sword, projectiles, blasts,
// reflected orbs) treat it like any other enemy:
//   init(e, spawn)            extra fields at creation and on reset
//   update(world, e, dt)      AI and movement while alive (replaces patrol)
//   render(g, e, world)       drawing
//   block(world, e, amount)   return true to ignore a hit (shields); e.pushDir = last hit direction
//   onDeath(world, e)         after it dies
//   respawn                   seconds until it returns (default: never; the room reload revives it)
// The definition of a kind (a mode can build a reskin on an existing behaviour).
export const enemyKindDef = kind => KINDS[kind];

export function registerEnemyKind(kind, def) {
  KINDS[kind] = { anchored: false, ...def, custom: true };
}

export function createEnemy(spawn) {
  const kind = spawn.kind || 'imp', k = KINDS[kind];
  const cx = spawn.x, bottom = spawn.bottom - (k.artBelow || 0);
  const e = {
    kind, w: k.w, h: k.h, vx: 0, vy: 0, hitX: 0, hitY: 0, grounded: false, anchored: k.anchored,
    target: !!k.target, hits: 0, damageTaken: 0,
    dir: -1, hp: k.hp, speedMul: k.speedMul || 1, damage: k.damage || 1, hurtT: 0, stunT: 0, grabbed: false,
    dead: false, respawnT: 0, animT: Math.random(),
    spawnX: cx - k.w / 2, spawnY: bottom - k.h, spawn,
  };
  if (k.init) k.init(e, spawn);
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
  Object.assign(e, { dead: false, x: e.spawnX, y: e.spawnY, vx: 0, vy: 0, stunT: 0, hurtT: 0, grabbed: false, hits: 0, damageTaken: 0 });
  e.hp = KINDS[e.kind].hp;
  if (KINDS[e.kind].init) KINDS[e.kind].init(e, e.spawn);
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

// Knockback entry point for every weapon: anchored entities (targets, turrets) are
// never moved, whatever hit them.
export function pushEnemy(e, vx, vy) {
  e.pushDir = { x: vx, y: vy };
  if (e.anchored || e.heavy) return;
  // Heavy mass (5+ max HP): knockback barely moves it, so spamming the sword cannot shove
  // a big foe helplessly across the room (or out of its own attack).
  if (foeMaxHp(e) >= 5) { vx *= 0.15; vy *= 0.15; }
  // Poised mass (3+ max HP) is too heavy to lift: sword/gun lift must not pop a grounded
  // medium foe airborne (the Bell Hound's rush probes the floor under its feet and would
  // abort into recover). Horizontal shove is unchanged at 3-4 HP.
  else if (foePoised(e)) vy *= 0.15;
  e.vx += vx;
  e.vy += vy;
}

const STRAW = ['#f6cf75', '#d39953', '#975443'];

function targetHit(world, e, amount) {
  e.hits++;
  e.damageTaken += amount;
  world.stats.targetHits = (world.stats.targetHits || 0) + 1;
  world.stats.targetDamage = (world.stats.targetDamage || 0) + amount;
  const c = center(e);
  for (let i = 0; i < 5; i++) world.effects.particle(c.x + rand(-3, 3), c.y + rand(-4, 4), rand(-50, 50), rand(-70, 10), rand(0.2, 0.4), pick(STRAW), 260);
}

// source (optional): 'sword' | weapon id | 'reflect'. world.onEnemyHit (a mode hook, The Unending
// Works modules) hears every landed hit; nothing else reads it.
export function damageEnemy(world, e, amount, source = null) {
  const k = KINDS[e.kind];
  if (e.dead) return;
  if (k.block && k.block(world, e, amount)) { e.pushDir = null; return; }
  e.pushDir = null;
  if (e.target) targetHit(world, e, amount);
  e.hp -= amount;
  e.hurtT = ENEMY.hurtTime;
  // Poised foes (3+ max HP) take the damage and the flash, never the stun: see foePoised.
  if (!foePoised(e)) e.stunT = Math.max(e.stunT, e.kind === 'turret' ? TURRET.stun : ENEMY.hitStun);
  if (world.onEnemyHit) world.onEnemyHit(e, amount, source);
  play(e.target ? 'strawHit' : 'hurt', { e, ev: 'hit' });
  if (e.hp > 0) return;
  e.dead = true;
  e.respawnT = k.custom ? (k.respawn || Infinity) : ENEMY.respawnTime;
  e.grabbed = false;
  if (k.onDeath) { k.onDeath(world, e); return; }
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
  const k = KINDS[e.kind];
  if (k.update) {
    if (e.dead) {
      e.respawnT -= dt;
      if (e.respawnT <= 0) respawn(e);
      return;
    }
    k.update(world, e, dt);
    return;
  }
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
  const k = KINDS[e.kind];
  // A kind may draw its dead (a death, a regrow); presentation only, nothing else sees it.
  if (e.dead) { if (k.renderDead) k.renderDead(g, e, world); return; }
  if (k.render) { k.render(g, e, world); return; }
  if (k.art) {
    const img = ART[k.art][e.hurtT > 0 ? 1 : 0];
    const bob = k.bob ? Math.round(Math.sin(e.animT * 2.5) * 1) : 0;
    drawSprite(g, img, e.x + e.w / 2, e.y + e.h + (k.artBelow || 0) - img.height / 2 + bob);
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
