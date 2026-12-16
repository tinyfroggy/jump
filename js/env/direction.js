// Art directions (M4 concept competition). The three candidates share one modular sprite kit and
// differ in colour treatment, lighting, atmosphere and decoration density, so each is a real,
// in-engine look. The selected direction is the default; the others stay available to developers
// with ?artdir=A|B|C for comparison (never saved).
import { ZONE_PALETTES } from './palettes.js';

// Vignette strengths (owner-approved lighting pass, 2026-12-15): lowered from 0.32/0.22/0.40
// because the old circular gradient put ~2/3 of the strength on the left/right edge midpoints,
// where doors, incoming foes and floor hazards are. With the elliptical shape in env.js these
// give (default A) ~0.06 alpha at edge midpoints and ~0.22 at corners: the framing stays in
// the corners, the edges stay readable. Pinned in tests/works/view/lighting-vignette.test.mjs.
export const DIRECTIONS = {
  A: {
    id: 'A', name: 'Ember Gothic',
    pitch: 'Cold stone in shadow, warm forge light in pools. Rich, layered, a lived-in ruin.',
    sat: 1, contrast: 1, warm: 0, fog: 0.34, lightGain: 1, density: 1, vignette: 0.25, shafts: 0.5, farDim: 0.5, midDim: 0.25,
  },
  B: {
    id: 'B', name: 'Ashen Restraint',
    pitch: 'Near-monochrome ash and iron; one accent light per zone. Quiet, severe, maximum readability.',
    sat: 0.42, contrast: 0.9, warm: 0, fog: 0.46, lightGain: 0.55, density: 0.6, vignette: 0.17, shafts: 0, farDim: 0.62, midDim: 0.35,
  },
  C: {
    id: 'C', name: 'Stained Liturgy',
    pitch: 'Saturated zone colour, coloured light shafts and stained glass. Theatrical, a cathedral-foundry.',
    sat: 1.35, contrast: 1.08, warm: 0.06, fog: 0.26, lightGain: 1.35, density: 1.2, vignette: 0.31, shafts: 1, farDim: 0.42, midDim: 0.2,
  },
};
export const DEFAULT_DIRECTION = 'A';
let current = DEFAULT_DIRECTION;
export const direction = () => DIRECTIONS[current];
export function setDirection(id) {
  if (Object.hasOwn(DIRECTIONS, id)) current = id;
  return DIRECTIONS[current];
}

// --- colour helpers ---------------------------------------------------------------------------
export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

function treat(hex, d) {
  let [r, g, b] = hexToRgb(hex);
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  r = l + (r - l) * d.sat; g = l + (g - l) * d.sat; b = l + (b - l) * d.sat;
  r = 128 + (r - 128) * d.contrast; g = 128 + (g - 128) * d.contrast; b = 128 + (b - 128) * d.contrast;
  if (d.warm) { r += 255 * d.warm * 0.5; b -= 255 * d.warm * 0.5; }
  return rgbToHex([r, g, b]);
}

// The zone palette as treated by a direction (memoised).
const memo = new Map();
export function zonePalette(zone, dir = direction()) {
  const key = `${dir.id}:${zone}`;
  if (memo.has(key)) return memo.get(key);
  const base = ZONE_PALETTES[zone] || ZONE_PALETTES.gate;
  const t = h => treat(h, dir);
  const p = { ramp: base.ramp.map(t) };
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f', 'k']) p[k] = k === 'e' || k === 'f' ? treat(base[k], { ...dir, sat: Math.max(1, dir.sat), contrast: 1 }) : t(base[k]);
  memo.set(key, p);
  return p;
}
