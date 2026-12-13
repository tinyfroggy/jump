// The Unending Works: three extra foes (MV-04, after the user chose the Astra cast as the default
// and kept the Claude cast's Carrier, Tracker and Conduit voice as new enemies). Each has its own
// small behaviour, built from the same parts as the proven chapter kinds (moveBody, fireHostile,
// the shared hit / pogo / hook / deflection rules), so every weapon works on it without special
// cases. Every attack is telegraphed.
//   hanged (h)  THE HANGED    sewn into a sack on a chain under the ceiling. Stand under it and it
//                             shivers (its eyes open) for 0.4 s, then drops on its chain to the
//                             floor (or its chain's length), hangs there, and is winched back up.
//                             Contact hurts; 2 HP; regrows after 4.5 s. A pogo target when low.
//   flayer (f)  THE FLAYER    a flying head on an opened ribcage. Drifts after you like a tracker,
//                             then holds still and stares (0.5 s), lunges in a straight line, and
//                             sags spent for 0.8 s: harmless and open while spent. 2 HP; regrows.
//   crier  (w)  THE CRIER     a face and many hands in a length of glass pipe. With a line of sight
//                             inside its range its mouth works faster (0.6 s), then it shouts a
//                             fan of three slow, deflectable shots. 4 HP; does not regrow.
// Deterministic: no randomness (positions, timers and directions only).
import { center, norm, approach } from '../core/math.js';
import { play } from '../core/audio.js';
import { ART, drawSprite } from '../core/art.js';
import { moveBody } from '../world/physics.js';
import { registerEnemyKind } from '../entities/enemy.js';
import { fireHostile } from '../entities/hostile.js';
import { drawLookFoe, drawLookFoeDead } from './look.js';
import { drawCustomFoe } from './custom-art.js';

export const EXTRA = {
  hanged: { w: 14, h: 16, hp: 3, respawn: 4.5, band: 20, below: 150, shiver: 0.4, fall: 900, maxFall: 320, maxDrop: 112, low: 0.9, winch: 46 },
  flayer: { w: 10, h: 10, hp: 3, respawn: 5, aggro: 140, leash: 130, speed: 34, near: 104, stare: 0.5, lunge: 0.42, lungeSpeed: 175, spent: 0.8, cool: 1.3 },
  crier: { w: 16, h: 26, hp: 5, range: 210, interval: 2.6, telegraph: 0.6, speed: 92, spread: 0.3, n: 3 },
};

const GORE = ['#d39953', '#7a4a2a', '#f6cf75', '#3b2d37'];
function burst(world, e, colors, n) {
  const c = center(e);
  // Fixed fan (no randomness): n particles evenly around the centre.
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, s = 70 + (i % 3) * 30;
    world.effects.particle(c.x, c.y, Math.cos(a) * s, Math.sin(a) * s - 30, 0.45, colors[i % colors.length], 300);
  }
}
const lineOfSight = (world, a, b) => {
  const lv = world.level, n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
  for (let i = 1; i < n; i++) if (lv.isSolidAt(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  return true;
};
// Fallback look (no Works art loaded: Node, or before the first frame).
function fallback(g, e, key, i) {
  const a = ART[key];
  const img = a && (a[i] || a[0]);
  if (img) drawSprite(g, img, e.x + e.w / 2, e.y + e.h / 2, { flip: e.dir < 0 });
}
const look = (kind, key, frame) => ({
  render(g, e, world) { if (!drawCustomFoe(g, e, kind, kind !== 'wk_crier') && !drawLookFoe(g, e, world, kind)) fallback(g, e, key, frame(e)); },
  renderDead(g, e, world) { drawLookFoeDead(g, e, world, kind); },
});

// --- the Hanged ---------------------------------------------------------------------------------
function chainRoom(world, e, H) {
  // How far the body can drop before it would touch solid ground (probed per 4 px, once).
  const lv = world.level, x0 = e.spawnX + 2, x1 = e.spawnX + e.w - 2;
  let d = 0;
  while (d < H.maxDrop && !lv.isSolidAt(x0, e.spawnY + e.h + d + 4) && !lv.isSolidAt(x1, e.spawnY + e.h + d + 4)) d += 4;
  return d;
}
registerEnemyKind('wk_hanged', {
  w: EXTRA.hanged.w, h: EXTRA.hanged.h, hp: EXTRA.hanged.hp, anchored: true, respawn: EXTRA.hanged.respawn,
  init(e) { e.state = 'high'; e.t = 0; e.drop = 0; e.fallV = 0; e.room = null; },
  update(world, e, dt) {
    const H = EXTRA.hanged;
    if (e.room === null) e.room = chainRoom(world, e, H);
    e.t += dt;
    const c = { x: e.spawnX + e.w / 2, y: e.spawnY + e.h / 2 }, pc = center(world.player);
    if (e.state === 'high') {
      e.drop = Math.max(0, e.drop - H.winch * dt);
      const under = Math.abs(pc.x - c.x) < H.band && pc.y > c.y && pc.y - c.y < H.below;
      if (e.drop === 0 && under && e.stunT <= 0 && e.room > 8) { e.state = 'shiver'; e.t = 0; play('enemyCharge', { e }); }
    } else if (e.state === 'shiver') {
      if (e.t >= H.shiver) { e.state = 'fall'; e.t = 0; e.fallV = 0; }
    } else if (e.state === 'fall') {
      e.fallV = Math.min(H.maxFall, e.fallV + H.fall * dt);
      e.drop = Math.min(e.room, e.drop + e.fallV * dt);
      if (e.drop >= e.room) { e.state = 'low'; e.t = 0; world.effects.addShake(1.5); }
    } else if (e.state === 'low' && e.t >= H.low) { e.state = 'high'; e.t = 0; }
    e.x = e.spawnX + (e.state === 'shiver' ? (Math.floor(e.t * 30) % 2 ? 1 : -1) : 0);
    e.y = e.spawnY + Math.round(e.drop);
    e.vx = 0; e.vy = e.state === 'fall' ? e.fallV : 0;
    e.grabbed = false;
  },
  ...look('wk_hanged', 'wk_carrier', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 2.4) % 2)),
  onDeath(world, e) { burst(world, e, GORE, 12); play('hurt', { e, ev: 'death' }); },
});

// --- the Flayer ---------------------------------------------------------------------------------
registerEnemyKind('wk_flayer', {
  w: EXTRA.flayer.w, h: EXTRA.flayer.h, hp: EXTRA.flayer.hp, anchored: false, respawn: EXTRA.flayer.respawn,
  init(e) { e.homeX = e.spawnX; e.homeY = e.spawnY; e.vx = 0; e.vy = 0; e.state = 'drift'; e.t = 0; e.cool = 0; e.lx = 0; e.ly = 0; },
  update(world, e, dt) {
    const F = EXTRA.flayer, c = center(e), pc = center(world.player);
    const d = norm(pc.x - c.x, pc.y - c.y), home = norm(e.homeX - e.x, e.homeY - e.y);
    e.t += dt;
    e.cool = Math.max(0, e.cool - dt);
    let tx = 0, ty = 0, rate = 200;
    if (e.stunT > 0 && e.state !== 'spent') { e.state = 'drift'; e.t = 0; }
    if (e.state === 'drift') {
      ty = Math.sin(e.animT * 2.2) * 8;
      const leashed = Math.hypot(e.x - e.homeX, e.y - e.homeY) < F.leash;
      if (d.len < F.aggro && leashed) { tx = d.x * F.speed; ty += d.y * F.speed; }
      else if (home.len > 2) { tx = home.x * F.speed; ty += home.y * F.speed; }
      if (e.stunT > 0) { tx = 0; ty = 0; }
      else if (d.len < F.near && leashed && e.cool <= 0 && lineOfSight(world, c, pc)) { e.state = 'stare'; e.t = 0; play('enemyCharge', { e }); }
    } else if (e.state === 'stare') {
      rate = 400; // brakes hard, so the stare reads as a stop
      if (e.t >= F.stare) { const a = norm(pc.x - c.x, pc.y - c.y); e.lx = a.len ? a.x : e.dir; e.ly = a.len ? a.y : 0; e.state = 'lunge'; e.t = 0; }
    } else if (e.state === 'lunge') {
      tx = e.lx * F.lungeSpeed; ty = e.ly * F.lungeSpeed; rate = 2000;
      const before = { x: e.x, y: e.y };
      if (e.t >= F.lunge) { e.state = 'spent'; e.t = 0; }
      e.vx = tx; e.vy = ty;
      moveBody(world.level, e, dt);
      // Stopped by a wall or ceiling: the lunge ends there.
      if (Math.hypot(e.x - before.x, e.y - before.y) < F.lungeSpeed * dt * 0.3) { e.state = 'spent'; e.t = 0; }
      if (Math.abs(e.vx) > 2) e.dir = Math.sign(e.vx);
      return;
    } else if (e.state === 'spent') {
      ty = 10; rate = 300; // sags
      if (e.t >= F.spent) { e.state = 'drift'; e.t = 0; e.cool = F.cool; }
    }
    e.vx = approach(e.vx, tx, rate * dt);
    e.vy = approach(e.vy, ty, rate * dt);
    moveBody(world.level, e, dt);
    if (Math.abs(e.vx) > 2) e.dir = Math.sign(e.vx);
  },
  ...look('wk_flayer', 'wk_tracker', e => (e.hurtT > 0 ? 2 : Math.floor(e.animT * 4) % 2)),
  onDeath(world, e) { burst(world, e, ['#f6cf75', '#d39953', '#ffffff', '#7a4a2a'], 12); play('hurt', { e, ev: 'death' }); },
});

// --- the Crier ----------------------------------------------------------------------------------
registerEnemyKind('wk_crier', {
  w: EXTRA.crier.w, h: EXTRA.crier.h, hp: EXTRA.crier.hp, anchored: true,
  init(e) { e.interval = EXTRA.crier.interval; e.fireT = e.interval * 0.6; e.shouts = 0; },
  update(world, e, dt) {
    const C = EXTRA.crier;
    e.x = e.spawnX; e.y = e.spawnY; e.vx = 0; e.vy = 0; e.grabbed = false;
    const c = { x: e.x + e.w / 2, y: e.y + 8 }, pc = center(world.player); // the mouth sits high in the pipe
    const dist = Math.hypot(pc.x - c.x, pc.y - c.y);
    if (e.stunT > 0) { e.fireT = Math.max(e.fireT, C.telegraph + 0.25); return; }
    if (dist > C.range || !lineOfSight(world, c, pc)) { e.fireT = Math.max(e.fireT, C.telegraph + 0.1); return; }
    e.fireT -= dt;
    if (e.fireT > 0) return;
    e.fireT += e.interval;
    e.shouts++;
    const a = Math.atan2(pc.y - c.y, pc.x - c.x);
    for (let i = 0; i < C.n; i++) {
      const ai = a + (i - (C.n - 1) / 2) * C.spread;
      fireHostile(world, e, c.x + Math.cos(ai) * 8, c.y + Math.sin(ai) * 8, Math.cos(ai) * C.speed, Math.sin(ai) * C.speed, 4);
    }
  },
  ...look('wk_crier', 'wk_eye', e => (e.hurtT > 0 ? 2 : e.fireT < EXTRA.crier.telegraph ? 1 : 0)),
  onDeath(world, e) { burst(world, e, ['#c9b9ae', '#e6ddcc', '#9c8a8c', '#34203a'], 16); play('explosion', { e, ev: 'death' }); world.effects.addShake(2); },
});

// Contact: the Hanged and the Crier always (alive); the Flayer except while spent.
export function extraHurts(e) {
  if (e.kind === 'wk_flayer') return e.state !== 'spent';
  return e.kind === 'wk_hanged' || e.kind === 'wk_crier';
}
