// Moved unchanged from js/works/foes/extra.js.
import { fire } from '../../core/palette.js';
import { center, norm, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { steerAerial, claimAttackToken, releaseAttackToken, updatePerception, utilityContext, pickUtilityAction, recordUtilityAction } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look, hits } from './extra-common.js';

// --- the Spine Lantern (District B — The Vertebrae) ---------------------------------------------
// e.state (e.t = seconds in state):
//   watch    hovers gently on thermal draft near home; harmless. Sees you -> drift.
//   drift    drifts smoothly to mid-height near you, whipping away if rushed.
//   toll     0.58 s, smoothly brakes, unfurls 360° rotating Solar-Cross Compass telegraph.
//   flare    0.36 s, Twin-Phase Pinwheel Nova: Pulse 1 (0.00 s) fires 4 cardinal (+) Ember-Spindle
//            Bolts; Pulse 2 (0.16 s) fires 4 diagonal (x) Ember-Spindle Bolts (all 8 deflectable) -> dim.
//   dim      0.68 s, internal eye-flame dims to ash-blue, drifts gently down -> drift.
// Contact never hurts; the 8-bolt Twin-Phase Pinwheel Nova is its entire attack.
const lanternTo = (e, state) => { e.state = state; e.t = 0; };
function lanternPulse(world, e, diag) {
  const L = EXTRA.lantern, c = center(e);
  const base = diag ? Math.PI / 4 : 0;
  for (let j = 0; j < 4; j++) {
    const a = base + (j * Math.PI) / 2;
    const ox = c.x + Math.cos(a) * 14, oy = c.y + Math.sin(a) * 14;
    if (!world.level.isSolidAt(ox, oy)) {
      fireHostile(world, e, ox, oy, Math.cos(a) * L.boltSpeed, Math.sin(a) * L.boltSpeed, L.life, {
        sprite: 'wk_lantern_bolt',
        rotate: true,
        r: 5,
        diag: !!diag,
        trail: { back: '#120d21cc', core: diag ? '#ebad48' : fire, len: 26 },
        burstColors: [fire, '#ebad48', '#fff0c6', '#9c2640'],
      });
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = base + (k * Math.PI) / 4;
    world.effects.particle(c.x, c.y, Math.cos(a) * 65, Math.sin(a) * 65, 0.22, k % 2 ? fire : '#ffe794', 0);
  }
  play('rocketFire', { e });
  world.effects.addShake(1.4);
}
registerEnemyKind('wk_lantern', {
  w: EXTRA.lantern.w, h: EXTRA.lantern.h, hp: EXTRA.lantern.hp, anchored: false,
  init(e) {
    e.homeX = e.spawnX + e.w / 2; e.homeY = e.spawnY + e.h / 2; e.vx = 0; e.vy = 0; e.dir = -1;
    e.state = 'watch'; e.t = 0; e.cool = 0; e.side = 1; e.lostT = 0; e.pinT = 0; e.pulse2 = false;
    e._lastAct = null; e._actRepeat = 0;
  },
  update(world, e, dt) {
    const L = EXTRA.lantern, p = world.player, c = center(e), pc = center(p);
    const toPlayer = norm(pc.x - c.x, pc.y - c.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    if (e.grabbed) {
      if (e.state === 'flare') lanternTo(e, 'dim');
      else if (e.state === 'toll') { lanternTo(e, 'drift'); e.cool = L.cancelCool; releaseAttackToken(world, e); }
      moveBody(world.level, e, dt);
      return;
    }
    if (e.stunT > 0) {
      if (e.state === 'flare') lanternTo(e, 'dim');
      else if (e.state === 'toll') { lanternTo(e, 'drift'); e.cool = L.cancelCool; releaseAttackToken(world, e); }
      e.vx = approach(e.vx, 0, 320 * dt); e.vy = approach(e.vy, 0, 320 * dt);
      moveBody(world.level, e, dt);
      return;
    }
    const seen = toPlayer.len < L.sight && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, L.sight);
    const tp = seen || perc.alertT <= 0 ? pc : { x: perc.x, y: perc.y };
    let tx = 0, ty = 0, rate = 260;
    if (toPlayer.len > 6) e.dir = toPlayer.x >= 0 ? 1 : -1;

    if (e.state === 'watch') {
      // Idle patrol drift around home instead of hanging frozen in midair (context-steered).
      const gx = e.homeX + Math.sin(e.animT * 0.8) * 26;
      const gy = e.homeY + Math.sin(e.animT * 1.25 + 1.5) * 10;
      const sv = steerAerial(world, e, gx, gy, { speed: 42 });
      tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 2.2) * 3;
      rate = 180;
      if (seen && e.cool <= 0 && Math.hypot(pc.x - e.homeX, pc.y - e.homeY) < L.leash + L.sight * 0.5) {
        lanternTo(e, 'drift'); e.lostT = 0; e.pinT = 0; e.side = pc.x >= e.homeX ? -1 : 1;
      }
    } else if (e.state === 'drift') {
      const homeD = Math.hypot(c.x - e.homeX, c.y - e.homeY);
      e.lostT = seen ? 0 : e.lostT + dt;
      if (toPlayer.len > L.lose || e.lostT > L.lostFor || homeD > L.leash + 28) {
        lanternTo(e, 'watch'); e.cool = L.cancelCool;
      } else {
        const nearCeil = world.level.isSolidAt(c.x, c.y - 42);
        const rushed = toPlayer.len < L.rush;
        if (rushed) {
          const a = norm(-toPlayer.x, nearCeil ? 0.15 : -toPlayer.y - 0.45);
          tx = a.x * L.back; ty = a.y * L.back; rate = 600;
          e.side = pc.x >= c.x ? -1 : 1;
          if (e.hitX || e.hitY) e.pinT += dt; else e.pinT = Math.max(0, e.pinT - dt);
        } else {
          e.pinT = 0;
          let gx = tp.x + e.side * L.flank, gy = tp.y - L.up;
          if (world.level.isSolidAt(gx, gy - 42)) gy += 24;
          const h = norm(gx - e.homeX, gy - e.homeY);
          if (h.len > L.leash) { gx = e.homeX + h.x * L.leash; gy = e.homeY + h.y * L.leash; }
          if (hits(world, e, gx, gy)) { gx = tp.x - e.side * L.flank; }
          const sv = steerAerial(world, e, gx, gy, { speed: L.speed, flankSide: e.side });
          tx = sv.vx; ty = sv.vy + Math.sin(e.animT * 3.0) * 7;
          if (nearCeil && ty < 0) ty = 0;
          rate = 420;
        }
        const pinned = rushed && e.pinT >= L.cornered;
        const inBand = toPlayer.len >= L.atkMin && toPlayer.len <= L.atkMax;
        if (e.t >= L.driftMin && e.cool <= 0 && seen && ((inBand && !rushed) || pinned)) {
          const ctx = utilityContext(world, e, { atkMin: L.atkMin, atkMax: L.atkMax, los: true, pinned });
          const pick = pickUtilityAction(e, [
            { action: 'attack', ranged: true, antiAir: true, minD: L.atkMin, maxD: L.atkMax },
            { action: 'flank' },
            { action: 'backoff' },
          ], ctx);
          if (pick.action === 'attack') {
            if (claimAttackToken(world, e, 'ranged', L.toll + L.flare + L.dim + 0.4)) {
              e.pulse2 = false;
              lanternTo(e, 'toll');
              play('enemyCharge', { e, dur: L.toll });
            } else { recordUtilityAction(e, 'wait'); e.cool = 0.15; }
          } else e.cool = 0.12;
        }
      }
    } else if (e.state === 'toll') {
      rate = 280;
      if (!lineOfSight(world, c, pc)) { lanternTo(e, 'drift'); e.cool = L.cancelCool; releaseAttackToken(world, e); }
      else if (e.t >= L.toll) {
        lanternTo(e, 'flare');
        lanternPulse(world, e, false);
      }
    } else if (e.state === 'flare') {
      rate = 260;
      if (!e.pulse2 && e.t >= 0.16) {
        e.pulse2 = true;
        lanternPulse(world, e, true);
      }
      if (e.t >= L.flare) lanternTo(e, 'dim');
    } else if (e.state === 'dim') {
      ty = 12; rate = 260;
      if (e.t >= L.dim) { lanternTo(e, 'drift'); e.cool = L.cool; e.side = -e.side; e.lostT = 0; e.pinT = 0; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
  },
  ...look('wk_lantern', 'wk_tracker', e => (e.hurtT > 0 ? 2 : e.state === 'toll' || e.state === 'flare' ? 1 : 0)),
  onDeath(world, e) { burst(world, e, [fire, '#ebad48', '#fff0c6', '#3c4960'], 18); play('hurt', { e, ev: 'death' }); },
});

// Contact: the Cantor, Ossuary Mimic, Spindle Weaver, Ink Nautilus and Spine Lantern never; the Hanged and the Crier always (alive); the Flayer except while spent; the Veil Saint only mid-dive; the Bell Hound only mid-rush; the Censer Warden only mid-swing; the Ink Reaver only mid-cleave; the Kiln Beetle only mid-erupt.
