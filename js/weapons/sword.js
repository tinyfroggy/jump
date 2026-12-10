import { MOVE } from '../config.js';
import { center, norm, rand, pick } from '../core/math.js';
import { frameAt, drawPivoted } from '../core/art.js';
import { play } from '../core/audio.js';
import { endAbility, startAbility, spendCharge, weaponPivot, playerSprite } from '../entities/player.js';
import { damageEnemy } from '../entities/enemy.js';
import { moveBody } from '../world/physics.js';

const ID = 'sword';

const TUNING = {
  slashTime: 0.18, sweep: 1.1, reach: 22, arcDot: 0.15,
  damage: 1, knock: 220, lift: 80,
  groundLunge: 220, lungeAimX: 0.3,
  airDashes: 1, reload: 0.6, airDashSpeed: 420, airDashTime: 0.15, dashKeep: 0.45, ghostChance: 0.5,
  pogoV: 320, pogoAimY: 0.5,
};

const SPARK_COLORS = ['#ffffff', '#c8f0ff'];

function createDash(dir) {
  let t = TUNING.airDashTime;
  const keep = p => { p.vx *= TUNING.dashKeep; p.vy *= TUNING.dashKeep; };
  return {
    update(world, dt) {
      const p = world.player;
      if (p.bufferT > 0) {
        p.ability = null;
        keep(p);
        return false;
      }
      t -= dt;
      p.vx = dir.x * TUNING.airDashSpeed;
      p.vy = dir.y * TUNING.airDashSpeed;
      if (t <= 0) keep(p);
      moveBody(world.level, p, dt);
      if (t <= 0 || p.hitX || p.hitY) p.ability = null;
      if (Math.random() < TUNING.ghostChance) {
        const s = playerSprite(p);
        world.effects.ghost(s.img, p.x + p.w / 2, p.y + p.h, s.flip);
      }
      return true;
    },
  };
}

function slash(world, st, shot) {
  const p = world.player, a = shot.aim;
  st.slash = { t: 0, ang: shot.ang, flip: a.x < 0, hit: new Set() };
  play('slash');
  endAbility(p);
  if (!p.grounded && spendCharge(p, ID)) {
    st.dash = createDash({ x: a.x, y: a.y });
    startAbility(p, st.dash);
    p.jumping = false;
    p.lowGravT = 0;
  } else if (p.grounded && Math.abs(a.x) > TUNING.lungeAimX) {
    p.vx = Math.sign(a.x) * Math.max(Math.abs(p.vx), TUNING.groundLunge);
  }
}

function strike(world, st, e, a) {
  const p = world.player, ec = center(e);
  st.slash.hit.add(e);
  e.vx += a.x * TUNING.knock;
  e.vy += a.y * TUNING.knock - TUNING.lift;
  damageEnemy(world, e, TUNING.damage);
  world.effects.addShake(2);
  for (let i = 0; i < 6; i++) {
    world.effects.particle(ec.x, ec.y, a.x * 80 + rand(-60, 60), a.y * 80 + rand(-60, 60), 0.25, pick(SPARK_COLORS), 100);
  }
  if (p.grounded) return;
  p.charges[ID] = p.chargeMax[ID];
  p.airJumps = MOVE.airJumps;
  if (a.y > TUNING.pogoAimY) {
    if (p.ability === st.dash) p.ability = null;
    p.vy = -TUNING.pogoV;
    p.jumping = false;
  }
}

function update(world, st, dt) {
  const sl = st.slash;
  if (!sl) return;
  sl.t += dt;
  if (sl.t >= TUNING.slashTime) { st.slash = null; return; }
  const pv = weaponPivot(world.player), a = { x: Math.cos(sl.ang), y: Math.sin(sl.ang) };
  for (const e of world.enemies) {
    if (e.dead || sl.hit.has(e)) continue;
    const ec = center(e), d = norm(ec.x - pv.x, ec.y - pv.y);
    if (d.len > TUNING.reach + e.w / 2 || d.x * a.x + d.y * a.y < TUNING.arcDot) continue;
    strike(world, st, e, a);
  }
}

export default {
  id: ID,
  name: 'SWORD',
  sprite: 'weapon_sword',
  icon: 'icon_sword',
  cooldown: 0.4,
  kick: false,
  airCharges: TUNING.airDashes,
  recharge: TUNING.reload,
  tuning: TUNING,
  help: 'SWORD: slash · in the air = dash toward aim · hit an enemy mid-air = dash + double jump back, slash down on it = bounce',
  createState: () => ({ slash: null, dash: null }),
  fire: slash,
  update,
  heldPose(world, st) {
    const sl = st.slash;
    if (!sl) return null;
    const k = sl.t / TUNING.slashTime, dir = sl.flip ? -1 : 1;
    return { ang: sl.ang + dir * TUNING.sweep * (2 * k - 1), flip: sl.flip, kick: 0 };
  },
  renderOverlay(g, world, st) {
    const sl = st.slash;
    if (!sl) return;
    const pv = weaponPivot(world.player), img = frameAt('fx_slash', sl.t / TUNING.slashTime);
    drawPivoted(g, img, pv.x, pv.y, sl.ang, sl.flip, 0, -img.height / 2);
  },
};
