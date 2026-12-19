// The First Trial chapter enemy tuning table. Kept in its own leaf module (no imports) so the
// Works hitbox/pose code can read the same live numbers without importing the chapter's enemy
// simulation (which would create an import cycle through entities/enemy.js).
export const FOES = {
  crawler: { speed: 34, accel: 500 },
  drifter: { aggro: 170, speed: 30, leash: 120, respawn: 4 },
  sentry: { range: 230, interval: 1.7, telegraph: 0.5, orbSpeed: 125, sight: true },
  charger: { notice: 200, band: 36, windup: 0.55, speed: 200, maxCharge: 1.8, stun: 1.5, recover: 0.35, walk: 22, stunnedDamage: 2 },
  bulwark: { notice: 170, walk: 20, turnDelay: 0.7, blockBelow: 2, clang: 150, yankHold: 1.2 },
  pod: { respawn: 2.2, launch: 400, reach: 44 },
  stun: 0.3,
};
