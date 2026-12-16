// THE CRUCIBLE KNIGHT (wk_crucible; 22x36 body, feet-anchored, 10 HP).
// A relentless furnace-forged Reliquary executioner in layered bronze-and-obsidian plate whose
// greatsword carries a molten slag core. Art: js/works/art/actors/crucible.js.
//
//   1. AEGIS GUARD + SHIELD-BASH RIPOSTE  blocks frontal projectiles AND frontal sword swings;
//                                         immediately chains into a fast forward shield slam
//                                         (heavy knockback + gold ring sparks) on block or if the
//                                         player lingers within 52 px when guard ends.
//   2. 3-HIT MOLTEN GREATSWORD COMBO      fast lunging cleave (48 px reach); chains 2 hits
//                                         normally and 3 hits when Overclocked (<50% HP).
//   3. ANTI-AIR RISING UPPERCUT           if the player jumps/pogos overhead, snaps into a fast
//                                         rising flame uppercut reaching 54 px overhead.
//   4. LEAPING PLUNGE DIVE                coils, leaps high tracking the player, then dives
//                                         straight down into a molten crater (42 px) + dual
//                                         floor shockwaves in both directions.
//   5. MOLTEN BLADE-WAVE SLASH            high-guard windup launching a fast sword-deflectable
//                                         molten crescent projectile (2 staggered when Overclocked).
//   6. FURNACE GROUND-SLAM                fast overhead slam launching a high-speed floor
//                                         shockwave (both directions when Overclocked).
//   7. FORGE CROWN                       marks the floor, then erupts in five molten spires.
//   OVERCLOCK (<50% HP)                   faster march, tighter cooldowns, 3-hit cleave, dual
//                                         slam waves, twin blade-waves, 0.16 s snappy recover.
import { MOVE } from '../../config.js';
import { center, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { claimAttackToken, releaseAttackToken } from '../../entities/ai.js';
import { fireHostile } from '../../entities/hostile.js';
import { drawLookFoe, drawLookFoeDead } from '../view/look.js';

export const CRUCIBLE_GLYPH = '\u2694';

const INK = '#171931', FIRE = '#ff4c26', GOLD = '#ffca42', MILK = '#fffbd5', ICE = '#88fffa', BRONZE = '#ad633a';

export const CRUCIBLE = {
  w: 22, h: 36, hp: 10,
  sight: 270, band: 140, speed: 98, hotSpeed: 132, accel: 1100,
  firstCool: 0.7, cool: 0.42, hotCool: 0.24,
  guardDur: 0.36, guardCool: 0.95, hotGuardCool: 0.65, guardLook: 0.26,
  bashDur: 0.24, bashLunge: 280, bashReach: 40, bashTrigger: 52, bashKnockX: 270, bashKnockY: -145,
  cleaveRange: 64, cleaveWind: 0.26, hotCleaveWind: 0.20, cleaveDur: 0.23,
  cleaveReach: 48, cleaveHigh: 14, cleaveLunge: 235,
  comboRange: 58, comboWind: 0.14, hotComboWind: 0.10,
  upperRangeX: 46, upperMinDy: -20, upperMaxDy: -96,
  upperWind: 0.22, hotUpperWind: 0.17, upperDur: 0.28, upperReachUp: 54, upperReachX: 34,
  leapMin: 70, leapMax: 210, leapWind: 0.24, hotLeapWind: 0.18,
  leapVy: -340, leapMaxVx: 245, plungeVy: 420, plungeRadius: 42, plungeLandDur: 0.20,
  waveSlashMin: 65, waveSlashMax: 230, waveSlashWind: 0.34, hotWaveSlashWind: 0.26,
  waveSlashDur: 0.30, hotWaveSlashDur: 0.42, crescentSpeed: 265, hotCrescentSpeed: 305,
  slamMin: 55, slamMax: 195, slamWind: 0.40, hotSlamWind: 0.30, slamDur: 0.28, slamReach: 40,
  waveSpeed: 215, hotWaveSpeed: 265, waveLife: 0.95, waveHalfW: 10, waveH: 22,
  recover: 0.26, hotRecover: 0.16,
  hunt: 3.5,
  hotAt: 0.5,
};

const K = CRUCIBLE;
const hot = (e, a, b) => (e.hot ? b : a);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const eye = e => ({ x: e.x + e.w / 2 + e.dir * 5, y: e.y + 8 });

function to(e, state) {
  e.state = state;
  e.stateT = 0;
  e.hitDone = false;
  e.impact = false;
}

function recordMove(e, move) {
  if (!Array.isArray(e.lastMoves)) e.lastMoves = [];
  e.lastMoves.push(move);
  if (e.lastMoves.length > 2) e.lastMoves.shift();
}

function moveBanned(e, move) {
  const m = e.lastMoves;
  return Array.isArray(m) && m.length >= 2 && m[0] === move && m[1] === move;
}

function pickRotated(e, candidates) {
  const allowed = candidates.filter(m => !moveBanned(e, m));
  const pool = allowed.length ? allowed : candidates;
  const last = e.lastMoves && e.lastMoves.length ? e.lastMoves[e.lastMoves.length - 1] : null;
  for (let tries = 0; tries < pool.length; tries++) {
    e.rotIdx = ((e.rotIdx || 0) + 1) % pool.length;
    const pick = pool[e.rotIdx];
    if (pick !== last || pool.length === 1) return pick;
  }
  return pool[0];
}

function solidAt(level, x, y) { return level.isSolidAt(x, y); }

function sees(world, a, b) {
  const lv = world.level;
  if (typeof lv.raycast === 'function') return !lv.raycast(a.x, a.y, b.x, b.y);
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
  for (let i = 1; i < n; i++) {
    if (solidAt(lv, a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)) return false;
  }
  return true;
}

function sparks(world, x, y, n, cols, spread = 95) {
  if (!world.effects || typeof world.effects.particle !== 'function') return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.35;
    const sp = spread * (0.45 + (i % 3) * 0.28);
    world.effects.particle(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 35, 0.3, cols[i % cols.length], 280);
  }
}

// Detect an incoming frontal projectile (bullet or rocket) heading toward the knight.
function threat(world, e, look, pad = 10) {
  const states = world.arsenal && world.arsenal.states;
  if (!states) return null;
  const c = center(e);
  for (const st of Object.values(states)) {
    for (const list of [st && st.bullets, st && st.rockets]) {
      if (!Array.isArray(list)) continue;
      for (const b of list) {
        if (!b || b.dead) continue;
        const v2 = b.vx * b.vx + b.vy * b.vy;
        if (v2 < 1) continue;
        const rx = c.x - b.x, ry = c.y - b.y;
        if (Math.sign(b.x - c.x) !== e.dir) continue;
        const t = (rx * b.vx + ry * b.vy) / v2;
        if (t >= 0 && t <= look && Math.hypot(rx - b.vx * t, ry - b.vy * t) < e.h / 2 + pad) return b;
      }
    }
  }
  return null;
}

// Detect a frontal player sword swing in close range.
function swordThreat(world, e, dx, adx, dy) {
  const sw = world.sword;
  if (!sw || !sw.slash) return false;
  return adx < 56 && Math.abs(dy) < 34 && Math.sign(dx || e.dir) === e.dir;
}

// Compute how far along the floor a shockwave from (x0, feetY) in `dir` can travel.
function floorRunEnd(level, x0, feetY, dir, maxDist) {
  let d = 0;
  for (; d < maxDist; d += 6) {
    const x = x0 + dir * d;
    if (solidAt(level, x, feetY - 6) || !solidAt(level, x, feetY + 3)) break;
  }
  return x0 + dir * d;
}

// Raycast straight down to find floor surface Y for the plunge reticle.
function floorBelow(level, x, startY, maxDrop = 240) {
  for (let y = startY; y < startY + maxDrop; y += 4) {
    if (solidAt(level, x, y)) return y;
  }
  return startY + maxDrop;
}

function spawnWave(e, x, y, dir) {
  if (!Array.isArray(e.waves)) e.waves = [];
  e.waves.push({
    x, y, dir,
    speed: hot(e, K.waveSpeed, K.hotWaveSpeed),
    life: K.waveLife, maxLife: K.waveLife, hitDone: false,
  });
}

function updateWaves(world, e, dt) {
  if (!Array.isArray(e.waves) || !e.waves.length) return;
  const lv = world.level;
  const p = world.player;
  const next = [];
  for (const w of e.waves) {
    w.life -= dt;
    if (w.life <= 0) continue;
    const nx = w.x + w.dir * w.speed * dt;
    if (solidAt(lv, nx + w.dir * 6, w.y - 6) || !solidAt(lv, nx + w.dir * 6, w.y + 3)) {
      sparks(world, w.x, w.y - 6, 8, [MILK, GOLD, FIRE], 100);
      continue;
    }
    w.x = nx;
    if (Math.floor(w.life * 36) % 2 === 0 && world.effects && typeof world.effects.particle === 'function') {
      world.effects.particle(w.x - w.dir * 4, w.y - 4, -w.dir * 30, -55, 0.22, FIRE, 220);
    }
    if (!w.hitDone && p) {
      const pc = center(p);
      if (Math.abs(pc.x - w.x) < K.waveHalfW + p.w / 2 && p.y + p.h > w.y - K.waveH && p.y < w.y + 2) {
        w.hitDone = true;
        if (world.damagePlayer) world.damagePlayer(1, w.x, w.y - 10, 'wk_crucible');
      }
    }
    next.push(w);
  }
  e.waves = next;
}

function startBash(world, e, canStepFn) {
  e.bashT = K.bashDur;
  to(e, 'bash');
  recordMove(e, 'bash');
  const can = canStepFn ? canStepFn(e.dir) : true;
  e.vx = can ? e.dir * K.bashLunge : 0;
  play('slash', { e });
}

function fireCrescent(world, e, pc) {
  const c = center(e);
  const ox = c.x + e.dir * 20;
  const oy = c.y - 2;
  const spd = hot(e, K.crescentSpeed, K.hotCrescentSpeed);
  const dy = pc ? clamp((pc.y - oy) * 0.55, -spd * 0.22, spd * 0.22) : 0;
  const vx = e.dir * Math.sqrt(Math.max(1, spd * spd - dy * dy));
  fireHostile(world, e, ox, oy, vx, dy, 2.4, {
    r: 6,
    damage: 1,
    deflectable: true,
    trail: { core: FIRE, back: INK, len: 22 },
    burstColors: [FIRE, GOLD, MILK],
  });
  sparks(world, ox, oy, 8, [MILK, GOLD, FIRE], 110);
  play('slash', { e });
}

const crownHeights = [28, 40, 52, 40, 28];
function crownHeight(i, t) {
  return Math.round(crownHeights[i] * clamp(Math.min(t / 0.08, (0.36 - t) / 0.16), 0, 1));
}

function update(world, e, dt) {
  const p = world.player, c = center(e), pc = center(p);
  e.stateT += dt;
  e.cool = Math.max(0, e.cool - dt);
  e.guardCool = Math.max(0, (e.guardCool || 0) - dt);
  e.seenT = Math.max(0, (e.seenT || 0) - dt);

  // Update all active racing floor shockwaves regardless of knight's current state
  updateWaves(world, e, dt);

  // Overclock at <50% HP
  if (!e.hot && e.hp <= e.maxHp * K.hotAt && e.hp > 0) {
    e.hot = true;
    sparks(world, c.x, c.y, 18, [MILK, GOLD, FIRE], 145);
    if (world.effects && world.effects.addShake) world.effects.addShake(2.5);
    play('enemyCharge', { e, dur: 0.3 });
  }

  const gravity = () => { e.vy = Math.min((e.vy || 0) + MOVE.gravity * dt, MOVE.maxFall); };
  const cancel = () => {
    if (e.state !== 'patrol') releaseAttackToken(world, e);
    to(e, 'patrol');
    e.cool = Math.max(e.cool, 0.35);
    e.combo = 0;
    e.waveShots = 0;
  };
  if (e.grabbed) { cancel(); moveBody(world.level, e, dt); return; }
  if (e.stunT > 0) {
    if (e.state !== 'patrol' && e.state !== 'recover') cancel();
    e.vx = approach(e.vx, 0, 800 * dt);
    gravity();
    moveBody(world.level, e, dt);
    return;
  }

  const dx = pc.x - c.x, adx = Math.abs(dx), dy = pc.y - c.y, dist = Math.hypot(dx, dy);
  const los = dist < K.sight && sees(world, eye(e), pc);
  if (los) { e.lastX = pc.x; e.seenT = K.hunt; }

  // Helper: check if stepping in direction `d` stays on solid ground without hitting a wall
  const canStep = d => d && solidAt(world.level, c.x + d * 13, e.y + e.h + 2)
    && !solidAt(world.level, c.x + d * 13, e.y + e.h - 6)
    && !solidAt(world.level, c.x + d * 13, e.y + 8);

  // 1. PATROL / STALK
  if (e.state === 'patrol') {
    let want = 0;
    if (los && Math.abs(dy) < K.band) {
      if (adx > 6) e.dir = Math.sign(dx);
      if (adx > 30) want = e.dir;
    } else if (!los && e.seenT > 0 && e.lastX !== undefined && Math.abs(e.lastX - c.x) > 10) {
      want = Math.sign(e.lastX - c.x);
      e.dir = want;
    }
    if (want && !canStep(want)) want = 0;
    e.vx = approach(e.vx, want * hot(e, K.speed, K.hotSpeed), K.accel * dt);

    // Ability 1: Raise Aegis Guard against incoming frontal projectiles OR frontal player sword swings
    if (e.grounded && e.guardCool <= 0 && (threat(world, e, K.guardLook) || swordThreat(world, e, dx, adx, dy))) {
      e.vx = 0;
      e.guardCool = hot(e, K.guardCool, K.hotGuardCool);
      to(e, 'guard');
      play('enemyCharge', { e, dur: 0.12 });

    } else if (los && e.cool <= 0 && e.grounded) {
      // Ability 3: Anti-Air Rising Uppercut if player jumps/pogos above the knight
      if (adx < K.upperRangeX && dy < K.upperMinDy && dy > K.upperMaxDy && !moveBanned(e, 'upper')) {
        if (claimAttackToken(world, e, 'melee', 1.1)) {
          e.dir = Math.sign(dx) || e.dir;
          e.windT = hot(e, K.upperWind, K.hotUpperWind);
          to(e, 'upperWind');
          recordMove(e, 'upper');
          e.vx = 0;
          play('enemyCharge', { e, dur: e.windT });
        }

      // Close range: Cleave combo (or occasional Shield-Bash if cleave is banned)
      } else if (adx < K.cleaveRange && Math.abs(dy) < 38) {
        if (!moveBanned(e, 'cleave')) {
          if (claimAttackToken(world, e, 'melee', 1.4)) {
            e.dir = Math.sign(dx) || e.dir;
            e.combo = 0;
            e.windT = hot(e, K.cleaveWind, K.hotCleaveWind);
            to(e, 'cleaveWind');
            recordMove(e, 'cleave');
            e.vx = 0;
            play('enemyCharge', { e, dur: e.windT });
          }
        } else if (claimAttackToken(world, e, 'melee', 1.0)) {
          e.dir = Math.sign(dx) || e.dir;
          startBash(world, e, canStep);
        }

      // Mid / Far range or elevated player: aggressive anti-repeat rotation across Leap, WaveSlash, Slam
      } else {
        const candidates = [];
        if ((adx >= K.leapMin && adx <= K.leapMax) || (dy < -32 && adx < 190)) candidates.push('leap');
        if (adx <= 200 && p.grounded && Math.abs(p.y + p.h - e.y - e.h) < 3 &&
            Math.abs(floorRunEnd(world.level, c.x, e.y + e.h, Math.sign(dx), adx + 20) - c.x) >= adx + 20) {
          candidates.push('crown');
        }
        if (adx >= K.waveSlashMin && adx <= K.waveSlashMax && Math.abs(dy) < 95) candidates.push('waveSlash');
        if (adx >= K.slamMin && adx <= K.slamMax && Math.abs(dy) < 62) candidates.push('slam');

        if (candidates.length) {
          const chosen = pickRotated(e, candidates);
          if (chosen === 'crown' && claimAttackToken(world, e, 'ranged', 1.5)) {
            e.dir = Math.sign(dx);
            e.vx = 0;
            e.crownX = pc.x;
            e.crownY = e.y + e.h;
            e.windT = 0.72;
            to(e, 'crownWind');
            recordMove(e, 'crown');
            play('enemyCharge', { e, dur: e.windT });
          } else if (chosen === 'leap' && claimAttackToken(world, e, 'melee', 1.5)) {
            e.dir = Math.sign(dx) || e.dir;
            e.windT = hot(e, K.leapWind, K.hotLeapWind);
            e.leapTargetX = pc.x;
            to(e, 'leapWind');
            recordMove(e, 'leap');
            e.vx = 0;
            play('enemyCharge', { e, dur: e.windT });
          } else if (chosen === 'waveSlash' && claimAttackToken(world, e, 'ranged', 1.4)) {
            e.dir = Math.sign(dx) || e.dir;
            e.windT = hot(e, K.waveSlashWind, K.hotWaveSlashWind);
            e.waveShots = 0;
            to(e, 'waveSlashWind');
            recordMove(e, 'waveSlash');
            e.vx = 0;
            play('enemyCharge', { e, dur: e.windT });
          } else if (chosen === 'slam' && claimAttackToken(world, e, 'ranged', 1.5)) {
            e.dir = Math.sign(dx) || e.dir;
            e.windT = hot(e, K.slamWind, K.hotSlamWind);
            const fy = e.y + e.h;
            e.slamWarns = e.hot
              ? [
                  { dir: e.dir, x0: c.x + e.dir * 20, x1: floorRunEnd(world.level, c.x + e.dir * 20, fy, e.dir, 175) },
                  { dir: -e.dir, x0: c.x - e.dir * 20, x1: floorRunEnd(world.level, c.x - e.dir * 20, fy, -e.dir, 175) },
                ]
              : [
                  { dir: e.dir, x0: c.x + e.dir * 20, x1: floorRunEnd(world.level, c.x + e.dir * 20, fy, e.dir, 175) },
                ];
            to(e, 'slamWind');
            recordMove(e, 'slam');
            e.vx = 0;
            play('enemyCharge', { e, dur: e.windT });
          }
        }
      }
    }

  // 2. AEGIS GUARD (chains into Shield-Bash Riposte on block or if player stays within 52 px)
  } else if (e.state === 'guard') {
    e.vx = approach(e.vx, 0, 1200 * dt);
    if (e.stateT >= K.guardDur) {
      if (adx <= K.bashTrigger && Math.abs(dy) < 40) {
        e.dir = Math.sign(dx) || e.dir;
        startBash(world, e, canStep);
      } else {
        to(e, 'patrol');
        e.cool = Math.min(e.cool, 0.14);
      }
    }

  // 2b. SHIELD-BASH RIPOSTE
  } else if (e.state === 'bash') {
    e.vx = approach(e.vx, 0, 950 * dt);
    if (e.vx && !canStep(Math.sign(e.vx))) e.vx = 0;
    const k = Math.min(1, e.stateT / (e.bashT || K.bashDur));
    if (!e.impact && k >= 0.25) {
      e.impact = true;
      sparks(world, c.x + e.dir * 20, c.y - 2, 12, [MILK, GOLD, FIRE, BRONZE], 130);
    }
    if (!e.hitDone && k >= 0.15 && k <= 0.78) {
      const x0 = Math.min(c.x, c.x + e.dir * K.bashReach);
      const x1 = Math.max(c.x, c.x + e.dir * K.bashReach);
      if (p.x < x1 && p.x + p.w > x0 && p.y < e.y + e.h + 2 && p.y + p.h > e.y - 4) {
        e.hitDone = true;
        if (world.damagePlayer) world.damagePlayer(1, c.x + e.dir * 20, c.y, 'wk_crucible');
        p.vx = e.dir * K.bashKnockX;
        p.vy = Math.min(p.vy || 0, K.bashKnockY);
        sparks(world, pc.x, pc.y, 12, [MILK, GOLD, BRONZE], 140);
        if (world.effects && world.effects.addShake) world.effects.addShake(2.5);
      }
    }
    if (e.stateT >= (e.bashT || K.bashDur)) {
      releaseAttackToken(world, e);
      to(e, 'patrol');
      e.cool = hot(e, K.cool, K.hotCool);
    }

  // 3. CLEAVE WINDUP
  } else if (e.state === 'cleaveWind') {
    e.vx = approach(e.vx, 0, 1000 * dt);
    if (e.stateT < (e.windT || K.cleaveWind) * 0.5 && adx > 6) e.dir = Math.sign(dx);
    if (e.stateT >= (e.windT || K.cleaveWind)) {
      e.cleaveT = K.cleaveDur;
      to(e, 'cleave');
      e.vx = canStep(e.dir) ? e.dir * K.cleaveLunge : 0;
      play('slash', { e });
    }

  // 4. LUNGING CLEAVE (2-Hit normal, 3-Hit when Overclocked)
  } else if (e.state === 'cleave') {
    e.vx = approach(e.vx, 0, 950 * dt);
    if (e.vx && !canStep(Math.sign(e.vx))) e.vx = 0;
    const k = Math.min(1, e.stateT / (e.cleaveT || K.cleaveDur));
    if (!e.hitDone && k >= 0.14 && k <= 0.74) {
      const x0 = Math.min(c.x, c.x + e.dir * K.cleaveReach);
      const x1 = Math.max(c.x, c.x + e.dir * K.cleaveReach);
      if (p.x < x1 && p.x + p.w > x0 && p.y < e.y + e.h + 4 && p.y + p.h > e.y - K.cleaveHigh) {
        e.hitDone = true;
        if (world.damagePlayer) world.damagePlayer(1, c.x + e.dir * 28, c.y, 'wk_crucible');
      }
    }
    if (!e.impact && k >= 0.5) {
      e.impact = true;
      sparks(world, c.x + e.dir * (K.cleaveReach - 6), c.y + 4, 7, [MILK, GOLD, FIRE], 95);
    }
    if (e.stateT >= (e.cleaveT || K.cleaveDur)) {
      e.combo = (e.combo || 0) + 1;
      const maxHits = e.hot ? 3 : 2;
      if (e.combo < maxHits && adx < K.comboRange && Math.abs(dy) < 42) {
        e.dir = Math.sign(dx) || e.dir;
        e.windT = hot(e, K.comboWind, K.hotComboWind);
        to(e, 'cleaveWind');
        e.vx = 0;
        play('enemyCharge', { e, dur: e.windT });
      } else if (e.combo >= maxHits) {
        e.combo = 0;
        to(e, 'recover');
      } else {
        releaseAttackToken(world, e);
        to(e, 'patrol');
        e.cool = hot(e, K.cool, K.hotCool);
        e.combo = 0;
      }
    }

  // 5. ANTI-AIR RISING UPPERCUT WINDUP
  } else if (e.state === 'upperWind') {
    e.vx = approach(e.vx, 0, 1100 * dt);
    if (adx > 6) e.dir = Math.sign(dx);
    if (e.stateT >= (e.windT || K.upperWind)) {
      e.upperT = K.upperDur;
      to(e, 'upper');
      e.vy = -135;
      e.vx = canStep(e.dir) ? e.dir * 90 : 0;
      sparks(world, c.x + e.dir * 10, e.y + 4, 10, [MILK, GOLD, FIRE], 130);
      play('slash', { e });
    }

  // 6. ANTI-AIR RISING UPPERCUT (reaches 54 px overhead)
  } else if (e.state === 'upper') {
    e.vx = approach(e.vx, 0, 750 * dt);
    const k = Math.min(1, e.stateT / (e.upperT || K.upperDur));
    if (!e.impact && k >= 0.35) {
      e.impact = true;
      sparks(world, c.x + e.dir * 8, e.y - 34, 10, [MILK, GOLD, FIRE], 125);
    }
    if (!e.hitDone && k >= 0.12 && k <= 0.78) {
      const cx = c.x + e.dir * 10;
      if (Math.abs(pc.x - cx) < K.upperReachX + p.w / 2 && p.y + p.h > e.y - K.upperReachUp && p.y < e.y + e.h) {
        e.hitDone = true;
        if (world.damagePlayer) world.damagePlayer(1, cx, e.y - 24, 'wk_crucible');
        p.vy = Math.min(p.vy || 0, -210);
        p.vx = e.dir * 140;
      }
    }
    if (e.stateT >= (e.upperT || K.upperDur)) {
      releaseAttackToken(world, e);
      to(e, 'patrol');
      e.cool = hot(e, K.cool, K.hotCool);
    }

  // 7. LEAPING PLUNGE DIVE — WINDUP
  } else if (e.state === 'leapWind') {
    e.vx = approach(e.vx, 0, 1100 * dt);
    if (adx > 6) e.dir = Math.sign(dx);
    e.leapTargetX = pc.x;
    if (e.stateT >= (e.windT || K.leapWind)) {
      to(e, 'leap');
      e.vy = K.leapVy;
      e.vx = clamp((e.leapTargetX - c.x) * 2.1, -K.leapMaxVx, K.leapMaxVx);
      e.grounded = false;
      e.plungeFloorY = floorBelow(world.level, c.x, e.y + e.h);
      sparks(world, c.x, e.y + e.h - 2, 10, [MILK, GOLD, FIRE], 120);
      play('enemyCharge', { e, dur: 0.16 });
    }

  // 8. LEAPING PLUNGE DIVE — AIRBORNE SOAR
  } else if (e.state === 'leap') {
    // Gentle air tracking toward player before apex
    const wantVx = clamp((pc.x - c.x) * 2.0, -K.leapMaxVx, K.leapMaxVx);
    e.vx = approach(e.vx, wantVx, 380 * dt);
    if (adx > 6) e.dir = Math.sign(dx);
    e.plungeFloorY = floorBelow(world.level, c.x, e.y + e.h);
    // Snap into vertical plunge at apex or directly over player
    if (e.vy >= 10 || (adx < 16 && e.stateT >= 0.14) || e.stateT >= 0.45) {
      to(e, 'plunge');
      e.vx = 0;
      e.vy = K.plungeVy;
      e.plungeLandT = 0;
      play('slash', { e });
    }

  // 9. LEAPING PLUNGE DIVE — VERTICAL SPEAR-DIVE & CRATER IMPACT
  } else if (e.state === 'plunge') {
    e.vx = 0;
    if (!e.impact) {
      e.vy = K.plungeVy;
      e.plungeFloorY = floorBelow(world.level, c.x, e.y + e.h);
      if (e.grounded || e.stateT >= 0.9) {
        e.impact = true;
        e.plungeLandT = 0;
        const fx0 = c.x, fy0 = e.y + e.h;
        sparks(world, fx0, fy0 - 2, 18, [MILK, GOLD, FIRE, BRONZE], 155);
        if (world.effects && world.effects.addShake) world.effects.addShake(3);
        play('turretFire', { x: fx0, y: fy0 });
        // Molten impact crater damage within 42 px
        if (!e.hitDone && Math.abs(pc.x - fx0) <= K.plungeRadius + p.w / 2 && p.y + p.h > fy0 - 34 && p.y < fy0 + 6) {
          e.hitDone = true;
          if (world.damagePlayer) world.damagePlayer(1, fx0, fy0 - 12, 'wk_crucible');
        }
        // Launch dual floor shockwaves in BOTH directions
        spawnWave(e, fx0 + 12, fy0, 1);
        spawnWave(e, fx0 - 12, fy0, -1);
      }
    } else {
      e.plungeLandT = (e.plungeLandT || 0) + dt;
      if (e.plungeLandT >= K.plungeLandDur) {
        to(e, 'recover');
      }
    }

  // 10. MOLTEN BLADE-WAVE SLASH — WINDUP
  } else if (e.state === 'waveSlashWind') {
    e.vx = approach(e.vx, 0, 1000 * dt);
    if (e.stateT < (e.windT || K.waveSlashWind) * 0.55 && adx > 6) e.dir = Math.sign(dx);
    if (e.stateT >= (e.windT || K.waveSlashWind)) {
      e.waveT = hot(e, K.waveSlashDur, K.hotWaveSlashDur);
      e.waveShots = 0;
      to(e, 'waveSlash');
      e.vx = canStep(e.dir) ? e.dir * 95 : 0;
    }

  // 11. MOLTEN BLADE-WAVE SLASH — PROJECTILE RELEASE (2 staggered when Overclocked)
  } else if (e.state === 'waveSlash') {
    e.vx = approach(e.vx, 0, 850 * dt);
    if (e.vx && !canStep(Math.sign(e.vx))) e.vx = 0;
    const k = Math.min(1, e.stateT / (e.waveT || K.waveSlashDur));
    if (e.waveShots === 0 && k >= 0.20) {
      e.waveShots = 1;
      fireCrescent(world, e, pc);
    } else if (e.hot && e.waveShots === 1 && k >= 0.58) {
      e.waveShots = 2;
      if (adx > 6) e.dir = Math.sign(dx);
      if (canStep(e.dir)) e.vx = e.dir * 80;
      fireCrescent(world, e, pc);
    }
    if (e.stateT >= (e.waveT || K.waveSlashDur)) {
      releaseAttackToken(world, e);
      to(e, 'patrol');
      e.cool = hot(e, K.cool, K.hotCool);
    }

  // 12. FURNACE GROUND-SLAM WINDUP
  } else if (e.state === 'slamWind') {
    e.vx = approach(e.vx, 0, 1000 * dt);
    if (e.stateT >= (e.windT || K.slamWind)) {
      e.slamT = K.slamDur;
      to(e, 'slam');
      play('slash', { e });
    }

  // 13. FURNACE GROUND-SLAM IMPACT + SHOCKWAVE SPAWN (dual when Overclocked)
  } else if (e.state === 'slam') {
    e.vx = approach(e.vx, 0, 1200 * dt);
    const k = Math.min(1, e.stateT / (e.slamT || K.slamDur));
    if (!e.impact && k >= 0.22) {
      e.impact = true;
      const fx0 = c.x + e.dir * 22, fy0 = e.y + e.h;
      sparks(world, fx0, fy0 - 2, 16, [MILK, GOLD, FIRE, BRONZE], 135);
      if (world.effects && world.effects.addShake) world.effects.addShake(2.5);
      play('turretFire', { x: fx0, y: fy0 });
      spawnWave(e, fx0, fy0, e.dir);
      if (e.hot) spawnWave(e, c.x - e.dir * 16, fy0, -e.dir);
    }
    if (!e.hitDone && k >= 0.22 && k <= 0.65) {
      const x0 = Math.min(c.x, c.x + e.dir * K.slamReach);
      const x1 = Math.max(c.x, c.x + e.dir * K.slamReach);
      if (p.x < x1 && p.x + p.w > x0 && p.y < e.y + e.h + 4 && p.y + p.h > e.y - 6) {
        e.hitDone = true;
        if (world.damagePlayer) world.damagePlayer(1, c.x + e.dir * 22, c.y + 6, 'wk_crucible');
      }
    }
    if (e.stateT >= (e.slamT || K.slamDur)) {
      to(e, 'recover');
    }

  } else if (e.state === 'crownWind') {
    if (e.stateT >= e.windT) {
      to(e, 'crown');
      sparks(world, e.crownX, e.crownY, 24, [GOLD, FIRE, MILK], 145);
      play('turretFire', { x: e.crownX, y: e.crownY });
    }
  } else if (e.state === 'crown') {
    for (let i = 0; i < crownHeights.length && !e.hitDone; i++) {
      const x = e.crownX + (i - 2) * 8;
      const h = crownHeight(i, e.stateT);
      if (h && p.x < x + 4 && p.x + p.w > x - 4 && p.y < e.crownY && p.y + p.h > e.crownY - h) {
        e.hitDone = true;
        world.damagePlayer?.(1, x, e.crownY - h, 'wk_crucible');
      }
    }
    if (e.stateT >= 0.36) to(e, 'recover');

  // 14. SNAPPY OVERHEAT RECOVER (brief steam vent, zero guard)
  } else if (e.state === 'recover') {
    e.vx = approach(e.vx, 0, 800 * dt);
    if (Math.floor(e.stateT * 16) % 2 === 0 && world.effects && typeof world.effects.particle === 'function') {
      world.effects.particle(c.x + e.dir * 5, e.y + 4, e.dir * 8, -32, 0.28, ICE, 0);
    }
    if (e.stateT >= hot(e, K.recover, K.hotRecover)) {
      releaseAttackToken(world, e);
      to(e, 'patrol');
      e.cool = hot(e, K.cool, K.hotCool);
    }
  }

  gravity();
  moveBody(world.level, e, dt);
}

// Frontal Aegis Shield block: deflects frontal bullets, rockets & sword swings during `guard`,
// and immediately chains into a Shield-Bash Riposte! Attacks from behind or pogoing bypass it.
function block(world, e) {
  if (e.state !== 'guard') return false;
  const p = world.player;
  const c = center(e);
  if (p && p.y + p.h <= e.y + 8) return false;
  const push = e.pushDir;
  let frontal = false;
  if (push && (push.x !== 0 || push.y !== 0)) {
    const pogoPush = push.y > Math.abs(push.x) * 1.1;
    frontal = !pogoPush && Math.sign(push.x) === -e.dir;
  } else if (p) {
    frontal = Math.sign(center(p).x - c.x) === e.dir;
  }
  if (!frontal) return false;
  sparks(world, c.x + e.dir * 12, c.y - 2, 12, [MILK, GOLD, BRONZE], 125);
  play('deflect', { e });
  // Immediate Shield-Bash Riposte!
  startBash(world, e, null);
  return true;
}

// --- World-space telegraphs & molten shockwave VFX (never touches simulation) --------------------
function fx(g, e) {
  if (e.dead) return;
  const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const c = center(e);

  // B3 corner brackets helper
  const drawBrackets = (x, y, hw, hh, col) => {
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      box(INK, x + hw * u - 1, y + hh * v - 1, -7 * u, 3);
      box(INK, x + hw * u - 1, y + hh * v - 1, 3, -7 * v);
      box(col, x + hw * u, y + hh * v, -6 * u, 2);
      box(col, x + hw * u, y + hh * v, 2, -6 * v);
    }
  };

  if (e.state === 'crownWind') {
    const x = e.crownX, y = e.crownY, k = e.stateT / e.windT;
    box(INK, x - 21, y - 4, 42, 5);
    box(FIRE, x - 20, y - 3, 40, 3);
    box(MILK, x - 20 * k, y - 2, 40 * k, 1);
    for (let i = -2; i <= 2; i++) {
      const tip = y - 6 - (3 - Math.abs(i)) * k * 4;
      box(GOLD, x + i * 8 - 1, tip, 3, 3);
      box(MILK, x + i * 8, tip - 2, 1, 6);
    }
  }

  if (e.state === 'crown') {
    const t = e.stateT / 0.36;
    for (let i = 0; i < 22; i++) {
      const x = e.crownX + (i % 2 ? 1 : -1) * (6 + (i * 13 % 34) * t);
      const y = e.crownY - (40 + i * 17 % 52) * t * (2 - t) + 34 * t * t;
      box(i % 3 ? FIRE : GOLD, x, y, 1, 1 + Math.round(4 * (1 - t)));
    }
    for (let i = 0; i < crownHeights.length; i++) {
      const h = crownHeight(i, e.stateT);
      for (let j = 0; j < h; j++) {
        const x = e.crownX + (i - 2) * 8, y = e.crownY - j - 1;
        const r = Math.min(4, Math.ceil((h - j) / 3));
        box(INK, x - r - 1, y, 2 * r + 2, 1);
        box(FIRE, x - r, y, 2 * r, 1);
        box(GOLD, x - r + 1, y, r, 1);
        if (r > 2) box(MILK, x - 1, y, 2, 1);
      }
    }
  }

  if (e.state === 'cleave' || e.state === 'upper') {
    const rising = e.state === 'upper';
    const k = e.stateT / (rising ? e.upperT : K.cleaveDur);
    for (let i = 0; i < 48; i++) {
      const a = (rising ? -1 : 1) * (k * 2.7 - 1.35 - i * 0.025);
      const x = c.x + e.dir * Math.cos(a) * (rising ? 26 : 46);
      const y = c.y + Math.sin(a) * (rising ? 48 : 23);
      const r = 3 - Math.floor(i / 16);
      box(FIRE, x - r, y - r, r * 2, r * 2);
      box(i < 14 ? MILK : GOLD, x, y, r, r);
    }
  }

  // Cleave windup: B3 fire brackets + floor reach marks
  if (e.state === 'cleaveWind') {
    const blink = Math.floor(e.stateT * 24) % 2 === 0;
    drawBrackets(c.x, c.y - 2, 15, 20, blink ? MILK : FIRE);
    const fy = e.y + e.h - 1;
    for (let i = 10; i <= K.cleaveReach; i += 6) {
      box(INK, c.x + e.dir * i - 2, fy - 1, 5, 3);
      box(blink ? MILK : FIRE, c.x + e.dir * i - 1, fy, 3, 1);
    }
  }

  // Uppercut windup: B3 fire brackets + overhead rising arc preview
  if (e.state === 'upperWind') {
    const blink = Math.floor(e.stateT * 26) % 2 === 0;
    drawBrackets(c.x, c.y - 2, 15, 20, blink ? MILK : FIRE);
    const cx = c.x + e.dir * 8, cy = e.y + 4;
    for (let s = 0; s <= 10; s++) {
      const a = 0.25 - (s / 10) * 1.9;
      const ax = cx + Math.cos(a) * 26 * e.dir;
      const ay = cy + Math.sin(a) * 52;
      box(INK, ax - 2, ay - 2, 4, 4);
      box(blink && s % 2 === 0 ? MILK : s > 6 ? GOLD : FIRE, ax - 1, ay - 1, 2, 2);
    }
  }

  // Leap windup: floor ignition brackets + upward launch chevrons
  if (e.state === 'leapWind') {
    const blink = Math.floor(e.stateT * 24) % 2 === 0;
    drawBrackets(c.x, c.y, 16, 18, blink ? GOLD : FIRE);
    const fy = e.y + e.h - 2;
    for (let s = -1; s <= 1; s += 2) {
      box(INK, c.x + s * 10 - 2, fy - 2, 5, 4);
      box(blink ? MILK : GOLD, c.x + s * 10 - 1, fy - 1, 3, 2);
    }
  }

  // Leap & airborne plunge: pulsing plunge target reticle on the floor below
  if (e.state === 'leap' || (e.state === 'plunge' && !e.impact)) {
    const fy = (e.plungeFloorY !== undefined ? e.plungeFloorY : e.y + e.h + 48) - 1;
    const blink = Math.floor(e.stateT * 26) % 2 === 0;
    const col = blink ? MILK : FIRE;
    // Vertical drop guide dashes
    for (let y = e.y + e.h + 4; y < fy - 4; y += 10) {
      box(INK, c.x - 1, y - 1, 3, 6);
      box(GOLD, c.x, y, 1, 4);
    }
    // Floor impact reticle & 42 px crater bounds
    box(INK, c.x - 10, fy - 2, 20, 4);
    box(col, c.x - 9, fy - 1, 18, 2);
    for (const s of [-1, 1]) {
      const ex = c.x + s * K.plungeRadius;
      box(INK, ex - 2, fy - 4, 4, 6);
      box(blink ? GOLD : FIRE, ex - 1, fy - 3, 2, 4);
    }
  }

  // Wave-slash windup: B3 brackets + blade gleam star + forward trajectory dashes
  if (e.state === 'waveSlashWind') {
    const blink = Math.floor(e.stateT * 24) % 2 === 0;
    drawBrackets(c.x, c.y - 3, 16, 22, blink ? GOLD : FIRE);
    const gx = c.x - e.dir * 8, gy = e.y - 12;
    box(INK, gx - 6, gy - 2, 12, 4);
    box(INK, gx - 2, gy - 6, 4, 12);
    box(blink ? MILK : GOLD, gx - 5, gy - 1, 10, 2);
    box(blink ? MILK : FIRE, gx - 1, gy - 5, 2, 10);
    for (let d = 22; d <= 78; d += 14) {
      const px = c.x + e.dir * d;
      box(INK, px - 3, c.y - 3, 6, 4);
      box(blink ? MILK : FIRE, px - 2, c.y - 2, 4, 2);
    }
  }

  // Shield-bash world-space gold shock flash
  if (e.state === 'bash' && e.stateT < 0.18) {
    const rx = c.x + e.dir * 22, ry = c.y - 2;
    box(GOLD, rx - 2, ry - 12, 4, 24);
    box(MILK, rx - 1, ry - 8, 2, 16);
  }

  // Slam windup: overhead furnace flare + B3 brackets + locked floor warning line(s)
  if (e.state === 'slamWind') {
    const blink = Math.floor(e.stateT * 22) % 2 === 0;
    drawBrackets(c.x, c.y - 4, 16, 22, blink ? GOLD : FIRE);
    const fx0 = c.x, fy0 = e.y - 16;
    box(INK, fx0 - 4, fy0 - 4, 9, 9);
    box(FIRE, fx0 - 3, fy0 - 3, 7, 7);
    box(blink ? MILK : GOLD, fx0 - 2, fy0 - 2, 5, 5);
    if (Array.isArray(e.slamWarns)) {
      const fy = e.y + e.h - 1;
      for (const warn of e.slamWarns) {
        const dist = Math.abs(warn.x1 - warn.x0);
        for (let d = 0; d < dist; d += 8) {
          const px = warn.x0 + warn.dir * d;
          box(INK, px - 2, fy - 1, 5, 3);
          box(blink ? MILK : FIRE, px - 1, fy, 3, 1);
        }
      }
    }
  }

  // All active racing ground-hugging molten shockwave pillars
  if (Array.isArray(e.waves)) {
    for (const w of e.waves) {
      const wx = Math.round(w.x), wy = Math.round(w.y);
      const pulse = Math.floor(w.life * 28) % 2;
      const hMain = K.waveH + (pulse ? 3 : 0);
      for (let t = 1; t <= 3; t++) {
        const tx = wx - w.dir * (t * 8);
        const th = Math.max(4, hMain - t * 6);
        box(INK, tx - 4, wy - th - 1, 8, th + 1);
        box(FIRE, tx - 3, wy - th, 6, th);
        box(GOLD, tx - 1, wy - Math.max(2, th - 4), 2, Math.max(2, th - 4));
      }
      box(INK, wx - 8, wy - hMain - 2, 16, hMain + 2);
      box(FIRE, wx - 7, wy - hMain - 1, 14, hMain + 1);
      box(GOLD, wx - 4, wy - hMain + 2, 8, hMain - 2);
      box(MILK, wx - 2, wy - hMain + 4, 4, Math.max(4, hMain - 8));
      box(MILK, wx + w.dir * 5, wy - hMain + 1, 3, 3);
    }
  }
}

function fallback(g, e) {
  g.fillStyle = INK; g.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, e.w + 2, e.h + 2);
  g.fillStyle = '#47415a'; g.fillRect(Math.round(e.x), Math.round(e.y), e.w, e.h);
  g.fillStyle = e.state === 'recover' ? ICE : FIRE;
  g.fillRect(Math.round(e.x + e.w / 2 + e.dir * 4) - 2, Math.round(e.y) + 6, 4, 3);
}

registerEnemyKind('wk_crucible', {
  w: K.w, h: K.h, hp: K.hp, anchored: false,
  init(e) {
    e.vx = 0; e.vy = 0; e.dir = -1; e.maxHp = e.hp; e.hot = false;
    e.state = 'patrol'; e.stateT = 0; e.cool = K.firstCool; e.guardCool = 0;
    e.combo = 0; e.waves = []; e.lastMoves = []; e.rotIdx = 0;
    e.waveShots = 0; e.plungeLandT = 0; e.contact = false;
  },
  update,
  block,
  render(g, e, world) {
    if (!drawLookFoe(g, e, world, 'wk_crucible')) fallback(g, e);
    fx(g, e);
  },
  renderDead(g, e, world) { drawLookFoeDead(g, e, world, 'wk_crucible'); },
  onDeath(world, e) {
    const c = center(e);
    e.waves = [];
    sparks(world, c.x, c.y, 20, [MILK, GOLD, FIRE, BRONZE], 150);
    if (world.effects && world.effects.addShake) world.effects.addShake(3);
    play('hurt', { e, ev: 'death' });
  },
});
