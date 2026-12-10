# 02 — Implementation and architecture

The design rule throughout: **every experiment is a switch, and every default is the M1 behaviour.** The simulation (`js/game.js`) stays pure and deterministic at 1/120 s steps. Browser-only code (`js/main.js`, rendering, DOM input) reads the simulation and never feeds it frame-timing-dependent values.

## Experiment switches

| Switch | Lives in | Default | Selected by | Persisted? |
|---|---|---|---|---|
| Camera mode | `CAMERA.mode` (`js/config.js`) | `'A'` | `V` (overlay), `?cam=` | No |
| View size (mode D) | `VIEW_W/VIEW_H` live bindings, `setViewSize` | 384×216 | set by camera mode D | No |
| HUD mode | `HUD.mode` (`js/config.js`) | `'A'` | `U` (overlay), `?hud=` | No |
| MG air mode | `MACHINEGUN.airMode` (`js/tuning.js`) | `'current'` | `N` (overlay), `?mg=` | No |
| Switching mode | `arsenal.js` (`SWITCH_MODES`) | from saved auto-swap preference | menu, `O` (overlay), `?switch=sequence` | Manual/Assisted yes (the existing preference); **Sequence never** |
| Sequence MG rule | `SEQUENCE_RULES` (`arsenal.js`) | `'empty'` | `?mgseq=release` | No |
| Stick tuning | `js/core/stick.js`, `localStorage jump.stick` | `STICK_DEFAULTS` | pad page `P` (overlay) | Yes; `0` resets |

## Files changed since M1 (`925d23a`)

| Area | Files | Change |
|---|---|---|
| Target capability | `js/entities/enemy.js`, `hostile.js`, `js/weapons/{pistol,sniper,rpg}.js`, `js/abilities/sword.js` | `TARGET` profile (anchored, `hp: Infinity`, no AI). All knockback goes through `pushEnemy`, which ignores anchored entities. In `sword.js`, `strike()` now calls `pushEnemy`; the effect on normal enemies is identical. Per-target `hits`/`damageTaken` |
| Dummy art | `js/sprites.js`, `js/core/art.js`, `js/core/audio.js` | `enemy_training`, `enemy_training_hang` idle + flash frames (drawn by Codex gpt-6.2-sol, medium); straw hit sound |
| Controller | `js/core/stick.js` (new), `js/core/input.js`, `js/main.js` | Pure stick pipeline; per-mapping axis layout; intent-based aim-device arbitration (`MOUSE_INTENT` 8 px / 250 ms or a click; pad takes aim on a fresh press or the stick outside its deadzone); aim refreshed on frames without a sim step |
| Pad diagnostics | `js/ui/debug.js` | Page `P`: raw vs processed stick, diagram, live deadzone/hysteresis/layout, legacy A/B toggle |
| MG | `js/weapons/machinegun.js`, `js/tuning.js` | `support` and `ground` modes; ground effect = 3 downward rays, strength curve, damping, rise cap |
| Camera | `js/render/camera.js`, `js/render/screen.js`, `js/render/renderer.js`, `js/config.js` | Modes A–E; integer-scale wide view for D; level `cameraRooms` for E |
| HUD | `js/ui/hud.js` | `drawCompact` for B/C; C reads `predictNext` |
| Switching | `js/weapons/arsenal.js`, `js/ui/menu.js`, `js/game.js` | `SWITCH_MODES`, `sequenceStep`, `waitState`, `predictNext`, switching stats; menu item |
| Sandbox | `js/levels/test-room.js` | Stations I (dummies), J (MG ground effect), K (camera rooms), L (switching course). Also fixed a pre-existing 1-tile hole in every station doorway |
| Tooling | `tools/bench/{stick,mg,camera,sequence}.mjs`, `tools/capture/{camera-compare,hud-shots}.mjs`, `tools/capture/framerate.mjs` (`JUMP_QUERY`) | Benchmarks write to `reports/m2-game-feel/data/` |
| Tests | `tests/{dummy,controller,mg-ground,camera,switching,seqcourse}.test.mjs`, `tests/{camcourse,seqcourse,padenv}.mjs` | 72 new tests (112 → 184) |

## Key mechanisms

### Target capability (Phase 1)
A target is a profile, not a set of special cases scattered over hit sites. `KINDS.training` / `training_hang` spread `TARGET = { anchored, target, hp: Infinity }`. Hit tests (`enemyAt`, sword, blasts, reflected orbs) are unchanged, so targets register exactly like enemies. Only movement is suppressed: `pushEnemy` returns early for anchored entities, and `updateEnemy` pins them to their spawn point. The hook treats a target as an anchor (it pulls the player, the target stays put). A rocket that touches a target explodes with cause `enemy`, so a target is not terrain and gives no self-launch.

### Stick pipeline (Phase 3)
`feedStick(st, rx, ry, nowMs)` is pure:
1. Radial deadzone 0.15. The stick enters at 0.15 and leaves below 0.12 (hysteresis 0.03).
2. Direction is the raw direction (no snapping, smoothing, acceleration or rotation limit).
3. At neutral the last direction is kept.
4. Spring-back guard: an opposite-direction reading weaker than 0.3, while aiming or within 60 ms of a release, is treated as neutral.

`padLayout` reads the right stick from axes 2/3 on `standard` mappings and from 3/4 on non-standard pads with 6+ axes (where 2/5 are triggers resting at −1; reading 2/3 there was a pre-M2 bug). `STICK_LEGACY` reproduces the M1 pipeline for A/B comparison.

### MG ground effect (Phase 4)
This runs only while airborne, firing the held MG with ammo, aiming down (aim.y ≥ 0.6) and not in an ability.
- Three rays (left, centre, right) look for the first solid within 60 px below the feet.
- Strength goes from 0 at 60 px to 1 at 26 px, scaled by how steeply you aim.
- Lift cancels gravity × 1.25 × strength, so the player hovers where strength = 0.8 (about 34–37 px up).
- Damping of 18/s removes bounce, and the effect never pushes up faster than 45 px/s.
- It never refreshes the air jump or dash and never marks the player grounded.

### Camera (Phase 5)
Every mode runs inside the fixed simulation step with `1 − e^(−rate·dt)` smoothing, so it is frame-rate independent. A is the M1 formula, unchanged. The renderer draws the simulation camera rounded to whole pixels. **Mouse aim resolves through the simulation camera** `world.cam` at every step (`js/main.js updateAim`), as in M1. Phase 5 briefly resolved aim through the drawn camera, which made the trajectory depend on frame rate. Phase 8 caught and reverted it ([10](10-test-results.md)).

### Switching modes (Phases 6–7)
`arsenal.js` owns the mode:
- `manual`: the existing auto-swap preference off.
- `assisted`: auto-swap on, unchanged M1 behaviour.
- `sequence`: experimental, stored in `sequenceSession` only, so it is never written to settings.

`SEQUENCE_RULES` say when each weapon hands over:
- pistol, sniper, RPG: after the shot;
- MG: when empty (`empty`) or when the trigger is released (`release`);
- hook: once it resolves.

While Sequence is on, manual selection (slot keys, Q/E, wheel) is blocked and counted. An empty next weapon is waited for, never skipped. `predictNext(world)` returns one of `manual`, `never`, `none`, `ifEmpty` or `sequence` plus the weapon. It is computed from the same state the switch logic uses, and HUD C draws it. A test checks on every step that the prediction matches the switch that actually happens.
