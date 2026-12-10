import { VIEW_W, VIEW_H } from '../config.js';
import { drawSprite } from '../core/art.js';
import { playerSprite, weaponPivot } from '../entities/player.js';
import { renderEnemy } from '../entities/enemy.js';
import { renderProps } from '../world/props.js';
import { currentWeapon, renderWeaponsWorld, renderHeldWeapon, renderWeaponsOverlay } from '../weapons/arsenal.js';
import { drawHud } from '../ui/hud.js';
import { drawMenu } from '../ui/menu.js';
import { cameraView } from './camera.js';

const PAD_RETICLE = 40;

function drawPlayer(g, p) {
  const s = playerSprite(p);
  drawSprite(g, s.img, p.x + p.w / 2, p.y + p.h - s.img.height / 2, { flip: s.flip });
}

function crosshairAt(screen, world, input) {
  const p = world.player;
  if (!input.padActive) return screen.toWorld(input.mouseX, input.mouseY, world.cam);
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
  const g = screen.g, cam = cameraView(world);
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#0d0a12';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.save();
  g.translate(-cam.x, -cam.y);
  g.drawImage(world.level.canvas, 0, 0);
  renderProps(g, world);
  for (const e of world.enemies) renderEnemy(g, e);
  renderWeaponsWorld(g, world);
  world.effects.renderGhosts(g);
  drawPlayer(g, world.player);
  renderHeldWeapon(g, world);
  renderWeaponsOverlay(g, world);
  world.effects.render(g);
  if (currentWeapon(world) && !menu.open) drawCrosshair(g, crosshairAt(screen, world, input));
  g.restore();
  screen.present();
  drawHud(screen, world, input.padActive);
  drawMenu(screen, menu, world, input.padActive);
}
