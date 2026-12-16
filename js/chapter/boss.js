// THE EXAMINER: the chapter boss. Three phases, each a different test, never an HP sponge:
//   1 UNDERSTANDING  the hands slam where you stand (floor rune telegraph) and send floor waves
//                    you jump; after a slam the faceplate opens. Pogo off the stuck hand (or climb
//                    any other way) and strike the core. Reflected orbs chip it in this phase only.
//   2 ADAPTATION     slag floods the floor (shallow: the machine gun skims it). A hand sweeps the
//                    ledges; pods and the hook keep you up. Light the three runes (any attack) to
//                    open the core.
//   3 MASTERY        the core tears free: it repositions (harmless), fires orb rings and dives at
//                    where you were; a dive into the floor sends waves and leaves it stunned.
// Damage only lands in openings, and each opening accepts at most `windowCap` damage, so every
// weapon takes the same number of cycles. A seeded RNG drives every choice: a given attempt is
// reproducible. Boss death restarts the boss from phase 1 (the arena reloads).
import { TILE, VIEW_W, VIEW_H } from '../config.js';
import { blinkOn, flicker } from '../core/flash.js';
import { wrapIndex } from '../core/frames.js';
import { center, norm, rand, pick } from '../core/math.js';
import { ART, drawSprite } from '../core/art.js';
import { play } from '../core/audio.js';
import { registerEnemyKind, createEnemy } from '../entities/enemy.js';
import { fireHostile } from '../entities/hostile.js';
import { COLORS, fontSize, setFont } from '../ui/theme.js';
import { ENV_OPTS } from '../env/env.js';
import { T } from './room-level.js';
import { track } from './analytics.js';

export const BOSS = {
  hp: [6, 6, 8], windowCap: [3, 3, 3], hitIframe: 0.12, chip: 1,
  wake: 7 * TILE, // the fight starts once the player is this far into the arena
  head: { openDrop: 48, ease: 6 },
  p1: { telegraph: 0.8, slamSpeed: 560, stuck: 1.9, rise: 0.55, volleyTelegraph: 0.55, volley: 3, volleyGap: 0.25, orbSpeed: 135, waveSpeed: 150, rest: 0.7 },
  p2: { sweepTelegraph: 0.95, sweepSpeed: 165, open: 3.4, volley: 2, rest: 0.9, slagFrom: 5, slagTo: 34 },
  p3: { hover: 1.0, ringOrbs: 6, ringSpeed: 105, diveTelegraph: 0.65, diveSpeed: 370, diveMax: 1.7, stun: 1.6, rest: 0.4 },
  transition: 1.8,
};

// Seeded PRNG (mulberry32): deterministic boss choices.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- parts (registered enemy kinds, so every weapon's hit test sees them) ----------------------
registerEnemyKind('ex_core', {
  w: 26, h: 22, hp: Infinity, anchored: true, hookAnchor: true,
  init(e) { e.hookAnchor = true; },
  update() {},
  block(world, e, amount) {
    const B = world.chapter && world.chapter.boss;
    if (!B) return true;
    return !bossTakeHit(world, B, amount, e.hitBy === 'reflect');
  },
  render() {},
});
registerEnemyKind('ex_hand', {
  w: 28, h: 18, hp: Infinity, anchored: true, hookAnchor: true,
  init(e) { e.hookAnchor = true; },
  update() {},
  // The hands never take damage: a strike clangs (and a downward strike still pogoes).
  block(world, e) {
    play('deflect');
    const c = center(e);
    for (let i = 0; i < 4; i++) world.effects.particle(c.x, e.y, rand(-60, 60), rand(-90, -20), 0.2, '#fff2a0', 0);
    return true;
  },
  render() {},
});
registerEnemyKind('ex_rune', {
  w: 14, h: 14, hp: Infinity, anchored: true,
  init(e) { e.lit = false; },
  update() {},
  block(world, e) {
    if (!e.lit) {
      e.lit = true;
      play('checkpoint');
      world.effects.addShake(1);
      const c = center(e);
      for (let i = 0; i < 10; i++) world.effects.particle(c.x, c.y, rand(-80, 80), rand(-80, 80), 0.35, pick(['#ff5fa0', '#fff2a0']), 0);
    }
    return true;
  },
  render() {},
});

function addPart(world, kind, x, y) {
  const e = createEnemy({ kind, x, bottom: y });
  world.enemies.push(e);
  return e;
}

function place(e, cx, cy) {
  e.x = cx - e.w / 2;
  e.y = cy - e.h / 2;
  e.spawnX = e.x;
  e.spawnY = e.y;
}

function overlapsPlayer(world, e, pad = 1) {
  const p = world.player;
  return p.x < e.x + e.w - pad && p.x + p.w > e.x + pad && p.y < e.y + e.h - pad && p.y + p.h > e.y + pad;
}

// --- lifecycle -----------------------------------------------------------------------------------
export function createBoss(world, run, info) {
  const k = info.ents.find(e => e.type === 'boss');
  const level = world.level;
  const B = {
    active: false, defeated: false, phase: 1, hp: BOSS.hp[0], max: BOSS.hp[0],
    state: 'dormant', t: 0, step: 0, open: false, windowDmg: 0, iframe: 0, flash: 0,
    home: { x: k.x, y: k.y }, head: { x: k.x, y: k.y }, floorY: floorUnder(level, k.x),
    rand: rng(0x7e1a1 + (run.attempt || 0) * 0), // fixed seed: every attempt plays the same script
    side: 0, damageTaken: 0, started: 0, pods: [], runes: [], waves: 0, deathT: 0,
  };
  B.core = addPart(world, 'ex_core', k.x, k.y + 11);
  B.hands = [addPart(world, 'ex_hand', k.x - 120, k.y + 60), addPart(world, 'ex_hand', k.x + 120, k.y + 60)];
  B.handHome = [{ x: k.x - 132, y: k.y + 40 }, { x: k.x + 132, y: k.y + 40 }];
  B.hands.forEach((h, i) => { h.side = i; h.pose = 0; h.hot = false; place(h, B.handHome[i].x, B.handHome[i].y); });
  place(B.core, B.head.x, B.head.y + 4);
  return B;
}

function floorUnder(level, x) {
  const c = Math.floor(x / TILE);
  for (let r = 0; r < level.rows; r++) if (level.isSolidTile(c, r) && r > level.rows / 2) return r * TILE;
  return (level.rows - 3) * TILE;
}

export function bossDefeated(B) {
  return B.defeated;
}

function setState(B, state) {
  B.state = state;
  B.t = 0;
}

function phaseName(n) {
  return ['', 'UNDERSTANDING', 'ADAPTATION', 'MASTERY'][n];
}

// A hit on the core. Returns true if it counted.
function bossTakeHit(world, B, amount, reflected) {
  if (!B.active || B.defeated || B.state === 'transition' || B.iframe > 0) return false;
  let dmg = 0;
  if (B.open && B.windowDmg < BOSS.windowCap[B.phase - 1]) dmg = Math.min(2, amount, BOSS.windowCap[B.phase - 1] - B.windowDmg);
  else if (reflected && B.phase === 1) dmg = BOSS.chip; // phase 1 only: later phases need their own openings
  if (!dmg) {
    play('deflect');
    return false;
  }
  if (B.open) B.windowDmg += dmg;
  B.hp -= dmg;
  B.iframe = BOSS.hitIframe;
  B.flash = 0.12;
  play('hurt');
  world.effects.addShake(2);
  const c = center(B.core);
  for (let i = 0; i < 10; i++) world.effects.particle(c.x, c.y, rand(-120, 120), rand(-120, 60), 0.4, pick(['#ff8a3c', '#fff2a0', '#ffffff']), 200);
  track('boss_hit', { phase: B.phase, hp: B.hp, dmg, reflected: !!reflected });
  if (B.hp <= 0) nextPhase(world, B);
  return true;
}

function nextPhase(world, B) {
  const run = world.chapter;
  closeCore(B);
  world.hostiles = world.hostiles.filter(o => o.owner === 'player');
  if (B.phase === 3) {
    B.defeated = true;
    B.active = false;
    setState(B, 'dead');
    track('boss_defeat', { time: +run.roomT.toFixed(2), damageTaken: B.damageTaken || 0 });
    run.banner = { title: 'THE EXAMINER IS SILENCED', sub: 'The way out stands open', t: 4, max: 4 };
    play('explosion');
    world.effects.addShake(8);
    for (const e of world.enemies) if (e.kind.startsWith('ex_') || e.kind === 'pod') { e.dead = true; e.respawnT = Infinity; }
    const c = center(B.core);
    for (let i = 0; i < 60; i++) world.effects.particle(c.x, c.y, rand(-220, 220), rand(-260, 80), rand(0.5, 1.2), pick(['#ff8a3c', '#fff2a0', '#ffffff', '#ff5fa0']), 300);
    return;
  }
  B.phase++;
  B.hp = B.max = BOSS.hp[B.phase - 1];
  setState(B, 'transition');
  B.step = 0;
  play('portal');
  world.effects.addShake(6);
  run.banner = { title: `PHASE ${B.phase}: ${phaseName(B.phase)}`, sub: B.phase === 2 ? 'The floor is taken from you' : 'It comes for you itself', t: 2.4, max: 2.4 };
  track('boss_phase', { phase: B.phase, t: +run.roomT.toFixed(2) });
}

function openCore(B) {
  B.open = true;
  B.windowDmg = 0;
}

function closeCore(B) {
  B.open = false;
}

// --- arena changes -------------------------------------------------------------------------------
function setFloor(world, B, kind) {
  const level = world.level, r = Math.round(B.floorY / TILE);
  for (let c = BOSS.p2.slagFrom; c <= BOSS.p2.slagTo; c++) {
    const i = r * level.cols + c;
    level.kind[i] = kind;
    level.solid[i] = kind === T.SOLID ? 1 : 0;
  }
  level.dirty = true;
}

// --- per step ------------------------------------------------------------------------------------
export function updateBoss(world, B, dt) {
  const run = world.chapter, p = world.player, pc = center(p);
  B.iframe = Math.max(0, B.iframe - dt);
  B.flash = Math.max(0, B.flash - dt);
  B.t += dt;
  if (B.defeated) return;
  if (!B.active) {
    if (pc.x > BOSS.wake) {
      B.active = true;
      B.started = run.roomT;
      run.banner = { title: 'THE EXAMINER', sub: 'Phase 1: UNDERSTANDING', t: 2.6, max: 2.6 };
      play('portal');
      world.effects.addShake(4);
      track('boss_start', { attempt: run.deaths });
      setState(B, 'p1_rest');
    }
    idleHead(B, dt);
    return;
  }
  if (B.phase === 1) phase1(world, B, dt);
  else if (B.phase === 2) phase2(world, B, dt);
  else phase3(world, B, dt);
  // Head and core follow their targets.
  const e = BOSS.head.ease * dt;
  if (B.phase < 3 || B.state === 'transition') {
    const ty = B.home.y + (B.open ? BOSS.head.openDrop : 0);
    B.head.x += (B.home.x - B.head.x) * Math.min(1, e);
    B.head.y += (ty - B.head.y) * Math.min(1, e);
    if (B.phase < 3) place(B.core, B.head.x, B.head.y + 4);
  }
}

function idleHead(B, dt) {
  B.head.y = B.home.y + Math.sin(B.t * 1.4) * 3;
  place(B.core, B.head.x, B.head.y + 4);
}

function moveHandToward(h, x, y, k) {
  const c = center(h);
  place(h, c.x + (x - c.x) * k, c.y + (y - c.y) * k);
}

function hurtByPart(world, e, cause) {
  if (overlapsPlayer(world, e, 2)) world.damagePlayer(1, center(e).x, center(e).y, cause);
}

function volley(world, B, n, speed) {
  const p = center(world.player), c = center(B.core);
  const d = norm(p.x - c.x, p.y - c.y);
  fireHostile(world, B.core, c.x, c.y + 6, d.x * speed, d.y * speed, 4);
  play('enemyShot');
}

function wave(world, B, x, dir) {
  fireHostile(world, B.core, x, B.floorY - 6, dir * BOSS.p1.waveSpeed, 0, 4.5,
    { deflectable: false, sprite: 'boss_wave', r: 5, damage: 1 });
}

// Phase 1: slam (alternating hands) -> volley -> slam -> ...
function phase1(world, B, dt) {
  const P = BOSS.p1, p = world.player, pc = center(p);
  if (B.state === 'transition') return;
  const h = B.hands[B.side];
  switch (B.state) {
    case 'p1_rest':
      relaxHands(B, dt);
      if (B.t > P.rest) {
        B.slamX = Math.max(3 * TILE, Math.min(world.level.width - 3 * TILE, pc.x));
        h.hot = true;
        setState(B, 'p1_tele');
        play('enemyCharge');
      }
      break;
    case 'p1_tele':
      moveHandToward(h, B.slamX, B.floorY - 7 * TILE, Math.min(1, dt * 7));
      if (B.t > P.telegraph) setState(B, 'p1_slam');
      break;
    case 'p1_slam': {
      const c = center(h);
      const ny = Math.min(B.floorY - h.h / 2, c.y + P.slamSpeed * dt);
      place(h, B.slamX, ny);
      hurtByPart(world, h, 'slam');
      if (ny >= B.floorY - h.h / 2 - 0.01) {
        h.hot = false;
        play('explosion');
        world.effects.addShake(5);
        wave(world, B, B.slamX - 18, -1);
        wave(world, B, B.slamX + 18, 1);
        openCore(B);
        setState(B, 'p1_stuck');
      }
      break;
    }
    case 'p1_stuck':
      if (B.t > P.stuck) {
        closeCore(B);
        setState(B, 'p1_rise');
      }
      break;
    case 'p1_rise':
      moveHandToward(h, B.handHome[B.side].x, B.handHome[B.side].y, Math.min(1, dt * 5));
      if (B.t > P.rise) {
        B.side = 1 - B.side;
        B.shots = 0;
        setState(B, 'p1_volley');
      }
      break;
    case 'p1_volley':
      relaxHands(B, dt);
      if (B.t > P.volleyTelegraph + B.shots * P.volleyGap && B.shots < P.volley) {
        volley(world, B, 1, P.orbSpeed);
        B.shots++;
      }
      if (B.shots >= P.volley && B.t > P.volleyTelegraph + P.volley * P.volleyGap + 0.3) setState(B, 'p1_rest');
      break;
  }
}

function relaxHands(B, dt) {
  B.hands.forEach((h, i) => {
    const hm = B.handHome[i];
    moveHandToward(h, hm.x, hm.y + Math.sin(B.t * 2 + i) * 4, Math.min(1, dt * 4));
  });
}

// Phase 2: slag floor, rune puzzle, sweeping hands.
function phase2(world, B, dt) {
  const P = BOSS.p2, level = world.level;
  if (B.state === 'transition') {
    relaxHands(B, dt);
    if (B.t > BOSS.transition) {
      setFloor(world, B, T.SLAG);
      // Anyone still on the floor as it floods is returned to the entry step without losing a heart.
      world.chapter.spareT = 0.5;
      // Safe ground under the flood is no longer safe: hazards now return you to the entry step.
      const run = world.chapter, sc = Math.floor(run.safe.x / TILE);
      if (sc >= BOSS.p2.slagFrom && sc <= BOSS.p2.slagTo && Math.abs(run.safe.bottom - B.floorY) < 2) run.safe = { x: 4 * TILE + 8, bottom: B.floorY };
      const W = level.width;
      B.runes = [
        addPart(world, 'ex_rune', 4 * TILE + 8, 9 * TILE + 8),
        addPart(world, 'ex_rune', W / 2, 6 * TILE + 8),
        addPart(world, 'ex_rune', W - 4 * TILE - 8, 9 * TILE + 8),
      ];
      B.runes.forEach(r => place(r, r.x + r.w / 2, r.y + r.h / 2 - 7));
      B.pods = [addPart(world, 'pod', W / 2 - 4 * TILE, 12 * TILE), addPart(world, 'pod', W / 2 + 4 * TILE, 12 * TILE)];
      world.effects.addShake(4);
      play('explosion');
      setState(B, 'p2_rest');
    }
    return;
  }
  const lit = B.runes.filter(r => r.lit).length;
  if (!B.open && lit === 3 && B.state !== 'p2_open') {
    openCore(B);
    play('portal');
    if (B.sweepHand) B.sweepHand.hot = false;
    B.sweepHand = null;
    setState(B, 'p2_open');
  }
  switch (B.state) {
    case 'p2_rest':
      relaxHands(B, dt);
      if (B.t > P.rest) {
        B.side = 1 - B.side;
        const h = B.hands[B.side], fromLeft = B.side === 0;
        // Sweep heights alternate: ledge height, then just above the ledges.
        B.sweepY = B.step % 2 === 0 ? 13 * TILE - 2 : 11 * TILE;
        B.sweepFrom = fromLeft ? 2 * TILE : level.width - 2 * TILE;
        B.sweepDir = fromLeft ? 1 : -1;
        B.sweepHand = h;
        h.hot = true;
        B.step++;
        play('enemyCharge');
        setState(B, 'p2_tele');
      }
      break;
    case 'p2_tele': {
      const h = B.sweepHand;
      moveHandToward(h, B.sweepFrom, B.sweepY, Math.min(1, dt * 6));
      if (B.t > P.sweepTelegraph) setState(B, 'p2_sweep');
      break;
    }
    case 'p2_sweep': {
      const h = B.sweepHand, c = center(h);
      place(h, c.x + B.sweepDir * P.sweepSpeed * dt, B.sweepY);
      hurtByPart(world, h, 'sweep');
      if ((B.sweepDir > 0 && c.x > level.width - 2 * TILE) || (B.sweepDir < 0 && c.x < 2 * TILE)) {
        h.hot = false;
        B.shots = 0;
        setState(B, 'p2_volley');
      }
      break;
    }
    case 'p2_volley':
      relaxHands(B, dt);
      if (B.t > 0.5 + B.shots * 0.3 && B.shots < P.volley) {
        volley(world, B, 1, BOSS.p1.orbSpeed);
        B.shots++;
      }
      if (B.shots >= P.volley && B.t > 1.4) setState(B, 'p2_rest');
      break;
    case 'p2_open':
      relaxHands(B, dt);
      if (B.t > P.open) {
        closeCore(B);
        for (const r of B.runes) r.lit = false;
        setState(B, 'p2_rest');
      }
      break;
  }
}

// Phase 3: the free core.
const HOVER_POINTS = [[0.25, 6], [0.5, 5], [0.75, 6], [0.35, 9], [0.65, 9]];

function phase3(world, B, dt) {
  const P = BOSS.p3, level = world.level, core = B.core;
  if (B.state === 'transition') {
    relaxHands(B, dt);
    if (B.t > BOSS.transition) {
      setFloor(world, B, T.SOLID);
      for (const e of [...B.runes, ...B.pods, ...B.hands]) { e.dead = true; e.respawnT = Infinity; }
      world.effects.addShake(5);
      play('explosion');
      B.free = { x: B.head.x, y: B.head.y + 4, vx: 0, vy: 0 };
      chooseHover(B, level);
      setState(B, 'p3_hover');
    }
    return;
  }
  const f = B.free;
  switch (B.state) {
    case 'p3_hover': {
      const k = Math.min(1, dt * 3.2);
      f.x += (B.target.x - f.x) * k;
      f.y += (B.target.y - f.y) * k;
      if (B.t > P.hover) {
        ring(world, B, P.ringOrbs, P.ringSpeed);
        setState(B, 'p3_tele');
        const pc = center(world.player);
        B.dive = norm(pc.x - f.x, pc.y - f.y);
        play('enemyCharge');
      }
      break;
    }
    case 'p3_tele':
      f.x += Math.sin(B.t * 60) * 0.4;
      if (B.t > P.diveTelegraph) setState(B, 'p3_dive');
      break;
    case 'p3_dive': {
      const nx = f.x + B.dive.x * P.diveSpeed * dt, ny = f.y + B.dive.y * P.diveSpeed * dt;
      const hit = level.isSolidAt(nx + B.dive.x * 10, ny + B.dive.y * 10);
      if (hit || B.t > P.diveMax) {
        world.effects.addShake(5);
        play('explosion');
        if (B.dive.y > 0.3 && Math.abs(ny + 10 - B.floorY) < 20) {
          wave(world, B, f.x - 14, -1);
          wave(world, B, f.x + 14, 1);
        }
        openCore(B);
        setState(B, 'p3_stun');
        break;
      }
      f.x = nx;
      f.y = ny;
      place(core, f.x, f.y);
      hurtByPart(world, core, 'dive');
      break;
    }
    case 'p3_stun':
      if (B.t > P.stun) {
        closeCore(B);
        chooseHover(B, level);
        setState(B, 'p3_hover');
      }
      break;
  }
  place(core, f.x, f.y);
}

function chooseHover(B, level) {
  const i = Math.floor(B.rand() * HOVER_POINTS.length);
  const [fx, row] = HOVER_POINTS[i];
  B.target = { x: level.width * fx, y: row * TILE };
}

function ring(world, B, n, speed) {
  const c = center(B.core), off = B.rand() * Math.PI;
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * Math.PI * 2;
    fireHostile(world, B.core, c.x, c.y, Math.cos(a) * speed, Math.sin(a) * speed, 4);
  }
  play('enemyShot');
}

// --- drawing -------------------------------------------------------------------------------------
export function renderBoss(g, world, B) {
  const t = world.t, calm = !!ENV_OPTS.reduceFlashes;
  // Floor rune under a pending slam.
  if (B.state === 'p1_tele' || B.state === 'p1_slam') {
    const img = ART.boss_rune[flicker(B.t, 10)];
    drawSprite(g, img, B.slamX, B.floorY - 8);
  }
  // Phase 2 flood warning: the floor that will turn to slag glows brighter through the transition.
  if (B.phase === 2 && B.state === 'transition') {
    const k = Math.min(1, B.t / BOSS.transition), on = blinkOn(B.t, 6 + 10 * k);
    const x0 = BOSS.p2.slagFrom * TILE, x1 = (BOSS.p2.slagTo + 1) * TILE;
    g.fillStyle = `rgba(255,138,60,${(on ? 0.35 : 0.15) + 0.45 * k})`;
    g.fillRect(x0, B.floorY, x1 - x0, 5);
    g.fillStyle = `rgba(255,242,160,${0.25 + 0.5 * k})`;
    for (let x = x0 + wrapIndex(B.t * 40, 12); x < x1; x += 12) g.fillRect(Math.round(x), B.floorY - 2 - Math.round(4 * k * ((x / 12) % 2)), 2, 2);
  }
  // Phase 2 runes.
  for (const r of B.runes || []) {
    if (r.dead) continue;
    drawSprite(g, ART.boss_rune[r.lit ? 1 : 0], r.x + r.w / 2, r.y + r.h / 2);
    if (!r.lit && blinkOn(t, 2)) {
      g.strokeStyle = 'rgba(255,95,160,0.5)';
      g.strokeRect(r.x - 2.5, r.y - 2.5, r.w + 5, r.h + 5);
    }
  }
  // Head.
  if (!B.defeated) {
    let f = 0;
    if (B.open && B.phase < 3) f = 3;
    else if (B.state === 'p1_volley' || B.state === 'p1_tele' || B.state === 'p2_tele') f = 1;
    if (B.flash > 0 && B.phase < 3 && !calm) f = 2;
    const slump = B.phase === 3 && B.state !== 'transition';
    if (slump) g.globalAlpha = 0.45;
    drawSprite(g, ART.boss_head[slump ? 2 : f], B.head.x, B.head.y + (slump ? 6 : 0));
    g.globalAlpha = 1;
  }
  // Hands.
  for (const h of B.hands) {
    if (h.dead || B.defeated) continue;
    const c = center(h), frames = ART.boss_hand;
    const f = h.hot ? (flicker(B.t, 12) ? 2 : 1) : (B.state === 'p1_stuck' && h === B.hands[B.side] ? 0 : 1);
    drawSprite(g, frames[f], c.x, c.y - 2, { flip: h.side === 1 });
  }
  // The free core (phase 3) and its dive telegraph.
  if (B.phase === 3 && B.free && !B.defeated && B.state !== 'transition') {
    if (B.state === 'p3_tele') {
      g.fillStyle = flicker(B.t, 16) ? 'rgba(255,95,160,0.7)' : 'rgba(255,242,160,0.5)';
      for (let i = 12; i < 220; i += 6) g.fillRect(Math.round(B.free.x + B.dive.x * i), Math.round(B.free.y + B.dive.y * i), 2, 2);
    }
    const img = B.flash > 0 && !calm ? ART.boss_core[2] : ART.boss_core[flicker(B.t, 8)];
    drawSprite(g, img, B.free.x, B.free.y);
    if (B.open) {
      g.strokeStyle = 'rgba(255,242,160,0.8)';
      g.strokeRect(Math.round(B.free.x) - 11.5, Math.round(B.free.y) - 11.5, 23, 23);
    }
  }
}

export function drawBossBar(screen, world, B) {
  if (!B.active && !B.defeated) return;
  if (B.defeated) return;
  const ctx = screen.ctx, S = screen.scale, size = fontSize(screen);
  const w = 180 * S, h = 4 * S, x = screen.offX + (VIEW_W * S - w) / 2, y = screen.offY + (VIEW_H - 16) * S;
  setFont(ctx, size);
  const label = `THE EXAMINER · ${phaseName(B.phase)}`;
  ctx.fillStyle = COLORS.panelSolid;
  ctx.fillRect(x - 3 * S, y - size - 5 * S, w + 6 * S, h + size + 8 * S);
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(label, x, y - size - 3 * S);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < B.phase - 1 ? COLORS.dim : i === B.phase - 1 ? '#ff8a3c' : COLORS.border;
    ctx.fillRect(x + w - (3 - i) * 7 * S, y - size - 2 * S, 5 * S, 5 * S);
  }
  ctx.fillStyle = COLORS.border;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = B.open ? '#fff2a0' : '#ff8a3c';
  ctx.fillRect(x, y, Math.round(w * Math.max(0, B.hp) / B.max), h);
}
