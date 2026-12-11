# Post-merge validation (M3 merged into `main`)

`main` moved from `d67ec75` (M2.1) to merge commit `23af296`, which merges the approved M3 build
`80d7b90` without squashing. The merged tree is byte-identical to `80d7b90`. Every check below ran
from the main checkout on 2026-12-11. All results come from automated runs with **scripted input**,
not human play.

| Check | Result | Log |
|---|---|---|
| Node sweep `tools/chapter/validate-all.sh` (tests, measure, rooms, secrets, shortcuts, full, 100%, shortcut run, robustness, in 3 switching modes) | **23/23 PASS** | [node/SUMMARY.txt](node/SUMMARY.txt) |
| `npm test` | **223/223 pass** | [node/npm-test.txt](node/npm-test.txt) |
| 44 core movement measurements vs the approved M2.1 baseline (`d67ec75`) | **Identical.** Only the `_meta` generation timestamp differs. | [measure-main.txt](measure-main.txt), [measure-m2.1-d67ec75.txt](measure-m2.1-d67ec75.txt) |
| M2.1 baseline suite on `d67ec75` | 203/203 pass | [m2.1-baseline-suite-d67ec75.txt](m2.1-baseline-suite-d67ec75.txt) |
| Route results vs the delivery logs (`../node/`) | Identical for full, 100%, shortcut and robustness runs in all 3 modes. The analytics exports differ only in wall-clock timestamps (they are not stored here). | — |
| Browser smoke (title, Begin, pause, checkpoint restart, Continue, export, New run, corrupt save, Tutorial, Sandbox, dev entry, no page errors) | **18/18 PASS** | [browser/smoke.json](browser/smoke.json) |
| M2.1 settings and saves carried into the merged build (switching mode, loadout order, pad deadzone, tutorial done; then the chapter starts, saves, reloads and continues), in each of the 3 switching modes | **30/30 PASS** | [browser/compat-m2.1-settings.json](browser/compat-m2.1-settings.json), script [compat-check.mjs](compat-check.mjs) |
| Browser replay of the full chapter at 30, 60 and 144 Hz, native RAF and jittered 4–49 ms, in Assisted, Sequence and Manual | **Identical to Node in all 15 runs.** The Assisted and Sequence hashes (`c063411f`, `afb41e0f`) equal the delivery logs. Manual was recorded on the 100% route at delivery, so its main-route hash (`bd2c741c`) is new. | [browser/](browser/) |

`compat-check.mjs` needs the M2.1 build served on port 8094 (`git archive d67ec75`) and `main` on 8093.

Not covered: human play, physical controllers, real high-refresh displays (see [../KNOWN-LIMITATIONS.md](../KNOWN-LIMITATIONS.md)).
