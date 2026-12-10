import { norm, rand } from '../core/math.js';
import { play } from '../core/audio.js';
import { endAbility, spendCharge } from '../entities/player.js';
import { damageEnemy } from '../entities/enemy.js';
import { launch, stepProjectiles, renderProjectiles } from './projectile.js';

const ID = 'pistol';

const TUNING = {
  speed: 720, life: 0.6,
  recoil: 300, perpKeep: 0.25, dashTime: 0.16, dashGravity: 0.12, wallLock: 0.08,
  airShots: 1, reload: 0.7,
  knock: 140, lift: 40, damage: 1,
};

function recoil(world) {
  const p = world.player;
  if (!p.grounded) {
    if (!spendCharge(p, ID)) return;
  }
  const r = { x: -p.aim.x, y: -p.aim.y };
  let along = p.vx * r.x + p.vy * r.y;
  if (along < TUNING.recoil) {
    p.vx += r.x * (TUNING.recoil - along);
    p.vy += r.y * (TUNING.recoil - along);
    along = TUNING.recoil;
  }
  const px = p.vx - r.x * along, py = p.vy - r.y * along;
  p.vx = r.x * along + px * TUNING.perpKeep;
  p.vy = r.y * along + py * TUNING.perpKeep;
  endAbility(p);
  p.lowGravT = TUNING.dashTime;
  p.lowGravScale = TUNING.dashGravity;
  p.jumping = false;
  p.wallLockT = TUNING.wallLock;
  for (let i = 0; i < 5; i++) {
    world.effects.particle(p.x + p.w / 2, p.y + p.h / 2, r.x * -40 + rand(-30, 30), r.y * -40 + rand(-30, 30), 0.25, '#c8bca8', 0);
  }
}

const BULLET = {
  onSolid(world, b) {
    for (let k = 0; k < 4; k++) {
      world.effects.particle(b.x, b.y, -b.vx * 0.1 + rand(-40, 40), -b.vy * 0.1 + rand(-40, 40), 0.2, '#fff2a0', 200);
    }
  },
  onEnemy(world, b, e) {
    const d = norm(b.vx, b.vy);
    e.vx += d.x * TUNING.knock;
    e.vy += d.y * TUNING.knock - TUNING.lift;
    damageEnemy(world, e, TUNING.damage);
  },
};

function fire(world, st, shot) {
  world.effects.spawn('fx_muzzle', shot.origin.x, shot.origin.y, { ang: shot.ang });
  play('pistol');
  st.bullets.push(launch(shot, TUNING.speed, TUNING.life));
  recoil(world);
}

export default {
  id: ID,
  name: 'PISTOL',
  sprite: 'weapon_pistol',
  icon: 'icon_pistol',
  cooldown: 0.35,
  kick: true,
  airCharges: TUNING.airShots,
  recharge: TUNING.reload,
  tuning: TUNING,
  help: 'PISTOL: recoil pushes you straight away from the shot (1 air shot, recharges on the ground)',
  createState: () => ({ bullets: [] }),
  fire,
  update(world, st, dt) {
    st.bullets = stepProjectiles(world, st.bullets, dt, BULLET);
  },
  renderWorld(g, world, st) {
    renderProjectiles(g, st.bullets, 'proj_bullet');
  },
};
