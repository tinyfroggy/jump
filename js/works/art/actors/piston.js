// THE PISTON (p, wk_piston; charger base, 16x12 body, feet-anchored). Redrawn: the old bench
// runner is gone.
//
// Who: a stoker from the boiler decks. The task: push. The body: flayed to the red and bent onto all
// fours, a boiler strapped into the meat of its back with iron bands. Its face is sealed inside a
// riveted ram mask with brass horns; only the jaw hangs out below it, all teeth. The piston rod that
// runs from the boiler through the mask is the weapon: it rams forward on the charge and punches
// straight up at anything that jumps over it. Chains from its old shackles drag behind.
//
// Accents: the visor slit and the chimney go fire when it is about to act (windup, charge, the
// upward punch); the gauge needle swings into the red. Nothing gold: it is never safe to touch.
//
// Frames (facing right, 46x40, feet on the bottom row):
//   0-3 walk  4-5 windup (rears back, venting)  6 charge (rod rammed out)  7 stunned
//   8 punch wind (crouched, rod up)  9 punch (rod thrown straight up)
import { registerActorPose } from '../../../entities/hitboxes.js';
import { FOES, onInit, sheet, listSheet, span } from '../actors.js';
import { ENV_OPTS } from '../../../env/env.js';
import { paintPad, P, poses, show, box, remains } from '../astra/cast.js';
import { showHit, posTime } from './pose-clock.js';
import { wrapIndex } from '../../../core/frames.js';

const W = 50, H = 40, PAD = { left: 6, right: 6, top: 10, bottom: 0 }, DH = H + PAD.top + PAD.bottom;

function limb(b, a, k, f, thick) {
  b.line(a[0], a[1], k[0], k[1], P.x, thick + 2).line(k[0], k[1], f[0], f[1], P.x, thick + 1);
  b.line(a[0], a[1], k[0], k[1], P.u, thick).line(k[0], k[1], f[0], f[1], P.r, Math.max(1, thick - 1));
  b.line(a[0], a[1] - 1, k[0], k[1] - 1, P.p).set(k[0], k[1], P.a);
}

function stoker(i) {
  const walk = i < 4, wind = i === 4 || i === 5, charge = i === 6, stun = i === 7, upW = i === 8, up = i === 9;
  const hot = wind || charge || upW || up;
  const bob = walk ? [0, -1, 0, -1][i] : 0;
  const bx = 21 - (wind ? 2 : 0) + (charge ? 1 : 0);
  const by = 26 + bob + (stun ? 4 : 0) + (upW ? 2 : 0) + (wind ? -1 : 0);
  return paintPad(W, H, PAD, b => {
    // Chains from the shackles, dragging.
    for (let j = 0; j < 7; j++) {
      const x = bx - 13 - j, y = by + 4 + Math.min(j, 4) + (j > 4 ? 0 : 0);
      b.set(x, Math.min(38, y), j % 2 ? P.c : P.b);
    }
    // Legs: two hind (digitigrade), two fore (arms with long fingers). Far pair first, darker.
    const ph = walk ? i : 0;
    const swing = k => (walk ? [3, 1, -2, 0][(ph + k) % 4] : 0);
    const legs = [
      { hip: [bx - 8, by + 2], far: true, k: 2, fore: false },
      { hip: [bx + 6, by + 2], far: true, k: 3, fore: true },
      { hip: [bx - 10, by + 3], far: false, k: 0, fore: false },
      { hip: [bx + 8, by + 3], far: false, k: 1, fore: true },
    ];
    for (const L of legs) {
      const s = swing(L.k) + (wind ? (L.fore ? 3 : -1) : 0) + (charge ? (L.fore ? 4 : -4) : 0);
      const floor = stun ? 39 : 39;
      if (L.fore) {
        const knee = [L.hip[0] + 4 + (charge ? 2 : 0), L.hip[1] + 6 - (stun ? 3 : 0)];
        const hand = [L.hip[0] + 3 + s, floor - 1];
        limb(b, L.hip, knee, hand, L.far ? 2 : 3);
        b.line(hand[0], hand[1], hand[0] + 3, floor, P.x, 2).set(hand[0] + 1, floor, P.w).set(hand[0] + 3, floor, P.w).set(hand[0] - 1, floor, P.q);
      } else {
        const knee = [L.hip[0] - 4, L.hip[1] + 5 - (stun ? 2 : 0)];
        const ankle = [L.hip[0] - 2 + s, floor - 4];
        limb(b, L.hip, knee, ankle, L.far ? 2 : 3);
        b.line(ankle[0], ankle[1], ankle[0] + 3, floor, P.x, 2).line(ankle[0], ankle[1], ankle[0] + 2, floor - 1, P.p);
        b.set(ankle[0] + 3, floor, P.w);
      }
      if (L.far) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (b.get(x, y) === P.u) b.set(x, y, P.t);
    }
    // The torso: flayed, ribs and strands of red over the dark.
    b.oval(bx, by, 13, 6, P.x).oval(bx, by, 12, 5, P.t).oval(bx - 1, by - 1, 10, 3, P.v);
    for (let x = bx - 9; x <= bx + 7; x += 3) {
      b.line(x, by - 3, x - 1, by + 3, P.u, 2).line(x, by - 3, x - 1, by + 1, P.r).set(x, by - 3, P.a);
    }
    b.line(bx - 11, by + 1, bx + 10, by + 2, P.d);
    // The boiler, banded into the back; straps sink into the meat.
    const top = by - 15;
    b.rect(bx - 11, top, 19, 11, P.x).rect(bx - 10, top + 1, 17, 9, P.s).rect(bx - 10, top + 1, 17, 2, P.b).rect(bx - 10, top + 1, 17, 1, P.c);
    b.rect(bx - 10, top + 8, 17, 2, P.k);
    for (const x of [bx - 7, bx + 1]) {
      b.rect(x, top + 1, 2, 9, P.k).rect(x, top + 1, 1, 9, P.b);
      b.line(x, top + 10, x - 1, by + 1, P.x, 2).set(x, top + 11, P.e);
    }
    for (let x = bx - 9; x < bx + 7; x += 4) b.set(x, top + 4, P.l).set(x, top + 7, P.c);
    // Pressure gauge: the needle swings into the red as it builds.
    const gx = bx + 4, gy = top + 5;
    b.oval(gx, gy, 3, 3, P.x).oval(gx, gy, 2, 2, P.l).set(gx + 2, gy - 1, P.f).set(gx + 2, gy, P.f);
    const nd = stun ? [-2, 1] : hot ? [2, -1] : walk ? [[0, -2], [-1, -2], [0, -2], [1, -2]][i] : [0, -2];
    b.line(gx, gy, gx + nd[0], gy + nd[1], hot ? P.f : P.x).set(gx, gy, P.x);
    // Chimney with its cap; fire in the throat when hot.
    b.rect(bx - 9, top - 6, 4, 7, P.x).rect(bx - 8, top - 5, 2, 6, P.k).rect(bx - 10, top - 7, 6, 2, P.s).rect(bx - 10, top - 7, 6, 1, P.b);
    if (hot) b.rect(bx - 8, top - 6, 2, 1, P.f).set(bx - 7, top - 6, P.h);
    if (wind) for (let j = 0; j < 4; j++) b.set(bx - 9 + (j % 2) + (i === 5 ? 1 : 0), top - 9 - j * 2, j % 2 ? P.m : P.l);
    // The firebox grate in the boiler's flank: embers at rest, fire when it builds.
    b.rect(bx - 5, top + 3, 5, 4, P.x);
    for (let x = bx - 4; x < bx; x++) b.set(x, top + 4, hot ? (x % 2 ? P.f : P.h) : x % 2 ? P.u : P.v).set(x, top + 5, hot ? P.f : P.t);
    // The neck: bare vertebrae from the boiler to the back of the skull.
    const hx = bx + 12 + (charge ? 1 : 0) - (wind ? 1 : 0), hy = by - 1 + (stun ? 3 : 0) + (wind ? 1 : 0) + (upW ? 1 : 0);
    for (let x = bx + 7; x < hx; x += 2) {
      const y = by - 6 + Math.round((x - bx - 7) * (hy - by + 4) / Math.max(1, hx - bx - 7));
      b.rect(x - 1, y - 1, 3, 3, P.x).set(x, y, P.q).set(x, y - 1, P.w);
    }
    // The rod: boiler cylinder, then into the back of the mask (or out ahead / straight up).
    const ry = top + 3;
    b.rect(bx + 5, ry - 1, 6, 5, P.x).rect(bx + 6, ry, 4, 3, P.b).rect(bx + 6, ry, 4, 1, P.c);
    if (!charge && !up && !upW) b.line(bx + 10, ry + 1, hx + 1, hy - 6 + (stun ? 3 : 0), P.x, 3).line(bx + 10, ry + 1, hx + 1, hy - 6 + (stun ? 3 : 0), P.l);
    // The jaw hanging out under the mask, all teeth.
    const gape = charge ? 3 : wind ? 2 : stun ? 1 : up || upW ? 2 : [0, 1, 0, 1][i] || 0;
    b.rect(hx + 1, hy + 5, 10, 3 + gape, P.x).rect(hx + 2, hy + 5, 8, 2 + gape, P.t);
    for (let x = hx + 2; x < hx + 10; x += 2) b.set(x, hy + 5, P.w).set(x + 1, hy + 6 + gape, P.w);
    b.rect(hx + 2, hy + 7 + gape, 8, 1, P.a).set(hx + 10, hy + 7 + gape, P.p).set(hx + 4, hy + 8 + gape, P.r);
    // The mask: riveted iron, rounded snout, two eye holes, a grille.
    b.poly([hx - 2, hy - 7, hx + 7, hy - 8, hx + 12, hy - 4, hx + 14, hy + 2, hx + 11, hy + 6, hx, hy + 6, hx - 3, hy + 1], P.x);
    b.poly([hx - 1, hy - 6, hx + 7, hy - 7, hx + 11, hy - 4, hx + 13, hy + 2, hx + 10, hy + 5, hx + 1, hy + 5, hx - 2, hy + 1], P.s);
    b.poly([hx - 1, hy - 6, hx + 7, hy - 7, hx + 11, hy - 4, hx + 12, hy - 2, hx - 1, hy - 2], P.b);
    b.line(hx, hy - 6, hx + 7, hy - 6, P.c).line(hx + 8, hy - 6, hx + 10, hy - 4, P.l);
    b.line(hx + 1, hy + 4, hx + 10, hy + 4, P.k);
    for (const [x, y] of [[hx, hy - 4], [hx, hy + 3], [hx + 5, hy + 4], [hx + 9, hy + 3]]) b.set(x, y, P.l);
    for (let x = hx + 9; x <= hx + 12; x += 2) b.line(x, hy, x, hy + 3, P.x);
    const eye = stun ? P.k : hot ? P.f : P.u, glint = stun ? P.s : hot ? P.m : P.h;
    for (const x of [hx + 4, hx + 9]) b.rect(x - 1, hy - 3, 3, 3, P.x).rect(x, hy - 2, 2, 1, eye).set(x, hy - 2, glint);
    if (stun) b.line(hx + 4, hy - 7, hx + 7, hy + 4, P.x).line(hx + 5, hy - 7, hx + 8, hy + 4, P.c); // the crack
    // Ram horns curling round the side of the mask.
    const horn = [[hx + 3, hy - 6], [hx, hy - 9], [hx - 4, hy - 9], [hx - 6, hy - 6], [hx - 5, hy - 2], [hx - 2, hy]];
    for (let j = 0; j + 1 < horn.length; j++) b.line(...horn[j], ...horn[j + 1], P.x, 4);
    for (let j = 0; j + 1 < horn.length; j++) b.line(...horn[j], ...horn[j + 1], j < 2 ? P.e : P.o, 2);
    b.line(hx + 2, hy - 7, hx - 1, hy - 9, P.q).line(hx - 3, hy - 10, hx - 5, hy - 9, P.q).set(hx - 2, hy, P.g);
    for (let j = 1; j < horn.length - 1; j++) b.set(horn[j][0], horn[j][1] + 1, P.n);
    // Charge: the rod rams out of the snout. Punch: thrown straight up out of the boiler.
    if (up || upW) {
      const len = 3, cx = bx - 2; // the rod itself is drawn live (js/works/foes/smart2.js), it rises far above the frame
      b.rect(cx - 3, top - 2, 7, 3, P.x).rect(cx - 2, top - 1, 5, 2, P.b);
      b.rect(cx - 1, top - 2 - len, 4, len, P.x).rect(cx, top - 2 - len, 2, len, P.l).rect(cx + 1, top - 2 - len, 1, len, P.c);
      b.rect(cx - 4, top - 6 - len, 10, 5, P.x).rect(cx - 3, top - 5 - len, 8, 3, P.c).rect(cx - 3, top - 5 - len, 8, 1, P.l);
      if (upW) b.set(cx - 2, top - 3 - len, P.f).set(cx + 3, top - 3 - len, P.f);
    } else if (charge) {
      b.line(hx + 13, hy + 1, W - 4, hy + 1, P.x, 3).line(hx + 13, hy + 1, W - 4, hy + 1, P.l);
      b.rect(W - 4, hy - 4, 4, 11, P.x).rect(W - 3, hy - 3, 2, 9, P.c).rect(W - 3, hy - 3, 1, 9, P.l);
    }
  }).underside();
}

let frames;
// The frame index the Piston draws (shared with the combat hurtbox); Reduce Motion/Reduce Flashes
// hold the wind-up key frame steady.
export function pistonPose(e, opts = ENV_OPTS) {
  if (e.stunT > 0 && e.state !== 'stunned') return 7;
  if (e.state === 'stunned') return 7;
  if (e.sm === 'up') return (e.smT || 0) > 0.42 ? 9 : 8;
  if (e.sm === 'upRec') return (e.smT || 0) < 0.18 ? 9 : 8;
  if (e.state === 'charge') return 6;
  if (e.state === 'windup') return opts.reduceMotion || opts.reduceFlashes ? 4 : 4 + wrapIndex(posTime(e.animT) * 14, 2);
  if (Math.abs(e.vx || 0) > 2) return wrapIndex(posTime(e.animT) * 8, 4);
  return 0;
}
export function pistonSheetPose(e, world, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const i = pistonPose(e, opts);
  if (i < 4) return { state: 'walk', frame: i };
  if (i <= 5) return { state: 'windup', frame: i - 4 };
  if (i === 6) return { state: 'charge', frame: 0 };
  if (i === 7) return { state: 'stunned', frame: 0 };
  return { state: 'up', frame: i - 8 };
}
const pistonIndex = p => p.state === 'walk' ? p.frame : p.state === 'windup' ? 4 + p.frame : p.state === 'charge' ? 6
  : p.state === 'stunned' ? 7 : 8 + p.frame;
FOES.wk_piston = (g, e, world, t, life) => {
  if (!frames) return false;
  const p = pistonSheetPose(e, world);
  return show(g, frames, p.state === 'hit' ? 0 : pistonIndex(p), e, e.y + e.h, DH, life);
};
onInit('piston', () => {
  frames = poses(10, stoker);
  FOES.wk_piston.dead = remains(frames[7], 40);
});

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('wk_piston', { group: 'foe', init: 'piston', file: import.meta.url, hook: 'wk_piston', ...listSheet(() => frames, { walk: span(0, 3), windup: [4, 5], charge: [6], stunned: [7], up: [8, 9], hit: ['hit'] }) });

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('wk_piston', (e, world) => pistonSheetPose(e, world));
