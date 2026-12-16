import { FOES } from '../../../chapter/enemy-tuning.js';
import { EXTRA } from '../../foes/extra-tuning.js';
import { wrapIndex, onceFrame } from '../../../core/frames.js';
import { ENV_OPTS } from '../../../env/env.js';
import { showHit } from '../actors/pose-clock.js';

const positive = value => Number.isFinite(value) && value > 0 ? value : 0;

export const SALVAGER_WINDUP = [11, 12];
export const SALVAGER_IDLE = [10, 13];
export function salvagerPose(e, reduced = false) {
  if (positive(e.hurtT) || positive(e.stunT)) return 8;
  // The Works hunter's tells (js/chapter/enemies.js): the alert snap-round and the locked
  // windup hold still-body frames; the lunge itself uses the tucked airborne frame.
  if (e.state === 'charge') return 9;
  // The windup shakes between 11 and 12 on its own state clock (stateT restarts with the state),
  // so it always opens on 11 (ANIM-1). Frames 11 and 12 belong to the windup alone: a salvager
  // that merely stops breathes on 10 and 13, so stopping never looks like the tell (ANIM-10).
  if (e.state === 'windup') return reduced ? 11 : 11 + wrapIndex(positive(e.stateT) * 10, 2);
  if (e.state === 'alert') return 10;
  if (!e.grounded) return 9;
  if (Math.abs(e.vx || 0) > 2) {
    return reduced ? 0 : wrapIndex(positive(e.animT) * 14, 8);
  }
  return reduced ? 10 : SALVAGER_IDLE[wrapIndex(positive(e.animT) * 2, SALVAGER_IDLE.length)];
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
  return start + (reduced ? 0 : wrapIndex(positive(e.animT) * (chase ? 14 : 8), 8));
}

// The sentry's real timing (js/chapter/enemies.js): `fireT` starts at 0.6 * interval and only counts
// down while the player is in range with a clear line of sight. Out of sight, in range of nothing, or
// stunned, the update lifts `fireT` back above the telegraph, so blocked sight needs no check here.
// A shot adds one interval to `fireT`, which freezes high once sight is lost, so the recoil pose reads
// its own 0.18s visual timer, `recoilT`, which the update counts down regardless of sight.
// The Lookout's drawn sheet frame: the flashed hurt frame 6 (unless Reduce Flashes) or its pose.
export function eyeSheetPose(e, opts = ENV_OPTS) { return showHit(e, opts) ? 6 : eyePose(e, opts.reduceMotion); }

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
// The crouch telegraph lasts the sim's own EXTRA.hound.crouch (read when drawn, never copied: ANIM-8).
export const houndCrouchTime = () => EXTRA.hound.crouch;
const HOUND_MOVE_EPS = 4; // px/s below this the feet are planted

const houndTravel = e => {
  const cx = (Number.isFinite(e.x) ? e.x : 0) + (Number.isFinite(e.w) ? e.w : 30) / 2;
  return (e.dir < 0 ? -1 : 1) * cx;
};
const strideFrame = (travel, stride, frames) => wrapIndex(travel / (stride / frames), frames);

// Returns { state, frame } for actors/hound.js houndSprite. Reduced motion keeps the pose family
// (idle, gallop extension, deep crouch, falling leap) and freezes only the phase.
export function houndPose(e, reduced = false) {
  if (!e) return { state: 'idle', frame: 0 };
  if (positive(e.stunT) > 0 || e.grabbed) return { state: 'recover', frame: 0 };
  if (e.state === 'crouch') {
    if (reduced) return { state: 'crouch', frame: 3 };
    return { state: 'crouch', frame: onceFrame(positive(e.t), houndCrouchTime(), 8) };
  }
  if (e.state === 'rush') {
    return { state: 'gallop', frame: reduced ? 2 : strideFrame(houndTravel(e), HOUND_GALLOP_STRIDE, 4) };
  }
  if (e.grounded === false) {
    return { state: 'leap', frame: reduced ? 1 : (e.vy || 0) < 0 ? 0 : 1 };
  }
  if (e.state === 'recover') {
    // On the recovery's own clock: it always gets up from its first frame (ANIM-1).
    return { state: 'recover', frame: reduced ? 0 : wrapIndex(positive(e.t) * 2, 4) };
  }
  if (Math.abs(e.vx || 0) > HOUND_MOVE_EPS) {
    return { state: 'walk', frame: reduced ? 0 : strideFrame(houndTravel(e), HOUND_WALK_STRIDE, 6) };
  }
  return { state: 'idle', frame: reduced ? 0 : wrapIndex(positive(e.animT) * 2, 4) };
}
