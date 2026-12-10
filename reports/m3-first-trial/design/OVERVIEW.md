# The First Trial: chapter overview (SPOILERS)

**Fiction.** An abandoned proving foundry. Something built it to test whoever climbs it. Its examiner, a brass automaton with a furnace core and two forge hands, still waits at the top.

**Structure.** 15 main rooms in 5 zones of 3, plus 3 optional secret rooms and the boss arena. Doors on room edges keep your momentum, and every door is a checkpoint. Full connectivity map: [world-map.png](world-map.png) (also [svg](world-map.svg)). It is generated from `js/chapter/rooms.js` by `tools/chapter/world-map.mjs`.

![world map](world-map.png)

| Zone | Rooms | New tool | What the zone is about |
|---|---|---|---|
| The Gatehouse | r01 Outer Gate, r02 Bell Court, r03 Rampart Walk | sword (start), **pistol** (r02) | basic movement, pogo off enemies and spikes, recoil jumps, deflection |
| The Bellows Shafts | r04 Bellows Shaft, r05 Chain Gallery, r06 Pressure Lift | **hook** (r05) | vertical climbs, chaining a different tool per step, pods as launchers |
| The Forge Halls | r07 Forge Floor, r08 Quench Pools, r09 Anvil Hall | **machine gun** (r07) | hover and slag skims, chargers that break walls, a combat gate |
| The Slag Works | r10 Ash Vault, r11 Kiln Chimney, r12 Slag Sluice | **rocket launcher** (r10) | rocket jumps, reinforced walls, a test room using everything so far |
| The Crucible Spire | r13 Sight Line, r14 The Gauntlet, r15 The Examiner's Door | **sniper** (r13) | long recoil crossings, a full-kit gauntlet, a rest room |
| The Examiner | The Crucible Heart | — | the three-phase boss |

| Secret | Entered from | Reward | Leads to |
|---|---|---|---|
| S1 The Undercroft | r03 (strike a cracked pillar cap, drop) | relic | r05 lower passage (skips r04) |
| S2 The Forgotten Mortar | r07 (high shelf, hook across, cracked wall) | relic + **early rocket launcher** | back to r07. The early rocket opens the Anvil Hall shortcut |
| S3 The Examiner's Notes | r14 (strike the cracked floor, drop) | relic + boss hints | r15, beside the bell |

**Shortcut k1.** A reinforced wall high in r09 Anvil Hall opens only to a rocket. If you found the early rocket in S2, it takes you straight to r12, skipping r10 and r11. This is a sequence break that needs a later skill (rocket jumping) and leaves no softlock. See [SECRETS-AND-SHORTCUTS.md](SECRETS-AND-SHORTCUTS.md).

**Systems (chapter only).** None of these run in the Tutorial or the Sandbox.
- 3 hearts and damage i-frames.
- Hazards cost a heart and return you to safe ground.
- Death respawns you in about 0.46 s.
- Bells refill your hearts.
- Weapons, relics, broken walls and bells persist through death and through saves.
- Local-only analytics.
- A results screen with records.

**What did not change.** The core movement, the sword, pogo and hook tuning, Camera D (480×270), HUD C, the machine-gun ground effect, and the M2.1 default of Assisted switching. Chapter enemies and hazards are registered on the existing systems, so every weapon interacts with them without special cases.

See also: [ROOMS.md](ROOMS.md), [WEAPONS.md](WEAPONS.md), [ENEMIES.md](ENEMIES.md), [BOSS.md](BOSS.md), [DIFFICULTY.md](DIFFICULTY.md), [MOVEMENT-REFERENCE.md](MOVEMENT-REFERENCE.md), [DECISIONS.md](DECISIONS.md).
