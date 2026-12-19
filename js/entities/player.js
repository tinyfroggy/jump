import { MOVE, CHARGE } from '../config.js';
import { approach } from '../core/math.js';
import { ART, frameOf } from '../core/art.js';
import { play } from '../core/audio.js';
import { moveBody } from '../world/physics.js';

const HARD_LANDING = 200;
const SHAKE_LANDING = 380;
const SHOULDER_Y = 6;
const RUN_ANIM_SPEED = 10;

export function createPlayer() {
  const p = {
    x: 0, y: 0, w: 8, h: 14, vx: 0, vy: 0, hitX: 0, hitY: 0,
    grounded: false, wasGrounded: false, touchL: false, touchR: false, gravSign: 1,
    coyoteT: 0, bufferT: 0, wallLockT: 0, jumping: false,
    lowGravT: 0, lowGravScale: 1,
    airJumps: MOVE.airJumps, charges: {}, chargeMax: {}, chargeRule: {}, chargeT: {},
    slowT: 0, slowScale: 1,
    invulnT: 0, hurtT: 0, refreshT: 0,
    ability: null,
    facing: 1, animT: 0, aim: { x: 1, y: 0 },
  };
  return p;
}

export function resetPlayer(p, spawn) {
  endAbility(p);
  Object.assign(p, {
    x: spawn.x - p.w / 2, y: spawn.bottom - p.h, vx: 0, vy: 0, lowGravT: 0, wallLockT: 0, jumping: false, slowT: 0,
    bufferT: 0, coyoteT: 0, invulnT: 0, hurtT: 0, refreshT: 0, grounded: false, wasGrounded: false, gravSign: 1,
  });
}

export function startAbility(p, ability) {
  endAbility(p);
  p.ability = ability;
}

export function endAbility(p) {
  const ability = p.ability;
  p.ability = null;
  if (ability && ability.cancel) ability.cancel();
}

export function refillAirCharges(p) {
  p.airJumps = MOVE.airJumps;
  Object.assign(p.charges, p.chargeMax);
  for (const id in p.chargeT) p.chargeT[id] = 0;
}

export function setChargeRule(p, id, max, time = CHARGE.time, delay = CHARGE.delay, airRecharge = false) {
  p.chargeMax[id] = max;
  p.chargeRule[id] = { time, delay, airRecharge };
  p.charges[id] = max;
  p.chargeT[id] = 0;
}

export function spendCharge(p, id) {
  if (!(p.charges[id] > 0)) return false;
  p.charges[id]--;
  p.chargeT[id] = -p.chargeRule[id].delay;
  return true;
}

export function chargeProgress(p, id) {
  const rule = p.chargeRule[id];
  return rule ? Math.max(0, p.chargeT[id] || 0) / rule.time : 0;
}

function rechargeAirCharges(p, dt) {
  for (const id in p.chargeMax) {
    if (!p.grounded && !p.chargeRule[id].airRecharge) continue;
    if (p.charges[id] >= p.chargeMax[id]) continue;
    let t = (p.chargeT[id] || 0) + dt;
    const step = p.chargeRule[id].time;
    while (t >= step && p.charges[id] < p.chargeMax[id]) {
      p.charges[id]++;
      t -= step;
    }
    p.chargeT[id] = p.charges[id] < p.chargeMax[id] ? t : 0;
  }
}

export function weaponPivot(p) {
  return { x: p.x + p.w / 2 + p.facing, y: p.y + SHOULDER_Y };
}

// The facing to draw: a strike (the sword slash, or the sword dash) locks it to its own horizontal
// direction for as long as it runs, like its hitbox (ANIM-2); otherwise the live facing.
export function drawnFacing(p, slash = null) {
  const s = slash || (p.ability && p.ability.kind === 'swordDash' ? p.ability : null);
  if (s) {
    if (s.face === 1 || s.face === -1) return s.face;
    const d = s.dir;
    if (d && Math.abs(d.x) > 1e-6) return Math.sign(d.x);
  }
  return p.facing;
}

export function playerSprite(p, slash = null) {
  const flip = drawnFacing(p, slash) < 0;
  // Jump/fall/wall-slide are judged in the gravity frame (local up/down):
  // under flipped gravity world-down velocity is rising, and vice versa (P3-5).
  const gs = p.gravSign === -1 ? -1 : 1;
  const localVy = p.vy * gs;
  const sliding = !p.grounded && localVy > 0 && (p.touchL || p.touchR) && Math.abs(p.vx) < 1;
  if (sliding) return { img: ART.player_wall[0], flip: p.touchL };
  // Render-only: abilities that ask for the jump pose (sword dash, hook pull) use the dash pose.
  if (p.ability && p.ability.pose) return { img: ART[p.ability.pose === 'player_jump' && ART.player_dash ? 'player_dash' : p.ability.pose][0], flip };
  if (!p.grounded) return { img: (localVy < 0 ? ART.player_jump : ART.player_fall)[0], flip };
  if (Math.abs(p.vx) > RUN_ANIM_SPEED) return { img: frameOf('player_run', p.animT, 6 + Math.abs(p.vx) / 15), flip };
  return { img: frameOf('player_idle', p.animT, 2.5), flip };
}

function runAndBrake(p, ix, dt) {
  const accel = p.grounded ? MOVE.accelGround : MOVE.accelAir;
  const maxRun = MOVE.maxRun * (p.slowT > 0 && p.grounded ? p.slowScale : 1);
  if (ix !== 0) {
    if (Math.sign(p.vx) !== ix || Math.abs(p.vx) < maxRun) {
      const before = p.vx;
      p.vx += ix * accel * dt;
      if (Math.abs(before) <= maxRun && Math.abs(p.vx) > maxRun && Math.sign(p.vx) === ix) p.vx = ix * maxRun;
    } else {
      p.vx = approach(p.vx, ix * maxRun, (p.grounded ? MOVE.overspeedGround : MOVE.overspeedAir) * dt);
    }
  } else if (p.wallLockT <= 0) {
    const over = Math.abs(p.vx) > maxRun;
    const friction = p.grounded
      ? (over ? MOVE.overspeedGround : MOVE.frictionGround)
      : (over ? MOVE.overspeedAir : MOVE.frictionAir);
    p.vx = approach(p.vx, 0, friction * dt);
  }
}

function applyGravity(p, ix, jumpHeld, dt) {
  let g = MOVE.gravity;
  if (p.lowGravT > 0) g *= p.lowGravScale;
  else if (jumpHeld && p.jumping && Math.abs(p.vy) < MOVE.apexBand) g *= MOVE.apexGravity;
  p.vy += g * dt;
  const sliding = !p.grounded && p.vy > 0 && ((p.touchL && ix < 0) || (p.touchR && ix > 0));
  p.vy = Math.min(p.vy, sliding ? MOVE.wallSlide : MOVE.maxFall);
  if (!jumpHeld && p.jumping && p.vy < 0) { p.vy *= MOVE.jumpCut; p.jumping = false; }
  if (p.vy >= 0) p.jumping = false;
}

function wallJump(world, side) {
  const p = world.player;
  p.vx = -side * MOVE.wallJumpVX;
  p.vy = -MOVE.wallJumpVY;
  p.wallLockT = MOVE.wallLock;
  p.jumping = false;
  p.bufferT = 0;
  world.effects.spawn('fx_dust', p.x + (side > 0 ? p.w : 0), p.y + p.h - 4, { flip: side > 0 });
  play('wallJump');
}

function tryJump(world, dt) {
  const p = world.player;
  if (p.grounded) p.coyoteT = MOVE.coyote; else p.coyoteT -= dt;
  if (p.bufferT <= 0) return;
  if (p.coyoteT > 0) {
    p.vy = -MOVE.jumpV;
    p.jumping = true;
    p.bufferT = 0;
    p.coyoteT = 0;
    world.effects.spawn('fx_dust', p.x + p.w / 2 - 3, p.y + p.h - 4);
    play('jump');
  } else if (p.touchL || p.touchR) {
    wallJump(world, p.touchL ? -1 : 1);
  } else if (p.airJumps > 0) {
    p.airJumps--;
    p.vy = -MOVE.airJumpV;
    p.jumping = true;
    p.bufferT = 0;
    world.effects.spawn('fx_dust', p.x + p.w / 2 - 3, p.y + p.h - 2);
    play('airJump');
  }
}

function land(world, fallSpeed) {
  const p = world.player;
  if (p.grounded) p.airJumps = MOVE.airJumps;
  if (!p.grounded || p.wasGrounded || fallSpeed <= HARD_LANDING) return;
  world.effects.spawn('fx_dust', p.x - 3, p.y + p.h - 4);
  world.effects.spawn('fx_dust', p.x + p.w - 3, p.y + p.h - 4, { flip: true });
  if (fallSpeed > SHAKE_LANDING) world.effects.addShake(2);
}

export function updatePlayer(world, input, dt) {
  const p = world.player, level = world.level;
  p.animT += dt;
  const ix = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0);
  if (ix !== 0) p.facing = ix;
  const jumpHeld = input.held('jump');
  if (input.pressed('jump')) p.bufferT = MOVE.buffer;
  p.bufferT -= dt;
  p.wallLockT -= dt;
  p.lowGravT -= dt;
  p.slowT -= dt;
  p.hurtT -= dt;
  p.refreshT -= dt;
  p.touchL = level.rectHitsSolid(p.x - 1, p.y + 2, p.w, p.h - 4);
  p.touchR = level.rectHitsSolid(p.x + 1, p.y + 2, p.w, p.h - 4);

  if (p.ability && p.ability.update(world, dt)) {
    // A movement ability owns the player, so tryJump never runs: keep coyote time
    // honest here instead of freezing it for the whole ability (P5-2). Staying
    // grounded refreshes it; going airborne spends it like walking off a ledge.
    if (p.grounded) p.coyoteT = MOVE.coyote; else p.coyoteT -= dt;
    return;
  }

  runAndBrake(p, p.wallLockT > 0 ? 0 : ix, dt);
  // Gravity Bell (js/works/world/traps.js): with gravSign -1 the player falls up. Gravity and the jump
  // work on the vertical speed as the player feels it ("down" is toward the ceiling), so every
  // rule (apex, jump cut, wall slide, coyote time) stays the same upside down.
  const gs = p.gravSign === -1 ? -1 : 1;
  p.vy *= gs;
  applyGravity(p, ix, jumpHeld, dt);
  tryJump(world, dt);
  p.vy *= gs;

  p.wasGrounded = p.grounded;
  const fallSpeed = p.vy * gs;
  moveBody(level, p, dt);
  land(world, fallSpeed);
  rechargeAirCharges(p, dt);
}
