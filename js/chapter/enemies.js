// The First Trial: chapter enemy archetypes. Registered on the shared enemy system
// (js/entities/enemy.js registerEnemyKind) so every existing weapon, the sword, blasts,
// reflected orbs and the hook interact with them without special cases.
//
// Each one has a distinct HP value, a distinct threat and a distinct movement use:
//   crawler  2 HP  ground patrol, contact damage         pogo step, air refresh
//   drifter  1 HP  slow hover that closes in, respawns   floating pogo / refresh point
//   sentry   3 HP  anchored, telegraphed aimed orbs      deflect target, 3-pogo anchor
//   charger  4 HP  telegraphed charge, stuns on walls    lure it into cracked walls; stunned = x2 damage
//   bulwark  6 HP  frontal shield blocks light hits      go over / behind it, or use heavy hits; shield hit = air bounce
//   pod      1 HP  harmless, respawns                    pop it with the sword to be launched away from it
import { MOVE } from '../config.js';
import { approach, center, norm, rand, pick } from '../core/math.js';
import { ART, drawSprite } from '../core/art.js';
import { play } from '../core/audio.js';
import { moveBody } from '../world/physics.js';
import { endAbility } from '../entities/player.js';
import { registerEnemyKind } from '../entities/enemy.js';
import { fireHostile } from '../entities/hostile.js';
import { refreshAirResources } from '../abilities/sword.js';
// Shared enemy AI engine (js/entities/ai.js). Every use below is guarded on world.works:
// in chapter/First Trial mode these kinds run their exact legacy behaviour.
import {
  getPlatformNav, nextNavStep, startNavJump, stepNavLeap,
  steerAerial, claimAttackToken, releaseAttackToken, updatePerception, leadTarget,
  utilityContext, pickUtilityAction, recordUtilityAction,
} from '../entities/ai.js';

// Chapter-only tuning (never changes the sandbox or the core movement).
export const FOES = {
  crawler: { speed: 34, accel: 500 },
  drifter: { aggro: 170, speed: 30, leash: 120, respawn: 4 },
  sentry: { range: 230, interval: 1.7, telegraph: 0.5, orbSpeed: 125, sight: true },
  charger: { notice: 200, band: 36, windup: 0.55, speed: 200, maxCharge: 1.8, stun: 1.5, recover: 0.35, walk: 22, stunnedDamage: 2 },
  bulwark: { notice: 170, walk: 20, turnDelay: 0.7, blockBelow: 2, clang: 150, yankHold: 1.2 },
  pod: { respawn: 2.2, launch: 400, reach: 44 },
  stun: 0.3,
};

const GORE = ['#d39953', '#7a4a2a', '#f6cf75', '#3b2d37'];

function burst(world, e, colors = GORE, n = 12) {
  const c = center(e);
  for (let i = 0; i < n; i++) world.effects.particle(c.x, c.y, rand(-110, 110), rand(-150, 20), rand(0.3, 0.7), pick(colors), 420);
}

function gravityStep(world, e, dt) {
  e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall);
  moveBody(world.level, e, dt);
  if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = Infinity; }
}

// Is the step in `dir` blocked by a ledge, a wall, or a floor hazard (spikes/slag)?
function blockedAhead(world, e, dir) {
  const aheadX = dir > 0 ? e.x + e.w + 1 : e.x - 1;
  const level = world.level;
  return !level.isSolidAt(aheadX, e.y + e.h + 2) || level.isSolidAt(aheadX, e.y + e.h / 2)
    || (level.hazardAt && level.hazardAt(aheadX - 1, e.y + e.h - 2, 2, 4));
}
function ledgeOrWall(world, e) { return blockedAhead(world, e, e.dir); }

function hurtFlash(e) {
  return e.hurtT > 0;
}

function drawFacing(g, e, img, dy = 0) {
  drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2 + dy, { flip: e.dir < 0 });
}

function lineOfSight(world, a, b) {
  return !world.level.raycast(a.x, a.y, b.x, b.y);
}

// --- crawler -----------------------------------------------------------------------------
registerEnemyKind('crawler', {
  w: 12, h: 9, hp: 2,
  init(e, s) { e.dir = s && s.dir ? s.dir : -1; e._navLeap = null; },
  update(world, e, dt) {
    if (e.grabbed) { moveBody(world.level, e, dt); return; }
    if (world.works) {
      // Works only (the salvager): hunt across small steps/gaps/drops via the platform
      // nav graph when a grounded player is seen beyond a ledge it cannot walk over.
      if (e._navLeap) {
        stepNavLeap(world, e, dt);
        if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = Infinity; }
        return;
      }
      if (e.stunT > 0) e._navLeap = null;
      if (e.grounded && e.stunT <= 0 && ledgeOrWall(world, e)) {
        const c2 = center(e), pc2 = center(world.player);
        if (world.player.grounded && Math.hypot(pc2.x - c2.x, pc2.y - c2.y) < 280 && lineOfSight(world, c2, pc2)) {
          const step = nextNavStep(getPlatformNav(world.level), e, pc2.x, pc2.y, {
            upTiles: 2, gapTiles: 3, dropTiles: 4, homeX: e.spawnX + e.w / 2, territory: 240, minLanding: 24,
          });
          if (step && step.action !== 'walk') {
            if (startNavJump(world, e, step)) { e.dir = step.dir; return; }
          } else if (step && step.edge && step.action === 'walk') {
            e.dir = step.dir; // head for the takeoff point along this ledge
          }
        }
      }
    }
    if (e.stunT > 0 || !e.grounded) e.vx = approach(e.vx, 0, (e.grounded ? 500 : 60) * dt);
    else {
      e.vx = approach(e.vx, e.dir * FOES.crawler.speed * (e.speedMul || 1), FOES.crawler.accel * dt);
      if (ledgeOrWall(world, e)) e.dir *= -1;
    }
    gravityStep(world, e, dt);
  },
  render(g, e) {
    drawFacing(g, e, hurtFlash(e) ? ART.en_crawler[2] : ART.en_crawler[Math.floor(e.animT * 6) % 2], 1);
  },
  onDeath(world, e) { burst(world, e); play('hurt', { e, ev: 'death' }); },
});

// --- drifter -----------------------------------------------------------------------------
registerEnemyKind('drifter', {
  w: 10, h: 10, hp: 1, anchored: false, respawn: FOES.drifter.respawn,
  init(e) { e.homeX = e.spawnX; e.homeY = e.spawnY; e.vx = 0; e.vy = 0; },
  update(world, e, dt) {
    const T = FOES.drifter, c = center(e), pc = center(world.player);
    const d = norm(pc.x - c.x, pc.y - c.y);
    const hc = { x: e.homeX + e.w / 2, y: e.homeY + e.h / 2 };
    let tx = 0, ty = Math.sin(e.animT * 2.2) * 8;
    // Works only (the tracker): alert memory keeps the chase alive briefly after sight
    // breaks, and context steering + sibling separation bend the flight around rock.
    const perc = world.works ? updatePerception(world, e, dt, T.aggro + 60) : null;
    const chasing = d.len < T.aggro || (perc && perc.alertT > 0);
    if (chasing) {
      // Chase a point clamped inside the leash circle: it slides along the border instead of
      // jittering between chase and return at the leash edge.
      let gx = d.len < T.aggro ? pc.x : perc.x, gy = d.len < T.aggro ? pc.y : perc.y;
      const hd = norm(gx - hc.x, gy - hc.y);
      if (hd.len > T.leash) { gx = hc.x + hd.x * T.leash; gy = hc.y + hd.y * T.leash; }
      if (perc) {
        if (e._flankSide === undefined) e._flankSide = Math.round(e.spawnX / 16) % 2 ? 1 : -1;
        const sv = steerAerial(world, e, gx, gy, { speed: T.speed * (e.speedMul || 1), flankSide: e._flankSide });
        tx = sv.vx; ty += sv.vy;
      } else {
        const t = norm(gx - c.x, gy - c.y);
        tx = t.x * T.speed * (e.speedMul || 1); ty += t.y * T.speed * (e.speedMul || 1);
      }
    } else {
      // Idle patrol drift around home instead of hanging frozen in midair.
      const gx = hc.x + Math.sin(e.animT * 0.75) * 26;
      const gy = hc.y + Math.sin(e.animT * 1.1 + 1.2) * 10;
      if (perc) {
        if (e._flankSide === undefined) e._flankSide = Math.round(e.spawnX / 16) % 2 ? 1 : -1;
        const sv = steerAerial(world, e, gx, gy, { speed: T.speed * 0.85 * (e.speedMul || 1) });
        tx = sv.vx; ty += sv.vy;
      } else {
        const t = norm(gx - c.x, gy - c.y), k = Math.min(1, t.len / 10);
        tx = t.x * T.speed * 0.85 * k * (e.speedMul || 1); ty += t.y * T.speed * 0.85 * k * (e.speedMul || 1);
      }
    }
    if (e.stunT > 0) { tx = 0; ty = 0; }
    e.vx = approach(e.vx, tx, 200 * dt);
    e.vy = approach(e.vy, ty, 200 * dt);
    if (e.grabbed) { moveBody(world.level, e, dt); return; }
    moveBody(world.level, e, dt);
    if (Math.abs(e.vx) > 2) e.dir = Math.sign(e.vx);
  },
  render(g, e) {
    const img = hurtFlash(e) ? ART.en_drifter[2] : ART.en_drifter[Math.floor(e.animT * 4) % 2];
    drawSprite(g, img, e.x + e.w / 2, e.y + e.h / 2, { flip: e.dir < 0 });
  },
  onDeath(world, e) { burst(world, e, ['#f6cf75', '#d39953', '#ffffff'], 10); play('hurt', { e, ev: 'death' }); },
});

// --- sentry ------------------------------------------------------------------------------
registerEnemyKind('sentry', {
  w: 10, h: 10, hp: 3, anchored: true,
  init(e, s) {
    e.interval = ((s && s.interval) || FOES.sentry.interval) / (e.speedMul || 1);
    e.fireT = e.interval * 0.6 + ((s && s.phase) || 0);
    e.range = (s && s.range) || FOES.sentry.range;
    e.orbSpeed = ((s && s.speed) || FOES.sentry.orbSpeed) * (e.speedMul || 1);
  },
  update(world, e, dt) {
    e.x = e.spawnX;
    e.y = e.spawnY;
    e.vx = 0;
    e.vy = 0;
    e.grabbed = false;
    if (e.recoilT > 0) e.recoilT = Math.max(0, e.recoilT - dt); // visual only: the shot's 0.18s kick
    const c = center(e), pc = center(world.player);
    const dist = Math.hypot(pc.x - c.x, pc.y - c.y);
    if (e.stunT > 0) { e.fireT = Math.max(e.fireT, FOES.sentry.telegraph + 0.25); return; }
    if (dist > e.range || !lineOfSight(world, c, pc)) { e.fireT = Math.max(e.fireT, FOES.sentry.telegraph + 0.1); return; }
    e.fireT -= dt;
    if (e.fireT > 0) return;
    e.fireT += e.interval;
    e.recoilT = 0.18;
    if (world.works && !claimAttackToken(world, e, 'ranged', 1.4)) { e.fireT = 0.2; return; } // Works eye: coordinated volleys
    // Works eye: subtle predictive lead aim (ai.js); chapter sentry aims dead-on as before.
    const aim = world.works ? leadTarget(c, world.player, e.orbSpeed, 0.28) : pc;
    const d = norm(aim.x - c.x, aim.y - c.y);
    fireHostile(world, e, c.x + d.x * 7, c.y + d.y * 7, d.x * e.orbSpeed, d.y * e.orbSpeed, 4, { damage: e.damage || 1 });
  },
  render(g, e, world) {
    const warn = e.fireT < FOES.sentry.telegraph && e.stunT <= 0;
    const img = ART.en_sentry[hurtFlash(e) ? 2 : warn ? 1 : 0];
    drawSprite(g, img, e.x + e.w / 2, e.y + e.h / 2);
    if (warn && world) {
      const c = center(e), d = norm(center(world.player).x - c.x, center(world.player).y - c.y);
      g.fillStyle = '#ff5fa0';
      for (let i = 8; i < 18; i += 2) g.fillRect(Math.round(c.x + d.x * i), Math.round(c.y + d.y * i), 1, 1);
    }
  },
  onDeath(world, e) { burst(world, e, ['#d39953', '#ff5fa0', '#3b2d37'], 14); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});

// --- charger -----------------------------------------------------------------------------
// patrol -> (player level and close) windup (telegraph) -> charge -> wall: stunned (x2 damage) -> patrol
registerEnemyKind('charger', {
  w: 16, h: 12, hp: 4,
  init(e, s) { e.dir = s && s.dir ? s.dir : -1; e.state = 'patrol'; e.stateT = 0; },
  update(world, e, dt) {
    const T = FOES.charger, p = world.player, c = center(e), pc = center(p);
    e.stateT -= dt;
    if (e.grabbed) { moveBody(world.level, e, dt); return; }
    if (e.state === 'patrol') {
      if (e.stunT > 0 || !e.grounded) e.vx = approach(e.vx, 0, 500 * dt);
      else {
        e.vx = approach(e.vx, e.dir * T.walk * (e.speedMul || 1), 400 * dt);
        if (ledgeOrWall(world, e)) e.dir *= -1;
      }
      const dx = pc.x - c.x;
      if (e.grounded && e.stunT <= 0 && Math.abs(dx) < T.notice && Math.abs(pc.y - c.y) < T.band && lineOfSight(world, c, pc)) {
        // Works piston: utility pick + melee attack token before winding up (a lone
        // piston always passes at once); chapter charger winds up exactly as before.
        let go = true;
        if (world.works) {
          const ctx = utilityContext(world, e, { atkMin: 40, atkMax: T.notice, los: true });
          const pick = pickUtilityAction(e, [
            { action: 'attack', minD: 40, maxD: T.notice },
            { action: 'advance' },
            { action: 'patrol' },
          ], ctx);
          go = pick.action === 'attack' && claimAttackToken(world, e, 'melee', T.windup + 2 + 0.6);
        }
        if (go) {
          e.state = 'windup';
          e.stateT = T.windup;
          e.dir = Math.sign(dx) || e.dir;
          play('hookLatch', { e, dur: T.windup });
        }
      }
    } else if (e.state === 'windup') {
      e.vx = approach(e.vx, 0, 800 * dt);
      if (e.stateT <= 0) { e.state = 'charge'; e.stateT = T.maxCharge; play('rocketFire', { e }); }
    } else if (e.state === 'charge') {
      e.vx = e.dir * T.speed * (e.speedMul || 1);
      const aheadX = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
      if (!world.level.isSolidAt(aheadX, e.y + e.h + 2)) { e.vx = 0; e.state = 'patrol'; e.stunT = 0.4; if (world.works) releaseAttackToken(world, e); }
      else if (e.stateT <= 0) { e.state = 'patrol'; if (world.works) releaseAttackToken(world, e); }
      if (Math.random() < 0.5) world.effects.particle(e.dir > 0 ? e.x : e.x + e.w, e.y + e.h - 1, -e.dir * rand(20, 60), rand(-30, -5), 0.3, '#c8bca8', 200);
    } else if (e.state === 'stunned') {
      e.vx = approach(e.vx, 0, 600 * dt);
      if (e.stateT <= 0) { e.state = 'patrol'; e.stunT = T.recover; }
    }
    const wasCharging = e.state === 'charge';
    gravityStep(world, e, dt);
    if (wasCharging && e.hitX) {
      // A charge into a wall breaks cracked stone and stuns the charger.
      if (world.level.strike) world.level.strike(e.dir > 0 ? e.x + e.w + 2 : e.x - 2, e.y + e.h / 2, 6);
      if (world.works) releaseAttackToken(world, e);
      e.state = 'stunned';
      e.stateT = T.stun;
      e.vx = -e.dir * 60;
      e.vy = -90;
      world.effects.addShake(3);
      play('explosion', { e, ev: 'stun' });
    }
  },
  block(world, e) {
    // Stunned: takes double damage (applied here by pre-subtracting the bonus).
    if (e.state === 'stunned') e.hp -= FOES.charger.stunnedDamage - 1;
    return false;
  },
  render(g, e) {
    const A = ART.en_charger;
    let img = A[Math.floor(e.animT * 6) % 2];
    if (e.state === 'windup') img = Math.floor(e.animT * 16) % 2 ? A[2] : A[0];
    if (e.state === 'charge') img = A[3];
    if (e.state === 'stunned') img = A[4];
    if (hurtFlash(e)) img = A[5];
    drawFacing(g, e, img, 1);
  },
  onDeath(world, e) { burst(world, e, GORE, 16); play('explosion', { e, ev: 'death' }); },
});

// --- bulwark -----------------------------------------------------------------------------
registerEnemyKind('bulwark', {
  w: 14, h: 17, hp: 6, heavy: true,
  init(e, s) {
    e.dir = s && s.dir ? s.dir : -1; e.turnT = 0; e.clangT = 0; e.heavy = true;
    // The hook cannot reel a bulwark: it yanks it round, exposing its back for a moment.
    e.onHook = (world, b) => { b.dir = -b.dir; b.turnT = -FOES.bulwark.yankHold; b.stunT = FOES.stun; };
  },
  update(world, e, dt) {
    const T = FOES.bulwark, c = center(e), pc = center(world.player);
    e.clangT -= dt;
    e.grabbed = false;
    const dx = pc.x - c.x;
    const near = Math.abs(dx) < T.notice && Math.abs(pc.y - c.y) < 60;
    let want = Math.sign(dx) || e.dir;
    if (world.works) {
      // Works choir: alert memory keeps it turned toward a player who just slipped out
      // of sight, and while it holds the line at close range it holds a melee attack
      // token (refreshing each frame), so the room's other duelists queue fairly.
      const perc = updatePerception(world, e, dt, T.notice + 60);
      if (!near && perc.alertT > 0) want = Math.sign(perc.x - c.x) || e.dir;
      if (near) claimAttackToken(world, e, 'melee', 1.2); else releaseAttackToken(world, e);
    }
    if (near && want !== e.dir) {
      e.turnT += dt;
      if (e.turnT >= T.turnDelay) { e.dir = want; e.turnT = 0; }
    } else e.turnT = 0;
    let target = 0;
    if (e.stunT <= 0 && e.grounded) {
      if (near && Math.abs(dx) > 10) {
        // Advance toward the player — but never freeze dead at a ledge/wall/hazard: pace back instead.
        if (!blockedAhead(world, e, e.dir)) target = e.dir * T.walk * (e.speedMul || 1);
        else if (!blockedAhead(world, e, -e.dir)) target = -e.dir * T.walk * 0.8 * (e.speedMul || 1);
      } else if (!near) {
        // Idle guard patrol: pace its floor, turning cleanly at edges (never frozen, never over).
        if (blockedAhead(world, e, e.dir)) e.dir *= -1;
        if (!blockedAhead(world, e, e.dir)) target = e.dir * T.walk * (e.speedMul || 1);
      }
    }
    if (world.works && target !== 0) {
      // Utility intent for this beat (advance at range, hold/pace point-blank): recorded
      // for anti-repeat so the guard's pacing varies instead of looping one beat.
      const ctx = utilityContext(world, e, { atkMin: 24, atkMax: T.notice, los: near });
      pickUtilityAction(e, [{ action: 'advance' }, { action: 'backoff' }, { action: 'patrol' }], ctx);
    }
    e.vx = approach(e.vx, target, 300 * dt);
    gravityStep(world, e, dt);
  },
  // Light frontal hits clang off the shield; heavy hits (2+ damage: rockets, sniper, reflected orbs) go through.
  block(world, e, amount) {
    const d = e.pushDir;
    if (!d || amount >= 2) return false;
    const fromFront = d.x * e.dir < 0 && Math.abs(d.x) >= Math.abs(d.y) * 0.6;
    if (!fromFront) return false;
    e.clangT = 0.12;
    play('deflect', { e });
    const sx = e.dir > 0 ? e.x + e.w : e.x;
    for (let i = 0; i < 6; i++) world.effects.particle(sx, e.y + e.h / 2, e.dir * rand(30, 110), rand(-80, 40), 0.2, pick(['#ffffff', '#fff2a0']), 0);
    // A sword strike on the shield bounces the player back (the airborne strike already refreshed the air dash).
    const p = world.player, pc = center(p);
    if (Math.hypot(pc.x - (e.x + e.w / 2), pc.y - (e.y + e.h / 2)) < 34) {
      if (p.ability && p.ability.kind === 'swordDash') endAbility(p);
      p.vx = e.dir * FOES.bulwark.clang;
      if (!p.grounded) p.vy = Math.min(p.vy, -140);
    }
    return true;
  },
  render(g, e) {
    const A = ART.en_bulwark;
    let img = A[Math.abs(e.vx) > 2 ? Math.floor(e.animT * 4) % 2 : 0];
    if (e.clangT > 0) img = A[3];
    if (hurtFlash(e)) img = A[2];
    drawFacing(g, e, img, 1);
  },
  onDeath(world, e) { burst(world, e, GORE, 20); play('explosion', { e, ev: 'death' }); world.effects.addShake(3); },
});

// --- pod (bellows pod) --------------------------------------------------------------------
registerEnemyKind('pod', {
  w: 12, h: 12, hp: 1, anchored: true, contact: false, respawn: FOES.pod.respawn,
  init(e) { e.contact = false; },
  update(world, e) {
    e.x = e.spawnX;
    e.y = e.spawnY + Math.round(Math.sin(e.animT * 2.4 * (e.speedMul || 1)) * 1.5);
    e.vx = 0;
    e.vy = 0;
    e.grabbed = false;
  },
  render(g, e) {
    drawSprite(g, ART.en_puffer[Math.floor(e.animT * 2.4) % 2], e.x + e.w / 2, e.y + e.h / 2);
  },
  onDeath(world, e) {
    const p = world.player, c = center(e), pc = center(p);
    world.effects.spawn('fx_explosion', c.x - 12, c.y - 12);
    for (let i = 0; i < 10; i++) world.effects.particle(c.x, c.y, rand(-120, 120), rand(-120, 120), 0.35, pick(['#e0c890', '#ffffff', '#c8bca8']), 0);
    play('pogo', { e });
    e.y = e.spawnY;
    const d = norm(pc.x - c.x, pc.y - c.y);
    if (d.len > FOES.pod.reach) return;
    // Launch: straight away from the pod (a burst directly below sends you straight up).
    const dir = d.len < 2 ? { x: 0, y: -1 } : d;
    if (p.ability) endAbility(p);
    const launch = () => {
      p.vx = dir.x * FOES.pod.launch;
      p.vy = dir.y * FOES.pod.launch;
      p.jumping = false;
      p.lowGravT = 0;
      p.wallLockT = 0.12;
      refreshAirResources(world);
    };
    launch();
    // A downward sword strike pogoes after the kill in the same step (js/abilities/sword.js
    // strike): re-apply the launch at the end of the step so the burst wins over the pogo.
    world.podLaunch = launch;
    world.stats.podLaunches = (world.stats.podLaunches || 0) + 1;
  },
});

export const CONTACT_KINDS = new Set(['crawler', 'drifter', 'sentry', 'charger', 'bulwark']);

// Is the enemy able to hurt by touch right now?
export function touchHurts(e) {
  if (e.dead || e.contact === false || !CONTACT_KINDS.has(e.kind)) return false;
  if (e.kind === 'charger' && e.state === 'stunned') return false;
  return true;
}

