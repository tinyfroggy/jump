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
// The per-line cap bounds one line, not a frame: 600 maximal lines rendered 2.46M
// fillRects in one render (R5-2, ~156 ms in the browser). Rendering therefore also has
// an aggregate step budget across the whole line list; normal play (a few dozen short
// sniper tracers) stays far under it, and only an API-level flood is truncated, oldest
// lines first in list order.
const MAX_TOTAL_LINE_STEPS = 32768;
const positiveLife = v => Number.isFinite(v) && v > 0;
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
    // A zero/non-finite life is already dead: it would render at alpha life/max = NaN
    // (0/0) and draw at whatever alpha was left set (R5-2). Ignore it like spawn() does
    // unknown sprites; render() also guards entries pushed directly into the lists.
    if (!positiveLife(life)) return;
    pushCapped(this.lines, { x0, y0, x1, y1, life, max: life, color });
  }

  spawn(sprite, x, y, { flip = false, ang = 0 } = {}) {
    // Unknown names have no duration: frameAt would hand render() undefined and crash it.
    if (!(sprite in DURATION)) return;
    pushCapped(this.anims, { sprite, x, y, flip, ang, t: 0, dur: DURATION[sprite] });
  }

  particle(x, y, vx, vy, life, color, grav = 0) {
    if (!positiveLife(life)) return; // see line() (R5-2)
    pushCapped(this.particles, { x, y, vx, vy, life, max: life, color, grav });
  }

  ghost(img, cx, bottom, flip) {
    // A missing image would crash renderGhosts (it reads img.height), exactly the crash
    // spawn() guards against for unknown sprites; ignore the ghost instead (R4-6).
    if (!img || !Number.isFinite(img.height)) return;
    pushCapped(this.ghosts, { img, cx, bottom, flip, life: GHOST_LIFE });
  }

  addShake(amount) {
    // A non-finite amount poisons shake forever (Math.max(NaN, x) is NaN, and
    // Infinity never decays): ignore it, like line()/particle() ignore bad life (R7-6).
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.shake = Math.max(Number.isFinite(this.shake) ? this.shake : 0, amount);
  }

  update(dt) {
    // A non-finite dt ages every entry into NaN and poisons shake the same way: hold still.
    const step = Number.isFinite(dt) ? dt : 0;
    // Nullish and primitive entries pushed directly into a list (R6-1/R7-6): skip them
    // here and let the compactions below drop them, exactly like dead entries. Truthy
    // primitives pass a plain `if (a)` but writing a.t/life on them throws in strict mode.
    for (const a of this.anims) if (a && typeof a === 'object') a.t += step;
    compactInPlace(this.anims, a => !!a && typeof a === 'object' && a.t < a.dur);
    for (const p of this.particles) {
      if (!p || typeof p !== 'object') continue;
      p.life -= step;
      p.vy += p.grav * step;
      p.x += p.vx * step;
      p.y += p.vy * step;
    }
    compactInPlace(this.particles, p => !!p && typeof p === 'object' && p.life > 0);
    for (const l of this.lines) if (l && typeof l === 'object') l.life -= step;
    compactInPlace(this.lines, l => !!l && typeof l === 'object' && l.life > 0);
    for (const gh of this.ghosts) if (gh && typeof gh === 'object') gh.life -= step;
    compactInPlace(this.ghosts, gh => !!gh && typeof gh === 'object' && gh.life > 0);
    // Heal a shake poisoned by direct assignment instead of propagating NaN forever.
    this.shake = Number.isFinite(this.shake) ? Math.max(0, this.shake - step * CAMERA.shakeDecay) : 0;
  }

  renderGhosts(g) {
    for (const gh of this.ghosts) {
      if (!gh?.img || !Number.isFinite(gh.img.height)) continue; // see ghost() (R4-6, R6-1)
      g.globalAlpha = gh.life / GHOST_LIFE * GHOST_ALPHA;
      drawSprite(g, gh.img, gh.cx, gh.bottom - gh.img.height / 2, { flip: gh.flip });
    }
    g.globalAlpha = 1;
  }

  render(g) {
    let lineBudget = MAX_TOTAL_LINE_STEPS;
    for (const l of this.lines) {
      if (lineBudget <= 0) break;
      if (!l) continue; // nullish entry pushed directly (R6-1 sibling): skip, never crash
      const alpha = positiveLife(l.max) ? Math.max(0, l.life / l.max) * 0.8 : 0;
      if (!(alpha > 0)) continue; // dead/degenerate entry (pushed directly): never NaN alpha
      g.globalAlpha = alpha;
      g.fillStyle = l.color;
      const dx = l.x1 - l.x0, dy = l.y1 - l.y0;
      const n = Math.min(MAX_LINE_STEPS, Math.max(1, Math.ceil(Math.hypot(dx, dy))), lineBudget);
      if (!(n >= 1)) continue; // non-finite geometry (pushed directly): draw nothing
      lineBudget -= n + 1;
      for (let i = 0; i <= n; i++) g.fillRect(Math.round(l.x0 + dx * i / n), Math.round(l.y0 + dy * i / n), 1, 1);
    }
    g.globalAlpha = 1;
    for (const a of this.anims) {
      if (!a) continue; // nullish entry pushed directly (R6-1): skip, never crash
      const img = frameAt(a.sprite, a.t / a.dur);
      if (!img) continue; // sprite with no frames (unknown key / empty ART list): skip, like spawn()/ghost() guard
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
      if (!p) continue; // nullish entry pushed directly (R6-1 sibling): skip, never crash
      if (keep < 5 && (keep === 0 || (i++ % 5) >= keep)) continue;
      const pAlpha = positiveLife(p.max) ? Math.min(1, p.life / p.max * 1.5) : 0;
      if (!(pAlpha > 0)) continue; // dead/degenerate entry: never NaN alpha (R5-2)
      g.globalAlpha = pAlpha;
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    g.globalAlpha = 1;
  }
}
