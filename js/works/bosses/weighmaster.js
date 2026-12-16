// The Unending Works: A13 THE WEIGHMASTER (optional mini boss of the Intake, the Weighing Hall).
//
// A stilt-legged tithe collector carrying the Works' balance on a yoke: a pan of burning coal in
// front, a pan of skulls behind. He walks the floor toward the player and faces them. Every attack
// is telegraphed for at least 0.5 s and every opening is readable:
//   TITHE   he leans back and weighs (the coal pan glows, a mark shows where it will land and a
//           dashed line shows the wave's path), then slams the pan into the floor in front of him.
//           The slam hurts where it lands and sends a rolling wave of burning coal along the floor:
//           jump it. The pan sticks for a moment and he hunches over it, spent: his body is open
//           (sword and guns land, up to windowCap per slam). Phase 2 also sends a wave backward.
//   SKULLS  the skull pan rises (a ring winds up around it), then he flings slow skulls at you.
//           Strike one as it arrives: the returned skull flies back into him (2 damage, any time).
//   STOMP   stand at his feet too long and he lifts a stilt (marks on the floor at both sides),
//           then stamps: a short shock runs along the floor around him. Jump it.
// Phase 2 (at half HP): shorter telegraphs, faster waves, more skulls, a shorter opening, and a
// foe called in. He never deals contact damage: only the slam, the waves, the skulls and the shock
// hurt. A fixed attack order (no randomness) keeps every attempt the same script. Death (the room
// rebuilds) restarts the fight from phase 1 through create().
//
// The art is js/works/art/actors/weighmaster.js (BOSSES.weighmaster), which also draws renderFx.
import { TILE } from '../../config.js';
import { center, norm, rand } from '../../core/math.js';
import { ART } from '../../core/art.js';
import { play } from '../../core/audio.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { playerOverlapsBox } from '../../entities/hitboxes.js';
import { fireHostile } from '../../entities/hostile.js';
import { registerBoss } from './registry.js';
import { fire, gold, milk } from '../../core/palette.js';
import { ENV_OPTS } from '../../env/env.js';
import { loopFrame, onceFrame } from '../../core/frames.js';
import {
  arenaOf, wellInside, addPart, place, overlaps, burst, clang, spawnAdds, tendAdds, dropAdds,
  clearEnemyShots, banner, drawBossBar,
} from './counterweight.js';

export const WM = {
  hp: 72, reflectDmg: 2, hitIframe: 0, windowCap: [Infinity, Infinity], maxHit: Infinity,
  wake: 6, // tiles: the fight starts once the player is grounded this far past every door
  intro: 1.2, transition: 1.4, death: 1.8,
  rest: [0.55, 0.35],
  walk: { speed: [46, 62], time: [1.0, 0.8] },
  // reach: how far in front of his feet the coal pan lands (px); wave: the rolling coal's box.
  tithe: { tele: [0.85, 0.65], slam: 0.16, reach: 49, pan: { w: 28, h: 16 }, speed: [185, 230], spent: [1.8, 1.4], rise: 0.45, back: [false, true] },
  wave: { w: 22, h: 18 },
  skulls: { tele: [0.65, 0.55], n: [3, 5], gap: [0.36, 0.26], speed: [135, 160], after: 0.45 },
  stomp: { hug: 0.6, near: 44, tele: [0.6, 0.5], reach: 76, h: 12, hot: 0.16, after: 0.35 },
  // Attack order per phase (cycles forever). The stomp interrupts a rest or a walk.
  order: [['tithe', 'walk', 'skulls', 'walk'], ['tithe', 'skulls', 'walk', 'tithe', 'walk']],
  adds: [null, ['wk_salvager', 1]], // called in when the phase starts
  body: { w: 26, h: 92 },
  phaseName: ['TITHE', 'RECKONING'],
};

// --- parts ------------------------------------------------------------------------------------
// The body is the only part: its hits go to the boss (open, or a returned skull), else it clangs.
// The body rect is centred on the floor line (straddlesFloor): its lower half sits in the
// floor tiles by design. It is never moved by moveBody, so the tile overlap is intentional
// (GAMEPLAY-5: soak checks exempt anchored, floor-straddling parts).
registerEnemyKind('wm_body', {
  w: WM.body.w, h: WM.body.h, hp: Infinity, anchored: true, straddlesFloor: true,
  init(e) { e.contact = false; },
  update() {},
  block(world, e, amount) { return !(e.boss && takeHit(world, e.boss, amount, e.hitBy === 'reflect')); },
  render() {},
});

// --- lifecycle --------------------------------------------------------------------------------
function create(world, run, info) {
  const A = arenaOf(world, info);
  // The returned-skull and skull frames come from the actor art; outside it they are rivets.
  if (!ART.wk_wm_skull) ART.wk_wm_skull = ART.wk_rivet;
  const st = {
    name: 'weighmaster', info, A, active: false, defeated: false, phase: 1, hp: WM.hp, max: WM.hp,
    state: 'dormant', t: 0, time: 0, step: 0, iframe: 0, flash: 0, open: false, windowDmg: 0,
    bx: A.kx, face: -1, hug: 0, shots: 0, deathT: 0, waves: [], shock: 0, mark: null,
    log: [], hitsBy: {}, damage: 0,
  };
  st.body = addPart(world, 'wm_body', st.bx, A.floorY - WM.body.h / 2, { boss: st });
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
  const cap = WM.windowCap[st.phase - 1];
  let dmg = 0;
  if (reflected) dmg = WM.reflectDmg;
  else if (st.open && st.windowDmg < cap) dmg = Math.min(WM.maxHit, amount, cap - st.windowDmg);
  if (!dmg) { clang(world, st.body); return false; }
  if (!reflected) st.windowDmg += dmg;
  st.hp -= dmg;
  st.damage += dmg;
  st.iframe = WM.hitIframe;
  st.flash = 0.14;
  play('hurt', { boss: 'cw' });
  world.effects.addShake(2);
  burst(world, st.bx, st.body.y + 30, 10, ['#ff8a3c', '#ffca42', '#fffbd5'], 110, 0.4);
  if (st.hp <= 0) die(world, st);
  else if (st.phase === 1 && st.hp <= st.max / 2) toPhase2(world, st);
  return true;
}

function toPhase2(world, st) {
  st.phase = 2;
  st.open = false;
  st.step = 0;
  st.hug = 0;
  clearEnemyShots(world);
  setState(st, 'transition');
  play('portal', { boss: 'cw', ev: 'phase' });
  world.effects.addShake(5);
  banner(world, 'THE WEIGHMASTER', 'Phase 2: the tithe rolls both ways', 2.4);
  if (WM.adds[1]) spawnAdds(world, st, ...WM.adds[1]);
}

function die(world, st) {
  st.hp = 0;
  st.defeated = true;
  st.active = false;
  st.open = false;
  st.waves = [];
  st.shock = 0;
  st.mark = null;
  clearEnemyShots(world);
  dropAdds(world, st);
  st.body.dead = true;
  st.body.respawnT = Infinity;
  setState(st, 'dying');
  play('explosion', { boss: 'cw', ev: 'die' });
  world.effects.addShake(7);
  burst(world, st.bx, st.A.floorY - 60, 40, ['#ff8a3c', '#ffca42', '#fffbd5', '#93283c'], 200, 0.8);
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
    if (wellInside(world, st.info, A, WM.wake)) {
      st.active = true;
      setState(st, 'intro');
      play('portal', { boss: 'cw', ev: 'wake' });
      world.effects.addShake(3);
      banner(world, 'THE WEIGHMASTER', 'Jump the tithe. Return the skulls. Strike while he is spent', 2.6);
    }
    syncBody(st);
    return;
  }
  st.time += dt;
  const ph = st.phase - 1;
  // Standing at his feet: a stomp interrupts a rest or a walk.
  const near = Math.abs(pc.x - st.bx) < WM.stomp.near && p.y + p.h > A.floorY - 24;
  st.hug = near ? st.hug + dt : 0;
  switch (st.state) {
    case 'intro':
      if (st.t > WM.intro) setState(st, 'rest');
      break;
    case 'transition':
      if (st.t > WM.transition) setState(st, 'rest');
      break;
    case 'rest':
      faceTo(st, pc.x);
      if (st.hug > WM.stomp.hug) startStomp(world, st);
      else if (st.t > WM.rest[ph]) nextAttack(world, st);
      break;
    case 'walk': {
      faceTo(st, pc.x);
      const goal = pc.x - st.face * 70; // he wants the player at pan's reach
      if (Math.abs(goal - st.bx) > 4) st.bx = clampX(A, st.bx + Math.sign(goal - st.bx) * WM.walk.speed[ph] * dt);
      if (st.hug > WM.stomp.hug) startStomp(world, st);
      else if (st.t > WM.walk.time[ph]) setState(st, 'rest');
      break;
    }
    // TITHE: weigh (telegraph), slam (the pan lands, the waves start), spent (open), rise.
    case 'tithe_tele':
      if (st.t > WM.tithe.tele[ph]) setState(st, 'slam');
      break;
    case 'slam':
      if (st.t > WM.tithe.slam) {
        const x = panX(st);
        play('explosion', { boss: 'cw', ev: 'crush' });
        world.effects.addShake(6);
        burst(world, x, A.floorY - 2, 18, ['#ff4c26', '#ffca42', '#3a2026'], 150, 0.5);
        if (playerOverlapsBox(p, world, x - WM.tithe.pan.w / 2, A.floorY - WM.tithe.pan.h, WM.tithe.pan.w, WM.tithe.pan.h, 2) && world.damagePlayer) world.damagePlayer(1, x, A.floorY - 8, 'wm_slam');
        st.waves.push({ x: x + st.face * 6, dir: st.face, v: WM.tithe.speed[ph], t: 0 });
        if (WM.tithe.back[ph]) st.waves.push({ x: st.bx - st.face * 14, dir: -st.face, v: WM.tithe.speed[ph] * 0.85, t: 0 });
        st.mark = null;
        st.open = true;
        st.windowDmg = 0;
        setState(st, 'spent');
      }
      break;
    case 'spent':
      if (st.t > WM.tithe.spent[ph]) { st.open = false; setState(st, 'rise'); }
      break;
    case 'rise':
      if (st.t > WM.tithe.rise) setState(st, 'rest');
      break;
    // SKULLS: the skull pan rises with a ring, then a volley aimed at the player.
    case 'skull_tele':
      faceTo(st, pc.x);
      if (st.t > WM.skulls.tele[ph]) { st.shots = 0; setState(st, 'skull_fire'); st.t = WM.skulls.gap[ph]; }
      break;
    case 'skull_fire':
      if (st.shots < WM.skulls.n[ph] && st.t >= WM.skulls.gap[ph]) { st.t = 0; fireSkull(world, st, WM.skulls.speed[ph]); st.shots++; }
      if (st.shots >= WM.skulls.n[ph] && st.t > WM.skulls.after) setState(st, 'rest');
      break;
    // STOMP: a stilt lifts (floor marks), then the shock runs along the floor around him.
    case 'stomp_tele':
      if (st.t > WM.stomp.tele[ph]) {
        st.shock = WM.stomp.hot;
        play('explosion', { boss: 'cw', ev: 'crush' });
        world.effects.addShake(4);
        burst(world, st.bx, A.floorY - 2, 14, ['#c3d9d6', '#ffca42', '#3a2026'], 140, 0.4);
        setState(st, 'stomp');
      }
      break;
    case 'stomp':
      if (st.t > WM.stomp.after) setState(st, 'rest');
      break;
  }
  // The stomp's shock: a low band along the floor on both sides, for a moment.
  if (st.shock > 0) {
    st.shock = Math.max(0, st.shock - dt);
    const R = WM.stomp.reach;
    if (playerOverlapsBox(p, world, st.bx - R, A.floorY - WM.stomp.h, R * 2, WM.stomp.h, 1) && world.damagePlayer) world.damagePlayer(1, st.bx, A.floorY - 6, 'wm_stomp');
  }
  // Tithe waves roll along the floor until they reach a wall.
  for (const w of st.waves) {
    w.t += dt;
    w.x += w.dir * w.v * dt;
    if (w.x < A.left + WM.wave.w / 2 - 4 || w.x > A.right - WM.wave.w / 2 + 4) { w.done = true; burst(world, w.x, A.floorY - 6, 10, ['#ff4c26', '#ffca42'], 90, 0.35); continue; }
    if (playerOverlapsBox(p, world, w.x - WM.wave.w / 2, A.floorY - WM.wave.h, WM.wave.w, WM.wave.h, 2) && world.damagePlayer) world.damagePlayer(1, w.x, A.floorY - 8, 'wm_wave');
  }
  st.waves = st.waves.filter(w => !w.done);
  // Skulls the player returned home in on his body (they always connect once deflected).
  const hx = st.bx, hy = st.body.y + 30;
  for (const o of world.hostiles) {
    if (!o.wmSkull || o.owner !== 'player' || o.dead) continue;
    const d = norm(hx - o.x, hy - o.y), s = Math.max(200, Math.hypot(o.vx, o.vy));
    o.vx = d.x * s;
    o.vy = d.y * s;
    o.life = Math.max(o.life, 0.5);
  }
  syncBody(st);
}

function nextAttack(world, st) {
  const ph = st.phase - 1, order = WM.order[ph], kind = order[st.step % order.length], A = st.A;
  st.step++;
  if (kind === 'walk') { setState(st, 'walk'); return; }
  if (kind === 'tithe') {
    const x = panX(st);
    st.mark = { x, from: x, to: st.face > 0 ? A.right : A.left, back: WM.tithe.back[ph] };
    play('enemyCharge', { boss: 'cw', kind: 'crush', dur: WM.tithe.tele[ph] });
    tele(st, 'tithe', WM.tithe.tele[ph]);
    setState(st, 'tithe_tele');
  } else {
    play('enemyCharge', { boss: 'cw', kind: 'rivets', dur: WM.skulls.tele[ph] });
    tele(st, 'skulls', WM.skulls.tele[ph]);
    setState(st, 'skull_tele');
  }
}

function startStomp(world, st) {
  const ph = st.phase - 1;
  st.hug = 0;
  play('enemyCharge', { boss: 'cw', kind: 'sweep', dur: WM.stomp.tele[ph] });
  tele(st, 'stomp', WM.stomp.tele[ph]);
  setState(st, 'stomp_tele');
}

// Where the skull pan hangs (behind him) and where the coal pan lands (in front).
export function skullPan(st) { return { x: st.bx - st.face * 38, y: st.A.floorY - 66 }; }
export function panX(st) { return clampX(st.A, st.bx + st.face * WM.tithe.reach, WM.tithe.pan.w / 2); }

function fireSkull(world, st, speed) {
  const s = skullPan(st), pc = center(world.player), d = norm(pc.x - s.x, pc.y - s.y);
  fireHostile(world, st.body, s.x + d.x * 6, s.y + d.y * 6, d.x * speed, d.y * speed, 5, { sprite: 'wk_wm_skull', r: 5, wmSkull: true });
}

function updateDeath(world, st, dt) {
  st.deathT += dt;
  if (st.state === 'dying') {
    if (Math.floor(st.deathT / 0.14) !== Math.floor((st.deathT - dt) / 0.14)) {
      burst(world, st.bx + rand(-16, 16), st.A.floorY - 40 - rand(0, 50), 10, ['#ff8a3c', '#ffca42', '#fffbd5'], 140, 0.45);
      play('explosion', { boss: 'cw', ev: 'burst' });
      world.effects.addShake(2);
    }
    if (st.deathT > WM.death) {
      setState(st, 'dead');
      burst(world, st.bx, st.A.floorY - 50, 36, ['#ff8a3c', '#ffca42', '#fffbd5', '#3a2026'], 220, 0.9);
      world.effects.addShake(6);
    }
  }
}

function clampX(A, x, m = 30) { return Math.max(A.left + m, Math.min(A.right - m, x)); }
function faceTo(st, x) { if (Math.abs(x - st.bx) > 6) st.face = Math.sign(x - st.bx); }
function syncBody(st) { place(st.body, st.bx, st.A.floorY - WM.body.h / 2 + (st.open ? 6 : 0)); }

// The art state for a frame: { pose, i } with pose one of the actor art's states. Every pose runs
// from its state-local clock (st.t), so telegraphs start on frame 0 (ANIM-1), and the slam plays
// all 8 frames (0..7) across its strike (ANIM-9).
export function poseOf(st, t) {
  const local = Number.isFinite(st.t) ? st.t : Number.isFinite(t) ? t : 0;
  switch (st.state) {
    case 'walk': return { pose: 'walk', i: loopFrame(local, 10, 8) };
    case 'tithe_tele': case 'skull_tele': return { pose: 'weigh', i: loopFrame(local, 10, 8) };
    case 'slam': return { pose: 'slam', i: onceFrame(local, WM.tithe.slam, 8) };
    case 'spent': case 'dying': return { pose: 'spent', i: loopFrame(local, 10, 8) };
    case 'dead': return { pose: 'spent', i: 0 };
    case 'rise': return { pose: 'idle', i: loopFrame(local, 10, 8) };
    case 'stomp_tele': return { pose: 'walk', i: 2 };
    case 'stomp': return { pose: 'slam', i: onceFrame(local, WM.stomp.hot, 8) };
    case 'skull_fire': return { pose: 'idle', i: loopFrame(local, 10, 8) };
    default: return { pose: 'idle', i: loopFrame(local, 10, 8) };
  }
}

// --- drawing (world space) ----------------------------------------------------------------------
// Telegraphs under the body ('under'), waves and the shock over it ('over'). Shared with the art.
export function renderFx(g, world, st, layer) {
  if (st.state === 'dead') return;
  const t = world.t || 0, A = st.A, ph = st.phase - 1;
  const calm = !!ENV_OPTS.reduceFlashes, blink = (hz) => calm || Math.floor(t * hz) % 2 === 0; // steady when flashes are reduced
  if (layer === 'under') {
    if (st.state === 'tithe_tele' && st.mark) {
      const m = st.mark, k = Math.min(1, st.t / WM.tithe.tele[ph]), w = WM.tithe.pan.w + 4;
      g.fillStyle = blink(12) ? 'rgba(255,76,38,0.9)' : 'rgba(255,202,66,0.75)';
      g.fillRect(Math.round(m.x - w / 2), A.floorY - 3, w, 3);
      // the wave's path: a dashed line along the floor away from him (both ways in phase 2)
      g.fillStyle = `rgba(255,76,38,${0.35 + 0.45 * k})`;
      const dash = (x0, x1) => { const d = Math.sign(x1 - x0); for (let x = x0; d * (x1 - x) > 0; x += d * 8) g.fillRect(Math.round(x), A.floorY - 2, 4, 1); };
      dash(m.x + st.face * 18, st.face > 0 ? A.right : A.left);
      if (m.back) dash(st.bx - st.face * 18, st.face > 0 ? A.left : A.right);
    }
    if (st.state === 'skull_tele') {
      const s = skullPan(st), r = 12 + 6 * (1 - Math.min(1, st.t / WM.skulls.tele[ph]));
      g.strokeStyle = blink(10) ? 'rgba(255,76,38,0.9)' : 'rgba(255,202,66,0.7)';
      g.strokeRect(Math.round(s.x - r) + 0.5, Math.round(s.y - r) + 0.5, Math.round(r * 2), Math.round(r * 2));
    }
    if (st.state === 'stomp_tele') {
      const R = WM.stomp.reach, k = Math.min(1, st.t / WM.stomp.tele[ph]);
      g.fillStyle = blink(12) ? 'rgba(255,76,38,0.85)' : 'rgba(195,217,214,0.7)';
      for (const d of [-1, 1]) {
        g.fillRect(Math.round(st.bx + d * R - (d > 0 ? 3 : 0)), A.floorY - 6, 3, 6);
        for (let x = 10; x < R * k; x += 7) g.fillRect(Math.round(st.bx + d * x), A.floorY - 1, 3, 1);
      }
    }
    if (st.open) {
      const k = 1 - st.t / WM.tithe.spent[ph], pad = 3 + (blink(6) ? 1 : 0), b = st.body;
      g.strokeStyle = `rgba(136,255,250,${0.45 + 0.5 * k})`;
      g.strokeRect(Math.round(b.x - pad) + 0.5, Math.round(b.y + 20 - pad) + 0.5, b.w + pad * 2, b.h - 20 + pad * 2);
    }
    return;
  }
  if (st.shock > 0) {
    const R = WM.stomp.reach, k = st.shock / WM.stomp.hot;
    g.fillStyle = `rgba(255,202,66,${0.4 + 0.5 * k})`;
    for (let x = -R; x < R; x += 4) g.fillRect(Math.round(st.bx + x), A.floorY - 2 - ((x / 4) & 1 ? 4 : 8) * k, 2, ((x / 4) & 1 ? 4 : 8) * k);
  }
}

// Plain drawing for when the Works look is off: the body as a tall block, the yoke and pans as
// bars, the waves as embers.
function render(g, world, st) {
  renderFx(g, world, st, 'under');
  const A = st.A, dead = st.state === 'dead';
  if (dead) g.globalAlpha = 0.55;
  const b = st.body;
  g.fillStyle = st.flash > 0 && !ENV_OPTS.reduceFlashes ? milk : '#93283c';
  g.fillRect(Math.round(b.x), Math.round(b.y), b.w, b.h);
  g.fillStyle = '#cc8a37';
  const s = skullPan(st), px = st.state === 'spent' || st.state === 'slam' ? panX(st) : st.bx + st.face * 40;
  g.fillRect(Math.round(Math.min(s.x, px)), Math.round(b.y + 8), Math.round(Math.abs(px - s.x)), 3);
  g.fillRect(Math.round(s.x - 10), Math.round(s.y), 20, 4);
  g.fillRect(Math.round(px - 10), st.state === 'spent' ? A.floorY - 4 : Math.round(b.y + 34), 20, 4);
  g.globalAlpha = 1;
  for (const w of st.waves) {
    g.fillStyle = fire;
    g.fillRect(Math.round(w.x - WM.wave.w / 2), A.floorY - WM.wave.h, WM.wave.w, WM.wave.h);
    g.fillStyle = gold;
    g.fillRect(Math.round(w.x - 4), A.floorY - WM.wave.h + 4, 8, 6);
  }
  renderFx(g, world, st, 'over');
}

function drawBar(ctx, world, st, view) {
  if (!st.active || st.defeated) return;
  drawBossBar(ctx, view, `THE WEIGHMASTER · ${WM.phaseName[st.phase - 1]}`, st.hp / st.max, st.phase, 2, st.open);
}

function onHit(world, st, e, amount, source) {
  if (e.boss !== st) return;
  const k = source || 'other';
  st.hitsBy[k] = (st.hitsBy[k] || 0) + 1;
}

export const WEIGHMASTER = {
  create, update, defeated, render, drawBar, onHit,
  title: 'THE WEIGHMASTER FALLS', subtitle: 'The scales are empty. Something was left in the corner',
};
registerBoss('weighmaster', WEIGHMASTER);
