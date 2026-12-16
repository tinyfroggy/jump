// The hero's drawing state (pose clock, landing/take-off stamps, locked facing), stamped by the
// simulation step (ANIM-3) and read by both the hero drawing and the combat hurtbox. Presentation
// only: it never changes the player or the simulation.
import { onSimStep } from '../../../core/step-hooks.js';

const HERO_TRACK = { hero: null };
export function resetHeroTrack() { HERO_TRACK.hero = null; }

// The hero's raw pose this step, before the drawing picks a frame.
function rawPose(p) {
  const vy = p.gravSign === -1 ? -p.vy : p.vy; // as the hero feels it (the Gravity Bell turns it over)
  const sliding = !p.grounded && vy > 0 && (p.touchL || p.touchR) && Math.abs(p.vx) < 1;
  let pose = 'idle';
  if (sliding) pose = 'wall';
  else if (p.ability && p.ability.kind === 'hookPull') pose = 'hook';
  else if (p.ability && p.ability.pose) pose = 'dash';
  else if (!p.grounded) pose = vy < 0 ? 'jump' : 'fall';
  else if (Math.abs(p.vx) > 20) pose = 'run';
  return { pose, vy, sliding };
}

// The pose bookkeeping: when the pose began, the take-off and the landing, the facing a strike
// locked. Run after every simulation step (onSimStep below, ANIM-3), so every moment is stamped at
// the step it happened in, whatever the render rate; a render then only reads it (calling it again
// at the same world.t changes nothing). Kept here, never on the player.
export function trackHero(world, pOverride = null) {
  const p = pOverride || world.player, now = world.t || 0;
  if (!p) return null;
  const { pose, vy } = rawPose(p);
  const level = world.level;
  const roomId = (world.works && world.works.roomId) || (level && level.def && level.def.id) || null;
  const feetX = p.x + p.w / 2, feetY = p.y + p.h;
  let h = HERO_TRACK.hero;
  if (!h || now < h.since || now < h.lastNow || h.level !== level || h.player !== p || h.roomId !== roomId) {
    h = HERO_TRACK.hero = { pose, since: now, grounded: p.grounded, airAt: now,
      launch: null, landing: null, groundFeet: null, strike: null, strikeFacing: p.facing,
      level, player: p, roomId, lastNow: now };
  }
  if (p.grounded && !h.grounded) {
    h.landing = { x: feetX, y: feetY, at: now };
  }
  if (!p.grounded && h.grounded) {
    h.airAt = now;
    // Anchor the launch to the last grounded feet seen (the step before take-off).
    if (vy < 0 && h.groundFeet) h.launch = { x: h.groundFeet.x, y: h.groundFeet.y, at: now };
  }
  if (p.grounded) h.groundFeet = { x: feetX, y: feetY };
  h.grounded = p.grounded;
  h.lastNow = now;
  if (pose !== h.pose) { h.pose = pose; h.since = now; }
  // A strike (the sword slash, or a sword dash without one) locks the drawn facing for as long as
  // it runs, the same way it locks its hitbox (ANIM-2): its own horizontal direction, or for a
  // straight up/down strike the facing it began with.
  const strike = (world.sword && world.sword.slash) || (p.ability && p.ability.kind === 'swordDash' ? p.ability : null);
  if (strike !== h.strike) { h.strike = strike; h.strikeFacing = p.facing; }
  return h;
}
// The facing a strike locks, or null when none runs (the live facing is drawn).
function strikeFacing(h) {
  const s = h.strike;
  if (!s) return null;
  if (s.face === 1 || s.face === -1) return s.face;
  const d = s.dir;
  if (d && Math.abs(d.x) > 1e-6) return Math.sign(d.x);
  return h.strikeFacing < 0 ? -1 : 1;
}
onSimStep(world => trackHero(world));

export function heroState(world, pOverride = null) {
  const p = pOverride || world.player, now = world.t || 0;
  const { pose, vy, sliding } = rawPose(p);
  const h = trackHero(world, p);
  const feetX = p.x + p.w / 2, feetY = p.y + p.h;
  const f = world.works && world.works.fade;
  const launchT = h.launch ? now - h.launch.at : Infinity;
  const landingT = h.landing ? now - h.landing.at : Infinity;
  const locked = strikeFacing(h);
  const facing = locked ?? p.facing;
  return {
    pose, t: now - h.since, x: feetX, bottom: feetY, w: p.w, h: p.h,
    flip: sliding && locked == null ? !!p.touchL : facing < 0, facing,
    landT: landingT, airT: p.grounded ? 0 : now - h.airAt,
    launch: launchT < 0.15 ? { x: h.launch.x, y: h.launch.y, t: launchT } : null,
    landing: landingT < 0.15 ? { x: h.landing.x, y: h.landing.y, t: landingT } : null,
    speed: Math.abs(p.vx), vx: p.vx, vy, grounded: !!p.grounded,
    hurt: p.iframeT > 0 ? Math.min(1, p.iframeT) : 0, slash: (world.sword && world.sword.slash) || null,
    aim: p.aim || { x: p.facing, y: 0 }, dead: !!(f && f.hide), anim: p.animT || 0, now,
  };
}
