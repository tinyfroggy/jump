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
