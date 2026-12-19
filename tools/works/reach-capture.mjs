// Trajectory capture for the reachability analyzer (tools/works/reach.mjs).
//
// Every movement family is played ONCE with the real simulation (js/game.js stepGame through
// ./headless.mjs, ScriptInput only: hold / release / tap actions and an aim vector) in an
// open test level, and the player's box is recorded per fixed step. The analyzer then sweeps
// those recorded boxes through each room's tiles. Nothing here is a model of the physics: the
// numbers are what the game produced.
//
// The capture level is empty except for the few tiles a family needs (the floor tile it starts
// on, the wall tile it kicks off, a hook target, a rocket's floor). Those tiles are recorded as
// requirements, so a trajectory is only used in a room where the same tiles are solid.
import { makeSim, defineLevel, arsenal as ARS, playerMod } from './headless.mjs';
import { MOVE } from '../../js/config.js';
import { SWORD } from '../../js/tuning.js';

// The disk cache is Node's; the Room editor's way-back worker captures in the browser.
const node = typeof process !== 'undefined' && !!process.versions?.node;
const { createHash } = node ? await import('node:crypto') : {};
const { readFileSync, existsSync, mkdirSync, writeFileSync, renameSync, readdirSync, statSync, rmSync } = node ? await import('node:fs') : {};
const { fileURLToPath } = node ? await import('node:url') : {};
const ROOT = node ? fileURLToPath(new URL('../..', import.meta.url)) : '';
export const T = 16;
export const MAX_STEPS = 600;          // 5 s: covers a fall through the tallest room (119 rows)
const SC = 100, SR = 150;               // capture start: node cell (SC, SR-1), feet on row SR's top
const COLS = 200, ROWS = 320;

// Consumable / tool bits used on a trajectory (also the edge requirements).
export const B = {
  DJ: 1, DASH: 2, PISTOL: 4, RPG: 8, SNIPER: 16, MG: 32, HOOK: 64, WJ: 128, POGO: 256,
};
export const ITEM_BITS = B.PISTOL | B.RPG | B.SNIPER | B.MG | B.HOOK;
export const ITEM_OF_BIT = { [B.PISTOL]: 'pistol', [B.RPG]: 'rpg', [B.SNIPER]: 'sniper', [B.MG]: 'machinegun', [B.HOOK]: 'hook' };
export const BIT_OF_ITEM = Object.fromEntries(Object.entries(ITEM_OF_BIT).map(([b, i]) => [i, +b]));

defineLevel('reachcap', { cols: COLS, rows: ROWS, solids: [], spawn: { x: SC * T + 8, bottom: SR * T } });

// --- families -----------------------------------------------------------------------------
// Families are written for rightward travel (or no travel); the analyzer mirrors them.
// plan: [[trigger, action], ...] run in order. Triggers: step number (from start), '+k' (k
// steps after the previous action), 'apex' (vy >= 0, 2+ steps after the previous action),
// 'vy>=V', 'dashEnd', 'near:PX' (hook pulling, closer than PX to the hook), 'arrive' (pull over).
// Actions: jump / unjump / R / L / N / dash:DEG / fire:ID:DEG / hold:ID:DEG / unfire / hook.
const fams = [];
const fam = (kind, name, plan, o = {}) => fams.push({ kind, name, plan, ...o });

function groundFamilies() {
  const pats = [
    ['R', [[0, 'R']]], ['N', []],
    ...[6, 14, 24, 36].map(k => [`R${k}-`, [[0, 'R'], [k, 'N']]]),
    ...[6, 14, 24, 36, 50].map(k => [`-${k}R`, [[k, 'R']]]),
  ];
  const merge = (...lists) => lists.flat().map((a, i) => [a, i]).sort((x, y) => (typeof x[0][0] === 'number' && typeof y[0][0] === 'number' ? x[0][0] - y[0][0] || x[1] - y[1] : x[1] - y[1])).map(a => a[0]);
  // single jumps: hold H steps
  for (const H of [2, 6, 12, 20, 40]) for (const [pn, pp] of pats) {
    fam('ground', `jump${H}.${pn}`, merge([[0, 'jump'], [H, 'unjump']], pp));
  }
  // double jumps
  const djPats = [['R', 0, 'R', null], ['N', 0, null, null], ['-djR', 1, null, 'R'], ['Rdj-', 1, 'R', 'N'], ['-dj20R', 20, null, 'R'], ['Rdj20-', 20, 'R', 'N']];
  for (const H1 of [40, 12]) for (const when of ['vy>=-80', 'apex', 'apex+12', 'apex+30']) for (const H2 of [40, 10]) for (const [pn, k, d0, d1] of djPats) {
    const plan = [[0, 'jump']];
    if (d0) plan.push([0, d0]);
    plan.push([H1, 'unjump']);
    const [trig, extra] = when.split('+');
    plan.push([trig, 'jump']);
    if (extra) plan.splice(plan.length - 1, 0, ['+' + extra, 'N0']); // placeholder: wait
    plan.push([`+${H2}`, 'unjump']);
    if (d1) plan.splice(plan.length - 1 - (k > 1 ? 0 : 0), 0, [`+${k > 1 ? k : 0}`, d1]);
    fam('ground', `dj${H1}.${when}.${H2}.${pn}`, plan);
  }
  // sword dash from the ground, then optional double jump
  for (const th of [-90, -67, -45, -22, 0]) for (const d of ['R', 'N']) {
    const base = [[0, `dash:${th}`], ...(d === 'R' ? [[0, 'R']] : [])];
    fam('ground', `gdash${th}.${d}`, base);
    fam('ground', `gdash${th}.dj@end.${d}`, [...base, ['dashEnd', 'jump'], ['+40', 'unjump']]);
    fam('ground', `gdash${th}.dj@apex.${d}`, [...base, ['dashEnd', 'N0'], ['apex', 'jump'], ['+40', 'unjump']]);
  }
  // jump + dash (+ double jump after)
  for (const when of ['vy>=-120', 'apex', 'apex+15']) for (const th of [-90, -67, -45, -22, 0, 22, 45]) for (const after of ['none', 'dj@end', 'dj@apex']) for (const d of ['R', 'N']) {
    const [trig, extra] = when.split('+');
    const plan = [[0, 'jump'], ...(d === 'R' ? [[0, 'R']] : []), [trig, 'unjump']];
    if (extra) plan.push(['+' + extra, 'N0']);
    plan.push(['+0', `dash:${th}`]);
    if (after === 'dj@end') plan.push(['dashEnd', 'jump'], ['+40', 'unjump']);
    if (after === 'dj@apex') plan.push(['dashEnd', 'N0'], ['apex', 'jump'], ['+40', 'unjump']);
    if (d === 'N' && th === -90 && after === 'none' && when !== 'apex') continue;
    fam('ground', `jdash.${when}.${th}.${after}.${d}`, plan);
  }
  // jump + double jump + dash
  for (const when of ['vy>=-120', 'apex', 'apex+15']) for (const th of [-90, -67, -45, -22, 0, 22]) for (const d of ['R', 'N']) {
    const [trig, extra] = when.split('+');
    const plan = [[0, 'jump'], ...(d === 'R' ? [[0, 'R']] : []), ['apex', 'unjump'], ['+0', 'jump'], ['+3', 'N0'], [trig, 'unjump']];
    if (extra) plan.push(['+' + extra, 'N0']);
    plan.push(['+0', `dash:${th}`]);
    fam('ground', `jdjdash.${when}.${th}.${d}`, plan);
  }
}

function gunFamilies() {
  // pistol (recoil opposite the aim: aim down / down-left to be pushed up / up-right)
  for (const phi of [90, 135]) for (const f of ['none', 'dj', 'djdash-90', 'djdash-45', 'djdash0']) for (const d of ['R', 'N']) {
    const plan = [[0, `fire:pistol:${phi}`], ...(d === 'R' ? [[0, 'R']] : [])];
    if (f !== 'none') plan.push(['apex', 'jump'], ['+3', 'N0']);
    if (f.startsWith('djdash')) plan.push(['apex', `dash:${f.slice(6)}`]);
    fam('ground', `gpistol${phi}.${f}.${d}`, plan, { items: B.PISTOL });
  }
  for (const when of ['apex', 'vy>=-120']) for (const phi of [90, 112, 135, 157, 180]) for (const f of ['none', 'dj', 'djdash-90', 'djdash-45', 'djdash0', 'dash-90', 'dash-45', 'dash0']) for (const d of ['R', 'N']) {
    if (d === 'N' && phi > 135) continue;
    const plan = [[0, 'jump'], ...(d === 'R' ? [[0, 'R']] : []), [when, 'unjump'], ['+0', `fire:pistol:${phi}`]];
    if (f.startsWith('dj')) plan.push(['apex', 'jump'], ['+3', 'N0']);
    if (f.includes('dash')) plan.push(['apex', `dash:${f.split('dash')[1]}`]);
    fam('ground', `jpistol.${when}.${phi}.${f}.${d}`, plan, { items: B.PISTOL });
  }
  for (const phi of [90, 135, 180]) for (const th of [null, -90, -45, 0]) for (const d of ['R', 'N']) {
    const plan = [[0, 'jump'], ...(d === 'R' ? [[0, 'R']] : []), ['apex', 'unjump'], ['+0', 'jump'], ['+3', 'N0'], ['apex', `fire:pistol:${phi}`]];
    if (th !== null) plan.push(['apex', `dash:${th}`]);
    fam('ground', `jdjpistol.${phi}.${th}.${d}`, plan, { items: B.PISTOL });
  }
  // RPG floor blasts (the rocket must meet a floor: requirement recorded by the capture)
  for (const phi of [90, 105, 120]) for (const when of [null, 2, 6]) for (const f of ['none', 'dj', 'djdash-90', 'djdash-45', 'djdash0']) for (const d of ['R', 'N']) {
    const plan = when === null ? [[0, `fire:rpg:${phi}`]] : [[0, 'jump'], [when, `fire:rpg:${phi}`], ['+0', 'unjump']];
    if (d === 'R') plan.splice(1, 0, [0, 'R']);
    if (f !== 'none') plan.push(['+8', 'N0'], ['apex', 'jump'], ['+3', 'N0']);
    if (f.startsWith('djdash')) plan.push(['apex', `dash:${f.slice(6)}`]);
    fam('ground', `rpg${phi}.${when}.${f}.${d}`, plan, { items: B.RPG, rpgFloor: true });
  }
  // machine gun: hold the trigger in the air (push / slow fall)
  for (const when of ['vy>=-120', 'apex']) for (const phi of [180, 135, 90]) for (const dj of [false, true]) {
    const plan = [[0, 'jump'], [0, 'R'], [when, 'unjump']];
    if (dj) plan.push(['+0', 'jump'], ['+3', 'N0'], ['apex', 'unjump']);
    plan.push(['+0', `hold:machinegun:${phi}`]);
    fam('ground', `mg.${when}.${phi}.${dj}`, plan, { items: B.MG });
  }
  // sniper: a long shove opposite a flat shot
  for (const when of ['apex', 'vy>=-120']) for (const phi of [180, 160, 135]) for (const f of ['none', 'dj', 'dash0', 'dash-22']) {
    const plan = [[0, 'jump'], [0, 'R'], [when, 'unjump'], ['+0', `fire:sniper:${phi}`]];
    if (f === 'dj') plan.push(['+10', 'N0'], ['apex', 'jump']);
    if (f.startsWith('dash')) plan.push(['+10', `dash:${f.slice(4)}`]);
    fam('ground', `sniper.${when}.${phi}.${f}`, plan, { items: B.SNIPER });
  }
}

function hookFamilies() {
  const R = 290;
  for (const start of ['ground', 'apex']) for (let dr = -19; dr <= (start === 'ground' ? 0 : 4); dr++) for (let dc = 0; dc <= 19; dc++) {
    if (Math.hypot(dc * T, dr * T + (start === 'ground' ? 9 : 50)) > R) continue;
    if (dc === 0 && dr >= -1) continue;
    if (start === 'ground' && dr === 1) continue;
    for (const v of ['ride', 'ride.N', 'sling2', 'sling2.dj', 'sling5']) {
      const plan = start === 'ground' ? [] : [[0, 'jump'], ['apex', 'unjump']];
      plan.push([start === 'ground' ? 0 : '+0', 'hook']);
      const toward = dc > 0 ? 'R' : 'N';
      if (v === 'ride') plan.push(['arrive', toward]);
      else if (v === 'ride.N') { if (dc === 0) continue; plan.push(['arrive', 'N']); }
      else {
        plan.push([`near:${v.startsWith('sling5') ? 80 : 40}`, 'jump'], ['+0', toward], ['+20', 'unjump']);
        if (v.endsWith('.dj')) plan.push(['apex', 'jump'], ['+40', 'unjump']);
      }
      fam('ground', `hook.${start}.${dc},${dr}.${v}`, plan, { items: B.HOOK, target: [dc, dr] });
    }
  }
}

function otherFamilies() {
  // walk-off: the body has just left a ledge to the right, running
  for (const d of ['R', 'N', 'R10-']) {
    const pp = d === 'R' ? [[0, 'R']] : d === 'N' ? [] : [[0, 'R'], [10, 'N']];
    fam('walkoff', `walk.${d}`, pp);
    for (const k of [14, 30, 50]) fam('walkoff', `walk.${d}.dj${k}`, [...pp, [k, 'jump'], ['+40', 'unjump']].sort((a, b) => a[0] - b[0] || 0));
    for (const th of [-45, 0, -90]) fam('walkoff', `walk.${d}.dash${th}`, [...pp, [12, `dash:${th}`]].sort((a, b) => a[0] - b[0] || 0));
  }
  // wall: flush against a wall on the RIGHT, airborne, vy = 0 (away = left)
  const away = 'L', tow = 'R';
  const wp = [['away', [[0, away]]], ['N', []], ...[17, 25, 35].map(k => [`tow${k}`, [[k, tow]]]), ...[20, 40].map(k => [`away${k}-`, [[0, away], [k, 'N']]])];
  for (const [pn, pp] of wp) fam('wall', `wj.${pn}`, [[0, 'jump'], ...pp, [40, 'unjump']].sort((a, b) => a[0] - b[0]), { wj: true });
  for (const when of ['apex', 'apex+10', 'vy>=-80']) for (const [pn, pp] of [['away', [[0, away]]], ['tow17', [[17, tow]]], ['N', []]]) {
    const [trig, extra] = when.split('+');
    const plan = [[0, 'jump'], ...pp, [17, 'unjump']].sort((a, b) => a[0] - b[0]);
    if (extra) plan.push([trig, 'N0'], ['+' + extra, 'jump']); else plan.push([trig, 'jump']);
    plan.push(['+40', 'unjump']);
    fam('wall', `wj.dj.${when}.${pn}`, plan, { wj: true });
  }
  for (const when of ['apex', 5]) for (const th of [-90, -135, -45]) for (const [pn, pp] of [['away', [[0, away]]], ['tow', [[17, tow]]]]) {
    const plan = [[0, 'jump'], ...pp, [17, 'unjump']].sort((a, b) => a[0] - b[0]);
    plan.push([when, `dash:${th}`]);
    if (when === 5) plan.sort((a, b) => (typeof a[0] === 'number' ? a[0] : 99) - (typeof b[0] === 'number' ? b[0] : 99));
    fam('wall', `wj.dash.${when}.${th}.${pn}`, plan, { wj: true });
  }
  for (const th of [-90, -135]) for (const [pn, pp] of [['away', [[0, away]]], ['tow', [[17, tow]]]]) {
    fam('wall', `wj.dj.dash.${th}.${pn}`, [[0, 'jump'], ...pp, [17, 'unjump'], ['apex', 'jump'], ['+3', 'N0'], ['apex', `dash:${th}`]].sort((a, b) => (typeof a[0] === 'number' && typeof b[0] === 'number' ? a[0] - b[0] : 0)), { wj: true });
  }
  fam('wall', 'release.away', [[0, away]]);
  fam('wall', 'release.N', []);
  // pogo bounce (a downward slash met spikes or a foe): air refreshed, vy = -pogoV
  // drop: airborne at rest vertically (after bumping a ceiling), same options
  for (const kind of ['pogo', 'drop']) for (const vx0 of [0, 110]) for (const d of ['R', 'N']) {
    const pp = d === 'R' ? [[0, 'R']] : [];
    fam(kind, `${kind}${vx0}.${d}`, pp, { vx0 });
    for (const when of ['apex', 'vy>=-80']) fam(kind, `${kind}${vx0}.${d}.dj.${when}`, [...pp, [when, 'jump'], ['+40', 'unjump']], { vx0 });
    for (const th of [-90, -45, -22, 0]) fam(kind, `${kind}${vx0}.${d}.dash${th}`, [...pp, ['apex', `dash:${th}`]], { vx0 });
    for (const th of [-90, -45, 0]) fam(kind, `${kind}${vx0}.${d}.djdash${th}`, [...pp, ['apex', 'jump'], ['+3', 'N0'], ['apex', `dash:${th}`]], { vx0 });
  }
}

groundFamilies();
// running starts (a run-up of a few px reaches full speed): the rightward ground families again
for (const f of fams.slice()) if (f.kind === 'ground' && /^(jump|dj|jdash|gdash)/.test(f.name) && f.plan.some(([t, a]) => t === 0 && a === 'R')) fam('run', 'run.' + f.name, f.plan);
gunFamilies();
hookFamilies();
otherFamilies();
export const FAMILIES = fams;

// --- capture --------------------------------------------------------------------------------
function cellSolid(level, c, r) { return level.isSolidTile(c, r); }

function setupSim() {
  const sim = makeSim('reachcap');
  ARS.setSwitchMode(sim.world, 'manual', { save: false });
  return sim;
}

let SIM = null, SIMSTEP = 0;
function resetFor(f) {
  if (!SIM) SIM = setupSim();
  const s = SIM, w = s.world, p = w.player, L = w.level;
  L.solid.fill(0);
  const solids = [];
  const put = (c, r) => { L.solid[r * L.cols + c] = 1; solids.push([c, r]); };
  for (const a of ['left', 'right', 'jump', 'sword', 'fire']) s.input.release(a);
  s.input.endStep();
  playerMod.resetPlayer(p, { x: SC * T + 8, bottom: SR * T });
  ARS.resetArsenal(w);
  w.sword.cooldown = 0; w.sword.bufferT = 0; w.sword.slash = null; w.sword.dash = null;
  w.hostiles = []; w.enemies = []; w.hitstop = 0; w.latched.clear(); w.lastBlast = null;
  p.aim = { x: 1, y: 0 };
  p.facing = 1;
  let ox = 0;
  if (f.kind === 'ground' || f.kind === 'run') {
    put(SC, SR);
    if (f.rpgFloor) for (let c = SC - 6; c <= SC + 1; c++) if (c !== SC) put(c, SR);
    s.step(2);
    if (!p.grounded) throw new Error('capture: not grounded');
    if (f.kind === 'run') { p.vx = MOVE.maxRun; s.input.hold('right'); }
  } else if (f.kind === 'walkoff') {
    put(SC, SR);
    ox = 12;
    playerMod.resetPlayer(p, { x: SC * T + 8 + ox, bottom: SR * T });
    p.vx = MOVE.maxRun;
    p.coyoteT = MOVE.coyote;
    s.input.hold('right');
  } else if (f.kind === 'wall') {
    put(SC + 1, SR - 1);
    ox = 4;
    playerMod.resetPlayer(p, { x: SC * T + 8 + ox, bottom: SR * T });
  } else if (f.kind === 'pogo' || f.kind === 'drop') {
    p.vy = f.kind === 'pogo' ? -SWORD.pogoV : 0;
    p.vx = f.vx0 || 0;
    w.sword.cooldown = f.kind === 'pogo' ? SWORD.rewardCooldown : 0;
  }
  if (f.target) put(SC + f.target[0], SR - 1 + f.target[1]);
  playerMod.refillAirCharges(p);
  p.airJumps = MOVE.airJumps;
  return { ox, solids };
}

// Runs one family; returns { xs, ys, ev: [[step, bits, reqs]], landed }.
export function captureOne(f) {
  const { ox, solids } = resetFor(f);
  const s = SIM, w = s.world, p = w.player, inp = s.input, a = w.arsenal;
  const cx0 = p.x + p.w / 2, fy0 = p.y + p.h;
  const xs = [0], ys = [0], ev = [];
  let k = 0, last = 0, hookLatched = false, hookFly = null, rocket = null, landed = false, wasAir = !p.grounded, prevBlast = null;
  const plan = f.plan;
  const hookSt = () => a.states.hook;
  const pulling = () => !!(p.ability && p.ability.kind === 'hookPull');
  const due = (trig, i) => {
    if (typeof trig === 'number') return i >= trig;
    if (trig[0] === '+') return i >= last + +trig.slice(1);
    if (trig === 'apex') return i >= last + 2 && p.vy >= 0 && !p.ability;
    if (trig.startsWith('vy>=')) return p.vy >= +trig.slice(4);
    if (trig === 'dashEnd') return i > last && !w.sword.dash;
    if (trig.startsWith('near:')) { const h = hookSt().hook; return pulling() && h && Math.hypot(h.x - (p.x + p.w / 2), h.y - (p.y + p.h / 2)) < +trig.slice(5); }
    if (trig === 'arrive') return hookLatched && !pulling();
    throw new Error(`bad trigger ${trig}`);
  };
  const aimDeg = deg => { const r = deg * Math.PI / 180; p.aim = { x: Math.cos(r), y: Math.sin(r) }; };
  const select = id => { const i = a.slots.findIndex(x => x.id === id); if (i < 0) throw new Error(`no ${id}`); ARS.switchWeapon(w, i); };
  const act = (what) => {
    const [op, x, y] = what.split(':');
    if (op === 'jump') { inp.release('jump'); inp.hold('jump'); }
    else if (op === 'unjump') inp.release('jump');
    else if (op === 'R') { inp.release('left'); inp.hold('right'); }
    else if (op === 'L') { inp.release('right'); inp.hold('left'); }
    else if (op === 'N') { inp.release('left'); inp.release('right'); }
    else if (op === 'N0') { /* wait marker */ }
    else if (op === 'dash') { aimDeg(+x); inp.release('sword'); inp.hold('sword'); }
    else if (op === 'fire') { select(x); aimDeg(+y); inp.release('fire'); inp.hold('fire'); }
    else if (op === 'hold') { select(x); aimDeg(+y); inp.hold('fire'); }
    else if (op === 'unfire') inp.release('fire');
    else if (op === 'hook') {
      select('hook');
      const tx = (SC + f.target[0] + 0.5) * T, ty = (SR - 1 + f.target[1] + 0.5) * T;
      const pv = playerMod.weaponPivot(p), px = pv.x, py = pv.y;
      const d = Math.hypot(tx - px, ty - py);
      p.aim = { x: (tx - px) / d, y: (ty - py) / d };
      inp.release('fire'); inp.hold('fire');
      hookFly = []; hookFly.pivot = [px, py]; hookFly.at = SIMSTEP;
    } else throw new Error(`bad action ${what}`);
  };
  let prevAir = p.airJumps, prevCh = { ...p.charges }, prevDash = null, prevMg = p.charges.machinegun;
  for (let i = 0; i < MAX_STEPS; i++) {
    SIMSTEP = i;
    let bits = 0;
    // one-shot presses last one step
    if (i > 0) { if (!plan.some(([, x]) => x.startsWith('hold'))) inp.release('fire'); inp.release('sword'); }
    while (k < plan.length && due(plan[k][0], i)) { act(plan[k][1]); last = i; k++; }
    if (f.wj && i === 0) bits |= B.WJ;
    const reqs = [];
    s.step(1);
    // events of this step
    if (p.airJumps < prevAir && !p.grounded) bits |= B.DJ;
    prevAir = p.airJumps;
    if (w.sword.dash && w.sword.dash !== prevDash) bits |= B.DASH;
    prevDash = w.sword.dash;
    for (const id of ['pistol', 'sniper']) if ((p.charges[id] ?? 0) < (prevCh[id] ?? 0)) bits |= id === 'pistol' ? B.PISTOL : B.SNIPER;
    if ((p.charges.machinegun ?? 0) < (prevMg ?? 0)) bits |= B.MG;
    prevMg = p.charges.machinegun;
    prevCh = { ...p.charges };
    const rs = a.states.rpg.rockets;
    if (rs.length && !rocket) { rocket = { path: [], fired: i }; bits |= B.RPG; }
    if (rocket && rs.length) rocket.path.push([rs[0].x, rs[0].y]);
    if (w.lastBlast && w.lastBlast !== prevBlast && !rocket) { rocket = { path: [], fired: i }; bits |= B.RPG; }
    if (rocket && !rocket.done && w.lastBlast && w.lastBlast !== prevBlast) {
      rocket.done = true;
      const bl = w.lastBlast;
      if (bl.cause !== 'surface' || !bl.moved) return null; // the blast did not launch the player
      let hit = null;
      for (const [c, r] of solids) {
        const qx = Math.max(c * T, Math.min(bl.x, c * T + T)), qy = Math.max(r * T, Math.min(bl.y, r * T + T));
        if (Math.hypot(qx - bl.x, qy - bl.y) <= 3 && (!hit || r === SR)) hit = [c, r];
      }
      if (!hit) return null;
      for (const [x, y] of rocket.path) reqs.push(['air', x - cx0, y - fy0]);
      reqs.push(['solid', (hit[0] + 0.5) * T - cx0, (hit[1] + 0.5) * T - fy0]);
    }
    prevBlast = w.lastBlast;
    if (f.rpgFloor && !rocket && i > 20) return null;
    const hs = a.states.hook;
    if (hookFly && hs.hook && hs.hook.state === 'fly') hookFly.push([hs.hook.x, hs.hook.y]);
    if (hookFly && !hookLatched && hs.hook && hs.hook.state === 'latched') {
      hookLatched = true;
      bits |= B.HOOK;
      const tx = (SC + f.target[0] + 0.5) * T, ty = (SR - 1 + f.target[1] + 0.5) * T;
      // the hook must latch on the target tile (not graze the start floor)
      const hc = Math.floor((hs.hook.x + p.aim.x * 3) / T), hr = Math.floor((hs.hook.y + p.aim.y * 3) / T);
      if (hc !== SC + f.target[0] || hr !== SR - 1 + f.target[1]) return null;
      reqs.push(['solid', tx - cx0, ty - fy0]);
      const pts = hookFly.length ? hookFly : [[hs.hook.x, hs.hook.y]];
      for (let j = 0; j < pts.length; j++) {
        const [x1, y1] = pts[j], [x0, y0] = j ? pts[j - 1] : hookFly.pivot;
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
        for (let q = 0; q <= n; q++) reqs.push(['air', x0 + (x1 - x0) * q / n - cx0, y0 + (y1 - y0) * q / n - fy0]);
      }
    }
    if (f.target && hookFly && i > hookFly.at + 60 && !hookLatched) return null;
    xs.push(p.x + p.w / 2 - cx0);
    ys.push(p.y + p.h - fy0);
    if (bits || reqs.length) ev.push([i + 1, bits, reqs]);
    if (!p.grounded) wasAir = true;
    else if (wasAir && !p.ability && !(hs.hook && hs.hook.state !== 'retract')) { landed = true; break; }
    if (!wasAir && i > 150) return null;
    if (p.y + p.h - fy0 > 125 * T) break;
    if (k >= plan.length && f.target && !pulling() && hookLatched && p.vy > 0 && i > last + 200) break;
  }
  return { name: f.name, kind: f.kind, ox, xs: Float32Array.from(xs), ys: Float32Array.from(ys), ev, landed, items: f.items || 0 };
}

// --- cache ----------------------------------------------------------------------------------
// The cache key covers every js/ file the capture process can load (the whole
// tree, sorted) plus the simulation driver it plays through (./headless.mjs), the
// test harness that re-exports it, and this file: a hand-maintained allowlist
// silently missed js/core/math.js, whose approach() helper the player movement uses
// everywhere, so a physics change reused stale trajectories (D4-4).
//
// Two files are left out on purpose: the editor's data (js/works/custom-data.js) and the
// maps built from it (js/works/room-maps.js). The game loads them, but the capture plays
// in its own empty level and editor work is rooms, drawings, foes and reskins, which never
// touch movement. Keying on them made every editor save capture again (~1-2 s each, and
// the test suite saved ~120 times). tests/works/run/reach-cache.test.mjs proves the
// capture is the same with an empty and a full editor world: if editor data ever does
// change movement, that test fails and the two files belong back in the key.
const EDITOR_DATA = new Set(['js/works/custom-data.js', 'js/works/room-maps.js']);
export function sourceFiles() {
  const out = [];
  const walk = d => {
    for (const n of readdirSync(ROOT + d).sort()) {
      const p = `${d}/${n}`;
      if (statSync(ROOT + p).isDirectory()) walk(p);
      else if (p.endsWith('.js') && !EDITOR_DATA.has(p)) out.push(p);
    }
  };
  walk('js');
  out.push('tools/works/headless.mjs', 'tests/support/harness.mjs', 'tools/works/reach-capture.mjs');
  return out.filter(f => existsSync(ROOT + f));
}

// The Node version is in the key too: a cache kept in dist/works must not outlive an
// engine whose float maths could differ.
export function sourceHash() {
  const h = createHash('sha1');
  h.update(process.version);
  for (const f of sourceFiles()) h.update(readFileSync(ROOT + f));
  return h.digest('hex').slice(0, 16);
}

// Where captures are kept: dist/works in this copy, or the folder JUMP_REACH_CACHE names.
// tools/run-tests.mjs points every test process at one temporary folder, so the many
// scratch copies of the game that the tests make share one capture instead of each
// capturing again.
export const defaultCacheDir = () => process.env.JUMP_REACH_CACHE || ROOT + 'dist/works';

// swordOnly: just the moves that need no gear (the editor's way-back and share checks).
// Both sets are cached on disk in Node, each in its own file; the browser always captures.
export function captureAll({ cacheDir, log = () => {}, swordOnly = false } = {}) {
  const typed = list => list.map(t => ({ ...t, xs: Float32Array.from(t.xs), ys: Float32Array.from(t.ys) }));
  const families = swordOnly ? FAMILIES.filter(f => !f.items) : FAMILIES;
  if (!node) return typed(capture(families, log));
  cacheDir ??= defaultCacheDir();
  const hash = sourceHash();
  const file = `${cacheDir}/reach-trajectories${swordOnly ? '-sword' : ''}.json`;
  if (existsSync(file)) {
    try {
      const j = JSON.parse(readFileSync(file, 'utf8'));
      if (j.hash === hash) {
        log(`trajectories: cache hit (${j.trajs.length}, ${hash})`);
        return typed(j.trajs);
      }
    } catch { /* recapture */ }
  }
  const stored = capture(families, log);
  // Write then rename: test files run in parallel processes, and a reader must never see half a
  // file. A folder that cannot be written only costs the next run a capture.
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(tmp, JSON.stringify({ hash, trajs: stored }));
    renameSync(tmp, file);
  } catch (e) {
    try { rmSync(tmp, { force: true }); } catch { /* nothing to remove */ }
    log(`trajectories: cache not written (${e.code || e.message})`);
  }
  return typed(stored);
}

function capture(families, log) {
  const t0 = Date.now(), out = [];
  let dropped = 0;
  // Capture draws from its own fixed random stream and hands the caller's back untouched: a
  // seeded caller (tools/works/routes.mjs) must play the same whether the cache was warm or cold.
  const callerRandom = Math.random;
  Math.random = captureRandom(0x5eed);
  try {
    for (const f of families) {
      const r = captureOne(f);
      if (r) out.push(r); else dropped++;
    }
  } finally { Math.random = callerRandom; }
  log(`trajectories: captured ${out.length} (${dropped} invalid) in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Round once, and use the rounded copy both for the cache and for this caller: a cold cache
  // (fresh capture) and a warm one must give the planner exactly the same trajectories.
  const round = a => Array.from(a, v => Math.round(v * 100) / 100);
  return out.map(t => ({ ...t, xs: round(t.xs), ys: round(t.ys), ev: t.ev.map(([i, b, rq]) => [i, b, rq.map(([k, x, y]) => [k, Math.round(x * 100) / 100, Math.round(y * 100) / 100])]) }));
}

// mulberry32, as tools/works/replay.mjs makeRandom (not imported: replay.mjs starts the Works on load)
function captureRandom(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
