# Known limitations

These are stated plainly so nobody over-reads the validation.

## What was not done (pending)

| Area | Status |
|---|---|
| **Human playtesting** | **Ongoing.** The designer has playtested the chapter up to the final boss (found it difficult; balance is preserved pending further playtesting). Analytics evaluation is ongoing. Every time, completion rate and robustness number here still comes from scripted input. Nothing is a human time, score or rating. The §13.3 duration targets are untested hypotheses. |
| **Worn controller with a stuck stick** | In the approved build, a right stick resting outside its deadzone (a real pad was seen resting at 0.52) keeps taking aim back from the mouse. Workaround: unplug the pad. A fix exists on `m3-first-trial` (`4e9c0ef`) but is not merged, because the gameplay freeze excludes controller-aim changes. |
| **Physical controller** | **Pending.** Gamepad support was tested with a mocked Gamepad API (Node tests, browser smoke). No physical controller was used. |
| **Real high-refresh display** | Frame-rate checks ran in headless Chromium with emulated rates: 30, 60 and 144 Hz, native RAF, and jittered 4–49 ms frames. All matched the Node run bit for bit. No physical 144 Hz monitor was used. |
| **Audio review** | Sound effects come from the existing synthesised set. No audio pass was done for the chapter, and the recordings have no audio track. |

## Measurement caveats

- **Bot times are a floor.** The bot plays with frame-perfect, pre-planned input. Its times (main path about 201 s, 100% about 198 s, shortcut about 181 s, boss about 46 s in Assisted) say nothing about human duration.
- **Robustness is open-loop.** The robustness trials add start delay or aim error to a *fixed* script that does not react. A failure means the script lost sync, not that a human would fail. A low count (for example r01 with delayed starts: 6 clean of 10) points at timing-sensitive spots, not at measured difficulty.
- **Secrets run on their own use a developer entry** with the weapons granted. The legitimate fresh-save runs that include all secrets are `--full100` and `--shortcut`.

## Design rules only partly met

See [RESEARCH-TO-IMPLEMENTATION.md](../research/RESEARCH-TO-IMPLEMENTATION.md).
- **Rule 5:** r13's first gap (22 tiles) is right at the pistol combo's measured reach (21.8). It is intended as a sniper lesson, but a perfect pistol combo might nearly make it.
- **A rocket crossing of r13 was not verified.** It is plausible, given the measured rocket combo reach of 34.2 tiles.
- **Rule 9:** a drifter's bob and chase depend on the player's timing, so they are not fixed stepping stones.
- **Rule 13:** the phase 1 orb volley telegraph is 0.55 s, against the ≥ 0.6 s suggested for a new attack.
- **Rule 14, a deliberate deviation:** a boss death restarts the whole fight from phase 1, as MASTER-PLAN requires, not from the current phase.
- **Rule 15:** there is no automated proof that every boss attack can be escaped from every position. The evidence is the design (telegraphs ≥ 0.55 s, harmless repositioning, transitions with no attacks), 0-hit bot runs in 3 modes, and 10/10 robustness in Assisted and Manual.

## Other limitations

- **Sequence mode is slower at the boss.** It takes 90.6 s against 46 s, because openings must line up with the weapon order.
- **The art is procedural pixel art** drawn for this chapter (27 sprite keys). All five zones share one foundry tileset and backdrop.
- **Saves and analytics live in this browser's localStorage only.** Clearing site data removes them. There is no cloud sync, by design.
- **Recordings are scripted.** Every video in `media/` was produced by the deterministic input bot and is labelled as scripted. None is human gameplay.
