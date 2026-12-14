// Transparent, room-independent paintings. The editor and game use the same
// native resolution image, so no bitmap is needed in a room save.
import { makeCanvas } from '../../../core/art.js';
import { pen, sack, stoker, wax } from './engraving.js';
import { pool, shaft, intakeLights } from './lighting.js';
import { metal, wallFitting, truss } from './terrain.js';

function glow(label, color, w, h, strength) {
  return { label, light: true, color, w, h, draw: (p, c) => pool(p, c, w / 2, h / 2, w / 2 - 1, h / 2 - 1, strength) };
}

function beam(label, color, w, h, dx, width, spread) {
  return { label, light: true, color, w, h, draw(p, c) {
    const x = (w - width - dx) / 2;
    shaft(p, c, x, 0, width, dx, h, spread);
    pool(p, c, x + width / 2 + dx, h - 18, width / 2 + spread, 17, 19);
    pool(p, c, x + width / 2, 17, width * .7, 33, 23);
  } };
}

function fitting(label, id, kind) {
  return { label, light: false, w: 37, h: 58, draw: p => wallFitting(p, 18, 0, metal[id], kind) };
}

function wash(label, id, w, h) {
  return { label, light: true, w, h, draw: intakeLights[id] };
}

export const EFFECTS = {
  dawn: beam('Daybreak', '#ffe5ad', 144, 164, -66, 24, 22),
  skylight: beam('Shaft light', '#a3dde7', 142, 244, 38, 36, 30),
  furnace: beam('Foundry', '#ffab5e', 128, 144, -52, 24, 20),
  chapel: beam('Chapel', '#ffcc80', 92, 126, 0, 16, 27),
  candle: glow('Candle', '#ffae4c', 76, 60, 45),
  cradle: glow('Cradle', '#65ece9', 120, 158, 34),
  embers: glow('Embers', '#f84e3a', 186, 98, 29),
  shade: glow('Deep shade', '#05051b', 192, 192, 67),
  wakeWash: wash('Wake Cradle', 'A1', 480, 272),
  lineWash: wash('Sorting Floor', 'A2', 960, 272),
  shaftWash: wash('Split Shaft', 'A3', 480, 544),
  keeperWash: wash('Keeper', 'A4', 480, 272),
  shroud: fitting('Shroud', 'A1', 'shroud'),
  grille: fitting('Grille', 'A2', 'barred'),
  mouth: fitting('Jaw drain', 'A2', 'mouth'),
  winch: fitting('Winch', 'A3', 'winch'),
  seal: fitting('Seal', 'A4', 'seal'),
  stoker: { label: 'Stoker', light: false, w: 90, h: 82, draw: p => stoker(p, 52, 80) },
  burden: { label: 'Burden', light: false, w: 30, h: 121, draw: p => sack(p, 12, 70, 1, wax) },
  brace: { label: 'Brace', light: false, w: 96, h: 22, draw: p => truss(p, 0, 0, 96, 22, metal.A3) },
};

const cache = new Map();
export function effectCanvas(it) {
  if (typeof it?.effect !== 'string' || !Object.hasOwn(EFFECTS, it.effect)) return null;
  const spec = EFFECTS[it.effect];
  const tint = spec.color && /^#[0-9a-f]{6}$/i.test(it.tint) ? it.tint : spec.color;
  const key = it.effect + (tint || '');
  if (cache.has(key)) return cache.get(key);
  const canvas = makeCanvas(spec.w, spec.h);
  spec.draw(pen(canvas.getContext('2d')), tint);
  // Bound the number of temporary swatches created while picking a colour.
  if (cache.size >= 64) cache.delete(cache.keys().next().value);
  cache.set(key, canvas);
  return canvas;
}
