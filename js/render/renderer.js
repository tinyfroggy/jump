import { VIEW_W, VIEW_H } from '../config.js';
import { blinkOn, flashesReduced } from '../core/flash.js';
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
import { drawWorksWorld, drawWorksFront, drawWorksHud, worksHidePlayer } from '../works/view/render.js';
import { drawWorksTitle } from '../works/view/title.js';
import { worksLook, sceneFrame, drawSceneBack, sceneTerrain, drawSceneBlocks, drawSceneLight, drawSceneWorld, drawSceneFront, withSceneArt, drawLookHero, drawLookHeroDeath, drawLookTrail, heroOwnsBlade } from '../works/view/look.js';

const PAD_RETICLE = 40;

// Draw only the visible part of a full-room plate (same slicing as js/env/env.js):
// (destX,destY) is the plate origin in current space, (viewX,viewY) the view's top-left
// there. 1:1 whole-rect blit of the visible sub-rect — identical pixels, no megapixel
// source declared per frame. Unknown-size images (tooling fakes) fall back to a whole draw.
function drawSliced(g, img, destX, destY, viewX, viewY) {
  if (!img) return;
  if (!Number.isFinite(img.width) || !Number.isFinite(img.height) || img.width <= 0 || img.height <= 0) {
    g.drawImage(img, destX, destY);
    return;
  }
  const sx = Math.max(0, Math.floor(viewX - destX)), sy = Math.max(0, Math.floor(viewY - destY));
  const ex = Math.min(img.width, Math.ceil(viewX + VIEW_W - destX)), ey = Math.min(img.height, Math.ceil(viewY + VIEW_H - destY));
  if (ex > sx && ey > sy) g.drawImage(img, sx, sy, ex - sx, ey - sy, destX + sx, destY + sy, ex - sx, ey - sy);
}

function drawPlayer(g, world) {
  const p = world.player, s = playerSprite(p, world.sword && world.sword.slash);
  const x = p.x + p.w / 2, y = p.y + p.h - s.img.height / 2;
  // Hurt: blink. Dash invulnerability: faint cyan ghost under the sprite.
  // Reduce flashes: the same see-through look, held steady instead of blinking (ANIM-5).
  if (p.hurtT > 0 && blinkOn(p.hurtT, 30)) g.globalAlpha = flashesReduced() ? 0.6 : 0.35;
  // Chapter damage invulnerability: a slower blink for as long as it lasts.
  if (p.iframeT > 0 && blinkOn(p.iframeT, 12)) g.globalAlpha = flashesReduced() ? 0.6 : 0.45;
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
  // The Works' B3 look (js/works/view/look.js): its art everywhere in the Works, and in a scene room
  // (B6) its backdrop, terrain and dust in place of the M4 environment.
  const look = worksLook(world, cam), scene = look && look.scene;
  const sf = scene ? sceneFrame(world, cam) : null; // one frame context for every scene hook this render
  // M4 environment (presentation only): parallax, composed back wall, machinery, light, ambience.
  if (scene) drawSceneBack(g, world, cam, scene, sf);
  else if (env) drawEnvBack(g, world, cam);
  else {
    g.fillStyle = '#0d0a12';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    if (ch) drawChapterBack(g, world, cam);
  }
  g.save();
  g.translate(-cam.x, -cam.y);
  if (scene) {
    drawSliced(g, sceneTerrain(world.level, world, cam, scene, sf), 0, 0, cam.x, cam.y);
    drawSceneBlocks(g, world, cam, scene, sf); // animated custom blocks live over the baked plate
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    drawSceneLight(g, world, cam, scene, sf);
    g.restore();
    drawSceneWorld(g, world, cam, scene, sf);
    // Vignette over the scene room (R4-2): the same place as the env branch below — over
    // backdrop, terrain and dressing, before the animated tiles and sprites drawn next,
    // so gameplay sprites are never darkened. Every Works room is a scene room, so without
    // this the Video > Vignette setting did nothing anywhere in the Works.
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    drawVignette(g);
    g.restore();
  } else {
    if (env) drawEnvWorldBack(g, world, cam);
    drawSliced(g, world.level.canvas, 0, 0, cam.x, cam.y);
    if (env) {
      drawEnvWorldFront(g, world, cam);
      // Vignette over the environment only: gameplay sprites drawn after it are never darkened.
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      drawVignette(g);
      g.restore();
    }
  }
  const wk = world.works;
  // animated tiles and gates (rooms of both modes)
  if (scene) withSceneArt(() => drawChapterWorld(g, world), scene);
  else if (ch || wk) drawChapterWorld(g, world);
  if (wk) drawWorksWorld(g, world);
  renderProps(g, world);
  for (const e of world.enemies) renderEnemy(g, e, world);
  renderWeaponsWorld(g, world);
  // Dash trail: with the look active B3 draws its own trail instead of the player_* ghosts
  // (falling back to them when the hero was redrawn); the chapter keeps the ghosts.
  if (!(look && drawLookTrail(g, world))) world.effects.renderGhosts(g);
  const hide = (ch && hidePlayer(world)) || (wk && worksHidePlayer(world));
  // Upside down under the Gravity Bell (js/works/world/traps.js): the hero is drawn mirrored about its middle.
  const upside = world.player.gravSign === -1;
  if (upside) { const cy = world.player.y + world.player.h / 2; g.save(); g.translate(0, cy * 2); g.scale(1, -1); }
  let ownBlade = false;
  if (hide) { if (look && wk) drawLookHeroDeath(g, world); }
  else if (look && drawLookHero(g, world)) ownBlade = heroOwnsBlade();
  else drawPlayer(g, world);
  if (upside) g.restore();
  // While slashing, the blade replaces the held weapon for the slash's duration (visual only).
  if (!hide) renderHeldWeapon(g, world, !!world.sword.slash);
  if (!hide) renderSword(g, world, ownBlade);
  renderWeaponsOverlay(g, world);
  renderHostiles(g, world);
  if (wk) drawWorksFront(g, world);
  world.effects.render(g);
  // MV-04 scene foreground (occluders in front of the play space; kept sparse and see-through).
  if (scene) drawSceneFront(g, world, cam, scene, sf);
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
