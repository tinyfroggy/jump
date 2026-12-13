// Hostile projectiles (sandbox training turrets) and their sword interaction.
// Each projectile moves in <= SUBSTEP px substeps. At every substep the order is:
//   1. sword deflection (active slash, inside the deflect window, inside reach + arc)
//   2. player body hit (skipped while invulnerable; an invulnerable overlap is an
//      evasion and the projectile can no longer hurt the player afterwards)
//   3. terrain / enemies
// so a valid deflection always wins over damage in the same step, and fast
// projectiles cannot skip through the sword region or the player.
import { DEFLECT, PLAYER_HIT } from '../tuning.js';
import { ART, frameOf, drawSprite } from '../core/art.js';
import { center, norm, rand } from '../core/math.js';
import { play } from '../core/audio.js';
import { inSlashArc, deflectWindowOpen, onDeflect } from '../abilities/sword.js';
import { damageEnemy, pushEnemy } from './enemy.js';

const SUBSTEP = 2;
const EPS = 1e-9;

export function fireHostile(world, source, x, y, vx, vy, life = 4, extra = null) {
  const o = { x, y, vx, vy, life, owner: 'enemy', source, dead: false, ignoredPlayer: false, deflectedBy: null, animT: 0 };
  if (extra) Object.assign(o, extra); // chapter: { r, damage, deflectable: false, sprite, grav }
  world.hostiles.push(o);
  play('turretFire', o);
  return o;
}

function hitsPlayer(p, x, y, r) {
  return x >= p.x - r && x <= p.x + p.w + r && y >= p.y - r && y <= p.y + p.h + r;
}

function deflect(world, o) {
  const speed = Math.hypot(o.vx, o.vy) * DEFLECT.speedScale;
  let d;
  if (o.source && !o.source.dead) {
    const c = center(o.source);
    d = norm(c.x - o.x, c.y - o.y);
  } else {
    d = norm(-o.vx, -o.vy); // deterministic fallback: straight back
  }
  o.vx = d.x * speed;
  o.vy = d.y * speed;
  o.owner = 'player';
  o.deflectedBy = world.sword.activations;
  o.life = Math.max(o.life, 2);
  world.stats.deflects++;
  onDeflect(world, o.x, o.y);
}

function hurtPlayer(world, o) {
  const p = world.player;
  o.dead = true;
  if (world.damagePlayer) { world.damagePlayer(o.damage || 1, o.x, o.y, 'orb'); return; } // chapter HP
  p.hurtT = PLAYER_HIT.flash;
  world.stats.hits++;
  play('playerHit');
  world.effects.addShake(2);
  for (let i = 0; i < 8; i++) world.effects.particle(o.x, o.y, rand(-70, 70), rand(-70, 70), 0.3, '#ff5fa0', 0);
}

function hitEnemy(world, o, e) {
  o.dead = true;
  const d = norm(o.vx, o.vy);
  pushEnemy(e, d.x * 160, d.y * 160 - 60);
  e.hitBy = 'reflect'; // chapter boss: reflected orbs can chip its closed core
  damageEnemy(world, e, 2, 'reflect');
  e.hitBy = null;
  world.stats.reflectedHits++;
  for (let i = 0; i < 6; i++) world.effects.particle(o.x, o.y, rand(-60, 60), rand(-60, 60), 0.25, '#7fe8ff', 0);
}

function enemyTouching(world, x, y, r, except) {
  return world.enemies.find(e => !e.dead && e !== except
    && x >= e.x - r && x <= e.x + e.w + r && y >= e.y - r && y <= e.y + e.h + r);
}

export function updateHostiles(world, dt) {
  const p = world.player;
  for (const o of world.hostiles) {
    const r = o.r || DEFLECT.radius;
    o.life -= dt;
    o.animT += dt;
    if (o.grav) o.vy += o.grav * dt;
    if (o.life <= 0) { o.dead = true; continue; }
    const n = Math.max(1, Math.ceil(Math.hypot(o.vx, o.vy) * dt / SUBSTEP));
    for (let i = 0; i < n && !o.dead; i++) {
      const nx = o.x + o.vx * dt / n, ny = o.y + o.vy * dt / n;
      if (world.level.isSolidAt(nx, ny) && !o.ghost) {
        o.dead = true;
        for (let k = 0; k < 4; k++) world.effects.particle(o.x, o.y, rand(-40, 40), rand(-40, 40), 0.2, o.owner === 'enemy' ? '#ff5fa0' : '#7fe8ff', 0);
        break;
      }
      o.x = nx;
      o.y = ny;
      if (o.owner === 'enemy') {
        if (o.deflectable !== false && deflectWindowOpen(world) && inSlashArc(world, o.x, o.y, r)) {
          deflect(world, o);
          break; // new velocity applies from the next step
        }
        if (hitsPlayer(p, o.x, o.y, r)) {
          if (p.iframeT > EPS && !o.ignoredPlayer) {
            o.ignoredPlayer = true; // chapter damage i-frames: passes through, not an evasion
          } else if (p.invulnT > EPS || o.ignoredPlayer) {
            if (!o.ignoredPlayer) world.stats.evades++;
            o.ignoredPlayer = true;
          } else {
            hurtPlayer(world, o);
          }
        }
      } else {
        const e = enemyTouching(world, o.x, o.y, r);
        if (e) hitEnemy(world, o, e);
      }
    }
  }
  world.hostiles = world.hostiles.filter(o => !o.dead);
}

export function renderHostiles(g, world) {
  for (const o of world.hostiles) {
    if (o.sprite && o.owner === 'enemy') { drawSprite(g, frameOf(o.sprite, o.animT, 10), o.x, o.y, { flip: o.vx < 0 }); continue; }
    // A returned sprite projectile keeps its own art when it has a '<sprite>_returned' set.
    if (o.sprite && ART[o.sprite + '_returned']) { drawSprite(g, frameOf(o.sprite + '_returned', o.animT, 10), o.x, o.y, { flip: o.vx < 0 }); continue; }
    const img = frameOf(o.owner === 'enemy' ? 'proj_orb' : 'proj_orb_reflected', o.animT, 10);
    drawSprite(g, img, o.x, o.y);
  }
}
