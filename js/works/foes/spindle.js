// Moved unchanged from js/works/foes/extra.js.
import { fire } from '../../core/palette.js';
import { center, norm, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { steerAerial, claimAttackToken, releaseAttackToken, updatePerception, leadTarget, utilityContext, pickUtilityAction, recordUtilityAction } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look, hits, perch } from './extra-common.js';

// --- the Spindle Weaver -------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.aimX/Y = locked Silk Snare center, e.needles = 3 anchors):
//   watch    hovers near its home, bobbing; harmless. Sees you (EXTRA.spindle.sight, line of sight) -> weave.
//   weave    skirmishes to a diagonal perch above you (away from rock, inside leash). Rushed (inside .rush):
//            skitters away/upward. After .weaveMin and cooldown, in range with sight (or cornered) -> aim.
//   aim      0.72 s, frozen, legs splayed. Locks a Silk Snare focal point (with subtle horizontal lead)
//            and poises 3 Loom Needles around its halo aimed through the snare; NEVER retargets.
//            Losing sight, stun, or Hook cancels -> weave with cooldown.
//   volley   0.34 s, snaps the 3 poised Loom Needles in a staggered barrage (t = 0.00, 0.09, 0.18 s)
//            that converge through the snare and scissor past it; all 3 are deflectable -> spent.
//   spent    0.95 s, curled and drifting gently down, wide open -> weave on opposite side.
// Contact never hurts; the converging 3-needle Silk Snare barrage is the entire attack.
const spindleTo = (e, state) => { e.state = state; e.t = 0; };
function spindleAnchor(lv, cx, cy, dx, dy) {
  for (let s = 1; s >= 0.25; s -= 0.25) {
    const x = cx + dx * s, y = cy + dy * s;
    if (!lv.isSolidAt(x, y)) return { x, y };
  }
  return { x: cx, y: cy };
}
function spindleFireNeedle(world, e, n) {
  const S = EXTRA.spindle;
  n.fired = true;
  n.firedAt = e.t;
  const sp = S.orbSpeed * (n.crown ? S.crownScale : 1);
  if (!world.level.isSolidAt(n.x, n.y)) {
    fireHostile(world, e, n.x, n.y, Math.cos(n.a) * sp, Math.sin(n.a) * sp, S.life, {
      sprite: 'wk_spindle_needle',
      rotate: true,
      r: 4,
      crown: !!n.crown,
      trail: { back: '#120d21cc', core: n.crown ? '#fff2c8' : fire, len: n.crown ? 34 : 26 },
      burstColors: [fire, '#f1b74e', '#fff2c8', '#9c2842'],
    });
  }
  const cols = n.crown ? ['#fff2c8', fire, '#f1b74e'] : ['#f1b74e', fire, '#9c2842'];
  for (let k = 0; k < 6; k++) {
    const ka = n.a + (k - 2.5) * 0.42;
    const ks = 45 + (k % 3) * 28;
    world.effects.particle(n.x, n.y, Math.cos(ka) * ks, Math.sin(ka) * ks, 0.22, cols[k % cols.length], 0);
  }
  e.vx -= Math.cos(n.a) * (n.crown ? S.recoil * 0.65 : S.recoil * 0.28);
  e.vy -= Math.sin(n.a) * (n.crown ? S.recoil * 0.65 : S.recoil * 0.28);
  if (n.crown) {
    play('rocketFire', { e });
    world.effects.addShake(1.5);
  }
}
registerEnemyKind('wk_spindle', {
  w: EXTRA.spindle.w, h: EXTRA.spindle.h, hp: EXTRA.spindle.hp, anchored: false,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.homeY = e.spawnY + e.h / 2; e.vx = 0; e.vy = 0;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.side = 1; e.lostT = 0; e.pinT = 0;
    e.aimX = e.homeX; e.aimY = e.homeY + 32; e.aimA = Math.PI / 2; e.needles = [];
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const S = EXTRA.spindle, p = world.player, c = center(e), pc = center(p);
    const toPlayer = norm(pc.x - c.x, pc.y - c.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    if (e.grabbed) {
      if (e.state === 'volley') spindleTo(e, 'spent');
      else if (e.state === 'aim') { spindleTo(e, 'weave'); e.cool = S.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'volley') spindleTo(e, 'spent');
      else if (e.state === 'aim') { spindleTo(e, 'weave'); e.cool = S.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 320 * dt); e.vy = approach(e.vy, 0, 320 * dt);
      moveBody(world.level, e, dt);
      return;
    }
    const seen = toPlayer.len < S.sight && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, S.sight);
    const tp = seen || perc.alertT <= 0 ? pc : { x: perc.x, y: perc.y };
    let tx = 0, ty = 0, rate = 240;
    if (toPlayer.len > 6) e.dir = toPlayer.x >= 0 ? 1 : -1;

    if (e.state === 'watch') {
      // Idle patrol sweep around home instead of hanging frozen in midair (context-steered).
      const gx = e.homeX + Math.sin(e.animT * 0.95) * 28;
      const gy = e.homeY + Math.sin(e.animT * 1.4 + 0.9) * 10;
      const sv = steerAerial(world, e, gx, gy, { speed: 44 });
      tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 1.8) * 3;
      rate = 170;
      if (seen && e.cool <= 0 && Math.hypot(pc.x - e.homeX, pc.y - e.homeY) < S.leash + S.sight * 0.5) {
        spindleTo(e, 'weave'); e.lostT = 0; e.pinT = 0; e.side = pc.x >= e.homeX ? -1 : 1;
      }
    } else if (e.state === 'weave') {
      const homeD = Math.hypot(c.x - e.homeX, c.y - e.homeY);
      e.lostT = seen ? 0 : e.lostT + dt;
      if (toPlayer.len > S.lose || e.lostT > S.lostFor || homeD > S.leash + 28) {
        spindleTo(e, 'watch'); e.cool = S.cancelCool;
      } else {
        const nearCeil = world.level.isSolidAt(c.x, c.y - 44);
        const rushed = toPlayer.len < S.rush;
        if (rushed) {
          const a = norm(-toPlayer.x, nearCeil ? 0.15 : -toPlayer.y - 0.55);
          tx = a.x * S.back; ty = a.y * S.back; rate = 680;
          e.side = pc.x >= c.x ? -1 : 1;
          if (e.hitX || e.hitY) e.pinT += dt; else e.pinT = Math.max(0, e.pinT - dt);
        } else {
          e.pinT = 0;
          let gx = tp.x + e.side * S.flank, gy = tp.y - S.up;
          if (world.level.isSolidAt(gx, gy - 44)) gy += 28;
          const h = norm(gx - e.homeX, gy - e.homeY);
          if (h.len > S.leash) { gx = e.homeX + h.x * S.leash; gy = e.homeY + h.y * S.leash; }
          if (hits(world, e, gx, gy)) { gx = tp.x - e.side * S.flank; }
          const sv = steerAerial(world, e, gx, gy, { speed: S.speed, flankSide: e.side });
          tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 3.2) * 6;
          if (nearCeil && ty < 0) ty = 0;
          rate = 460;
        }
        const pinned = rushed && e.pinT >= S.cornered;
        const inBand = toPlayer.len >= S.atkMin && toPlayer.len <= S.atkMax;
        if (e.t >= S.weaveMin && e.cool <= 0 && seen && ((inBand && !rushed) || pinned)) {
          const ctx = utilityContext(world, e, { atkMin: S.atkMin, atkMax: S.atkMax, los: true, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: true, antiAir: true, minD: S.atkMin, maxD: S.atkMax },
            { action: 'flank' },
            { action: 'backoff' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, 'ranged', S.aim + S.volley + S.spent + 0.4)) {
              const lt = leadTarget(c, p, S.orbSpeed, 0.28); // subtle predictive snare centre
              const sx = !world.level.isSolidAt(lt.x, pc.y) ? lt.x : pc.x;
              e.aimX = sx; e.aimY = pc.y;
              e.aimA = Math.atan2(e.aimY - c.y, e.aimX - c.x);
              const defs = [
                { ox: -30, oy: -8, at: 0, crown: false },
                { ox: 30, oy: -8, at: 0.07, crown: false },
                { ox: 0, oy: -34, at: 0.14, crown: true },
              ];
              e.needles = defs.map(d => {
                const pt = spindleAnchor(world.level, c.x, c.y, d.ox, d.oy);
                return { ox: d.ox, oy: d.oy, x: pt.x, y: pt.y, a: Math.atan2(e.aimY - pt.y, e.aimX - pt.x), at: d.at, fired: false, crown: d.crown };
              });
              spindleTo(e, 'aim');
              play('enemyCharge', { e, dur: S.aim });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'aim') {
      rate = 280;
      for (const n of e.needles) {
        const pt = spindleAnchor(world.level, c.x, c.y, n.ox, n.oy);
        n.x = pt.x; n.y = pt.y;
        n.a = Math.atan2(e.aimY - pt.y, e.aimX - pt.x);
      }
      if (!lineOfSight(world, c, pc)) { spindleTo(e, 'weave'); e.cool = S.cancelCool; releaseAttackToken(world, e); }
      else if (e.t >= S.aim) {
        spindleTo(e, 'volley');
        for (const n of e.needles) if (!n.fired && e.t >= n.at) spindleFireNeedle(world, e, n);
      }
    } else if (e.state === 'volley') {
      rate = 260;
      for (const n of e.needles) if (!n.fired && e.t >= n.at) spindleFireNeedle(world, e, n);
      if (e.t >= S.volley) spindleTo(e, 'spent');
    } else if (e.state === 'spent') {
      ty = 11; rate = 260;
      if (e.t >= S.spent) { spindleTo(e, 'weave'); e.cool = S.cool; e.side = -e.side; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
  },
  ...look('wk_spindle', 'wk_tracker', e => (e.hurtT > 0 ? 2 : e.state === 'aim' || e.state === 'volley' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#f4bc54', '#b5314a', '#fff4cc', '#120d21'], 16); play('hurt', { e, ev: 'death' }); },
});
