// A procession mask suspended between two stained-glass fans. The fans fold
// around a fixed shoulder pin, carrying the brass ribs and eyes with them.
import { ENV_OPTS } from '../../../env/env.js';
import { box, cord, put } from '../astra/cast.js';
import { mask, sculptLayer, compositeSculpt, B3_RAMPS } from '../astra/sculpt.js';

const ink = '#110e21', wine = '#541f39', coral = '#df6657', gold = '#ffe295';
const jade = '#95c2aa', teal = '#438587', brass = '#d69c52', milk = '#fffbd5';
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

function wing(fold) {
  return bake('wing' + fold, 76, 102, layer => {
    const x = u => 3 + Math.round(u * (1 - fold * 0.065));
    const y = (u, v) => 52 + Math.round(v + u * fold * 0.089);
    function poly(m, ...points) {
      m.poly(points.map((v, i) => i % 2 ? y(points[i - 1], v) : x(v)));
    }
    function rib(m, u, v, a, b, width) {
      m.line(x(u), y(u, v), x(a), y(a, b), width);
    }
    layer(silk, m => {
      poly(m, 0,0, 52,-5, 47,10, 41,6, 36,22, 29,15, 27,32, 20,24, 14,38, 6,14);
      for (let j = 0; j < 3; j++) rib(m, 12 + j * 10, 14 - j * 5, 10 + j * 12, 39 - j * 10, 2);
    });
    layer(glass, m => {
      poly(m, 0,0, 16,-22, 42,-34, 68,-48, 65,-29, 59,-24, 62,-19, 55,-12,
        57,-5, 46,1, 34,-2, 24,5, 13,2, 7,9);
      poly(m, 8,3, 31,1, 47,5, 35,12, 22,11, 16,21);
    });
    layer(gilt, m => {
      rib(m, 0,0, 17,-22, 3);
      rib(m, 17,-22, 42,-34, 2);
      rib(m, 42,-34, 69,-49, 2);
      for (const [u,v] of [[66,-44],[61,-21],[56,-6],[44,5],[33,13],[23,22]]) {
        rib(m, 6,0, u * 0.55, v * 0.55 - 4, 1);
        rib(m, u * 0.55,v * 0.55 - 4, u,v, 1);
        m.oval(x(u), y(u,v), 1, 2);
      }
      poly(m, 19,-10, 34,-26, 52,-32, 48,-16, 37,-9, 28,-8);
    });
    layer(B3_RAMPS.cloth, m => poly(m, 23,-11, 35,-23, 49,-29, 45,-17, 36,-11));
    layer(silk, m => m.oval(x(38), y(38,-19), 6 - fold * 0.4, 6));
    layer(gilt, m => m.oval(x(38), y(38,-19), 2, 5));
    layer(glass, m => m.oval(x(38), y(38,-19), 1, 3));
  });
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

export function drawSeed(g, o) {
  const a = Math.atan2(o.vy, o.vx), u = Math.cos(a), v = Math.sin(a);
  const c = o.owner === 'enemy' ? coral : '#88fffa';
  for (const d of [-1, 1]) {
    cord(g, c, o.x - u * 11 + v * d * 4, o.y - v * 11 - u * d * 4, o.x, o.y, 2);
  }
  for (let j = -5; j <= 5; j++) {
    const r = 5 - Math.abs(j);
    box(g, ink, o.x - r, o.y + j, r * 2 + 1, 1);
    if (r) box(g, c, o.x - r + 1, o.y + j, r * 2 - 1, 1);
  }
  star(g, o.x, o.y, 2, gold);
}

function beam(g, x, y, length, vertical, radius, hot, k) {
  const stripe = (c, offset, width, start = 0, len = length) => {
    if (vertical) box(g, c, x + offset, y + start, width, len);
    else box(g, c, x + start, y + offset, len, width);
  };
  if (hot) {
    stripe(wine, -radius, 2 * radius);
    stripe(coral, 1 - radius, 2 * radius - 2);
    stripe(gold, -3, 6);
    stripe(milk, -1, 2);
  } else {
    for (const d of [-1, 1]) stripe(coral, d * radius, 1);
    for (let i = 0; i < length; i += 12) stripe(gold, 0, 1, i, Math.min(3 + k * 8, length - i));
  }
  for (let j = 16; j < length; j += 34) {
    const u = Math.sin(j + k * tau) * (hot ? radius + 3 : radius);
    star(g, x + (vertical ? u : j), y + (vertical ? j : u), hot ? 3 : 1, gold);
  }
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

function lanes(g, s, k) {
  const { floorY: floor, left, width } = s.A;
  const hot = s.state === 'strike';
  if (s.move === 'shears' || s.move === 'rain') {
    for (const x of s.lanes) {
      if (s.move === 'shears') beam(g, x, floor - 210, 210, true, 8, hot, k);
      else if (!hot) {
        for (let i = 0; i < 210; i += 12) box(g, coral, x, floor - i, 1, 3);
        star(g, x, floor - 210, 2 + k * 4, gold);
      }
      if (!hot) orbit(g, x, floor - 2, 10, k, brass, 0.25);
    }
  } else if (s.move === 'eclipse') {
    beam(g, left, s.lineY, width, false, 6, hot, k);
  } else if (s.move === 'rush') {
    const d = Math.sign(s.end - s.from);
    const a = hot ? s.x : s.from;
    for (let i = 0; i < Math.abs(s.end - a); i += 10) {
      const x = a + i * d;
      cord(g, coral, x, floor - 2, x + d * 6, floor - 5);
    }
    if (hot) {
      for (let j = 0; j < 8; j++) {
        const y = floor - 3 - j * 5;
        cord(g, j % 2 ? gold : coral, s.x - d * (30 + j * 5), y, s.x + d * 14, y - 1);
      }
    }
    star(g, s.end, floor - 5, 4, coral);
  } else if (s.move === 'tide' && !hot) {
    for (const d of [-1, 1]) for (let j = 0; j < 6; j++) {
      const x = s.x + d * (18 + j * 13);
      cord(g, coral, x, floor - 2, x + d * 8, floor - 23);
      box(g, gold, x + d * 8, floor - 24, 2, 2);
    }
  }
}

export function renderVesper(g, world, s) {
  if (s.state === 'dead') return;
  const still = ENV_OPTS.reduceMotion, t = still ? 0 : s.time;
  const wind = s.state === 'wind', strike = s.state === 'strike';
  const dying = s.state === 'dying', molt = s.state === 'molt' || s.state === 'intro';
  const k = Math.min(1, s.t / (wind ? s.wind : strike ? s.duration : 1));
  const x = Math.round(s.x), y = Math.round(s.y);
  if (wind || (strike && s.move === 'rush')) lanes(g, s, k);
  const bank = still ? 0 : s.bank, face = s.facing;
  const beat = Math.sin(t * 9 + 0.45 * Math.sin(t * 9));
  const gather = wind ? k * k : strike ? Math.max(0, 1 - k * 4) : 0;
  const fold = dying ? 7 : molt ? Math.round(7 * (1 - k))
    : Math.round(2 + beat * 2 + gather * 3);
  const flash = s.flash > 0 && !ENV_OPTS.reduceFlashes;
  g.save();
  if (dying) g.globalAlpha *= Math.max(0, 1 - k * 1.8);
  g.translate(x, y);
  g.scale(0.62, 0.62);
  g.rotate(bank);
  drawRegent(g, s, t, k, beat, gather, fold, flash, face, bank);
  g.restore();
  if (wind && s.angles.length) {
    for (const a of s.angles) {
      const u = Math.cos(a), v = Math.sin(a);
      const r = 51 - k * 21;
      cord(g, coral, x + u * r, y + v * r, x + u * (r + 12), y + v * (r + 12));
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

function drawRegent(g, s, t, k, beat, gather, fold, flash, face, bank) {
  const wind = s.state === 'wind', strike = s.state === 'strike', dying = s.state === 'dying';
  const x = 0, y = 0;
  if (s.phase > 1) coronet(g, x, y - 22, t, s.phase);
  for (let i = 0; i < s.phase; i++) orbit(g, x, y - 22, 29 + i * 6, t * (i % 2 ? -1 : 1), i ? teal : brass);
  for (const d of [-1, 1]) {
    if (s.phase === 3) {
      for (let j = 0; j < 3; j++) {
        const r = 62 + j * 8;
        for (let i = 0; i < 38; i++) {
          const a = i / 31 + Math.sin(t * 3) * 0.1;
          const u = Math.cos(a) * r, v = Math.sin(a) * 45;
          box(g, i % 7 === 0 ? gold : j === 1 ? coral : teal, x + u * d, y - 37 + v);
        }
      }
    }
    g.save();
    g.translate(d * (9 + (dying ? k * 55 : 0)), -8);
    g.rotate(d * (0.41 * beat - 0.18 - gather * 0.42) - bank * 0.5);
    g.scale(1 - Math.max(0, face * d) * 0.21, 1);
    put(g, wing(fold), 0, 0, d < 0, 3, 52);
    g.restore();
  }

  // The train trails a turn while the mask leads it.
  g.save();
  g.rotate(bank * 0.78 + Math.sin(t * 6) * 0.16);
  put(g, vesperSprite('robe', flash), 0, 0, false, 48, 56);
  g.restore();
  const lift = gather + (strike ? Math.sin(k * Math.PI) : 0);
  for (const d of [-1, 1]) {
    g.save();
    g.translate(13 * d, -9);
    g.scale(d, 1);
    const reach = s.move === 'rush' ? d * Math.sign(s.end - s.from) : 1;
    g.rotate(0.42 + 0.19 * Math.sin(t * 5 + d) - lift * reach * 1.25);
    put(g, vesperSprite('arm', flash), 0, 0, false, 61, 47);
    if (wind || strike) star(g, 26, -5, 2 + k * 4, jade);
    if (wind && (s.move === 'shears' || s.move === 'eclipse')) {
      orbit(g, 26, -5, 7 + k * 9, d * t * 3, coral);
      orbit(g, 26, -5, 9 + k * 10, -d * t * 3, jade);
    }
    g.restore();
  }
  put(g, vesperSprite('chest', flash), 0, 0, false, 48, 56);
  g.translate(5 * face, 2 * beat + 4 * gather);
  g.rotate(-bank * 0.6 + face * 0.09);
  put(g, vesperSprite('head', flash), 0, 0, false, 48, 56);
  for (const d of [-1, 1]) {
    cord(g, gold, d * 3, -21, d * 8, -24);
    box(g, milk, d * 5, -23, 2, 2);
  }
}
