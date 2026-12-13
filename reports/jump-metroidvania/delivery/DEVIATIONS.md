# Deviations from the map contract

The world is laid out on a grid of 30x17-tile screens (js/works/layout.js). Every contract link is
a real shared wall except the two below, where no grid layout satisfies all adjacencies at once
(an exhaustive solver over district placements found none; see tools/works/layout-solve.py).

| Contract link | Built as | Why | Player impact |
|---|---|---|---|
| A7 — C7 lift | A freight lift (interact at the lift in either room) with a travel fade | A7 and C7 are not grid-adjacent once A, B and C are placed; the lift shaft cells between them are drawn on the map | Same function: locked until unlocked at C7, then two-way |
| B3 — C3 maintenance arch | An arch hatch (interact) in each room, two-way, always open | B3 and C3 cannot share a wall while B1-B8 and C1-C8 keep every other link | Reachable from either side with no gear; the "mobility or hard sword route" requirement applies to reaching the hatches, which sit on each room's main floor |

Other layout notes:
- **B1 is L-shaped** (two cell rectangles) so that A7-B1, B1-B2 and B8-B1 are all real walls.
- **Door spans** are 4 tiles; side doors sit on the floor of the lowest shared screen unless a room
  moves them (C1-C4 is the high route, at row 1).
- **B8-C5** is a floor/ceiling door; **A2-B5** and **A4-C1** are ceiling doors.
