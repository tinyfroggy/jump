import { RPG as TUNING } from '../tuning.js';
import { TILE, MAX_SPEED } from '../config.js';
import { T } from '../chapter/room-level.js';
import { center, norm, rand, pick } from '../core/math.js';
import { play } from '../core/audio.js';
import { endAbility } from '../entities/player.js';
import { damageEnemy, pushEnemy } from '../entities/enemy.js';
import { hurtBoxes } from '../entities/hitboxes.js';
import { launch, stepProjectiles, renderProjectiles } from './projectile.js';

const ID = 'rpg';


const BLAST_COLORS = ['#ffd25a', '#ff8a3c', '#e0463c', '#6b5f74'];
const SMOKE_COLORS = ['#6b5f74', '#8a7f94', '#ffb347'];

// Is solid terrain between the blast point and the target rect's nearest
// point? An explosion is physical: a wall between the blast and its target
// blocks the damage and the push, just as it blocks the sword (P3-1). A one-way
// plank between them blocks too (P6-1), just as it blocks a sword cut at an
// enemy standing on it: the blast is an area effect, so it cannot leak through
// a plank floor/ceiling in either direction. (The rocket projectile itself still
// passes through planks; only the blast it makes is shadowed.) The first and
// last 2px are ignored (the blast sits on a surface, and a target standing
// flush against that surface is still point-blank).
function blastBlocked(level, x, y, b) {
  if (!level) return false;
  // Nearest point of the rect, nudged just inside it: a blast exactly at
  // feet level sits on the floor tile's boundary, and the boundary belongs
  // to the floor tile - the probe must skim the surface, not sink into it.
  const inset = Math.min(0.5, b.w / 4, b.h / 4);
  const tx = Math.max(b.x + inset, Math.min(x, b.x + b.w - inset));
  const ty = Math.max(b.y + inset, Math.min(y, b.y + b.h - inset));
  const len = Math.hypot(tx - x, ty - y);
  if (len <= 4) return false;
  const ux = (tx - x) / len, uy = (ty - y) / len;
  const sx = x + ux * 2, sy = y + uy * 2, ex = tx - ux * 2, ey = ty - uy * 2;
  if (typeof level.segmentHit === 'function') {
    if (level.segmentHit(sx, sy, ex, ey)) return true;
  }
  const n = Math.max(1, Math.ceil(Math.hypot(ex - sx, ey - sy)));
  const planks = level.oneways > 0 && typeof level.kindAt === 'function';
  for (let i = 0; i <= n; i++) {
    const px = sx + (ex - sx) * i / n, py = sy + (ey - sy) * i / n;
    if (typeof level.segmentHit !== 'function' && level.isSolidAt(px, py)) return true;
    if (planks && level.kindAt(Math.floor(px / TILE), Math.floor(py / TILE)) === T.ONEWAY) return true;
  }
  return false;
}

function blastPlayer(world, x, y) {
  const p = world.player;
  if (blastBlocked(world.level, x, y, p)) return false;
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
  const hitBoss = new Set();
  for (const e of world.enemies) {
    if (e.dead) continue;
    if (e.boss && hitBoss.has(e.boss)) continue;
    const boxes = hurtBoxes(e, world);
    let best = null;
    for (const b of boxes) {
      const qx = Math.max(b.x, Math.min(x, b.x + b.w)), qy = Math.max(b.y, Math.min(y, b.y + b.h));
      const d = norm(qx - x, qy - y);
      if (d.len >= range) continue;
      // The blast is physical: a wall/plank between the blast and this hurt box shadows it.
      const probe = { x: b.x, y: b.y, w: b.w, h: b.h };
      if (blastBlocked(world.level, x, y, probe)) continue;
      if (!best || d.len < best.d.len) best = { d };
    }
    if (!best) continue;
    const d = best.d, t = 1 - d.len / range;
    if (!d.len) { d.x = 0; d.y = -1; }
    pushEnemy(e, d.x * TUNING.enemyPush * t, d.y * TUNING.enemyPush * t - TUNING.enemyLift * t);
    damageEnemy(world, e, TUNING.enemyDamage, 'rpg');
    if (e.boss) hitBoss.add(e.boss);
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
  if (cause === 'surface') world.lastBlast.moved = blastPlayer(world, x, y);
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
