// Pure gameplay simulation: world state, level loading and the fixed-step update.
// No DOM, canvas or audio setup lives here, so the same code runs in the browser
// (js/main.js) and in the Node test/measurement harness (tests/harness.mjs).
import { norm } from './core/math.js';
import { play } from './core/audio.js';
import { Level } from './world/level.js';
import { Effects } from './world/effects.js';
import { createProps, updateProps } from './world/props.js';
import { createPlayer, resetPlayer, updatePlayer, weaponPivot } from './entities/player.js';
import { createEnemy, updateEnemy } from './entities/enemy.js';
import { WEAPONS, createArsenal, resetArsenal, giveWeapon, updateArsenal, updateWeapons } from './weapons/arsenal.js';
import { snapCamera, updateCamera } from './render/camera.js';
import tutorial from './levels/tutorial.js';
import testRoom from './levels/test-room.js';

export const LEVELS = { tutorial, test: testRoom };
export const DONE_KEY = 'jump.tutorialDone';
const TOAST_TIME = 3;

const AIM_HOW = { keys: 'Aim with the mouse, click to fire', pad: 'Aim with the right stick, RT to fire' };
const FINISHED = {
  keys: 'Tutorial complete! Welcome to the test room. TAB opens the menu, H shows every control',
  pad: 'Tutorial complete! Welcome to the test room. START opens the menu, SELECT shows every control',
};

export function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    return;
  }
}

export function createWorld() {
  return {
    t: 0,
    levelId: null,
    level: null,
    player: createPlayer(),
    enemies: [],
    props: null,
    effects: new Effects(),
    cam: { x: 0, y: 0 },
    arsenal: null,
    spawn: null,
    toast: null,
    showHelp: true,
  };
}

export function toast(world, text) {
  world.toast = { text, t: TOAST_TIME };
}

export function loadLevel(world, id) {
  const def = LEVELS[id], player = world.player;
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

export function respawn(world) {
  resetPlayer(world.player, world.spawn);
  resetArsenal(world);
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
export function aimAt(world, x, y) {
  const p = world.player, pv = weaponPivot(p);
  const a = norm(x - pv.x, y - pv.y);
  if (a.len > 1) p.aim = { x: a.x, y: a.y };
}

export function stepGame(world, input, dt) {
  const player = world.player;
  world.t += dt;
  if (input.pressed('reset')) respawn(world);
  if (input.pressed('help')) world.showHelp = !world.showHelp;
  updateArsenal(world, input, dt);
  updatePlayer(world, input, dt);
  if (world.level.isBelowWorld(player.y)) respawn(world);
  updateProps(world, dt, world.hooks || (world.hooks = propHooks(world)));
  updateWeapons(world, dt);
  for (const e of world.enemies) updateEnemy(world, e, dt);
  world.effects.update(dt);
  if (world.toast) world.toast.t -= dt;
  updateCamera(world, dt);
}
