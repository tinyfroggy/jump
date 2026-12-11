# Media (SPOILERS)

> **Everything in this folder was made with scripted input.** A deterministic bot plays the real game in headless Chromium. Each replay is checksum-matched against the Node simulation, and every video frame carries a burned-in "SCRIPTED INPUT" label. **None of it is human gameplay.**

The title, pause and first-room stills in `overview/` are browser screenshots taken by `tools/chapter/stills.mjs`, which drives the menus with scripted key presses. They carry no label because they show no gameplay.

Videos are 1152×648 H.264 at 30 fps (2.4× the 480×270 game view) with no audio. Stills are PNG. Clips are cut step-exactly from the full playthroughs using their event marks; `clips-index.json` lists each clip's source and time range.

## Full scripted playthroughs (`gameplay/`)

| File | Run | Mode | Length |
|---|---|---|---|
| [gameplay-100pct-assisted.mp4](gameplay/gameplay-100pct-assisted.mp4) | fresh save, all 3 secrets (100%) | Assisted | 201 s |
| [gameplay-shortcut-manual.mp4](gameplay/gameplay-shortcut-manual.mp4) | fresh save, secrets + the Anvil Hall shortcut | Manual | 184 s |
| [gameplay-main-sequence.mp4](gameplay/gameplay-main-sequence.mp4) | fresh save, main path only | Sequence | 328 s |

Each has a `.json` beside it with step-exact marks: room entries, pickups, relics and boss phases.

## Overview (`overview/`)

| File | What it shows | Mode |
|---|---|---|
| [world-map.png](overview/world-map.png) | room connectivity map (also design/world-map.svg) | — |
| [title-fresh.png](overview/title-fresh.png) | title screen, first launch | — |
| [title-saved-run.png](overview/title-saved-run.png) | title screen with a saved run | — |
| [first-room-play.png](overview/first-room-play.png) | first room, HUD C with hearts | — |
| [first-room-hud.png](overview/first-room-hud.png) | entering the first room: room banner, HUD C (sword only) and 3 hearts | — |
| [pause-menu.png](overview/pause-menu.png) | pause menu inside the chapter | — |
| [chapter-complete-results.png](overview/chapter-complete-results.png) | chapter results screen | assisted |
| [all-rooms-contact-sheet.png](overview/all-rooms-contact-sheet.png) | every room, one still each (r01-r15, arena, s1-s3) | — |

## Gameplay clips (`gameplay/`)

| File | What it shows | Mode |
|---|---|---|
| [clip-01-early-gameplay.mp4](gameplay/clip-01-early-gameplay.mp4) | Rooms 1-3: first steps, sword pogo, the pistol, the rampart pillars | assisted |
| [clip-02-bellows-shaft-climb.mp4](gameplay/clip-02-bellows-shaft-climb.mp4) | Room 4: a 35-tile climb chaining sword, crumble hop, pistol and a bellows pod | sequence |
| [clip-03-gauntlet.mp4](gameplay/clip-03-gauntlet.mp4) | Room 14: the Gauntlet, every tool in turn | sequence |
| [clip-04-kiln-chimney-rockets.mp4](gameplay/clip-04-kiln-chimney-rockets.mp4) | Room 11: rocket climb through reinforced floors | assisted |
| [clip-05-death-and-retry.mp4](gameplay/clip-05-death-and-retry.mp4) | Failure loop: spikes (one heart, back to safe ground), two crawler hits with i-frames, death, respawn at the room entry with full hearts | assisted |

## Weapon acquisitions (in order) (`weapons/`)

| File | What it shows | Mode |
|---|---|---|
| [1-pistol-r02.mp4](weapons/1-pistol-r02.mp4) | pistol acquired in r02, and its first use | sequence |
| [1-pistol-r02.png](weapons/1-pistol-r02.png) | pistol pickup banner | sequence |
| [2-hook-r05.mp4](weapons/2-hook-r05.mp4) | hook acquired in r05, and its first use | sequence |
| [2-hook-r05.png](weapons/2-hook-r05.png) | hook pickup banner | sequence |
| [3-machinegun-r07.mp4](weapons/3-machinegun-r07.mp4) | machinegun acquired in r07, and its first use | sequence |
| [3-machinegun-r07.png](weapons/3-machinegun-r07.png) | machinegun pickup banner | sequence |
| [4-rpg-r10.mp4](weapons/4-rpg-r10.mp4) | rpg acquired in r10, and its first use | sequence |
| [4-rpg-r10.png](weapons/4-rpg-r10.png) | rpg pickup banner | sequence |
| [5-sniper-r13.mp4](weapons/5-sniper-r13.mp4) | sniper acquired in r13, and its first use | sequence |
| [5-sniper-r13.png](weapons/5-sniper-r13.png) | sniper pickup banner | sequence |
| [6-rpg-early-secret-s2.mp4](weapons/6-rpg-early-secret-s2.mp4) | the rocket launcher found early in the Forgotten Mortar secret, rocket-jumped at once | assisted |

## Enemies as movement opportunities (`enemies/`)

| File | What it shows | Mode |
|---|---|---|
| [crawler-pogo-r01.mp4](enemies/crawler-pogo-r01.mp4) | crawler: pogo off it to refresh air moves | sequence |
| [drifter-chain-sentry-r03.mp4](enemies/drifter-chain-sentry-r03.mp4) | drifters as a pogo chain over spikes; sentry orbs deflected | sequence |
| [bellows-pod-r04.mp4](enemies/bellows-pod-r04.mp4) | bellows pod: harmless, popping it throws you to the exit ledge | sequence |
| [pods-sentries-r06.mp4](enemies/pods-sentries-r06.mp4) | pods and sentries on a vertical hook climb | assisted |
| [bulwarks-anvil-hall-r09.mp4](enemies/bulwarks-anvil-hall-r09.mp4) | bulwarks (front shield) and a crawler: the gate opens when the hall is clear | assisted |
| [charger-wall-r12.mp4](enemies/charger-wall-r12.mp4) | charger: dodge the charge so it smashes the cracked wall for you | assisted |

## Secret rooms (`secrets/`)

| File | What it shows | Mode |
|---|---|---|
| [s1-undercroft.mp4](secrets/s1-undercroft.mp4) | S1 The Undercroft: break the pillar cap, relic shelf, out into the Chain Gallery (skips the Bellows Shaft) | assisted |
| [s2-forgotten-mortar.mp4](secrets/s2-forgotten-mortar.mp4) | S2 The Forgotten Mortar: high shelf, hook, cracked wall, the early rocket launcher and a relic | assisted |
| [s3-examiners-notes.mp4](secrets/s3-examiners-notes.mp4) | S3 The Examiner's Notes: strike the cracked floor and fall through | assisted |

## Shortcut (sequence break) (`shortcuts/`)

| File | What it shows | Mode |
|---|---|---|
| [k1-anvil-hall-rocket-shortcut.mp4](shortcuts/k1-anvil-hall-rocket-shortcut.mp4) | Anvil Hall shortcut: rocket onto the high ledge, rocket the reinforced wall, drop into the Slag Sluice (skips two rooms; needs the early rocket) | manual |

## Boss: THE EXAMINER (`boss/`)

| File | What it shows | Mode |
|---|---|---|
| [phase-1-understanding.mp4](boss/phase-1-understanding.mp4) | Phase 1: hand slams with floor runes and waves; pogo the stuck hand, strike the open core | assisted |
| [phase-2-adaptation.mp4](boss/phase-2-adaptation.mp4) | Phase 2: slag floods the floor; skim it, dodge the sweeping hand, light three runes | assisted |
| [phase-3-mastery.mp4](boss/phase-3-mastery.mp4) | Phase 3: the core breaks free, orb rings and dives | assisted |
| [defeat-and-results.mp4](boss/defeat-and-results.mp4) | The last hit, the Examiner falls, chapter results | assisted |
| [arena.png](boss/arena.png) | the Crucible Heart before the fight | assisted |
| [phase-1.png](boss/phase-1.png) | phase 1 | assisted |
| [phase-2.png](boss/phase-2.png) | phase 2 | assisted |
| [phase-3.png](boss/phase-3.png) | phase 3 | assisted |
| [defeat.png](boss/defeat.png) | defeat | assisted |

## Rooms (`rooms/`)

- `rooms/screens/`: one gameplay still per room (r01–r15, s1–s3, arena), taken about 1.5 s after entering. Main rooms come from the Sequence run; secrets come from the 100% run.
- `rooms/maps/`: a tile map of each room rendered from the room data; see [rooms/maps/LEGEND.md](rooms/maps/LEGEND.md).
- [overview/all-rooms-contact-sheet.png](overview/all-rooms-contact-sheet.png): all of them on one sheet.

## Sprites

[sprites/chapter-sheet.png](sprites/chapter-sheet.png): contact sheet of the 27 chapter sprite keys (procedural pixel art made for this chapter).
