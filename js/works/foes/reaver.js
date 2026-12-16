// Moved unchanged from js/works/foes/extra.js.
import { fire } from '../../core/palette.js';
import { MOVE } from '../../config.js';
import { center, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { startNavJump, stepNavLeap, claimAttackToken, releaseAttackToken, updatePerception, utilityContext, pickUtilityAction, recordUtilityAction } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look, hits, hazardUnder, houndRoom, patrolStep, navStepFor } from './extra-common.js';

// --- the Ink Reaver (District C — The Registry) -------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left; art reads exactly these):
//   watch    stands tall on its archive dais, harmless. Sees you (EXTRA.reaver.sight, band, LOS) -> stalk.
//   stalk    strides rapidly on solid floor (never off a ledge or past leash) to hold mid-range
//            ({atkMin..atkMax}). Closer than atkMin it backsteps fast, but being hugged point-blank
//            (pinT pressure) commits it to the poise anyway. After .stalkMin and cooldown, grounded
//            and in sight -> poise (locks e.dir).
//   poise    0.55 s, smoothly brakes, facing locked (never retargets). Harmless. A Hook or a Hook-drop
//            stun cancels -> stalk; landed hits do not (6 HP: poise).
//   cleave   0.26 s, lunges forward along solid floor (contact hurts ONLY during cleave) while launching
//            two staggered deflectable Ink-Crescent waves: low horizontal at t=0.00 s, rising diagonal at t=0.10 s.
//   recover  0.68 s, glaive jammed in the floor, harmless -> stalk with cooldown.
const reaverTo = (e, state) => { e.state = state; e.t = 0; };
function reaverFire(world, e, high) {
  const K = EXTRA.reaver, lv = world.level;
  const cx = e.x + e.w / 2, bottom = e.y + e.h;
  const y = bottom - (high ? 22 : 12);
  for (let d = 0; d <= e.w / 2 + K.muzzle; d += 2) if (lv.isSolidAt(cx + e.dir * d, y)) return;
  const mx = cx + e.dir * (e.w / 2 + 4);
  const a = high ? (e.dir > 0 ? -K.highAng : Math.PI + K.highAng) : (e.dir > 0 ? 0 : Math.PI);
  const sp = high ? K.speedHigh : K.speedLow;
  fireHostile(world, e, mx, y, Math.cos(a) * sp, Math.sin(a) * sp, K.life, {
    sprite: 'wk_reaver_crescent',
    rotate: true,
    r: 6,
    high: !!high,
    trail: { back: '#0e141fcc', core: high ? '#e5ac47' : '#c4ebd2', len: high ? 28 : 32 },
    burstColors: ['#c4ebd2', '#e5ac47', fire, '#538b7d'],
  });
  const cols = high ? ['#e5ac47', fire, '#c4ebd2'] : ['#c4ebd2', '#83bca0', '#e5ac47'];
  for (let k = 0; k < 6; k++) {
    const ka = a + (k - 2.5) * 0.38;
    const ks = 55 + (k % 3) * 28;
    world.effects.particle(mx, y, Math.cos(ka) * ks, Math.sin(ka) * ks, 0.24, cols[k % cols.length], 0);
  }
  if (!high) {
    play('rocketFire', { e });
    world.effects.addShake(1.5);
  }
}
registerEnemyKind('wk_reaver', {
  w: EXTRA.reaver.w, h: EXTRA.reaver.h, hp: EXTRA.reaver.hp, anchored: false,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.lostT = 0; e.pinT = 0; e.firedHigh = false; e.pdir = -1;
    e._navLeap = null; e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const K = EXTRA.reaver, p = world.player, c = center(e), pc = center(p);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    const grav = () => { e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall); };
    if (e.grabbed) {
      e._navLeap = null;
      if (e.state === 'cleave') reaverTo(e, 'recover');
      else if (e.state === 'poise') { reaverTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      e._navLeap = null;
      if (e.state === 'cleave') reaverTo(e, 'recover');
      else if (e.state === 'poise') { reaverTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 720 * dt); grav();
      moveBody(world.level, e, dt);
      return;
    }
    // Mid nav-leap/drop (see the Hound): ride the validated arc.
    if (e._navLeap) {
      stepNavLeap(world, e, dt);
      if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = Infinity; }
      return;
    }
    const dx = pc.x - c.x, adx = Math.abs(dx), face = dx >= 0 ? 1 : -1;
    const dist = Math.hypot(dx, pc.y - c.y), level = Math.abs(pc.y - c.y) <= K.band;
    const los = lineOfSight(world, c, pc);
    const seen = dist < K.sight && level && los;
    const gapSeen = dist < K.sight && los; // in sight at any elevation (across a pit, above, below)
    const aware = dist < K.sight + 40 && los; // on-screen presence: patrol even just beyond striking sight
    const perc = updatePerception(world, e, dt, K.sight);
    const tgtX = gapSeen ? pc.x : perc.x, tgtY = gapSeen ? pc.y : perc.y;
    const walk = (dir, speed, accel = 760) => {
      const homeD = c.x - e.homeX, lim = e._navEngaged ? K.territory : K.leash, out = Math.abs(homeD) >= lim && Math.sign(homeD) === dir;
      if (!e.grounded || out || houndRoom(world, e, dir, 6, 3) < 6) return false;
      e.vx = approach(e.vx, dir * speed, accel * dt);
      return true;
    };
    if (e.state === 'watch') {
      if (gapSeen && e.cool <= 0 && Math.abs(pc.x - e.homeX) < K.leash + 72) { reaverTo(e, 'stalk'); e.lostT = 0; e.pinT = 0; }
      else if (aware) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 720 * dt); } // visible across a gap: patrol, never freeze at the edge
      else {
        const home = e.homeX - c.x;
        // Hazard escape before return-home, as on the Hound (W4-1).
        if (hazardUnder(world, e)) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 720 * dt); }
        else if (Math.abs(home) > 4 && walk(Math.sign(home), 48)) e.dir = Math.sign(home);
        else { e.vx = approach(e.vx, 0, 720 * dt); if (seen && adx > 6) e.dir = face; }
      }
    } else if (e.state === 'stalk') {
      e.lostT = gapSeen || perc.alertT > 0 ? 0 : e.lostT + dt;
      if (dist > K.lose || e.lostT > K.lostFor) { reaverTo(e, 'watch'); e.cool = K.cancelCool; e._navEngaged = false; }
      else {
        if (adx > 6) e.dir = face;
        const blockedAhead = !level || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2; // floor breaks before reaching them
        const gapBand = gapSeen && blockedAhead && adx >= K.atkMin && adx <= K.gapMax;
        let moved = false;
        // Platform nav (small hops only for this heavy): step/gap/drop to a grounded
        // player when walking is blocked; across wider gaps it keeps its gap pressure.
        if (blockedAhead && e.grounded && p.grounded && (gapSeen || perc.alertT > 0)) {
          const navStep = navStepFor(world, e, K, tgtX, tgtY);
          if (navStep && navStep.action !== 'walk') {
            if (startNavJump(world, e, navStep)) { e.dir = navStep.dir; e._navEngaged = true; moved = true; }
          } else if (navStep && navStep.edge && navStep.action === 'walk' && navStep.dir === face) {
            moved = walk(face, K.speed);
          }
        }
        // Patrol latch (see the Hound): pace the whole platform while unreachable by walking, and
        // launch the cleave's Ink-Crescent waves across the gap (gapBand), never frozen.
        if (e.pacing && e.paced) { e.pacing = false; e.paced = false; }
        if (e.pacing) moved = patrolStep(e, walk, K.speed, face);
        if (!moved && adx > K.atkMax) moved = level && walk(face, K.speed);
        else if (!moved && adx < K.atkMin) {
          moved = walk(-face, K.back, 980);
          e.pinT += dt; // point-blank pressure: hugging me builds toward the poise even while I back off cleanly
          if (moved) e.pacing = false;
        }
        if (!moved && (!level || adx > K.atkMax || gapBand)) { e.pacing = true; e.paced = false; moved = patrolStep(e, walk, K.speed, face); }
        if (adx >= K.atkMin) e.pinT = Math.max(0, e.pinT - dt);
        if (!moved) e.vx = approach(e.vx, 0, 760 * dt);
        const pinned = adx < K.atkMin && e.pinT >= K.cornered;
        const inBand = adx >= K.atkMin && adx <= K.atkMax;
        if (e.t >= K.stalkMin && e.cool <= 0 && gapSeen && e.grounded && (inBand || pinned || gapBand)) {
          e.dir = face;
          const ctx = utilityContext(world, e, { atkMin: K.atkMin, atkMax: K.atkMax, los: true, acrossGap: gapBand, gapBand, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: gapBand, antiAir: true, minD: K.atkMin, maxD: gapBand ? K.gapMax : K.atkMax },
            { action: 'advance' },
            { action: 'backoff' },
            { action: 'patrol' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, gapBand ? 'ranged' : 'melee', K.poise + K.cleave + K.recover + 0.5)) {
              e.pinT = 0; e.firedHigh = false;
              reaverTo(e, 'poise');
              play('enemyCharge', { e, dur: K.poise });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'poise') {
      e.vx = approach(e.vx, 0, 520 * dt);
      if (e.t >= K.poise) {
        reaverTo(e, 'cleave');
        reaverFire(world, e, false);
      }
    } else if (e.state === 'cleave') {
      if (!e.firedHigh && e.t >= 0.10) {
        e.firedHigh = true;
        reaverFire(world, e, true);
      }
      if (houndRoom(world, e, e.dir, 6, 3) >= 6) e.vx = approach(e.vx, e.dir * K.lungeSpeed, 1400 * dt);
      else e.vx = 0;
      if (e.t >= K.cleave) { e.vx = 0; reaverTo(e, 'recover'); }
    } else if (e.state === 'recover') {
      e.vx = approach(e.vx, 0, 880 * dt);
      if (e.t >= K.recover) { reaverTo(e, 'stalk'); e.cool = K.cool; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    grav();
    moveBody(world.level, e, dt);
    if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = Infinity; }
  },
  ...look('wk_reaver', 'wk_choir', e => (e.hurtT > 0 ? 3 : e.state === 'poise' || e.state === 'cleave' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#c4ebd2', '#83bca0', '#e5ac47', '#182433'], 18); play('hurt', { e, ev: 'death' }); world.effects.addShake(2); },
});
