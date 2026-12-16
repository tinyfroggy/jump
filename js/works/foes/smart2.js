// The Unending Works: the second pass of smarter foes (after ./smart.js). Each keeps its tested
// movement and gains a real, telegraphed attack and a little cunning:
//   eye (Lookout)  PIERCING GAZE  it no longer just plinks orbs. Its sight line sweeps after you
//                                 (it aims where you will be, but turns at a limited speed, so a
//                                 fast change of direction shakes it), locks for 0.28 s (the line
//                                 goes white) and fires a fast lance. Every third gaze, or when you
//                                 are in the air, it fans five slow orbs instead to cover the dodge.
//                                 The lance can be sent back with the sword.
//   piston         STEAM PISTON   jump over it and it punches its piston rod straight up (0.42 s
//                                 warning: a fire column marks the reach). Jump over a charge and it
//                                 skids, turns and charges again at once. A charge that ends on the
//                                 floor slams and sends a steam wave each way.
//   flayer         FLAYING NEEDLES at range it spreads its ribs and throws four bone needles at where
//                                 you will be; its lunge now leads you, leaves claw marks, and if it
//                                 missed and you are still close it strikes a second time at once.
//   carrier        a clearer pop: it bursts in a gold ring with bone shards (still a harmless
//                                 launcher; it is the rooms' climbing tool).
// Deterministic (no Math.random in the logic); render-only effects never touch the simulation.
import { ink as INK, gold as GOLD, milk as MILK, fire as FIRE, ice as ICE } from '../../core/palette.js';
import { blinkOn, flicker, flashesReduced } from '../../core/flash.js';
import { center, norm, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind, enemyKindDef } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { claimAttackToken, releaseAttackToken, leadTarget } from '../../entities/ai.js';
import { FOES as RULES } from '../../chapter/enemies.js';
import { EXTRA } from './extra.js';
import { drawWave, gravityStep } from './smart.js';

export const SMART2 = {
  eye: { range: 230, gaze: 0.75, lock: 0.28, rest: 0.55, cool: 1.5, firstCool: 1.8, turn: 2.6, lance: 430, fanN: 5, fanSpeed: 120, fanSpread: 0.2 },
  piston: {
    upReach: 26, upMin: 14, upMax: 96, upWind: 0.42, upCool: 2.2, firstCool: 1.8, jetSpeed: 460, jetLife: 0.2, rec: 0.45,
    brakeAfter: 0.22, rewind: 0.3, waveSpeed: 125, waveLife: 0.45,
  },
  flayer: { near: 96, far: 200, wind: 0.55, n: 4, speed: 190, spread: 0.13, cool: 3.2, firstCool: 1.8, lead: 0.55, again: 72 },
};

const EMBER = '#9c2640', BONE = '#ffedc2';
const sees = (world, a, b) => !world.level.raycast(a.x, a.y, b.x, b.y);

// --- projectile looks ---------------------------------------------------------------------------
function drawLance(g, o) {
  const back = o.owner !== 'enemy';
  g.save();
  g.translate(Math.round(o.x), Math.round(o.y));
  g.rotate(Math.atan2(o.vy, o.vx));
  g.fillStyle = INK; g.fillRect(-18, -2, 22, 5);
  g.fillStyle = back ? ICE : EMBER; g.fillRect(-17, -1, 10, 3);
  g.fillStyle = back ? ICE : FIRE; g.fillRect(-8, -1, 10, 3);
  g.fillStyle = MILK; g.fillRect(-4, 0, 7, 1);
  g.restore();
}
function drawNeedle(g, o) {
  const back = o.owner !== 'enemy';
  g.save();
  g.translate(Math.round(o.x), Math.round(o.y));
  g.rotate(Math.atan2(o.vy, o.vx));
  g.fillStyle = INK; g.fillRect(-7, -1, 11, 3);
  g.fillStyle = back ? ICE : BONE; g.fillRect(-6, 0, 9, 1);
  g.fillStyle = back ? MILK : FIRE; g.fillRect(2, 0, 2, 1);
  g.fillStyle = back ? ICE : EMBER; g.fillRect(-6, -1, 2, 1); // the barb
  g.restore();
}
function drawJet(g, o) {
  const x = Math.round(o.x), y = Math.round(o.y), k = flicker(o.animT || 0, 30);
  g.fillStyle = INK; g.fillRect(x - 6, y - 5, 12, 11);
  g.fillStyle = MILK; g.fillRect(x - 5, y - 4, 10, 9);
  g.fillStyle = FIRE; g.fillRect(x - 3 + k, y - 2, 5, 5);
  g.fillStyle = GOLD; g.fillRect(x - 1, y - 1, 2, 2);
}

// --- the Lookout ---------------------------------------------------------------------------------
function eyeFire(world, e) {
  const K = SMART2.eye, c = center(e);
  if (e.fan) {
    for (let i = 0; i < K.fanN; i++) {
      const a = e.aimA + (i - (K.fanN - 1) / 2) * K.fanSpread;
      fireHostile(world, e, c.x + Math.cos(a) * 8, c.y + Math.sin(a) * 8, Math.cos(a) * K.fanSpeed, Math.sin(a) * K.fanSpeed, 4, { damage: e.damage || 1 });
    }
  } else {
    const ux = Math.cos(e.aimA), uy = Math.sin(e.aimA);
    fireHostile(world, e, c.x + ux * 9, c.y + uy * 9, ux * K.lance, uy * K.lance, 1.2, { r: 4, damage: e.damage || 1, draw: drawLance, burstColors: [FIRE, MILK, GOLD] });
    world.effects.addShake(1);
  }
  for (let i = 0; i < 8; i++) {
    const a = e.aimA + (i - 3.5) * 0.25;
    world.effects.particle(c.x, c.y, Math.cos(a) * 110, Math.sin(a) * 110, 0.16, i % 2 ? MILK : FIRE, 0);
  }
}
function eyeSmart(world, e, dt, base) {
  if (!world.works) { base(world, e, dt); return; }
  const K = SMART2.eye, p = world.player, c = center(e), pc = center(p);
  e.x = e.spawnX; e.y = e.spawnY; e.vx = 0; e.vy = 0; e.grabbed = false;
  if (e.recoilT > 0) e.recoilT = Math.max(0, e.recoilT - dt);
  e.gcool = Math.max(0, (e.gcool ?? K.firstCool) - dt);
  const range = e.range || K.range, dist = Math.hypot(pc.x - c.x, pc.y - c.y), los = sees(world, c, pc);
  const stop = cool => {
    if (e.sm === 'gaze' || e.sm === 'lock') releaseAttackToken(world, e);
    e.sm = 'watch'; e.smT = 0; e.gcool = Math.max(e.gcool, cool);
  };
  if (!e.sm) { e.sm = 'watch'; e.smT = 0; }
  e.smT += dt;
  if (e.stunT > 0) { if (e.sm !== 'watch') stop(0.6); e.fireT = 9; return; }
  if (e.sm === 'watch') {
    e.fireT = 9;
    if (dist <= range && los && e.gcool <= 0 && claimAttackToken(world, e, 'ranged', K.gaze + K.lock + 0.8)) {
      e.sm = 'gaze'; e.smT = 0; e.shots = (e.shots || 0) + 1;
      e.fan = e.shots % 3 === 0 || !p.grounded; // every third gaze, or a player in the air: the fan
      e.aimA = Math.atan2(pc.y - c.y, pc.x - c.x);
      play('enemyCharge', { e, dur: K.gaze + K.lock });
    }
  } else if (e.sm === 'gaze') {
    if (!los || dist > range + 40) { stop(0.4); return; }
    // It aims where you will be, but its gaze turns at a limited speed.
    const to = leadTarget(c, p, K.lance, 0.45);
    let d = Math.atan2(to.y - c.y, to.x - c.x) - e.aimA;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    e.aimA += Math.max(-K.turn * dt, Math.min(K.turn * dt, d));
    e.fireT = Math.max(0.02, RULES.sentry.telegraph * (1 - e.smT / K.gaze)); // the fingers open (eyePose)
    if (e.smT >= K.gaze) { e.sm = 'lock'; e.smT = 0; }
  } else if (e.sm === 'lock') {
    e.fireT = 0.01;
    if (e.smT >= K.lock) {
      eyeFire(world, e);
      releaseAttackToken(world, e);
      e.sm = 'rest'; e.smT = 0; e.recoilT = 0.18; e.fireT = 9; // the timer rests high at once
    }
  } else if (e.sm === 'rest') {
    e.fireT = 9;
    if (e.smT >= K.rest) { e.sm = 'watch'; e.smT = 0; e.gcool = K.cool; }
  }
}
function eyeFx(g, e, world) {
  if (e.dead || !(e.sm === 'gaze' || e.sm === 'lock') || e.aimA === undefined) return;
  const c = center(e), ux = Math.cos(e.aimA), uy = Math.sin(e.aimA), lock = e.sm === 'lock';
  if (e.fan) {
    // Five short ticks: where the fan will go.
    const K = SMART2.eye;
    for (let i = 0; i < K.fanN; i++) {
      const a = e.aimA + (i - (K.fanN - 1) / 2) * K.fanSpread;
      for (let r = 16; r <= 34; r += 6) {
        const x = Math.round(c.x + Math.cos(a) * r), y = Math.round(c.y + Math.sin(a) * r);
        g.fillStyle = INK; g.fillRect(x - 2, y - 2, 4, 4);
        g.fillStyle = lock && blinkOn(e.smT, 24) ? MILK : FIRE; g.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    return;
  }
  // The sight line, out to the first wall.
  const lv = world && world.level;
  let end = 14;
  for (; end < 260; end += 3) if (lv && lv.isSolidAt(c.x + ux * end, c.y + uy * end)) break;
  const phase = flashesReduced() ? 0 : Math.floor(e.smT * 16);
  for (let r = 12; r < end; r += lock ? 1 : 4) {
    if (!lock && ((r / 4 + phase) % 3) === 0) continue;
    const x = Math.round(c.x + ux * r), y = Math.round(c.y + uy * r);
    if (lock) {
      g.fillStyle = INK; g.fillRect(x - 1, y - 1, 3, 3);
    } else {
      g.fillStyle = INK; g.fillRect(x - 2, y - 2, 4, 4);
      g.fillStyle = FIRE; g.fillRect(x - 1, y - 1, 2, 2);
    }
  }
  if (lock) {
    g.fillStyle = blinkOn(e.smT, 24) ? MILK : FIRE;
    for (let r = 12; r < end; r++) g.fillRect(Math.round(c.x + ux * r), Math.round(c.y + uy * r), 1, 1);
  }
  // A mark where it hits.
  const hx = Math.round(c.x + ux * end), hy = Math.round(c.y + uy * end);
  g.fillStyle = INK; g.fillRect(hx - 4, hy - 1, 9, 3); g.fillRect(hx - 1, hy - 4, 3, 9);
  g.fillStyle = lock ? MILK : FIRE; g.fillRect(hx - 3, hy, 7, 1); g.fillRect(hx, hy - 3, 1, 7);
}

// --- the Piston ----------------------------------------------------------------------------------
// The rod rises from the boiler: in the drawing (art/actors/piston.js) that is 6 px behind the centre.
const rodX = e => e.x + e.w / 2 - e.dir * 6;
const rodBase = e => e.y + e.h - 31;
function pistonSmart(world, e, dt, base) {
  const K = SMART2.piston;
  e.upCool = Math.max(0, (e.upCool ?? K.firstCool) - dt);
  if (!world.works || e.grabbed) { if (e.sm) releaseAttackToken(world, e); e.sm = null; base(world, e, dt); return; }
  if (e.sm && e.stunT > 0) { releaseAttackToken(world, e); e.sm = null; e.upCool = 1; }
  const p = world.player, c = center(e), pc = center(p);
  if (e.sm === 'up') {
    e.smT += dt;
    e.vx = approach(e.vx, 0, 900 * dt);
    gravityStep(world, e, dt);
    if (e.smT >= K.upWind) {
      e.jet = fireHostile(world, e, rodX(e), rodBase(e) - 4, 0, -K.jetSpeed, K.jetLife, { r: 7, ghost: true, deflectable: false, draw: drawJet, burstColors: [MILK, FIRE, GOLD] });
      play('rocketFire', { e });
      world.effects.addShake(2);
      for (let i = 0; i < 8; i++) world.effects.particle(rodX(e), rodBase(e), (i - 3.5) * 24, -40 - (i % 3) * 30, 0.35, i % 2 ? MILK : '#b9c2c4', 120);
      e.sm = 'upRec'; e.smT = 0; e.rodLen = 0;
    }
    return;
  }
  if (e.sm === 'upRec') {
    e.smT += dt;
    if (e.jet && !e.jet.dead) e.rodLen = Math.max(e.rodLen, rodBase(e) - e.jet.y);
    gravityStep(world, e, dt);
    if (e.smT >= K.rec) { e.sm = null; e.jet = null; releaseAttackToken(world, e); e.upCool = K.upCool; }
    return;
  }
  // Jumped over: punch straight up.
  if (e.state === 'patrol' && e.grounded && e.stunT <= 0 && e.upCool <= 0) {
    const dx = pc.x - c.x, above = c.y - pc.y;
    if (Math.abs(dx) < K.upReach && above > K.upMin && above < K.upMax && sees(world, { x: c.x, y: e.y - 2 }, pc)
      && claimAttackToken(world, e, 'melee', K.upWind + K.rec + 0.4)) {
      e.sm = 'up'; e.smT = 0; e.vx = 0;
      play('enemyCharge', { e, dur: K.upWind });
      return;
    }
  }
  // Jumped over during a charge: skid, turn and go again.
  if (e.state === 'charge' && !e.braked && e.stateT < RULES.charger.maxCharge - K.brakeAfter
    && (pc.x - c.x) * e.dir < -16 && Math.abs(pc.y - c.y) < 60 && e.stunT <= 0) {
    e.braked = true;
    e.state = 'windup'; e.stateT = K.rewind; e.dir = -e.dir; e.vx *= 0.2;
    for (let i = 0; i < 6; i++) world.effects.particle(c.x, e.y + e.h - 1, e.dir * (20 + i * 15), -20 - i * 6, 0.3, '#c8bca8', 200);
  }
  const prev = e.state;
  base(world, e, dt);
  if (prev === 'charge' && (e.state === 'patrol' || e.state === 'stunned') && e.grounded) {
    // The charge ends (ran out, or rammed a wall): it slams, a steam wave each way.
    for (const d of [-1, 1]) fireHostile(world, e, c.x + d * 10, e.y + e.h - 4, d * K.waveSpeed, 0, K.waveLife, { r: 4, draw: drawWave, burstColors: [MILK, FIRE] });
    world.effects.addShake(2);
  }
  if (e.state === 'patrol' || e.state === 'stunned') e.braked = false;
}
function pistonFx(g, e) {
  if (e.dead) return;
  const K = SMART2.piston, x = Math.round(rodX(e)), y0 = Math.round(rodBase(e));
  if (e.sm === 'up') {
    // The reach of the punch: a fire column, brighter as it comes.
    const k = e.smT / K.upWind, h = Math.round(K.jetSpeed * K.jetLife + 10);
    const phase = flashesReduced() ? 0 : Math.floor(e.smT * 18);
    for (let y = y0 - 6; y > y0 - h; y -= 5) {
      if (((y0 - y) / 5 + phase) % 2 === 0) continue;
      g.fillStyle = INK; g.fillRect(x - 4, y - 1, 9, 3);
      g.fillStyle = k > 0.65 && blinkOn(e.smT, 20) ? MILK : FIRE; g.fillRect(x - 3, y, 7, 1);
    }
    // Steam leaking round the rod.
    g.fillStyle = MILK;
    const steamT = flashesReduced() ? 0 : Math.floor(e.smT * 20);
    for (let j = 0; j < 3; j++) g.fillRect(x - 6 + j * 5, y0 - 2 - ((steamT + j * 2) % 6), 2, 2);
  } else if (e.sm === 'upRec') {
    const len = Math.round(e.jet && !e.jet.dead ? e.rodLen : e.rodLen * Math.max(0, 1 - (e.smT - K.jetLife) / 0.2));
    if (len > 2) {
      g.fillStyle = INK; g.fillRect(x - 2, y0 - len, 5, len);
      g.fillStyle = '#b9c2c4'; g.fillRect(x - 1, y0 - len, 3, len);
      g.fillStyle = MILK; g.fillRect(x - 1, y0 - len, 1, len);
      g.fillStyle = INK; g.fillRect(x - 6, y0 - len - 5, 13, 6);
      g.fillStyle = '#8492a1'; g.fillRect(x - 5, y0 - len - 4, 11, 4);
      g.fillStyle = '#b9c2c4'; g.fillRect(x - 5, y0 - len - 4, 11, 1);
    }
  } else if (e.state === 'windup') {
    // Chevrons on the floor: the line of the charge.
    const fy = Math.round(e.y + e.h - 3), fx = Math.round(e.x + e.w / 2 + e.dir * 22);
    const phase = flashesReduced() ? 0 : Math.floor(e.animT * 12);
    for (let j = 0; j < 3; j++) {
      if (((j + phase) % 3) === 0) continue;
      const cx = fx + e.dir * j * 9;
      for (let k = -2; k <= 2; k++) {
        g.fillStyle = INK; g.fillRect(cx - e.dir * Math.abs(k) - 1, fy + k - 1, 3, 3);
      }
      g.fillStyle = FIRE;
      for (let k = -2; k <= 2; k++) g.fillRect(cx - e.dir * Math.abs(k), fy + k, 1, 1);
    }
  } else if (e.state === 'stunned') {
    g.fillStyle = MILK;
    const t = Math.floor(e.animT * 10);
    for (let j = 0; j < 3; j++) g.fillRect(Math.round(e.x + e.w / 2 + e.dir * 12) + j * 2, Math.round(e.y - 6 - ((t + j * 3) % 8)), 2, 2);
  }
}

// --- the Flayer ----------------------------------------------------------------------------------
function flayerNeedles(world, e) {
  const K = SMART2.flayer, c = center(e), to = leadTarget(c, world.player, K.speed, 0.5);
  const a0 = Math.atan2(to.y - c.y, to.x - c.x);
  for (let i = 0; i < K.n; i++) {
    const a = a0 + (i - (K.n - 1) / 2) * K.spread;
    fireHostile(world, e, c.x + Math.cos(a) * 7, c.y + Math.sin(a) * 7, Math.cos(a) * K.speed, Math.sin(a) * K.speed, 2.4, { r: 3, draw: drawNeedle, burstColors: [BONE, FIRE] });
  }
  e.aimA = a0;
}
function flayerSmart(world, e, dt, base) {
  const K = SMART2.flayer, F = EXTRA.flayer;
  e.ncool = Math.max(0, (e.ncool ?? K.firstCool) - dt);
  if (!world.works || e.y > world.level.height) { e.sm = null; base(world, e, dt); return; }
  const p = world.player, c = center(e), pc = center(p), dist = Math.hypot(pc.x - c.x, pc.y - c.y);
  if (e.sm === 'needles') {
    if (e.stunT > 0) { e.sm = null; releaseAttackToken(world, e); e.ncool = 1; }
    else {
      e.smT += dt;
      e.vx = approach(e.vx, 0, 400 * dt); e.vy = approach(e.vy, -6, 400 * dt);
      moveBody(world.level, e, dt);
      e.dir = Math.sign(pc.x - c.x) || e.dir;
      e.aimA = Math.atan2(pc.y - c.y, pc.x - c.x);
      if (e.smT >= K.wind) { flayerNeedles(world, e); e.sm = null; releaseAttackToken(world, e); e.ncool = K.cool; }
      return;
    }
  }
  if (e.state === 'drift' && e.stunT <= 0 && e.ncool <= 0 && dist >= K.near && dist <= K.far && sees(world, c, pc)
    && claimAttackToken(world, e, 'ranged', K.wind + 0.6)) {
    e.sm = 'needles'; e.smT = 0;
    play('enemyCharge', { e, dur: K.wind });
    return;
  }
  const prev = e.state;
  base(world, e, dt);
  if (prev === 'stare' && e.state === 'lunge') {
    // The lunge leads you.
    const to = leadTarget(c, p, F.lungeSpeed, K.lead), d = norm(to.x - c.x, to.y - c.y);
    if (d.len > 1) { e.lx = d.x; e.ly = d.y; }
  }
  if (prev === 'lunge' && e.state === 'spent') {
    // Missed and you are still close: a second strike at once.
    if (!e.again && dist < K.again && p.hurtT <= 0 && sees(world, c, pc)) { e.again = true; e.state = 'stare'; e.t = F.stare - 0.22; }
    else e.again = false;
  }
  if (e.state === 'lunge' && blinkOn(e.t, 40)) {
    const n = norm(-e.ly, e.lx);
    for (const k of [-3, 0, 3]) world.effects.line(c.x + n.x * k - e.lx * 10, c.y + n.y * k - e.ly * 10, c.x + n.x * k, c.y + n.y * k, 0.14, k ? '#ff9b63' : MILK);
  }
}
function flayerFx(g, e) {
  if (e.dead || e.sm !== 'needles' || e.aimA === undefined) return;
  const K = SMART2.flayer, c = center(e), k = e.smT / K.wind;
  for (let i = 0; i < K.n; i++) {
    const a = e.aimA + (i - (K.n - 1) / 2) * K.spread;
    for (let r = 14; r <= 14 + Math.round(24 * k); r += 6) {
      const x = Math.round(c.x + Math.cos(a) * r), y = Math.round(c.y + Math.sin(a) * r);
      g.fillStyle = INK; g.fillRect(x - 2, y - 2, 4, 4);
      g.fillStyle = k > 0.7 && blinkOn(e.smT, 20) ? MILK : FIRE; g.fillRect(x - 1, y - 1, 2, 2);
    }
  }
}

// --- the Carrier ---------------------------------------------------------------------------------
function carrierPop(world, e) {
  const c = center(e);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    world.effects.particle(c.x, c.y, Math.cos(a) * 150, Math.sin(a) * 150, 0.28, i % 2 ? GOLD : MILK, 0);
  }
  for (let i = 0; i < 6; i++) world.effects.particle(c.x, c.y, (i - 2.5) * 50, -90 + (i % 2) * 40, 0.5, i % 3 ? BONE : '#d8c39a', 380);
}

// --- install --------------------------------------------------------------------------------------
let installed = false;
export function installSmartFoes2() {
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
  wrap('wk_eye', eyeSmart, eyeFx);
  wrap('wk_piston', pistonSmart, pistonFx);
  wrap('wk_flayer', flayerSmart, flayerFx);
  const carrier = enemyKindDef('wk_carrier');
  if (carrier) {
    registerEnemyKind('wk_carrier', {
      ...carrier,
      onDeath(world, e) { if (carrier.onDeath) carrier.onDeath(world, e); if (world.works) carrierPop(world, e); },
    });
  }
}
