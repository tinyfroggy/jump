// THE ASTROLABE OCULIST (wk_oculist; 28x28 aerial construct, 6 HP). A dev-preview foe: it lives
// in the Foe Lab (?foelab) and the Bestiary (?bestiary) under a glyph no real map uses until
// placed in real rooms. Art: js/works/art/actors/oculist.js.
//
// A fast, smart bronze-and-obsidian astrolabe sentinel that kites at mid-range above the player,
// evasive-dashes incoming fire or aggressive leaps with ember afterimages, and alternates three
// crisp telegraphed abilities:
//   1. Predictive Slag Lance (warn -> attack -> recover): leads movement, locks sightline + B3
//      brackets, fires a blazing beam with recoil, then splays into Overheat Recovery (#88fffa).
//   2. Astrolabe Volley (volleyWind -> volley): snaps wings wide and fires a 3-orb (4 when hot)
//      sword-deflectable fan. Reflecting an orb back forces an instant Overheat punish window!
//   3. Close-Range Solar Pulse (pulseWind -> pulse): anti-pogo radial burst within 52 px that
//      detonates at 58 px while recoil-dashing upward/away to reset space.
// Below 50% HP, it Overclocks (e.hot = true) with faster hover/dash/halo, tighter windows, and
// a 4-orb volley.
import { center, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { claimAttackToken, releaseAttackToken } from '../../entities/ai.js';
import { fireHostile } from '../../entities/hostile.js';
import { drawLookFoe, drawLookFoeDead } from '../view/look.js';

export const OCULIST_GLYPH = '\u2609';

const INK = '#171931';
const FIRE = '#ff4c26';
const GOLD = '#ffca42';
const MILK = '#fffbd5';
const BRONZE = '#ebac52';
const ICE = '#88fffa';

export const OCULIST = {
  w: 28, h: 28, hp: 6,
  sight: 260,
  speed: 125,
  speedHot: 160,
  accel: 480,
  prefMin: 95,
  prefMax: 145,
  prefAltMin: 45,
  prefAltMax: 80,
  firstCool: 0.65,
  cool: 0.55,
  coolHot: 0.36,
  dashDur: 0.22,
  dashSpeed: 240,
  dashSpeedHot: 275,
  dashCool: 1.3,
  dashCoolHot: 0.85,
  // Ability 1 — Predictive Slag Lance
  track: 0.38,
  trackHot: 0.30,
  lock: 0.26,
  lockHot: 0.20,
  warn: 0.64,
  lockAt: 0.38,
  turn: 8.5,
  turnHot: 11.0,
  attack: 0.34,
  beamRange: 300,
  beamHalf: 4,
  // Ability 2 — Astrolabe Volley
  volleyWind: 0.36,
  volleyWindHot: 0.28,
  volleyDur: 0.28,
  volleySpeed: 165,
  volleySpeedHot: 185,
  // Ability 3 — Close-Range Solar Pulse
  pulseTrigger: 52,
  pulseWind: 0.32,
  pulseWindHot: 0.26,
  pulseDur: 0.26,
  pulseRadius: 58,
  pulseCool: 1.4,
  pulseCoolHot: 1.0,
  // Recovery (Overheat)
  recover: 1.15,
  recoverHot: 0.9,
};

const K = OCULIST;

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function to(e, state) {
  e.state = state;
  e.stateT = 0;
  e.hitDone = false;
}

function solidAt(level, x, y) {
  return typeof level.isSolidAt === 'function' ? level.isSolidAt(x, y) : false;
}

function lens(e) {
  return {
    x: e.x + e.w / 2 + (e.bank || 0) * 3.6,
    y: e.y + e.h / 2 - 2,
  };
}

function beamEnd(level, o, a) {
  const ux = Math.cos(a), uy = Math.sin(a);
  let d = 0;
  for (; d < K.beamRange; d += 3) {
    if (solidAt(level, o.x + ux * d, o.y + uy * d)) break;
  }
  return { x: o.x + ux * d, y: o.y + uy * d };
}

function segDist(px, py, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y;
  const l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / l2));
  return Math.hypot(px - (a.x + vx * t), py - (a.y + vy * t));
}

function sees(world, a, b) {
  const lv = world.level;
  if (typeof lv.raycast === 'function') return !lv.raycast(a.x, a.y, b.x, b.y);
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
  for (let i = 1; i < n; i++) {
    if (solidAt(lv, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  }
  return true;
}

function sparks(world, x, y, n, cols, spread = 95) {
  if (!world.effects || typeof world.effects.particle !== 'function') return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.35;
    world.effects.particle(
      x, y,
      Math.cos(a) * spread * (0.5 + (i % 3) / 3),
      Math.sin(a) * spread * (0.5 + (i % 2) / 2) - 28,
      0.34,
      cols[i % cols.length],
      240
    );
  }
}

function shake(world, amt) {
  if (world.effects && typeof world.effects.addShake === 'function') world.effects.addShake(amt);
}

function warnTimings(e) {
  const lockAt = e.hot ? K.trackHot : K.track;
  const lockDur = e.hot ? K.lockHot : K.lock;
  return { lockAt, dur: lockAt + lockDur };
}

function recordAbility(e, name) {
  if (e.lastAbility === name) e.abilityStreak = (e.abilityStreak || 0) + 1;
  else { e.lastAbility = name; e.abilityStreak = 1; }
}

function chooseRangedAbility(e, dist) {
  // Never repeat the same ability 3 times in a row.
  if (e.lastAbility === 'lance' && (e.abilityStreak || 0) >= 2) return 'volley';
  if (e.lastAbility === 'volley' && (e.abilityStreak || 0) >= 2) return 'lance';
  if (e.lastAbility === 'lance') return dist > 195 ? 'lance' : 'volley';
  if (e.lastAbility === 'volley') return dist < 88 ? 'volley' : 'lance';
  return dist < 135 ? 'volley' : 'lance';
}

function clearScore(level, cx, cy, dx, dy) {
  let ok = 0;
  for (const d of [18, 34, 50]) {
    if (!solidAt(level, cx + dx * d, cy + dy * d)) ok += 1;
  }
  return ok;
}

function detectThreat(world, e, c, pc, dist) {
  const lv = world.level;
  const states = world.arsenal && world.arsenal.states;
  if (states) {
    for (const key in states) {
      const st = states[key];
      if (!st) continue;
      const list = st.bullets || st.rockets;
      if (!list || !list.length) continue;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (!b || b.dead) continue;
        const sp = Math.hypot(b.vx || 0, b.vy || 0);
        if (sp < 20) continue;
        const rx = c.x - b.x, ry = c.y - b.y;
        const d = Math.hypot(rx, ry);
        if (d > 118) continue;
        const ux = b.vx / sp, uy = b.vy / sp;
        const proj = rx * ux + ry * uy;
        if (proj < -8 || proj > 118) continue;
        const perp = rx * uy - ry * ux;
        if (Math.abs(perp) < 28) {
          // Two perpendicular escape directions; prefer clearer and slightly upward.
          const a = { x: -uy, y: ux };
          const bb = { x: uy, y: -ux };
          const sA = clearScore(lv, c.x, c.y, a.x, a.y) - a.y * 0.4;
          const sB = clearScore(lv, c.x, c.y, bb.x, bb.y) - bb.y * 0.4;
          const pick = sA >= sB ? a : bb;
          const len = Math.hypot(pick.x, pick.y) || 1;
          return { dx: pick.x / len, dy: pick.y / len };
        }
      }
    }
  }

  // Aggressive player leap toward the Oculist (outside close-range pulse trigger).
  const p = world.player;
  const pvx = p.vx || 0, pvy = p.vy || 0;
  if (dist > K.pulseTrigger && dist < 104 && (!p.grounded || pvy < -60)) {
    const closing = ((c.x - pc.x) * pvx + (c.y - pc.y) * pvy) / Math.max(1, dist);
    if (closing > 95) {
      let awayX = c.x >= pc.x ? 1 : -1;
      if (clearScore(lv, c.x, c.y, awayX, -0.55) < 2) awayX = -awayX;
      const len = Math.hypot(awayX, -0.55);
      return { dx: awayX / len, dy: -0.55 / len };
    }
  }
  return null;
}

function forceOverheat(world, e, c) {
  e.reflectedHit = false;
  e.beamEnd = null;
  releaseAttackToken(world, e);
  to(e, 'recover');
  e.vx *= 0.35;
  e.vy = Math.min(e.vy * 0.35, 20);
  sparks(world, c.x, c.y, 16, [ICE, GOLD, MILK], 130);
  shake(world, 2.5);
  play('deflect', { e });
}

function update(world, e, dt) {
  const p = world.player, c = center(e), pc = center(p);
  e.stateT += dt;
  e.cool = Math.max(0, e.cool - dt);
  e.dashCool = Math.max(0, (e.dashCool || 0) - dt);
  e.pulseCool = Math.max(0, (e.pulseCool || 0) - dt);

  // Decay dash afterimage trail
  if (e.trails && e.trails.length) {
    for (let i = e.trails.length - 1; i >= 0; i--) {
      e.trails[i].t -= dt;
      if (e.trails[i].t <= 0) e.trails.splice(i, 1);
    }
  }

  // Overclock trigger once at <= 50% HP
  if (!e.hot && e.hp > 0 && e.hp <= e.maxHp * 0.5) {
    e.hot = true;
    sparks(world, c.x, c.y, 18, [MILK, FIRE, GOLD], 145);
    shake(world, 3.2);
    play('enemyCharge', { e, dur: 0.3 });
  }

  // Deflected orb hit: burst sparks + knockback, then immediately keep fighting (no resting!).
  if (!e.dead && (e.reflectedHit || e.hitBy === 'reflect')) {
    e.reflectedHit = false;
    sparks(world, c.x, c.y, 12, [ICE, GOLD, MILK], 130);
    shake(world, 2.2);
    play('deflect', { e });
  }
  e.prevHp = e.hp;

  const cancel = () => {
    if (e.state !== 'hover') releaseAttackToken(world, e);
    to(e, 'hover');
    e.beamEnd = null;
    e.cool = Math.max(e.cool, 0.5);
  };

  if (e.grabbed) {
    cancel();
    e.bank = approach(e.bank || 0, 0, 5 * dt);
    moveBody(world.level, e, dt);
    return;
  }
  if (e.stunT > 0) {
    if (e.state !== 'hover' && e.state !== 'recover') cancel();
    e.vx = approach(e.vx, 0, 320 * dt);
    e.vy = approach(e.vy, 0, 320 * dt);
    e.bank = approach(e.bank || 0, 0, 5 * dt);
    moveBody(world.level, e, dt);
    return;
  }

  const dx = pc.x - c.x, dy = pc.y - c.y;
  const dist = Math.hypot(dx, dy);
  const o = lens(e);
  const los = dist < K.sight && sees(world, o, pc);
  const lv = world.level;
  const maxSpd = e.hot ? K.speedHot : K.speed;

  let tx = 0, ty = 0, rate = K.accel;
  let targetBank = clamp(e.vx / 95, -1, 1);
  let bankRate = 7.5;

  if (e.state === 'hover') {
    const t = e.animT || 0;
    if (los) {
      // Snappy aerial kiting: hold 95..145 px horizontally and 45..80 px above player's feet.
      let side = dx === 0 ? -(e.dir || 1) : -Math.sign(dx);
      if (solidAt(lv, c.x + side * 28, c.y) && !solidAt(lv, c.x - side * 28, c.y)) {
        side = -side;
      }
      const prefDist = (K.prefMin + K.prefMax) * 0.5 + Math.sin(t * 2.1) * 16;
      const pFeet = p.y + p.h;
      const prefAlt = (K.prefAltMin + K.prefAltMax) * 0.5 + Math.cos(t * 2.8) * 10;
      const gx = pc.x + side * prefDist;
      const gy = pFeet - clamp(prefAlt, K.prefAltMin, K.prefAltMax);
      const ex = gx - c.x, ey = gy - c.y;
      const ed = Math.hypot(ex, ey) || 1;
      const spd = Math.min(maxSpd, ed * 3.8);
      tx = (ex / ed) * spd;
      ty = (ey / ed) * spd;

      // Stay clear of walls, ceilings, and floors via 8-way solidAt probes
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const ux = Math.cos(ang), uy = Math.sin(ang);
        if (solidAt(lv, c.x + ux * 22, c.y + uy * 22)) {
          tx -= ux * maxSpd * 0.65;
          ty -= uy * maxSpd * 0.65;
        }
      }
      const mag = Math.hypot(tx, ty);
      if (mag > maxSpd) { tx *= maxSpd / mag; ty *= maxSpd / mag; }

      if (Math.abs(dx) > 6) e.dir = Math.sign(dx);
    } else {
      const gx = e.homeX + Math.sin(t * 1.15) * 34;
      const gy = e.homeY + Math.sin(t * 2.3) * 12;
      const ex = gx - c.x, ey = gy - c.y;
      const ed = Math.hypot(ex, ey) || 1;
      const spd = Math.min(maxSpd * 0.75, ed * 2.6);
      tx = (ex / ed) * spd;
      ty = (ey / ed) * spd;
    }

    // Priority 1: Close-range Solar Pulse (anti-pogo) when player is within 52 px
    const canPulse = dist <= K.pulseTrigger && e.pulseCool <= 0
      && !(e.lastAbility === 'pulse' && (e.abilityStreak || 0) >= 2);
    if (canPulse && claimAttackToken(world, e, 'ranged', K.pulseWind + K.pulseDur + 0.3)) {
      recordAbility(e, 'pulse');
      to(e, 'pulseWind');
      e.beamEnd = null;
      play('enemyCharge', { e, dur: e.hot ? K.pulseWindHot : K.pulseWind });
    } else if (e.dashCool <= 0) {
      // Priority 2: Evasive Dash against incoming bullets/rockets or rapid player leaps
      const threat = detectThreat(world, e, c, pc, dist);
      if (threat) {
        to(e, 'dash');
        e.dashDx = threat.dx;
        e.dashDy = threat.dy;
        const ds = e.hot ? K.dashSpeedHot : K.dashSpeed;
        e.vx = e.dashDx * ds;
        e.vy = e.dashDy * ds;
        e.bank = (e.dashDx >= 0 ? 1 : -1) * 1.0;
        e.trails = [{ x: c.x, y: c.y, bank: e.bank, t: 0.24 }];
        sparks(world, c.x, c.y, 7, [FIRE, GOLD, MILK], 85);
        play('rocketFire', { e });
      }
    }

    // Priority 3: Ranged ability (alternating Predictive Slag Lance & Astrolabe Volley)
    if (e.state === 'hover' && los && e.cool <= 0) {
      const pick = chooseRangedAbility(e, dist);
      if (pick === 'lance') {
        const wt = warnTimings(e);
        if (claimAttackToken(world, e, 'ranged', wt.dur + K.attack + (e.hot ? K.recoverHot : K.recover))) {
          recordAbility(e, 'lance');
          to(e, 'warn');
          const leadX = pc.x + clamp((p.vx || 0) * 0.28, -48, 48);
          e.aimA = Math.atan2(pc.y - o.y, leadX - o.x);
          e.beamEnd = beamEnd(lv, o, e.aimA);
          play('enemyCharge', { e, dur: wt.dur });
        }
      } else {
        const vw = e.hot ? K.volleyWindHot : K.volleyWind;
        if (claimAttackToken(world, e, 'ranged', vw + K.volleyDur + 0.3)) {
          recordAbility(e, 'volley');
          to(e, 'volleyWind');
          e.beamEnd = null;
          e.aimA = Math.atan2(pc.y - o.y, pc.x - o.x);
          play('enemyCharge', { e, dur: vw });
        }
      }
    }
  } else if (e.state === 'dash') {
    const ds = e.hot ? K.dashSpeedHot : K.dashSpeed;
    tx = (e.dashDx || e.dir) * ds;
    ty = (e.dashDy || -0.3) * ds;
    rate = 1100;
    targetBank = (e.dashDx >= 0 ? 1 : -1) * 1.0;
    bankRate = 18;

    // Record ember afterimage trail & particles
    if (!e.trails) e.trails = [];
    const last = e.trails[e.trails.length - 1];
    if (!last || Math.hypot(c.x - last.x, c.y - last.y) >= 10) {
      e.trails.push({ x: c.x, y: c.y, bank: e.bank, t: 0.22 });
      if (e.trails.length > 6) e.trails.shift();
    }
    if (world.effects && typeof world.effects.particle === 'function' && Math.floor(e.stateT * 50) % 2 === 0) {
      world.effects.particle(
        c.x - (e.dashDx || 0) * 8, c.y - (e.dashDy || 0) * 8,
        -(e.dashDx || 0) * 45, -(e.dashDy || 0) * 45 - 12,
        0.22, Math.floor(e.stateT * 30) % 2 === 0 ? FIRE : GOLD, 40
      );
    }

    if (e.stateT >= K.dashDur) {
      to(e, 'hover');
      e.dashCool = e.hot ? K.dashCoolHot : K.dashCool;
      e.cool = Math.min(e.cool, 0.22);
    }
  } else if (e.state === 'warn') {
    const wt = warnTimings(e);
    const turnRate = e.hot ? K.turnHot : K.turn;
    rate = 380;
    ty = e.stateT < 0.24 ? -14 : 0;
    if (e.stateT < wt.lockAt) {
      const leadX = pc.x + clamp((p.vx || 0) * 0.28, -48, 48);
      const leadY = pc.y + clamp((p.vy || 0) * 0.12, -20, 20);
      let diff = Math.atan2(leadY - o.y, leadX - o.x) - e.aimA;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      e.aimA += clamp(diff, -turnRate * dt, turnRate * dt);
      e.dir = Math.cos(e.aimA) >= 0 ? 1 : -1;
    }
    e.beamEnd = beamEnd(lv, o, e.aimA);
    targetBank = Math.cos(e.aimA) * 0.6;

    if (e.stateT >= wt.dur) {
      to(e, 'attack');
      e.vx = -Math.cos(e.aimA) * 108;
      e.vy = -Math.sin(e.aimA) * 82;
      shake(world, 2.5);
      play('turretFire', { x: o.x, y: o.y });
    }
  } else if (e.state === 'attack') {
    rate = 280;
    const lo = lens(e);
    e.beamEnd = beamEnd(lv, lo, e.aimA);
    targetBank = -Math.cos(e.aimA) * 0.8;

    if (!e.hitDone && segDist(pc.x, pc.y, lo, e.beamEnd) < K.beamHalf + Math.min(p.w, p.h) / 2) {
      e.hitDone = true;
      if (world.damagePlayer) world.damagePlayer(1, e.beamEnd.x, e.beamEnd.y, 'wk_oculist');
    }
    if (world.effects && typeof world.effects.particle === 'function' && Math.floor(e.stateT * 42) % 2 === 0) {
      const ang = e.aimA + Math.PI + ((Math.floor(e.stateT * 30) % 5) - 2) * 0.32;
      world.effects.particle(
        e.beamEnd.x, e.beamEnd.y,
        Math.cos(ang) * 72, Math.sin(ang) * 72 - 36,
        0.26, Math.floor(e.stateT * 20) % 2 === 0 ? GOLD : FIRE, 220
      );
    }
    if (e.stateT >= K.attack) {
      releaseAttackToken(world, e);
      to(e, 'hover');
      e.beamEnd = null;
      e.cool = e.hot ? K.coolHot : K.cool;
    }
  } else if (e.state === 'volleyWind') {
    const vw = e.hot ? K.volleyWindHot : K.volleyWind;
    rate = 340;
    ty = -14;
    const leadX = pc.x + clamp((p.vx || 0) * 0.16, -28, 28);
    let diff = Math.atan2(pc.y - o.y, leadX - o.x) - e.aimA;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    e.aimA += clamp(diff, -7.5 * dt, 7.5 * dt);
    e.dir = Math.cos(e.aimA) >= 0 ? 1 : -1;
    targetBank = Math.cos(e.aimA) * 0.45;

    if (e.stateT >= vw) {
      to(e, 'volley');
      const count = e.hot ? 4 : 3;
      const spread = e.hot ? 0.24 : 0.26;
      const spd = e.hot ? K.volleySpeedHot : K.volleySpeed;
      const perpX = -Math.sin(e.aimA), perpY = Math.cos(e.aimA);
      for (let i = 0; i < count; i++) {
        const idx = i - (count - 1) / 2;
        const ang = e.aimA + idx * spread;
        const ox = o.x + perpX * idx * 7 + Math.cos(ang) * 8;
        const oy = o.y + perpY * idx * 7 + Math.sin(ang) * 8;
        fireHostile(world, e, ox, oy, Math.cos(ang) * spd, Math.sin(ang) * spd, 3.5, {
          r: 4,
          damage: 1,
          deflectable: true,
          trail: { core: FIRE, back: INK, len: 18 },
          burstColors: [FIRE, GOLD, MILK],
        });
      }
      e.vx = -Math.cos(e.aimA) * 58;
      e.vy = -Math.sin(e.aimA) * 42;
      sparks(world, o.x, o.y, 8, [FIRE, GOLD, MILK], 90);
      shake(world, 1.5);
    }
  } else if (e.state === 'volley') {
    rate = 260;
    targetBank = -Math.cos(e.aimA) * 0.55;
    if (e.stateT >= K.volleyDur) {
      releaseAttackToken(world, e);
      to(e, 'hover');
      e.cool = e.hot ? K.coolHot : K.cool;
    }
  } else if (e.state === 'pulseWind') {
    const pw = e.hot ? K.pulseWindHot : K.pulseWind;
    rate = 420;
    ty = -10;
    targetBank = Math.sin(e.stateT * 28) * 0.35;
    if (e.stateT >= pw) {
      to(e, 'pulse');
      // Detonate radial burst & recoil-dash upward/away to reset space
      let ax = c.x - pc.x, ay = (c.y - pc.y) - 36;
      const al = Math.hypot(ax, ay) || 1;
      ax /= al; ay /= al;
      if (solidAt(lv, c.x + ax * 24, c.y + ay * 24)) ay = -0.3;
      const ds = e.hot ? 225 : 195;
      e.vx = ax * ds;
      e.vy = ay * ds;
      e.pulseX = c.x;
      e.pulseY = c.y;
      sparks(world, c.x, c.y, 16, [FIRE, GOLD, MILK], 140);
      shake(world, 2.8);
      play('explosion', { x: c.x, y: c.y });
      if (dist <= K.pulseRadius + Math.min(p.w, p.h) / 2) {
        e.hitDone = true;
        if (world.damagePlayer) world.damagePlayer(1, c.x, c.y, 'wk_oculist');
      }
    }
  } else if (e.state === 'pulse') {
    rate = 320;
    targetBank = clamp(e.vx / 110, -1, 1);
    if (!e.hitDone && e.stateT < 0.09) {
      const pd = Math.hypot(pc.x - (e.pulseX ?? c.x), pc.y - (e.pulseY ?? c.y));
      if (pd <= K.pulseRadius + Math.min(p.w, p.h) / 2) {
        e.hitDone = true;
        if (world.damagePlayer) world.damagePlayer(1, e.pulseX ?? c.x, e.pulseY ?? c.y, 'wk_oculist');
      }
    }
    if (e.stateT >= K.pulseDur) {
      releaseAttackToken(world, e);
      to(e, 'hover');
      e.cool = e.hot ? K.coolHot : K.cool;
      e.pulseCool = e.hot ? K.pulseCoolHot : K.pulseCool;
    }
  } else if (e.state === 'recover') {
    const recDur = e.hot ? K.recoverHot : K.recover;
    rate = 170;
    tx = Math.sin(e.stateT * 2.6) * 14;
    ty = solidAt(lv, c.x, e.y + e.h + 10) ? 0 : 14;
    targetBank = Math.sin(e.stateT * 3.2) * 0.45;
    if (world.effects && typeof world.effects.particle === 'function' && Math.floor(e.stateT * 14) % 3 === 0) {
      world.effects.particle(
        c.x + Math.sin(e.stateT * 11) * 10, c.y - 6,
        Math.sin(e.stateT * 7) * 16, -34,
        0.35, ICE, -10
      );
    }
    if (e.stateT >= recDur) {
      releaseAttackToken(world, e);
      to(e, 'hover');
      e.cool = e.hot ? K.coolHot : K.cool;
    }
  }

  e.vx = approach(e.vx, tx, rate * dt);
  e.vy = approach(e.vy, ty, rate * dt);
  e.bank = approach(e.bank || 0, targetBank, bankRate * dt);
  moveBody(lv, e, dt);
}

// --- World-space B3 telegraphs, Slag Lance, Volley glints, Solar Pulse & Dash trails ---
function drawLine(g, x0, y0, x1, y1, w, col) {
  g.strokeStyle = col;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(Math.round(x0), Math.round(y0));
  g.lineTo(Math.round(x1), Math.round(y1));
  g.stroke();
}

function drawRing(g, cx, cy, r, w, col, dashed = false) {
  g.strokeStyle = col;
  g.lineWidth = w;
  g.beginPath();
  if (dashed) {
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2 / segs) * 0.62;
      g.moveTo(Math.round(cx + Math.cos(a0) * r), Math.round(cy + Math.sin(a0) * r));
      g.arc(Math.round(cx), Math.round(cy), Math.round(r), a0, a1);
    }
  } else {
    g.arc(Math.round(cx), Math.round(cy), Math.round(r), 0, Math.PI * 2);
  }
  g.stroke();
}

function fx(g, e) {
  if (e.dead) return;
  const o = lens(e);
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };

  // Dash ember afterimage streaks (also fade briefly after dash finishes)
  if (e.trails && e.trails.length >= 1) {
    g.save();
    g.lineCap = 'butt';
    for (let i = 0; i < e.trails.length; i++) {
      const a = e.trails[i];
      const b = i + 1 < e.trails.length ? e.trails[i + 1] : { x: cx, y: cy };
      const alpha = clamp(a.t / 0.22, 0, 1);
      g.globalAlpha = alpha * 0.85;
      drawLine(g, a.x, a.y, b.x, b.y, 6, INK);
      drawLine(g, a.x, a.y, b.x, b.y, 4, FIRE);
      drawLine(g, a.x, a.y, b.x, b.y, 2, e.hot ? MILK : GOLD);
      // Twin wingtip ember wisps
      drawLine(g, a.x, a.y - 10, b.x, b.y - 10, 2, FIRE);
      drawLine(g, a.x, a.y + 10, b.x, b.y + 10, 2, GOLD);
    }
    g.restore();
  }

  if (e.state === 'warn' && e.beamEnd) {
    const b = e.beamEnd;
    const wt = warnTimings(e);
    const fNorm = clamp(e.stateT / wt.dur, 0, 1);
    const locked = e.stateT >= wt.lockAt;
    const blink = locked && Math.floor(e.stateT * 20) % 2 === 0;

    g.save();
    g.lineCap = 'butt';
    drawLine(g, o.x, o.y, b.x, b.y, 4, INK);
    drawLine(g, o.x, o.y, b.x, b.y, 2, blink ? MILK : FIRE);
    g.restore();

    const segs = 10;
    for (let i = 0; i < segs; i++) {
      const u = ((i / segs) + fNorm * 1.5) % 1;
      const px = o.x + (b.x - o.x) * u;
      const py = o.y + (b.y - o.y) * u;
      box(locked ? MILK : GOLD, px - 1, py - 1, 2, 2);
    }

    const pad = Math.round(18 - fNorm * 7);
    const arm = 6;
    const bCol = blink ? MILK : (locked || Math.floor(fNorm * 10) % 2 === 0 ? FIRE : GOLD);
    const corners = [
      [b.x - pad, b.y - pad, 1, 1],
      [b.x + pad, b.y - pad, -1, 1],
      [b.x - pad, b.y + pad, 1, -1],
      [b.x + pad, b.y + pad, -1, -1],
    ];
    for (const [bx, by, sx, sy] of corners) {
      box(INK, bx - (sx < 0 ? arm + 1 : 1), by - 1, arm + 3, 4);
      box(INK, bx - 1, by - (sy < 0 ? arm + 1 : 1), 4, arm + 3);
      box(bCol, bx - (sx < 0 ? arm : 0), by, arm + 1, 2);
      box(bCol, bx, by - (sy < 0 ? arm : 0), 2, arm + 1);
      box(MILK, bx, by, 1, 1);
    }

    box(INK, b.x - 5, b.y - 2, 11, 4);
    box(bCol, b.x - 4, b.y - 1, 9, 2);
    box(MILK, b.x - 1, b.y - 1, 3, 2);
  } else if (e.state === 'attack' && e.beamEnd) {
    const b = e.beamEnd;
    const fNorm = clamp(e.stateT / K.attack, 0, 1);
    const strength = fNorm < 0.45 ? 1.0 : Math.max(0.2, 1.0 - (fNorm - 0.45) / 0.55);

    g.save();
    g.lineCap = 'butt';
    const boltT = Math.min(1, fNorm * 1.6);
    const px = -Math.sin(e.aimA), py = Math.cos(e.aimA);
    for (const side of [-1, 1]) {
      const wx = o.x + px * side * 22;
      const wy = o.y + py * side * 22;
      const tx = b.x + px * side * 10;
      const ty = b.y + py * side * 10;
      const u0 = Math.max(0, boltT - 0.35);
      const bx0 = wx + (tx - wx) * u0, by0 = wy + (ty - wy) * u0;
      const bx1 = wx + (tx - wx) * boltT, by1 = wy + (ty - wy) * boltT;
      drawLine(g, bx0, by0, bx1, by1, 5, INK);
      drawLine(g, bx0, by0, bx1, by1, 3, FIRE);
      drawLine(g, bx0, by0, bx1, by1, 1, GOLD);
      box(MILK, bx1 - 1, by1 - 1, 3, 3);
    }

    for (const [w, col] of [
      [Math.max(4, Math.round(13 * strength)), INK],
      [Math.max(3, Math.round(9 * strength)), FIRE],
      [Math.max(2, Math.round(5 * strength)), GOLD],
      [Math.max(1, Math.round(2 * strength)), MILK],
    ]) {
      drawLine(g, o.x, o.y, b.x, b.y, w, col);
    }
    g.restore();

    const mr = Math.round(6 * strength);
    box(INK, o.x - mr - 1, o.y - mr - 1, mr * 2 + 2, mr * 2 + 2);
    box(FIRE, o.x - mr, o.y - mr, mr * 2, mr * 2);
    box(MILK, o.x - 2, o.y - 2, 4, 4);

    const cr = Math.round(12 * strength + 3);
    box(INK, b.x - cr, b.y - 4, cr * 2, 8);
    box(FIRE, b.x - cr + 2, b.y - 3, (cr - 2) * 2, 6);
    box(GOLD, b.x - Math.round(cr * 0.6), b.y - 2, Math.round(cr * 1.2), 4);
    box(MILK, b.x - 3, b.y - 1, 6, 2);
  } else if (e.state === 'volleyWind') {
    const vw = e.hot ? K.volleyWindHot : K.volleyWind;
    const fNorm = clamp(e.stateT / vw, 0, 1);
    const glint = Math.round(4 + fNorm * 7);

    // Twin wing-tip fire glints
    for (const sx of [-1, 1]) {
      const wx = cx + sx * 27, wy = cy - 10;
      box(INK, wx - glint - 1, wy - 2, glint * 2 + 3, 5);
      box(INK, wx - 2, wy - glint - 1, 5, glint * 2 + 3);
      box(FIRE, wx - glint, wy - 1, glint * 2 + 1, 3);
      box(FIRE, wx - 1, wy - glint, 3, glint * 2 + 1);
      box(GOLD, wx - Math.round(glint * 0.6), wy, Math.round(glint * 1.2) + 1, 1);
      box(MILK, wx - 1, wy - 1, 3, 3);
    }

    // Crisp fan aim ticks (3 normal, 4 hot)
    const count = e.hot ? 4 : 3;
    const spread = e.hot ? 0.24 : 0.26;
    g.save();
    g.lineCap = 'butt';
    for (let i = 0; i < count; i++) {
      const idx = i - (count - 1) / 2;
      const ang = e.aimA + idx * spread;
      const r0 = 16, r1 = 24 + fNorm * 14;
      const x0 = o.x + Math.cos(ang) * r0, y0 = o.y + Math.sin(ang) * r0;
      const x1 = o.x + Math.cos(ang) * r1, y1 = o.y + Math.sin(ang) * r1;
      drawLine(g, x0, y0, x1, y1, 3, INK);
      drawLine(g, x0, y0, x1, y1, 1, fNorm > 0.7 ? MILK : GOLD);
      box(FIRE, x1 - 1, y1 - 1, 3, 3);
    }
    g.restore();
  } else if (e.state === 'pulseWind') {
    const pw = e.hot ? K.pulseWindHot : K.pulseWind;
    const fNorm = clamp(e.stateT / pw, 0, 1);
    const outerR = K.pulseRadius;
    const chargeR = Math.max(12, Math.round(14 + fNorm * (outerR - 14)));
    const blink = fNorm > 0.65 && Math.floor(e.stateT * 24) % 2 === 0;

    g.save();
    // Outer boundary dashed warning ring at exact 58 px detonation radius
    drawRing(g, cx, cy, outerR, 3, INK, true);
    drawRing(g, cx, cy, outerR, 1, blink ? MILK : FIRE, true);
    // Expanding inner charge ring racing toward the boundary
    drawRing(g, cx, cy, chargeR, 4, INK, false);
    drawRing(g, cx, cy, chargeR, 2, blink ? MILK : GOLD, false);
    g.restore();

    // 4 cardinal B3 warning ticks
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + fNorm * 0.6;
      const tx = cx + Math.cos(a) * outerR;
      const ty = cy + Math.sin(a) * outerR;
      box(INK, tx - 3, ty - 3, 7, 7);
      box(blink ? MILK : FIRE, tx - 2, ty - 2, 5, 5);
      box(MILK, tx - 1, ty - 1, 2, 2);
    }
  } else if (e.state === 'pulse') {
    const fNorm = clamp(e.stateT / K.pulseDur, 0, 1);
    const px = e.pulseX ?? cx, py = e.pulseY ?? cy;
    const r = Math.round(18 + Math.min(1, fNorm * 1.9) * (K.pulseRadius - 18));
    const fade = Math.max(0, 1 - fNorm);

    g.save();
    g.globalAlpha = fade;
    drawRing(g, px, py, r, Math.max(3, Math.round(10 * fade)), INK, false);
    drawRing(g, px, py, r, Math.max(2, Math.round(7 * fade)), FIRE, false);
    drawRing(g, px, py, r, Math.max(1, Math.round(4 * fade)), GOLD, false);
    if (fNorm < 0.45) drawRing(g, px, py, Math.max(8, r - 3), 2, MILK, false);
    g.restore();
  }
}

function fallback(g, e) {
  g.fillStyle = INK;
  g.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, e.w + 2, e.h + 2);
  g.fillStyle = '#47415a';
  g.fillRect(Math.round(e.x), Math.round(e.y), e.w, e.h);
  g.fillStyle = e.state === 'recover' ? ICE
    : e.state === 'warn' || e.state === 'attack' || e.state === 'pulseWind' || e.state === 'pulse' ? FIRE
    : e.state === 'volleyWind' || e.state === 'volley' || e.state === 'dash' ? GOLD
    : BRONZE;
  g.fillRect(Math.round(e.x + e.w / 2) - 3, Math.round(e.y + e.h / 2) - 3, 6, 6);
}

registerEnemyKind('wk_oculist', {
  w: K.w, h: K.h, hp: K.hp, anchored: false,
  init(e) {
    e.vx = 0; e.vy = 0; e.dir = -1; e.maxHp = e.hp; e.prevHp = e.hp;
    e.homeX = e.spawnX + e.w / 2;
    e.homeY = e.spawnY + e.h / 2;
    e.state = 'hover'; e.stateT = 0; e.cool = K.firstCool;
    e.dashCool = 0.4; e.pulseCool = 0;
    e.bank = 0; e.aimA = Math.PI / 2; e.beamEnd = null; e.hitDone = false;
    e.hot = false; e.reflectedHit = false;
    e.lastAbility = null; e.abilityStreak = 0;
    e.trails = [];
    e.contact = false;
  },
  block(world, e) {
    if (e.hitBy === 'reflect') e.reflectedHit = true;
    return false;
  },
  update,
  render(g, e, world) {
    if (!drawLookFoe(g, e, world, 'wk_oculist')) fallback(g, e);
    fx(g, e);
  },
  renderDead(g, e, world) {
    drawLookFoeDead(g, e, world, 'wk_oculist');
  },
  onDeath(world, e) {
    releaseAttackToken(world, e);
    const c = center(e);
    sparks(world, c.x, c.y, 20, [FIRE, GOLD, BRONZE, ICE, MILK], 135);
    shake(world, 3);
    play('hurt', { e, ev: 'death' });
  },
});
