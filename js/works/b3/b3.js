// The Unending Works — B3 "The Lower Jaw", the approved art direction (see ./README.md).
// Promoted from the Art Lab (js/lab/variant-b3.js at 5b6c381, branch jump-art-lab-b3, archived as
// archive/art-lab-b3) without the lab's variant registry, review sheets and lab-only rooms.
// Drawing only: nothing here reads input or changes the simulation. js/works/look.js decides where
// each part applies.
import { drawSprite } from '../../core/art.js';
import { ENV_OPTS } from '../../env/env.js';
import { FOES as rules } from '../../chapter/enemies.js';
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

// The two scarf hems separate as the cloth catches the air.
export function drawTrail(g, world) {
  const samples = world.effects.ghosts;
  if (!samples.length || ENV_OPTS.reduceMotion || ENV_OPTS.particles === 'off' || ENV_OPTS.particles === false) return;
  g.save();
  for (let j = 0; j < samples.length; j++) {
    const a = samples[j], b = samples[j + 1] || (world.sword.dash && world.player);
    if (!b) break;
    const x = a.cx, y = a.bottom - 9;
    const u = b.cx ?? b.x + b.w / 2, v = (b.bottom ?? b.y + b.h) - 9;
    if (Math.hypot(u - x, v - y) > 32) continue;
    g.globalAlpha = Math.min(.8, a.life * 6);
    cord(g, '#14697d', x, y, u, v, 2);
    cord(g, ice, x, y, u, v);
    if (ENV_OPTS.particles !== 'reduced' && j % 2 === 0)
      cord(g, '#5bd6db', x + 2, y + 3, u + 2, v + 3);
  }
  g.restore();
}

function scuff(g, mark, landing) {
  if (!mark || ENV_OPTS.reduceMotion || ENV_OPTS.particles === 'off' || ENV_OPTS.particles === false) return;
  const k = mark.t / .15;
  g.save();
  g.globalAlpha = 1 - k * k;
  for (const side of [-1, 1]) {
    const x = mark.x + side * (4 + k * (landing ? 11 : 6));
    const y = mark.y - 1 - 4 * k * (1 - k) * (landing ? 3 : 5);
    box(g, '#76869e', x, y, 2 * side, 2);
    box(g, '#d6dbcf', x, y);
    if (ENV_OPTS.particles !== 'reduced') {
      box(g, '#b3b9bb', x - 3 * side, y - 2, side, 1);
      box(g, '#8492a1', x + 2 * side, mark.y - 1, (4 - k * 4) * side);
    }
  }
  g.restore();
}

function drawHero(g, world, h) {
  scuff(g, h.launch, false);
  scuff(g, h.landing, true);
  let pose = h.pose;
  if (h.hurt > .87) pose = h.hurt > .955 && !ENV_OPTS.reduceFlashes ? 'hit' : 'recoil';
  else if (pose === 'dash') pose = h.t < .025 ? 'brace' : 'dash';
  else if (h.slash) pose = h.slash.t < .04 ? 'brace' : 'cut';
  else if (h.landT < .1 && h.grounded) pose = h.landT < .058 ? 'land' : 'recover';
  else if (pose === 'jump' && h.airT < .065) pose = 'push';
  else if ((pose === 'jump' || pose === 'fall') && Math.abs(h.vy) < 48) pose = 'apex';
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
      e.hurtT > .15 && !ENV_OPTS.reduceFlashes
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
    drawSprite(g, cast.runner[i], x + (wind && !ENV_OPTS.reduceMotion ? Math.floor(t * 12) % 2 : 0), y - 11, {
      flip: e.dir < 0,
    });
    if (wind) {
      const reach = 12 + Math.round(12 * (1 - e.stateT / rules.charger.windup));
      const tip = x + reach * e.dir;
      box(g, ink, x + 9 * e.dir, y - 8, (reach - 8) * e.dir, 4);
      box(g, fire, x + 10 * e.dir, y - 7, (reach - 9) * e.dir, 2);
      for (let j = -3; j <= 3; j++) box(g, milk, tip - Math.abs(j) * e.dir, y - 7 + j, 2);
    }
    if (e.hurtT > 0) box(g, '#f3b290', x - 4, y - 19, 7);
    return true;
  },
  wk_eye(g, e) {
    const x = e.x + e.w / 2,
      y = e.y + e.h / 2,
      warn = e.fireT < 0.5 && !(e.stunT > 0);
    if (warn) brackets(g, x, y, 9 + e.fireT * 12, 10 + e.fireT * 12, gold);
    drawSprite(g, cast.palm[e.hurtT > .15 && !ENV_OPTS.reduceFlashes ? 2 : warn ? 1 : 0], x, y);
    if (e.hurtT > 0) {
      box(g, ink, x - 4, y, 9, 4);
      box(g, '#f3b290', x - 3, y + 1, 7);
    }
    if (e.fireT > e.interval - 0.18 && e.hurtT <= 0 && !(e.stunT > 0)) {
      box(g, ink, x - 3, y - 1, 8, 4);
      box(g, '#9b3943', x, y + 2, 2, 6);
    }
    return true;
  },
};

// The carriage drops onto its knees. The Lookout closes each finger over its pupil.
function collapse(g, e, world, t, { deadT }) {
  if (deadT >= .32) return true;
  const k = deadT / .32, fold = ENV_OPTS.reduceMotion ? 1 : Math.min(1, k * 2);
  const x = Math.round(e.x + e.w / 2), y = Math.round(e.y + e.h);
  g.save();
  g.translate(x, y);
  g.globalAlpha = Math.min(1, (1 - k) * 1.7);
  if (e.kind === 'wk_eye') {
    g.translate(0, -Math.round(e.h / 2));
    g.drawImage(cast.palm[0], 0, 7, 20, 15, -10, -4, 20, 15);
    box(g, ink, -4, 0, 9, 4);
    box(g, '#b74542', -3, 1, 7, 2);
    for (let j = 0; j < 4; j++) {
      const u = -5 + 4 * j, v = -10 + 12 * fold + (j % 2) * 2;
      const joint = -10 + Math.round(fold * 4) + j % 2;
      const tip = Math.round(u * (1 - .45 * fold));
      box(g, ink, u - 2, joint - 1, 4, 8);
      box(g, '#d9785a', u - 1, joint, 2, 6);
      cord(g, ink, u - 2, joint, tip - 2, v, 4);
      cord(g, '#ba5147', u - 1, joint, tip - 1, v, 2);
      box(g, '#f3b290', u - 1, joint, 2);
      box(g, '#f3b290', tip - 1, v, 2, 2);
      box(g, milk, tip - 1, v);
    }
  } else {
    if (e.dir < 0) g.scale(-1, 1);
    const top = -20 + Math.round(fold * 11);
    for (const side of [-1, 1]) {
      const knee = side * Math.round(8 + 5 * fold);
      cord(g, ink, -4, top + 5, knee, -5, 4);
      cord(g, '#bf4939', -3, top + 6, knee + 1, -4, 2);
      box(g, ink, knee - 2, -3, 7, 3);
      box(g, '#f3b290', knee - 1, -2, 4);
    }
    g.drawImage(cast.runner[0], 0, 2, 30, 8, -15, top, 30, 8);
    g.drawImage(cast.runner[0], 17, 7, 13, 15, 3, -15 + Math.round(fold * 8), 13, 15 - Math.round(fold * 8));
  }
  g.restore();
  return true;
}
foes.wk_eye.dead = collapse;
foes.wk_piston.dead = collapse;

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
