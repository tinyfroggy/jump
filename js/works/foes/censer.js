// Moved unchanged from js/works/foes/extra.js.
import { fire } from '../../core/palette.js';
import { MOVE } from '../../config.js';
import { center, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { claimAttackToken, releaseAttackToken, updatePerception, utilityContext, pickUtilityAction, recordUtilityAction } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look, hits, hazardUnder, houndRoom, patrolStep } from './extra-common.js';

// --- the Censer Warden --------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left; art reads exactly these):
//   watch    stands near its home, harmless; a merely visible player (any elevation) makes it
//            patrol. Sees you (EXTRA.censer.sight, line of sight, you inside its leash) -> stalk,
//            where a gap it cannot cross means pacing + ember-orbs across it (gapBand), never frozen.
//   stalk    paces on solid floor (never off a ledge, into a wall or past its leash) to hold mid-range
//            ({atkMin..atkMax}). Closer than atkMin it backs away, but being hugged point-blank for
//            .45 s commits it to the windup anyway (pinT is pressure time, not blocked time).
//            After .stalkMin and cooldown, grounded and in sight -> windup (locks e.dir).
//   windup   .65 s, frozen, facing locked (never retargeted). Harmless. A Hook or a Hook-drop stun
//            cancels -> stalk; landed hits do not (5 HP: poise, js/entities/enemy.js).
//   swing    .30 s, committed forward sweep: on entry fires two deflectable ember orbs (low forward +
//            high angled) if the muzzle is clear of rock. Contact hurts ONLY during swing.
//   recover  1.0 s, slumped and harmless -> stalk with cooldown.
const censerTo = (e, state) => { e.state = state; e.t = 0; };
function censerFire(world, e) {
  const K = EXTRA.censer, lv = world.level;
  const cx = e.x + e.w / 2, bottom = e.y + e.h;
  const clear = (y) => {
    for (let d = 0; d <= e.w / 2 + K.muzzle; d += 2) if (lv.isSolidAt(cx + e.dir * d, y)) return false;
    return true;
  };
  const yLow = bottom - K.lowY;
  if (clear(yLow)) fireHostile(world, e, cx + e.dir * (e.w / 2 + 2), yLow, e.dir * K.speedLow, 0, K.life);
  const yHigh = bottom - K.highY;
  if (clear(yHigh)) fireHostile(world, e, cx + e.dir * (e.w / 2 + 1), yHigh, e.dir * K.speedHighX, K.speedHighY, K.life);
}
registerEnemyKind('wk_censer', {
  w: EXTRA.censer.w, h: EXTRA.censer.h, hp: EXTRA.censer.hp, anchored: false,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.lostT = 0; e.pinT = 0; e.pdir = -1;
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const K = EXTRA.censer, p = world.player, c = center(e), pc = center(p);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    const grav = () => { e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall); };
    if (e.grabbed) {
      if (e.state === 'swing') censerTo(e, 'recover');
      else if (e.state === 'windup') { censerTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'swing') censerTo(e, 'recover');
      else if (e.state === 'windup') { censerTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 700 * dt); grav();
      moveBody(world.level, e, dt);
      return;
    }
    const dx = pc.x - c.x, adx = Math.abs(dx), face = dx >= 0 ? 1 : -1;
    const dist = Math.hypot(dx, pc.y - c.y), level = Math.abs(pc.y - c.y) <= K.band;
    const los = lineOfSight(world, c, pc);
    const seen = dist < K.sight && level && los;
    const gapSeen = dist < K.sight && los; // in sight at any elevation (across a pit, above, below)
    const aware = dist < K.sight + 40 && los; // on-screen presence: patrol even just beyond striking sight
    const perc = updatePerception(world, e, dt, K.sight); // alert memory when sight briefly breaks
    const walk = (dir, speed) => {
      const homeD = c.x - e.homeX, out = Math.abs(homeD) >= K.leash && Math.sign(homeD) === dir;
      if (!e.grounded || out || houndRoom(world, e, dir, 6, 3) < 6) return false;
      e.vx = approach(e.vx, dir * speed, 600 * dt);
      return true;
    };
    if (e.state === 'watch') {
      if (gapSeen && e.cool <= 0 && Math.abs(pc.x - e.homeX) < K.leash + 60) { censerTo(e, 'stalk'); e.lostT = 0; e.pinT = 0; }
      else if (aware) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 700 * dt); } // visible across a gap: patrol, never freeze at the edge
      else {
        const home = e.homeX - c.x;
        // Hazard escape before return-home, as on the Hound (W4-1).
        if (hazardUnder(world, e)) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 700 * dt); }
        else if (Math.abs(home) > 4 && walk(Math.sign(home), 34)) e.dir = Math.sign(home);
        else { e.vx = approach(e.vx, 0, 700 * dt); if (seen && adx > 6) e.dir = face; }
      }
    } else if (e.state === 'stalk') {
      e.lostT = gapSeen || perc.alertT > 0 ? 0 : e.lostT + dt;
      if (dist > K.lose || e.lostT > K.lostFor) { censerTo(e, 'watch'); e.cool = K.cancelCool; }
      else {
        if (adx > 6) e.dir = face;
        const blockedAhead = !level || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2; // floor breaks before reaching them
        const gapBand = gapSeen && blockedAhead && adx >= K.atkMin && adx <= K.gapMax;
        let moved = false;
        // Patrol latch (see the Hound): pace the whole platform while the player is unreachable
        // by walking, and swing ember orbs across the gap (gapBand) instead of freezing.
        if (e.pacing && e.paced) { e.pacing = false; e.paced = false; }
        if (e.pacing) moved = patrolStep(e, walk, K.speed, face);
        if (!moved && adx > K.atkMax) moved = level && walk(face, K.speed);
        else if (!moved && adx < K.atkMin) {
          moved = walk(-face, K.back);
          e.pinT += dt; // point-blank pressure: hugging me builds toward the swing even while I back off cleanly
          if (moved) e.pacing = false;
        }
        if (!moved && (!level || adx > K.atkMax || gapBand)) { e.pacing = true; e.paced = false; moved = patrolStep(e, walk, K.speed, face); }
        if (adx >= K.atkMin) e.pinT = Math.max(0, e.pinT - dt);
        if (!moved) e.vx = approach(e.vx, 0, 700 * dt);
        const pinned = adx < K.atkMin && e.pinT >= K.cornered;
        const inBand = adx >= K.atkMin && adx <= K.atkMax;
        if (e.t >= K.stalkMin && e.cool <= 0 && gapSeen && e.grounded && (inBand || pinned || gapBand)) {
          e.dir = face;
          // Utility pick + attack token (ranged across a gap, melee in hand): adapt to
          // distance/airborne/gap state instead of swinging on a fixed loop.
          const ctx = utilityContext(world, e, { atkMin: K.atkMin, atkMax: K.atkMax, los: true, acrossGap: gapBand, gapBand, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: gapBand, minD: K.atkMin, maxD: gapBand ? K.gapMax : K.atkMax },
            { action: 'advance' },
            { action: 'backoff' },
            { action: 'patrol' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, gapBand ? 'ranged' : 'melee', K.windup + K.swing + K.recover + 0.5)) {
              e.pinT = 0;
              censerTo(e, 'windup');
              play('enemyCharge', { e, dur: K.windup });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'windup') {
      e.vx = approach(e.vx, 0, 900 * dt);
      if (e.t >= K.windup) {
        censerTo(e, 'swing');
        censerFire(world, e);
        play('rocketFire', { e });
      }
    } else if (e.state === 'swing') {
      if (houndRoom(world, e, e.dir, 6, 3) >= 6) e.vx = approach(e.vx, e.dir * 52, 800 * dt);
      else e.vx = 0;
      if (e.t >= K.swing) { e.vx = 0; censerTo(e, 'recover'); }
    } else if (e.state === 'recover') {
      e.vx = approach(e.vx, 0, 900 * dt);
      if (e.t >= K.recover) { censerTo(e, 'stalk'); e.cool = K.cool; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    grav();
    moveBody(world.level, e, dt);
    if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = Infinity; }
  },
  ...look('wk_censer', 'wk_choir', e => (e.hurtT > 0 ? 3 : e.state === 'windup' || e.state === 'swing' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#f0b64d', fire, '#688c82', '#130e22'], 16); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});
