// THE THINGS YOU TOUCH (PROPS.*). Presentation only, geometry from js/works/render.js and
// js/chapter/render.js (the default art they replace). Gold and milk mark what you can use; fire is
// never on a prop (nothing here hurts); ice never. B6 is B3's protected room: its gates and crumbles
// stay B3's (every chapter-level prop returns false there).
//
//   pickup   a weapon wrapped in issue cloth and tied with gold cord; a module in a small brass
//            reliquary with a milk lens; the Hook, its claw on a coil of cable. Each bobs and glints.
//   rest     the lamp on its hand-cranked post (A4): cold glass when unlit; lit, a milk filament in a
//            gold cage, the crank turning slowly while you sit by it.
//   lift     the freight cage: lattice gate drawn shut and a dull lamp while locked; open, the gate
//            folded back and the call lamp lit gold. The lunch tin on its floor.
//   hatch    a duct mouth with a hinged grate swung up, a draught pulling dust in.
//   lore     a cast plate on a post; the letters wake to milk when you stand at it.
//   shutter  louvres like lids down the opening; open, rolled into their drum at the head.
//   ladder   rope rails and bone rungs; not yet lowered, rolled and lashed at the top of its run.
//   gate     an arena gate: iron bars bound with gut cord; open, their stubs at the head.
//   crumble  a block of the district's metal with its seams showing; cracking, the seams split and
//            it shakes; gone, a faint outline in its last half second before it returns.
import { PROPS, onInit } from '../actors.js';
import { ART, drawSprite } from '../../../core/art.js';
import { ENV_OPTS } from '../../../env/env.js';
import { intake, vertebrae, registry } from '../palette.js';
import { MODULES } from '../../modules.js';
import { CRUMBLE } from '../../../chapter/room-level.js';
import { P, paint, put, box, ink, gold, milk } from './kit.js';

const TILE = 16;
const S = {};
const roomOf = world => { const w = world.works, i = w && w.info; return (i && (i.id || (i.def && i.def.id))) || w && w.roomId || ''; };
const palOf = world => ({ A: intake, B: vertebrae, C: registry })[roomOf(world)[0]] || intake;
const b3Room = world => roomOf(world) === 'B6';
const steady = () => !!ENV_OPTS.reduceFlashes;

function glow(g, x, y, r, color, a) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = a; g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
}

// --- pickups ----------------------------------------------------------------------------------------
function bundle(glint) {
  return paint(18, 10, b => {
    b.poly([1, 3, 16, 1, 17, 7, 2, 9], P.o);
    b.line(2, 8, 16, 6, P.n, 1).line(1, 3, 16, 1, P.e, 1).line(7, 3, 9, 7, P.n, 1);
    b.rect(14, 2, 3, 3, P.s).set(15, 2, P.c); // the steel showing at the end of the wrap
    b.line(4, 2, 5, 8, P.g, 1).line(12, 1, 13, 7, P.g, 1); // the gold cord
    b.set(5, 9, P.g).set(13, 8, P.g).set(6, 9, P.o);
    if (glint) b.set(4, 2, milk).set(12, 1, milk);
    b.outline(ink).underside(ink);
  });
}
function reliquary(glint) {
  return paint(12, 14, b => {
    b.oval(6, 7, 4.5, 6, P.s);
    b.oval(5, 6, 3.5, 5, P.b, true);
    b.oval(6, 7, 2.5, 3.2, P.k);
    b.oval(6, 7, 1.8, 2.4, P.q).set(5, 6, milk).set(6, 6, milk);
    b.set(6, 0, P.g).set(5, 1, P.g).set(7, 1, P.g).set(6, 13, P.g).set(1, 7, P.g).set(11, 7, P.g); // the gold rim's studs
    if (glint) b.set(5, 6, milk).set(4, 5, milk).set(7, 8, milk);
    b.outline(ink).underside(ink);
  });
}
function hook(glint) {
  return paint(20, 16, b => {
    // the coil of cable
    b.oval(7, 10, 6, 4, P.k).oval(7, 10, 4.5, 2.6, null);
    for (let a = 0; a < 20; a++) { const th = a / 20 * Math.PI * 2; b.set(Math.round(7 + Math.cos(th) * 5.5), Math.round(10 + Math.sin(th) * 3.4), a % 3 ? P.s : P.b); }
    b.oval(7, 10, 3.6, 1.8, null);
    // the shank and the three-tined claw, steel; a gold grip where your hand goes
    b.line(11, 9, 15, 4, P.c, 2).rect(10, 9, 3, 2, P.g).set(10, 9, milk);
    b.line(15, 4, 18, 1, P.l, 1).line(15, 4, 19, 6, P.l, 1).line(15, 4, 13, 1, P.l, 1);
    b.set(18, 0, P.c).set(19, 7, P.c).set(12, 0, P.c);
    if (glint) b.set(16, 3, milk).set(14, 5, milk);
    b.outline(ink).underside(ink);
  });
}

PROPS.pickup = (g, world, pk, t) => {
  if (!S.bundle) return false;
  const bob = Math.round(Math.sin(t * 2.6 + pk.x * 0.05) * 2), y = pk.bottom - 10 + bob;
  const flash = ((t + pk.x * 0.013) % 1.8) < 0.18;
  const x = Math.round(pk.x);
  glow(g, pk.x, y, 14, gold, 0.1 + (flash ? 0.08 : 0));
  if (pk.item === 'hook') put(g, S.hook[flash ? 1 : 0], x, Math.round(y + 8), false, 10, 16);
  else if (pk.module) {
    put(g, S.reliquary[flash ? 1 : 0], x, Math.round(y + 7), false, 6, 14);
    const m = MODULES[pk.module], icons = ART.wk_mod_icons;
    if (m && icons && icons[m.icon]) { g.globalAlpha = 0.85; drawSprite(g, icons[m.icon], pk.x, y - 14 + Math.round(Math.sin(t * 2.6 + 1))); g.globalAlpha = 1; }
  } else {
    put(g, S.bundle[flash ? 1 : 0], x, Math.round(y + 5), false, 9, 10);
    const icon = pk.gun && ART[`icon_${pk.gun}`];
    if (icon) { g.globalAlpha = 0.85; drawSprite(g, icon[0], pk.x, y - 10 + Math.round(Math.sin(t * 2.6 + 1))); g.globalAlpha = 1; }
  }
  return true;
};

// --- the rest lamp --------------------------------------------------------------------------------
// lit: 0|1, k: crank angle 0..3
function lamp(lit, k) {
  return paint(22, 42, b => {
    // foot and post
    b.rect(5, 39, 12, 3, P.k).rect(6, 39, 10, 1, P.s).rect(9, 14, 4, 26, P.s).rect(9, 14, 1, 26, P.b).rect(12, 14, 1, 26, P.k);
    for (let y = 18; y < 38; y += 6) b.rect(9, y, 4, 1, P.k);
    // the crank: a wheel on the post and its handle, worn bright
    b.oval(14, 27, 2.5, 2.5, P.k).set(14, 27, P.c);
    const [hx, hy] = [[17, 27], [14, 30], [11, 27], [14, 24]][k];
    b.line(14, 27, hx, hy, P.c, 1).rect(hx, hy - 1, 2, 2, P.g);
    // the lamp: a cage round a glass, a cap above
    b.rect(6, 1, 10, 2, P.s).rect(8, 0, 6, 1, P.b).rect(10, 3, 2, 1, P.k);
    b.oval(11, 8, 4.5, 4.8, lit ? P.g : P.k);
    b.oval(11, 8, 3, 3.5, lit ? P.q : P.s, true);
    if (lit) b.rect(10, 6, 2, 4, milk).set(11, 5, milk).set(9, 10, P.g).set(13, 10, P.g);
    else b.set(9, 6, P.b).set(9, 7, P.c);
    for (const x of [7, 11, 15]) b.line(x, 4, x, 12, P.k, 1);
    b.rect(7, 12, 9, 2, P.s).rect(7, 13, 9, 1, P.k);
    b.outline(ink).underside(ink);
  });
}

PROPS.rest = (g, world, r, t, { lit, here } = {}) => {
  if (!S.lamp) return false;
  const x = Math.round(r.x), y = Math.round(r.bottom), still = steady();
  if (lit) glow(g, r.x, r.bottom - 33, here ? 36 : 26, '#ffca42', (here ? 0.24 : 0.15) * (still ? 1 : 0.92 + 0.08 * Math.sin(t * 5.3)));
  else glow(g, r.x, r.bottom - 33, 16, '#91a8a7', 0.06);
  const k = here && !still ? Math.floor(t * 1.5) % 4 : 0;
  put(g, S.lamp[(lit ? 4 : 0) + k], x, y, false, 11, 42);
  return true;
};

// --- the lift cage --------------------------------------------------------------------------------
function cage(open) {
  return paint(40, 34, b => {
    // floor, roof, side posts
    b.rect(2, 30, 36, 4, P.s).rect(2, 30, 36, 1, P.b).rect(2, 33, 36, 1, P.k);
    b.rect(3, 0, 34, 3, P.s).rect(3, 0, 34, 1, P.b).rect(18, 0, 4, 1, P.c);
    b.rect(3, 3, 2, 27, P.k).rect(35, 3, 2, 27, P.k).rect(3, 3, 1, 27, P.s);
    // back bars, dim
    for (let x = 8; x < 34; x += 5) b.rect(x, 3, 1, 27, P.k);
    // the lunch tin left on the floor
    b.rect(26, 26, 6, 4, P.u).rect(26, 26, 6, 1, P.r).set(28, 25, P.k).set(29, 25, P.k);
    // the call lamp on the left post
    b.rect(0, 12, 3, 4, P.k).rect(1, 13, 1, 2, open ? P.g : P.t);
    if (open) b.set(1, 13, milk);
    if (!open) {
      // the lattice gate drawn shut
      for (let x = 5; x < 35; x += 6) { b.line(x, 4, x + 6, 29, P.b, 1); b.line(x + 6, 4, x, 29, P.b, 1); }
      b.rect(5, 3, 30, 1, P.c).rect(5, 29, 30, 1, P.c);
      b.rect(33, 15, 2, 3, P.c); // the latch
    } else {
      // folded back against the right post
      for (let x = 30; x < 35; x += 2) b.line(x, 4, x, 29, P.b, 1);
      for (let y = 6; y < 29; y += 5) b.line(30, y, 34, y + 2, P.c, 1);
      b.rect(10, 29, 18, 1, P.g); // the sill you step on, lit
    }
    b.outline(ink);
  });
}

PROPS.lift = (g, world, j, t, { open } = {}) => {
  if (!S.cage) return false;
  const x = Math.round(j.x), y = Math.round(j.bottom);
  for (const u of [-12, 11]) { box(g, ink, x + u - 1, y - 290, 3, 258); box(g, P.s, x + u, y - 290, 1, 258); }
  put(g, S.cage[open ? 1 : 0], x, y + 2, false, 20, 34);
  return true;
};

// --- the hatch ------------------------------------------------------------------------------------
function hatchArt() {
  return paint(24, 22, b => {
    // the grate swung up on its hinge
    b.rect(5, 0, 14, 5, P.s).rect(5, 0, 14, 1, P.b);
    for (let x = 6; x < 19; x += 3) b.rect(x, 1, 1, 4, P.k);
    b.rect(5, 5, 14, 1, P.k).set(4, 5, P.c).set(19, 5, P.c);
    // the duct mouth, a frame of riveted sheet round the dark
    b.rect(2, 6, 20, 16, P.s).rect(2, 6, 20, 1, P.b).rect(2, 6, 1, 16, P.b);
    b.rect(5, 9, 14, 13, ink);
    b.rect(5, 9, 14, 2, P.k);
    for (const [x, y] of [[3, 8], [20, 8], [3, 15], [20, 15], [3, 20], [20, 20]]) b.set(x, y, P.c);
    b.rect(10, 7, 4, 1, P.g); // the handle, worn bright
    b.outline(ink);
  });
}

PROPS.hatch = (g, world, u, t) => {
  if (!S.hatch) return false;
  const x = Math.round(u.x), y = Math.round(u.bottom);
  put(g, S.hatch, x, y, false, 12, 22);
  // a draught pulls dust into the duct
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.6 + i / 3) % 1, dx = Math.round((1 - k) * (i - 1) * 14), dy = Math.round(-6 - (1 - k) * 8 + i * 2);
    g.globalAlpha = 0.5 * k; box(g, P.q, x + dx, y + dy); g.globalAlpha = 1;
  }
  return true;
};

// --- the lore plate -------------------------------------------------------------------------------
function plate(near) {
  return paint(17, 22, b => {
    b.rect(7, 11, 3, 11, P.k).rect(7, 11, 1, 11, P.s).rect(5, 20, 7, 2, P.k);
    b.rect(0, 0, 17, 12, near ? P.g : P.s).rect(0, 0, 17, 1, near ? milk : P.b);
    b.rect(2, 2, 13, 8, P.k);
    for (let i = 0; i < 3; i++) b.rect(3, 3 + i * 2, i === 2 ? 7 : 11, 1, near ? milk : P.b);
    for (const [x, y] of [[1, 1], [15, 1], [1, 10], [15, 10]]) b.set(x, y, near ? P.o : P.k);
    b.outline(ink).underside(ink);
  });
}

PROPS.lore = (g, world, l, t, { near } = {}) => {
  if (!S.plate) return false;
  put(g, S.plate[near ? 1 : 0], Math.round(l.x), Math.round(l.bottom), false, 8, 22);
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
    box(g, P.n, x + 5, y + 3, 1, 2); box(g, P.n, x + 11, y + 2, 1, 2); // grain, knots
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
  // bound across with gut cord
  for (const yy of [4, 11]) {
    box(g, P.t, x, y + yy, TILE, 2); box(g, P.u, x, y + yy, TILE, 1);
    for (const u of [2, 7, 12]) box(g, P.p, x + u, y + yy, 2, 1);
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
    // the seams: where it will part
    b.line(5, 2, 4, 8, m0, 1).line(4, 8, 7, 14, m0, 1).line(10, 2, 11, 7, m0, 1).set(12, 8, m0);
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
  const f = cr.t > CRUMBLE.delay / 2 ? 1 : 2, shake = Math.round(Math.sin(t * 60) * 0.8);
  g.drawImage(frames[f], x + shake, y);
  // grit falling from the seams
  const k = 1 - cr.t / CRUMBLE.delay;
  box(g, pal.metal[3], x + 5, y + 16 + Math.round(k * 6), 1, 1); box(g, pal.metal[2], x + 11, y + 16 + Math.round(k * 9), 1, 1);
  return true;
};

onInit(() => {
  S.bundle = [0, 1].map(i => bundle(i).canvas());
  S.reliquary = [0, 1].map(i => reliquary(i).canvas());
  S.hook = [0, 1].map(i => hook(i).canvas());
  S.lamp = [];
  for (const lit of [0, 1]) for (let k = 0; k < 4; k++) S.lamp[lit * 4 + k] = lamp(lit, k).canvas();
  S.cage = [0, 1].map(o => cage(o).canvas());
  S.hatch = hatchArt().canvas();
  S.plate = [0, 1].map(n => plate(n).canvas());
  S.block = { A: [0, 1, 2].map(f => block(intake, f).canvas()), B: [0, 1, 2].map(f => block(vertebrae, f).canvas()), C: [0, 1, 2].map(f => block(registry, f).canvas()) };
});
