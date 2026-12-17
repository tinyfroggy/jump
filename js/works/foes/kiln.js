// Moved unchanged from js/works/foes/extra.js.
import { fire } from '../../core/palette.js';
import { MOVE } from '../../config.js';
import { center, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { claimAttackToken, releaseAttackToken, updatePerception, leadTarget, utilityContext, pickUtilityAction, recordUtilityAction } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look, hazardUnder, houndRoom, patrolStep } from './extra-common.js';

// --- the Kiln Beetle (District A — The Intake) --------------------------------------------------
// e.state (e.t = seconds in state, e.dir = facing):
//   watch    dormant furnace-scarab on solid stone; harmless. Sees you -> scuttle.
//   scuttle  scuttles on solid floor (never off ledges) holding mortar range ({atkMin..atkMax}).
//   stoker   0.58 s, brakes & cranks split boiler carapace open, twin chimney plumes telegraph.
//   erupt    0.38 s, superheated shell hurts on contact; erupts 4 high-arching Molten Slag-Bombs
//            (grav: 320) symmetrically left & right like an artillery umbrella -> vent.
//   vent     0.72 s, boiler cracked open venting steam, harmless -> scuttle.
const kilnTo = (e, state) => { e.state = state; e.t = 0; };
function kilnErupt(world, e) {
  const K = EXTRA.kiln, lv = world.level, d = e.dir || 1;
  const cx = e.x + e.w / 2 + d * 6, topY = e.y - 4;
  // Predictive pressure (ai.js leadTarget): the whole fan leans a little along the
  // player's current motion, so a runner is pressured but the fan's shape is unchanged.
  const pc = center(world.player);
  const lt = leadTarget({ x: cx, y: topY }, world.player, 220, 0.28);
  const bias = Math.max(-22, Math.min(22, (lt.x - pc.x) * 0.18));
  // Solve each bomb's vx for a landing spot scaled to the player's distance (W7-2):
  // fixed velocities landed at ~104/+211/+335 px while the kiln holds at 159-165 px,
  // in the gap between bombs. Now the mid bomb lands on the player wherever in its
  // band they stand (near/far flank it), with the same high arcs as before.
  const dist = Math.max(55, Math.min(200, Math.abs(pc.x - cx)));
  const feetY = pc.y + world.player.h / 2;
  // Aim only at a roughly level player (its held band, or across a pit). A player far
  // above (e.g. arriving on A6's top plank) keeps the original fixed fan, whose arcs
  // pass under them: aiming up there would mortar an arrival inside the entry-fairness
  // window (tests/works/world/entry-fairness.test.mjs).
  const levelAim = Math.abs(pc.y - (e.y + e.h / 2)) <= K.band;
  const shots = [-210, -235, -255].map((vy, i) => {
    const disc = vy * vy + 2 * K.grav * (feetY - topY);
    const t = disc > 0 ? (-vy + Math.sqrt(disc)) / K.grav : 1.3;
    const target = dist * [0.72, 1, 1.32][i];
    const fixed = [95, 165, 235][i];
    return { vx: d * (levelAim ? target / t : fixed) + bias, vy };
  });
  for (const s of shots) {
    if (!lv.isSolidAt(cx, topY)) {
      fireHostile(world, e, cx, topY, s.vx, s.vy, K.life, {
        sprite: 'wk_kiln_slag',
        rotate: true,
        r: 6,
        grav: K.grav,
        trail: { back: '#140f23cc', core: fire, len: 26 },
        burstColors: [fire, '#ebac52', '#fff1be', '#a72a39'],
      });
    }
  }
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + d * (0.1 + (k / 9) * 0.9);
    const sp = 75 + (k % 3) * 35;
    world.effects.particle(cx, topY, Math.cos(a) * sp, Math.sin(a) * sp, 0.30, k % 2 ? fire : '#ffe28a', 260);
  }
  play('rocketFire', { e });
  world.effects.addShake(1.8);
}
registerEnemyKind('wk_kiln', {
  w: EXTRA.kiln.w, h: EXTRA.kiln.h, hp: EXTRA.kiln.hp, anchored: false,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.lostT = 0; e.pinT = 0; e.pdir = -1;
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const K = EXTRA.kiln, p = world.player, c = center(e), pc = center(p);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    const grav = () => { e.vy = Math.min(e.vy + MOVE.gravity * dt, MOVE.maxFall); };
    if (e.grabbed) {
      if (e.state === 'erupt') kilnTo(e, 'vent');
      else if (e.state === 'stoker') { kilnTo(e, 'scuttle'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'erupt') kilnTo(e, 'vent');
      else if (e.state === 'stoker') { kilnTo(e, 'scuttle'); e.cool = K.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 720 * dt); grav();
      moveBody(world.level, e, dt);
      return;
    }
    const dx = pc.x - c.x, adx = Math.abs(dx), face = dx >= 0 ? 1 : -1;
    const dist = Math.hypot(dx, pc.y - c.y), level = Math.abs(pc.y - c.y) <= K.band;
    const los = lineOfSight(world, c, pc);
    const seen = dist < K.sight && level && los;
    const gapSeen = dist < K.sight && los; // in sight at any elevation (across a pit, above, below)
    const aware = dist < K.sight + 40 && los; // on-screen presence: patrol even just beyond striking sight
    const perc = updatePerception(world, e, dt, K.sight);
    const walk = (dir, speed) => {
      const homeD = c.x - e.homeX, out = Math.abs(homeD) >= K.leash && Math.sign(homeD) === dir;
      if (!e.grounded || out || houndRoom(world, e, dir, 6, 3) < 6) return false;
      e.vx = approach(e.vx, dir * speed, 700 * dt);
      return true;
    };
    if (e.state === 'watch') {
      if (gapSeen && e.cool <= 0 && Math.abs(pc.x - e.homeX) < K.leash + 72) { kilnTo(e, 'scuttle'); e.lostT = 0; e.pinT = 0; }
      else if (aware) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 720 * dt); } // visible across a gap: patrol, never freeze at the edge
      else {
        const home = e.homeX - c.x;
        // Hazard escape before return-home, as on the Hound (W4-1).
        if (hazardUnder(world, e)) { if (!patrolStep(e, walk, K.prowl, face)) e.vx = approach(e.vx, 0, 720 * dt); }
        else if (Math.abs(home) > 4 && walk(Math.sign(home), 42)) e.dir = Math.sign(home);
        else { e.vx = approach(e.vx, 0, 720 * dt); if (seen && adx > 6) e.dir = face; }
      }
    } else if (e.state === 'scuttle') {
      e.lostT = gapSeen || perc.alertT > 0 ? 0 : e.lostT + dt;
      if (dist > K.lose || e.lostT > K.lostFor) { kilnTo(e, 'watch'); e.cool = K.cancelCool; }
      else {
        if (adx > 6) e.dir = face;
        const blockedAhead = !level || houndRoom(world, e, face, Math.ceil(adx) + 6, 4) < adx - 2; // floor breaks before reaching them
        const gapBand = gapSeen && blockedAhead && adx >= K.atkMin && adx <= K.gapMax;
        let moved = false;
        // Patrol latch (see the Hound): pace the whole platform while unreachable by walking, and
        // erupt slag bombs across the gap (gapBand) instead of freezing at the edge.
        if (e.pacing && e.paced) { e.pacing = false; e.paced = false; }
        if (e.pacing) moved = patrolStep(e, walk, K.speed, face);
        if (!moved && adx > K.atkMax) moved = level && walk(face, K.speed);
        else if (!moved && adx < K.atkMin) {
          moved = walk(-face, K.back);
          e.pinT += dt; // point-blank pressure: hugging me builds toward the stoker even while I back off cleanly
          if (moved) e.pacing = false;
        }
        if (!moved && (!level || adx > K.atkMax || gapBand)) { e.pacing = true; e.paced = false; moved = patrolStep(e, walk, K.speed, face); }
        if (adx >= K.atkMin) e.pinT = Math.max(0, e.pinT - dt);
        if (!moved) e.vx = approach(e.vx, 0, 720 * dt);
        const pinned = adx < K.atkMin && e.pinT >= K.cornered;
        const inBand = adx >= K.atkMin && adx <= K.atkMax;
        if (e.t >= K.scuttleMin && e.cool <= 0 && gapSeen && e.grounded && (inBand || pinned || gapBand)) {
          e.dir = face;
          const ctx = utilityContext(world, e, { atkMin: K.atkMin, atkMax: K.atkMax, los: true, acrossGap: gapBand, gapBand, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: true, minD: K.atkMin, maxD: gapBand ? K.gapMax : K.atkMax },
            { action: 'advance' },
            { action: 'backoff' },
            { action: 'patrol' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, 'ranged', K.stoker + K.erupt + K.vent + 0.5)) {
              e.pinT = 0;
              kilnTo(e, 'stoker');
              play('enemyCharge', { e, dur: K.stoker });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'stoker') {
      e.vx = approach(e.vx, 0, 620 * dt);
      if (e.t >= K.stoker) { kilnTo(e, 'erupt'); kilnErupt(world, e); }
    } else if (e.state === 'erupt') {
      e.vx = approach(e.vx, 0, 820 * dt);
      if (e.t >= K.erupt) kilnTo(e, 'vent');
    } else if (e.state === 'vent') {
      e.vx = approach(e.vx, 0, 820 * dt);
      if (e.t >= K.vent) { kilnTo(e, 'scuttle'); e.cool = K.cool; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    grav();
    moveBody(world.level, e, dt);
    if (world.level.isBelowWorld(e.y)) { e.dead = true; e.respawnT = Infinity; }
  },
  ...look('wk_kiln', 'wk_choir', e => (e.hurtT > 0 ? 3 : e.state === 'stoker' || e.state === 'erupt' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, [fire, '#e09a43', '#ffe28a', '#353a4a'], 18); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});
