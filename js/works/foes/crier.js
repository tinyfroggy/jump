// Moved unchanged from js/works/foes/extra.js.
import { center } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { claimAttackToken, releaseAttackToken, leadTarget } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look } from './extra-common.js';

// --- the Crier ----------------------------------------------------------------------------------
registerEnemyKind('wk_crier', {
  w: EXTRA.crier.w, h: EXTRA.crier.h, hp: EXTRA.crier.hp, anchored: true,
  init(e) { e.interval = EXTRA.crier.interval; e.fireT = e.interval * 0.6; e.shouts = 0; e._tok = false; },
  update(world, e, dt) {
    const C = EXTRA.crier;
    e.x = e.spawnX; e.y = e.spawnY; e.vx = 0; e.vy = 0; e.grabbed = false;
    const c = { x: e.x + e.w / 2, y: e.y + 8 }, pc = center(world.player); // the mouth sits high in the pipe
    const dist = Math.hypot(pc.x - c.x, pc.y - c.y);
    const dropTok = () => { if (e._tok) { e._tok = false; releaseAttackToken(world, e); } };
    if (e.stunT > 0) { dropTok(); e.fireT = Math.max(e.fireT, C.telegraph + 0.25); return; }
    if (dist > C.range || !lineOfSight(world, c, pc)) { dropTok(); e.fireT = Math.max(e.fireT, C.telegraph + 0.1); return; }
    e.fireT -= dt;
    // Ranged attack token: claimed as the telegraph begins (held through the shout), so
    // three volleys at most overlap. A lone Crier always gets it at once.
    if (e.fireT < C.telegraph && !e._tok) {
      if (!claimAttackToken(world, e, 'ranged', C.telegraph + 1.2)) { e.fireT = C.telegraph + 0.15; return; }
      e._tok = true;
    }
    if (e.fireT > 0) return;
    dropTok();
    e.fireT += e.interval;
    e.shouts++;
    const lt = leadTarget(c, world.player, C.speed, 0.28); // subtle predictive aim
    const a = Math.atan2(lt.y - c.y, lt.x - c.x);
    for (let i = 0; i < C.n; i++) {
      const ai = a + (i - (C.n - 1) / 2) * C.spread;
      fireHostile(world, e, c.x + Math.cos(ai) * 8, c.y + Math.sin(ai) * 8, Math.cos(ai) * C.speed, Math.sin(ai) * C.speed, 4);
    }
  },
  ...look('wk_crier', 'wk_eye', e => (e.hurtT > 0 ? 2 : e.fireT < EXTRA.crier.telegraph ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#c9b9ae', '#e6ddcc', '#9c8a8c', '#34203a'], 16); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});
