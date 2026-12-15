import { CAMERA } from '../config.js';
import { frameAt, drawSprite, drawPivoted } from '../core/art.js';
import { FX } from '../core/fx.js';

const DURATION = { fx_explosion: 0.45, fx_dust: 0.25, fx_muzzle: 0.08, fx_sparkle: 0.4, fx_deflect: 0.15, fx_pogo: 0.2 };
const MAX_PARTICLES = 600;
const PIVOTED = new Set(['fx_muzzle']);
const GHOST_LIFE = 0.15;
const GHOST_ALPHA = 0.4;

// Drop the items `keep` rejects without reallocating the list: update() runs per step and
// held references (renderers, tests) keep seeing the same array.
function compactInPlace(arr, keep) {
  let w = 0;
  for (let r = 0; r < arr.length; r++) if (keep(arr[r])) arr[w++] = arr[r];
  arr.length = w;
}

export class Effects {
  constructor() {
    this.anims = [];
    this.particles = [];
    this.ghosts = [];
    this.lines = [];
    this.shake = 0;
  }

  line(x0, y0, x1, y1, life, color) {
    this.lines.push({ x0, y0, x1, y1, life, max: life, color });
  }

  spawn(sprite, x, y, { flip = false, ang = 0 } = {}) {
    this.anims.push({ sprite, x, y, flip, ang, t: 0, dur: DURATION[sprite] });
  }

  particle(x, y, vx, vy, life, color, grav = 0) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({ x, y, vx, vy, life, max: life, color, grav });
  }

  ghost(img, cx, bottom, flip) {
    this.ghosts.push({ img, cx, bottom, flip, life: GHOST_LIFE });
  }

  addShake(amount) {
    this.shake = Math.max(this.shake, amount);
  }

  update(dt) {
    for (const a of this.anims) a.t += dt;
    compactInPlace(this.anims, a => a.t < a.dur);
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    compactInPlace(this.particles, p => p.life > 0);
    for (const l of this.lines) l.life -= dt;
    compactInPlace(this.lines, l => l.life > 0);
    for (const gh of this.ghosts) gh.life -= dt;
    compactInPlace(this.ghosts, gh => gh.life > 0);
    this.shake = Math.max(0, this.shake - dt * CAMERA.shakeDecay);
  }

  renderGhosts(g) {
    for (const gh of this.ghosts) {
      g.globalAlpha = gh.life / GHOST_LIFE * GHOST_ALPHA;
      drawSprite(g, gh.img, gh.cx, gh.bottom - gh.img.height / 2, { flip: gh.flip });
    }
    g.globalAlpha = 1;
  }

  render(g) {
    for (const l of this.lines) {
      g.globalAlpha = Math.max(0, l.life / l.max) * 0.8;
      g.fillStyle = l.color;
      const dx = l.x1 - l.x0, dy = l.y1 - l.y0, n = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
      for (let i = 0; i <= n; i++) g.fillRect(Math.round(l.x0 + dx * i / n), Math.round(l.y0 + dy * i / n), 1, 1);
    }
    g.globalAlpha = 1;
    for (const a of this.anims) {
      const img = frameAt(a.sprite, a.t / a.dur);
      if (PIVOTED.has(a.sprite)) drawPivoted(g, img, a.x, a.y, a.ang, false, 0, -img.height / 2);
      else drawSprite(g, img, a.x + img.width / 2, a.y + img.height / 2, { flip: a.flip });
    }
    // Particle setting: a fixed subset is drawn (by index); all particles still simulate.
    const keep = FX.particles >= 1 ? 1 : FX.particles <= 0 ? 0 : Math.round(FX.particles * 5);
    let i = 0;
    for (const p of this.particles) {
      if (keep < 1 && (keep === 0 || (i++ % 5) >= keep)) continue;
      g.globalAlpha = Math.min(1, p.life / p.max * 1.5);
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    g.globalAlpha = 1;
  }
}
