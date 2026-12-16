# B3 · The Lower Jaw — the Works' art direction

B3 is the approved visual direction for *The Unending Works*. It was drawn in the Art Lab by Astra 6.3 (Codex `gpt-6.3-astra`, medium effort), reviewed against B and approved. It was then promoted into the build: commit 5b6c381 on `jump-art-lab-b3`, archived as the local tag `archive/art-lab-b3`.

**Direction:**
- B's city, architecture, composition and hero, made darker in content rather than in brightness.
- The supports are flayed workers whose lower jaws are bolted between their knees.
- Enemies and the boss are people fused into the machines they run.
- Hard pixel shapes, an ink outline (`#171931`) and a small accent set:
  - gold `#ffca42`;
  - milk `#fffbd5`;
  - fire `#ff4c26`, for threat and telegraphs;
  - ice `#88fffa`, for the player's side: reflected shots, the boss opening, the hero locator.

## What is drawn in B3 (and only this)

| Where | What | Code |
|---|---|---|
| Every Works room | Hero (surveyor; replaced by the Hooded Stalker in `art/actors/hero.js`, kept here as the fallback), Runner (`wk_piston`), Palm/Lookout (`wk_eye`), enemy and reflected orbs, Counterweight rivets, levers | `b3.js` `drawHero`, `foes`, `art` |
| B6 (Counterweight chamber) | Backdrop (the lab's boss chamber, mirrored), terrain, gate and spike frames, dust | `b3.js` `drawBack`, `terrain`, `sceneArt`, `drawLight` |
| B6 | The Counterweight: foreman, weight, tendons, telegraphs | `b3.js` `drawBoss` |

Everything else keeps its Works art as the fallback: the other rooms' backdrops and environments, the other enemy kinds, the Registrar, props, pickups, the HUD and the title. Where each part applies is decided in `js/works/view/look.js` (`SCENES`, `worksLook`).

## Files

- `masonry.js` holds the palette, drawing primitives, the boss-chamber scenery and the generic tile-kind terrain painter. It is the lab file without the lab approach room's press (`stage`).
- `figures.js` holds the baked sprites (`bake`). It is the lab file, verbatim.
- `b3.js` holds the drawing hooks, adapted from `js/lab/variant-b3.js` without the variant registry, the review sheets and the lab rooms.
- The lab's silhouette studies (`studies.js`) were review material and were not promoted. They remain at `archive/art-lab-b3`.

## Rules

- **Drawing only.** Nothing here reads input or changes the simulation. `tests/works/view/look.test.mjs` checks that a B6 fight drawn every frame is identical to one never drawn.
- **No new B3 rollout artwork without a brief.** Rolling B3 out to more rooms or enemies, or replacing protected B3 art, is new art drawn by Astra 6.3 (Codex `gpt-6.3-astra`), never Sol 6.2, under its own brief. Other agents and contributors may draw new actors, reskins and Art editor drawings in this style with owner review; this restriction is not a ban on drawing elsewhere.
- **Known weaknesses**, reported in the lab review:
  - the district faces repeat closely;
  - the Runner's far limbs merge at speed.
  (The lab review's grounded-camera crop of the foreman is fixed: the counterweight hangs
  lower in the room and the boss camera focus keeps the foreman and weight in frame.)
