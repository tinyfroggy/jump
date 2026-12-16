// Salvage issue. Every tool is presented by the same pair of brass hands.
// The rest light is held by a much older, larger version of that fixture.
import { PROPS, lazyFrames, sheet, listSheet, span } from '../actors.js';
import { ART, drawSprite } from '../../../core/art.js';
import { ENV_OPTS } from '../../../env/env.js';
import { MODULES } from '../../abilities/modules.js';
import { CRUMBLE } from '../../../chapter/room-level.js';
import { P, paint, put, box, cord, ink, gold, milk } from '../astra/cast.js';

const TILE = 16, S = {};
const roomOf = world => world.works?.roomId || world.works?.info?.id || '';
const b3Room = world => roomOf(world) === 'B6';
const intake = { lip: '#ecead2', metal: ['#242a40', '#343e54', '#536479', '#849096'] };
const vertebrae = { lip: '#ffdcaa', metal: ['#2d253b', '#473043', '#754353', '#ae6b57'] };
const registry = { lip: '#e9e9bf', metal: ['#212839', '#303e4a', '#45615e', '#7a9282'] };
const palOf = world => ({ A: intake, B: vertebrae, C: registry })[roomOf(world)[0]] || intake;

function halo(g, x, y, r, c, a) {
  g.save();
  for (let j = 0; j < 3; j++) {
    const d = Math.floor(r * (1 - j * .23));
    g.globalAlpha = a * (.25 + j * .2);
    for (let v = -d; v <= d; v += 2) {
      const w = Math.round(Math.sqrt(d * d - v * v));
      box(g, c, x - w, y + v, w * 2, 2);
    }
  }
  g.restore();
}

function offering(hook) {
  return paint(28, 24, b => {
    b.stamp(3, 13, [
      'wq..................qw', 'eqw.q............q.wqe', '.eqwqq..........qqwqe.',
      '..oeewqq......qqweeo..', '....ooeggggggggeoo....', '......bbooooeebb......',
      '.......kkkkkkkk.......', '......bbccccccbb......',
    ]);
    if (hook) {
      b.oval(10, 11, 6, 4, P.b).oval(10, 11, 4, 2, null);
      b.line(12, 13, 20, 5, P.g, 3).line(12, 12, 20, 4, P.w);
      b.stamp(14, 1, ['..lwwwwll.', '.lw....lll', '.l......ll', '.c..l...ll', '...ll..lc.', '....llll..', '....bcc...']);
    }
    b.outline();
  });
}
PROPS.pickup = (g, world, pk, t) => {
  const x = Math.round(pk.x), y = pk.bottom - 10;
  const bob = ENV_OPTS.reduceMotion ? 0 : Math.round(Math.sin(t * 2.6 + x * .05) * 2);
  const hook = pk.item === 'hook';
  halo(g, x, y - 4, 16, gold, .12);
  put(g, S.issue[Number(hook)], x, y + 11 + (hook ? bob : 0));
  const mod = MODULES[pk.module], img = mod ? ART.wk_mod_icons?.[mod.icon] : ART['icon_' + pk.gun]?.[0];
  if (!hook) {
    box(g, P.e, x - 5, y + 2, 10, 1);
    box(g, P.g, x - 2, y + 1, 4, 1);
  }
  if (!hook && img) drawSprite(g, img, x, y - 6 + bob);
  const star = ENV_OPTS.reduceFlashes || (t + x * .013) % 2 > .3 ? 1 : 2;
  box(g, milk, x + 10 - star, y - 12 + bob, star * 2 + 1);
  box(g, milk, x + 10, y - 12 + bob - star, 1, star * 2 + 1);
  return true;
};

function lamp(lit, k) {
  return paint(32, 45, b => {
    b.rect(5, 40, 22, 4, P.k).rect(6, 40, 20, 1, P.e);
    b.rect(12, 23, 8, 17, P.o).rect(13, 24, 2, 15, P.q).rect(17, 24, 2, 15, P.n);
    for (let i = 0; i < 4; i++) b.line(12, 28 + i * 3, 20, 26 + i * 3, P.k);
    b.oval(16, 14, 9, 11, P.e).oval(16, 14, 8, 10, P.k);
    b.oval(16, 14, 6, 8, lit ? P.g : P.b);
    b.oval(16, 15, 4, 6, lit ? P.m : P.s);
    b.line(16, 16, 16 + k, 9 - k, lit ? P.w : P.l, 2);
    for (const side of [-1, 1]) {
      const x = side < 0 ? 2 : 18;
      b.stamp(x, 12, ['..q.........', '..we..q.....', '..qe..qe....', '..oeq.we....',
        '...oeq.eq...', '...oeq..eq..', '....oeq..eq.', '.....oeeqqwq', '......oeqqee',
        '.......oeqqq', '........oeqq', '.........oeq'], P, side > 0);
    }
    b.rect(15, 6, 2, 4, P.o).rect(15, 19, 2, 4, P.o);
    b.rect(11, 3, 11, 2, P.o).rect(14, 1, 5, 2, P.q);
    b.outline();
  });
}
PROPS.rest = (g, world, r, t, { lit, here }) => {
  const k = ENV_OPTS.reduceMotion ? 0 : Math.round(Math.sin(t * 3));
  halo(g, r.x, r.bottom - 31, lit ? here ? 38 : 28 : 15, lit ? gold : P.l, lit ? .21 : .08);
  put(g, S.lamp[(lit ? 3 : 0) + k + 1], r.x, r.bottom);
  if (here) for (const side of [-1, 1]) {
    box(g, gold, r.x + side * 14, r.bottom - 36 + k, 1, 5);
    box(g, milk, r.x + side * 14 - 1, r.bottom - 34 + k, 3, 1);
  }
  return true;
};

function cage(open) {
  return paint(46, 43, b => {
    b.poly([2, 11, 15, 4, 31, 4, 44, 11], P.s);
    b.rect(2, 10, 42, 3, P.k).rect(3, 10, 40, 1, P.l);
    b.rect(3, 38, 40, 4, P.s).rect(5, 38, 36, 1, open ? P.g : P.b);
    for (const x of [5, 36]) b.rect(x, 12, 5, 26, P.k).rect(x + 1, 12, 2, 26, P.b);
    b.oval(23, 6, 6, 5, P.e).oval(23, 6, 5, 4, P.k);
    b.stamp(20, 4, open ? ['..gg..', '.gmmg.', 'gggggg', '..gg..', '..gg..'] : ['.c..c.', '..cc..', '..cc..', '.c..c.']);
    for (let j = 0; j < 5; j++) {
      const x = 10 + j * 5;
      if (!open) b.line(x, 13, x + 5, 37, P.b).line(x + 5, 13, x, 37, P.b);
      else b.rect(32 + j, 13, 1, 25, j % 2 ? P.s : P.b);
    }
    for (const x of [6, 37]) b.rect(x, 16, 2, 3, open ? P.g : P.e);
    if (!open) b.rect(10, 23, 26, 4, P.k).rect(20, 22, 6, 6, P.e).rect(22, 24, 2, 3, P.x);
    b.outline();
  });
}
PROPS.lift = (g, world, j, t, { open }) => {
  const y = j.bottom - 36, top = roomOf(world) === 'A7' ? Math.min(108, y) : Math.max(0, y - 230);
  for (const u of [-10, 10]) {
    box(g, ink, j.x + u - 1, top, 3, y - top);
    box(g, P.b, j.x + u, top, 1, y - top);
  }
  put(g, S.cage[Number(open)], j.x, j.bottom);
  return true;
};
function hatchArt() {
  return paint(32, 27, b => {
    b.oval(15, 16, 14, 13, P.s).oval(15, 16, 12, 11, P.l).oval(15, 16, 11, 10, P.k);
    b.oval(15, 18, 9, 9, P.x);
    for (let j = 0; j < 3; j++) b.line(7 + j * 3, 25, 12 + j, 19, P.s);
    b.stamp(12, 11, ['gg...gg', '.gg.gg.', '..ggg..', '...g...']);
    b.line(8, 22, 12, 19, P.b).line(22, 22, 18, 19, P.b);
    b.rect(3, 15, 2, 3, P.q).rect(26, 15, 2, 3, P.q);
    b.rect(2, 24, 27, 2, P.b).rect(9, 24, 13, 1, P.g);
    b.outline();
  });
}
PROPS.hatch = (g, world, u) => { put(g, S.hatch, u.x, u.bottom); return true; };

function plate(near) {
  return paint(22, 27, b => {
    b.rect(9, 12, 4, 14, P.s).rect(10, 12, 1, 14, P.b).rect(6, 24, 10, 2, P.k);
    b.rect(2, 3, 18, 14, near ? P.g : P.o).rect(3, 4, 16, 12, P.k);
    b.rect(7, 1, 8, 4, P.b).rect(9, 2, 4, 1, P.l);
    b.rect(5, 6, 3, 8, near ? P.m : P.q).set(6, 7, P.k).set(6, 12, P.k);
    for (let j = 0; j < 4; j++) b.rect(10, 7 + j * 2, j === 3 ? 4 : 7, 1, near ? P.m : P.c);
    b.outline();
  });
}
PROPS.lore = (g, world, l, t, { near }) => { put(g, S.plate[Number(near)], l.x, l.bottom); return true; };

PROPS.lever = (g, world, l) => {
  if (b3Room(world)) return false;
  const x = l.x, y = l.bottom, d = l.on ? 1 : -1;
  if (roomOf(world) === 'B8') {
    cord(g, P.v, x, y - 36, x + d * 7, y - 19, 3);
    cord(g, P.a, x, y - 36, x + d * 7, y - 19);
  }
  box(g, P.s, x - 5, y - 9, 10, 5);
  box(g, ink, x - 8, y - 6, 16, 6);
  box(g, P.b, x - 6, y - 5, 12, 3);
  cord(g, ink, x - 2, y - 7, x + d * 7 - 2, y - 18, 5);
  cord(g, P.e, x - 1, y - 6, x + d * 7 - 1, y - 17, 3);
  box(g, ink, x + d * 7 - 4, y - 21, 9, 7);
  box(g, l.on ? P.b : gold, x + d * 7 - 3, y - 20, 7, 5);
  box(g, l.on ? P.l : milk, x + d * 7 - 2, y - 20, 4, 1);
  box(g, l.on ? P.i : gold, x - 2, y - 5, 4, 2);
  box(g, P.k, x - 1, y - 5, 2, 1);
  return true;
};

// --- shutters (a vertical run of 'H' cells) ---------------------------------------------------------
PROPS.shutter = (g, world, s, t, { open } = {}) => {
  const x = s.c * TILE, y = s.r0 * TILE, h = (s.r1 - s.r0 + 1) * TILE;
  if (open) {
    // rolled into the drum at the head
    box(g, ink, x, y, TILE, 14); box(g, P.s, x + 1, y + 1, 14, 11); box(g, P.b, x + 1, y + 1, 14, 2);
    box(g, P.k, x + 1, y + 7, 14, 1); box(g, P.k, x + 1, y + 10, 14, 1); box(g, P.c, x + 2, y + 4, 2, 1);
    box(g, ink, x + 2, y + 14, 12, 2); box(g, P.b, x + 3, y + 14, 10, 1);
    box(g, ink, x, y + 14, 2, 4); box(g, ink, x + 14, y + 14, 2, 4); // the frame's stubs
    return true;
  }
  // the frame
  box(g, ink, x, y, TILE, h);
  box(g, P.s, x + 1, y, 1, h); box(g, P.s, x + 14, y, 1, h);
  // the louvres, each a lid: lit lip on top, shadow under, the dark between
  for (let yy = 2; yy < h - 3; yy += 4) {
    box(g, P.b, x + 2, y + yy, 12, 1);
    box(g, P.s, x + 2, y + yy + 1, 12, 1);
    box(g, P.k, x + 3, y + yy + 2, 10, 1);
  }
  for (let j = 4; j < h - 5; j += 12) {
    cord(g, P.e, x + 2, y + j, x + 7, y + j + 4, 2);
    cord(g, P.e, x + 7, y + j + 4, x + 12, y + j, 2);
  }
  box(g, P.s, x + 1, y, 14, 2); box(g, P.c, x + 2, y, 12, 1);
  box(g, P.s, x + 1, y + h - 3, 14, 3); box(g, P.b, x + 1, y + h - 3, 14, 1);
  return true;
};

// --- ladder rungs (':' cells) ----------------------------------------------------------------------
// In the maps the ':' cells are rows of rung planks (A2: 4 wide, C1: 3 wide, every 3 rows) that a
// lever lowers. Lowered: each cell is a bone plank with the district's walkable lip, and the ends of
// each row hang on ropes from the row above. Raised: the cells are empty air (nothing drawn there,
// so no ghosts over the room's art); one lashed bundle of planks hangs above the top row.
function rungAt(world, c, r) {
  const info = world.works && world.works.info, map = info && info.def && info.def.map;
  return !!(map && map[r] && map[r][c] === ':');
}
PROPS.ladder = (g, world, s, t, { down } = {}) => {
  const pal = palOf(world), x = s.c * TILE;
  const left = !rungAt(world, s.c - 1, s.r0), right = !rungAt(world, s.c + 1, s.r0);
  if (!down) {
    // only the top-left cell of an arrangement draws the bundle
    let top = s.r0;
    while (rungAt(world, s.c, top - 3)) top -= 3;
    if (top !== s.r0 || !left) return true;
    let w = 1;
    while (rungAt(world, s.c + w, s.r0)) w++;
    const bx = x + 2, by = s.r0 * TILE - 22, bw = w * TILE - 4;
    for (const u of [4, bw - 6]) { box(g, ink, bx + u, by - 40, 3, 42); box(g, P.o, bx + u + 1, by - 40, 1, 42); }
    box(g, ink, bx, by, bw, 8);
    box(g, P.o, bx + 1, by + 1, bw - 2, 6); box(g, P.e, bx + 1, by + 1, bw - 2, 2); box(g, P.n, bx + 1, by + 6, bw - 2, 1);
    box(g, P.s, bx + 1, by + 4, bw - 2, 1);
    for (let k = 6; k < bw - 3; k += 9) { box(g, ink, bx + k, by, 2, 8); box(g, P.n, bx + k + 2, by + 2, 1, 4); }
    return true;
  }
  for (let r = s.r0; r <= s.r1; r++) {
    const y = r * TILE;
    // ropes at the ends of the row, up to the row above (or up out of the room's top rows)
    for (const [end, rx] of [[left, x + 2], [right, x + TILE - 5]]) {
      if (!end) continue;
      const up = rungAt(world, s.c, r - 3) ? 3 * TILE - 4 : 2 * TILE;
      box(g, ink, rx, y - up, 3, up + 4); box(g, P.e, rx + 1, y - up, 1, up + 4);
    }
    // the plank
    box(g, ink, x, y, TILE, 6);
    box(g, P.o, x + (left ? 1 : 0), y + 1, TILE - (left ? 1 : 0) - (right ? 1 : 0), 4);
    box(g, P.e, x + (left ? 1 : 0), y + 1, TILE - (left ? 1 : 0) - (right ? 1 : 0), 1);
    box(g, pal.lip, x + (left ? 1 : 0), y, TILE - (left ? 1 : 0) - (right ? 1 : 0), 1);
    box(g, P.c, x + 2, y + 1, 2, 3); box(g, P.s, x + 3, y + 3); box(g, P.n, x + 5, y + 3, 1, 2); box(g, P.n, x + 11, y + 2, 1, 2); // grain, knots
    box(g, ink, x + (left ? 1 : 0), y + 6, TILE - (left ? 1 : 0) - (right ? 1 : 0), 1); // the doubled underside
  }
  return true;
};

// --- arena gates (one 'G' cell) ---------------------------------------------------------------------
PROPS.gate = (g, world, gt, t, { open } = {}) => {
  if (b3Room(world)) return false;
  const x = gt.c * TILE, y = gt.r * TILE;
  if (open) {
    for (const u of [2, 7, 12]) { box(g, ink, x + u - 1, y, 4, 4); box(g, P.s, x + u, y, 2, 3); }
    return true;
  }
  box(g, ink, x, y, TILE, TILE);
  for (const u of [2, 7, 12]) { box(g, P.s, x + u, y, 2, TILE); box(g, P.b, x + u, y, 1, TILE); }
  for (let j = 0; j < 3; j++) {
    const u = x + j * 5;
    cord(g, P.q, u, y + 1, u + 4, y + 7);
    cord(g, P.e, u + 4, y + 7, u, y + 14);
  }
  // bound across with gut cord
  for (const yy of [4, 11]) {
    box(g, P.n, x, y + yy, TILE, 2); box(g, P.o, x, y + yy, TILE, 1);
    for (const u of [2, 7, 12]) box(g, P.q, x + u, y + yy, 2, 1);
  }
  return true;
};

// --- crumble blocks ---------------------------------------------------------------------------------
function block(pal, f) {
  // f: 0 whole (seams showing), 1 split, 2 breaking
  const [m0, m1, m2, m3] = pal.metal;
  return paint(16, 16, b => {
    b.rect(0, 0, 16, 16, m1).rect(0, 0, 16, 1, pal.lip).rect(0, 1, 16, 1, m3).rect(0, 15, 16, 1, m0).rect(15, 1, 1, 15, m0);
    b.rect(1, 2, 1, 12, m2);
    b.poly([2, 3, 14, 3, 8, 13], m3).poly([5, 4, 11, 4, 8, 9], m0);
    // the seams: where it will part
    b.line(5, 2, 4, 8, m0, 1).line(4, 8, 7, 14, m0, 1).line(10, 2, 11, 7, m0, 1).set(12, 8, m0);
    b.set(7, 11, m3).set(8, 11, m3);
    b.set(6, 3, m2).set(11, 3, m2).set(5, 9, m2);
    if (f >= 1) {
      b.line(5, 1, 4, 8, ink, 1).line(4, 8, 7, 15, ink, 1).line(10, 1, 11, 7, ink, 1).line(11, 7, 14, 10, ink, 1);
      b.set(5, 0, ink).set(10, 0, ink);
    }
    if (f >= 2) {
      b.rect(4, 0, 2, 16, null).rect(10, 0, 2, 9, null).line(11, 8, 15, 11, null, 1);
      b.rect(3, 14, 2, 2, null).rect(13, 13, 3, 3, null);
    }
    b.outline(ink);
  });
}

PROPS.crumble = (g, world, cr, t) => {
  if (b3Room(world) || !S.block) return false;
  const pal = palOf(world), key = pal === vertebrae ? 'B' : pal === registry ? 'C' : 'A', frames = S.block[key];
  const x = cr.c * TILE, y = cr.r * TILE;
  if (cr.state === 'gone') {
    if (cr.t < 0.5) { // about to return: its outline
      g.globalAlpha = 0.3 * (1 - cr.t / 0.5);
      box(g, pal.lip, x, y, TILE, 1); box(g, pal.metal[2], x, y + TILE - 1, TILE, 1); box(g, pal.metal[2], x, y, 1, TILE); box(g, pal.metal[2], x + TILE - 1, y, 1, TILE);
      g.globalAlpha = 1;
    }
    return true;
  }
  if (cr.state === 'idle') { g.drawImage(frames[0], x, y); return true; }
  const f = cr.t > CRUMBLE.delay / 2 ? 1 : 2, shake = ENV_OPTS.reduceMotion ? 0 : Math.round(Math.sin(t * 60) * 0.8);
  g.drawImage(frames[f], x + shake, y);
  // grit falling from the seams
  const k = 1 - cr.t / CRUMBLE.delay;
  box(g, pal.metal[3], x + 5, y + 16 + Math.round(k * 6), 1, 1); box(g, pal.metal[2], x + 11, y + 16 + Math.round(k * 9), 1, 1);
  return true;
};

// Each prop asset bakes on first use (R-PLAY-1): the first Works frame only paints the piece it
// draws, not every pickup/rest/hatch/crumble variant in the game. warmSheet('props') still bakes
// the whole set for the art tools and tests.
S.issue = lazyFrames(2, h => offering(h).canvas());
S.lamp = lazyFrames(6, idx => lamp(idx >= 3, [-1, 0, 1][idx % 3]).canvas());
S.cage = lazyFrames(2, o => cage(o).canvas());
let hatchCv = null;
Object.defineProperty(S, 'hatch', { enumerable: true, get() { return hatchCv || (hatchCv = hatchArt().canvas()); } });
S.plate = lazyFrames(2, n => plate(n).canvas());
S.block = {
  A: lazyFrames(3, f => block(intake, f).canvas()),
  B: lazyFrames(3, f => block(vertebrae, f).canvas()),
  C: lazyFrames(3, f => block(registry, f).canvas()),
};

// The sprite sheet for the art tools (SHEETS in ../actors.js).
sheet('props', { group: 'prop', file: import.meta.url, hook: 'pickup rest lift hatch lore crumble', ...listSheet(() => S.issue && [...S.issue, ...S.lamp, ...S.cage, S.hatch, ...S.plate, ...S.block.A, ...S.block.B, ...S.block.C], {
  issue: [0, 1], lamp: span(2, 7), cage: [8, 9], hatch: [10], plate: [11, 12], blockA: span(13, 15), blockB: span(16, 18), blockC: span(19, 21),
}) });
