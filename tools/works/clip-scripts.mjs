// Scripted-input runs for the Works gameplay clips (tools/works/record.mjs). Each entry is a
// recordWorks() spec (tools/works/replay.mjs): a start (fresh New Game, or a developer room entry
// with a grant) and a script that only holds / taps actions and sets the aim, reading the world for
// feedback like a player would (positions, cooldowns, the boss's tells). Nothing is teleported and
// no game state is written. Every script checks its own outcome and throws if it was not reached.
import { counterweightBot, registrarBot } from './boss-bots.mjs';

const T = 16;

export function driver(sim, api) {
  const p = sim.p, I = sim.input, w = sim.world;
  const D = {
    sim, api, p, w,
    col: () => (p.x + p.w / 2) / T,
    feet: () => (p.y + p.h) / T,
    run: () => w.works,
    wait(n) { sim.step(n); },
    tap(a, n = 1) { I.tap(a); sim.step(n); },
    hold(a) { I.hold(a); },
    release(a) { I.release(a); },
    aimAt(x, y) { const pv = { x: p.x + p.w / 2 + p.facing, y: p.y + 6 }; sim.aim(x - pv.x, y - pv.y); },
    until(pred, max, label, each) {
      for (let i = 0; i < max; i++) { if (pred()) return i; if (each) each(); sim.step(1); }
      throw new Error(`timeout: ${label}`);
    },
    // Walk toward a column: hold the direction, jump when blocked, double jump at the apex.
    // opts.until(): stop early; opts.each(): extra per-step actions (sword, ...).
    walk(target, { tol = 0.4, max = 2400, until = null, each = null, label = `walk to ${target}` } = {}) {
      let st = 'walk', t = 0, lastX = p.x, stuck = 0, dir = 0;
      for (let i = 0; i < max; i++) {
        if (until && until()) break;
        const c = D.col(), d = target - c;
        if (!until && Math.abs(d) < tol && p.grounded) break;
        let want = Math.abs(d) < tol ? 0 : Math.sign(d);
        if (st === 'back') { want = -Math.sign(d); if (++t > 34) { st = 'run'; t = 0; } }
        if (want !== dir) { I.release('left'); I.release('right'); if (want) I.hold(want < 0 ? 'left' : 'right'); dir = want; }
        stuck = Math.abs(p.x - lastX) < 0.2 && want ? stuck + 1 : 0;
        lastX = p.x;
        if (each && each()) { /* handled */ }
        else if (st === 'walk' && p.grounded && stuck > 6) { st = 'back'; t = 0; } // a run-up: back off two tiles
        else if (st === 'run') { I.hold('jump'); st = 'up'; t = 0; }
        // Double jump near the apex, clear of the wall (pressed against a wall it would be a wall kick).
        else if (st === 'up') { t++; if (t > 10 && p.vy > -60 && (!(p.touchL || p.touchR) || p.vy > 0)) { I.release('jump'); st = 'dbl'; t = 0; } }
        else if (st === 'dbl') { I.hold('jump'); t++; if (t > 14) { I.release('jump'); st = 'air'; } }
        else if (st === 'air' && p.grounded) st = 'walk';
        sim.step(1);
        if (i === max - 1) throw new Error(`timeout: ${label} (at ${D.col().toFixed(1)}, room ${w.works.roomId})`);
      }
      I.release('left'); I.release('right'); I.release('jump');
    },
    jump(n = 10) { I.hold('jump'); sim.step(n); I.release('jump'); },
    // A full jump then a double jump at the apex.
    doubleJump() {
      I.hold('jump'); sim.step(2);
      D.until(() => p.vy > -40, 60, 'apex'); I.release('jump'); sim.step(1);
      I.hold('jump'); sim.step(14); I.release('jump');
    },
  };
  return D;
}

const expect = (ok, msg) => { if (!ok) throw new Error(`clip outcome not reached: ${msg}`); };

export const CLIPS = {
  // A1: wake, walk right, hop the stair block (jump + double jump), cut the cracked wall with the
  // sword dash, through the door into A2.
  'a1-sword-intro': {
    title: 'A1 Wake Cradle: first steps, double jump, the sword cuts the cracked wall, on to A2',
    start: {},
    script(sim, api) {
      const D = driver(sim, api), w = D.w;
      D.wait(90);
      D.walk(99, {
        until: () => D.run().roomId !== 'A1', label: 'A1 -> A2',
        each: () => {
          if (D.col() > 20.5 && w.level.cracked.some(x => !x.broken) && w.sword.cooldown <= 0) { sim.aim(1, 0.15); sim.input.tap('sword'); return true; }
          return false;
        },
      });
      api.mark('a2');
      D.walk(D.col() + 6, { label: 'into A2' });
      D.wait(60);
      expect(D.run().roomId === 'A2', 'reached A2');
    },
  },
  // A5: in from A6, hop the block, take the pistol, then climb with it: jump, double jump, shots
  // straight down mid-air; on to the A7 door.
  'a5-pistol': {
    title: 'A5 Proving Lane: the pistol found, then used to climb (shots straight down mid-jump)',
    start: { room: 'A5', key: 'A6' },
    script(sim, api) {
      const D = driver(sim, api), run = D.run();
      D.wait(40);
      D.walk(27, { label: 'to the pistol' });
      D.until(() => run.guns.has('pistol'), 120, 'pistol pickup');
      api.mark('pistol');
      D.wait(150);
      // Demonstration: plain jump, then jump + pistol shots down.
      D.walk(31, { label: 'clear floor' });
      D.wait(30);
      D.doubleJump(); D.until(() => sim.p.grounded, 240, 'land'); D.wait(40);
      api.mark('climb');
      const y0 = sim.p.y;
      let top = y0;
      sim.input.hold('jump'); sim.step(2);
      D.until(() => sim.p.vy > -60, 60, 'apex 1'); sim.input.release('jump');
      sim.aim(0, 1);
      for (let k = 0; k < 4; k++) {
        D.until(() => sim.world.arsenal.cooldown <= 0 && sim.p.vy > -40, 120, 'pistol ready');
        sim.input.tap('fire'); sim.step(1);
        D.until(() => { top = Math.min(top, sim.p.y); return sim.p.vy > -30; }, 120, 'rise');
      }
      D.until(() => sim.p.grounded, 300, 'land after climb');
      expect(y0 - top > 4 * T, `pistol climb gained ${((y0 - top) / T).toFixed(1)} tiles`);
      api.mark('landed');
      D.wait(30);
      D.walk(99, { until: () => D.run().roomId !== 'A5', label: 'A5 -> A7' });
      D.wait(60);
    },
  },
};

// Hook: in from C2 below, take the Hook from its cradle, practise a latch straight up to the anchor
// over the planks, then cross the spike pit: jump left off the pillar, latch the far anchor (8,5),
// slingshot out of the pull, land and leave through the left door into C4.
CLIPS['c3-hook'] = {
  title: 'C3 Hook Cradle: the Hook taken, a practice latch, then the spike pit crossed (latch, slingshot) into C4',
  start: { room: 'C3', key: 'C2' },
  script(sim, api) {
    const D = driver(sim, api), run = D.run(), p = sim.p, H = run.hook, I = sim.input;
    D.wait(40);
    D.walk(25, { label: 'to the hook', until: () => run.hook.owned });
    api.mark('hook');
    D.wait(200);
    // Practice: straight up to the anchor at (24,6), let go, land.
    D.walk(24.3, { tol: 0.3, label: 'under the anchor' });
    D.wait(20);
    I.hold('jump'); sim.step(6);
    D.aimAt(24 * T + 8, 6 * T + 8); I.tap('release'); sim.step(1);
    D.until(() => H.st.hook && H.st.hook.state === 'latched', 120, 'practice latch');
    I.release('jump');
    D.until(() => !H.st.pull, 240, 'pull arrives');
    D.wait(40);
    I.tap('release'); sim.step(1);
    D.until(() => p.grounded, 240, 'land after practice');
    api.mark('practised');
    D.wait(60);
    // Crossing.
    D.walk(20.1, { tol: 0.3, label: 'to the pillar' });
    D.wait(30);
    api.mark('crossing');
    I.hold('left'); I.hold('jump'); sim.step(8);
    D.aimAt(8 * T + 8, 5 * T + 8); I.tap('release'); sim.step(1);
    D.until(() => H.st.hook && H.st.hook.state === 'latched', 120, 'crossing latch');
    I.release('jump');
    sim.step(20);
    I.tap('jump'); sim.step(1); I.hold('jump'); sim.step(8); I.release('jump'); // slingshot
    D.until(() => run.roomId !== 'C3' || (run.fade && run.fade.kind === 'hazard'), 600, 'crossing');
    I.release('left');
    expect(run.roomId === 'C4', 'crossed into C4');
    D.walk(D.col() - 3, { label: 'into C4' });
    D.wait(60);
  },
};

// Hazard return: drop into A8 from A6, cut the cracked wall, step off the ledge onto the spike
// bed. No HP is lost: a short freeze, then back on the last stable foothold (the ledge).
CLIPS['a8-hazard-return'] = {
  title: 'A8 Sealed Bin: a fall onto the spike bed returns the hero to the last stable foothold, no HP lost',
  start: { room: 'A8', key: 'A6' },
  script(sim, api) {
    const D = driver(sim, api), run = D.run(), w = D.w;
    D.wait(40);
    D.walk(52.5, { label: 'off the plank' });
    D.wait(20);
    D.walk(46, {
      label: 'to the cracked wall', until: () => !w.level.cracked.some(x => !x.broken) && D.col() < 46.5,
      each: () => {
        if (D.col() < 47.5 && w.level.cracked.some(x => !x.broken) && w.sword.cooldown <= 0) { sim.aim(-1, 0.1); sim.input.tap('sword'); return true; }
        return false;
      },
    });
    D.wait(30);
    const hp = run.hp;
    api.mark('step-off');
    D.walk(38, { until: () => !!run.fade, label: 'off the ledge' });
    expect(run.fade && run.fade.kind === 'hazard', 'hazard');
    D.until(() => !run.fade, 240, 'hazard return');
    api.mark('returned');
    expect(run.hp === hp && run.deaths === 0, 'no HP lost');
    D.wait(120);
  },
};

// Death -> rest: in A4 from A3, rest at the bench (the rest menu, then Rise), go back into A3 and
// stand in the eye's line of fire without striking back. Three hits: the death fade, then the hero
// wakes at the A4 rest with full HP.
CLIPS['a4-death-rest'] = {
  title: 'A4 / A3: rest at the bench, three hits from the eye in A3, death, back at the A4 rest with full HP',
  start: { room: 'A4', key: 'A3' },
  script(sim, api) {
    const D = driver(sim, api), run = D.run(), I = sim.input;
    D.wait(30);
    const r = run.props.rests[0];
    D.walk(r.x / T, { tol: 0.35, label: 'to the rest' });
    D.wait(10);
    I.tap('interact'); sim.step(1);
    expect(run.ui && run.ui.kind === 'rest', 'rest menu');
    api.mark('rest');
    D.wait(150);
    I.tap('back'); sim.step(1);
    D.until(() => !run.ui, 60, 'rise');
    D.wait(30);
    D.walk(-5, { until: () => run.roomId === 'A3', label: 'A4 -> A3' });
    D.wait(10);
    D.walk(21, { label: 'onto the ledge' });
    api.mark('exposed');
    const d0 = run.deaths;
    D.until(() => run.deaths > d0, 120 * 30, 'death', () => {
      // Edge toward the eye whenever no shot is landing; never strike back.
      const eye = sim.world.enemies.filter(e => !e.dead && e.kind === 'wk_eye').sort((a, b) => a.x - b.x)[0];
      const c = D.col();
      const goal = eye ? Math.max(17, eye.x / T + 7) : 17;
      I.release('left'); I.release('right');
      if (sim.p.grounded && Math.abs(goal - c) > 0.5) I.hold(goal < c ? 'left' : 'right');
    });
    I.release('left'); I.release('right');
    D.until(() => !run.fade, 600, 'death fade');
    expect(run.roomId === 'A4' && run.hp === run.maxHp, `woke at the A4 rest (room ${run.roomId}, hp ${run.hp})`);
    api.mark('woke');
    D.wait(150);
  },
};

// Boss fights won by the test bots (tests/works-bosses.test.mjs), from a developer entry.
function bossClip(room, name, mk, title) {
  return {
    title, start: { room },
    script(sim, api) {
      const bot = mk(sim), run = api.run();
      for (let i = 0; i < 400 * 120 && !run.flags.has(`boss:${name}`); i++) { bot(); sim.step(1); }
      expect(run.flags.has(`boss:${name}`), `${name} defeated`);
      sim.input.down.clear();
      sim.step(300);
    },
  };
}
CLIPS['b6-counterweight'] = bossClip('B6', 'counterweight', counterweightBot, 'B6 Counterweight Pit: the Counterweight beaten (jump the sweep, bat the rivets back, strike the opened core)');
CLIPS['c8-registrar'] = bossClip('C8', 'registrar', registrarBot, 'C8 Registrar Hall: the Registrar beaten through all three phases (curtain gaps, safe tiers, returned faces, the core)');
