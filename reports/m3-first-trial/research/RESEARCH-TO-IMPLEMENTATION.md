# Research → implementation mapping

This maps each of the 15 rules at the end of [RESEARCH.md](RESEARCH.md) to where the chapter applies it, and how it was checked. Sources are listed in [SOURCES.md](SOURCES.md). Every URL there was opened, or is marked as not accessible. Where a rule is only partly met, the row says so.

| # | Rule (short) | Implementation | Evidence |
|---|---|---|---|
| 1 | Retry in ≤ 0.5 s | Death about 0.46 s, hazard about 0.46 s, voluntary retry 0.32 s. Snap camera, no intro replay | `tests/chapter.test.mjs` asserts 0.3–0.6 s; [death clip](../media/gameplay/clip-05-death-and-retry.mp4) |
| 2 | No death costs more than 30 s | Every door is a checkpoint, plus bells in r02 and r15. The longest room for the bot is r14 at 16.6 s; boss phases restart within the arena | [rooms-assisted.txt](../validation/node/rooms-assisted.txt) |
| 3 | Safe first use of each weapon | Every pedestal stands on solid floor, and the first required use is over floor (r02, r05, r07 shallow slag, r10, r13) | [WEAPONS.md](../design/WEAPONS.md), weapon clips |
| 4 | Introduce → develop → twist → test → rest | The zone arcs | [DIFFICULTY.md](../design/DIFFICULTY.md) |
| 5 | No ambiguous distances | Room gates are derived from the measured reach envelope. **Partly met:** r13's first gap (22 tiles) is only 0.25 tiles beyond the best measured pistol line (21.8). It is unambiguous for the intended sniper, but a pistol attempt could look "almost possible" | [MOVEMENT-REFERENCE.md](../design/MOVEMENT-REFERENCE.md), [open question](../review/OPEN-QUESTIONS.md) |
| 6 | Fair entry: a 2-tile buffer, a visible threat, 3 s safe at checkpoints | Every one of the 42 door ends idles 2 s with no hit (tested). Entry i-frames are 0.35 s. Safe-ground points avoid contact enemies | backtracking test |
| 7 | Room to recoil | Rocket and sniper rooms are wide (r11 chimney 14, r13 84 tiles long). Pedestals have open space | maps |
| 8 | Visible refresh points | Enemies, pods and spikes refresh the air via sword hits and pogo (the shared `refreshAirResources`). The sword's refresh flash is the M2 signal, unchanged | enemy clips |
| 9 | Deterministic stepping stones | Pods and drifters respawn (2.2 s and 4 s). Sentries are anchored. **Partly met:** a drifter's bob phase is random, so r08's drifter makes the scripted route sensitive to start timing (robustness 1/1 for the delay variation) | [robustness](../validation/node/robustness-assisted.txt) |
| 10 | Secrets are optional loops | S1–S3 are off the main path, hinted by signs, with rewards on safe ground. S2's rocket also exists on the main path | [SECRETS-AND-SHORTCUTS.md](../design/SECRETS-AND-SHORTCUTS.md) |
| 11 | Supported breaks only after a kit check | k1 needs the rocket (Y wall) and rocket jumping. s1 skips r04 but needs only the pistol | `--shortcuts`, `--shortcut` in 3 modes |
| 12 | No softlock states | One-way drops only lead into secrets with side exits. Cleared gates stay open. Restart from checkpoint is always available. Every side door walks back | backtracking test, review D5 fix |
| 13 | Boss attacks with startup, active and recovery phases; startup ≥ 0.6 s the first time | Slam telegraph 0.8 s; sweep 0.95 s; dive 0.65 s; volley glow 0.55 s. **Partly met:** the volley telegraph (0.55 s) is under the 0.6 s guideline, though orbs travel slowly (135 px/s) and can be deflected | `BOSS` in `boss.js` |
| 14 | Phases teach then test; phase 3 adds no new mechanic; death restarts the phase | Phases 1, 2 and 3 as designed, with a 1.8 s safe transition. **Deviation:** death restarts the *boss*, not the phase, as the plan requires ("boss death restarts only the boss") | [BOSS.md](../design/BOSS.md) |
| 15 | No unavoidable damage | Repositioning is harmless. The flood is telegraphed and its first contact spared (review D4). Hazard grace after hits (D4 decision). **Not yet automated:** an escape check for every attack in no-jump and no-ammo states. The bot beats every phase at 0 hits in 3 modes, which shows avoidability only along one route | [validation](../validation/README.md) |

## Research lessons that changed the build

- **"Retry must be nearly free"** (Celeste forgiveness article, Super Meat Boy postmortem) led to the 0.46 s death loop, the 0.32 s retry, and hazards that return you to safe ground instead of replaying the room.
- **"Teach through geometry"** (the Shovel Knight: Specter of Torment level-design deep dives) led to each pedestal sitting directly before the obstacle that needs it, with signs as a backup rather than a requirement.
- **"Optional difficulty"** (Celeste collectibles and assist interviews) led to relics in secrets that never gate progress.
- **"Boss phases teach, then test"** (Cuphead boss process, the boss design article) led to phase 1 teaching the pogo-and-strike loop, phase 2 removing the floor, and phase 3 recombining.
