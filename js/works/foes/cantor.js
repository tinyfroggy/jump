// Moved unchanged from js/works/foes/extra.js.
import { gold, milk } from '../../core/palette.js';
import { center } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { fireHostile } from '../../entities/hostile.js';
import { claimAttackToken, releaseAttackToken, updatePerception, leadTarget } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';
import { burst, lineOfSight, look } from './extra-common.js';

// --- the Cantor ---------------------------------------------------------------------------------
// e.state (e.t = seconds in the state, e.dir = 1 right / -1 left; art reads exactly these):
//   watch    stands on its spot, harmless. The player inside .range with a line of sight for .notice s
//            (seen continuously) -> chant.
//   chant    .8 s telegraph, frozen. At its start e.notes = [{ x, y, bottom }] (world px) fixes the
//            columns: the player's centre x, and, when moving sideways faster than .aheadSpeed, a
//            second one .ahead px ahead of them. y = .above px over the player's centre, bottom =
//            the player's feet then. Never retargeted. A column whose path is in rock, whose start
//            is in rock or has no headroom, or that is too close to the Cantor is dropped; none left
//            -> stays in watch. Losing sight or range, a stun or the Hook before the end -> watch.
//   release  .25 s: every note fires at once one deflectable orb straight down (.speed px/s) from its
//            y; each expires .tail px below its bottom. Harmless to touch, as always.
//   rest     1.35 s, e.notes cleared; then watch (it must notice you again).
const cantorTo = (e, state) => { e.state = state; e.t = 0; };
function cantorNotes(world, e, pc) {
  const K = EXTRA.cantor, p = world.player, lv = world.level, bottom = p.y + p.h, y = pc.y - K.above;
  // First column on the subtly led player position (ai.js); a fast runner still gets the
  // extra ahead column below.
  const lt = leadTarget({ x: e.x + e.w / 2, y: e.y + 12 }, p, K.speed, 0.28);
  const xs = [lt.x];
  if (Math.abs(p.vx || 0) > K.aheadSpeed) xs.push(lt.x + Math.sign(p.vx) * K.ahead);
  return xs.filter(x => {
    if (x > e.x - K.clear && x < e.x + e.w + K.clear && y > e.y - K.clear && y < e.y + e.h + K.clear) return false; // inside / hugging the body
    for (let yy = y - K.headroom; yy < bottom - 1; yy += 4) if (lv.isSolidAt(x, yy)) return false; // rock above the start or in the path
    return !lv.isSolidAt(x, bottom - 1);
  }).map(x => ({ x, y, bottom }));
}
registerEnemyKind('wk_cantor', {
  w: EXTRA.cantor.w, h: EXTRA.cantor.h, hp: EXTRA.cantor.hp, anchored: true,
  init(e) { e.state = 'watch'; e.t = 0; e.seenT = 0; e.notes = []; e.dir = -1; },
  update(world, e, dt) {
    const K = EXTRA.cantor;
    e.x = e.spawnX; e.y = e.spawnY; e.vx = 0; e.vy = 0;
    const c = { x: e.x + e.w / 2, y: e.y + 12 }, pc = center(world.player); // the head sits high on the body
    const disturbed = e.stunT > 0 || e.grabbed;
    e.grabbed = false;
    e.t += dt;
    const seen = !disturbed && Math.hypot(pc.x - c.x, pc.y - c.y) <= K.range && lineOfSight(world, c, pc);
    const perc = updatePerception(world, e, dt, K.range); // alert memory: keep facing a briefly lost player
    if (e.state === 'watch') {
      e.seenT = seen ? e.seenT + dt : 0;
      const fx = seen || perc.alertT <= 0 ? pc.x : perc.x;
      if (Math.abs(fx - c.x) > 6) e.dir = fx >= c.x ? 1 : -1;
      if (e.seenT >= K.notice) {
        e.seenT = 0;
        const notes = cantorNotes(world, e, pc);
        if (notes.length && claimAttackToken(world, e, 'ranged', K.chant + K.release + K.rest + 0.5)) { e.notes = notes; cantorTo(e, 'chant'); play('enemyCharge', { e, dur: K.chant }); }
      }
    } else if (e.state === 'chant') {
      if (!seen) { e.notes = []; e.seenT = 0; cantorTo(e, 'watch'); releaseAttackToken(world, e); }
      else if (e.t >= K.chant) {
        for (const n of e.notes) fireHostile(world, e, n.x, n.y, 0, K.speed, (n.bottom + K.tail - n.y) / K.speed);
        cantorTo(e, 'release');
      }
    } else if (e.state === 'release') {
      if (e.t >= K.release) { e.notes = []; cantorTo(e, 'rest'); releaseAttackToken(world, e); }
    } else if (e.state === 'rest') {
      if (e.t >= K.rest) { e.seenT = 0; cantorTo(e, 'watch'); }
    }
  },
  ...look('wk_cantor', 'wk_eye', e => (e.hurtT > 0 ? 2 : e.state === 'chant' || e.state === 'release' ? 1 : 0)),
  onDeath(world, e) { e.notes = []; burst(world, e, [milk, '#c9b9ae', gold, '#34203a'], 16); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});
