import { FOES } from '../../../chapter/enemies.js';

const positive = value => Number.isFinite(value) && value > 0 ? value : 0;

export function salvagerPose(e, reduced = false) {
  if (positive(e.hurtT) || positive(e.stunT)) return 8;
  // The Works hunter's tells (js/chapter/enemies.js): the alert snap-round and the locked
  // windup hold still-body frames; the lunge itself uses the tucked airborne frame.
  if (e.state === 'charge') return 9;
  if (e.state === 'windup') return reduced ? 11 : 11 + Math.floor(positive(e.animT) * 10) % 2;
  if (e.state === 'alert') return 10;
  if (!e.grounded) return 9;
  if (Math.abs(e.vx || 0) > 2) {
    return reduced ? 0 : Math.floor(positive(e.animT) * 14) % 8;
  }
  return reduced ? 10 : 10 + Math.floor(positive(e.animT) * 2) % 4;
}

export function trackerPose(e, player, reduced = false) {
  if (positive(e.hurtT) || positive(e.stunT) || e.grabbed) return 16;

  const rules = FOES.drifter;
  const dx = player ? player.x + player.w / 2 - (e.x + e.w / 2) : 0;
  const dy = player ? player.y + player.h / 2 - (e.y + e.h / 2) : 0;
  const homeX = e.homeX ?? e.x, homeY = e.homeY ?? e.y;
  const chase = !!player && Math.hypot(dx, dy) < rules.aggro
    && Math.hypot(e.x - homeX, e.y - homeY) < rules.leash;
  const start = chase ? 8 : 0;
  return start + (reduced ? 0 : Math.floor(positive(e.animT) * (chase ? 14 : 8)) % 8);
}

// The sentry's real timing (js/chapter/enemies.js): `fireT` starts at 0.6 * interval and only counts
// down while the player is in range with a clear line of sight. Out of sight, in range of nothing, or
// stunned, the update lifts `fireT` back above the telegraph, so blocked sight needs no check here.
// A shot adds one interval to `fireT`, which freezes high once sight is lost, so the recoil pose reads
// its own 0.18s visual timer, `recoilT`, which the update counts down regardless of sight.
export function eyePose(e, reduced = false) {
  if (positive(e.hurtT) || positive(e.stunT)) return 5;
  if (positive(e.recoilT)) return 4;
  if (!Number.isFinite(e.fireT)) return 0;

  const { telegraph } = FOES.sentry;
  if (e.fireT < telegraph) {
    if (reduced) return 3;
    return 1 + Math.min(2, Math.floor((telegraph - Math.max(0, e.fireT)) / telegraph * 3));
  }
  return 0;
}
