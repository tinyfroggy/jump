// Movement benchmark. Runs the real simulation at the fixed 120 Hz step and
// prints measured values as JSON. Works on both the original build (sword as a
// weapon, shared cooldown) and the new build (sword ability, per-weapon cooldowns).
//   node tests/support/measure.mjs            -> pretty table
//   node tests/support/measure.mjs --json     -> JSON
import { pathToFileURL } from 'node:url';
import { makeSim, arsenal, STEP, TILE, defineLevel, config } from './harness.mjs';
// The original build has no tuning module; overrides then are not available.
const TUNING = await import('../../js/tuning.js').catch(() => ({}));

// --set GROUP.key=value overrides one tuning value before measuring, e.g.
//   node tests/support/measure.mjs --json --set SWORD.momentumMode=fixed --set ARSENAL.cooldownMode=shared
const overrides = {};
process.argv.forEach((a, i) => {
  if (a !== '--set') return;
  const [path, raw] = process.argv[i + 1].split('=');
  const [group, key] = path.split('.');
  if (!TUNING[group] || !(key in TUNING[group])) throw new Error(`unknown tuning value ${path}`);
  const v = raw === 'true' ? true : raw === 'false' ? false : Number.isNaN(Number(raw)) ? raw : Number(raw);
  TUNING[group][key] = v;
  overrides[path] = v;
});

const SWORD_IS_WEAPON = arsenal.WEAPONS.some(w => w.id === 'sword');
const HAS = id => arsenal.WEAPONS.some(w => w.id === id);
const r1 = v => Math.round(v * 10) / 10;
const ms = steps => r1(steps * STEP * 1000);

defineLevel('m_rpgwall', {
  cols: 60, rows: 40,
  solids: [[0, 0, 59, 0], [0, 0, 0, 39], [59, 0, 59, 39], [0, 36, 59, 39], [30, 5, 30, 35]],
  spawn: { x: 29 * TILE + 8, bottom: 36 * TILE },
});
defineLevel('m_ceiling', {
  cols: 60, rows: 40,
  solids: [[0, 0, 59, 0], [0, 0, 0, 39], [59, 0, 59, 39], [0, 36, 59, 39], [10, 30, 50, 30]],
  spawn: { x: 30 * TILE, bottom: 36 * TILE },
});
defineLevel('m_hook', {
  cols: 60, rows: 40,
  solids: [[0, 0, 59, 0], [0, 0, 0, 39], [59, 0, 59, 39], [0, 36, 59, 39], [40, 20, 40, 35]],
  spawn: { x: 26 * TILE, bottom: 36 * TILE },
});
defineLevel('m_enemy', {
  cols: 60, rows: 40,
  solids: [[0, 0, 59, 0], [0, 0, 0, 39], [59, 0, 59, 39], [0, 36, 59, 39]],
  spawn: { x: 20 * TILE, bottom: 36 * TILE },
  enemies: [{ x: 30 * TILE, bottom: 36 * TILE }],
});

function useSword(sim) {
  if (SWORD_IS_WEAPON) {
    sim.select('sword');
    sim.input.tap('fire');
  } else {
    sim.input.tap('sword');
  }
}

// Player hovering at rest high up in the tall room.
function airborne(sim, row = 100) {
  sim.place(30 * TILE, row * TILE);
  sim.p.grounded = false;
  sim.p.vx = 0;
  sim.p.vy = 0;
  return sim;
}

function trackPeak(sim, steps) {
  const c0 = sim.center();
  let minY = c0.y, maxDx = 0, maxSpeed = 0;
  sim.step(steps, s => {
    const c = s.center();
    minY = Math.min(minY, c.y);
    if (Math.abs(c.x - c0.x) > Math.abs(maxDx)) maxDx = c.x - c0.x;
    maxSpeed = Math.max(maxSpeed, Math.hypot(s.p.vx, s.p.vy));
  });
  const c1 = sim.center();
  return { rise: r1(c0.y - minY), dx: r1(c1.x - c0.x), dy: r1(c1.y - c0.y), maxDx: r1(maxDx), peakSpeed: r1(maxSpeed) };
}

const out = {};
export const results = out;

// --- Base movement ---
{
  const s = makeSim('flat'); s.settle();
  s.input.hold('jump');
  out.jumpHeightFull = trackPeak(s, 90).rise;
  s.input.release('jump');
}
{
  const s = makeSim('flat'); s.settle();
  s.input.hold('jump'); s.step(1); s.input.release('jump');
  out.jumpHeightTap = trackPeak(s, 90).rise;
}
{
  const s = makeSim('flat'); s.settle();
  s.input.hold('jump');
  s.until(x => x.p.vy >= 0, 200);
  s.input.release('jump'); s.step(1);
  s.input.hold('jump');
  out.doubleJumpHeight = trackPeak(s, 90).rise;
}
{
  const s = makeSim('wall'); s.settle();
  // Run into the wall (to the right), jump, slide, then wall jump.
  s.input.hold('right');
  s.until(x => x.p.touchR, 300);
  s.input.hold('jump'); s.step(1); s.input.release('jump');
  s.until(x => x.p.vy > 0, 200);
  s.input.hold('jump');
  const c0 = s.center();
  s.input.release('right');
  const t = trackPeak(s, 36);
  s.input.release('jump');
  out.wallJump = { vxStart: -config.MOVE.wallJumpVX, dxAfter300ms: t.dx, riseAfter300ms: r1(c0.y - s.center().y), peakRise: t.rise };
}
{
  const s = makeSim('flat'); s.settle();
  s.input.hold('right');
  const n = s.until(x => x.p.vx >= config.MOVE.maxRun - 0.01, 200);
  out.groundAccelToMax = ms(n);
}
{
  const s = airborne(makeSim('tall'));
  s.input.hold('right');
  const n = s.until(x => x.p.vx >= config.MOVE.maxRun - 0.01, 200);
  out.airAccelToMax = ms(n);
}
{
  const s = airborne(makeSim('tall'));
  s.p.vx = 400;
  s.step(60);
  const v05 = s.p.vx;
  s.step(60);
  out.airDecayNoInput = { from: 400, after500ms: r1(v05), after1000ms: r1(s.p.vx) };
  const t = airborne(makeSim('tall'));
  t.p.vx = 400;
  t.input.hold('right');
  t.step(60);
  out.airDecayHoldingForward = { from: 400, after500ms: r1(t.p.vx) };
}

// --- Pistol ---
function pistolShot(deg, steps = 60) {
  const s = airborne(makeSim('tall'));
  s.select('pistol');
  s.aimDeg(deg);
  s.input.tap('fire');
  return trackPeak(s, steps);
}
out.pistolHorizontal = pistolShot(180); // aim left -> pushed right
out.pistolVertical = pistolShot(90); // aim down -> pushed up
{
  const s = makeSim('flat'); s.settle(); s.select('pistol');
  s.aimDeg(90);
  s.input.tap('fire');
  out.pistolVerticalFromGround = trackPeak(s, 60);
  // Second shot while airborne, then third (empty?) shot.
  s.step(42);
  const before = s.world.arsenal.slots.length;
  s.select('pistol'); s.aimDeg(90);
  const vy0 = s.p.vy; s.input.tap('fire'); s.step(1);
  out.pistolAirShotAfterGroundShot = { vyBefore: r1(vy0), vyAfter: r1(s.p.vy), slots: before };
}
{
  // Can pistol fire on the ground repeatedly? Count shots fired in 3 s holding tap every 0.36 s.
  const s = makeSim('flat'); s.settle(); s.select('pistol'); s.aimDeg(0);
  let shots = 0;
  const st = s.world.arsenal.states.pistol;
  for (let i = 0; i < 9; i++) {
    const n0 = st.bullets.length; s.input.tap('fire'); s.step(1);
    if (st.bullets.length > n0) shots++;
    s.step(43);
  }
  out.pistolGroundShotsIn9Taps = shots;
}

// --- Sniper (new build only) ---
if (HAS('sniper')) {
  const sniper = {};
  for (const deg of [0, 15, 30, 45, 60, 75, 90]) {
    // deg measured from horizontal; aim is down-left so recoil goes up-right.
    const aim = 180 - deg; // 180 = left, 90 = down
    const s = airborne(makeSim('tall'));
    s.select('sniper');
    s.aimDeg(aim);
    s.input.tap('fire');
    s.step(1);
    const v = { vx: r1(s.p.vx), vy: r1(s.p.vy) };
    const t = trackPeak(s, 59);
    const pistol = pistolShot(aim);
    sniper[deg] = { ...v, dx500ms: t.dx, rise: t.rise, pistolDx500ms: pistol.dx, pistolRise: pistol.rise };
  }
  out.sniperAngles = sniper;
  out.sniperHorizontal = (() => { const s = airborne(makeSim('tall')); s.select('sniper'); s.aimDeg(180); s.input.tap('fire'); return trackPeak(s, 60); })();
  out.sniperVertical = (() => { const s = airborne(makeSim('tall')); s.select('sniper'); s.aimDeg(90); s.input.tap('fire'); return trackPeak(s, 60); })();
}

// --- RPG ---
{
  const s = makeSim('flat'); s.settle(); s.select('rpg');
  s.aimDeg(90);
  s.input.tap('fire');
  out.rpgFloorStanding = trackPeak(s, 90);
}
{
  const s = makeSim('m_rpgwall'); s.settle(); s.select('rpg');
  // Stand 4 px left of the wall at column 30, aim right into it.
  s.place(30 * TILE - 8, 36 * TILE); s.settle();
  s.aimDeg(0);
  s.input.tap('fire');
  out.rpgWallAdjacent = trackPeak(s, 60);
}
{
  const s = makeSim('m_ceiling'); s.settle(); s.select('rpg');
  // Jump toward a ceiling 5 tiles above and fire up into it.
  s.input.hold('jump'); s.step(20); s.input.release('jump');
  s.aimDeg(-90);
  s.input.tap('fire');
  out.rpgCeiling = trackPeak(s, 60);
}
{
  const s = airborne(makeSim('tall')); s.select('rpg');
  s.aimDeg(90);
  s.input.tap('fire');
  out.rpgEmptyAirDown = trackPeak(s, 60);
}
{
  const s = airborne(makeSim('tall')); s.select('rpg');
  s.aimDeg(0);
  s.input.tap('fire');
  // Let the rocket expire (2.5 s life) far away; measure any push at expiry.
  out.rpgEmptyAirHorizontal = trackPeak(s, 330);
}

// --- Machine gun ---
{
  const s = makeSim('flat'); s.settle(); s.select('machinegun');
  s.aimDeg(0);
  s.input.hold('fire');
  const p = s.p;
  const n = s.until(x => !(x.p.charges.machinegun > 0), 1200);
  s.input.release('fire');
  out.mgMagazineDuration = ms(n);
  out.mgShotsPerSecondMeasured = r1(50 / (n * STEP));
  void p;
}
function mgFall(fire, vy0, steps = 120, aimDeg = 90) {
  const s = airborne(makeSim('tall', {}), 60); s.select('machinegun');
  s.p.vy = vy0;
  s.aimDeg(aimDeg);
  if (fire) s.input.hold('fire');
  const y0 = s.center().y;
  const samples = {};
  s.step(steps, (x, i) => { if ((i + 1) % 30 === 0) samples[`${(i + 1) * 1000 / 120 | 0}ms`] = r1(x.p.vy); });
  return { vyStart: vy0, samples, dy: r1(s.center().y - y0), roundsLeft: s.p.charges.machinegun };
}
out.mgFallFromRestNoFire = mgFall(false, 0);
out.mgFallFromRestFiringDown = mgFall(true, 0);
out.mgFallFromMaxFallFiringDown = mgFall(true, 430);
out.mgFallFiringHorizontal = mgFall(true, 0, 120, 180);
{
  const s = airborne(makeSim('tall'), 60); s.select('machinegun');
  s.aimDeg(180); s.input.hold('fire');
  const t = trackPeak(s, 240);
  out.mgHorizontalAirTravel2s = t;
}
{
  const s = airborne(makeSim('tall'), 60); s.select('machinegun');
  s.aimDeg(90); s.input.hold('fire');
  const t = trackPeak(s, 300);
  out.mgMaxUpwardFromRest = t.rise;
}

// --- Sword ---
{
  const s = airborne(makeSim('tall'));
  s.aimDeg(0);
  const x0 = s.center().x;
  useSword(s);
  let dashSteps = 0;
  s.step(1);
  const latencyMoved = s.center().x - x0;
  while (s.p.ability && dashSteps < 200) { s.step(1); dashSteps++; }
  out.swordAirDash = { dx: r1(s.center().x - x0), durationMs: ms(dashSteps + 1), firstStepDx: r1(latencyMoved) };
}
{
  const s = makeSim('flat'); s.settle();
  s.aimDeg(0);
  const x0 = s.center().x;
  useSword(s);
  s.step(1);
  const first = s.center().x - x0;
  s.step(59);
  const y = s.center();
  out.swordGround = { dx500ms: r1(y.x - x0), firstStepDx: r1(first), airborneAfter: !s.p.grounded };
}
{
  const s = makeSim('flat'); s.settle();
  s.aimDeg(-60);
  const c0 = s.center();
  useSword(s);
  const t = trackPeak(s, 60);
  out.swordGroundUpDiagonal = { rise: t.rise, dx: r1(s.center().x - c0.x) };
}
{
  // Airborne enemy hit -> how soon can the sword act again?
  const s = makeSim('m_enemy');
  const e = s.world.enemies[0];
  s.step(30);
  s.place(e.x + e.w / 2, e.y - 2);
  s.p.grounded = false;
  s.aimDeg(90);
  useSword(s);
  s.step(1);
  const hit = e.hurtT > 0;
  let n = 1;
  if (SWORD_IS_WEAPON) {
    while (s.world.arsenal.cooldown > 0 && n < 200) { s.step(1); n++; }
  } else {
    while (s.world.sword.cooldown > 0 && n < 200) { s.step(1); n++; }
  }
  out.swordAirHitChainDelay = { hit, ms: ms(n), pogoVy: null };
}

// --- Hook ---
{
  const s = makeSim('m_hook'); s.settle(); s.select('hook');
  // Wall at column 40, rows 20..35. Aim horizontally right at it.
  s.aimDeg(0);
  const c0 = s.center();
  s.input.tap('fire'); s.step(1);
  const fly = 1 + s.until(x => x.p.ability, 600);
  const n = fly + s.until(x => !x.p.ability, 600);
  out.hookPullToWall = { distance: r1(40 * TILE - c0.x), timeMs: ms(n), endDx: r1(s.center().x - c0.x), avgSpeed: r1((s.center().x - c0.x) / (n * STEP)) };
}
{
  const s = makeSim('m_hook'); s.settle(); s.select('hook');
  s.aimDeg(-20);
  s.input.tap('fire');
  s.until(x => x.p.ability, 200);
  s.step(20);
  const v0 = { vx: s.p.vx, vy: s.p.vy };
  s.input.tap('jump'); s.step(1);
  out.hookJumpCancel = { vxBefore: r1(v0.vx), vyBefore: r1(v0.vy), vxAfter: r1(s.p.vx), vyAfter: r1(s.p.vy), abilityCleared: !s.p.ability };
}

// --- Switching and cooldowns ---
{
  const s = makeSim('flat'); s.settle();
  const i0 = s.world.arsenal.index;
  s.input.tap('next');
  s.step(1);
  out.manualSwitchLatencySteps = s.world.arsenal.index !== i0 ? 0 : 'n/a';
}
{
  const s = makeSim('flat'); s.settle(); s.select('rpg');
  s.aimDeg(0);
  s.input.tap('fire'); s.step(1);
  s.select('pistol');
  const st = s.world.arsenal.states.pistol;
  let n = 0;
  while (n < 200) {
    const b = st.bullets.length; s.input.tap('fire'); s.step(1); n++;
    if (st.bullets.length > b) break;
  }
  out.rpgToPistolUsableDelay = ms(n - 1);
}
{
  // Auto swap: empty the pistol in the air and see where we end up.
  const s = airborne(makeSim('tall')); s.select('pistol');
  s.world.arsenal.autoSwap = true;
  s.aimDeg(90);
  s.input.tap('fire'); s.step(1);
  const after = s.world.arsenal.slots[s.world.arsenal.index].id;
  const shared = SWORD_IS_WEAPON || TUNING.ARSENAL?.cooldownMode === 'shared';
  const cd = shared ? s.world.arsenal.cooldown : (s.world.arsenal.cd[after] || 0);
  out.autoSwapAfterPistolAirShot = { selected: after, cooldownLeftMs: r1(Math.max(0, cd) * 1000) };
}

if (!SWORD_IS_WEAPON) {
  // Momentum interaction: a horizontal sniper shot in the air, then a forward dash 5 steps later.
  const s = airborne(makeSim('tall'));
  s.select('sniper');
  s.aimDeg(180);
  s.input.tap('fire');
  s.step(5);
  const before = s.p.vx;
  s.aimDeg(0);
  useSword(s);
  s.step(1);
  const during = s.p.vx;
  const x0 = s.center().x;
  s.step(59);
  out.sniperThenForwardDash = { vxBefore: r1(before), vxDuringDash: r1(during), dx500msAfterDash: r1(s.center().x - x0) };
}
if (HAS('sniper')) {
  // Pistol shot, then 8 steps later the sniper (manual switch): how long until it fires?
  const s = airborne(makeSim('tall'));
  s.world.arsenal.autoSwap = false;
  s.select('pistol'); s.aimDeg(90); s.input.tap('fire'); s.step(8);
  s.select('sniper');
  const st = s.p;
  let n = 0;
  while (n < 200) { const c = st.charges.sniper; s.input.tap('fire'); s.step(1); n++; if (st.charges.sniper < c) break; }
  out.pistolToSniperUsableDelayAfter8Steps = ms(n - 1);
}

if (!SWORD_IS_WEAPON) {
  // Deflection window, measured: an orb flies at a standing player (no dash charge, aim right).
  // Find the step it would hit, then press the sword k steps earlier for k = 0..30.
  const { orbFromRight } = await import('./helpers.mjs');
  for (const speed of [150, 260]) {
    const setup = () => {
      const s = makeSim('flat'); s.settle();
      s.p.charges.sword = 0; s.p.chargeT.sword = -100; s.aimDeg(0);
      const { orb } = orbFromRight(s, 80, speed);
      return { s, orb };
    };
    const c = setup();
    let hitStep = 0;
    while (c.s.world.stats.hits === 0 && hitStep < 400) { c.s.step(1); hitStep++; }
    const ok = [];
    for (let k = 0; k <= 30; k++) {
      const { s } = setup();
      s.step(hitStep - k);
      s.input.tap('sword');
      s.step(60);
      if (s.world.stats.deflects) ok.push(k);
    }
    out[`deflectWindowOrb${speed}`] = ok.length
      ? { stepsBeforeContact: `${Math.min(...ok)}..${Math.max(...ok)}`, windowMs: ms(Math.max(...ok) - Math.min(...ok) + 1) }
      : { windowMs: 0 };
  }
}
{
  // Sword input-to-action latency: steps from the press to the first dash displacement.
  const s = airborne(makeSim('tall'));
  s.aimDeg(0);
  const x0 = s.p.x;
  useSword(s);
  let n = 0;
  while (n < 60) { s.step(1); n++; if (Math.abs(s.p.x - x0) > 0.5) break; }
  out.swordPressToMovementSteps = n;
  out.swordPressCount = SWORD_IS_WEAPON ? 'select sword + fire (2 inputs; 1 if already held)' : 'sword button (1 input)';
}

out._meta = {
  overrides,
  build: SWORD_IS_WEAPON ? 'original' : 'evolved',
  step: '1/120 s',
  generated: new Date().toISOString(),
};

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain && process.argv.includes('--json')) {
  console.log(JSON.stringify(out, null, 2));
} else if (isMain) {
  for (const [k, v] of Object.entries(out)) console.log(k.padEnd(32), typeof v === 'object' ? JSON.stringify(v) : v);
}
