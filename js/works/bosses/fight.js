// The Unending Works: the fight runner for editor-made bosses (js/works/custom/custom.js foes with
// `boss: true` and a `fight` plan). A small timeline state machine on the foe entity itself: it
// steps the phase's moves in order, over and over, pauses between them, and switches phase when
// the boss's health falls past the phase's `from` fraction. Every move is built from attack code
// the game already has (see ./boss-moves.js for the list): aimed orbs via fireHostile (the Eye,
// the Examiner's volley and ring), the Piston's windup-and-charge, a leap-and-slam like the
// Examiner's dive and the Counterweight's crush, falling orbs like the Registrar's curtain, and
// the Tracker's pursuit. A custom boss with no `fight` never comes here: js/works/foes/roles.js keeps
// its borrowed base behaviour exactly as shipped.
//
// The runner owns the foe's movement while a fight runs (ground bodies get gravity, flying ones
// hover), so a boss does not also run its base AI. A grabbed or stunned boss holds still and the
// timeline pauses, like the sentry and charger do. On a phase change the boss's own shots are
// dropped and the step counter restarts, as the shipped bosses do.
import { MOVE, TILE } from '../../config.js';
import { T as TILES } from '../../chapter/room-level.js';
import { approach, center, norm, rand } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { enemyKindDef } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { playerHurtBoxes, hurtBoxes, boxesOverlap } from '../../entities/hitboxes.js';
import { moveBody } from '../../world/physics.js';
import { BOSS_MOVES, BOSS_FIGHT_LIMITS } from './moves.js';

export { BOSS_MOVES };

// Tuned from the code each move borrows (js/chapter/enemies.js and js/chapter/boss.js numbers).
const TUNE = {
  tele: 0.5, // warning before a shot move (the sentry telegraphs for 0.5 s)
  shotGap: 0.35, orbSpeed: 135, orbLife: 4, // the Examiner's volley
  ringSpeed: 105, // the Examiner's phase-3 ring
  chargeWindup: 0.55, chargeSpeed: 230, chargeMax: 1.8, chargeAirMax: 1.2, // the Piston charger
  slamTele: 0.5, slamJumpV: -470, slamAirMax: 2.2, diveSpeed: 360, // the Examiner's dive
  huntGround: 95, huntAir: 85, // faster than the Tracker's cruise, slower than a charge
  rainGap: 0.18, rainSpeed: 95, rainAbove: 150, rainStep: 36,
};

// --- the plan, cleaned up -----------------------------------------------------------------------
// A fight from editor data, or null when there is nothing usable (the caller then leaves the foe
// on its base behaviour). Unknown moves become a short rest, wild numbers are clamped into the
// catalogue's ranges, and phases are kept highest-health first, so a hand-edited plan can never
// crash the runner.
export function sanitizeFight(fight) {
  if (!fight || typeof fight !== 'object' || !Array.isArray(fight.phases)) return null;
  const phases = [];
  for (const p of fight.phases.slice(0, BOSS_FIGHT_LIMITS.maxPhases)) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.moves) || !p.moves.length) continue;
    const moves = p.moves.slice(0, BOSS_FIGHT_LIMITS.maxMoves).map(mv => {
      // Own-property lookup only: BOSS_MOVES['constructor'] etc. would otherwise inherit
      // Object.prototype names as if they were catalogue moves (with no pause/n defaults).
      const known = mv && Object.hasOwn(BOSS_MOVES, mv.move) ? mv.move : null;
      const spec = known ? BOSS_MOVES[known] : BOSS_MOVES.wait;
      const out = { move: known || 'wait' };
      if (spec.nLabel) {
        const n = spec.integer ? Math.round(+(mv?.n)) || spec.def : +(mv?.n);
        out.n = Math.max(spec.min, Math.min(spec.max, Number.isFinite(n) ? n : spec.def));
      }
      const wait = +((mv && mv.wait) ?? spec.pause);
      out.wait = Math.max(0, Math.min(BOSS_FIGHT_LIMITS.maxPause, Number.isFinite(wait) ? wait : spec.pause));
      return out;
    });
    const from = +p.from;
    phases.push({ from: Number.isFinite(from) ? Math.max(0, Math.min(1, from)) : phases.length ? 0.5 : 1, moves });
  }
  if (!phases.length) return null;
  phases.sort((a, b) => b.from - a.from);
  phases[0].from = 1;
  // Strictly decreasing starts, so each phase owns a slice of the health bar. A later phase
  // must also stay at/above the catalogue floor (minFrom): at or below it stepFight could
  // never reach the phase while the boss lives, so phases that no longer fit above the
  // floor are dropped instead of being clamped onto it.
  const kept = [phases[0]];
  for (let i = 1; i < phases.length; i++) {
    const from = Math.min(phases[i].from, kept[kept.length - 1].from - BOSS_FIGHT_LIMITS.minFrom);
    if (from < BOSS_FIGHT_LIMITS.minFrom) continue;
    phases[i].from = from;
    kept.push(phases[i]);
  }
  return { phases: kept };
}

export function createFightState(fight) {
  const st = { phase: 0, move: 0, mode: 'move', sub: 'tele', t: 0, shots: 0, shotT: 0, dir: 1, targetX: null, tele: 0 };
  startMove(st, fight.phases[0].moves[0]);
  return st;
}

// What the boss is doing right now (the editor preview and tests read this).
export function fightNow(e) {
  const st = e && e.fightSt, phases = e && e.fightPhases;
  if (!st || !phases) return null;
  const phase = phases.phases[st.phase], mv = phase && phase.moves[st.move % phase.moves.length];
  return { phase: st.phase, index: st.move, move: mv, kind: mv && mv.move, mode: st.mode, sub: st.sub };
}

function startMove(st, mv) {
  st.t = 0; st.shots = 0; st.shotT = 0; st.targetX = null;
  st.sub = mv.move === 'charge' ? 'windup' : mv.move === 'hunt' || mv.move === 'wait' ? 'go' : 'tele';
  st.tele = mv.move === 'charge' ? TUNE.chargeWindup : mv.move === 'slam' ? TUNE.slamTele : TUNE.tele;
}

function endMove(st, mv) {
  st.mode = 'pause'; st.sub = 'rest'; st.t = 0;
  st.pauseFor = Math.max(0, mv.wait || 0);
}

// --- movement helpers (the same shapes as js/chapter/enemies.js) --------------------------------
function physics(world, e, dt) {
  if (!e.air) e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall);
  moveBody(world.level, e, dt);
}

function hold(world, e, dt) {
  if (e.air) {
    e.vx = approach(e.vx, 0, 220 * dt);
    e.vy = approach(e.vy, Math.sin(e.animT * 2.2) * 8, 200 * dt);
  } else {
    e.vx = approach(e.vx, 0, 500 * dt);
  }
  physics(world, e, dt);
}

function floorAhead(world, e) {
  const lvl = world.level;
  if (!lvl.isSolidAt) return true;
  const ax = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
  const ay = e.y + e.h + 2;
  // A one-way plank is floor too (the same rule as enemies.js floorAt), or a boss standing
  // on planks reads a ledge under its front foot and can neither charge nor hunt.
  return lvl.isSolidAt(ax, ay)
    || !!(lvl.oneways && lvl.kindAt && lvl.kindAt(Math.floor(ax / TILE), Math.floor(ay / TILE)) === TILES.ONEWAY);
}

// A charging / diving / hunting boss hurts on touch, like the shipped bosses' hot parts
// (the Counterweight's weight, the Examiner's hands). Ordinary contact rules are untouched.
// Test the visible body (hurtBoxes), not the contact attack shapes: a pod-bodied boss is
// harmless on ordinary contact, but these moves must still hurt on touch.
function hotTouch(world, e, cause) {
  const p = world.player;
  if (!p || !world.damagePlayer) return;
  if (boxesOverlap(playerHurtBoxes(p, world), hurtBoxes(e, world), 0)) {
    world.damagePlayer(1, e.x + e.w / 2, e.y + e.h / 2, cause);
  }
}

function burstAt(world, x, y, n = 12) {
  const fx = world.effects;
  if (!fx || !fx.particle) return;
  for (let i = 0; i < n; i++) fx.particle(x, y, rand(-120, 120), rand(-150, 10), rand(0.3, 0.6), ['#ffca42', '#fffbd5', '#ff4c26'], 300);
}

function clearOwnShots(world, e) {
  if (!Array.isArray(world.hostiles)) return;
  for (const o of world.hostiles) if (o.owner === 'enemy' && o.source === e) o.dead = true;
  world.hostiles = world.hostiles.filter(o => !o.dead);
}

function fireAimed(world, e, speed) {
  const c = center(e), pc = center(world.player);
  const d = norm(pc.x - c.x, pc.y - c.y);
  const off = Math.max(e.w, e.h) / 2 + 2;
  fireHostile(world, e, c.x + d.x * off, c.y + d.y * off, d.x * speed, d.y * speed, TUNE.orbLife);
  play('enemyShot', { e });
  return d;
}

// --- the timeline -------------------------------------------------------------------------------
export function stepFight(world, e, dt) {
  const st = e.fightSt, plan = e.fightPhases;
  if (!st || !plan || e.dead) return false;
  if (e.grabbed) { moveBody(world.level, e, dt); return true; }
  const pc = center(world.player), c = center(e);

  // Phase from health: the boss is in the last phase whose start it has reached.
  const frac = e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 1;
  let target = 0;
  plan.phases.forEach((p, i) => { if (frac <= p.from + 1e-9) target = i; });
  if (target !== st.phase && target > st.phase) {
    st.phase = target; st.move = 0; st.mode = 'move';
    startMove(st, plan.phases[target].moves[0]);
    clearOwnShots(world, e);
    e.specialAt = e.animT || 0; // a tagged drawing's special run plays for the phase change (art-anim.js)
    play('portal', { e, ev: 'phase' });
    if (world.effects && world.effects.addShake) world.effects.addShake(4);
    burstAt(world, c.x, c.y, 18);
    const label = ((enemyKindDef(e.kind) || {}).label || 'BOSS').toUpperCase();
    if (world.works) world.works.banner = { title: `${label} · PHASE ${target + 1}`, sub: 'New moves!', t: 2, max: 2 };
  }

  const phase = plan.phases[st.phase];
  const mv = phase.moves[st.move % phase.moves.length];
  if (e.stunT > 0) { hold(world, e, dt); return true; } // the timeline waits out a stun
  st.t += dt;

  if (st.mode === 'pause') {
    hold(world, e, dt);
    if (st.t >= (st.pauseFor || 0)) {
      st.move = (st.move + 1) % phase.moves.length;
      st.mode = 'move';
      startMove(st, phase.moves[st.move]);
    }
    return true;
  }

  e.state = mv.move === 'charge' ? st.sub : undefined;
  const done = () => { endMove(st, mv); };

  switch (mv.move) {
    case 'wait': {
      hold(world, e, dt);
      if (st.t >= (mv.n ?? 1)) done();
      break;
    }
    case 'shoot': case 'fan': case 'ring': case 'rain': {
      hold(world, e, dt);
      if (st.sub === 'tele') {
        e.dir = pc.x >= c.x ? 1 : -1;
        if (st.t >= TUNE.tele) { st.sub = 'go'; st.t = 0; st.shotT = 0; play('enemyCharge', { e, kind: mv.move, dur: TUNE.tele }); }
        break;
      }
      const total = mv.n ?? 3;
      if (mv.move === 'shoot') {
        st.shotT -= dt;
        if (st.shots < total && st.shotT <= 0) { fireAimed(world, e, TUNE.orbSpeed); st.shots++; st.shotT = TUNE.shotGap; }
        if (st.shots >= total && st.t > st.shotT + total * 0 + 0.25 && st.shotT <= 0.1) done();
      } else if (mv.move === 'fan') {
        if (st.shots === 0) {
          const base = Math.atan2(pc.y - c.y, pc.x - c.x), off = Math.max(e.w, e.h) / 2 + 2;
          for (let i = 0; i < total; i++) {
            const a = base + (total === 1 ? 0 : -0.45 + 0.9 * i / (total - 1));
            fireHostile(world, e, c.x + Math.cos(a) * off, c.y + Math.sin(a) * off, Math.cos(a) * TUNE.orbSpeed, Math.sin(a) * TUNE.orbSpeed, TUNE.orbLife);
          }
          play('enemyShot', { e });
          st.shots = total;
        }
        if (st.t > 0.35) done();
      } else if (mv.move === 'ring') {
        if (st.shots === 0) {
          const off = st.phase * 0.7 + st.move * 0.3; // a new spin each phase, still no randoms
          for (let i = 0; i < total; i++) {
            const a = off + i / total * Math.PI * 2;
            fireHostile(world, e, c.x, c.y, Math.cos(a) * TUNE.ringSpeed, Math.sin(a) * TUNE.ringSpeed, TUNE.orbLife);
          }
          play('enemyShot', { e });
          st.shots = total;
        }
        if (st.t > 0.35) done();
      } else { // rain: orbs fall over the hero, like the Registrar's curtain made of shots
        st.shotT -= dt;
        if (st.shots < total && st.shotT <= 0) {
          const x = Math.max(12, Math.min((world.level.width || pc.x + 200) - 12, pc.x + (st.shots - (total - 1) / 2) * TUNE.rainStep));
          const y = Math.max(10, pc.y - TUNE.rainAbove);
          if (!world.level.isSolidAt || !world.level.isSolidAt(x, y)) {
            fireHostile(world, e, x, y, 0, TUNE.rainSpeed, 3);
            play('enemyShot', { e });
          }
          st.shots++; st.shotT = TUNE.rainGap;
        }
        if (st.shots >= total && st.shotT <= 0) done();
      }
      break;
    }
    case 'charge': {
      if (st.sub === 'windup') {
        st.dir = pc.x >= c.x ? 1 : -1;
        e.dir = st.dir;
        hold(world, e, dt);
        if (st.t >= TUNE.chargeWindup) { st.sub = 'go'; st.t = 0; st.dir = pc.x >= c.x ? 1 : -1; e.dir = st.dir; play('rocketFire', { e }); }
      } else {
        e.dir = st.dir;
        // Ledge checked BEFORE moving (and velocity zeroed): checking after the physics step
        // let a charge starting at the edge inch past it a frame at a time, cycle after cycle,
        // and keeping the speed into the pause skid carried it clean off (W2-2 pattern).
        const ledge = !e.air && !floorAhead(world, e);
        if (ledge) e.vx = 0;
        else {
          if (e.air) { e.vx = st.dir * (TUNE.chargeSpeed + 30); e.vy = approach(e.vy, 0, 400 * dt); }
          else e.vx = st.dir * TUNE.chargeSpeed;
          physics(world, e, dt);
          hotTouch(world, e, 'custom_charge');
        }
        if (e.hitX || ledge || st.t > (e.air ? TUNE.chargeAirMax : TUNE.chargeMax)) {
          if (e.hitX && world.effects && world.effects.addShake) world.effects.addShake(2);
          done();
        }
      }
      break;
    }
    case 'slam': {
      if (st.sub === 'tele') {
        st.targetX = pc.x;
        if (e.air) { // gather above the hero, like the Counterweight's crush tracking
          const tx = pc.x, ty = Math.max(30, pc.y - 120);
          e.vx = approach(e.vx, Math.max(-240, Math.min(240, (tx - c.x) * 4)), 900 * dt);
          e.vy = approach(e.vy, Math.max(-160, Math.min(200, (ty - c.y) * 4)), 900 * dt);
          e.dir = pc.x >= c.x ? 1 : -1;
          physics(world, e, dt);
        } else hold(world, e, dt);
        if (st.t >= TUNE.slamTele) {
          st.sub = e.air ? 'dive' : 'air'; st.t = 0;
          if (e.air) { e.vy = TUNE.diveSpeed; e.vx = Math.max(-180, Math.min(180, (st.targetX - c.x) * 2)); }
          else { e.vy = TUNE.slamJumpV; e.vx = Math.max(-290, Math.min(290, (st.targetX - c.x) * 1.15)); e.dir = e.vx >= 0 ? 1 : -1; }
          play('enemyCharge', { e, kind: 'slam', dur: TUNE.slamTele });
        }
      } else if (st.sub === 'air' || st.sub === 'dive') {
        physics(world, e, dt);
        hotTouch(world, e, 'custom_slam');
        if ((e.grounded && st.t > 0.15) || st.t > TUNE.slamAirMax) {
          if (world.effects && world.effects.addShake) world.effects.addShake(5);
          burstAt(world, c.x, e.y + e.h, 16);
          play('explosion', { e, ev: 'slam' });
          hotTouch(world, e, 'custom_slam');
          if (e.air) { st.sub = 'rise'; st.t = 0; }
          else done();
        }
      } else { // rise: a flying boss climbs back to where it started the fight
        const hx = e.spawnX + e.w / 2, hy = e.spawnY + e.h / 2;
        e.vx = approach(e.vx, Math.max(-130, Math.min(130, (hx - c.x) * 3)), 500 * dt);
        e.vy = approach(e.vy, Math.max(-130, Math.min(130, (hy - c.y) * 3)), 500 * dt);
        physics(world, e, dt);
        if (st.t > 1.4 || Math.hypot(hx - c.x, hy - c.y) < 8) done();
      }
      break;
    }
    case 'hunt': {
      const dur = mv.n ?? 2;
      if (e.air) {
        const d = norm(pc.x - c.x, pc.y - c.y);
        e.vx = approach(e.vx, d.x * TUNE.huntAir, 220 * dt);
        e.vy = approach(e.vy, d.y * TUNE.huntAir, 220 * dt);
        if (Math.abs(e.vx) > 2) e.dir = Math.sign(e.vx);
      } else {
        e.dir = pc.x >= c.x ? 1 : -1;
        e.vx = approach(e.vx, e.dir * TUNE.huntGround, 400 * dt);
        if (!floorAhead(world, e)) e.vx = 0;
      }
      physics(world, e, dt);
      hotTouch(world, e, 'custom_hunt');
      if (st.t >= dur) done();
      break;
    }
    default: {
      hold(world, e, dt);
      if (st.t >= 0.5) done();
      break;
    }
  }
  return true;
}
