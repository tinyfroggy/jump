// The home scene behind the title menu (M4): the Crucible Spire at night, embers rising from the
// foundry, the JUMP logo. Drawn into the low-res view from wall-clock time only: the simulation
// is not stepped (and not even drawn) while the title is open.
import { VIEW_W, VIEW_H } from '../config.js';
import { uiArt, envArt } from '../env/kit.js';
import { hash01 } from '../env/rng.js';
import { ENV_OPTS } from '../env/env.js';

function tile(g, img, ox, oy) {
  const w = img.width, h = img.height;
  ox = ((ox % w) + w) % w;
  oy = ((oy % h) + h) % h;
  for (let y = oy - h; y < VIEW_H; y += h) for (let x = ox - w; x < VIEW_W; x += w) g.drawImage(img, x, y);
}

export function drawHome(g, t) {
  const still = ENV_OPTS.reduceMotion, tt = still ? 0 : t;
  // Sky: a dark crimson-to-violet night, in bands (pixel-art gradient).
  const bands = ['#0a0710', '#0e0914', '#130b18', '#190d1c', '#1f0f1e', '#27111e', '#2f131c'];
  const bh = Math.ceil(VIEW_H / bands.length);
  bands.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * bh, VIEW_W, bh); });
  // Far and mid layers of the Spire and the Heart, drifting slowly.
  const far = envArt('p_spire_far', 'spire', 'deep'), mid = envArt('p_heart_mid', 'heart', 'back');
  g.globalAlpha = 0.55;
  if (far) tile(g, far[0], -Math.floor(tt * 3), 40);
  g.globalAlpha = 0.8;
  if (mid) tile(g, mid[0], -Math.floor(tt * 7), 80);
  g.globalAlpha = 1;
  // The tower, right of centre, windows flickering.
  const tower = uiArt('ui_tower');
  if (tower) {
    const img = tower[Math.floor(tt * 1.5) % tower.length];
    g.drawImage(img, Math.round(VIEW_W * 0.66 - img.width / 2), VIEW_H - img.height);
  }
  // Foundry glow along the bottom.
  for (let i = 0; i < 6; i++) {
    g.fillStyle = `rgba(240,110,40,${(0.05 - i * 0.008).toFixed(3)})`;
    g.fillRect(0, VIEW_H - 8 - i * 6, VIEW_W, 8 + i * 6);
  }
  // Embers: stateless, a pure function of time.
  const n = still ? 18 : 46;
  for (let i = 0; i < n; i++) {
    const h1 = hash01(i, 1), h2 = hash01(i, 2), h3 = hash01(i, 3);
    const life = 5 + h3 * 6, p = ((tt / life + h1) % 1);
    const x = Math.round((h2 * VIEW_W + Math.sin(tt * 0.7 + i) * 6 + p * 20) % VIEW_W);
    const y = Math.round(VIEW_H + 4 - p * (VIEW_H * 0.9));
    g.globalAlpha = (1 - p) * (0.5 + 0.5 * h3);
    g.fillStyle = h3 > 0.7 ? '#ffd080' : '#f08a30';
    g.fillRect(x, y, 1, 1);
  }
  g.globalAlpha = 1;
  // Logo, top centre-left, with its glow frame breathing.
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
