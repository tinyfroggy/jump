// Moved unchanged from js/works/foes/extra.js.
import { gold } from '../../core/palette.js';
import { center } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look, hits } from './extra-common.js';

// --- the Ossuary Mimic --------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left, e.high = the orb flies high; art reads exactly these):
//   sealed  a shrine, harmless. Blocks every hit (the block hook; the clang is the Choir's guard cue). Wakes
//           when the player is inside .sight with a line of sight for .notice s (seen continuously), or at
//           once when a hit is blocked by a player inside .provoke with a line of sight.
//   rattle  .75 s, shielded, harmless: the warning. On entry it LOCKS e.dir to the side the player is on and
//           e.high (the player airborne with their feet >= .high px above the floor); never retargeted.
//   burst   .25 s, vulnerable. On entry it fires ONE deflectable orb horizontally in e.dir (.speed px/s)
//           from its centre x at floor - (high ? highY : lowY), unless rock is in the muzzle (never fires through
//           a wall). Walking behind it changes nothing: the lock holds.
//   open    1.6 s, vulnerable and harmless; then sealed again (it must notice you again).
// Contact never hurts. Stuns, the Hook and hits never stall or cancel the timeline: only e.t moves it.
const mimicTo = (e, state) => { e.state = state; e.t = 0; };
function mimicFire(world, e) {
  const K = EXTRA.mimic, x = e.x + e.w / 2, y = e.y + e.h - (e.high ? K.highY : K.lowY), lv = world.level;
  for (let d = 0; d <= e.w / 2 + K.muzzle; d += 2) if (lv.isSolidAt(x + e.dir * d, y)) return; // the muzzle is in rock
  fireHostile(world, e, x, y, e.dir * K.speed, 0, K.life);
}
registerEnemyKind('wk_mimic', {
  w: EXTRA.mimic.w, h: EXTRA.mimic.h, hp: EXTRA.mimic.hp, anchored: true,
  init(e) { e.state = 'sealed'; e.t = 0; e.seenT = 0; e.provoked = false; e.high = false; e.dir = -1; },
  update(world, e, dt) {
    const K = EXTRA.mimic, p = world.player, c = center(e), pc = center(p);
    e.x = e.spawnX; e.y = e.spawnY; e.vx = 0; e.vy = 0; e.grabbed = false;
    e.t += dt;
    if (e.state === 'sealed') {
      const seen = Math.hypot(pc.x - c.x, pc.y - c.y) <= K.sight && lineOfSight(world, c, pc);
      e.seenT = seen ? e.seenT + dt : 0;
      if (e.seenT >= K.notice || e.provoked) {
        e.seenT = 0; e.provoked = false;
        if (Math.abs(pc.x - c.x) > 6) e.dir = pc.x >= c.x ? 1 : -1; // (dead centre: keeps its side)
        e.high = !p.grounded && e.y + e.h - (p.y + p.h) >= K.high;
        mimicTo(e, 'rattle');
        play('enemyCharge', { e, dur: K.rattle });
      }
    } else if (e.state === 'rattle') {
      if (e.t >= K.rattle) { mimicTo(e, 'burst'); mimicFire(world, e); }
    } else if (e.state === 'burst') {
      if (e.t >= K.burst) mimicTo(e, 'open');
    } else if (e.state === 'open') {
      if (e.t >= K.open) { e.seenT = 0; e.provoked = false; mimicTo(e, 'sealed'); }
    }
  },
  // Sealed and rattling it ignores every hit; a hit from a player close enough, who can see it, wakes it.
  block(world, e) {
    if (e.state !== 'sealed' && e.state !== 'rattle') return false;
    const c = center(e), pc = center(world.player);
    if (e.state === 'sealed' && Math.hypot(pc.x - c.x, pc.y - c.y) <= EXTRA.mimic.provoke && lineOfSight(world, c, pc)) e.provoked = true;
    play('deflect', { e });
    return true;
  },
  ...look('wk_mimic', 'wk_choir', e => (e.hurtT > 0 ? 3 : e.state === 'sealed' ? 2 : 0)),
  onDeath(world, e) { burst(world, e, ['#c9b9ae', '#e6ddcc', gold, '#34203a'], 16); play('hurt', { e, ev: 'death' }); world.effects.addShake(2); },
});
