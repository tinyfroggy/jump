// Scripted-input route bot for The First Trial (validation only; never part of the game).
//
// The bot drives the real simulation (js/game.js through tests/support/harness.mjs) with the same input
// actions a player has: left / right / jump / sword / fire / slot keys / reset, plus an aim
// direction (a unit vector, exactly what the mouse or right stick produces through applyAim).
// It never teleports, never grants weapons, never sets flags and never edits HP: everything it
// achieves goes through stepGame. Routes are closed-loop macros (run until x, jump, slash at an
// angle, fire at an angle) so they are readable and survive small tuning changes.
import { TILE } from '../../tests/support/harness.mjs';

export class RouteFail extends Error {}

// Deterministic Math.random (cosmetic particles, enemy animation phase) for reproducible runs.
export function seedRandom(seed = 1) {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createBot(sim, opts = {}) {
  const world = sim.world, input = sim.input;
  const log = [];
  const b = {
    sim, world, input, log,
    strict: opts.strict !== false,  // fail on any damage taken
    trace: opts.trace || 0,
    landings: !!opts.landings,         // print state every n steps (debugging)
    get p() { return world.player; },
    get run() { return world.chapter; },
    get room() { return world.chapter && world.chapter.roomId; },
    // Player center in tiles; feet (bottom) in tiles.
    get x() { const p = world.player; return (p.x + p.w / 2) / TILE; },
    get y() { const p = world.player; return (p.y + p.h / 2) / TILE; },
    get feet() { const p = world.player; return (p.y + p.h) / TILE; },
    get ground() { return world.player.grounded; },
    get seq() { return !!world.arsenal.sequence; },
    get vx() { return world.player.vx; },
    get vy() { return world.player.vy; },
    hp0: null,
    roomAtStart: null,

    note(msg) { log.push(`[${b.room} t=${(sim.steps / 120).toFixed(2)}] ${msg}`); },
    state() {
      const p = world.player, r = world.chapter;
      return `${b.room} x=${b.x.toFixed(2)} feet=${b.feet.toFixed(2)} vx=${p.vx.toFixed(0)} vy=${p.vy.toFixed(0)} g=${p.grounded ? 1 : 0} hp=${r ? r.hp : '-'} fade=${r && r.fade ? r.fade.kind : '-'}`;
    },
    fail(msg) { throw new RouteFail(`${msg} | ${b.state()}`); },

    // Guard: slash at an incoming deflectable enemy orb (straight up when it comes from above,
    // so the dash that comes with the slash stays over the current footing).
    guard: opts.guard !== false,
    guardStep() {
      const p = world.player, sw = world.sword;
      if (sw.cooldown > 0 || sw.slash) return false;
      const px = p.x + p.w / 2, py = p.y + 4;
      for (const o of world.hostiles) {
        if (o.dead || o.owner !== 'enemy' || o.deflectable === false) continue;
        const fx = o.x + o.vx * 3 / 120, fy = o.y + o.vy * 3 / 120;
        const d = Math.hypot(fx - px, fy - py);
        if (d > 24 + (o.r || 3)) continue;
        const ang = Math.atan2(fy - py, fx - px);
        const up = -Math.PI / 2, dot = Math.cos(ang - up);
        b.aim((dot > 0.45 ? up : ang) * 180 / Math.PI);
        input.release('sword'); input.hold('sword');
        if (b.trace || b.landings) console.log(`   GUARD at ${(ang * 180 / Math.PI).toFixed(0)} ${b.state()}`);
        b.guarded = 2;
        return true;
      }
      return false;
    },
    // One fixed step with checks. Damage fails strict routes immediately (with position).
    step(n = 1) {
      for (let i = 0; i < n; i++) {
        const hp = world.chapter ? world.chapter.hp : 0;
        if (b.guarded && --b.guarded === 0) input.release('sword');
        if (b.tapFire && --b.tapFire === 0) input.release('fire');
        if (b.guard) b.guardStep();
        sim.step(1);
        if (b.trace && sim.steps % b.trace === 0) console.log('  ', b.state());
        if (b.landings && world.player.grounded !== b.wasGround) { console.log(`   ${world.player.grounded ? 'LAND' : 'AIR '} ${b.state()}`); }
        b.wasGround = world.player.grounded;
        const r = world.chapter;
        if (r && r.hp < hp) {
          b.note(`HIT hp ${hp}->${r.hp} at x=${b.x.toFixed(2)} feet=${b.feet.toFixed(2)}`);
          if (b.strict) b.fail(`took damage (${hp}->${r.hp})`);
        }
        if (r && r.fade && r.fade.kind === 'death' && !opts.allowDeath) b.fail('died');
      }
      return b;
    },
    wait(n) { return b.step(n); },
    until(pred, max = 1200, what = 'condition') {
      for (let i = 0; i < max; i++) { if (pred(b)) return i; b.step(1); }
      b.fail(`timeout waiting for ${what}`);
    },

    hold(a) { input.hold(a); return b; },
    release(...as) { for (const a of as) input.release(a); return b; },
    tap(a, n = 1) { input.release(a); input.hold(a); b.step(n); input.release(a); return b; },
    // Robustness runs: every aim is off by up to +-aimNoise degrees (own generator, so the
    // game's random stream is untouched).
    aimNoise: opts.aimNoise || 0,
    noiseRand: (() => { let a = (opts.noiseSeed || 1) >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; }; })(),
    aim(deg) {
      // 0 = right, 90 = down, -90 = up (screen space), as the mouse produces.
      if (b.aimNoise) deg += (b.noiseRand() * 2 - 1) * b.aimNoise;
      const r = deg * Math.PI / 180;
      world.player.aim = { x: Math.cos(r), y: Math.sin(r) };
      return b;
    },

    // Nearest live, non-boss enemy within (dx, dy) tiles of the player center.
    foeNear(dx = 2, dy = 1.6, kinds = null) {
      const p = world.player, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      let best = null, bd = 1e9;
      for (const e of world.enemies) {
        if (e.dead || (kinds && !kinds.includes(e.kind))) continue;
        const ex = e.x + e.w / 2, ey = e.y + e.h / 2;
        if (Math.abs(ex - cx) > dx * TILE + e.w / 2 || Math.abs(ey - cy) > dy * TILE + e.h / 2) continue;
        const d = Math.hypot(ex - cx, ey - cy);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    },
    // Slash toward a nearby enemy if the sword is ready. Returns true if it slashed.
    strikeNear(dx = 1.9, dy = 1.4, kinds = null) {
      const e = b.foeNear(dx, dy, kinds);
      if (!e || world.sword.cooldown > 0) return false;
      const p = world.player;
      const deg = Math.atan2(e.y + e.h / 2 - (p.y + p.h / 2), e.x + e.w / 2 - (p.x + p.w / 2)) * 180 / Math.PI;
      b.aim(deg);
      input.release('sword'); input.hold('sword');
      return true;
    },

    // Horizontal movement ------------------------------------------------------------------
    // Hold toward tile column tx (center) until reached. opts.release: stop holding at arrival.
    // opts.fight: slash at enemies that come within reach on the way.
    go(tx, o = {}) {
      const dir = tx > b.x ? 'right' : 'left', other = dir === 'right' ? 'left' : 'right';
      input.release(other);
      input.hold(dir);
      b.until(() => {
        input.release('sword');
        if (o.fight) b.strikeNear(o.fight.dx, o.fight.dy, o.fight.kinds);
        if (o.pogo) b.pogoStep(dir === 'right' ? 1 : -1, o.pogo);
        if (o.spikes) b.spikeStep(o.spikes);
        if (o.each) o.each(b);
        if (!input.held(dir) && !o.coast) input.hold(dir);
        return dir === 'right' ? b.x >= tx : b.x <= tx;
      }, o.max || 2400, `go ${tx}`);
      input.release('sword');
      if (o.release !== false) input.release(dir);
      return b;
    },
    // Jump at a grounded enemy ahead and pogo off it (slash straight down when above it).
    pogoStep(dir, o = {}) {
      const p = world.player, cx = p.x + p.w / 2, feet = p.y + p.h;
      for (const e of world.enemies) {
        if (e.dead || (o.kinds && !o.kinds.includes(e.kind))) continue;
        const ex = e.x + e.w / 2, dx = (ex - cx) * dir;
        if (p.grounded && dx > 0 && dx < (o.jumpAt || 3.2) * TILE && Math.abs(e.y + e.h - feet) < TILE) {
          input.release('jump'); input.hold('jump'); b.pogoJump = 1;
          return;
        }
        if (!p.grounded && Math.abs(ex - cx) < (o.under || 0.9) * TILE && e.y > feet - 2 && e.y - feet < 2.2 * TILE
            && p.vy > -60 && world.sword.cooldown <= 0) {
          b.aim(90); input.release('sword'); input.hold('sword');
          return;
        }
      }
      if (b.pogoJump && ++b.pogoJump > 12) { input.release('jump'); b.pogoJump = 0; }
    },
    // Nearest live pod within r tiles whose center is below the player's center (or any, if !below);
    // side 1 / -1: only when the player is right / left of the pod (to be launched that way).
    pod(r = 1.5, below = true, side = 0) {
      const p = world.player, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      let best = null, bd = r * TILE;
      for (const e of world.enemies) {
        if (e.dead || e.kind !== 'pod') continue;
        const dx = e.x + e.w / 2 - cx, dy = e.y + e.h / 2 - cy, d = Math.hypot(dx, dy);
        if (d < bd && (!below || dy > 0) && (!side || -dx * side >= 0)) { best = e; bd = d; }
      }
      return best;
    },
    // Slash at the nearest pod (pop it to be launched away from it).
    popPod(r = 1.5) {
      const e = b.pod(r, false), p = world.player;
      if (!e) return b;
      b.aim(Math.atan2(e.y + e.h / 2 - (p.y + 5), e.x + e.w / 2 - (p.x + p.w / 2)) * 180 / Math.PI);
      input.release('sword'); input.hold('sword');
      return b;
    },
    // A charger charging at a grounded player within `within` tiles: jump (and double jump).
    dodgeCharge(within = 4.5) {
      const p = world.player, cx = p.x + p.w / 2;
      if (b.dodgeT) {
        b.dodgeT++;
        if (b.dodgeT === 3) input.release('jump');
        if (b.dodgeT > 3 && p.vy >= 0 && !b.dodged2) { input.hold('jump'); b.dodged2 = 1; }
        if (b.dodgeT > 8 && p.grounded) { input.release('jump'); b.dodgeT = 0; b.dodged2 = 0; }
        return;
      }
      for (const e of world.enemies) {
        if (e.dead || e.kind !== 'charger' || e.state !== 'charge' || !p.grounded) continue;
        const dx = cx - (e.x + e.w / 2);
        if (Math.sign(dx) === e.dir && Math.abs(dx) < within * TILE) { input.release('jump'); input.hold('jump'); b.dodgeT = 1; return; }
      }
    },
    // Falling onto floor spikes: slash straight down just above them (terrain pogo).
    spikeBelow(gap = 1.0) {
      const p = world.player, feet = p.y + p.h;
      for (const sp of world.level.spikes) {
        if (sp.ch !== '^' || sp.x > p.x + p.w || sp.x + sp.w < p.x) continue;
        const d = sp.y - feet;
        if (d >= -2 && d <= gap * TILE) return true;
      }
      return false;
    },
    spikeStep(o = {}) {
      const p = world.player;
      if (!p.grounded && p.vy > 0 && world.sword.cooldown <= 0 && b.spikeBelow(o.gap || 0.9)) {
        b.aim(90); input.release('sword'); input.hold('sword');
      }
    },
    // Arena brawl: pogo the ground enemies to death (jump over them, slash straight down when
    // above), leave sentries to the guard's deflections, slash drifters that come close.
    // Ends when no live enemy except pods remains (or o.done(b)).
    brawl(o = {}) {
      let jumpT = 0;
      b.until(() => {
        input.release('sword');
        const foes = world.enemies.filter(e => !e.dead && e.kind !== 'pod');
        if (o.done ? o.done(b) : !foes.length) { b.stop(); input.release('jump'); return true; }
        const p = world.player, cx = p.x + p.w / 2, feet = p.y + p.h;
        if (o.strike !== false && b.strikeNear(1.6, 1.3, ['drifter'])) return false;
        const walkers = foes.filter(e => e.kind !== 'sentry' && e.kind !== 'drifter');
        if (!walkers.length) {               // only sentries / drifters left: jump-slash them from below
          const s = foes.find(e => e.kind === 'sentry') || foes[0];
          const sdx = s.x + s.w / 2 - cx, sdy = (s.y + s.h / 2) - (p.y + p.h / 2);
          b.stop();
          if (jumpT && ++jumpT > 40) { input.release('jump'); jumpT = 0; }
          if (Math.abs(sdx) > 0.3 * TILE) input.hold(sdx > 0 ? 'right' : 'left');
          else if (p.grounded && !jumpT) { input.release('jump'); input.hold('jump'); jumpT = 1; }
          if (!p.grounded && Math.hypot(sdx, sdy) < 1.5 * TILE && world.sword.cooldown <= 0) {
            b.aim(Math.atan2(sdy, sdx) * 180 / Math.PI); input.hold('sword');
          }
          return false;
        }
        let t = walkers[0];
        for (const e of walkers) if (Math.abs(e.x - p.x) < Math.abs(t.x - p.x)) t = e;
        const ex = t.x + t.w / 2, dx = ex - cx, dir = Math.sign(dx) || 1;
        if (jumpT && ++jumpT > 14) { input.release('jump'); jumpT = 0; }
        if (p.grounded) {
          if (Math.abs(dx) < 2.6 * TILE) { b.stop(); input.hold(dir > 0 ? 'right' : 'left'); input.release('jump'); input.hold('jump'); jumpT = 1; }
          else { input.release(dir > 0 ? 'left' : 'right'); input.hold(dir > 0 ? 'right' : 'left'); }
          return false;
        }
        b.stop();
        const unready = world.sword.cooldown > 0 || p.vy < 0;
        if (unready && p.vy > 0 && Math.abs(dx) < 1.2 * TILE && t.y - feet < 2.5 * TILE) input.hold(dir > 0 ? 'left' : 'right');
        else if (Math.abs(dx) > 3) input.hold(dir > 0 ? 'right' : 'left');
        if (Math.abs(dx) < 0.8 * TILE && t.y > feet - 3 && t.y - feet < 2.4 * TILE && p.vy > -60 && world.sword.cooldown <= 0) {
          b.aim(90); input.hold('sword');
        }
        return false;
      }, o.max || 7200, 'brawl');
      input.release('sword');
      return b;
    },
    // Stand still and shoot enemies of `kinds` within `range` tiles with a held weapon (default
    // the machine gun) until none is left in range.
    gunDown(o = {}) {
      const id = o.weapon || 'machinegun', range = (o.range || 9) * TILE;
      b.stop().select(id);
      b.until(() => {
        const p = world.player, cx = p.x + p.w / 2, cy = p.y + 5;
        let t = null, bd = range;
        for (const e of world.enemies) {
          if (e.dead || (o.kinds && !o.kinds.includes(e.kind))) continue;
          const d = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy);
          if (d < bd) { t = e; bd = d; }
        }
        if (!t) { input.release('fire'); return true; }
        b.aim(Math.atan2(t.y + t.h / 2 - cy, t.x + t.w / 2 - cx) * 180 / Math.PI);
        input.hold('fire');
        return false;
      }, o.max || 1200, 'gun down');
      input.release('fire');
      return b;
    },
    // Line of fire from the weapon pivot to point (x, y) px: no terrain, no boss hand in the way.
    clearShot(x, y) {
      const p = world.player, px = p.x + p.w / 2 + p.facing, py = p.y + 5;
      if (world.level.raycast(px, py, x, y)) return false;
      for (const e of world.enemies) {
        if (e.dead || e.kind !== 'ex_hand') continue;
        // Segment vs box (padded by 3 px), sampled every 4 px.
        const n = Math.ceil(Math.hypot(x - px, y - py) / 4);
        for (let i = 0; i <= n; i++) {
          const sx = px + (x - px) * i / n, sy = py + (y - py) * i / n;
          if (sx > e.x - 3 && sx < e.x + e.w + 3 && sy > e.y - 3 && sy < e.y + e.h + 3) return false;
        }
      }
      return true;
    },
    // Shoot at point (x, y) px with the best ready weapon for the distance (machine gun close,
    // then sniper, then pistol). Holds fire for the gun; taps the others. Returns true if firing.
    shootAt(x, y, o = {}) {
      const p = world.player, px = p.x + p.w / 2, py = p.y + 5, d = Math.hypot(x - px, y - py);
      const order = o.weapons || (d < 280 ? ['machinegun', 'sniper', 'pistol'] : ['sniper', 'pistol']);
      const range = { machinegun: 300, pistol: 410, sniper: 700 };
      const a = world.arsenal;
      if (a.sequence) {
        // Sequence: only the weapon that is up can fire. Useless here (the hook, out of range):
        // spend it harmlessly on the ground so the next one comes up.
        const cur = b.weapon(), rng = { ...range, rpg: 600 }[cur];
        if (!rng || d >= rng) { input.release('fire'); b.cycleStep('-'); return false; }
        if (cur !== 'machinegun' && !b.loaded(cur)) { input.release('fire'); return false; }
        if (!b.clearShot(x, y)) { input.release('fire'); return false; }
        b.aim(Math.atan2(y - py, x - px) * 180 / Math.PI);
        if (cur === 'machinegun') input.hold('fire');
        else if (!b.tapFire) { input.release('fire'); input.hold('fire'); b.tapFire = 2; }
        return true;
      }
      const id = order.find(w => b.owns(w) && d < range[w] && (w === 'machinegun' || b.loaded(w)));
      if (!id || !b.clearShot(x, y)) { input.release('fire'); return false; }
      if (a.slots[a.index].id !== id) { input.release('fire'); b.select(id); }
      b.aim(Math.atan2(y - py, x - px) * 180 / Math.PI);
      if (id === 'machinegun') input.hold('fire');
      else { input.release('fire'); input.hold('fire'); b.tapFire = 2; }
      return true;
    },
    // The boss fight (all three phases) with scripted input: dodge the slams and dives, hop the
    // floor waves, shoot the core only while it is open, light the runes, deflect orbs (guard).
    // Stations keep the player between the ledges (a clear line to the core) and close enough to
    // the left stone floor to reach it before the phase-2 flood.
    bossFight(o = {}) {
      const B = world.chapter.boss, T = TILE;
      const st = { phase: 0, state: '', target: 13.5, jumpT: 0, airPlan: null };
      const pcx = () => world.player.x + world.player.w / 2;
      const moveTo = (tx, tol = 0.15) => {
        const dx = tx * T - pcx();
        if (Math.abs(dx) <= tol * T) { b.stop(); return true; }
        input.release(dx > 0 ? 'left' : 'right'); input.hold(dx > 0 ? 'right' : 'left');
        return false;
      };
      // Stay on the left stone floor (cols 3-4): walk there when grounded, steer there in the air.
      const keepHome = () => {
        const home = o.p2x || 3.6, x = pcx() / T;
        if (world.player.grounded) moveTo(home, 0.15);
        else if (x > home + 0.6) { input.release('right'); input.hold('left'); }
        else if (x < home - 0.6) { input.release('left'); input.hold('right'); }
        else b.stop();
      };
      const jump = (n = 10) => { input.release('jump'); input.hold('jump'); st.jumpT = n; };
      const coreAt = () => ({ x: B.core.x + B.core.w / 2, y: B.core.y + B.core.h / 2 });
      // A floor wave or the free core heading at the grounded player: hop.
      const hop = () => {
        const p = world.player, cx = pcx();
        if (!p.grounded || st.jumpT) return false;
        for (const h of world.hostiles) {
          if (h.dead || h.sprite !== 'boss_wave') continue;
          const dx = cx - h.x;
          if (Math.sign(dx) === Math.sign(h.vx) && Math.abs(dx) < 34) { jump(o.hopHold || 12); return true; }
        }
        return false;
      };
      b.until(() => {
        if (st.jumpT && --st.jumpT === 0) input.release('jump');
        if (B.defeated) { b.stop(); input.release('fire'); input.release('jump'); return true; }
        const p = world.player;
        if (B.phase !== st.phase || B.state !== st.state) {
          if (b.trace || b.landings) console.log(`   BOSS ${B.phase} ${B.state} hp=${B.hp} ${b.state()}`);
          st.phase = B.phase; st.state = B.state;
          if (B.state === 'p1_tele') {
            const sx = B.slamX / T;
            st.target = sx > 15.5 ? sx - 4 : sx + 4;
          }
          if (B.state === 'p3_tele') {
            // Sidestep the dive: away from the core's line, toward the middle of the arena.
            st.target = pcx() / T < 20 ? Math.min(27, pcx() / T + 4) : Math.max(13, pcx() / T - 4);
          }
        }
        if (!B.active) { moveTo(st.target); return false; }
        hop();
        // Sequence: never wait for an opening with the hook up (it cannot hurt the core).
        if (world.arsenal.sequence && b.weapon() === 'hook' && !B.open && B.state !== 'transition') b.cycleStep('-');
        if (B.phase === 1) {
          if (B.state === 'transition') { input.release('fire'); moveTo(o.p2x || 3.6, 0.1); return false; }
          moveTo(st.target);
          if (B.open && B.windowDmg < 3 && p.grounded) { const c = coreAt(); b.shootAt(c.x, c.y); }
          else if (!b.tapFire) input.release('fire');
          return false;
        }
        if (B.phase === 2) {
          // Left stone floor (cols 3-4): safe from the flood and the sweeps. Light the runes and
          // shoot the open core from there, jumping for a line over the ledge when needed.
          const home = o.p2x || 3.6;
          if (B.state === 'transition') { input.release('fire'); moveTo(home, 0.1); return false; }
          let aim = null;
          if (B.open && B.windowDmg < 3) aim = coreAt();
          else if (!B.open) {
            const r = B.runes.find(e => !e.lit && !e.dead);
            if (r) aim = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
          }
          keepHome();
          if (!aim) { if (!b.tapFire) input.release('fire'); return false; }
          if (p.grounded) st.dj = false;
          // Never leave the floor into a sweep: not while it winds up, nor while the hand is coming
          // and would arrive within ~1.4 s (the hand clears the floor; a jumping player does not).
          const h = B.sweepHand, hx = h ? h.x + h.w / 2 : 0, gap = (hx - pcx()) * (B.sweepDir || 0);
          // No jumps during a volley either: a guard slash at a sideways orb dashes over the slag.
          const sweepSafe = B.state === 'p2_open' || B.state === 'p2_rest'
            || (B.state === 'p2_tele' && B.sweepDir < 0)
            || (B.state === 'p2_sweep' && (gap > 40 || -gap > 230));
          // Sequence: an empty weapon reloads only on the ground, and the hook must be spent there.
          const cur = b.weapon();
          const ready = !world.arsenal.sequence || cur === 'machinegun' || (cur !== 'hook' && b.loaded(cur));
          if (!b.shootAt(aim.x, aim.y) && !st.jumpT && sweepSafe && ready && !b.clearShot(aim.x, aim.y)) {
            if (p.grounded) jump(30);
            else if (!st.dj && p.vy >= 0) { st.dj = true; jump(30); }
          }
          return false;
        }
        // Phase 3: the free core.
        // The flood drains only when the transition ends: wait on the stone floor until then.
        if (B.state === 'transition') { input.release('fire'); keepHome(); return false; }
        moveTo(st.target);
        if (B.open && B.windowDmg < 3) { const c = coreAt(); b.shootAt(c.x, c.y); }
        else if (!b.tapFire) input.release('fire');
        return false;
      }, o.max || 120 * 300, 'boss defeated');
      input.release('fire'); input.release('jump');
      return b;
    },
    // Stand and shoot enemies of `kinds` (within `range` tiles, in line of fire) until none is
    // left, with whichever weapon suits the distance (sequence: whichever weapon is up).
    clear(kinds, o = {}) {
      b.stop();
      b.until(() => {
        const p = world.player, cx = p.x + p.w / 2, cy = p.y + 5;
        let t = null, bd = (o.range || 30) * TILE;
        for (const e of world.enemies) {
          if (e.dead || !kinds.includes(e.kind)) continue;
          const d = Math.hypot(e.x + e.w / 2 - cx, e.y + e.h / 2 - cy);
          if (d < bd) { t = e; bd = d; }
        }
        if (!t) { if (!b.tapFire) input.release('fire'); return true; }
        b.shootAt(t.x + t.w / 2, t.y + t.h / 2, o);
        return false;
      }, o.max || 1800, `clear ${kinds}`);
      input.release('fire');
      b.step(1);
      return b;
    },
    // Hold position and fight until no enemy (of kinds) is within (dx, dy), or max steps.
    fight(o = {}) {
      b.stop();
      b.until(() => {
        input.release('sword');
        if (!b.foeNear(o.dx || 3, o.dy || 2, o.kinds)) return true;
        b.strikeNear(o.dx || 1.9, o.dy || 1.4, o.kinds);
        return false;
      }, o.max || 600, 'fight');
      input.release('sword');
      return b;
    },
    // Walk to tx and come to a stop there (small overshoot corrected).
    walk(tx, tol = 0.25) {
      for (let k = 0; k < 4; k++) {
        if (Math.abs(b.x - tx) <= tol) break;
        const dir = tx > b.x ? 'right' : 'left';
        input.hold(dir);
        b.until(() => (dir === 'right' ? b.x >= tx - 0.35 : b.x <= tx + 0.35), 2400, `walk ${tx}`);
        input.release(dir);
        b.until(() => Math.abs(world.player.vx) < 1 && b.ground, 240, 'stop');
      }
      return b;
    },
    // A scripted leap while holding `dir`: jump, then a list of air actions each triggered by a
    // condition, with pogo (enemies) and spike pogo active until landing.
    //   plan: [{ at: 'apex' | steps | (b)=>bool, do: 'jump' | 'slash:<deg>' | 'fire:<id>:<deg>' }]
    leap(dir, plan = [], o = {}) {
      const d = dir === 'left' ? -1 : 1;
      if (world.arsenal.sequence && world.player.grounded) {
        const op = plan.find(a => /^(fire|hold|hook):/.test(a.do));
        if (op) {
          const [w, x] = op.do.split(':'), id = w === 'hook' ? 'hook' : x;
          if (b.weapon() !== id) {
            b.stop().cycleTo(id);
            if (id !== 'hook') b.reload(id); // it may have come up empty: standing reloads it
            if (dir) input.hold(dir);
          }
        }
      }
      input.release(d > 0 ? 'left' : 'right');
      if (dir) input.hold(dir);
      input.release('jump'); input.hold('jump');
      b.step(1);
      let k = 0, t = 0, held = false;
      const due = a => (a.at === 'apex' ? world.player.vy >= 0 : typeof a.at === 'number' ? t >= a.at : a.at(b));
      b.until(() => {
        t++;
        input.release('sword');
        if (k < plan.length && due(plan[k])) {
          const [what, x, y] = plan[k].do.split(':');
          if (what === 'jump') { input.release('jump'); input.hold('jump'); }
          else if (what === 'release') input.release('jump');
          else if (what === 'slash') { b.aim(+x); input.hold('sword'); }
          else if (what === 'fire') { b.select(x); b.aim(+y); input.release('fire'); input.hold('fire'); }
          else if (what === 'hook') { const [c, r] = x.split(','); b.select('hook'); b.aim(b.angleTo(+c, +r)); input.release('fire'); input.hold('fire'); }
          else if (what === 'stop') input.release(dir);
          else if (what === 'go') { input.release(x === 'left' ? 'right' : 'left'); input.hold(x || dir); }
          else if (what === 'hold') { b.select(x); b.aim(+y); input.hold('fire'); held = true; }
          else if (what === 'unhold') { input.release('fire'); held = false; }
          else if (what === 'aim') b.aim(+x);
          else if (what === 'pop') b.popPod(+(x || 1.6));
          if (b.trace || b.landings) console.log(`   PLAN ${k} ${plan[k].do} ${b.state()}`);
          k++;
        } else if (!held) input.release('fire');
        if (o.pogo !== false) b.pogoStep(d, { ...(o.pogo || {}), jumpAt: 0 });
        if (o.spikes !== false) b.spikeStep(o.spikes || {});
        return o.end ? o.end(b) : t > 3 && world.player.grounded;
      }, o.max || 900, 'leap landing');
      input.release('jump'); input.release('fire'); input.release('sword');
      if (o.release) b.stop();
      return b;
    },
    // Hook to the anchor block at (c, r), slingshot over it and land on top (a perch). Landing
    // reloads; in sequence mode it is how a hook chain continues (the hook hands over to the next
    // weapon after every pull, so each pull needs a foothold to spend that weapon on).
    perch(c, r, dir = 'right') {
      return b.leap(dir, [
        { at: 'apex', do: `hook:${c},${r}` }, { at: 4, do: 'release' },
        { at: bb => bb.pulling() && bb.distTo(c, r) < 1.6, do: 'jump' },
        { at: bb => (dir === 'right' ? bb.x > c - 0.1 : bb.x < c + 1.1), do: 'stop' },
      ], { release: true, pogo: false });
    },
    // Vertical climb beside a platform: jump, double jump, sword straight up, then drift `dir`
    // once the feet are above `row` (the platform top).
    climb(dir, row, o = {}) {
      return b.leap(null, [{ at: 'apex', do: 'jump' }, { at: 'apex', do: `slash:${o.deg || -90}` }, { at: bb => bb.feet < row - (o.clear || 0.2), do: `go:${dir}` }], { release: true, ...o });
    },
    // Hold toward a side door until the room changes.
    leave(dir = 'right', max = 900) {
      const from = b.room;
      input.hold(dir);
      b.until(() => b.room !== from, max, `leave ${from} ${dir}`);
      input.release(dir);
      return b;
    },
    stop() { input.release('left'); input.release('right'); return b; },
    face(dir) { b.tap(dir > 0 ? 'right' : 'left'); return b; },

    // Vertical -----------------------------------------------------------------------------
    // Jump with the button held for n steps (variable height; ~40 steps = full height).
    jump(n = 40) { input.release('jump'); input.hold('jump'); b.step(n); input.release('jump'); return b; },
    // Press jump without waiting (hold continues until releaseJump / the next jump).
    jumpHold() { input.release('jump'); input.hold('jump'); b.step(1); return b; },
    land(max = 900) { b.until(() => b.ground, max, 'landing'); return b; },
    // Wait until falling (apex passed).
    apex(max = 600) { b.until(() => world.player.vy >= 0, max, 'apex'); return b; },
    // Wait until the feet are at or below tile row r (falling).
    fallTo(r, max = 900) { b.until(() => b.feet >= r, max, `fall to ${r}`); return b; },
    riseTo(r, max = 900) { b.until(() => b.feet <= r, max, `rise to ${r}`); return b; },
    reachX(tx, max = 900) { const d = tx > b.x ? 1 : -1; b.until(() => (d > 0 ? b.x >= tx : b.x <= tx), max, `reach x ${tx}`); return b; },

    // Attacks ------------------------------------------------------------------------------
    slash(deg) { b.aim(deg); b.tap('sword'); return b; },
    weapon() { const a = world.arsenal; return a.slots[a.index] ? a.slots[a.index].id : null; },
    // Select a weapon the way the player does: a slot key (manual / assisted). In sequence mode
    // slot keys do nothing, so the route must already be on that weapon (fails otherwise).
    select(id) {
      const a = world.arsenal, i = a.slots.findIndex(w => w.id === id);
      if (i < 0) b.fail(`weapon ${id} not owned`);
      if (a.index === i) return b;
      if (a.sequence) {
        if (!world.player.grounded) b.fail(`sequence mode: ${b.weapon()} is up in the air, route wants ${id}`);
        return b.cycleTo(id);
      }
      b.tap(`slot${i + 1}`);
      if (a.index !== i) b.fail(`could not select ${id}`);
      return b;
    },
    // Fire `id` at `deg` (one press). In sequence mode the weapon must be the one up.
    fire(id, deg, n = 1) {
      b.select(id);
      b.aim(deg);
      b.tap('fire', n);
      return b;
    },
    // Sequence mode: use the weapon that is up harmlessly (guns straight up, the hook into the
    // floor) so the loadout hands over toward `id`. One action per call, grounded only; returns
    // true once `id` is up. This is exactly what a sequence-mode player does to cycle.
    cycleStep(id) {
      const a = world.arsenal, cur = b.weapon(), p = world.player;
      if (cur === id) return true;
      if (b.tapFire || !p.grounded || p.ability) return false;
      if (cur === 'hook') { if (a.states.hook && a.states.hook.hook) return false; b.aim(90); }
      else { if (!b.loaded(cur)) return false; b.aim(-90); }
      input.release('fire'); input.hold('fire'); b.tapFire = cur === 'machinegun' ? 3 : 2;
      return false;
    },
    cycleTo(id, max = 1500) {
      if (!world.chapter.owned.has(id)) b.fail(`weapon ${id} not owned`);
      b.until(() => b.cycleStep(id), max, `cycle to ${id}`);
      b.step(1);
      return b;
    },
    dashReady(max = 300) { b.until(() => world.player.charges.sword >= 1 && world.sword.cooldown <= 0, max, 'dash charge'); return b; },
    loaded(id) { return !(world.player.charges[id] < 1) && !(world.arsenal.cd[id] > 0); },
    reload(id, max = 600) { b.until(() => b.loaded(id), max, `${id} reload`); return b; },
    // Angle (degrees) from the weapon pivot to the center of tile (c, r).
    angleTo(c, r) {
      const p = world.player, px = p.x + p.w / 2 + p.facing, py = p.y + 5;
      return Math.atan2((r + 0.5) * TILE - py, (c + 0.5) * TILE - px) * 180 / Math.PI;
    },
    fireAt(id, c, r) { return b.fire(id, b.angleTo(c, r)); },
    // Distance (tiles) from the player center to tile (c, r).
    distTo(c, r) { return Math.hypot(b.x - (c + 0.5), b.y - (r + 0.5)); },
    pulling() { return !!(world.player.ability && world.player.ability.kind === 'hookPull'); },
    holdFire(id, deg) { b.select(id); b.aim(deg); input.hold('fire'); return b; },
    releaseFire() { input.release('fire'); return b; },

    // Expectations --------------------------------------------------------------------------
    expectRoom(id, max = 600) { b.until(() => b.room === id && !(world.chapter.fade), max, `room ${id}`); b.note(`entered ${id}`); return b; },
    owns(id) { return world.chapter.owned.has(id); },
  };
  return b;
}
