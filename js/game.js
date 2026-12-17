// Pure gameplay simulation: world state, level loading and the fixed-step update.
// No DOM, canvas or audio setup lives here, so the same code runs in the browser
// (js/main.js) and in the Node test/measurement harness (tests/support/harness.mjs).
import { sget, sset } from './core/storage.js';
import { norm } from './core/math.js';
import { play } from './core/audio.js';
import { ARSENAL, SWORD, MACHINEGUN, MG_AIR_MODES } from './tuning.js';
import { Level } from './world/level.js';
import { Effects } from './world/effects.js';
import { createProps, updateProps } from './world/props.js';
import { createPlayer, resetPlayer, updatePlayer, weaponPivot, refillAirCharges } from './entities/player.js';
import { createEnemy, updateEnemy, resetEnemy } from './entities/enemy.js';
import { updateHostiles } from './entities/hostile.js';
import { WEAPONS, SWITCH_MODES, createArsenal, resetArsenal, giveWeapon, updateArsenal, updateWeapons, switchMode, setSwitchMode } from './weapons/arsenal.js';
import { createSword, resetSword, updateSword, updateSwordHits } from './abilities/sword.js';
import { snapCamera, updateCamera } from './render/camera.js';
import { CAMERA, CAMERA_MODES, BASE_VIEW, WIDE_VIEW, setViewSize, HUD, HUD_MODES } from './config.js';
import { bakeBase } from './env/env.js';
import tutorial from './levels/tutorial.js';
import testRoom from './levels/test-room.js';
import { chapterHold, chapterAfterMove, chapterAfterStep, chapterRetry, leaveChapter } from './chapter/chapter.js';
import { simStepped } from './core/step-hooks.js';

export const LEVELS = { tutorial, test: testRoom };
export const DONE_KEY = 'jump.tutorialDone';
const TOAST_TIME = 3;
const TRAIL_LENGTH = 90;

// Gameplay presses that are remembered while hitstop freezes the simulation and
// delivered on the first step after it, so no input is lost to a freeze.
const LATCHED = ['jump', 'fire', 'sword', 'release', 'interact', 'prev', 'next', ...Array.from({ length: 9 }, (_, i) => `slot${i + 1}`)];

const AIM_HOW = { keys: 'Aim with the mouse, click to fire', pad: 'Aim with the right stick, RT to fire' };
const FINISHED = {
  keys: 'Tutorial complete! Welcome to the sandbox. TAB opens the menu (stations, loadout), H shows every control',
  pad: 'Tutorial complete! Welcome to the sandbox. START opens the menu (stations, loadout), SELECT shows every control',
};

export function storageGet(key) {
  try {
    return sget(key);
  } catch {
    return null;
  }
}

export function storageSet(key, value) {
  try {
    sset(key, value);
  } catch {
    return;
  }
}

function freshStats() {
  return {
    hits: 0, deflects: 0, evades: 0, reflectedHits: 0, swordHits: 0, pogos: 0, targetHits: 0, targetDamage: 0,
    // weapon switching (M2 phase 7 comparison)
    manualSwitches: 0, autoSwitches: 0, blockedSwitches: 0, unavailable: 0, waitTime: 0,
  };
}

export function createWorld() {
  return {
    t: 0,
    levelId: null,
    level: null,
    player: createPlayer(),
    enemies: [],
    hostiles: [],
    props: null,
    effects: new Effects(),
    cam: { x: 0, y: 0 },
    arsenal: null,
    sword: null,
    spawn: null,
    toast: null,
    showHelp: true,
    hitstop: 0,
    latched: new Set(),
    turretsOn: true,
    stats: freshStats(),
    debug: { on: false, hitboxes: true, trail: [], page: 'main' },
  };
}

export function toast(world, text) {
  world.toast = { text, t: TOAST_TIME };
}

export function loadLevel(world, id) {
  const def = LEVELS[id], player = world.player;
  if (world.chapter) leaveChapter(world); // Tutorial / Sandbox never run chapter systems
  if (world.mode) world.mode.leave(world); // nor The Unending Works (js/works/run.js)
  world.levelId = id;
  world.level = new Level(def);
  world.level.bakeWith = bakeBase; // M4 presentation only (zone terrain kit when loaded)
  world.level.bake();
  world.spawn = { ...def.spawn };
  world.enemies = def.enemies.map(spawn => createEnemy(spawn));
  world.hostiles = [];
  world.props = createProps(def);
  world.effects = new Effects();
  world.arsenal = createArsenal(player, def.weapons === 'all' ? WEAPONS.map(w => w.id) : def.weapons);
  createSword(world);
  world.showHelp = def.showHelp;
  world.toast = null;
  world.hitstop = 0;
  world.latched.clear();
  world.stats = freshStats();
  world.debug.trail = [];
  world.station = null;
  player.facing = 1;
  player.aim = { x: 1, y: 0 };
  resetPlayer(player, world.spawn);
  refillAirCharges(player);
  snapCamera(world);
}

export function respawn(world) {
  resetPlayer(world.player, world.spawn);
  resetArsenal(world);
  resetSword(world);
  world.hostiles = [];
  world.hitstop = 0;
  world.latched.clear();
  world.debug.trail = [];
}

// Sandbox helpers (also used by the pause menu's station list).
export function stations(world) {
  const lv = LEVELS[world.levelId]; // chapter rooms ('trial:<id>') are not in LEVELS and have none
  return (lv && lv.stations) || [];
}

export function goToStation(world, index) {
  const list = stations(world);
  if (!list.length) return;
  const s = list[((index % list.length) + list.length) % list.length];
  world.spawn = { x: s.x, bottom: s.bottom };
  world.station = s.id;
  respawn(world);
  snapCamera(world);
  toast(world, `Station ${s.id}: ${s.name}`);
}

export function refillAll(world) {
  refillAirCharges(world.player);
  world.arsenal.cd = Object.fromEntries(Object.keys(world.arsenal.cd).map(k => [k, 0]));
  world.arsenal.cooldown = 0;
  world.sword.cooldown = 0;
}

export function resetTargets(world) {
  for (const e of world.enemies) resetEnemy(e);
  world.hostiles = [];
  world.stats = freshStats();
}

function propHooks(world) {
  return {
    pickup(id) {
      giveWeapon(world, id);
      play('pickup');
      const name = WEAPONS.find(w => w.id === id).name;
      toast(world, { keys: `Got the ${name}! ${AIM_HOW.keys}`, pad: `Got the ${name}! ${AIM_HOW.pad}` });
    },
    exit() {
      storageSet(DONE_KEY, '1');
      play('portal');
      loadLevel(world, LEVELS[world.levelId].next || 'test');
      toast(world, FINISHED);
    },
  };
}

// Aim from a world-space target point (mouse) or a direct unit vector (pad / tests).
// Single aim source for sword, weapons and reticle: the stick's last direction while the
// pad owns aim (kept at neutral), otherwise the mouse position in world space.
export function applyAim(world, input, mouseToWorld) {
  if (input.padActive) {
    if (input.padAim) world.player.aim = { x: input.padAim.x, y: input.padAim.y };
    return;
  }
  const m = mouseToWorld(input.mouseX, input.mouseY);
  aimAt(world, m.x, m.y);
}

export function aimAt(world, x, y) {
  const p = world.player, pv = weaponPivot(p);
  const a = norm(x - pv.x, y - pv.y);
  if (a.len > 1) p.aim = { x: a.x, y: a.y };
}

export const HUD_NAMES = { A: 'full weapon row', B: 'current weapon only', C: 'current + next weapon' };
export const SWITCH_NAMES = { manual: 'MANUAL', assisted: 'ASSISTED', sequence: 'SEQUENCE' };

export const CAMERA_NAMES = {
  A: 'baseline (aim lead)', B: 'deadzone + smooth follow', C: 'travel look-ahead',
  D: 'look-ahead + wide 480x270', E: 'fixed rooms (station K)',
};

// Camera comparison modes. D also switches to the fixed wider framing; the browser screen
// rebuilds its view canvas on the next frame (integer scale only).
export function setCameraMode(world, mode) {
  CAMERA.mode = mode;
  const v = mode === 'D' ? WIDE_VIEW : BASE_VIEW;
  setViewSize(v.w, v.h);
  if (world.level) snapCamera(world);
}

// Development-only keys: work only while the debug overlay is open.
function devTools(world, input) {
  if (input.pressed('debug')) world.debug.on = !world.debug.on;
  if (!world.debug.on) return;
  // In The First Trial, any key that changes play (refills, hostiles, tuning, modes, stations)
  // marks the run as developer-assisted: flagged in analytics and kept out of the records.
  const PLAY_KEYS = ['devRefill', 'devTurrets', 'devTargets', 'devCooldownMode', 'devMomentumMode', 'devSwitchMode', 'devMgMode', 'devStationPrev', 'devStationNext'];
  if (world.chapter && PLAY_KEYS.some(k => input.pressed(k))) world.chapter.flags.add('dev');
  if (world.mode && PLAY_KEYS.some(k => input.pressed(k))) world.mode.flagDev(world);
  if (input.pressed('devHitboxes')) world.debug.hitboxes = !world.debug.hitboxes;
  if (input.pressed('devRefill')) { refillAll(world); toast(world, 'Ammo, dash and cooldowns refilled'); }
  if (input.pressed('devTurrets')) {
    world.turretsOn = !world.turretsOn;
    if (!world.turretsOn) world.hostiles = [];
    toast(world, `Turrets ${world.turretsOn ? 'ON' : 'OFF'}`);
  }
  if (input.pressed('devTargets')) { resetTargets(world); toast(world, 'Targets and hit counters reset'); }
  if (input.pressed('devCooldownMode')) {
    ARSENAL.cooldownMode = ARSENAL.cooldownMode === 'shared' ? 'independent' : 'shared';
    refillAll(world);
    toast(world, `Weapon cooldowns: ${ARSENAL.cooldownMode.toUpperCase()}`);
  }
  if (input.pressed('devMomentumMode') && !world.mode) { // KeyM is the Works map key
    SWORD.momentumMode = SWORD.momentumMode === 'aware' ? 'fixed' : 'aware';
    toast(world, `Sword dash momentum: ${SWORD.momentumMode.toUpperCase()}`);
  }
  if (input.pressed('devCameraMode')) {
    setCameraMode(world, CAMERA_MODES[(CAMERA_MODES.indexOf(CAMERA.mode) + 1) % CAMERA_MODES.length]);
    toast(world, `Camera ${CAMERA.mode}: ${CAMERA_NAMES[CAMERA.mode]}`);
  }
  if (input.pressed('devHudMode')) {
    HUD.mode = HUD_MODES[(HUD_MODES.indexOf(HUD.mode) + 1) % HUD_MODES.length];
    toast(world, `HUD ${HUD.mode}: ${HUD_NAMES[HUD.mode]}`);
  }
  if (input.pressed('devSwitchMode')) {
    // Developer override: this session only, never written over the player's saved choice.
    const m = SWITCH_MODES[(SWITCH_MODES.indexOf(switchMode(world)) + 1) % SWITCH_MODES.length];
    setSwitchMode(world, m, { save: false });
    toast(world, `Weapon switching: ${SWITCH_NAMES[m]} (this session, not saved)`);
  }
  if (input.pressed('devMgMode')) {
    const i = MG_AIR_MODES.indexOf(MACHINEGUN.airMode);
    MACHINEGUN.airMode = MG_AIR_MODES[(i + 1) % MG_AIR_MODES.length];
    toast(world, `MG air: ${MACHINEGUN.airMode.toUpperCase()}`);
  }
  const list = stations(world), at = Math.max(0, list.findIndex(s => s.id === world.station));
  if (input.pressed('devStationPrev')) goToStation(world, at - 1);
  if (input.pressed('devStationNext')) goToStation(world, world.station ? at + 1 : 0);
}

// Wraps the raw input so presses captured during hitstop are delivered afterwards.
function gameInput(world, input) {
  const latched = world.latched;
  return {
    held: a => input.held(a),
    pressed: a => input.pressed(a) || latched.has(a),
    takeWheel: () => input.takeWheel(),
  };
}

function recordTrail(world) {
  if (!world.debug.on) return;
  const p = world.player, trail = world.debug.trail;
  trail.push({ x: p.x + p.w / 2, y: p.y + p.h / 2, dash: !!(p.ability && p.ability.kind === 'swordDash') });
  if (trail.length > TRAIL_LENGTH) trail.shift();
}

// One simulation step. Then, if the step advanced the clock, the presentation observers note what
// changed in it (js/core/step-hooks.js): pose clocks stamped by the simulation, never by a render.
export function stepGame(world, rawInput, dt) {
  const t0 = world.t;
  stepSim(world, rawInput, dt);
  if (world.t !== t0) simStepped(world);
}

function stepSim(world, rawInput, dt) {
  const player = world.player, ch = world.chapter, md = world.mode;
  devTools(world, rawInput);
  if (!md && rawInput.pressed('help')) world.showHelp = !world.showHelp; // the Works has no help overlay
  // The First Trial: death / hazard / retry fades hold the simulation (js/chapter/chapter.js).
  if (ch && chapterHold(world, dt)) { world.latched.clear(); return; }
  // The Unending Works: same contract through world.mode (js/works/run.js).
  if (md && md.hold(world, rawInput, dt)) { world.latched.clear(); return; }
  if (world.hitstop > 0) {
    // Frozen: no simulation, but presses are kept for the first step after the freeze.
    world.hitstop = Math.max(0, world.hitstop - dt);
    for (const a of LATCHED) if (rawInput.pressed(a)) world.latched.add(a);
    if (rawInput.pressed('reset')) { if (ch) chapterRetry(world); else if (md) md.retry(world); else respawn(world); }
    return;
  }
  const input = gameInput(world, rawInput);
  world.t += dt;
  if (input.pressed('reset')) { if (ch) { chapterRetry(world); return; } if (md) { md.retry(world); return; } respawn(world); }
  updateArsenal(world, input, dt); // 1. weapon switching, then firing
  updateSword(world, input, dt); //   2. sword (after firing: fire + sword on one step = recoil, then dash)
  if (md) md.beforeMove(world, input, dt); // Works: independent hook ability, interactions
  // beforeMove may have opened a UI (dialog / rest / lore) or started a fade (travel): the
  // presses that opened it must not also act as gameplay this step (e.g. interact+jump must
  // not launch the player on the frame the dialogue opens).
  if (md && md.busy(world)) { world.latched.clear(); world.effects.update(dt); return; }
  updatePlayer(world, input, dt); //  3. movement (abilities own movement while active)
  world.latched.clear();
  if (ch) {
    chapterAfterMove(world, dt); // doors, hazards, pits, crumbles, terrain pogo, cracked walls
    if (ch.fade) { world.effects.update(dt); return; }
  } else if (md) {
    md.afterMove(world, dt, input);
    if (md.busy(world)) { world.effects.update(dt); return; }
  } else if (world.level.isBelowWorld(player.y)) respawn(world);
  updateProps(world, dt, world.hooks || (world.hooks = propHooks(world)));
  updateWeapons(world, dt);
  updateSwordHits(world);
  updateHostiles(world, dt); //       deflection is resolved before player damage
  for (const e of world.enemies) updateEnemy(world, e, dt);
  if (ch) chapterAfterStep(world, dt); // contact damage, bells, pedestals, relics, gates, boss
  if (md) md.afterStep(world, dt);
  world.effects.update(dt);
  if (world.toast) world.toast.t -= dt;
  updateCamera(world, dt);
  recordTrail(world);
}

// Clears transient input state when the pause menu opens or closes.
export function clearTransientInput(world) {
  world.latched.clear();
  if (world.sword) world.sword.bufferT = 0;
  world.player.bufferT = 0;
}
