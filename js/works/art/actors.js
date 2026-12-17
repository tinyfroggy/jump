// MV-04 actor and prop art for the Works: enemies, NPCs, the Registrar, pickups, rests, levers,
// shortcuts, hatches, lore plates, lifts, gates and crumbling blocks. Presentation only.
//
// Each hook draws one thing and returns true, or returns false/undefined to let the pre-MV-04
// drawing run. Protected B3 art (hero, Runner wk_piston, Palm wk_eye, Counterweight, levers, orbs)
// is drawn by js/works/b3/ first and never reaches these hooks.
//
//   FOES[kind](g, e, world, t, life)          kind: wk_salvager wk_carrier wk_tracker wk_choir
//   FOES[kind].dead(g, e, world, t, life)     optional: a dead foe (death, waiting, regrow). Nothing
//                                             is drawn for a dead foe without it.
//                                             life: { deadT, bornT } seconds since it was seen dying /
//                                             coming back (Infinity if never seen; render-side memory)
//   BOSSES.registrar(g, world, st, t)
//   PROPS.npc(g, world, n, t)                 n: { npc, x, bottom }   (NPCS[n.npc] in ../lore.js)
//   PROPS.pickup(g, world, pk, t)             pk: { item, gun?, module?, x, bottom }
//   PROPS.rest(g, world, r, t, { lit, here })
//   PROPS.lift(g, world, j, t, { open })
//   PROPS.hatch(g, world, u, t)
//   PROPS.lore(g, world, l, t, { near })
//   PROPS.shutter(g, world, s, t, { open })   s: { c, r0, r1 } a vertical run of 'H' cells
//   PROPS.ladder(g, world, s, t, { down })    s: { c, r0, r1 } a vertical run of ':' cells
//   PROPS.gate(g, world, gt, t, { open })     gt: { c, r } one 'G' cell of a boss arena
//   PROPS.crumble(g, world, cr, t)            cr: { c, r, state: 'idle'|'cracking'|'gone'|..., t }
//   PROPS.lever(g, world, l, t)               l: { x, bottom, on }. Levers are B3 art: return false
//                                             in B6 (b3Room) so the protected lever stays.
//   FRAMES['<sprite>_returned']               a sprite projectile the player sent back (the
//                                             Registrar's wk_reg_face) keeps a face with these frames;
//                                             without them it becomes the plain returned orb.
//   FRAMES: ART frames swapped in while a Works frame is drawn (same keys as js/sprites/works.js)
//
// Positions are world pixels (the camera is already applied). x is the centre, bottom the feet line.
//   HERO.draw(g, world, h)                    optional: draws the hero (h = heroState, ../look.js).
//                                             The Hooded Stalker (actors/hero.js) draws every pose; return
//                                             false to let the B3 surveyor draw instead.
//   HERO.death(g, world, h, t, freeze)        optional: the death freeze, t in [0, freeze); the
//                                             player is otherwise hidden 0.04 s into it.
// Actor modules register an init that paints/bakes their sprites. It runs on the first use of one
// of the module's sheets or draw hooks, not all together on the first Works frame: that frame used
// to bake every actor in the game (R-PLAY-1). Shared FRAMES projectile arrays are lazyFrames
// proxies assigned at module load, so they need no init and bake one frame on first draw.
//
// The module key is passed explicitly by the module's registration lines (`onInit('salvager', fn)`
// and `sheet(..., { init: 'salvager' })`) rather than read from import.meta.url or Error stacks:
// both change in the single-file share bundle (esbuild inlines and minifies everything under one
// page URL), which left the eight onInit-driven foes uninitialised there (R-PLAY-5).
const moduleInits = new Map();
const ensured = new Set();
const readyHooks = [];
function ensureInit(key) {
  if (!key || ensured.has(key)) return;
  ensured.add(key);
  const list = moduleInits.get(key);
  if (!list) return;
  moduleInits.delete(key);
  for (const fn of list) fn();
}
export function onActorsReady(fn) { if (ready) fn(); else readyHooks.push(fn); }
export function onInit(key, fn) {
  if (typeof key !== 'string' || !key) throw new Error('onInit needs an explicit module key');
  if (typeof fn !== 'function') throw new Error(`onInit("${key}") needs a function`);
  const list = moduleInits.get(key) || [];
  list.push(fn);
  moduleInits.set(key, list);
  if (ready) ensureInit(key);
}

// The draw hooks are wrapped so reading a hook (FOES[kind], HERO.draw, ...), calling one, or
// asking for a lazily-created property such as .dead first runs the module's init. The hook id is
// matched to the module key registered by the sheet that carries the same hook name. Plain
// property writes from the module (.anim, .dead) are stored without triggering anything.
const hookInitKeys = new Map();
const ensureHook = name => { const key = hookInitKeys.get(name); if (key) ensureInit(key); };
function hookTable() {
  const wrap = (fn, name) => {
    const invoke = function (...args) { ensureHook(name); return fn.apply(this, args); };
    return new Proxy(invoke, {
      apply(t, thisArg, args) { ensureHook(name); return fn.apply(thisArg, args); },
      get(t, prop, recv) {
        if (!(prop in t)) ensureHook(name);
        return Reflect.get(t, prop, recv);
      },
      set(t, prop, v) { t[prop] = v; return true; },
    });
  };
  const target = {};
  return new Proxy(target, {
    set(t, prop, value) {
      if (typeof value === 'function') {
        const wrapped = wrap(value, prop);
        // Replacements in tests or tools may carry properties already (e.g. .warning / .anim);
        // preserve them on the wrapper.
        for (const k of Object.keys(value)) wrapped[k] = value[k];
        t[prop] = wrapped;
      } else t[prop] = value;
      return true;
    },
  });
}
export const HERO = hookTable();
export const FOES = hookTable();
export const BOSSES = hookTable();
export const PROPS = hookTable();
export const FRAMES = {};

let ready = false;
export function initActors() {
  if (ready) return;
  ready = true;
  // No actor art is baked here: every module initialises on first use / in the idle warm, so the
  // first Works frame stays as cheap as the base game (R-PLAY-1).
  for (const fn of readyHooks.splice(0)) fn();
}
export const actorsReady = () => ready;

// SHEETS: every actor module also registers the sprite sheets it bakes, for the art tools
// (tools/works/art/sprite-sheet.mjs, the jump-enemy-art exporter, tools/works/reel.mjs, the lint
// test). The game never reads them. One entry per drawn thing:
//   sheet(id, { group, file, hook, states, frame, init? })
//     group   'foe' | 'boss' | 'hero' | 'npc' | 'prop' | 'trap' | 'shot'
//     file    import.meta.url of the module that draws it (metadata for the art tools)
//     hook    the FOES/BOSSES/PROPS/FRAMES key it draws ('wk_carrier', 'weighmaster', 'npc', ...)
//     init?   explicit module key (matching onInit(key, fn)) this sheet's frame/warmExtra and
//             hook id depend on; runs the module's init before first use. No path/stack guessing.
//     states  { state: frameCount }, in play order
//     frame   (state, i) => canvas, valid after initActors()
//     anchor? { x, y, base: 'feet'|'center', dx?, dy?, drawScale? } where the body sits
//             in a frame canvas (for the art tools' hitbox overlay)
// tests/editor/art-sheets.test.mjs fails when a FOES or BOSSES hook has no sheet.
export const SHEETS = {};
export function sheet(id, spec) {
  if (SHEETS[id]) throw new Error(`sheet "${id}" is registered twice`);
  const key = typeof spec.init === 'string' ? spec.init : '';
  if (key) for (const hook of String(spec.hook || '').split(/\s+/).filter(Boolean)) hookInitKeys.set(hook, key);
  const wrapped = fn => typeof fn === 'function' ? (...args) => { ensureInit(key); return fn(...args); } : fn;
  const out = { id, ...spec, frame: wrapped(spec.frame) };
  if (out.warmExtra) out.warmExtra = wrapped(out.warmExtra);
  SHEETS[id] = Object.freeze(out);
}
// Frame warming (SPRITE-1): every sheet is warmed once — every state × frame is requested (which
// bakes the lazy per-actor frame caches) and, when the actor's draw hook can also select a flash /
// overclock variant of that frame, `warmExtra(state, i)` bakes those too. warmSheet() is the
// synchronous room-load guarantee; warmSheetSlice() advances a sheet in short idle slices so a
// room's cast can also bake ahead while the player is still in the previous room.
const warmed = new Set();
const pending = new Map();
const sheetJobs = new WeakMap();
function jobsFor(sh) {
  let jobs = sheetJobs.get(sh);
  if (!jobs) {
    jobs = [];
    for (const [state, n] of Object.entries(sh.states)) for (let i = 0; i < n; i++) jobs.push({ state, i });
    sheetJobs.set(sh, jobs);
  }
  return jobs;
}
function runJob(sh, state, i) {
  sh.frame(state, i);
  if (typeof sh.warmExtra === 'function') sh.warmExtra(state, i);
}
export function sheetWarmed(id) { return warmed.has(id); }
export function warmSheet(id) {
  const sh = SHEETS[id];
  if (!sh) return false;
  if (warmed.has(id)) return true;
  let p = pending.get(id);
  if (!p) { p = { jobs: jobsFor(sh), k: 0 }; pending.set(id, p); }
  while (p.k < p.jobs.length) {
    const { state, i } = p.jobs[p.k++];
    runJob(sh, state, i);
  }
  pending.delete(id);
  warmed.add(id);
  return true;
}
// Advance sheet `id` in idle time: stop when either the deadline or the optional real-time
// budget (ms) runs out. A timed-out (forced) callback gets no idle time but still uses the same
// small real-time budget (or a default 8 ms slice without an explicit budget), so a busy page
// advances several frame jobs per timeout instead of one (R-PLAY-6). Returns true once the
// whole sheet is baked. A slice always bakes at least one job when there is one left, so a
// zero/negative remaining budget still makes progress and a huge sheet advances in slices
// instead of baking whole in one frame.
const FORCED_SLICE_MS = 8;
// The same slice budget is shared with the custom-foe shape warmer (js/entities/hitboxes.js)
// through js/core/idle-warm.js; re-exported here for callers that already use this module.
export { warmSliceBudget, warmSliceSpent } from '../../core/idle-warm.js';
export function warmSheetSlice(id, deadline = null, budgetMs = Infinity) {
  const sh = SHEETS[id];
  if (!sh || warmed.has(id)) return true;
  let p = pending.get(id);
  if (!p) { p = { jobs: jobsFor(sh), k: 0 }; pending.set(id, p); }
  let ran = 0;
  const t0 = performance.now();
  const budget = Number.isFinite(budgetMs) ? budgetMs : (deadline && deadline.didTimeout ? FORCED_SLICE_MS : Infinity);
  while (p.k < p.jobs.length) {
    if (ran > 0) {
      // With a real-time budget, use it rather than trusting deadline.timeRemaining():
      // Chrome hands out tiny/zero idle remainders between animation frames, which used to stop
      // warming after one frame per pass. Without a budget and without a timed-out deadline,
      // keep the old deadline behaviour.
      if (Number.isFinite(budget)) { if (performance.now() - t0 >= budget) break; }
      else if (deadline && !deadline.didTimeout && typeof deadline.timeRemaining === 'function' && deadline.timeRemaining() <= 0) break;
    }
    const { state, i } = p.jobs[p.k++];
    runJob(sh, state, i);
    ran++;
  }
  if (p.k >= p.jobs.length) { pending.delete(id); warmed.add(id); return true; }
  return false;
}
// A sheet cut from one baked frame list (poses(), FRAMES arrays): states name index lists.
// list() is read lazily because the frames are baked in onInit; 'hit' picks list().hit.
export function listSheet(list, slices, extra = {}) {
  return {
    states: Object.fromEntries(Object.entries(slices).map(([s, ix]) => [s, ix.length])),
    frame: (s, i) => list()[slices[s][i]],
    ...extra,
  };
}
export const span = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k);
// A lazily-computed property on an object (the scalar sibling of lazyFrames/lazyPoses): the getter
// runs `make` once on first read and caches the value. Used for boss art plates that used to bake
// every pose/phase in onInit on the first Works frame (R-PLAY-1).
export function lazyProp(obj, key, make) {
  let value, done = false;
  Object.defineProperty(obj, key, { enumerable: true, configurable: true, get() { if (!done) { value = make(); done = true; } return value; } });
  return obj;
}
// A lazy frame list for shared FRAMES projectiles: Array-compatible (length, indexing, map), but
// each frame bakes only when first read, so the first Works frame does not need to paint every
// boss projectile up front (R-PLAY-1).
export function lazyFrames(n, make) {
  const cache = new Array(n), arr = new Array(n);
  return new Proxy(arr, {
    get(t, prop, recv) {
      if (typeof prop === 'string' && /^(0|[1-9]\d*)$/.test(prop)) {
        const i = +prop;
        if (i < n) return cache[i] || (cache[i] = make(i));
      }
      return Reflect.get(t, prop, recv);
    },
    set(t, prop, v) { return Reflect.set(t, prop, v); },
  });
}
// A sheet over a (state, i) => canvas sprite function with a fixed frame count per state.
export function spriteSheet(sprite, states, extra = {}) {
  return { states: { ...states }, frame: (s, i) => sprite(s, i), ...extra };
}
