---
name: jump-enemy-art
description: Draw, animate, critique or export detailed dark fantasy pixel enemies for JUMP · The Unending Works. Use for new creatures, enemy reskins, readable attack warnings, cast.js actor sprites, and Art Editor frame exports in the style of the Veil Saint, Bell Hound, Marrow Cantor and Ossuary Mimic.
---

# JUMP enemy art

Read the project rules. Work from the repository root. Open [the drawing workshop](references/workshop.md) and inspect the closest approved actor in `js/works/art/actors/` before drawing. For an art pass, preserve behavior, collision, timing, saves and placement. For a new playable enemy also consult [the integration checklist](references/wiring.md).

## Design the encounter in four poses

Write one sentence connecting the creature's former purpose, its bodily corruption and the player's decision. For example, a shrine keeps a skull sealed between two doors. When the doors part, the eye that was watching you becomes vulnerable. Give the next creature its own anatomy, ritual and movement.

1. **Rest.** Sketch a solid dark silhouette at game size. Give it one feature recognizable across a room. Cut gaps between head and shoulders, limbs or hanging ornaments.
2. **Warning.** Change the outline and concentrate light where the player should look. If the target locks, keep the warning on the actual locked coordinates.
3. **Commitment.** Draw the most extended or compressed pose first. Check the available space around the collision body. Keep harmless trim visibly distinct from the dangerous part.
4. **Recovery.** Reverse the line of action, expose a soft structure or let the support fail. The player should recognize the opening even in a still frame.

Review these extremes together before filling the animation. A crowded face, sliding feet or identical silhouettes cost more to repair across forty frames.

## Paint and animate

- Use local original pixel work. Draw at the actor's native resolution with `paint(w, h, b => { ... }).outline(ink).canvas()` from `js/works/art/astra/cast.js`. Keep an invariant canvas and pivot. The approved canvases range from 88×64 to 104×88. The small brush in `js/sprites/works.js` is an editor icon.
- Paint far appendages, main mass, organs, near limbs and highlights in depth order. Keep quiet dark surfaces beside dense carved areas. Use an angular profile, recessed sockets and a broken jawline for a skull. Shade each material as described in the workshop.
- Drive joints from shared pivots. Move attached details with their parent. Use integers and repeatable frame indices. Cache the finished canvases by state and index in `<stem>Sprite(state, i)`. Keep simulation state and randomness untouched while drawing.
- Start with eight frames per pose. Loop breathing and strides. Clamp one-shot poses to the actual event duration. In reduced motion, hold a legible key pose for each state and keep warnings visible.
- Use `put` at the feet centre for grounded actors. Pass explicit centre offsets for flyers. Check the mirrored pose. Animate defeat around the same anatomy that supports the living creature.
- Give magic a distinctive shape related to the body. Back bright marks with dark ink. Keep world-space warnings separate from replaceable body art. Check that a custom reskin still shows the warning exactly once.

## Review and deliver

Fight the enemy in the Bestiary first (`/?bestiary`, `js/works/world/bestiary.js`). Every foe in `FOE_OF` gets a pen there automatically, beside the approved roster. A drawing without a fight yet can stand there as a harmless preview, as the Pallbearer does: register a kind with `contact: false` in `world/bestiary.js` and keep its glyph out of real maps. Export using the workshop commands. Compare the first, peak and final frames at 1× and enlarged with nearest-neighbour scaling. Inspect the real room with the hero beside the enemy. Check silhouette, feet, clipping, contrast, facing, warning, vulnerability and reduced motion. Correct the weakest pose and inspect it again.

Show a gameplay image and a short loop or pose strip for the requested enemy. Include the editable export when requested. Respect the owner's one-at-a-time review cadence. Follow repository checks and picture rules for a PR. Keep review media out of game commits.
