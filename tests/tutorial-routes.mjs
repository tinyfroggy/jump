// Scripted segments of the tutorial, each started from the checkpoint before it.
import { makeSim, TILE, arsenal } from './harness.mjs';

export const ALL = ['rpg', 'hook', 'pistol', 'sniper', 'machinegun'];

// A tutorial sim with the given weapons already picked up, standing at (col, row).
export function tutorialAt(col, row, weapons = ALL) {
  const s = makeSim('tutorial');
  for (const id of weapons) arsenal.giveWeapon(s.world, id);
  s.place(col * TILE + TILE / 2, row * TILE);
  s.world.spawn = { x: col * TILE + TILE / 2, bottom: row * TILE };
  s.settle();
  return s;
}

// Steps until grounded (after take-off), respawned (fell into a pit) or timeout.
export function play(s, plan, max = 900, watchRow = null) {
  const spawnX = s.world.spawn.x;
  let left = false;
  s.crossCol = null;
  for (let t = 0; t < max; t++) {
    plan(s, t);
    s.step(1);
    if (watchRow !== null && s.crossCol === null && (s.p.y + s.p.h) / TILE >= watchRow) s.crossCol = (s.p.x + s.p.w / 2) / TILE;
    if (!s.p.grounded) left = true;
    if (left && s.p.grounded && t > 10) return { landed: true, col: (s.p.x + s.p.w / 2) / TILE, row: (s.p.y + s.p.h) / TILE };
    if (left && Math.abs(s.p.x + s.p.w / 2 - spawnX) < 1 && s.p.vy === 0 && t > 10) return { landed: false, respawned: true };
  }
  return { landed: false };
}
