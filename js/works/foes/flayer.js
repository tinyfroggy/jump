// Moved unchanged from js/works/foes/extra.js.
import { center, norm, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { steerAerial, claimAttackToken, releaseAttackToken, updatePerception } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look } from './extra-common.js';

// --- the Flayer ---------------------------------------------------------------------------------
registerEnemyKind('wk_flayer', {
  w: EXTRA.flayer.w, h: EXTRA.flayer.h, hp: EXTRA.flayer.hp, anchored: false,
  init(e) { e.homeX = e.spawnX; e.homeY = e.spawnY; e.vx = 0; e.vy = 0; e.state = 'drift'; e.t = 0; e.cool = 0; e.lx = 0; e.ly = 0; },
  update(world, e, dt) {
    // Below the room (knocked through a pit): lost, like the ground foes above. Without this
    // its leash steering only slides it along the underside of the floor forever (W6-3).
    if (e.y > world.level.height) { e.dead = true; e.respawnT = Infinity; return; }
    const F = EXTRA.flayer, c = center(e), pc = center(world.player);
    const d = norm(pc.x - c.x, pc.y - c.y), home = norm(e.homeX - e.x, e.homeY - e.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    let tx = 0, ty = 0, rate = 200;
    if (e.stunT > 0 && e.state !== 'spent') { e.state = 'drift'; e.t = 0; }
    const perc = updatePerception(world, e, dt, F.aggro + 60); // alert memory: chase the remembered point briefly
    if (e._flankSide === undefined) e._flankSide = Math.round(e.spawnX / 16) % 2 ? 1 : -1;
    if (e.state === 'drift') {
      ty = Math.sin(e.animT * 2.2) * 8;
      const leashed = Math.hypot(e.x - e.homeX, e.y - e.homeY) < F.leash;
      if (d.len < F.aggro || perc.alertT > 0) {
        // Chase a point clamped inside the leash circle: it slides along the border instead of
        // jittering between chase and return at the leash edge. Context steering bends the
        // chase around rock and separates sibling flyers (never two on one pixel).
        const hc = { x: e.homeX + e.w / 2, y: e.homeY + e.h / 2 };
        let gx = d.len < F.aggro ? pc.x : perc.x, gy = d.len < F.aggro ? pc.y : perc.y;
        const hd = norm(gx - hc.x, gy - hc.y);
        if (hd.len > F.leash) { gx = hc.x + hd.x * F.leash; gy = hc.y + hd.y * F.leash; }
        const sv = steerAerial(world, e, gx, gy, { speed: F.speed, flankSide: e._flankSide });
        tx = sv.vx; ty += sv.vy;
      } else {
        // Idle patrol sweep around home instead of hanging frozen in midair.
        const gx = e.homeX + e.w / 2 + Math.sin(e.animT * 0.8) * 30;
        const gy = e.homeY + e.h / 2 + Math.sin(e.animT * 1.15 + 1.3) * 11;
        const sv = steerAerial(world, e, gx, gy, { speed: F.speed * 0.8 });
        tx = sv.vx; ty += sv.vy;
      }
      if (e.stunT > 0) { tx = 0; ty = 0; releaseAttackToken(world, e); }
      else if (d.len < F.near && leashed && e.cool <= 0 && lineOfSight(world, c, pc)) {
        if (claimAttackToken(world, e, 'melee', F.stare + F.lunge + F.spent + 0.4)) { e.state = 'stare'; e.t = 0; play('enemyCharge', { e }); }
        else e.cool = 0.18;
      }
    } else if (e.state === 'stare') {
      rate = 400; // brakes hard, so the stare reads as a stop
      if (e.t >= F.stare) { const a = norm(pc.x - c.x, pc.y - c.y); e.lx = a.len ? a.x : e.dir; e.ly = a.len ? a.y : 0; e.state = 'lunge'; e.t = 0; }
    } else if (e.state === 'lunge') {
      tx = e.lx * F.lungeSpeed; ty = e.ly * F.lungeSpeed; rate = 2000;
      const before = { x: e.x, y: e.y };
      if (e.t >= F.lunge) { e.state = 'spent'; e.t = 0; }
      e.vx = tx; e.vy = ty;
      moveBody(world.level, e, dt);
      // Stopped by a wall or ceiling: the lunge ends there.
      if (Math.hypot(e.x - before.x, e.y - before.y) < F.lungeSpeed * dt * 0.3) { e.state = 'spent'; e.t = 0; }
      if (Math.abs(e.vx) > 2) e.dir = Math.sign(e.vx);
      return;
    } else if (e.state === 'spent') {
      ty = 10; rate = 300; // sags
      if (e.t >= F.spent) { e.state = 'drift'; e.t = 0; e.cool = F.cool; releaseAttackToken(world, e); }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
    if (Math.abs(e.vx) > 2) e.dir = Math.sign(e.vx);
  },
  ...look('wk_flayer', 'wk_tracker', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 4) % 2)),
  onDeath(world, e) { burst(world, e, ['#f6cf75', '#d39953', '#ffffff', '#7a4a2a'], 12); play('hurt', { e, ev: 'death' }); },
});
