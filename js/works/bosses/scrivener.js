// The Unending Works: B15 THE SCRIVENER (optional mini boss of the Vertebrae, the Scriptorium).
//
// A ledger that walks on four quill pens; its head is an inkwell with one eye swimming in the ink.
// It writes you down, and what it writes comes after you. It keeps its distance and faces the
// player. Every attack is telegraphed for at least 0.5 s and every opening is readable:
//   WRITE   it lowers its quill and writes: for `write.time` s every step you take is recorded, and
//           your path shows behind you as a trail of ink. Then it CASTS (the jaws open, the ink
//           pools where the path began) and the INK ECHO, a copy of you in ink, walks the path
//           exactly as you did. The echo hurts on touch, so leave the path you drew. But the echo
//           is blind: if your path ran between the Scrivener's quill legs, the echo crashes into
//           them, the Scrivener reels (echoDmg) and its inkwell drops to the floor, open to the
//           sword and guns (up to windowCap per stagger).
//   BLOT    the quill glows, then a fan of ink blots flies at you. Strike one as it arrives: it
//           flies back into the ledger (reflectDmg).
//   WALK    it strides to keep a quill's length away.
// No contact damage: walking under it is safe (that is how the echo gets in). Phase 2 (at half
// HP): shorter telegraphs, a faster echo, a volley of blots while the echo walks. A fixed attack
// order (no randomness) keeps every attempt the same script. Death (the room rebuilds) restarts the
// fight from phase 1 through create().
//
// The art is js/works/art/actors/scrivener.js (BOSSES.scrivener), which also draws renderFx and the echo.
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
import {
  arenaOf, wellInside, addPart, place, overlaps, burst, clang, clearEnemyShots, banner, drawBossBar,
} from './counterweight.js';

export const SC = {
  hp: 60, echoDmg: 3, reflectDmg: 2, hitIframe: 0, windowCap: [Infinity, Infinity], maxHit: Infinity,
  wake: 6, // tiles: the fight starts once the player is grounded this far past every door
  intro: 1.2, transition: 1.4, death: 1.8,
  rest: [0.7, 0.5],
  walk: { speed: [42, 54], time: [1.0, 0.8], keep: 96 },
  // write: the quill goes down (tele), then the player is recorded for `time` s
  write: { tele: [0.6, 0.5], time: [3.0, 2.6] },
  // cast: the jaws open and the ink pools at the path's start; the echo replays at `speed` x
  cast: { tele: [0.7, 0.55] },
  echo: { speed: [1, 1.2], fade: 0.35 },
  // the reel after an echo crash: the inkwell lies on the floor for `time` s
  reel: { time: [2.2, 1.8], drop: 0.25 },
  blot: { tele: [0.65, 0.55], n: [3, 5], speed: [125, 145], spread: 0.2, after: 0.45 },
  // Attack order per phase (cycles forever).
  order: [['write', 'walk', 'blot', 'walk', 'write', 'blot'], ['write', 'blot', 'walk', 'write', 'walk', 'blot']],
  body: { w: 64, h: 34, y: 70 }, // the ledger, centred `y` px over the floor
  head: { w: 30, h: 28 },
  legs: { w: 100, h: 60 }, // the zone between the quill legs where the echo crashes
  phaseName: ['INK', 'ECHO'],
};

// --- parts ------------------------------------------------------------------------------------
// The ledger and the inkwell: their hits go to the boss (only while it reels, or a returned blot).
for (const [kind, size] of [['sc_body', SC.body], ['sc_head', SC.head]]) {
  registerEnemyKind(kind, {
    w: size.w, h: size.h, hp: Infinity, anchored: true,
    init(e) { e.contact = false; },
    update() {},
    block(world, e, amount) { return !(e.boss && takeHit(world, e.boss, amount, e.hitBy === 'reflect')); },
    render() {},
  });
}

// --- lifecycle --------------------------------------------------------------------------------
function create(world, run, info) {
  const A = arenaOf(world, info);
  if (!ART.wk_sc_blot) ART.wk_sc_blot = ART.wk_rivet;
  const st = {
    name: 'scrivener', info, A, active: false, defeated: false, phase: 1, hp: SC.hp, max: SC.hp,
    state: 'dormant', t: 0, time: 0, step: 0, iframe: 0, flash: 0, open: false, windowDmg: 0,
    bx: A.kx, face: -1, deathT: 0, rec: null, echo: null, crashes: 0, volley: false,
    log: [], hitsBy: {}, damage: 0,
  };
  st.body = addPart(world, 'sc_body', st.bx, 0, { boss: st });
  st.head = addPart(world, 'sc_head', st.bx, 0, { boss: st });
  syncParts(st);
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
  const cap = SC.windowCap[st.phase - 1];
  let dmg = 0;
  if (reflected) dmg = SC.reflectDmg;
  else if (st.open && st.windowDmg < cap) dmg = Math.min(SC.maxHit, amount, cap - st.windowDmg);
  if (!dmg) { clang(world, st.body); return false; }
  if (!reflected) st.windowDmg += dmg;
  hurtBy(world, st, dmg);
  return true;
}

function hurtBy(world, st, dmg) {
  st.hp -= dmg;
  st.damage += dmg;
  st.iframe = SC.hitIframe;
  st.flash = 0.14;
  play('hurt', { boss: 'cw' });
  world.effects.addShake(2);
  const h = headPos(st);
  burst(world, h.x, h.y, 10, ['#1c1630', '#4a3a78', '#fffbd5'], 110, 0.4);
  if (st.hp <= 0) die(world, st);
  else if (st.phase === 1 && st.hp <= st.max / 2) toPhase2(world, st);
}

function toPhase2(world, st) {
  st.phase = 2;
  st.step = 0;
  st.open = false;
  st.rec = null;
  st.echo = null;
  clearEnemyShots(world);
  setState(st, 'transition');
  play('portal', { boss: 'cw', ev: 'phase' });
  world.effects.addShake(5);
  banner(world, 'THE SCRIVENER', 'Phase 2: it reads faster. Blots fly while your echo walks', 2.4);
}

function die(world, st) {
  st.hp = 0;
  st.defeated = true;
  st.active = false;
  st.open = false;
  st.rec = null;
  st.echo = null;
  clearEnemyShots(world);
  for (const part of [st.body, st.head]) { part.dead = true; part.respawnT = Infinity; }
  setState(st, 'dying');
  play('explosion', { boss: 'cw', ev: 'die' });
  world.effects.addShake(7);
  burst(world, st.bx, st.A.floorY - 60, 40, ['#07060d', '#4a3a78', '#fffbd5', '#93283c'], 200, 0.8);
}

// --- per step ---------------------------------------------------------------------------------
function update(world, st, dt) {
  const A = st.A, p = world.player, pc = center(p);
  st.t += dt;
  st.iframe = Math.max(0, st.iframe - dt);
  st.flash = Math.max(0, st.flash - dt);
  if (st.state === 'dying' || st.state === 'dead') { updateDeath(world, st, dt); syncParts(st); return; }
  if (!st.active) {
    st.face = Math.sign(pc.x - st.bx) || st.face;
    if (wellInside(world, st.info, A, SC.wake)) {
      st.active = true;
      setState(st, 'intro');
      play('portal', { boss: 'cw', ev: 'wake' });
      world.effects.addShake(3);
      banner(world, 'THE SCRIVENER', 'It writes your path. Lead your ink echo into its legs, then strike the inkwell', 2.8);
    }
    syncParts(st);
    return;
  }
  st.time += dt;
  const ph = st.phase - 1;
  switch (st.state) {
    case 'intro':
      if (st.t > SC.intro) setState(st, 'rest');
      break;
    case 'transition':
      if (st.t > SC.transition) setState(st, 'rest');
      break;
    case 'rest':
      faceTo(st, pc.x);
      if (st.t > SC.rest[ph]) nextAttack(world, st);
      break;
    case 'walk': {
      faceTo(st, pc.x);
      let goal = pc.x - st.face * SC.walk.keep;
      if (goal < A.left + 60 || goal > A.right - 60) goal = pc.x + st.face * SC.walk.keep;
      if (Math.abs(goal - st.bx) > 4) st.bx = clampX(A, st.bx + Math.sign(goal - st.bx) * SC.walk.speed[ph] * dt);
      if (st.t > SC.walk.time[ph]) setState(st, 'rest');
      break;
    }
    // WRITE: the quill goes down, then every step the player takes is written.
    case 'write_tele':
      faceTo(st, pc.x);
      if (st.t > SC.write.tele[ph]) { st.rec = { pts: [], t: 0 }; setState(st, 'write'); }
      break;
    case 'write':
      record(st, p, dt);
      if (st.t > SC.write.time[ph]) {
        play('enemyCharge', { boss: 'cw', kind: 'sweep', dur: SC.cast.tele[ph] });
        tele(st, 'echo', SC.cast.tele[ph]);
        setState(st, 'cast');
      }
      break;
    case 'cast':
      if (st.t > SC.cast.tele[ph]) {
        st.echo = { t: 0, i: 0, pts: st.rec.pts, x: st.rec.pts[0].x, y: st.rec.pts[0].y, f: st.rec.pts[0].f, g: true, vy: 0, fade: 0 };
        st.rec = null;
        st.volley = false;
        play('portal', { boss: 'cw', ev: 'wake' });
        burst(world, st.echo.x, st.echo.y + 7, 12, ['#07060d', '#4a3a78', '#836396'], 90, 0.4);
        setState(st, 'replay');
      }
      break;
    case 'replay':
      // phase 2: a volley of blots halfway through the walk (telegraphed by the quill like any blot)
      if (st.phase === 2 && !st.volley && st.echo && st.echo.t > 0.8) { st.volley = true; startBlot(world, st, 'replay'); }
      if (!st.echo) setState(st, 'rest');
      break;
    // REEL: the echo crashed into its legs; the inkwell lies on the floor, open.
    case 'reel':
      if (st.t > SC.reel.time[ph]) { st.open = false; setState(st, 'rest'); }
      break;
    // BLOT: the quill glows, then a fan of ink blots at the player.
    case 'blot_tele':
      faceTo(st, pc.x);
      if (st.t > SC.blot.tele[ph]) { fireBlots(world, st); setState(st, 'blot'); }
      break;
    case 'blot':
      if (st.t > SC.blot.after) setState(st, 'rest');
      break;
  }
  if (st.blotT !== undefined) {
    // a volley telegraphed during the replay (the boss keeps its state)
    st.blotT += dt;
    if (st.blotT > SC.blot.tele[ph]) { st.blotT = undefined; fireBlots(world, st); }
  }
  if (st.echo) updateEcho(world, st, dt);
  // Blots the player returned home in on the ledger (they always connect once deflected).
  const b = bodyPos(st);
  for (const o of world.hostiles) {
    if (!o.scBlot || o.owner !== 'player' || o.dead) continue;
    const d = norm(b.x - o.x, b.y - o.y), s = Math.max(220, Math.hypot(o.vx, o.vy));
    o.vx = d.x * s;
    o.vy = d.y * s;
    o.life = Math.max(o.life, 0.5);
  }
  syncParts(st);
}

// The record: one sample per step (top-left of the player's box, facing, grounded, vertical speed).
function record(st, p, dt) {
  const r = st.rec;
  r.t += dt;
  r.pts.push({ t: r.t, x: p.x, y: p.y, f: p.facing, g: !!p.grounded, vx: p.vx, vy: p.vy, up: p.gravSign === -1 });
}

// The echo walks the record at `speed` x; it hurts on touch; it crashes into the legs.
function updateEcho(world, st, dt) {
  const e = st.echo, ph = st.phase - 1, pts = e.pts;
  if (e.fade > 0) { e.fade -= dt; if (e.fade <= 0) st.echo = null; return; }
  e.t += dt * SC.echo.speed[ph];
  while (e.i + 1 < pts.length && pts[e.i + 1].t <= e.t) e.i++;
  const s = pts[e.i];
  e.x = s.x; e.y = s.y; e.f = s.f; e.g = s.g; e.vx = s.vx; e.vy = s.vy; e.up = s.up;
  const p = world.player;
  const done = e.i + 1 >= pts.length;
  // the crash: the echo walks into the quill legs
  const L = legsBox(st);
  if (overlaps({ x: e.x, y: e.y, w: p.w, h: p.h }, L.x, L.y, L.w, L.h, 0)) { crash(world, st); return; }
  if (playerOverlapsBox(p, world, e.x + 1, e.y + 1, p.w - 2, p.h - 2, 0) && world.damagePlayer) world.damagePlayer(1, e.x + p.w / 2, e.y + p.h / 2, 'sc_echo');
  if (done) e.fade = SC.echo.fade;
}

function crash(world, st) {
  const e = st.echo, ph = st.phase - 1;
  burst(world, e.x + 4, e.y + 7, 18, ['#07060d', '#4a3a78', '#836396', '#fffbd5'], 150, 0.5);
  st.echo = null;
  st.blotT = undefined;
  st.crashes++;
  st.open = true;
  st.windowDmg = 0;
  setState(st, 'reel');
  world.effects.addShake(4);
  play('explosion', { boss: 'cw', ev: 'crush' });
  hurtBy(world, st, SC.echoDmg);
  st.hitsBy.echo = (st.hitsBy.echo || 0) + 1;
  void ph;
}

function nextAttack(world, st) {
  const ph = st.phase - 1, order = SC.order[ph], kind = order[st.step % order.length];
  st.step++;
  if (kind === 'walk') { setState(st, 'walk'); return; }
  if (kind === 'blot') { startBlot(world, st); return; }
  play('enemyCharge', { boss: 'cw', kind: 'sweep', dur: SC.write.tele[ph] });
  tele(st, 'write', SC.write.tele[ph]);
  setState(st, 'write_tele');
}

function startBlot(world, st, during) {
  const ph = st.phase - 1;
  play('enemyCharge', { boss: 'cw', kind: 'rivets', dur: SC.blot.tele[ph] });
  tele(st, 'blot', SC.blot.tele[ph]);
  if (during) st.blotT = 0;
  else setState(st, 'blot_tele');
}

// A fan of ink blots from the quill's nib, aimed at the player.
function fireBlots(world, st) {
  const ph = st.phase - 1, n = SC.blot.n[ph], v = SC.blot.speed[ph], q = quillTip(st), pc = center(world.player);
  const a0 = Math.atan2(pc.y - q.y, pc.x - q.x);
  play('explosion', { boss: 'cw', ev: 'crush' });
  for (let k = 0; k < n; k++) {
    const a = a0 + (k - (n - 1) / 2) * SC.blot.spread;
    fireHostile(world, st.body, q.x, q.y, Math.cos(a) * v, Math.sin(a) * v, 3, { sprite: 'wk_sc_blot', r: 3, scBlot: true });
  }
}
export function blotDir(st, world, k) {
  const ph = st.phase - 1, n = SC.blot.n[ph], q = quillTip(st), pc = center(world.player);
  const a = Math.atan2(pc.y - q.y, pc.x - q.x) + (k - (n - 1) / 2) * SC.blot.spread;
  return { x: Math.cos(a), y: Math.sin(a) };
}

// Where the ledger, the inkwell, the quill's nib and the leg zone are (the art is drawn to match).
export function bodyPos(st) { return { x: st.bx + st.face * 2, y: st.A.floorY - SC.body.y }; }
export function headPos(st) {
  const reel = st.state === 'reel' || st.state === 'dying' || st.state === 'dead';
  return { x: st.bx - st.face * (reel ? 10 : 6), y: st.A.floorY - (reel ? 82 : 116) };
}
export function quillTip(st) { return { x: st.bx + st.face * 46, y: st.A.floorY - 80 }; }
export function legsBox(st) { return { x: st.bx - SC.legs.w / 2, y: st.A.floorY - SC.legs.h, w: SC.legs.w, h: SC.legs.h }; }

function updateDeath(world, st, dt) {
  st.deathT += dt;
  if (st.state === 'dying') {
    if (Math.floor(st.deathT / 0.14) !== Math.floor((st.deathT - dt) / 0.14)) {
      burst(world, st.bx + rand(-30, 30), st.A.floorY - 40 - rand(0, 50), 10, ['#07060d', '#4a3a78', '#fffbd5'], 140, 0.45);
      play('explosion', { boss: 'cw', ev: 'burst' });
      world.effects.addShake(2);
    }
    if (st.deathT > SC.death) {
      setState(st, 'dead');
      burst(world, st.bx, st.A.floorY - 50, 36, ['#07060d', '#93283c', '#fffbd5', '#1c1630'], 220, 0.9);
      world.effects.addShake(6);
    }
  }
}

function clampX(A, x, m = 64) { return Math.max(A.left + m, Math.min(A.right - m, x)); }
function faceTo(st, x) { if (Math.abs(x - st.bx) > 6) st.face = Math.sign(x - st.bx); }
function syncParts(st) {
  const b = bodyPos(st), h = headPos(st);
  place(st.body, b.x, b.y);
  place(st.head, h.x, h.y);
}

// The art state for a frame: { pose, i } with pose one of the actor art's states. Every pose runs
// from its state-local clock (st.t), so telegraphs and attacks start on frame 0 (ANIM-1).
export function poseOf(st, t) {
  const local = Number.isFinite(st.t) ? st.t : Number.isFinite(t) ? t : 0;
  const i = loopFrame(local, 8, 8), i10 = loopFrame(local, 10, 8);
  switch (st.state) {
    case 'walk': return { pose: 'walk', i };
    case 'write_tele': case 'write': return { pose: 'write', i };
    case 'cast': case 'blot_tele': case 'blot': return { pose: 'cast', i: i10 };
    case 'replay': return { pose: st.blotT !== undefined ? 'cast' : 'read', i: st.blotT !== undefined ? i10 : i };
    case 'reel': case 'dying': return { pose: 'hurt', i };
    case 'dead': return { pose: 'hurt', i: 0 };
    default: return { pose: 'read', i };
  }
}

// --- drawing (world space) ----------------------------------------------------------------------
// Telegraphs and the recorded trail under the body ('under'); the echo over it ('over').
export function renderFx(g, world, st, layer, drawEcho) {
  if (st.state === 'dead') return;
  const t = world.t || 0, A = st.A, ph = st.phase - 1, p = world.player;
  const calm = !!ENV_OPTS.reduceFlashes, blink = (hz) => calm || Math.floor(t * hz) % 2 === 0;
  if (layer === 'under') {
    // the written path: ink dots along the record (it is the echo's road)
    const path = st.rec ? st.rec.pts : st.echo ? st.echo.pts.slice(st.echo.i) : null;
    if (path) {
      g.fillStyle = st.state === 'cast' ? (blink(12) ? 'rgba(131,99,150,0.95)' : 'rgba(255,251,213,0.8)') : 'rgba(74,58,120,0.75)';
      for (let k = 0; k < path.length; k += 6) g.fillRect(Math.round(path[k].x + p.w / 2 - 1), Math.round(path[k].y + p.h - 2), 2, 2);
    }
    if (st.state === 'cast' && st.rec && st.rec.pts.length) {
      // the ink pools where the echo will rise
      const s = st.rec.pts[0], k = Math.min(1, st.t / SC.cast.tele[ph]);
      g.fillStyle = 'rgba(7,6,13,0.85)';
      g.fillRect(Math.round(s.x + p.w / 2 - 8 * k), Math.round(s.y + p.h - 2), Math.round(16 * k), 2);
      g.fillStyle = 'rgba(131,99,150,0.9)';
      g.fillRect(Math.round(s.x + p.w / 2 - 5 * k), Math.round(s.y + p.h - 3), Math.round(10 * k), 1);
    }
    if (st.state === 'write_tele' || st.state === 'write') {
      // the nib glows while it writes
      const q = quillTip(st);
      g.fillStyle = blink(8) ? '#836396' : milk;
      g.fillRect(Math.round(q.x - 1), Math.round(q.y - 1), 3, 3);
    }
    if (st.state === 'blot_tele' || st.blotT !== undefined) {
      // the fan's paths show as short ink spokes from the nib
      const q = quillTip(st), k = Math.min(1, (st.blotT !== undefined ? st.blotT : st.t) / SC.blot.tele[ph]), n = SC.blot.n[ph];
      g.fillStyle = blink(14) ? `rgba(255,76,38,${0.4 + 0.5 * k})` : 'rgba(255,251,213,0.8)';
      for (let j = 0; j < n; j++) {
        const d = blotDir(st, world, j);
        for (let s = 10; s < 10 + 34 * k; s += 4) g.fillRect(Math.round(q.x + d.x * s), Math.round(q.y + d.y * s), 1, 1);
      }
    }
    if (st.open) {
      const pad = 3 + (blink(6) ? 1 : 0), h = st.head;
      g.strokeStyle = 'rgba(136,255,250,0.8)';
      g.strokeRect(Math.round(h.x - pad) + 0.5, Math.round(h.y - pad) + 0.5, h.w + pad * 2, h.h + pad * 2);
    }
    return;
  }
  if (st.echo) {
    const e = st.echo, a = e.fade > 0 ? e.fade / SC.echo.fade : 1;
    g.globalAlpha = a;
    if (!(drawEcho && drawEcho(g, world, e))) {
      g.fillStyle = '#1c1630';
      g.fillRect(Math.round(e.x), Math.round(e.y), p.w, p.h);
      g.fillStyle = '#c7a6ff';
      g.fillRect(Math.round(e.x + (e.f > 0 ? p.w - 3 : 1)), Math.round(e.y + 3), 2, 2);
    }
    g.globalAlpha = 1;
  }
}

// Plain drawing for when the Works look is off: the ledger and inkwell as blocks.
function render(g, world, st) {
  renderFx(g, world, st, 'under');
  const dead = st.state === 'dead';
  if (dead) g.globalAlpha = 0.55;
  const b = st.body, h = st.head, L = legsBox(st);
  g.fillStyle = '#4b6172';
  for (const dx of [4, 30, 66, 92]) g.fillRect(Math.round(L.x + dx), Math.round(L.y + 10), 2, L.h - 10);
  g.fillStyle = st.flash > 0 && !ENV_OPTS.reduceFlashes ? milk : '#621b34';
  g.fillRect(Math.round(b.x), Math.round(b.y), b.w, b.h);
  g.fillStyle = '#4f7d8c';
  g.fillRect(Math.round(h.x), Math.round(h.y), h.w, h.h);
  g.globalAlpha = 1;
  renderFx(g, world, st, 'over');
}

function drawBar(ctx, world, st, view) {
  if (!st.active || st.defeated) return;
  drawBossBar(ctx, view, `THE SCRIVENER · ${SC.phaseName[st.phase - 1]}`, st.hp / st.max, st.phase, 2, st.open);
}

function onHit(world, st, e, amount, source) {
  if (e.boss !== st) return;
  const k = source || 'other';
  st.hitsBy[k] = (st.hitsBy[k] || 0) + 1;
}

export const SCRIVENER = {
  create, update, defeated, render, drawBar, onHit,
  title: 'THE SCRIVENER IS BLOTTED OUT', subtitle: 'The ledger closes. Something was left in the corner',
};
registerBoss('scrivener', SCRIVENER);
