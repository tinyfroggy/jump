// The sword: a permanent character ability on its own input (Shift / LT), with its
// own cooldown, its own dash charge and its own timing windows. It never touches
// the selected weapon, firearm ammunition, firearm cooldowns or auto-swap.
//
// One press = slash + (if a dash charge is available) a full directional dash
// toward the aim captured at the moment of the press. Timing from activation:
//   0 - deflectWindow    slash can deflect hostile projectiles
//   0 - invulnTime       dash invulnerability (only when a dash actually started)
//   0 - dashTime         dash movement
//   0 - slashTime        slash can hit enemies
import { MOVE } from '../config.js';
import { SWORD, HITSTOP } from '../tuning.js';
import { center, norm, rand, pick } from '../core/math.js';
import { ART, frameAt, drawPivoted } from '../core/art.js';
import { play } from '../core/audio.js';
import { endAbility, startAbility, spendCharge, setChargeRule, weaponPivot, playerSprite } from '../entities/player.js';
import { damageEnemy, pushEnemy } from '../entities/enemy.js';
import { moveBody } from '../world/physics.js';
import { addHitstop } from '../world/hitstop.js';

export const SWORD_ID = 'sword';
const EPS = 1e-9;
const SPARK_COLORS = ['#ffffff', '#c8f0ff'];
const REFRESH_COLORS = ['#7fe8ff', '#fff2a0', '#ffffff'];

export function createSword(world) {
  setChargeRule(world.player, SWORD_ID, SWORD.dashCharges, SWORD.recharge, SWORD.rechargeDelay);
  world.sword = { cooldown: 0, bufferT: 0, slash: null, dash: null, activations: 0 };
  return world.sword;
}

export function resetSword(world) {
  const sw = world.sword;
  if (!sw) return;
  if (sw.dash && world.player.ability === sw.dash) endAbility(world.player);
  Object.assign(sw, { cooldown: 0, bufferT: 0, slash: null, dash: null });
  world.player.invulnT = 0;
}

export function swordReady(world) {
  return world.sword.cooldown <= EPS;
}

export function dashAvailable(world) {
  const p = world.player;
  if (p.grounded && !SWORD.groundDashUsesCharge) return true;
  return p.charges[SWORD_ID] > 0;
}

// Direction the dash will actually travel, or null for a slash without movement.
// On the ground, a downward aim is projected onto the floor (never into it), so a
// shallow down-right aim slides right and a straight-down aim only slashes.
function dashVector(p, aim) {
  if (p.grounded && aim.y > 0 && SWORD.groundDownProject) {
    if (Math.abs(aim.x) < 0.05) return null;
    return { dir: { x: Math.sign(aim.x), y: 0 }, scale: Math.abs(aim.x) };
  }
  return { dir: { x: aim.x, y: aim.y }, scale: 1 };
}

function createDash(world, dir, scale) {
  const p = world.player, sw = world.sword;
  const base = SWORD.dashSpeed * scale;
  const along = p.vx * dir.x + p.vy * dir.y;
  // Momentum rule. 'aware': if the player already moves faster than the dash along
  // its direction, the dash keeps that speed (and keeps it on exit) instead of
  // braking to dashSpeed. Speed is never added on top, so chaining cannot accelerate.
  const carry = SWORD.momentumMode === 'aware' && along > base;
  const speed = carry ? along : base;
  let t = SWORD.dashTime, age = 0;
  const exit = () => {
    if (carry) { p.vx = dir.x * speed; p.vy = dir.y * speed; }
    else { p.vx *= SWORD.dashKeep; p.vy *= SWORD.dashKeep; }
  };
  const dash = {
    kind: 'swordDash', pose: 'player_jump', dir, speed, carry,
    // Any end (natural, wall, jump, pogo, recoil override, respawn) ends the
    // invulnerability that the dash granted.
    cancel() {
      if (sw.dash === dash) sw.dash = null;
      p.invulnT = 0;
    },
    update(w, dt) {
      if (age > 0 && p.bufferT > 0) {
        exit();
        p.ability = null;
        dash.cancel();
        return false;
      }
      age++;
      t -= dt;
      p.vx = dir.x * speed;
      p.vy = dir.y * speed;
      if (t <= EPS) exit();
      moveBody(w.level, p, dt);
      const blocked = (p.hitX && Math.sign(p.hitX) === Math.sign(dir.x)) || (p.hitY && Math.sign(p.hitY) === Math.sign(dir.y));
      if (t <= EPS || blocked) {
        p.ability = null;
        dash.cancel();
      }
      if (Math.random() < SWORD.ghostChance) {
        const s = playerSprite(p);
        w.effects.ghost(s.img, p.x + p.w / 2, p.y + p.h, s.flip);
      }
      return true;
    },
  };
  return dash;
}

function activate(world) {
  const p = world.player, sw = world.sword, a = { x: p.aim.x, y: p.aim.y };
  sw.cooldown = SWORD.cooldown;
  sw.bufferT = 0;
  sw.activations++;
  sw.slash = {
    t: 0, ang: Math.atan2(a.y, a.x), flip: a.x < 0, dir: a,
    hit: new Set(), rewarded: false, deflects: 0, dashed: false,
  };
  play('slash');
  const v = dashVector(p, a);
  if (!v || !dashAvailable(world)) return;
  const free = p.grounded && !SWORD.groundDashUsesCharge;
  if (!free) spendCharge(p, SWORD_ID);
  endAbility(p); // a sword dash cleanly cancels a hook pull (and its hook)
  sw.dash = createDash(world, v.dir, v.scale);
  startAbility(p, sw.dash);
  sw.slash.dashed = true;
  p.invulnT = SWORD.invulnTime;
  p.jumping = false;
  p.lowGravT = 0;
  p.bufferT = 0; // a stale buffered jump must not cancel the new dash
}

// Called once per simulation step, before player movement.
export function updateSword(world, input, dt) {
  const sw = world.sword, p = world.player;
  sw.cooldown = Math.max(0, sw.cooldown - dt);
  p.invulnT = Math.max(0, p.invulnT - dt);
  if (sw.slash) {
    sw.slash.t += dt;
    if (sw.slash.t >= SWORD.slashTime - EPS) sw.slash = null;
  }
  if (input.pressed('sword')) sw.bufferT = SWORD.buffer;
  if (sw.bufferT > 0 && sw.cooldown <= EPS) activate(world);
  sw.bufferT = Math.max(0, sw.bufferT - dt);
}

export function refreshAirResources(world) {
  const p = world.player;
  p.charges[SWORD_ID] = p.chargeMax[SWORD_ID];
  p.chargeT[SWORD_ID] = 0;
  p.airJumps = MOVE.airJumps;
  p.refreshT = 0.25;
  const c = center(p);
  for (let i = 0; i < 6; i++) {
    world.effects.particle(c.x + rand(-5, 5), c.y + rand(-7, 7), rand(-25, 25), rand(-60, -20), 0.35, pick(REFRESH_COLORS), 0);
  }
}

function rewardCooldown(world, sl) {
  if (sl.rewarded) return;
  sl.rewarded = true;
  world.sword.cooldown = Math.min(world.sword.cooldown, SWORD.rewardCooldown);
}

function pogo(world, sl) {
  const p = world.player, sw = world.sword;
  const fromDash = !!(sw.dash && p.ability === sw.dash);
  if (fromDash) endAbility(p); // cancel the conflicting downward dash
  if (fromDash) p.vx *= SWORD.pogoKeepX;
  p.vy = -SWORD.pogoV;
  p.jumping = false;
  p.lowGravT = 0;
  addHitstop(world, HITSTOP.pogo);
  play('pogo');
  world.effects.spawn('fx_pogo', p.x + p.w / 2 - 7, p.y + p.h - 2);
  world.stats.pogos++;
  void sl;
}

function strike(world, sl, e) {
  const p = world.player, a = sl.dir, ec = center(e);
  sl.hit.add(e);
  pushEnemy(e, a.x * SWORD.knock, a.y * SWORD.knock - SWORD.lift);
  damageEnemy(world, e, SWORD.damage, 'sword');
  world.effects.addShake(1);
  play('swordHit');
  for (let i = 0; i < 6; i++) {
    world.effects.particle(ec.x, ec.y, a.x * 80 + rand(-60, 60), a.y * 80 + rand(-60, 60), 0.25, pick(SPARK_COLORS), 100);
  }
  world.stats.swordHits++;
  if (p.grounded) {
    addHitstop(world, HITSTOP.hit);
    return;
  }
  refreshAirResources(world);
  rewardCooldown(world, sl);
  if (a.y > SWORD.pogoAimY) pogo(world, sl);
  else addHitstop(world, HITSTOP.hit);
}

// Chapter hazards (js/chapter/): a downward slash that meets spikes bounces like a pogo
// off an enemy (air refresh + bounce). Returns true if it bounced.
export function terrainPogo(world) {
  const sl = world.sword.slash, p = world.player;
  if (!sl || sl.terrainPogo || p.grounded || sl.dir.y <= SWORD.pogoAimY) return false;
  sl.terrainPogo = true;
  refreshAirResources(world);
  rewardCooldown(world, sl);
  pogo(world, sl);
  return true;
}

// Is a point inside the active slash's reach and arc?
export function inSlashArc(world, x, y, pad = 0) {
  const sl = world.sword.slash;
  if (!sl) return false;
  const pv = weaponPivot(world.player), d = norm(x - pv.x, y - pv.y);
  if (d.len > SWORD.reach + pad) return false;
  return d.len < 1 || d.x * sl.dir.x + d.y * sl.dir.y >= SWORD.arcDot;
}

export function deflectWindowOpen(world) {
  const sl = world.sword.slash;
  return !!sl && sl.t < SWORD.deflectWindow - EPS;
}

// Called by the hostile projectile system when a deflection succeeds.
export function onDeflect(world, x, y) {
  const sl = world.sword.slash;
  sl.deflects++;
  rewardCooldown(world, sl);
  addHitstop(world, HITSTOP.deflect);
  play('deflect');
  world.effects.spawn('fx_deflect', x - 6, y - 6);
  world.effects.addShake(1.5);
  for (let i = 0; i < 8; i++) {
    world.effects.particle(x, y, sl.dir.x * 120 + rand(-70, 70), sl.dir.y * 120 + rand(-70, 70), 0.18, pick(SPARK_COLORS), 0);
  }
}

// Called once per simulation step after movement: slash vs enemies.
export function updateSwordHits(world) {
  const sl = world.sword.slash;
  if (!sl) return;
  const pv = weaponPivot(world.player);
  for (const e of world.enemies) {
    if (e.dead || sl.hit.has(e)) continue;
    const ec = center(e), d = norm(ec.x - pv.x, ec.y - pv.y);
    if (d.len > SWORD.reach + e.w / 2 || d.x * sl.dir.x + d.y * sl.dir.y < SWORD.arcDot) continue;
    strike(world, sl, e);
  }
}

export function swordHeldPose(world) {
  const sl = world.sword.slash;
  if (!sl) return null;
  const k = sl.t / SWORD.slashTime, dir = sl.flip ? -1 : 1;
  return { ang: sl.ang + dir * SWORD.sweep * (2 * k - 1), flip: sl.flip };
}

export function renderSword(g, world) {
  const sl = world.sword.slash;
  if (!sl) return;
  const pv = weaponPivot(world.player);
  const blade = ART.weapon_sword[0], pose = swordHeldPose(world);
  drawPivoted(g, blade, pv.x, pv.y, pose.ang, pose.flip, -1, -Math.floor(blade.height / 2));
  const img = frameAt('fx_slash', sl.t / SWORD.slashTime);
  drawPivoted(g, img, pv.x, pv.y, sl.ang, sl.flip, 0, -img.height / 2);
}
