import { PISTOL as TUNING } from '../tuning.js';
import { norm, rand } from '../core/math.js';
import { play } from '../core/audio.js';
import { damageEnemy, pushEnemy } from '../entities/enemy.js';
import { launch, stepProjectiles, renderProjectiles } from './projectile.js';
import { directionalRecoil, recoilPuff } from './recoil.js';

const ID = 'pistol';

const BULLET = {
  onSolid(world, b) {
    for (let k = 0; k < 4; k++) {
      world.effects.particle(b.x, b.y, -b.vx * 0.1 + rand(-40, 40), -b.vy * 0.1 + rand(-40, 40), 0.2, '#fff2a0', 200);
    }
  },
  onEnemy(world, b, e) {
    const d = norm(b.vx, b.vy);
    pushEnemy(e, d.x * TUNING.knock, d.y * TUNING.knock - TUNING.lift);
    damageEnemy(world, e, TUNING.damage, 'pistol');
  },
};

// One real round: the arsenal has already spent it (ground or air) before this runs.
function fire(world, st, shot) {
  world.effects.spawn('fx_muzzle', shot.origin.x, shot.origin.y, { ang: shot.ang });
  play('pistol');
  st.bullets.push(launch(shot, TUNING.speed, TUNING.life));
  const r = { x: -shot.aim.x, y: -shot.aim.y };
  directionalRecoil(world, r, TUNING.recoil, TUNING);
  recoilPuff(world, r);
}

export default {
  id: ID,
  name: 'PISTOL',
  sprite: 'weapon_pistol',
  icon: 'icon_pistol',
  get cooldown() { return TUNING.cooldown; },
  kick: true,
  get rounds() { return TUNING.rounds; },
  get reload() { return TUNING.reload; },
  get reloadDelay() { return TUNING.reloadDelay; },
  tuning: TUNING,
  help: 'PISTOL: recoil pushes you straight away from the shot · 2 rounds, reloads in air or on the ground',
  createState: () => ({ bullets: [] }),
  fire,
  update(world, st, dt) {
    st.bullets = stepProjectiles(world, st.bullets, dt, BULLET);
  },
  renderWorld(g, world, st) {
    renderProjectiles(g, st.bullets, 'proj_bullet');
  },
};
