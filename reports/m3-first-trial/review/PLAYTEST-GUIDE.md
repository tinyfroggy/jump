# Playtest guide (spoiler-free)

Thank you for playing **The First Trial**. It is a short experimental chapter: an abandoned proving foundry, climbed with a sword and a growing set of guns whose recoil you use to move.

This guide contains **no spoilers**. Don't open `SPOILERS.md` or anything under `design/` or `media/` before your first run. They show every room, secret and boss phase.

## Before you start
1. Launch the game (see [START-HERE.md](../START-HERE.md)) in a desktop browser at its normal size. A keyboard and mouse are expected. A gamepad works too, but is less tested.
2. On the title screen, choose **The First Trial: Begin**. Leave *Weapon switching* on **Assisted** for your first run, unless you are asked to test another mode.
3. Optional: play the **Tutorial** first if the movement is new to you. The chapter teaches as it goes, but the Tutorial is gentler.

## During play
- Play naturally. Explore if you feel like it; you don't need to find everything.
- You have **3 hearts**. Every doorway is a checkpoint, and dying costs at most one room.
- **R** restarts the room from its checkpoint, and **Esc** opens the pause menu.
- If you get stuck for more than about 5 minutes, write down the room name (it appears when you enter) and what you were trying. That note is valuable data, not a failure.
- Don't use the debug overlay (the backquote key).

## After play
1. Open the pause menu (or the results screen) and choose **Export play data (local)**. This saves `first-trial-analytics.json` to your computer. It holds per-room times, deaths, retries and tool usage. It is never sent anywhere; share it with the developer only if you want to.
2. Fill in [HUMAN-VALIDATION-CHECKLIST.md](HUMAN-VALIDATION-CHECKLIST.md).
3. Then, if you like, read `SPOILERS.md` and check whether you found the secrets.

## What we want to learn
- Was it clear where to go and what each new tool is for?
- Did any death feel unfair or unreadable?
- Did any room feel too long, too empty or too punishing?
- How did the final fight feel?
- Roughly how long did your first run take? The in-game timer and the export record it.
