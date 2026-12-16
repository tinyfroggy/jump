// The Unending Works: C13 THE COG ABBESS (optional mini boss of the Registry, the Bell Chapel).
//
// A clockwork prioress who floats above the chapel floor; her halo is a sawblade. She keeps her
// distance and faces the player. Every attack is telegraphed for at least 0.5 s and every opening
// is readable:
//   HALO    she tolls (rings spread from the halo), then the saw drops to the floor in front of her
//           and rolls toward you until it bites into a wall: jump it. While the halo is away she is
//           bare: her body is open (sword and guns land, up to windowCap per throw). It sticks in
//           the wall a moment, shaking, then comes home: in phase 1 in a high arc, in phase 2 rolling
//           back along the floor (jump it again) and up into the halo.
//   CHIME   the gear in her chest glows, then a ring of small cogs flies out from it. Step through a
//           gap, or strike a cog as it arrives: the returned cog flies into her chest (2 damage).
//   CENSER  standing under her too long: the censers under her hem glow, then a band of fire
//           burns around her skirts. Step away.
// She never deals contact damage: only the saw, the cogs and the censer hurt. Phase 2 (at half HP):
// shorter telegraphs, a faster saw that returns along the floor, more and faster cogs, the censer
// in the attack order, a shorter wall stop, and a foe called in. A fixed attack order (no
// randomness) keeps every attempt the same script. Death (the room rebuilds) restarts the fight
// from phase 1 through create().
//
// The art is js/works/art/actors/abbess.js (BOSSES.abbess), which also draws renderFx and the saw.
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

export const AB = {
  hp: 72, reflectDmg: 2, hitIframe: 0, windowCap: [Infinity, Infinity], maxHit: Infinity,
  wake: 6, // tiles: the fight starts once the player is grounded this far past every door
  intro: 1.2, transition: 1.4, death: 1.8,
  rest: [0.6, 0.45],
  hover: 8, // px between her hem and the floor
  drift: { speed: [46, 60], time: [0.9, 0.7], keep: 110 },
  // the saw: radius r (a jump clears it), drop time, roll speed, the stop in the wall (it shakes for
  // the last `warn` of it), the high arc home (phase 1) or the floor roll back and the lift (phase 2)
  halo: { tele: [0.85, 0.7], r: 13, drop: 0.25, speed: [165, 205], stick: [1.3, 0.8], warn: 0.5, arc: 0.9, lift: 0.3, after: 0.35 },
  chime: { tele: [0.8, 0.65], n: [8, 10], speed: [120, 140], after: 0.5 },
  censer: { tele: [0.65, 0.55], hot: 0.35, w: 50, h: 40, near: 44, hug: 0.6, after: 0.4 },
  // Attack order per phase (cycles forever). A censer also interrupts a rest or a drift.
  order: [['chime', 'drift', 'halo', 'drift', 'chime', 'halo'], ['halo', 'chime', 'drift', 'censer', 'chime', 'halo']],
  adds: [null, ['wk_salvager', 1]], // called in when the phase starts
  body: { w: 30, h: 96 },
  phaseName: ['HALO', 'BELL'],
};

// --- parts ------------------------------------------------------------------------------------
// The body is the only part: its hits go to the boss (bare, or a returned cog), else it clangs.
registerEnemyKind('ab_body', {
  w: AB.body.w, h: AB.body.h, hp: Infinity, anchored: true,
  init(e) { e.contact = false; },
  update() {},
  block(world, e, amount) { return !(e.boss && takeHit(world, e.boss, amount, e.hitBy === 'reflect')); },
  render() {},
});

// --- lifecycle --------------------------------------------------------------------------------
function create(world, run, info) {
  const A = arenaOf(world, info);
  // The cog frames come from the actor art; outside it they are rivets.
  if (!ART.wk_ab_cog) ART.wk_ab_cog = ART.wk_rivet;
  const st = {
    name: 'abbess', info, A, active: false, defeated: false, phase: 1, hp: AB.hp, max: AB.hp,
    state: 'dormant', t: 0, time: 0, step: 0, iframe: 0, flash: 0, open: false, windowDmg: 0,
    bx: A.kx, face: -1, hug: 0, deathT: 0, censer: 0, chimes: 0, saw: null, spin: 0, castT: 0,
    log: [], hitsBy: {}, damage: 0,
  };
  st.body = addPart(world, 'ab_body', st.bx, bodyY(st), { boss: st });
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
  const cap = AB.windowCap[st.phase - 1];
  let dmg = 0;
  if (reflected) dmg = AB.reflectDmg;
  else if (st.open && st.windowDmg < cap) dmg = Math.min(AB.maxHit, amount, cap - st.windowDmg);
  if (!dmg) { clang(world, st.body); return false; }
  if (!reflected) st.windowDmg += dmg;
  st.hp -= dmg;
  st.damage += dmg;
  st.iframe = AB.hitIframe;
  st.flash = 0.14;
  play('hurt', { boss: 'cw' });
  world.effects.addShake(2);
  const h = heart(st);
  burst(world, h.x, h.y, 10, ['#cc8a37', '#ffca42', '#fffbd5'], 110, 0.4);
  if (st.hp <= 0) die(world, st);
  else if (st.phase === 1 && st.hp <= st.max / 2) toPhase2(world, st);
  return true;
}

function toPhase2(world, st) {
  st.phase = 2;
  st.step = 0;
  st.hug = 0;
  st.censer = 0;
  clearEnemyShots(world);
  // The saw comes home at once; the new phase starts with her crowned again.
  if (st.saw) { burst(world, st.saw.x, st.saw.y, 12, ['#cc8a37', '#ffca42'], 120, 0.4); st.saw = null; }
  st.open = false;
  setState(st, 'transition');
  play('portal', { boss: 'cw', ev: 'phase' });
  world.effects.addShake(5);
  banner(world, 'THE COG ABBESS', 'Phase 2: the saw rolls home along the floor', 2.4);
  if (AB.adds[1]) spawnAdds(world, st, ...AB.adds[1]);
}

function die(world, st) {
  st.hp = 0;
  st.defeated = true;
  st.active = false;
  st.open = false;
  st.saw = null;
  st.censer = 0;
  clearEnemyShots(world);
  dropAdds(world, st);
  st.body.dead = true;
  st.body.respawnT = Infinity;
  setState(st, 'dying');
  play('explosion', { boss: 'cw', ev: 'die' });
  world.effects.addShake(7);
  burst(world, st.bx, st.A.floorY - 60, 40, ['#2b2848', '#cc8a37', '#fffbd5', '#93283c'], 200, 0.8);
}

// --- per step ---------------------------------------------------------------------------------
function update(world, st, dt) {
  const A = st.A, p = world.player, pc = center(p);
  tendAdds(world, st);
  st.t += dt;
  // The cast animation runs through the whole chime/censer attack (telegraph and strike) on its
  // own clock, so frames 3..7 (halo thrown, bare-headed) actually play (ANIM-9).
  if (st.state === 'chime' || st.state === 'censer_tele' || st.state === 'censer') st.castT += dt;
  st.iframe = Math.max(0, st.iframe - dt);
  st.flash = Math.max(0, st.flash - dt);
  if (st.state === 'dying' || st.state === 'dead') { updateDeath(world, st, dt); return; }
  if (!st.active) {
    st.face = Math.sign(pc.x - st.bx) || st.face;
    if (wellInside(world, st.info, A, AB.wake)) {
      st.active = true;
      setState(st, 'intro');
      play('portal', { boss: 'cw', ev: 'wake' });
      world.effects.addShake(3);
      banner(world, 'THE COG ABBESS', 'Jump the saw. Strike her while the halo is away. Return the cogs', 2.6);
    }
    syncBody(st);
    return;
  }
  st.time += dt;
  const ph = st.phase - 1;
  // Standing under her skirts (while she is crowned): the censer interrupts a rest or a drift.
  const near = !st.open && Math.abs(pc.x - st.bx) < AB.censer.near && p.y + p.h > A.floorY - 40;
  st.hug = near ? st.hug + dt : 0;
  switch (st.state) {
    case 'intro':
      if (st.t > AB.intro) setState(st, 'rest');
      break;
    case 'transition':
      if (st.t > AB.transition) setState(st, 'rest');
      break;
    case 'rest':
      faceTo(st, pc.x);
      if (st.hug > AB.censer.hug) startCenser(world, st);
      else if (st.t > AB.rest[ph]) nextAttack(world, st);
      break;
    case 'drift': {
      faceTo(st, pc.x);
      // she keeps the player at a halo's throw; at a wall she slides past to the open side
      let goal = pc.x - st.face * AB.drift.keep;
      if (goal < A.left + 40 || goal > A.right - 40) goal = pc.x + st.face * AB.drift.keep;
      if (Math.abs(goal - st.bx) > 4) st.bx = clampX(A, st.bx + Math.sign(goal - st.bx) * AB.drift.speed[ph] * dt);
      if (st.hug > AB.censer.hug) startCenser(world, st);
      else if (st.t > AB.drift.time[ph]) setState(st, 'rest');
      break;
    }
    // HALO: the toll, then the saw drops and rolls; she is bare until it is back.
    case 'halo_tele':
      if (st.t > AB.halo.tele[ph]) {
        const h = haloPos(st), dir = st.face;
        st.saw = { mode: 'drop', t: 0, x: h.x, y: h.y, x0: h.x, y0: h.y, dir, vx: dir * AB.halo.speed[ph] };
        st.open = true;
        st.windowDmg = 0;
        play('enemyCharge', { boss: 'cw', kind: 'sweep', dur: AB.halo.drop });
        setState(st, 'bare');
      }
      break;
    case 'bare':
      // she waits with open hands; the saw does the work (see updateSaw)
      if (!st.saw) { st.open = false; setState(st, 'recrown'); }
      break;
    case 'recrown':
      if (st.t > AB.halo.after) setState(st, 'rest');
      break;
    // CHIME: the chest gear glows, then a ring of cogs flies out.
    case 'chime_tele':
      if (st.t > AB.chime.tele[ph]) { fireChime(world, st); setState(st, 'chime'); st.castT = 0; }
      break;
    case 'chime':
      if (st.t > AB.chime.after) setState(st, 'rest');
      break;
    // CENSER: the censers glow, then a band of fire burns around her skirts.
    case 'censer_tele':
      if (st.t > AB.censer.tele[ph]) {
        st.censer = AB.censer.hot;
        play('explosion', { boss: 'cw', ev: 'crush' });
        world.effects.addShake(3);
        const b = censerBox(st);
        burst(world, st.bx, b.y + b.h, 16, ['#ff4c26', '#ffca42', '#fffbd5'], 130, 0.4);
        setState(st, 'censer');
      }
      break;
    case 'censer':
      if (st.t > AB.censer.hot + AB.censer.after) setState(st, 'rest');
      break;
  }
  if (st.saw) updateSaw(world, st, dt);
  // The censer band hurts while it burns.
  if (st.censer > 0) {
    st.censer = Math.max(0, st.censer - dt);
    const b = censerBox(st);
    if (playerOverlapsBox(p, world, b.x, b.y, b.w, b.h, 1) && world.damagePlayer) world.damagePlayer(1, st.bx, b.y + b.h / 2, 'ab_censer');
  }
  // Cogs the player returned home in on her chest gear (they always connect once deflected).
  const h = heart(st);
  for (const o of world.hostiles) {
    if (!o.abCog || o.owner !== 'player' || o.dead) continue;
    const d = norm(h.x - o.x, h.y - o.y), s = Math.max(220, Math.hypot(o.vx, o.vy));
    o.vx = d.x * s;
    o.vy = d.y * s;
    o.life = Math.max(o.life, 0.5);
  }
  syncBody(st);
}

// The saw: drop (to the floor in front of her), roll (to a wall), stick (shaking at the end),
// then home: 'arc' (phase 1, a high arc to the halo) or 'back' (phase 2, rolling back along the
// floor) and 'lift' (up from the floor into the halo).
function updateSaw(world, st, dt) {
  const A = st.A, s = st.saw, ph = st.phase - 1, H = AB.halo, r = H.r, rest = A.floorY - r;
  s.t += dt;
  st.spin += dt * (s.mode === 'stick' ? 4 : 18) * (s.vx < 0 ? -1 : 1);
  const lo = A.left + r - 4, hi = A.right - r + 4; // it bites a little way into the wall
  switch (s.mode) {
    case 'drop': {
      const k = Math.min(1, s.t / H.drop), tx = s.x0 + s.dir * 26;
      s.x = s.x0 + (tx - s.x0) * k;
      s.y = s.y0 + (rest - s.y0) * k * k;
      if (k >= 1) {
        s.mode = 'roll'; s.t = 0; s.y = rest;
        play('explosion', { boss: 'cw', ev: 'crush' });
        world.effects.addShake(2);
        burst(world, s.x, A.floorY - 2, 8, ['#ffca42', '#ff4c26'], 100, 0.35);
      }
      break;
    }
    case 'roll':
      s.x += s.vx * dt;
      if (s.x <= lo || s.x >= hi) {
        s.x = Math.max(lo, Math.min(hi, s.x));
        s.mode = 'stick'; s.t = 0;
        play('deflect', { boss: 'cw' });
        world.effects.addShake(3);
        burst(world, s.x + s.dir * r, rest, 12, ['#ffca42', '#fffbd5', '#cc8a37'], 140, 0.4);
      }
      break;
    case 'stick':
      if (s.t > H.stick[ph]) {
        s.t = 0;
        s.x0 = s.x; s.y0 = s.y;
        s.vx = -s.dir * H.speed[ph];
        s.mode = st.phase === 1 ? 'arc' : 'back';
        play('enemyCharge', { boss: 'cw', kind: 'sweep', dur: 0.3 });
      }
      break;
    case 'arc': {
      // a high arc from the wall back to her halo, peaking well above her head
      const k = Math.min(1, s.t / H.arc), h = haloPos(st), peak = Math.min(s.y0, h.y) - 70;
      s.x = s.x0 + (h.x - s.x0) * k;
      s.y = (1 - k) * (1 - k) * s.y0 + 2 * k * (1 - k) * peak + k * k * h.y;
      if (k >= 1) crown(world, st);
      break;
    }
    case 'back': {
      const tx = st.bx + s.dir * 26;
      s.x += s.vx * dt;
      if ((s.vx < 0 && s.x <= tx) || (s.vx > 0 && s.x >= tx)) { s.x = tx; s.mode = 'lift'; s.t = 0; s.x0 = s.x; s.y0 = s.y; }
      break;
    }
    case 'lift': {
      const k = Math.min(1, s.t / H.lift), h = haloPos(st);
      s.x = s.x0 + (h.x - s.x0) * k;
      s.y = s.y0 + (h.y - s.y0) * k;
      if (k >= 1) crown(world, st);
      break;
    }
  }
  // The saw hurts wherever it is.
  const p = world.player;
  if (st.saw && playerOverlapsBox(p, world, s.x - r + 2, s.y - r + 2, 2 * r - 4, 2 * r - 4, 0) && world.damagePlayer) world.damagePlayer(1, s.x, s.y, 'ab_saw');
}

function crown(world, st) {
  st.saw = null;
  play('deflect', { boss: 'cw' });
  const h = haloPos(st);
  burst(world, h.x, h.y, 10, ['#ffca42', '#fffbd5'], 90, 0.35);
}

function nextAttack(world, st) {
  const ph = st.phase - 1, order = AB.order[ph], kind = order[st.step % order.length];
  st.step++;
  if (kind === 'drift') { setState(st, 'drift'); return; }
  if (kind === 'censer') { startCenser(world, st); return; }
  if (kind === 'chime') {
    play('enemyCharge', { boss: 'cw', kind: 'rivets', dur: AB.chime.tele[ph] });
    tele(st, 'chime', AB.chime.tele[ph]);
    setState(st, 'chime_tele');
    return;
  }
  // halo: thrown toward the player
  faceTo(st, center(world.player).x);
  play('enemyCharge', { boss: 'cw', kind: 'sweep', dur: AB.halo.tele[ph] });
  tele(st, 'halo', AB.halo.tele[ph]);
  setState(st, 'halo_tele');
}

function startCenser(world, st) {
  const ph = st.phase - 1;
  st.hug = 0;
  st.castT = 0;
  play('enemyCharge', { boss: 'cw', kind: 'sweep', dur: AB.censer.tele[ph] });
  tele(st, 'censer', AB.censer.tele[ph]);
  setState(st, 'censer_tele');
}

// A ring of cogs from her chest. Every other ring is turned half a step, so the gaps move.
function fireChime(world, st) {
  const ph = st.phase - 1, n = AB.chime.n[ph], v = AB.chime.speed[ph], h = heart(st);
  const off = (st.chimes++ % 2) * Math.PI / n;
  play('explosion', { boss: 'cw', ev: 'crush' });
  for (let k = 0; k < n; k++) {
    const d = chimeDir(k, n, off);
    fireHostile(world, st.body, h.x + d.x * 8, h.y + d.y * 8, d.x * v, d.y * v, 3, { sprite: 'wk_ab_cog', r: 3, abCog: true });
  }
}
export function chimeDir(k, n, off = 0) { const a = off + k * Math.PI * 2 / n; return { x: Math.cos(a), y: Math.sin(a) }; }

// Where her body hangs (top of the hit box), her halo and her chest gear are, and the censer band.
function bodyY(st) { return st.A.floorY - AB.hover - AB.body.h; }
export function haloPos(st) { return { x: st.bx + st.face * 2, y: st.A.floorY - 122 }; }
export function heart(st) { return { x: st.bx + st.face * 1, y: st.A.floorY - 76 }; }
export function censerBox(st) { const w = AB.censer.w; return { x: st.bx - w, y: st.A.floorY - AB.censer.h, w: w * 2, h: AB.censer.h }; }

function updateDeath(world, st, dt) {
  st.deathT += dt;
  if (st.state === 'dying') {
    if (Math.floor(st.deathT / 0.14) !== Math.floor((st.deathT - dt) / 0.14)) {
      burst(world, st.bx + rand(-16, 16), st.A.floorY - 30 - rand(0, 60), 10, ['#cc8a37', '#ffca42', '#fffbd5'], 140, 0.45);
      play('explosion', { boss: 'cw', ev: 'burst' });
      world.effects.addShake(2);
    }
    if (st.deathT > AB.death) {
      setState(st, 'dead');
      burst(world, st.bx, st.A.floorY - 50, 36, ['#2b2848', '#cc8a37', '#fffbd5', '#0f0d1a'], 220, 0.9);
      world.effects.addShake(6);
    }
  }
}

function clampX(A, x, m = 34) { return Math.max(A.left + m, Math.min(A.right - m, x)); }
function faceTo(st, x) { if (Math.abs(x - st.bx) > 6) st.face = Math.sign(x - st.bx); }
function syncBody(st) { place(st.body, st.bx, bodyY(st) + AB.body.h / 2); }

// The art state for a frame: { pose, i } with pose one of the actor art's states. Every state
// animates from its own state-local clock (st.t / st.castT), never world.t, so each pose starts on
// its first frame (ANIM-1). The cast plays all 8 frames over the whole attack so its bare-headed
// frames 3..7 are reachable (ANIM-9).
export function poseOf(st, t) {
  const ph = Math.max(0, Math.min(1, (st.phase || 1) - 1));
  const local = Number.isFinite(st.t) ? st.t : Number.isFinite(t) ? t : 0;
  const castT = Number.isFinite(st.castT) ? st.castT : local;
  switch (st.state) {
    case 'drift': return { pose: 'drift', i: loopFrame(local, 8, 8) };
    case 'halo_tele': case 'chime_tele': return { pose: 'toll', i: loopFrame(local, 12, 8) };
    case 'chime': return { pose: 'cast', i: onceFrame(castT, AB.chime.after, 8) };
    case 'censer_tele': case 'censer': return { pose: 'cast', i: onceFrame(castT, AB.censer.tele[ph] + AB.censer.hot + AB.censer.after, 8) };
    case 'bare': return { pose: 'bare', i: loopFrame(local, 8, 8) };
    case 'dying': return { pose: 'spent', i: loopFrame(local, 8, 8) };
    case 'dead': return { pose: 'spent', i: 0 };
    default: return { pose: 'hover', i: loopFrame(local, 8, 8) };
  }
}

// --- drawing (world space) ----------------------------------------------------------------------
// Telegraphs under the body ('under'); the censer fire over it ('over'). Shared with the art.
export function renderFx(g, world, st, layer) {
  if (st.state === 'dead') return;
  const t = world.t || 0, A = st.A, ph = st.phase - 1;
  const calm = !!ENV_OPTS.reduceFlashes, blink = (hz) => calm || Math.floor(t * hz) % 2 === 0; // steady when flashes are reduced
  if (layer === 'under') {
    if (st.state === 'halo_tele') {
      // the toll: rings spreading from the halo, and a dashed line along the floor where it will roll
      const h = haloPos(st), k = Math.min(1, st.t / AB.halo.tele[ph]);
      for (let j = 0; j < 3; j++) {
        const r = 18 + ((st.t * 70 + j * 16) % 48);
        g.strokeStyle = `rgba(255,202,66,${Math.max(0, 0.75 - r / 80)})`;
        g.beginPath(); g.arc(Math.round(h.x), Math.round(h.y), r, 0, Math.PI * 2); g.stroke();
      }
      g.fillStyle = blink(12) ? `rgba(255,76,38,${0.5 + 0.4 * k})` : 'rgba(255,202,66,0.7)';
      const x0 = st.bx + st.face * 26, x1 = st.face > 0 ? A.right : A.left, len = Math.abs(x1 - x0) * k;
      for (let x = 0; x < len; x += 8) g.fillRect(Math.round(x0 + st.face * x - 2), A.floorY - 2, 4, 2);
    }
    if (st.state === 'chime_tele') {
      // the chest gear glows and the ring's paths show as short spokes
      const h = heart(st), k = Math.min(1, st.t / AB.chime.tele[ph]), n = AB.chime.n[ph];
      const off = (st.chimes % 2) * Math.PI / n;
      g.fillStyle = blink(14) ? `rgba(255,202,66,${0.4 + 0.5 * k})` : 'rgba(255,251,213,0.8)';
      for (let j = 0; j < n; j++) {
        const d = chimeDir(j, n, off);
        for (let s = 14; s < 14 + 30 * k; s += 4) g.fillRect(Math.round(h.x + d.x * s), Math.round(h.y + d.y * s), 1, 1);
      }
    }
    if (st.state === 'censer_tele') {
      // the censers glow and embers gather in the band that will burn
      const b = censerBox(st), k = Math.min(1, st.t / AB.censer.tele[ph]);
      g.fillStyle = blink(12) ? `rgba(255,76,38,${0.35 + 0.5 * k})` : 'rgba(255,202,66,0.6)';
      for (let x = 0; x < b.w; x += 6) g.fillRect(Math.round(b.x + x), A.floorY - 2, 3, 2);
      g.fillRect(Math.round(b.x), Math.round(b.y), 2, b.h);
      g.fillRect(Math.round(b.x + b.w - 2), Math.round(b.y), 2, b.h);
    }
    if (st.open) {
      const pad = 3 + (blink(6) ? 1 : 0), b = st.body;
      g.strokeStyle = 'rgba(136,255,250,0.8)';
      g.strokeRect(Math.round(b.x - pad) + 0.5, Math.round(b.y + 20 - pad) + 0.5, b.w + pad * 2, b.h - 20 + pad * 2);
    }
    if (st.saw && st.saw.mode === 'stick' && st.saw.t > AB.halo.stick[ph] - AB.halo.warn) {
      // about to come home: its path back flashes along the floor (phase 2) or as an arc (phase 1)
      const s = st.saw;
      g.fillStyle = blink(12) ? 'rgba(255,76,38,0.85)' : 'rgba(255,202,66,0.7)';
      if (st.phase === 2) for (let x = s.x; Math.abs(x - s.x) < Math.abs(st.bx - s.x); x -= s.dir * 8) g.fillRect(Math.round(x - 2), A.floorY - 2, 4, 2);
      else g.fillRect(Math.round(s.x - 1), Math.round(s.y - AB.halo.r - 10), 2, 6);
    }
    return;
  }
  if (st.censer > 0) {
    const b = censerBox(st), k = st.censer / AB.censer.hot;
    for (let x = 0; x < b.w; x += 3) {
      const hgt = b.h * (0.55 + 0.45 * Math.abs(Math.sin(x * 0.37 + t * 21))) * (0.6 + 0.4 * k);
      g.fillStyle = x % 6 ? fire : gold;
      g.fillRect(Math.round(b.x + x), Math.round(A.floorY - hgt), 3, Math.round(hgt));
      g.fillStyle = milk;
      g.fillRect(Math.round(b.x + x + 1), Math.round(A.floorY - hgt * 0.4), 1, Math.round(hgt * 0.4));
    }
  }
}

// Plain drawing for when the Works look is off: the body as a block, the saw and halo as rings.
function render(g, world, st) {
  renderFx(g, world, st, 'under');
  const dead = st.state === 'dead';
  if (dead) g.globalAlpha = 0.55;
  const b = st.body;
  g.fillStyle = st.flash > 0 && !ENV_OPTS.reduceFlashes ? milk : '#2b2848';
  g.fillRect(Math.round(b.x), Math.round(b.y), b.w, b.h);
  g.fillStyle = '#e8e0d6';
  g.fillRect(Math.round(st.bx - 8), Math.round(b.y + 2), 16, 18);
  const h = heart(st);
  g.fillStyle = '#cc8a37';
  g.fillRect(Math.round(h.x - 4), Math.round(h.y - 4), 8, 8);
  g.strokeStyle = gold;
  if (!st.saw && !dead) { const hp = haloPos(st); g.beginPath(); g.arc(hp.x, hp.y, AB.halo.r, 0, Math.PI * 2); g.stroke(); }
  if (st.saw) { g.beginPath(); g.arc(st.saw.x, st.saw.y, AB.halo.r, 0, Math.PI * 2); g.stroke(); }
  g.globalAlpha = 1;
  renderFx(g, world, st, 'over');
}

function drawBar(ctx, world, st, view) {
  if (!st.active || st.defeated) return;
  drawBossBar(ctx, view, `THE COG ABBESS · ${AB.phaseName[st.phase - 1]}`, st.hp / st.max, st.phase, 2, st.open);
}

function onHit(world, st, e, amount, source) {
  if (e.boss !== st) return;
  const k = source || 'other';
  st.hitsBy[k] = (st.hitsBy[k] || 0) + 1;
}

export const ABBESS = {
  create, update, defeated, render, drawBar, onHit,
  title: 'THE COG ABBESS FALLS', subtitle: 'The bell is still. Something was left in the corner',
};
registerBoss('abbess', ABBESS);
