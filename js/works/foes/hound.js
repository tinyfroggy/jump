// Moved unchanged from js/works/foes/extra.js.
import { ink, gold, fire } from '../../core/palette.js';
import { MOVE } from '../../config.js';
import { center, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { startNavJump, stepNavLeap, claimAttackToken, releaseAttackToken, updatePerception, utilityContext, pickUtilityAction, recordUtilityAction } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look, hits, hazardUnder, houndRoom, patrolStep, navStepFor } from './extra-common.js';

// --- the Bell Hound -----------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left; art reads exactly these):
//   watch    stands near its home, harmless; a player VISIBLE anywhere in line of sight across the
//            screen (EXTRA.hound.sight) engages it at once when a route exists (inside its leash, or a
//            platform-nav route inside its territory) — it never stands frozen at its post while you
//            are seen and reachable. Visible but truly unreachable (wide pit, spikes, sealing wall) it
//            prowls its platform and snarls at the edge (bark particles) instead of freezing. In stalk,
//            blocked from reaching you (ledge/wall/spikes or another elevation) it paces the whole
//            platform (patrol latch) and likewise snarls.
//   stalk    faces you and closes the distance on the floor (leaping steps/gaps and dropping via the
//            nav graph when walking is blocked), never off a ledge or into a wall. Every other stalk
//            (deterministic cycle) it feints at mid range — a .55 s retreat — before committing, so the
//            duel is not one fixed loop. With you airborne it holds at the edge of striking range and
//            waits for your landing (it never charges empty air). Closer than .atkMin it backs away
//            (if there is floor; pinned for .4 s it crouches anyway). In range ({atkMin..atkMax}), you
//            standing (grounded for .12 s), level, in sight, floor ahead for the rush, after .45 s and
//            its cooldown -> crouch. You gone (alert memory drained + `lostFor`), or out of .lose -> watch.
//   crouch   .55 s, frozen, facing locked toward you (the telegraph). Harmless.
//   rush     a short grounded burst: .rush px at .rushSpeed. Ends at the length (then it SKIDS into
//            recovery), a wall, or before a ledge or hazard -> recover. The ONLY state whose contact hurts.
//   recover  .85 s, harmless and open: the skid decays first, then it stands exposed; then stalk with a cooldown.
// A Hook-drop stun cancels a crouch (-> stalk, cooldown) or a rush (-> recover); the Hook reeling it does
// the same and moves it only by the Hook. Landed hits do not (4 HP: poise). While stunned or grabbed it never hurts.
function houndTo(e, state) { e.state = state; e.t = 0; }
// Entering stalk starts a new duel cycle: every other cycle gets one mid-range feint.
function houndStalk(e) { houndTo(e, 'stalk'); e.cycle = (e.cycle || 0) + 1; e.feintT = 0; e.feintCool = 0; }
registerEnemyKind('wk_hound', {
  w: EXTRA.hound.w, h: EXTRA.hound.h, hp: EXTRA.hound.hp, anchored: false,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.lostT = 0; e.pinT = 0; e.landT = 0; e.rushD = 0; e.pdir = -1;
    e.cycle = 0; e.feintT = 0; e.feintCool = 0; e.barkT = 0; e._navEngaged = false;
    e._navLeap = null; e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const K = EXTRA.hound, p = world.player, c = center(e), pc = center(p);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    e.barkT = Math.max(0, (e.barkT || 0) - dt);
    e.landT = p.grounded ? e.landT + dt : 0;
    const grav = () => { e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall); };
    // Reeled in by the Hook: only the Hook moves it. An attack in progress is called off.
    if (e.grabbed) {
      e._navLeap = null;
      if (e.state === 'rush') houndTo(e, 'recover'); else if (e.state === 'crouch') { houndTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    // Stunned (a Hook drop; landed hits no longer stun this 4-HP foe: poise): nothing it does
    // can hurt, and a started attack is called off.
    if (e.stunT > 0) {
      e._navLeap = null;
      if (e.state === 'rush') houndTo(e, 'recover'); else if (e.state === 'crouch') { houndTo(e, 'stalk'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 700 * dt); grav();
      moveBody(world.level, e, dt);
      return;
    }
    // Mid nav-leap/drop (platform graph): ride the validated arc to its landing.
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
    const aware = dist < K.sight + 40 && los; // on-screen presence: prowl even just beyond striking sight
    const perc = updatePerception(world, e, dt, K.sight); // alert memory: pursuit point when sight briefly breaks
    const tgtX = gapSeen ? pc.x : perc.x, tgtY = gapSeen ? pc.y : perc.y;
    // The unreachable-edge snarl: a visible tell (gold/fire particles + a short chirp) while it
    // paces an edge it cannot cross, instead of freezing silently at the ledge.
    const snarl = () => {
      e.barkT = K.bark;
      play('enemyCharge', { e, dur: 0.18 });
      for (let i = 0; i < 4; i++) world.effects.particle(c.x + face * 16, c.y - 14, face * (36 + i * 16), -46 - (i % 2) * 26, 0.34, i % 2 ? fire : gold, 240);
    };
    // Walks `dir` at `speed` if the floor allows it and it stays inside its leash (else stands).
    // After a nav leap onto the player's ledge the leash widens to its home territory.
    const walk = (dir, speed) => {
      const homeD = c.x - e.homeX, lim = e._navEngaged ? K.territory : K.leash, out = Math.abs(homeD) >= lim && Math.sign(homeD) === dir;
      if (!e.grounded || out || houndRoom(world, e, dir, 6, 3) < 6) return false;
      e.vx = approach(e.vx, dir * speed, 700 * dt);
      return true;
    };
    if (e.state === 'watch') {
      // Whole-screen sight: a visible player engages it at once — near (inside its leash) straight
      // away, farther off when a platform-nav route exists inside its territory (the nav-engaged
      // leash then widens to that territory so it can actually cross the room after you).
      const navRoute = gapSeen && e.cool <= 0 ? navStepFor(world, e, K, pc.x, pc.y) : null;
      if (gapSeen && e.cool <= 0 && (Math.abs(pc.x - e.homeX) < K.leash + 60 || navRoute)) {
        houndStalk(e); e.lostT = 0; e.pinT = 0;
        if (navRoute) e._navEngaged = true;
      }
      else if (aware) {
        if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 700 * dt); // visible but unreachable: prowl the dais, never freeze
        if (e.grounded && (e.barkT || 0) <= 0) snarl();
      }
      else {
        const home = e.homeX - c.x;
        // Hazard escape before return-home: home itself may be inside the strip, and the ±4 px
        // deadband would otherwise oscillate against the escape walk forever (W4-1).
        if (hazardUnder(world, e)) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 700 * dt); }
        else if (Math.abs(home) > 4 && walk(Math.sign(home), 40)) e.dir = Math.sign(home);
        else { e.vx = approach(e.vx, 0, 700 * dt); if (seen && adx > 6) e.dir = face; }
      }
    } else if (e.state === 'stalk') {
      e.lostT = gapSeen || perc.alertT > 0 ? 0 : e.lostT + dt;
      if (dist > K.lose || e.lostT > K.lostFor) { houndTo(e, 'watch'); e.cool = K.cancelCool; e._navEngaged = false; }
      else {
        if (adx > 6) e.dir = face;
        let moved = false;
        // Mid-range feint (every other stalk cycle, deterministic): at striking distance from a
        // grounded player it gives ground for a beat — a circling feint — before committing to the
        // crouch. Still `stalk`, so the phase order is unchanged; the utility anti-repeat then
        // varies which stalk actually crouches on the first beat.
        e.feintT = Math.max(0, (e.feintT || 0) - dt);
        e.feintCool = Math.max(0, (e.feintCool || 0) - dt);
        if (e.feintT > 0) {
          moved = walk(-face, K.back * 0.85);
          if (!moved) e.feintT = 0; // backed onto a ledge: feint over, hunt properly
        } else if (level && seen && p.grounded && e.grounded && e.t >= K.stalkMin && e.cool <= 0 && e.feintCool <= 0
          && adx >= K.atkMin && adx <= K.atkMax + 130 && houndRoom(world, e, face, 6, 3) >= 6) {
          if ((e.cycle || 1) % 2 === 0) { e.feintT = K.feint; e.feintCool = K.feintCool; }
          else e.feintCool = 1.2; // this cycle commits at once; the next may feint
        }
        // Platform nav: walking to you is blocked (ledge/wall/another elevation) but a
        // validated step/gap/drop route exists inside territory — take it, with a crisp
        // arc, instead of pacing. Only against a grounded player (never chases empty air),
        // and the graph never offers hazard landings or hazard crossings.
        if (e.grounded && p.grounded && (gapSeen || perc.alertT > 0) && (!level || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2)) {
          const navStep = navStepFor(world, e, K, tgtX, tgtY);
          if (navStep && navStep.action !== 'walk') {
            if (startNavJump(world, e, navStep)) { e.dir = navStep.dir; e._navEngaged = true; moved = true; }
          } else if (navStep && navStep.edge && navStep.action === 'walk' && navStep.dir === face) {
            moved = walk(face, K.speed);
          }
        }
        // Patrol latch: while you are unreachable by walking (ledge/wall/spikes between us, or
        // another elevation), pace the WHOLE platform instead of jittering at the edge. The latch
        // releases after the far-bound turn (e.paced) to try a real advance again. Point-blank on
        // its own floor and the runway backoff below keep their pinned-crouch paths untouched.
        if (e.pacing && e.paced) { e.pacing = false; e.paced = false; }
        if (e.pacing) moved = patrolStep(e, walk, K.speed, face);
        if (!moved && adx > K.atkMax) moved = level && walk(face, K.speed);
        else if (!moved && adx < K.atkMin) {
          moved = walk(-face, K.back);
          e.pinT += dt; // point-blank pressure: hugging me builds toward the crouch even while I back off cleanly
          if (moved) e.pacing = false;
        } else if (!moved && level && seen && p.grounded && houndRoom(world, e, face, K.safe) < K.safe) {
          // In range but with too little floor toward you for a rush (you stand near a ledge): back off
          // for the runway while it can, rather than stopping short of it forever. Never when you are airborne.
          moved = walk(-face, K.back);
        }
        if (!moved && (!level || adx > K.atkMax || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2)) { e.pacing = true; e.paced = false; moved = patrolStep(e, walk, K.speed, face); }
        if (adx >= K.atkMin) e.pinT = Math.max(0, e.pinT - dt);
        if (!moved) e.vx = approach(e.vx, 0, 700 * dt);
        if (e.pacing && e.grounded && (gapSeen || aware) && (e.barkT || 0) <= 0) snarl(); // unreachable edge: pace and snarl, never a statue
        const pinned = adx < K.atkMin && e.pinT >= K.cornered;
        const inBand = adx >= K.atkMin && adx <= K.atkMax;
        if (e.t >= K.stalkMin && e.cool <= 0 && (e.feintT || 0) <= 0 && seen && e.landT >= K.landed && e.grounded && (inBand || pinned)
          && houndRoom(world, e, face, K.safe) >= K.safe) {
          e.dir = face;
          // Utility pick + attack token: a lone hound always crouches at once; in a crowd
          // the room coordinator hands the melee slots out fairly.
          const ctx = utilityContext(world, e, { atkMin: K.atkMin, atkMax: K.atkMax, los: true, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', minD: K.atkMin, maxD: K.atkMax },
            { action: 'advance', canCross: true },
            { action: 'backoff' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, 'melee', K.crouch + K.rush + K.recover + 0.5)) {
              e.pinT = 0;
              houndTo(e, 'crouch');
              play('hookLatch', { e, dur: K.crouch });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'crouch') {
      e.vx = approach(e.vx, 0, 900 * dt); // brakes hard, facing locked
      if (e.t >= K.crouch) { houndTo(e, 'rush'); e.rushD = 0; play('rocketFire', { e }); }
    } else if (e.state === 'rush') {
      const left = K.rush - e.rushD, step = Math.min(K.rushSpeed * dt, left);
      // Stops before a ledge, a wall or a hazard rather than going over it.
      if (left <= 0.01 || houndRoom(world, e, e.dir, step + 1, step + 1) < step + 1) { e.vx = 0; houndTo(e, 'recover'); }
      else {
        e.vx = e.dir * step / dt; grav();
        const bx = e.x;
        moveBody(world.level, e, dt);
        e.rushD += Math.abs(e.x - bx);
        if (e.hitX) { e.vx = 0; houndTo(e, 'recover'); }
        else if (e.rushD >= K.rush - 0.01) houndTo(e, 'recover'); // full-length rush: keep the speed — recover skids it out
        return;
      }
    } else if (e.state === 'recover') {
      // The skid: a full rush carries its speed into recovery and slides out over ~0.4 s (the
      // punish window) — but never off a ledge/hazard or into a wall: no floor ahead kills the slide.
      if (e.vx !== 0 && houndRoom(world, e, Math.sign(e.vx) || e.dir, 6, 3) < 6) e.vx = 0;
      e.vx = approach(e.vx, 0, 650 * dt);
      if (e.t >= K.recover) { houndStalk(e); e.cool = K.cool; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    grav();
    moveBody(world.level, e, dt);
    if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = Infinity; }
  },
  ...look('wk_hound', 'wk_salvager', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 6) % 2)),
  onDeath(world, e) { burst(world, e, ['#c9b9ae', gold, '#7a4a2a', ink], 14); play('hurt', { e, ev: 'death' }); },
});
