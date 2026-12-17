import { MOVE } from '../config.js';
import { TURRET } from '../tuning.js';
import { approach, center, rand, pick } from '../core/math.js';
import { ART, frameOf, drawSprite, makeCanvas } from '../core/art.js';
import { ENV_OPTS } from '../env/env.js';
import { play } from '../core/audio.js';
import { moveBody } from '../world/physics.js';
import { fireHostile } from './hostile.js';
import { pointHitsEnemy } from './hitboxes.js';
import { ink, gold, milk, fire, ice } from '../core/palette.js';

const ENEMY = {
  w: 10, h: 13, hp: 3, walkSpeed: 25, walkAccel: 400,
  groundFriction: 500, airFriction: 60,
  hurtTime: 0.2, hitStun: 0.3, respawnTime: 2.5,
};

// Capability: a practice TARGET. One explicit profile instead of special cases at
// every hit site. A target
//   - is anchored: never moved by knockback, gravity, blasts or the hook (pushEnemy
//     ignores it; updateEnemy pins it to its spawn point),
//   - is immortal (hp Infinity) and has no AI and no attacks,
//   - still participates in every hit test (enemyAt / sword / blasts / reflected orbs),
//   - counts hits and damage taken (dev overlay) and gives local feedback.
// For the hook a target is an ANCHOR: the hook latches to it like terrain and pulls
// the player; the target itself is never dragged. Rockets that touch a target explode
// with cause 'enemy', so a target is not RPG terrain (no self-launch).
const TARGET = { anchored: true, target: true, hp: Infinity };

// Kinds:
//   imp           - the original walking enemy (default)
//   dummy         - floating pogo target from M1 (target capability, keeps its bob)
//   turret        - anchored training turret that fires slow, deflectable orbs; never dies
//   training      - straw training dummy on a post, standing on the ground (no motion)
//   training_hang - the same dummy suspended on a rope (no motion)
const KINDS = {
  imp: { w: ENEMY.w, h: ENEMY.h, hp: ENEMY.hp, anchored: false },
  dummy: { w: 10, h: 12, ...TARGET, art: 'enemy_dummy', bob: true },
  turret: { w: 10, h: 10, hp: Infinity, anchored: true },
  training: { w: 10, h: 13, ...TARGET, art: 'enemy_training', artBelow: 7 },
  training_hang: { w: 10, h: 13, ...TARGET, art: 'enemy_training_hang', artBelow: 0 },
};

export const isTarget = e => !!KINDS[e.kind].target;
export const enemyKinds = () => Object.keys(KINDS);

// Max HP of a foe: its own maxHp (custom boss fights) or its kind's hp. Infinity (targets,
// turrets) stays Infinity.
export const foeMaxHp = e => {
  const m = e.maxHp ?? (KINDS[e.kind] ? KINDS[e.kind].hp : undefined);
  return m === undefined ? Infinity : m;
};

// Poise: a medium, big or elite foe (3+ max HP) shrugs off hit-stun. A landed hit still
// damages it, but it never cancels or resets its telegraph, attack or cooldown, so sword
// (or gun) spam cannot stun-lock it still. Small fodder (<= 2 HP) stuns as before. The Hook
// (grabbed), a hook-drop stun and a charger's wall-stun can still stop a poised foe: those
// are positional commitments, not landed-hit stun.
export const foePoised = e => Number.isFinite(foeMaxHp(e)) && foeMaxHp(e) >= 3;

// Hit feedback on every real damaging hit (damageEnemy sets it; a blocked hit returns before
// it, so shields and sealed foes never flash): a solid milk silhouette flash for HIT_FLASH_TIME
// plus a decaying ±2 px recoil shudder in renderEnemy, an impact-spark burst at the hit, and
// the milk trailing chunk on the damaged HP bar. Purely visual: no physics, no stun change —
// that is what lets a poised foe shrug off the hit yet still read as struck.
export const HIT_FLASH_TIME = 0.12;
export const HIT_FLASH_COLOR = milk; // milk (js/works/b3/README.md palette)
const HP_BAR_W = 26, HP_BAR_H = 5; // 1 px ink border around a 24x3 track
const SPARK_SWORD = [milk, gold, ice]; // milk + gold + ice (the player's side)
const SPARK_OTHER = [milk, gold];

// The recoil shudder while a hit-flash runs: ±2 px horizontally, alternating as it decays.
// Zero once the flash is spent. Rendering only (renderEnemy offsets the draw, never e.x).
export function enemyHitShake(e) {
  const t = e && e.hitFlash > 0 ? e.hitFlash : 0;
  if (t <= 0 || ENV_OPTS.reduceMotion) return 0;
  const amp = Math.max(1, Math.round(2 * t / HIT_FLASH_TIME));
  const phase = Math.floor(t * 30) % 2 === 0 ? 1 : -1;
  return (e.hitFlashDir || 1) * amp * phase;
}

// Should this foe carry the compact damaged HP bar? Only a non-boss multi-hit foe (3+ max HP)
// that has actually lost HP: never at full HP, never on a boss (bosses draw their own bar),
// and never on immortal targets/turrets (infinite max HP).
export function enemyShowsHpBar(e) {
  const k = KINDS[e.kind];
  if (!k || k.boss || e.boss || e.dead || e.target) return false;
  const max = foeMaxHp(e);
  return Number.isFinite(max) && max > 2 && e.hp > 0 && e.hp < max;
}

// Extra kinds registered by a mode (The First Trial: js/chapter/enemies.js). A registered kind
// owns its behaviour through optional hooks; the hit tests (enemyAt, sword, projectiles, blasts,
// reflected orbs) treat it like any other enemy:
//   init(e, spawn)            extra fields at creation and on reset
//   update(world, e, dt)      AI and movement while alive (replaces patrol)
//   render(g, e, world)       drawing
//   block(world, e, amount)   return true to ignore a hit (shields); e.pushDir = last hit direction
//   onDeath(world, e)         after it dies
//   respawn                   seconds until it returns (default: never; the room reload revives it)
// The definition of a kind (a mode can build a reskin on an existing behaviour).
export const enemyKindDef = kind => KINDS[kind];

export function registerEnemyKind(kind, def) {
  KINDS[kind] = { anchored: false, ...def, custom: true };
}

// The animation clock a foe starts with: a phase in [0, 1) that tells two foes of a room apart (so
// a row of them does not bob in step), from the foe's kind and spawn point alone (ANIM-7). Never
// Math.random: animT also drives some movement (bobbing, drifting), so a random start made the
// same room play out differently each time it was loaded. FNV-1a over the spawn's identity.
export function animSeed(kind, x, y) {
  let h = 2166136261;
  const s = `${Math.round((Number(y) || 0) * 16)}|${Math.round((Number(x) || 0) * 16)}|${kind}`;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

export function createEnemy(spawn) {
  const kind = spawn.kind || 'imp', k = KINDS[kind];
  const cx = spawn.x, bottom = spawn.bottom - (k.artBelow || 0);
  const seed = animSeed(kind, cx, bottom);
  const e = {
    kind, w: k.w, h: k.h, vx: 0, vy: 0, hitX: 0, hitY: 0, grounded: false, anchored: k.anchored,
    straddlesFloor: !!k.straddlesFloor, target: !!k.target, hits: 0, damageTaken: 0,
    dir: -1, hp: k.hp, speedMul: k.speedMul || 1, damage: k.damage || 1, hurtT: 0, stunT: 0, grabbed: false,
    hitFlash: 0, hitFlashDir: 1, hpGhost: k.hp, hpGhostT: 0,
    // Animation stamps on the animT clock (js/works/custom/art-anim.js foeAnimState): when this
    // foe appeared (its spawn run), and when it died (its death run); null until it happens.
    dead: false, respawnT: 0, animT: seed, spawnAt: seed, deathAt: null,
    spawnX: cx - k.w / 2, spawnY: bottom - k.h, spawn,
  };
  if (k.init) k.init(e, spawn);
  e.hpGhost = e.hp; // the trailing HP-bar chunk starts at full
  if (kind === 'turret') {
    const ang = (spawn.angle || 0) * Math.PI / 180;
    Object.assign(e, {
      aimMode: spawn.aim || 'fixed', fireDir: { x: Math.cos(ang), y: Math.sin(ang) },
      interval: spawn.interval || TURRET.interval, speed: spawn.speed || TURRET.speed,
      range: spawn.range || 240, phase: spawn.phase || 0, fireT: spawn.phase || 0,
    });
    e.fireT = e.interval - (spawn.phase || 0);
  }
  e.x = e.spawnX;
  e.y = e.spawnY;
  return e;
}

export function resetEnemy(e) {
  Object.assign(e, { dead: false, x: e.spawnX, y: e.spawnY, vx: 0, vy: 0, stunT: 0, hurtT: 0, grabbed: false, hits: 0, damageTaken: 0, hitFlash: 0, hitFlashDir: 1, hpGhostT: 0, spawnAt: e.animT, deathAt: null });
  e.hp = KINDS[e.kind].hp;
  if (KINDS[e.kind].init) KINDS[e.kind].init(e, e.spawn);
  e.hpGhost = e.hp;
  if (e.kind === 'turret') e.fireT = e.interval - (e.phase || 0);
}

function respawn(e) {
  resetEnemy(e);
}

// Point hit test for shots, rockets and the Hook: the shared hurtbox of each live enemy (the
// visible drawn body, not its movement box); enemies without shapes (chapter cast) fall back to
// the movement box.
export function enemyAt(world, x, y, pad = 0) {
  return world.enemies.find(e => !e.dead && pointHitsEnemy(e, world, x, y, pad));
}

// Knockback entry point for every weapon: anchored entities (targets, turrets) are
// never moved, whatever hit them.
export function pushEnemy(e, vx, vy) {
  e.pushDir = { x: vx, y: vy };
  if (e.anchored || e.heavy) return;
  // Heavy mass (5+ max HP): knockback barely moves it, so spamming the sword cannot shove
  // a big foe helplessly across the room (or out of its own attack).
  if (foeMaxHp(e) >= 5) { vx *= 0.15; vy *= 0.15; }
  // Poised mass (3+ max HP) is too heavy to lift: sword/gun lift must not pop a grounded
  // medium foe airborne (the Bell Hound's rush probes the floor under its feet and would
  // abort into recover). Horizontal shove is unchanged at 3-4 HP.
  else if (foePoised(e)) vy *= 0.15;
  e.vx += vx;
  e.vy += vy;
}

const STRAW = ['#f6cf75', '#d39953', '#975443'];

function targetHit(world, e, amount) {
  e.hits++;
  e.damageTaken += amount;
  world.stats.targetHits = (world.stats.targetHits || 0) + 1;
  world.stats.targetDamage = (world.stats.targetDamage || 0) + amount;
  const c = center(e);
  for (let i = 0; i < 5; i++) world.effects.particle(c.x + rand(-3, 3), c.y + rand(-4, 4), rand(-50, 50), rand(-70, 10), rand(0.2, 0.4), pick(STRAW), 260);
}

// Sharp pixel sparks bursting from the struck face on a real damaging hit (never on a block:
// damageEnemy returns before this). The knock direction (pushEnemy ran first) gives the burst
// axis and the impact face; no push means a fan forward from the foe's front.
function hitSparks(world, e, source, push) {
  if (e.target || !world.effects || typeof world.effects.particle !== 'function') return; // targets burst in targetHit
  const c = center(e);
  let dx = push && push.x ? push.x : 0, dy = push && push.y ? push.y : 0;
  const len = Math.hypot(dx, dy);
  if (len > 0) { dx /= len; dy /= len; } else { dx = e.dir || 1; dy = 0; }
  const ix = Math.max(e.x, Math.min(e.x + e.w, c.x - dx * e.w / 2));
  const iy = Math.max(e.y, Math.min(e.y + e.h, c.y - dy * e.h / 2));
  const colors = source === 'sword' || source === 'reflect' ? SPARK_SWORD : SPARK_OTHER;
  const base = Math.atan2(dy, dx);
  for (let i = 0; i < 8; i++) {
    const a = base + rand(-1.15, 1.15), sp = rand(50, 150);
    world.effects.particle(ix, iy, Math.cos(a) * sp, Math.sin(a) * sp - 10, rand(0.14, 0.28), pick(colors), 60);
  }
}

// source (optional): 'sword' | weapon id | 'reflect'. world.onEnemyHit (a mode hook, The Unending
// Works modules) hears every landed hit; nothing else reads it.
export function damageEnemy(world, e, amount, source = null) {
  const k = KINDS[e.kind];
  if (e.dead) return;
  const hpBefore = e.hp; // before the block hook: a block may itself adjust hp (a stunned charger)
  const push = e.pushDir; // knock direction set by pushEnemy before the hit (recoil + sparks)
  if (k.block && k.block(world, e, amount, source)) { e.pushDir = null; return; } // blocked: no damage, no hit feedback
  e.pushDir = null;
  if (e.target) targetHit(world, e, amount);
  // Finite hp stops at 0 (overkill never goes negative); infinite-hp targets/turrets stay infinite.
  e.hp = Number.isFinite(e.hp) ? Math.max(0, e.hp - amount) : e.hp - amount;
  e.hurtT = ENEMY.hurtTime;
  // Poised foes (3+ max HP) take the damage and the flash, never the stun: see foePoised.
  if (!foePoised(e)) e.stunT = Math.max(e.stunT, e.kind === 'turret' ? TURRET.stun : ENEMY.hitStun);
  if (amount > 0) {
    // The unmistakable landed-hit beat: silhouette flash + recoil shudder (renderEnemy),
    // impact sparks here, and the HP bar's milk chunk (held briefly, then drained in updateEnemy).
    e.hitFlash = HIT_FLASH_TIME;
    e.hitFlashDir = push && push.x ? Math.sign(push.x) : (e.dir < 0 ? 1 : -1);
    if (Number.isFinite(foeMaxHp(e)) && Number.isFinite(hpBefore)) {
      e.hpGhost = Math.max(e.hpGhost ?? hpBefore, hpBefore, e.hp);
      e.hpGhostT = 0.3;
    }
    hitSparks(world, e, source, push);
  }
  if (world.onEnemyHit) world.onEnemyHit(e, amount, source);
  play(e.target ? 'strawHit' : 'hurt', { e, ev: 'hit' });
  if (e.hp > 0) return;
  e.dead = true;
  e.deathAt = e.animT; // its death run starts on this step (js/works/custom/art-anim.js)
  e.respawnT = k.custom ? (k.respawn || Infinity) : ENEMY.respawnTime;
  e.grabbed = false;
  if (k.onDeath) { k.onDeath(world, e); return; }
  const c = center(e);
  for (let i = 0; i < 14; i++) {
    world.effects.particle(c.x, c.y, rand(-120, 120), rand(-160, 20), rand(0.4, 0.8), pick(['#d0503c', '#7a2e3a', '#f2c49b']), 500);
  }
}

function patrol(world, e, dt) {
  e.vx = approach(e.vx, e.dir * ENEMY.walkSpeed, ENEMY.walkAccel * dt);
  const aheadX = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
  const ledge = !world.level.isSolidAt(aheadX, e.y + e.h + 2);
  const wall = world.level.isSolidAt(aheadX, e.y + e.h / 2);
  if (ledge || wall) e.dir *= -1;
}

export function turretAim(world, e) {
  if (e.aimMode !== 'player') return e.fireDir;
  const c = center(e), pc = center(world.player);
  const dx = pc.x - c.x, dy = pc.y - c.y, l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

function updateTurret(world, e, dt) {
  if (world.turretsOn === false || e.stunT > 0) {
    e.fireT = Math.max(e.fireT, Math.min(e.interval, TURRET.telegraph + 0.2));
    return;
  }
  const c = center(e), pc = center(world.player);
  if (Math.hypot(pc.x - c.x, pc.y - c.y) > e.range) return;
  e.fireT -= dt;
  if (e.fireT > 0) return;
  e.fireT += e.interval;
  const d = turretAim(world, e);
  fireHostile(world, e, c.x + d.x * 7, c.y + d.y * 7, d.x * e.speed, d.y * e.speed);
}

export function updateEnemy(world, e, dt) {
  e.animT += dt;
  e.hurtT -= dt;
  e.stunT -= dt;
  e.hitFlash = Math.max(0, (e.hitFlash || 0) - dt);
  if (e.hpGhostT > 0) e.hpGhostT -= dt; // the milk chunk lingers, then drains to the real hp
  else if (Number.isFinite(e.hp) && Number.isFinite(e.hpGhost) && e.hpGhost > e.hp) {
    const max = foeMaxHp(e);
    e.hpGhost = Math.max(e.hp, e.hpGhost - dt * (Number.isFinite(max) ? max : 1) * 1.4);
  }
  const k = KINDS[e.kind];
  if (k.update) {
    if (e.dead) {
      e.respawnT -= dt;
      if (e.respawnT <= 0) respawn(e);
      return;
    }
    k.update(world, e, dt);
    return;
  }
  if (e.anchored) {
    // Anchored training targets ignore knockback and gravity.
    e.x = e.spawnX;
    e.y = e.spawnY;
    e.vx = 0;
    e.vy = 0;
    e.grabbed = false;
    if (e.kind === 'turret') updateTurret(world, e, dt);
    return;
  }
  if (e.dead) {
    e.respawnT -= dt;
    if (e.respawnT <= 0) respawn(e);
    return;
  }
  if (e.grabbed) { moveBody(world.level, e, dt); return; }
  e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall);
  if (e.stunT > 0 || !e.grounded) e.vx = approach(e.vx, 0, (e.grounded ? ENEMY.groundFriction : ENEMY.airFriction) * dt);
  else patrol(world, e, dt);
  moveBody(world.level, e, dt);
  if (world.level.isBelowWorld(e.y)) Object.assign(e, { x: e.spawnX, y: e.spawnY, vx: 0, vy: 0 });
}

function drawTurretAim(g, world, e) {
  const c = center(e), d = turretAim(world, e);
  const warn = e.fireT < TURRET.telegraph && world.turretsOn !== false && e.stunT <= 0;
  g.fillStyle = warn ? '#ff5fa0' : 'rgba(255,95,160,0.45)';
  const len = warn ? 16 : 9;
  for (let i = 7; i < len; i += 2) g.fillRect(Math.round(c.x + d.x * i), Math.round(c.y + d.y * i), 1, 1);
}

// One reused offscreen scratch for the hit-flash silhouette: the foe is rendered into it a
// second time (drawing is deterministic and side-effect free), the copy is filled milk with
// source-in so only the drawn pixels remain, and it is composited over the foe. That flashes
// the ACTUAL silhouette of every kind — baked sprites, custom drawings and procedural bespoke
// cast actors alike — for the ~0.12 s a flash lasts, and costs nothing the rest of the time.
let flashScratch = null;
function scratchCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  try {
    if (!flashScratch) {
      flashScratch = makeCanvas(w, h);
      flashScratch.g = flashScratch.getContext('2d');
    }
    if (!flashScratch.g) return null;
    if (flashScratch.width !== w || flashScratch.height !== h) { flashScratch.width = w; flashScratch.height = h; }
    return flashScratch;
  } catch { return null; }
}

function drawHitSilhouette(g, draw, e) {
  if (!g || typeof g.drawImage !== 'function') return;
  // Generous bounds around the hitbox: bespoke actors draw well outside it (the Censer Warden's
  // sprite is 104x88 on a 26x38 body), telegraphs and trails included.
  const padX = Math.max(56, Math.ceil(e.w)), topPad = Math.max(80, Math.ceil(e.h)), botPad = 16;
  const W = Math.ceil(e.w + padX * 2), H = Math.ceil(e.h + topPad + botPad);
  const ox = Math.floor(e.x - padX), oy = Math.floor(e.y - topPad);
  const cv = scratchCanvas(W, H);
  if (!cv) return;
  const sg = cv.g;
  try {
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.globalCompositeOperation = 'source-over';
    sg.clearRect(0, 0, W, H);
    sg.imageSmoothingEnabled = false;
    sg.save();
    sg.translate(-ox, -oy);
    draw(sg);
    sg.restore();
    sg.globalCompositeOperation = 'source-in'; // keep only the drawn pixels, fill them milk
    sg.fillStyle = HIT_FLASH_COLOR;
    sg.fillRect(0, 0, W, H);
    sg.globalCompositeOperation = 'source-over';
    g.drawImage(cv, ox, oy);
  } catch { /* the foe itself is already drawn; a failed copy just skips the flash */ }
}

// The compact damaged HP bar (enemyShowsHpBar): ink border, dark track, fire for the hp that
// remains and milk for the chunk just lost (hpGhost drains to hp in updateEnemy).
function drawDamagedHpBar(g, e, shakeX) {
  const max = foeMaxHp(e), iw = HP_BAR_W - 2;
  const x = Math.round(e.x + e.w / 2 + shakeX) - Math.floor(HP_BAR_W / 2);
  // Above the drawn sprite, not just the hitbox: bespoke actors tower over their bodies
  // (the Censer Warden's sprite reaches ~50 px past its hitbox top), so lift the bar by a
  // hitbox-scaled overshoot instead of stamping it across the foe's head.
  const over = Math.min(52, Math.round(e.h * 1.1));
  const y = Math.round(e.y) - over - HP_BAR_H - 2;
  const frac = v => Math.max(0, Math.min(1, v / max));
  g.fillStyle = ink;
  g.fillRect(x, y, HP_BAR_W, HP_BAR_H);
  g.fillStyle = '#0d0a12';
  g.fillRect(x + 1, y + 1, iw, HP_BAR_H - 2);
  const ghostW = Math.round(iw * frac(e.hpGhost ?? e.hp));
  if (ghostW > 0) { g.fillStyle = HIT_FLASH_COLOR; g.fillRect(x + 1, y + 1, ghostW, HP_BAR_H - 2); }
  const hpW = Math.max(e.hp > 0 ? 1 : 0, Math.round(iw * frac(e.hp)));
  if (hpW > 0) { g.fillStyle = fire; g.fillRect(x + 1, y + 1, hpW, HP_BAR_H - 2); }
}

export function renderEnemy(g, e, world) {
  const k = KINDS[e.kind];
  // A kind may draw its dead (a death, a regrow); presentation only, nothing else sees it.
  if (e.dead) { if (k.renderDead) k.renderDead(g, e, world); return; }
  const shakeX = enemyHitShake(e);
  const draw = (gg) => {
    // The recoil shudder is a draw offset only: e.x is nudged for this draw and put straight
    // back, so physics and AI never see it.
    if (!shakeX) { drawEnemyKind(gg, e, world, k); return; }
    const x0 = e.x;
    e.x += shakeX;
    try { drawEnemyKind(gg, e, world, k); } finally { e.x = x0; }
  };
  draw(g);
  if ((e.hitFlash || 0) > 0 && !ENV_OPTS.reduceFlashes) drawHitSilhouette(g, draw, e);
  if (enemyShowsHpBar(e)) drawDamagedHpBar(g, e, shakeX);
}

function drawEnemyKind(g, e, world, k) {
  if (k.render) { k.render(g, e, world); return; }
  if (k.art) {
    const img = ART[k.art][e.hurtT > 0 ? 1 : 0];
    const bob = k.bob ? Math.round(Math.sin(e.animT * 2.5) * 1) : 0;
    drawSprite(g, img, e.x + e.w / 2, e.y + e.h + (k.artBelow || 0) - img.height / 2 + bob);
    return;
  }
  if (e.kind === 'turret') {
    const warn = e.fireT < TURRET.telegraph && world && world.turretsOn !== false && e.stunT <= 0;
    const img = ART.enemy_turret[e.hurtT > 0 ? 2 : warn ? 1 : 0];
    drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2 + 1);
    if (world) drawTurretAim(g, world, e);
    return;
  }
  const img = e.hurtT > 0 ? ART.enemy_hurt[0] : frameOf('enemy_idle', e.animT, 2);
  const flip = e.vx > 1 ? false : e.vx < -1 ? true : e.dir < 0;
  drawSprite(g, img, e.x + e.w / 2, e.y + e.h - img.height / 2, { flip });
}
