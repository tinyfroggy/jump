// The guard reflex shared by the scripted players (the route bot in routes.mjs, the boss bots in
// tests/works/bosses/bosses.test.mjs, the clip scripts in clip-scripts.mjs). Foes shoot at the
// player (tracker shrieks, salvager slag, the sentry's lance); a player sees a shot coming and
// slashes it back, since the sword's deflect window returns any deflectable shot. shotToGuard()
// names the shot to slash at this step, or null: a deflectable enemy shot closing on the body that
// is inside sword reach now or will be within `look` seconds, while the sword is ready.
import { SWORD } from '../../js/tuning.js';
import { weaponPivot } from '../../js/entities/player.js';

export const GUARD_LOOK = 0.06; // s

export function shotToGuard(w, { look = GUARD_LOOK, pad = 0 } = {}) {
  const p = w.player, sw = w.sword;
  if (!sw || sw.cooldown > 1e-9 || sw.slash) return null;
  if (p.invulnT > 0 || p.iframeT > 0) return null;
  const pv = weaponPivot(p), cx = p.x + p.w / 2, cy = p.y + p.h / 2;
  let best = null, bestD = Infinity;
  for (const o of w.hostiles) {
    if (o.dead || o.owner !== 'enemy' || o.deflectable === false || o.ignoredPlayer) continue;
    if (Math.hypot(o.vx, o.vy) < 1) continue;
    if ((cx - o.x) * o.vx + (cy - o.y) * o.vy <= 0) continue; // moving away from the body
    const nx = o.x + o.vx * look, ny = o.y + o.vy * look;
    const d = Math.min(Math.hypot(o.x - pv.x, o.y - pv.y), Math.hypot(nx - pv.x, ny - pv.y));
    if (d > SWORD.reach + (o.r || 3) + pad) continue;
    if (d < bestD) { bestD = d; best = o; }
  }
  return best;
}
