import { CAMERA } from '../config.js';
import { frameAt, drawSprite, drawPivoted } from '../core/art.js';

const DURATION = { fx_explosion: 0.45, fx_dust: 0.25, fx_muzzle: 0.08, fx_sparkle: 0.4 };
const PIVOTED = new Set(['fx_muzzle']);
const GHOST_LIFE = 0.15;
const GHOST_ALPHA = 0.4;

export class Effects {
  constructor() {
    this.anims = [];
    this.particles = [];
    this.ghosts = [];
    this.shake = 0;
  }

  spawn(sprite, x, y, { flip = false, ang = 0 } = {}) {
    this.anims.push({ sprite, x, y, flip, ang, t: 0, dur: DURATION[sprite] });
  }

  particle(x, y, vx, vy, life, color, grav = 0) {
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
    this.anims = this.anims.filter(a => a.t < a.dur);
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
    for (const gh of this.ghosts) gh.life -= dt;
    this.ghosts = this.ghosts.filter(gh => gh.life > 0);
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
    for (const a of this.anims) {
      const img = frameAt(a.sprite, a.t / a.dur);
      if (PIVOTED.has(a.sprite)) drawPivoted(g, img, a.x, a.y, a.ang, false, 0, -img.height / 2);
      else drawSprite(g, img, a.x + img.width / 2, a.y + img.height / 2, { flip: a.flip });
    }
    for (const p of this.particles) {
      g.globalAlpha = Math.min(1, p.life / p.max * 1.5);
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    g.globalAlpha = 1;
  }
}
