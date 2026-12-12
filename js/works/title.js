// The Unending Works: the title scene (the whole game's home screen). A composed, procedural view
// into the Works: cold brutalist shafts receding into dark, rows of pin lights, a lift car crawling
// down its cables, mist, dust in a cold beam from far above, the Works' stamp cut into the far wall,
// and one warm thing: a lit rest lamp on a ledge, the small figure beside it. The menu sits on the
// left under the JUMP logo; the scene's weight is on the right.
//
// Drawn into the low-res view from wall-clock time only (the simulation does not run under the
// title). The still layers are baked once per view size; the motion is a pure function of time.
import { VIEW_W, VIEW_H } from '../config.js';
import { ART, drawSprite, makeCanvas } from '../core/art.js';
import { uiArt } from '../env/kit.js';
import { hash01, makeRng } from '../env/rng.js';
import { ENV_OPTS } from '../env/env.js';

// Scene geometry (view px). The ledge and lamp bottom-right; the lift shaft right of centre.
export const TITLE_SCENE = {
  ledge: { x: 352, y: 228, w: 128 },
  lamp: { x: 432 },
  hero: { x: 398 },
  shaft: { x: 286, w: 30 },
  mark: { x: 372, y: 20 },
};

// MV-04: the Intake's cold metal at night, its far haze for the pin lights and the beam, the
// Vertebrae's tissue warmth far below, the Works' gold in the one lamp.
const SKY = ['#090a16', '#10122a', '#1c2035'];
let baked = null;

function bake() {
  const W = VIEW_W, H = VIEW_H, c = makeCanvas(W, H), g = c.getContext('2d'), rnd = makeRng(0x0417);
  // Depth: near-black at the top (the Works go up forever), a faint cold floor of haze below.
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, SKY[0]);
  sky.addColorStop(0.65, SKY[1]);
  sky.addColorStop(1, SKY[2]);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // Three ranks of slab towers, far to near: darker and finer far away, larger and edged near.
  const ranks = [
    { n: 15, w: [14, 26], top: [10, 90], body: '#11132a', edge: '#1a1e36', lights: 0.25, lit: 'rgba(145,168,167,0.45)' },
    { n: 10, w: [22, 40], top: [30, 120], body: '#14172e', edge: '#222840', lights: 0.4, lit: 'rgba(145,168,167,0.6)' },
    { n: 6, w: [34, 58], top: [60, 150], body: '#171a31', edge: '#2c344b', lights: 0.55, lit: 'rgba(201,196,170,0.7)' },
  ];
  for (const r of ranks) {
    for (let i = 0; i < r.n; i++) {
      const w = Math.round(r.w[0] + rnd() * (r.w[1] - r.w[0]));
      const x = Math.round((i + rnd() * 0.8) * (W + 40) / r.n - 20);
      if (r === ranks[2] && x > 250 && x < 330) continue; // keep the lift shaft clear
      const top = Math.round(r.top[0] + rnd() * (r.top[1] - r.top[0]));
      g.fillStyle = r.body;
      g.fillRect(x, top, w, H - top);
      g.fillStyle = r.edge;
      g.fillRect(x, top, 1, H - top);
      g.fillRect(x, top, w, 1);
      // Stepped crown and horizontal bands (poured stone, floor after floor).
      if (rnd() < 0.6) { g.fillStyle = r.body; g.fillRect(x + 3, top - 4, w - 6, 4); g.fillStyle = r.edge; g.fillRect(x + 3, top - 4, w - 6, 1); }
      g.fillStyle = 'rgba(9,10,22,0.35)';
      for (let y = top + 9; y < H; y += 9 + Math.floor(rnd() * 4)) g.fillRect(x + 1, y, w - 1, 1);
      // Pin lights: sparse windows, cold.
      g.fillStyle = r.lit;
      for (let y = top + 5; y < H - 10; y += 6) for (let xx = x + 3; xx < x + w - 2; xx += 4) if (rnd() < r.lights * 0.06) g.fillRect(xx, y, 1, 1);
    }
  }
  // The far wall's stamp field: a recessed panel the mark is cut into.
  const M = TITLE_SCENE.mark;
  g.fillStyle = '#0e1024';
  g.fillRect(M.x - 62, M.y - 10, 124, 42);
  g.fillStyle = '#343e54';
  g.fillRect(M.x - 62, M.y - 10, 124, 1);
  g.fillRect(M.x - 62, M.y + 31, 124, 1);
  g.fillRect(M.x - 62, M.y - 10, 1, 42);
  g.fillRect(M.x + 61, M.y - 10, 1, 42);
  // Lift shaft: two guide rails and cables, falling out of the frame.
  const S = TITLE_SCENE.shaft;
  g.fillStyle = '#0b0c1c';
  g.fillRect(S.x - 4, 0, S.w + 8, H);
  g.fillStyle = '#242a40';
  g.fillRect(S.x - 4, 0, 1, H);
  g.fillRect(S.x + S.w + 3, 0, 1, H);
  for (let y = 4; y < H; y += 22) { g.fillStyle = '#242a40'; g.fillRect(S.x - 4, y, S.w + 8, 1); }
  g.fillStyle = '#343e54';
  g.fillRect(S.x + 6, 0, 1, H);
  g.fillRect(S.x + S.w - 7, 0, 1, H);
  // Near ledge: heavy stone, one step down at its lip, a rail.
  const L = TITLE_SCENE.ledge;
  g.fillStyle = '#10122a';
  g.fillRect(L.x, L.y, L.w, H - L.y);
  g.fillStyle = '#849096';
  g.fillRect(L.x, L.y, L.w, 1);
  g.fillStyle = '#242a40';
  g.fillRect(L.x, L.y + 1, L.w, 3);
  g.fillRect(L.x - 6, L.y + 10, 8, H - L.y - 10);
  g.fillStyle = '#536479';
  g.fillRect(L.x - 6, L.y + 10, 8, 1);
  g.fillStyle = 'rgba(9,10,22,0.45)';
  for (let y = L.y + 8; y < H; y += 8) g.fillRect(L.x + 2, y, L.w, 1);
  g.fillStyle = '#343e54';
  g.fillRect(L.x + 6, L.y - 10, L.w - 6, 1);
  for (let x = L.x + 6; x < L.x + L.w; x += 14) g.fillRect(x, L.y - 10, 1, 10);
  // Far below, the furnaces: a low warm haze (the game's ember, very faint).
  const warm = g.createLinearGradient(0, H * 0.55, 0, H);
  warm.addColorStop(0, 'rgba(231,124,78,0)');
  warm.addColorStop(1, 'rgba(231,124,78,0.09)');
  g.fillStyle = warm;
  g.fillRect(0, 0, W, H);
  // Foreground girder silhouettes framing the left (behind the menu, very dark).
  g.fillStyle = '#07081a';
  g.fillRect(0, H - 22, 230, 22);
  g.fillRect(0, 0, 8, H);
  for (let x = 12; x < 230; x += 26) { g.fillRect(x, H - 34, 3, 12); g.fillRect(x + 3, H - 28, 20, 1); }
  return { c, w: W, h: H };
}

function cone(g, x, y0, w0, w1, a) {
  g.globalAlpha = a;
  g.fillStyle = '#c9c4aa';
  g.beginPath();
  g.moveTo(x - w0 / 2, y0);
  g.lineTo(x + w0 / 2, y0);
  g.lineTo(x + w1 / 2, VIEW_H);
  g.lineTo(x - w1 / 2, VIEW_H);
  g.closePath();
  g.fill();
  g.globalAlpha = 1;
}

function glow(g, x, y, r, color, a) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = a;
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}

export function drawWorksTitle(g, t) {
  const still = ENV_OPTS.reduceMotion, tt = still ? 0 : t;
  if (!baked || baked.w !== VIEW_W || baked.h !== VIEW_H) baked = bake();
  g.drawImage(baked.c, 0, 0);
  const W = VIEW_W, H = VIEW_H, L = TITLE_SCENE.ledge, S = TITLE_SCENE.shaft, M = TITLE_SCENE.mark;
  // A cold beam from far above, across the stamp and down to the ledge.
  cone(g, 372, -10, 26, 120, 0.05);
  cone(g, 372, -10, 10, 54, 0.04);
  // The stamp, lit by the beam.
  const mark = ART.wk_title_mark && ART.wk_title_mark[0];
  if (mark) {
    g.globalAlpha = 0.9;
    g.drawImage(mark, Math.round(M.x - mark.width / 2), M.y);
    g.globalAlpha = 1;
  }
  // The lift car: down the shaft over ~40 s, a moment's pause, then again from the top.
  const period = 44, p = (tt % period) / period, carY = Math.round(-30 + Math.min(1, p * 1.1) * (H + 60));
  g.fillStyle = '#1c2035';
  g.fillRect(S.x + 2, carY, S.w - 4, 24);
  g.fillStyle = '#536479';
  g.fillRect(S.x + 2, carY, S.w - 4, 1);
  g.fillRect(S.x + 2, carY + 23, S.w - 4, 1);
  for (let x = S.x + 5; x < S.x + S.w - 3; x += 4) { g.fillStyle = '#2c344b'; g.fillRect(x, carY + 3, 1, 19); }
  g.fillStyle = 'rgba(236,234,210,0.6)';
  g.fillRect(S.x + S.w / 2 - 1, carY + 6, 2, 1);
  // Pin lights that blink (a few beacons on the far towers).
  for (let i = 0; i < 7; i++) {
    const x = Math.round(20 + hash01(i, 7) * (W - 40)), y = Math.round(30 + hash01(i, 9) * 120);
    if ((tt * 0.5 + hash01(i, 3)) % 1 < 0.12) { g.fillStyle = '#ff4c26'; g.fillRect(x, y, 1, 1); }
  }
  // Mist bands drifting across the depths.
  g.fillStyle = '#91a8a7';
  for (let i = 0; i < 4; i++) {
    const y = 150 + i * 22, off = (tt * (3 + i * 1.5) + i * 97) % (W + 200) - 100;
    for (let k = 0; k < 3; k++) {
      const bx = Math.round(off + k * 180 - 60), by = y + ((k * 7) % 11), bw = 150, bh = 8 + (k % 2) * 4;
      // Thick in the middle, thinning to the ends and edges: a soft band, not a slab.
      for (let r = 0; r < bh; r++) {
        const fall = 1 - Math.abs(r - bh / 2) / (bh / 2);
        g.globalAlpha = (0.025 + i * 0.008) * fall;
        g.fillRect(bx + Math.round((1 - fall) * 30), by + r, bw - Math.round((1 - fall) * 60), 1);
      }
    }
  }
  g.globalAlpha = 1;
  // Dust turning in the beam.
  const n = still ? 8 : 22;
  for (let i = 0; i < n; i++) {
    const life = 7 + hash01(i, 11) * 6, q = (tt / life + hash01(i, 5)) % 1;
    const x = Math.round(372 + (hash01(i, 13) - 0.5) * (30 + q * 70) + Math.sin(tt * 0.4 + i) * 3), y = Math.round(q * (L.y - 10));
    g.globalAlpha = Math.sin(q * Math.PI) * 0.5;
    g.fillStyle = '#ecead2';
    g.fillRect(x, y, 1, 1);
  }
  g.globalAlpha = 1;
  // The rest lamp, lit: the one warm light in the Works.
  const lamp = ART.wk_rest && ART.wk_rest[1], lx = TITLE_SCENE.lamp.x;
  const flick = still ? 1 : 0.92 + 0.08 * Math.sin(tt * 5.3) * Math.sin(tt * 1.7);
  glow(g, lx, L.y - 18, 58, '#f6b46c', 0.2 * flick);
  glow(g, lx, L.y - 18, 22, '#ffca42', 0.2 * flick);
  if (lamp) drawSprite(g, lamp, lx, L.y - lamp.height / 2);
  // Warm light along the ledge lip.
  g.globalAlpha = 0.35 * flick;
  g.fillStyle = '#ffca42';
  g.fillRect(lx - 40, L.y, 80, 1);
  g.globalAlpha = 1;
  // The figure: small against all of it, facing out over the drop. Breathes unless motion is reduced.
  const idle = ART.player_idle;
  if (idle && idle.length) {
    const img = idle[still ? 0 : Math.floor(tt * 2.5) % idle.length];
    drawSprite(g, img, TITLE_SCENE.hero.x, L.y - img.height / 2, { flip: true });
  }
  // Logo, top left above the menu (as in the chapter's home scene).
  const logo = uiArt('ui_logo');
  if (logo) {
    const img = logo[still ? 0 : Math.floor(tt * 1.2) % logo.length];
    g.drawImage(img, Math.round(VIEW_W * 0.27 - img.width / 2), 14);
  }
}
