import { MOVE } from '../config.js';
import { HOOK as TUNING } from '../tuning.js';
import { center, norm, rand } from '../core/math.js';
import { ART, drawSprite } from '../core/art.js';
import { play } from '../core/audio.js';
import { startAbility, weaponPivot } from '../entities/player.js';
import { enemyAt } from '../entities/enemy.js';
import { moveBody } from '../world/physics.js';
import { shotHit } from '../world/level.js';

function snapToAnchor(level, p, anchor) {
  const c = center(p), d = norm(anchor.x - c.x, anchor.y - c.y);
  for (let i = 0; i < TUNING.snapSteps && !level.rectHitsSolid(p.x + d.x, p.y + d.y, p.w, p.h); i++) {
    p.x += d.x;
    p.y += d.y;
  }
  const side = Math.sign(d.x);
  if (Math.abs(d.x) <= 0.3) return 0;
  for (let i = 0; i < TUNING.hugSteps && !level.rectHitsSolid(p.x + side, p.y, p.w, p.h); i++) p.x += side;
  return side;
}

function climbLip(level, p, side) {
  if (!side || !level.rectHitsSolid(p.x + side, p.y, p.w, p.h)) return;
  // Climbing onto the ledge is local up: world-up normally, world-down under
  // flipped gravity (onto the underside of a ceiling-side ledge).
  const gs = p.gravSign === -1 ? -1 : 1;
  for (let k = 1; k <= TUNING.lipReach; k++) {
    if (level.rectHitsSolid(p.x, p.y - gs * k, p.w, p.h)) return;
    const x = p.x + side * TUNING.lipStep;
    if (!level.rectHitsSolid(x, p.y - gs * k, p.w, p.h)) {
      p.y -= gs * k;
      p.x = x;
      return;
    }
  }
}

function dropHook(st) {
  st.hook = null;
  st.pull = null;
}

function createPull(st) {
  let t = 0, stuck = 0;
  const pull = {
    kind: 'hookPull',
    pose: 'player_jump',
    cancel() { if (st.pull === pull) dropHook(st); },
    update(world, dt) {
      const p = world.player, h = st.hook, c = center(p);
      const d = norm(h.x - c.x, h.y - c.y);
      t += dt;
      if (p.bufferT > 0) {
        p.ability = null;
        dropHook(st);
        // Slingshot away from the gravity ground (local up): world-up normally,
        // world-down toward/away from the ceiling when gravity is flipped.
        const gs = p.gravSign === -1 ? -1 : 1;
        p.vy = gs * Math.min(p.vy * gs, -MOVE.jumpV * TUNING.slingshot);
        p.bufferT = 0;
        return false;
      }
      if (d.len < TUNING.arriveDist || stuck >= TUNING.stuckFrames || t > TUNING.maxPullTime) {
        const side = snapToAnchor(world.level, p, h);
        p.ability = null;
        dropHook(st);
        p.vx = 0;
        p.vy = 0;
        climbLip(world.level, p, side);
        play('hookArrive');
        return false;
      }
      p.vx = d.x * TUNING.pullPlayer;
      p.vy = d.y * TUNING.pullPlayer;
      const ox = p.x, oy = p.y;
      moveBody(world.level, p, dt);
      stuck = Math.hypot(p.x - ox, p.y - oy) < TUNING.pullPlayer * dt * TUNING.stuckRatio ? stuck + 1 : 0;
      return true;
    },
  };
  return pull;
}

function latch(world, st, x, y) {
  const p = world.player, h = st.hook;
  h.state = 'latched';
  h.x = x;
  h.y = y;
  st.pull = createPull(st);
  startAbility(p, st.pull);
  p.jumping = false;
  p.lowGravT = 0;
  play('hookLatch');
  for (let i = 0; i < 6; i++) world.effects.particle(x, y, rand(-50, 50), rand(-50, 50), 0.25, '#c8d0dc', 200);
}

function release(world, st) {
  if (!st.hook) return;
  if (world.player.ability && world.player.ability === st.pull) world.player.ability = null;
  st.pull = null;
  if (st.hook.target) st.hook.target.grabbed = false;
  st.hook.state = 'retract';
  st.hook.target = null;
}

function fly(world, st, dt) {
  const h = st.hook, n = Math.ceil(Math.hypot(h.vx, h.vy) * dt / TUNING.substep);
  for (let i = 0; i < n; i++) {
    const nx = h.x + h.vx * dt / n, ny = h.y + h.vy * dt / n;
    // Swept segment test, not a point sample at the substep end: aiming
    // exactly at a ledge corner must latch it (P3-2).
    // Below the room is solid for the Hook too (GAMEPLAY-1), but there is nothing there to
    // latch: reaching the room's bottom edge retracts it, like a miss.
    const hit = shotHit(world.level, h.x, h.y, nx, ny);
    if (hit && hit.below) { h.x = hit.x; h.y = hit.y; h.state = 'retract'; return; }
    if (hit) { latch(world, st, hit.x, hit.y); return; }
    h.x = nx;
    h.y = ny;
    const e = enemyAt(world, h.x, h.y, TUNING.grabPad);
    if (e && e.onHook) {
      // Chapter heavies (bulwark) are too heavy to reel: the hook yanks them round instead.
      e.onHook(world, e);
      e.hurtT = TUNING.grabFlash;
      h.state = 'retract';
      play('hookGrab');
      return;
    }
    if (e && (e.anchored || e.hookAnchor)) {
      // Anchored targets (training dummies, turrets) cannot be reeled in: they act as anchors.
      e.hurtT = TUNING.grabFlash;
      latch(world, st, h.x, h.y);
      return;
    }
    if (e) {
      h.state = 'grab';
      h.target = e;
      h.reelT = 0;
      h.reelStuck = 0;
      h.lastX = e.x;
      h.lastY = e.y;
      e.grabbed = true;
      e.hurtT = TUNING.grabFlash;
      play('hookGrab');
      return;
    }
  }
  const pv = weaponPivot(world.player);
  if (Math.hypot(h.x - pv.x, h.y - pv.y) > TUNING.range) h.state = 'retract';
}

function retract(world, st, dt) {
  const h = st.hook, pv = weaponPivot(world.player);
  const d = norm(pv.x - h.x, pv.y - h.y);
  if (d.len < TUNING.stowDist) { st.hook = null; return; }
  h.x += d.x * TUNING.retract * dt;
  h.y += d.y * TUNING.retract * dt;
  h.ang = Math.atan2(-d.y, -d.x);
}

function reelEnemy(world, st, dt) {
  const h = st.hook, e = h.target, ec = center(e), c = center(world.player);
  const d = norm(c.x - ec.x, c.y - ec.y);
  // Like the player pull (createPull), a reel that stops making progress ends:
  // an enemy reeled into a wall face rests flush while moveBody zeroes the
  // blocked axis, and without a limit it stayed pinned (and stun-locked) for as
  // long as the player held the hook (P6-2). The stuck count measures how far
  // the enemy actually moved since the last reel step against full reel speed;
  // the total-time cap also ends a grab the player keeps alive by kiting away,
  // which would otherwise drag the enemy across a whole room.
  h.reelT = (h.reelT || 0) + (dt || 0);
  if (dt > 0 && h.lastX !== undefined) {
    const moved = Math.hypot(e.x - h.lastX, e.y - h.lastY);
    h.reelStuck = moved < TUNING.pullEnemy * dt * TUNING.stuckRatio ? (h.reelStuck || 0) + 1 : 0;
  }
  h.lastX = e.x;
  h.lastY = e.y;
  if (d.len < TUNING.dropDist || e.dead || h.reelT > TUNING.maxReelTime || h.reelStuck >= TUNING.reelStuckFrames) {
    e.grabbed = false;
    e.stunT = TUNING.dropStun;
    e.vx = d.x * TUNING.dropToss;
    e.vy = -TUNING.dropToss;
    st.hook = null;
    return;
  }
  e.vx = d.x * TUNING.pullEnemy;
  e.vy = d.y * TUNING.pullEnemy;
  h.x = ec.x;
  h.y = ec.y;
  h.ang = Math.atan2(-d.y, -d.x);
}

function drawRope(g, x0, y0, x1, y1) {
  const d = norm(x1 - x0, y1 - y0);
  for (let i = 0; i < d.len; i += 2) {
    g.fillStyle = i % 4 === 0 ? '#c8d0dc' : '#7a8496';
    g.fillRect(Math.round(x0 + d.x * i), Math.round(y0 + d.y * i), 1, 1);
  }
}

export default {
  id: 'hook',
  name: 'HOOK',
  sprite: 'weapon_hook',
  icon: 'icon_hook',
  get cooldown() { return TUNING.cooldown; },
  kick: true,
  tuning: TUNING,
  help: 'HOOK: wall = pull you, enemy = pull it, jump = let go',
  createState: () => ({ hook: null, pull: null }),
  trigger(world, st) {
    if (!st.hook) return false;
    release(world, st);
    return true;
  },
  fire(world, st, shot) {
    play('hookFire');
    st.hook = {
      state: 'fly', x: shot.origin.x, y: shot.origin.y,
      vx: shot.aim.x * TUNING.speed, vy: shot.aim.y * TUNING.speed, ang: shot.ang, target: null,
    };
    if (shot.block) latch(world, st, shot.origin.x, shot.origin.y);
  },
  release,
  update(world, st, dt) {
    if (!st.hook) return;
    if (st.hook.state === 'fly') fly(world, st, dt);
    else if (st.hook.state === 'retract') retract(world, st, dt);
    else if (st.hook.state === 'grab') reelEnemy(world, st, dt);
  },
  renderWorld(g, world, st, view) {
    if (!st.hook) return;
    drawRope(g, view.muzzle.x, view.muzzle.y, st.hook.x, st.hook.y);
    drawSprite(g, ART.proj_hook[0], st.hook.x, st.hook.y, { ang: st.hook.ang });
  },
};
