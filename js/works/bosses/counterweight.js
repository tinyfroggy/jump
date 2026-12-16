// The Unending Works: B6 THE COUNTERWEIGHT (optional boss, guards the RPG).
//
// A worker fused into the pivot of a balance arm hangs at the arena's `K` anchor; the arm carries a
// suspended weight. Every attack is telegraphed for at least 0.5 s and every opening is readable:
//   SWEEP   a warning line runs along the floor, then the weight swings low across the arena.
//           Jump it (single jump clears it) or pogo off it (a downward strike bounces off the block).
//   RIVETS  the worker winds up (glow ring), then fires slow rivets at you. Strike one as it arrives:
//           the deflected rivet flies back into the worker (2 damage, any phase, open or not).
//   CRUSH   the weight hovers over you (it follows you briefly, then LOCKS: a floor marker shows the
//           spot), then slams down and sticks. The slam drags the worker down its chain to the floor
//           beside the weight, stunned: the core is open (sword / guns land, up to windowCap per slam).
// Phase 2 (at half HP): shorter telegraphs, a faster sweep that fires rivets while it crosses, more
// rivets per volley, a shorter stuck window. The weight hurts only while it moves hot (sweep / slam);
// the worker never deals contact damage. A seeded order (no randomness at all) keeps every attempt
// the same script. Death (the room rebuilds) restarts the fight from phase 1 through create().
//
// The small arena kit below (arenaOf, wellInside, addPart, place, bar drawing) is shared with
// js/works/bosses/registrar.js.
import { TILE, VIEW_W, VIEW_H } from '../../config.js';
import { blinkOn } from '../../core/flash.js';
import { ENV_OPTS } from '../../env/env.js';
import { center, norm, rand, pick } from '../../core/math.js';
import { ART, drawSprite } from '../../core/art.js';
import { play } from '../../core/audio.js';
import { registerEnemyKind, createEnemy } from '../../entities/enemy.js';
import { playerOverlapsBox } from '../../entities/hitboxes.js';
import { fireHostile } from '../../entities/hostile.js';
import { fire, ice, gold } from '../../core/palette.js';
import { COLORS, fontSize, setFont } from '../../ui/theme.js';
import { T } from '../../chapter/room-level.js';
import { registerBoss } from './registry.js';

export const CW = {
  hp: 80, reflectDmg: 2, hitIframe: 0, windowCap: [Infinity, Infinity], maxHit: Infinity,
  wake: 6, // tiles: the fight starts once the player is grounded this far past every door
  intro: 1.1, transition: 1.4, death: 1.8,
  rest: [0.5, 0.3],
  sweep: { tele: [0.75, 0.55], speed: [285, 360], lift: 14 }, // lift: weight centre above the floor (px)
  rivet: { tele: [0.6, 0.5], n: [4, 6], gap: [0.32, 0.24], speed: [155, 185], after: 0.45, during: [0.3, 0.75] },
  crush: { tele: [0.82, 0.72], track: [0.3, 0.2], hover: 9, fall0: 200, fallAcc: 2400, stuck: [2.1, 1.7], rise: 0.7 },
  // Attack order per phase (cycles forever). 'sweepRivets' = phase 2 sweep that fires rivets.
  order: [['sweep', 'rivets', 'crush'], ['sweepRivets', 'rivets', 'crush']],
  adds: [null, ['wk_flayer', 1]], // called in when the phase starts
  weight: { w: 36, h: 24 }, body: { w: 22, h: 30 },
};

// --- shared arena kit -------------------------------------------------------------------------
const stone = (level, c, r) => { const k = level.kindAt(c, r); return k === T.SOLID || k === T.GATE || k === T.CRACKED || k === T.ANCHOR || k === T.CRUMBLE; };

// The arena read from the live room: the boss anchor (K, else the room's centre-top), the floor
// under it (the lowest stone surface in K's column; one-way planks are not the floor) and the inner
// walls at floor level. All px.
export function arenaOf(world, info) {
  const level = world.level, cols = level.cols, rows = level.rows;
  const k = info.ents.find(e => e.type === 'boss');
  const kx = k ? k.x : cols * TILE / 2;
  const c = Math.max(1, Math.min(cols - 2, Math.floor(kx / TILE)));
  let floorRow = rows - 1;
  for (let r = rows - 1; r > 0; r--) if (stone(level, c, r) && !stone(level, c, r - 1)) { floorRow = r; break; }
  const floorY = floorRow * TILE;
  let cl = c, cr = c;
  while (cl > 0 && !stone(level, cl - 1, floorRow - 1)) cl--;
  while (cr < cols - 1 && !stone(level, cr + 1, floorRow - 1)) cr++;
  const left = Math.max(TILE, cl * TILE), right = Math.min((cols - 1) * TILE, (cr + 1) * TILE);
  const ky = k ? k.y : Math.max(3 * TILE, floorY - 15 * TILE);
  return { kx, ky, floorY, floorRow, left, right, width: right - left, anchored: !!k };
}

// The player is grounded inside the arena and at least `tiles` past every door opening.
export function wellInside(world, info, A, tiles) {
  const p = world.player, c = center(p);
  if (!p.grounded || c.x < A.left || c.x > A.right) return false;
  const m = tiles * TILE;
  for (const d of info.doors) {
    const mid = (d.wall + 0.5) * TILE, along = ((d.a + d.b + 1) / 2) * TILE, half = ((d.b - d.a + 1) / 2) * TILE;
    if (d.side === 'L' && c.x - mid < m + TILE / 2) return false;
    if (d.side === 'R' && mid - c.x < m + TILE / 2) return false;
    if ((d.side === 'T' || d.side === 'B') && Math.abs(c.y - mid) < m && Math.abs(c.x - along) < half + m) return false;
  }
  return true;
}

export function place(e, cx, cy) {
  e.x = cx - e.w / 2;
  e.y = cy - e.h / 2;
  e.spawnX = e.x;
  e.spawnY = e.y;
}

export function addPart(world, kind, cx, cy, extra = null) {
  const e = createEnemy({ kind, x: cx, bottom: cy });
  if (extra) Object.assign(e, extra);
  place(e, cx, cy);
  world.enemies.push(e);
  return e;
}

export const overlaps = (p, x, y, w, h, pad = 0) => p.x < x + w - pad && p.x + p.w > x + pad && p.y < y + h - pad && p.y + p.h > y + pad;
export const partBox = (e, pad = 0) => [e.x, e.y, e.w, e.h, pad];

export function burst(world, x, y, n, colors, speed = 120, life = 0.5) {
  for (let i = 0; i < n; i++) world.effects.particle(x, y, rand(-speed, speed), rand(-speed * 1.2, speed * 0.4), rand(life * 0.6, life * 1.2), pick(colors), 260);
}

export function clang(world, e) {
  play('deflect', { e });
  const c = center(e);
  for (let i = 0; i < 4; i++) world.effects.particle(c.x, e.y, rand(-60, 60), rand(-90, -20), 0.2, '#fff2a0', 0);
}

// Reinforcements (MV-04 play-test: the bosses were too easy): plain Works foes called in at a phase
// change, high in the arena at both sides. They never come back once killed, are not saved, and
// fall with the boss; a death rebuilds the room without them.
export function spawnAdds(world, st, kind, n) {
  const A = st.A, y = A.floorY - 150;
  const clampX = x => Math.max(A.left + 24, Math.min(A.right - 24, x));
  const p = world.player, pc = p ? { x: p.x + p.w / 2, y: p.y + p.h / 2 } : null;
  // An add must never come in on top of the player (the trial spawner keeps >120 px clear):
  // if the usual spot is on the player (or already taken by an add from this call), take the
  // mirror spot across the boss, then the arena edges, then wider spots; in a small arena take
  // the farthest of those. Spots are unchanged whenever the player is already clear.
  const clearOfPlayer = x => !pc || Math.hypot(x - pc.x, y - pc.y) > 120;
  const taken = [];
  for (let i = 0; i < n; i++) {
    let x = clampX(A.kx + (i % 2 ? 1 : -1) * (130 + (i >> 1) * 40));
    if (!clearOfPlayer(x) || taken.some(t => Math.abs(t - x) < 24)) {
      const cands = [clampX(2 * A.kx - x), A.left + 24, A.right - 24, clampX(A.kx - 170), clampX(A.kx + 170), clampX(A.kx - 210), clampX(A.kx + 210)];
      x = cands.find(c => clearOfPlayer(c) && !taken.some(t => Math.abs(t - c) < 24));
      if (x === undefined) {
        let bestD = -1;
        for (const c of cands) { const d = pc ? Math.hypot(c - pc.x, y - pc.y) : 0; if (d > bestD) { bestD = d; x = c; } }
      }
    }
    taken.push(x);
    const e = addPart(world, kind, x, y);
    e.bossAdd = st;
    burst(world, x, y, 12, ['#ff5fa0', '#ffffff'], 90, 0.4);
  }
}
export function tendAdds(world, st) {
  for (const e of world.enemies) if (e.bossAdd === st && e.dead) e.respawnT = Infinity;
}
export function dropAdds(world, st) {
  for (const e of world.enemies) if (e.bossAdd === st && !e.dead) {
    burst(world, e.x + e.w / 2, e.y + e.h / 2, 10, ['#ffffff', '#92a4ac'], 90, 0.4);
    e.dead = true;
    e.respawnT = Infinity;
  }
}

// Drops every enemy projectile (victory, phase change). Player shots stay.
export function clearEnemyShots(world) {
  for (const o of world.hostiles) if (o.owner === 'enemy') { o.dead = true; world.effects.particle(o.x, o.y, 0, -20, 0.25, '#ffffff', 0); }
  world.hostiles = world.hostiles.filter(o => !o.dead);
}

export function banner(world, title, sub, t = 2.4) {
  if (world.works) world.works.banner = { title, sub, t, max: t };
}

// HUD bar (screen pixels). Accepts (screen) like the chapter, or (ctx, view) with view =
// { scale, offX, offY, w?, h? }.
// MV-04: a hostile Works plate, top centre of the view, inside the HUD band (the top 40 rows), clear
// of the player's HUD on the left and of the arena floor, where B6's protected faces live. Line 1:
// the label in cream with the phase marks at the right (done: hollow, current: large and filled,
// still to come: small and dark). Line 2: the health slot, fire, ticked every tenth so the fraction
// reads without colour. While the core is open the fill turns gold and hatched and an OPEN tab
// hangs under the plate: shape, pattern and word, not colour alone. Nothing here moves.
export function drawBossBar(ctxOrScreen, view, label, frac, phase, phases, open) {
  const screen = ctxOrScreen && ctxOrScreen.ctx ? ctxOrScreen : { ctx: ctxOrScreen, ...(view || {}) };
  const ctx = screen.ctx, S = screen.scale || 1, offX = screen.offX || 0, offY = screen.offY || 0;
  const vw = screen.w || VIEW_W;
  const size = fontSize({ scale: S }), q = Math.max(1, Math.round(size / 11));
  const black = '#0d1120', ember = fire, cream = '#fff0cc';
  setFont(ctx,size);
  const name = Math.ceil(ctx.measureText(label).width), stamp = Math.ceil(ctx.measureText('OPEN').width)+6*q;
  const pips = 8*q*phases;
  const width = Math.min(264*S,Math.max(180*S, name+pips+stamp+14*q));
  const H = size+7*S, X = Math.max(140*S,Math.round((vw*S-width)/2));
  const slot = view?.barSlot?.(X/S,width/S,H/S);
  const x = offX+(slot ? Math.round(slot.x*S) : X), y = offY+(slot?.y ?? 2)*S;
  const W = slot ? Math.round(slot.w*S) : width;
  const rect = (color,l,t,w,h) => { ctx.fillStyle=color; ctx.fillRect(x+l,y+t,w,h); };
  // A strip of carbon paper. Keep the space for OPEN even with the
  // jaws shut so the name and phase register never shift on a hit.
  rect(black,2*S,0,W-4*S,H);
  rect(black,0,2*S,W,H-4*S);
  const by = size+3*S, bw = W-8*S, fw = Math.round(bw*Math.max(0,Math.min(1,frac)));
  rect('#49303e',4*S,by,bw,3*S);
  rect(open ? ice : ember,4*S,by,fw,3*S);
  rect(open ? cream : '#ffa075',4*S,by,fw,S);
  for (let i=1;i<10;i++) rect(black,4*S+Math.round(i*bw/10),by+S,S,2*S);
  ctx.fillStyle = cream;
  ctx.fillText(label,x+4*q,y+q,W-pips-stamp-12*q);
  const ry = Math.round((size-5*q)/2)+q;
  rect(open ? ice : ember,0,3*S,S,H-6*S);
  rect(open ? ice : ember,W-S,3*S,S,H-6*S);
  for (let i=0;i<phases;i++) {
    const l = W-pips-3*q+8*q*i;
    const c = i+1 === phase ? gold : '#92a4ac';
    rect(c,l,ry,5*q,5*q);
    if (i+1 !== phase) rect(black,l+q,ry+q,3*q,3*q);
    if (i+1 < phase) rect(black,l,ry+2*q,5*q,q);
    if (i+1 === phase) rect(cream,l+q,ry+q,2*q,q);
  }
  const sx = W-pips-6*q-stamp;
  if (open) {
    rect(ice,sx,q,stamp,size+q);
    ctx.fillStyle=black;
    ctx.fillText('OPEN',x+sx+3*q,y+q);
  } else {
    for (let i=0;i<5;i++) rect('#73505a',sx+Math.round(stamp*i/5),ry+q,2*q,3*q);
  }
}

// Sprite frame i of a works key, tolerant of a missing key (Node tests always bake them).
export function frame(key, i) {
  const f = ART[key];
  return f && f.length ? f[Math.max(0, Math.min(f.length - 1, i))] : null;
}
export function sprite(g, key, i, x, y, opts) {
  const img = frame(key, i);
  if (img) drawSprite(g, img, x, y, opts);
}

// --- parts ------------------------------------------------------------------------------------
registerEnemyKind('cw_body', {
  w: CW.body.w, h: CW.body.h, hp: Infinity, anchored: true, hookAnchor: true,
  init(e) { e.hookAnchor = true; e.contact = false; },
  update() {},
  block(world, e, amount) { return !(e.boss && takeHit(world, e.boss, amount, e.hitBy === 'reflect')); },
  render() {},
});
registerEnemyKind('cw_weight', {
  w: CW.weight.w, h: CW.weight.h, hp: Infinity, anchored: true, hookAnchor: true,
  init(e) { e.hookAnchor = true; e.contact = false; },
  update() {},
  // The block never takes damage: a strike clangs (a downward strike still pogoes off it).
  block(world, e) { clang(world, e); return true; },
  render() {},
});

// --- lifecycle --------------------------------------------------------------------------------
function create(world, run, info) {
  const A = arenaOf(world, info);
  // PLAY-2: the K anchor can sit far above the arena floor (B6 is 34 rows tall, K at row 8).
  // Hang the counterweight low enough that a grounded hero can see the foreman and weight:
  // floorY - 13 tiles puts the body and dangling weight in the upper half of the 270 px view
  // while leaving room for the sweep and crush descents. Nudge it 8 px right of K so the body
  // clears the left edge of the camera's rightmost framing at the arena's entry door.
  const homeX = Math.max(A.kx, Math.min(A.kx + 8, A.right - 64 - CW.weight.w / 2));
  const homeY = Math.max(A.ky, A.floorY - 13 * TILE);
  const st = {
    name: 'counterweight', info, A, active: false, defeated: false, phase: 1, hp: CW.hp, max: CW.hp,
    state: 'dormant', t: 0, time: 0, step: 0, iframe: 0, flash: 0, open: false, windowDmg: 0,
    home: { x: homeX, y: homeY }, bx: homeX, by: homeY, wx: homeX + 64, wy: homeY + 34, hot: false,
    target: null, locked: false, side: 1, shots: 0, deathT: 0, log: [], hitsBy: {}, damage: 0,
    cx: homeX, cy: homeY,
  };
  st.body = addPart(world, 'cw_body', st.bx, st.by, { boss: st });
  st.weight = addPart(world, 'cw_weight', st.wx, st.wy, { boss: st });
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
  const cap = CW.windowCap[st.phase - 1];
  let dmg = 0;
  if (reflected) dmg = CW.reflectDmg;
  else if (st.open && st.windowDmg < cap) dmg = Math.min(CW.maxHit, amount, cap - st.windowDmg);
  if (!dmg) { clang(world, st.body); return false; }
  if (!reflected) st.windowDmg += dmg;
  st.hp -= dmg;
  st.damage += dmg;
  st.iframe = CW.hitIframe;
  st.flash = 0.14;
  play('hurt', { boss: 'cw' });
  world.effects.addShake(2);
  burst(world, st.bx, st.by, 10, ['#ff8a3c', '#fff2a0', '#ffffff'], 110, 0.4);
  if (st.hp <= 0) die(world, st);
  else if (st.phase === 1 && st.hp <= st.max / 2) toPhase2(world, st);
  return true;
}

function toPhase2(world, st) {
  st.phase = 2;
  st.open = false;
  st.hot = false;
  st.step = 0;
  clearEnemyShots(world);
  setState(st, 'transition');
  play('portal', { boss: 'cw', ev: 'phase' });
  world.effects.addShake(5);
  banner(world, 'THE COUNTERWEIGHT', 'Phase 2: it swings faster and fires as it swings', 2.4);
  if (CW.adds[1]) spawnAdds(world, st, ...CW.adds[1]);
}

function die(world, st) {
  st.hp = 0;
  st.defeated = true;
  st.active = false;
  st.open = false;
  st.hot = false;
  clearEnemyShots(world);
  dropAdds(world, st);
  st.body.dead = true;
  st.body.respawnT = Infinity;
  st.weight.dead = true;
  st.weight.respawnT = Infinity;
  st.vy = 0;
  setState(st, 'dying');
  play('explosion', { boss: 'cw', ev: 'die' });
  world.effects.addShake(7);
  burst(world, st.bx, st.by, 40, ['#ff8a3c', '#fff2a0', '#ffffff', '#ff5fa0'], 200, 0.8);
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
    st.by = st.home.y + Math.sin(st.t * 1.3) * 2;
    restTravel(world, st, dt, 4);
    if (wellInside(world, st.info, A, CW.wake)) {
      st.active = true;
      setState(st, 'intro');
      play('portal', { boss: 'cw', ev: 'wake' });
      world.effects.addShake(3);
      banner(world, 'THE COUNTERWEIGHT', 'Jump the swing. Return the rivets. Strike when it is stuck', 2.6);
    }
    syncParts(st);
    pushPlayerOutOfWeight(world, st);
    return;
  }
  st.time += dt;
  const ph = st.phase - 1;
  st.hot = false;
  switch (st.state) {
    case 'intro':
      homeBody(st, dt);
      restTravel(world, st, dt, 4);
      if (st.t > CW.intro) setState(st, 'rest');
      break;
    case 'transition':
      homeBody(st, dt, 6);
      restTravel(world, st, dt, 5);
      if (st.t > CW.transition) setState(st, 'rest');
      break;
    case 'rest':
      homeBody(st, dt);
      restTravel(world, st, dt, 5);
      if (st.t > CW.rest[ph]) nextAttack(world, st);
      break;
    // SWEEP: the weight goes to one wall (high, then down: never through the player), sweeps across.
    case 'sweep_tele': {
      homeBody(st, dt);
      const sx = st.sweepFrom;
      // Travel a routed path around the arena's side blocks (W7-3), not a straight
      // interpolation through them; the route was computed in nextAttack.
      followRoute(st, dt, st.routeSpeed || 900);
      if (st.t > CW.sweep.tele[ph]) { st.wx = sx; st.wy = A.floorY - CW.sweep.lift; st.route = []; st.shots = 0; setState(st, 'sweep'); }
      break;
    }
    case 'sweep': {
      homeBody(st, dt);
      st.hot = true;
      st.wx += st.sweepDir * CW.sweep.speed[ph] * dt;
      st.wy = A.floorY - CW.sweep.lift;
      if (st.rivetsInSweep) {
        const k = (st.wx - st.sweepFrom) / (st.sweepTo - st.sweepFrom);
        if (st.shots < CW.rivet.during.length && k >= CW.rivet.during[st.shots]) { fireRivet(world, st, CW.rivet.speed[ph]); st.shots++; }
      }
      if ((st.sweepDir > 0 && st.wx >= st.sweepTo) || (st.sweepDir < 0 && st.wx <= st.sweepTo)) {
        st.hot = false;
        // Route the return to rest around the blocks too (W7-3); recover/rest follow it.
        st.route = weightRoute(world, st, st.home.x + 64, st.home.y + 34);
        st.routeSpeed = 1100;
        setState(st, 'recover');
      }
      break;
    }
    case 'recover':
      homeBody(st, dt);
      if (st.route?.length) followRoute(st, dt, st.routeSpeed || 1100);
      else approachPt(st, st.wx, st.home.y + 30, dt * 6);
      if (st.t > 0.35) setState(st, 'rest');
      break;
    // RIVETS: wind-up glow, then a volley aimed at the player.
    case 'rivet_tele':
      homeBody(st, dt);
      restTravel(world, st, dt, 5);
      if (st.t > CW.rivet.tele[ph]) { st.shots = 0; setState(st, 'rivet_fire'); st.t = CW.rivet.gap[ph]; }
      break;
    case 'rivet_fire':
      homeBody(st, dt);
      restTravel(world, st, dt, 5);
      if (st.shots < CW.rivet.n[ph] && st.t >= CW.rivet.gap[ph]) { st.t = 0; fireRivet(world, st, CW.rivet.speed[ph]); st.shots++; }
      if (st.shots >= CW.rivet.n[ph] && st.t > CW.rivet.after) setState(st, 'rest');
      break;
    // CRUSH: hover over the player, lock, slam, stick (the opening), rise.
    case 'crush_tele': {
      homeBody(st, dt);
      const hy = A.floorY - CW.crush.hover * TILE;
      if (st.t <= CW.crush.track[ph]) st.target = clampX(A, pc.x, CW.weight.w / 2 + 4);
      else if (!st.locked) { st.locked = true; play('enemyCharge', { boss: 'cw', ev: 'lock' }); }
      approachPt(st, st.target, hy, dt * 9);
      if (st.t > CW.crush.tele[ph]) { st.wx = st.target; st.wy = Math.min(st.wy, hy); st.fallV = CW.crush.fall0; setState(st, 'crush_fall'); }
      break;
    }
    case 'crush_fall': {
      homeBody(st, dt);
      st.hot = true;
      st.fallV += CW.crush.fallAcc * dt;
      const bottom = A.floorY - CW.weight.h / 2;
      st.wy = Math.min(bottom, st.wy + st.fallV * dt);
      if (st.wy >= bottom - 0.01) {
        st.hot = false;
        play('explosion', { boss: 'cw', ev: 'crush' });
        world.effects.addShake(6);
        burst(world, st.wx, A.floorY - 2, 16, ['#8a7f94', '#c8c8d0', '#fff2a0'], 140, 0.5);
        // The worker is dragged down beside the weight, on the player's side (inside the walls).
        let side = Math.sign(pc.x - st.wx) || 1;
        const ox = 40;
        if (st.wx + side * ox > A.right - CW.body.w || st.wx + side * ox < A.left + CW.body.w) side = -side;
        st.side = side;
        st.open = true;
        st.windowDmg = 0;
        setState(st, 'stuck');
      }
      break;
    }
    case 'stuck': {
      const tx = st.wx + st.side * 40, ty = A.floorY - CW.body.h / 2 - 1;
      approachBody(st, tx, ty, dt * 12);
      if (st.t > CW.crush.stuck[ph]) { st.open = false; setState(st, 'rise'); }
      break;
    }
    case 'rise':
      homeBody(st, dt, 5);
      restTravel(world, st, dt, 4);
      if (st.t > CW.crush.rise) setState(st, 'rest');
      break;
  }
  // Rivets the player returned home in on the worker (they always connect once deflected).
  for (const o of world.hostiles) {
    if (!o.rivet || o.owner !== 'player' || o.dead) continue;
    const d = norm(st.bx - o.x, st.by - o.y), s = Math.max(200, Math.hypot(o.vx, o.vy));
    o.vx = d.x * s;
    o.vy = d.y * s;
    o.life = Math.max(o.life, 0.5);
  }
  syncParts(st);
  pushPlayerOutOfWeight(world, st);
  // The weight hurts only while it moves hot.
  if (st.hot && playerOverlapsBox(p, world, st.weight.x, st.weight.y, st.weight.w, st.weight.h, 2) && world.damagePlayer) {
    world.damagePlayer(1, st.wx, st.wy, st.state === 'sweep' ? 'cw_sweep' : 'cw_crush');
  }
}

function nextAttack(world, st) {
  const ph = st.phase - 1, order = CW.order[ph], kind = order[st.step % order.length], A = st.A, pc = center(world.player);
  st.step++;
  st.locked = false;
  if (kind === 'sweep' || kind === 'sweepRivets') {
    // Sweep away from the side the player is nearer to (more time to read it).
    const fromLeft = pc.x > (A.left + A.right) / 2;
    st.sweepFrom = fromLeft ? A.left + CW.weight.w / 2 + 2 : A.right - CW.weight.w / 2 - 2;
    st.sweepTo = fromLeft ? A.right - CW.weight.w / 2 - 2 : A.left + CW.weight.w / 2 + 2;
    st.sweepDir = fromLeft ? 1 : -1;
    st.rivetsInSweep = kind === 'sweepRivets';
    st.route = weightRoute(world, st, st.sweepFrom, A.floorY - CW.sweep.lift);
    st.routeSpeed = Math.max(600, routeLen(st.route, st.wx, st.wy) / Math.max(0.1, CW.sweep.tele[ph] * 0.9));
    play('enemyCharge', { boss: 'cw', kind, dur: CW.sweep.tele[ph] });
    tele(st, kind, CW.sweep.tele[ph]);
    setState(st, 'sweep_tele');
  } else if (kind === 'rivets') {
    play('enemyCharge', { boss: 'cw', kind: 'rivets', dur: CW.rivet.tele[ph] });
    tele(st, 'rivets', CW.rivet.tele[ph]);
    setState(st, 'rivet_tele');
  } else {
    st.route = []; // crush travel is the hover path below, not a stale return route
    st.target = clampX(A, pc.x, CW.weight.w / 2 + 4);
    play('enemyCharge', { boss: 'cw', kind: 'crush', dur: CW.crush.tele[ph] });
    tele(st, 'crush', CW.crush.tele[ph] - CW.crush.track[ph]); // the locked part of the telegraph
    setState(st, 'crush_tele');
  }
}

function fireRivet(world, st, speed) {
  const pc = center(world.player), d = norm(pc.x - st.bx, pc.y - st.by);
  fireHostile(world, st.body, st.bx + d.x * 10, st.by + d.y * 10, d.x * speed, d.y * speed, 5, { sprite: 'wk_rivet', r: 4, rivet: true });
  play('enemyShot', { boss: 'cw' });
}

function updateDeath(world, st, dt) {
  const A = st.A;
  st.deathT += dt;
  if (st.state === 'dying') {
    // The worker shudders, bursts in a chain of small blasts, then drops; the weight falls and stays.
    if (Math.floor(st.deathT / 0.14) !== Math.floor((st.deathT - dt) / 0.14)) {
      burst(world, st.bx + rand(-12, 12), st.by + rand(-12, 12), 10, ['#ff8a3c', '#fff2a0', '#ffffff'], 140, 0.45);
      play('explosion', { boss: 'cw', ev: 'burst' });
      world.effects.addShake(2);
    }
    if (st.deathT > CW.death) { setState(st, 'dead'); burst(world, st.bx, st.by, 36, ['#ff8a3c', '#fff2a0', '#ffffff', '#5a4a54'], 220, 0.9); world.effects.addShake(6); }
  }
  // Both parts settle on the floor.
  st.vy = (st.vy || 0) + 900 * dt;
  st.by = Math.min(A.floorY - 12, st.by + (st.deathT > 0.6 ? st.vy * dt : 0));
  st.wy = Math.min(A.floorY - CW.weight.h / 2, st.wy + 500 * dt);
}

function clampX(A, x, m) { return Math.max(A.left + m, Math.min(A.right - m, x)); }
function approachPt(st, x, y, k) { k = Math.min(1, k); st.wx += (x - st.wx) * k; st.wy += (y - st.wy) * k; }
function approachBody(st, x, y, k) { k = Math.min(1, k); st.bx += (x - st.bx) * k; st.by += (y - st.by) * k; }
function homeBody(st, dt, k = 5) { approachBody(st, st.home.x, st.home.y + Math.sin(st.time * 1.6) * 2, dt * k); }
function restWeight(st, dt, k) { approachPt(st, st.home.x + 64, st.home.y + 34, dt * k); }

// Collision-free travel for the weight (W7-3): the weight is placed manually, and a
// straight interpolation from its rest spot to a sweep start runs through B6's side
// rock blocks. Route on an 8 px grid of weight-centre positions whose rectangle is
// clear of solid tiles (BFS), then follow the simplified waypoints at a fixed speed,
// so the rectangle never overlaps rock on the way (axis segments between clear nodes
// stay clear). Falls back to the direct goal when no route exists.
function weightRoute(world, st, gx, gy) {
  const A = st.A, w = CW.weight.w, h = CW.weight.h, step = 8;
  const x0 = Math.ceil((A.left + w / 2) / step) * step, x1 = Math.floor((A.right - w / 2) / step) * step;
  const y0 = Math.ceil((h / 2) / step) * step, y1 = Math.floor((A.floorY - h / 2) / step) * step;
  const cols = Math.floor((x1 - x0) / step) + 1, rows = Math.floor((y1 - y0) / step) + 1;
  if (cols <= 0 || rows <= 0) return [{ x: gx, y: gy }];
  const blocked = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = x0 + c * step, y = y0 + r * step;
    if (world.level.rectHitsSolid(x - w / 2, y - h / 2, w, h)) blocked[r * cols + c] = 1;
  }
  const nearFree = (tx, ty) => {
    let best = -1, bd = Infinity;
    for (let i = 0; i < blocked.length; i++) {
      if (blocked[i]) continue;
      const x = x0 + (i % cols) * step, y = y0 + Math.floor(i / cols) * step;
      const d = (x - tx) * (x - tx) + (y - ty) * (y - ty);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  const start = nearFree(st.wx, st.wy), goal = nearFree(gx, gy);
  if (start < 0 || goal < 0) return [{ x: gx, y: gy }];
  const prev = new Int32Array(blocked.length).fill(-2);
  prev[start] = -1;
  const queue = [start];
  for (let qi = 0; qi < queue.length && prev[goal] === -2; qi++) {
    const cur = queue[qi], c = cur % cols, r = Math.floor(cur / cols);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const ni = nr * cols + nc;
      if (blocked[ni] || prev[ni] !== -2) continue;
      prev[ni] = cur; queue.push(ni);
    }
  }
  if (prev[goal] === -2) return [{ x: gx, y: gy }];
  const pts = [];
  for (let cur = goal; cur !== -1; cur = prev[cur]) pts.push({ x: x0 + (cur % cols) * step, y: y0 + Math.floor(cur / cols) * step });
  pts.reverse();
  const simp = [];
  for (const p of pts) {
    if (simp.length >= 2) {
      const a = simp[simp.length - 2], b = simp[simp.length - 1];
      if ((b.x - a.x) * (p.y - b.y) === (b.y - a.y) * (p.x - b.x)) { simp[simp.length - 1] = p; continue; }
    }
    simp.push(p);
  }
  const last = simp[simp.length - 1];
  if (!last || last.x !== gx || last.y !== gy) simp.push({ x: gx, y: gy });
  return simp;
}
function routeLen(pts, x0, y0) {
  let len = 0, x = x0, y = y0;
  for (const p of pts) { len += Math.hypot(p.x - x, p.y - y); x = p.x; y = p.y; }
  return len;
}
function followRoute(st, dt, speed) {
  if (!st.route?.length) return true;
  const p = st.route[0];
  const dx = p.x - st.wx, dy = p.y - st.wy, d = Math.hypot(dx, dy), move = speed * dt;
  if (d <= move) { st.wx = p.x; st.wy = p.y; st.route.shift(); }
  else { st.wx += dx / d * move; st.wy += dy / d * move; }
  return !st.route.length;
}
function restTravel(world, st, dt, k) {
  if (st.route?.length) {
    followRoute(st, dt, st.routeSpeed || 1100);
    if (st.route.length) return;
  }
  restWeight(st, dt, k);
}
function syncParts(st) { place(st.body, st.bx, st.by); place(st.weight, st.wx, st.wy); st.cx = st.bx; st.cy = st.by; }

// A landed weight is a physical block (P6-4): while it falls or sweeps it hurts
// on contact and the knockback clears the player, and while it travels (rise,
// recover, telegraph positioning, hanging at rest) it keeps the old pass-through
// behaviour — pushing then would turn a rising weight into a lift that carries
// the player to places they cannot otherwise reach. But once it rests on the
// arena floor (the stuck window), the player must not stand or walk inside its
// rectangle. Push the player out along the smallest exit that lands free of
// tiles (the downward exit from a weight resting on the floor would put the
// player inside the floor, so candidates that hit solid are skipped), and cancel
// the velocity into the weight so the next step does not re-penetrate. Landing
// on top counts as standing (`grounded` in the gravity frame).
function pushPlayerOutOfWeight(world, st) {
  if (st.hot || st.defeated) return;
  if (st.weight.y + st.weight.h < st.A.floorY - 1) return; // only once landed on the floor
  const p = world.player, w = st.weight;
  if (!overlaps(p, w.x, w.y, w.w, w.h, 0)) return;
  const exits = [
    { dir: 'left', x: w.x - p.w, y: p.y, d: (p.x + p.w) - w.x },
    { dir: 'right', x: w.x + w.w, y: p.y, d: (w.x + w.w) - p.x },
    { dir: 'up', x: p.x, y: w.y - p.h, d: (p.y + p.h) - w.y },
    { dir: 'down', x: p.x, y: w.y + w.h, d: (w.y + w.h) - p.y },
  ].sort((a, b) => a.d - b.d);
  for (const e of exits) {
    if (world.level.rectHitsSolid(e.x, e.y, p.w, p.h)) continue;
    p.x = e.x; p.y = e.y;
    if (e.dir === 'left' && p.vx > 0) p.vx = 0;
    else if (e.dir === 'right' && p.vx < 0) p.vx = 0;
    else if (e.dir === 'up') { if (p.vy > 0) p.vy = 0; if (p.gravSign !== -1) p.grounded = true; }
    else if (e.dir === 'down') { if (p.vy < 0) p.vy = 0; if (p.gravSign === -1) p.grounded = true; }
    return;
  }
}

// --- drawing (world space) ----------------------------------------------------------------------
function render(g, world, st) {
  const t = world.t || 0, A = st.A, ph = st.phase - 1;
  const blink = (hz) => blinkOn(t, hz); // steady when flashes are reduced (ANIM-5)
  // Telegraphs first (under the parts).
  if (st.state === 'sweep_tele' || st.state === 'sweep') {
    const y = Math.round(A.floorY - CW.sweep.lift), k = st.state === 'sweep' ? 1 : Math.min(1, st.t / CW.sweep.tele[ph]);
    g.fillStyle = blink(12) ? 'rgba(255,95,160,0.85)' : 'rgba(255,242,160,0.6)';
    for (let x = A.left; x < A.right; x += 6) g.fillRect(x, y, 3, 1);
    g.fillStyle = `rgba(255,95,160,${0.12 + 0.18 * k})`;
    g.fillRect(A.left, A.floorY - CW.sweep.lift - CW.weight.h / 2, A.width, CW.weight.h);
    // Arrows along the line show the direction.
    g.fillStyle = 'rgba(255,242,160,0.9)';
    for (let x = A.left + 24; x < A.right - 24; x += 64) {
      const ax = Math.round(x), d = st.sweepDir;
      g.fillRect(ax, y - 3, 1, 7);
      g.fillRect(ax + d, y - 2, 1, 5);
      g.fillRect(ax + 2 * d, y - 1, 1, 3);
    }
  }
  if ((st.state === 'crush_tele' || st.state === 'crush_fall') && st.target !== null) {
    const x = Math.round(st.target), w = CW.weight.w + 4;
    g.fillStyle = st.locked || st.state === 'crush_fall' ? (blink(14) ? 'rgba(255,95,160,0.9)' : 'rgba(255,242,160,0.8)') : 'rgba(255,95,160,0.4)';
    g.fillRect(x - w / 2, A.floorY - 3, w, 3);
    for (let y = st.wy + CW.weight.h / 2 + 4; y < A.floorY - 4; y += 6) g.fillRect(x - 1, Math.round(y), 2, 3);
  }
  if (st.state === 'rivet_tele' || (st.state === 'sweep_tele' && st.rivetsInSweep)) {
    const r = 14 + 6 * (1 - Math.min(1, st.t / Math.max(0.01, CW.rivet.tele[ph])));
    g.strokeStyle = blink(10) ? 'rgba(255,95,160,0.9)' : 'rgba(255,242,160,0.7)';
    g.strokeRect(Math.round(st.bx - r) + 0.5, Math.round(st.by - r) + 0.5, Math.round(r * 2), Math.round(r * 2));
  }
  // Chains: pivot -> worker, pivot -> weight (the balance arm).
  const dead = st.state === 'dead';
  g.strokeStyle = dead ? 'rgba(90,74,84,0.6)' : '#5a4a54';
  g.lineWidth = 2;
  g.beginPath();
  if (!dead) {
    g.moveTo(st.home.x, st.home.y - 18); g.lineTo(st.bx, st.by - CW.body.h / 2);
    g.moveTo(st.home.x, st.home.y - 18); g.lineTo(st.wx, st.wy - CW.weight.h / 2);
  }
  g.stroke();
  g.lineWidth = 1;
  // Weight.
  sprite(g, 'wk_cw_weight', st.hot ? (blink(12) ? 1 : 0) : 0, st.wx, st.wy - 2);
  // Worker: 0 idle, 1 wind-up, 2 strike, 3 stunned, 4 hurt.
  let f = 0;
  if (st.state === 'rivet_tele' || st.state === 'sweep_tele' || st.state === 'crush_tele') f = 1;
  else if (st.state === 'rivet_fire' || st.state === 'sweep' || st.state === 'crush_fall') f = 2;
  else if (st.state === 'stuck' || st.state === 'dying' || st.state === 'dead') f = 3;
  if (st.flash > 0 && !ENV_OPTS.reduceFlashes) f = 4;
  if (dead) g.globalAlpha = 0.55;
  sprite(g, 'wk_cw_body', f, st.bx, st.by - 2, { flip: st.state === 'stuck' && st.side < 0 });
  g.globalAlpha = 1;
  // The open core: a pulsing frame around the stunned worker.
  if (st.open) {
    const k = 1 - st.t / CW.crush.stuck[ph], pad = 3 + (blink(6) ? 1 : 0);
    g.strokeStyle = `rgba(255,242,160,${0.5 + 0.5 * k})`;
    g.strokeRect(Math.round(st.body.x - pad) + 0.5, Math.round(st.body.y - pad) + 0.5, st.body.w + pad * 2, st.body.h + pad * 2);
  }
}

function drawBar(ctx, world, st, view) {
  if (!st.active || st.defeated) return;
  drawBossBar(ctx, view, `THE COUNTERWEIGHT · ${st.phase === 1 ? 'SWING' : 'FURY'}`, st.hp / st.max, st.phase, 2, st.open);
}

function onHit(world, st, e, amount, source) {
  if (e.boss !== st) return;
  const k = source || 'other';
  st.hitsBy[k] = (st.hitsBy[k] || 0) + 1;
}

export const COUNTERWEIGHT = {
  create, update, defeated, render, drawBar, onHit,
  title: 'THE COUNTERWEIGHT FALLS', subtitle: 'The pit is still. What it guarded is yours',
};
registerBoss('counterweight', COUNTERWEIGHT);
