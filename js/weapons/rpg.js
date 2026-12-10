import { center, norm, rand, pick } from '../core/math.js';
import { play } from '../core/audio.js';
import { endAbility, spendCharge } from '../entities/player.js';
import { damageEnemy } from '../entities/enemy.js';
import { launch, stepProjectiles, renderProjectiles } from './projectile.js';

const ID = 'rpg';

const TUNING = {
  speed: 300, life: 2.5,
  radius: 52, minPush: 230, maxPush: 560, upBias: 110,
  counterKeep: 0.3, wallLock: 0.12,
  enemyRange: 1.2, enemyPush: 420, enemyLift: 120, enemyDamage: 2,
  airBlasts: 1, reload: 0.9, airBlastDist: 10, airBlastAimY: 0.3,
};

const BLAST_COLORS = ['#ffd25a', '#ff8a3c', '#e0463c', '#6b5f74'];
const SMOKE_COLORS = ['#6b5f74', '#8a7f94', '#ffb347'];

function blastPlayer(p, x, y) {
  const c = center(p);
  const d = norm(c.x - x, c.y - y);
  if (d.len >= TUNING.radius) return;
  const t = 1 - d.len / TUNING.radius;
  const strength = TUNING.minPush + (TUNING.maxPush - TUNING.minPush) * t;
  const dir = d.len < 3 ? { x: 0, y: -1 } : d;
  const ix = dir.x * strength;
  const iy = dir.y * strength - TUNING.upBias * t;
  if (iy < 0 && p.vy > 0) p.vy = 0;
  if (Math.sign(ix) !== Math.sign(p.vx)) p.vx *= TUNING.counterKeep;
  p.vx += ix;
  p.vy += iy;
  endAbility(p);
  Object.assign(p, { jumping: false, coyoteT: 0, grounded: false, wallLockT: TUNING.wallLock });
}

function blastEnemies(world, x, y) {
  const range = TUNING.radius * TUNING.enemyRange;
  for (const e of world.enemies) {
    if (e.dead) continue;
    const c = center(e), d = norm(c.x - x, c.y - y);
    if (d.len >= range) continue;
    const t = 1 - d.len / range;
    e.vx += d.x * TUNING.enemyPush * t;
    e.vy += d.y * TUNING.enemyPush * t - TUNING.enemyLift * t;
    damageEnemy(world, e, TUNING.enemyDamage);
  }
}

export function explode(world, x, y) {
  const fx = world.effects;
  fx.spawn('fx_explosion', x - 12, y - 12, { flip: Math.random() < 0.5 });
  fx.addShake(6);
  play('explosion');
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, s = rand(40, 160);
    fx.particle(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.3, 0.7), pick(BLAST_COLORS), 300);
  }
  blastPlayer(world.player, x, y);
  blastEnemies(world, x, y);
}

const ROCKET = {
  onExpire: (world, r) => explode(world, r.x, r.y),
  onSolid: (world, r) => explode(world, r.x, r.y),
  onEnemy: (world, r) => explode(world, r.x, r.y),
  onFly(world, r) {
    if (Math.random() >= 0.6) return;
    world.effects.particle(r.x - r.vx * 0.02, r.y - r.vy * 0.02, rand(-10, 10), rand(-20, 0), 0.4, pick(SMOKE_COLORS), -20);
  },
};

function fire(world, st, shot) {
  const p = world.player;
  world.effects.spawn('fx_muzzle', shot.origin.x, shot.origin.y, { ang: shot.ang });
  play('rocketFire');
  if (shot.block) {
    explode(world, shot.block.x, shot.block.y);
  } else if (!p.grounded && p.charges[ID] > 0 && shot.aim.y > TUNING.airBlastAimY) {
    spendCharge(p, ID);
    const c = center(p);
    explode(world, c.x + shot.aim.x * TUNING.airBlastDist, c.y + shot.aim.y * TUNING.airBlastDist);
  } else {
    st.rockets.push(launch(shot, TUNING.speed, TUNING.life));
  }
}

export default {
  id: ID,
  name: 'RPG',
  sprite: 'weapon_rpg',
  icon: 'icon_rpg',
  cooldown: 0.7,
  kick: true,
  airCharges: TUNING.airBlasts,
  recharge: TUNING.reload,
  tuning: TUNING,
  help: 'RPG: shoot the floor → rocket-jump, shoot down again in the air → double jump',
  createState: () => ({ rockets: [] }),
  fire,
  update(world, st, dt) {
    st.rockets = stepProjectiles(world, st.rockets, dt, ROCKET);
  },
  renderWorld(g, world, st) {
    renderProjectiles(g, st.rockets, 'proj_rocket');
  },
};
