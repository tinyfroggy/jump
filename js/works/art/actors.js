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
export const HERO = {};
export const FOES = {};
export const BOSSES = {};
export const PROPS = {};
export const FRAMES = {};

let ready = false;
const inits = [];
// Actor modules register an init (baking sprites) that runs on the first Works frame.
export function onInit(fn) { inits.push(fn); if (ready) fn(); }
export function initActors() {
  if (ready) return;
  ready = true;
  for (const fn of inits) fn();
}
export const actorsReady = () => ready;

// SHEETS: every actor module also registers the sprite sheets it bakes, for the art tools
// (tools/works/art/sprite-sheet.mjs, the jump-enemy-art exporter, tools/works/reel.mjs, the lint
// test). The game never reads them. One entry per drawn thing:
//   sheet(id, { group, file, hook, states, frame })
//     group   'foe' | 'boss' | 'hero' | 'npc' | 'prop' | 'trap' | 'shot'
//     file    import.meta.url of the module that draws it
//     hook    the FOES/BOSSES/PROPS/FRAMES key it draws ('wk_carrier', 'weighmaster', 'npc', ...)
//     states  { state: frameCount }, in play order
//     frame   (state, i) => canvas, valid after initActors()
//     anchor? { x, y, base: 'feet'|'center', dx?, dy?, drawScale? } where the body sits
//             in a frame canvas (for the art tools' hitbox overlay)
// tests/editor/art-sheets.test.mjs fails when a FOES or BOSSES hook has no sheet.
export const SHEETS = {};
export function sheet(id, spec) {
  if (SHEETS[id]) throw new Error(`sheet "${id}" is registered twice`);
  SHEETS[id] = Object.freeze({ id, ...spec });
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
// Advance sheet `id` in idle time: stop when the deadline has no time left, and after one job in a
// timed-out (forced) pass so a busy page still makes progress without a long stall. Returns true
// once the whole sheet is baked.
export function warmSheetSlice(id, deadline = null) {
  const sh = SHEETS[id];
  if (!sh || warmed.has(id)) return true;
  let p = pending.get(id);
  if (!p) { p = { jobs: jobsFor(sh), k: 0 }; pending.set(id, p); }
  let ran = 0;
  while (p.k < p.jobs.length) {
    if (deadline && !deadline.didTimeout && typeof deadline.timeRemaining === 'function' && deadline.timeRemaining() <= 0) break;
    const { state, i } = p.jobs[p.k++];
    runJob(sh, state, i);
    ran++;
    if (deadline && deadline.didTimeout) break;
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
// A sheet over a (state, i) => canvas sprite function with a fixed frame count per state.
export function spriteSheet(sprite, states, extra = {}) {
  return { states: { ...states }, frame: (s, i) => sprite(s, i), ...extra };
}
