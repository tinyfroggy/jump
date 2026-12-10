import { VIEW_W, VIEW_H } from '../config.js';
import { drawSprite } from '../core/art.js';
import { playerSprite, weaponPivot } from '../entities/player.js';
import { renderEnemy } from '../entities/enemy.js';
import { renderHostiles } from '../entities/hostile.js';
import { renderProps } from '../world/props.js';
import { renderWeaponsWorld, renderHeldWeapon, renderWeaponsOverlay } from '../weapons/arsenal.js';
import { renderSword } from '../abilities/sword.js';
import { drawHud } from '../ui/hud.js';
import { drawMenu } from '../ui/menu.js';
import { drawDebugWorld, drawDebugPanel } from '../ui/debug.js';
import { cameraView } from './camera.js';

const PAD_RETICLE = 40;

function drawPlayer(g, world) {
  const p = world.player, s = playerSprite(p);
  const x = p.x + p.w / 2, y = p.y + p.h - s.img.height / 2;
  // Hurt: blink. Dash invulnerability: faint cyan ghost under the sprite.
  if (p.hurtT > 0 && Math.floor(p.hurtT * 30) % 2 === 0) g.globalAlpha = 0.35;
  drawSprite(g, s.img, x, y, { flip: s.flip });
  g.globalAlpha = 1;
}

function crosshairAt(screen, world, input) {
  const p = world.player;
  if (!input.padActive) return screen.toWorld(input.mouseX, input.mouseY, world.viewCam || world.cam);
  const pv = weaponPivot(p);
  return { x: pv.x + p.aim.x * PAD_RETICLE, y: pv.y + p.aim.y * PAD_RETICLE };
}

function drawCrosshair(g, at) {
  const x = Math.round(at.x), y = Math.round(at.y);
  g.fillStyle = '#fff2a0';
  g.fillRect(x - 4, y, 3, 1);
  g.fillRect(x + 2, y, 3, 1);
  g.fillRect(x, y - 4, 1, 3);
  g.fillRect(x, y + 2, 1, 3);
}

export function render(screen, world, input, menu) {
  screen.sync();
  const g = screen.g, cam = cameraView(world);
  // The exact (unshaken, integer) view the player sees this frame. Mouse aim is resolved
  // against it, so the aim always points at the world point under the cursor as displayed.
  world.viewCam = { x: Math.round(world.cam.x), y: Math.round(world.cam.y) };
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#0d0a12';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.save();
  g.translate(-cam.x, -cam.y);
  g.drawImage(world.level.canvas, 0, 0);
  renderProps(g, world);
  for (const e of world.enemies) renderEnemy(g, e, world);
  renderWeaponsWorld(g, world);
  world.effects.renderGhosts(g);
  drawPlayer(g, world);
  // While slashing, the blade replaces the held weapon for the slash's duration (visual only).
  renderHeldWeapon(g, world, !!world.sword.slash);
  renderSword(g, world);
  renderWeaponsOverlay(g, world);
  renderHostiles(g, world);
  world.effects.render(g);
  if (world.debug.on) drawDebugWorld(g, world);
  if (!menu.open) drawCrosshair(g, crosshairAt(screen, world, input));
  g.restore();
  screen.present();
  drawHud(screen, world, input.padActive);
  if (world.debug.on) drawDebugPanel(screen, world, cam, input);
  drawMenu(screen, menu, world, input.padActive);
}
