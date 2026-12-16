// THE TOLLING WALK's machinery (B14, PROPS.trap; the rules are js/works/world/traps.js).
//  metronome — a wall metronome; its swing is the beat the spike rows rise on
//  spike     — a spike row segment rising in 5 steps (0 = slots only, 4 = full and hot)
//  lantern   — a swinging lantern; the glass panes are solid only inside its light
//  glass / glassoff — a lit (solid) glass pane, and its unlit ghost outline
//  bell      — the Gravity Bell: strike it and up becomes down
// Frames bake once, on the first frame the room is drawn (they are small).
import { PROPS, sheet } from '../actors.js';
import { put } from './kit.js';
import { px, bake, ink, IRON, BRASS, WOOD, NIGHT, FIRE, VIOL, gold, milk, fire, ice } from './kit2.js';
import { TILE } from '../../../config.js';
import { TRAP_RULES, bandHeight, metronomeAngle, lanternPos } from '../../world/traps.js';
import { ENV_OPTS } from '../../../env/env.js';
import { wrapIndex } from '../../../core/frames.js';

const GLASS = ['#1b2c3a', '#2c4a5c', '#4f7d8c', '#8fc3c6', '#d9f4ee'];
const BRONZE = ['#1e1222', '#3b2230', '#6a3c34', '#9c6438', '#cf9a4c', '#f6d98e'];
const SPIRIT = ['#2a1240', '#4f2a7a', '#8a5ad0', '#c7a6ff', '#f3eaff'];

const SIZE = { metro: [72, 84], spike: [16, 20], lantern: [20, 32], glass: [40, 10], glassoff: [40, 10], bell: [84, 76] };
const N = { metro: 9, spike: 5, lantern: 8, glass: 1, glassoff: 1, bell: 9 };
const METRO_PIVOT = [36, 70], BELL_PIVOT = [42, 6];
const metroAngle = k => -0.55 + k * (1.1 / 8);
const bellAngle = k => -0.4 + k * (0.8 / 8);

function metro(k) {
  const a = metroAngle(k), [pX, pY] = METRO_PIVOT;
  return px(72, 84, b => {
    // the case: a tall wooden pyramid with a sunken brass face
    b.part(t => {
      t.spoly([20, 82, 52, 82, 42, 12, 30, 12], WOOD, { dither: 0.4 });
      t.spoly([25, 74, 47, 74, 40, 22, 32, 22], NIGHT, { bias: -0.15 });
      for (let y = 26; y < 72; y += 5) { const w = 1 + ((y / 5) % 2); t.rect(36 - w, y, w * 2, 1, BRASS[3]); }
      t.line(31, 22, 25, 74, WOOD[4]);
    });
    b.part(t => { t.spoly([16, 76, 56, 76, 58, 83, 14, 83], BRASS); t.rect(18, 77, 36, 1, BRASS[5]); });
    b.part(t => { t.ball(36, 10, 4, BRASS); t.glint(35, 8, milk); });
    // the arm, pivoting at the base; a brass weight with an eye rides on it
    const L = 60, ux = Math.sin(a), uy = -Math.cos(a), at = s => [pX + ux * L * s, pY + uy * L * s];
    const [tx, ty] = at(1), [wx, wy] = at(0.62);
    b.part(t => t.tube(pX, pY, tx, ty, 1.6, 1.0, IRON));
    b.part(t => {
      const nx = -uy, ny = ux, h = 6, w0 = 7, w1 = 5;
      t.spoly([wx - nx * w0 - ux * h, wy - ny * w0 - uy * h, wx + nx * w0 - ux * h, wy + ny * w0 - uy * h, wx + nx * w1 + ux * h, wy + ny * w1 + uy * h, wx - nx * w1 + ux * h, wy - ny * w1 + uy * h], BRASS);
    });
    b.part(t => { t.soval(wx, wy, 3, 2.4, ['#c2b6b4', '#e8e0d6', '#fffdf6']); t.set(wx + Math.sign(a || 1), wy, ink); t.set(wx + Math.sign(a || 1), wy - 1, fire); });
    b.part(t => { t.ball(tx, ty, 2.4, FIRE); t.glint(tx - 1, ty - 1, milk); });
    b.part(t => { t.ball(pX, pY, 3, IRON); t.set(pX, pY, gold); });
  });
}

function spike(k) {
  const h = [0, 4, 8, 12, 15][k];
  return px(16, 20, b => {
    b.part(t => { t.spoly([0, 16, 15, 16, 15, 19, 0, 19], IRON); t.set(2, 17, IRON[5]).set(13, 17, IRON[5]); });
    if (h === 0) { b.rect(2, 16, 4, 1, ink).rect(10, 16, 4, 1, ink); return; }
    for (const x0 of [0, 8]) b.part(t => {
      t.spoly([x0, 16, x0 + 8, 16, x0 + 4, 16 - h], IRON, { dither: 0.3 });
      if (k >= 3) { t.set(x0 + 4, 16 - h, k === 4 ? milk : FIRE[4]).set(x0 + 4, 17 - h, FIRE[3]).set(x0 + 3, 18 - h, FIRE[2]).set(x0 + 5, 18 - h, FIRE[2]); }
      t.line(x0 + 3, 15, x0 + 4, 17 - h, IRON[4]);
    });
  });
}

function lantern(k) {
  const fl = [0, 1, 0, -1, 1, 0, -1, 0][k];
  return px(20, 32, b => {
    b.part(t => { t.oval(10, 3, 3, 3, BRASS[4], true); t.set(10, 0, BRASS[5]); });
    b.part(t => { t.spoly([4, 9, 16, 9, 13, 5, 7, 5], BRASS); t.rect(7, 6, 6, 1, BRASS[5]); });
    b.part(t => {
      t.spoly([4, 10, 16, 10, 16, 25, 4, 25], GLASS, { bias: 0.15, flat: 0.5 });
      // the flame: a tall fire drop that leans with the swing
      t.soval(10 + fl * 0.5, 18, 3, 5 + (k % 2), FIRE, { bias: 0.25 });
      t.soval(10 + fl * 0.5, 19, 1.5, 2.5, ['#ffca42', '#fffbd5'], { bias: 0.3 });
      for (const x of [4, 10, 16]) t.line(x, 10, x, 25, BRASS[2]);
      t.line(5, 11, 5, 16, GLASS[4]);
    });
    b.part(t => { t.spoly([3, 25, 17, 25, 15, 29, 5, 29], BRASS); t.ball(10, 30, 1.5, BRASS); });
  });
}

function glass(off) {
  return px(40, 10, b => {
    if (off) { // the pane outside the light: only a faint dashed edge
      for (let x = 2; x < 38; x += 3) { b.set(x, 2, GLASS[2]); b.set(x + 1, 7, GLASS[1]); }
      b.line(1, 3, 1, 6, GLASS[2]).line(38, 3, 38, 6, GLASS[2]);
      return;
    }
    b.part(t => {
      t.spoly([1, 2, 38, 2, 38, 7, 1, 7], GLASS, { bias: 0.2, flat: 0.4 });
      t.line(3, 3, 22, 3, GLASS[4]).line(26, 3, 30, 3, milk);
      t.line(12, 5, 15, 4, GLASS[3]).line(15, 4, 17, 6, GLASS[3]);
    });
    b.part(t => { t.spoly([0, 1, 4, 1, 4, 8, 0, 8], BRASS); t.spoly([35, 1, 39, 1, 39, 8, 35, 8], BRASS); t.set(2, 4, gold).set(37, 4, gold); });
  });
}

function bell(k) {
  const a = bellAngle(k), [pX, pY] = BELL_PIVOT, ca = Math.cos(a), sa = Math.sin(a);
  const R = (x, y) => [pX + x * ca - y * sa, pY + x * sa + y * ca];
  const P = pts => pts.flatMap(([x, y]) => R(x, y));
  return px(84, 76, b => {
    b.part(t => { const [x0, y0] = R(0, -2), [x1, y1] = R(0, 6); t.tube(x0, y0, x1, y1, 2.5, 3, IRON); });
    // the bronze body: crown, waist, flared lip
    const body = [[-7, 6], [7, 6], [12, 10], [14, 18], [15, 32], [20, 44], [25, 50], [25, 53], [-25, 53], [-25, 50], [-20, 44], [-15, 32], [-14, 18], [-12, 10]];
    b.part(t => {
      t.spoly(P(body), BRONZE, { dither: 0.45 });
      // bands
      for (const [y, w, c] of [[14, 13, BRONZE[5]], [40, 18, BRONZE[4]], [48, 23, BRONZE[5]]]) for (let x = -w; x <= w; x += 0.5) { const [bx, by] = R(x, y); t.over(bx, by, c); }
      // an engraved closed eye on the waist
      for (let x = -6; x <= 6; x++) { const [ex, ey] = R(x, 27 + Math.round((x * x) / 12)); t.set(ex, ey, BRONZE[0]); }
      for (const x of [-4, 0, 4]) { const [ex, ey] = R(x, 29 + (x === 0 ? 1 : 0)), [fx, fy] = R(x * 1.2, 32); t.line(Math.round(ex), Math.round(ey), Math.round(fx), Math.round(fy), BRONZE[1]); }
    });
    // the crack: a jagged seam that leaks spirit light
    b.part(t => {
      const cr = [[6, 9], [3, 16], [8, 22], [4, 30], [10, 38], [7, 46], [12, 52]];
      for (let j = 0; j + 1 < cr.length; j++) { const [x0, y0] = R(...cr[j]), [x1, y1] = R(...cr[j + 1]); for (let u = 0; u <= 1; u += 0.05) t.set(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, j % 2 ? SPIRIT[3] : SPIRIT[4]); }
    }, SPIRIT[1]);
    // the clapper hangs out of the mouth
    b.part(t => { const [x0, y0] = R(0, 40), [x1, y1] = R(0, 56); t.line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), IRON[3]); t.ball(x1, y1, 3, IRON); });
  });
}

function trapFrame(kind, k) {
  switch (kind) {
    case 'metro': return metro(k);
    case 'spike': return spike(k);
    case 'lantern': return lantern(k);
    case 'glass': return glass(false);
    case 'glassoff': return glass(true);
    case 'bell': return bell(k);
  }
}

let F = null;
function frames() {
  if (F) return F;
  F = {};
  for (const kind of Object.keys(SIZE)) F[kind] = Array.from({ length: N[kind] }, (_, k) => bake(trapFrame(kind, k).outline(ink)));
  return F;
}
const nearest = (n, a, lo, hi) => Math.max(0, Math.min(n - 1, Math.round((a - lo) / (hi - lo) * (n - 1))));
const spikeStep = h => (h <= 0 ? 0 : h <= 4 ? 1 : h <= 8 ? 2 : h <= 12 ? 3 : 4);

function lightCone(g, l, t, calm) {
  const p = lanternPos(l, t), R = TRAP_RULES.lantern, len = 150;
  const a0 = p.a - R.cone, a1 = p.a + R.cone;
  // Gradient-less contexts (the Node test harness's stub ctx) hand back undefined:
  // skip the cone there, like drawVignette does (R5-5).
  const grd = g.createRadialGradient && g.createRadialGradient(p.x, p.y + 4, 4, p.x, p.y + 4, len);
  if (!grd || !grd.addColorStop) return;
  grd.addColorStop(0, 'rgba(255,202,66,0.34)');
  grd.addColorStop(1, 'rgba(255,202,66,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(p.x, p.y + 4);
  g.lineTo(p.x + Math.sin(a0) * len, p.y + 4 + Math.cos(a0) * len);
  g.lineTo(p.x + Math.sin(a1) * len, p.y + 4 + Math.cos(a1) * len);
  g.closePath();
  g.fill();
  void calm;
}

PROPS.trap = (g, world, tr, t) => {
  if (!tr || typeof document === 'undefined') return false;
  const fr = frames(), T = tr.t, calm = !!ENV_OPTS.reduceFlashes;
  for (const s of tr.list) {
    if (s.kind === 'metronome') {
      const k = nearest(N.metro, metronomeAngle(T), -0.55, 0.55);
      put(g, fr.metro[k], s.x, s.r * TILE, false, METRO_PIVOT[0], SIZE.metro[1]);
      s.bands.forEach(([c0, c1], j) => {
        const st = spikeStep(bandHeight(s, j, T)), y1 = (s.row + 1) * TILE;
        for (let c = c0; c <= c1; c++) g.drawImage(fr.spike[st], c * TILE, y1 - 16);
      });
    }
    if (s.kind === 'lantern') {
      const p = lanternPos(s, T);
      lightCone(g, s, T, calm);
      for (const pn of s.panes) {
        const x = (pn.c0 + pn.c1 + 1) / 2 * TILE - 20, y = pn.r * TILE - 1;
        g.drawImage(pn.on ? fr.glass[0] : fr.glassoff[0], Math.round(x), y);
      }
      g.strokeStyle = BRASS[1];
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(s.x + 0.5, s.y); g.lineTo(p.x + 0.5, p.y); g.stroke();
      g.fillStyle = BRASS[3];
      g.fillRect(Math.round(s.x) - 2, s.y - 1, 5, 3);
      put(g, fr.lantern[wrapIndex(T * 8, N.lantern)], p.x, p.y, false, 10, 0);
    }
    if (s.kind === 'bell') {
      // the chain from the ceiling, then the bell; it swings when it tolls
      const top = Math.floor(s.y / TILE) * TILE;
      let ty = top;
      for (let r = s.y - 1; r > 0 && !world.level.solid[Math.floor(r / TILE) * world.level.cols + Math.floor(s.x / TILE)]; r--) ty = r;
      g.fillStyle = IRON[2];
      for (let y = ty; y < s.y; y += 3) g.fillRect(Math.round(s.x) - 1, y, 2, 2);
      const sw = s.swingT < 1.2 ? Math.sin(s.swingT * 9) * 0.4 * (1 - s.swingT / 1.2) : 0;
      const k = nearest(N.bell, sw, -0.4, 0.4);
      const rung = tr.flip && tr.flip.bell === s;
      if (rung && !calm) { g.fillStyle = 'rgba(199,166,255,0.18)'; g.beginPath(); g.arc(s.x, s.y + 30, 34 + Math.sin(T * 12) * 3, 0, Math.PI * 2); g.fill(); }
      put(g, fr.bell[k], s.x, s.y - BELL_PIVOT[1], false, BELL_PIVOT[0], 0);
    }
  }
  return true;
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('traps', { group: 'trap', file: import.meta.url, hook: 'trap', states: { ...N }, frame: (s, i) => frames()[s][i] });
