# Known limitations

These are what M4 does not do, has not been verified for, or still gets wrong. Each one names
its evidence.

## Not verified: needs a person or real hardware

- **No human has played or reviewed M4.** Every review was done by AI agents
  (`validation/visual-review/VISUAL-REVIEW.md`), and every recording is scripted input. Start a
  human review from `designer-review/HUMAN-CHECKLIST.md`.
- **Physical controller: PENDING.** The controller paths (menus, rebinding, deadzone, glyphs)
  were tested with a mocked Gamepad API in `tests/m4-pad.test.mjs` and `tools/m4/browser-m4.mjs`.
  That is not physical gamepad testing. No physical controller was available.
- **Audio was never listened to by a person.** The music, ambience and mixer were checked by
  code review and by running in Chromium with no errors (`engineering/AUDIO.md`). There is no
  dynamic boss music: the Heart bed plays throughout the boss fight.
- **No real GPU, display or 144 Hz panel.** All performance numbers come from headless Chromium
  with SwiftShader (software GL). The 144 Hz figures come from a simulated frame clock
  (`validation/performance/PERFORMANCE.md`).
- **Fonts:** the UI uses the system monospace stack (`ui-monospace, monospace`). The look varies
  by operating system. No font is bundled, so none needs a licence.

## Performance

- **Room-entry hitch.** The first time a room is entered, one frame also builds and uploads the
  room's back and front planes. In software GL this is about 2× the M3 cost of entering a room;
  see PERFORMANCE.md for the measured numbers. The worst case can miss one 60 Hz frame. The
  simulation does not lose time, because the fixed-step accumulator catches up. Rooms in the
  3-room cache cost nothing. A possible follow-up is to pre-bake neighbouring rooms during idle
  frames.
- **Per-frame cost** is about 2× M3 in software GL, but stays far under the 144 Hz budget.

## Art still open

The full table is in VISUAL-REVIEW.md.
- **R11 Crumble tiles** keep their mauve tint on purpose: it is the gameplay signal for "this
  breaks". It is not in the zone palettes.
- **R6** The forge rooms still show a regular furnace grid in r08's back wall.
- **R4** Pipe valves with orange caps can briefly read as targets.
- **R5** r12 backdrop patches still have stepped edges.
- **R7** Spire windows sit at random heights; they don't align with the arches.
- **R8** The r01 arch still reads as a floating half-arch.
- **R10, confirmation #2** The slag works read as warm dirt or cave more than foundry slag. Their
  open air is close in texture to solid ground.
- **R13** Floor rubble is about the size of the beetle enemy. Gameplay sprites were not changed
  (gameplay freeze), so enemies have no extra outline.
- **Confirmation #3** The r06 copper pipe is close in colour to the one-way planks.
- **Confirmation #4, #5, #7, #8** A coin-like icon overlaps the third heart in one r04 still; the
  zone card briefly covers part of a ledge; HUD slot spacing in s1; the small "NEXT IF EMPTY"
  label. The last two are M3 HUD elements, unchanged.
- **R12, confirmation #9** Brightness seams in two room overview maps are probably image
  stitching, not in the game. Not verified.
- **r09 furnace landmark.** It is no longer placed. With the machine rule applied (deep, ground
  floor, clear of gameplay objects), r09 has no free spot, so the room shows only its anvil. The
  r04 bellows moved to the deep plane and is seen only through gaps in the back wall.
- **Title backdrop** reads as violet gothic more than foundry.
- **U4** The in-game panels (pause, training, dev tools, loadout) sit at different heights. The
  title-side pages share one column.

## Evidence and media

- **Recordings are scripted input** from the route bot, labelled on every clip: "SCRIPTED INPUT
  (route bot) - not human play". None is human gameplay.
- **Capture size.** The 100 % gameplay recording is 1152×648 with the game area letterboxed. The
  zone, boss and overview clips are cropped to the game and scaled ×1.5 (nearest neighbour) to
  1440×810. The menu clips are captured directly at 1440×810.
- **Concept renders** in `art-direction/concept-exploration/renders/` show the three directions
  as they were at judging time. The final look is in `gallery/after/`.
- **The before images** come from M3 (main at `7aff828`), which has the M3 art.
- **Analytics exports** in `validation/gameplay-regressions/node/analytics-export-*.json` come
  from bot runs, not people. No human analytics are included.

## Scope

- No gameplay change (M4.md §2). Tuning, rooms, enemies, the boss, saves and analytics are as in
  M3. The replay checksums are identical.
- Not merged and not pushed. M5 not started.
