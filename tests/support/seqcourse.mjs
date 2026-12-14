// M2 phase 7.5: the standardized switching course (sandbox station L) and a scripted player for it.
// Used by tests/engine/seqcourse.test.mjs and tools/bench/sequence.mjs.
//
// The scripted player is the same in every switching mode. At each obstacle it looks up which
// weapons can clear it (found by search from a fixed start, see probe()), then:
//   manual / assisted : uses the selected weapon if it is one of them, otherwise presses the slot
//                       key of the first one in loadout order that is loaded (a manual switch input);
//   sequence          : has to use the weapon the sequence gives. If that weapon cannot clear the
//                       obstacle it spends it on the spot (fires it straight up while standing),
//                       which is the only way to move a sequence on.
// If the weapon it wants is not loaded it stands and waits. All of this is a scripted model,
// not a human: it measures inputs, waiting and dead ends, not how the modes feel.
import { makeSim, resetStorage, arsenal, TILE } from './harness.mjs';
import { SANDBOX } from '../../js/levels/test-room.js';
import { ARSENAL } from '../../js/tuning.js';

const { BAYS } = SANDBOX;
const o = BAYS.L;
const px = col => col * TILE;

// Each obstacle: where you start (an approach platform), what counts as cleared.
export const OBSTACLES = [
  { id: 1, name: '12-tile step', kind: 'up', from: [o + 1, o + 12, 38], to: [o + 13, o + 22, 26], wall: o + 13 },
  { id: 2, name: '22-tile gap, 6 lower', kind: 'across', from: [o + 13, o + 22, 26], to: [o + 45, o + 52, 32] },
  { id: 3, name: '15-tile pit', kind: 'across', from: [o + 53, o + 60, 38], to: [o + 76, o + 80, 38] },
  { id: 4, name: '16-tile wall', kind: 'up', from: [o + 76, o + 80, 38], to: [o + 81, o + 90, 22], wall: o + 81 },
];

const onPlatform = (s, [c0, c1, row]) => {
  const p = s.p, cx = p.x + p.w / 2;
  return p.grounded && Math.abs(p.y + p.h - px(row)) < 1 && cx >= px(c0) && cx <= px(c1 + 1);
};
export const cleared = (s, ob) => onPlatform(s, ob.to);

// ---- techniques ---------------------------------------------------------------------------------
// A technique is a small timed script run from take-off: t is the step counted from the jump.
// Every weapon gets the same move vocabulary: jump, double jump, sword dash, one use of the weapon.
const SWORD = [null, -90, -60, -30, 0];
const ANGLES = [90, 105, 120, 135, 150, 165, 180];
const TIMES = [0, 10, 20, 40, 60, 90];
function grid(weapon, ob) {
  const out = [];
  const lip = { x: px(ob.to[0]) + 3, y: px(ob.to[2]) + 2 };
  const uses = {
    pistol: ANGLES.map(deg => ({ deg })),
    sniper: ANGLES.map(deg => ({ deg })),
    rpg: ANGLES.map(deg => ({ deg })),
    machinegun: ANGLES.map(deg => ({ deg, hold: true })),
    hook: [{ at: lip }, { at: { x: lip.x + 24, y: lip.y } }],
    none: [{}],
  }[weapon];
  for (const use of uses) for (const t of TIMES) for (const sw of SWORD) for (const dj of [null, 'before', 'after']) {
    if (weapon === 'none' && t !== 20) continue;
    out.push({ weapon, use, t, sword: sw, dj });
  }
  return out;
}

// Run-up / stance before the jump, then the technique. Returns once landed (or after maxSteps).
function perform(s, ob, tech, { maxSteps = 520, onStep } = {}) {
  const inp = s.input, p = s.p;
  if (ob.kind === 'across') {
    const edge = px(ob.from[1] + 1);
    inp.hold('right');
    s.until(sim => sim.p.x + sim.p.w >= edge - 1, 900, onStep);
  } else {
    inp.release('right');
  }
  inp.release('jump');
  inp.hold('jump');
  let used = false;
  const dash = deg => { s.aimDeg(deg); inp.tap('sword'); };
  const djAt = tech.dj === 'before' ? 40 : tech.dj === 'after' ? tech.t + 35 : -1;
  const swAt = tech.sword == null ? -1 : Math.max(tech.t, djAt) + 35;
  for (let t = 0; t < maxSteps; t++) {
    if (ob.kind === 'up' && t === 12) inp.hold('right');
    if (t === djAt) { inp.release('jump'); inp.hold('jump'); }
    if (t === tech.t && tech.weapon !== 'none') {
      used = true;
      if (tech.use.at) s.aim(tech.use.at.x - (p.x + p.w / 2), tech.use.at.y - (p.y + p.h / 2));
      else s.aimDeg(tech.use.deg);
      inp.tap('fire');
      if (tech.use.hold) inp.hold('fire');
    }
    if (tech.use?.hold && t > tech.t && (p.grounded || arsenal.isEmpty(p, arsenal.currentWeapon(s.world)))) inp.release('fire');
    if (t === swAt) dash(tech.sword);
    s.step(1, onStep);
    if (t > 12 && p.grounded && Math.abs(p.vy) < 1) break;
  }
  inp.release('fire');
  inp.release('jump');
  inp.release('right');
  return used;
}

// Walks to a column on the current platform and stands still there.
function walkTo(s, col, onStep) {
  const target = px(col) + TILE / 2;
  for (let i = 0; i < 600; i++) {
    const dx = target - (s.p.x + s.p.w / 2);
    if (Math.abs(dx) < 3) break;
    s.input.release(dx > 0 ? 'left' : 'right');
    s.input.hold(dx > 0 ? 'right' : 'left');
    s.step(1, onStep);
  }
  s.input.release('left');
  s.input.release('right');
  s.settle(120);
}

// Stance for each obstacle: across = run-up from the far end of the approach, up = 2 tiles from the wall.
function stance(s, ob, onStep) {
  walkTo(s, ob.kind === 'across' ? Math.max(ob.from[0], ob.from[1] - 6) : ob.wall - 2, onStep);
}

function freshAt(ob, weapon, shift = 0) {
  resetStorage();
  const s = makeSim('test');
  s.place(px(ob.from[0] + 2) + TILE / 2, px(ob.from[2]));
  s.settle();
  if (weapon !== 'none') s.select(weapon);
  stance(s, ob);
  s.p.x += shift;
  return s;
}

// Starts a technique must clear the obstacle from: the stance, and 4 px either side of it
// (a live run never stops on exactly the same pixel).
const SHIFTS = [0, -4, 4];
const works = (ob, tech) => SHIFTS.every(dx => {
  const s = freshAt(ob, tech.weapon, dx);
  perform(s, ob, tech);
  s.step(30);
  return cleared(s, ob);
});

// Which technique clears each obstacle, per weapon (first robust hit in grid order, or null).
export function probe(weapons = ['pistol', 'sniper', 'rpg', 'machinegun', 'hook', 'none']) {
  const table = {};
  for (const ob of OBSTACLES) {
    table[ob.id] = {};
    for (const w of weapons) table[ob.id][w] = grid(w, ob).find(tech => works(ob, tech)) || null;
  }
  return table;
}

export { grid, perform, stance, walkTo, freshAt };

// ---- the scripted run ---------------------------------------------------------------------------
let cachedTable = null;
export const answers = () => (cachedTable ||= probe());

// Hop to a column with a full jump (+ double jump), drifting after `delay` steps.
function hop(s, col, onStep, { dj = true, delay = 4 } = {}) {
  const target = px(col) + TILE / 2, inp = s.input;
  inp.release('jump');
  inp.hold('jump');
  for (let t = 0; t < 300; t++) {
    const dx = target - (s.p.x + s.p.w / 2);
    inp.release('left');
    inp.release('right');
    if (t > delay && Math.abs(dx) > 3) inp.hold(dx > 0 ? 'right' : 'left');
    if (dj && t === 30) { inp.release('jump'); inp.hold('jump'); }
    s.step(1, onStep);
    if (t > 10 && s.p.grounded) break;
  }
  for (const a of ['left', 'right', 'jump']) inp.release(a);
  s.settle(60);
}

const rowOf = s => (s.p.y + s.p.h) / TILE;
const colOf = s => (s.p.x + s.p.w / 2) / TILE;

// Back to an obstacle's approach platform after a miss (or after the previous obstacle).
function recover(s, ob, onStep) {
  if (ob.id === 2 && Math.abs(rowOf(s) - 26) > 0.1) {
    // Fell into gap 2: walk to the ladder and climb back onto the step.
    if (rowOf(s) > 37) { walkTo(s, o + 27, onStep); hop(s, o + 23.5, onStep); }
    if (Math.abs(rowOf(s) - 35) < 0.1) hop(s, o + 26.5, onStep);
    if (Math.abs(rowOf(s) - 32) < 0.1) hop(s, o + 23.5, onStep);
    if (Math.abs(rowOf(s) - 29) < 0.1) hop(s, o + 20, onStep, { delay: 45 });
  } else if (ob.id === 3 && rowOf(s) > 39) {
    walkTo(s, o + 62, onStep); // in the pit: climb out on the near side
    hop(s, o + 58, onStep, { dj: false, delay: 20 });
  } else if (ob.id === 3 && colOf(s) < o + 53) {
    walkTo(s, o + 57, onStep); // off the landing of gap 2, down to the pit approach
  }
}

const COUNTED = new Set(['jump', 'fire', 'sword', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5']);

// Runs the course in one switching mode. Options:
//   order   : loadout order (default: the game default)  mistake : botch the first try at gap 2
//   mgRule  : sequence MG rule, 'empty' (default) or 'release'
export function runCourse(mode, { order = null, mistake = false, mgRule = 'empty', maxTries = 6, debug = false } = {}) {
  const table = answers();
  resetStorage();
  if (order) globalThis.localStorage.setItem('jump.loadout', JSON.stringify(order));
  const savedRule = ARSENAL.sequenceMg;
  ARSENAL.sequenceMg = mgRule;
  const s = makeSim('test');
  const w = s.world, inp = s.input, a = w.arsenal;
  arsenal.setSwitchMode(w, mode);
  s.place(px(o + 3) + TILE / 2, px(38));
  s.settle();

  const m = {
    mode, order: a.slots.map(x => x.id), finished: false, time: 0, moving: 0, stops: 0,
    inputs: 0, switchInputs: 0, burns: 0, burnTime: 0, waits: 0, waitTime: 0, misses: 0,
    recoveryTime: null, options: [], used: [], surprises: 0, predictions: 0, trapped: false,
  };
  // Count real button presses (not held directions).
  const { hold, tap } = inp;
  inp.hold = act => { if (COUNTED.has(act) && !inp.down.has(act)) m.inputs++; hold.call(inp, act); };
  inp.tap = act => { if (COUNTED.has(act)) m.inputs++; if (act.startsWith('slot')) m.switchInputs++; tap.call(inp, act); };

  let still = 0, phase = null, manual = false, prevId = arsenal.currentWeapon(w)?.id, prevPred = arsenal.predictNext(w);
  const onStep = sim => {
    // Every switch the player did not ask for is checked against the next-weapon prediction
    // the HUD (mode C) showed on the frame before it.
    const now = arsenal.currentWeapon(w)?.id;
    if (now !== prevId && !manual) {
      m.predictions++;
      if (prevPred.weapon?.id !== now) {
        m.surprises++;
        if (debug) console.log('SURPRISE', prevId, '->', now, JSON.stringify({ kind: prevPred.kind, w: prevPred.weapon?.id }));
      }
    }
    manual = false;
    prevId = now;
    prevPred = arsenal.predictNext(w);
    const p = sim.p, moving = !p.grounded || Math.abs(p.vx) > 20;
    m.time += 1 / 120;
    if (moving) { m.moving += 1 / 120; still = 0; } else if (++still === 30) m.stops++;
    if (phase === 'wait') m.waitTime += 1 / 120;
    if (phase === 'burn') m.burnTime += 1 / 120;
  };
  const cur = () => arsenal.currentWeapon(w);
  const ready = id => {
    const x = a.slots.find(q => q.id === id);
    return x && arsenal.canFire(w, x) && !a.states.hook.hook;
  };
  const waitFor = id => {
    if (ready(id)) return true;
    m.waits++;
    phase = 'wait';
    const n = s.until(() => ready(id), 600, onStep);
    phase = null;
    return n >= 0;
  };
  let mistakeT = null, k = 0, tries = 0;
  const failed = OBSTACLES.map(() => new Set());
  while (k < OBSTACLES.length && !m.trapped) {
    const ob = OBSTACLES[k];
    if (cleared(s, ob)) {
      if (ob.id === 2 && mistakeT !== null && m.recoveryTime === null) m.recoveryTime = m.time - mistakeT;
      k++;
      continue;
    }
    // A miss can drop you back before an earlier obstacle: carry on from there.
    const back = OBSTACLES.findIndex((q, i) => i < k && onPlatform(s, q.from) && !onPlatform(s, ob.from));
    if (back >= 0) { k = back; continue; }
    if (tries++ >= maxTries * OBSTACLES.length) { m.trapped = true; break; }
    recover(s, ob, onStep);
    stance(s, ob, onStep);
    // Every mode waits for the sword dash to recharge (0.9 s on the ground) before a try.
    s.until(sim => sim.p.charges.sword >= sim.p.chargeMax.sword, 240, onStep);
    const works = id => !!table[ob.id][id];
    let pick;
    if (mode === 'sequence') {
      m.options.push(works(cur().id) ? 1 : 0);
      if (!works(cur().id)) {
        // Spend the weapon the sequence forces on us: fire it straight up from the ground.
        const id = cur().id;
        if (!waitFor(id)) { m.trapped = true; break; }
        m.burns++;
        phase = 'burn';
        s.aimDeg(-90);
        inp.tap('fire');
        if (id === 'machinegun' && mgRule === 'empty') {
          inp.hold('fire');
          s.until(() => arsenal.isEmpty(s.p, cur()) || cur().id !== id, 600, onStep);
          inp.release('fire');
        }
        s.step(2, onStep);
        s.until(() => !a.states.hook.hook, 240, onStep);
        phase = null;
        s.step(6, onStep);
        tries--;
        if (m.burns > 30) m.trapped = true;
        continue;
      }
      pick = cur().id;
    } else {
      // After a miss, try something else first (a weapon that has not failed here yet).
      const all = a.slots.map(x => x.id).filter(works);
      m.options.push(all.length);
      if (!all.length) { m.trapped = true; break; }
      const fresh = all.filter(id => !failed[k].has(id));
      const usable = fresh.length ? fresh : all;
      const c = cur().id;
      pick = usable.includes(c) && ready(c) ? c : usable.find(ready) || (usable.includes(c) ? c : usable[0]);
      if (pick !== cur().id) { manual = true; inp.tap(`slot${a.slots.findIndex(x => x.id === pick) + 1}`); s.step(1, onStep); }
    }
    if (!waitFor(pick)) { m.trapped = true; break; }
    m.used.push(`${ob.id}:${pick}`);
    let tech = table[ob.id][pick];
    if (mistake && ob.id === 2 && mistakeT === null) {
      // The scripted mistake: the weapon goes straight up instead of down (same for every weapon).
      mistakeT = m.time;
      tech = { weapon: pick, use: { deg: -90, hold: tech.use.hold }, t: 20, sword: null, dj: null };
    }
    const p0 = debug && { col: +(colOf(s) - o).toFixed(2), row: +rowOf(s).toFixed(2), charges: { ...s.p.charges } };
    perform(s, ob, tech, { onStep });
    s.step(20, onStep);
    if (debug) console.log('ob', ob.id, pick, JSON.stringify(p0), '->', (colOf(s) - o).toFixed(2), rowOf(s).toFixed(2), cleared(s, ob));
    if (!cleared(s, ob)) { m.misses++; failed[k].add(pick); }
  }
  m.finished = !m.trapped && cleared(s, OBSTACLES[3]);
  m.stats = { ...w.stats };
  m.moving /= m.time;
  ARSENAL.sequenceMg = savedRule;
  arsenal.setSwitchMode(w, 'assisted'); // ends the session-only sequence experiment
  resetStorage();
  return m;
}
