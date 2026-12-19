# Tests: where they live

`npm test` runs every `*.test.mjs` under `tests/` with `node --test` (no framework, no install).
Run one area while you work: `node --test tests/works/foes/`, `npm run test:editor`, or one file: `node --test tests/works/foes/hound.test.mjs`.
`npm run test:fast` is the inner loop (all tests except the six slow files; not a gate).
`npm run check` runs all of them on a clean copy of your last commit (see `AGENTS.md` › Workflow) and prints the slowest files with their durations. It starts the slowest files first (`SLOW_FIRST` in `tools/run-tests.mjs`): when a new file shows up near the top of that list, add it there.

```
tests/
  architecture.test.mjs   where files may live (this layout, js/README.md), every import resolves
  support/                shared helpers, never run by themselves
    works-kit.mjs           the kit for the Works rule tests: worksSim(room), flat test rooms, ScriptInput, runFrames
    harness.mjs             runs the real game simulation in Node (makeSim)
    helpers.mjs, padenv.mjs, measure.mjs        small helpers, a mocked gamepad, frame measuring
    camcourse.mjs, seqcourse.mjs, sandbox-routes.mjs, tutorial-routes.mjs      scripted courses and routes
  engine/                 the shared simulation and the older modes: movement, sword, weapons, camera,
                          controller, saves, the sandbox levels, The First Trial (chapter), M2 to M4 approvals
  editor/                 the editors' pure logic and their data (editor/ and tools/works/custom-apply.mjs)
  works/                  THE UNENDING WORKS, one folder per area, mirroring js/works/
    foes/                   each foe: its rules (<name>.test.mjs) and its editor check (<name>-editor.test.mjs)
    bosses/                 the bosses, editor-made bosses and their fight runner
    abilities/              the Hook, guns, modules
    world/                  rooms, doors, registry, maps, reachability, trials, Vessels, progress
    view/                   drawing and UI: ui, the B3 look, footing
    art/                    room art and animation timing, per district
    audio/                  the audio engine and its score
    custom/                 the editors' drawings in the game
    run/                    the mode's rules: saves, storage, death, kills, camera, frame rate, the cradle clock
```

## Rules

- **A test goes where the code it tests lives.** A Works foe's test is `tests/works/foes/<name>.test.mjs`,
  a room's is `tests/works/world/…` (or `art/` for its animation), an editor page's is `tests/editor/`.
- **Name it for what it tests, not for the folder:** `foes/hound.test.mjs`, not `foes/foes.test.mjs`.
- **Helpers live in `support/`** and end in `.mjs`, not `.test.mjs`. Import them as
  `../../support/works-kit.mjs` (from `tests/works/<area>/`) or `../support/harness.mjs` (from `tests/engine/`).
- **Imports reach the game with `../../../js/…`** from `tests/works/<area>/`, `../../js/…` from
  `tests/engine/`, `tests/editor/`, `tests/support/`.
- **Never pin a total** of rooms, foes, doors or tests; compare lists with each other
  (`AGENTS.md` › Tests that grow with the game). `works/world/registry.test.mjs` and
  `works/world/doors.test.mjs` are the examples.
- **A new folder** needs a line here and in `architecture.test.mjs`, which fails for a test left
  outside the folders above.
