// The Unending Works — B3 "The Lower Jaw", the approved art direction (see ./README.md).
// Promoted from the Art Lab (js/lab/variant-b3.js at 5b6c381, branch jump-art-lab-b3, archived as
// archive/art-lab-b3) without the lab's variant registry, review sheets and lab-only rooms.
// Drawing only: nothing here reads input or changes the simulation. js/works/look.js decides where
// each part applies.
import { drawSprite } from '../../core/art.js';
import { CW } from '../boss-counterweight.js';
import { bake } from './figures.js';
import { box, plate, cord, ink, gold, fire, milk, ice, scenery, terrain } from './masonry.js';

export { terrain };

// ART frames B3 replaces. `art` applies everywhere in the Works (projectiles, rivets, levers);
// `sceneArt` only in a B3 scene room (its gate and spikes belong to the B3 terrain).
export const art = {}, sceneArt = {};
let cast, sweep, view = { x: 0, y: 0 }, planes = null;

export function ready() { return !!cast; }
export function init() {
  if (cast) return;
  const all = {};
  cast = bake(all);
  sweep = plate(48, 24, tape);
  for (const [k, v] of Object.entries(all)) ((k === 'ch_gate' || k === 'ch_spikes') ? sceneArt : art)[k] = v;
}

// The camera of the frame being drawn (the rivet tell and the hero's boss-bar marker use it).
export function frame(cam) { view = cam; }

function brackets(g, x, y, w, h, c) {
  for (const u of [-1, 1])
    for (const v of [-1, 1]) {
      box(g, ink, x + w * u - 1, y + h * v - 1, -8 * u, 3);
      box(g, ink, x + w * u - 1, y + h * v - 1, 3, -8 * v);
      box(g, c, x + w * u, y + h * v, -7 * u, 2);
      box(g, c, x + w * u, y + h * v, 2, -7 * v);
    }
}

function tape(g) {
  box(g, '#ef3d262e', 0, 0, 48, 24);
  box(g, ink, 0, 11, 48, 2);
  box(g, fire, 0, 11, 48);
  for (const dx of [0, 6])
    for (let j = -5; j <= 5; j++) {
      box(g, ink, 21 + dx - Math.abs(j), 11 + j, 6, 3);
    }
  for (const dx of [0, 6])
    for (let j = -5; j <= 5; j++) {
      box(g, gold, 22 + dx - Math.abs(j), 12 + j, 3);
    }
}

function signals(g, s, t) {
  const { state, A, target, locked } = s,
    ph = s.phase - 1,
    floor = A.floorY;
  const pulse = Math.floor(t * 12) % 2 ? milk : gold;
  if (state === 'sweep_tele' || state === 'sweep') {
    const k = state === 'sweep' ? 1 : Math.min(1, s.t / CW.sweep.tele[ph]);
    g.save();
    g.translate(s.sweepDir === 1 ? A.left : A.right, floor - CW.sweep.lift - 12);
    g.scale(s.sweepDir, 1);
    box(g, '#f9362638', 0, 12 - 12 * k, A.width, 24 * k);
    for (let x = (Math.floor(t * 90) % 48) - 48; x < A.width; x += 48) g.drawImage(sweep, x, 0);
    g.restore();
  }
  if (state === 'crush_tele' || state === 'crush_fall') {
    const x = Math.round(target),
      top = floor - CW.crush.hover * 16;
    const color = locked ? pulse : fire;
    box(g, locked ? '#fd38264d' : '#fd382628', x - 18, top, 36, floor - top);
    for (const u of [-18, 18]) {
      box(g, ink, x + u - 1, top, 3, floor - top);
      box(g, color, x + u, top, 1, floor - top);
    }
    for (let y = top + (Math.floor(t * 85) % 24); y < floor - 9; y += 24)
      for (let i = -5; i <= 5; i++) {
        box(g, ink, x + i, y - Math.abs(i), 1, 5);
        box(g, color, x + i, y + 1 - Math.abs(i), 1, 2);
      }
    box(g, ink, x - 20, floor - 6, 40, 6);
    box(g, color, x - 19, floor - 5, 38, 4);
  }
  if (state === 'rivet_tele' || (state === 'sweep_tele' && s.rivetsInSweep)) {
    const d = 1 - Math.min(1, s.t / CW.rivet.tele[ph]),
      r = 18 + Math.round(d * 9);
    brackets(g, s.bx, s.by, r, r, pulse);
    if (s.by < view.y) {
      const x = Math.min(view.x + 462, Math.max(view.x + 18, s.bx));
      for (let j = -1; j <= 1; j++)
        drawSprite(g, art.wk_rivet[0], x + j * (8 + d * 6), view.y + 14 - Math.abs(j) * 4);
      box(g, ink, x - 13, view.y + 20, 26, 3);
      box(g, pulse, x - 12, view.y + 21, 24 * (1 - d), 1);
    }
  }
}
function tendon(g, x, y, u, v) {
  cord(g, ink, x - 1, y, u - 1, v, 3);
  const n = Math.ceil(Math.hypot(u - x, v - y) / 7);
  for (let i = 0; i < n; i++) box(g, '#ce8e65', x + ((u - x) * i) / n, y + ((v - y) * i) / n, 2, 2);
}
function drawBoss(g, world, s, t) {
  const { state, bx, by, wx, wy, home } = s;
  const dead = state === 'dead',
    warn = state.endsWith('_tele');
  if (!dead) {
    tendon(g, home.x, home.y - 18, bx, by - 10);
    tendon(g, home.x, home.y - 18, wx, wy - 10);
  }
  signals(g, s, t);
  const frame =
    s.flash > 0
      ? 4
      : s.open
        ? 3
        : dead || state === 'dying'
          ? 0
          : warn || state === 'transition'
            ? 1
            : state === 'rivet_fire' || s.hot || s.phase === 2
              ? 2
              : 0;
  g.save();
  if (dead) g.globalAlpha = 0.55;
  drawSprite(g, cast.weight[+s.hot], wx, wy);
  drawSprite(
    g,
    cast.body[frame],
    bx + (state === 'dying' ? Math.round(2 * Math.sin(t * 80)) : 0),
    by,
  );
  g.restore();
  if (s.open) {
    const r = Math.floor(t * 7) % 2;
    brackets(g, bx, by, 13 + r, 16 + r, r ? milk : ice);
    box(g, ink, bx - 11, by - 20, 22, 3);
    box(g, ice, bx - 10, by - 19, 20 * (1 - s.t / CW.crush.stuck[s.phase - 1]), 1);
  }
  return true;
}

function drawHero(g, world, h) {
  let pose = h.pose;
  if (h.hurt > 0.87) pose = 'hit';
  else if (h.hurt > 0.74 || (h.landT < 0.12 && h.grounded)) pose = 'land';
  else if (h.slash) pose = h.slash.t < 0.04 ? 'brace' : 'cut';
  else if (pose === 'dash' && h.t < 0.035) pose = 'brace';
  else if (pose === 'jump' && h.airT < 0.035) pose = 'land';
  const frames = cast.hero[pose];
  const i = Math.floor(h.t * (pose === 'run' ? 14 : 2)) % frames.length;
  drawSprite(g, frames[i], h.x, h.bottom - 12, { flip: h.flip });
  // The shared boss bar crosses the floor. Keep the surveyor locatable behind it.
  const boss = world.works.boss?.st;
  if (
    boss?.active &&
    !boss.defeated &&
    h.bottom - view.y > 237 &&
    Math.abs(h.x - view.x - 240) < 100 &&
    !(typeof window !== 'undefined' && window.JUMP?.noHud)
  ) {
    for (let i = 0; i < 5; i++) {
      box(g, ink, h.x - 5 + i, view.y + 226 + i, 11 - i * 2, 2);
      box(g, ice, h.x - 4 + i, view.y + 226 + i, 9 - i * 2);
    }
  }
  return true;
}
const foes = {
  wk_piston(g, e, world, t) {
    const wind = e.state === 'windup';
    const i =
      e.hurtT > 0
        ? 5
        : wind
          ? 2
          : e.state === 'charge'
            ? 3
            : e.state === 'stunned'
              ? 4
              : Math.floor(e.animT * 6) % 2;
    const x = e.x + e.w / 2,
      y = e.y + e.h;
    drawSprite(g, cast.runner[i], x + (wind ? Math.floor(t * 30) % 2 : 0), y - 11, {
      flip: e.dir < 0,
    });
    if (wind) box(g, fire, x + 10 * e.dir, y - 7, 14 * e.dir, 2);
    return true;
  },
  wk_eye(g, e) {
    const x = e.x + e.w / 2,
      y = e.y + e.h / 2,
      warn = e.fireT < 0.5 && !(e.stunT > 0);
    if (warn) brackets(g, x, y, 9 + e.fireT * 12, 10 + e.fireT * 12, gold);
    drawSprite(g, cast.palm[e.hurtT > 0 ? 2 : warn ? 1 : 0], x, y);
    if (e.fireT > e.interval - 0.18 && e.hurtT <= 0 && !(e.stunT > 0)) {
      box(g, ink, x - 3, y - 1, 8, 4);
      box(g, '#9b3943', x, y + 2, 2, 6);
    }
    return true;
  },
};

export { foes, drawBoss, drawHero };

// The boss chamber's backdrop: three parallax planes (the lab's LB scenery). `mirror` draws it
// flipped for a chamber laid out the other way round (B6 is LB mirrored), with the parallax
// following the mirrored camera so it moves the right way.
export function drawBack(g, cam, level, mirror) {
  planes ??= scenery(true);
  const x = mirror ? level.width - 480 - cam.x : cam.x;
  g.save();
  if (mirror) { g.translate(480, 0); g.scale(-1, 1); }
  g.drawImage(planes[0], -Math.round(x * 0.08), -Math.round(cam.y * 0.27));
  g.drawImage(planes[1], -Math.round(x * 0.35), -Math.round(cam.y * 0.45));
  g.drawImage(planes[2], -Math.round(x * 0.75), -Math.round(cam.y * 0.75));
  g.restore();
}

// Screen-space dust over the scene, under every sprite.
export function drawLight(g, world, cam) {
  for (let j = 0; j < 22; j++)
    box(
      g,
      '#fff4cdb0',
      (j * 151 + world.t * 4 + 480 - cam.x * 0.5) % 480,
      (j * 67 + world.t * 8 + 270 - cam.y * 0.6) % 270,
      2,
      1,
    );
}
