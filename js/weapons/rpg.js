import { RPG as TUNING } from '../tuning.js';
import { MAX_SPEED } from '../config.js';
import { center, norm, rand, pick } from '../core/math.js';
import { play } from '../core/audio.js';
import { endAbility } from '../entities/player.js';
import { damageEnemy, pushEnemy } from '../entities/enemy.js';
import { launch, stepProjectiles, renderProjectiles } from './projectile.js';

const ID = 'rpg';


const BLAST_COLORS = ['#ffd25a', '#ff8a3c', '#e0463c', '#6b5f74'];
const SMOKE_COLORS = ['#6b5f74', '#8a7f94', '#ffb347'];

function blastPlayer(p, x, y) {
  const c = center(p);
  const d = norm(c.x - x, c.y - y);
  if (d.len >= TUNING.radius) return false;
  const t = 1 - d.len / TUNING.radius;
  const strength = TUNING.minPush + (TUNING.maxPush - TUNING.minPush) * t;
  // The launch bias and the falling-cancel are judged in the gravity frame
  // (local up): world-up normally, world-down when gravity is flipped.
  const gs = p.gravSign === -1 ? -1 : 1;
  const dir = d.len < 3 ? { x: 0, y: -gs } : d;
  const ix = dir.x * strength;
  const iy = dir.y * strength - gs * TUNING.upBias * t;
  if (iy * gs < 0 && p.vy * gs > 0) p.vy = 0;
  if (Math.sign(ix) !== Math.sign(p.vx)) p.vx *= TUNING.counterKeep;
  p.vx += ix;
  p.vy += iy;
  // The blast is applied after movement, so cap here: MAX_SPEED stays a
  // step-boundary invariant, not just a cap moveBody re-applies next step.
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > MAX_SPEED) { p.vx *= MAX_SPEED / speed; p.vy *= MAX_SPEED / speed; }
  endAbility(p);
  Object.assign(p, { jumping: false, coyoteT: 0, grounded: false, wallLockT: TUNING.wallLock });
  return true;
}

function blastEnemies(world, x, y) {
  const range = TUNING.radius * TUNING.enemyRange;
  for (const e of world.enemies) {
    if (e.dead) continue;
    const c = center(e), d = norm(c.x - x, c.y - y);
    if (d.len >= range) continue;
    const t = 1 - d.len / range;
    pushEnemy(e, d.x * TUNING.enemyPush * t, d.y * TUNING.enemyPush * t - TUNING.enemyLift * t);
    damageEnemy(world, e, TUNING.enemyDamage, 'rpg');
  }
}

// Self-movement eligibility: only an explosion caused by terrain contact (floor,
// wall, ceiling, platform edge, or a point-blank shot into terrain) can push the
// player. Explosions from hitting an enemy or from the rocket expiring in the air
// still damage and push enemies, but never move the player.
export function explode(world, x, y, cause = 'surface') {
  const fx = world.effects;
  fx.spawn('fx_explosion', x - 12, y - 12, { flip: Math.random() < 0.5 });
  fx.addShake(6);
  play('explosion', { x, y });
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, s = rand(40, 160);
    fx.particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.3, 0.7), pick(BLAST_COLORS), 300);
  }
  world.lastBlast = { x, y, cause, moved: false };
  if (world.level.strike) world.level.strike(x, y, 12, 'blast'); // chapter: cracked walls
  if (cause === 'surface') world.lastBlast.moved = blastPlayer(world.player, x, y);
  blastEnemies(world, x, y);
}

const ROCKET = {
  onExpire: (world, r) => explode(world, r.x, r.y, 'expire'),
  onSolid: (world, r) => explode(world, r.x, r.y, 'surface'),
  onEnemy: (world, r) => explode(world, r.x, r.y, 'enemy'),
  onFly(world, r) {
    if (Math.random() >= 0.6) return;
    world.effects.particle(r.x - r.vx * 0.02, r.y - r.vy * 0.02, rand(-10, 10), rand(-20, 0), 0.4, pick(SMOKE_COLORS), -20);
  },
};

function fire(world, st, shot) {
  world.effects.spawn('fx_muzzle', shot.origin.x, shot.origin.y, { ang: shot.ang });
  play('rocketFire');
  if (shot.block) explode(world, shot.block.x, shot.block.y, 'surface');
  else st.rockets.push(launch(shot, TUNING.speed, TUNING.life));
}

export default {
  id: ID,
  name: 'RPG',
  sprite: 'weapon_rpg',
  icon: 'icon_rpg',
  get cooldown() { return TUNING.cooldown; },
  kick: true,
  tuning: TUNING,
  help: 'RPG: blast a nearby floor, wall or ceiling to launch yourself · no magazine, only a cooldown',
  createState: () => ({ rockets: [] }),
  fire,
  update(world, st, dt) {
    st.rockets = stepProjectiles(world, st.rockets, dt, ROCKET);
  },
  renderWorld(g, world, st) {
    renderProjectiles(g, st.rockets, 'proj_rocket');
  },
};
