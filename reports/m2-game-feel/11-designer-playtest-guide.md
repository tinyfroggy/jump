# 11 — Designer playtest guide

About 45–60 minutes. Start the server with `npm start` and open `http://127.0.0.1:8080/?level=test&debug`.

- `` ` `` toggles the overlay. Dev keys work only while it is open.
- `[` / `]` move between stations.
- Reload the page to reset the M2 experiment switches (camera, HUD, MG mode, Sequence). The menu's Manual/Assisted choice, the loadout order and the pad settings persist.

If possible, let one tester who has not read these reports play each part before explaining anything. Write down what they say unprompted.

## 1. Training dummies (station I, 5 min)

- Hit the ground dummy with every weapon and the sword. Pogo the pit chain. Hook a dummy. Reflect a turret orb (`T` turns turrets on) into one.
- Do the counters (`targets N hits M dmg`, numbers above each dummy) make practice useful? `Y` resets them.
- **Answer:** does the dummy feel solid (it never moves) or "dead"? Is the straw feedback enough?

## 2. Controller (any station, 10 min). Needs a physical pad

Run the checklist in [03](03-controller-audit.md) first: pad page `P`, about 5 minutes. Then play stations E (sword directions) and H (combined route) with the pad only.

- **Answer:**
  - Does aim go exactly where the thumb points, including small nudges?
  - Does it ever flip on release?
  - Does the mouse ever steal aim when you didn't touch it?
- **Compare:** press `L` on the pad page to switch to the M1 pipeline. Can you feel the difference?

## 3. MG ground effect (station J, 5 min)

Press `N` until the overlay reads `MG air ground`. Drop off the ledge holding fire straight down, drift over the steps, then fly off the pit edge. Repeat with `current`.

- **Answer:**
  - Does `ground` feel like the gun is pushing against the floor, or like floating?
  - Is 1.6 s too long or too short?
  - Does it make station D or the combined route easier in a way you like or dislike?

## 4. Camera (stations H, K and the full sandbox, 15 min)

Press `V` to cycle A → B → C → D → E. Spend at least 3 minutes each in **A, C and D** on the same route: run, reverse, dash, snipe, fall. In E, walk through station K.

- **Answer:**
  - Which mode lets you see where you are going?
  - Which one ever made you feel sick, lost, or fought your aim?
  - In D, are the sprites still readable at your screen size?
  - Is the room framing in E worth having for specific sections?
- Recorded A–E comparisons are in the review ZIP (`camera-*.mp4`, scripted input) if you want to look before playing.

## 5. HUD and switching (station L and free play, 15 min)

Play station L three times: once in each switching mode (menu, or `O`). In each mode try HUD A and C (`U`). Then try Sequence with the release rule: reload with `?level=test&debug&switch=sequence&mgseq=release&hud=C`.

- **Answer:**
  - In Sequence, does the forced order feel like a puzzle or a straitjacket? Did you ever fire a weapon just to get rid of it? How did that feel?
  - Did HUD C's "NEXT …" line get read during play, or only when standing still? Did it ever surprise you?
  - In Manual, does B or C hide something you wanted?
  - Would you want Sequence as a separate mode, a level-specific rule, or not at all?

## Debrief (5 min)

For each system: keep the default, switch the default, or remove the option? Fill in the decision table in [12](12-limitations-and-decisions.md).
