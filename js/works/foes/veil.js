// Moved unchanged from js/works/foes/extra.js.
import { gold, milk } from '../../core/palette.js';
import { center, norm, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { steerAerial, claimAttackToken, releaseAttackToken, updatePerception, utilityContext, pickUtilityAction, recordUtilityAction } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look, hits, perch } from './extra-common.js';

// --- the Veil Saint -----------------------------------------------------------------------------
// e.state (e.t = seconds in the state):
//   watch  hangs near its home, bobbing; harmless. Sees you (EXTRA.veil.sight, line of sight, you
//          inside its leash) -> stalk.
//   stalk  hovers ABOVE you on the more open side (flanks toward free space, never into rock, never
//          beyond its leash). Rushed (you inside .rush): backsteps away. After .stalkMin and its
//          cooldown, with a clear line to you and a clear dive path, 44..150 px away (or cornered
//          for .45 s) -> mark. You gone for 1.2 s, out of .lose, or it stranded outside the leash
//          -> watch.
//   mark   .65 s, frozen, "eyes open" (a visible warning). On entry it fixes e.targetX/e.targetY
//          (world px) from your position and motion THEN (your velocity extrapolated over the mark
//          plus the flight, clamped, pulled back out of rock) and never retargets. If sight to you
//          is lost, it cancels back to stalk.
//   dive   fast, short, committed: a straight line through the target, `over` px past it (at most
//          diveMax long). Ends at the line's end or the first wall/floor/ceiling -> spent. The
//          only state whose contact hurts.
//   spent  hangs slack for at least .9 s: harmless and open. Then it repositions: stalk on the
//          other side, with a cooldown so it cannot mark at once.
// A Hook-drop stun cancels a mark (-> stalk, short cooldown) or a dive (-> spent); the Hook reeling it
// cancels both the same way (dive -> spent, mark -> stalk) and moves it only by the Hook. Landed hits
// do not (5 HP: poise). While stunned or grabbed it never hurts.
// The body can fly its centre from a toward b and get to touch a player standing at b (a player-sized
// box) before it meets rock: it may end on the floor, but never in a wall between them (probed per 6 px).
function veilPath(world, e, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
  for (let i = 1; i <= n; i++) {
    const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
    if (Math.abs(x - b.x) < (e.w + 8) / 2 && Math.abs(y - b.y) < (e.h + 14) / 2) return true;
    if (hits(world, e, x, y)) return false;
  }
  return true;
}
// The fixed intercept: where the player will be after the mark and the flight if they keep doing
// what they do now (velocity at the moment of marking, clamped), pulled back toward them out of rock.
function intercept(world, e, c, pc) {
  const V = EXTRA.veil, p = world.player;
  const lead = Math.min(V.lead, V.mark + Math.hypot(pc.x - c.x, pc.y - c.y) / V.dive);
  const dx = Math.max(-V.leadX, Math.min(V.leadX, (p.vx || 0) * lead));
  const dy = p.grounded ? 0 : Math.max(-V.leadUp, Math.min(V.leadDown, (p.vy || 0) * lead));
  for (let k = 1; k >= 0; k -= 0.1) {
    const t = { x: pc.x + dx * k, y: pc.y + dy * k };
    if (!world.level.isSolidAt(t.x, t.y) && lineOfSight(world, c, t)) return t;
  }
  return { x: pc.x, y: pc.y };
}
function veilTo(e, state) { e.state = state; e.t = 0; }
registerEnemyKind('wk_veil', {
  w: EXTRA.veil.w, h: EXTRA.veil.h, hp: EXTRA.veil.hp, anchored: false,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.homeY = e.spawnY + e.h / 2; e.vx = 0; e.vy = 0;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.side = 1; e.lostT = 0; e.pinT = 0; e.sideT = 0;
    e.targetX = e.homeX; e.targetY = e.homeY; e.dirX = 0; e.dirY = 0; e.diveLen = 0; e.diveD = 0; e.perch = null;
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const V = EXTRA.veil, c = center(e), pc = center(world.player);
    const toPlayer = norm(pc.x - c.x, pc.y - c.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    // Reeled in by the Hook: only the Hook moves it. An attack in progress is called off.
    if (e.grabbed) {
      if (e.state === 'dive') veilTo(e, 'spent'); else if (e.state === 'mark') { veilTo(e, 'stalk'); e.cool = V.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    // Hit or stunned: nothing it does can hurt, and a started attack is called off.
    if (e.stunT > 0) {
      if (e.state === 'dive') veilTo(e, 'spent'); else if (e.state === 'mark') { veilTo(e, 'stalk'); e.cool = V.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 300 * dt); e.vy = approach(e.vy, 0, 300 * dt);
      moveBody(world.level, e, dt);
      return;
    }
    const seen = toPlayer.len < V.sight && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, V.sight); // alert memory for the stalk perch point
    const tp = seen || perc.alertT <= 0 ? pc : { x: perc.x, y: perc.y };
    let tx = 0, ty = 0, rate = 220;
    if (toPlayer.len > 6) e.dir = toPlayer.x >= 0 ? 1 : -1;

    if (e.state === 'watch') {
      // Lively idle sweep around home (±26/±13 px: awake and drifting, never frozen midair),
      // context-steered so neighbours never stack.
      const gx = e.homeX + Math.sin(e.animT * 0.9) * 26;
      const gy = e.homeY + Math.sin(e.animT * 1.35 + 1.7) * 9 - 4;
      const sv = steerAerial(world, e, gx, gy, { speed: 38 });
      tx = sv.vx; ty = sv.vy;
      rate = 170;
      const away = Math.hypot(pc.x - e.homeX, pc.y - e.homeY);
      if (seen && e.cool <= 0 && away < V.leash + V.sight * 0.5 && Math.hypot(c.x - e.homeX, c.y - e.homeY) < V.leash) {
        veilTo(e, 'stalk'); e.lostT = 0; e.pinT = 0; e.sideT = 0; e.side = pc.x >= e.homeX ? -1 : 1; e.perch = null;
      }
    } else if (e.state === 'stalk') {
      const homeD = Math.hypot(c.x - e.homeX, c.y - e.homeY);
      e.lostT = seen ? 0 : e.lostT + dt;
      if (toPlayer.len > V.lose || e.lostT > V.lostFor || homeD > V.leash + 24) {
        veilTo(e, 'watch'); e.cool = V.cancelCool;
      } else {
        const rushed = toPlayer.len < V.rush;
        e.sideT -= dt;
        if (e.sideT <= 0 || !e.perch) { e.perch = perch(world, e, tp); e.sideT = 0.2; if (e.perch) e.side = e.perch.side; }
        if (rushed) {
          // Backstep: away from the player, bent upward, never into rock; pinned = nowhere to go.
          const a = norm(-toPlayer.x, -toPlayer.y - 0.35);
          tx = a.x * V.back; ty = a.y * V.back; rate = 520;
          if (e.hitX || e.hitY) e.pinT += dt; else e.pinT = Math.max(0, e.pinT - dt);
        } else {
          e.pinT = 0;
          if (e.perch) {
            // Context steering to the perch: glides around rock and separates from kin.
            const sv = steerAerial(world, e, e.perch.x, e.perch.y, { speed: V.speed, flankSide: e.side });
            tx = sv.vx; ty = sv.vy;
          }
          ty += Math.sin(e.animT * 2.2) * 4;
        }
        const pinned = rushed && e.pinT >= V.cornered;
        const inBand = toPlayer.len >= V.atkMin && toPlayer.len <= V.atkMax;
        if (e.t >= V.stalkMin && e.cool <= 0 && seen && (inBand && !rushed || pinned)) {
          const t = intercept(world, e, c, pc);
          if (veilPath(world, e, c, t)) {
            const ctx = utilityContext(world, e, { atkMin: V.atkMin, atkMax: V.atkMax, los: true, pinned });
            const pick = pickUtilityAction(e, [
              { action: 'attack', antiAir: true, minD: V.atkMin, maxD: V.atkMax },
              { action: 'advance' },
              { action: 'flank' },
            ], ctx);
            if (pick.action === 'attack') {
              if (claimAttackToken(world, e, 'melee', V.mark + 1.2 + V.spent + 0.4)) {
                e.targetX = t.x; e.targetY = t.y;
                veilTo(e, 'mark'); e.vx *= 0.3; e.vy *= 0.3;
                play('enemyCharge', { e, dur: V.mark });
              } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
            } else e.cool = 0.12;
          }
        }
      }
    } else if (e.state === 'mark') {
      rate = 500; // brakes hard, so the mark reads as a stop
      if (!lineOfSight(world, c, pc)) { veilTo(e, 'stalk'); e.cool = V.cancelCool; e.perch = null; releaseAttackToken(world, e); }
      else if (e.t >= V.mark) {
        const a = norm(e.targetX - c.x, e.targetY - c.y);
        e.dirX = a.len > 1 ? a.x : e.dir; e.dirY = a.len > 1 ? a.y : 0;
        e.diveLen = Math.min(V.diveMax, a.len + V.over);
        e.diveD = 0;
        veilTo(e, 'dive');
        if (Math.abs(e.dirX) > 0.2) e.dir = Math.sign(e.dirX);
      }
    } else if (e.state === 'dive') {
      e.vx = e.dirX * V.dive; e.vy = e.dirY * V.dive;
      const bx = e.x, by = e.y;
      moveBody(world.level, e, dt);
      e.diveD += Math.hypot(e.x - bx, e.y - by);
      if (e.hitX || e.hitY || e.diveD >= e.diveLen - 0.01) { e.vx = 0; e.vy = 0; veilTo(e, 'spent'); }
      return;
    } else if (e.state === 'spent') {
      ty = 10; rate = 260; // sags, slack
      if (e.t >= V.spent) { veilTo(e, 'stalk'); e.cool = V.cool; e.side = -e.side; e.perch = null; e.lostT = 0; e.pinT = 0; e.sideT = 0; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
  },
  ...look('wk_veil', 'wk_tracker', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 4) % 2)),
  onDeath(world, e) { burst(world, e, [milk, '#c9b9ae', gold, '#34203a'], 14); play('hurt', { e, ev: 'death' }); },
});
