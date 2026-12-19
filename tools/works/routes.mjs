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
import { shotToGuard } from './guard.mjs';
import { hurtBoxes } from '../../js/entities/hitboxes.js';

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
// Per-goal death cap: pre-r1 value (at most 4 deaths on a goal; the 5th fails the goal). R1 raised it
// to 9 to hide a hero-hurtbox regression; the fair hero hurtbox now passes the routes with this cap.
export const MAX_GOAL_DEATHS = 4;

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
// The aim point on a foe's visible body: the centre of its largest hurt rectangle (the fitted
// silhouette), falling back to the movement box only when it has no hurt shape. Tall Works foes
// keep a tiny movement box near their feet; aiming at that stale box centre puts the pistol line
// at/below the tight hurt rects and sends the sword dash along the floor instead of into the body
// (NEW-t2-1 / row 156). Exported for the route-bot tests.
// Pick the aim rectangle from a hurt-box list: prefer a substantial body rect (both sides at
// least 4 px) over long thin parts (a Flayer tail strip, a Piston rod): their rect area can
// exceed the body's, and aiming at a thin part's midpoint aims away from the foe. Fall back to
// the largest rect when the foe has no compact part (row 189). Exported for the route-bot tests.
export function pickAimBox(boxes) {
  if (!boxes || !boxes.length) return null;
  let best = null, area = -1;
  for (const b of boxes) {
    if (!(b.w > 0 && b.h > 0)) continue;
    if (b.w < 4 || b.h < 4) continue;
    const a = b.w * b.h;
    if (a > area) { area = a; best = b; }
  }
  if (!best) {
    for (const b of boxes) {
      if (!(b.w > 0 && b.h > 0)) continue;
      const a = b.w * b.h;
      if (a > area) { area = a; best = b; }
    }
  }
  return best;
}
export function foeAimPoint(e, world, boxesOverride = null) {
  let boxes = boxesOverride;
  if (!boxes) {
    try { boxes = hurtBoxes(e, world); } catch { boxes = null; }
  }
  const best = pickAimBox(boxes);
  if (best) return { x: best.x + best.w / 2, y: best.y + best.h / 2 };
  return { x: e.x + e.w / 2, y: e.y + e.h / 2 };
}
// Foes the route bot will attack: alive, with health if it has any, not currently given up on
// as futile, and never the harmless Carrier (its live ceiling cable is not a target either).
// Exported for the route-bot tests (R-DEVX-25).
export function botAttackTarget(e, ignored = () => false) {
  return !!e && !e.dead && (e.hp === undefined || e.hp > 0) && !ignored(e) && e.kind !== 'wk_carrier';
}
// The node cell of the body: the tile column of its center and the row of its feet; when standing
// on the lip of a ledge with the center over air, the column of the tile under the feet instead.
const cellOf = (p, level) => {
  const c = Math.floor((p.x + p.w / 2) / T), r = Math.floor((p.y + p.h - 0.5) / T);
  if (!level || !p.grounded || level.isSolidTile(c, r + 1)) return [c, r];
  const a = Math.floor(p.x / T), b = Math.floor((p.x + p.w - 0.001) / T);
  return [level.isSolidTile(a, r + 1) ? a : b, r];
};
const liveBroken = (w) => new Set(w.level.cracked.filter(x => x.broken).map(x => x.r * w.level.cols + x.c));

// Yields once per simulation step in step-decided runs; in frame-decided runs it resumes once
// per drawn frame (k fixed steps) — see waitSteps below.
function* botMain(ctx) {
  const { sim, drv, goals, log } = ctx, w = sim.world, run = () => w.works, p = w.player;
  const items = () => [...run().guns, ...(run().hook.owned ? ['hook'] : [])];
  const banned = new Map(); // `${room}|${c},${r}|${tid}|${traj}` -> failures
  const badExits = new Map(); // `${room}>${next}` -> flags.size when it last had no plan (cleared when flags grow)
  const detourNoplan = new Map(); // `${room}>${next}` -> consecutive no-plan detour attempts
  const detourStuck = { sub: null, best: Infinity, n: 0 }; // detour exit progress: best door distance and moves since it last improved
  const stuckExits = new Set(); // detour exits blacklisted for stagnation (this goal only; `badExits` expires when flags grow, a kill flag would free a stuck shaft at once)
  const deathRooms = new Map(); // room -> deaths there (detours prefer routes that have not killed the bot)
  const deathExits = new Map(); // 'A>B' -> deaths in B after entering it by that exit (detours prefer the other door into a deadly room)
  let lastEntryExit = null; // the exit the bot last entered its current room by
  const visitedRooms = new Set();
  const exitsDone = new Set(); // 'A>B' door exits actually traversed this run
  let prevRoomSeen = null;
  const failedRests = new Set();
  let restLock = null; // room whose rest was already attempted this visit (never retry in a spin)
  let lastAliveRoom = null;
  const tr = ctx.trace;
  const now = () => sim.steps;
  // Waits n simulation steps. In frame-decided mode the generator resumes once per drawn frame
  // (k fixed steps), so a bare `yield` is k steps; counting yields as steps made every combat and
  // settle delay run k times too long (NEW-gameplay-1: 30 Hz/jitter bots took extra hits in C5).
  // Measuring against now() keeps one-step yields identical in step-decided mode.
  function* waitSteps(n) { const t0 = now(); while (now() - t0 < n) yield; }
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
    const t0 = now();
    while (now() - t0 < max && !(p.grounded && !p.ability)) { if (run().ui || run().fade) return; yield; }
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
    const t0 = now();
    while (now() - t0 < 600 && !(p.grounded && !p.ability)) {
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
    const t0 = now();
    while (now() - t0 < max) {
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
  // The planner only knows standable node cells. Knocked onto footing it cannot stand on
  // (the B2 spike strip at 141,15, RB-2) the feet cell has no plan at all, though a player
  // simply jumps off it. Escape like one: jump (double jump at the apex) toward the nearest
  // safe stand cell -- solid below, no hazard over the body -- and let the caller replan
  // from there. Bounded, step-indexed like every other move; only when the current cell is
  // not itself a safe stand cell, so a genuinely unreachable goal still fails honestly.
  function* escapeToStand() {
    if (!p.grounded || run().fade || run().ui) return false;
    const lv = w.level, [c0, r0] = cellOf(p, lv);
    const safeAt = (c, r) => {
      if (c < 0 || r < 0 || c >= lv.cols || r >= lv.rows) return false;
      if (!lv.isSolidTile(c, r + 1) || lv.isSolidTile(c, r)) return false;
      const x = c * T + T / 2, bottom = (r + 1) * T;
      return !(lv.hazardAt && lv.hazardAt(x - p.w / 2 - 6, bottom - p.h - 2, p.w + 12, p.h + 4));
    };
    if (safeAt(c0, r0)) return false;
    let target = null;
    const cells = [];
    for (let c = Math.max(0, c0 - 16); c <= Math.min(lv.cols - 1, c0 + 16); c++)
      for (let r = Math.max(0, r0 - 6); r <= Math.min(lv.rows - 1, r0 + 6); r++) cells.push([Math.abs(c - c0) + Math.abs(r - r0), Math.abs(r - r0), c, r]);
    cells.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    for (const [, , c, r] of cells) if (safeAt(c, r)) { target = c * T + T / 2; break; }
    if (target === null) return false;
    const dir = Math.sign(target - center(p).x) || 1;
    const startRoom = run().roomId;
    const startCell = `${c0},${r0}`;
    drv.release(dir > 0 ? 'left' : 'right');
    drv.hold(dir > 0 ? 'right' : 'left');
    drv.press('jump');
    let dj = false;
    const t0 = now();
    while (now() - t0 < 300) {
      if (run().roomId !== startRoom || run().fade || run().ui) break;
      if (p.vy >= 0 && !dj) drv.release('jump');
      if (!dj && p.vy > 0 && p.airJumps > 0) { drv.press('jump'); dj = true; }
      yield;
      if (dj && p.grounded && !p.ability && now() - t0 > 10) break;
    }
    drv.releaseAll();
    yield* waitLand();
    const [c1, r1] = cellOf(p, lv);
    const escaped = run().roomId !== startRoom || `${c1},${r1}` !== startCell;
    if (escaped && ctx.verbose) log(`    escaped ${startRoom} ${startCell} -> ${run().roomId} ${c1},${r1}`);
    return escaped;
  }
  // Fight what blocks the path, like a player: slash foes in sword reach; with the pistol in
  // hand (3 damage a shot), shoot foes far beyond sword reach -- orb shooters above the path
  // and chargers like the piston guarding B1's floor (5 hp: two shots, five slashes) --
  // when a clear line from the weapon pivot to the foe's centre exists.
  // A foe the bot keeps attacking without ever hurting it (a salvager pacing a ledge just out
  // of jump-slash reach above B1's floor) is ignored for a while, like a player who gives up
  // on it and moves on. Without this the attack loop spun for the whole step budget.
  const futile = new WeakMap(); // foe -> { hp, n, until }
  const ignored = e => { const f = futile.get(e); return !!(f && f.until > now()); };
  const noteAttack = (e, hp0) => {
    if (e.dead || !(e.hp > 0) || e.hp !== hp0) { futile.delete(e); return; }
    const f = futile.get(e) || { hp: hp0, n: 0, until: 0 };
    if (++f.n >= 6) { f.n = 0; f.until = now() + 1200; if (ctx.verbose) log(`    ${run().roomId} ignoring ${e.kind}: 6 attacks without a hit`); }
    futile.set(e, f);
  };
  function* attackNear() {
    const c = center(p);
    const pv0 = playerMod.weaponPivot(p);
    const aimAtPoint = (pt) => drv.aim(pt.x - pv0.x, pt.y - pv0.y);
    const alive = e => botAttackTarget(e, ignored);
    const body = e => foeAimPoint(e, w);
    // Reach/selection follows the visible body, not the old movement-box centre/extent.
    const near2 = (e, dx, dy) => { const b = body(e); return Math.abs(b.x - c.x) < dx && Math.abs(b.y - c.y) < dy; };
    const nearest = list => list.reduce((a, e) => {
      if (!a) return e;
      const be = body(e), ba = body(a);
      return Math.abs(be.x - c.x) + Math.abs(be.y - c.y) < Math.abs(ba.x - c.x) + Math.abs(ba.y - c.y) ? e : a;
    }, null);
    const foe = nearest(w.enemies.filter(e => alive(e) && near2(e, 44, 30)));
    if (foe) {
      const fc = body(foe), hp0 = foe.hp;
      aimAtPoint(fc);
      drv.press('sword');
      yield;
      drv.release('sword');
      yield* waitSteps(18);
      tr.attacks++;
      yield* waitLand(240);
      noteAttack(foe, hp0);
      return true;
    }
    if (!run().guns.has('pistol')) return false;
    // a heavy foe overhead that cannot be shot (no clear line, or the pistol is reloading):
    // jump and slash/dash at it, like a player dealing with the B1 shaft sentry eye
    const jumpSlash = function* () {
      const e = nearest(w.enemies.filter(x => {
        if (!(alive(x) && Number.isFinite(x.hp) && x.hp > 0 && x.kind !== 'wk_tracker')) return false;
        const b = body(x);
        return Math.abs(b.x - c.x) < 80 && (b.y - c.y) < -16 && (b.y - c.y) > -128;
      }));
      if (!e || !p.grounded) return false;
      const hp0 = e.hp;
      let fc = body(e);
      aimAtPoint(fc);
      drv.press('jump');
      yield* waitSteps(6);
      { const pv = playerMod.weaponPivot(p); fc = body(e); drv.aim(fc.x - pv.x, fc.y - pv.y); }
      drv.press('sword');
      yield;
      drv.release('sword');
      drv.release('jump');
      yield* waitSteps(12);
      tr.attacks++;
      yield* waitLand(240);
      noteAttack(e, hp0);
      return true;
    };
    // pistol recoil shoves the bot opposite the aim: never shoot standing by a door opening,
    // or the shot throws it back through the door it just took (an A7<->B1 loop at B1's entry)
    const nearDoor = w.works.info.doors.some(d => {
      const cells = d.side === 'L' || d.side === 'R'
        ? Array.from({ length: d.b - d.a }, (_, i) => [d.wall, d.a + i])
        : Array.from({ length: d.b - d.a }, (_, i) => [d.a + i, d.wall]);
      return cells.some(([dc, dr]) => Math.hypot(dc * T + 8 - c.x, dr * T + 8 - c.y) < 80);
    });
    if (nearDoor) return yield* jumpSlash();
    const clear = (e) => {
      const pv = playerMod.weaponPivot(p), fc = body(e);
      const d = Math.hypot(fc.x - pv.x, fc.y - pv.y), n = Math.max(1, Math.floor(d / 8));
      for (let i = 1; i < n; i++) if (w.level.isSolidTile(Math.floor((pv.x + (fc.x - pv.x) * i / n) / T), Math.floor((pv.y + (fc.y - pv.y) * i / n) / T))) return false;
      return true;
    };
    // only multi-hit foes (the sword one-shots fodder of 1 hp, and the tracker at 2 hp):
    // one pistol shot kills hp<=3, two kill the piston/veil/crier class, where five sword
    // slashes would take five passes. The fast-drifting tracker is left to the sword.
    const target = nearest(w.enemies.filter(e => alive(e) && Number.isFinite(e.hp) && e.hp > 1 && e.kind !== 'wk_tracker' && near2(e, 208, 192) && clear(e)));
    if (!target) return yield* jumpSlash();
    let aimAt = body(target), hp0 = target.hp;
    const a = w.arsenal;
    const pistolReady = () => p.charges.pistol > 0 && !(a.cd && a.cd.pistol > 0) && !(a.cooldown > 1e-6);
    if (!pistolReady()) {
      // A round is chambered and only the short shot cooldown is running: keep the live target
      // covered (bounded) and fire the next round instead of starting a traversal move into it
      // while the pistol is not ready (B2's piston caught the bot mid-approach). A true reload
      // (no rounds left) does not wait: foes walk up and hit.
      let waited = 0;
      while (waited < 70 && !pistolReady() && p.charges.pistol > 0 && !target.dead && target.hp > 0 && p.grounded && !run().fade && !run().ui) { yield; waited++; }
      if (!pistolReady()) return yield* jumpSlash();
    }
    if (!(yield* preselect({ plan: [[0, 'fire:pistol:0']] }))) return false;
    aimAt = body(target); hp0 = target.hp;
    if (target.dead || !(target.hp > 0) || !(p.charges.pistol > 0)) return false;
    aimAtPoint(aimAt);
    drv.press('fire');
    yield;
    drv.release('fire');
    yield* waitSteps(6);
    tr.attacks++;
    yield* waitLand(240);
    noteAttack(target, hp0);
    return true;
  }

  // Resting at a rest point in a room the detour merely passes through, like a careful player:
  // sets the respawn here and heals, so a later death does not send the bot back to the start.
  function* restHere() {
    const room = run().roomId;
    const ent = w.works.info.ents.find(e => e.type === 'rest');
    if (!ent) return false;
    const already = !!(run().rest && run().rest.room === room);
    // at full health, only touch a rest point never rested at before (a new checkpoint on the
    // way); re-resting at an old one would only move the respawn backwards along the route
    if (run().hp >= run().maxHp && (already || run().rests.has(ent.id))) return false;
    if (!already && failedRests.has(room)) return false;
    if (restLock === room) return false;
    if (restLock !== room) restLock = null;
    const goal = { room, kind: 'rest', text: `${room}*rest` };
    const saved = ctx.goalDone;
    ctx.goalDone = goalDoneFn(goal);
    // success means resting happened during THIS call: goalDoneFn for a rest is already true
    // when the respawn is already here, which used to spin here in zero steps at hp<max
    let didRest = false, noplans = 0;
    for (let tries = 0; tries < 40 && !didRest; tries++) {
      yield* calm();
      if (!p.grounded) { yield* waitLand(); continue; }
      const it = run().prompt;
      if (it && it.kind === 'rest') {
        drv.releaseAll(); drv.tap('interact'); yield* waitSteps(2);
        didRest = !!(run().rest && run().rest.room === room);
        { const t0 = now(); while (now() - t0 < 200 && run().ui) yield; }
        yield* calm();
        continue;
      }
      if (Math.abs(ent.x - center(p).x) < 48 && Math.abs(ent.bottom - (p.y + p.h)) < 4) { yield* walkTo(ent.x, 2, 4, 400); continue; }
      const res = yield* move(goal);
      if (res === 'noplan') { if (++noplans > 3) break; yield* waitSteps(30); }
    }
    const ok = didRest;
    ctx.goalDone = saved;
    restLock = room;
    if (!ok && !already) failedRests.add(room);
    if (ok && ctx.verbose) log(`    rested at ${room} (hp ${run().hp})`);
    return ok;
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
    const sl0 = w.sword && w.sword.slash, hit0 = sl0 ? sl0.hit.size : 0;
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
      // Traversal families are recorded without foes. The 100%-visible hurt shapes let a dash
      // slash catch a foe it used to miss, and the hit's hitstop/knockback invalidates the rest
      // of the timed inputs: land and re-plan instead of continuing off the captured trajectory
      // (a pogo edge pops on its hit on purpose, so only non-pogo families stop here).
      if (want.a !== NP) {
        const sl = w.sword && w.sword.slash;
        if (sl && sl.hit.size > 0 && (sl !== sl0 || sl.hit.size > hit0)) return 'hit';
      }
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
  function* position(kind, s, o, c, tries = 0, f = null) {
    const x0 = c * T + 8 + o * s;
    drv.releaseAll();
    if (!(yield* ready(480, f))) return false;
    if (kind === 'ground') {
      // a one-decision nudge moves about accel*(k*STEP)^2/2 + friction tail: the reachable precision
      const k = ctx.k || 1, tol = Math.max(0.2, 0.06 * k * k);
      if (!(yield* walkTo(x0, tol, 0.3, 900))) return false;
      yield* waitSteps(2); // settle two steps like the capture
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
    { const t0 = now(); while (now() - t0 < 120) {
      const d = s * (p.x + p.w / 2 - xs), k = ctx.k || 1;
      if (d >= 0) return true;
      // deciding once per frame (k steps): start on the frame boundary nearest the start x, not
      // the first one past it (up to k steps of run, ~k px, late)
      if (k > 1 && -d < s * p.vx * STEP * k / 2) return true;
      yield;
      if (run().fade || run().ui) return false;
      if (kind === 'run' && !p.grounded) return false;
    } }
    return false;
  }

  // The captures start with the resources the family uses ready: sword cooldown over, gun
  // rounds for the guns it fires full, double jump (and the Hook, for hook families)
  // available. Wait (standing) until that is true again. Resources the family does not use
  // are not waited on: a combat pistol shot no longer makes the bot stand reloading before
  // an ordinary jump (a player reloads while moving), which got it hit in A7/B1.
  function* ready(max = 480, f = null) {
    const a = w.arsenal, H = run().hook;
    const need = new Set(), needHook = !!f && f.plan.some(([, x]) => x === 'hook');
    if (f) for (const [, x] of f.plan) { const m = /^(?:fire|hold):(\w+):/.exec(x); if (m) need.add(m[1]); }
    { const t0 = now(); while (now() - t0 < max) {
      const full = [...need].every(id => !(p.chargeMax[id] > 0) || p.charges[id] >= p.chargeMax[id]);
      const cds = [...need].every(id => !(a.cd && a.cd[id] > 1e-6));
      if (w.sword.cooldown <= 1e-6 && full && cds && p.airJumps >= MOVE.airJumps && !(needHook && H.owned && (H.spent || H.st.hook || H.cd > 0))) return true;
      if (run().fade || run().ui || !p.grounded) return false;
      yield;
    } }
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
    const foeNear = (c, r) => {
      const fx = c * T + T / 2, fy = r * T + T / 2;
      let n = 0;
      for (const e of w.enemies) if (!e.dead && e.hp > 0 && Math.hypot(e.x + e.w / 2 - fx, e.y + e.h / 2 - fy) < 64) n++;
      return n;
    };
    const cost = (e, k, c0, r0) => {
      let x = defaultCost(e, k, c0, r0);
      if (e.tid >= 0) x += 40 * (banned.get(`${room}|${c0},${r0}|${e.tid}|${e.traj}`) || 0);
      // Keep off node cells near live foes (64 px, weight 12) in every decide mode: a frame's
      // late input must not land inside an enemy (NEW-gameplay-1), and in step-decided runs the
      // wider margin routes the bot away from a charging Piston / hanging eye / spike overflow
      // instead of stepping into them with no health left (row 192).
      if (e.ok === R.O_NODE) x += 12 * foeNear(e.c, e.r);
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
            yield* waitSteps(30);
            tr.cracks++;
            yield* waitLand(240);
            return 'slash';
          }
          plan = R.planPath(room, flags, cell, e => e.ok === R.O_NODE && e.a === NG && near(e.c, e.r), items(), { adv: ctx.adv, broken: liveBroken(w), cost });
        }
      }
      // No node underfoot (knocked onto spikes): jump to a stand cell, then the caller replans.
      if (!plan && (yield* escapeToStand())) return 'escape';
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
        { const t0 = now(); while (now() - t0 < 240 && run().roomId === room) yield; }
        drv.releaseAll();
        return 'exit';
      }
      yield* waitSteps(30);
      return 'touch';
    }
    if (j >= steps.length) return 'walked';
    // the first trajectory move and its chain (walls, ceilings, pogo) up to the next landing
    const st = steps[j], meta = R.TRIE_META[st.edge.tid], traj = R.TRAJS[st.edge.traj], f = FAM.get(traj.name);
    const key = `${room}|${st.from[1]},${st.from[2]}|${st.edge.tid}|${st.edge.traj}`;
    if (!(yield* preselect(f))) { banned.set(key, (banned.get(key) || 0) + 1); return 'noslot'; }
    if (!(yield* position(meta.kind, meta.s, meta.o, st.from[1], banned.get(key) || 0, f))) { banned.set(key, (banned.get(key) || 0) + 1); yield* waitLand(); return 'posfail'; }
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
        { const t0 = now(); while (now() - t0 < 30 && p.ability && p[side] && !p.grounded) { drv.release('sword'); drv.release('fire'); yield; } }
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
    // a hatch/lift is used only once the bot has actually been in its room during this goal:
    // "not in that room" is also true everywhere else (e.g. still detouring back to it)
    if (g.kind === 'use') return !!ctx.useSeenRoom && r.roomId !== g.room;
    if (g.kind === 'rest') return !!(r.rest && r.rest.room === g.room) && !r.ui;
    return false;
  };

  for (const gs of goals) {
    const goal = parseGoal(gs);
    stuckExits.clear(); // a stagnation blacklist lasts for the goal that earned it, no longer
    ctx.goalDone = goalDoneFn(goal);
    ctx.nudged = false;
    ctx.useSeenRoom = run().roomId === goal.room;
    const t0 = now();
    let moves = 0, detourMoves = 0, noplan = 0, skipped = false;
    const deaths0 = run().deaths;
    let deathsSeen = deaths0;
    yield* calm();
    while (!ctx.goalDone()) {
      yield* calm();
      if (ctx.goalDone()) break;
      if (!p.grounded) { if (p.vy < 0 && run().roomT < 0.5) yield* steerLanding(); else yield* waitLand(); continue; }
      if (run().roomId === goal.room) ctx.useSeenRoom = true;
      if (run().deaths !== deathsSeen) {
        const dr = lastAliveRoom || run().roomId;
        deathRooms.set(dr, (deathRooms.get(dr) || 0) + 1);
        if (lastEntryExit && lastEntryExit.endsWith(`>${dr}`)) deathExits.set(lastEntryExit, (deathExits.get(lastEntryExit) || 0) + 1);
        deathsSeen = run().deaths;
        moves = 0; detourMoves = 0; // the walk back is not a failed attempt (see the main branch)
        if (ctx.verbose) log(`    death in ${dr} (x${deathRooms.get(dr)} before respawning in ${run().roomId})`);
      }
      if (run().hp > 0) lastAliveRoom = run().roomId;
      visitedRooms.add(run().roomId);
      if (prevRoomSeen && prevRoomSeen !== run().roomId) { exitsDone.add(`${prevRoomSeen}>${run().roomId}`); lastEntryExit = `${prevRoomSeen}>${run().roomId}`; }
      prevRoomSeen = run().roomId;
      // Thrown back through the door it just took without landing on the far side (a floor
      // opening reached with the double jump already spent): that exit move counts as failed, so
      // the planner prefers another way to the same door next time.
      if (ctx.exitRoom) {
        if (run().roomId === ctx.exitRoom) banned.set(ctx.exitKey, (banned.get(ctx.exitKey) || 0) + 3);
        ctx.exitRoom = null;
      }
      if (run().roomId !== goal.room) {
        // off the route (fell through a floor, a death sent us to the last rest): take the door
        // graph's cheapest way back to the goal's room, one room at a time. Cheapest avoids
        // shutter doors still sealed, exits that already had no plan, rooms that killed the bot
        // on this run, and rooms it has never been in (see roomStep).
        if (yield* restHere()) continue;
        if (yield* attackNear()) { if (now() - t0 > ctx.maxGoalSteps) { tr.result = `timeout on ${gs}`; return; } continue; }
        const bad = stuckExits.size ? new Map([...badExits, ...[...stuckExits].map(k => [k, null])]) : badExits;
        const next = roomStep(run().roomId, goal.room, { flags: run().flags, bad, deathRooms, deathExits, visited: visitedRooms, done: exitsDone });
        if (!next) { skipped = true; break; }
        if (!tr.detours.length || tr.detours[tr.detours.length - 1] !== run().roomId) tr.detours.push(run().roomId);
        const sub = { room: run().roomId, kind: 'exit', to: next, text: `${run().roomId}>${next}` };
        const saved = ctx.goalDone; ctx.goalDone = goalDoneFn(sub);
        if (ctx.verbose) log(`    detour ${run().roomId} at ${cellOf(p, w.level)} -> ${next} for ${gs} hp=${run().hp} grounded=${p.grounded}`);
        const res = yield* move(sub);
        if (ctx.verbose) log(`    detour ${sub.text} res=${res} now=${run().roomId} at ${cellOf(p, w.level)} steps=${now()}`);
        ctx.goalDone = saved;
        if (res === 'noplan') {
          // an exit the planner cannot leave by from here: wait a beat (never spin in zero
          // steps), then blacklist it until flags change and let roomStep pick another way
          const n = (detourNoplan.get(sub.text) || 0) + 1;
          detourNoplan.set(sub.text, n);
          if (n >= 2) badExits.set(sub.text, run().flags.size);
          yield* waitSteps(30);
        } else detourNoplan.delete(sub.text);
        // RB-2: an exit whose moves stop making progress toward its door (the B5 shaft hook
        // moves kept landing back at their start cell) is as unusable as a no-plan exit:
        // blacklist it until flags change, so roomStep backtracks via another route instead
        // of spending the goal's deaths in that room. Progress is the Manhattan distance to
        // the nearer door cell, re-measured after every detour move in the same room.
        if (run().roomId === sub.room && res !== 'left' && res !== 'noplan') {
          const door = (w.works.info.doors || []).find(x => x.to === next);
          const [pc, pr] = cellOf(p, w.level);
          let dd = Infinity;
          if (door) {
            const cells = door.side === 'L' || door.side === 'R'
              ? Array.from({ length: door.b - door.a }, (_, i) => [door.wall, door.a + i])
              : Array.from({ length: door.b - door.a }, (_, i) => [door.a + i, door.wall]);
            for (const [dc, dr] of cells) dd = Math.min(dd, Math.abs(dc - pc) + Math.abs(dr - pr));
          }
          if (detourStuck.sub !== sub.text) { detourStuck.sub = sub.text; detourStuck.best = dd; detourStuck.n = 0; }
          else if (dd < detourStuck.best) { detourStuck.best = dd; detourStuck.n = 0; }
          else if (++detourStuck.n >= 10) {
            stuckExits.add(sub.text);
            if (ctx.verbose) log(`    detour ${sub.text} blacklisted: no progress toward its door in 10 moves`);
            detourStuck.sub = null; detourStuck.best = Infinity; detourStuck.n = 0;
          }
        } else { detourStuck.sub = null; detourStuck.best = Infinity; detourStuck.n = 0; }
        // the detour never got back: this goal is skipped (reported), not done. Detour moves
        // have their own budget: counting them against the goal's moves cap made the bot
        // "give up" the moment it arrived back in the goal room after a long walk back.
        if (++detourMoves > 400) { skipped = true; break; }
        if (now() - t0 > ctx.maxGoalSteps) { tr.result = `timeout on ${gs}`; return; }
        continue;
      }
      if (yield* attackNear()) { if (now() - t0 > ctx.maxGoalSteps) { tr.result = `timeout on ${gs}`; return; } continue; }
      if (goal.kind === 'lever' || goal.kind === 'use' || goal.kind === 'rest') {
        const it = run().prompt, ent = goalEnt(goal, w);
        const want = goal.kind === 'use' ? goal.what : goal.kind;
        if (it && it.kind === want && (goal.kind !== 'lever' || it.ent.flag === goal.flag)) {
          drv.releaseAll(); drv.tap('interact'); yield* waitSteps(2);
          { const t0 = now(); while (now() - t0 < 200 && !ctx.goalDone() && !run().ui) yield; }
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
      if (res === 'noplan') { noplan++; if (noplan > 3) { tr.result = `no plan in ${run().roomId} at ${cellOf(p, w.level)} for ${gs}`; return; } yield* waitSteps(30); } else noplan = 0;
      // A death sends the bot back to its last rest: the walk back is not a failed attempt, so the
      // move budget starts again (at most 4 deaths per goal).
      if (run().deaths !== deathsSeen) { deathsSeen = run().deaths; moves = 0; }
      if (run().deaths - deaths0 > MAX_GOAL_DEATHS) { tr.result = `died ${run().deaths - deaths0} times on ${gs}`; return; }
      if (moves > ctx.maxMoves) { tr.result = `gave up on ${gs} in ${run().roomId} at ${cellOf(p, w.level)} after ${moves} moves`; return; }
      if (now() - t0 > ctx.maxGoalSteps) { tr.result = `timeout on ${gs}`; return; }
      void stuck;
    }
    const totalMoves = moves + detourMoves;
    tr.goals.push({ goal: gs, steps: now() - t0, t: +(now() * STEP).toFixed(2), moves: totalMoves, room: run().roomId, hp: run().hp, deaths: run().deaths - deaths0, ...(skipped ? { skipped: true } : {}) });
    if (skipped) (tr.skipped = tr.skipped || []).push(gs);
    if (ctx.verbose) log(`  ${skipped ? '✗ skipped' : '✓'} ${gs} (${totalMoves} moves, ${((now() - t0) * STEP).toFixed(1)} s)`);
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

// Next room on the cheapest door path from `from` to `to` (doors only), for detours.
// Cheapest is not just fewest doors: a shutter door whose flag is not held is sealed rock
// (its lever sits beyond it, e.g. shutter:C2 in C7 for the C2<->C7 door), an exit the bot
// already found no plan for is blacklisted until flags change, entering a room that killed
// the bot on this run costs 8 a death (a room that has killed it once is not worth six saved
// doors: RB-2's B5 shaft), another 8 for each death after entering it by that very exit (the
// other door into the same room may be the survivable one: C4 from below vs from C3), and
// entering a room it has never visited costs a little
// more than backtracking through known rooms. Ties keep discovery order (deterministic).
// opts: { flags:Set, bad:Map<'A>B',flagsSize|null>, deathRooms:Map, deathExits:Map<'A>B',n>, visited:Set, done:Set<'A>B'> }
// (a null bad value blacklists the exit outright, whatever flags are later gained)
let PARSE = null;
export function roomStep(from, to, opts = {}) {
  if (!PARSE) return null;
  if (from === to) return to;
  const { flags = null, bad = null, deathRooms = null, deathExits = null, visited = null, done = null } = opts;
  const sealed = (u, d) => {
    if (!d.shutter) return false;
    const flag = (PARSE(u).def.cond || {}).H || (PARSE(d.to).def.cond || {}).H;
    return !!flag && !(flags && flags.has(flag));
  };
  const dist = new Map([[from, 0]]), prev = new Map([[from, null]]), settled = new Set();
  while (settled.size < dist.size) {
    let u = null, best = Infinity;
    for (const [id, d] of dist) if (!settled.has(id) && d < best) { best = d; u = id; }
    if (u === null) break;
    settled.add(u);
    if (u === to) break;
    for (const d of PARSE(u).doors) {
      const key = `${u}>${d.to}`;
      if (bad && bad.has(key) && (bad.get(key) === null || bad.get(key) === (flags ? flags.size : bad.get(key)))) continue;
      if (sealed(u, d)) continue;
      const cost = best + 1 + (visited && !visited.has(d.to) ? 1.5 : 0) + (done && !done.has(key) ? 2 : 0) + 8 * ((deathRooms && deathRooms.get(d.to)) || 0) + 8 * ((deathExits && deathExits.get(key)) || 0);
      if (cost < (dist.get(d.to) ?? Infinity)) { dist.set(d.to, cost); prev.set(d.to, u); }
    }
  }
  if (!prev.has(to)) return null;
  let x = to;
  while (prev.get(x) !== from) { x = prev.get(x); if (x === null || x === undefined) return null; }
  return x;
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

// --- the guard reflex ---------------------------------------------------------------------------
// On top of whatever the route is doing, when a deflectable shot is about to reach the bot and the
// sword is ready, the bot aims at it and slashes this step, like a player (see ./guard.mjs).
// Keyboard driver only, like the boss fights.
function guard(w, drv, trace) {
  if (trace.guardHeld) { trace.guardHeld = false; drv.release('sword'); }
  const run = w.works;
  if (!run || run.ui || run.fade) return;
  const o = shotToGuard(w);
  if (!o) return;
  const pv = playerMod.weaponPivot(w.player);
  drv.aim(o.x - pv.x, o.y - pv.y);
  drv.press('sword');
  trace.guardHeld = true;
  trace.guards = (trace.guards || 0) + 1;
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
  // per-goal time budget: climbing B1 from its floor with pistol fights and the walk back
  // from A1 after each death legitimately takes over four minutes of game time; the moves
  // cap (160, reset per death) and the 4-deaths-per-goal cap (the 5th death fails the goal) still bound a runaway goal
  const ctx = { sim, drv, goals: spec.goals, log, adv: !!opts.adv, verbose: !!opts.verbose, trace, maxMoves: opts.maxMoves || 160, maxGoalSteps: opts.maxGoalSteps || 120 * 900, frameMode: !!(opts.frame && opts.decide === 'frame') };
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
  const adv = () => { if (done) return; watch(); if (gen.next().done) done = true; else if (drv.kind === 'keys') guard(W, drv, trace); };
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
      if (decideFrame && acc >= STEP) {
        const kNow = Math.max(1, Math.floor(acc / STEP + 1e-9));
        ctx.maxFrameK = Math.max(ctx.maxFrameK || 1, kNow);
        adv();
        ctx.k = kNow;
      }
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
