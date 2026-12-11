// M4.1 room scenes for every chapter room, the secrets, the arena, the Tutorial and the Training
// Room (R08 and its competition variants live in js/env/scenes.js). Each scene names its landmark
// and its key light; reports/m4.1-artistic-excellence/ROOMS.md records composition, sightline and
// repetition risk per room. Coordinates are world px via tx()/ty() (tile column / row) unless a
// parallax layer is used (m.lx()/m.ly()).
//
// Rules every scene follows:
//  - the back wall stays a value below the terrain, quiet and low-frequency (wallMass);
//  - horizontal shapes on the wall plane never sit where they could read as a ledge next to a
//    real platform (anything platform-like goes to the mid plane, fogged and parallaxed);
//  - nothing marks a cracked wall or a secret entrance: those areas stay plain wall;
//  - one key light per room, as banded clusters (never a blanket glow), peak values stay with the
//    player, threats and interactions (furnace mouths and windows are capped below them).
import { I, R, H, bayer } from './paint.js';
import * as A from './arch.js';
import { farPlane, interiorFar, wallMass, falloff, tx, ty, lancets, midHall, midLoading } from './scene-kit.js';

// ================================================================ THE GATE ==========================
const r01 = {
  name: 'Gatehouse', landmark: 'The shut gatehouse: twin towers and a lowered portcullis; dawn over the facility behind the curtain wall.',
  k: { far: [0.12, 0.1], mid: [0.38, 0.3] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.74, tone: 2, seed: 11, spireX: tx(30), spireH: 130 });
    const m = S.mid;
    A.battlement(m, m.x0, m.x1, m.ly(ty(11)), m.y1 - m.ly(ty(11)), { v: 1, seed: 5 });
    for (const c of [6, 24]) { const x = m.lx(tx(c)); A.surface(m, x, m.ly(ty(5)), 44, m.y1 - m.ly(ty(5)), { v: 1, style: 'ashlar', bw: 22, bh: 8, quiet: true, seed: c }); A.battlement(m, x - 4, x + 48, m.ly(ty(5)), 6, { v: 1, seed: c }); }
    const p = S.wall;
    // (a wall-plane curtain wall here put a lit crenel line two tiles above the floor: it read as a
    // ledge. The curtain wall now lives only in the mid plane, behind haze.)
    // Gatehouse block with two towers and the shut gate between them.
    wallMass(S, { x: tx(42), w: S.W - tx(42), seed: 12, style: 'ashlar' });
    for (const [c, ls] of [[42, -1], [58, 1]]) {
      A.pier(p, tx(c), 0, tx(5), ty(15), { v: 2, ls, style: 'ashlar', bw: 40, bh: 12, seed: c, cap: 0 });
      for (const r of [5, 10]) p.rect(tx(c) + 38, ty(r), 4, 14, I.K); // arrow slits
    }
    A.opening(p, tx(48), ty(6), tx(9), ty(9), { shape: 'round', v: 2, ring: 7, fill: I.K, sill: false });
    A.portcullis(p, tx(48), ty(5), tx(9), ty(10), 0.08, { v: 2 });
    S.light({ shape: 'grad', x: 0, y: ty(15), dir: [0.8, -0.6], len: tx(70), k: 0.75, kind: 'warm' });
    S.light({ shape: 'grad', x: 0, y: 0, dir: [0, 1], len: ty(10), k: 0.35, kind: 'cool' });
    S.rimLight({ shape: 'grad', x: 0, y: ty(15), dir: [0.8, -0.6], len: tx(80), k: 0.7, kind: 'warm' });
  },
};

const r02 = {
  name: 'Bell tower', landmark: 'A giant bell hanging in its timber frame, belfry arches open to the night on the right.',
  k: { far: [0.1, 0.12], mid: [0.4, 0.4] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.85, tone: 1, seed: 21, sky: [H[0], H[0], H[1], H[2], H[3], H[4]] });
    const m = S.mid;
    for (let y = m.y0; y < m.y1; y += 60) A.beam(m, m.x0, m.x1, y, { v: 1, depth: 5, kind: 'timber' });
    for (const c of [6, 34]) A.column(m, m.lx(tx(c)), m.y0, 10, m.y1 - m.y0, { v: 1 });
    const p = S.wall;
    wallMass(S, { seed: 22, style: 'ashlar' });
    // Belfry openings (to the sky), the cool key light comes through them.
    for (const r of [4, 15]) A.opening(p, tx(31), ty(r), tx(5), ty(6), { shape: 'round', v: 2, ring: 5, sill: false });
    // The bell: frame beam across the shaft, the bell in the quiet left half.
    A.beam(p, tx(1), tx(25), ty(1) + 8, { v: 2, depth: 10, kind: 'timber', braces: [tx(3), tx(23)], brace: 18 });
    // Review pass 2: the bell was too small to identify the room from the lower cameras. It now
    // fills the upper left quarter; its lip stays dark (no lit horizontal in the air) and the bell
    // rope runs down to the floor, so every camera height crosses the landmark.
    A.bell(p, tx(12), ty(1) + 12, 118, { v: 3, lip: 'dark' });
    p.rect(tx(12) - 2, ty(1) + 23 + 130, 4, 8, R[3]); // clapper
    for (let y = ty(1) + 23 + 138; y < ty(24); y++) p.set(tx(12) + 30 + ((y >> 3) & 1), y, R[(y >> 1) & 1 ? 2 : 3]); // rope
    for (const r of [4, 15]) S.light({ shape: 'shaft', x: tx(31), y: ty(r) + 8, w: tx(5), dir: [-0.6, 1], len: 260, k: 0.7, kind: 'cool' });
    S.rimLight({ shape: 'grad', x: S.W, y: 0, dir: [-0.6, 0.8], len: S.W * 1.2, k: 0.55, kind: 'cool' });
    falloff(S, { top: 0.1, bottom: 0.25 });
  },
};

const r03 = {
  name: 'Rampart crossing', landmark: 'An exposed rampart: the whole works lies open below the horizon, a broken aqueduct in between.',
  k: { far: [0.16, 0.1], mid: [0.46, 0.36] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.62, tone: 2, seed: 31, spireX: tx(56), spireH: 160 });
    const m = S.mid;
    A.arcade(m, m.lx(tx(-4)), m.lx(tx(76)), m.ly(ty(9)), m.y1 - m.ly(ty(9)), { v: 1, span: 72, pier: 16, deck: 18, channel: true, seed: 3 });
    for (const c of [22, 48]) m.rect(m.lx(tx(c)), m.ly(ty(9)) - 8, 50, 40, 0); // collapsed spans
    const p = S.wall;
    wallMass(S, { y: ty(14), h: S.H - ty(14), seed: 32, style: 'ashlar' });
    // (review pass 2: capped rampart posts stood in the spike pits like safe footholds: removed)
    S.light({ shape: 'grad', x: 0, y: S.H, dir: [0.35, -0.94], len: ty(16), k: 0.8, kind: 'warm' });
    S.rimLight({ shape: 'grad', x: 0, y: S.H, dir: [0.35, -0.94], len: ty(20), k: 0.7, kind: 'warm' });
  },
};

const s1 = {
  name: 'Crypt', landmark: 'Low burial vaults: arched niches with slabs, one candle over the relic.',
  k: { far: [0.1, 0.1], mid: [0.4, 0.34] },
  farDepth: 0.4,
  paint(S) {
    interiorFar(S);
    const p = S.wall;
    wallMass(S, { seed: 41, style: 'ashlar', v: 1 });
    A.arcade(p, 0, S.W, ty(8), S.H - ty(8), { v: 1, span: 96, pier: 20, deck: 14, ring: 4, fill: I.K, seed: 41, course: false });
    for (let x = 20; x + 76 <= S.W; x += 96) { p.rect(x + 8, ty(19) - 10, 60, 10, R[1]); p.rect(x + 6, ty(19) - 14, 64, 4, R[1]); p.rect(x + 6, ty(19) - 14, 64, 1, I.K); } // slabs sunk in shadow: no lit top (review pass 2)
    for (let x = 0; x < S.W; x += 48) p.line(x, 0, x + 24, ty(3), R[2], 2); // vault ribs
    A.lantern(p, tx(18) + 8, ty(1), ty(4) - 2);
    S.light({ shape: 'cone', x: tx(18) + 8, y: ty(4) - 2, r: ty(10), k: 1.0, kind: 'warm', spread: 0.9 });
    S.rimLight({ x: tx(18) + 8, y: ty(4), r: 220, k: 0.8, kind: 'warm' });
  },
};

// ================================================================ THE BELLOWS =======================
const r04 = {
  name: 'Bellows shaft', landmark: 'A giant bellows machine working in the depth of the shaft; its rocker arm rises out of view.',
  k: { far: [0.1, 0.1], mid: [0.42, 0.4] },
  paint(S) {
    interiorFar(S, [H[0], H[1], H[1], H[2], H[2]]);
    const m = S.mid;
    A.bellows(m, m.lx(tx(11)), m.ly(ty(12)), 150, 300, { v: 2, folds: 7, vertical: true, dark: true });
    A.pipe(m, m.lx(tx(9)) + 270, m.y0, m.y1 - m.y0, { axis: 'v', v: 1, t: 14, flange: 60 });
    const p = S.wall;
    wallMass(S, { seed: 42, style: 'brick' });
    // The shaft's back wall is open between two iron frames: the bellows works in the depth behind.
    A.opening(p, tx(7), ty(1), tx(20), ty(40), { shape: 'rect', v: 2, ring: 6, sill: false }); // full height, ceiling to floor: no lintel or sill at ledge height
    for (const c of [6, 27]) A.column(p, tx(c), 0, 12, S.H, { v: 2, band: 48 });
    // (beams across the opening read as ledges in mid-air: removed; the columns and the ring frame it)
    A.tank(p, tx(28), ty(30), 36, 120, { v: 2, gauge: 30 });
    S.light({ shape: 'grad', x: 0, y: 0, dir: [0, 1], len: ty(30), k: 0.9, kind: 'cool' });
    S.light({ shape: 'rise', x: 0, w: S.W, y: ty(41), len: ty(16), k: 0.9, kind: 'warm' });
    S.rimLight({ shape: 'grad', x: 0, y: 0, dir: [0, 1], len: ty(30), k: 0.5, kind: 'cool' });
    S.rimLight({ shape: 'rise', x: 0, w: S.W, y: ty(41), len: ty(16), k: 0.6, kind: 'warm' });
  },
};

const r05 = {
  name: 'Winding house', landmark: 'A colossal winding wheel in its headframe, larger than the screen, chains running down into the pit.',
  k: { far: [0.1, 0.1], mid: [0.42, 0.36] },
  paint(S) {
    interiorFar(S);
    midHall(S, { top: ty(1) });
    const p = S.wall;
    wallMass(S, { seed: 51 });
    const hx = tx(35), hy = ty(8); // low enough that typical cameras see the hub
    for (const fx of [tx(16), tx(54)]) { const ex = hx + (fx < hx ? -14 : 14); p.line(fx, ty(28), ex, hy, R[2], 10); p.line(fx, ty(28), ex, hy, R[1], 3); }
    A.wheel(p, hx, hy, 96, { v: 3, spokes: 12, rot: 0.1 });
    A.wheel(p, hx, hy, 34, { v: 4, spokes: 6, rot: 0.3 });
    for (const cx of [hx - 96, hx + 96]) A.chain(p, cx, hy, ty(27), { v: 4 });
    S.light({ shape: 'rise', x: 0, w: S.W, y: ty(28), len: ty(12), k: 0.75, kind: 'warm' });
    S.light({ shape: 'grad', x: 0, y: 0, dir: [0, 1], len: ty(10), k: 0.45, kind: 'cool' });
    S.rimLight({ shape: 'rise', x: 0, w: S.W, y: ty(28), len: ty(24), k: 0.6, kind: 'warm' });
    falloff(S, { top: 0.15, bottom: 0.05 });
  },
};

// R06: vertical room. Competition (COMPETITION.md): trunks (selected), tank, lift. The one-way
// planks (row 30) are flat, warm timber drawn by the game; everything here is round, vertical and
// cool iron, and no horizontal pipe crosses rows 26-34 (shape, edge and value all differ).
const r06Trunks = {
  name: 'Pressure trunks', landmark: 'Two enormous pressure trunks run the full height of the shaft, valve wheels at their joints.',
  k: { far: [0.1, 0.1], mid: [0.42, 0.4] },
  paint(S) {
    interiorFar(S, [H[0], H[1], H[1], H[2], H[3]]);
    const m = S.mid;
    for (const c of [12, 22]) A.pipe(m, m.lx(tx(c)), m.y0, m.y1 - m.y0, { axis: 'v', v: 1, t: 12, flange: 70 });
    for (let y = m.y0 + 40; y < m.y1; y += 160) A.truss(m, m.x0, m.x1, y, 14, { v: 1, step: 14 });
    const p = S.wall;
    wallMass(S, { seed: 61, style: 'brick' });
    // Review pass 2: the trunks read as ordinary pipes. They are now as wide as two tiles, with
    // valve wheels to match, and a big cool pressure gauge between them (grey, never orange, so it
    // cannot be read as a pickup ring).
    for (const c of [4, 28]) {
      A.pipe(p, tx(c) - 4, 0, S.H, { axis: 'v', v: 2, t: 36, flange: 112 });
      for (const r of [10, 24, 38]) { A.wheel(p, tx(c) + 14, ty(r), 15, { v: 4, spokes: 4 }); }
    }
    A.gauge(p, tx(17), ty(20), 26, { v: 3 });
    A.pipe(p, tx(5), ty(1) + 2, tx(23) + 22, { v: 2, t: 10, flange: 64 }); // manifold hugs the ceiling: no pipe near any ledge height
    S.light({ shape: 'grad', x: 0, y: 0, dir: [0.2, 0.98], len: ty(44), k: 1.0, kind: 'cool' });
    S.rimLight({ shape: 'grad', x: 0, y: 0, dir: [0.2, 0.98], len: ty(40), k: 0.55, kind: 'cool' });
    falloff(S, { top: 0.04, bottom: 0.2 });
  },
};
const r06Tank = {
  name: 'Pressure tank', landmark: 'One giant riveted pressure tank fills the shaft behind the climb.',
  k: { far: [0.1, 0.1], mid: [0.42, 0.4] },
  paint(S) {
    interiorFar(S);
    const p = S.wall;
    wallMass(S, { seed: 62, style: 'brick' });
    A.tank(p, tx(18), ty(4), tx(16), ty(37), { v: 2, gauge: ty(8), band: 48 });
    S.light({ shape: 'grad', x: 0, y: 0, dir: [0.2, 0.98], len: ty(44), k: 1.0, kind: 'cool' });
    S.rimLight({ shape: 'grad', x: 0, y: 0, dir: [0.2, 0.98], len: ty(40), k: 0.55, kind: 'cool' });
  },
};
const r06Lift = {
  name: 'Lift shaft', landmark: 'A goods lift and its counterweight hang in the depth of the shaft; landings mark each storey.',
  k: { far: [0.1, 0.1], mid: [0.42, 0.42] },
  paint(S) {
    interiorFar(S);
    const m = S.mid, cx = m.lx(tx(18));
    for (const d of [-40, 40]) m.rect(cx + d, m.y0, 3, m.y1 - m.y0, R[2]);
    m.rect(cx - 30, m.ly(ty(20)), 60, 50, R[1]); m.rect(cx - 30, m.ly(ty(20)), 60, 3, R[3]);
    for (let x = cx - 26; x < cx + 30; x += 8) m.rect(x, m.ly(ty(20)) + 3, 2, 47, R[2]);
    m.rect(cx + 50, m.ly(ty(8)), 14, 40, R[2]);
    const p = S.wall;
    wallMass(S, { seed: 63, style: 'brick' });
    for (const r of [9, 20, 37]) A.course(p, 0, S.W, ty(r), { v: 3, dentils: true });
    S.light({ shape: 'grad', x: 0, y: 0, dir: [0.2, 0.98], len: ty(44), k: 1.0, kind: 'cool' });
    S.rimLight({ shape: 'grad', x: 0, y: 0, dir: [0.2, 0.98], len: ty(40), k: 0.55, kind: 'cool' });
  },
};

// ================================================================ THE FORGE =========================
const r07 = {
  name: 'Hammer hall', landmark: 'Two trip hammers over their anvils, the cam wheels that lift them, the hearth glow below.',
  k: { far: [0.1, 0.08], mid: [0.4, 0.32] },
  paint(S) {
    interiorFar(S);
    midHall(S, { top: ty(1) });
    midLoading(S, tx(0), tx(72), ty(4), ty(9));
    const p = S.wall;
    wallMass(S, { seed: 71 });
    A.tripHammer(p, tx(22), ty(13), 120, ty(20), { v: 2 });
    A.tripHammer(p, tx(47), ty(13), 120, ty(20), { v: 2 });
    for (const c of [8, 30]) A.window_(p, tx(c), ty(2), 22, 56, { v: 2, glaze: 'dark', shape: 'round' });
    S.light({ shape: 'rise', x: 0, w: S.W, y: ty(20), len: ty(12), k: 0.85, kind: 'warm' });
    S.rimLight({ shape: 'rise', x: 0, w: S.W, y: ty(20), len: ty(14), k: 0.8, kind: 'warm' });
    falloff(S, { top: 0.25, bottom: 0.08 });
  },
};

const s2 = {
  name: 'Storeroom', landmark: 'A cramped storeroom: tall cross-braced ingot racks, one lantern.',
  k: { far: [0.1, 0.1], mid: [0.4, 0.34] },
  farDepth: 0.4,
  paint(S) {
    interiorFar(S);
    const p = S.wall;
    wallMass(S, { seed: 72, style: 'plate', bw: 32, bh: 24 });
    // Review pass 2: shelf boards with ingot rows read as a ladder of ledges, and a bonded ingot
    // stack read as terrain brick (both rejected). The bays are tall cross-braced iron racks: only
    // verticals and diagonals, dark, with a few ingot ends showing between the braces.
    for (const x of [tx(1), tx(9), tx(26)]) {
      const w = tx(6), y0 = ty(5), y1 = ty(20);
      p.rect(x, y0, w, y1 - y0, R[0]); // the rack bay is a dark recess
      for (let y = y0 + 10, k = 0; y < y1 - 6; y += 16, k++) for (let xx = x + 8 + (k & 1) * 10; xx < x + w - 12; xx += 22) p.rect(xx, y, 6, 4, k % 3 ? R[3] : R[4]); // ingot ends
      for (let y = y0; y + 48 <= y1; y += 48) { p.line(x + 2, y, x + w - 3, y + 48, R[2], 2); p.line(x + w - 3, y, x + 2, y + 48, R[2], 2); }
      for (const ux of [x, x + w / 2 - 1, x + w - 3]) { p.rect(ux, y0, 3, y1 - y0, R[3]); p.rect(ux, y0, 1, y1 - y0, R[4]); }
    }
    for (let x = 0; x < S.W; x += 64) A.beam(p, x, x + 48, ty(1), { v: 2, depth: 6, kind: 'timber' });
    A.lantern(p, tx(17), ty(1), ty(5));
    S.light({ shape: 'cone', x: tx(17), y: ty(5), r: ty(15), k: 0.6, kind: 'warm', spread: 0.8 }); // dimmer than the shrine (review pass 2)
    S.rimLight({ x: tx(17), y: ty(6), r: 260, k: 0.75, kind: 'warm' });
  },
};

const r09 = {
  name: 'Loading breach', landmark: 'A crucible hangs in front of a broken wall; through the breach the loading line works in the yard.',
  k: { far: [0.12, 0.1], mid: [0.42, 0.34] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.66, tone: 2, seed: 91, spireX: tx(20), spireH: 120 });
    midLoading(S, tx(-6), tx(58), ty(5), ty(14), { gap: 58 });
    const p = S.wall;
    wallMass(S, { seed: 92 });
    A.opening(p, tx(5), ty(1), tx(34), ty(9), { shape: 'breach', v: 1, seed: 9, bw: 16, bh: 8 });
    // The landmark: suspended crucible silhouetted against the breach.
    A.crucible(p, tx(33), 0, ty(5) + 4, 22, { v: 2, molten: 1, drip: 14 });
    S.light({ shape: 'shaft', x: tx(5), y: ty(4), w: tx(34), dir: [0.3, 1], len: ty(14), k: 0.6, kind: 'cool' });
    S.light({ shape: 'rise', x: 0, w: S.W, y: ty(18), len: ty(8), k: 0.45, kind: 'warm' });
    S.rimLight({ shape: 'shaft', x: tx(5), y: ty(4), w: tx(34), dir: [0.3, 1], len: ty(16), k: 0.55, kind: 'cool' });
    falloff(S, { top: 0.05, bottom: 0.12 });
  },
};

// ================================================================ THE SLAG WORKS ====================
const r10 = {
  name: 'Ladle pour', landmark: 'A tipped ladle high on the left; its pour froze into the great crust heap in the middle.',
  k: { far: [0.1, 0.1], mid: [0.42, 0.36] },
  paint(S) {
    interiorFar(S);
    const m = S.mid;
    for (let x = m.x0; x < m.x1; x += 90) A.column(m, x, m.y0, 10, m.y1 - m.y0, { v: 1, band: 40 });
    const p = S.wall;
    wallMass(S, { seed: 101, style: 'crust', quiet: true });
    A.beam(p, 0, tx(18), ty(1) + 4, { v: 2, depth: 8, braces: [tx(4)], brace: 14 });
    A.chain(p, tx(11), ty(1) + 12, ty(3) + 4, { v: 3 });
    A.ladle(p, tx(11), ty(5) + 4, 40, 0.75, ty(14), { v: 2 });
    // Key light: the heap still radiates from below (a cone under the ladle read as a tent).
    S.light({ shape: 'grad', x: 0, y: S.H, dir: [0, -1], len: ty(18), k: 0.8, kind: 'warm' });
    S.rimLight({ x: tx(16), y: ty(3), r: 320, k: 0.7, kind: 'warm' });
  },
};

const r11 = {
  name: 'Flue', landmark: 'The inside of a chimney flue: a round sooted drum lit from the open top, slag glowing at the bottom.',
  k: { far: [0.1, 0.1], mid: [0.42, 0.42] },
  paint(S) {
    interiorFar(S, [H[0], H[0], H[1], H[1], H[1]]);
    const p = S.wall;
    wallMass(S, { seed: 111, v: 0 });
    // The drum between the two shaft walls: brick that darkens toward both sides (curvature).
    const x0 = tx(11), x1 = tx(25);
    A.surface(p, x0, 0, x1 - x0, S.H, { v: 2, style: 'brick', bw: 12, bh: 6, quiet: true, seed: 112 });
    for (let x = x0; x < x1; x++) {
      const t = Math.abs((x - x0) / (x1 - x0) - 0.5) * 2, d = t > 0.85 ? 2 : t > 0.6 ? 1 : 0;
      if (d) for (let y = 0; y < S.H; y++) { const c = p.at(x, y); if (c >= 3) p.set(x, y, Math.max(2, c - d)); }
    }
    // Review pass 2: riveted iron hoops around the drum, sagging arcs seen from below, dark only.
    for (let yb = ty(3); yb < ty(42); yb += 104) for (let x = x0; x < x1; x++) {
      const y = yb + Math.round(7 * Math.sin(Math.PI * (x - x0) / (x1 - x0)));
      p.rect(x, y, 1, 4, I.K); p.set(x, y + 4, R[1]); if ((x - x0) % 9 === 4) p.set(x, y + 1, R[2]);
    }
    for (let i = 0; i < 9; i++) { const x = x0 + 10 + Math.floor((i * 37) % (x1 - x0 - 20)); for (let y = ty(4 + (i * 5) % 30); y < S.H; y += 1) if ((y + i) % 5) p.set(x, y, R[1]); } // soot runs
    S.light({ shape: 'grad', x: 0, y: 0, dir: [0, 1], len: ty(30), k: 0.75, kind: 'cool', box: [x0, 0, x1, S.H] });
    S.light({ shape: 'rise', x: 0, w: S.W, y: ty(43), len: ty(10), k: 0.8, kind: 'warm' });
    S.rimLight({ shape: 'grad', x: 0, y: 0, dir: [0, 1], len: ty(34), k: 0.6, kind: 'cool' });
    S.rimLight({ shape: 'rise', x: 0, w: S.W, y: ty(43), len: ty(12), k: 0.7, kind: 'warm' });
  },
};

const r12 = {
  name: 'Sluice aqueduct', landmark: 'A slag aqueduct strides across the works on tall arches; the lake below lights it from beneath.',
  k: { far: [0.14, 0.1], mid: [0.46, 0.36] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.7, tone: 1, seed: 121 });
    const m = S.mid;
    A.arcade(m, m.lx(tx(-6)), m.lx(tx(82)), m.ly(ty(5)), m.y1 - m.ly(ty(5)), { v: 1, span: 110, pier: 22, deck: 22, channel: true, seed: 12 });
    const p = S.wall;
    wallMass(S, { y: ty(17), h: S.H - ty(17), seed: 122, style: 'crust', quiet: true });
    // (review pass 2: pier capitals at platform height read as ledges: removed; the aqueduct carries the room)
    S.light({ shape: 'rise', x: 0, w: S.W, y: ty(22), len: ty(16), k: 0.85, kind: 'warm' });
    S.rimLight({ shape: 'rise', x: tx(10), w: tx(50), y: ty(22), len: ty(18), k: 0.75, kind: 'warm' });
  },
};

// ================================================================ THE SPIRE =========================
// Windows sit on the bay axes defined by the piers (every 16 columns), the rose on the axis of the
// central stone block; nothing is placed off-grid.
const r13 = {
  name: 'Rose nave', landmark: 'A rose window on the axis of the central stone block; tall windows in every bay, each between two piers.',
  k: { far: [0.1, 0.1], mid: [0.4, 0.34] },
  paint(S) {
    interiorFar(S, [H[0], H[1], H[2], H[2], H[3]]);
    midHall(S, { top: ty(3), every: 128 });
    const p = S.wall;
    wallMass(S, { seed: 131, style: 'ashlar', bw: 16, bh: 8 });
    const axis = tx(38) + 8;
    for (const px of [-112, -48, 48, 112, 176, 240, 304, -176, -240, -304, -368]) A.pier(p, axis + px - 7, ty(3), 14, S.H - ty(3), { v: 2, ls: px < 0 ? 1 : -1, style: 'ashlar', bw: 14, bh: 8, seed: px + 400, cap: 0, base: 0 }); // run into the floor: no plinth over the spikes (review pass 2)
    for (const bx of [-208, -144, -80, 80, 144, 208, 272, 336, -272, -336]) {
      const x = axis + bx - 11;
      if (x < 8 || x + 22 > S.W - 8) continue;
      A.window_(p, x, ty(4), 22, ty(6), { v: 3, glaze: 'stained', shape: 'gothic' });
    }
    A.rose(p, axis, ty(7), 34, { v: 3 });
    S.light({ shape: 'shaft', x: axis - 30, y: ty(7), w: 60, dir: [0, 1], len: ty(12), k: 0.7, kind: 'cool' });
    S.light({ shape: 'grad', x: 0, y: ty(4), dir: [0, 1], len: ty(14), k: 0.35, kind: 'cool' });
    S.rimLight({ shape: 'shaft', x: axis - 60, y: ty(7), w: 120, dir: [0, 1], len: ty(14), k: 0.7, kind: 'cool' });
    falloff(S, { top: 0.15, bottom: 0.1 });
  },
};

const r14 = {
  name: 'Fallen nave', landmark: 'A long nave arcade with candles; one bay has collapsed and the sky shows through it.',
  k: { far: [0.14, 0.1], mid: [0.42, 0.34] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.8, tone: 2, seed: 141, spireX: tx(28), spireH: 200 });
    midHall(S, { top: ty(3), every: 120 });
    const p = S.wall;
    wallMass(S, { seed: 142, style: 'ashlar' });
    A.arcade(p, 0, tx(60), ty(16), ty(27) - ty(16), { v: 1, span: 80, pier: 18, deck: 12, shape: 'gothic', fill: I.K, seed: 14, course: false });
    for (const c of [5, 10, 40, 45, 50]) A.window_(p, tx(c), ty(4), 18, ty(5), { v: 2, glaze: 'dark', shape: 'gothic' });
    // The collapsed bay (cols 18-34): breach up through the clerestory to the sky.
    A.opening(p, tx(17), ty(3), tx(17), ty(11), { shape: 'breach', v: 1, seed: 14, bw: 16, bh: 8 });
    for (let x = 30; x < tx(60); x += 80) for (const d of [-3, 0, 3]) { p.rect(x + d, ty(26) - 4, 1, 4, R[5]); p.set(x + d, ty(26) - 5, I.F); }
    S.light({ shape: 'shaft', x: tx(17), y: ty(6), w: tx(17), dir: [0.35, 1], len: ty(22), k: 0.75, kind: 'cool' });
    S.light({ shape: 'rise', x: 0, w: tx(60), y: ty(27), len: ty(5), k: 0.55, kind: 'warm' });
    S.rimLight({ shape: 'shaft', x: tx(17), y: ty(6), w: tx(17), dir: [0.35, 1], len: ty(24), k: 0.7, kind: 'cool' });
    falloff(S, { top: 0.12, bottom: 0.05 });
  },
};

const s3 = {
  name: 'Study', landmark: 'The keeper’s study: bookcases to the ceiling, a reading lamp, one high window.',
  k: { far: [0.1, 0.1], mid: [0.4, 0.34] },
  farDepth: 0.4,
  paint(S) {
    farPlane(S, { horizon: S.H * 1.2, tone: 1, seed: 33, skyline: false, sky: [H[0], H[1], H[2], H[3], H[4]] });
    const p = S.wall;
    wallMass(S, { seed: 143, style: 'ashlar', v: 1 });
    for (const x of [tx(1), tx(25)]) A.shelves(p, x, ty(2), tx(8), ty(14), { v: 2, seed: x });
    A.window_(p, tx(15), ty(2), tx(4), ty(5), { v: 2, glaze: 'cut', shape: 'gothic' });
    A.lantern(p, tx(16) + 8, ty(1), ty(8));
    S.light({ shape: 'cone', x: tx(16) + 8, y: ty(8), r: ty(8), k: 0.6, kind: 'warm', spread: 1.1 });
    S.light({ shape: 'shaft', x: tx(15), y: ty(4), w: tx(4), dir: [0.2, 1], len: ty(10), k: 0.4, kind: 'cool' });
    S.rimLight({ x: tx(16) + 8, y: ty(8), r: 240, k: 0.8, kind: 'warm' });
  },
};

const r15 = {
  name: 'Colossi', landmark: 'Two hooded colossi hold their swords point down either side of a tall window onto the Heart.',
  k: { far: [0.1, 0.1], mid: [0.4, 0.34] },
  paint(S) {
    const f = S.far; A.sky(f, f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0, { ramp: [H[0], H[1], H[3], H[5], H[7]] });
    const p = S.wall;
    wallMass(S, { seed: 151, style: 'ashlar' });
    A.opening(p, tx(17), ty(1), tx(6), ty(15), { shape: 'gothic', v: 2, ring: 6 });
    A.colossus(p, tx(9), ty(17), 240, { v: 2, ls: 1 });
    A.colossus(p, tx(31), ty(17), 240, { v: 2, ls: -1 });
    S.light({ shape: 'shaft', x: tx(17), y: ty(4), w: tx(6), dir: [0, 1], len: ty(14), k: 0.75, kind: 'warm' });
    S.rimLight({ x: tx(20), y: ty(8), r: 360, k: 0.7, kind: 'warm' });
    falloff(S, { top: 0.1, bottom: 0.05 });
  },
};

// ================================================================ THE HEART (boss arena) ============
// The Heart: a colossal furnace porthole (iron rim, 16 radial bars, a hub) centred on the boss's
// home position, wider than the screen is tall, so the boss is always seen framed by it (a
// mandorla). It answers each phase as a render-only back-wall overlay reading world.chapter.boss:
//   1 dark glass, a molten seam along the bottom of the rim
//   2 molten metal fills the lower panes (the furnace is filling); a pour runs down the far wall
//   3 every pane glows, the iron rim cracks open white-hot
//   defeated: the panes go dark, a cool shaft falls through a cracked roof.
// Pane glow stays at the low warm haze steps (L0-L2): the boss sprite and its attacks keep the
// peak contrast. Attacks, timing and hitboxes are untouched.
const HX = tx(20) + 8, HY = ty(7) + 8, HR = 150;
function heartRing(p, fill) {
  const nb = 16, step = Math.PI * 2 / nb;
  for (let y = Math.max(0, HY - HR - 2); y < HY + HR + 2; y++) for (let x = HX - HR - 2; x < HX + HR + 2; x++) {
    const dx = x - HX, dy = y - HY, d = Math.sqrt(dx * dx + dy * dy);
    if (d > HR) continue;
    const ang = Math.atan2(dy, dx), a = ((ang % step) + step) % step, bar = Math.min(a, step - a) * d;
    let c;
    if (d > HR - 12) c = d > HR - 2 ? R[1] : d > HR - 4 ? (dy > 0 ? R[2] : R[4]) : (Math.round((ang + Math.PI) / (Math.PI * 2) * 64) % 2 === 0 && Math.abs(d - (HR - 8)) < 1.2) ? R[5] : R[3];
    else if (d > HR * 0.56 - 3 && d < HR * 0.56 + 3) c = d < HR * 0.56 - 1 ? R[4] : R[2];
    else if (d < 30) c = d > 27 ? R[4] : d > 24 ? R[1] : R[2];
    else if (bar < 3) c = bar < 1 ? R[3] : R[2];
    else c = fill(x, y, d, ang);
    if (c != null) p.set(x, y, c);
  }
}
const arena = {
  name: 'Heart furnace', landmark: 'A colossal furnace porthole frames the boss; its glass fills with metal phase by phase.',
  k: { far: [0.1, 0.1], mid: [0.42, 0.36] },
  paint(S) {
    interiorFar(S, [H[0], H[1], H[2], H[3], H[4]]);
    const m = S.mid;
    for (const c of [4, 36]) A.chain(m, m.lx(tx(c)), m.y0, m.y1, { v: 2 });
    const p = S.wall;
    wallMass(S, { seed: 161, style: 'ashlar' });
    for (const [c, ls] of [[1, 1], [36, -1]]) A.pier(p, tx(c), 0, tx(3), ty(19), { v: 2, ls, style: 'ashlar', bw: 48, bh: 12, seed: c, cap: 0 });
    // Shadowed recess the porthole sits in, then the porthole (dark glass, molten seam at the bottom).
    for (let y = 0; y < HY + HR + 10; y++) for (let x = HX - HR - 10; x < HX + HR + 10; x++) { const d = Math.hypot(x - HX, y - HY); if (d <= HR + 8 && d > HR) p.set(x, y, R[0]); }
    heartRing(p, (x, y, d) => (d > HR - 16 && y > HY + HR * 0.82 ? I.L[0] : R[0]));
    S.light({ shape: 'grad', x: 0, y: S.H, dir: [0, -1], len: ty(14), k: 0.55, kind: 'warm' });
    S.rimLight({ shape: 'grad', x: 0, y: S.H, dir: [0, -1], len: ty(20), k: 0.6, kind: 'warm' });
  },
  overlayKey(world) {
    const B = world.chapter && world.chapter.boss;
    if (!B) return null;
    if (B.defeated) return 'done';
    return B.phase >= 3 ? 'p3' : B.phase === 2 ? 'p2' : null;
  },
  overlays: {
    p2(S) { // the furnace fills: molten lower panes (a level line), a pour down the far wall
      const lvl = HY + HR * 0.25;
      heartRing(S.wall, (x, y) => (y > lvl ? (y < lvl + 2 ? I.L[1] : bayer(x, y) < (y > HY + HR * 0.7 ? 12 : 6) ? I.L[0] : R[1]) : null));
      for (let y = 0; y < ty(19); y++) S.wall.rect(tx(34), y, 3, 1, (y >> 2) & 1 ? I.L[1] : I.L[0]);
      S.light({ shape: 'rise', x: HX - HR, w: HR * 2, y: HY + HR, len: HR * 0.8, k: 0.5, kind: 'warm' });
    },
    p3(S) { // every pane glows; the rim cracks open
      heartRing(S.wall, (x, y) => (bayer(x, y) < (y > HY ? 12 : 6) ? I.L[0] : R[1]));
      for (let i = 0; i < 9; i++) {
        const a0 = i * 0.7 + 0.3; let r = HR - 1;
        for (let k = 0; k < 12; k++, r--) { const a = a0 + Math.sin(k * 1.3 + i) * 0.015; S.wall.set(Math.round(HX + Math.cos(a) * r), Math.round(HY + Math.sin(a) * r), k < 9 ? I.L[3] : I.L[1]); } // not E or L2: in this zone they sit too close to the slag-hazard orange
      }
      S.light({ shape: 'grad', x: 0, y: HY - HR, dir: [0, 1], len: HR * 2, k: 0.45, kind: 'warm' });
    },
    done(S) { // cooled: dead glass, cool light through the cracked roof
      heartRing(S.wall, () => R[0]);
      S.light({ shape: 'shaft', x: tx(14), y: 0, w: tx(12), dir: [0.2, 1], len: ty(19), k: 0.7, kind: 'cool' });
    },
  },
};

// ================================================================ TUTORIAL / TRAINING ===============
const tutorial = {
  name: 'Foundry yard', landmark: 'An open yard below the facility: sheds and a gate, the Spire on the horizon all the way.',
  k: { far: [0.08, 0.1], mid: [0.36, 0.3] },
  paint(S) {
    farPlane(S, { horizon: S.H * 0.7, tone: 2, seed: 201, spireX: tx(190), spireH: 150 });
    const m = S.mid;
    for (let c = 0; c < S.cols; c += 26) { const x = m.lx(tx(c)), y = m.ly(ty(14)); m.rect(x, y, 120, m.y1 - y, R[1]); m.poly([[x - 6, y], [x + 60, y - 30], [x + 126, y]], R[1]); m.rect(x + 22, y + 22, 4, 8, H[3]); m.rect(x + 28, y + 22, 4, 8, H[3]); } // small dim panes (a flat pale square read as a placeholder)
    const p = S.wall;
    for (let c = 0; c < S.cols; c += 40) A.battlement(p, tx(c), tx(c) + tx(28), ty(22), S.H - ty(22), { v: 1, seed: c });
    S.light({ shape: 'grad', x: 0, y: S.H, dir: [0.3, -0.95], len: ty(30), k: 0.6, kind: 'warm' });
    S.rimLight({ shape: 'grad', x: 0, y: 0, dir: [0, 1], len: ty(32), k: 0.5, kind: 'cool' });
  },
};

const test = {
  name: 'Testing hall', landmark: 'A long testing hall: numbered bays between iron frames, a gantry overhead.',
  k: { far: [0.1, 0.1], mid: [0.4, 0.34] },
  paint(S) {
    interiorFar(S);
    midHall(S, { top: ty(2), every: 200 });
    const p = S.wall;
    wallMass(S, { seed: 301, style: 'plate', bw: 32, bh: 24 });
    for (let c = 0; c < S.cols; c += 24) A.column(p, tx(c) + 4, 0, 8, S.H, { v: 2 });
    // Review pass 2: the bays were not actually numbered. Big stencilled bay numbers (dim) give the
    // long hall a readable distance scale without touching gameplay.
    for (let c = 12, n = 1; c < S.cols; c += 24, n++) for (const r of [16, 32]) A.stencil(p, tx(c), ty(r), String(n), { v: 3, scale: 4 });
    S.light({ shape: 'grad', x: 0, y: 0, dir: [0, 1], len: ty(40), k: 0.5, kind: 'cool' });
    S.rimLight({ shape: 'grad', x: 0, y: 0, dir: [0, 1], len: ty(44), k: 0.45, kind: 'cool' });
  },
};

export const ROOM_SCENES = {
  r01, r02, r03, s1, r04, r05,
  r06: { ...r06Trunks, variants: { trunks: r06Trunks, tank: r06Tank, lift: r06Lift } },
  r07, s2, r09, r10, r11, r12, r13, r14, s3, r15, arena, tutorial, test,
};
