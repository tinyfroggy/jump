import { STEP, MOVE } from './config.js';
import { norm } from './core/math.js';
import { bakeArt } from './core/art.js';
import { Input } from './core/input.js';
import { Level, ENEMY_SPAWNS } from './world/level.js';
import { Effects } from './world/effects.js';
import { createPlayer, resetPlayer, updatePlayer, weaponPivot } from './entities/player.js';
import { createEnemy, updateEnemy } from './entities/enemy.js';
import { WEAPONS, createArsenal, resetArsenal, updateArsenal, updateWeapons, fireWeapon, switchWeapon } from './weapons/arsenal.js';
import { Screen } from './render/screen.js';
import { snapCamera, updateCamera } from './render/camera.js';
import { render } from './render/renderer.js';

const MAX_FRAME = 0.1;

bakeArt();
const level = new Level();
level.bake();
const screen = new Screen(document.getElementById('screen'));
const input = new Input(screen.canvas);
const player = createPlayer();

const world = {
  t: 0,
  level,
  player,
  enemies: ENEMY_SPAWNS.map(spawn => createEnemy(spawn)),
  effects: new Effects(),
  cam: { x: 0, y: 0 },
  arsenal: createArsenal(player),
  showHelp: true,
};
snapCamera(world);

function respawn() {
  resetPlayer(player);
  resetArsenal(world);
}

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

function step(dt) {
  world.t += dt;
  input.poll();
  updateAim();
  if (input.pressed('reset')) respawn();
  if (input.pressed('help')) world.showHelp = !world.showHelp;
  updateArsenal(world, input, dt);
  updatePlayer(world, input, dt);
  if (level.isBelowWorld(player.y)) respawn();
  updateWeapons(world, dt);
  for (const e of world.enemies) updateEnemy(world, e, dt);
  world.effects.update(dt);
  updateCamera(world, dt);
  input.endStep();
}

let last = performance.now(), acc = 0;
function frame(now) {
  acc += Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  while (acc >= STEP) {
    step(STEP);
    acc -= STEP;
  }
  render(screen, world, input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.JUMP = {
  world,
  input,
  step,
  MOVE,
  tuning: Object.fromEntries(WEAPONS.map(w => [w.id, w.tuning])),
  fire: () => fireWeapon(world),
  switchWeapon: i => switchWeapon(world, i),
  respawn,
};
