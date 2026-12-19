import { makeCanvas, canvasBytes } from '../../../core/art.js';
import { makePlateCache, plateGet, plateSet, plateRemove, worksPlateBudget } from '../plate-cache.js';
import { pen, salt, iron, reed } from './engraving.js';
import { intakeTile, intakeFittings, fittingRects } from './terrain.js';
import { paintIntakeLight, paintIntakePools, paintEdgeShadows } from './lighting.js';
import { sceneryOf, drawSky, drawLayer } from '../../custom/art.js';
import { screenRects, FIT_MODES } from '../../view/layer-fit.js';
import { gridSignature, gridSnapshot, gridDirtyCells } from '../grid.js';
import { gold, milk, fire } from '../../../core/palette.js';

const districts = {
  A: [salt, ['#252642', '#41425d', '#5f647b', '#84939a', '#b0bbb0', '#e1ceab'], '#e6eaca'],
  B: [iron, ['#2c1b34', '#59253f', '#86354a', '#ad4b4b', '#d6774f', '#edae67'], '#ffdda1'],
  C: [reed, ['#172039', '#24394c', '#345963', '#517c78', '#83a68a', '#bfc797'], '#e0f0bf'],
};
function plate(w, h, draw) {
  const canvas = makeCanvas(w, h);
  draw(pen(canvas.getContext('2d')), w, h);
  return canvas;
}

// The bridge room's (B1) two visible rectangles inside its painter's 960 x 2720 coordinate
// space: the shaft starts BRIDGE_X across, the bridge span sits at BRIDGE_Y. Single-sourced
// here (BGL-10) — the bake slices the wall/span plates by these offsets and back() blits them
// by the same constants, and the Room editor's preview imports them instead of copying 960/2448.
export const BRIDGE_X = 960, BRIDGE_Y = 2448;

// A borrowed back wall (BGL-5 wave 4): scenery.likeWall names a shipped room whose painted
// wall plate this room shows instead of its own, fitted by scenery.likeWallFit (the layer-fit
// modes; default stretch). The plate itself is baked by view/look.js (it owns SCENES, this
// module must not import it back) and handed over here through registerLikeWallPainter; with
// no painter registered — or no wall for that room — the room's own wall draws as before.
let likeWallPainter = null;
export function registerLikeWallPainter(fn) { likeWallPainter = fn; }
// Draws the borrowed wall in screen space (480x270) fitted to the room, depth 1 (it is the
// room's wall, so it moves with the room). True when a borrowed wall was drawn.
export function drawLikeWall(g, own, cam, level) {
  if (!own || typeof own.likeWall !== 'string' || !own.likeWall || own.hideWall || !likeWallPainter) return false;
  const img = likeWallPainter(own.likeWall);
  if (!img || !img.width || !img.height) return false;
  const W = level ? (level.width || level.w || 0) : 0, H = level ? (level.height || level.h || 0) : 0;
  if (!W || !H) return false;
  const fit = FIT_MODES.includes(own.likeWallFit) ? own.likeWallFit : 'stretch';
  for (const r of screenRects({ fit, layer: 'back', x: 0, y: 0, depth: 1, scale: 1 }, img.width, img.height, W, H, cam, 'full'))
    g.drawImage(img, r.x, r.y, r.w, r.h);
  return true;
}

const intakeRooms = new Set(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'B1', 'B2', 'B3', 'B4', 'B5', 'B7', 'B8', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9']);
// Lighting is fixed by the room id and its grid (the light pools are static per room;
// only the edge-shadow pass reads solid/kind, so shutters and broken walls change just
// the edges around the changed tiles). A new level instance is built on every room
// entry, so key by id + grid signature in a capped Map (the LOOK.state pattern in
// view/look.js), never by level instance; on a signature change the previous plate
// is copied and only the dirty region repainted (R7-2, patchedLightPlate below). The caps are byte
// budgets like look.js's (R2-1 sibling): these plates are room-sized, so a count of 4
// repainted the light plate on every entry outside the last four rooms.
// The per-cache byte budget must hold the largest room plate plus a neighbour, or
// crossings ping-pong: repainting B1's light plate (1440x2720 = 14.94 MiB) on every
// B1<->B2/B5 crossing (3.49 MiB each) cost ~20-30 ms on the door frame (R3-2). Both
// light caches keep the 32 MiB per-cache budget that holds B1 + several neighbours,
// and all four Works plate caches additionally share the 96 MiB global budget in
// js/works/art/plate-cache.js (R5-1, sized in R7-1), which holds the whole
// B1..B5 chain's terrain+state+light working set (~72 MiB measured). The
// edge-shadow plates are the same full-room
// canvases, so they get the same budget (the old 8 MiB could not even hold B1's
// plate plus any neighbour).
const intakePlates = makePlateCache(worksPlateBudget);
const edgeShadowPlates = makePlateCache(worksPlateBudget);
function plateKey(f) {
  return `${f.id}|${f.level.width}x${f.level.height}|${f.grid?.sig ?? (f.level ? gridSignature(f.level) : f.grid?.version)}`;
}
function basePlateKey(f) {
  return `${f.id}|${f.level.width}x${f.level.height}`;
}
// Latest painted signature per (cache, room) for the light plates: the grid a
// plate was painted for, so a signature change can diff against it and patch
// just the dirty region in place instead of repainting the room-sized plate
// (R7-2; copying the plate cost as much as repainting it on a software canvas).
// Only the signature + snapshot are kept here, never the canvas: the previous
// plate is fetched from the plate cache by its key, so an evicted plate simply
// falls back to a full paint.
const lightMemo = new WeakMap(); // plate cache -> Map baseKey -> { key, snap }
function memoFor(cache) {
  let m = lightMemo.get(cache);
  if (!m) { m = new Map(); lightMemo.set(cache, m); }
  return m;
}
// Clear the edge-shadow region a grid change can affect in `canvas` and repaint
// it: the fixed light pools (when withPools) only ever read the room id, and the
// edge shadows of a tile read its own kind/solidity and its four neighbours', so
// the affected region is the changed tiles' shadow boxes (each tile's shadows
// spill up to 23 px above, 14 px below and 12 px sideways) plus their neighbours'.
// Every tile whose shadow box meets that region is repainted exactly once under
// a clip to the region, so alpha shadows are never painted twice.
function patchLightCanvas(g, canvas, f, changed, withPools) {
  const cols = f.grid.cols, rows = f.grid.rows;
  const affected = new Set();
  for (const [c, r] of changed) {
    affected.add(c + ',' + r);
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (nc >= 0 && nr >= 0 && nc < cols && nr < rows) affected.add(nc + ',' + nr);
    }
  }
  const rects = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of affected) {
    const [c, r] = s.split(',').map(Number);
    const rc = { x: c * 16 - 12, y: r * 16 - 23, w: 40, h: 53 };
    rects.push(rc);
    minX = Math.min(minX, rc.x); minY = Math.min(minY, rc.y);
    maxX = Math.max(maxX, rc.x + rc.w); maxY = Math.max(maxY, rc.y + rc.h);
  }
  const tiles = [];
  const c0 = Math.max(0, Math.floor((minX - 12) / 16)), c1 = Math.min(cols - 1, Math.floor((maxX + 12) / 16));
  const r0 = Math.max(0, Math.floor((minY - 23) / 16)), r1 = Math.min(rows - 1, Math.floor((maxY + 14) / 16));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) tiles.push([c, r]);
  g.save();
  g.beginPath();
  for (const rc of rects) g.rect(rc.x, rc.y, rc.w, rc.h);
  g.clip();
  g.clearRect(0, 0, canvas.width, canvas.height);
  const p = pen(g);
  if (withPools) paintIntakePools(p, f.id);
  paintEdgeShadows(p, f.grid, tiles);
  g.restore();
}
function patchedLightPlate(cache, f, paintAll, withPools) {
  const base = basePlateKey(f), key = plateKey(f);
  const memo = memoFor(cache);
  let canvas = plateGet(cache, key);
  if (canvas) {
    if (memo.get(base)?.key !== key) memo.set(base, { key, snap: gridSnapshot(f.level) });
    return canvas;
  }
  const prev = memo.get(base);
  if (prev && prev.key !== key) {
    const prevCanvas = plateGet(cache, prev.key);
    const dirty = prev.snap ? gridDirtyCells(prev.snap, f.level) : null;
    if (prevCanvas && dirty && dirty.length && prevCanvas.getContext) {
      const g = prevCanvas.getContext('2d');
      if (g) {
        plateRemove(cache, prev.key);
        patchLightCanvas(g, prevCanvas, f, dirty, withPools);
        plateSet(cache, key, prevCanvas);
        memo.set(base, { key, snap: gridSnapshot(f.level) });
        return prevCanvas;
      }
    }
  }
  canvas = plate(f.level.width, f.level.height, paintAll);
  plateSet(cache, key, canvas);
  memo.set(base, { key, snap: gridSnapshot(f.level) });
  return canvas;
}
function intakePlate(f) {
  return patchedLightPlate(intakePlates, f, (p) => paintIntakeLight(p, f), true);
}

function edgeShadowPlate(f) {
  return patchedLightPlate(edgeShadowPlates, f, (p) => paintEdgeShadows(p, f.grid), false);
}

// Wall/span reuse across parallax variants (R6-3): the Astra bake state is cached per
// (room, grid sig, parallax) in look.js because the far plate is sized by the parallax
// factor k, but the wall and span plates do not depend on parallax at all — repainting
// B1's 1440x2720 wall on every parallax toggle cost ~27-36 ms for a setting change the
// wall never shows. bake() now reuses the wall/span canvases for the same painter +
// room + size + grid signature (the conservative grid invalidation is unchanged), so a
// toggle repaints only the small far plate. This cache is deliberately separate from
// the shared plate budget: a LOOK.state entry referencing a reused wall is already
// counted there through canvasBytes, so counting the wall again here would double-count
// it against the 64 MiB global budget and evict the working set. Its own 24 MiB cap
// (B1's wall+span is ~17 MiB, plus a small room) bounds the physical retention of walls
// whose state entries have been evicted; hits promote, the oldest entry goes first,
// and a lone oversized entry is kept (same rule as the plate caches).
const WALL_REUSE_BYTES = 24 * 1024 * 1024;
const wallReuse = new Map(); // `${painterSeq}|${plateKey}` -> { wall, span, bytes }
let wallReuseBytes = 0;
let roomSeq = 0;
function wallReuseGet(key) {
  const e = wallReuse.get(key);
  if (!e) return null;
  wallReuse.delete(key);
  wallReuse.set(key, e); // promote: most-recently-used goes last
  return e;
}
function wallReuseSet(key, wall, span) {
  const bytes = canvasBytes(wall) + canvasBytes(span);
  const old = wallReuse.get(key);
  if (old) { wallReuseBytes -= old.bytes; wallReuse.delete(key); }
  wallReuse.set(key, { wall, span, bytes });
  wallReuseBytes += bytes;
  while (wallReuseBytes > WALL_REUSE_BYTES && wallReuse.size > 1) {
    const [oldestKey, oldest] = wallReuse.entries().next().value;
    if (oldestKey === key) break;
    wallReuse.delete(oldestKey);
    wallReuseBytes -= oldest.bytes;
  }
}

// Draw only the part of a full-room plate that lands in the view (the env path slices its
// caches the same way). (destX,destY) is where the plate's origin sits in the current
// space, (viewX,viewY) the view's top-left in that space. Whole-rect 1:1 blits of the
// visible sub-rect paint identical pixels without declaring megapixels of source per frame.
function drawSliced(g, img, destX, destY, viewX, viewY, viewW = 480, viewH = 270) {
  if (!img) return;
  if (!Number.isFinite(img.width) || !Number.isFinite(img.height) || img.width <= 0 || img.height <= 0) {
    g.drawImage(img, destX, destY);
    return;
  }
  const sx = Math.max(0, Math.floor(viewX - destX)), sy = Math.max(0, Math.floor(viewY - destY));
  const ex = Math.min(img.width, Math.ceil(viewX + viewW - destX)), ey = Math.min(img.height, Math.ceil(viewY + viewH - destY));
  if (ex > sx && ey > sy) g.drawImage(img, sx, sy, ex - sx, ey - sy, destX + sx, destY + sy, ex - sx, ey - sy);
}

// Foreground scenery sprites for the generic astra room front(): each lintel corner and roof
// icicle is painted once into a small transparent canvas (opaque pen strokes) and blitted at its
// integer room position every frame instead of issuing hundreds of fillRects per frame (PLAY-5).
let FRONT_ART = null;
function frontArt() {
  if (FRONT_ART) return FRONT_ART;
  const shade = '#090c1d';
  const corner = makeCanvas(48, 48);
  {
    const { line, box } = pen(corner.getContext('2d'));
    line(shade, 8, 8, 39, 39, 8);
    line('#242540', 2, 8, 35, 35, 8);
    box(shade, 14, 14, 19, 19);
    box('#303049', 17, 17, 12, 12);
    box(shade, 19, 19, 8, 8);
  }
  const roof = makeCanvas(28, 14);
  {
    const { shape, box } = pen(roof.getContext('2d'));
    shape('#090d1c', 0, 0, 26, 0, 18, 10, 10, 13, 0, 10);
    box('#27253a', 4, 4, 13, 2);
  }
  FRONT_ART = { corner, roof };
  return FRONT_ART;
}

function foundry({ box, oval, line, shape }, w, h, r, seed) {
  box(r[0], 0, 0, w, h);
  for (let x = ((seed * 31) % 111) - 114; x < w + 127; x += 236) {
    for (let y = 0; y < h; y += 380) {
      for (let i = 1; i < 6; i++) {
        const a = 115 - i * 15,
          b = y + 85 + i * 32;
        oval(r[i], x, b, a, a);
        box(r[i], x - a, b, 2 * a + 1, y + 380 - b);
      }
      for (let i = -3; i <= 3; i++) {
        const a = x + i * 27,
          b = y + 160 + ((i * 17 + seed * 11) % 97);
        box(r[1], a, b, 10, y + 380 - b);
        for (let t = b + 17; t < y + 371; t += 29) box(r[0], a - 2, t, 14, 3);
        box(r[2], a, b, 3, y + 380 - b);
        box(r[1], a - 3, b + 5, 16, 3);
        box(r[1], a + 4, b - 22, 1, 26);
        for (let j = b + 12; j < y + 380; j += 8) box(r[4], a + 5, j, 2, 3);
      }
      for (let i = 0; i < 4; i++) {
        const a = x - 108 + i * 8;
        line(
          r[0],
          1,
          a,
          y,
          a,
          y + 185 - i * 22,
          x - 74,
          y + 230 - i * 22,
          x + 74,
          y + 268 - i * 22,
          x + 100,
          y + 220 - i * 22,
          x + 100,
          y,
        );
      }
      shape(
        r[0],
        x - 120,
        y + 280,
        x - 68,
        y + 313,
        x + 28,
        y + 300,
        x + 120,
        y + 263,
        x + 120,
        y + 380,
        x - 120,
        y + 380,
      );
      line(r[2], 3, x - 118, y + 279, x - 68, y + 312, x + 28, y + 299, x + 117, y + 262);
    }
  }
}
function marrow({ box, oval, line, shape }, w, h, r, seed) {
  box(r[0], 0, 0, w, h);
  for (let x = ((seed * 34) % 154) - 72; x < w + 150; x += 174) {
    for (let i = 1; i < 6; i++) {
      const a = 88 - i * 12;
      oval(r[i], x, h * 0.49, a, Math.floor(h * 0.73 - i * h * 0.09));
    }
    for (const d of [-1, 1])
      for (let j = 0; j < h; j += 84) {
        const y = j + d * 12;
        shape(
          r[1],
          x + d * 85,
          y - 44,
          x + d * 53,
          y + 8,
          x + d * 36,
          y + 56,
          x + d * 20,
          y + 74,
          x + d * 48,
          y + 30,
          x + d * 83,
          y + 25,
        );
        line(
          r[2],
          2,
          x + d * 76,
          y - 12,
          x + d * 57,
          y + 17,
          x + d * 42,
          y + 40,
          x + d * 24,
          y + 43,
          x + d * 6,
          y + 69,
        );
        line(r[2], 1, x + d * 42, y + 41, x + d * 29, y + 24, x + d * 18, y + 19);
        line(r[3], 1, x + d * 31, y + 49, x + d * 17, y + 42, x + d * 10, y + 34);
      }
    for (let i = 0; i < 4; i++) {
      const a = x - 14 + i * 10,
        b = 30 + ((i * 37 + x + 172) % 120);
      box(r[2], a, 0, 1, b);
      oval(r[2], a, b, 3, 7);
      box(r[2], a - 1, b, 3, 15);
    }
  }
}

// A skyline suspended from above as well as growing from below.
function gulf(p, w, h, r, seed) {
  const { box, line, oval } = p;
  box(r[2], 0, 0, w, h);
  for (let y = 0; y < h; y += 320) {
    const cx = ((seed * 89 + y * 3) % (w - 150)) + 75;
    box(r[3], 0, y + 46, w, 274);
    box(r[4], 0, y + 112, w, 161);
    oval(r[5], cx, y + 127, 74);
    oval(r[4], cx + 13, y + 140, 64);
    for (let i = 0; i < 2; i++)
      for (let x = 0, j = seed; x < w; x += i ? 43 : 17, j++) {
        const a = (j * 47) % 111,
          b = 5 + ((j * 13) % 18),
          top = y + 139 + a - i * 15;
        box(r[3 - i], x, top, b, y + 320 - top);
        box(r[3 - i], x + 3, top - 23, 2, 25);
        box(r[3 - i], x - 3, top + 11, b + 6, 4);
        if (i) {
          box(r[1], x, top, 2, y + 320 - top);
          for (let t = top + 18; t < y + 300; t += 14) {
            box(r[4], x + 3, t, 2, 4);
            if (b > 12) box(r[3], x + 9, t, 3, 4);
          }
        }
      }
    for (let x = (seed * 13) % 60; x < w; x += 117) {
      const end = y + 25 + ((x * 17) % 93);
      box(r[1], x, y, 21, end - y);
      box(r[2], x, y, 7, end - y - 4);
      box(r[1], x - 5, end - 11, 32, 5);
      box(r[1], x + 8, end, 2, 53);
      line(r[1], 1, x + 8, end + 13, x + 38, end + 27, x + 67, end + 29, x + 125, end - 4);
    }
    for (let j = 0; j < 3; j++) {
      const end = y + 93 + j * 17;
      line(r[3], 1, 0, end, w * 0.51, end + 13, w, end - 18);
      for (let x = 12 + j * 13; x < w; x += 47) box(r[3], x, end + 13 - Math.abs(x - w * 0.51) * 0.05, 1, 8);
    }
    line(r[1], 3, 0, y + 206, w, y + 147);
    for (let x = 0; x < w; x += 18) box(r[1], x, y + 206 - (x * 59) / w, 1, 8 + (x % 13));
  }
}
// The depth colour changes with the kind of opening, independent of the collision plane.
const air = {
  A1: ['#1d253f', '#2b3953', '#485b74', '#687d91', '#9eb5b6', '#dad9bd'],
  A3: ['#191e35', '#27304b', '#404963', '#5a718a', '#81979e', '#97b2b1'],
  A4: ['#33233b', '#523049', '#714551', '#956059', '#b3896e', '#bc9f75'],
  A5: ['#30213a', '#43314d', '#604963', '#7a6177', '#a18583', '#c5a289'],
  A6: ['#191e33', '#273852', '#344960', '#456681', '#799294', '#b0b79e'],
  A7: ['#1d2037', '#2b2c47', '#404661', '#616982', '#878d9a', '#a8aeaa'],
  B1: ['#241929', '#4b283e', '#73364a', '#af5854', '#e58f5c', '#efc487'],
  B3: ['#171628', '#332238', '#51344b', '#794752', '#a26962', '#ba8d70'],
  B5: ['#18182b', '#272039', '#462b43', '#643549', '#7f4454', '#a65b55'],
  B8: ['#211a2e', '#43243a', '#683145', '#904550', '#ae5952', '#d58456'],
  C2: ['#19182e', '#302743', '#54415b', '#725868', '#a57978', '#b19a87'],
  C3: ['#142035', '#21394a', '#305161', '#3d6972', '#578883', '#85a28b'],
  C5: ['#16182e', '#252c45', '#34465a', '#466364', '#64816f', '#929d77'],
  C7: ['#12192d', '#202943', '#354456', '#54616d', '#757e79', '#8d9988'],
};

function clamps(f) {
  const corners = [];
  for (let j = 0; j < f.grid.rows; j += 3) {
    for (let i = 0; i < f.grid.cols; i += 3) {
      if (f.id === 'B1' && j < 151 && i < 57) continue;
      if (i + 2 >= f.grid.cols || j + 2 >= f.grid.rows) continue;
      if (![0, 1, 2].every((a) => [0, 1, 2].every((b) => f.grid.authored(i + a, j + b) === '#'))) continue;
      if ((i + j) % 2 === 0 && (!i || !j || i + 3 === f.grid.cols || !f.grid.solid(i + 3, j + 1)))
        corners.push([i * 16, j * 16]);
    }
  }
  return corners;
}

function detailedIntake(f) {
  return intakeRooms.has(f.id) && !f.opts.highContrast && f.opts.detail !== 'low';
}

// One terrain tile (the per-tile body of ground() below, extracted so a grid
// change can repaint just the dirty tiles into a plate copy — R7-2). A tile's
// painting reads only its own kind/authored glyph and its four neighbours'
// solidity (slag also reads the kind above), so the caller patches the changed
// tiles plus a one-tile halo and the result matches a full repaint.
function groundTile(p, f, G, r, lip, intake, i, j) {
  const { g, box, oval, line, shape } = p;
  const solid = (x, y) => G.solid(x, y) && G.authored(x, y) !== 'H';
  const x = i * 16,
    y = j * 16,
    k = G.kind(i, j),
    a = G.authored(i, j);
  if (a === 'H' || a === ':') return;
  if (intake && (k === 'solid' || k === 'oneway' || k === 'cracked')) {
    intakeTile(p, G, f.id, i, j, lip);
    return;
  }
  if (solid(i, j)) {
          box('#111326', x, y, 16, 16);
          const top = !solid(i, j - 1),
            bottom = !solid(i, j + 1),
            l = !solid(i - 1, j),
            right = !solid(i + 1, j);
          if (top || bottom || l || right) {
            box(r[0], x + 1, y, 15, 16);
            if (r === reed) {
              for (let t = 3; t < 15; t += 3) box(r[1], x, y + t, 15, 1);
              box(r[2], x + 6, y + 1, 3, 13);
            } else if (r === iron) {
              box('#46253a', x + 1, y + 1, 14, 14);
              box('#21182d', x + 3, y + 2, 10, 11);
              box('#814150', x + 1, y + 1, 2, 12);
              box('#ab6655', x + 1, y + 13, 13, 1);
            } else for (let t = 3; t < 15; t += 4) box(r[1], x + t, y + 2, 2, 11);
            if (bottom) {
              box(r[1], x, y + 11, 16, 3);
              box(r[2], x, y + 14, 16, 1);
            }
            for (const d of [l ? 0 : -1, right ? 12 : -1])
              if (d >= 0) {
                box(r[2], x + d, y, 4, 15);
                box(r[3], x + d + 1, y + 1, 1, 12);
                box(r[0], x + d, y + 7, 4, 2);
              }
            if (top) {
              box(r[2], x, y, 16, 6);
              box(lip, x, y, 16, 2);
              box(r[3], x, y + 2, 16, 1);
              box(r[0], x, y + 5, 16, 2);
              box(r[1], x + 1, y + 7, 14, 2);
              box(r[0], x + 2, y + 3, 2, 2);
              box(r[3], x + 2, y + 3, 1, 1);
            }
          } else if ((i + 2 * j) % 7 < 2) {
            box(r[0], x, y, 15, 15);
            for (let a = 2; a < 15; a += 4) box('#111326', x + a, y + 1, 2, 13);
          } else if ((i + j * 3) % 5 === 0) {
            box(r[0], x, y, 16, 16);
            box('#111326', x + 2, y + 2, 12, 12);
            box(r[1], x + 6, y + 6, 4, 4);
          }
          if (k === 'cracked') {
            line(r[3], 2, x + 9, y, x + 5, y + 5, x + 10, y + 8, x + 6, y + 15);
            line('#101020', 1, x + 10, y, x + 6, y + 5, x + 11, y + 8, x + 7, y + 15);
            line(r[3], 1, x + 9, y + 8, x + 14, y + 5);
          }
          if (k === 'reinforced')
            for (const b of [3, 10]) {
              box(r[3], x, y + b, 16, 4);
              box(lip, x + 2, y + b, 12, 1);
            }
          if (k === 'anchor') {
            oval('#101127', x + 8, y + 8, 8);
            oval(gold, x + 8, y + 8, 6);
            oval('#121027', x + 8, y + 8, 4);
            box(milk, x + 5, y + 2, 6, 2);
          }
        } else if (k === 'oneway') {
          box('#101326', x, y, 16, 6);
          box(lip, x, y, 16, 1);
          box(r[3], x, y + 1, 16, 2);
          if (r === iron) box('#ad6859', x + 1, y + 3, 14, 2);
          else box(r[1], x + 1, y + 3, 14, 2);
          box(r[0], x + 6, y + 5, 4, 3);
          box(r[3], x + 7, y + 5, 2, 2);
        } else if (k === 'spike') {
          g.save();
          g.translate(x + 8, y + 8);
          g.rotate((({ '^': 0, '>': 1, v: 2, '<': 3 }[a] || 0) * Math.PI) / 2);
          box('#251327', -8, 4, 16, 4);
          for (const q of [-5, 0, 5]) {
            shape('#301325', q - 3, 7, q, -9, q + 3, 7);
            shape(fire, q - 2, 7, q, -7, q + 2, 7);
            box(milk, q, -7, 1, 6);
          }
          g.restore();
        } else if (k === 'slag') {
          box('#811938', x, y, 16, 16);
          if (G.kind(i, j - 1) !== 'slag') {
            box(fire, x, y, 16, 7);
            box('#fff6bc', x, y, 16, 2);
            for (let b = 0; b < 16; b += 4) box('#ff9c37', x + b, y + 2, 3, 2 + ((b + i) % 5));
          }
        }
}

function ground(f, r, lip) {
  const intake = detailedIntake(f);
  const G = f.grid;
  return plate(f.level.width, f.level.height, (p) => {
    // B1's upper left is solid padding outside the playable L. Paint its core in one pass.
    const spine = f.id === 'B1';
    if (spine) p.box('#111326', 0, 0, 59 * 16, 152 * 16);
    for (let j = 0; j < G.rows; j++)
      for (let i = spine && j < 152 ? 59 : 0; i < G.cols; i++) groundTile(p, f, G, r, lip, intake, i, j);
    if (intake) intakeFittings(p, f);
  });
}

// Repaint the given dirty tiles (changed cells plus their one-tile halo, from
// look.js) into the existing terrain plate (R7-2): clear each tile, paint
// it with the same per-tile painter a full bake uses, then repaint the intake
// fittings. A fitting whose rect touches a dirty tile can appear or vanish when
// the grid above it changes (its clear() test reads solidity), so the dirty set
// is first expanded to cover any such fitting's whole rect; the fittings are
// then repainted over the repainted tiles exactly as a full bake paints them
// (all their colours are opaque, so repainting an untouched fitting is a no-op
// visually). Returns the expanded [c, r] list actually painted, for the custom
// blocks pass in look.js. B1 spine tiles are the one-pass core fill, per tile.
function patchGround(f, canvas, cells) {
  const g = canvas.getContext && canvas.getContext('2d');
  if (!g) return cells;
  const [r, , lip] = districts[f.id[0]];
  const intake = detailedIntake(f);
  const set = new Set(cells.map(([c, rr]) => c + ',' + rr));
  if (intake) {
    for (const rc of fittingRects(f.id)) {
      let touches = false;
      for (const s of set) {
        const [c, rr] = s.split(',').map(Number);
        if (c * 16 < rc.x + rc.w && c * 16 + 16 > rc.x && rr * 16 < rc.y + rc.h && rr * 16 + 16 > rc.y) { touches = true; break; }
      }
      if (!touches) continue;
      for (let rr = Math.floor(rc.y / 16); rr <= Math.floor((rc.y + rc.h - 1) / 16); rr++)
        for (let c = Math.floor(rc.x / 16); c <= Math.floor((rc.x + rc.w - 1) / 16); c++)
          if (c >= 0 && rr >= 0 && c < f.grid.cols && rr < f.grid.rows) set.add(c + ',' + rr);
    }
  }
  const out = [...set].map(s => s.split(',').map(Number));
  const p = pen(g);
  const spine = f.id === 'B1';
  for (const [c, rr] of out) {
    g.clearRect(c * 16, rr * 16, 16, 16);
    if (spine && rr < 152 && c < 59) p.box('#111326', c * 16, rr * 16, 16, 16);
    else groundTile(p, f, f.grid, r, lip, intake, c, rr);
  }
  if (intake) intakeFittings(p, f);
  return out;
}

// opaqueWall: [fillW, fillH] when the room's wall painter first floods the whole
// canvas opaque at that size (A2's hall, A4's chapel). The parallax far plate under
// such a wall can never show, so bake() skips painting it (R5-4) and back() paints
// it lazily only if the wall is hidden in the editor scenery. A resized room larger
// than the fill keeps the far plate, since the painter then leaves transparency.
export function room(draw, animate, sky, bridge, opaqueWall = null) {
  // Identity of this room's wall/span painters, for the reuse cache above: two scenes
  // built with different painters never share a wall, however they are baked.
  const painterSeq = ++roomSeq;
  return {
    customSky: true,
    // The bake below reads only parallax (it sizes the far plate); detail/highContrast are
    // read live by back()/terrain, so they must not rebake far/wall/span (R4-5).
    bakeReads: ['parallax'],
    // Nothing the bake paints reads the live grid: far is sized by the room and
    // seeded by id, the wall/span painters receive only the pen, and clamps()
    // reads the authored map (unchanged by breaks/shutters). So look.js does not
    // key this bake by the grid signature — a wall break must not rebake the
    // room state (R7-2).
    bakeGridSensitive: false,
    // detailedIntake() switches the terrain painter on highContrast/detail, but only in
    // intake rooms; look.js keys their terrain plates by those opts only there (R2-2).
    terrainContrastSensitive: id => intakeRooms.has(id),
    bake(f) {
      const { width: w, height: h } = f.level,
        [, r] = districts[f.id[0]];
      const k = f.opts.parallax === 'off' ? 0 : f.opts.parallax === 'reduced' ? 0.11 : 0.22;
      // Capture only primitives for the lazy far painter: keeping the bake's frame
      // (and its level/world) alive in the state cache would retain whole levels.
      const fid = f.id;
      const paintFar = () => {
        const skyFn = sky || { A: gulf, B: foundry, C: marrow }[fid[0]];
        return plate(480 + Math.ceil((w - 480) * k), 270 + Math.ceil((h - 270) * k), (p, x, y) =>
          skyFn(p, x, y, air[fid] || r, +fid[1]),
        );
      };
      const farCovered = !!(opaqueWall && w <= opaqueWall[0] && h <= opaqueWall[1]);
      const far = farCovered ? null : paintFar();
      // Wall/span do not depend on parallax (R6-3) or on the live grid: their
      // painters receive only the pen, so reuse is keyed by painter + room + size.
      // The overlook has two visible rectangles, a shaft and a bridge. Keep the
      // unreachable 960 x 2448 void out of the backing store.
      const wallKey = `${painterSeq}|${basePlateKey(f)}`;
      let wallEntry = wallReuseGet(wallKey);
      if (!wallEntry) {
        const wall = bridge
          ? plate(480, h, (p) => {
              p.g.translate(-BRIDGE_X, 0);
              draw(p);
            })
          : plate(w, h, draw);
        const span = bridge
          ? plate(w, 272, (p) => {
              p.g.translate(0, -BRIDGE_Y);
              bridge(p);
            })
          : null;
        wallEntry = { wall, span };
        wallReuseSet(wallKey, wall, span);
      }
      return { far, farPaint: farCovered ? paintFar : null, wall: wallEntry.wall, span: wallEntry.span, k, corners: clamps(f) };
    },
    terrain(f) {
      const [r, , lip] = districts[f.id[0]];
      return ground(f, r, lip);
    },
    // look.js terrain-patch hook (R7-2): repaint/update only the dirty tiles of
    // an existing plate copy after a grid change. See patchGround above.
    terrainPatch(f, canvas, cells) {
      return patchGround(f, canvas, cells);
    },
    back(g, f, st) {
      const { wall, span, k } = st;
      let far = st.far;
      const x = Math.round(f.cam.x),
        y = Math.round(f.cam.y),
        t = f.opts.reduceMotion ? 0 : f.t;
      // The art editor's room settings and sky layer (js/works/custom/art.js).
      const own = sceneryOf(f.id),
        intake = intakeRooms.has(f.id);
      const drawBuiltInLight =
        intake && f.opts.detail !== 'low' && !f.opts.highContrast &&
        !(own && (own.hideWall || own.hideSky));
      const edgeShadows = !drawBuiltInLight && own?.edgeShadows === true && f.opts.detail !== 'low' && !f.opts.highContrast;
      // A hidden wall uncovers the far plate: paint it now (once, cached on the
      // bake state) for the opaque-wall rooms that skipped it at bake time (R5-4).
      if (!far && own?.hideWall && !own?.hideSky && st.farPaint) far = st.far = st.farPaint();
      if (own && own.hideSky) drawSky(g, own);
      else drawSliced(g, far, -Math.round(x * k), -Math.round(y * k), 0, 0);
      if (own) drawLayer(g, f.id, 'sky', f.cam, f.level, t, f.opts.parallax);
      // A borrowed wall (likeWall) takes the wall's place; the veil below still tints it.
      const likeDrawn = drawLikeWall(g, own, f.cam, f.level);
      g.save();
      g.translate(-x, -y);
      g.fillStyle = '#13132838';
      g.fillRect(x, y, 480, 270);
      if (!likeDrawn && !(own && own.hideWall)) {
        drawSliced(g, wall, span ? BRIDGE_X : 0, 0, x, y);
        if (span && y + 270 >= BRIDGE_Y) drawSliced(g, span, 0, BRIDGE_Y, x, y);
      }
      if (animate) animate(pen(g), t, f);
      // Static room lighting (reduced motion still draws it): behind the terrain,
      // which the renderer draws after back(), and before the shared dust below.
      if (drawBuiltInLight) {
        const light = intakePlate(f);
        if (light) drawSliced(g, light, 0, 0, x, y);
      } else if (edgeShadows) {
        const shadows = edgeShadowPlate(f);
        if (shadows) drawSliced(g, shadows, 0, 0, x, y);
      }
      if (
        f.opts.detail !== 'low' && f.opts.particles !== false &&
        !(intake && f.opts.particles === 'off') && f.id !== 'C8'
      ) {
        const lift = f.id[0] === 'B';
        g.fillStyle = lift ? '#e2966788' : '#bdc9bb70';
        for (let j = 0; j < 13; j += intake && f.opts.particles === 'reduced' ? 3 : 1) {
          const a = Math.round((j * 137 + 11 * Math.sin(t * 0.44 + j) + 600 - x * 0.34) % 540);
          const b = Math.round((j * 73 + t * (lift ? -15 : 7) + 3000 - y * 0.28) % 300);
          g.fillRect(x + ((a + 540) % 540) - 20, y + ((b + 300) % 300) - 15, 1, j % 4 ? 1 : 3);
        }
      }
      g.restore();
      if (f.opts.highContrast) {
        g.fillStyle = '#090c20a6';
        g.fillRect(0, 0, 480, 270);
      }
    },
    front(g, f, { corners }) {
      if (f.opts.detail === 'low' || detailedIntake(f)) return;
      const { box } = pen(g),
        { width: w, height: h } = f.level;
      const art = frontArt();
      for (const [x, y] of corners) {
        if (x < f.cam.x - 48 || x > f.cam.x + 480 || y < f.cam.y - 48 || y > f.cam.y + 270) continue;
        g.drawImage(art.corner, x, y);
      }
      for (let i = 0; i < w; i += 96)
        if (f.grid.solid(i / 16, 0) && f.grid.solid(i / 16 + 1, 0)) g.drawImage(art.roof, i, 0);
      for (let i = 0; i < w; i += 48) if (f.grid.solid(i / 16, f.grid.rows - 1)) box('#090d1c', i, h - 6, 16, 6);
    },
  };
}
