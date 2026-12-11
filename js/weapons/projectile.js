import { ART, drawSprite } from '../core/art.js';
import { enemyAt } from '../entities/enemy.js';

const SUBSTEP = 2;

export function launch(shot, speed, life) {
  return {
    x: shot.origin.x, y: shot.origin.y,
    vx: shot.aim.x * speed, vy: shot.aim.y * speed,
    life, ang: shot.ang, dead: false,
  };
}

export function stepProjectiles(world, list, dt, { onSolid, onEnemy, onExpire, onFly }) {
  for (const pr of list) {
    pr.life -= dt;
    if (pr.life <= 0) {
      pr.dead = true;
      if (onExpire) onExpire(world, pr);
      continue;
    }
    const n = Math.ceil(Math.hypot(pr.vx, pr.vy) * dt / SUBSTEP);
    for (let i = 0; i < n && !pr.dead; i++) {
      const nx = pr.x + pr.vx * dt / n, ny = pr.y + pr.vy * dt / n;
      if (world.level.isSolidAt(nx, ny)) {
        pr.dead = true;
        if (world.level.strike) world.level.strike(nx, ny, 1); // chapter: cracked walls
        onSolid(world, pr);
        break;
      }
      pr.x = nx;
      pr.y = ny;
      const e = enemyAt(world, pr.x, pr.y);
      if (e) {
        pr.dead = true;
        onEnemy(world, pr, e);
      }
    }
    if (onFly) onFly(world, pr);
  }
  return list.filter(pr => !pr.dead);
}

export function renderProjectiles(g, list, sprite) {
  const img = ART[sprite][0];
  for (const pr of list) drawSprite(g, img, pr.x, pr.y, { ang: pr.ang });
}
