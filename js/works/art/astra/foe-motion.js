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

// The Bell Hound's gait. Pose timing comes from distance travelled, not from a fixed fps clock:
// both strides below divide the foe's facing-space centre x, so a planted foot stays planted at
// any speed (stalk 56, backstep 74, prowl 48 px/s all read correctly), backing away plays the
// gait in reverse, and a stopped hound holds the planted idle instead of marching in place.
// The stride lengths match the foot travel drawn in actors/hound.js (walk stance covers half the
// cycle; one gallop cycle covers its gather/extend pair of plants).
export const HOUND_WALK_STRIDE = 18; // px per full 6-frame diagonal cycle
export const HOUND_GALLOP_STRIDE = 36; // px per full 4-frame gallop cycle
export const HOUND_CROUCH_TIME = 0.55; // mirrors EXTRA.hound.crouch in js/works/foes/extra.js
const HOUND_MOVE_EPS = 4; // px/s below this the feet are planted

const houndTravel = e => {
  const cx = (Number.isFinite(e.x) ? e.x : 0) + (Number.isFinite(e.w) ? e.w : 30) / 2;
  return (e.dir < 0 ? -1 : 1) * cx;
};
const strideFrame = (travel, stride, frames) => ((Math.floor(travel / (stride / frames)) % frames) + frames) % frames;

// Returns { state, frame } for actors/hound.js houndSprite. Reduced motion keeps the pose family
// (idle, gallop extension, deep crouch, falling leap) and freezes only the phase.
export function houndPose(e, reduced = false) {
  if (!e) return { state: 'idle', frame: 0 };
  if (positive(e.stunT) > 0 || e.grabbed) return { state: 'recover', frame: 0 };
  if (e.state === 'crouch') {
    if (reduced) return { state: 'crouch', frame: 3 };
    const p = Math.min(1, Math.max(0, positive(e.t) / HOUND_CROUCH_TIME));
    return { state: 'crouch', frame: Math.min(7, Math.floor(p * 8)) };
  }
  if (e.state === 'rush') {
    return { state: 'gallop', frame: reduced ? 2 : strideFrame(houndTravel(e), HOUND_GALLOP_STRIDE, 4) };
  }
  if (e.grounded === false) {
    return { state: 'leap', frame: reduced ? 1 : (e.vy || 0) < 0 ? 0 : 1 };
  }
  if (e.state === 'recover') {
    return { state: 'recover', frame: reduced ? 0 : Math.floor(positive(e.animT) * 2) % 4 };
  }
  if (Math.abs(e.vx || 0) > HOUND_MOVE_EPS) {
    return { state: 'walk', frame: reduced ? 0 : strideFrame(houndTravel(e), HOUND_WALK_STRIDE, 6) };
  }
  return { state: 'idle', frame: reduced ? 0 : Math.floor(positive(e.animT) * 2) % 4 };
}
