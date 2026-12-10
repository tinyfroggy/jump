# 08 — HUD modes

Selected with `U` (overlay) or `?hud=A|B|C`. The default is **A**, the unchanged M1 HUD.

| Mode | Shows |
|---|---|
| **A** (M1) | Full weapon row: every slot with its icon, ammo or charge bar and cooldown; sword charge |
| **B** | Current weapon only (icon, ammo/charge, cooldown) + sword charge |
| **C** | Current weapon + **the next weapon and when it will come**, from the same state the switching logic uses |

C's "next" line depends on the switching mode:
- Manual: no next weapon is shown, because nothing switches automatically.
- Assisted: "NEXT IF EMPTY", with the next weapon at 70% opacity. It reads "NO AUTO-SWAP" for a weapon that never empties (the hook) and "NOTHING LOADED" when no loaded weapon is left to swap to.
- Sequence: "NEXT AFTER SHOT", "NEXT WHEN EMPTY", "NEXT ON RELEASE" (MG release rule) or "NEXT HOOK DONE". When the next weapon is empty it adds "NEXT RELOADS ON LANDING" in red.

**C is truthful by construction and by test.** `predictNext` reads the same state as the switch logic. `tests/switching.test.mjs` checks every step of randomized play in Assisted and Sequence: every automatic switch went to the predicted weapon. On the course benchmark ([09](09-weapon-sequence.md)) there were 0 mismatches in 40 runs.

## Screenshots (scripted input, not gameplay)

Three situations × three switching modes × three HUD modes = 27 shots in `media/hud/` (metadata in `hud-shots.json`). The three comparison sheets put them side by side: rows are Manual, Assisted, Sequence; columns are HUD A, B, C.

| Situation | Sheet |
|---|---|
| Pistol fired in the air (empty) | ![pistol-air](media/hud/compare-pistol-air.png) |
| MG half-way through the magazine | ![mg-mid](media/hud/compare-mg-mid.png) |
| RPG on the ground | ![rpg-ground](media/hud/compare-rpg-ground.png) |

## Evaluation: cleaner is not the same as more usable

| Question | A | B | C |
|---|---|---|---|
| Visual load | Highest: 5 slots always visible | Lowest | Low |
| Can I see what I hold and whether it is ready? | Yes | Yes | Yes |
| Can I plan a manual switch (which other weapons are loaded)? | **Yes** | **No**: the other slots are hidden | Partly: only the next one |
| Can I tell what happens after this shot? | Only by knowing the rules | No | **Yes, stated explicitly** |
| Risk of a misleading display | Low | Low | Low by construction (tested), *if* players read the label |

What this means:
- **B is cleaner and less usable** for any mode where the player chooses weapons. In Manual and Assisted it hides exactly the information the player needs: which other weapons are loaded. It does not answer a question the other modes leave open.
- **C fits Assisted and Sequence**, where the game decides the next weapon. It turns a hidden rule into a visible one. In Manual, C shows less than A for no benefit.
- **A stays the reference for Manual.**

Both C conclusions are hypotheses. A screenshot cannot show whether a player glances at "NEXT AFTER SHOT" mid-jump or ignores it.

Observed issues to note:
- All modes draw the HUD boxes with a translucent fill, inherited from A, so terrain shows behind them. Against busy terrain B/C labels can be harder to read than A's. This is untested with people.
- The next-weapon icon in C is small (70% opacity) at 384×216.

## Recommendation

- Keep **A** as the default.
- If Assisted becomes the main mode, playtest **C** against A with Assisted.
- If Sequence is kept, use C with it, because Sequence without a prediction is a hidden rule.
- Do not adopt **B** on its own merits.

Questions for the playtest are in [11](11-designer-playtest-guide.md).
