# 09 — Weapon switching: Manual, Assisted, Sequence

> All course results here come from a **scripted player** (`tests/seqcourse.mjs`). It does not model human decision time, hesitation or reaction cost. **Nothing here supports making mandatory automatic sequencing the core identity of the game.** That needs human playtesting.

## Modes

Set under *Weapon switching* in the menu, with `O` (overlay), or with `?switch=sequence`.

| Mode | Behaviour | Saved? |
|---|---|---|
| **Manual** | You choose weapons (slots 1–5, Q/E, wheel). An empty weapon stays selected | Yes (the existing auto-swap preference, off) |
| **Assisted** | Manual + M1 auto-swap: an emptied weapon hands over to the next loaded one | Yes (auto-swap on). **Default for new players, unchanged** |
| **Sequence** (experiment) | The loadout order *is* the order of use. Each weapon hands over by rule; manual selection is disabled | **Never.** Session only, so it cannot overwrite the saved preference or loadout |

Sequence hand-over rules (`SEQUENCE_RULES`):
- pistol, sniper, RPG: after the shot;
- MG: when the magazine is empty (`empty`, default) or when the trigger is released (`release`, `?mgseq=release`);
- hook: once the hook interaction ends (pull done, released, retracted or dropped).

## Integrity rules (all tested, `tests/switching.test.mjs`, 12 tests)

- Sequence is never the default. Entering and leaving it never rewrites saved settings or the loadout.
- Manual selection (keys, Q/E, wheel) is blocked during Sequence and counted as `blockedSwitches`.
- One held trigger never fires two weapons (MG → RPG).
- No skipping: an empty next weapon is waited for, with feedback, and landing reloads it.
- No loops, no duplication, no cooldown circumvention. A two-weapon loadout test showed RPG → pistol → RPG blocked by the RPG cooldown, firing only after 0.7 s.
- Hook state never leaks; respawn restarts the sequence at slot 1.
- Assisted is unchanged from M1.
- HUD C's prediction matches every automatic switch ([08](08-hud-modes.md)).

## The standardized course (station L)

Four obstacles. Each needs a weapon, and each has several answers:

| # | Obstacle | Weapons that clear it | Movement alone |
|---|---|---|---|
| 1 | 12-tile step | pistol, sniper, RPG, hook | no |
| 2 | 22-tile gap, landing 6 lower | pistol, sniper, RPG, hook | no |
| 3 | 15-tile pit | pistol, sniper, RPG, MG, hook | no |
| 4 | 16-tile wall | RPG, hook | no |

**Fairness is checked, not assumed.** The answer table above is not hand-written. It comes from a search over jump, double jump, sword-dash angles and timings plus one weapon use. A technique only counts if it still works when the start position shifts by ±4 px. A test asserts that movement alone clears nothing, every obstacle has ≥ 2 answers, and every weapon answers at least one obstacle.

**A miss leaves a way back.** You fall to the start floor, a ladder of steps climbs out of gap 2, and the pit is shallow.

**The same policy runs in every mode:**
- Use the held weapon if it clears the obstacle.
- Manual/Assisted press a slot key for another weapon if not.
- Sequence must *spend* a weapon that can't clear it: fire it straight up while standing, or hold the MG until it is empty under the `empty` rule.
- Every mode waits for the sword-dash recharge before an attempt.

## Results (`data/sequence.txt`, means over all 5 rotations of the default loadout)

| Mode | Run | Finished | Time | Moving share | Inputs | Switch inputs | Weapons spent | Time spent spending | Recovery after the mistake | Real choices per obstacle |
|---|---|---|---|---|---|---|---|---|---|---|
| Manual | clean | 5/5 | 11.3 s | 0.93 | 13.2 | 0.8 | 0 | — | — | 3.75 |
| Assisted | clean | 5/5 | 11.2 s | 0.93 | 13.2 | 0.6 | 0 | — | — | 3.75 |
| Sequence / empty | clean | 5/5 | **14.7 s** | 0.77 | 18.0 | 0 | 2.2 | **2.18 s** | — | **0.67** |
| Sequence / release | clean | 5/5 | 12.6 s | 0.90 | 16.4 | 0 | 2.0 | 0.03 s | — | 0.71 |
| Manual | mistake | 5/5 | 19.1 s | 0.93 | 25.6 | 2.2 | 0 | — | 9.0 s | 3.80 |
| Assisted | mistake | 5/5 | 19.0 s | 0.94 | 25.6 | 2.0 | 0 | — | 9.0 s | 3.80 |
| Sequence / empty | mistake | 5/5 | **23.0 s** | 0.78 | 28.2 | 0 | 2.8 | 3.00 s | 11.0 s | 0.67 |
| Sequence / release | mistake | 5/5 | 20.1 s | 0.90 | 26.4 | 0 | 2.8 | 0.05 s | 10.4 s | 0.67 |

"Mistake" means the first try at gap 2 fires the wrong way (straight up); the player falls and climbs back.

In every run there were 0 waits on an unloaded weapon, 0 blocked inputs and 0 prediction mismatches. Across all runs, HUD C announced 30 automatic switches (clean) and 40 (mistake) in Sequence, and 3 and 8 in Assisted.

## What the numbers say

- **Sequence removes choice.**
  - With Manual or Assisted, 3.75 of the 4 obstacles offered a choice between several working weapons. With Sequence, 0.67 obstacles offered *any* choice: the weapon that comes up either works or must be spent.
  - Sequence never needs a switch input, but it needs more inputs overall (18.0 against 13.2) because spending a weapon costs a shot.
- **The `empty` MG rule creates a trap.** When the MG comes up and can't help, the player must stand and dump the rest of the magazine: 1.6 s per dump, 2.18 s per clean run on average.
  - In the pistol-first order the dump was a partial magazine, 0.89 s for the remainder.
  - `release` removes the trap (0.03 s) and brings Sequence within 1.3 s of Manual. A test asserts this.
- **Recovery costs more in Sequence.** After a mistake the sequence has moved on, and the weapon you need next may be several slots away (11.0 s and 10.4 s against 9.0 s).
- **Manual and Assisted are nearly the same here.** RPG and hook clear most obstacles, so the bot can keep one weapon. That is a property of this course, and a real level could use it to reward planning.

## Caveats

- **The bot has perfect knowledge and a least-effort policy.** It never has to *decide* in real time. For people, Manual has a decision and dexterity cost that this bench doesn't count. Sequence removes that cost, which some players may value. This is the strongest argument for Sequence, and the bench cannot measure it.
- **The bot spends weapons standing still.** A skilled player might spend them in useful ways (an MG hover, an RPG boost) and lose less time.
- **This is one short course.** Results depend on which weapons answer which obstacles.

## Recommendation

- **Keep Sequence as an experiment**, session-only, as built.
- **If it is pursued:**
  - use the `release` MG rule;
  - show HUD C with it;
  - design levels *for* it, as a puzzle where order is the challenge, rather than retrofitting it onto levels built for free choice.
- **Do not make it the default or the core identity** until people have played it ([11](11-designer-playtest-guide.md) has the questions).
- **Keep Assisted as the default.**
