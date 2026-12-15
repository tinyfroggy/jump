// Route bot for The Unending Works: plays the real game from a fresh save with input only.
//
// Nothing is teleported. The bot reads the room (the same live map the analyzer uses), asks the
// analyzer's planner (tools/works/reach.mjs planPath) for the cheapest move chain from the cell it
// stands in to the next goal (a door, a pickup, a lever, the hatch), then plays the FIRST move of
// that chain with ScriptInput (keyboard actions + an aim vector, like a mouse) or with a mocked
// gamepad through the real Input class (tests/support/padenv.mjs). Every move is a family recorded by
// tools/works/reach-capture.mjs: the same timed input plan, mirrored for leftward moves, started
// from the same standing offset (or the same run-up speed). After the move lands (or touches a
// wall, a ceiling, a pickup, a door) the bot plans again from wherever it really is: a closed loop,
// so small differences from the recorded trajectory (a landing a few pixels off) are absorbed.
//
// Extras: it slashes foes that come close and cracked walls the plan needs broken, presses
// interact at levers / the hatch, skips dialogs, and keeps going after hazards and deaths (they
// are counted in the trace). Moves that fail repeatedly from the same cell are penalised so the
// planner picks another.
//
// Exports: ROUTE_PLANS, runRoute(name | goals, opts) -> trace. CLI: tools/works/run-routes.mjs.
import { STEP, TILE, game, playerMod, arsenal as ARS, resetStorage } from '../../tests/support/harness.mjs';
import * as R from './reach.mjs';
import { FAMILIES } from './reach-capture.mjs';
import { makeRandom, SEED } from './replay.mjs';
import { MOVE } from '../../js/config.js';
import { SWORD } from '../../js/tuning.js';

const T = TILE;
export const MAX_FRAME = 0.1; // js/main.js: a frame longer than this is clamped
const FAM = new Map(FAMILIES.map(f => [f.name, f]));
const { NG, NWL, NWR, ND, NP } = R.NODE_KINDS;

// --- routes ---------------------------------------------------------------------------------------
// A route is a list of goals, in order: 'A1>A2' leave A1 by its door to A2; 'C3:hook' take the
// pickup with id 'hook' in C3; 'B3^hatch' crawl through B3's hatch; 'C7!lift:C7' pull the lever
// that sets flag lift:C7; 'A4*rest' rest at A4's rest (the respawn point after a death). The last goal of every route is the C8 entrance; `fight` then hands over
// to a boss driver if one is given (opts.fightBoss), otherwise the run ends at the arena door.
const chain = (...rooms) => rooms.slice(1).map((r, i) => `${rooms[i]}>${r}`);
export const ROUTE_PLANS = {
  'C-first': {
    text: 'sword + Hook: A1-A2-A3-A4-C1-C2-C3 (Hook)-C4-C5-C7-C8, no gun',
    goals: [...chain('A1', 'A2', 'A3', 'A4'), 'A4*rest', ...chain('A4', 'C1', 'C2'), 'C2*rest', 'C2>C3', 'C3:hook', ...chain('C3', 'C4', 'C5', 'C7'), 'C7*rest', 'C7>C8'],
  },
  'B-first': {
    text: 'sword + pistol: A1-A2-A3-A5 (pistol)-A7-B1-B2-B4-B7-B8-C5-C7-C8',
    goals: [...chain('A1', 'A2', 'A3', 'A5'), 'A5:gun:pistol', ...chain('A5', 'A7', 'B1', 'B2', 'B4'), 'B4*rest', ...chain('B4', 'B7', 'B8', 'C5', 'C7'), 'C7*rest', 'C7>C8'],
  },
  'skip-guns': {
    text: 'completion without the sniper and the RPG: pistol, machine gun, Hook; B3 hatch to C3',
    goals: [...chain('A1', 'A2', 'A3', 'A5'), 'A5:gun:pistol', ...chain('A5', 'A7', 'B1', 'B2', 'B3'), 'B3:gun:machinegun', 'B3^hatch', 'C3:hook', ...chain('C3', 'C4', 'C5', 'C7'), 'C7*rest', 'C7>C8'],
  },
};

function parseGoal(g) {
  let m;
  if ((m = /^(\w+)>(\w+)$/.exec(g))) return { room: m[1], kind: 'exit', to: m[2], text: g };
  if ((m = /^(\w+):(.+)$/.exec(g))) return { room: m[1], kind: 'pick', id: m[2], text: g };
  if ((m = /^(\w+)\^(hatch|lift)$/.exec(g))) return { room: m[1], kind: 'use', what: m[2], text: g };
  if ((m = /^(\w+)!(.+)$/.exec(g))) return { room: m[1], kind: 'lever', flag: m[2], text: g };
  if ((m = /^(\w+)\*rest$/.exec(g))) return { room: m[1], kind: 'rest', text: g };
  throw new Error(`bad goal ${g}`);
}

// --- input drivers ----------------------------------------------------------------------------------
// Keyboard + mouse: ScriptInput actions, aim set like a mouse pointer would (player.aim).
class KeyDriver {
  constructor(sim) { this.sim = sim; this.inp = sim.input; this.kind = 'keys'; }
  hold(a) { this.inp.hold(a); }
  release(a) { this.inp.release(a); }
  press(a) { this.inp.release(a); this.inp.hold(a); }
  tap(a) { this.inp.tap(a); }
  held(a) { return this.inp.held(a); }
  aim(x, y) { const l = Math.hypot(x, y) || 1; this.sim.world.player.aim = { x: x / l, y: y / l }; }
  selectSlot(i) { this.inp.tap(`slot${i + 1}`); }
  releaseAll() { for (const a of ['left', 'right', 'jump', 'fire', 'sword', 'release', 'interact']) this.inp.release(a); }
  step() { this.sim.step(1); }
}

// Gamepad (mocked, through js/core/input.js): left stick moves, A jumps, LT sword, RT fire,
// B the Hook, D-pad down interacts, LB / RB cycle guns, right stick aims. Polled once per step
// like js/main.js step(); aim is applied with game.applyAim like main.js updateAim().
const PAD_BTN = { jump: 0, release: 1, fire: 7, sword: 6, interact: 13, back: 1, prev: 4, next: 5 };
class PadDriver {
  constructor(sim, env) {
    this.sim = sim; this.env = env; this.kind = 'pad';
    this.down = new Set(); this.taps = new Set(); this.want = new Set(); this.dir = 0; this.aimV = { x: 1, y: 0 };
  }
  hold(a) { if (a === 'left') this.dir = -1; else if (a === 'right') this.dir = 1; else this.want.add(a); }
  release(a) {
    if ((a === 'left' && this.dir < 0) || (a === 'right' && this.dir > 0)) this.dir = 0;
    this.want.delete(a);
  }
  // a fresh press: if the button is already down it goes up for one poll first
  press(a) { if (this.down.has(a)) { this.want.delete(a); this.repress = a; } else this.want.add(a); }
  tap(a) { this.taps.add(a); }
  held(a) { return a === 'left' ? this.dir < 0 : a === 'right' ? this.dir > 0 : this.want.has(a); }
  aim(x, y) { const l = Math.hypot(x, y) || 1; this.aimV = { x: x / l, y: y / l }; }
  selectSlot(i) {
    const a = this.sim.world.arsenal, n = a.slots.length;
    if (!n || i === a.index) return;
    this.taps.add(((i - a.index + n) % n) <= n / 2 ? 'next' : 'prev');
  }
  releaseAll() { this.want.clear(); this.dir = 0; }
  step() {
    const { env, sim } = this, w = sim.world;
    env.left(this.dir, 0);
    env.stick(this.aimV.x, this.aimV.y);
    const now = new Set(this.want);
    for (const a of this.taps) if (!this.down.has(a)) now.add(a);
    const btn = new Map();
    for (const [a, i] of Object.entries(PAD_BTN)) btn.set(i, (btn.get(i) || false) || now.has(a));
    for (const [i, on] of btn) env.button(i, on);
    env.poll(STEP * 1000);
    this.down = now;
    this.taps.clear();
    if (this.repress) { this.want.add(this.repress); this.repress = null; }
    game.applyAim(w, env.input, (x, y) => ({ x, y }));
    game.stepGame(w, env.input, STEP);
    env.input.endStep();
    sim.steps++;
  }
}

// --- the bot ------------------------------------------------------------------------------------------
const center = p => ({ x: p.x + p.w / 2, y: p.y + p.h / 2 });
// The node cell of the body: the tile column of its center and the row of its feet; when standing
// on the lip of a ledge with the center over air, the column of the tile under the feet instead.
const cellOf = (p, level) => {
  const c = Math.floor((p.x + p.w / 2) / T), r = Math.floor((p.y + p.h - 0.5) / T);
  if (!level || !p.grounded || level.isSolidTile(c, r + 1)) return [c, r];
  const a = Math.floor(p.x / T), b = Math.floor((p.x + p.w - 0.001) / T);
  return [level.isSolidTile(a, r + 1) ? a : b, r];
};
const liveBroken = (w) => new Set(w.level.cracked.filter(x => x.broken).map(x => x.r * w.level.cols + x.c));

// Yields once per simulation step (the driver steps the game between yields).
function* botMain(ctx) {
  const { sim, drv, goals, log } = ctx, w = sim.world, run = () => w.works, p = w.player;
  const items = () => [...run().guns, ...(run().hook.owned ? ['hook'] : [])];
  const banned = new Map(); // `${room}|${c},${r}|${tid}|${traj}` -> failures
  const tr = ctx.trace;
  const now = () => sim.steps;
  let stuck = 0;

  // waits out dialogs, scenes and fades (skipping text)
  function* calm() {
    let n = 0;
    while (run().ui || run().fade) {
      drv.releaseAll();
      if (run().ui && n % 6 === 0) drv.tap(run().ui.kind === 'scene' ? 'back' : 'interact');
      if (run().ui && n % 6 === 3 && drv.kind === 'keys') drv.tap('back');
      n++;
      yield;
    }
  }
  function* waitLand(max = 900) {
    drv.releaseAll();
    for (let i = 0; i < max && !(p.grounded && !p.ability); i++) { if (run().ui || run().fade) return; yield; }
  }
  // walks so the body center reaches x (tol px) and stops (|vx| < vtol)
  // after coming up through a floor opening the game throws the body upward (vy <= -320) inside
  // the opening: steer onto the ledge beside it (the entry point), double-jumping if it sinks
  function* steerLanding() {
    const e = run().entry;
    if (!e) return yield* waitLand();
    // keep the jump held through the opening: letting go mid-rise cuts the jump (MOVE.jumpCut)
    for (const a of ['fire', 'sword', 'release', 'interact']) drv.release(a);
    if (ctx.verbose) log(`    steer from ${(p.x + p.w / 2).toFixed(1)},${(p.y + p.h).toFixed(1)} vy ${p.vy.toFixed(0)} to entry ${e.x},${e.bottom}`);
    let dj = false;
    for (let i = 0; i < 600 && !(p.grounded && !p.ability); i++) {
      if (run().ui || run().fade) return;
      const dx = e.x - (p.x + p.w / 2);
      drv.release(dx > 0 ? 'left' : 'right');
      if (Math.abs(dx) > 3) drv.hold(dx > 0 ? 'right' : 'left'); else { drv.release('left'); drv.release('right'); }
      if (p.vy >= 0 && !dj) drv.release('jump');
      if (!dj && p.vy > 0 && p.y + p.h > e.bottom - 4 && p.airJumps > 0) { drv.press('jump'); dj = true; }
      yield;
    }
    drv.releaseAll();
  }
  function* walkTo(x, tol = 3, vtol = 8, max = 600) {
    const room = run().roomId;
    for (let i = 0; i < max; i++) {
      if (run().roomId !== room || run().fade || run().ui) return false;
      const cx = p.x + p.w / 2, dx = x - cx, v = p.vx;
      if (Math.abs(dx) <= tol && Math.abs(v) <= vtol) { drv.release('left'); drv.release('right'); return true; }
      // decisions hold for ctx.k steps (1 per step; a drawn frame's steps when deciding per frame)
      const k = ctx.k || 1;
      const brake = v * v / (2 * MOVE.frictionGround) + Math.abs(v) * STEP * k + (k > 1 ? 0.5 * MOVE.accelGround * (k * STEP) ** 2 : 0);
      const dir = Math.sign(dx);
      let go = Math.abs(dx) > brake + 0.05 || Math.sign(v) !== dir;
      if (Math.abs(dx) <= tol) go = false;
      // fine approach: single-step nudges
      if (go && Math.abs(dx) < 2 * k && Math.abs(v) > 1) go = false;
      drv.release(dir > 0 ? 'left' : 'right');
      if (go) drv.hold(dir > 0 ? 'right' : 'left'); else { drv.release('left'); drv.release('right'); }
      yield;
      if (!p.grounded) return false;
    }
    return false;
  }
  function* attackNear() {
    const c = center(p);
    const foe = w.enemies.find(e => !e.dead && (e.hp === undefined || e.hp > 0) && Math.abs(e.x + e.w / 2 - c.x) < 44 && Math.abs(e.y + e.h / 2 - c.y) < 30);
    if (!foe) return false;
    const fc = center(foe);
    drv.aim(fc.x - c.x, fc.y - c.y);
    drv.press('sword');
    yield;
    drv.release('sword');
    for (let i = 0; i < 18; i++) yield;
    tr.attacks++;
    yield* waitLand(240);
    return true;
  }

  // executes one trajectory family from the current state (positioned), mirrored by s
  function* playFamily(f, s, node, step) {
    const plan = f.plan, inp = drv;
    const H = run().hook;
    const hookSt = () => H.st.hook;
    const pulling = () => !!(p.ability && p.ability.kind === 'hookPull');
    const mir = a => (s < 0 ? (a === 'R' ? 'L' : a === 'L' ? 'R' : a) : a);
    const aimDeg = deg => { const r = deg * Math.PI / 180; inp.aim(Math.cos(r) * s, Math.sin(r)); };
    const start = now();
    let k = 0, last = 0, latched = false;
    const due = (trig, i) => {
      if (typeof trig === 'number') return i >= trig;
      if (trig[0] === '+') return i >= last + +trig.slice(1);
      if (trig === 'apex') return i >= last + 2 && p.vy >= 0 && !p.ability;
      if (trig.startsWith('vy>=')) return p.vy >= +trig.slice(4);
      if (trig === 'dashEnd') return i > last && !w.sword.dash;
      if (trig.startsWith('near:')) { const h = hookSt(); return pulling() && h && Math.hypot(h.x - (p.x + p.w / 2), h.y - (p.y + p.h / 2)) < +trig.slice(5); }
      if (trig === 'arrive') return latched && !pulling();
      return false;
    };
    const holdsFire = plan.some(([, x]) => x.startsWith('hold'));
    const act = (what) => {
      const [op, x, y] = what.split(':');
      if (op === 'jump') inp.press('jump');
      else if (op === 'unjump') inp.release('jump');
      else if (op === 'R' || op === 'L') { const d = mir(op) === 'R' ? 'right' : 'left'; inp.release(d === 'right' ? 'left' : 'right'); inp.hold(d); }
      else if (op === 'N') { inp.release('left'); inp.release('right'); }
      else if (op === 'dash') { aimDeg(+x); inp.press('sword'); }
      else if (op === 'fire') { aimDeg(+y); inp.press('fire'); }
      else if (op === 'hold') { aimDeg(+y); inp.hold('fire'); }
      else if (op === 'unfire') inp.release('fire');
      else if (op === 'hook') {
        const [c0, r0] = node, tx = (c0 + s * f.target[0] + 0.5) * T, ty = (r0 + f.target[1] + 0.5) * T;
        const pv = playerMod.weaponPivot(p);
        inp.aim(tx - pv.x, ty - pv.y);
        inp.tap('release');
        tr.hooks++;
      }
    };
    let wasAir = !p.grounded, prevVy = p.vy;
    const room = run().roomId;
    const want = step.edge;
    for (let i = 0; i < 700; i++) {
      i = now() - start;
      if (i > 0) { if (!holdsFire) inp.release('fire'); inp.release('sword'); }
      while (k < plan.length && due(plan[k][0], i)) { act(plan[k][1]); last = i; k++; }
      // pogo outcome: slash down just before meeting spikes / a foe below
      if (want.ok === R.O_NODE && want.a === NP && p.vy > 0 && !w.sword.slash) {
        const lv = w.level, fy = p.y + p.h;
        const spike = lv.spikes.some(sp => sp.ch === '^' && sp.x < p.x + p.w + 4 && sp.x + sp.w > p.x - 4 && sp.y - fy < 12 && sp.y - fy > -4);
        const foe = w.enemies.some(e => !e.dead && e.x < p.x + p.w + 4 && e.x + e.w > p.x - 4 && e.y - fy < 12 && e.y - fy > -6);
        if (spike || foe) { inp.aim(0, 1); inp.press('sword'); }
      }
      yield;
      if (run().roomId !== room || run().fade || run().ui) return 'left';
      const hs = hookSt();
      if (hs && hs.state === 'latched') latched = true;
      const touched = run().taken.size;
      if (want.ok === R.O_TOUCH && ctx.goalDone()) return 'touch';
      void touched;
      // chained outcomes: a wall, a ceiling bump, a pogo bounce
      if (!p.grounded && want.ok === R.O_NODE) {
        if (want.a === NWR && p.touchR && i > 1) return 'wall';
        if (want.a === NWL && p.touchL && i > 1) return 'wall';
        if (want.a === ND && prevVy < 0 && p.vy >= 0 && w.level.rectHitsSolid(p.x, p.y - 1, p.w, 1)) return 'bonk';
        if (want.a === NP && prevVy > 0 && p.vy <= -SWORD.pogoV + 1) return 'pogo';
      }
      prevVy = p.vy;
      if (!p.grounded) wasAir = true;
      else if (wasAir && !p.ability && !(hs && hs.state !== 'retract')) return 'land';
      if (!wasAir && i > 150) return 'noair';
    }
    return 'timeout';
  }

  // positions for a ground / run / walk-off start; returns true when the move may start now
  function* position(kind, s, o, c, tries = 0) {
    const x0 = c * T + 8 + o * s;
    drv.releaseAll();
    if (!(yield* ready())) return false;
    if (kind === 'ground') {
      // a one-decision nudge moves about accel*(k*STEP)^2/2 + friction tail: the reachable precision
      const k = ctx.k || 1, tol = Math.max(0.2, 0.06 * k * k);
      if (!(yield* walkTo(x0, tol, 0.3, 900))) return false;
      for (let i = 0; i < 2; i++) yield; // settle one step like the capture
      return Math.abs(p.x + p.w / 2 - x0) <= tol + 0.3 && p.grounded;
    }
    // run / walk-off: run up from behind and start when the center crosses the start x
    const xs = kind === 'run' ? x0 : c * T + 8 + 12 * s;
    const lv = w.level, cb = c - s;
    const behindFree = !lv.isSolidTile(cb, cellOf(p, w.level)[1]) && lv.isSolidTile(cb, cellOf(p, w.level)[1] + 1);
    let back = behindFree ? xs - s * 14 : c * T + 8 - s * 3.9;
    // deciding per frame, the start lands on a grid of ~k px set by where the run-up began:
    // after a miss, shift the run-up by a fraction of that grid (a player varies the run-up)
    const k = ctx.k || 1;
    if (k > 1 && tries > 0 && behindFree) back -= s * ((tries * 0.37 * k) % (k * 0.92));
    if (!(yield* walkTo(back, 1, 2, 600))) return false;
    drv.hold(s > 0 ? 'right' : 'left');
    for (let i = 0; i < 120; i++) {
      const d = s * (p.x + p.w / 2 - xs), k = ctx.k || 1;
      if (d >= 0) return true;
      // deciding once per frame (k steps): start on the frame boundary nearest the start x, not
      // the first one past it (up to k steps of run, ~k px, late)
      if (k > 1 && -d < s * p.vx * STEP * k / 2) return true;
      yield;
      if (run().fade || run().ui) return false;
      if (kind === 'run' && !p.grounded) return false;
    }
    return false;
  }

  // the captures start with every resource ready: sword cooldown over, dash charge and gun rounds
  // full, double jump and Hook available. Wait (standing) until that is true again.
  function* ready(max = 480) {
    const a = w.arsenal, H = run().hook;
    for (let i = 0; i < max; i++) {
      const full = Object.keys(p.chargeMax).every(id => !(p.chargeMax[id] > 0) || p.charges[id] >= p.chargeMax[id]);
      const cds = Object.values(a.cd || {}).every(v => v <= 1e-6) && !(a.cooldown > 1e-6);
      if (w.sword.cooldown <= 1e-6 && full && cds && p.airJumps >= MOVE.airJumps && !(H.owned && (H.spent || H.st.hook || H.cd > 0))) return true;
      if (run().fade || run().ui || !p.grounded) return false;
      yield;
    }
    return false;
  }

  function* preselect(f) {
    const gun = (f.plan.find(([, a]) => a.startsWith('fire:') || a.startsWith('hold:')) || [])[1];
    if (!gun) return true;
    const id = gun.split(':')[1], a = w.arsenal, i = a.slots.findIndex(x => x.id === id);
    if (i < 0) return false;
    for (let n = 0; n < 12 && a.index !== i; n++) { drv.selectSlot(i); yield; yield; }
    return a.index === i;
  }

  // one closed-loop move toward the goal; returns a status word
  function* move(goal) {
    const room = run().roomId, cell = cellOf(p, w.level);
    const pen = (e) => banned.get(`${room}|${cell}|${e.tid}|${e.traj}`) || 0;
    const cost = (e, k, c0, r0) => {
      let x = defaultCost(e, k, c0, r0);
      if (e.tid >= 0) x += 40 * (banned.get(`${room}|${c0},${r0}|${e.tid}|${e.traj}`) || 0);
      return x;
    };
    void pen;
    const flags = run().flags;
    const goalFn = goalTest(goal, w);
    let plan = R.planPath(room, flags, cell, goalFn, items(), { adv: ctx.adv, broken: liveBroken(w), cost });
    if (!plan) {
      // a cracked wall in the way: plan to a cell beside one and slash it
      const cracks = w.level.cracked.filter(x => !x.broken && !x.reinforced);
      if (cracks.length) {
        const near = (c, r) => cracks.some(x => Math.abs(x.c - c) <= 1 && x.r >= r - 1 && x.r <= r);
        const full = R.planPath(room, flags, cell, goalFn, items(), { adv: ctx.adv, cost });
        if (full) {
          if (near(cell[0], cell[1])) {
            const x = cracks.find(q => Math.abs(q.c - cell[0]) <= 1 && q.r >= cell[1] - 1 && q.r <= cell[1]);
            drv.aim((x.c + 0.5) * T - center(p).x, (x.r + 0.5) * T - center(p).y);
            drv.press('sword'); yield; drv.release('sword');
            for (let i = 0; i < 30; i++) yield;
            tr.cracks++;
            yield* waitLand(240);
            return 'slash';
          }
          plan = R.planPath(room, flags, cell, e => e.ok === R.O_NODE && e.a === NG && near(e.c, e.r), items(), { adv: ctx.adv, broken: liveBroken(w), cost });
        }
      }
      if (!plan) return 'noplan';
    }
    const steps = plan.steps;
    // walk edges first (merged): walk to the last walk cell, then plan again from there
    let j = 0;
    while (j < steps.length && steps[j].edge.tid < 0 && steps[j].edge.ok === R.O_NODE) j++;
    if (j > 0) {
      const to = steps[j - 1].edge;
      if (ctx.verbose) log(`    ${room} ${cell} walk to ${to.c},${to.r}`);
      const ok = yield* walkTo(to.c * T + 8, 3, 30, 900);
      if (!ok) { yield* waitLand(); return 'walkfail'; }
      return 'walked';
    }
    if (j < steps.length && steps[j].edge.tid < 0) {
      // a walking finish: a door, a pickup in this cell
      const e = steps[j].edge;
      if (e.ok === R.O_EXIT) {
        drv.hold(e.c > cell[0] ? 'right' : 'left');
        for (let i = 0; i < 240 && run().roomId === room; i++) yield;
        drv.releaseAll();
        return 'exit';
      }
      for (let i = 0; i < 30; i++) yield;
      return 'touch';
    }
    if (j >= steps.length) return 'walked';
    // the first trajectory move and its chain (walls, ceilings, pogo) up to the next landing
    const st = steps[j], meta = R.TRIE_META[st.edge.tid], traj = R.TRAJS[st.edge.traj], f = FAM.get(traj.name);
    const key = `${room}|${st.from[1]},${st.from[2]}|${st.edge.tid}|${st.edge.traj}`;
    if (!(yield* preselect(f))) { banned.set(key, (banned.get(key) || 0) + 1); return 'noslot'; }
    if (!(yield* position(meta.kind, meta.s, meta.o, st.from[1], banned.get(key) || 0))) { banned.set(key, (banned.get(key) || 0) + 1); yield* waitLand(); return 'posfail'; }
    tr.moves++;
    const startX = p.x + p.w / 2, startVx = p.vx;
    if (ctx.verbose) log(`    ${room} ${st.from[1]},${st.from[2]} ${traj.name} s=${meta.s} o=${meta.o} -> ${['node', 'exit', 'touch'][st.edge.ok]} ${st.edge.c},${st.edge.r}`);
    let k = j, res;
    for (;;) {
      const s2 = steps[k], m2 = R.TRIE_META[s2.edge.tid], f2 = FAM.get(R.TRAJS[s2.edge.traj].name);
      res = yield* playFamily(f2, m2.s, [s2.from[1], s2.from[2]], s2);
      if (!['wall', 'bonk', 'pogo'].includes(res)) break;
      // a wall met during a dash: the wall family starts when the dash is over (the capture
      // starts from a free body on the wall)
      if (res === 'wall') {
        const side = s2.edge.a === NWR ? 'touchR' : 'touchL';
        for (let q = 0; q < 30 && p.ability && p[side] && !p.grounded; q++) { drv.release('sword'); drv.release('fire'); yield; }
        if (!p[side] || p.grounded) break;
      }
      k++;
      if (k >= steps.length || steps[k].edge.tid < 0) break;
      if (ctx.verbose) log(`      chain ${R.TRAJS[steps[k].edge.traj].name}`);
    }
    if (run().roomId !== room) { ctx.exitKey = key; ctx.exitRoom = room; }
    if (res === 'left') { for (const a of ['fire', 'sword', 'release', 'left', 'right']) drv.release(a); return res; }
    drv.releaseAll();
    if (res === 'touch') return res;
    yield* waitLand();
    const after = cellOf(p, w.level);
    // the landing the plan expected: the last edge played (chains end in a ground node or a goal)
    const expect = steps[Math.min(k, steps.length - 1)].edge;
    const missed = run().roomId === room && (expect.ok !== R.O_NODE || expect.a !== NG || after[0] !== expect.c || after[1] !== expect.r);
    if (missed || (after[0] === cell[0] && after[1] === cell[1])) banned.set(key, (banned.get(key) || 0) + 1);
    if (missed) tr.offLanding++;
    if (ctx.verbose) log(`      ${res}: now ${after} x=${(p.x + p.w / 2).toFixed(1)} (start x ${startX.toFixed(2)} vx ${startVx.toFixed(1)})`);
    return res;
  }

  const goalDoneFn = (g) => () => {
    const r = run();
    if (g.kind === 'exit') return r.roomId === g.to;
    if (g.kind === 'pick') return r.taken.has(g.id) || (g.id === 'hook' && r.hook.owned) || (g.id.startsWith('gun:') && r.guns.has(g.id.slice(4)));
    if (g.kind === 'lever') return r.flags.has(g.flag);
    if (g.kind === 'use') return r.roomId !== g.room;
    if (g.kind === 'rest') return !!(r.rest && r.rest.room === g.room) && !r.ui;
    return false;
  };

  for (const gs of goals) {
    const goal = parseGoal(gs);
    ctx.goalDone = goalDoneFn(goal);
    ctx.nudged = false;
    const t0 = now();
    let moves = 0, noplan = 0, skipped = false;
    const deaths0 = run().deaths;
    let deathsSeen = deaths0;
    yield* calm();
    while (!ctx.goalDone()) {
      yield* calm();
      if (ctx.goalDone()) break;
      if (!p.grounded) { if (p.vy < 0 && run().roomT < 0.5) yield* steerLanding(); else yield* waitLand(); continue; }
      // Thrown back through the door it just took without landing on the far side (a floor
      // opening reached with the double jump already spent): that exit move counts as failed, so
      // the planner prefers another way to the same door next time.
      if (ctx.exitRoom) {
        if (run().roomId === ctx.exitRoom) banned.set(ctx.exitKey, (banned.get(ctx.exitKey) || 0) + 3);
        ctx.exitRoom = null;
      }
      if (run().roomId !== goal.room) {
        // off the route (fell through a floor, a death sent us to the last rest): take the door
        // graph's shortest way back to the goal's room, one room at a time
        const next = roomStep(run().roomId, goal.room);
        if (!next) { tr.result = `lost in ${run().roomId} (wanted ${goal.room})`; return; }
        if (!tr.detours.length || tr.detours[tr.detours.length - 1] !== run().roomId) tr.detours.push(run().roomId);
        const sub = { room: run().roomId, kind: 'exit', to: next, text: `${run().roomId}>${next}` };
        const saved = ctx.goalDone; ctx.goalDone = goalDoneFn(sub);
        yield* move(sub);
        ctx.goalDone = saved;
        // the detour never got back: this goal is skipped (reported), not done
        if (++moves > 400) { skipped = true; break; }
        continue;
      }
      if (yield* attackNear()) continue;
      if (goal.kind === 'lever' || goal.kind === 'use' || goal.kind === 'rest') {
        const it = run().prompt, ent = goalEnt(goal, w);
        const want = goal.kind === 'use' ? goal.what : goal.kind;
        if (it && it.kind === want && (goal.kind !== 'lever' || it.ent.flag === goal.flag)) {
          drv.releaseAll(); drv.tap('interact'); yield; yield;
          for (let i = 0; i < 200 && !ctx.goalDone() && !run().ui; i++) yield;
          yield* calm();
          continue;
        }
        // on the same floor, close: walk to it (the planner's cell may sit just outside the reach)
        if (ent && Math.abs(ent.x - center(p).x) < 48 && Math.abs(ent.bottom - (p.y + p.h)) < 4 && !ctx.nudged) {
          ctx.nudged = true;
          yield* walkTo(ent.x, 2, 4, 400);
          continue;
        }
      }
      const res = yield* move(goal);
      moves++;
      if (res === 'noplan') { noplan++; if (noplan > 3) { tr.result = `no plan in ${run().roomId} at ${cellOf(p, w.level)} for ${gs}`; return; } for (let i = 0; i < 30; i++) yield; } else noplan = 0;
      // A death sends the bot back to its last rest: the walk back is not a failed attempt, so the
      // move budget starts again (at most 4 deaths per goal).
      if (run().deaths !== deathsSeen) { deathsSeen = run().deaths; moves = 0; }
      if (run().deaths - deaths0 > 4) { tr.result = `died ${run().deaths - deaths0} times on ${gs}`; return; }
      if (moves > ctx.maxMoves) { tr.result = `gave up on ${gs} in ${run().roomId} at ${cellOf(p, w.level)} after ${moves} moves`; return; }
      if (now() - t0 > ctx.maxGoalSteps) { tr.result = `timeout on ${gs}`; return; }
      void stuck;
    }
    tr.goals.push({ goal: gs, steps: now() - t0, t: +(now() * STEP).toFixed(2), moves, room: run().roomId, hp: run().hp, ...(skipped ? { skipped: true } : {}) });
    if (skipped) (tr.skipped = tr.skipped || []).push(gs);
    if (ctx.verbose) log(`  ${skipped ? '✗ skipped' : '✓'} ${gs} (${moves} moves, ${((now() - t0) * STEP).toFixed(1)} s)`);
  }
  yield* calm();
  // 'reached' only when the last goal was really done; goals skipped on the way are listed in
  // trace.skipped (before, a detour that ran out of moves counted its goal as done)
  const last = tr.goals[tr.goals.length - 1];
  tr.result = last && last.skipped ? `did not reach ${last.goal} (detour from ${run().roomId} ran out of moves)` : 'reached';
}

function goalEnt(goal, w) {
  const ents = w.works.info.ents;
  if (goal.kind === 'lever') return ents.find(e => e.type === 'lever' && e.flag === goal.flag);
  if (goal.kind === 'rest') return ents.find(e => e.type === 'rest');
  if (goal.kind === 'use') return ents.find(e => e.type === goal.what);
  return null;
}
function goalTest(goal, w) {
  if (goal.kind === 'exit') return (e, G) => e.ok === R.O_EXIT && G.info.doors[e.a] && G.info.doors[e.a].to === goal.to;
  if (goal.kind === 'pick') return (e, G) => e.ok === R.O_TOUCH && G.pickups[e.a] && G.pickups[e.a].id === goal.id;
  const ent = goalEnt(goal, w);
  if (!ent) return () => false;
  const rad = goal.what === 'lift' ? 20 : 16;
  return e => e.ok === R.O_NODE && e.a === NG && R.nearEnt(e.c, e.r, ent, rad);
}

// Next room on the shortest door path from `from` to `to` (doors only).
let PARSE = null;
function roomStep(from, to) {
  if (from === to) return to;
  const prev = new Map([[from, null]]), q = [from];
  while (q.length) {
    const id = q.shift();
    for (const d of PARSE(id).doors) {
      if (prev.has(d.to)) continue;
      prev.set(d.to, id);
      if (d.to === to) { let x = to; while (prev.get(x) !== from) x = prev.get(x); return x; }
      q.push(d.to);
    }
  }
  return null;
}

function defaultCost(e, k, c0) {
  if (e.tid < 0) return 0.25;
  let x = 3;
  if (e.adv) x += 20;
  if (e.ok === R.O_NODE && e.a !== NG) x += 4;
  if (e.used & (1 << 1 | 4 | 8 | 16 | 32)) x += 3;
  if (e.used & 64) x += 2;
  if (e.used & 1) x += 1;
  if (e.ok === R.O_NODE && e.a === NG && e.c === c0 && k === NG) x += 50;
  return x;
}

// --- running ------------------------------------------------------------------------------------------
// opts: { input: 'keys' | 'pad', adv, verbose, log, fightBoss(sim, ctx) -> generator | null,
//         frame: () => seconds (frame-rate run), decide: 'step' | 'frame', maxSteps }
export async function runRoute(name, opts = {}) {
  // The simulation draws from Math.random (foe timers, effects): seed it per run so a route is
  // repeatable and the frame-rate runs can be compared with the 120 Hz run step for step.
  const realRandom = Math.random;
  Math.random = makeRandom(opts.seed ?? SEED);
  try { return await runRouteSeeded(name, opts); } finally { Math.random = realRandom; }
}

async function runRouteSeeded(name, opts) {
  const spec = typeof name === 'string' ? ROUTE_PLANS[name] : { text: 'custom', goals: name };
  const log = opts.log || (() => {});
  R.init(opts.verbose ? log : () => {});
  resetStorage();
  const { makeSim } = await import('../../tests/support/harness.mjs');
  const works = await import('../../js/works/run.js');
  PARSE = works.parseRoom;
  const analytics = await import('../../js/works/playdata/analytics.js');
  analytics.clearAnalytics();
  const sim = makeSim('flat');
  works.startWorks(sim.world, 'new', { skipScene: !opts.scene });
  ARS.setSwitchMode(sim.world, 'manual', { save: false });
  let drv;
  if (opts.input === 'pad') {
    const { padInput } = await import('../../tests/support/padenv.mjs');
    drv = new PadDriver(sim, padInput());
  } else drv = new KeyDriver(sim);
  const trace = { route: typeof name === 'string' ? name : 'custom', text: spec.text, input: drv.kind, tier: opts.adv ? 'advanced' : 'comfortable', goals: [], moves: 0, hooks: 0, attacks: 0, cracks: 0, offLanding: 0, detours: [], result: null };
  const ctx = { sim, drv, goals: spec.goals, log, adv: !!opts.adv, verbose: !!opts.verbose, trace, maxMoves: opts.maxMoves || 160, maxGoalSteps: opts.maxGoalSteps || 120 * 240 };
  const gen = botMain(ctx);
  const maxSteps = opts.maxSteps || 120 * 60 * 30;
  const t0 = Date.now();
  let done = false;
  // per-step watcher: room changes, pickups, hits, deaths with game time (analytics events carry
  // wall-clock stamps only)
  const W = sim.world, seen = { room: null, taken: 0, hp: null, deaths: 0, fade: null };
  trace.steps = [];
  const watch = () => {
    const r = W.works, t = +r.time.toFixed(2), p = W.player;
    const at = [Math.floor((p.x + p.w / 2) / TILE), Math.floor((p.y + p.h - 0.5) / TILE)];
    if (r.roomId !== seen.room) { trace.steps.push({ t, ev: 'room', room: r.roomId, from: seen.room }); seen.room = r.roomId; if (opts.verbose) log(`  [${t}s] room ${r.roomId}`); }
    if (r.taken.size !== seen.taken) { for (const id of r.taken) if (!trace.steps.some(e => e.ev === 'pickup' && e.id === id)) { trace.steps.push({ t, ev: 'pickup', id, room: r.roomId, at }); if (opts.verbose) log(`  [${t}s] pickup ${id}`); } seen.taken = r.taken.size; }
    if (seen.hp !== null && r.hp < seen.hp) trace.steps.push({ t, ev: 'hit', room: r.roomId, hp: r.hp, at });
    seen.hp = r.hp;
    if (r.deaths !== seen.deaths) { trace.steps.push({ t, ev: 'death', room: r.roomId, at }); seen.deaths = r.deaths; if (opts.verbose) log(`  [${t}s] DEATH in ${r.roomId} at ${at}`); }
    const fk = r.fade && r.fade.kind;
    if (fk && fk !== seen.fade && fk === 'hazard') { trace.steps.push({ t, ev: 'hazard', room: r.roomId, at }); if (opts.verbose) log(`  [${t}s] hazard in ${r.roomId} at ${at}`); }
    seen.fade = fk;
  };
  const adv = () => { if (done) return; watch(); if (gen.next().done) done = true; };
  if (opts.frame) {
    // The browser loop (js/main.js frame(), like tests/support/works-kit.mjs runFrames): real frame time
    // into an accumulator clamped at MAX_FRAME, drained in fixed STEP steps. decide 'step': the
    // bot sets input before every step (step-indexed input: must give the 120 Hz run exactly);
    // decide 'frame': the bot looks and sets input once per drawn frame (only frames that run at
    // least one step), held through the frame's steps like real key state between polls.
    const decideFrame = opts.decide === 'frame';
    let acc = 0;
    trace.frames = 0;
    while (!done && sim.steps < maxSteps) {
      acc += Math.min(MAX_FRAME, opts.frame());
      trace.frames++;
      // the bot sees the last frame's length (like a player feels the frame rate), not this one's
      if (decideFrame && acc >= STEP) { adv(); ctx.k = Math.max(1, Math.floor(acc / STEP + 1e-9)); }
      while (acc >= STEP) {
        if (!decideFrame) adv();
        if (done) break;
        drv.step();
        acc -= STEP;
      }
    }
  } else {
    while (!done && sim.steps < maxSteps) { adv(); if (!done) drv.step(); }
  }
  if (!trace.result) trace.result = done ? 'ended' : `step budget (${maxSteps}) spent`;
  {
    const run = sim.world.works, b = sim.world.player;
    trace.arrival = { room: run.roomId, steps: sim.steps, time: +run.time.toFixed(2), events: trace.steps.length, x: +b.x.toFixed(3), y: +b.y.toFixed(3), hp: run.hp, deaths: run.deaths };
  }
  // optional boss fight at the arena door
  if (trace.result === 'reached' && opts.fightBoss && drv.kind === 'keys' && sim.world.works.roomId === 'C8') {
    drv.releaseAll();
    trace.boss = await opts.fightBoss(sim);
    if (opts.verbose) log(`  boss: ${JSON.stringify(trace.boss)}`);
  } else if (trace.result === 'reached') trace.boss = 'not driven (the run ends at the C8 entrance)';
  const run = sim.world.works, ev = analytics.events();
  trace.final = { room: run.roomId, hp: run.hp, deaths: run.deaths, hits: run.hits, time: +run.time.toFixed(2), steps: sim.steps, guns: [...run.guns], hook: run.hook.owned, taken: [...run.taken], flags: [...run.flags] };
  trace.rooms = trace.steps.filter(e => e.ev === 'room').map(e => `${e.room}@${e.t}s`);
  trace.analytics = { room_enter: ev.filter(e => e.type === 'room_enter').map(e => `${e.from || '-'}>${e.room} (${e.how})`), pickup: ev.filter(e => e.type === 'pickup').map(e => `${e.item}@${e.room} t=${e.t}`), damage: ev.filter(e => ['damage', 'hazard', 'death', 'shield'].includes(e.type)).map(e => ({ type: e.type, room: e.room, cause: e.cause, x: e.x, y: e.y, hp: e.hp })) };
  trace.hookEvents = ev.filter(e => e.type && e.type.startsWith('hook_')).length;
  trace.wall = +((Date.now() - t0) / 1000).toFixed(1);
  return { trace, sim };
}
