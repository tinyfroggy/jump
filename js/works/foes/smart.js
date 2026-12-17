// The Unending Works: smarter small foes. The Salvager, the Tracker and the Hanged keep their own
// movement (roles.js / extra.js, every tested rule intact) and gain, on top of it, a real attack
// with its own effect and a little cunning. Every new attack is telegraphed and fair:
//   salvager  SLAG SPIT     a player out of lunge reach (on a ledge, across a gap, in the air) is
//                           marked with a dotted arc for 0.6 s, then the jaw lobs three molten
//                           globs (a lead shot and two that cover the dodge). Where a glob lands
//                           it leaves a burning puddle for 1.8 s. Its lunge now trails sparks and
//                           ends in a visible jaw snap. It hops back out of the path of your bullets.
//   tracker   ECHO SHRIEK   it no longer bumps into you: it hovers at a distance, listens (0.62 s,
//                           closing rings and an aim line), then shrieks three sound crescents at
//                           where you will be. Hug it and every other shriek is a ring of eight
//                           echoes instead. It jinks sideways out of the way of your bullets.
//   hanged    AMBUSH        it drops AHEAD of a runner (it reads your speed), marks the floor it
//                           will hit, sends two skimming shock waves along the floor when it lands
//                           and, if you are still under it, yanks up and slams again. From its
//                           perch it spits a bile glob at you when you stand beside it, not under.
// Sword deflection works on every new projectile except the puddles. Deterministic (no randomness).
import { ink as INK, gold as GOLD, milk as MILK, fire as FIRE, ice as ICE } from '../../core/palette.js';
import { blinkOn, flicker, flashesReduced } from '../../core/flash.js';
import { ENV_OPTS } from '../../env/env.js';
import { MOVE, TILE } from '../../config.js';
import { center, norm, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind, enemyKindDef } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { steerAerial, claimAttackToken, releaseAttackToken, leadTarget } from '../../entities/ai.js';
import { EXTRA } from './extra.js';

export const SMART = {
  salvager: {
    spitRange: 250, spitMin: 40, lungeReach: 98, band: 26, // it spits only at a player its lunge cannot reach
    windup: 0.6, lockAt: 0.38, cool: 2.6, firstCool: 1.8, // first shot >2 s after you arrive (entry fairness)
    grav: 520, spread: [1, 0.78, 1.22], puddle: 1.8,
    dodgeLook: 0.28, dodgeCool: 1.5, hopVy: 250, hopVx: 120,
  },
  tracker: {
    range: 200, keep: 80, listen: 0.62, aimFor: 0.4, spent: 0.55, cool: 2.3, firstCool: 1.8,
    boltSpeed: 150, spread: 0.2, close: 74, ringN: 8, ringSpeed: 85,
    jink: 0.18, jinkSpeed: 170, jinkCool: 1.1, dodgeLook: 0.3,
  },
  hanged: {
    lead: 0.42, runner: 40, // drops ahead of a player running faster than this (px/s)
    spitRange: 150, spitWind: 0.55, lockAt: 0.35, spitCool: 2.8, firstCool: 1.8, grav: 520,
    yank: 0.28, yankTo: 0.45, waveSpeed: 135, waveLife: 0.75,
  },
};

const EMBER = '#9c2640', BILE = '#c9d36a';

// --- shared parts -------------------------------------------------------------------------------
const sees = (world, a, b) => !world.level.raycast(a.x, a.y, b.x, b.y);

// The first of the player's flying shots that will pass within `pad` px of the foe's centre in
// the next `look` seconds, or null. Rockets count too.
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
        const rx = c.x - b.x, ry = c.y - b.y, t = (rx * b.vx + ry * b.vy) / v2;
        if (t < 0 || t > look) continue;
        if (Math.hypot(rx - b.vx * t, ry - b.vy * t) < e.h / 2 + pad) return b;
      }
    }
  }
  return null;
}

// A lobbed shot from `from` that comes down on `to` under gravity g: flight time grows with range.
export function lob(from, to, g) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const T = Math.max(0.45, Math.min(1.05, Math.hypot(dx, dy) / 190));
  return { vx: dx / T, vy: dy / T - 0.5 * g * T, T };
}

export function gravityStep(world, e, dt) {
  e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall);
  moveBody(world.level, e, dt);
  if (world.level.isBelowWorld && world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = Infinity; }
}

// A burning puddle where a glob lands on a floor: a still, ghost hostile (no sound, not deflectable).
function puddleAt(world, source, x, floorY, life) {
  world.hostiles.push({
    x, y: floorY - 3, vx: 0, vy: 0, life, owner: 'enemy', source, dead: false, ignoredPlayer: false,
    deflectedBy: null, animT: 0, ghost: true, r: 6, deflectable: false, draw: drawPuddle, max: life,
  });
  for (let i = 0; i < 6; i++) world.effects.particle(x + (i - 2.5) * 3, floorY - 2, (i - 2.5) * 14, -60 - (i % 3) * 20, 0.35, i % 2 ? FIRE : GOLD, 300);
}
function globLanded(world, o, hit) {
  if (o.owner !== 'enemy' || o.vy <= 0) return; // a returned glob, or one that hit a wall or ceiling
  const lv = world.level, top = Math.floor((hit.y + 0.5) / TILE) * TILE;
  if (!lv.isSolidAt(hit.x, top + 2) || lv.isSolidAt(hit.x, top - 4)) return;
  puddleAt(world, o.source, hit.x, top, o.puddle || SMART.salvager.puddle);
}

// Draw the lob preview: dots along the arc, until it meets rock, blinking faster near release.
function drawArc(g, x, y, vx, vy, grav, k, color) {
  const lv = drawArc.level;
  for (let i = 1; i <= 24; i++) {
    const t = i * 0.05, px = x + vx * t, py = y + vy * t + 0.5 * grav * t * t;
    if (lv && lv.isSolidAt(px, py)) {
      g.fillStyle = INK; g.fillRect(Math.round(px) - 4, Math.round(py) - 2, 9, 3);
      g.fillStyle = color; g.fillRect(Math.round(px) - 3, Math.round(py) - 1, 7, 1);
      break;
    }
    if (i % 2 || k > 0.7) { g.fillStyle = INK; g.fillRect(Math.round(px) - 2, Math.round(py) - 2, 4, 4); g.fillStyle = color; g.fillRect(Math.round(px) - 1, Math.round(py) - 1, 2, 2); }
  }
}

// --- projectile looks ---------------------------------------------------------------------------
function drawGlob(g, o) {
  const x = Math.round(o.x), y = Math.round(o.y), back = o.owner !== 'enemy';
  const s = o.small ? 1 : 0;
  g.fillStyle = INK; g.fillRect(x - 3 + s, y - 2, 6 - 2 * s, 5); g.fillRect(x - 2, y - 3 + s, 5, 7 - 2 * s);
  g.fillStyle = back ? ICE : o.bile ? BILE : FIRE; g.fillRect(x - 2 + s, y - 2 + s, 4 - 2 * s, 4 - 2 * s);
  g.fillStyle = back ? MILK : GOLD; g.fillRect(x - 1, y - 1, 2, 2);
  // a short smoking tail against its flight
  const sp = Math.hypot(o.vx, o.vy) || 1;
  g.fillStyle = back ? ICE : EMBER;
  g.fillRect(Math.round(x - o.vx / sp * 5), Math.round(y - o.vy / sp * 5), 1, 1);
}
function drawPuddle(g, o) {
  const x = Math.round(o.x), y = Math.round(o.y), f = Math.floor(o.animT * 12);
  g.globalAlpha = Math.min(1, o.life / 0.35);
  g.fillStyle = INK; g.fillRect(x - 8, y + 1, 16, 3);
  g.fillStyle = EMBER; g.fillRect(x - 7, y + 1, 14, 2);
  g.fillStyle = FIRE; g.fillRect(x - 6, y, 12, 2);
  for (let i = 0; i < 4; i++) {
    const h = 1 + ((f + i * 2) % 4);
    g.fillStyle = i % 2 ? GOLD : FIRE; g.fillRect(x - 5 + i * 3, y - h, 1, h);
  }
  g.fillStyle = MILK; g.fillRect(x - 3 + (f % 6), y, 1, 1);
  g.globalAlpha = 1;
}
function drawCrescent(g, o) {
  const back = o.owner !== 'enemy';
  g.save();
  g.translate(Math.round(o.x), Math.round(o.y));
  g.rotate(Math.atan2(o.vy, o.vx));
  for (let j = -4; j <= 4; j++) {
    const x = -Math.round(j * j / 5);
    g.fillStyle = INK; g.fillRect(x - 1, j - 1, 4, 3);
  }
  for (let j = -4; j <= 4; j++) {
    const x = -Math.round(j * j / 5);
    g.fillStyle = Math.abs(j) > 2 ? (back ? ICE : FIRE) : back ? MILK : GOLD;
    g.fillRect(x, j, 2, 1);
  }
  g.restore();
}
function drawEcho(g, o) {
  const x = Math.round(o.x), y = Math.round(o.y), back = o.owner !== 'enemy';
  g.fillStyle = INK; g.fillRect(x - 3, y - 2, 7, 5); g.fillRect(x - 2, y - 3, 5, 7);
  g.fillStyle = back ? ICE : FIRE; g.fillRect(x - 2, y - 1, 5, 3); g.fillRect(x - 1, y - 2, 3, 5);
  g.fillStyle = INK; g.fillRect(x, y, 1, 1);
}
export function drawWave(g, o) {
  const x = Math.round(o.x), y = Math.round(o.y), d = o.vx > 0 ? 1 : -1, back = o.owner !== 'enemy';
  const h = 3 + (Math.floor(o.animT * 20) % 3);
  g.fillStyle = INK; g.fillRect(x - 2 * d - (d < 0 ? 3 : 0), y - h - 1, 4, h + 5);
  g.fillStyle = back ? ICE : FIRE; g.fillRect(x - (d < 0 ? 2 : 0), y - h, 2, h + 3);
  g.fillStyle = back ? MILK : GOLD; g.fillRect(x - d - (d < 0 ? 1 : 0), y - h + 2, 1, h);
  g.fillStyle = EMBER; g.fillRect(x - 6 * d - (d < 0 ? 4 : 0), y + 1, 5, 2);
}

// --- the Salvager -------------------------------------------------------------------------------
// The jaw of its drawing (the body box is small; the skull sits up and ahead of it).
function salvagerMouth(e) { const c = center(e); return { x: c.x + e.dir * 17, y: e.y + e.h - 13 }; }
function salvagerAim(world, e) {
  const K = SMART.salvager, m = salvagerMouth(e);
  const to = leadTarget(m, world.player, 200, 0.55);
  e.aimV = lob(m, { x: to.x, y: to.y + 4 }, K.grav);
}
function salvagerSpit(world, e) {
  const K = SMART.salvager, m = salvagerMouth(e), v = e.aimV;
  K.spread.forEach((k, i) => {
    fireHostile(world, e, m.x, m.y, v.vx * k, v.vy, 2.6, {
      grav: K.grav, r: i ? 4 : 5, small: !!i, draw: drawGlob, onHit: globLanded, puddle: K.puddle,
      burstColors: [FIRE, GOLD, EMBER],
    });
  });
  play('rocketFire', { e });
  for (let i = 0; i < 6; i++) world.effects.particle(m.x, m.y, e.dir * (40 + i * 12), -30 - i * 8, 0.3, i % 2 ? GOLD : FIRE, 200);
}
function salvagerSmart(world, e, dt, base) {
  const K = SMART.salvager;
  e.spitCool = Math.max(0, (e.spitCool ?? K.firstCool) - dt);
  e.dodgeCool = Math.max(0, (e.dodgeCool || 0) - dt);
  if (!world.works || e.grabbed) { e.sm = null; base(world, e, dt); return; }
  if (e.sm && e.stunT > 0) { if (e.sm === 'spit') releaseAttackToken(world, e); e.sm = null; e.spitCool = 1; }
  if (e.sm === 'spit') {
    e.smT += dt;
    e.vx = approach(e.vx, 0, 900 * dt);
    if (e.smT < K.lockAt) salvagerAim(world, e);
    const m = salvagerMouth(e);
    // Sparks gather into the jaw: a closing ring.
    if (Math.floor(e.smT * 30) !== Math.floor((e.smT - dt) * 30)) {
      const a = e.smT * 9, r = 18 * (1 - e.smT / K.windup) + 4;
      world.effects.particle(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, -Math.cos(a) * 40, -Math.sin(a) * 40, 0.12, GOLD, 0);
    }
    if (e.smT >= K.windup) {
      salvagerSpit(world, e);
      e.sm = null; e.spitCool = K.cool; e.cool = Math.max(e.cool || 0, 0.4);
      releaseAttackToken(world, e);
    }
    gravityStep(world, e, dt);
    return;
  }
  if (e.sm === 'hop') {
    e.smT += dt;
    gravityStep(world, e, dt);
    if (e.smT > 0.08 && e.grounded) { e.sm = null; e.vx = 0; e.dodgeCool = K.dodgeCool; }
    return;
  }
  const busy = e._navLeap || !e.grounded || e.stunT > 0 || e.state === 'windup' || e.state === 'charge';
  // It learns: once a shot has hurt it, it watches for the next one and hops clear.
  if (e.hurtT > 0) e.wary = true;
  if (!busy && e.wary && e.dodgeCool <= 0 && e.state !== 'patrol') {
    const b = threat(world, e, K.dodgeLook);
    if (b) {
      // Hop back along the shot, away from the shooter, if there is floor to land on; else straight up.
      let side = Math.sign(b.vx) || -e.dir;
      const lx = e.x + e.w / 2 + side * 40, foot = e.y + e.h;
      let floor = false;
      for (let y = foot + 2; y <= foot + 40 && !floor; y += 4) floor = world.level.isSolidAt(lx, y);
      if (!floor || world.level.isSolidAt(lx, foot - 6)) side = 0;
      e.sm = 'hop'; e.smT = 0; e.vy = -K.hopVy; e.vx = side * K.hopVx;
      if (side) e.dir = -side;
      for (let i = 0; i < 5; i++) world.effects.particle(e.x + e.w / 2, foot - 1, (i - 2) * 30, -20, 0.3, '#d8c7a4', 200);
      return;
    }
  }
  if (!busy && e.state === 'chase' && e.spitCool <= 0) {
    const p = world.player, c = center(e), pc = center(p), adx = Math.abs(pc.x - c.x), ady = Math.abs(pc.y - c.y);
    const face = pc.x >= c.x ? 1 : -1;
    const outOfReach = adx > K.lungeReach || ady > K.band || !p.grounded;
    if (outOfReach && adx >= K.spitMin && Math.hypot(pc.x - c.x, pc.y - c.y) <= K.spitRange) {
      e.dir = face;
      const m = salvagerMouth(e);
      if (sees(world, m, pc) && claimAttackToken(world, e, 'ranged', K.windup + 0.5)) {
        e.sm = 'spit'; e.smT = 0; salvagerAim(world, e);
        play('enemyCharge', { e, dur: K.windup });
        gravityStep(world, e, dt);
        return;
      }
      e.spitCool = 0.25;
    }
  }
  const before = e.state;
  base(world, e, dt);
  const c = center(e), foot = e.y + e.h;
  if (e.state === 'charge') {
    // The lunge kicks up sparks behind it.
    world.effects.particle(c.x - e.dir * 8, foot - 2, -e.dir * 60, -40 - (Math.floor(e.stateT * 60) % 3) * 15, 0.25, flicker(e.stateT, 40) ? FIRE : GOLD, 400);
  }
  if (before === 'charge' && e.state === 'recover') {
    // The jaw snaps shut at the end of the lunge.
    const fx = c.x + e.dir * 14;
    world.effects.line(fx, c.y - 8, fx + e.dir * 9, c.y - 1, 0.16, MILK);
    world.effects.line(fx, c.y + 6, fx + e.dir * 9, c.y - 1, 0.16, MILK);
    for (let i = 0; i < 6; i++) world.effects.particle(fx + e.dir * 6, c.y - 1, e.dir * (30 + i * 15), (i - 2.5) * 25, 0.22, i % 2 ? MILK : FIRE, 0);
    world.effects.addShake(1);
  }
}
function salvagerFx(g, e, world) {
  if (e.dead) return;
  const K = SMART.salvager;
  if (e.sm === 'spit' && e.aimV) {
    const m = salvagerMouth(e), k = e.smT / K.windup;
    drawArc.level = world.level;
    drawArc(g, m.x, m.y, e.aimV.vx, e.aimV.vy, K.grav, k, k > 0.6 && flicker(e.smT, 20) ? MILK : FIRE); // flashes just before release
    // The jaw glows hotter and hotter.
    const r = 2 + Math.round(k * 2);
    g.fillStyle = INK; g.fillRect(Math.round(m.x) - r - 1, Math.round(m.y) - r - 1, 2 * r + 3, 2 * r + 3);
    g.fillStyle = k > 0.6 ? GOLD : FIRE; g.fillRect(Math.round(m.x) - r, Math.round(m.y) - r, 2 * r + 1, 2 * r + 1);
    g.fillStyle = MILK; g.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
  } else if (e.state === 'windup') {
    // The lunge's crouch: a red bite mark ahead of the jaw.
    const c = center(e), fx = Math.round(c.x + e.dir * 18), y = Math.round(c.y);
    if (blinkOn(e.stateT, 16)) {
      for (let j = -2; j <= 2; j++) { g.fillStyle = INK; g.fillRect(fx + e.dir * (2 - Math.abs(j)) * 2 - 1, y + j * 3 - 1, 4, 3); }
      for (let j = -2; j <= 2; j++) { g.fillStyle = FIRE; g.fillRect(fx + e.dir * (2 - Math.abs(j)) * 2, y + j * 3, 2, 1); }
    }
  }
}

// --- the Tracker --------------------------------------------------------------------------------
function trackerShriek(world, e) {
  const K = SMART.tracker, c = center(e);
  if (e.ringNext) {
    for (let i = 0; i < K.ringN; i++) {
      const a = (i / K.ringN) * Math.PI * 2 + 0.2;
      fireHostile(world, e, c.x + Math.cos(a) * 6, c.y + Math.sin(a) * 6, Math.cos(a) * K.ringSpeed, Math.sin(a) * K.ringSpeed, 1.4, { r: 4, draw: drawEcho, burstColors: [FIRE, MILK] });
    }
  } else {
    const to = e.aimAt || center(world.player), base = Math.atan2(to.y - c.y, to.x - c.x);
    for (const d of [-K.spread, 0, K.spread]) {
      const a = base + d;
      fireHostile(world, e, c.x + Math.cos(a) * 6, c.y + Math.sin(a) * 6, Math.cos(a) * K.boltSpeed, Math.sin(a) * K.boltSpeed, 2.2, { r: 4, draw: drawCrescent, burstColors: [FIRE, GOLD, MILK] });
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    world.effects.particle(c.x, c.y, Math.cos(a) * 90, Math.sin(a) * 90, 0.18, i % 2 ? MILK : FIRE, 0);
  }
  e.shrieks = (e.shrieks || 0) + 1;
}
function trackerSmart(world, e, dt, base) {
  const K = SMART.tracker;
  e.atkCool = Math.max(0, (e.atkCool ?? K.firstCool) - dt);
  e.jinkCool = Math.max(0, (e.jinkCool || 0) - dt);
  if (!world.works || e.grabbed || e.y > world.level.height) { e.sm = null; base(world, e, dt); return; }
  if (e.sm && e.stunT > 0) { releaseAttackToken(world, e); e.sm = null; e.atkCool = 1; }
  const p = world.player, c = center(e), pc = center(p), dist = Math.hypot(pc.x - c.x, pc.y - c.y);
  const fly = (tx, ty, rate) => {
    e.vx = approach(e.vx, tx, rate * dt); e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
  };
  if (e.sm === 'listen') {
    e.smT += dt;
    if (e.smT < K.aimFor) e.aimAt = leadTarget(e, p, K.boltSpeed, 0.6);
    const sv = steerAerial(world, e, e.holdX, e.holdY, { speed: 30 });
    fly(sv.vx, sv.vy, 300);
    e.dir = pc.x >= c.x ? 1 : -1;
    if (e.smT >= K.listen) { trackerShriek(world, e); e.sm = 'spent'; e.smT = 0; e.vx = -e.dir * 40; }
    return;
  }
  if (e.sm === 'spent') {
    e.smT += dt;
    const sv = steerAerial(world, e, c.x, c.y + 20, { speed: 14 }); // sags while the ear refolds (still apart from its kin)
    fly(sv.vx, sv.vy, 260);
    if (e.smT >= K.spent) { e.sm = null; e.atkCool = K.cool; releaseAttackToken(world, e); }
    return;
  }
  if (e.sm === 'jink') {
    e.smT += dt;
    e.vx = e.jvx; e.vy = e.jvy;
    moveBody(world.level, e, dt);
    if (e.smT >= K.jink) { e.sm = null; e.vx *= 0.4; e.vy *= 0.4; }
    return;
  }
  if (e.hurtT > 0) e.wary = true; // learns after the first hit, like the Salvager
  if (e.stunT <= 0 && e.wary && e.jinkCool <= 0) {
    const b = threat(world, e, K.dodgeLook);
    if (b) {
      const n = norm(-b.vy, b.vx);
      let side = Math.sign((c.x - b.x) * n.x + (c.y - b.y) * n.y) || 1;
      if (world.level.isSolidAt(c.x + n.x * side * 24, c.y + n.y * side * 24)) side = -side;
      e.jvx = n.x * side * K.jinkSpeed; e.jvy = n.y * side * K.jinkSpeed;
      e.sm = 'jink'; e.smT = 0; e.jinkCool = K.jinkCool;
      for (let i = 0; i < 4; i++) world.effects.particle(c.x, c.y, -e.jvx * 0.3 + (i - 1.5) * 10, -e.jvy * 0.3, 0.2, '#e7c9a0', 0);
      return;
    }
  }
  if (e.stunT <= 0 && e.atkCool <= 0 && dist <= K.range && sees(world, c, pc)) {
    if (claimAttackToken(world, e, 'ranged', K.listen + K.spent + 0.4)) {
      e.sm = 'listen'; e.smT = 0; e.holdX = c.x; e.holdY = c.y;
      e.ringNext = dist < K.close && (e.shrieks || 0) % 2 === 1;
      e.aimAt = leadTarget(e, p, K.boltSpeed, 0.6);
      play('enemyCharge', { e, dur: K.listen });
      fly(0, 0, 400);
      return;
    }
    e.atkCool = 0.3;
  }
  base(world, e, dt);
  // Stand-off: it keeps its distance instead of bumping into you (it shrieks from range now).
  if (dist < K.keep && e.stunT <= 0 && sees(world, c, pc)) {
    const away = norm(c.x - pc.x, c.y - pc.y - 24);
    const sv = steerAerial(world, e, c.x + away.x * 40, c.y + away.y * 40, { speed: 70 });
    e.vx = approach(e.vx, sv.vx, 500 * dt);
    e.vy = approach(e.vy, sv.vy, 500 * dt);
  }
}
function trackerFx(g, e) {
  if (e.dead || e.sm !== 'listen') return;
  const K = SMART.tracker, c = center(e), k = e.smT / K.listen, col = e.ringNext ? FIRE : GOLD;
  const cx = Math.round(c.x), cy = Math.round(c.y);
  // Rings close in on the ear.
  g.save();
  g.lineWidth = 1;
  for (const off of [0, 0.5]) {
    const kk = (k + off) % 1, r = Math.round(26 * (1 - kk) + 6);
    g.strokeStyle = INK; g.globalAlpha = 0.8; g.beginPath(); g.arc(cx + 0.5, cy + 0.5, r + 1, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = col; g.globalAlpha = 0.5 + 0.5 * kk; g.beginPath(); g.arc(cx + 0.5, cy + 0.5, r, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
  // The aim line toward where the crescents will fly (not shown for the ring).
  if (!e.ringNext && e.aimAt && k > 0.25) {
    const d = norm(e.aimAt.x - c.x, e.aimAt.y - c.y);
    const phase = flashesReduced() ? 0 : Math.floor(e.smT * 20);
    for (let i = 3; i < 13; i++) {
      if ((i + phase) % 3 === 0) continue;
      const x = Math.round(c.x + d.x * i * 6), y = Math.round(c.y + d.y * i * 6);
      g.fillStyle = INK; g.fillRect(x - 2, y - 2, 4, 4);
      g.fillStyle = k > 0.75 ? MILK : FIRE; g.fillRect(x - 1, y - 1, 2, 2);
    }
  }
}

// --- the Hanged ---------------------------------------------------------------------------------
const hangedCentre = e => ({ x: e.spawnX + e.w / 2, y: e.spawnY + e.h / 2 });
function hangedSpit(world, e) {
  const K = SMART.hanged, v = e.aimV, x = e.x + e.w / 2, y = e.y + e.h - 2;
  fireHostile(world, e, x, y, v.vx, v.vy, 2.6, {
    grav: K.grav, r: 5, bile: true, draw: drawGlob, onHit: globLanded, puddle: 1.5, burstColors: [BILE, FIRE, GOLD],
  });
  for (let i = 0; i < 6; i++) world.effects.particle(x, y, (i - 2.5) * 20, 30 + i * 8, 0.35, i % 2 ? BILE : FIRE, 300);
}
function hangedLanded(world, e) {
  const K = SMART.hanged, x = e.x + e.w / 2, foot = e.y + e.h;
  world.effects.addShake(2);
  if (world.level.isSolidAt(x, foot + 6)) { // the chain stops within 4 px of the rock it hangs over
    // On the floor: two shock waves skim away along it.
    for (const d of [-1, 1]) fireHostile(world, e, x + d * 9, foot - 4, d * K.waveSpeed, 0, K.waveLife, { r: 4, draw: drawWave, burstColors: [FIRE, GOLD] });
    for (let i = 0; i < 8; i++) world.effects.particle(x + (i - 3.5) * 3, foot - 1, (i - 3.5) * 30, -50 - (i % 3) * 25, 0.4, i % 2 ? '#d8c7a4' : FIRE, 400);
  } else {
    // At the end of its chain, mid-air: the sack bursts a fan of bile drops.
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i - 2) * 0.32;
      fireHostile(world, e, x, foot - 2, Math.cos(a) * 110, Math.sin(a) * 110, 2.2, {
        grav: 400, r: 4, small: true, bile: true, draw: drawGlob, onHit: globLanded, puddle: 1.2, burstColors: [BILE, FIRE],
      });
    }
  }
}
function hangedSmart(world, e, dt, base) {
  const K = SMART.hanged, H = EXTRA.hanged;
  e.spitCool = Math.max(0, (e.spitCool ?? K.firstCool) - dt);
  if (!world.works) { base(world, e, dt); return; }
  const p = world.player, pc = center(p), c = hangedCentre(e);
  // Reduce Motion holds the body still through the telegraph (R-ANIM-9).
  const shake = () => (ENV_OPTS.reduceMotion ? 0 : (Math.floor(e.t * 30) % 2 ? 1 : -1));
  if ((e.state === 'spit' || e.state === 'yank') && e.stunT > 0) { e.state = 'high'; e.t = 0; }
  if (e.state === 'spit') {
    e.t += dt;
    if (e.t < K.lockAt) e.aimV = lob({ x: e.x + e.w / 2, y: e.y + e.h - 2 }, leadTarget(c, p, 200, 0.5), K.grav);
    e.x = e.spawnX + shake(); e.y = e.spawnY + Math.round(e.drop); e.vx = 0; e.vy = 0; e.grabbed = false;
    if (e.t >= K.spitWind) { hangedSpit(world, e); e.state = 'high'; e.t = 0; e.spitCool = K.spitCool; }
    return;
  }
  if (e.state === 'yank') {
    e.t += dt;
    e.drop = approach(e.drop, e.room * K.yankTo, (e.room * (1 - K.yankTo) / K.yank) * dt);
    e.x = e.spawnX + shake(); e.y = e.spawnY + Math.round(e.drop); e.vx = 0; e.vy = 0; e.grabbed = false;
    if (e.t >= K.yank) { e.state = 'fall'; e.t = 0; e.fallV = 0; play('enemyCharge', { e }); }
    return;
  }
  if (e.state === 'high' && e.drop === 0 && e.room !== null && e.room > 8 && e.stunT <= 0) {
    const below = pc.y > c.y && pc.y - c.y < e.reach, adx = Math.abs(pc.x - c.x);
    const ahead = Math.abs(pc.x + (p.vx || 0) * K.lead - c.x);
    if (below && adx >= H.band && ahead < H.band && Math.abs(p.vx || 0) > K.runner) {
      // A runner heading under it: drop now, so the sack arrives where they will be.
      e.state = 'shiver'; e.t = H.shiver * 0.5; play('enemyCharge', { e });
    } else if (below && adx >= H.band && adx < K.spitRange && e.spitCool <= 0 && sees(world, { x: c.x, y: c.y + e.h / 2 + 2 }, pc)) {
      e.state = 'spit'; e.t = 0;
      e.aimV = lob({ x: e.x + e.w / 2, y: e.y + e.h - 2 }, leadTarget(c, p, 200, 0.5), K.grav);
      play('enemyCharge', { e, dur: K.spitWind });
      return;
    }
  }
  const before = e.state;
  base(world, e, dt);
  if (before === 'fall' && e.state === 'low') hangedLanded(world, e);
  if (before === 'low' && e.state === 'high' && e.stunT <= 0) {
    // Still under it: it does not winch all the way up, it yanks and slams again.
    if (Math.abs(pc.x - c.x) < H.band && pc.y > c.y && pc.y - c.y < e.reach) { e.state = 'yank'; e.t = 0; }
  }
}
function hangedFx(g, e, world) {
  if (e.dead) return;
  const K = SMART.hanged;
  if (e.state === 'spit' && e.aimV) {
    const k = e.t / K.spitWind;
    drawArc.level = world.level;
    drawArc(g, e.x + e.w / 2, e.y + e.h - 2, e.aimV.vx, e.aimV.vy, K.grav, k, k > 0.6 && flicker(e.t, 20) ? MILK : BILE);
    // The sack's mouth swells.
    const x = Math.round(e.x + e.w / 2), y = Math.round(e.y + e.h), r = 2 + Math.round(k * 3);
    g.fillStyle = INK; g.fillRect(x - r - 1, y - 1, 2 * r + 3, r + 4);
    g.fillStyle = BILE; g.fillRect(x - r, y, 2 * r + 1, r + 2);
    g.fillStyle = MILK; g.fillRect(x - 1, y + 1, 2, 1);
    // a drip that stretches as it swells (drawn only: render must never change the simulation)
    const d = Math.floor(e.t * 24) % 6;
    g.fillStyle = BILE; g.fillRect(x, y + r + 2, 1, 1 + d);
  } else if ((e.state === 'shiver' || e.state === 'yank') && e.room) {
    // The floor it will hit: a red bracket, so a sharp player can still step out.
    const x = Math.round(e.spawnX + e.w / 2), y = Math.round(e.spawnY + e.h + e.room);
    if (blinkOn(e.t || 0, 16)) {
      g.fillStyle = INK; g.fillRect(x - 10, y - 3, 21, 4);
      g.fillStyle = FIRE; g.fillRect(x - 9, y - 2, 19, 1);
      g.fillRect(x - 9, y - 5, 1, 3); g.fillRect(x + 9, y - 5, 1, 3);
    }
  }
}

// --- install --------------------------------------------------------------------------------------
let installed = false;
export function installSmartFoes() {
  if (installed) return;
  installed = true;
  const wrap = (kind, smart, fx) => {
    const def = enemyKindDef(kind);
    if (!def) return;
    registerEnemyKind(kind, {
      ...def,
      update(world, e, dt) { smart(world, e, dt, def.update); },
      render(g, e, world) { if (def.render) def.render(g, e, world); fx(g, e, world); },
    });
  };
  wrap('wk_salvager', salvagerSmart, salvagerFx);
  wrap('wk_tracker', trackerSmart, trackerFx);
  wrap('wk_hanged', hangedSmart, hangedFx);
}
