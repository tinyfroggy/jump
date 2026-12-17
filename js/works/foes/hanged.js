// Moved unchanged from js/works/foes/extra.js.
import { TILE } from '../../config.js';
import { center } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { EXTRA } from './extra-tuning.js';
import { GORE, burst, look } from './extra-common.js';
import { ENV_OPTS } from '../../env/env.js';

// --- the Hanged ---------------------------------------------------------------------------------
function chainRoom(world, e, standable) {
  // How far the ground below the body is (probed per 4 px, once). With standable=false it
  // is solid rock only — the drop's limit, capped at the chain's length by the caller.
  // With standable=true a one-way plank counts too: that is the first surface a player
  // can stand under the foe on (triggerReach decides whether the band must reach it).
  // Probes stop at the world bottom, where
  // isSolidTile is never solid.
  const lv = world.level, x0 = e.spawnX + 2, x1 = e.spawnX + e.w - 2;
  const at = (x, y) => lv.isSolidAt(x, y)
    || (standable && lv.kindAt && lv.kindAt(Math.floor(x / TILE), Math.floor(y / TILE)) === 2);
  let d = 0;
  const toBottom = Math.max(0, lv.height - (e.spawnY + e.h));
  while (d < toBottom && !at(x0, e.spawnY + e.h + d + 4) && !at(x1, e.spawnY + e.h + d + 4)) d += 4;
  return d;
}
function standTop(world, x, y) {
  // Top of the first solid or plank surface at or below y in the column at x, or null.
  const lv = world.level;
  for (let yy = y + 4; yy < lv.height; yy += 4) {
    if (lv.isSolidAt(x, yy) || (lv.kindAt && lv.kindAt(Math.floor(x / TILE), Math.floor(yy / TILE)) === 2)) return Math.floor(yy / TILE) * TILE;
  }
  return null;
}
function triggerReach(world, e, H) {
  // How far below its centre a player may be and still be "under" the foe. Normally the
  // fixed band — but a Hanged with no standable surface in its own or a neighbouring
  // column within that band (the tall B1/C4 shafts, W5-1) could never be triggered by
  // standing under it at all, so for those the reach extends to the floor in its column.
  // Foes that already trigger from a nearby ledge keep the old band exactly: reaching
  // past their ledge to a lower floor would drop them early, onto the climbing player.
  const lv = world.level, cy = e.spawnY + e.h / 2, cx = e.spawnX + e.w / 2, halfP = (world.player.h || 26) / 2;
  const gc = Math.floor(cx / TILE);
  for (const cc of [gc - 1, gc, gc + 1]) {
    if (cc < 0 || cc >= lv.cols) continue;
    const top = standTop(world, cc * TILE + TILE / 2, cy);
    if (top === null) continue;
    const dy = top - halfP - cy;
    if (dy > 0 && dy < H.below) return H.below;
  }
  return Math.max(H.below, (e.floor || 0) + e.h);
}
registerEnemyKind('wk_hanged', {
  w: EXTRA.hanged.w, h: EXTRA.hanged.h, hp: EXTRA.hanged.hp, anchored: true,
  init(e) { e.state = 'high'; e.t = 0; e.drop = 0; e.fallV = 0; e.room = null; e.floor = null; e.reach = null; },
  update(world, e, dt) {
    const H = EXTRA.hanged;
    if (e.room === null) { e.floor = chainRoom(world, e, true); e.room = Math.min(H.maxDrop, chainRoom(world, e, false)); e.reach = triggerReach(world, e, H); }
    e.t += dt;
    const c = { x: e.spawnX + e.w / 2, y: e.spawnY + e.h / 2 }, pc = center(world.player);
    if (e.state === 'high') {
      e.drop = Math.max(0, e.drop - H.winch * dt);
      const under = Math.abs(pc.x - c.x) < H.band && pc.y > c.y && pc.y - c.y < e.reach;
      if (e.drop === 0 && under && e.stunT <= 0 && e.room > 8) { e.state = 'shiver'; e.t = 0; play('enemyCharge', { e }); }
    } else if (e.state === 'shiver') {
      if (e.t >= H.shiver) { e.state = 'fall'; e.t = 0; e.fallV = 0; }
    } else if (e.state === 'fall') {
      e.fallV = Math.min(H.maxFall, e.fallV + H.fall * dt);
      e.drop = Math.min(e.room, e.drop + e.fallV * dt);
      if (e.drop >= e.room) { e.state = 'low'; e.t = 0; world.effects.addShake(1.5); }
    } else if (e.state === 'low' && e.t >= H.low) { e.state = 'high'; e.t = 0; }
    e.x = e.spawnX + (e.state === 'shiver' && !ENV_OPTS.reduceMotion ? (Math.floor(e.t * 30) % 2 ? 1 : -1) : 0);
    e.y = e.spawnY + Math.round(e.drop);
    e.vx = 0; e.vy = e.state === 'fall' ? e.fallV : 0;
    e.grabbed = false;
  },
  ...look('wk_hanged', 'wk_carrier', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 2.4) % 2)),
  onDeath(world, e) { burst(world, e, GORE, 12); play('hurt', { e, ev: 'death' }); },
});
