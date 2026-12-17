// Shared helpers for the extra Works foes (js/works/foes/<foe>.js): its relative foil look,
// ground probing and platform patrol helpers. Moved from extra.js unchanged.
import { center, norm } from '../../core/math.js';
import { ART, drawSprite } from '../../core/art.js';
import { drawLookFoe, drawLookFoeDead } from '../view/look.js';
import { drawCustomFoe, drawCustomFoeDead } from '../custom/art.js';
import { FOES } from '../art/actors.js';
import { nextNavStep, getPlatformNav } from '../../entities/ai.js';
import { EXTRA } from './extra-tuning.js';

export const GORE = ['#d39953', '#7a4a2a', '#f6cf75', '#3b2d37'];
export function burst(world, e, colors, n) {
  const c = center(e);
  // Fixed fan (no randomness): n particles evenly around the centre.
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, s = 70 + (i % 3) * 30;
    world.effects.particle(c.x, c.y, Math.cos(a) * s, Math.sin(a) * s - 30, 0.45, colors[i % colors.length], 300);
  }
}
export const lineOfSight = (world, a, b) => {
  const lv = world.level, n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
  for (let i = 1; i < n; i++) if (lv.isSolidAt(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  return true;
};
// Fallback look (no Works art loaded: Node, or before the first frame).
function fallback(g, e, key, i) {
  const a = ART[key];
  const img = a && (a[i] || a[0]);
  if (img) drawSprite(g, img, e.x + e.w / 2, e.y + e.h / 2, { flip: e.dir < 0 });
}
// Foes that stand on their feet: a custom reskin of these is aligned to the body's bottom, not centred.
const GROUNDED = new Set(['wk_crier', 'wk_cantor', 'wk_hound', 'wk_mimic', 'wk_censer']);
export const look = (kind, key, frame) => ({
  render(g, e, world) {
    if (!drawCustomFoe(g, e, kind, !GROUNDED.has(kind)) && !drawLookFoe(g, e, world, kind)) fallback(g, e, key, frame(e));
    if (kind === 'wk_cantor') FOES.wk_cantor?.warning?.(g, e); // the chant's column marks: drawn over a custom reskin or the fallback too
    if (kind === 'wk_mimic') FOES.wk_mimic?.warning?.(g, e); // the rattle's aim mark (e.dir, e.high): likewise
    if (kind === 'wk_censer') FOES.wk_censer?.warning?.(g, e); // the windup's sweep-arc & orb chevrons: likewise
    if (kind === 'wk_spindle') FOES.wk_spindle?.warning?.(g, e); // the aim's Silk Snare & poised needles: likewise
    if (kind === 'wk_reaver') FOES.wk_reaver?.warning?.(g, e); // the poise's Seal-Arc & cleave flash: likewise
    if (kind === 'wk_moth') FOES.wk_moth?.warning?.(g, e); // the Ink Nautilus's vortex & parabolic previews: likewise
    if (kind === 'wk_kiln') FOES.wk_kiln?.warning?.(g, e); // the Kiln Beetle's mortar chimney plumes: likewise
    if (kind === 'wk_lantern') FOES.wk_lantern?.warning?.(g, e); // the Spine Lantern's rotating compass cross: likewise
  },
  // A redrawn foe's own death run first (ART-4); the shipped death look otherwise.
  renderDead(g, e, world) { if (!drawCustomFoeDead(g, e, kind, !GROUNDED.has(kind))) drawLookFoeDead(g, e, world, kind); },
});
export const hits = (world, e, x, y) => world.level.rectHitsSolid(x - e.w / 2, y - e.h / 2, e.w, e.h);
// How far a body-sized box can slide sideways from the player at height `y` before rock (steps of 8).
function openSpan(world, e, x, y, side) {
  let n = 0;
  while (n < 14 && !hits(world, e, x + side * (n + 1) * 8, y)) n++;
  return n;
}
// Where to hover: above the player, on the more open side (the current side wins ties), at the
// highest height that is free and in sight. Returns null if nowhere is free.
export function perch(world, e, pc) {
  const V = EXTRA.veil, hx = e.spawnX + e.w / 2, hy = e.spawnY + e.h / 2;
  const sides = [e.side, -e.side];
  const sa = openSpan(world, e, pc.x, pc.y - V.ups[0], e.side), sb = openSpan(world, e, pc.x, pc.y - V.ups[0], -e.side);
  if (sb > sa + 1) sides.reverse();
  for (const side of sides) for (const up of V.ups) {
    let x = pc.x + side * V.flank, y = pc.y - up;
    const h = norm(x - hx, y - hy);
    if (h.len > V.leash) { x = hx + h.x * V.leash; y = hy + h.y * V.leash; }
    if (!hits(world, e, x, y) && lineOfSight(world, { x, y }, pc)) return { x, y, side };
  }
  return null;
}
// Is the foe already inside a floor-hazard strip — hazard past BOTH edges (spikes/slag), e.g.
// knocked or blasted deep into one? There hazard ahead reads blocked either way and every walk
// probe refuses: the foe froze there forever (W4-1). While inside, houndRoom ignores the hazard
// term (floor and walls still stop it) so the foe walks back out; approaching from safe ground —
// or with only a toe over the edge — the far side is clear, so the edge still stops it as before.
export const hazardUnder = (world, e) => {
  const lv = world.level, hz = lv.hazardAt;
  if (!hz) return false;
  const atEdge = x => hz.call(lv, x, e.y + e.h - 2, 2, 4);
  return !!(atEdge(e.x + e.w) && atEdge(e.x - 2));
};
export const houndRoom = (world, e, dir, max, step = 4) => {
  // Free floor ahead in px (up to max): floor under, no wall, no hazard, probed along the front edge.
  const lv = world.level, hz = lv.hazardAt;
  const inHazard = hazardUnder(world, e);
  let d = 0;
  while (d < max) {
    const x = dir > 0 ? e.x + e.w + d + step : e.x - d - step;
    // Floor = stone, or a one-way plank (tile kind 2) under the feet; a plank is not solid, so isSolidAt alone misses it.
    const fy = e.y + e.h + 2, floor = lv.isSolidAt(x, fy) || (lv.oneways > 0 && lv.kindAt(Math.floor(x / 16), Math.floor(fy / 16)) === 2);
    if (!floor || lv.isSolidAt(x, e.y + e.h / 2) || lv.isSolidAt(x, e.y + 3) || (!inHazard && hz && hz.call(lv, x - dir, e.y + e.h - 2, 2, 4))) break;
    d += step;
  }
  return d;
};
// Active platform patrol (the anti-freeze rule): pace in e.pdir, turning cleanly at ledges,
// walls, floor hazards and the leash — every refusal is inside the foe's own walk() probe, so
// it never walks off a cliff or into spikes, and never stands dead at an edge while the player
// is visible across a gap. Returns true if it walked; boxed in on a tiny ledge it just stands.
export function patrolStep(e, walk, speed, face) {
  const first = e.pdir || -face;
  if (walk(first, speed)) { e.pdir = first; e.dir = first; return true; }
  e.pdir = -first;
  if (first === -face) e.paced = true; // turned at the far bound: the caller may retry a real advance
  if (walk(e.pdir, speed)) { e.dir = e.pdir; return true; }
  return false;
}
// Platform-nav hop for an agile ground foe (ai.js): the next step toward the target
// point under this foe's profile, or null when no validated route exists (patrol instead).
export function navStepFor(world, e, K, targetX, targetY) {
  return nextNavStep(getPlatformNav(world.level), e, targetX, targetY, {
    upTiles: K.navUp, gapTiles: K.navGap, dropTiles: K.navDrop,
    homeX: e.homeX, territory: K.territory, minLanding: 24,
  });
}
