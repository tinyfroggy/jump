import { SNIPER as TUNING } from '../tuning.js';
import { norm, rand } from '../core/math.js';
import { play } from '../core/audio.js';
import { damageEnemy, pushEnemy } from '../entities/enemy.js';
import { launch, stepProjectiles, renderProjectiles } from './projectile.js';
import { directionalRecoil, recoilPuff } from './recoil.js';

const ID = 'sniper';

// Anisotropic recoil. The projectile follows the aim exactly; the push is scaled
// per axis, so the movement vector bends toward horizontal. The scaled vector is
// used as-is (its length is the push speed), so vertical power is never restored
// by normalisation. Diagonals blend smoothly: no angle thresholds.
export function sniperPush(aim) {
  const tx = -aim.x * TUNING.recoilX, ty = -aim.y * TUNING.recoilY;
  const d = norm(tx, ty);
  return { dir: { x: d.x, y: d.y }, speed: d.len };
}

const BULLET = {
  onSolid(world, b) {
    for (let k = 0; k < 6; k++) {
      world.effects.particle(b.x, b.y, -b.vx * 0.06 + rand(-50, 50), -b.vy * 0.06 + rand(-50, 50), 0.25, '#ffffff', 200);
    }
  },
  onEnemy(world, b, e) {
    const d = norm(b.vx, b.vy);
    pushEnemy(e, d.x * TUNING.knock, d.y * TUNING.knock - TUNING.lift);
    damageEnemy(world, e, TUNING.damage, 'sniper');
  },
  onFly(world, b) {
    if (b.trail) world.effects.line(b.trail.x, b.trail.y, b.x, b.y, TUNING.tracerLife, '#f6f0d0');
    b.trail = { x: b.x, y: b.y };
  },
};

function fire(world, st, shot) {
  world.effects.spawn('fx_muzzle', shot.origin.x, shot.origin.y, { ang: shot.ang });
  world.effects.addShake(1.5);
  play('sniper');
  const b = launch(shot, TUNING.speed, TUNING.life);
  b.trail = { x: shot.origin.x, y: shot.origin.y };
  st.bullets.push(b);
  const push = sniperPush(shot.aim);
  directionalRecoil(world, push.dir, push.speed, TUNING);
  recoilPuff(world, push.dir, 8);
}

export default {
  id: ID,
  name: 'SNIPER',
  sprite: 'weapon_sniper',
  icon: 'icon_sniper',
  get cooldown() { return TUNING.cooldown; },
  kick: true,
  kickPixels: 4,
  get rounds() { return TUNING.rounds; },
  get reload() { return TUNING.reload; },
  get reloadDelay() { return TUNING.reloadDelay; },
  tuning: TUNING,
  help: 'SNIPER: huge sideways push, weak upward push · 1 round, reloads in air or on the ground',
  createState: () => ({ bullets: [] }),
  fire,
  update(world, st, dt) {
    st.bullets = stepProjectiles(world, st.bullets, dt, BULLET);
  },
  renderWorld(g, world, st) {
    renderProjectiles(g, st.bullets, 'proj_sniper');
  },
};
