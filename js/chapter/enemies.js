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
import { MOVE, TILE } from '../config.js';
import { flicker, flashesReduced } from '../core/flash.js';
import { wrapIndex } from '../core/frames.js';
import { T as TILES } from './room-level.js';
import { approach, center, norm, rand, pick } from '../core/math.js';
import { ART, drawSprite } from '../core/art.js';
import { play } from '../core/audio.js';
import { moveBody } from '../world/physics.js';
import { endAbility } from '../entities/player.js';
import { registerEnemyKind } from '../entities/enemy.js';
import { fireHostile } from '../entities/hostile.js';
import { refreshAirResources } from '../abilities/sword.js';
import { gold } from '../core/palette.js';
// Shared enemy AI engine (js/entities/ai.js). Every use below is guarded on world.works:
// in chapter/First Trial mode these kinds run their exact legacy behaviour.
import {
  getPlatformNav, nextNavStep, startNavJump, stepNavLeap, segmentAt, segmentUnder,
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
// Floor under (x, y): solid rock, or in the Works a one-way plank too (a foe standing on planks
// must see them as floor, or both directions read as a drop and it freezes in place). The
// chapter / First Trial modes keep their exact legacy rule: solid tiles only.
function floorAt(world, x, y) {
  const level = world.level;
  if (level.isSolidAt(x, y)) return true;
  return !!(world.works && level.oneways && level.kindAt(Math.floor(x / TILE), Math.floor(y / TILE)) === TILES.ONEWAY);
}
// Floor hazard (spikes/slag) just past the foe's leading edge in `dir`, and “already inside a
// strip”: hazard past BOTH edges, e.g. knocked or blasted deep into a strip. There, hazard ahead
// reads true either way, so treating it as blocked pins patrol/chase velocity to 0 forever
// (W4-1). The hazard term is therefore ignored only when the opposite direction is hazardous too
// (walls and ledges still block, and the foe walks back out); approaching a strip from safe
// ground — or with only a toe over its edge — the far side is clear, so the edge still blocks
// and turns the foe exactly as before.
function hazardAhead(world, e, dir) {
  const level = world.level;
  const aheadX = dir > 0 ? e.x + e.w + 1 : e.x - 1;
  return !!(level.hazardAt && level.hazardAt(aheadX - 1, e.y + e.h - 2, 2, 4));
}
function hazardUnder(world, e) { return hazardAhead(world, e, 1) && hazardAhead(world, e, -1); }
function blockedAhead(world, e, dir) {
  const aheadX = dir > 0 ? e.x + e.w + 1 : e.x - 1;
  const level = world.level;
  return !floorAt(world, aheadX, e.y + e.h + 2) || level.isSolidAt(aheadX, e.y + e.h / 2)
    || (hazardAhead(world, e, dir) && !hazardAhead(world, e, -dir));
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
// Works only (the salvager): a real little hunter, not a ping-pong patrol. It patrols its
// ledge with pauses and look-arounds, spots you in line of sight (300 px), freezes in a
// brief alert pose, then pursues over steps, safe gaps and drops via the platform nav
// graph — never into spikes/slag and never beyond its territory. In lunge range it
// crouches for a locked 0.45 s windup (attack token permitting), lunges, and recovers
// open. Losing sight, it keeps to the last-seen spot for ~2.5 s of alert memory (ai.js),
// then settles back to patrol. The chapter crawler below runs its exact legacy patrol.
const SALVAGER = {
  sight: 300, alert: 0.35, chaseSpeed: 64, territory: 300,
  walkDur: 2.6, pauseDur: 0.8, edgePause: 0.55, // patrol rhythm (s); varied by cycle below
  windup: 0.45, lunge: 0.3, lungeSpeed: 185, recover: 0.55, cool: 0.7,
  atkMin: 38, atkMax: 82, navUp: 2, navGap: 3, navDrop: 4,
};
function salvagerTo(e, state) { e.state = state; e.stateT = 0; }
function updateSalvagerWorks(world, e, dt) {
  const S = SALVAGER, p = world.player;
  const speed = e.speedMul || 1;
  e.stateT = (e.stateT || 0) + dt;
  e.cool = Math.max(0, (e.cool || 0) - dt);
  const brake = rate => { e.vx = approach(e.vx, 0, rate * dt); };
  // Mid nav-leap/drop (platform graph): ride the validated arc to its landing.
  if (e._navLeap) {
    stepNavLeap(world, e, dt);
    if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = Infinity; }
    return;
  }
  // Stunned (2 HP fodder stuns on a landed hit): brake, and any windup/lunge is called off open.
  if (e.stunT > 0) {
    e._navLeap = null;
    if (e.state === 'windup' || e.state === 'charge') { salvagerTo(e, 'recover'); releaseAttackToken(world, e); }
    brake(e.grounded ? 500 : 60);
    // A stun called off a lunge keeps its momentum: never let it slide off a ledge (W2-2 pattern).
    if (e.grounded && e.vx !== 0 && blockedAhead(world, e, Math.sign(e.vx))) e.vx = 0;
    gravityStep(world, e, dt);
    return;
  }
  if (!e.state || e.state === 'patrol-chapter') salvagerTo(e, 'patrol');
  const c = center(e), pc = center(p);
  const perc = updatePerception(world, e, dt, S.sight); // alert memory: chase the last-seen spot ~2.5 s
  const seen = perc.seen;
  const tgt = seen ? pc : { x: perc.x, y: perc.y };
  const face = tgt.x >= c.x ? 1 : -1;
  const adx = Math.abs(pc.x - c.x);
  const walkToward = (dir, spd) => { e.vx = approach(e.vx, dir * spd * speed, FOES.crawler.accel * dt); e.dir = dir; };
  if (e.state === 'patrol') {
    if (seen) {
      // First sighting: a beat's pause, snapping round to face you (the readable "spotted" tell).
      salvagerTo(e, 'alert'); e.dir = face; e.pauseT = 0; e.walkT = 0;
      play('enemyCharge', { e, dur: S.alert });
      for (let i = 0; i < 3; i++) world.effects.particle(c.x + face * 8, c.y - 6, face * (30 + i * 14), -40 - i * 12, 0.3, gold, 200);
      brake(800);
    } else if (!e.grounded) brake(60);
    else if ((e.pauseT || 0) > 0) {
      // Resting pause: stands, then looks the other way before setting off again (no robotic ping-pong).
      e.pauseT -= dt; brake(500);
      if (!e.pauseFlip && e.pauseT < (e.pauseDur || 0.4) / 2) { e.dir *= -1; e.pauseFlip = true; }
    } else {
      walkToward(e.dir, FOES.crawler.speed);
      e.walkT = (e.walkT || 0) + dt;
      const vary = ((e.patCycle = (e.patCycle || 0) + (ledgeOrWall(world, e) || e.walkT >= S.walkDur ? 1 : 0)), (e.patCycle % 3) * 0.25);
      if (ledgeOrWall(world, e)) {
        // Already turned away from the obstacle here: pauseFlip=true so the pause
        // branch does not flip back into it (W3-1 froze the salvager at the boundary).
        e.dir *= -1; e.walkT = 0; e.pauseFlip = true;
        e.pauseDur = S.edgePause + vary; e.pauseT = e.pauseDur;
      } else if (e.walkT >= S.walkDur) {
        // Inside a hazard strip (W4-1): keep walking the same way out instead of pausing and
        // flipping mid-strip, which would pace back and forth inside it forever.
        if (hazardUnder(world, e)) e.walkT = 0;
        else {
          e.walkT = 0; e.pauseFlip = false;
          e.pauseDur = S.pauseDur + vary; e.pauseT = e.pauseDur;
        }
      }
    }
  } else if (e.state === 'alert') {
    brake(800);
    if (seen && Math.abs(pc.x - c.x) > 6) e.dir = face;
    if (!seen && perc.alertT <= 0) { salvagerTo(e, 'patrol'); e.pauseT = 0.4; e.pauseFlip = false; e.pauseDur = 0.4; }
    else if (e.stateT >= S.alert) salvagerTo(e, 'chase');
  } else if (e.state === 'chase' || e.state === 'windup' || e.state === 'charge' || e.state === 'recover') {
    if (!seen && perc.alertT <= 0) {
      salvagerTo(e, 'patrol'); e.pauseT = S.edgePause; e.pauseDur = S.edgePause; e.pauseFlip = false; e.walkT = 0;
      releaseAttackToken(world, e);
      brake(500);
    } else if (e.state === 'windup' || e.state === 'charge' || e.state === 'recover') {
      // handled below (state changed by the lunge trigger this frame)
    } else {
      // Telegraphed lunge: in band, grounded both, floor ahead, token in hand.
      let lunging = false;
      if (seen && p.grounded && e.grounded && e.cool <= 0 && adx >= S.atkMin && adx <= S.atkMax && !blockedAhead(world, e, face)) {
        const ctx = utilityContext(world, e, { atkMin: S.atkMin, atkMax: S.atkMax, los: true });
        const pick = pickUtilityAction(e, [
          { action: 'attack', minD: S.atkMin, maxD: S.atkMax },
          { action: 'advance', canCross: true },
        ], ctx);
        if (pick.action === 'attack') {
          if (claimAttackToken(world, e, 'melee', S.windup + S.lunge + S.recover + 0.4)) {
            salvagerTo(e, 'windup'); e.dir = face; brake(900); lunging = true;
            play('enemyCharge', { e, dur: S.windup });
          } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
        } else e.cool = 0.12;
      }
      if (!lunging) {
        let moved = false;
        // Inside lunge range with her level and in sight: hold, or give ground for the next
        // lunge. Walking on would make plain contact (not the telegraphed lunge) the threat.
        const close = seen && adx < S.atkMin && Math.abs(pc.y - c.y) < 24;
        // Nav graph whenever walking at you is blocked or you are on another ledge:
        // step up, leap a safe gap or drop down. No route (spikes, wide pit, too far
        // past territory) -> pace this ledge, turning at its bounds, never into hazards.
        if (e.grounded && !close) {
          const nav = getPlatformNav(world.level);
          const here = segmentAt(nav, c.x, e.y + e.h), there = segmentUnder(nav, tgt.x, tgt.y);
          if (blockedAhead(world, e, face) || !here || !there || there !== here) {
            const step = nextNavStep(nav, e, tgt.x, tgt.y, {
              upTiles: S.navUp, gapTiles: S.navGap, dropTiles: S.navDrop,
              homeX: e.homeX, territory: S.territory, minLanding: 24,
            });
            if (step && step.action !== 'walk') {
              if (startNavJump(world, e, step)) { e.dir = step.dir; e.pacing = false; return; }
            } else if (step && step.action === 'walk' && !blockedAhead(world, e, step.dir)) {
              walkToward(step.dir, S.chaseSpeed); e.pacing = false; moved = true;
            }
          }
        }
        if (!moved && close) {
          if (e.grounded && !blockedAhead(world, e, -face)) { walkToward(-face, S.chaseSpeed * 0.6); e.dir = face; }
          else brake(e.grounded ? 500 : 60);
          e.pacing = false; moved = true;
        }
        if (!moved) {
          const homeD = c.x - e.homeX;
          const canAdvance = e.grounded && !blockedAhead(world, e, face)
            && !(Math.abs(homeD) >= S.territory && Math.sign(homeD) === face);
          if (canAdvance) { walkToward(face, S.chaseSpeed); e.pacing = false; }
          else {
            e.pacing = true;
            if (!e.pdir) e.pdir = e.dir;
            if (e.grounded && blockedAhead(world, e, e.pdir)) e.pdir *= -1;
            if (e.grounded && !blockedAhead(world, e, e.pdir)) walkToward(e.pdir, S.chaseSpeed);
            else brake(e.grounded ? 500 : 60);
          }
        }
      }
    }
    if (e.state === 'windup') {
      brake(900); // facing locked: the telegraph never retargets
      if (e.stateT >= S.windup) { salvagerTo(e, 'charge'); play('rocketFire', { e }); }
    } else if (e.state === 'charge') {
      // QA W2-2: a lunge that reaches a ledge/wall while still grounded stops dead (like the
      // piston charger, enemies.js charger) instead of keeping its momentum into recover,
      // braking too late and sailing off the edge into a pit or the drain. Already airborne
      // (crossing a gap mid-lunge) the velocity is kept so it can reach the far landing.
      if (!e.grounded || blockedAhead(world, e, e.dir)) {
        salvagerTo(e, 'recover');
        if (e.grounded) e.vx = 0;
      }
      else e.vx = e.dir * S.lungeSpeed * speed;
      if (e.state === 'charge' && e.stateT >= S.lunge) { salvagerTo(e, 'recover'); e.vx *= 0.3; }
    } else if (e.state === 'recover') {
      brake(700);
      // Momentum left from a timed-out lunge must not carry it off a ledge either.
      if (e.grounded && e.vx !== 0 && blockedAhead(world, e, Math.sign(e.vx))) e.vx = 0;
      if (e.stateT >= S.recover) { salvagerTo(e, 'chase'); e.cool = S.cool; releaseAttackToken(world, e); }
    }
  }
  if (e.state === 'windup' || e.state === 'charge' || e.state === 'recover') {
    // (the chase branch above advances these; nothing extra per frame)
  }
  gravityStep(world, e, dt);
}
registerEnemyKind('crawler', {
  w: 12, h: 9, hp: 2,
  init(e, s) {
    e.dir = s && s.dir ? s.dir : -1; e._navLeap = null;
    e.state = 'patrol'; e.stateT = 0; e.cool = 0; e.pauseT = 0; e.walkT = 0;
    e.pdir = e.dir; e.homeX = e.spawnX + e.w / 2; e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    if (e.grabbed) { moveBody(world.level, e, dt); return; }
    if (world.works) { updateSalvagerWorks(world, e, dt); return; }
    if (e.stunT > 0 || !e.grounded) e.vx = approach(e.vx, 0, (e.grounded ? 500 : 60) * dt);
    else {
      e.vx = approach(e.vx, e.dir * FOES.crawler.speed * (e.speedMul || 1), FOES.crawler.accel * dt);
      if (ledgeOrWall(world, e)) e.dir *= -1;
    }
    gravityStep(world, e, dt);
  },
  render(g, e) {
    drawFacing(g, e, hurtFlash(e) ? ART.en_crawler[2] : ART.en_crawler[wrapIndex(e.animT * 6, 2)], 1);
  },
  onDeath(world, e) { burst(world, e); play('hurt', { e, ev: 'death' }); },
});

// --- drifter -----------------------------------------------------------------------------
registerEnemyKind('drifter', {
  w: 10, h: 10, hp: 1, anchored: false, respawn: FOES.drifter.respawn,
  init(e) { e.homeX = e.spawnX; e.homeY = e.spawnY; e.vx = 0; e.vy = 0; },
  update(world, e, dt) {
    // Below the room (knocked through a pit): lost, like a ground foe in gravityStep. Without
    // this its leash steering only slides it along the underside of the floor forever,
    // alive but unreachable (W6-3; the Works tracker runs this same update).
    if (e.y > world.level.height) { e.dead = true; e.respawnT = Infinity; return; }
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
    const img = hurtFlash(e) ? ART.en_drifter[2] : ART.en_drifter[wrapIndex(e.animT * 4, 2)];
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
    // A Hook grab or a hook-drop stun stops a poised charger (W7-4): windup and
    // charge are called off open, as on the Works salvager, instead of the timers
    // running on and the charge resuming at full speed through the player.
    if ((e.grabbed || e.stunT > 0) && (e.state === 'windup' || e.state === 'charge')) {
      e.state = 'patrol'; e.stateT = 0;
      if (world.works) releaseAttackToken(world, e);
    }
    if (e.grabbed) { moveBody(world.level, e, dt); return; }
    if (e.state === 'patrol') {
      e.turnT = Math.max(0, (e.turnT || 0) - dt);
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
          // Advance means close on the noticed player: turn toward them (W7-1).
          // Behind, attack scores -20 and advance wins, but the pick was discarded
          // and patrol kept walking away forever; turning makes behind transient.
          // Turning to face a threat takes a beat before it can wind up (turnT,
          // like the bulwark's turn delay), so a player coming up behind gets the
          // same readable windup as one in front instead of an instant charge.
          if (pick.action === 'advance') {
            const face = Math.sign(dx) || e.dir;
            if (face !== e.dir) e.turnT = 0.45;
            e.dir = face;
          }
          go = pick.action === 'attack' && !(e.turnT > 0) && claimAttackToken(world, e, 'melee', T.windup + 2 + 0.6);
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
      // floorAt, not raw isSolidAt: in the Works a one-way plank is floor too, or a charge
      // starting on planks would be cancelled on its first frame as if it faced a ledge.
      // A hazard strip ahead stops the charge like a ledge (unless already inside it, W4-1:
      // hazard behind too — then the charge carries the piston back out the far side instead
      // of stopping in it).
      if (!floorAt(world, aheadX, e.y + e.h + 2)
        || (hazardAhead(world, e, e.dir) && !hazardAhead(world, e, -e.dir))) { e.vx = 0; e.state = 'patrol'; e.stunT = 0.4; if (world.works) releaseAttackToken(world, e); }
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
    let img = A[wrapIndex(e.animT * 6, 2)];
    if (e.state === 'windup') {
      // State-local telegraph clock: the wind-up flicker starts on its first frame and never
      // wraps by spawn phase (ANIM-1), and holds steady when flashes are reduced (ANIM-5).
      const wt = Math.max(0, FOES.charger.windup - (e.stateT || 0));
      img = flashesReduced() || flicker(wt, 16) ? A[2] : A[0];
    }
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
    let img = A[Math.abs(e.vx) > 2 ? wrapIndex(e.animT * 4, 2) : 0];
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
    drawSprite(g, ART.en_puffer[wrapIndex(e.animT * 2.4, 2)], e.x + e.w / 2, e.y + e.h / 2);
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

