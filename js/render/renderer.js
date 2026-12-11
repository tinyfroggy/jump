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
import { drawChapterBack, drawChapterWorld, drawChapterHud, hidePlayer, zoneCardShowing } from '../chapter/render.js';
import { envActive, drawEnvBack, drawEnvWorldBack, drawEnvWorldFront, drawVignette } from '../env/env.js';
import { drawHome, homeVisible } from '../ui/home.js';
import { drawFps } from '../ui/fps.js';
import { drawWorksWorld, drawWorksFront, drawWorksHud, worksHidePlayer } from '../works/render.js';
import { drawWorksTitle } from '../works/title.js';

const PAD_RETICLE = 40;

function drawPlayer(g, world) {
  const p = world.player, s = playerSprite(p);
  const x = p.x + p.w / 2, y = p.y + p.h - s.img.height / 2;
  // Hurt: blink. Dash invulnerability: faint cyan ghost under the sprite.
  if (p.hurtT > 0 && Math.floor(p.hurtT * 30) % 2 === 0) g.globalAlpha = 0.35;
  // Chapter damage invulnerability: a slower blink for as long as it lasts.
  if (p.iframeT > 0 && Math.floor(p.iframeT * 12) % 2 === 0) g.globalAlpha = 0.45;
  drawSprite(g, s.img, x, y, { flip: s.flip });
  g.globalAlpha = 1;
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
  screen.sync();
  const g = screen.g;
  g.imageSmoothingEnabled = false;
  // Title / home menus: the animated home scene replaces the world (the world is neither stepped
  // nor drawn while the title is open).
  if (homeVisible(menu) && envActive()) {
    // Capture tooling may pin the clock (JUMP.homeT); otherwise wall-clock time.
    const J = typeof window !== 'undefined' && window.JUMP;
    const homeT = J && J.homeT != null ? J.homeT : performance.now() / 1000;
    // The whole game's title (The Unending Works) has its own scene; the M4 home stays for the chapter.
    if (menu.root === 'works') drawWorksTitle(g, homeT);
    else drawHome(g, homeT);
    screen.present();
    drawMenu(screen, menu, world, input.padActive);
    drawFps(screen);
    return;
  }
  const cam = cameraView(world);
  const ch = world.chapter, env = envActive();
  // M4 environment (presentation only): parallax, composed back wall, machinery, light, ambience.
  if (env) drawEnvBack(g, world, cam);
  else {
    g.fillStyle = '#0d0a12';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    if (ch) drawChapterBack(g, world, cam);
  }
  g.save();
  g.translate(-cam.x, -cam.y);
  if (env) drawEnvWorldBack(g, world, cam);
  g.drawImage(world.level.canvas, 0, 0);
  if (env) {
    drawEnvWorldFront(g, world, cam);
    // Vignette over the environment only: gameplay sprites drawn after it are never darkened.
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    drawVignette(g);
    g.restore();
  }
  const wk = world.works;
  if (ch || wk) drawChapterWorld(g, world); // animated tiles and gates (rooms of both modes)
  if (wk) drawWorksWorld(g, world);
  renderProps(g, world);
  for (const e of world.enemies) renderEnemy(g, e, world);
  renderWeaponsWorld(g, world);
  world.effects.renderGhosts(g);
  const hide = (ch && hidePlayer(world)) || (wk && worksHidePlayer(world));
  if (!hide) drawPlayer(g, world);
  // While slashing, the blade replaces the held weapon for the slash's duration (visual only).
  if (!hide) renderHeldWeapon(g, world, !!world.sword.slash);
  if (!hide) renderSword(g, world);
  renderWeaponsOverlay(g, world);
  renderHostiles(g, world);
  if (wk) drawWorksFront(g, world);
  world.effects.render(g);
  if (world.debug.on) drawDebugWorld(g, world);
  // No crosshair while a menu, a finished chapter or a Works screen (dialog, rest, map, scene, fade) is up.
  const wkBusy = wk && (wk.ui || wk.fade);
  if (!menu.open && !(ch && ch.finished) && !wkBusy) drawCrosshair(g, crosshairAt(screen, world, input));
  g.restore();
  screen.present();
  // Capture tooling only (room recognition without labels): JUMP.noHud hides HUD and banners.
  const noHud = typeof window !== 'undefined' && window.JUMP && window.JUMP.noHud;
  if (!noHud) drawHud(screen, world, input.padActive, menu.open || (ch && zoneCardShowing(world)) || !!(wk && wk.ui), { weapons: !wk });
  if (ch && !noHud) drawChapterHud(screen, world);
  if (wk) drawWorksHud(screen, world, cam, input.padActive, { menuOpen: menu.open, noHud });
  if (world.debug.on) drawDebugPanel(screen, world, cam, input);
  drawMenu(screen, menu, world, input.padActive);
  drawFps(screen);
}
