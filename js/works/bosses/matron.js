// The Unending Works: B13 THE STITCH MATRON (optional mini boss of the Vertebrae, the Mending Loft).
//
// The Works' seamstress: a spool of red thread on her back, a long needle in one hand, the thread
// in two hooked hands. She keeps to the floor and faces the player. Every attack is telegraphed for
// at least 0.5 s and every opening is readable:
//   THREAD  burning sight-lines run from her fingers to you and follow you, then lock (they turn
//           bright) and a fan of needles flies along them. Move off the lines, or strike a needle as
//           it arrives: the returned needle flies into her pincushion heart (2 damage, any time).
//   LUNGE   she creeps in and draws the needle back (a dashed band shows its reach just above the
//           floor), then lances it along the floor: jump it. The needle sticks and she is spent,
//           bent over it: her body is open (sword and guns land, up to windowCap per lunge).
//   SEAM    (phase 2) she casts thread to the ceiling: marks show the columns where needles will
//           drop, one of them under you. Step out of the marked column before they fall.
// Standing at her skirts too long makes her lunge at once. She never deals contact damage: only
// the needles, the lance and the seams hurt. Phase 2 (at half HP): shorter telegraphs, more and
// faster needles, a longer lance, seams, a shorter opening, and a foe called in. A fixed attack
// order (no randomness) keeps every attempt the same script. Death (the room rebuilds) restarts
// the fight from phase 1 through create().
//
// The art is js/works/art/actors/matron.js (BOSSES.matron), which also draws renderFx.
import { TILE } from '../../config.js';
import { center, norm, rand } from '../../core/math.js';
import { ART } from '../../core/art.js';
import { play } from '../../core/audio.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { playerOverlapsBox } from '../../entities/hitboxes.js';
import { fireHostile } from '../../entities/hostile.js';
import { registerBoss } from './registry.js';
import { milk } from '../../core/palette.js';
import { ENV_OPTS } from '../../env/env.js';
import { loopFrame } from '../../core/frames.js';
import { T } from '../../chapter/room-level.js';
import {
  arenaOf, wellInside, addPart, place, overlaps, burst, clang, spawnAdds, tendAdds, dropAdds,
  clearEnemyShots, banner, drawBossBar,
} from './counterweight.js';

export const MT = {
  hp: 72, reflectDmg: 2, hitIframe: 0, windowCap: [Infinity, Infinity], maxHit: Infinity,
  wake: 6, // tiles: the fight starts once the player is grounded this far past every door
  intro: 1.2, transition: 1.4, death: 1.8,
  rest: [0.6, 0.4],
  creep: { speed: [40, 54], time: [0.9, 0.7] },
  // lock: the last part of the telegraph, when the lines stop following you.
  thread: { tele: [0.85, 0.65], lock: 0.25, n: [3, 4], gap: [0.09, 0.07], spread: 0.17, speed: [200, 230], after: 0.5 },
  // the lance: a band `h` tall whose bottom is `lift` px above the floor, from her hand to `reach`.
  lunge: { tele: [0.75, 0.6], reach: [104, 132], h: 12, lift: 4, hot: 0.2, spent: [1.8, 1.4], rise: 0.45, near: 40, hug: 0.7, creep: 70 },
  seam: { tele: [0.95, 0.8], w: 14, gap: 72, fall: 0.22, hot: 0.3, after: 0.35 },
  // Attack order per phase (cycles forever). A lunge also interrupts a rest or a creep.
  order: [['thread', 'creep', 'lunge', 'creep', 'thread', 'lunge'], ['seam', 'thread', 'lunge', 'creep', 'seam', 'lunge']],
  adds: [null, ['wk_salvager', 1]], // called in when the phase starts
  body: { w: 30, h: 84 },
  phaseName: ['THREAD', 'SEAM'],
};

// --- parts ------------------------------------------------------------------------------------
// The body is the only part: its hits go to the boss (open, or a returned needle), else it clangs.
// The body rect is centred on the floor line (straddlesFloor): its lower half sits in the
// floor tiles by design. It is never moved by moveBody, so the tile overlap is intentional
// (GAMEPLAY-5: soak checks exempt anchored, floor-straddling parts).
registerEnemyKind('mt_body', {
  w: MT.body.w, h: MT.body.h, hp: Infinity, anchored: true, straddlesFloor: true,
  init(e) { e.contact = false; },
  update() {},
  block(world, e, amount) { return !(e.boss && takeHit(world, e.boss, amount, e.hitBy === 'reflect')); },
  render() {},
});

// --- lifecycle --------------------------------------------------------------------------------
function create(world, run, info) {
  const A = arenaOf(world, info);
  // The needle frames come from the actor art; outside it they are rivets.
  if (!ART.wk_mt_needle) ART.wk_mt_needle = ART.wk_rivet;
  const st = {
    name: 'matron', info, A, active: false, defeated: false, phase: 1, hp: MT.hp, max: MT.hp,
    state: 'dormant', t: 0, time: 0, step: 0, iframe: 0, flash: 0, open: false, windowDmg: 0,
    bx: A.kx, face: -1, hug: 0, shots: 0, deathT: 0, aim: null, lance: 0, reach: 0, seams: [],
    log: [], hitsBy: {}, damage: 0,
  };
  st.body = addPart(world, 'mt_body', st.bx, A.floorY - MT.body.h / 2, { boss: st });
  return st;
}

const defeated = st => st.defeated;

function setState(st, s) { st.state = s; st.t = 0; }

function tele(st, kind, secs) {
  st.log.push({ kind, tele: +secs.toFixed(3), at: +st.time.toFixed(2), phase: st.phase });
  if (st.log.length > 256) st.log.splice(0, st.log.length - 256); // bounded: keep the newest telegraphs
}

function takeHit(world, st, amount, reflected) {
  if (!st.active || st.defeated || st.state === 'transition' || st.iframe > 0) { if (st.active) play('deflect', { boss: 'cw' }); return false; }
  const cap = MT.windowCap[st.phase - 1];
  let dmg = 0;
  if (reflected) dmg = MT.reflectDmg;
  else if (st.open && st.windowDmg < cap) dmg = Math.min(MT.maxHit, amount, cap - st.windowDmg);
  if (!dmg) { clang(world, st.body); return false; }
  if (!reflected) st.windowDmg += dmg;
  st.hp -= dmg;
  st.damage += dmg;
  st.iframe = MT.hitIframe;
  st.flash = 0.14;
  play('hurt', { boss: 'cw' });
  world.effects.addShake(2);
  const h = heart(st);
  burst(world, h.x, h.y, 10, ['#e2564a', '#ff8a6a', '#fffbd5'], 110, 0.4);
  if (st.hp <= 0) die(world, st);
  else if (st.phase === 1 && st.hp <= st.max / 2) toPhase2(world, st);
  return true;
}

function toPhase2(world, st) {
  st.phase = 2;
  st.open = false;
  st.step = 0;
  st.hug = 0;
  st.lance = 0;
  st.aim = null;
  clearEnemyShots(world);
  setState(st, 'transition');
  play('portal', { boss: 'cw', ev: 'phase' });
  world.effects.addShake(5);
  banner(world, 'THE STITCH MATRON', 'Phase 2: the seams come down from the ceiling', 2.4);
  if (MT.adds[1]) spawnAdds(world, st, ...MT.adds[1]);
}

function die(world, st) {
  st.hp = 0;
  st.defeated = true;
  st.active = false;
  st.open = false;
  st.lance = 0;
  st.seams = [];
  st.aim = null;
  clearEnemyShots(world);
  dropAdds(world, st);
  st.body.dead = true;
  st.body.respawnT = Infinity;
  setState(st, 'dying');
  play('explosion', { boss: 'cw', ev: 'die' });
  world.effects.addShake(7);
  burst(world, st.bx, st.A.floorY - 50, 40, ['#b8303c', '#e2564a', '#fffbd5', '#5d4370'], 200, 0.8);
}

// --- per step ---------------------------------------------------------------------------------
function update(world, st, dt) {
  const A = st.A, p = world.player, pc = center(p);
  tendAdds(world, st);
  st.t += dt;
  st.iframe = Math.max(0, st.iframe - dt);
  st.flash = Math.max(0, st.flash - dt);
  if (st.state === 'dying' || st.state === 'dead') { updateDeath(world, st, dt); return; }
  if (!st.active) {
    st.face = Math.sign(pc.x - st.bx) || st.face;
    if (wellInside(world, st.info, A, MT.wake)) {
      st.active = true;
      setState(st, 'intro');
      play('portal', { boss: 'cw', ev: 'wake' });
      world.effects.addShake(3);
      banner(world, 'THE STITCH MATRON', 'Leave the lines. Return the needles. Strike while she is spent', 2.6);
    }
    syncBody(st);
    return;
  }
  st.time += dt;
  const ph = st.phase - 1;
  // Standing at her skirts: a lunge interrupts a rest or a creep.
  const near = Math.abs(pc.x - st.bx) < MT.lunge.near && p.y + p.h > A.floorY - 24;
  st.hug = near ? st.hug + dt : 0;
  switch (st.state) {
    case 'intro':
      if (st.t > MT.intro) setState(st, 'rest');
      break;
    case 'transition':
      if (st.t > MT.transition) setState(st, 'rest');
      break;
    case 'rest':
      faceTo(st, pc.x);
      if (st.hug > MT.lunge.hug) startLunge(world, st);
      else if (st.t > MT.rest[ph]) nextAttack(world, st);
      break;
    case 'creep': {
      faceTo(st, pc.x);
      const goal = pc.x - st.face * 90; // she keeps the player at needle's length
      if (Math.abs(goal - st.bx) > 4) st.bx = clampX(A, st.bx + Math.sign(goal - st.bx) * MT.creep.speed[ph] * dt);
      if (st.hug > MT.lunge.hug) startLunge(world, st);
      else if (st.t > MT.creep.time[ph]) setState(st, 'rest');
      break;
    }
    // THREAD: the lines follow the player, lock, then the fan of needles flies along them.
    case 'thread_tele':
      if (st.t < MT.thread.tele[ph] - MT.thread.lock) { faceTo(st, pc.x); st.aim = { x: pc.x, y: pc.y }; }
      if (st.t > MT.thread.tele[ph]) { st.shots = 0; setState(st, 'thread_fire'); st.t = MT.thread.gap[ph]; }
      break;
    case 'thread_fire':
      if (st.shots < MT.thread.n[ph] && st.t >= MT.thread.gap[ph]) { st.t = 0; fireNeedle(world, st, st.shots, MT.thread.n[ph], MT.thread.speed[ph]); st.shots++; }
      if (st.shots >= MT.thread.n[ph] && st.t > MT.thread.after) { st.aim = null; setState(st, 'rest'); }
      break;
    // LUNGE: she creeps in drawing the needle back, then lances along the floor; it sticks.
    case 'lunge_tele': {
      const k = MT.lunge.tele[ph];
      if (st.t < k * 0.6) {
        faceTo(st, pc.x);
        const goal = pc.x - st.face * (st.reach * 0.6);
        if (Math.abs(goal - st.bx) > 4) st.bx = clampX(A, st.bx + Math.sign(goal - st.bx) * MT.lunge.creep * dt);
      }
      if (st.t > k) {
        st.lance = MT.lunge.hot;
        play('explosion', { boss: 'cw', ev: 'crush' });
        world.effects.addShake(4);
        const tip = lanceBox(st);
        burst(world, st.face > 0 ? tip.x + tip.w : tip.x, A.floorY - 8, 14, ['#c3d9d6', '#fffbd5', '#b8303c'], 140, 0.4);
        setState(st, 'lunge');
      }
      break;
    }
    case 'lunge':
      if (st.t > MT.lunge.hot) { st.open = true; st.windowDmg = 0; setState(st, 'spent'); }
      break;
    case 'spent':
      if (st.t > MT.lunge.spent[ph]) { st.open = false; setState(st, 'rise'); }
      break;
    case 'rise':
      if (st.t > MT.lunge.rise) setState(st, 'rest');
      break;
    // SEAM: marked columns, then needles drop through them from the ceiling.
    case 'seam_tele':
      if (st.t > MT.seam.tele[ph]) {
        for (const s of st.seams) s.on = true;
        play('enemyCharge', { boss: 'cw', kind: 'rivets', dur: MT.seam.fall });
        setState(st, 'seam');
      }
      break;
    case 'seam':
      if (st.t > MT.seam.fall + MT.seam.hot + MT.seam.after) { st.seams = []; setState(st, 'rest'); }
      break;
  }
  // The lance hurts for a moment along its band.
  if (st.lance > 0) {
    st.lance = Math.max(0, st.lance - dt);
    const b = lanceBox(st);
    if (playerOverlapsBox(p, world, b.x, b.y, b.w, b.h, 1) && world.damagePlayer) world.damagePlayer(1, st.bx + st.face * 40, b.y + b.h / 2, 'mt_lunge');
  }
  // The seams hurt from when their needles reach the floor until they are pulled up again.
  if (st.state === 'seam' && st.t > MT.seam.fall && st.t < MT.seam.fall + MT.seam.hot) {
    if (st.t - dt <= MT.seam.fall) { world.effects.addShake(3); for (const s of st.seams) burst(world, s.x, A.floorY - 2, 8, ['#c3d9d6', '#e2564a'], 90, 0.35); }
    for (const s of st.seams) if (playerOverlapsBox(p, world, s.x - MT.seam.w / 2, s.top, MT.seam.w, A.floorY - s.top, 1) && world.damagePlayer) world.damagePlayer(1, s.x, pc.y, 'mt_seam');
  }
  // Needles the player returned home in on her pincushion heart (they always connect once deflected).
  const h = heart(st);
  for (const o of world.hostiles) {
    if (!o.mtNeedle || o.owner !== 'player' || o.dead) continue;
    const d = norm(h.x - o.x, h.y - o.y), s = Math.max(220, Math.hypot(o.vx, o.vy));
    o.vx = d.x * s;
    o.vy = d.y * s;
    o.life = Math.max(o.life, 0.5);
  }
  syncBody(st);
}

function nextAttack(world, st) {
  const ph = st.phase - 1, order = MT.order[ph], kind = order[st.step % order.length];
  st.step++;
  if (kind === 'creep') { setState(st, 'creep'); return; }
  if (kind === 'lunge') { startLunge(world, st); return; }
  if (kind === 'thread') {
    const pc = center(world.player);
    st.aim = { x: pc.x, y: pc.y };
    play('enemyCharge', { boss: 'cw', kind: 'rivets', dur: MT.thread.tele[ph] });
    tele(st, 'thread', MT.thread.tele[ph]);
    setState(st, 'thread_tele');
    return;
  }
  // seam: one column under the player, the rest every `gap` px both ways across the floor
  const A = st.A, x0 = center(world.player).x, g = MT.seam.gap, m = MT.seam.w / 2 + 2;
  st.seams = [];
  for (let x = x0 - Math.floor((x0 - A.left - m) / g) * g; x <= A.right - m; x += g) st.seams.push({ x, top: ceilAt(world, A, x), on: false });
  play('enemyCharge', { boss: 'cw', kind: 'sweep', dur: MT.seam.tele[ph] });
  tele(st, 'seam', MT.seam.tele[ph]);
  setState(st, 'seam_tele');
}

function startLunge(world, st) {
  const ph = st.phase - 1;
  st.hug = 0;
  st.reach = MT.lunge.reach[ph];
  play('enemyCharge', { boss: 'cw', kind: 'sweep', dur: MT.lunge.tele[ph] });
  tele(st, 'lunge', MT.lunge.tele[ph]);
  setState(st, 'lunge_tele');
}

// The underside of the ceiling above x (px): where a seam's needle drops from.
function ceilAt(world, A, x) {
  const level = world.level, c = Math.floor(x / TILE);
  let r = A.floorRow - 1;
  while (r > 0 && level.kindAt(c, r - 1) !== T.SOLID) r--;
  return r * TILE;
}

// Where her thread hand is, where her heart is, and the lance's hurting band.
export function hand(st) { return { x: st.bx + st.face * 38, y: st.A.floorY - 62 }; }
export function heart(st) { return { x: st.bx + st.face * 10, y: st.A.floorY - 60 }; }
export function lanceBox(st) {
  const A = st.A, x0 = st.bx + st.face * 12, x1 = Math.max(A.left, Math.min(A.right, st.bx + st.face * (12 + (st.reach || MT.lunge.reach[0]))));
  return { x: Math.min(x0, x1), y: A.floorY - MT.lunge.lift - MT.lunge.h, w: Math.abs(x1 - x0), h: MT.lunge.h };
}
// The direction of needle k of n: a fan around the locked aim.
export function needleDir(st, k, n) {
  const h = hand(st), a = st.aim || center({ x: h.x + st.face * 60, y: h.y, w: 0, h: 0 });
  const base = Math.atan2(a.y - h.y, a.x - h.x), ang = base + (k - (n - 1) / 2) * MT.thread.spread;
  return { x: Math.cos(ang), y: Math.sin(ang) };
}

function fireNeedle(world, st, k, n, speed) {
  const h = hand(st), d = needleDir(st, k, n);
  fireHostile(world, st.body, h.x + d.x * 6, h.y + d.y * 6, d.x * speed, d.y * speed, 3, { sprite: 'wk_mt_needle', r: 3, mtNeedle: true });
}

function updateDeath(world, st, dt) {
  st.deathT += dt;
  if (st.state === 'dying') {
    if (Math.floor(st.deathT / 0.14) !== Math.floor((st.deathT - dt) / 0.14)) {
      burst(world, st.bx + rand(-16, 16), st.A.floorY - 30 - rand(0, 50), 10, ['#b8303c', '#e2564a', '#fffbd5'], 140, 0.45);
      play('explosion', { boss: 'cw', ev: 'burst' });
      world.effects.addShake(2);
    }
    if (st.deathT > MT.death) {
      setState(st, 'dead');
      burst(world, st.bx, st.A.floorY - 40, 36, ['#b8303c', '#e2564a', '#fffbd5', '#24182e'], 220, 0.9);
      world.effects.addShake(6);
    }
  }
}

function clampX(A, x, m = 30) { return Math.max(A.left + m, Math.min(A.right - m, x)); }
function faceTo(st, x) { if (Math.abs(x - st.bx) > 6) st.face = Math.sign(x - st.bx); }
function syncBody(st) { place(st.body, st.bx, st.A.floorY - MT.body.h / 2 + (st.open ? 6 : 0)); }

// The art state for a frame: { pose, i } with pose one of the actor art's states. Every pose runs
// from its state-local clock (st.t), so each telegraph and attack starts on frame 0 (ANIM-1).
export function poseOf(st, t) {
  const local = Number.isFinite(st.t) ? st.t : Number.isFinite(t) ? t : 0;
  const i = loopFrame(local, 10, 8);
  switch (st.state) {
    case 'creep': return { pose: 'creep', i: loopFrame(local, 9, 8) };
    case 'lunge_tele': return { pose: 'creep', i: loopFrame(local, 9, 8) };
    case 'thread_tele': case 'thread_fire': return { pose: 'thread', i };
    case 'lunge': return { pose: 'lunge', i: 0 };
    case 'spent': case 'dying': return { pose: 'spent', i };
    case 'dead': return { pose: 'spent', i: 0 };
    case 'seam_tele': return { pose: 'thread', i };
    default: return { pose: 'idle', i };
  }
}

// --- drawing (world space) ----------------------------------------------------------------------
// Telegraphs under the body ('under'); the lance streak and the seams over it ('over').
// Shared with the art.
export function renderFx(g, world, st, layer) {
  if (st.state === 'dead') return;
  const t = world.t || 0, A = st.A, ph = st.phase - 1;
  const calm = !!ENV_OPTS.reduceFlashes, blink = (hz) => calm || Math.floor(t * hz) % 2 === 0; // steady when flashes are reduced
  if (layer === 'under') {
    if (st.state === 'thread_tele' && st.aim) {
      // burning sight-lines from her fingers, following you until they lock (then bright)
      const n = MT.thread.n[ph], h = hand(st), k = Math.min(1, st.t / MT.thread.tele[ph]);
      const locked = st.t >= MT.thread.tele[ph] - MT.thread.lock;
      const len = 40 + 260 * Math.min(1, k * 1.6);
      for (let j = 0; j < n; j++) {
        const d = needleDir(st, j, n);
        g.fillStyle = locked ? (blink(16) ? 'rgba(255,138,106,0.95)' : 'rgba(255,251,213,0.85)') : `rgba(226,86,74,${0.3 + 0.4 * k})`;
        for (let s = 6; s < len; s += locked ? 3 : 5) g.fillRect(Math.round(h.x + d.x * s), Math.round(h.y + d.y * s), 1, 1);
      }
    }
    if (st.state === 'lunge_tele') {
      // the lance's reach: a dashed band just above the floor
      const b = lanceBox(st), k = Math.min(1, st.t / MT.lunge.tele[ph]);
      g.fillStyle = blink(12) ? `rgba(255,76,38,${0.5 + 0.4 * k})` : 'rgba(195,217,214,0.7)';
      for (let x = 0; x < b.w * k; x += 6) { const xx = st.face > 0 ? b.x + x : b.x + b.w - x - 3; g.fillRect(Math.round(xx), b.y, 3, 1); g.fillRect(Math.round(xx), b.y + b.h - 1, 3, 1); }
      const end = st.face > 0 ? b.x + b.w : b.x;
      g.fillRect(Math.round(end - 1), b.y - 2, 2, b.h + 4);
    }
    if (st.state === 'seam_tele') {
      // the columns where needles will drop: a mark on the floor and a faint thread from the ceiling
      const k = Math.min(1, st.t / MT.seam.tele[ph]), w = MT.seam.w;
      for (const s of st.seams) {
        g.fillStyle = blink(10) ? 'rgba(255,76,38,0.9)' : 'rgba(255,202,66,0.75)';
        g.fillRect(Math.round(s.x - w / 2), A.floorY - 3, w, 3);
        g.fillStyle = `rgba(226,86,74,${0.25 + 0.4 * k})`;
        for (let y = s.top; y < s.top + (A.floorY - s.top) * k; y += 6) g.fillRect(Math.round(s.x), Math.round(y), 1, 3);
      }
    }
    if (st.open) {
      const k = 1 - st.t / MT.lunge.spent[ph], pad = 3 + (blink(6) ? 1 : 0), b = st.body;
      g.strokeStyle = `rgba(136,255,250,${0.45 + 0.5 * k})`;
      g.strokeRect(Math.round(b.x - pad) + 0.5, Math.round(b.y + 16 - pad) + 0.5, b.w + pad * 2, b.h - 16 + pad * 2);
    }
    return;
  }
  if (st.lance > 0) {
    const b = lanceBox(st), k = st.lance / MT.lunge.hot;
    g.fillStyle = `rgba(255,251,213,${0.5 + 0.5 * k})`;
    g.fillRect(Math.round(b.x), Math.round(b.y + b.h / 2 - 1), Math.round(b.w), 2);
    g.fillStyle = `rgba(195,217,214,${0.3 + 0.4 * k})`;
    g.fillRect(Math.round(b.x), Math.round(b.y + 2), Math.round(b.w), 1);
    g.fillRect(Math.round(b.x), Math.round(b.y + b.h - 3), Math.round(b.w), 1);
  }
  if (st.state === 'seam') {
    // the needles drop from the ceiling, stand in the floor while hot, then the thread pulls them up
    const f = MT.seam.fall, hot = MT.seam.hot;
    const down = Math.min(1, st.t / f), up = Math.max(0, (st.t - f - hot) / MT.seam.after);
    for (const s of st.seams) {
      const H = A.floorY - s.top, tip = s.top + H * down - H * up;
      if (tip <= s.top + 2) continue;
      g.fillStyle = '#b8303c';
      g.fillRect(Math.round(s.x), s.top, 1, Math.round(tip - s.top));
      g.fillStyle = st.t > f && st.t < f + hot ? (blink(20) ? milk : '#c3d9d6') : '#7b96a0';
      g.fillRect(Math.round(s.x - 1), Math.round(tip - 22), 3, 22);
      g.fillStyle = milk;
      g.fillRect(Math.round(s.x), Math.round(tip - 2), 1, 2);
    }
  }
}

// Plain drawing for when the Works look is off: the body as a block, the spool and needle as bars.
function render(g, world, st) {
  renderFx(g, world, st, 'under');
  const dead = st.state === 'dead';
  if (dead) g.globalAlpha = 0.55;
  const b = st.body;
  g.fillStyle = st.flash > 0 && !ENV_OPTS.reduceFlashes ? milk : '#3f2a4d';
  g.fillRect(Math.round(b.x), Math.round(b.y), b.w, b.h);
  g.fillStyle = '#b8303c';
  g.fillRect(Math.round(st.bx - st.face * 22 - 10), Math.round(b.y + 4), 20, 30);
  const h = heart(st);
  g.fillRect(Math.round(h.x - 3), Math.round(h.y - 3), 6, 6);
  g.fillStyle = '#c3d9d6';
  const lx = st.state === 'lunge' || st.state === 'spent' ? st.bx + st.face * 90 : st.bx + st.face * 34;
  g.fillRect(Math.round(Math.min(st.bx, lx)), Math.round(st.state === 'spent' ? st.A.floorY - 6 : b.y + 14), Math.round(Math.abs(lx - st.bx)), 2);
  g.globalAlpha = 1;
  renderFx(g, world, st, 'over');
}

function drawBar(ctx, world, st, view) {
  if (!st.active || st.defeated) return;
  drawBossBar(ctx, view, `THE STITCH MATRON · ${MT.phaseName[st.phase - 1]}`, st.hp / st.max, st.phase, 2, st.open);
}

function onHit(world, st, e, amount, source) {
  if (e.boss !== st) return;
  const k = source || 'other';
  st.hitsBy[k] = (st.hitsBy[k] || 0) + 1;
}

export const MATRON = {
  create, update, defeated, render, drawBar, onHit,
  title: 'THE STITCH MATRON FALLS', subtitle: 'The thread is cut. Something was left in the corner',
};
registerBoss('matron', MATRON);
