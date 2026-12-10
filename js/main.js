import { STEP, MOVE, CAMERA_MODES, HUD, HUD_MODES } from './config.js';
import { bakeArt } from './core/art.js';
import { Input } from './core/input.js';
import { fireWeapon, switchWeapon, SWITCH_MODES, setSwitchMode } from './weapons/arsenal.js';
import { Screen } from './render/screen.js';
import { render } from './render/renderer.js';
import { createMenu, openMenu, updateMenu } from './ui/menu.js';
import * as TUNING from './tuning.js';
import { LEVELS, DONE_KEY, storageGet, createWorld, loadLevel, respawn, applyAim, setCameraMode, stepGame, stations, goToStation, refillAll, clearTransientInput, toast } from './game.js';

const MAX_FRAME = 0.1;

bakeArt();
const screen = new Screen(document.getElementById('screen'));
const input = new Input(screen.canvas);
const menu = createMenu();
const world = createWorld();
const params = new URLSearchParams(location.search);
if (params.has('debug')) world.debug.on = true;
// Developer comparison overrides (same as the debug-overlay keys). They apply to this page load
// only and never change saved settings; without them the approved defaults (config DEFAULTS)
// and the player's saved settings apply.
if (TUNING.MG_AIR_MODES.includes(params.get('mg'))) TUNING.MACHINEGUN.airMode = params.get('mg');
if (CAMERA_MODES.includes(params.get('cam'))) setCameraMode(world, params.get('cam'));
if (HUD_MODES.includes(params.get('hud'))) HUD.mode = params.get('hud');
if (['release', 'empty'].includes(params.get('mgseq'))) TUNING.ARSENAL.sequenceMg = params.get('mgseq');

function startingLevel() {
  const asked = params.get('level');
  if (LEVELS[asked]) return asked;
  return storageGet(DONE_KEY) ? 'test' : 'tutorial';
}

const menuActions = {
  restart: () => respawn(world),
  tutorial: () => loadLevel(world, 'tutorial'),
  test: () => loadLevel(world, 'test'),
  help: () => { world.showHelp = !world.showHelp; },
  // Player setting (menu): saved.
  setSwitchMode: m => setSwitchMode(world, m),
  stationList: () => stations(world),
  goToStation: i => goToStation(world, i),
};
menu.actions = menuActions;

// One aim source per sample: the stick's last direction while the pad owns aim (kept at
// neutral), otherwise the mouse. Sword, weapons and the reticle all read player.aim.
function updateAim() {
  // Resolved through the simulation camera of this step (as in M1), so aim never depends on when
  // the last frame was drawn: identical trajectories at every frame rate. The drawn view is this
  // camera rounded to whole pixels, so the reticle sits within half a pixel of the aim point.
  applyAim(world, input, (x, y) => screen.toWorld(x, y, world.cam));
}

// Controller diagnostics page keys (debug overlay open, pad page shown).
function padPageKeys() {
  if (!world.debug.on) return;
  if (input.pressed('devPadPage')) world.debug.page = world.debug.page === 'pad' ? 'main' : 'pad';
  if (world.debug.page !== 'pad') return;
  const c = input.stick.cfg;
  const set = (patch, msg) => { input.setStickCfg({ ...c, ...patch }); toast(world, msg); };
  if (input.pressed('devPadDeadDown')) set({ deadzone: Math.max(0.02, +(c.deadzone - 0.01).toFixed(2)) }, 'Stick deadzone -');
  if (input.pressed('devPadDeadUp')) set({ deadzone: Math.min(0.6, +(c.deadzone + 0.01).toFixed(2)) }, 'Stick deadzone +');
  if (input.pressed('devPadHyst')) set({ hysteresis: c.hysteresis ? 0 : 0.03 }, `Hysteresis ${c.hysteresis ? 'OFF' : 'ON'}`);
  if (input.pressed('devPadLayout')) input.layoutOverride = (input.layoutOverride + 1) % 4;
  if (input.pressed('devPadLegacy')) input.toggleLegacy();
  if (input.pressed('devPadReset')) { input.resetStickCfg(); toast(world, 'Stick settings reset to defaults'); }
}

function stepMenu() {
  const wasOpen = menu.open;
  if (menu.open) updateMenu(menu, input, world, menuActions);
  else openMenu(menu);
  // Presses made while paused must not leak into the game (buffered sword / jump, latched presses).
  if (wasOpen !== menu.open || !menu.open) clearTransientInput(world);
  input.takeWheel();
}

function step(dt) {
  input.poll();
  // Dev/capture hook: lets an external driver (tools/capture) script input step by step.
  if (window.JUMP && window.JUMP.onStep) window.JUMP.onStep(world, input);
  if (menu.open || input.pressed('menu')) stepMenu();
  else {
    padPageKeys();
    updateAim();
    stepGame(world, input, dt);
  }
  input.endStep();
}

loadLevel(world, startingLevel());
// ?switch=manual|assisted|sequence: session override, the saved preference is untouched.
if (SWITCH_MODES.includes(params.get('switch'))) setSwitchMode(world, params.get('switch'), { save: false });

let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  // Manual mode (capture tooling): the driver advances the simulation itself via JUMP.advance.
  if (window.JUMP && window.JUMP.manual) acc = 0;
  let steps = 0;
  while (acc >= STEP) {
    step(STEP);
    acc -= STEP;
    steps++;
  }
  // Above 120 Hz some frames run no simulation step. Still sample the pad and refresh the
  // aim so the reticle and held weapon show the newest stick direction every frame.
  if (!steps && !menu.open && !(window.JUMP && window.JUMP.manual) && !input.stick.cfg.legacy) {
    input.poll();
    updateAim();
  }
  screen.canvas.style.cursor = menu.open ? 'default' : 'none';
  render(screen, world, input, menu);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.JUMP = {
  world,
  input,
  menu,
  step,
  loadLevel: id => loadLevel(world, id),
  respawn: () => respawn(world),
  MOVE,
  tuning: TUNING,
  stations: () => stations(world),
  goToStation: i => goToStation(world, i),
  setCameraMode: m => setCameraMode(world, m),
  setSwitchMode: (m, opts) => setSwitchMode(world, m, opts),
  hud: HUD,
  refill: () => refillAll(world),
  fire: () => fireWeapon(world, { held: false }),
  switchWeapon: i => switchWeapon(world, i),
  screen,
  // Capture tooling: run n fixed steps and redraw, independent of the display's frame rate.
  advance(n = 1) {
    for (let i = 0; i < n; i++) step(STEP);
    render(screen, world, input, menu);
  },
};
