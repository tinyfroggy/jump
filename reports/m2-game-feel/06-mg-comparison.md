# 06 — Machine-gun aerial support: current vs support vs ground effect

Selected with `N` (overlay) or `?mg=current|support|ground`. The default is **`current`**, the unchanged M1 behaviour. In all modes the magazine is still 50 rounds at 30/s (empty after **1.633 s**), cadence and damage are unchanged, and **horizontal movement is not increased** (Q4).

| Mode | What it does |
|---|---|
| `current` | M1: firing down settles the fall at 110 px/s |
| `support` | Slightly stronger: settles at 80 px/s (brake 1800) |
| `ground` | `support` plus a **proximity ground effect**: within 60 px of solid terrain directly below, firing steeply down cushions you to a hover about 2 tiles up while the magazine lasts |

## Ground effect rules

- **Active only while all of these hold:** airborne, firing the *held* MG, magazine not empty, aim.y ≥ 0.6 (steeply down), not in an ability (sword dash, hook pull).
- **Terrain is sensed by three straight-down rays** (left, centre, right of the feet). Each ray stops at the first solid; a ray starting inside a solid is ignored; nothing beyond 60 px counts.
- **Strength** rises smoothly from 0 at 60 px to 1 at 26 px, scaled by aim (0 at aim.y 0.6, full at 0.95).
- **Lift** cancels gravity × 1.25 × strength, damped at 18/s. Lift can never push the player upward faster than 45 px/s.
- **Limits.** It never refreshes the air jump, never refills the dash, and never marks the player grounded.
- **Stopping.** It stops on release, weapon switch, aim change or an ability, and ends when the magazine empties. There is no air reload.

## Measurements (scripted, `data/mg.txt`)

| Scenario | Metric | current | support | ground |
|---|---|---|---|---|
| Drop from 8 tiles, aim down, hold fire | airtime | 1.1 s | 1.5 s | 1.9 s |
|  | mean fall speed while firing | 104.5 px/s | 77.8 px/s | 49.7 px/s |
|  | effect time / hover clearance | — | — | 0.7 s / 35.2 px |
| Drop from 3 tiles (inside the zone) | airtime | 0.5 s | 0.6 s | 1.9 s |
|  | effect time / hover clearance / rebound | — | — | 1.6 s / 35.9 px / 0.4 px |
| Jump, fire down from takeoff | airtime | 0.3 s | 0.3 s | 1.9 s |
|  | min clearance during the effect | — | — | 4 px (rising from the floor) |
| Falling at max speed, fire from 5 tiles up | mean fall speed while firing | 368 px/s | 310 px/s | 17.8 px/s |
|  | rebound / max velocity change per step | — | — | 9.5 px / 32.4 px/s |
| All | horizontal drift added | 0 | 0 | 0 |
|  | magazine empty at | 1.633 s | 1.633 s | 1.633 s |

Reading the table:
- **Ground mode has a cap.** Airtime is 1.9 s in every ground scenario because the magazine lasts 1.6 s; when it empties the player falls normally.
- **The hardest case is falling at max speed.** It stops a 415 px/s fall with a 9.5 px rebound. Its largest velocity change in one step is 32 px/s; in all other cases it is 7.5 px/s, gravity alone.
- **Jumping and firing down from the floor** gives a low hover, because the jump starts inside the zone.

## Station J — MG ground effect lab

The lab has:
- a drop-off ledge;
- a flat run;
- +1/+2 tile steps (the hover never snaps upward);
- a deep pit where terrain disappears below (the effect fades smoothly);
- two narrow pillars.

Spawn there with `]`, open the overlay, press `N` until it reads `MG air ground`, then drop off holding fire straight down. The overlay shows `ground fx` strength live.

## Tests (14, `tests/mg-ground.test.mjs`)

They check that:
- the default is M1;
- `current` still settles at ~110 px/s and `support` at 80 px/s;
- ground mode hovers in the 32–64 px zone without bounce;
- it ends when empty;
- it stops on release, switch, aim change or ability;
- it never refreshes resources;
- it is inactive far from terrain or with a shallow aim, and stronger with a steeper aim;
- the ray probe behaves as specified;
- it fades smoothly off ledges and never snaps up on steps;
- it cushions high-speed falls without rebound beyond a few pixels;
- its strength is 0 when not firing.

Plus the M1 MG tests, unchanged.

## Recommendation

Playtest `ground` against `current` at station J and in station D. On paper `ground` adds a skill-expressive, bounded tool (hover low, then drop or dash off it) without adding speed or resources. Whether it feels like "the gun holding me up" or like floaty flight is a judgement for a person. Keep `current` until then. `support` alone is a minor change and probably not worth a separate option.
