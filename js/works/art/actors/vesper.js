// A procession mask suspended between two stained-glass fans. The fans fold
// around a fixed shoulder pin, carrying the brass ribs and eyes with them.
import { ENV_OPTS } from '../../../env/env.js';
import { milk, ink as outline } from '../../../core/palette.js';
import { registerActorPose } from '../../../entities/hitboxes.js';
import { VESPER_FRAME, VESPER_STATES, vesperBucket, vesperDraw, vesperPose, vesperReach } from '../../../entities/actor-poses.js';
import { sheet } from '../actors.js';
import { box, cord, put } from '../astra/cast.js';
import { mask, sculptLayer, compositeSculpt, B3_RAMPS } from '../astra/sculpt.js';
import { affineTarget, grow, targetCanvas } from '../astra/affine-raster.js';

const ink = '#110e21', wine = '#541f39', coral = '#df6657', gold = '#ffe295';
const jade = '#95c2aa', teal = '#438587', brass = '#d69c52';
const glass = ['#101328', '#152c40', '#235062', teal, jade];
const silk = ['#1d1029', '#351832', wine, '#a23750', coral];
const gilt = ['#471c32', '#754337', '#a26a3e', brass, gold];
const tau = Math.PI * 2;
const cache = new Map();

function bake(key, w, h, paint, flash = false) {
  if (cache.has(key)) return cache.get(key);
  const layers = [];
  function layer(ramp, fn) {
    const shape = mask(w, h, fn);
    layers.push(sculptLayer(shape, w, h, ramp, { dither: 0.2, rim: 0.26, ridge: 0.24 }));
  }
  paint(layer);
  const image = compositeSculpt(w, h, layers, { underside: true, flash });
  cache.set(key, image);
  return image;
}

// Each blade opens around the wrist of the wing. A brass spine keeps the
// silhouette readable when the blades close into a single swept edge.
function feather(index) {
  return bake('feather' + index, 68, 26, layer => {
    const tip = 64 - index * 5;
    layer(index > 3 ? silk : glass, m => {
      m.poly([3,12, 16,6, 34,6, tip,2, tip - 8,11, 28,17, 12,20]);
      m.poly([8,15, 32,14, tip - 9,12, 29,19, 14,22]);
    });
    layer(gilt, m => {
      m.line(3,12,19,7,2).line(19,7,32,7,1).line(32,7,tip,2,1);
      m.poly([8,13, 22,8, 32,10, 20,16]);
    });
    layer(silk, m => m.oval(21,12,6,3));
    layer(glass, m => m.oval(21,12,3,2));
    layer(gilt, m => m.line(21,10,21,13,1));
  });
}

function profile(flash) {
  return bake('falcon' + flash, 84, 66, layer => {
    layer(silk, m => {
      m.poly([50,24, 24,12, 5,13, 21,21, 2,25, 28,30, 12,40, 45,38]);
      m.poly([42,38, 15,52, 30,52, 19,61, 54,48]);
    });
    layer(glass, m => {
      m.poly([56,23, 30,17, 13,24, 28,31, 22,44, 49,50, 60,37]);
      m.poly([43,24, 37,11, 55,14, 67,25, 65,41, 54,36]);
    });
    layer(gilt, m => {
      m.poly([60,25, 37,13, 20,3, 26,13, 43,22, 29,23, 50,31]);
      m.poly([44,32, 53,19, 61,13, 60,21, 76,29, 64,31, 58,42]);
      m.line(26,40,45,46,2).line(45,46,58,41,2);
    });
    layer(B3_RAMPS.bone, m => m.poly([49,27, 67,29, 61,42, 53,36]));
    layer(glass, m => m.poly([45,27, 67,30, 55,34]));
    layer(gilt, m => m.poly([15,26, 36,24, 47,32, 33,43, 29,32]));
    layer(silk, m => m.oval(35,32,5,5));
    layer(gilt, m => m.oval(36,32,2,3));
  }, flash);
}

export function vesperSprite(part, flash = false) {
  return bake('regent' + part + flash, 96, 112, layer => {

    for (const d of [-1, 1]) {
      const x = u => 48 + u * d;
      const poly = (m, ...p) => m.poly(p.map((v, j) => j % 2 ? v : x(v)));
      if (part === 'robe') {
        layer(silk, m => {
          poly(m, 0,42, 15,44, 19,68, 28,87, 18,82, 22,97, 11,90, 8,104, 0,94);
          poly(m, 12,44, 25,53, 26,77, 34,88, 22,80);
        });
        layer(glass, m => {
          poly(m, 0,55, 8,53, 14,68, 13,80, 19,92, 6,85, 0,100);
        });
        layer(gilt, m => {
          m.line(x(5),63,x(10),78,2).line(x(10),78,x(17),88,1);
        });
      } else if (part === 'arm' && d === 1) {
        layer(glass, m => {
          m.line(x(13),47,x(24),64,5).line(x(24),64,x(34),54,4);
        });
        layer(gilt, m => {
          m.line(x(16),52,x(24),64,1).oval(x(24),64,3,3);
          poly(m, 27,60, 30,48, 41,39, 36,55, 31,59);
          for (let i = 0; i < 3; i++) m.line(x(34 + i * 2),51,x(36 + i * 3),43 + i,1);
        });
      } else if (part === 'head') {
        layer(gilt, m => {
          // Bifurcated antlers rise above the enamel funeral mask.
          poly(m, 4,33, 10,19, 21,13, 25,4, 24,17, 15,23, 11,34);
          poly(m, 8,26, 11,6, 15,19, 19,23);
        });
      } else if (part === 'chest') {
        layer(glass, m => {
          poly(m, 3,48, 10,35, 28,31, 21,42, 24,48, 14,54);
          poly(m, 9,50, 19,48, 24,54, 13,57);
        });
        layer(gilt, m => {
          poly(m, 7,46, 15,37, 29,29, 22,39, 13,40);
          m.line(x(10),50,x(22),46,1).oval(x(16),44,3,3);
        });
        layer(silk, m => m.oval(x(16),44,1,2));
      }
    }
    if (part === 'chest') {
      layer(gilt, m => m.poly([34,44, 48,49, 62,44, 57,62, 48,73, 39,62]));
      layer(glass, m => m.poly([36,47, 48,52, 60,47, 56,60, 48,69, 40,60]));
      layer(silk, m => m.poly([48,46, 55,55, 48,66, 41,55]));
      layer(gilt, m => m.poly([48,51, 51,56, 48,62, 45,56]));
    } else if (part === 'head') {
      layer(B3_RAMPS.cloth, m => m.oval(48,34,13,16));
      layer(B3_RAMPS.bone, m => m.poly([36,23, 48,28, 60,23, 57,39, 48,49, 39,39]));
      layer(glass, m => m.poly([35,26, 48,32, 61,26, 56,36, 48,42, 40,36]));
      layer(gilt, m => m.poly([48,3, 52,17, 58,19, 51,29, 48,45, 45,29, 38,19, 44,17]));
      layer(silk, m => m.oval(48,21,3,6));
    }
  }, flash);
}

function star(g, x, y, r, c) {
  cord(g, c, x - r, y, x + r, y);
  cord(g, c, x, y - r * 1.5, x, y + r * 1.5);
  box(g, milk, x - 1, y - 1, 3, 3);
}

function orbit(g, x, y, r, angle, color, squash = 1) {
  for (let j = 0; j < 96; j++) {
    const a = angle + tau * j / 96;
    const u = Math.cos(a), v = Math.sin(a) * squash;
    if (j % 12 < 9) box(g, color, x + r * u, y + r * v);
    if (j % 12 === 0) cord(g, gold, x + (r - 2) * u, y + (r - 2) * v, x + (r + 3) * u, y + (r + 3) * v);
  }
}

function shard(g, x, y, angle, length, width, c) {
  const u = Math.cos(angle), v = Math.sin(angle);
  for (const d of [-1, 1]) {
    const px = x - length * u * 0.68 + d * v * width;
    const py = y - length * v * 0.68 - d * u * width;
    cord(g, ink, px, py, x, y, 3);
    cord(g, d > 0 ? gold : c, px, py, x, y, 2);
    cord(g, c, px, py, x - length * u, y - length * v);
  }
  cord(g, milk, x, y, x - length * u * 0.65, y - length * v * 0.65);
}

export function drawSeed(g, o) {
  const a = Math.atan2(o.vy, o.vx), u = Math.cos(a), v = Math.sin(a);
  const c = o.owner === 'enemy' ? coral : '#88fffa';
  const t = ENV_OPTS.reduceMotion ? 0 : o.animT;
  if (o.form === 'bloom') {
    for (let i = 0; i < 3; i++) {
      const b = t * 10 + i * tau / 3;
      shard(g, o.x + Math.cos(b) * 6, o.y + Math.sin(b) * 6, b + 0.6, 7, 2, c);
    }
  } else {
    const rain = o.form === 'rain', tide = o.form === 'tide';
    const len = rain ? 22 : tide ? 13 : 16;
    for (let i = 1; i <= 8; i++) {
      const r = i * len / 4;
      const sway = rain ? 0 : Math.sin(t * 20 - i * 0.75) * (tide ? 4 : 2);
      box(g, i < 4 ? c : teal, o.x - u * r + v * sway, o.y - v * r - u * sway, 2, 1);
    }
    shard(g, o.x + 4 * u, o.y + 4 * v, a, len, rain ? 3 : 5, c);
  }
  box(g, c, o.x - 2, o.y - 2, 5, 5);
  box(g, milk, o.x - 1, o.y - 1, 3, 3);
}

function beam(g, x, y, length, vertical, radius, hot, k) {
  const pulse = ENV_OPTS.reduceMotion ? 0 : k;
  g.save();
  g.translate(x, y);
  if (vertical) g.rotate(Math.PI / 2);
  if (hot) {
    box(g, wine, 0, -radius, length, radius * 2);
    box(g, coral, 0, 1 - radius, length, radius * 2 - 2);
    box(g, gold, 0, -3, length, 6);
    box(g, milk, 0, -1, length, 2);
  }
  for (const d of [-1, 1]) {
    if (!hot) box(g, coral, 0, d * radius, length, 1);
    for (let i = 0; i < length; i += 4) {
      const wave = Math.sin(i * 0.14 - pulse * tau * 2);
      const offset = hot ? radius + 1 + wave * 3 : (radius - 1) * (1 - k) * wave;
      box(g, hot ? gold : brass, i, d * offset, 4, 1);
      if (hot && Math.sin(i * 19 + d) > 0.55) {
        const reach = 4 + 17 * Math.abs(Math.cos(i * 7));
        const py = d * (radius + reach * pulse);
        const drift = 7 * Math.sin(i) * pulse;
        cord(g, i % 8 ? jade : gold, i + drift, py, i + drift * 0.6, py - d * 3);
      }
    }
  }
  if (vertical) {
    for (const d of [-1, 1]) {
      const reach = hot ? 30 * (1 - k) : 13 * k;
      shard(g, length - reach, d * reach * 0.58, Math.PI - d * 0.54, reach, 4, coral);
    }
    star(g, length - 3, 0, hot ? 8 : 3, gold);
  }
  g.restore();
}

function eclipse(g, s, k, hot) {
  const { left, width } = s.A;
  const x = s.x;
  const y = Math.min(s.lineY, s.A.floorY - 27);
  const radius = hot ? 19 * (1 - k) : 6 + 13 * k;
  // Keep the disc above the floor, with the damaging seam on the locked line.
  for (let j = -Math.floor(radius); j <= radius; j++) {
    const w = Math.round(Math.sqrt(radius * radius - j * j));
    box(g, ink, x - w, y + j, w * 2 + 1, 1);
    for (const d of [-1, 1]) box(g, d > 0 ? coral : gold, x + d * w, y + j, 2, 1);
  }
  orbit(g, x, y, radius + 4, k, teal);
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12 + (ENV_OPTS.reduceMotion ? 0 : k);
    const r = radius + 8 + (i % 2 ? 0 : 6);
    shard(g, x + Math.cos(a) * r, y + Math.sin(a) * r, a, r - radius, 2, jade);
  }
  g.save();
  g.globalAlpha = hot ? 0.65 : 0.12 + 0.16 * k;
  box(g, wine, left, s.lineY, width, s.depth);
  for (let i = 12; i < s.depth; i += 12) {
    box(g, coral, left, s.lineY + i, width, hot ? 3 : 1);
  }
  g.restore();
  beam(g, left, s.lineY + 6, width, false, 6, hot, k);
}

function coronet(g, x, y, t, phase) {
  // Suspended glass pendants unfold into a second, inverted crown.
  const count = phase === 3 ? 9 : 5;
  for (let i = 0; i < count; i++) {
    const a = (i - (count - 1) / 2) * 0.31;
    const u = Math.sin(a), v = -Math.cos(a);
    const r = 44 + 2 * Math.cos(3 * t + i);
    const length = i % 2 ? 8 : 14;
    const px = x + r * u, py = y + r * v;
    for (const d of [-1, 1]) {
      const qx = px + u * 4 + d * v * 3, qy = py + v * 4 - d * u * 3;
      cord(g, brass, px, py, qx, qy);
      cord(g, gold, qx, qy, px + u * length, py + v * length);
    }
    cord(g, i % 2 ? coral : jade, px + u * 2, py + v * 2, px + u * 6, py + v * 6);
  }
}

function curtain(g, s, k, hot) {
  const { left, right, ceiling, floorY } = s.A;
  const height = floorY - ceiling;
  for (const d of [-1, 1]) {
    const edge = s.lanes[d < 0 ? 0 : 1];
    const width = d < 0 ? edge - left : right - edge;
    g.save();
    g.translate(edge, ceiling);
    g.scale(d, 1);
    g.globalAlpha = hot ? 0.7 : 0.16 + k * 0.18;
    box(g, wine, 0, 0, width, height);
    const reach = hot ? width : width * k;
    for (let x = width - reach; x < width; x += 16) {
      box(g, coral, x, 0, 2, height);
      box(g, brass, x + 4, 0, 1, height);
    }
    g.restore();
    beam(g, edge + d * 4, ceiling, height, true, 4, hot, k);
    if (!hot) for (let y = ceiling + 20; y < floorY; y += 36) {
      const x = edge + d * (20 + 12 * (1 - k));
      for (const sign of [-1, 1]) cord(g, gold, x, y, x + d * 7, y + sign * 6, 2);
      star(g, edge - d * 5, y, 3, '#88fffa');
    }
  }
}

function lanes(g, s, k) {
  const { floorY: floor, ceiling } = s.A;
  const hot = s.state === 'strike';
  if (s.move === 'shears' || s.move === 'rain') {
    for (const x of s.lanes) {
      if (s.move === 'shears') beam(g, x, ceiling, floor - ceiling, true, 8, hot, k);
      else if (!hot) {
        for (let i = 0; i < floor - ceiling; i += 12) box(g, coral, x, floor - i, 1, 3);
        shard(g, x, ceiling + 12 * k, Math.PI / 2, 21, 5, coral);
        orbit(g, x, ceiling, 11, k, jade, 0.36);
        star(g, x, ceiling, 2 + k * 3, gold);
      }
      if (!hot) orbit(g, x, floor - 2, 10, k, brass, 0.25);
    }
  } else if (s.move === 'curtain') {
    curtain(g, s, k, hot);
  } else if (s.move === 'eclipse') {
    eclipse(g, s, k, hot);
  } else if (s.move === 'rush') {
    const d = Math.sign(s.end - s.from);
    const a = hot ? s.x : s.from;
    for (let i = 0; i < Math.abs(s.end - a); i += 10) {
      const x = a + i * d;
      cord(g, coral, x, floor - 2, x + d * 6, floor - 5);
    }
    if (hot) {
      for (let j = -20; j <= 20; j++) {
        const edge = Math.sqrt(400 - j * j);
        const px = s.x + d * (edge - 4), py = floor - 20 + j;
        const span = 2 + 6 * (1 - Math.abs(j) / 20);
        cord(g, coral, px, py, px - d * span, py, 2);
        box(g, milk, px, py, 2, 1);
        if (j % 6 === 0) {
          const reach = Math.min(Math.abs(s.x - s.from), 64 + j);
          cord(g, j % 12 ? brass : teal, s.x - d * reach, py + j * 0.25, px - d * 9, py);
        }
      }
    }
    star(g, s.end, floor - 5, 4, coral);
  } else if (s.move === 'tide' && !hot) {
    for (const d of [-1, 1]) for (let j = 0; j < 6; j++) {
      const x = s.x + d * (18 + j * 13);
      const h = 16 + 16 * Math.sin((j + 1) * 0.48);
      shard(g, x + d * 7, floor - h * k, -Math.PI / 2 + d * 0.42, 12, 3, coral);
      cord(g, brass, x, floor - 2, x + d * 6, floor - 2);
    }
  }
}

export function renderVesper(g, world, s) {
  if (s.state === 'dead') return;
  const { t, wind, strike, dying, molt, k, bank, face, beat, gather, fold, rush, diving, turn, direction, tilt } = vesperDraw(s, ENV_OPTS);
  const x = Math.round(s.x), y = Math.round(s.y);
  if (wind || (strike && s.move === 'rush')) lanes(g, s, k);
  const flash = s.flash > 0 && !ENV_OPTS.reduceFlashes;
  g.save();
  if (dying) g.globalAlpha *= Math.max(0, 1 - k * 1.8);
  g.translate(x, y);
  g.scale(0.62, 0.62);
  if (diving) {
    g.scale(direction, 1.16);
    g.rotate(tilt);
    drawDive(g, t, flash, beat, wind, strike);
  } else {
    g.scale(1 - turn * 0.25, 1);
    drawRegent(g, s, t, k, beat, gather, fold, flash, face, bank);
  }
  g.restore();
  if (wind && s.angles.length) {
    for (const a of s.angles) {
      const u = Math.cos(a), v = Math.sin(a);
      const r = 51 - k * 21;
      shard(g, x + u * (r + 10), y + v * (r + 10), a, 15, 4, coral);
      star(g, x + r * u, y + r * v, 2, gold);
    }
  }
  star(g, x, y, wind ? 2 + k * 5 : 2, coral);
  if (strike && s.move !== 'rush') lanes(g, s, k);
  if (dying || molt || strike) {
    const r = 12 + k * (strike ? 47 : 91);
    for (let i = 0; i < 16; i++) {
      const a = tau * i / 16 + t * 0.5;
      const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
      if (i % 2) star(g, px, py, 3 * (1 - k), jade);
      else cord(g, gold, px, py, px + Math.sin(a) * 6, py - Math.cos(a) * 6);
    }
  }
}

// `body` (the hurtbox sheet and drawVesperBody only, see the end of this file) draws just the
// hittable parts — the mask, robe, arms, chest and both fans — optionally one of them
// (`body.only`: 'fans', 'robe', 'arms', 'chest' or 'head'; 'arm' draws the right arm only), and
// sets the spread, the robe sway, the arm sway and arm lift (functions of the side d) directly.
// The live drawing never passes it.
function drawRegent(g, s, t, k, beat, gather, fold, flash, face, bank, body = null) {
  const wind = s.state === 'wind', strike = s.state === 'strike', dying = s.state === 'dying';
  const on = part => !body || !body.only || body.only === part;
  g.rotate(bank);
  if (!body && s.phase > 1) coronet(g, 0, -22, t, s.phase);
  if (!body) orbit(g, 0, -22, 33, t * 0.6, brass);
  const spread = body ? body.spread : strike ? Math.sin(k * Math.PI) : 0;
  for (const d of [-1, 1]) {
    if (!on('fans')) break;
    g.save();
    g.scale(d, 1);
    g.translate(12 + (dying ? k * 55 : 0), -14);
    const flap = 0.31 * beat - 0.43 - spread * 0.32;
    g.rotate(flap * (1 - fold) + fold * 0.93);
    cord(g, ink, 0, 0, 16, -6, 9);
    cord(g, brass, 0, 0, 16, -6, 5);
    g.translate(16, -6);
    for (let j = 5; j >= 0; j--) {
      const lag = Math.sin(t * 9 - j * 0.42);
      g.save();
      g.rotate(-0.45 + j * (0.32 + spread * 0.12) * (1 - fold) + lag * 0.14 + fold * 1.02);
      put(g, feather(j), 0, 0, false, 3, 12);
      if (j < s.phase) box(g, gold, 60 - j * 5, -10, 2, 2);
      g.restore();
    }
    if (!body) star(g, 0, 0, 3, jade);
    g.restore();
  }

  // The train trails a turn while the mask leads it.
  if (on('robe')) {
    g.save();
    g.rotate(bank * 0.78 + (body ? body.robeSway : Math.sin(t * 6) * 0.16));
    put(g, vesperSprite('robe', flash), 0, 0, false, 48, 56);
    g.restore();
  }
  const lift = gather + spread;
  for (const d of [-1, 1]) {
    if (body && body.only && body.only !== 'arms' && (body.only !== 'arm' || d < 0)) continue;
    g.save();
    g.translate(13 * d, -9);
    g.scale(d, 1);
    const reach = vesperReach(s.move, face, d);
    g.rotate(0.42 + (body ? body.armSway(d) : 0.19 * Math.sin(t * 5 + d)) - (body ? body.arm(d) : lift * reach) * 1.25);
    put(g, vesperSprite('arm', flash), 0, 0, false, 61, 47);
    if (body) { g.restore(); continue; }
    if (wind || strike) star(g, 26, -5, 2 + k * 4, jade);
    if (wind && (s.move === 'shears' || s.move === 'eclipse')) {
      orbit(g, 26, -5, 7 + k * 9, d * t * 3, coral);
      orbit(g, 26, -5, 9 + k * 10, -d * t * 3, jade);
    }
    g.restore();
  }
  if (on('chest')) put(g, vesperSprite('chest', flash), 0, 0, false, 48, 56);
  if (!on('head')) return;
  g.translate(5 * face, 2 * beat + 4 * gather);
  g.rotate(-bank * 0.6 + face * 0.09);
  put(g, vesperSprite('head', flash), 0, 0, false, 48, 56);
  for (const d of [-1, 1]) {
    cord(g, gold, d * 3, -21, d * 8, -24);
    box(g, milk, d * 5, -23, 2, 2);
  }
}

// The dive exposes the side of the helm and pulls the silk behind the spine.
function drawDive(g, t, flash, beat, wind, strike, body = false) {
  // The trailing silk ribbons are not body: the hurtbox sheet (body = true) skips them.
  for (let j = 0; j < 3 && !body; j++) {
    let x = -8, y = 4;
    for (let i = 1; i <= 18; i++) {
      const u = i / 18;
      const px = -8 - i * (5 - j);
      const py = 4 + u * (j * 11 - 8 + 7 * Math.sin(t * 14 - 7 * u + j));
      cord(g, wine, x, y, px, py, 6 - 4 * u);
      cord(g, j === 1 ? gold : coral, x, y - 2, px, py - 2);
      x = px;
      y = py;
    }
  }
  for (let j = 5; j >= 0; j--) {
    g.save();
    g.translate(-4, -9);
    g.scale(-1, 1);
    g.rotate((wind ? -1.2 : strike ? -0.2 : -0.63 + beat * 0.39) + j * 0.12);
    put(g, feather(j), 0, 0, false, 3, 12);
    g.restore();
  }
  put(g, profile(flash), 0, 0, false, 42, 32);
  // The near wing sweeps across the mantle a half beat behind the far one.
  for (let j = 3; j >= 0; j--) {
    g.save();
    g.translate(-7, 1);
    g.scale(-0.82, 0.82);
    g.rotate((wind ? -0.66 : strike ? 0.06 : -0.18 + 0.53 * Math.sin(t * 9 - 1)) + j * 0.19);
    put(g, feather(j), 0, 0, false, 3, 12);
    g.restore();
  }
  g.save();
  g.translate(-2, 3);
  g.rotate(wind ? 1.12 : strike ? 0.29 : 0.64 + beat * 0.24);
  put(g, vesperSprite('arm', flash), 0, 0, false, 61, 47);
  g.restore();
  cord(g, milk, 12, -2, 19, -2);
  if (strike && !body) cord(g, coral, 12, -2, -29, -5);
}

// ---- the hurtbox sheet -----------------------------------------------------------------------------
// A measurement sheet for js/entities/hitboxes.js (the game never draws it): each frame is the
// union of the hittable parts over one pose bucket of vesperBucket() (js/entities/actor-poses.js),
// rasterised with the same transforms renderVesper applies (affine-raster.js: the fans rotate).
// The fit (tools/works/art/fit-hitboxes.mjs) turns the frames into the Regent's hurt rectangles.
// Each union is grown by one pixel (the browser rounds a rotated blit a pixel either way), and the
// grown ring is the kit ink, so the silhouette reads as an outlined figure in the art tools.
const span = ([lo, hi], n) => (n <= 1 || hi === lo ? [(lo + hi) / 2] : Array.from({ length: n }, (_, i) => lo + (hi - lo) * i / (n - 1)));
const steps = (range, per) => span(range, Math.max(2, Math.ceil((range[1] - range[0]) / per) + 1));
const BODY_S = { state: 'body', phase: 3, move: null };
// One hittable part of the upright Regent, posed like renderVesper (scale, turn squash, bank).
function regentPart(T, only, p) {
  const t = p.phi / 9, beat = Math.sin(t * 9 + 0.45 * Math.sin(t * 9));
  const turn = Math.min(1, Math.abs(p.bank) / 0.27);
  T.save();
  T.translate(VESPER_FRAME.x, VESPER_FRAME.y);
  T.scale(0.62, 0.62);
  T.scale(1 - turn * 0.25, 1);
  drawRegent(T, BODY_S, t, 0, beat, p.gather || 0, p.fold || 0, false, p.face || 0, p.bank, {
    only, spread: p.spread || 0, robeSway: p.robeSway || 0, armSway: () => p.armSway || 0, arm: () => p.lift || 0,
  });
  T.restore();
}
function divePart(T, p) {
  const t = p.phi / 9, beat = Math.sin(t * 9 + 0.45 * Math.sin(t * 9));
  T.save();
  T.translate(VESPER_FRAME.x, VESPER_FRAME.y);
  T.scale(0.62, 0.62);
  T.scale(1, 1.16);
  T.rotate(p.tilt);
  drawDive(T, t, false, beat, !!p.wind, !!p.strike, true);
  T.restore();
}
function bakeVesperFrame(state, i) {
  const B = vesperBucket(state, i);
  const T = affineTarget(VESPER_FRAME.w, VESPER_FRAME.h);
  const phis = B.phi ? steps(B.phi, 0.15) : [0];
  if (state.startsWith('dive')) {
    const wind = state === 'diveWind', strike = state === 'diveStrike';
    for (const tilt of steps(B.tilt, 0.03)) for (const phi of wind || strike ? [0] : phis) divePart(T, { tilt, phi, wind, strike });
    return targetCanvas(grow(T, outline));
  }
  const banks = steps(B.bank, 0.03);
  if (state.startsWith('arm')) {
    // The right arm at one angle bucket (the left arm is drawn as its mirror).
    for (const bank of banks) for (const a of steps(B.angle, 0.04)) regentPart(T, 'arm', { bank, phi: 0, lift: (0.42 - a) / 1.25 });
    return targetCanvas(grow(T, outline));
  }
  // The fold / spread / gather combinations the bucket stands for.
  const shapes = B.k
    ? steps(B.k, 0.03).map(k => { const fold = Math.max(0, 1 - k * 4); return { fold, gather: fold, spread: Math.sin(k * Math.PI) }; })
    : steps(B.fold, 0.05).map(fold => ({ fold, gather: B.gather[1] ? fold : 0, spread: 0 }));
  const gathers = [...new Set(shapes.map(sh => sh.gather))];
  const sways = r => steps([-r, r], 0.08);
  for (const bank of banks) {
    for (const phi of phis) for (const sh of shapes) regentPart(T, 'fans', { bank, phi, ...sh });
    for (const robeSway of sways(0.16)) regentPart(T, 'robe', { bank, robeSway });
    regentPart(T, 'chest', { bank });
    // The mask moves only with the beat, the facing and the gather.
    for (const face of steps([-1, 1], 0.5)) for (const phi of phis) for (const gather of gathers) regentPart(T, 'head', { bank, phi, face, gather });
    // At rest the arms only sway; in a cast they are their own frames (arm0..arm2).
    if (state === 'glide' || state === 'molt') for (const armSway of sways(0.19)) regentPart(T, 'arms', { bank, armSway });
  }
  return targetCanvas(grow(T, outline));
}
// The hittable parts of the live pose of state `s`, drawn exactly as renderVesper places them,
// around (x, y) of `g` (an affine-raster target): what the hurtbox must cover (the tests).
export function drawVesperBody(g, s, x, y, opts = ENV_OPTS) {
  if (s.state === 'dead') return;
  const { t, wind, strike, k, bank, face, beat, gather, fold, diving, turn, direction, tilt } = vesperDraw(s, opts);
  g.save();
  g.translate(x, y);
  g.scale(0.62, 0.62);
  if (diving) {
    g.scale(direction, 1.16);
    g.rotate(tilt);
    drawDive(g, t, false, beat, wind, strike, true);
  } else {
    g.scale(1 - turn * 0.25, 1);
    const spread = strike ? Math.sin(k * Math.PI) : 0;
    drawRegent(g, s, t, k, beat, gather, fold, false, face, bank, {
      only: null, spread, robeSway: Math.sin(t * 6) * 0.16,
      armSway: d => 0.19 * Math.sin(t * 5 + d), arm: d => (gather + spread) * vesperReach(s.move, face, d),
    });
  }
  g.restore();
}
const sheetFrames = new Map();
function vesperFrame(state, i) {
  const key = `${state}:${i}`;
  if (!sheetFrames.has(key)) sheetFrames.set(key, bakeVesperFrame(state, i));
  return sheetFrames.get(key);
}
// `measure`: a tools-only sheet. The game never warms it (js/works/run/run-warm.js).
sheet('vesper-regent', {
  group: 'boss', file: import.meta.url, hook: 'vesper', measure: true,
  states: { ...VESPER_STATES }, frame: vesperFrame,
  anchor: { x: VESPER_FRAME.x, y: VESPER_FRAME.y, base: 'center' },
});

// Combat hurtboxes read this same pose function (js/entities/hitboxes.js).
registerActorPose('vs_regent', (e) => vesperPose(e.boss));
