import { CAMERA } from '../config.js';
import { frameAt, drawSprite, drawPivoted } from '../core/art.js';
import { FX } from '../core/fx.js';

const DURATION = { fx_explosion: 0.45, fx_dust: 0.25, fx_muzzle: 0.08, fx_sparkle: 0.4, fx_deflect: 0.15, fx_pogo: 0.2 };
// Every effect list is capped alike (R2-4): particles always were, but anims/ghosts/lines
// grew without bound between updates, so a per-step spawner would raise render cost linearly
// with no valve. The oldest entry drops first, as particles already did.
const MAX_EFFECTS = 600;
// A line renders one pixel per step along its length; cap the steps so one very long line
// cannot become a per-frame cost bomb either (longest legitimate tracer is a room diagonal).
const MAX_LINE_STEPS = 4096;
function pushCapped(list, item) {
  if (list.length >= MAX_EFFECTS) list.shift();
  list.push(item);
}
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
    pushCapped(this.lines, { x0, y0, x1, y1, life, max: life, color });
  }

  spawn(sprite, x, y, { flip = false, ang = 0 } = {}) {
    // Unknown names have no duration: frameAt would hand render() undefined and crash it.
    if (!(sprite in DURATION)) return;
    pushCapped(this.anims, { sprite, x, y, flip, ang, t: 0, dur: DURATION[sprite] });
  }

  particle(x, y, vx, vy, life, color, grav = 0) {
    pushCapped(this.particles, { x, y, vx, vy, life, max: life, color, grav });
  }

  ghost(img, cx, bottom, flip) {
    // A missing image would crash renderGhosts (it reads img.height), exactly the crash
    // spawn() guards against for unknown sprites; ignore the ghost instead (R4-6).
    if (!img || !Number.isFinite(img.height)) return;
    pushCapped(this.ghosts, { img, cx, bottom, flip, life: GHOST_LIFE });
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
      if (!gh.img || !Number.isFinite(gh.img.height)) continue; // see ghost() (R4-6)
      g.globalAlpha = gh.life / GHOST_LIFE * GHOST_ALPHA;
      drawSprite(g, gh.img, gh.cx, gh.bottom - gh.img.height / 2, { flip: gh.flip });
    }
    g.globalAlpha = 1;
  }

  render(g) {
    for (const l of this.lines) {
      g.globalAlpha = Math.max(0, l.life / l.max) * 0.8;
      g.fillStyle = l.color;
      const dx = l.x1 - l.x0, dy = l.y1 - l.y0, n = Math.min(MAX_LINE_STEPS, Math.max(1, Math.ceil(Math.hypot(dx, dy))));
      for (let i = 0; i <= n; i++) g.fillRect(Math.round(l.x0 + dx * i / n), Math.round(l.y0 + dy * i / n), 1, 1);
    }
    g.globalAlpha = 1;
    for (const a of this.anims) {
      const img = frameAt(a.sprite, a.t / a.dur);
      if (PIVOTED.has(a.sprite)) drawPivoted(g, img, a.x, a.y, a.ang, false, 0, -img.height / 2);
      else drawSprite(g, img, a.x + img.width / 2, a.y + img.height / 2, { flip: a.flip });
    }
    // Particle setting: a fixed subset is drawn (by index); all particles still simulate.
    // keep is how many of each five (by index) are drawn: 5 = all, 0 = none, else the
    // quintile the setting rounds to (reduced 0.4 -> 2 of 5). Full must be 5, not 1: 1 is
    // also the 0.1 quintile, and drawing only when keep < 5 is what makes 1..4 subselect.
    const keep = FX.particles >= 1 ? 5 : FX.particles <= 0 ? 0 : Math.round(FX.particles * 5);
    let i = 0;
    for (const p of this.particles) {
      if (keep < 5 && (keep === 0 || (i++ % 5) >= keep)) continue;
      g.globalAlpha = Math.min(1, p.life / p.max * 1.5);
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    g.globalAlpha = 1;
  }
}
