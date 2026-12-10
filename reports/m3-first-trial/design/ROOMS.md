# Room guide (SPOILERS)

There are 15 main rooms, 3 secret rooms and 1 boss arena. Rooms are handcrafted in `tools/chapter/author-rooms.mjs`, which generates `js/chapter/room-maps.js`. Metadata and doors are in `js/chapter/rooms.js`. Every room is at least 30×17 tiles, at 16 px per tile.

## Reference data

**Images**
- Map images: [`media/rooms/maps/`](../media/rooms/maps/), legend in [LEGEND.md](../media/rooms/maps/LEGEND.md).
- In-game stills: [`media/rooms/screens/`](../media/rooms/screens/).

**"Route time"** is the scripted-input route bot's time from room entry to the exit, in Assisted mode ([rooms-assisted.txt](../validation/node/rooms-assisted.txt)). It is a near-optimal machine time, not a human estimate.

**Checkpoints**
- Every door you walk through is a checkpoint.
- Bells (r02, r15) are checkpoints that also refill hearts.
- Death returns you to the last checkpoint with full hearts.

## The Gatehouse

### r01 Outer Gate
- **Teaches:** run, jump, double jump, sword dash; pogo off a crawler; pogo off spikes.
- **Kit:** sword.
- **Threats:** one crawler (2 HP), a short spike pit.
- **Design:** the first spike pit is short enough to jump, so the spike pogo is shown but not required. The crawler sits where a pogo off it is the natural line. Signs teach in reading order, in both keyboard and pad wording.
- **Route time:** 9.6 s.
- **Images:** [map](../media/rooms/maps/r01.png), [still](../media/rooms/screens/r01.png).

### r02 Bell Court
- **Teaches:** bells (checkpoint and heal); the **pistol** pickup and its first use.
- **Gate:** a floating ledge 12 tiles above the floor, then the exit ledge 6 tiles above that. The sword alone climbs at most 10.7 tiles: jump, double jump, sword up (measured). A pistol shot at the floor mid-jump adds enough: 16.3 measured.
- **Safety:** the first use happens over solid floor. A miss costs about one second.
- **Route time:** 7.2 s.
- **Images:** [map](../media/rooms/maps/r02.png), [still](../media/rooms/screens/r02.png).

### r03 Rampart Walk
- **Teaches:** pillars over spikes, a chain of drifters to pogo across, and deflecting sentry orbs back.
- **Threats:** drifters (1 HP, respawn) and one sentry (3 HP, telegraphed aimed orbs).
- **Secret:** pillar D has a cracked cap. Strike it to drop into **S1 The Undercroft**.
- **Route time:** 12.0 s.
- **Images:** [map](../media/rooms/maps/r03.png), [still](../media/rooms/screens/r03.png).

### s1 The Undercroft (secret)
- **Entry:** a one-way drop from r03.
- **Relic:** 11 tiles up from a crumbling step, reached with the pistol.
- **Exit:** into r05's lower passage, which skips r04 (a small sequence skip that needs no later weapon).
- **Route time:** 26.1 s, from r03 entry to r06 entry.
- **Images:** [map](../media/rooms/maps/s1.png), [still](../media/rooms/screens/s1.png).

## The Bellows Shafts

### r04 Bellows Shaft
- **Climb:** 35 tiles. Each step needs a different tool because the sword dash only recharges after about 0.9 s on the ground:
  1. Sword up.
  2. A quick hop off crumbling stone.
  3. A pistol boost.
  4. Sword up.
  5. Pop a **bellows pod** from above; it throws you up to the exit ledge.
- **Teaches:** that bellows pods are harmless launchers.
- **Route time:** 13.8 s.
- **Images:** [map](../media/rooms/maps/r04.png), [still](../media/rooms/screens/r04.png).

### r05 Chain Gallery
- **Weapon:** the **hook** pedestal sits on safe ground.
- **Layout:** hook anchors over a spike gallery under a ceiling you cannot reach. The hook pull, followed by a jump slingshot, is the only way across.
- **Route time:** 6.0 s.
- **Images:** [map](../media/rooms/maps/r05.png), [still](../media/rooms/screens/r05.png).

### r06 Pressure Lift
- **Layout:** a vertical room of hook anchors, pods and pistol boosts between sentries. The left wall is spiked, which punishes drifting.
- **Route time:** 6.8 s.
- **Images:** [map](../media/rooms/maps/r06.png), [still](../media/rooms/screens/r06.png).

## The Forge Halls

### r07 Forge Floor
- **Weapon:** the **machine gun** pedestal, with shallow slag to skim straight after.
- **Teaches:** the machine-gun ground effect holds you up low over shallow slag (about 10 tiles of skim). Chargers smash cracked walls.
- **Secret:** a high shelf, then a hook across the gap, reaches a cracked wall that hides **S2**.
- **Route time:** 11.7 s.
- **Images:** [map](../media/rooms/maps/r07.png), [still](../media/rooms/screens/r07.png).

### s2 The Forgotten Mortar (secret)
- **Reward:** an **early rocket launcher**. With it you can take the Anvil Hall shortcut.
- **Relic:** 17 tiles up, reached with a rocket jump.
- **Exit:** you return the way you came.
- **Route time:** 25.2 s, from r07 entry to r08 entry.
- **Images:** [map](../media/rooms/maps/s2.png), [still](../media/rooms/screens/s2.png).

### r08 Quench Pools
- **Layout:** a slag basin with crumbling islands, pods and a drifter. The exit is high on the right.
- **Route time:** 11.5 s.
- **Images:** [map](../media/rooms/maps/r08.png), [still](../media/rooms/screens/r08.png).

### r09 Anvil Hall
- **Layout:** a combat arena. The exit gate opens when the bulwarks, the sentry and the crawler are down. Once cleared, the room stays cleared (flag `clear:r09`).
- **Shortcut k1:** a reinforced wall high on the right yields only to rockets. It leads straight to r12.
- **Route time:** 16.5 s.
- **Images:** [map](../media/rooms/maps/r09.png), [still](../media/rooms/screens/r09.png).

## The Slag Works

### r10 Ash Vault
- **Weapon:** the **rocket launcher** pedestal, unless you already took the early one in S2.
- **Layout:** a 14-tile step that needs a rocket jump, then a reinforced exit wall.
- **Route time:** 7.6 s.
- **Images:** [map](../media/rooms/maps/r10.png), [still](../media/rooms/screens/r10.png).

### r11 Kiln Chimney
- **Layout:** a rocket climb up a chimney 14 tiles wide (too wide to wall-jump forever), with reinforced floors, over slag.
- **Route time:** 9.8 s.
- **Images:** [map](../media/rooms/maps/r11.png), [still](../media/rooms/screens/r11.png).

### r12 Slag Sluice
- **Concept:** everything so far, in one room.
- **Entries:** the upper entry comes from the chimney; the lower entry comes from the k1 shortcut.
- **Layout:** a charger smashes the cracked wall for you if you dodge its charge.
- **Route time:** 10.8 s.
- **Images:** [map](../media/rooms/maps/r12.png), [still](../media/rooms/screens/r12.png).

## The Crucible Spire

### r13 Sight Line
- **Weapon:** the **sniper** pedestal.
- **Layout:** two spike gaps of 22 and 29 tiles.
  - Both are beyond the pistol (best measured: 21.8 tiles across) and the machine gun (18.2).
  - The sniper is the intended tool: 25.3 tiles from the sniper alone, more with a sword dash after.
  - The measured rocket reach (34.2 tiles) suggests an expert rocket line could also cross. This is unverified and is listed as an open question. It would be an alternative solution, never a softlock.
- **Route time:** 8.0 s.
- **Images:** [map](../media/rooms/maps/r13.png), [still](../media/rooms/screens/r13.png).

### r14 The Gauntlet
- **Layout:** one long climb over a spike floor that asks for every tool in turn:
  1. A double jump to the first step.
  2. Hook and slingshot.
  3. A drifter pogo chain.
  4. A bulwark on the last ledge.
  5. A reinforced wall that only a rocket opens.
  6. A long gap to the exit ledge.
- **Secret:** the cracked floor just inside the entrance drops into **S3**.
- **Route time:** 16.6 s.
- **Images:** [map](../media/rooms/maps/r14.png), [still](../media/rooms/screens/r14.png).

### s3 The Examiner's Notes (secret)
- **Contents:** a relic and three lore signs. The signs are also hints for the boss's three phases.
- **Exit:** into r15 beside the bell.
- **Route time:** 11.8 s, from r14 entry to arena entry.
- **Images:** [map](../media/rooms/maps/s3.png), [still](../media/rooms/screens/s3.png).

### r15 The Examiner's Door
- **Purpose:** a rest room with a bell (heal and checkpoint), lore, and the arena door.
- **Route time:** 5.6 s.
- **Images:** [map](../media/rooms/maps/r15.png), [still](../media/rooms/screens/r15.png).

## The boss arena

### The Crucible Heart
- **Size:** 40×22.
- **Layout:** the gate behind you shuts while the Examiner lives. Two side ledges, a central platform and pods are added in phase 2. See [BOSS.md](BOSS.md).
- **Route time:** 46.0 s in Assisted and Manual, 90.6 s in Sequence. In Sequence the bot waits for the right weapon to come up in the loadout order.
- **Images:** [map](../media/rooms/maps/arena.png), [still](../media/rooms/screens/arena.png).
