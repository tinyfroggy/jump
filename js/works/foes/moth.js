// Moved unchanged from js/works/foes/extra.js.
import { ink, fire } from '../../core/palette.js';
import { center, norm, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { steerAerial, claimAttackToken, releaseAttackToken, updatePerception, leadTarget, utilityContext, pickUtilityAction, recordUtilityAction } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look, hits, perch } from './extra-common.js';

// --- the Ink Nautilus (District C — The Registry) -----------------------------------------------
// e.state (e.t = seconds in the state, e.jets = 5 sweeping gravity-arcing Ink-Globule shots):
//   watch    hovers near home on pulsing siphon rings; harmless. Sees you -> flutter.
//   flutter  fast buoyant skirmisher that darts to a high diagonal perch, jetting away if rushed.
//   seal     0.60 s, smoothly brakes, locks a sweeping parabolic Ink-Torrent (5 curving arcs)
//            drawn as a swirling ink-vortex + dotted parabolic preview curves; NEVER retargets.
//   burst    0.46 s, sprays 5 pressurized gravity-arcing Abyssal Ink-Globules (t = 0.00..0.32 s)
//            in a sweeping parabolic curtain while jetting backward on siphon recoil -> spent.
//   spent    0.65 s, brass eye half-shut, tentacles limp and drifting down -> flutter on opposite side.
// Contact never hurts; the sweeping parabolic Ink-Torrent is its entire attack.
const mothTo = (e, state) => { e.state = state; e.t = 0; };
function nautilusSpray(world, e, j, idx) {
  const M = EXTRA.moth, c = center(e);
  j.fired = true;
  j.firedAt = e.t;
  const mx = c.x + (e.dir || 1) * 14, my = c.y + 6;
  if (!world.level.isSolidAt(mx, my)) {
    fireHostile(world, e, mx, my, j.vx, j.vy, M.life, {
      sprite: 'wk_nautilus_glob',
      rotate: true,
      r: 6,
      grav: M.grav,
      trail: { back: '#0e141fcc', core: idx % 2 === 0 ? '#5ca38e' : fire, len: 26 },
      burstColors: ['#0e141f', '#5ca38e', '#b5e3c6', fire, '#e3a649'],
    });
  }
  const a = Math.atan2(j.vy, j.vx);
  const cols = ['#b5e3c6', '#5ca38e', fire, '#e3a649'];
  for (let k = 0; k < 5; k++) {
    const ka = a + (k - 2) * 0.36;
    const ks = 42 + (k % 3) * 26;
    world.effects.particle(mx, my, Math.cos(ka) * ks, Math.sin(ka) * ks, 0.24, cols[k % cols.length], 120);
  }
  e.vx -= Math.cos(a) * M.recoil;
  e.vy -= Math.sin(a) * M.recoil * 0.6;
  if (idx === 0 || idx === 4) {
    play('rocketFire', { e });
    world.effects.addShake(1.3);
  }
}
registerEnemyKind('wk_moth', {
  w: EXTRA.moth.w, h: EXTRA.moth.h, hp: EXTRA.moth.hp, anchored: false,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.homeY = e.spawnY + e.h / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.side = 1; e.lostT = 0; e.pinT = 0;
    e.aimX = e.homeX; e.aimY = e.homeY + 40; e.jets = [];
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const M = EXTRA.moth, p = world.player, c = center(e), pc = center(p);
    const toPlayer = norm(pc.x - c.x, pc.y - c.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    if (e.grabbed) {
      if (e.state === 'burst') mothTo(e, 'spent');
      else if (e.state === 'seal') { mothTo(e, 'flutter'); e.cool = M.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'burst') mothTo(e, 'spent');
      else if (e.state === 'seal') { mothTo(e, 'flutter'); e.cool = M.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 320 * dt); e.vy = approach(e.vy, 0, 320 * dt);
      moveBody(world.level, e, dt);
      return;
    }
    const seen = toPlayer.len < M.sight && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, M.sight);
    const tp = seen || perc.alertT <= 0 ? pc : { x: perc.x, y: perc.y };
    let tx = 0, ty = 0, rate = 260;
    if (e.state !== 'seal' && e.state !== 'burst' && toPlayer.len > 6) e.dir = toPlayer.x >= 0 ? 1 : -1;

    if (e.state === 'watch') {
      // Idle patrol sweep around home instead of hovering frozen in midair (context-steered).
      const gx = e.homeX + Math.sin(e.animT * 0.85) * 28;
      const gy = e.homeY + Math.sin(e.animT * 1.3 + 2.1) * 11;
      const sv = steerAerial(world, e, gx, gy, { speed: 46 });
      tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 2.4) * 3;
      rate = 190;
      if (seen && e.cool <= 0 && Math.hypot(pc.x - e.homeX, pc.y - e.homeY) < M.leash + M.sight * 0.5) {
        mothTo(e, 'flutter'); e.lostT = 0; e.pinT = 0; e.side = pc.x >= e.homeX ? -1 : 1;
      }
    } else if (e.state === 'flutter') {
      const homeD = Math.hypot(c.x - e.homeX, c.y - e.homeY);
      e.lostT = seen ? 0 : e.lostT + dt;
      if (toPlayer.len > M.lose || e.lostT > M.lostFor || homeD > M.leash + 28) {
        mothTo(e, 'watch'); e.cool = M.cancelCool;
      } else {
        const nearCeil = world.level.isSolidAt(c.x, c.y - 38);
        const rushed = toPlayer.len < M.rush;
        if (rushed) {
          const a = norm(-toPlayer.x, nearCeil ? 0.15 : -toPlayer.y - 0.5);
          tx = a.x * M.back; ty = a.y * M.back; rate = 640;
          e.side = pc.x >= c.x ? -1 : 1;
          if (e.hitX || e.hitY) e.pinT += dt; else e.pinT = Math.max(0, e.pinT - dt);
        } else {
          e.pinT = 0;
          let gx = tp.x + e.side * M.flank, gy = tp.y - M.up;
          if (world.level.isSolidAt(gx, gy - 38)) gy += 24;
          const h = norm(gx - e.homeX, gy - e.homeY);
          if (h.len > M.leash) { gx = e.homeX + h.x * M.leash; gy = e.homeY + h.y * M.leash; }
          if (hits(world, e, gx, gy)) { gx = tp.x - e.side * M.flank; }
          const sv = steerAerial(world, e, gx, gy, { speed: M.speed, flankSide: e.side });
          tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 3.6) * 8;
          if (nearCeil && ty < 0) ty = 0;
          rate = 440;
        }
        const pinned = rushed && e.pinT >= M.cornered;
        const inBand = toPlayer.len >= M.atkMin && toPlayer.len <= M.atkMax;
        if (e.t >= M.flutterMin && e.cool <= 0 && seen && ((inBand && !rushed) || pinned)) {
          const ctx = utilityContext(world, e, { atkMin: M.atkMin, atkMax: M.atkMax, los: true, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: true, antiAir: true, minD: M.atkMin, maxD: M.atkMax },
            { action: 'flank' },
            { action: 'backoff' },
          ], ctx);
          if (pick.action !== 'attack') { e.cool = 0.12; }
          else if (!claimAttackToken(world, e, 'ranged', M.seal + M.burst + M.spent + 0.4)) { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          else {
          e.dir = pc.x >= c.x ? 1 : -1;
          const lt = leadTarget(c, p, M.globSpeed, 0.28); // predictive centre of the arc
          e.aimX = !world.level.isSolidAt(lt.x, pc.y) ? lt.x : pc.x;
          e.aimY = pc.y;
          // Compute ballistic center velocity so the middle globule arcs right through (aimX, aimY),
          // then sweep 5 pressurized ink-globules across a parabolic fan!
          const mx = c.x + e.dir * 14, my = c.y + 6;
          const dist = Math.max(40, Math.hypot(e.aimX - mx, e.aimY - my));
          const flightT = Math.max(0.28, Math.min(0.85, dist / M.globSpeed));
          const cvx = (e.aimX - mx) / flightT;
          const cvy = (e.aimY - my - 0.5 * M.grav * flightT * flightT) / flightT;
          const baseA = Math.atan2(cvy, cvx);
          const baseSp = Math.max(155, Math.min(270, Math.hypot(cvx, cvy)));
          const offsets = [-0.36, -0.18, 0, 0.18, 0.36];
          e.jets = offsets.map((off, idx) => {
            const a = baseA + off * e.dir;
            const sp = baseSp * (0.9 + idx * 0.05);
            return { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, at: idx * 0.08, fired: false, firedAt: 0 };
          });
          mothTo(e, 'seal');
          play('enemyCharge', { e, dur: M.seal });
          }
        }
      }
    } else if (e.state === 'seal') {
      rate = 280;
      if (!lineOfSight(world, c, pc)) { mothTo(e, 'flutter'); e.cool = M.cancelCool; releaseAttackToken(world, e); }
      else if (e.t >= M.seal) {
        mothTo(e, 'burst');
        for (let idx = 0; idx < e.jets.length; idx++) {
          if (!e.jets[idx].fired && e.t >= e.jets[idx].at) nautilusSpray(world, e, e.jets[idx], idx);
        }
      }
    } else if (e.state === 'burst') {
      rate = 260;
      for (let idx = 0; idx < e.jets.length; idx++) {
        if (!e.jets[idx].fired && e.t >= e.jets[idx].at) nautilusSpray(world, e, e.jets[idx], idx);
      }
      if (e.t >= M.burst) mothTo(e, 'spent');
    } else if (e.state === 'spent') {
      ty = 12; rate = 260;
      if (e.t >= M.spent) { mothTo(e, 'flutter'); e.cool = M.cool; e.side = -e.side; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
  },
  ...look('wk_moth', 'wk_tracker', e => (e.hurtT > 0 ? 2 : e.state === 'seal' || e.state === 'burst' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#b5e3c6', '#5ca38e', '#e3a649', '#0e141f'], 18); play('hurt', { e, ev: 'death' }); },
});
