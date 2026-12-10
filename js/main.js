import { STEP, MOVE } from './config.js';
import { norm } from './core/math.js';
import { bakeArt } from './core/art.js';
import { play } from './core/audio.js';
import { Input } from './core/input.js';
import { Level } from './world/level.js';
import { Effects } from './world/effects.js';
import { createProps, updateProps } from './world/props.js';
import { createPlayer, resetPlayer, updatePlayer, weaponPivot } from './entities/player.js';
import { createEnemy, updateEnemy } from './entities/enemy.js';
import { WEAPONS, createArsenal, resetArsenal, giveWeapon, updateArsenal, updateWeapons, fireWeapon, switchWeapon, setAutoSwap } from './weapons/arsenal.js';
import { Screen } from './render/screen.js';
import { snapCamera, updateCamera } from './render/camera.js';
import { render } from './render/renderer.js';
import { createMenu, openMenu, updateMenu } from './ui/menu.js';
import tutorial from './levels/tutorial.js';
import testRoom from './levels/test-room.js';

const LEVELS = { tutorial, test: testRoom };
const DONE_KEY = 'jump.tutorialDone';
const MAX_FRAME = 0.1;
const TOAST_TIME = 3;

const AIM_HOW = { keys: 'Aim with the mouse, click to fire', pad: 'Aim with the right stick, RT to fire' };
const FINISHED = {
  keys: 'Tutorial complete! Welcome to the test room. TAB opens the menu, H shows every control',
  pad: 'Tutorial complete! Welcome to the test room. START opens the menu, SELECT shows every control',
};

function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
}

bakeArt();
const screen = new Screen(document.getElementById('screen'));
const input = new Input(screen.canvas);
const menu = createMenu();
const player = createPlayer();

const world = {
  t: 0,
  levelId: null,
  level: null,
  player,
  enemies: [],
  props: null,
  effects: new Effects(),
  cam: { x: 0, y: 0 },
  arsenal: null,
  spawn: null,
  toast: null,
  showHelp: true,
};

function toast(text) {
  world.toast = { text, t: TOAST_TIME };
}

function loadLevel(id) {
  const def = LEVELS[id];
  world.levelId = id;
  world.level = new Level(def);
  world.level.bake();
  world.spawn = { ...def.spawn };
  world.enemies = def.enemies.map(spawn => createEnemy(spawn));
  world.props = createProps(def);
  world.effects = new Effects();
  world.arsenal = createArsenal(player, def.weapons === 'all' ? WEAPONS.map(w => w.id) : def.weapons);
  world.showHelp = def.showHelp;
  world.toast = null;
  player.facing = 1;
  player.aim = { x: 1, y: 0 };
  resetPlayer(player, world.spawn);
  snapCamera(world);
}

function respawn() {
  resetPlayer(player, world.spawn);
  resetArsenal(world);
}

function startingLevel() {
  const asked = new URLSearchParams(location.search).get('level');
  if (LEVELS[asked]) return asked;
  return storageGet(DONE_KEY) ? 'test' : 'tutorial';
}

const propHooks = {
  pickup(id) {
    giveWeapon(world, id);
    play('pickup');
    const name = WEAPONS.find(w => w.id === id).name;
    toast({ keys: `Got the ${name}! ${AIM_HOW.keys}`, pad: `Got the ${name}! ${AIM_HOW.pad}` });
  },
  exit() {
    storageSet(DONE_KEY, '1');
    play('portal');
    loadLevel(LEVELS[world.levelId].next || 'test');
    toast(FINISHED);
  },
};

const menuActions = {
  restart: respawn,
  tutorial: () => loadLevel('tutorial'),
  test: () => loadLevel('test'),
  help: () => { world.showHelp = !world.showHelp; },
  autoSwap: () => setAutoSwap(world, !world.arsenal.autoSwap),
};

function updateAim() {
  if (input.padAim) {
    player.aim = input.padAim;
    return;
  }
  if (input.padActive) return;
  const m = screen.toWorld(input.mouseX, input.mouseY, world.cam), pv = weaponPivot(player);
  const a = norm(m.x - pv.x, m.y - pv.y);
  if (a.len > 1) player.aim = { x: a.x, y: a.y };
}

function stepMenu() {
  if (menu.open) updateMenu(menu, input, world, menuActions);
  else openMenu(menu);
  input.takeWheel();
}

function stepGame(dt) {
  world.t += dt;
  updateAim();
  if (input.pressed('reset')) respawn();
  if (input.pressed('help')) world.showHelp = !world.showHelp;
  updateArsenal(world, input, dt);
  updatePlayer(world, input, dt);
  if (world.level.isBelowWorld(player.y)) respawn();
  updateProps(world, dt, propHooks);
  updateWeapons(world, dt);
  for (const e of world.enemies) updateEnemy(world, e, dt);
  world.effects.update(dt);
  if (world.toast) world.toast.t -= dt;
  updateCamera(world, dt);
}

function step(dt) {
  input.poll();
  if (menu.open || input.pressed('menu')) stepMenu();
  else stepGame(dt);
  input.endStep();
}

loadLevel(startingLevel());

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
  loadLevel,
  respawn,
  MOVE,
  tuning: Object.fromEntries(WEAPONS.map(w => [w.id, w.tuning])),
  fire: () => fireWeapon(world),
  switchWeapon: i => switchWeapon(world, i),
};
