# Gameplay regressions: M4 against M3

M4 is presentation only (M4.md §2). This page shows that gameplay did not change. Every check
below ran on the final M4 code. The logs sit next to this file. M3 references are main at
`7aff828`.

## 1. Unit tests and measurements (Node)

| Check | M3 | M4 |
|---|---|---|
| `npm test` | 223 / 223 | 246 / 246: the 223 M3 tests plus 23 new M4 tests. Only one comment changed in an M3 test (`tests/chapter.test.mjs`: the title menu's last item is now Credits). |
| `npm run measure`: 44 movement measurements | baseline | **identical**, value for value (`node/measure.txt`) |

The new tests (`tests/m4.test.mjs`, `tests/m4-pad.test.mjs`) cover:
- the settings record: validation, migration and defaults;
- composition, which must never cover a gameplay object;
- deterministic cosmetics, which never call `Math.random`;
- that menus and settings never change the world or the analytics;
- the mocked controller paths.

## 2. Node validation sweep: `node/` (23 / 23 PASS)

`tools/chapter/validate-all.sh` plays each route with the route bot in all three weapon-switching
modes (assisted, manual and sequence). It covers:
- shortcuts and secrets;
- room-by-room clears;
- the full chapter, and the full chapter at 100 %;
- shortcut runs;
- robustness (stale or edited saves, retries).

Verdicts are in `node/SUMMARY.txt`. The route outputs (`full-*`, `full100-*`) match M3 line for
line, apart from timestamps.

`node/analytics-export-*.json` are local analytics exports **from those bot runs**. They are
not human play data. No human analytics are included anywhere in M4.

## 3. Display-rate determinism in the browser: `browser/`

`tools/chapter/framerate-chapter.mjs` replays a recorded route in the real page under five frame
clocks. It compares the per-step checksum with the Node run.

| Route | Steps | M3 hash | M4 hash | 30 Hz | 60 Hz | native RAF | 144 Hz | jittered 4–49 ms |
|---|---|---|---|---|---|---|---|---|
| assisted, full | 24 353 | `c063411f` | `c063411f` | IDENTICAL | IDENTICAL | IDENTICAL | IDENTICAL | IDENTICAL |
| manual, full 100 % | 23 932 | `ae66d05` | `ae66d05` | IDENTICAL | IDENTICAL | IDENTICAL | IDENTICAL | IDENTICAL |
| sequence, full | 39 191 | `afb41e0f` | `afb41e0f` | IDENTICAL | IDENTICAL | IDENTICAL | IDENTICAL | IDENTICAL |

Frames per second in headless Chromium with software GL (SwiftShader), M3 → M4:

| Route | 30 Hz | 60 Hz | native | 144 Hz | jittered |
|---|---|---|---|---|---|
| assisted | 29.4 → 28.8 | 59.2 → 56.6 | 60 → 60 | 146.4 → 132.4 | 37.0 → 35.9 |
| manual | 29.4 → 28.5 | 59.1 → 55.6 | 60 → 59.9 | 146.0 → 127.7 | 37.0 → 35.5 |
| sequence | 29.4 → 28.8 | 59.0 → 56.8 | 60 → 60 | 145.8 → 133.2 | 36.9 → 35.9 |

All five clocks for a route run at the same time on one machine, which had other load during the
M4 runs. The fps figures are therefore a rough comparison, not a benchmark; see
`../performance/PERFORMANCE.md`. What matters here is that the result is IDENTICAL at every
rate: the fixed 1/120 s step does not depend on the frame rate.

## 4. Browser smoke: `browser/browser-smoke.txt` (19 / 19 PASS)

The M3 smoke test (18 checks in M3). It loads the game and walks through the rooms, the boss and
the results with no page errors. M4 updated it for the new title menu:
- It selects menu rows by label.
- Checks are renamed for the new labels: Begin is now New Run, and Sandbox is now Training Room.
- One check was added: a fresh profile offers New Run first and no Continue.
- One check is stricter: the New Run confirmation must default to No.

## 5. Evidence replay

`tools/m4/evidence.mjs` replays the same scripted run in M3 and M4 to take the gallery stills.
Both builds produce replay checksum `c677a055` over 24 135 steps. The recording and browser hashes
match, and the rooms match.

## 6. Saves

See `../save-compatibility/SAVE-COMPATIBILITY.md` (13 / 13). The M3 and M4 run saves are
byte-identical after the same play.
