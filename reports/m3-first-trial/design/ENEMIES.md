# Enemy reference (SPOILERS)

There are six archetypes, in `js/chapter/enemies.js` (`FOES`). They are registered on the shared enemy system, so the sword, every firearm, blasts, reflected orbs and the hook all interact with them with no special cases. Each one is a threat *and* a movement opportunity. Contact or an orb costs 1 heart, followed by 1.0 s of i-frames and knockback.

| Enemy | HP | Threat | Movement use | First met | Clip |
|---|---|---|---|---|---|
| **Crawler** | 2 | Ground patrol that turns at ledges; contact damage | Pogo step: a downward strike bounces you and refreshes air moves | r01 | [crawler-pogo-r01.mp4](../media/enemies/crawler-pogo-r01.mp4) |
| **Drifter** | 1 | Slow hover that closes in (aggro 120 px, leashed); respawns after 4 s | A floating pogo and refresh point; chains of drifters bridge spike gaps | r03 | [drifter-chain-sentry-r03.mp4](../media/enemies/drifter-chain-sentry-r03.mp4) |
| **Sentry** | 3 | Anchored; aimed orb every 1.7 s after a 0.5 s telegraph, line of sight only | Deflect target: a timed sword strike knocks the orb back. A fixed anchor you can pogo off 3 times | r03 | (same clip) |
| **Charger** | 4 | Telegraphed charge (0.55 s wind-up, 200 px/s), then stunned on walls | Lure it into cracked walls and it breaks them for you; it takes ×2 damage while stunned | r07 | [charger-wall-r12.mp4](../media/enemies/charger-wall-r12.mp4) |
| **Bulwark** | 6 | Front shield blocks light hits; turns slowly (0.7 s) | Go over or behind it, or use heavy hits. Striking the shield bounces you into the air | r09 | [bulwarks-anvil-hall-r09.mp4](../media/enemies/bulwarks-anvil-hall-r09.mp4) |
| **Bellows pod** | 1 | Harmless; respawns after 2.2 s | Pop it with the sword and its burst launches you away from it (400 px/s) | r04 | [bellows-pod-r04.mp4](../media/enemies/bellows-pod-r04.mp4), [pods-sentries-r06.mp4](../media/enemies/pods-sentries-r06.mp4) |

The internal kind for the bellows pod is `pod` (sprite key `en_puffer`).

## Fairness rules applied

These come from the research ([RESEARCH.md](../research/RESEARCH.md), rules 6, 9 and 15):

- **Every attack is telegraphed.** Sentry orbs have a 0.5 s glow; the charger has a 0.55 s wind-up.
- **No room entry is ever hit within 2 s of standing still.** The backtracking test checks all 42 door ends (`tests/chapter.test.mjs`).
- **Safe-ground points are never set within 28 px of a contact enemy.** A hazard return can never drop you onto a foe.
- **Required stepping-stone enemies move on fixed or slow paths and come back.** Drifters and pods respawn, and a drifter's bob phase is random but slow.

## Sprites

The sprites were drawn for this chapter: 27 keys in `js/sprites-chapter.js`, with a contact sheet at [media/sprites/chapter-sheet.png](../media/sprites/chapter-sheet.png) and the spec at [SPRITE-SPEC.md](SPRITE-SPEC.md). No external or proprietary art is used.
