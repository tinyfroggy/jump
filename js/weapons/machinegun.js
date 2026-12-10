import { MOVE, STEP } from '../config.js';
import { MACHINEGUN as TUNING } from '../tuning.js';
import { approach, norm, rand } from '../core/math.js';
import { play } from '../core/audio.js';
import { damageEnemy, pushEnemy } from '../entities/enemy.js';
import { launch, stepProjectiles, renderProjectiles } from './projectile.js';

const ID = 'machinegun';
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
function airControl(world, st, dt) {
  const p = world.player;
  if (st.firingT <= 0 || p.grounded || p.ability) return;
  const aim = p.aim, rx = -aim.x;
  // Sideways: push away from the aim up to a speed cap (never above earned speed).
  if (Math.abs(rx) > 0.001) {
    const along = p.vx * Math.sign(rx);
    const cap = TUNING.airMaxPush * Math.abs(rx);
    if (along < cap) p.vx += Math.sign(rx) * Math.min(cap - along, TUNING.airThrust * Math.abs(rx) * dt);
  }
  // Downward aim: ease the fall toward the slow-fall speed. No upward thrust exists.
  const k = downness(aim.y);
  if (k > 0) {
    const target = TUNING.slowFall + (MOVE.maxFall - TUNING.slowFall) * (1 - k);
    if (p.vy > target) p.vy = approach(p.vy, target, TUNING.slowFallBrake * k * dt);
  }
  // Upward aim: push down (fast fall).
  if (aim.y < 0) p.vy += -aim.y * TUNING.downThrust * dt;
  p.jumping = false;
  p.wallLockT = Math.max(p.wallLockT, TUNING.airLock * Math.abs(rx));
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
    damageEnemy(world, e, TUNING.damage);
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
  help: 'MACHINE GUN: hold fire · aim down in the air to slow your fall, sideways to drift · 50 rounds, reloads on the ground',
  createState: () => ({ bullets: [], firingT: 0, shots: 0 }),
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
