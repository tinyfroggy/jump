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
import { MOVE, TILE, MAX_SPEED } from '../config.js';
import { SWORD, HITSTOP } from '../tuning.js';
import { T } from '../chapter/room-level.js';
import { center, norm, rand, pick } from '../core/math.js';
import { ART, frameAt, drawPivoted } from '../core/art.js';
import { play } from '../core/audio.js';
import { endAbility, startAbility, spendCharge, setChargeRule, weaponPivot, playerSprite } from '../entities/player.js';
import { damageEnemy, pushEnemy } from '../entities/enemy.js';
import { hurtBoxes, pointInBoxes } from '../entities/hitboxes.js';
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
// On the ground, an aim into the ground stood on is projected onto it (never into
// it), so a shallow down-right aim slides right and a straight-down aim only
// slashes. "Down" is the gravity side: flipped gravity (gravSign -1) stands on
// the ceiling, so there an upward aim is the one projected.
function dashVector(p, aim) {
  const gs = p.gravSign === -1 ? -1 : 1;
  if (p.grounded && aim.y * gs > 0 && SWORD.groundDownProject) {
    if (Math.abs(aim.x) < 0.05) return null;
    return { dir: { x: Math.sign(aim.x), y: 0 }, scale: Math.abs(aim.x) };
  }
  return { dir: { x: aim.x, y: aim.y }, scale: 1 };
}

// The horizontal side a strike is drawn on (ANIM-2): its own locked facing from the aim, or the
// hero's facing at activation for a straight up/down aim. The slash and dash both keep it, so the
// drawn hero, blade and hitbox never disagree if the player turns while the strike runs.
function dirFace(p, dir) { return dir && Math.abs(dir.x) > 1e-6 ? Math.sign(dir.x) : p.facing < 0 ? -1 : 1; }

function createDash(world, dir, scale, face) {
  const p = world.player, sw = world.sword;
  const base = SWORD.dashSpeed * scale;
  const along = p.vx * dir.x + p.vy * dir.y;
  // Momentum rule. 'aware': if the player already moves faster than the dash along
  // its direction, the dash keeps that speed (and keeps it on exit) instead of
  // braking to dashSpeed. Speed is never added on top, so chaining cannot accelerate.
  const carry = SWORD.momentumMode === 'aware' && along > base;
  const speed = carry ? along : base;
  let t = SWORD.dashTime, age = 0, ghosts = 0;
  const exit = () => {
    if (carry) { p.vx = dir.x * speed; p.vy = dir.y * speed; }
    else { p.vx *= SWORD.dashKeep; p.vy *= SWORD.dashKeep; }
  };
  const dash = {
    kind: 'swordDash', pose: 'player_jump', dir, face, speed, carry,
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
      // A ghost on ghostChance of the steps, evenly spaced (ANIM-7: no Math.random in the step, so a
      // replay or a test sees the same trail every time).
      ghosts += SWORD.ghostChance;
      if (ghosts >= 1) {
        ghosts -= 1;
        const s = playerSprite(p, w.sword && w.sword.slash);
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
  const face = dirFace(p, a);
  sw.slash = {
    t: 0, ang: Math.atan2(a.y, a.x), flip: a.x < 0, dir: a, face,
    hit: new Set(), rewarded: false, deflects: 0, dashed: false,
  };
  play('slash');
  const v = dashVector(p, a);
  if (!v || !dashAvailable(world)) return;
  const free = p.grounded && !SWORD.groundDashUsesCharge;
  if (!free) spendCharge(p, SWORD_ID);
  endAbility(p); // a sword dash cleanly cancels a hook pull (and its hook)
  sw.dash = createDash(world, v.dir, v.scale, face);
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
  // Bounce away from the ground (local up): world-up normally, world-down when
  // gravity is flipped. Like recoil/rpg, cap here: pogo runs after movement, so
  // MAX_SPEED must hold at the step boundary, not just inside moveBody.
  const gs = p.gravSign === -1 ? -1 : 1;
  p.vy = -gs * SWORD.pogoV;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > MAX_SPEED) { p.vx *= MAX_SPEED / speed; p.vy *= MAX_SPEED / speed; }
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
  if (a.y * (p.gravSign === -1 ? -1 : 1) > SWORD.pogoAimY) pogo(world, sl); // aimed at the gravity-side ground
  else addHitstop(world, HITSTOP.hit);
}

// Chapter hazards (js/chapter/): a downward slash that meets spikes bounces like a pogo
// off an enemy (air refresh + bounce). Returns true if it bounced.
export function terrainPogo(world) {
  const sl = world.sword.slash, p = world.player;
  if (!sl || sl.terrainPogo || p.grounded || sl.dir.y * (p.gravSign === -1 ? -1 : 1) <= SWORD.pogoAimY) return false;
  sl.terrainPogo = true;
  refreshAirResources(world);
  rewardCooldown(world, sl);
  pogo(world, sl);
  return true;
}

// --- slash occlusion ----------------------------------------------------------------------
// The blade is physical: it cannot cut through terrain. A slash reaches a target only
// when the straight probe from the weapon pivot to the target stays in open air.
// Solid tiles always block (the level's own solid grid, so intact `%` crumbles, unbroken
// `X`/`Y` cracked walls, closed `G` gates, Works shutters turned to `#`, lantern panes
// and the room edges all count exactly as collision sees them). One-way planks (`=`)
// additionally block *enemy* hits (see updateSwordHits): an enemy standing on a plank
// cannot be cut from underneath it. Point targets keep plank pass-through: deflectable
// projectiles (the Registrar's faces home around its tiers), spike pogos and bells are
// met in the air the player jumps/dashes through, not cut out of a plank.
// The probe mirrors Level.raycast (1 px samples) with two end caps: the first 2 px and
// the pivot's own tile are ignored (the pivot sits in the player's tile, and a player
// jumping up through a plank has the pivot inside the plank tile), and the last 2 px
// are ignored (a point target sits on a surface: a cracked wall's clamped point, an
// enemy's near edge against the floor it stands on). A 16 px tile between pivot and
// target therefore blocks in full, while a target whose near edge peeks around a
// corner, with a clear probe to that edge, still takes the hit.
const OCCLUSION_CAP = 2; // px ignored at each end of the probe

function pathBlocked(level, x0, y0, x1, y1, oneway) {
  if (!level || typeof level.isSolidAt !== 'function') return false;
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len <= OCCLUSION_CAP * 2) return false;
  const n = Math.ceil(len);
  const c0 = Math.floor(x0 / TILE), r0 = Math.floor(y0 / TILE);
  const planks = oneway && typeof level.kindAt === 'function';
  for (let i = 1; i < n; i++) {
    const d = len * i / n;
    if (d < OCCLUSION_CAP || d > len - OCCLUSION_CAP) continue;
    const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
    const c = Math.floor(x / TILE), r = Math.floor(y / TILE);
    if (c === c0 && r === r0) continue; // pivot's own tile (e.g. mid jump through a plank)
    if (level.isSolidAt(x, y)) return true;
    if (planks && level.kindAt(c, r) === T.ONEWAY) return true;
  }
  return false;
}

// Is a point inside the active slash's reach and arc, with open air between the pivot
// and it? (Point targets: projectiles, spikes, cracked walls, bells.)
export function inSlashArc(world, x, y, pad = 0) {
  const sl = world.sword.slash;
  if (!sl) return false;
  const pv = weaponPivot(world.player), d = norm(x - pv.x, y - pv.y);
  if (d.len > SWORD.reach + pad) return false;
  if (d.len >= 1 && d.x * sl.dir.x + d.y * sl.dir.y < SWORD.arcDot) return false;
  return !pathBlocked(world.level, pv.x, pv.y, x, y, false);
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

// Does the slash reach one hurtbox rectangle with a clear air probe? Each visible hurt box is
// tested by a small grid of points (corners, edge midpoints, centre): a wing or blade that
// enters the arc around a corner is struck, while terrain or a plank blocks the probe in full.
function slashHitsBox(world, sl, pv, b) {
  // The pivot itself inside a hurt box is a point-blank cut.
  if (pv.x >= b.x && pv.x <= b.x + b.w && pv.y >= b.y && pv.y <= b.y + b.h) return true;
  // Sample a grid across the hurt box (about 8 px apart): any point in the arc, within reach
  // and with a clear probe to the pivot is struck.
  const nx = Math.max(1, Math.ceil(b.w / 8)), ny = Math.max(1, Math.ceil(b.h / 8));
  for (let j = 0; j <= ny; j++) {
    const y = b.y + (b.h * j) / ny;
    for (let i = 0; i <= nx; i++) {
      const x = b.x + (b.w * i) / nx;
      const d = norm(x - pv.x, y - pv.y);
      if (d.len > SWORD.reach) continue;
      if (d.len >= 1 && d.x * sl.dir.x + d.y * sl.dir.y < SWORD.arcDot) continue;
      if (pathBlocked(world.level, pv.x, pv.y, x, y, true)) continue;
      return true;
    }
  }
  return false;
}

// Called once per simulation step after movement: slash vs enemies.
export function updateSwordHits(world) {
  const sl = world.sword.slash;
  if (!sl) return;
  const pv = weaponPivot(world.player);
  const seenBoss = new Set();
  for (const e of world.enemies) {
    if (e.dead || sl.hit.has(e)) continue;
    if (e.boss && seenBoss.has(e.boss)) continue;
    const boxes = hurtBoxes(e, world);
    if (!boxes.some(b => slashHitsBox(world, sl, pv, b))) continue;
    if (e.boss) seenBoss.add(e.boss);
    strike(world, sl, e);
  }
}

export function swordHeldPose(world) {
  const sl = world.sword.slash;
  if (!sl) return null;
  const k = sl.t / SWORD.slashTime, dir = sl.flip ? -1 : 1;
  return { ang: sl.ang + dir * SWORD.sweep * (2 * k - 1), flip: sl.flip };
}

// ownBlade: the hero's drawing holds and swings its own sword and draws its own slash trail from
// it, so nothing is drawn here.
export function renderSword(g, world, ownBlade = false) {
  const sl = world.sword.slash;
  if (!sl) return;
  const pv = weaponPivot(world.player);
  const blade = ART.weapon_sword[0], pose = swordHeldPose(world);
  if (ownBlade) return;
  drawPivoted(g, blade, pv.x, pv.y, pose.ang, pose.flip, -1, -Math.floor(blade.height / 2));
  const img = frameAt('fx_slash', sl.t / SWORD.slashTime);
  drawPivoted(g, img, pv.x, pv.y, sl.ang, sl.flip, 0, -img.height / 2);
}
