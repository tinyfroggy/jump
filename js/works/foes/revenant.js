// THE REVENANT ENGINE (wk_revenant; 14x30 body, feet-anchored, 6 HP). A dev-preview foe: it lives
// in the Foe Lab (?foelab) and the Bestiary (?bestiary) only, under a glyph no real map uses, until
// the owner places it in real rooms. Art: js/works/art/actors/revenant.js.
//
// A gaunt black war-machine that does not walk to you: it arrives.
//   BLINK  at mid range it glitches apart (0.45 s) while its ghost outline shows where it will
//          land, behind you; it reassembles there and slashes (0.32 s windup, then the blade).
//   BEAM   at range it opens its lens and tracks you (dotted line), then the line locks and
//          blinks, and a heavy beam burns along it (0.35 s). Move off the line. The sword cannot
//          send a beam back.
//   CUTS   five sword moves, each with its own windup and swing, chained into combos:
//          CLEAVE overhead down into the floor; RISING CUT from the floor up (you are above it; it
//          hops); THRUST a drawn-back lunge across the room (mid range, or you swung and missed);
//          SPIN SWEEP a full turn that cuts both sides (you got behind it); GROUND REND the blade
//          ripped out of the floor, tearing loose a fire wave that crawls at you (jump it).
//   SMART  it glitches through your shots (they pass through it while it phases), lunges in when
//          you swing and miss, answers a hit at once (a blink behind you, or a step back and the beam),
//          cuts again while you stay in front of the blade, leads the beam where you are going, and
//          walks to where it last saw you.
//   OVERCLOCK  at half health its core goes white-hot: every telegraph is shorter, it walks
//          faster, and a blink-slash is followed by a second blink.
// Touching it never hurts: only the blade and the beam do. Every first attack waits 1.8 s, so
// entering a room stays fair. Rendering never changes the simulation.
import { MOVE } from '../../config.js';
import { center, approach } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { moveBody } from '../../world/physics.js';
import { registerEnemyKind } from '../../entities/enemy.js';
import { claimAttackToken, releaseAttackToken, hasAttackToken as hasToken } from '../../entities/ai.js';
import { drawLookFoe, drawLookFoeDead } from '../view/look.js';

// The preview glyph: no real map uses it, so the foe never reaches a real room by accident.
export const REVENANT_GLYPH = '\u2699';

const INK = '#171931', FIRE = '#ff4c26', MILK = '#fffbd5', EMBER = '#ff9b63', STEEL = '#8a90a8';

export const REVENANT = {
  w: 14, h: 30, hp: 6,
  sight: 240, band: 110, speed: 70, hotSpeed: 96, accel: 900,
  firstCool: 1.8, cool: 0.75, hotCool: 0.45,
  close: 50,                                   // px: closer than this it just cuts
  blinkMin: 64, blinkMax: 220, behind: 30,      // px: when it blinks, and how far behind you it lands
  blinkOut: 0.34, hotBlinkOut: 0.26, blinkIn: 0.1,
  reach: 44,                                   // px: the cleave's reach (the air hover keeps to it)
  combo: 2, hotCombo: 3,                       // cuts in a string while you stay in reach
  lungeMin: 30, lungeMax: 92,                  // px: you swung and missed this far away: it thrusts
  recover: 0.42, hotRecover: 0.3,
  aim: 0.6, hotAim: 0.46, lockAt: 0.6, turn: 5, lead: 0.3,       // the line leads where you are going
  beam: 0.35, beamRange: 280, beamHalf: 3,
  phase: 0.2, phaseSpeed: 200, phaseCool: 1.6, hotPhaseCool: 1.0, phaseLook: 0.12,  // glitches through your shots
  hunt: 3,                                     // s: it walks to where it last saw you
  hotAt: 0.5,                                  // fraction of hp where it overclocks
};

// The cuts: windup (and hot windup), swing time, reach in front, how far above its head it reaches
// (negative: a narrow band), both sides, the thrust's lunge speed, the rising cut's hop.
export const CUTS = {
  cleave: { wind: 0.26, hotWind: 0.2, swing: 0.2, reach: 44, up: 30, hitAt: 0.15 },
  rise: { wind: 0.24, hotWind: 0.18, swing: 0.2, reach: 38, up: 58, hitAt: 0.15, hop: 200 },
  thrust: { wind: 0.3, hotWind: 0.22, swing: 0.2, reach: 40, up: -4, hitAt: 0, lunge: 440 },
  sweep: { wind: 0.24, hotWind: 0.18, swing: 0.26, reach: 46, up: 8, hitAt: 0.1, both: true },
  rend: { wind: 0.36, hotWind: 0.28, swing: 0.2, reach: 30, up: 10, hitAt: 0.3, wave: true },
};
export const WAVE = { speed: 200, life: 1.0, h: 20, w: 12 };

const K = REVENANT;
const hot = (e, a, b) => (e.hot ? b : a);
const eye = e => ({ x: e.x + e.w / 2 + e.dir * 4, y: e.y + 6 });

function to(e, state) { e.state = state; e.stateT = 0; e.hitDone = false; e.after = null; e.impact = false; }

function solidAt(level, x, y) { return level.isSolidAt(x, y); }

// A standable spot for the feet at x near feetY: floor under it, room for the body.
function standAt(level, x, feetY, w, h) {
  for (let dy = -16; dy <= 32; dy += 2) {
    const fy = feetY + dy;
    if (!solidAt(level, x, fy + 1)) continue;
    let clear = true;
    for (let yy = fy - h + 1; yy <= fy - 1 && clear; yy += 6) for (const xx of [x - w / 2 + 1, x, x + w / 2 - 1]) if (solidAt(level, xx, yy)) { clear = false; break; }
    if (clear) return fy;
  }
  return null;
}

// Where the beam stops: along the locked angle until rock or beamRange.
function beamEnd(level, o, a) {
  const ux = Math.cos(a), uy = Math.sin(a);
  let d = 0;
  for (; d < K.beamRange; d += 3) if (solidAt(level, o.x + ux * d, o.y + uy * d)) break;
  return { x: o.x + ux * d, y: o.y + uy * d };
}

// Distance from point to segment.
function segDist(px, py, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / l2));
  return Math.hypot(px - (a.x + vx * t), py - (a.y + vy * t));
}

function sees(world, a, b) {
  const lv = world.level;
  if (typeof lv.raycast === 'function') return !lv.raycast(a.x, a.y, b.x, b.y);
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6);
  for (let i = 1; i < n; i++) if (solidAt(lv, a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  return true;
}

function sparks(world, x, y, n, cols, spread = 90) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    world.effects.particle(x, y, Math.cos(a) * spread * (0.5 + (i % 3) / 3), Math.sin(a) * spread * (0.5 + (i % 2) / 2) - 30, 0.32, cols[i % cols.length], 260);
  }
}

// The first of the player's flying shots that will pass close to the foe within `look` seconds.
function threat(world, e, look, pad = 8) {
  const states = world.arsenal && world.arsenal.states;
  if (!states) return null;
  const c = center(e);
  for (const st of Object.values(states)) for (const list of [st && st.bullets, st && st.rockets]) {
    if (!Array.isArray(list)) continue;
    for (const b of list) {
      if (!b || b.dead) continue;
      const v2 = b.vx * b.vx + b.vy * b.vy;
      if (v2 < 1) continue;
      const rx = c.x - b.x, ry = c.y - b.y, t = (rx * b.vx + ry * b.vy) / v2;
      if (t >= 0 && t <= look && Math.hypot(rx - b.vx * t, ry - b.vy * t) < e.h / 2 + pad) return b;
    }
  }
  return null;
}

// A spot in open air for the body, centred at (x, cy): nothing solid in the box. Feet y, or null.
function airAt(level, x, cy) {
  const fy = cy + K.h / 2;
  return level.rectHitsSolid(x - K.w / 2 - 1, fy - K.h - 1, K.w + 2, K.h + 2) ? null : fy;
}

// Plan a blink behind the player (the side it is not facing), else the other side; null if neither.
// You are in the air: it lands in the air behind you, at your height, and hangs there to cut.
function planBlink(world, e, lead = 0.3) {
  const p = world.player, c = center(p), feet = p.y + p.h, air = !p.grounded;
  const pc = { x: c.x + Math.max(-40, Math.min(40, (p.vx || 0) * lead)), y: c.y + (air ? Math.max(-24, Math.min(24, (p.vy || 0) * lead * 0.4)) : 0) };
  for (const side of [-(p.facing || 1), p.facing || 1]) {
    const x = pc.x + side * K.behind;
    if (air) {
      const fy = airAt(world.level, x, pc.y);
      if (fy !== null && sees(world, { x, y: pc.y }, c)) return { x, y: fy, air: true };
    }
    const fy = standAt(world.level, x, feet, K.w, K.h);
    if (fy !== null && sees(world, { x, y: fy - K.h / 2 }, c)) return { x, y: fy };
  }
  return null;
}

// Start a cut: its windup (scaled: combos wind up quicker); `creep` slides it in while it winds.
function windup(e, cut, scale = 1, creep = 0) {
  const C = CUTS[cut], wind = hot(e, C.wind, C.hotWind) * scale;
  to(e, 'slashWind'); e.cut = cut; e.windT = wind; e.vx = creep; e.dash = !!creep;
  play('enemyCharge', { e, dur: wind });
}

// Which cut, from where you are: above it, the rising cut; behind it, the spin; a step away, the
// thrust; else cleave and spin by turns. It never repeats the cut it just made.
function pickCut(e, dx, dy, adx, air) {
  const behind = Math.sign(dx) !== e.dir && adx > 4;
  let cut;
  if (dy < -24 && adx < 50) cut = 'rise';
  else if (behind && adx < 44) cut = 'sweep';
  else if (adx > 40 && Math.abs(dy) < 28) cut = 'thrust';
  else cut = (e.cutN = (e.cutN || 0) + 1) % 2 ? 'cleave' : 'sweep';
  if (cut === e.cut) cut = cut === 'cleave' ? (dy < -14 ? 'rise' : 'sweep') : cut === 'sweep' ? 'cleave' : cut === 'rise' ? 'cleave' : 'cleave';
  if (air && cut === 'rend') cut = 'cleave';
  return cut;
}

function startBeam(world, e, pc) {
  to(e, 'aim'); e.vx = 0;
  e.aimA = Math.atan2(pc.y - eye(e).y, pc.x - eye(e).x);
  play('enemyCharge', { e, dur: hot(e, K.aim, K.hotAim) });
}

function startBlink(world, e, b, out) {
  e.bx = b.x; e.by = b.y; e.bAir = !!b.air; e.blinkT = out; to(e, 'blinkOut'); e.vx = 0;
  play('enemyCharge', { e, dur: out });
}

// The rend's fire waves: they crawl along the floor, stop at a wall or an edge, and burn you once.
function updateWaves(world, e, dt) {
  const p = world.player;
  for (const w of e.waves) {
    w.t += dt;
    const nx = w.x + w.dir * WAVE.speed * dt;
    if (solidAt(world.level, nx + w.dir * 4, w.y - 6) || !solidAt(world.level, nx, w.y + 2)) w.t = WAVE.life;
    else w.x = nx;
    if (!w.hit && w.t < WAVE.life && p.x < w.x + WAVE.w / 2 && p.x + p.w > w.x - WAVE.w / 2 && p.y + p.h > w.y - WAVE.h && p.y < w.y) {
      w.hit = true;
      if (world.damagePlayer) world.damagePlayer(1, w.x, w.y - 6, 'wk_revenant');
    }
    if (Math.floor(w.t * 30) % 3 === 0) world.effects.particle(w.x, w.y - 4, -w.dir * 20, -60, 0.25, EMBER, 120);
  }
  e.waves = e.waves.filter(w => w.t < WAVE.life);
}

function update(world, e, dt) {
  const p = world.player, c = center(e), pc = center(p);
  e.stateT += dt;
  e.cool = Math.max(0, e.cool - dt);
  e.phaseCool = Math.max(0, (e.phaseCool || 0) - dt);
  e.seenT = Math.max(0, (e.seenT || 0) - dt);
  if (e.waves && e.waves.length) updateWaves(world, e, dt);
  if (!e.hot && e.hp <= e.maxHp * K.hotAt && e.hp > 0) {
    e.hot = true;
    sparks(world, c.x, c.y, 16, [MILK, FIRE, EMBER], 120);
    world.effects.addShake(2);
    play('enemyCharge', { e, dur: 0.3 });
  }
  const gravity = () => { e.vy = Math.min((e.vy || 0) + MOVE.gravity * dt, MOVE.maxFall); };
  const cancel = () => { if (e.state !== 'patrol') releaseAttackToken(world, e); to(e, 'patrol'); e.cool = Math.max(e.cool, 0.6); e.chain = 0; e.combo = 0; };
  if (e.grabbed) { cancel(); moveBody(world.level, e, dt); return; }
  if (e.stunT > 0) {
    if (e.state !== 'patrol' && e.state !== 'recover') cancel();
    e.vx = approach(e.vx, 0, 800 * dt); gravity(); moveBody(world.level, e, dt); return;
  }

  const dx = pc.x - c.x, adx = Math.abs(dx), dy = pc.y - c.y, dist = Math.hypot(dx, dy);
  const los = dist < K.sight && sees(world, eye(e), pc);
  if (los) { e.lastX = pc.x; e.seenT = K.hunt; }
  const sw = world.sword && world.sword.slash;
  const free = e.state === 'patrol' || e.state === 'recover';
  // It is poised (a hit never stuns it), so it notices a hit by the hp it lost.
  if (e.lastHp !== undefined && e.hp < e.lastHp && free) e.stunned = true;
  e.lastHp = e.hp;

  // COUNTER: you cut it, and it answers at once: behind you, or back off and burn.
  if (e.stunned) {
    e.stunned = false;
    if (e.state === 'recover') releaseAttackToken(world, e);
    if (los && e.grounded && e.hp > 0 && claimAttackToken(world, e, 'melee', 1.5)) {
      e.counters = (e.counters || 0) + 1;
      const b = e.counters % 2 ? planBlink(world, e) : null;
      if (b) { startBlink(world, e, b, hot(e, 0.24, 0.2)); e.next = 'beam'; return; }
      e.vx = -Math.sign(dx || e.dir) * K.phaseSpeed; e.phaseDir = Math.sign(e.vx); to(e, 'phase'); e.after = 'beam'; return;
    }
  }
  // PHASE: a shot is about to hit it: it glitches out of phase (shots pass through it for 0.2 s)
  // and steps in toward you through the shot, or aside when a wall or a ledge is that way.
  if (free && e.grounded && e.phaseCool <= 0 && threat(world, e, K.phaseLook)) {
    for (const d of [Math.sign(dx) || e.dir, -(Math.sign(dx) || e.dir), 0]) {
      const x = c.x + d * 40;
      if (d && !(solidAt(world.level, x, e.y + e.h + 2) && !solidAt(world.level, x, e.y + e.h - 6) && !solidAt(world.level, x, e.y + 6))) continue;
      if (e.state === 'recover') releaseAttackToken(world, e);
      e.phaseDir = d || e.dir; e.vx = d * K.phaseSpeed; to(e, 'phase'); e.after = d && d === Math.sign(dx) && adx < 120 ? 'cut' : null;
      e.phaseCool = hot(e, K.phaseCool, K.hotPhaseCool);
      sparks(world, c.x, c.y, 6, [FIRE, STEEL]);
      break;
    }
  }

  if (e.state === 'patrol') {
    let want = 0;
    if (los && Math.abs(dy) < K.band) {
      if (adx > 6) e.dir = Math.sign(dx);
      // it stalks: in to cutting range when it is ready, out of your reach while it waits
      if (e.cool <= 0.25) { if (adx > K.close - 8) want = e.dir; }
      else if (adx > 96) want = e.dir; else if (adx < 52) want = -e.dir;
    } else if (!los && e.seenT > 0 && e.lastX !== undefined && Math.abs(e.lastX - c.x) > 8) {
      want = Math.sign(e.lastX - c.x); e.dir = want;          // HUNT: to where it last saw you
    }
    if (want && (!solidAt(world.level, c.x + want * 10, e.y + e.h + 2) || solidAt(world.level, c.x + want * 10, e.y + e.h - 6))) want = 0;
    e.vx = approach(e.vx, want * hot(e, K.speed, K.hotSpeed), K.accel * dt);
    // PUNISH: you swung and missed in front of it: it lunges in while your sword cools.
    if (los && sw && sw.t < 0.06 && adx > K.lungeMin && adx < K.lungeMax && Math.abs(dy) < 28 && e.grounded && claimAttackToken(world, e, 'melee', 1.2)) {
      e.dir = Math.sign(dx); e.combo = 0; windup(e, 'thrust', 0.6);
    } else if (los && e.cool <= 0 && e.grounded) {
      if (adx < K.close && dy > -60 && dy < 28) {
        if (claimAttackToken(world, e, 'melee', 1.2)) { e.combo = 0; windup(e, pickCut(e, dx, dy, adx, false)); }
      } else {
        // What it can do from here: the thrust a step away, the blink behind you (in the air too: you
        // jumped, it follows), the ground rend along a floor you share, the beam. It goes through them
        // by turns and never makes the same move twice running (unless you are in the air: it blinks).
        const flat = Math.abs(dy) < 28 && p.grounded, level = Math.abs(dy) < 40 || !p.grounded;
        const can = [];
        if (flat && adx >= K.close - 4 && adx <= 110) can.push('thrust');
        if (level && dist >= K.blinkMin && dist <= K.blinkMax) can.push('blink');
        if (flat && adx >= 80 && adx <= 220) can.push('rend');
        can.push('beam');
        const ORDER = ['thrust', 'blink', 'rend', 'beam'];
        let pick = !p.grounded && can.includes('blink') && e.last !== 'blink' ? 'blink' : null;
        for (let k = 1; !pick && k <= ORDER.length; k++) { const m = ORDER[(ORDER.indexOf(e.last) + k + ORDER.length) % ORDER.length]; if (can.includes(m) && (m !== e.last || can.length === 1)) pick = m; }
        if (e.next && can.includes(e.next) && e.next !== e.last) pick = e.next;
        e.next = null;
        if (pick === 'thrust' || pick === 'rend') {
          if (claimAttackToken(world, e, 'melee', 1.6)) { e.combo = 0; windup(e, pick); }
        } else if (pick === 'blink') {
          const b = planBlink(world, e);
          if (b && claimAttackToken(world, e, 'melee', 2)) startBlink(world, e, b, hot(e, K.blinkOut, K.hotBlinkOut));
          else pick = 'beam';
        } else if (claimAttackToken(world, e, 'ranged', 1.4)) startBeam(world, e, pc);
        if (e.state !== 'patrol') e.last = pick;
      }
    }
  } else if (e.state === 'phase') {
    if (e.stateT >= K.phase) {
      e.vx = 0;
      if (e.after === 'cut' && claimAttackToken(world, e, 'melee', 1.2)) { e.dir = Math.sign(dx) || e.dir; e.combo = 0; windup(e, 'thrust', 0.6); }
      else if (e.after === 'beam' && los && hasToken(world, e)) startBeam(world, e, pc);
      else { releaseAttackToken(world, e); to(e, 'patrol'); e.cool = Math.max(e.cool, 0.2); }
      e.after = null;
    }
  } else if (e.state === 'blinkOut') {
    e.vx = 0;
    if (e.stateT >= (e.blinkT || hot(e, K.blinkOut, K.hotBlinkOut))) {
      sparks(world, c.x, c.y, 10, [FIRE, STEEL, INK]);
      if (e.bAir) {
        // you kept moving in the air: it re-aims the landing at where you are now, if there is room
        const b = planBlink(world, e, 0.1);
        if (b && b.air) { e.bx = b.x; e.by = b.y; }
      }
      e.air = e.bAir;
      e.x = e.bx - e.w / 2; e.y = e.by - e.h; e.vy = 0; e.vx = 0;
      e.dir = Math.sign(center(p).x - e.bx) || e.dir;
      const n = center(e);
      sparks(world, n.x, n.y, 10, [MILK, FIRE, STEEL]);
      to(e, 'blinkIn');
    }
  } else if (e.state === 'blinkIn') {
    if (e.stateT >= K.blinkIn) {
      // out of the blink: the cleave or the spin by turns (in the air a touch quicker)
      e.combo = 0;
      const cut = (e.cutN = (e.cutN || 0) + 1) % 2 ? 'cleave' : 'sweep';
      windup(e, dy < -24 && Math.abs(dx) < 50 ? 'rise' : cut, e.air ? 0.8 : 1);
    }
  } else if (e.state === 'slashWind') {
    if (e.air) {
      // it hangs in the air beside you, drifting with you, the blade raised
      e.vx = Math.max(-260, Math.min(260, (dx - Math.sign(dx || e.dir) * (K.reach - 14)) * 8));
      e.vy = Math.max(-220, Math.min(220, dy * 8));
    } else if (e.dash) {
      // it closes in at a steady rush and stops a step short of you; never off a ledge
      e.vx = adx > K.reach - 12 ? Math.sign(e.vx || dx) * Math.abs(e.vx) : approach(e.vx, 0, 2400 * dt);
      if (!solidAt(world.level, c.x + Math.sign(e.vx) * 10, e.y + e.h + 2)) e.vx = 0;
    } else e.vx = 0;
    if (adx > 4) e.dir = Math.sign(dx);
    if (e.stateT >= e.windT) {
      const C = CUTS[e.cut] || CUTS.cleave;
      to(e, 'slash'); e.slashT = C.swing; e.vy = 0; e.lunged = false;
      e.vx = e.cut === 'thrust' ? e.dir * C.lunge : e.cut === 'sweep' ? 0 : e.dir * (e.air ? 60 : 120);
      if (e.cut === 'rise' && !e.air && e.grounded) e.vy = -C.hop;
      play('slash', { e });
    }
  } else if (e.state === 'slash') {
    const C = CUTS[e.cut] || CUTS.cleave, T = e.slashT || C.swing, k = Math.min(1, e.stateT / T);
    if (e.cut === 'thrust') {
      // the lunge: it drives in until the point is through you, then plants its feet
      if (adx < 24 || Math.sign(dx) !== e.dir) e.lunged = true;
      e.vx = e.lunged ? approach(e.vx, 0, 4000 * dt) : e.dir * C.lunge * (1 - 0.4 * k);
    } else e.vx = approach(e.vx, 0, 900 * dt);
    if (e.air) e.vy = 0;
    else if (e.grounded && !solidAt(world.level, c.x + Math.sign(e.vx) * 10, e.y + e.h + 2)) e.vx = 0;
    // the hit follows the blade (the sprite draws the arc itself; no extra lines here)
    if (!e.hitDone && k >= C.hitAt) {
      const x0 = C.both ? c.x - C.reach : Math.min(c.x, c.x + e.dir * C.reach), x1 = C.both ? c.x + C.reach : Math.max(c.x, c.x + e.dir * C.reach);
      const top = e.y - C.up, bot = e.y + e.h + (e.air ? 14 : 0) - (C.up < 0 ? 4 : 0);
      if (p.x < x1 && p.x + p.w > x0 && p.y < bot && p.y + p.h > top) {
        e.hitDone = true;
        if (world.damagePlayer) world.damagePlayer(1, c.x + Math.sign(dx || e.dir) * C.reach * 0.6, c.y, 'wk_revenant');
      }
    }
    if (C.wave && !e.impact && k >= 0.45) {
      // the rend tears a wave of fire out of the floor; it crawls at you along the ground
      e.impact = true;
      const wx = c.x + e.dir * 16, fy = e.y + e.h;
      if (solidAt(world.level, wx, fy + 2)) {
        (e.waves || (e.waves = [])).push({ x: wx, y: fy, dir: e.dir, t: 0, hit: false });
        for (let i = 0; i < 8; i++) world.effects.particle(wx, fy - 2, e.dir * (30 + i * 12), -(80 + (i % 4) * 30), 0.35, [MILK, FIRE, EMBER][i % 3], 420);
        world.effects.addShake(2);
      }
    }
    if (e.cut === 'cleave' && !e.impact && k >= 0.8) {
      // the edge bites the floor in front of it: a burst of sparks and a jolt
      e.impact = true;
      const fx0 = c.x + e.dir * (K.reach - 6), fy0 = e.y + e.h - 1;
      if (!e.air && solidAt(world.level, fx0, fy0 + 2)) {
        for (let i = 0; i < 9; i++) world.effects.particle(fx0 - e.dir * (i % 3) * 3, fy0, e.dir * (40 + (i % 4) * 35) - e.dir * 30 * (i % 2), -(60 + (i % 5) * 28), 0.3, [MILK, FIRE, EMBER][i % 3], 420);
        world.effects.addShake(1.5);
      } else sparks(world, fx0, c.y + 6, 6, [EMBER, FIRE]);
    }
    if (e.stateT >= T) {
      if (e.cut === 'thrust') e.vx = 0;
      // COMBO: you are still in reach: it goes straight into another, different cut, quicker
      // (the rising cut if you jumped, the spin if you got behind it, the thrust if you backed off).
      e.combo = (e.combo || 0) + 1;
      if (e.combo < hot(e, K.combo, K.hotCombo) && adx < 76 && dy > -60 && dy < 30 && (e.air || e.grounded)) {
        const cut = pickCut(e, dx, dy, adx, e.air);
        if (cut !== 'sweep' && adx > 4) e.dir = Math.sign(dx);
        windup(e, cut, 0.65, cut === 'cleave' && adx > 30 ? e.dir * 150 : 0); return;
      }
      if (e.hot && !e.chain) {
        const b = planBlink(world, e);
        if (b) { e.chain = 1; startBlink(world, e, b, K.hotBlinkOut); return; }
      }
      to(e, 'recover'); e.after = 'slash';
    }
  } else if (e.state === 'aim') {
    e.vx = 0;
    const T = hot(e, K.aim, K.hotAim), o = eye(e);
    if (e.stateT < T * K.lockAt) {
      if (adx > 4) e.dir = Math.sign(dx);
      // the lens tracks where you are going, not where you are
      const tx = pc.x + Math.max(-50, Math.min(50, (p.vx || 0) * K.lead)), ty = pc.y + Math.max(-30, Math.min(30, (p.vy || 0) * K.lead * 0.5));
      let d = Math.atan2(ty - o.y, tx - o.x) - e.aimA;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      e.aimA += Math.max(-K.turn * dt, Math.min(K.turn * dt, d));
    }
    e.beamEnd = beamEnd(world.level, o, e.aimA);
    if (e.stateT >= T) { to(e, 'beam'); world.effects.addShake(2); play('turretFire', { x: o.x, y: o.y }); }
  } else if (e.state === 'beam') {
    const o = eye(e);
    e.beamEnd = beamEnd(world.level, o, e.aimA);
    if (!e.hitDone && segDist(pc.x, pc.y, o, e.beamEnd) < K.beamHalf + Math.min(p.w, p.h) / 2) {
      e.hitDone = true;
      if (world.damagePlayer) world.damagePlayer(1, e.beamEnd.x, e.beamEnd.y, 'wk_revenant');
    }
    if (Math.floor(e.stateT * 40) % 3 === 0) world.effects.particle(e.beamEnd.x, e.beamEnd.y, -Math.cos(e.aimA) * 60, -40, 0.25, EMBER, 200);
    if (e.stateT >= K.beam) to(e, 'recover');
  } else if (e.state === 'recover') {
    e.vx = approach(e.vx, 0, 600 * dt);
    if (e.stateT >= hot(e, K.recover, K.hotRecover)) { releaseAttackToken(world, e); to(e, 'patrol'); e.cool = hot(e, K.cool, K.hotCool); e.chain = 0; e.combo = 0; }
  }
  // in the air it hangs only while it cuts at you; after that it drops like the iron it is
  if (e.air && e.state !== 'blinkOut' && e.state !== 'blinkIn' && e.state !== 'slashWind' && e.state !== 'slash') e.air = false;
  if (!e.air) gravity();
  moveBody(world.level, e, dt);
}

// --- telegraphs (drawn over the sprite; never touch the simulation) --------------------------------
function fx(g, e) {
  if (e.dead) return;
  const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  if (e.state === 'blinkOut' && e.bx !== undefined) {
    // the ghost: where it will land, drawn as scanlines inside red brackets
    const k = e.stateT / (e.blinkT || hot(e, K.blinkOut, K.hotBlinkOut)), x = Math.round(e.bx - 9), y = Math.round(e.by - K.h - 4), w = 18, h = K.h + 4;
    const on = Math.floor(e.stateT * 24) % 2 === 0;
    for (let yy = 0; yy < h; yy += 3) if ((yy / 3 + (on ? 1 : 0)) % 2) box(k > 0.6 ? MILK : FIRE, x + 3, y + yy, w - 6, 1);
    for (const [bx, by, sx, sy] of [[x, y, 1, 1], [x + w - 1, y, -1, 1], [x, y + h - 1, 1, -1], [x + w - 1, y + h - 1, -1, -1]]) {
      box(INK, bx - (sx < 0 ? 4 : 0), by - (sy < 0 ? 1 : 0), 5, 2); box(FIRE, bx - (sx < 0 ? 3 : 0), by, 4, 1);
      box(INK, bx - (sx < 0 ? 1 : 0), by - (sy < 0 ? 4 : 0), 2, 5); box(FIRE, bx, by - (sy < 0 ? 3 : 0), 1, 4);
    }
  }
  if (e.state === 'phase') {
    // the glitch step: two scanline ghosts left behind
    for (const [back, col] of [[10, FIRE], [20, INK]]) {
      const x = Math.round(e.x - e.phaseDir * back);
      for (let yy = 2; yy < e.h; yy += 3) box(col, x + 2, e.y + yy, e.w - 4, 1);
    }
  }
  if (e.state === 'slashWind' && !e.air) {
    // each cut marks where it will land: the floor ahead (both sides for the spin, far for the thrust
    // and the rend), or a column of sparks above it for the rising cut
    const c = center(e), y = e.y + e.h - 1, col = Math.floor(e.stateT * 20) % 2 ? FIRE : MILK, C = CUTS[e.cut] || CUTS.cleave;
    if (e.cut === 'rise') for (let i = 0; i < 5; i++) box(col, c.x + e.dir * 18, e.y - 6 - i * 9, 1, 3);
    else {
      const far = e.cut === 'thrust' ? 96 : e.cut === 'rend' ? 120 : C.reach;
      for (const d of C.both ? [-1, 1] : [e.dir]) for (let i = 8; i <= far; i += e.cut === 'rend' ? 10 : 6) box(col, c.x + d * i - 1, y, e.cut === 'rend' ? 2 : 3, 1);
    }
  }
  if (e.waves) for (const w of e.waves) {
    // a wave of fire: three tongues that flicker as it crawls, the front one tallest
    const f = Math.floor(w.t * 24) % 2, x = Math.round(w.x), y = Math.round(w.y);
    for (const [ox, h] of [[0, 18 + f * 3], [-w.dir * 5, 12 - f], [w.dir * 4, 9 + f], [-w.dir * 9, 7 + f]]) {
      box(INK, x + ox - 2, y - h - 1, 5, h + 1);
      box(FIRE, x + ox - 1, y - h, 3, h);
      box(EMBER, x + ox - 1, y - h + 3, 3, Math.max(1, h - 5));
      box(MILK, x + ox, y - Math.max(2, h - 4), 1, Math.max(1, h - 6));
    }
  }
  if ((e.state === 'aim' || e.state === 'beam') && e.beamEnd) {
    const o = eye(e), b = e.beamEnd, len = Math.hypot(b.x - o.x, b.y - o.y), ux = (b.x - o.x) / (len || 1), uy = (b.y - o.y) / (len || 1);
    if (e.state === 'aim') {
      const locked = e.stateT >= hot(e, K.aim, K.hotAim) * K.lockAt;
      const blink = locked && Math.floor(e.stateT * 16) % 2 === 0;
      for (let d = 6; d < len; d += locked ? 2 : 6) {
        box(INK, o.x + ux * d - 1, o.y + uy * d - 1, 3, 3);
        box(blink ? MILK : FIRE, o.x + ux * d, o.y + uy * d, 1, 1);
      }
      if (locked) { box(INK, b.x - 3, b.y - 3, 7, 7); box(blink ? MILK : FIRE, b.x - 2, b.y - 2, 5, 5); }
    } else {
      g.save();
      g.lineCap = 'butt';
      for (const [w, c] of [[K.beamHalf * 2 + 4, INK], [K.beamHalf * 2 + 2, FIRE], [K.beamHalf * 2 - 2, EMBER], [2, MILK]]) {
        g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(b.x, b.y); g.stroke();
      }
      g.restore();
      box(MILK, b.x - 3, b.y - 3, 6, 6);
    }
  }
}

function fallback(g, e) {
  g.fillStyle = INK; g.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, e.w + 2, e.h + 2);
  g.fillStyle = '#2a2e45'; g.fillRect(Math.round(e.x), Math.round(e.y), e.w, e.h);
  g.fillStyle = e.hot ? MILK : FIRE; g.fillRect(Math.round(e.x + e.w / 2 + e.dir * 3) - 1, Math.round(e.y) + 4, 2, 5);
}

registerEnemyKind('wk_revenant', {
  w: K.w, h: K.h, hp: K.hp, anchored: false,
  init(e) {
    e.vx = 0; e.vy = 0; e.dir = -1; e.maxHp = e.hp; e.hot = false; e.chain = 0;
    e.state = 'patrol'; e.stateT = 0; e.cool = K.firstCool; e.next = 'blink'; e.contact = false;
  },
  update,
  // Out of phase: your shots pass through it.
  block(world, e) { return e.state === 'phase'; },
  render(g, e, world) {
    if (!drawLookFoe(g, e, world, 'wk_revenant')) fallback(g, e);
    fx(g, e);
  },
  renderDead(g, e, world) { drawLookFoeDead(g, e, world, 'wk_revenant'); },
  onDeath(world, e) {
    const c = center(e);
    sparks(world, c.x, c.y, 18, [FIRE, MILK, STEEL, INK], 140);
    world.effects.addShake(3);
    play('hurt', { e, ev: 'death' });
  },
});
