# Boss reference: THE EXAMINER (SPOILERS)

**Code:** `js/chapter/boss.js`.
**Arena:** The Crucible Heart, 40×22 tiles.

**Concept.** The Examiner tests the chapter's own lessons. Each phase is a different test, never an HP sponge.
- Damage only lands during **openings**.
- Each opening accepts at most 3 damage (`windowCap`), so every weapon needs the same number of cycles.
- A seeded RNG drives its choices, so every attempt plays the same script.

**Lore.** The S3 notes hint at all three phases: "First I show the motion. Then I change the room. Then I take the floor." / "Strike the hand that strikes the floor. Strike the runes. Then strike me."

| Phase | HP | The test | Attacks (telegraph) | Opening | Clip, still |
|---|---|---|---|---|---|
| **1 UNDERSTANDING** | 6 | Read a telegraph, then pogo | Hand slam where you stand: a floor rune flashes 0.8 s first. The slam sends floor waves you jump over. Orb volley: 3 orbs, with a 0.55 s glow | After a slam the hand sticks for 1.9 s and the faceplate opens. Pogo off the stuck hand (or climb any other way) and strike the core. Reflected orbs chip 1 damage (**phase 1 only**) | [clip](../media/boss/phase-1-understanding.mp4), [still](../media/boss/phase-1.png) |
| **2 ADAPTATION** | 6 | Move without a floor | The floor floods with shallow slag. It glows through the 1.8 s transition, and anyone caught on it is returned to the entry step without losing a heart. A hand sweeps the ledges at two heights (0.95 s telegraph); 2-orb volleys | Light the three runes (any attack) and the core opens for 3.4 s. Pods, the hook and machine-gun skims keep you up | [clip](../media/boss/phase-2-adaptation.mp4), [still](../media/boss/phase-2.png) |
| **3 MASTERY** | 8 | Everything together | The core tears free. It repositions (harmless), fires rings of 6 orbs, and dives at where you were (0.65 s dotted-line telegraph) | A dive into the floor sends waves and leaves the core stunned for 1.6 s: strike it | [clip](../media/boss/phase-3-mastery.mp4), [still](../media/boss/phase-3.png) |

**Defeat.** The banner reads "THE EXAMINER IS SILENCED" and the exit opens.
- Walking out completes the chapter and shows the results.
- Clip: [defeat-and-results.mp4](../media/boss/defeat-and-results.mp4).
- Stills: [defeat](../media/boss/defeat.png), [results](../media/overview/chapter-complete-results.png).

## Rules

- **The arena gate closes behind you** while the Examiner lives.
- **Death restarts only the boss.** You respawn at the arena checkpoint with full hearts, the boss starts again from phase 1, and your weapons are kept. A test checks this.
- **A beaten boss stays beaten.** Continue, or walking back into the arena, never restarts the fight. This was fixed after the independent review (D7).
- **No unavoidable damage.**
  - Repositioning is harmless.
  - Every attack is telegraphed for at least 0.55 s.
  - Phase changes clear hostile orbs and include a 1.8 s transition with no attacks.
- **Phase 3 adds no new mechanic.** It recombines the pogo, the dodge and the strike.

## Measured

These are scripted-input times, not human times.
- Assisted and Manual: 46.0 s.
- Sequence: 90.6 s, because the bot waits for the right weapon to come up in the loadout order.
- Robustness: 10/10 clean at both aim error levels in Assisted and Manual. In Sequence, aim error of ±4° gave 1 completion out of 2 trials that reached the arena step; see [validation](../validation/README.md).

## Changed after the independent review

- **D3:** a deflected orb always homes on the core. In phases 2 and 3 that made the runes and dives optional: every point of HP could come from deflecting. Chip damage from reflected orbs now applies only in phase 1.
- **D4:** the flood had no warning on the floor itself. It now glows through the transition, and the first contact is spared.
- **D11:** a hand kept flashing as dangerous after the runes opened the core mid-sweep.

## Open for human evaluation

- Whether phase 2's sweeps are readable at full speed.
- Whether phase 3 is too long or too short.
- Whether 3 hearts per attempt is the right amount for a mandatory boss.
