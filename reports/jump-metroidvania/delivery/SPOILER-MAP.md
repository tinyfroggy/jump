# Spoiler map (contains every secret)

Image: [`media/map/spoiler-map.png`](../media/map/spoiler-map.png) (generated from the room data by `tools/works/spoiler-map.mjs`;
`media/map/district-outline.png` is a spoiler-free outline).

## Districts and rooms
| District | Rooms |
|---|---|
| A — The Intake | A1 Wake Cradle (start), A2 Sorting Floor, A3 Split Shaft, A4 Keeper's Alcove (rest, keeper), A5 Proving Lane (pistol), A6 Hopper Gallery (Ringing Guard), A7 Freight Lift (lift to C7), A8 Sealed Bin (sniper, Survey Lens) |
| B — The Vertebrae | B1 Overlook Spine, B2 Long Gallery, B3 Repair Bay (machine gun, Jamming Rounds, hatch to C3), B4 Vertebral Lift (rest, attendant), B5 Chute Sluice (lever: A2 ladder), B6 Counterweight Pit (optional boss, RPG), B7 Gear Teeth (Broken Edge), B8 Shutter Works (lever: B1 shutter) |
| C — The Registry | C1 Rail Window, C2 Technician's Post (rest, technician), C3 Hook Cradle (the Hook, hatch to B3), C4 Hanging Rail (Ledger Plate, lever: C1 ladder), C5 Ledger Stacks, C6 Conduit Throat (conduit voice, Recoil Governor), C7 Archive Gate (rest, levers: lift and C2 shutter), C8 Registrar Hall (final boss) |

## Links (all two-way unless noted)
- A: A1-A2, A2-A3, A3-A4, A4-A7, A3-A5, A5-A7, A2-A6, A6-A5, A6-A8.
- Open from the start: A4-C1 (ceiling of A4), A7-B1.
- A2-B5: ceiling door of A2. Opened from B5 (lever lowers the A2 ladder), or reached early with
  advanced movement (RPG blast, pistol + double jump + sword, or the Hook).
- A7-C7: freight lift, locked until the C7 lever.
- B: B1-B2, B2-B4, B2-B3, B3-B4, B4-B6, B4-B7, B4-B5, B7-B8, B5-B8, B8-C5.
- B8-B1: shutter, opened by the B8 lever (then two-way).
- B3-C3: maintenance arch, as two-way hatches (see DEVIATIONS.md).
- C: C1-C2, C2-C3, C3-C4, C4-C5, C5-C7, C7-C8, C5-C6, C6-C7.
- C1-C4: high route. Hook or advanced combo; the C4 lever drops a ladder in C1.
- C2-C7: shutter, opened by the C7 lever.

## Gates and bypasses (from the reachability analyser, `node tools/works/reach.mjs`)
Nothing on the critical path needs a gun. Every room and lever is reachable with the sword alone
(advanced movement); the Hook makes the following comfortable:

| Crossing | Sword, comfortable | Sword, advanced | With the Hook |
|---|---|---|---|
| C3 → C4 (Hook gap) | no | yes | yes |
| A2 → B5 before the B5 lever | no | yes | yes |
| C1 → C4 high route before the C4 lever | no | yes | yes |
| A6 → A8 sniper path | no | yes (sword-only pogo/dash line) | yes |

## Pickups
Guns: pistol A5, machine gun B3, RPG B6 (after the Counterweight), sniper A8.
The Hook: C3. Modules: Ringing Guard A6 (1), Survey Lens A8 (1), Jamming Rounds B3 (2),
Broken Edge B7 (2), Ledger Plate C4 (3), Recoil Governor C6 (2).
