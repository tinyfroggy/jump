import { TILE, MAX_SPEED } from '../config.js';

export function moveBody(level, b, dt) {
  b.hitX = 0;
  b.hitY = 0;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > MAX_SPEED) { b.vx *= MAX_SPEED / speed; b.vy *= MAX_SPEED / speed; }

  const dx = b.vx * dt;
  b.x += dx;
  if (dx !== 0 && level.rectHitsSolid(b.x, b.y, b.w, b.h)) {
    b.x = dx > 0 ? Math.floor((b.x + b.w) / TILE) * TILE - b.w : (Math.floor(b.x / TILE) + 1) * TILE;
    b.hitX = Math.sign(dx);
    b.vx = 0;
  }

  const dy = b.vy * dt, prevBottom = b.y + b.h;
  b.y += dy;
  if (dy !== 0 && level.rectHitsSolid(b.x, b.y, b.w, b.h)) {
    b.y = dy > 0 ? Math.floor((b.y + b.h) / TILE) * TILE - b.h : (Math.floor(b.y / TILE) + 1) * TILE;
    b.hitY = Math.sign(dy);
    b.vy = 0;
  }
  // Chapter rooms only (js/chapter/room-level.js): one-way planks catch a falling body.
  if (level.oneways && dy > 0 && !b.hitY && b.gravSign !== -1 && level.landOneway(b, prevBottom)) {
    b.hitY = 1;
    b.vy = 0;
  }

  // gravSign -1 (the Gravity Bell, js/works/world/traps.js): the body stands on the ceiling.
  if (b.gravSign === -1) b.grounded = b.vy <= 0 && level.rectHitsSolid(b.x, b.y - 0.5, b.w, b.h);
  else b.grounded = b.vy >= 0 && (level.rectHitsSolid(b.x, b.y + 0.5, b.w, b.h) || (level.oneways > 0 && level.standingOnOneway(b)));
}
