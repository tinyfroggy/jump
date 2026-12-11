# Weapon acquisition plan (SPOILERS)

The sword is available from the first frame. Each firearm is picked up exactly once on the main path, from a pedestal in the first room of its zone. A test checks this (`tests/chapter.test.mjs`, "each firearm has exactly one main-path pickup"). Weapon tuning is the M2.1 tuning, unchanged.

| # | Weapon | Where | First safe use | What it opens up | Test rooms | Clip |
|---|---|---|---|---|---|---|
| 0 | Sword (dash, pogo, deflect) | start | r01, over solid floor | pogo off crawlers and spikes, air refresh on hit | every room | [r01](../media/enemies/crawler-pogo-r01.mp4) |
| 1 | Pistol | r02 Bell Court | r02, on the floor under the ledge (a miss costs about 1 s) | +5.6 tiles of height per air shot; climbs | r02–r04, r06, s1 | [clip](../media/weapons/1-pistol-r02.mp4), [still](../media/weapons/1-pistol-r02.png) |
| 2 | Hook | r05 Chain Gallery | r05, next to the pedestal, over floor | pull to stone and rings; slingshot jump | r05, r06, r14, boss phase 2 | [clip](../media/weapons/2-hook-r05.mp4) |
| 3 | Machine gun | r07 Forge Floor | r07, the first slag pool is 1 tile deep | hover; skim about 10 tiles over shallow slag (ground effect) | r07, r08, s2, boss phase 2 | [clip](../media/weapons/3-machinegun-r07.mp4) |
| 4 | Rocket launcher | r10 Ash Vault (or early in S2) | r10, a 14-high step over floor | about 25 tiles of height; breaks reinforced (Y) walls | r10–r12, r14, k1 | [clip](../media/weapons/4-rpg-r10.mp4), [early S2](../media/weapons/6-rpg-early-secret-s2.mp4) |
| 5 | Sniper | r13 Sight Line | r13, the pedestal is on the entry floor | a long flat recoil (25+ tiles across) | r13, r14 | [clip](../media/weapons/5-sniper-r13.mp4) |

## Order rationale

The order is pistol → hook → machine gun → rocket → sniper.

- **Pistol first.** It is the simplest recoil tool: one shot, and it reloads on landing. It extends the sword's vertical reach (10.7 → 16.3 tiles), which the Bellows Shafts need.
- **Hook second.** It adds a target-based movement that is safe to learn over floor. It is also the only tool that crosses a gallery under a spiked or unreachable ceiling.
- **Machine gun third.** Hover and skim are a *sustained* air tool. That is a new kind of control, and it needs open slag rooms to practise in.
- **Rocket fourth.** It is the strongest vertical tool and the wall-breaker. Giving it late keeps the earlier rooms honest. S2 offers it early as a reward for exploration, and that early rocket is what makes shortcut k1 possible.
- **Sniper last.** It is the most extreme horizontal tool, and it gets a dedicated test room (r13) and the Gauntlet (r14). The research notes flagged that the last weapon gets the least teaching time ([RESEARCH.md](../research/RESEARCH.md), open questions). That remains a hypothesis for human playtesting.

## Weapon cycling rules

- **Weapons you do not own never appear in the cycle.** Slots are built from the owned weapons, in the player's own loadout order (`arsenal.js`).
- **The chapter never writes the player's loadout order or switching mode.** A test checks that both preferences are untouched after corrupt saves and chapter runs.
- **Switching modes.** Manual, Assisted (the M2.1 default) and Sequence all work in the chapter, and every scripted route runs in all three (see [validation](../validation/README.md)).
  - In Sequence mode the arena takes about twice as long for the bot (90.6 s against 46.0 s), because it waits for the right weapon to come up in the loadout order.
