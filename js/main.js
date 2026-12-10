import { STEP, MOVE } from './config.js';
import { bakeArt } from './core/art.js';
import { Input } from './core/input.js';
import { WEAPONS, fireWeapon, switchWeapon, setAutoSwap } from './weapons/arsenal.js';
import { Screen } from './render/screen.js';
import { render } from './render/renderer.js';
import { createMenu, openMenu, updateMenu } from './ui/menu.js';
import { LEVELS, DONE_KEY, storageGet, createWorld, loadLevel, respawn, aimAt, stepGame } from './game.js';

const MAX_FRAME = 0.1;

bakeArt();
const screen = new Screen(document.getElementById('screen'));
const input = new Input(screen.canvas);
const menu = createMenu();
const world = createWorld();
const player = world.player;

function startingLevel() {
  const asked = new URLSearchParams(location.search).get('level');
  if (LEVELS[asked]) return asked;
  return storageGet(DONE_KEY) ? 'test' : 'tutorial';
}

const menuActions = {
  restart: () => respawn(world),
  tutorial: () => loadLevel(world, 'tutorial'),
  test: () => loadLevel(world, 'test'),
  help: () => { world.showHelp = !world.showHelp; },
  autoSwap: () => setAutoSwap(world, !world.arsenal.autoSwap),
};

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
  if (menu.open) updateMenu(menu, input, world, menuActions);
  else openMenu(menu);
  input.takeWheel();
}

function step(dt) {
  input.poll();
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
  tuning: Object.fromEntries(WEAPONS.map(w => [w.id, w.tuning])),
  fire: () => fireWeapon(world),
  switchWeapon: i => switchWeapon(world, i),
};
