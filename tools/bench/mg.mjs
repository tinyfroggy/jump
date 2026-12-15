// MG aerial support comparison (M2 phase 4): current vs support vs support + ground effect
// on identical scripted inputs. Usage: node tools/bench/mg.mjs > reports/m2-game-feel/data/mg.txt
import { makeSim, TILE, STEP } from '../../tests/support/helpers.mjs';
import { MACHINEGUN, MG_AIR_MODES } from '../../js/tuning.js';
import { MOVE } from '../../js/config.js';

// The 'mg_lab' room is defined in tests/support/helpers.mjs (shared with tests/engine/mg-ground.test.mjs).
const FLOOR_Y = 36 * TILE;

function sim(mode) {
  MACHINEGUN.airMode = mode;
  const s = makeSim('mg_lab');
  s.settle();
  s.select('machinegun');
  return s;
}

// Measures one firing run until landing (or 6 s).
function run(s, { aimDeg = 90, hold = null, until = 6 } = {}) {
  const p = s.p, m = {
    air: 0, fireT: null, emptyAt: null, vyMax: -Infinity, vyMin: Infinity, vySum: 0, n: 0,
    clearMin: Infinity, rebound: 0, dvyMax: 0, x0: s.center().x, lowest: -Infinity, regain: 0,
    groundedWhileAir: false, airJumps0: p.airJumps, dash0: p.charges.sword, ammoEnd: null, vyAfterEmpty: null,
    descending: false, geTime: 0, hoverSum: 0, hoverN: 0,
  };
  s.aimDeg(aimDeg);
  s.input.hold('fire');
  if (hold) s.input.hold(hold);
  let prevVy = p.vy, t = 0;
  for (; t < until / STEP; t++) {
    s.step(1);
    const firing = s.world.arsenal.states.machinegun.firingT > 0;
    if (firing && m.fireT === null) m.fireT = t * STEP;
    if (m.fireT !== null && m.emptyAt === null && p.charges.machinegun === 0 && !firing) m.emptyAt = t * STEP;
    if (p.grounded) break;
    m.airJumpsEnd = p.airJumps; // resources at the last airborne step (landing refills them)
    m.dashEnd = p.charges.sword;
    m.air += STEP;
    m.vyMax = Math.max(m.vyMax, p.vy);
    m.vyMin = Math.min(m.vyMin, p.vy);
    if (firing) { m.vySum += p.vy; m.n++; }
    if (t > 0) m.dvyMax = Math.max(m.dvyMax, Math.abs(p.vy - prevVy));
    prevVy = p.vy;
    const feet = p.y + p.h;
    const below = s.world.level.raycast(p.x + p.w / 2, feet, p.x + p.w / 2, feet + 400);
    const ge = s.world.arsenal.states.machinegun.geS;
    if (ge > 0.05) {
      m.geTime += STEP;
      if (below) m.clearMin = Math.min(m.clearMin, below.y - feet);
      if (below && ge > 0.5) { m.hoverSum += below.y - feet; m.hoverN++; }
    }
    // rebound: height regained after the player started descending
    if (p.vy > 0) m.descending = true;
    if (m.descending) {
      if (feet > m.lowest) m.lowest = feet;
      m.regain = Math.max(m.regain, m.lowest - feet);
    }
  }
  s.input.release('fire');
  if (hold) s.input.release(hold);
  m.ammoEnd = p.charges.machinegun;
  m.landAfterEmpty = m.emptyAt === null ? null : t * STEP - m.emptyAt;
  m.dx = s.center().x - m.x0;
  return m;
}

const f1 = v => (Number.isFinite(v) ? v.toFixed(1) : '--');
const header = 'mode    | airtime s | mean vy firing | max vy | min vy (up) | effect s | hover clearance px | min clearance (effect) | rebound px | max dvy/step | dx px | mag empty at s';
const row = (mode, m) => `${mode.padEnd(7)} | ${f1(m.air)} | ${f1(m.n ? m.vySum / m.n : NaN)} | ${f1(m.vyMax)} | ${f1(m.vyMin)} | ${f1(m.geTime)} | ${f1(m.hoverN ? m.hoverSum / m.hoverN : NaN)} | ${f1(m.clearMin)} | ${f1(m.regain)} | ${f1(m.dvyMax)} | ${f1(m.dx)} | ${m.emptyAt === null ? '--' : (m.emptyAt - m.fireT).toFixed(3)}`;

function scenario(title, setup, opts) {
  console.log(`\n## ${title}`);
  console.log(header);
  const all = {};
  for (const mode of MG_AIR_MODES) {
    const s = sim(mode);
    setup(s);
    const m = run(s, opts);
    all[mode] = m;
    console.log(row(mode, m));
  }
  return all;
}

console.log('# MG aerial support: current vs support vs ground effect (scripted, deterministic)');
console.log(`magazine ${MACHINEGUN.rounds} rounds @ ${(1 / MACHINEGUN.cooldown).toFixed(0)}/s; support slowFall ${MACHINEGUN.support.slowFall} (current ${MACHINEGUN.slowFall}); ground ${JSON.stringify(MACHINEGUN.ground)}`);

const drop = (rows) => s => { s.place(10 * TILE, FLOOR_Y - rows * TILE); s.p.grounded = false; };
scenario('Drop from 8 tiles, aim straight down, hold fire', drop(8), { aimDeg: 90 });
scenario('Drop from 3 tiles (inside 64 px of the floor at the end), aim straight down', drop(3), { aimDeg: 90 });
scenario('Jump from the floor, fire straight down from takeoff', s => { s.input.tap('jump'); s.step(1); }, { aimDeg: 90 });
scenario('High fall speed: falling at max speed, start firing 5 tiles up', s => {
  s.place(10 * TILE, FLOOR_Y - 5 * TILE); s.p.grounded = false; s.p.vy = MOVE.maxFall;
}, { aimDeg: 90 });
scenario('Diagonal aim 60° (down-left), drop from 6 tiles: drift right', drop(6), { aimDeg: 120 });
scenario('Shallow aim 30° below horizontal: ground effect must not engage', drop(4), { aimDeg: 150 });
scenario('Edge: hover then drift right off the floor edge into the pit (terrain gone)', s => {
  s.place(56 * TILE, FLOOR_Y - 2 * TILE); s.p.grounded = false;
}, { aimDeg: 100, hold: 'right' });
scenario('Uneven steps: drift right across +1/+2/+1 tile steps', s => {
  s.place(27 * TILE, FLOOR_Y - 3 * TILE); s.p.grounded = false;
}, { aimDeg: 100, hold: 'right' });
scenario('Pillar in the pit: hover over the pillar top, drift off it (terrain gone, 6-tile drop)', s => {
  s.place(70.5 * TILE, 33 * TILE); s.p.grounded = false;
}, { aimDeg: 100, hold: 'right' });
// Safety invariants per mode.
console.log('\n## Safety: resources after a full magazine in the air (drop from 8 tiles)');
console.log('mode    | air jump before/after (last airborne step) | dash before/after | ammo at landing | landed s after empty');
for (const mode of MG_AIR_MODES) {
  const s = sim(mode);
  s.place(10 * TILE, FLOOR_Y - 8 * TILE); s.p.grounded = false; s.p.airJumps = 0; s.p.charges.sword = 0;
  const m = run(s, { aimDeg: 90 });
  console.log(`${mode.padEnd(7)} | 0/${m.airJumpsEnd} | 0/${m.dashEnd} | ${m.ammoEnd} | ${m.landAfterEmpty === null ? 'landed before empty' : m.landAfterEmpty.toFixed(2)}`);
}
MACHINEGUN.airMode = 'current';
