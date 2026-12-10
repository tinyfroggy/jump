import { STEP, MOVE } from './config.js';
import { bakeArt } from './core/art.js';
import { Input } from './core/input.js';
import { fireWeapon, switchWeapon, setAutoSwap } from './weapons/arsenal.js';
import { Screen } from './render/screen.js';
import { render } from './render/renderer.js';
import { createMenu, openMenu, updateMenu } from './ui/menu.js';
import * as TUNING from './tuning.js';
import { LEVELS, DONE_KEY, storageGet, createWorld, loadLevel, respawn, aimAt, stepGame, stations, goToStation, refillAll, clearTransientInput } from './game.js';

const MAX_FRAME = 0.1;

bakeArt();
const screen = new Screen(document.getElementById('screen'));
const input = new Input(screen.canvas);
const menu = createMenu();
const world = createWorld();
const player = world.player;
const params = new URLSearchParams(location.search);
if (params.has('debug')) world.debug.on = true;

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
  autoSwap: () => setAutoSwap(world, !world.arsenal.autoSwap),
  stationList: () => stations(world),
  goToStation: i => goToStation(world, i),
};
menu.actions = menuActions;

function updateAim() {
  if (input.padAim) {
    player.aim = input.padAim;
    return;
  }
  if (input.padActive) return;
  const m = screen.toWorld(input.mouseX, input.mouseY, world.cam);
  aimAt(world, m.x, m.y);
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
    updateAim();
    stepGame(world, input, dt);
  }
  input.endStep();
}

loadLevel(world, startingLevel());

let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  // Manual mode (capture tooling): the driver advances the simulation itself via JUMP.advance.
  if (window.JUMP && window.JUMP.manual) acc = 0;
  while (acc >= STEP) {
    step(STEP);
    acc -= STEP;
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
