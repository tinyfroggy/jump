// The appeals desk. Two clerks read the same eye, each turning the other one's
// pages. Their filing hands unfold with the binding and finally let go.
import { BOSSES, FRAMES, lazyFrames, lazyProp, sheet, listSheet, span } from '../actors.js';
import { REG, curtainBeams, scanGap, bandOf } from '../../bosses/registrar.js';
import { ENV_OPTS } from '../../../env/env.js';
import { blinkOn } from '../../../core/flash.js';
import { wrapIndex, clampIndex } from '../../../core/frames.js';
import { P, paint, paintPad, flashed, put, box, cord, brackets, ink, fire, milk, ice } from '../astra/cast.js';

const R = { wings: [], core: {}, faces: null };
function wing(phase, flex) {
  return paint(80, 90, b => {
    const reach = [0, 41, 55, 68][phase], lift = [0, 13, 23, 31][phase] + flex * 2;
    // Each sheet is sewn through the previous one. Exposed quills in the last phase.
    for (let i = 0; i < 6; i++) {
      const x = reach - i * 3, y = 51 - lift + i * (phase + 5);
      b.poly([3, 49, x - 6, y, x + 2, y - 3, x - 2, y + 10, 4, 68], P.d);
      b.poly([5, 49, x - 1, y, x - 5, y + 9, 5, 66], phase === 3 ? P.v : P.o);
      b.line(8, 50 + i * 2, x, y, phase === 3 ? P.p : P.q, 2);
      b.line(9, 52 + i * 2, x - 2, y + 3, phase === 3 ? P.u : P.e);
      for (let j = 5; j < 16; j += 4) {
        const h = y + Math.round((50 + i * 2 - y) * j / (x - 8));
        b.line(x - j, h, x - j - 1, h + 2, P.n);
      }
      if (phase === 3) b.line(x - 3, y + 2, x + 4 - i % 2 * 4, y - 4, P.a);
    }
    // Forearm, radius, ulna, then a splayed hand clamping the leaves.
    const wrist = reach - 13, v = 48 - phase * 2 + flex;
    b.line(5, 65, wrist, v, P.x, 10).line(6, 65, wrist, v, P.v, 8);
    b.line(6, 63, wrist, v - 2, P.p, 3).line(7, 67, wrist, v + 2, P.a, 2);
    b.oval(wrist, v, 6, 7, P.r).oval(wrist + 1, v - 2, 5, 5, P.p);
    for (let j = 0; j < 4; j++) {
      const x = wrist - 5 + j * 4, y = v - 10 - [0, 4, 5, 1][j] - phase * 2;
      const bend = x + j * 2 - 2 + flex;
      b.line(x, v - 3, bend, y, P.x, 4).line(x, v - 3, bend, y, P.p, 2);
      b.line(bend, y, bend + 3, y + (phase === 3 ? -4 : 2), P.a, 2);
      b.rect(bend, y, 2, 2, P.w);
    }
    b.line(wrist - 4, v, wrist - 10, v - 6, P.a, 3).outline().underside();
  });
}

function clerk(old) {
  return paint(24, 38, b => {
    b.stamp(2, 2, [
      '....bbbbbbbb...', '..bclllllllllb.', '.bcbbbbbbbbbbbc', '.bsxxxsssssssxk',
      'bsxppaaaaaaaprx', 'sxrpawwwwwaaapr', 'sxrpaaaaappppar', 'sxrvvppprrvvvpa',
      'sxvaxxxxvxxxxxa', 'kxrpxxbxxwwxxxa', 'kxpvxvvrxvxxrap', 'kxrpvrraarpvrapa',
      'kxvprrpaaprrpaaww', 'kxvprpapprrpaxxx', '.xrvpaapvrvppra', '..xrvppvvxxwwww',
      '...xrprvxxxxxxx', '....xrprvxvprpa', '.....xprrpppaa', '.....xrvpaapx',
    ]);
    if (old) {
      b.line(5, 6, 8, 16, P.l, 2).line(8, 16, 12, 24, P.c, 3);
      b.rect(10, 10, 8, 5, P.b).rect(11, 11, 6, 3, P.x).rect(14, 11, 2, 2, P.w);
    }
    for (let i = 0; i < 3; i++) {
      b.line(7 + 4 * i, 20, 4 + i * 5, 33 - i * 3, P.v, 3);
      b.line(7 + 4 * i, 20, 4 + i * 5, 33 - i * 3, P.p);
    }
    return b.outline();
  });
}

function seal(mode) {
  return paintPad(44, 50, { left: 2, right: 2 }, b => {
    b.oval(22, 24, 20, 22, P.k).oval(22, 24, 18, 20, P.o).oval(22, 24, 16, 18, P.x);
    for (let j = 0; j < 16; j++) {
      const a = j * Math.PI / 8;
      b.rect(21 + 18 * Math.cos(a), 23 + 20 * Math.sin(a), 2, 2, P.q);
    }
    b.oval(22, 24, 15, 16, P.v).oval(21, 22, 13, 14, P.r);
    const open = mode === 'open', hot = mode === 'hot', shut = mode === 'shut';
    for (let i = 0; i < 4; i++) {
      const y = 11 + i * 3;
      b.line(11, y + 3, 20, y, P.p, 2).line(20, y, 32, y + 2, P.a);
      b.line(12, 46 - y, 30, 49 - y, P.u, 2);
    }
    const h = shut ? 1 : hot ? 10 : open ? 14 : 6;
    b.oval(22, 24, 15, h + 2, P.d).oval(22, 24, 13, h, hot ? fire : open ? ice : P.w);
    if (!shut) {
      b.oval(22, 24, open ? 10 : 6, h, P.x);
      if (open) {
        b.oval(22, 25, 7, 10, P.u).oval(21, 22, 5, 7, P.r);
        b.line(18, 17, 24, 31, P.p, 2).line(25, 19, 21, 23, P.a, 2);
        b.rect(18, 18, 3, 2, milk);
      } else {
        b.oval(22, 25, 3, h - 2, hot ? fire : P.o).rect(21, 21, 2, 7, P.d);
        b.rect(18, 20, 3, 2, milk);
        b.set(24, 27, P.q);
      }
    } else for (let x = 11; x < 35; x += 5) b.line(x, 21, x - 2, 27, P.q);
    b.outline().underside();
  });
}

function mask(i, returned) {
  return paint(18, 18, b => {
    b.stamp(5, 2, [
      '..lllllll.', '.lqqqqqqqc', 'lqwwwwwwqq', 'cqqeqqeeeq', 'bqxxxxxxxe',
      'bexffxffxe', 'bexffxffxe', '.beeeqeee.', '.beqxxxqq.', '..beqxqe..', '...bqqq...',
    ], { ...P, f: returned ? ice : fire });
    b.rect(9, 10, 3, 1 + i % 3, P.x);
    for (let j = 0; j < 3; j++) b.line(6, 6 + j * 3, 1 + j, 5 + j * 4 + [0, 1, 0, -1][i], returned ? ice : P.r);
    if (returned) {
      b.rect(7, 7, 7, 2, P.x);
      b.line(7, 7, 9, 9, ice).line(9, 9, 13, 5, ice);
      b.rect(9, 11, 4, 1, P.q);
    }
    b.outline();
  });
}

// Every art plate bakes on first use (R-PLAY-1/R-PLAY-2): a boss entry / Play-test only paints the
// wing, core and face frame it draws, and warmSheet('registrar') still bakes the full sheet in
// idle time. No onInit pre-bake runs on the first Works frame.
for (let p = 1; p <= 3; p++) R.wings[p] = lazyFrames(3, idx => wing(p, [-1, 0, 1][idx]).canvas());
for (const mode of ['shut', 'look', 'hot', 'open']) lazyProp(R.core, mode, () => seal(mode).canvas());
lazyProp(R.core, 'dead', () => seal('shut').map(c => {
  if (c === P.x || c === P.d) return c;
  if (c === P.q || c === P.a) return P.c;
  return c === P.p || c === P.w ? P.b : P.s;
}).canvas());
lazyProp(R.core, 'flash', () => flashed(seal('look')).canvas());
R.faces = lazyFrames(2, old => clerk(old).canvas());
FRAMES.wk_reg_face = lazyFrames(4, i => mask(i, false).canvas());
FRAMES.wk_reg_face_returned = lazyFrames(4, i => mask(i, true).canvas());

function drawCore(g, st, t) {
  const x = Math.round(st.cx), y = Math.min(Math.round(st.cy), st.A.floorY - 25);
  const s = st.state, p = st.phase, fallen = s === 'dead' || s === 'dying';
  const hot = s.endsWith('_tele') || ['faces_fire', 'curtain_on', 'tier_crush', 'tier_sweep', 'scan_go'].includes(s);
  const open = st.open && (st.windowDmg ?? 0) < REG.windowCap;
  const flex = ENV_OPTS.reduceMotion ? 1 : clampIndex(Math.round(1 + Math.sin(t * (hot ? 8 : 3))), 3);
  const spread = s === 'transition' && !ENV_OPTS.reduceMotion ? Math.round(8 * Math.sin(st.t * Math.PI / REG.transition)) : 0;
  for (const side of [-1, 1]) {
    const h = x + side * (21 + spread), crown = y - 33 - (p - 1) * 2;
    if (!fallen) {
      box(g, ink, h - 2, st.ceilY, 5, crown - st.ceilY + 6);
      box(g, P.b, h - 1, st.ceilY, 2, crown - st.ceilY + 6);
      for (let j = crown; j > st.ceilY; j -= 11) box(g, P.o, h - 2, j, 5, 3);
    }
    if (!fallen || (s === 'dying' && st.t < .65)) {
      // Leave the actual planks visible through the non-colliding folios.
      g.save();
      g.beginPath();
      g.rect(x - 90, y - 56, 180, 100);
      for (const level of st.levels) for (const span of level.spans) {
        if (span.y >= y - 52 && span.y < y + 36) g.rect(span.x0, span.y, span.x1 - span.x0, 4);
      }
      g.clip('evenodd');
      if (fallen) g.globalAlpha *= Math.max(0, 1 - st.t / .65);
      const leaf = p === 2 && side < 0 ? 1 : p;
      put(g, R.wings[leaf][flex], x + side * spread, y, side < 0, 0, 54);
      g.restore();
      g.save();
      if (fallen) g.globalAlpha *= Math.max(0, 1 - st.t / .65);
      put(g, R.faces[side > 0 ? 1 : 0], h, crown + flex + 1, side > 0, 11, 0);
      g.restore();
    }
  }
  const mode = s === 'dead' ? 'dead' : fallen || s === 'dormant' ? 'shut' : open ? 'open' : hot ? 'hot' : 'look';
  put(g, R.core[st.flash > 0 && !ENV_OPTS.reduceFlashes ? 'flash' : mode], x, y, false, 24, 24);
}

// --- telegraphs and beams (geometry and timing from boss-registrar.js) ---------------------------
const rgba = (c, a) => `rgba(${c},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const FIRE = '255,76,38', MILK = '255,251,213', ICE = '136,255,250', INK = '23,25,49';

// A burning beam: fire edges, ember body, a milk core and scan rows running down (8 fps).
function beam(g, x, y, w, h, t) {
  if (h <= 0) return;
  const fr = ENV_OPTS.reduceFlashes || ENV_OPTS.reduceMotion ? 0 : wrapIndex(t * 8, 2);
  box(g, fire, x, y, w, h);
  box(g, P.h, x + 1, y, w - 2, h);
  const cw = w >= 16 ? 6 : 2;
  box(g, milk, x + Math.floor((w - cw) / 2), y, cw, h);
  g.fillStyle = milk;
  for (let yy = y + fr * 2; yy < y + h; yy += 4) g.fillRect(x + 1, yy, w - 2, 1);
}

BOSSES.registrar = (g, world, st, t) => {
  if (!R.core.look || !st || !st.A) return false;
  t = world.t || t || 0;
  const A = st.A, ph = st.phase - 1, calm = !!ENV_OPTS.reduceFlashes;
  const blink = hz => blinkOn(t, Math.min(5, hz));
  drawCore(g, st, t);
  if (st.flash > 0 && calm) brackets(g, Math.round(st.cx), Math.round(st.cy), 18, 17, milk, 4);
  // CURTAIN: dashed warning edges that brighten, then the beams burn (and fade)
  if (st.state === 'curtain_tele' || st.state === 'curtain_on' || st.state === 'curtain_fade') {
    for (const x of curtainBeams(st)) {
      const x0 = Math.round(x - REG.curtain.beamW / 2), bw = REG.curtain.beamW;
      if (st.state === 'curtain_tele') {
        const k = Math.min(1, st.t / REG.curtain.tele[ph]);
        g.fillStyle = rgba(FIRE, 0.04 + 0.1 * k);
        g.fillRect(x0, st.ceilY, bw, A.floorY - st.ceilY);
        g.fillStyle = rgba(FIRE, .7 + .3 * k);
        for (let y = st.ceilY; y < A.floorY; y += 7) { const h = Math.min(A.floorY - y, 3 + Math.round(k * 3)); g.fillRect(x0, y, 2, h); g.fillRect(x0 + bw - 2, y, 2, h); }
        g.fillRect(x0, A.floorY - 2, bw, 2);
      } else {
        g.globalAlpha = st.state === 'curtain_fade' ? .32 * Math.max(0, 1 - st.t / REG.curtain.fade) : 1;
        beam(g, x0, st.ceilY, bw, A.floorY - st.ceilY, t);
        g.globalAlpha = 1;
      }
    }
  }
  // SCAN: the safe tier glows (ice/milk: yours), its gap band is lit faintly; the beam waits
  // dim at the wall, then crosses with its gap.
  if ((st.state === 'scan_tele' || st.state === 'scan_go') && st.safe !== null && st.levels[st.safe]) {
    const L = st.levels[st.safe], gap = scanGap(L);
    g.fillStyle = blink(4) ? rgba(MILK, 0.85) : rgba(ICE, 0.75);
    for (const s of L.spans) g.fillRect(s.x0, s.y - 2, s.x1 - s.x0, 2);
    g.fillStyle = rgba(ICE, 0.1);
    g.fillRect(A.left, gap.y0, A.width, gap.y1 - gap.y0);
    const x0 = Math.round(st.beamX - REG.scan.w / 2);
    g.globalAlpha = st.state === 'scan_tele' ? (blink(8) ? 0.55 : 0.3) : 1;
    beam(g, x0, st.ceilY, REG.scan.w, gap.y0 - st.ceilY, t);
    beam(g, x0, gap.y1, REG.scan.w, A.floorY - gap.y1, t);
    g.globalAlpha = 1;
  }
  // TIER: the marked tier's band burns; a toothed press comes down, or a bar sweeps along it
  if (st.mark && (st.state === 'tier_tele' || st.state === 'tier_crush' || st.state === 'tier_sweep')) {
    const L = st.mark, b = bandOf(L);
    const k = st.state === 'tier_tele' ? Math.min(1, st.t / REG.tier.tele[ph]) : 1;
    g.fillStyle = rgba(FIRE, blink(10) ? 0.16 + 0.2 * k : 0.08 + 0.1 * k);
    g.fillRect(A.left, b.y0, A.width, b.y1 - b.y0);
    g.fillStyle = blink(12) ? rgba(FIRE, 0.95) : rgba(MILK, 0.85);
    for (const s of L.spans) g.fillRect(s.x0, s.y - 2, s.x1 - s.x0, 2);
    if (st.state === 'tier_tele' && st.tierKind === 'crush') press(g, A, Math.round(b.y0 - 20 * (1 - k) - 6), 0.3 + 0.5 * k);
    if (st.state === 'tier_tele' && st.tierKind === 'sweep') {
      const d = st.beamDir || 1;
      for (let x = A.left + 8; x < A.right - 6; x += 28) {
        const mid = (b.y0 + b.y1) / 2;
        cord(g, milk, x - 4 * d, mid - 4, x, mid, 2);
        cord(g, milk, x - 4 * d, mid + 4, x, mid, 2);
      }
    }
    if (st.state === 'tier_crush') {
      g.fillStyle = rgba(INK, 0.9);
      g.fillRect(A.left, b.y0, A.width, b.y1 - b.y0);
      press(g, A, b.y0 - 6, 1);
      box(g, fire, A.left, b.y1 - 2, A.width, 2);
    }
    if (st.state === 'tier_sweep') beam(g, Math.round(st.beamX - REG.tier.sweepW / 2), b.y0, REG.tier.sweepW, b.y1 - b.y0, t);
  }

  // FACES: brackets close in on the core while the faces are readied
  if (st.state === 'faces_tele' || (st.state === 'curtain_tele' && st.facesWithCurtain && !st.shots)) {
    const r = 18 + 8 * (1 - Math.min(1, st.t / REG.faces.tele[ph]));
    brackets(g, Math.round(st.cx), Math.round(st.cy), Math.round(r), Math.round(r), blink(10) ? fire : milk, 6);
  }
  // OPEN: ice brackets round the struck zone, thinning as the window closes
  if (st.open && st.core && (st.windowDmg ?? 0) < REG.windowCap) {
    const pad = 3 + (blink(6) ? 1 : 0), k = 1 - st.t / Math.max(0.01, REG.open.time[ph]);
    g.globalAlpha = 0.5 + 0.5 * Math.max(0, k);
    const c = st.core;
    brackets(g, Math.round(c.x + c.w / 2), Math.round(c.y + c.h / 2), Math.round(c.w / 2 + pad), Math.round(c.h / 2 + pad), ice, 7);
    g.globalAlpha = 1;
  }
  return true;
};

// The crushing press: a dark bar with fire teeth along its lower edge.
function press(g, A, y, a) {
  g.globalAlpha = Math.max(0, Math.min(1, a));
  box(g, ink, A.left, y, A.width, 6);
  box(g, P.s, A.left, y + 1, A.width, 2);
  for (let x = A.left + 2; x < A.left + A.width - 2; x += 8) { box(g, ink, x - 1, y + 6, 4, 2); box(g, fire, x, y + 6, 2, 1); }
  g.globalAlpha = 1;
}

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('registrar', { group: 'boss', file: import.meta.url, hook: 'registrar', ...listSheet(() => R.core.flash && [...R.wings[1], ...R.wings[2], ...R.wings[3], R.core.shut, R.core.look, R.core.hot, R.core.open, R.core.dead, R.core.flash, ...R.faces], {
  wings1: span(0, 2), wings2: span(3, 5), wings3: span(6, 8), core: span(9, 14), faces: [15, 16],
}, { anchor: { x: 24, y: 24, base: 'center' } }) });
