// Shared helpers for the node:test suites.
import { makeSim, defineLevel, TILE, STEP, game, arsenal } from './harness.mjs';
import { createEnemy } from '../../js/entities/enemy.js';
import { fireHostile } from '../../js/entities/hostile.js';

export { makeSim, defineLevel, TILE, STEP, game, arsenal };

// Flat room with a free-floating anchored dummy to hit in mid-air.
defineLevel('t_dummy', {
  cols: 80, rows: 40,
  solids: [[0, 0, 79, 0], [0, 0, 0, 39], [79, 0, 79, 39], [0, 36, 79, 39]],
  spawn: { x: 20 * TILE, bottom: 36 * TILE },
  enemies: [{ x: 30 * TILE, bottom: 26 * TILE, kind: 'dummy' }],
});
// Flat room with one imp on the floor.
defineLevel('t_imp', {
  cols: 80, rows: 40,
  solids: [[0, 0, 79, 0], [0, 0, 0, 39], [79, 0, 79, 39], [0, 36, 79, 39]],
  spawn: { x: 20 * TILE, bottom: 36 * TILE },
  enemies: [{ x: 30 * TILE, bottom: 36 * TILE }],
});
// Ledge for coyote time: floor ends at col 30, the rest drops to row 39.
defineLevel('t_ledge', {
  cols: 80, rows: 44,
  solids: [[0, 0, 79, 0], [0, 0, 0, 43], [79, 0, 79, 43], [0, 36, 30, 43], [31, 42, 79, 43]],
  spawn: { x: 26 * TILE, bottom: 36 * TILE },
});

// MG ground-effect lab. Floor at row 36. Left: high ledge. Middle: steps of different heights. Right: pit.
defineLevel('mg_lab', {
  cols: 120, rows: 44,
  solids: [
    [0, 0, 119, 0], [0, 0, 0, 43], [119, 0, 119, 43],
    [0, 36, 59, 43], // floor
    [30, 35, 33, 35], [34, 34, 37, 35], [38, 35, 41, 35], // uneven: +1, +2, +1 tiles
    [60, 42, 119, 43], // pit floor 6 tiles below
    [70, 36, 72, 43], // a pillar in the pit
  ],
  spawn: { x: 10 * TILE, bottom: 36 * TILE },
});
// Puts the player in mid-air at rest.
export function hover(s, x = s.p.x + s.p.w / 2, bottom = 20 * TILE) {
  s.place(x, bottom);
  s.p.grounded = false;
  s.p.vx = 0;
  s.p.vy = 0;
  return s;
}

export function settled(level = 'flat') {
  const s = makeSim(level);
  s.settle();
  return s;
}

export function fire(s, id, deg) {
  if (id) s.select(id);
  if (deg !== undefined) s.aimDeg(deg);
  s.input.tap('fire');
  s.step(1);
}

export function swordPress(s, deg) {
  if (deg !== undefined) s.aimDeg(deg);
  s.input.tap('sword');
  s.step(1);
}

export function projectiles(s) {
  const st = s.world.arsenal.states;
  return (st.pistol.bullets?.length || 0) + (st.sniper.bullets?.length || 0) + (st.rpg.rockets?.length || 0) + (st.machinegun.bullets?.length || 0);
}

// A fixed turret `dist` px to the right of the player's centre, and an orb fired from it at `speed`.
export function orbFromRight(s, dist, speed = 150) {
  const p = s.world.player, cy = p.y + p.h / 2;
  const turret = createEnemy({ kind: 'turret', x: p.x + p.w / 2 + dist + 40, bottom: p.y + p.h, angle: 180 });
  turret.fireT = 1e9; // never fires on its own
  s.world.enemies.push(turret);
  fireHostile(s.world, turret, p.x + p.w / 2 + dist, cy, -speed, 0);
  return { turret, orb: s.world.hostiles[s.world.hostiles.length - 1] };
}

// Distance from the orb to the player's front (right) edge.
export function gap(s, orb) {
  return orb.x - (s.p.x + s.p.w);
}
