# Validation results

All results here are **automated**: Node simulation, scripted-input bot, and headless Chromium. **Human playtesting is ongoing (the designer has played up to the final boss) and physical-controller testing is pending**; see [KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md). Raw logs are in [node/](node/) and [browser/](browser/).

The final build was validated end to end after every fix: the independent-review fixes, the analytics usage counters and the title-screen export.

## Summary

| Area | Result | Evidence |
|---|---|---|
| Automated tests | **223/223** pass, 0 fail: the 203 M2.1 tests unchanged plus 20 chapter tests | [node/npm-test.txt](node/npm-test.txt) |
| Node sweep (`validate-all.sh`) | **23/23 PASS** | [node/SUMMARY.txt](node/SUMMARY.txt) |
| Movement measurements | 44 core measurements **identical to M2.1**. Chapter reach envelope measured | [regression-measure-vs-m2.1.txt](regression-measure-vs-m2.1.txt), [design/MOVEMENT-REFERENCE.md](../design/MOVEMENT-REFERENCE.md) |
| Traversal | 16/16 rooms (15 + arena), 3/3 secrets, 1/1 shortcut, in each of 3 modes | `node/rooms-*.txt`, `node/secrets-*.txt`, `node/shortcuts-*.txt` |
| Full runs from a fresh save | 9/9 complete (full, 100% and shortcut × 3 modes), 0 deaths, 0 hits, all 5 weapons | `node/full*-*.json`, `node/shortcut-run-*.json` |
| Browser frame-rate independence | **IDENTICAL** to Node at 30, 60 and 144 Hz, native RAF and jittered 4–49 ms (3 runs) | [browser/](browser/) `framerate-*.txt` |
| Browser smoke test | 18/18 PASS, 0 page errors | [browser/browser-smoke.txt](browser/browser-smoke.txt) |
| Recordings | 4 captures, each checksum-matched to Node, 0 page errors | `browser/capture-*.log` |
| Independent review | 13 findings: 12 fixed, 1 intended | [DEFECT-REGISTER.md](DEFECT-REGISTER.md) |

## Automated tests (`npm test`)

The 203 tests from M2.1 still pass unchanged. They cover movement, sword, deflect, weapons, arsenal, switching, camera, HUD approval, controller, MG ground effect, stability and the sandbox and tutorial routes. `tests/chapter.test.mjs` adds 20 tests:

**Content and connections**
- Room and door content checks.
- Every door end is safe to stand on.
- Every side door can be walked back through.
- Every linked opening has a respawn point.

**Saves**
- Save round trip.
- A corrupt save is ignored.
- Unrelated preferences are untouched.
- A bad checkpoint falls back to open space.
- Developer room entry never writes the save.

**Damage, retry and death**
- Retry timings: death about 0.46 s, hazard about 0.46 s, voluntary retry 0.32 s, all within 0.3–0.6 s.
- A hit then spikes costs one heart.
- Fast repeated hazards kill.
- A retry keeps your hearts.

**Boss and persistence**
- A boss death restarts only the boss, and weapons are kept.
- A beaten boss stays beaten.
- A cleared gate room stays cleared.

**Isolation and menus**
- Leaving the chapter clears its i-frames.
- Analytics never change gameplay: the same route gives the same result with storage blocked and with it working.
- The pause menu works inside the chapter.
- The title-screen export works.

## Traversal and switching modes

Each room is played by the scripted bot from its entry with the kit a legitimate run has at that point. Times are simulated seconds of scripted input, not human times.

| Room | r01 | r02 | r03 | r04 | r05 | r06 | r07 | r08 | r09 | r10 | r11 | r12 | r13 | r14 | r15 | arena |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Assisted (s) | 9.6 | 7.2 | 12.0 | 13.8 | 6.0 | 6.8 | 11.7 | 11.5 | 16.5 | 7.6 | 9.8 | 10.8 | 8.0 | 16.6 | 5.6 | 46.0 |

Manual matches Assisted to within a few hundredths of a second. In Sequence the arena takes 90.6 s, because the bot waits for the right weapon to come up in the order. All 16 pass in all 3 modes.

**Secrets**, each run separately (Assisted): S1 26.1 s, S2 25.2 s, S3 11.8 s. **Shortcut k1** (r09 → r12): 28.3 s. Both pass in all 3 modes.

## Full runs (fresh save to the results screen)

| Run | Assisted | Manual | Sequence |
|---|---|---|---|
| Main path (`--full`) | 200.9 s | 200.7 s | 324.4 s |
| 100%, all 3 relics (`--full100`) | 197.7 s | 197.8 s | 239.5 s |
| Secrets + k1 shortcut (`--shortcut`) | 181.0 s | 181.0 s | 303.5 s |

The times shown are the in-game chapter timer. Every run has 0 deaths, 0 hits, and all 5 weapons collected. The shortcut runs assert that r04, r10 and r11 were never entered. Each 100% run also writes a local analytics export: `node/analytics-export-full100-*.json`.

## Progression and softlock checks

- **Weapons.** Each pickup is checked in the full runs. The early rocket (S2) is proven optional: the main path gets it in r10.
- **The shortcut.** k1 needs the rocket, and r12 onward completes with the k1 kit (the `--shortcut` runs).
- **Doors and openings.**
  - 42 door ends are safe for 2 s.
  - Every side door can be walked back through within 4 s.
  - Top and bottom openings lead only into secrets, and each secret has a side exit.
- **Gates.** A cleared gate room stays cleared (D5).
- **Restart from checkpoint** is always in the pause menu.

## Boss validation

- 0-hit kills in all 3 modes: 46.0, 46.0 and 90.6 s.
- In the 100% analytics, the phase transitions come at 8.5 s and 31.4 s into the fight.
- Tests cover a boss death restarting only the boss with weapons kept, and a beaten boss staying beaten.
- The chip damage from deflected orbs is limited to phase 1 (D3), and the arena routes still pass after that change.

## Robustness (open-loop)

Each room's fixed script is replayed 10 times with a random start delay (0–1.5 s), and 10 times each with random aim error of ±2° and ±4°. The table shows *clean/completed*. **A failure means the script lost sync. It does not mean the room is unfair**, because the script cannot react.

| Mode | All 10/10 in every variation | Below 10/10 (delay \| ±2° \| ±4°) |
|---|---|---|
| Assisted | r02 r03 r04 r11 r13 r14 r15 arena s3 | r01 6\|10\|10 · r05 10\|4\|1 · r06 10\|9\|0 · r07 5\|10\|10 · r08 1\|3\|0 · r09 10\|10\|8 · r10 10\|6\|6 · r12 3\|0\|0 · s1 10\|3\|0 · s2 10\|6\|8 · k1 10\|0\|1 |

Manual is nearly identical to Assisted, and Sequence is similar. Full tables: `node/robustness-*.txt`. The low values mark timing-sensitive script points, mostly long precise leaps and drifter or charger timing. They are candidates for human checking, not proof of difficulty.

## Browser validation

**Frame rate.** A run recorded in Node is replayed in headless Chromium at emulated display rates. At every rate, the final state hash, the rooms visited and the results matched Node exactly:

| Run | Steps | 30 Hz | 60 Hz | 144 Hz | native RAF | jitter 4–49 ms |
|---|---|---|---|---|---|---|
| Assisted, main path | 24353 | IDENTICAL (29.4 fps) | IDENTICAL (59.2 fps) | IDENTICAL (146.4 fps) | IDENTICAL (60 fps) | IDENTICAL (37 fps) |
| Sequence, main path | 39191 | IDENTICAL (29.4 fps) | IDENTICAL (59 fps) | IDENTICAL (145.8 fps) | IDENTICAL (60 fps) | IDENTICAL (36.9 fps) |
| Manual, 100% | 23932 | IDENTICAL (29.4 fps) | IDENTICAL (59.1 fps) | IDENTICAL (146 fps) | IDENTICAL (60 fps) | IDENTICAL (37 fps) |

The browser loop keeps the fixed 1/120 s step at every rate: 30 Hz gives about 4 steps per frame and 144 Hz about 0.8. The five rate pages ran concurrently on one machine, so the "longest frame" values in the logs reflect contention, not the game's frame cost.

**Smoke test** (`browser-smoke.mjs`):
- title screen, Begin, pause, retry, Return to title and Continue.
- New-run confirmation.
- Play-data export.
- Preferences untouched.
- Corrupt save handled.
- Tutorial and Sandbox isolated.
- Developer entry flagged.
- No page errors.

**Recordings.** Each of the 4 videos was replayed against the Node recording step by step: rooms matched, the checksum matched, and there were 0 page errors.

## Performance

- The simulation is fixed-step and frame-rate independent, as proven above.
- In headless replays, every rate reached its target (29.4, 59.2 and 146.4 fps; native RAF 60).
- No dedicated real-hardware profiling was done, and none on a physical high-refresh display. See [KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md).

## Regression report

| Area | Result |
|---|---|
| M2.1 test suite | All 203 tests pass unchanged |
| Movement | 44 measurements identical to M2.1 |
| Protected baseline | Camera D 480×270, HUD C, the MG ground effect, Assisted as the default, and sword, pogo and hook tuning are unchanged. The approval, camera, HUD and switching tests pass |
| Isolation | Every chapter hook is gated on `world.chapter`. The Tutorial and Sandbox load without chapter state (browser smoke), and leaving the chapter clears its i-frames (D2) |
