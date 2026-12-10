import { rand } from '../core/math.js';
import { endAbility } from '../entities/player.js';

// The pistol's movement architecture, shared with the sniper.
// Velocity along `dir` is raised to at least `speed` (faster existing speed in that
// direction is kept, never added to), the perpendicular part is scaled by `perpKeep`,
// and a short low-gravity window plus input lock make the push readable.
// The recoil takes movement ownership: any running ability (sword dash, hook pull) ends.
export function directionalRecoil(world, dir, speed, t) {
  const p = world.player;
  let along = p.vx * dir.x + p.vy * dir.y;
  if (along < speed) along = speed;
  const px = p.vx - dir.x * (p.vx * dir.x + p.vy * dir.y), py = p.vy - dir.y * (p.vx * dir.x + p.vy * dir.y);
  p.vx = dir.x * along + px * t.perpKeep;
  p.vy = dir.y * along + py * t.perpKeep;
  endAbility(p);
  p.lowGravT = t.dashTime;
  p.lowGravScale = t.dashGravity;
  p.jumping = false;
  p.wallLockT = t.wallLock;
  return along;
}

export function recoilPuff(world, dir, count = 5) {
  const p = world.player;
  for (let i = 0; i < count; i++) {
    world.effects.particle(p.x + p.w / 2, p.y + p.h / 2, dir.x * -40 + rand(-30, 30), dir.y * -40 + rand(-30, 30), 0.25, '#c8bca8', 0);
  }
}
