// The home scene behind the title menu: M4.1 hero scene (js/ui/home-scene.js), the JUMP logo. Drawn into the low-res view from wall-clock time only: the simulation
// is not stepped (and not even drawn) while the title is open.
import { VIEW_W, VIEW_H } from '../config.js';
import { uiArt } from '../env/kit.js';
import { ART, drawSprite } from '../core/art.js';
import { homeScene } from './home-scene.js';
import { PARALLAX_MARGIN as M } from '../env/scene.js';
import { hash01 } from '../env/rng.js';
import { ENV_OPTS, drawVignette } from '../env/env.js';

export function drawHome(g, t) {
  const still = ENV_OPTS.reduceMotion, tt = still ? 0 : t;
  const { built, def } = homeScene(ENV_OPTS);
  g.drawImage(built.far, -M, -M);
  g.drawImage(built.mid, -M, -M);
  // Steam from the stacks below: stateless puffs (a pure function of time), dithered pale haze.
  g.fillStyle = '#b8b4c0';
  for (const [sx, sy] of def.steam || []) {
    for (let i = 0; i < 14; i++) {
      const h1 = hash01(i, sx, 1), h2 = hash01(i, sy, 2), life = 4 + h2 * 3, p = (tt / life + h1) % 1;
      const r = 2 + p * 9, x = sx + Math.sin(tt * 0.5 + i) * 2 + p * p * 26, y = sy - p * 90;
      g.globalAlpha = (1 - p) * 0.16;
      g.fillRect(Math.round(x - r), Math.round(y - r * 0.6), Math.round(r * 2), Math.round(r * 1.2));
    }
  }
  g.globalAlpha = 1;
  g.drawImage(built.wall, 0, 0);
  // Same place as the Works title: over the backdrop, before the hero, so the Vignette
  // setting frames this scene too without ever darkening the character or the menu.
  drawVignette(g);
  // The hero, facing the menu. Idle breathing unless motion is reduced.
  // The title portrait (40x56, same character as the 16x18 game sprite) if baked, else the idle sprite.
  const big = ART.hero_title && ART.hero_title.length && ART.hero_title[0].width > 20;
  const frames = big ? ART.hero_title : ART.player_idle;
  if (frames && frames.length) {
    const img = frames[still ? 0 : Math.floor(tt * (big ? 1.6 : 2.5)) % frames.length];
    drawSprite(g, img, def.hero.x, def.hero.y - img.height / 2, { flip: big ? false : def.hero.flip }); // the portrait is drawn facing left
  }
  // Embers rising from the foundry: stateless, sparse.
  const n = still ? 10 : 26;
  for (let i = 0; i < n; i++) {
    const h1 = hash01(i, 1), h2 = hash01(i, 2), h3 = hash01(i, 3);
    const life = 5 + h3 * 6, p = ((tt / life + h1) % 1);
    const x = Math.round((h2 * VIEW_W * 0.75 + Math.sin(tt * 0.7 + i) * 6 + p * 20) % VIEW_W);
    const y = Math.round(VIEW_H + 4 - p * (VIEW_H * 0.6));
    g.globalAlpha = (1 - p) * (0.4 + 0.4 * h3);
    g.fillStyle = h3 > 0.7 ? '#ffd080' : '#f08a30';
    g.fillRect(x, y, 1, 1);
  }
  g.globalAlpha = 1;
  // Logo, top left above the menu.
  const logo = uiArt('ui_logo');
  if (logo) {
    const img = logo[Math.floor(tt * 1.2) % logo.length];
    g.drawImage(img, Math.round(VIEW_W * 0.27 - img.width / 2), 14);
  }
}

// Whether the title (home) scene replaces the world view for this menu state.
export function homeVisible(menu) {
  return !!(menu.open && (menu.screen === 'title' || menu.home));
}
