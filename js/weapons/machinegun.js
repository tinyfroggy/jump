import { MOVE, STEP, MAX_SPEED, TILE } from '../config.js';
import { MACHINEGUN as TUNING } from '../tuning.js';
import { approach, norm, rand } from '../core/math.js';
import { play } from '../core/audio.js';
import { damageEnemy, pushEnemy } from '../entities/enemy.js';
import { launch, stepProjectiles, renderProjectiles } from './projectile.js';

const ID = 'machinegun';
// The experimental modes also stop the moment the player switches away from the gun.
const isCurrent = world => world.arsenal.slots[world.arsenal.index]?.id === ID;
const SOUND_EVERY = 2; // the shot sound plays every other round so 30 rps stays readable

function smooth01(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

// How strongly the current aim counts as "aiming down" (0..1, smooth, no snap).
export function downness(aimY) {
  return smooth01((aimY - TUNING.downAimMin) / (TUNING.downAimFull - TUNING.downAimMin));
}

// Continuous air control, applied once per simulation step while the gun is
// actually firing. It is independent of the firing cadence, so changing the fire
// rate does not change the total push. It never runs during a movement ability
// (sword dash, hook pull), never adds upward speed, and stops the moment firing
// stops or the magazine runs dry.
// Clearance (px) from the feet straight down to the first solid, or Infinity beyond `range`.
// A ray starting inside a solid is ignored, and each ray stops at the first solid, so the
// effect never sees terrain through a floor or a wall. One-way planks count as ground
// from the gravity side too (P7-2): their top below the feet (normal gravity) or their
// underside above the head (flipped) is a landing surface, so the nearer of the solid
// raycast and the first plank in range is the clearance. A plank the feet/head are
// already inside or past gives a negative distance and is skipped, exactly as a body
// falling through it is not landed by it.
function plankClearanceBelow(level, x, feet, range) {
  if (!level.oneways || typeof level.isOnewayTile !== 'function') return Infinity;
  const c = Math.floor(x / TILE);
  for (let r = Math.floor(feet / TILE) - 1; r <= Math.floor((feet + range) / TILE) + 1; r++) {
    const d = r * TILE - feet;
    if (d < 0 || d > range) continue;
    if (level.isOnewayTile(c, r)) return d;
  }
  return Infinity;
}

function plankClearanceAbove(level, x, head, range) {
  if (!level.oneways || typeof level.isOnewayTile !== 'function') return Infinity;
  const c = Math.floor(x / TILE);
  for (let r = Math.floor(head / TILE) + 1; r >= Math.floor((head - range) / TILE) - 1; r--) {
    const d = head - (r + 1) * TILE;
    if (d < 0 || d > range) continue;
    if (level.isOnewayTile(c, r)) return d;
  }
  return Infinity;
}

export function clearanceBelow(level, x, feet, range) {
  if (level.isSolidAt(x, feet - 1)) return Infinity;
  const hit = level.raycast(x, feet, x, feet + range);
  const solid = hit ? hit.y - feet : Infinity;
  return Math.min(solid, plankClearanceBelow(level, x, feet, range));
}

// The mirror ray, for flipped gravity: clearance (px) from the head straight up
// to the first solid (the ceiling that is the ground), or Infinity beyond `range`.
export function clearanceAbove(level, x, head, range) {
  if (level.isSolidAt(x, head + 1)) return Infinity;
  const hit = level.raycast(x, head, x, head - range);
  const solid = hit ? head - hit.y : Infinity;
  return Math.min(solid, plankClearanceAbove(level, x, head, range));
}

// 0..1 proximity strength of the ground under the player: average of three rays so that
// walking off an edge fades the effect instead of cutting it. Under flipped gravity
// the ground is overhead, so the rays run from the head upward.
export function groundSupport(world) {
  const p = world.player, G = TUNING.ground, flipped = p.gravSign === -1;
  const edge = flipped ? p.y : p.y + p.h;
  let sum = 0, min = Infinity;
  for (const x of [p.x + 1, p.x + p.w / 2, p.x + p.w - 1]) {
    const d = flipped ? clearanceAbove(world.level, x, edge, G.range) : clearanceBelow(world.level, x, edge, G.range);
    min = Math.min(min, d);
    sum += d === Infinity ? 0 : smooth01((G.range - d) / (G.range - G.full));
  }
  return { s: sum / 3, clearance: min };
}

function groundEffect(world, st, dt) {
  const p = world.player, G = TUNING.ground;
  // Work in the gravity frame ("down" toward the ground stood on): with flipped
  // gravity the local aim and fall speed are the world values negated.
  const gs = p.gravSign === -1 ? -1 : 1;
  const aimK = smooth01((p.aim.y * gs - G.aimMin) / (G.aimFull - G.aimMin));
  const target = aimK > 0 ? groundSupport(world).s * aimK : 0;
  // Short low-pass on the strength so rays crossing a tile edge never jerk the player.
  st.geS += (target - st.geS) * Math.min(1, G.smooth * dt);
  const s = st.geS;
  if (s <= 1e-4) return;
  const localVy = p.vy * gs;
  let a = MOVE.gravity * G.lift * s + G.damp * localVy * s; // local upward acceleration
  // Limited upward response: never push the player up (locally) faster than riseMax.
  if (localVy - a * dt < -G.riseMax) a = Math.max(0, (localVy + G.riseMax) / dt);
  p.vy -= gs * a * dt;
  st.geT += dt;
}

function airControl(world, st, dt) {
  const p = world.player;
  const holding = TUNING.airMode === 'current' || isCurrent(world);
  if (st.firingT <= 0 || p.grounded || p.ability || !holding) { st.geS = 0; return; }
  const aim = p.aim, rx = -aim.x;
  // Sideways: push away from the aim up to a speed cap (never above earned speed).
  if (Math.abs(rx) > 0.001) {
    const along = p.vx * Math.sign(rx);
    const cap = TUNING.airMaxPush * Math.abs(rx);
    if (along < cap) p.vx += Math.sign(rx) * Math.min(cap - along, TUNING.airThrust * Math.abs(rx) * dt);
  }
  // Aim and fall judged in the gravity frame: aiming toward the ground stood on
  // (world-down normally, world-up when flipped) eases the fall toward the
  // slow-fall speed. No local upward thrust exists.
  const gs = p.gravSign === -1 ? -1 : 1, aimLy = aim.y * gs;
  const k = downness(aimLy);
  const fall = TUNING.airMode === 'current' ? TUNING : TUNING.support;
  if (k > 0) {
    const target = fall.slowFall + (MOVE.maxFall - fall.slowFall) * (1 - k);
    const localVy = p.vy * gs;
    if (localVy > target) p.vy = gs * approach(localVy, target, fall.slowFallBrake * k * dt);
  }
  if (TUNING.airMode === 'ground') groundEffect(world, st, dt);
  // Locally upward aim: push locally down (fast fall toward the gravity ground).
  if (aimLy < 0) p.vy += gs * -aimLy * TUNING.downThrust * dt;
  p.jumping = false;
  p.wallLockT = Math.max(p.wallLockT, TUNING.airLock * Math.abs(rx));
  // Air control runs after movement: cap like recoil/rpg so no step ends above
  // MAX_SPEED (the down-thrust and sideways push can add to a near-cap fall).
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > MAX_SPEED) { p.vx *= MAX_SPEED / speed; p.vy *= MAX_SPEED / speed; }
}

const BULLET = {
  onSolid(world, b) {
    for (let k = 0; k < 2; k++) {
      world.effects.particle(b.x, b.y, -b.vx * 0.1 + rand(-40, 40), -b.vy * 0.1 + rand(-40, 40), 0.15, '#fff2a0', 200);
    }
  },
  onEnemy(world, b, e) {
    const d = norm(b.vx, b.vy);
    pushEnemy(e, d.x * TUNING.knock, d.y * TUNING.knock - TUNING.lift);
    damageEnemy(world, e, TUNING.damage, 'machinegun');
  },
};

function fire(world, st, shot) {
  const p = world.player;
  const ang = shot.ang + rand(-TUNING.spread, TUNING.spread);
  const spread = { ...shot, ang, aim: { x: Math.cos(ang), y: Math.sin(ang) } };
  world.effects.spawn('fx_muzzle', shot.origin.x, shot.origin.y, { ang });
  if (st.shots++ % SOUND_EVERY === 0) play('machinegun');
  st.bullets.push(launch(spread, TUNING.speed, TUNING.life));
  st.firingT = TUNING.cooldown + STEP; // each round covers exactly its own firing interval
  if (p.grounded) {
    p.slowT = TUNING.slowTime;
    p.slowScale = TUNING.groundSlow;
  }
}

export default {
  id: ID,
  name: 'MACHINE GUN',
  sprite: 'weapon_machinegun',
  icon: 'icon_machinegun',
  get cooldown() { return TUNING.cooldown; },
  auto: true,
  kick: true,
  get rounds() { return TUNING.rounds; },
  get reload() { return TUNING.reload; },
  get reloadDelay() { return TUNING.reloadDelay; },
  tuning: TUNING,
  help: 'MACHINE GUN: hold fire · aim down in the air to slow your fall, sideways to drift · 50 rounds, reloads in air or on the ground',
  createState: () => ({ bullets: [], firingT: 0, shots: 0, geS: 0, geT: 0 }),
  fire,
  update(world, st, dt) {
    airControl(world, st, dt);
    st.firingT = Math.max(0, st.firingT - dt);
    st.bullets = stepProjectiles(world, st.bullets, dt, BULLET);
  },
  renderWorld(g, world, st) {
    renderProjectiles(g, st.bullets, 'proj_bullet');
  },
};
