// The Unending Works — where the B3 look ("The Lower Jaw", js/works/b3/) is drawn. Presentation
// only: the simulation never reads anything here, and ART frames are swapped only while drawing
// a Works frame (the chapter and the title keep their own art).
//
// B3 is applied wherever finished B3 artwork exists, and nowhere else:
//   - everywhere in the Works: the hero, the Runner (wk_piston), the Palm/Lookout (wk_eye), enemy
//     and reflected orbs, the Counterweight's rivets, levers
//   - scene rooms (SCENES): the B3 backdrop, terrain, gate/spike art and dust replace the M4
//     environment layers
//   - the Counterweight (B6) in its B3 body
// Every other backdrop, enemy kind and the Registrar keep their Works art.
//
// Promoted from the Art Lab hook layer (js/lab/lab.js at 5b6c381: setVariant's ART swap, gridOf,
// heroState) without the lab's variant registry and lab-only rooms.
import { ART } from '../core/art.js';
import * as B3 from './b3/b3.js';

// B6 is the lab's B3 boss chamber (LB) mirrored left to right.
export const SCENES = { B6: { mirror: true } };

const LOOK = { on: false, saved: null, terrain: new WeakMap(), hero: null };

function swapIn(frames) {
  const saved = {};
  for (const [k, v] of Object.entries(frames)) if (v && v.length) { saved[k] = ART[k]; ART[k] = v; }
  return saved;
}
function restore(saved) { for (const [k, v] of Object.entries(saved)) ART[k] = v; }

// Called at the top of every rendered frame: B3's ART frames are in place exactly while the
// frame being drawn is a Works frame. Returns the look for this frame, or null outside the Works.
export function worksLook(world, cam) {
  const on = !!(world && world.works);
  if (on && !LOOK.on) { B3.init(); LOOK.saved = swapIn(B3.art); LOOK.on = true; }
  else if (!on && LOOK.on) { restore(LOOK.saved); LOOK.saved = null; LOOK.on = false; LOOK.hero = null; }
  if (!on) return null;
  if (cam) B3.frame(cam);
  const scene = SCENES[world.works.roomId] || null;
  return { scene };
}
export const lookActive = () => LOOK.on;

// Scene rooms: backdrop (screen space), terrain (world space), dust (screen space).
export function drawSceneBack(g, world, cam, scene) { B3.drawBack(g, cam, world.level, scene.mirror); }
export function sceneTerrain(level) {
  let c = LOOK.terrain.get(level);
  if (!c) { c = B3.terrain(level, gridOf(level)); LOOK.terrain.set(level, c); }
  return c;
}
export function drawSceneLight(g, world, cam) { B3.drawLight(g, world, cam); }
// Gates and spikes in a scene room are drawn with B3's frames.
export function withSceneArt(fn) {
  const saved = swapIn(B3.sceneArt);
  try { fn(); } finally { restore(saved); }
}

export function drawLookHero(g, world) { return B3.drawHero(g, world, heroState(world)); }
export function drawLookFoe(g, e, world, kind) {
  const f = LOOK.on && B3.foes[kind];
  return !!(f && f(g, e, world, world.t || 0));
}
export function drawLookBoss(g, world, boss) {
  return !!(LOOK.on && boss.name === 'counterweight' && B3.drawBoss(g, world, boss.st, world.t || 0));
}

// Glyph access for the terrain painter: solid(c, r), kind(c, r) -> 'solid'|'oneway'|'spike'|'gate'|'air'
const KIND = { '#': 'solid', '=': 'oneway', '^': 'spike', v: 'spike', '<': 'spike', '>': 'spike', G: 'gate', A: 'solid', '%': 'solid', X: 'solid', Y: 'solid', H: 'solid' };
export function gridOf(level) {
  const map = level.glyph, cols = level.cols, rows = level.rows;
  const kind = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? 'solid' : KIND[map[r][c]] || 'air';
  return { cols, rows, kind, solid: (c, r) => kind(c, r) === 'solid', id: level.def && level.def.id };
}

// The player's drawing state for the B3 hero: pose and how long it has lasted, plus the moments an
// animator needs (take-off, landing, hurt, sword strike, hook pull). Kept here, not on the player.
//   pose: 'idle'|'run'|'jump'|'fall'|'wall'|'dash'|'hook'
//   x, bottom: feet centre (world px)   flip: facing left   t: seconds in this pose
//   landT: seconds since the last landing (Infinity if none)   airT: seconds airborne
//   speed: |vx|   vx, vy   hurt: 0..1 (fresh hit = 1)   slash: the sword slash or null
//   aim: { x, y } unit   dead: the death fade is running
export function heroState(world) {
  const p = world.player, now = world.t || 0;
  const sliding = !p.grounded && p.vy > 0 && (p.touchL || p.touchR) && Math.abs(p.vx) < 1;
  let pose = 'idle';
  if (sliding) pose = 'wall';
  else if (p.ability && p.ability.kind === 'hookPull') pose = 'hook';
  else if (p.ability && p.ability.pose) pose = 'dash';
  else if (!p.grounded) pose = p.vy < 0 ? 'jump' : 'fall';
  else if (Math.abs(p.vx) > 20) pose = 'run';
  let h = LOOK.hero;
  if (!h || now < h.since) h = LOOK.hero = { pose, since: now, grounded: p.grounded, landAt: -Infinity, airAt: now };
  if (p.grounded && !h.grounded) h.landAt = now;
  if (!p.grounded && h.grounded) h.airAt = now;
  h.grounded = p.grounded;
  if (pose !== h.pose) { h.pose = pose; h.since = now; }
  const f = world.works && world.works.fade;
  return {
    pose, t: now - h.since, x: p.x + p.w / 2, bottom: p.y + p.h, w: p.w, h: p.h,
    flip: sliding ? !!p.touchL : p.facing < 0, facing: p.facing,
    landT: now - h.landAt, airT: p.grounded ? 0 : now - h.airAt,
    speed: Math.abs(p.vx), vx: p.vx, vy: p.vy, grounded: !!p.grounded,
    hurt: p.iframeT > 0 ? Math.min(1, p.iframeT) : 0, slash: (world.sword && world.sword.slash) || null,
    aim: p.aim || { x: p.facing, y: 0 }, dead: !!(f && f.hide), anim: p.animT || 0, now,
  };
}
