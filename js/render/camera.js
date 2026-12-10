import { VIEW_W, VIEW_H, CAMERA } from '../config.js';
import { center, rand } from '../core/math.js';

function clampTo(level, x, y) {
  return {
    x: Math.max(0, Math.min(level.width - VIEW_W, x)),
    y: Math.max(0, Math.min(level.height - VIEW_H, y)),
  };
}

export function snapCamera(world) {
  const c = center(world.player);
  const target = clampTo(world.level, c.x - VIEW_W / 2, c.y - VIEW_H / 2);
  world.cam.x = target.x;
  world.cam.y = target.y;
}

export function updateCamera(world, dt) {
  const p = world.player, c = center(p), cam = world.cam;
  const target = clampTo(world.level,
    c.x - VIEW_W / 2 + p.aim.x * CAMERA.leadX,
    c.y - VIEW_H / 2 + p.aim.y * CAMERA.leadY);
  const k = Math.min(1, dt * CAMERA.follow);
  cam.x += (target.x - cam.x) * k;
  cam.y += (target.y - cam.y) * k;
}

export function cameraView(world) {
  const s = world.effects.shake;
  return {
    x: Math.round(world.cam.x + (s ? rand(-s, s) : 0)),
    y: Math.round(world.cam.y + (s ? rand(-s, s) : 0)),
  };
}
