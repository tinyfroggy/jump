// B6 COUNTERWEIGHT, C8 REGISTRAR (and its C9 Clerk), A13 WEIGHMASTER: activation, telegraphs, fairness, scripted wins, death reset, victory.
// Every win here is played through ScriptInput (holds/taps + aim) at 120 Hz; no boss HP is ever written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSim, resetStorage, STEP } from '../../support/harness.mjs';
import { shotToGuard } from '../../../tools/works/guard.mjs';
import { startWorks, devEnterRoom } from '../../../js/works/run.js';
import { CW } from '../../../js/works/bosses/counterweight.js';
import { REG, levelIndexAt, curtainBeams } from '../../../js/works/bosses/registrar.js';
import { WM, panX } from '../../../js/works/bosses/weighmaster.js';
import { MT } from '../../../js/works/bosses/matron.js';
import { AB } from '../../../js/works/bosses/abbess.js';
import { SC, headPos, legsBox } from '../../../js/works/bosses/scrivener.js';

const HZ = Math.round(1 / STEP);
const secs = (n) => (n / HZ).toFixed(1);

export function bossSim(room) {
  resetStorage();
  const sim = makeSim('flat');
  startWorks(sim.world, 'new', { skipScene: true, dev: true });
  devEnterRoom(sim.world, room);
  return sim;
}

const boss = (sim) => sim.world.works.boss && sim.world.works.boss.st;

function controls(sim) {
  const inp = sim.input, B = { taps: 0, jumps: 0 };
  B.move = (d) => {
    if (d < 0) { inp.release('right'); inp.hold('left'); }
    else if (d > 0) { inp.release('left'); inp.hold('right'); }
    else { inp.release('left'); inp.release('right'); }
  };
  B.pivot = () => { const p = sim.p; return { x: p.x + p.w / 2 + p.facing, y: p.y + 6 }; };
  B.strikeAt = (x, y) => { const pv = B.pivot(); sim.aim(x - pv.x, y - pv.y); inp.tap('sword'); B.taps++; };
  return B;
}

// Walk in past the gates and stand still: the boss wakes and does its thing to a passive player.
export function passiveBot(sim) {
  const B = controls(sim);
  return () => {
    const st = boss(sim), cx = sim.p.x + sim.p.w / 2;
    if (!st || st.active || st.defeated) return B.move(0);
    const goal = st.A.kx - 60;
    B.move(Math.abs(goal - cx) > 3 ? Math.sign(goal - cx) : 0);
  };
}

// COUNTERWEIGHT: jump the sweep, bat the rivets back, step off the crush mark, then strike the opened core.
// The reinforcements a boss calls in at a phase change: strike one when it comes close.
function slashAdds(sim, B) {
  const w = sim.world, pv = B.pivot();
  if (w.sword.cooldown > 0) return;
  const e = w.enemies.find(e => e.bossAdd && !e.dead && Math.hypot(e.x + e.w / 2 - pv.x, e.y + e.h / 2 - pv.y) < 30);
  if (e) B.strikeAt(e.x + e.w / 2, e.y + e.h / 2);
}

export function counterweightBot(sim) {
  const w = sim.world, inp = sim.input, B = controls(sim);
  let jumpT = 0;
  const step = () => {
    const p = sim.p, st = boss(sim);
    const cx = p.x + p.w / 2, pv = B.pivot();
    if (jumpT > 0 && --jumpT === 0) inp.release('jump');
    if (!st) return B.move(0);
    const A = st.A;
    let dir = 0;
    if (!st.active && !st.defeated) dir = Math.sign((A.kx - 60) - cx);
    else if (st.active) {
      let goal = A.kx - 90;
      if ((st.state === 'crush_tele' && st.locked) || st.state === 'crush_fall') {
        const t = st.target;
        goal = Math.abs(t - cx) < 48 ? t + (t > (A.left + A.right) / 2 ? -64 : 64) : cx;
      } else if (st.state === 'stuck' && st.open) {
        if (Math.abs(st.bx - cx) < 30 && w.sword.cooldown <= 0 && st.windowDmg < CW.windowCap[st.phase - 1]) B.strikeAt(st.bx, st.by);
        goal = st.bx + st.side * 14;
      } else if (st.state === 'crush_tele') goal = cx;
      dir = Math.abs(goal - cx) > 4 ? Math.sign(goal - cx) : 0;
      if (st.state === 'sweep' && p.grounded && jumpT === 0) {
        const ahead = (cx - st.wx) * st.sweepDir;
        if (ahead > 0 && ahead < 52 * CW.sweep.speed[st.phase - 1] / 250) { inp.hold('jump'); jumpT = 30; B.jumps++; }
      }
      for (const o of w.hostiles) {
        if (o.owner !== 'enemy' || !o.rivet) continue;
        if (Math.hypot(o.x - pv.x, o.y - pv.y) < 22 && w.sword.cooldown <= 0) { B.strikeAt(o.x, o.y); break; }
      }
      slashAdds(sim, B);
    }
    B.move(dir);
  };
  step.stats = B;
  return step;
}

// REGISTRAR: stand in curtain gaps, climb to the safe tier for scans, leave a marked tier, return the
// faces with the sword, and strike the core when it comes down open.
export function registrarBot(sim) {
  const w = sim.world, inp = sim.input, B = controls(sim);
  let jm = null, jt = 0;
  const spanUnder = (L, x) => L.spans.find(s => x >= s.x0 - 2 && x <= s.x1 + 2);
  const deflect = () => {
    const pv = B.pivot();
    let struck = false;
    for (const o of w.hostiles) {
      if (o.owner !== 'enemy' || !o.face) continue;
      if (Math.hypot(o.x - pv.x, o.y - pv.y) < 24 && w.sword.cooldown <= 0) { B.strikeAt(o.x, o.y); struck = true; break; }
    }
    // The adds shoot too (tracker shrieks): slash a shot about to arrive back, like a player.
    const shot = !struck && shotToGuard(w);
    if (shot) B.strikeAt(shot.x, shot.y);
    slashAdds(sim, B);
  };
  const step = () => {
    const p = sim.p, st = boss(sim);
    const cx = p.x + p.w / 2, feet = p.y + p.h, pv = B.pivot();
    if (!st) return B.move(0);
    const A = st.A, Ls = st.levels;
    let cur = levelIndexAt(Ls, cx, feet);
    if (p.grounded && !Ls[cur].spans.some(s => cx >= s.x0 - 4 && cx <= s.x1 + 4 && Math.abs(s.y - feet) < 3)) cur = -1;
    if (jm) { // double jump up onto span jm.S
      jt++;
      if (jt === 1) inp.hold('jump');
      if (!jm.dbl && jt > 4 && p.vy > -60) { inp.release('jump'); jm.dbl = 1; }
      else if (jm.dbl === 1) { inp.hold('jump'); jm.dbl = 2; }
      const S = jm.S, clampX = (x) => Math.max(S.x0 + 6, Math.min(S.x1 - 6, x));
      if (feet < S.y - 2) B.move(Math.abs(jm.tx - cx) > 3 ? Math.sign(clampX(jm.tx) - cx) : 0);
      else B.move(Math.abs(clampX(cx) - cx) > 2 ? Math.sign(clampX(cx) - cx) : 0);
      if ((p.grounded && jt > 6) || jt > 150) { jm = null; inp.release('jump'); }
      return deflect();
    }
    let goalL = cur, goalX = cx;
    if (!st.active && !st.defeated) { goalL = 0; goalX = A.kx - 80; }
    else if (st.active) {
      const s = st.state;
      if (s === 'curtain_tele' || s === 'curtain_on') {
        const beams = curtainBeams(st), half = REG.curtain.beamW / 2 + 7;
        const sp = (cur >= 0 && spanUnder(Ls[cur], cx)) || { x0: A.left, x1: A.right };
        let best = null;
        for (let x = Math.max(sp.x0 + 4, A.left + 6); x <= Math.min(sp.x1 - 4, A.right - 6); x += 2) {
          if (beams.some(b => Math.abs(b - x) < half)) continue;
          if (best === null || Math.abs(x - cx) < Math.abs(best - cx)) best = x;
        }
        if (best === null) goalL = 0; else goalX = best;
      } else if ((s === 'scan_tele' || s === 'scan_go') && st.safe !== null) goalL = st.safe;
      else if (s === 'tier_tele' && st.mark) {
        const mi = Ls.indexOf(st.mark);
        goalL = mi < 0 || cur !== mi ? cur : mi === 0 ? 1 : mi - 1;
      } else if (s === 'open_drop' || s === 'open') {
        goalX = st.cx + (cx < st.cx ? -6 : 6);
        if (st.open && Math.hypot(st.cx - pv.x, st.cy - pv.y) < 36 && w.sword.cooldown <= 0 && st.windowDmg < REG.windowCap) B.strikeAt(st.cx, st.cy);
      } else if (['faces_tele', 'faces_fire', 'faces_wait', 'rest', 'intro', 'transition', 'open_rise'].includes(s)) {
        goalL = 0; // between attacks: back to the floor, near the middle
        goalX = Math.abs(cx - A.kx) < 70 ? cx : A.kx + Math.sign(cx - A.kx) * 50;
      }
    }
    if (cur < 0) B.move(Math.abs(goalX - cx) > 3 ? Math.sign(goalX - cx) : 1);
    else if (goalL > cur && p.grounded) {
      const here = spanUnder(Ls[cur], cx) || { x0: A.left, x1: A.right };
      let S = null, sx = 0;
      for (const sp of Ls[cur + 1].spans) {
        const lx = Math.max(here.x0 + 5, Math.min(here.x1 - 5, Math.max(sp.x0 + 4, Math.min(sp.x1 - 4, cx))));
        if (!S || Math.abs(lx - cx) < Math.abs(sx - cx)) { S = sp; sx = lx; }
      }
      if (Math.abs(sx - cx) > 3) B.move(Math.sign(sx - cx));
      else { B.move(0); jm = { S, tx: (S.x0 + S.x1) / 2, dbl: 0 }; jt = 0; B.jumps++; }
    } else if (goalL < cur && p.grounded) { // walk off the edge that has the goal level under it
      const sp = spanUnder(Ls[cur], cx), below = Ls[goalL];
      const okL = goalL === 0 || below.spans.some(s => sp && sp.x0 - 8 >= s.x0 && sp.x0 - 8 <= s.x1);
      const okR = goalL === 0 || below.spans.some(s => sp && sp.x1 + 8 >= s.x0 && sp.x1 + 8 <= s.x1);
      let d = sp ? (cx - sp.x0 < sp.x1 - cx ? -1 : 1) : Math.sign(goalX - cx) || 1;
      if (sp && okL && !okR) d = -1; else if (sp && okR && !okL) d = 1;
      B.move(d);
    } else if (!p.grounded && goalL < cur + 1) B.move(0);
    else B.move(Math.abs(goalX - cx) > 3 ? Math.sign(goalX - cx) : 0);
    deflect();
  };
  step.stats = B;
  return step;
}

// WEIGHMASTER: keep out of the coal pan's reach, jump the rolling waves and the stomp's shock, bat
// the skulls back, then step in and strike his body while he is spent over the stuck pan.
export function weighmasterBot(sim) {
  const w = sim.world, inp = sim.input, B = controls(sim);
  let jumpT = 0;
  const jump = () => { if (sim.p.grounded && jumpT === 0) { inp.hold('jump'); jumpT = 30; B.jumps++; } };
  const step = () => {
    const p = sim.p, st = boss(sim);
    const cx = p.x + p.w / 2, pv = B.pivot();
    if (jumpT > 0 && --jumpT === 0) inp.release('jump');
    if (!st) return B.move(0);
    const A = st.A, ph = st.phase - 1;
    let dir = 0;
    if (!st.active && !st.defeated) dir = Math.sign((A.kx - 110) - cx);
    else if (st.active) {
      const side = Math.sign(cx - st.bx) || -1;
      let goal = st.bx + side * 100; // out of the pan's reach, on the side we are on
      if (goal < A.left + 10 || goal > A.right - 10) goal = st.bx - side * 100;
      if (st.state === 'spent' && st.open) {
        // in beside him, between his feet and the stuck pan
        goal = st.bx + st.face * 18;
        if (Math.abs(st.bx - cx) < 34 && w.sword.cooldown <= 0 && st.windowDmg < WM.windowCap[ph]) B.strikeAt(st.bx, st.body.y + 40);
      } else if (st.state === 'tithe_tele' || st.state === 'slam') {
        const px = panX(st);
        if (Math.abs(px - cx) < 40) goal = px + (cx < px ? -48 : 48);
        else goal = cx;
      }
      dir = Math.abs(goal - cx) > 4 ? Math.sign(goal - cx) : 0;
      // rolling waves: jump one about to arrive
      for (const v of st.waves) {
        const ahead = (cx - v.x) * v.dir;
        if (ahead > 0 && ahead < 40 * v.v / 200) jump();
      }
      if (st.state === 'stomp_tele' && st.t > WM.stomp.tele[ph] - 0.12) jump();
      for (const o of w.hostiles) {
        if (o.owner !== 'enemy' || !o.wmSkull) continue;
        if (Math.hypot(o.x - pv.x, o.y - pv.y) < 22 && w.sword.cooldown <= 0) { B.strikeAt(o.x, o.y); break; }
      }
      slashAdds(sim, B);
    }
    B.move(dir);
  };
  step.stats = B;
  return step;
}

// STITCH MATRON: keep a needle's length away, bat the needles back, jump the lance just before it
// comes, step out of the marked seams, then strike her body while she is spent over the stuck needle.
export function matronBot(sim) {
  const w = sim.world, inp = sim.input, B = controls(sim);
  let jumpT = 0;
  const jump = () => { if (sim.p.grounded && jumpT === 0) { inp.hold('jump'); jumpT = 30; B.jumps++; } };
  const step = () => {
    const p = sim.p, st = boss(sim);
    const cx = p.x + p.w / 2, pv = B.pivot();
    if (jumpT > 0 && --jumpT === 0) inp.release('jump');
    if (!st) return B.move(0);
    const A = st.A, ph = st.phase - 1;
    let dir = 0;
    if (!st.active && !st.defeated) dir = Math.sign((A.kx - 110) - cx);
    else if (st.active) {
      const side = Math.sign(cx - st.bx) || -1;
      let goal = st.bx + side * 110;
      if (goal < A.left + 10 || goal > A.right - 10) goal = st.bx - side * 110;
      if (st.state === 'spent' && st.open) {
        goal = st.bx + st.face * 20;
        if (Math.abs(st.bx - cx) < 34 && w.sword.cooldown <= 0 && st.windowDmg < MT.windowCap[ph]) B.strikeAt(st.bx, st.body.y + 40);
      } else if (st.state === 'seam_tele' || st.state === 'seam') {
        // stand halfway between two marked columns
        const xs = st.seams.map(s => s.x);
        const near = xs.reduce((a, x) => Math.abs(x - cx) < Math.abs(a - cx) ? x : a, Infinity);
        goal = Math.abs(near - cx) < MT.seam.w / 2 + p.w / 2 + 6 ? near + (cx < near ? -1 : 1) * MT.seam.gap / 2 : cx;
        if (goal < A.left + 8 || goal > A.right - 8) goal = near - (cx < near ? -1 : 1) * MT.seam.gap / 2;
      } else if (st.state === 'lunge_tele' || st.state === 'thread_tele' || st.state === 'thread_fire') goal = cx;
      dir = Math.abs(goal - cx) > 4 ? Math.sign(goal - cx) : 0;
      if (st.state === 'lunge_tele' && st.t > MT.lunge.tele[ph] - 0.1) jump();
      for (const o of w.hostiles) {
        if (o.owner !== 'enemy' || !o.mtNeedle) continue;
        if (Math.hypot(o.x - pv.x, o.y - pv.y) < 24 && w.sword.cooldown <= 0) { B.strikeAt(o.x, o.y); break; }
      }
      slashAdds(sim, B);
    }
    B.move(dir);
  };
  step.stats = B;
  return step;
}

// COG ABBESS: keep a halo's throw away, bat the cogs back, step out of the censer, jump the saw as
// it rolls past, then strike her from behind while the halo is away (it never comes back that side).
export function abbessBot(sim) {
  const w = sim.world, inp = sim.input, B = controls(sim);
  let jumpT = 0;
  const jump = () => { if (sim.p.grounded && jumpT === 0) { inp.hold('jump'); jumpT = 30; B.jumps++; } };
  const step = () => {
    const p = sim.p, st = boss(sim);
    const cx = p.x + p.w / 2, pv = B.pivot();
    if (jumpT > 0 && --jumpT === 0) inp.release('jump');
    if (!st) return B.move(0);
    const A = st.A, ph = st.phase - 1;
    let dir = 0;
    if (!st.active && !st.defeated) dir = Math.sign((A.kx - 110) - cx);
    else if (st.active) {
      const side = Math.sign(cx - st.bx) || -1;
      let goal = st.bx + side * 110;
      if (goal < A.left + 10 || goal > A.right - 10) goal = st.bx - side * 110;
      const s = st.saw;
      if (st.open) {
        goal = st.bx - st.face * 20;
        if (Math.abs(st.bx - cx) < 34 && w.sword.cooldown <= 0 && st.windowDmg < Math.min(4, AB.windowCap[ph])) B.strikeAt(st.bx, st.body.y + 50);
      } else if (st.state === 'censer_tele' || st.state === 'censer') {
        goal = st.bx + side * (AB.censer.w + 30);
        if (goal < A.left + 8 || goal > A.right - 8) goal = st.bx - side * (AB.censer.w + 30);
      } else if (st.state === 'halo_tele' || st.state === 'chime_tele' || st.state === 'chime') goal = cx;
      // the saw on the floor coming at us: jump it
      // (stand still for it: it reaches us about when the jump is highest)
      if (s && s.y > A.floorY - 30 && (s.mode === 'roll' || s.mode === 'back')) {
        const gap = (cx - s.x) * Math.sign(s.vx);
        if (gap > 0 && gap < 130) goal = cx;
        if (gap > 0 && gap < 70) jump();
      }
      if (s && s.mode === 'drop') goal = cx;
      if (s && s.mode === 'stick' && Math.abs(cx - s.x) < 44) goal = s.x + Math.sign(st.bx - s.x) * 50; // off the stuck blade
      dir = Math.abs(goal - cx) > 4 ? Math.sign(goal - cx) : 0;
      for (const o of w.hostiles) {
        if (o.owner !== 'enemy' || !o.abCog) continue;
        if (Math.hypot(o.x - pv.x, o.y - pv.y) < 24 && w.sword.cooldown <= 0) { B.strikeAt(o.x, o.y); break; }
      }
      slashAdds(sim, B);
    }
    B.move(dir);
  };
  step.stats = B;
  return step;
}

// SCRIVENER: stand still while it lowers the quill, then walk under it to the far side while it
// writes, so the ink echo walks into its legs; jump-slash the dropped inkwell; bat the blots back.
export function scrivenerBot(sim) {
  const w = sim.world, inp = sim.input, B = controls(sim);
  let jumpT = 0, side = 1;
  const jump = () => { if (sim.p.grounded && jumpT === 0) { inp.hold('jump'); jumpT = 30; B.jumps++; } };
  const step = () => {
    const p = sim.p, st = boss(sim);
    const cx = p.x + p.w / 2, pv = B.pivot();
    if (jumpT > 0 && --jumpT === 0) inp.release('jump');
    if (!st) return B.move(0);
    const A = st.A, ph = st.phase - 1, lo = A.left + 6, hi = A.right - 6;
    let dir = 0;
    if (!st.active && !st.defeated) dir = Math.sign((A.kx - 110) - cx);
    else if (st.active) {
      let goal = cx;
      if (st.state === 'write_tele') side = cx < st.bx ? 1 : -1; // where to cross to
      if (st.state === 'write') goal = Math.max(lo, Math.min(hi, st.bx + side * 70));
      if (st.open) {
        const h = headPos(st);
        goal = h.x;
        if (Math.abs(h.x - cx) < 10 && st.windowDmg < SC.windowCap[ph]) jump();
        if (!p.grounded && p.vy > -90 && Math.abs(h.x - cx) < 20 && w.sword.cooldown <= 0 && st.windowDmg < SC.windowCap[ph]) B.strikeAt(h.x, h.y);
      }
      const e = st.echo;
      if (e && !e.fade && Math.abs(e.x + p.w / 2 - cx) < 30) goal = cx + Math.sign(cx - (e.x + p.w / 2) || 1) * 40;
      goal = Math.max(lo, Math.min(hi, goal));
      dir = Math.abs(goal - cx) > 3 ? Math.sign(goal - cx) : 0;
      for (const o of w.hostiles) {
        if (o.owner !== 'enemy' || !o.scBlot) continue;
        if (Math.hypot(o.x - pv.x, o.y - pv.y) < 24 && w.sword.cooldown <= 0) { B.strikeAt(o.x, o.y); break; }
      }
    }
    B.move(dir);
  };
  step.stats = B;
  return step;
}

// Drive a bot until the boss flag is set. Returns step evidence.
export function playToWin(sim, name, bot, maxSec = 400) {
  const run = sim.world.works, d0 = run.deaths, h0 = run.hits;
  let start = null;
  for (let i = 0; i < maxSec * HZ; i++) {
    bot();
    sim.step(1);
    const st = boss(sim);
    if (start === null && st && st.active) start = sim.steps;
    if (run.flags.has(`boss:${name}`)) break;
  }
  const st = boss(sim);
  return {
    won: run.flags.has(`boss:${name}`), total: sim.steps, fight: start === null ? null : sim.steps - start,
    deaths: run.deaths - d0, hits: run.hits - h0, taps: bot.stats.taps, jumps: bot.stats.jumps,
    hitsBy: st && { ...st.hitsBy }, log: st ? st.log.slice() : [],
  };
}

const summary = (name, r) => `${name}: won=${r.won} fight=${r.fight} steps (${secs(r.fight)} s @${HZ} Hz), total=${r.total}, ` +
  `deaths=${r.deaths}, hits taken=${r.hits}, sword taps=${r.taps}, jumps=${r.jumps}, boss hits by ${JSON.stringify(r.hitsBy)}`;

for (const [room, name, phases] of [['B6', 'counterweight', 2], ['C8', 'registrar', 3], ['C9', 'clerk', 2], ['A13', 'weighmaster', 2], ['B13', 'matron', 2], ['C13', 'abbess', 2], ['B15', 'scrivener', 2]]) {
  test(`${room} ${name}: wakes inside the arena, shuts the gates, telegraphs >= 0.5 s, hurts a passive player`, () => {
    const sim = bossSim(room), run = sim.world.works, st = boss(sim);
    assert.ok(st, 'boss state created on entry');
    assert.equal(run.boss.name, name);
    assert.equal(st.active, false);
    assert.equal(st.phase, 1);
    const bot = passiveBot(sim);
    const wake = sim.until(() => (bot(), boss(sim).active), 20 * HZ);
    assert.ok(wake >= 0, 'boss activated once the player walked in');
    assert.equal(sim.world.level.gatesOpen, false, 'gates shut during the fight');
    const h0 = run.hits;
    const hurt = sim.until(() => (bot(), run.hits > h0 || run.deaths > 0), 30 * HZ);
    assert.ok(hurt >= 0, 'a passive player gets hit');
    const log = boss(sim).log;
    assert.ok(log.length > 0, 'at least one attack was telegraphed before the hit');
    for (const e of log) assert.ok(e.tele >= 0.5, `${e.kind} telegraph ${e.tele}s >= 0.5s`);
    assert.ok(phases >= 2);
  });

  test(`${room} ${name}: death mid-fight resets the boss to a fresh, dormant phase 1`, () => {
    const sim = bossSim(room), run = sim.world.works, bot = passiveBot(sim);
    assert.ok(sim.until(() => (bot(), boss(sim).active), 20 * HZ) >= 0);
    const st0 = boss(sim);
    assert.ok(sim.until(() => (bot(), run.deaths > 0), 180 * HZ) >= 0, 'a passive player eventually dies');
    assert.ok(sim.until(() => !run.fade, 10 * HZ) >= 0, 'respawn fade finished');
    const st = boss(sim);
    assert.equal(run.roomId, room, 'respawned in the boss room (rest point)');
    assert.notEqual(st, st0, 'fresh boss state');
    assert.equal(st.active, false);
    assert.equal(st.defeated, false);
    assert.equal(st.phase, 1);
    assert.equal(st.hp, st.max);
    assert.equal(run.flags.has(`boss:${name}`), false);
    assert.equal(sim.world.level.gatesOpen, true, 'gates open again until the next attempt');
  });
}

test('boss telegraph log: bounded (newest kept) in every shipped boss, not growing for a whole attempt', () => {
  for (const room of ['B6', 'C8', 'A13', 'B13', 'C13', 'B15']) {
    const sim = bossSim(room), run = sim.world.works;
    const bot = passiveBot(sim);
    // Keep the passive player alive so the same attempt (and its st.log) runs throughout.
    const stepBot = () => { bot(); if (run.hp < run.maxHp) run.hp = run.maxHp; };
    assert.ok(sim.until(() => (stepBot(), boss(sim).active && boss(sim).log.length > 0), 30 * HZ) >= 0, `${room}: a telegraph was logged`);
    const st = boss(sim);
    st.log.length = 0;
    for (let i = 0; i < 300; i++) st.log.push({ kind: 'fill', tele: 1, at: i, phase: 1 });
    const n = sim.until(() => (stepBot(), boss(sim) === st && st.log.length <= 256), 60 * HZ);
    assert.ok(n >= 0, `${room}: the next telegraph trimmed the log (len=${st.log.length})`);
    assert.equal(st.log.length, 256, `${room}: log capped at 256`);
    assert.notEqual(st.log.at(-1).kind, 'fill', `${room}: the newest telegraph is kept`);
    assert.ok(st.log.at(-1).tele >= 0.5, `${room}: the kept entry is a real telegraph`);
  }
});

test('B6 counterweight: beaten by scripted input; flag set, gates open, RPG becomes collectible', (t) => {
  const sim = bossSim('B6'), run = sim.world.works;
  const rpg = run.props.pickups.find(pk => pk.gun === 'rpg');
  assert.ok(rpg, 'B6 holds the RPG pickup');
  const r = playToWin(sim, 'counterweight', counterweightBot(sim));
  t.diagnostic(summary('COUNTERWEIGHT', r));
  console.log(summary('COUNTERWEIGHT', r));
  assert.ok(r.won, 'counterweight defeated');
  assert.ok(r.fight / HZ >= 45 && r.fight / HZ <= 240, `fight length ${secs(r.fight)} s in a sane band`);
  assert.ok((r.hitsBy.sword || 0) > 0 && (r.hitsBy.reflect || 0) > 0, 'won with both sword strikes and returned rivets');
  for (const e of r.log) assert.ok(e.tele >= 0.5, `${e.kind} telegraph ${e.tele}s`);
  assert.ok(r.log.some(e => e.phase === 2), 'phase 2 reached');
  const st = boss(sim);
  assert.equal(st.active, false);
  assert.equal(sim.world.level.gatesOpen, true);
  // after the death effect the room is safe: no enemy shots, no more damage
  sim.step(3 * HZ);
  assert.equal(sim.world.hostiles.filter(o => o.owner === 'enemy').length, 0, 'no hostile shots after victory');
  const h = run.hits;
  // walk to the reward
  const B = controls(sim);
  const got = sim.until(() => {
    const cx = sim.p.x + sim.p.w / 2;
    B.move(Math.abs(rpg.x - cx) > 2 ? Math.sign(rpg.x - cx) : 0);
    return run.guns.has('rpg');
  }, 20 * HZ);
  B.move(0);
  assert.ok(got >= 0, 'RPG collected after victory');
  assert.equal(run.hits, h, 'no damage while walking the cleared arena');
});

test('B6 counterweight: the RPG cannot be taken before the boss falls', () => {
  const sim = bossSim('B6'), run = sim.world.works;
  const rpg = run.props.pickups.find(pk => pk.gun === 'rpg');
  sim.place(rpg.x - sim.p.w / 2, rpg.bottom);
  sim.step(30);
  assert.equal(run.guns.has('rpg'), false);
});

test('P6-4: the landed Counterweight weight pushes the player out instead of letting them stand inside it', () => {
  const sim = bossSim('B6'), p = sim.p;
  sim.until(() => !sim.world.works.fade, 300);
  const st = boss(sim);
  assert.ok(st, 'B6 boss state exists');
  const A = st.A;
  p.x = A.kx + 80 - p.w / 2; p.y = A.floorY - p.h; p.vx = 0; p.vy = 0; p.grounded = false;
  sim.step(3);
  // White-box: start the crush fall directly over the stationary player (the state
  // the boss enters after lock-on). The falling weight still deals its crush hit.
  st.active = true;
  st.state = 'crush_fall'; st.t = 0;
  st.wx = p.x + p.w / 2;
  st.wy = A.floorY - 9 * 16;
  st.fallV = 200; st.hot = false; st.phase = 1;
  let landed = false;
  for (let i = 0; i < 600 && !landed; i++) { sim.step(1); landed = st.state === 'stuck'; }
  assert.ok(landed, 'the weight landed and stuck');
  const w = st.weight;
  const overlapsWeight = () => p.x < w.x + w.w && p.x + p.w > w.x && p.y < w.y + w.h && p.y + p.h > w.y;
  // Put the player inside the rested weight (the probe case): it must be pushed out,
  // never squeezed into the floor tiles either.
  p.x = st.wx - p.w / 2; p.y = A.floorY - p.h; p.vx = 0; p.vy = 0;
  sim.step(30);
  assert.equal(overlapsWeight(), false, 'player still inside the landed weight');
  assert.equal(sim.world.level.rectHitsSolid(p.x, p.y, p.w, p.h), false, 'player pushed out into solid tiles');
  // Walk flat into the weight from the left at floor level: it acts as a block,
  // so the player neither enters it nor walks through to its far side.
  p.x = w.x - p.w - 2; p.y = A.floorY - p.h; p.vx = 0; p.vy = 0;
  sim.input.hold('right');
  let entered = false;
  for (let i = 0; i < 120; i++) { sim.step(1); if (overlapsWeight()) entered = true; }
  sim.input.release('right');
  assert.equal(entered, false, 'player walked into/through the landed weight');
  assert.ok(p.x + p.w <= w.x + 0.01, `player crossed to the far side of the weight (x=${p.x})`);
  assert.equal(sim.world.level.rectHitsSolid(p.x, p.y, p.w, p.h), false, 'player ended embedded in tiles');
});

test('C8 registrar: beaten by scripted input through all three phases; run completes, gates open', (t) => {
  const sim = bossSim('C8'), run = sim.world.works;
  const r = playToWin(sim, 'registrar', registrarBot(sim));
  t.diagnostic(summary('REGISTRAR', r));
  console.log(summary('REGISTRAR', r));
  assert.ok(r.won, 'registrar defeated');
  assert.ok((r.hitsBy.sword || 0) > 0 && (r.hitsBy.reflect || 0) > 0, 'won with core strikes and returned faces');
  for (const e of r.log) assert.ok(e.tele >= 0.5, `${e.kind} telegraph ${e.tele}s`);
  assert.deepEqual([...new Set(r.log.map(e => e.phase))].sort(), [1, 2, 3], 'all three phases attacked');
  assert.equal(run.complete, true);
  assert.equal(run.ui && run.ui.id, 'registrar', 'ending scene opened');
  assert.equal(boss(sim).active, false);
  assert.equal(sim.world.level.gatesOpen, true);
  assert.equal(sim.world.hostiles.filter(o => o.owner === 'enemy').length, 0, 'all shots cleared on defeat');
});

test('C9 clerk (MV-04 mini boss): beaten by the registrar bot in two phases; no ending, gates open, run continues', (t) => {
  const sim = bossSim('C9'), run = sim.world.works;
  const r = playToWin(sim, 'clerk', registrarBot(sim));
  t.diagnostic(summary('CLERK', r));
  console.log(summary('CLERK', r));
  assert.ok(r.won, 'clerk defeated');
  for (const e of r.log) assert.ok(e.tele >= 0.5, `${e.kind} telegraph ${e.tele}s`);
  assert.deepEqual([...new Set(r.log.map(e => e.phase))].sort(), [1, 2], 'both phases attacked');
  assert.equal(run.flags.has('boss:clerk'), true);
  assert.equal(run.flags.has('boss:registrar'), false, 'the final boss is untouched');
  assert.notEqual(run.complete, true, 'the run does not end');
  assert.ok(!(run.ui && run.ui.id === 'registrar'), 'no ending scene');
  assert.equal(sim.world.level.gatesOpen, true);
});

test('A13 weighmaster (mini boss): beaten by scripted input in two phases; gates open, a heart piece appears', (t) => {
  const sim = bossSim('A13'), run = sim.world.works;
  const vessel = run.props.pickups.find(pk => pk.item === 'vessel');
  assert.ok(vessel, 'A13 holds a Vessel');
  const r = playToWin(sim, 'weighmaster', weighmasterBot(sim));
  t.diagnostic(summary('WEIGHMASTER', r));
  console.log(summary('WEIGHMASTER', r));
  assert.ok(r.won, 'weighmaster defeated');
  assert.equal(r.deaths, 0, 'the scripted player survives');
  assert.ok(r.fight / HZ >= 30 && r.fight / HZ <= 300, `fight length ${secs(r.fight)} s in a sane band`);
  assert.ok((r.hitsBy.sword || 0) > 0 && (r.hitsBy.reflect || 0) > 0, 'won with both sword strikes and returned skulls');
  for (const e of r.log) assert.ok(e.tele >= 0.5, `${e.kind} telegraph ${e.tele}s`);
  assert.deepEqual([...new Set(r.log.map(e => e.phase))].sort(), [1, 2], 'both phases attacked');
  assert.ok(r.log.some(e => e.kind === 'tithe') && r.log.some(e => e.kind === 'skulls'), 'both main attacks seen');
  assert.equal(run.flags.has('boss:registrar'), false, 'the final boss is untouched');
  assert.notEqual(run.complete, true, 'the run does not end');
  assert.equal(sim.world.level.gatesOpen, true);
  sim.step(3 * HZ);
  assert.equal(sim.world.hostiles.filter(o => o.owner === 'enemy').length, 0, 'no hostile shots after victory');
  assert.equal(boss(sim).waves.length, 0, 'no waves after victory');
  // the reward: the Vessel in the cracked closet can be taken now
  const pieces = run.pieces;
  sim.place(vessel.x - sim.p.w / 2, vessel.bottom);
  sim.step(10);
  assert.ok(vessel.taken, 'Vessel collected after victory');
  assert.equal(run.pieces, pieces + 1, 'one more heart piece');
});

test('A13 weighmaster: the Vessel cannot be taken before he falls', () => {
  const sim = bossSim('A13'), run = sim.world.works;
  const vessel = run.props.pickups.find(pk => pk.item === 'vessel');
  sim.place(vessel.x - sim.p.w / 2, vessel.bottom);
  sim.step(30);
  assert.equal(vessel.taken, false);
});

test('B13 matron (mini boss): beaten by scripted input in two phases; gates open, a heart piece appears', (t) => {
  const sim = bossSim('B13'), run = sim.world.works;
  const vessel = run.props.pickups.find(pk => pk.item === 'vessel');
  assert.ok(vessel, 'B13 holds a Vessel');
  const r = playToWin(sim, 'matron', matronBot(sim));
  t.diagnostic(summary('MATRON', r));
  console.log(summary('MATRON', r));
  assert.ok(r.won, 'matron defeated');
  assert.equal(r.deaths, 0, 'the scripted player survives');
  assert.ok(r.fight / HZ >= 30 && r.fight / HZ <= 300, `fight length ${secs(r.fight)} s in a sane band`);
  assert.ok((r.hitsBy.sword || 0) > 0 && (r.hitsBy.reflect || 0) > 0, 'won with both sword strikes and returned needles');
  for (const e of r.log) assert.ok(e.tele >= 0.5, `${e.kind} telegraph ${e.tele}s`);
  assert.deepEqual([...new Set(r.log.map(e => e.phase))].sort(), [1, 2], 'both phases attacked');
  assert.ok(['thread', 'lunge', 'seam'].every(k => r.log.some(e => e.kind === k)), 'every attack seen');
  assert.equal(run.flags.has('boss:registrar'), false, 'the final boss is untouched');
  assert.notEqual(run.complete, true, 'the run does not end');
  assert.equal(sim.world.level.gatesOpen, true);
  // Neutralise the bot's last held input before idling after the win: playToWin leaves the
  // direction key held, and stepping with it held walks the player out of B13 (boss cleared),
  // which is not what the after-victory checks below mean to test.
  sim.input.release('left'); sim.input.release('right'); sim.input.release('jump');
  sim.step(3 * HZ);
  assert.equal(sim.world.hostiles.filter(o => o.owner === 'enemy').length, 0, 'no hostile shots after victory');
  assert.equal(boss(sim).seams.length, 0, 'no seams after victory');
  assert.equal(boss(sim).lance, 0, 'no lance after victory');
  // the reward: the Vessel in the cracked closet can be taken now
  const pieces = run.pieces;
  sim.place(vessel.x - sim.p.w / 2, vessel.bottom);
  sim.step(10);
  assert.ok(vessel.taken, 'Vessel collected after victory');
  assert.equal(run.pieces, pieces + 1, 'one more heart piece');
});

test('B13 matron: the Vessel cannot be taken before she falls', () => {
  const sim = bossSim('B13'), run = sim.world.works;
  const vessel = run.props.pickups.find(pk => pk.item === 'vessel');
  sim.place(vessel.x - sim.p.w / 2, vessel.bottom);
  sim.step(30);
  assert.equal(vessel.taken, false);
});

test('C13 abbess (mini boss): beaten by scripted input in two phases; gates open, a heart piece appears', (t) => {
  const sim = bossSim('C13'), run = sim.world.works;
  const vessel = run.props.pickups.find(pk => pk.item === 'vessel');
  assert.ok(vessel, 'C13 holds a Vessel');
  const bot = abbessBot(sim);
  const r = playToWin(sim, 'abbess', bot);
  bot.stats.move(0); // hands off the controls: the walk to the Vessel below is scripted
  t.diagnostic(summary('ABBESS', r));
  console.log(summary('ABBESS', r));
  assert.ok(r.won, 'abbess defeated');
  assert.equal(r.deaths, 0, 'the scripted player survives');
  assert.ok(r.fight / HZ >= 30 && r.fight / HZ <= 300, `fight length ${secs(r.fight)} s in a sane band`);
  assert.ok((r.hitsBy.sword || 0) > 0 && (r.hitsBy.reflect || 0) > 0, 'won with both sword strikes and returned cogs');
  for (const e of r.log) assert.ok(e.tele >= 0.5, `${e.kind} telegraph ${e.tele}s`);
  assert.deepEqual([...new Set(r.log.map(e => e.phase))].sort(), [1, 2], 'both phases attacked');
  assert.ok(['halo', 'chime', 'censer'].every(k => r.log.some(e => e.kind === k)), 'every attack seen');
  assert.equal(run.flags.has('boss:registrar'), false, 'the final boss is untouched');
  assert.notEqual(run.complete, true, 'the run does not end');
  assert.equal(sim.world.level.gatesOpen, true);
  sim.step(3 * HZ);
  assert.equal(sim.world.hostiles.filter(o => o.owner === 'enemy').length, 0, 'no hostile shots after victory');
  assert.equal(boss(sim).saw, null, 'no saw after victory');
  assert.equal(boss(sim).censer, 0, 'no censer fire after victory');
  // the reward: the Vessel in the cracked closet can be taken now
  const pieces = run.pieces;
  sim.place(vessel.x - sim.p.w / 2, vessel.bottom);
  sim.step(10);
  assert.ok(vessel.taken, 'Vessel collected after victory');
  assert.equal(run.pieces, pieces + 1, 'one more heart piece');
});

test('C13 abbess: the Vessel cannot be taken before she falls', () => {
  const sim = bossSim('C13'), run = sim.world.works;
  const vessel = run.props.pickups.find(pk => pk.item === 'vessel');
  sim.place(vessel.x - sim.p.w / 2, vessel.bottom);
  sim.step(30);
  assert.equal(vessel.taken, false);
});

test('B15 scrivener (mini boss): beaten by scripted input in two phases; gates open, a heart piece appears', (t) => {
  const sim = bossSim('B15'), run = sim.world.works;
  const vessel = run.props.pickups.find(pk => pk.item === 'vessel');
  assert.ok(vessel, 'B15 holds a Vessel');
  const bot = scrivenerBot(sim);
  const r = playToWin(sim, 'scrivener', bot);
  bot.stats.move(0); // hands off the controls: the walk to the Vessel is scripted
  t.diagnostic(summary('SCRIVENER', r));
  console.log(summary('SCRIVENER', r));
  assert.ok(r.won, 'scrivener defeated');
  assert.equal(r.deaths, 0, 'the scripted player survives');
  assert.ok(r.fight / HZ >= 30 && r.fight / HZ <= 300, `fight length ${secs(r.fight)} s in a sane band`);
  assert.ok((r.hitsBy.echo || 0) > 0 && (r.hitsBy.sword || 0) > 0, 'won by leading the echo into its legs, then the sword');
  for (const e of r.log) assert.ok(e.tele >= 0.5, `${e.kind} telegraph ${e.tele}s`);
  assert.deepEqual([...new Set(r.log.map(e => e.phase))].sort(), [1, 2], 'both phases attacked');
  assert.ok(['write', 'echo', 'blot'].every(k => r.log.some(e => e.kind === k)), 'every attack seen');
  assert.equal(run.flags.has('boss:registrar'), false, 'the final boss is untouched');
  assert.notEqual(run.complete, true, 'the run does not end');
  assert.equal(sim.world.level.gatesOpen, true);
  sim.step(3 * HZ);
  assert.equal(sim.world.hostiles.filter(o => o.owner === 'enemy').length, 0, 'no hostile shots after victory');
  assert.equal(boss(sim).echo, null, 'no echo after victory');
  const pieces = run.pieces;
  sim.place(vessel.x - sim.p.w / 2, vessel.bottom);
  sim.step(10);
  assert.ok(vessel.taken, 'Vessel collected after victory');
  assert.equal(run.pieces, pieces + 1, 'one more heart piece');
});

test('B15 scrivener: the echo crashing into its legs staggers it and opens the inkwell; touching the echo hurts', () => {
  const sim = bossSim('B15'), run = sim.world.works, bot = passiveBot(sim);
  assert.ok(sim.until(() => (bot(), boss(sim).active), 20 * HZ) >= 0);
  const st = boss(sim);
  // a recorded walk straight through the legs
  const L = legsBox(st), y = st.A.floorY - sim.p.h;
  st.echo = { t: 0, i: 0, fade: 0, pts: [{ t: 0, x: L.x - 40, y, f: 1, g: true }, { t: 0.5, x: L.x + 10, y, f: 1, g: true }] };
  st.state = 'replay';
  const hp = st.hp;
  sim.step(HZ);
  assert.equal(st.echo, null, 'the echo dissolves in the crash');
  assert.equal(st.hp, hp - SC.echoDmg);
  assert.equal(st.open, true, 'the inkwell is open');
  assert.equal(st.state, 'reel');
  // an echo on the player hurts
  sim.step(4 * HZ);
  const h0 = run.hits;
  st.echo = { t: 0, i: 0, fade: 0, pts: [{ t: 0, x: sim.p.x, y: sim.p.y, f: 1, g: true }, { t: 2, x: sim.p.x, y: sim.p.y, f: 1, g: true }] };
  sim.step(10);
  assert.ok(run.hits > h0, 'touching the echo hurts');
});

test('B15 scrivener: the Vessel cannot be taken before it falls', () => {
  const sim = bossSim('B15'), run = sim.world.works;
  const vessel = run.props.pickups.find(pk => pk.item === 'vessel');
  sim.place(vessel.x - sim.p.w / 2, vessel.bottom);
  sim.step(30);
  assert.equal(vessel.taken, false);
});
