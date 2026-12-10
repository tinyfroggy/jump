import { norm, rand } from '../core/math.js';
import { play } from '../core/audio.js';
import { spendCharge } from '../entities/player.js';
import { damageEnemy } from '../entities/enemy.js';
import { launch, stepProjectiles, renderProjectiles } from './projectile.js';

const ID = 'machinegun';

const TUNING = {
  speed: 660, life: 0.5, spread: 0.07,
  rounds: 50, reload: 0.04, reloadDelay: 0.5,
  airPush: 34, airMaxPush: 210, airLock: 0.1,
  groundSlow: 0.35, slowTime: 0.12,
  knock: 45, lift: 10, damage: 1,
};

function recoil(world, aim) {
  const p = world.player;
  if (p.grounded) {
    p.slowT = TUNING.slowTime;
    p.slowScale = TUNING.groundSlow;
    return;
  }
  const r = { x: -aim.x, y: -aim.y };
  const before = p.vx * r.x + p.vy * r.y;
  const after = Math.min(before + TUNING.airPush, Math.max(before, TUNING.airMaxPush));
  p.vx += r.x * (after - before);
  p.vy += r.y * (after - before);
  p.jumping = false;
  p.wallLockT = Math.max(p.wallLockT, TUNING.airLock);
}

const BULLET = {
  onSolid(world, b) {
    for (let k = 0; k < 2; k++) {
      world.effects.particle(b.x, b.y, -b.vx * 0.1 + rand(-40, 40), -b.vy * 0.1 + rand(-40, 40), 0.15, '#fff2a0', 200);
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
  if (!spendCharge(world.player, ID)) return;
  const ang = shot.ang + rand(-TUNING.spread, TUNING.spread);
  const spread = { ...shot, ang, aim: { x: Math.cos(ang), y: Math.sin(ang) } };
  world.effects.spawn('fx_muzzle', shot.origin.x, shot.origin.y, { ang });
  play('machinegun');
  st.bullets.push(launch(spread, TUNING.speed, TUNING.life));
  recoil(world, shot.aim);
}

export default {
  id: ID,
  name: 'MACHINE GUN',
  sprite: 'weapon_machinegun',
  icon: 'icon_machinegun',
  cooldown: 0.07,
  auto: true,
  kick: true,
  airCharges: TUNING.rounds,
  recharge: TUNING.reload,
  rechargeDelay: TUNING.reloadDelay,
  tuning: TUNING,
  help: 'MACHINE GUN: hold fire · on the ground you walk slowly · in the air every shot pushes you away (50 rounds, reloads on the ground)',
  createState: () => ({ bullets: [] }),
  fire,
  update(world, st, dt) {
    st.bullets = stepProjectiles(world, st.bullets, dt, BULLET);
  },
  renderWorld(g, world, st) {
    renderProjectiles(g, st.bullets, 'proj_bullet');
  },
};
