// The Unending Works: C8 THE REGISTRAR (final boss), and C9 THE CLERK (optional mini boss, same machine).
//
// A machine assembled from former operators hangs at the arena's `K` anchor over a floor and three
// tiers of staggered one-way planks. Every attack is telegraphed for at least 0.5 s:
//   CURTAIN  thin flickering lines mark vertical scan beams across the whole arena, with wide gaps
//            between them; then the beams burn for a moment. Stand in a gap.
//   SCAN     a single beam waits at one wall, then crosses the arena. It has one gap, at a tier whose
//            planks glow pale during the warning: be standing on that tier when it passes.
//   FACES    the core's eye slit brightens, then it lets go of slow operator-face drones that drift
//            after you. Strike one: it is returned into the core (2 damage, in every phase).
//   TIER     (phase 2+) it marks the tier you stand on (the floor counts) in red, then crushes it or
//            sweeps a bar along it. Move to another tier. Afterwards the core comes down to inspect
//            the tier you moved to: its chest is open (sword / guns land, up to windowCap).
// Phase 1 RECORD: curtains, scans and faces (damage only through returned faces).
// Phase 2 AUDIT: faces and tier pressure, each tier attack followed by an opening.
// Phase 3 FINAL ENTRY: everything combined, quicker, the core opening after every tier attack.
// Death (the room rebuilds) restarts the fight from phase 1 through create(). Nothing is random:
// the gap side and safe tier follow a fixed script relative to where you stand.
import { TILE, VIEW_W } from '../../config.js';
import { blinkOn, flicker } from '../../core/flash.js';
import { ENV_OPTS } from '../../env/env.js';
import { POSE_TUNING } from './pose-tuning.js';
import { center, norm, rand } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { playerOverlapsBox } from '../../entities/hitboxes.js';
import { fireHostile } from '../../entities/hostile.js';
import { T } from '../../chapter/room-level.js';
import { registerBoss } from './registry.js';
import { arenaOf, wellInside, addPart, place, overlaps, burst, clang, clearEnemyShots, banner, drawBossBar, sprite, spawnAdds, tendAdds, dropAdds } from './counterweight.js';

export const REG = {
  hp: [28, 32, 36], faceDmg: 2, hitIframe: 0, windowCap: POSE_TUNING.registrar.windowCap, maxHit: Infinity,
  hoverAbove: 196, // px above the floor at most (the K anchor may sit higher)
  wake: 6, intro: 1.3, transition: POSE_TUNING.registrar.transition, death: 2.2,
  rest: [0.6, 0.45, 0.32],
  curtain: { tele: [0.85, 0.75, 0.62], on: 0.5, fade: 0.25, beamW: 24, pitch: 88 },
  scan: { tele: [0.95, 0.85, 0.72], speed: [265, 290, 320], w: 10, gapAbove: 34, gapBelow: 6 },
  faces: { tele: [0.65, 0.6, 0.52], n: [2, 3, 4], gap: 0.55, speed: 95, turn: 1.4, homing: 3.4, life: 7.5, ret: 240, wait: 2.2 },
  tier: { tele: [0.85, 0.85, 0.7], band: 30, crushOn: 0.35, sweepSpeed: 380, sweepW: 14 },
  open: { drop: 0.5, time: [0, 2.4, 1.9], rise: 0.6, above: 34 },
  order: [
    ['curtain', 'faces', 'scan', 'faces'],
    ['faces', 'tierCrush', 'open', 'curtain', 'tierSweep', 'open'],
    ['curtainFaces', 'tierCrush', 'open', 'scan', 'tierSweep', 'open', 'faces'],
  ],
  core: { w: 34, h: 32 },
  adds: [null, ['wk_tracker', 2], ['wk_flayer', 2]], // called in when each phase starts
  phaseName: ['RECORD', 'AUDIT', 'FINAL ENTRY'],
  name: 'registrar', title: 'THE REGISTRAR', face: 'wk_reg_face',
  wakeText: 'Phase 1: RECORD. Stand in the gaps. Return its faces',
};

// THE CLERK (MV-04 optional mini boss, C9): the same machine, smaller and unfinished. Two phases
// (RECORD, AUDIT) with the Registrar's own telegraphs and timings, less HP; its faces are its own
// sprite. Drawn with the Claude cast's Registrar art (js/works/art/actors/claude/clerk.js).
export const CLERK = {
  ...REG,
  hp: [16, 20], order: [REG.order[0], REG.order[1]], adds: [null, ['wk_tracker', 2]], phaseName: ['RECORD', 'AUDIT'],
  name: 'clerk', title: 'THE CLERK', face: 'wk_clerk_face', wake: 5,
  wakeText: 'A smaller ledger. Stand in the gaps. Return its faces',
};

// The configuration of the boss being run. Every entry point (create, update, render, drawBar and
// the core's hit block) sets it from its state first, so two bosses never share numbers.
let R = REG;
const use = st => { R = (st && st.cfg) || REG; };

registerEnemyKind('reg_core', {
  w: R.core.w, h: R.core.h, hp: Infinity, anchored: true, hookAnchor: true,
  init(e) { e.hookAnchor = true; e.contact = false; },
  update() {},
  block(world, e, amount) { if (e.boss) use(e.boss); return !(e.boss && takeHit(world, e.boss, amount, e.hitBy === 'reflect')); },
  render() {},
});

// --- arena: the floor plus up to three plank tiers (lowest first) -------------------------------
export function levelsOf(world, A) {
  const level = world.level, c0 = Math.floor(A.left / TILE), c1 = Math.ceil(A.right / TILE) - 1;
  const homeRow = Math.floor(A.ky / TILE);
  const rows = [];
  for (let r = A.floorRow - 2; r > homeRow + 1 && r > 0; r--) {
    const spans = [];
    let s = -1;
    for (let c = c0; c <= c1 + 1; c++) {
      const plank = c <= c1 && level.kindAt(c, r) === T.ONEWAY;
      if (plank && s < 0) s = c;
      if (!plank && s >= 0) { if (c - s >= 2) spans.push({ x0: s * TILE, x1: c * TILE, y: r * TILE }); s = -1; }
    }
    if (spans.reduce((n, sp) => n + (sp.x1 - sp.x0) / TILE, 0) >= 4) rows.push({ r, spans });
  }
  const tiers = [];
  for (const row of rows) { // lowest first; rows within 2 of a tier's top join it (staggered planks)
    const t = tiers[tiers.length - 1];
    if (t && t.topRow - row.r <= 2) { t.topRow = row.r; t.top = row.r * TILE; t.spans.push(...row.spans); continue; }
    if (tiers.length >= 3) break;
    tiers.push({ topRow: row.r, top: row.r * TILE, low: row.r * TILE, spans: [...row.spans] });
  }
  return [{ floor: true, top: A.floorY, low: A.floorY, spans: [{ x0: A.left, x1: A.right, y: A.floorY }] }, ...tiers];
}

// Which level the player stands on (or is closest above): index into st.levels.
export function levelIndexAt(levels, x, feet) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < levels.length; i++) {
    const L = levels[i];
    for (const s of L.spans) {
      if (x < s.x0 - 4 || x > s.x1 + 4) continue;
      const d = s.y - feet; // >= 0: the span is under the feet
      if (d >= -2 && d < bestD) { bestD = d; best = i; }
    }
  }
  return best;
}

export function bandOf(L) { return { y0: L.top - REG.tier.band, y1: L.low + 2 }; }
export function scanGap(L) { return { y0: L.top - REG.scan.gapAbove, y1: L.low + REG.scan.gapBelow }; }
export function curtainBeams(st) {
  const A = st.A, C = ((st && st.cfg) || REG).curtain, off = st.curtainShift ? C.pitch * 0.75 : C.pitch * 0.25, xs = [];
  for (let x = A.left + off; x < A.right - C.beamW / 2; x += C.pitch) xs.push(x);
  return xs; // beam centres; each beam is C.beamW wide, full height
}

// --- lifecycle --------------------------------------------------------------------------------
function create(world, run, info, cfg = REG) {
  R = cfg;
  const A = arenaOf(world, info);
  // Hover low enough that the camera can frame the core and a hero on the floor together
  // (view 270 px; js/render/camera.js applyFocus). The core has no contact damage.
  const hy = Math.max(A.ky, A.floorY - R.hoverAbove);
  // PLAY-6: a dormant boss whose rect straddles the right edge of a left-aligned view (C8:
  // home x 488, core x 471..505 against the 480-wide entry view) starts fully off-stage to the
  // right instead of showing as a clipped red sliver. The framing must clear the whole drawn
  // sprite, not just the core rect: the Registrar's 80x90 wing plates are drawn out to 80 px from
  // cx, so the dormant cx sits at least one full wing width past the entry view edge (R-PLAY-6).
  const DORMANT_CLEAR = 88; // held wing plate width (80) + margin
  const coreLeft = A.kx - R.core.w / 2, coreRight = A.kx + R.core.w / 2;
  const straddlesRightEdge = coreLeft < VIEW_W && coreRight > VIEW_W;
  const idleX = straddlesRightEdge
    ? Math.min(A.right - R.core.w / 2, Math.max(A.kx + 24, VIEW_W + DORMANT_CLEAR))
    : A.kx;
  const st = {
    name: R.name, cfg: R, info, A, levels: levelsOf(world, A), active: false, defeated: false,
    phase: 1, hp: R.hp[0], max: R.hp[0], state: 'dormant', t: 0, time: 0, step: 0,
    iframe: 0, flash: 0, open: false, windowDmg: 0, home: { x: A.kx, y: hy }, cx: idleX, cy: hy,
    ceilY: ceilingAbove(world.level, A), log: [], hitsBy: {}, damage: 0, shots: 0, deathT: 0,
    curtainShift: false, mark: null, safe: null, beamX: 0, beamDir: 1, tierKind: null, openAt: null, facesWithCurtain: false,
  };
  st.core = addPart(world, 'reg_core', st.cx, st.cy, { boss: st });
  return st;
}

function ceilingAbove(level, A) {
  const c = Math.floor(A.kx / TILE);
  for (let r = Math.floor(A.ky / TILE); r > 0; r--) if (level.kindAt(c, r - 1) === T.SOLID) return r * TILE;
  return 0;
}

const defeated = st => st.defeated;
function setState(st, s) { st.state = s; st.t = 0; }
function tele(st, kind, secs) {
  st.log.push({ kind, tele: +secs.toFixed(3), at: +st.time.toFixed(2), phase: st.phase });
  if (st.log.length > 256) st.log.splice(0, st.log.length - 256); // bounded: keep the newest telegraphs
}

function takeHit(world, st, amount, reflected) {
  if (!st.active || st.defeated || st.state === 'transition' || st.iframe > 0) { if (st.active) play('deflect', { boss: 'reg' }); return false; }
  let dmg = 0;
  if (reflected) dmg = R.faceDmg;
  else if (st.open && st.windowDmg < R.windowCap) dmg = Math.min(R.maxHit, amount, R.windowCap - st.windowDmg);
  if (!dmg) { clang(world, st.core); return false; }
  if (!reflected) st.windowDmg += dmg;
  st.hp -= dmg;
  st.damage += dmg;
  st.iframe = R.hitIframe;
  st.flash = 0.14;
  play('hurt', { boss: 'reg' });
  world.effects.addShake(2);
  burst(world, st.cx, st.cy, 10, ['#e8eef2', '#ff5fa0', '#ffffff'], 110, 0.4);
  if (st.hp <= 0) {
    if (st.phase === R.hp.length) die(world, st);
    else nextPhase(world, st);
  }
  return true;
}

function nextPhase(world, st) {
  st.phase++;
  st.hp = st.max = R.hp[st.phase - 1];
  st.open = false;
  st.step = 0;
  st.mark = null;
  st.safe = null;
  clearEnemyShots(world);
  setState(st, 'transition');
  play('portal', { boss: 'reg', ev: 'phase' });
  world.effects.addShake(5);
  banner(world, `PHASE ${st.phase}: ${R.phaseName[st.phase - 1]}`, st.phase === 2 ? 'It audits the tier you stand on' : 'Everything at once. Its chest stays open longer', 2.4);
  const add = R.adds && R.adds[st.phase - 1];
  if (add) spawnAdds(world, st, ...add);
}

function die(world, st) {
  st.hp = 0;
  st.defeated = true;
  st.active = false;
  st.open = false;
  st.mark = null;
  st.safe = null;
  clearEnemyShots(world);
  dropAdds(world, st);
  st.core.dead = true;
  st.core.respawnT = Infinity;
  st.vy = 0;
  setState(st, 'dying');
  play('explosion', { boss: 'reg', ev: 'die' });
  world.effects.addShake(8);
  burst(world, st.cx, st.cy, 50, ['#e8eef2', '#ff5fa0', '#ffffff', '#8a7f94'], 220, 0.9);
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
    st.cy = st.home.y + Math.sin(st.t * 1.2) * 2;
    if (wellInside(world, st.info, A, R.wake)) {
      st.active = true;
      setState(st, 'intro');
      play('portal', { boss: 'reg', ev: 'wake' });
      world.effects.addShake(4);
      banner(world, R.title, R.wakeText, 2.8);
    }
    place(st.core, st.cx, st.cy);
    return;
  }
  st.time += dt;
  const ph = st.phase - 1;
  switch (st.state) {
    case 'intro':
      hover(st, dt);
      if (st.t > R.intro) setState(st, 'rest');
      break;
    case 'transition':
      hover(st, dt, 4);
      if (st.t > R.transition) setState(st, 'rest');
      break;
    case 'rest':
      hover(st, dt);
      if (st.t > R.rest[ph]) nextAttack(world, st);
      break;
    // CURTAIN
    case 'curtain_tele':
      hover(st, dt);
      if (st.facesWithCurtain && st.shots < 1 && st.t > R.faces.tele[ph]) { releaseFace(world, st); st.shots++; }
      if (st.t > R.curtain.tele[ph]) { play('sniper', { boss: 'reg', ev: 'curtain' }); world.effects.addShake(2); setState(st, 'curtain_on'); }
      break;
    case 'curtain_on':
      hover(st, dt);
      for (const x of curtainBeams(st)) {
        if (playerOverlapsBox(p, world, x - R.curtain.beamW / 2, st.ceilY, R.curtain.beamW, A.floorY - st.ceilY, 1)) { hurt(world, x, pc.y, 'scan'); break; }
      }
      if (st.facesWithCurtain && st.shots < R.faces.n[ph] && st.t > 0.1 * st.shots) { releaseFace(world, st); st.shots++; }
      if (st.t > R.curtain.on) setState(st, 'curtain_fade');
      break;
    case 'curtain_fade':
      hover(st, dt);
      if (st.t > R.curtain.fade) { st.curtainShift = !st.curtainShift; setState(st, st.facesWithCurtain ? 'faces_wait' : 'rest'); }
      break;
    // SCAN SWEEP (one beam, one safe tier)
    case 'scan_tele':
      hover(st, dt);
      if (st.t > R.scan.tele[ph]) { play('sniper', { boss: 'reg', ev: 'scan' }); setState(st, 'scan_go'); }
      break;
    case 'scan_go': {
      hover(st, dt);
      st.beamX += st.beamDir * R.scan.speed[ph] * dt;
      const gap = scanGap(st.levels[st.safe]), w = R.scan.w, x = st.beamX - w / 2;
      if (playerOverlapsBox(p, world, x, st.ceilY, w, gap.y0 - st.ceilY, 1) || playerOverlapsBox(p, world, x, gap.y1, w, A.floorY - gap.y1, 1)) hurt(world, st.beamX, pc.y, 'scan');
      if ((st.beamDir > 0 && st.beamX > A.right) || (st.beamDir < 0 && st.beamX < A.left)) { st.safe = null; setState(st, 'rest'); }
      break;
    }
    // FACES
    case 'faces_tele':
      hover(st, dt);
      if (st.t > R.faces.tele[ph]) { st.shots = 0; setState(st, 'faces_fire'); st.t = R.faces.gap; }
      break;
    case 'faces_fire':
      hover(st, dt);
      if (st.shots < R.faces.n[ph] && st.t >= R.faces.gap) { st.t = 0; releaseFace(world, st); st.shots++; }
      if (st.shots >= R.faces.n[ph]) setState(st, 'faces_wait');
      break;
    case 'faces_wait':
      hover(st, dt);
      if (st.t > R.faces.wait || !world.hostiles.some(o => o.face && !o.dead)) setState(st, 'rest');
      break;
    // TIER PRESSURE
    case 'tier_tele':
      hover(st, dt);
      if (st.t > R.tier.tele[ph]) {
        play('explosion', { boss: 'reg', ev: 'tier' });
        world.effects.addShake(st.tierKind === 'crush' ? 5 : 2);
        st.beamX = st.beamDir > 0 ? A.left : A.right;
        setState(st, st.tierKind === 'crush' ? 'tier_crush' : 'tier_sweep');
      }
      break;
    case 'tier_crush': {
      hover(st, dt);
      const b = bandOf(st.mark);
      if (playerOverlapsBox(p, world, A.left, b.y0, A.width, b.y1 - b.y0, 1)) hurt(world, pc.x, b.y0, 'audit');
      if (st.t > R.tier.crushOn) { st.mark = null; setState(st, 'rest'); }
      break;
    }
    case 'tier_sweep': {
      hover(st, dt);
      const b = bandOf(st.mark);
      st.beamX += st.beamDir * R.tier.sweepSpeed * dt;
      if (playerOverlapsBox(p, world, st.beamX - R.tier.sweepW / 2, b.y0, R.tier.sweepW, b.y1 - b.y0, 1)) hurt(world, st.beamX, b.y0, 'audit');
      if ((st.beamDir > 0 && st.beamX > A.right) || (st.beamDir < 0 && st.beamX < A.left)) { st.mark = null; setState(st, 'rest'); }
      break;
    }
    // OPENING: the core comes down over the player's tier.
    case 'open_drop': {
      if (st.t < 0.05) st.openAt = { x: clampX(A, pc.x + (pc.x < st.home.x ? 34 : -34), 40), y: standingLevel(st, p).top - R.open.above };
      approachCore(st, st.openAt.x, st.openAt.y, dt * 9);
      if (st.t > R.open.drop) { st.open = true; st.windowDmg = 0; play('portal', { boss: 'reg', ev: 'open' }); setState(st, 'open'); }
      break;
    }
    case 'open':
      approachCore(st, st.openAt.x, st.openAt.y + Math.sin(st.t * 3) * 1.5, dt * 9);
      if (st.t > R.open.time[ph]) { st.open = false; setState(st, 'open_rise'); }
      break;
    case 'open_rise':
      hover(st, dt, 5);
      if (st.t > R.open.rise) setState(st, 'rest');
      break;
  }
  steerFaces(world, st, dt);
  place(st.core, st.cx, st.cy);
}

// The level the player is on: a tier / the floor, or (grounded on some other ledge) that ledge.
export function standingLevel(st, p) {
  const feet = p.y + p.h, x = p.x + p.w / 2, L = st.levels[levelIndexAt(st.levels, x, feet)];
  if (p.grounded && Math.abs(feet - L.top) > 6) return { ledge: true, top: feet, low: feet, spans: [{ x0: x - 24, x1: x + 24, y: feet }] };
  return L;
}

function hurt(world, x, y, cause) { if (world.damagePlayer) world.damagePlayer(1, x, y, cause); }

function nextAttack(world, st) {
  const ph = st.phase - 1, order = R.order[ph], kind = order[st.step % order.length], A = st.A;
  const p = world.player, pc = center(p), cur = levelIndexAt(st.levels, pc.x, p.y + p.h);
  st.step++;
  st.facesWithCurtain = false;
  if (kind === 'curtain' || kind === 'curtainFaces') {
    st.facesWithCurtain = kind === 'curtainFaces';
    st.shots = 0;
    play('enemyCharge', { boss: 'reg', kind, dur: R.curtain.tele[ph] });
    tele(st, kind, R.curtain.tele[ph]);
    setState(st, 'curtain_tele');
  } else if (kind === 'scan') {
    // The gap: an adjacent tier (above if there is one, else below), alternating with the current one.
    const n = st.levels.length, upOrDown = cur + 1 < n ? cur + 1 : Math.max(0, cur - 1);
    st.safe = (st.step % 4 === 3 || n === 1) ? cur : upOrDown;
    const fromLeft = pc.x > (A.left + A.right) / 2;
    st.beamDir = fromLeft ? 1 : -1;
    st.beamX = fromLeft ? A.left : A.right;
    play('enemyCharge', { boss: 'reg', kind: 'scan', dur: R.scan.tele[ph] });
    tele(st, 'scan', R.scan.tele[ph]);
    setState(st, 'scan_tele');
  } else if (kind === 'faces') {
    play('enemyCharge', { boss: 'reg', kind: 'faces', dur: R.faces.tele[ph] });
    tele(st, 'faces', R.faces.tele[ph]);
    setState(st, 'faces_tele');
  } else if (kind === 'tierCrush' || kind === 'tierSweep') {
    st.mark = standingLevel(st, p);
    st.tierKind = kind === 'tierCrush' ? 'crush' : 'sweep';
    st.beamDir = pc.x > (A.left + A.right) / 2 ? 1 : -1;
    play('enemyCharge', { boss: 'reg', kind, dur: R.tier.tele[ph] });
    tele(st, kind, R.tier.tele[ph]);
    setState(st, 'tier_tele');
  } else {
    tele(st, 'open', R.open.drop);
    setState(st, 'open_drop');
  }
}

function releaseFace(world, st) {
  const pc = center(world.player), d = norm(pc.x - st.cx, pc.y - st.cy), s = R.faces.speed;
  fireHostile(world, st.core, st.cx + d.x * 14, st.cy + d.y * 14 + 6, d.x * s, d.y * s, R.faces.life, { sprite: R.face, r: 6, face: true, age: 0, ghost: true });
  play('enemyShot', { boss: 'reg' });
}

// Faces drift after the player for a while, then fly straight and fade; a returned face homes in on
// the core (it always connects).
function steerFaces(world, st, dt) {
  const pc = center(world.player), F = R.faces;
  for (const o of world.hostiles) {
    if (!o.face || o.dead) continue;
    o.age += dt;
    if (o.owner === 'player') {
      const d = norm(st.cx - o.x, st.cy - o.y);
      o.vx = d.x * F.ret;
      o.vy = d.y * F.ret;
      o.life = Math.max(o.life, 0.5);
      continue;
    }
    if (o.age < F.homing) {
      const want = Math.atan2(pc.y - o.y, pc.x - o.x), have = Math.atan2(o.vy, o.vx);
      let da = want - have;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const a = have + Math.max(-F.turn * dt, Math.min(F.turn * dt, da));
      o.vx = Math.cos(a) * F.speed;
      o.vy = Math.sin(a) * F.speed;
    }
    // A face that reaches the floor or a wall rests there until it fades (never lost under the floor).
    if (o.y > st.A.floorY - 6) { o.y = st.A.floorY - 6; o.vy = Math.min(0, o.vy); }
    o.x = Math.max(st.A.left + 4, Math.min(st.A.right - 4, o.x));
  }
}

function updateDeath(world, st, dt) {
  const A = st.A;
  st.deathT += dt;
  if (st.state === 'dying') {
    if (Math.floor(st.deathT / 0.12) !== Math.floor((st.deathT - dt) / 0.12)) {
      burst(world, st.cx + rand(-18, 18), st.cy + rand(-16, 16), 10, ['#e8eef2', '#ff5fa0', '#ffffff'], 150, 0.45);
      play('explosion', { boss: 'reg', ev: 'burst' });
      world.effects.addShake(2);
    }
    st.cx = st.home.x + Math.sin(st.deathT * 50) * 2 * (1 - st.deathT / R.death) + (st.cx - st.home.x) * 0.98;
    if (st.deathT > R.death) { setState(st, 'dead'); burst(world, st.cx, st.cy, 60, ['#e8eef2', '#ff5fa0', '#ffffff', '#8a7f94'], 240, 1); world.effects.addShake(8); }
  }
  if (st.deathT > 0.8) {
    st.vy = (st.vy || 0) + 700 * dt;
    st.cy = Math.min(A.floorY - 16, st.cy + st.vy * dt);
  }
}

function clampX(A, x, m) { return Math.max(A.left + m, Math.min(A.right - m, x)); }
function approachCore(st, x, y, k) { k = Math.min(1, k); st.cx += (x - st.cx) * k; st.cy += (y - st.cy) * k; }
function hover(st, dt, k = 4) { approachCore(st, st.home.x + Math.sin(st.time * 0.7) * 10, st.home.y + Math.sin(st.time * 1.5) * 3, dt * k); }

// --- drawing (world space) ----------------------------------------------------------------------
function render(g, world, st) {
  const t = world.t || 0, A = st.A, ph = st.phase - 1;
  const blink = hz => blinkOn(t, hz); // steady when flashes are reduced (ANIM-5)
  // Curtain: warning lines, then burning beams.
  if (st.state === 'curtain_tele' || st.state === 'curtain_on' || st.state === 'curtain_fade') {
    for (const x of curtainBeams(st)) {
      const x0 = Math.round(x - R.curtain.beamW / 2);
      if (st.state === 'curtain_tele') {
        const k = Math.min(1, st.t / R.curtain.tele[ph]);
        g.fillStyle = blink(10 + 10 * k) ? `rgba(255,95,160,${0.35 + 0.5 * k})` : `rgba(232,238,242,${0.25 + 0.4 * k})`;
        for (let y = st.ceilY; y < A.floorY; y += 6) { g.fillRect(x0, y, 1, 3); g.fillRect(x0 + R.curtain.beamW - 1, y, 1, 3); }
        g.fillRect(x0, A.floorY - 2, R.curtain.beamW, 2);
      } else {
        g.globalAlpha = st.state === 'curtain_fade' ? Math.max(0, 1 - st.t / R.curtain.fade) : 1;
        beam(g, x0, st.ceilY, R.curtain.beamW, A.floorY - st.ceilY, t);
        g.globalAlpha = 1;
      }
    }
  }
  // Scan sweep: the safe tier glows pale; the beam waits (dim) then crosses, with its gap.
  if ((st.state === 'scan_tele' || st.state === 'scan_go') && st.safe !== null) {
    const L = st.levels[st.safe], gap = scanGap(L);
    g.fillStyle = blink(4) ? 'rgba(232,238,242,0.75)' : 'rgba(127,232,255,0.6)';
    for (const s of L.spans) g.fillRect(s.x0, s.y - 2, s.x1 - s.x0, 2);
    g.fillStyle = 'rgba(232,238,242,0.12)';
    g.fillRect(A.left, gap.y0, A.width, gap.y1 - gap.y0);
    const x0 = Math.round(st.beamX - R.scan.w / 2);
    g.globalAlpha = st.state === 'scan_tele' ? (blink(8) ? 0.55 : 0.3) : 1;
    beam(g, x0, st.ceilY, R.scan.w, gap.y0 - st.ceilY, t);
    beam(g, x0, gap.y1, R.scan.w, A.floorY - gap.y1, t);
    g.globalAlpha = 1;
  }
  // Tier pressure: the marked tier flashes red; the press / bar.
  if (st.mark !== null && (st.state === 'tier_tele' || st.state === 'tier_crush' || st.state === 'tier_sweep')) {
    const L = st.mark, b = bandOf(L);
    const k = st.state === 'tier_tele' ? Math.min(1, st.t / R.tier.tele[ph]) : 1;
    g.fillStyle = `rgba(255,95,160,${blink(10) ? 0.18 + 0.2 * k : 0.1 + 0.1 * k})`;
    g.fillRect(A.left, b.y0, A.width, b.y1 - b.y0);
    g.fillStyle = blink(12) ? 'rgba(255,95,160,0.95)' : 'rgba(255,242,160,0.8)';
    for (const s of L.spans) g.fillRect(s.x0, s.y - 2, s.x1 - s.x0, 2);
    if (st.state === 'tier_tele' && st.tierKind === 'crush') {
      g.fillStyle = `rgba(58,48,70,${0.3 + 0.5 * k})`;
      g.fillRect(A.left, Math.round(b.y0 - 20 * (1 - k) - 6), A.width, 6);
    }
    if (st.state === 'tier_crush') {
      g.fillStyle = 'rgba(58,48,70,0.9)';
      g.fillRect(A.left, b.y0, A.width, b.y1 - b.y0);
      g.fillStyle = '#ff5fa0';
      g.fillRect(A.left, b.y1 - 2, A.width, 2);
    }
    if (st.state === 'tier_sweep') beam(g, Math.round(st.beamX - R.tier.sweepW / 2), b.y0, R.tier.sweepW, b.y1 - b.y0, t);
  }
  // The core: 0 idle, 1 scan, 2 open, 3 stunned, 4 hurt.
  let f = 0;
  if (/_tele$/.test(st.state) || st.state === 'curtain_on' || st.state === 'scan_go' || st.state === 'faces_fire') f = 1;
  if (st.open || st.state === 'open_drop') f = 2;
  if (st.state === 'transition' || st.state === 'dying' || st.state === 'dead') f = 3;
  if (st.flash > 0 && !ENV_OPTS.reduceFlashes) f = 4;
  if (st.state === 'dead') g.globalAlpha = 0.5;
  sprite(g, 'wk_reg_core', f, st.cx, st.cy - 4);
  g.globalAlpha = 1;
  if (st.state === 'faces_tele') {
    const r = 18 + 8 * (1 - Math.min(1, st.t / R.faces.tele[ph]));
    g.strokeStyle = blink(10) ? 'rgba(255,95,160,0.9)' : 'rgba(232,238,242,0.7)';
    g.strokeRect(Math.round(st.cx - r) + 0.5, Math.round(st.cy - r) + 0.5, Math.round(r * 2), Math.round(r * 2));
  }
  if (st.open) {
    const pad = 3 + (blink(6) ? 1 : 0), k = 1 - st.t / Math.max(0.01, R.open.time[ph]);
    g.strokeStyle = `rgba(255,242,160,${0.5 + 0.5 * k})`;
    g.strokeRect(Math.round(st.core.x - pad) + 0.5, Math.round(st.core.y - pad) + 0.5, st.core.w + pad * 2, st.core.h + pad * 2);
  }
}

// A scan beam: wk_scan segments tiled over the rectangle.
function beam(g, x, y, w, h, t) {
  if (h <= 0) return;
  const fr = flicker(t, 12);
  for (let yy = y; yy < y + h; yy += 8) for (let xx = x; xx < x + w; xx += 8) sprite(g, 'wk_scan', fr, xx + 4, yy + 4);
}

function drawBar(ctx, world, st, view) {
  if (!st.active || st.defeated) return;
  drawBossBar(ctx, view, `${R.title} · ${R.phaseName[st.phase - 1]}`, st.hp / st.max, st.phase, R.hp.length, st.open);
}

function onHit(world, st, e, amount, source) {
  if (e.boss !== st) return;
  const k = source || 'other';
  st.hitsBy[k] = (st.hitsBy[k] || 0) + 1;
}

// One boss implementation per configuration: each entry point selects its numbers first.
function makeBoss(cfg, title, subtitle) {
  return {
    create: (world, run, info) => create(world, run, info, cfg),
    update(world, st, dt) { use(st); update(world, st, dt); },
    defeated,
    render(g, world, st) { use(st); render(g, world, st); },
    drawBar(ctx, world, st, view) { use(st); drawBar(ctx, world, st, view); },
    onHit, title, subtitle,
  };
}
export const REGISTRAR = makeBoss(REG, 'THE REGISTRAR IS UNWRITTEN', 'No ledger holds you now');
export const CLERK_BOSS = makeBoss(CLERK, 'THE CLERK IS STRUCK OFF', 'One hand fewer on the ledger');
registerBoss('registrar', REGISTRAR);
registerBoss('clerk', CLERK_BOSS);
