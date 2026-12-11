# Zone identities

The First Trial has 19 rooms: 15 main rooms, 3 secret rooms and the boss arena. M4 gives them six
visual zones. Each zone has its own palette, material, light colour, fog, ambient particles,
ambience sound, emblem and motto. The zone card shows the emblem and motto the first time the
player enters a zone.

The source is `js/env/zones.js` (zones, mottos, fog, light, ambience), `js/env/palettes.js`
(colours), `js/env/compose.js` (per-zone decoration kits) and `js/env/room-art.js` (per-room
story beats and landmarks).

| Zone | Rooms | Motto | Material and light | Ambient |
|---|---|---|---|---|
| The Gatehouse | R01, R02, R03, Secret 1 | Where the candidates are counted | Cold slate ashlar, faded crimson banners, amber torchlight | dust |
| The Bellows Shafts | R04, R05, R06 | The machine still breathes | Grey-blue iron plate, copper pipes, steel, amber pressure lamps | steam |
| The Forge Halls | R07, R08, R09, Secret 2 | Every weapon was made here | Soot-black fired brick, iron, bronze, orange furnace glow | embers |
| The Slag Works | R10, R11, R12 | What failed was melted down | Warm basalt clinker, ochre, smouldering vents, glow from the slag below | ash |
| The Crucible Spire | R13, R14, R15, Secret 3 | It has watched every step | Carved violet stone, gilded inlay, stained glass, violet light | motes |
| The Crucible Heart | Arena | The Examiner waits | Oxblood stone, gold, molten light | embers |

The Training Room uses the forge kit and the tutorial uses the gatehouse kit. Neither is part of
the chapter, and neither shows a zone card.

## Environmental storytelling, room by room

Each room has one story beat. One or two landmarks tell it, placed by the composer on the best
free spot (wall, floor or ceiling). Landmarks that could be mistaken for gameplay objects are on
the deep plane: still, fogged and behind the back wall.

| Room | Story beat | Landmarks |
|---|---|---|
| R01 | The gate the candidates walked through. Banners of the foundry still hang. | statue, arch (deep) |
| R02 | A courtyard of bells that rang for every arrival. Tally marks cover the walls. | tally marks |
| R03 | Ramparts where earlier candidates fell. Their helms lie where they dropped. | helm, banner |
| Secret 1 | Beneath the ramparts: a crypt of the ones who did not pass. | candles, statue (deep) |
| R04 | The great bellows that fed the furnaces, still heaving on their own. | bellows (deep plane, on the ground floor, seen only through gaps in the back wall), large gear (deep) |
| R05 | A gallery of chains once used to haul ore up the shafts. | ore cage, gauge (deep) |
| R06 | Pressure lines and gauges, needles still twitching. | pipe valve, gauge (deep) |
| R07 | The forge floor: moulds, racks and the anvils where the weapons were struck. | anvil (deep), weapon rack |
| Secret 2 | A storeroom forgotten when the forge went cold, one weapon left on its rack. | rack, mould |
| R08 | Quench pools where hot iron hissed. Ingots stacked and never collected. | ingots, hanging crucible |
| R09 | The hall of anvils, where candidates were tested against the forge's guardians. | anvil (deep). The furnace landmark follows the machine rule (deep, ground floor, clear of gameplay objects); r09 has no such spot, so it is not placed |
| R10 | A vault of ash. Everything that failed the trial ended here. | rubble, helm |
| R11 | The kiln chimney, black with a century of smoke. | smokestack, ceiling cables |
| R12 | Sluices that carried the slag away, still running. | cables, vent |
| R13 | Stained glass of the Examiner. Its eye follows the climb. | stained glass, eye (deep) |
| R14 | The gauntlet: candles lit for each candidate who reached this far. | candles (deep), stained glass |
| Secret 3 | The Examiner's own notes, pinned beside the record of every attempt. | notes, tally, candles (deep) |
| R15 | The door to the heart. Statues of the Examiner flank the way. | statue (deep), eye (deep) |
| Arena | The crucible at the centre of everything, and the throne the Examiner left empty. | throne (deep), rune ring (deep, unlit, still) |

The arc runs from arrival (counted at the gate) through manufacture (bellows and forge) and
rejection (slag) to observation (the spire) and judgement (the heart). Tally marks, helms and
candles recur along the way, so the player sees the record of earlier candidates build up.

## One still per zone (final build)

| | |
|---|---|
| ![The Gatehouse, R02](zone-gate.png) | ![The Bellows Shafts, R05](zone-bellows.png) |
| The Gatehouse (R02) | The Bellows Shafts (R05) |
| ![The Forge Halls, R07](zone-forge.png) | ![The Slag Works, R11](zone-slag.png) |
| The Forge Halls (R07) | The Slag Works (R11) |
| ![The Crucible Spire, R13](zone-spire.png) | ![The Crucible Heart, boss phase 2](zone-heart.png) |
| The Crucible Spire (R13) | The Crucible Heart (boss, phase 2) |

These are room-entry stills from the scripted replay. In the repository they are generated into
`dist/m4-evidence/after/`; the archive copies them here.

## Evidence

- `gallery/index.html`: every room before and after, at entry and as a whole-room overview.
- `media/environments/zone-*.mp4`: each zone in motion (scripted input).
- `art-direction/asset-library/asset-library-<zone>.png`: the full kit in each zone's palette.
