// The Unending Works — where the B3 look ("The Lower Jaw", js/works/b3/) is drawn. Presentation
// only: the simulation never reads anything here, and ART frames are swapped only while drawing
// a Works frame (the chapter and the title keep their own art).
//
// B3 (protected, approved) draws the hero's dash trail (the hero itself: art/actors/hero.js, B3's
// surveyor as the fallback), the Runner (wk_piston), the
// Palm/Lookout (wk_eye) and their deaths, enemy and reflected orbs, the Counterweight's rivets,
// levers and the whole of B6. Promoted from the Art Lab hook layer (js/lab/lab.js at 5b6c381)
// without the lab's variant registry.
//
// MV-04: every room with an art module (js/works/art/rooms/) is a scene room; its module draws
// the backdrop, terrain, light and foreground. B6 routes to B3 unchanged. Actor and prop hooks
// (js/works/art/actors.js) draw everything B3 does not.
import { ART, makeCanvas } from '../../core/art.js';
import { ENV_OPTS } from '../../env/env.js';
import { onSimStep } from '../../core/step-hooks.js';
import * as B3 from '../b3/b3.js';
import { ROOM_ART } from '../art/rooms/index.js';
import { DOOR_TABLE } from '../rooms.js';
import { richGrid, gridSignature, gridSnapshot, gridDirtyCells } from '../art/grid.js';
import { HERO, FOES, BOSSES, PROPS, FRAMES, initActors } from '../art/actors.js';
import '../art/actors/index.js';
import { drawLayer, paintBlocks, reskinFrames, sceneryOf, heroRedrawn } from '../custom/art.js';
import { makePlateCache, plateGet, plateSet, plateRemove, worksPlateBudget, PLATE_GLOBAL_BUDGET_BYTES, PLATE_PER_CACHE_BYTES } from '../art/plate-cache.js';

// Rooms drawn by an art module (B6 is the lab's B3 boss chamber, mirrored).
export const SCENES = Object.fromEntries(Object.entries(ROOM_ART).filter(([, m]) => m));

// Plate caches are capped by estimated backing bytes, not by room count (R2-1): most rooms'
// plates are ~1 MB, B1's ~15 MB, so a count cap of 4 evicted cheap plates and repainted on
// every entry outside the last four rooms, while this budget keeps a whole district chain
// (and backtracks within it) warm and bounds total plate memory; the budget also holds both
// contrast variants of the largest room's terrain (~15 MB each). Entry count is a backstop
// in case a canvas reports no size. The terrain/state caches share the one global Works
// plate budget with the Astra intake/edge caches (js/works/art/plate-cache.js, R5-1), so
// the four caches together stay under the 96 MiB global budget instead of four
// independent 32 MiB budgets (96 MiB holds the measured ~72 MiB B1..B5 chain, R7-1).
export const PLATE_BUDGET_BYTES = PLATE_PER_CACHE_BYTES;
const LOOK = {
  on: false, saved: null, hero: null,
  terrain: makePlateCache(worksPlateBudget),
  state: makePlateCache(worksPlateBudget),
};

// Swapping the ART table around a scene draw (per frame) must not re-enumerate it every
// time: the [key, frames, …] entry list is computed once per frames object (stable in
// practice — B3.sceneArt or a room's sceneArt()) and cached; per call only the displaced
// ART values are saved (as a plain array, restored by index).
const swapEntries = new WeakMap();
function swapIn(frames) {
  const cacheable = frames && (typeof frames === 'object' || typeof frames === 'function');
  let entries = cacheable && swapEntries.get(frames);
  if (!entries) {
    entries = [];
    for (const [k, v] of Object.entries(frames)) if (v && v.length) entries.push(k, v);
    if (cacheable) swapEntries.set(frames, entries);
  }
  const prev = new Array(entries.length / 2);
  for (let i = 0; i < entries.length; i += 2) { prev[i / 2] = ART[entries[i]]; ART[entries[i]] = entries[i + 1]; }
  return { entries, prev };
}
function restore(saved) {
  const { entries, prev } = saved;
  for (let i = 0; i < entries.length; i += 2) ART[entries[i]] = prev[i / 2];
}

// Called at the top of every rendered frame: the Works' ART frames are in place exactly while the
// frame being drawn is a Works frame. Returns the look for this frame, or null outside the Works.
export function worksLook(world, cam) {
  const on = !!(world && world.works);
  if (on && !LOOK.on) { B3.init(); initActors(); LOOK.saved = swapIn({ ...FRAMES, ...B3.art, ...reskinFrames() }); LOOK.on = true; }
  else if (!on && LOOK.on) { restore(LOOK.saved); LOOK.saved = null; LOOK.on = false; LOOK.hero = null; }
  if (!on) return null;
  if (cam) B3.frame(cam);
  const scene = SCENES[world.works.roomId] || null;
  return { scene };
}
export const lookActive = () => LOOK.on;

// The frame context every room hook receives.
//   f = { id, world, level, cam, t, grid, opts, view: { w, h }, noHud }
//   opts: the player's presentation settings (js/env/env.js ENV_OPTS: parallax 'full'|'reduced'|
//   'off', reduceMotion, reduceFlashes, highContrast, particles, detail)
function frameOf(world, cam) {
  const level = world.level;
  return {
    id: world.works.roomId, world, level, cam, t: world.t || 0, grid: richGrid(level), opts: ENV_OPTS,
    view: { w: 480, h: 270 }, noHud: !!(typeof window !== 'undefined' && window.JUMP && window.JUMP.noHud),
  };
}
// The frame context for one rendered frame (F6): the renderer builds it once and passes it
// to every drawScene* hook instead of each rebuilding frameOf + richGrid (4-5x per frame).
export function sceneFrame(world, cam) { return frameOf(world, cam); }
// A room's baked state (scene.bake), kept within the plate byte budget and rebuilt only if
// an option a bake actually reads changes.
function stateOf(scene, f) {
  if (!scene.bake) return null;
  // The grid signature is in the key only for bakes that declare they read the
  // live grid: a bake may read it (clamps, open-rect checks), so a shutter
  // opening or a wall break must not reuse corners painted for the old grid.
  // Scenes whose bake cannot read the live grid declare bakeGridSensitive: false
  // (the Astra bake paints far/wall/span from the pen alone and clamps from the
  // authored map; B6's bake ignores the frame) and keep their state across grid
  // changes — keying them by the signature rebaked whole rooms on every wall
  // break (R7-2). A scene that declares nothing keeps the old signature key.
  // Room size is always keyed, so an editor resize never reuses a stale plate.
  // Detail/parallax are keyed only for bakes that declare they read them (R4-5, the
  // bakeReads sibling of terrainContrastSensitive): the district bake reads both, the
  // Astra bake parallax only, B6's none — keying detail for the Astra bake rebaked its
  // far/wall/span plates (~9 MiB in B1) on a toggle nothing in the bake reads, while the
  // terrain plate (keyed separately below) still repaints where it reads detail. A scene
  // that declares nothing keeps the old both-keyed behaviour. No bake reads reduceMotion
  // (live hooks freeze their time) or highContrast (back() veils it live over the bake),
  // so keying them rebaked whole rooms on every toggle in the settings menu (R2-2).
  const reads = typeof scene.bakeReads === 'function' ? scene.bakeReads(f.id) : scene.bakeReads;
  const detailKey = !reads || reads.includes('detail') ? f.opts.detail : '';
  const parallaxKey = !reads || reads.includes('parallax') ? f.opts.parallax : '';
  const gridSensitive = typeof scene.bakeGridSensitive === 'function'
    ? scene.bakeGridSensitive(f.id) : scene.bakeGridSensitive !== false;
  const sigKey = gridSensitive ? (f.grid?.sig ?? f.grid?.version ?? 0) : '';
  const dims = f.level ? `${f.level.width}x${f.level.height}` : '';
  const key = `${f.id}|${dims}|${sigKey}|${detailKey}|${parallaxKey}`;
  let st = plateGet(LOOK.state, key);
  if (!st) {
    st = scene.bake(f);
    plateSet(LOOK.state, key, st);
  }
  return st;
}

// Scene rooms: backdrop (screen space), terrain (world space), light (screen space), the world-
// space back layer after the terrain, and the foreground after every actor.
// The art editor's layers (./custom-art.js): 'sky' after the sky (room() scenes draw it themselves,
// between their sky and back wall), 'back' over the back wall, 'front' over everything.
export function drawSceneBack(g, world, cam, scene, frame = null) {
  const f = frame || frameOf(world, cam);
  scene.back(g, f, stateOf(scene, f));
  if (!sceneryOf(f.id)) return;
  const t = f.opts.reduceMotion ? 0 : f.t;
  if (!scene.customSky) drawLayer(g, f.id, 'sky', cam, f.level, t, f.opts.parallax);
  drawLayer(g, f.id, 'back', cam, f.level, t, f.opts.parallax);
}
// Latest painted signature + grid snapshot per terrain base key (room + size +
// opts + scenery tiles), for the patch path below. Only the key/snapshot are
// kept, never the canvas: the previous plate is fetched from the terrain cache
// by its key, so an evicted plate simply falls back to a full repaint.
const terrainMemo = new Map();
function haloCells(changed, cols, rows) {
  const set = new Set();
  for (const [c, r] of changed)
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const nc = c + dc, nr = r + dr;
      if (nc >= 0 && nr >= 0 && nc < cols && nr < rows) set.add(nc + ',' + nr);
    }
  return [...set].map(s => s.split(',').map(Number));
}
export function sceneTerrain(level, world, cam, scene, frame = null) {
  scene = scene || SCENES[level.def && level.def.id];
  const f = frame || (world ? frameOf(world, cam) : { id: level.def.id, level, grid: richGrid(level), opts: ENV_OPTS, view: { w: 480, h: 270 } });
  // Keyed by room + grid signature + opts (not by level instance: a new level is built on
  // every entry, so an instance key would repaint the whole room on every door crossing).
  // The signature covers the live map (shutter/ladder flags) and broken cracked walls; the
  // scenery tiles fingerprint covers custom blocks painted over the terrain.
  // highContrast/detail are keyed only for scenes whose terrain reads them (R2-2: the Astra
  // intake painter drops its detailed tiles under either; every other terrain painter, B6's
  // included, ignores both, and contrast is veiled live in back()).
  // On a signature change with a scene that can patch its terrain (the Astra
  // painter), the previous plate is patched in place — only the dirty tiles
  // (changed cells plus a one-tile halo — a tile's painting reads its
  // neighbours) are repainted — and re-keyed to the new signature, instead of
  // repainting the whole room in the reveal frame (R7-2). Grid changes in play
  // are one-way (walls stay broken, shutters stay open), and the memo snapshot
  // always describes what the canvas currently shows, so patching back (tools,
  // editor play-tests) repaints the same dirty tiles again correctly.
  const tiles = sceneryOf(f.id)?.tiles;
  const contrast = scene && (typeof scene.terrainContrastSensitive === 'function' ? scene.terrainContrastSensitive(f.id) : scene.terrainContrastSensitive);
  const sig = f.grid?.sig ?? gridSignature(f.level);
  const baseKey = `${f.id}|${f.level.width}x${f.level.height}|${contrast ? `${f.opts.highContrast ? 1 : 0}|${f.opts.detail}` : ''}|${tiles ? JSON.stringify(tiles) : ''}`;
  const key = `${baseKey}|${sig}`;
  let c = plateGet(LOOK.terrain, key);
  if (c) {
    if (terrainMemo.get(baseKey)?.key !== key)
      terrainMemo.set(baseKey, { key, snap: gridSnapshot(f.level) });
    return c;
  }
  if (scene && typeof scene.terrainPatch === 'function') {
    const prev = terrainMemo.get(baseKey);
    if (prev && prev.key !== key) {
      const prevCanvas = plateGet(LOOK.terrain, prev.key);
      const dirty = prev.snap ? gridDirtyCells(prev.snap, f.level) : null;
      if (prevCanvas && dirty && dirty.length && prevCanvas.getContext) {
        plateRemove(LOOK.terrain, prev.key);
        const cells = haloCells(dirty, f.grid.cols, f.grid.rows);
        const painted = scene.terrainPatch(f, prevCanvas, cells) || cells;
        paintBlocks(prevCanvas, f.id, f.grid, new Set(painted.map(([cc, rr]) => cc + ',' + rr)));
        plateSet(LOOK.terrain, key, prevCanvas);
        terrainMemo.set(baseKey, { key, snap: gridSnapshot(f.level) });
        return prevCanvas;
      }
    }
  }
  c = paintBlocks(scene.terrain(f, stateOf(scene, f)), f.id, f.grid);
  plateSet(LOOK.terrain, key, c);
  terrainMemo.set(baseKey, { key, snap: gridSnapshot(f.level) });
  return c;
}
export function drawSceneLight(g, world, cam, scene, frame = null) {
  scene = scene || SCENES[world.works.roomId];
  if (!scene || !scene.light) return;
  const f = frame || frameOf(world, cam);
  scene.light(g, f, stateOf(scene, f));
}
export function drawSceneWorld(g, world, cam, scene, frame = null) {
  if (!scene || !scene.world) return;
  const f = frame || frameOf(world, cam);
  scene.world(g, f, stateOf(scene, f));
}
export function drawSceneFront(g, world, cam, scene, frame = null) {
  if (!scene) return;
  const f = frame || frameOf(world, cam);
  if (scene.front) scene.front(g, f, stateOf(scene, f));
  if (sceneryOf(f.id)) drawLayer(g, f.id, 'front', cam, f.level, f.opts.reduceMotion ? 0 : f.t, f.opts.parallax);
}

// --- neighbour prefetch (R5-3) ------------------------------------------------------------------
// Scene plates used to bake lazily on the first frame after entering a room: B1's
// cold entry concentrated terrain+state+light painting (~40 MB) into one synchronous
// draw (~172 ms in the QA perf run). The chapter env scenes prefetch neighbours in a
// worker; the Works painters need a DOM canvas, so they cannot run there. Instead,
// entering a room schedules an idle-time warm of its door neighbours' plates here:
// the bake happens between frames while the player is in the previous room, and the
// door crossing itself becomes a cache hit. Where idle scheduling does not exist
// (Node tests, older Safari) nothing is scheduled and entry is exactly as before.
//
// The warmer itself is registered by js/works/run.js, which owns room building:
// it builds the neighbour's level exactly as entry would (live map, broken-wall
// flags), so the warmed plates land under the same cache keys entry will use.
let plateWarmer = null;
export function registerPlateWarmer(fn) { plateWarmer = fn; }
export function warmScenePlates(world, id) {
  if (!plateWarmer || !SCENES[id]) return false;
  // No time-based dedupe: a warmed plate can be evicted by the shared byte budget before the
  // player reaches that room, and calling the warmer again is a cheap cache hit when it is still
  // there, while a skipped re-warm left the entry cold (NEW-perf-1).
  try { plateWarmer(world, id); } catch { return false; } // a failed warm must never break play
  return true;
}
// Neighbour prefetch warms the direct exits. From a dead-end room (a side chapel or boss hall with
// one door) it also warms the rooms one step further, so leaving the dead end for a room that is
// two doors from it still finds plates baked. Direct exits of the current room stay the LRU-newest
// plates; warming the whole radius-2/3 graph at once filled the 96 MiB budget and evicted rooms
// that were about to be entered (NEW-perf-1).
function nearbyRooms(startId, maxD) {
  const out = [], seen = new Set([startId]);
  let frontier = [startId];
  for (let d = 1; d <= maxD && frontier.length; d++) {
    const next = [];
    for (const id of frontier) for (const e of DOOR_TABLE[id] || []) {
      const to = e.to;
      if (!to || seen.has(to)) continue;
      seen.add(to); out.push(to); next.push(to);
    }
    frontier = next;
  }
  return out;
}
export function scheduleNeighbourWarm(world) {
  const run = world?.works;
  if (!run?.info || typeof requestIdleCallback !== 'function') return;
  const sourceId = run.roomId;
  const exits = (DOOR_TABLE[sourceId] || []).length;
  const neighbours = nearbyRooms(sourceId, exits <= 1 ? 2 : 1).filter(id => SCENES[id]);
  if (!neighbours.length) return;
  let next = 0;
  const attempt = deadline => {
    if (!world.works || world.works.roomId !== sourceId) return; // the player moved on
    // One room plate per idle pass (or more while idle time remains); a forced/timed-out pass
    // bakes exactly one so a busy page still progresses without a long stall.
    while (next < neighbours.length) {
      if (!deadline.didTimeout && typeof deadline.timeRemaining === 'function' && deadline.timeRemaining() <= 0) {
        requestIdleCallback(attempt, { timeout: 2000 });
        return;
      }
      warmScenePlates(world, neighbours[next++]);
      if (deadline.didTimeout) break;
    }
    if (next < neighbours.length) requestIdleCallback(attempt, { timeout: 2000 });
  };
  requestIdleCallback(attempt, { timeout: 2000 });
}
// Gates and spikes in a scene room are drawn with the room's frames (B3's in B6).
export function withSceneArt(fn, scene) {
  const frames = scene && scene.sceneArt ? scene.sceneArt() : B3.sceneArt;
  const saved = swapIn(frames || {});
  try { fn(); } finally { restore(saved); }
}

export function drawLookHero(g, world) {
  if (heroRedrawn()) return false; // the art editor redrew the hero: the player_* sprites draw it
  const h = heroState(world);
  if (HERO.draw && HERO.draw(g, world, h)) return true;
  return B3.drawHero(g, world, h);
}
// Does the hero drawing hold its own sword? Then the generic slash blade is not drawn over it.
export const heroOwnsBlade = () => !heroRedrawn() && !!HERO.blade;
// The Scrivener's Ink Echo (B15): the hero's own drawing at a recorded sample, filled with ink.
// e: { x, y, f, g, vx, vy, up } (the player's box top-left, facing, grounded, speeds, flipped).
let ECHO = null;
export function drawLookEcho(g, world, e) {
  if (!LOOK.on || typeof document === 'undefined') return false;
  const p = world.player, S = 48;
  if (!ECHO) { ECHO = makeCanvas(S, S); ECHO.g = ECHO.getContext('2d'); ECHO.rim = makeCanvas(S, S); ECHO.rim.g = ECHO.rim.getContext('2d'); }
  const c = ECHO.g, vy = e.up ? -e.vy : e.vy;
  const pose = !e.g ? (vy < 0 ? 'jump' : 'fall') : Math.abs(e.vx || 0) > 20 ? 'run' : 'idle';
  const now = world.t || 0, ox = Math.round(e.x + p.w / 2) - S / 2, oy = Math.round(e.y + p.h) - S + 8;
  const h = { pose, t: now, x: e.x + p.w / 2, bottom: e.y + p.h, w: p.w, h: p.h, flip: e.f < 0, facing: e.f,
    landT: Infinity, airT: e.g ? 0 : 1, launch: null, landing: null, speed: Math.abs(e.vx || 0), vx: e.vx || 0, vy,
    grounded: !!e.g, hurt: 0, slash: null, aim: { x: e.f, y: 0 }, dead: false, anim: now, now };
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, S, S);
  c.save();
  c.translate(-ox, -oy);
  if (e.up) { c.translate(0, 2 * (e.y + p.h / 2)); c.scale(1, -1); }
  const ghost = { ...world, works: {} };
  if (!(HERO.draw && HERO.draw(c, ghost, h))) B3.drawHero(c, ghost, h);
  c.restore();
  // a lilac rim (the silhouette, one pixel out on every side), then the hero filled with ink
  const r = ECHO.rim.g;
  r.clearRect(0, 0, S, S);
  r.globalCompositeOperation = 'source-over';
  r.drawImage(ECHO, 0, 0);
  r.globalCompositeOperation = 'source-in';
  r.fillStyle = '#c7a6ff';
  r.fillRect(0, 0, S, S);
  r.globalCompositeOperation = 'source-over';
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(20,12,40,0.85)';
  c.fillRect(0, 0, S, S);
  c.globalCompositeOperation = 'source-over';
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(ECHO.rim, ox + dx, oy + dy);
  g.drawImage(ECHO, ox, oy);
  return true;
}
// The dash trail: B3 draws it in place of the player_* ghosts, unless the art editor redrew the
// hero (then the ghosts, being player_* frames, already carry the new art).
export function drawLookTrail(g, world) {
  if (heroRedrawn()) return false;
  B3.drawTrail(g, world);
  return true;
}
// life: { deadT, bornT } seconds since this foe was last seen dying / coming back (Infinity when
// not seen), remembered here per foe object, never on the foe. Hooks may ignore it. Stamped after
// every simulation step (ANIM-3: trackLives below), so a death animation starts at the step the foe
// died, not at the first frame that happened to draw it; drawing at the same world.t changes nothing.
const LIFE = new WeakMap();
function lifeOf(e, now) {
  let L = LIFE.get(e);
  if (!L || now < L.seen) L = { dead: e.dead, diedAt: -Infinity, bornAt: -Infinity, seen: now };
  if (e.dead && !L.dead) L.diedAt = now;
  if (!e.dead && L.dead) L.bornAt = now;
  L.dead = e.dead; L.seen = now;
  LIFE.set(e, L);
  return { deadT: now - L.diedAt, bornT: now - L.bornAt };
}
export function trackLives(world) {
  const now = world.t || 0;
  for (const e of world.enemies || []) lifeOf(e, now);
}
onSimStep(trackLives);
export function drawLookFoe(g, e, world, kind) {
  if (!LOOK.on) return false;
  const f = B3.foes[kind] || FOES[kind], now = world.t || 0;
  return !!(f && f(g, e, world, now, lifeOf(e, now)));
}
// Dead foes: the same B3.foes[kind] || FOES[kind] choice as the alive path, via its
// .dead(g, e, world, t, life) hook when defined — B3 kinds included, so their deaths use the
// B3 art too.
export function drawLookFoeDead(g, e, world, kind) {
  if (!LOOK.on) return false;
  const f = B3.foes[kind] || FOES[kind], now = world.t || 0;
  return !!(f && f.dead && f.dead(g, e, world, now, lifeOf(e, now)));
}
// The death freeze (the player is hidden from 0.04 s): HERO.death(g, world, h, t, freeze) may draw
// a collapse until the fade's midpoint. Nothing is drawn without the hook.
export function drawLookHeroDeath(g, world) {
  if (!LOOK.on || !HERO.death) return false;
  const f = world.works && world.works.fade;
  if (!f || f.kind !== 'death' || f.t >= f.mid) return false;
  return !!HERO.death(g, world, heroState(world), f.t, f.mid);
}
export function drawLookBoss(g, world, boss) {
  if (!LOOK.on) return false;
  if (boss.name === 'counterweight') return !!B3.drawBoss(g, world, boss.st, world.t || 0);
  const f = BOSSES[boss.name];
  return !!(f && f(g, world, boss.st, world.t || 0));
}
// Props (rests, NPCs, pickups, shortcuts, gates ...): js/works/art/actors.js PROPS.
export function drawLookProp(name, g, world, ...args) {
  if (!LOOK.on) return false;
  const f = PROPS[name];
  return !!(f && f(g, world, ...args));
}

// Glyph access for the terrain painter: solid(c, r), kind(c, r) -> 'solid'|'oneway'|'spike'|'gate'|'air'
const KIND = { '#': 'solid', '=': 'oneway', '^': 'spike', v: 'spike', '<': 'spike', '>': 'spike', G: 'gate', A: 'solid', '%': 'solid', X: 'solid', Y: 'solid', H: 'solid' };
export function gridOf(level) {
  const map = level.glyph, cols = level.cols, rows = level.rows;
  const kind = (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? 'solid' : KIND[map[r][c]] || 'air';
  return { cols, rows, kind, solid: (c, r) => kind(c, r) === 'solid', id: level.def && level.def.id };
}

// The player's drawing state for the B3 hero: pose and how long it has lasted, plus the moments an
// animator needs (take-off, landing, hurt, sword strike, hook pull). Kept here, not on the player.
//   pose: 'idle'|'run'|'jump'|'fall'|'wall'|'dash'|'hook'
//   x, bottom: feet centre (world px)   flip: facing left (locked while a strike runs: ANIM-2)
//   facing: the drawn facing (-1 | 1)   t: seconds in this pose, stamped by the simulation step
//   landT: seconds since the last landing (Infinity if none)   airT: seconds airborne
//   launch, landing: { x, y, t } at the feet for 0.15 s after an upward take-off / a landing, else
//     null; t is seconds since the transition. Launch x, y are the grounded feet of the step
//     before take-off; landing x, y are the feet on the first grounded step.
//   speed: |vx|   vx, vy   hurt: 0..1 (fresh hit = 1)   slash: the sword slash or null
//   aim: { x, y } unit   dead: the death fade is running
// The hero's raw pose this step, before the drawing picks a frame.
function rawPose(p) {
  const vy = p.gravSign === -1 ? -p.vy : p.vy; // as the hero feels it (the Gravity Bell turns it over)
  const sliding = !p.grounded && vy > 0 && (p.touchL || p.touchR) && Math.abs(p.vx) < 1;
  let pose = 'idle';
  if (sliding) pose = 'wall';
  else if (p.ability && p.ability.kind === 'hookPull') pose = 'hook';
  else if (p.ability && p.ability.pose) pose = 'dash';
  else if (!p.grounded) pose = vy < 0 ? 'jump' : 'fall';
  else if (Math.abs(p.vx) > 20) pose = 'run';
  return { pose, vy, sliding };
}
// The pose bookkeeping: when the pose began, the take-off and the landing, the facing a strike
// locked. Run after every simulation step (onSimStep below, ANIM-3), so every moment is stamped at
// the step it happened in, whatever the render rate; a render then only reads it (calling it again
// at the same world.t changes nothing). Kept here, never on the player.
export function trackHero(world) {
  const p = world.player, now = world.t || 0;
  if (!p) return null;
  const { pose, vy } = rawPose(p);
  const level = world.level;
  const roomId = (world.works && world.works.roomId) || (level && level.def && level.def.id) || null;
  const feetX = p.x + p.w / 2, feetY = p.y + p.h;
  let h = LOOK.hero;
  if (!h || now < h.since || now < h.lastNow || h.level !== level || h.player !== p || h.roomId !== roomId) {
    h = LOOK.hero = { pose, since: now, grounded: p.grounded, airAt: now,
      launch: null, landing: null, groundFeet: null, strike: null, strikeFacing: p.facing,
      level, player: p, roomId, lastNow: now };
  }
  if (p.grounded && !h.grounded) {
    h.landing = { x: feetX, y: feetY, at: now };
  }
  if (!p.grounded && h.grounded) {
    h.airAt = now;
    // Anchor the launch to the last grounded feet seen (the step before take-off).
    if (vy < 0 && h.groundFeet) h.launch = { x: h.groundFeet.x, y: h.groundFeet.y, at: now };
  }
  if (p.grounded) h.groundFeet = { x: feetX, y: feetY };
  h.grounded = p.grounded;
  h.lastNow = now;
  if (pose !== h.pose) { h.pose = pose; h.since = now; }
  // A strike (the sword slash, or a sword dash without one) locks the drawn facing for as long as
  // it runs, the same way it locks its hitbox (ANIM-2): its own horizontal direction, or for a
  // straight up/down strike the facing it began with.
  const strike = (world.sword && world.sword.slash) || (p.ability && p.ability.kind === 'swordDash' ? p.ability : null);
  if (strike !== h.strike) { h.strike = strike; h.strikeFacing = p.facing; }
  return h;
}
// The facing a strike locks, or null when none runs (the live facing is drawn).
function strikeFacing(h) {
  const s = h.strike;
  if (!s) return null;
  if (s.face === 1 || s.face === -1) return s.face;
  const d = s.dir;
  if (d && Math.abs(d.x) > 1e-6) return Math.sign(d.x);
  return h.strikeFacing < 0 ? -1 : 1;
}
onSimStep(trackHero);

export function heroState(world) {
  const p = world.player, now = world.t || 0;
  const { pose, vy, sliding } = rawPose(p);
  const h = trackHero(world);
  const feetX = p.x + p.w / 2, feetY = p.y + p.h;
  const f = world.works && world.works.fade;
  const launchT = h.launch ? now - h.launch.at : Infinity;
  const landingT = h.landing ? now - h.landing.at : Infinity;
  const locked = strikeFacing(h);
  const facing = locked ?? p.facing;
  return {
    pose, t: now - h.since, x: feetX, bottom: feetY, w: p.w, h: p.h,
    flip: sliding && locked == null ? !!p.touchL : facing < 0, facing,
    landT: landingT, airT: p.grounded ? 0 : now - h.airAt,
    launch: launchT < 0.15 ? { x: h.launch.x, y: h.launch.y, t: launchT } : null,
    landing: landingT < 0.15 ? { x: h.landing.x, y: h.landing.y, t: landingT } : null,
    speed: Math.abs(p.vx), vx: p.vx, vy, grounded: !!p.grounded,
    hurt: p.iframeT > 0 ? Math.min(1, p.iframeT) : 0, slash: (world.sword && world.sword.slash) || null,
    aim: p.aim || { x: p.facing, y: 0 }, dead: !!(f && f.hide), anim: p.animT || 0, now,
  };
}
