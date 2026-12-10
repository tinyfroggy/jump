# Human validation checklist

These are the checks automated testing **cannot** settle. None of them have been done. Every item below is **pending** until a human fills it in.

Tester: ________  Date: ________  Device and browser: ________  Input: keyboard/mouse | gamepad (model: ____)

## 1. Startup and menus
- [ ] The title screen shows **The First Trial** entries. Begin and Continue appear correctly.
- [ ] Pause, Resume, Restart from checkpoint, Restart chapter (with confirmation), and Return to title all work.
- [ ] The Tutorial and Sandbox still play exactly as before, with no hearts and no chapter systems.
- [ ] After you close and reopen the browser tab mid-run, Continue resumes in the right room with your weapons.

## 2. Feel and fairness (one line per issue: room, what happened, fair or unfair)
- [ ] Every damage source is readable before it hits.
- [ ] Hazard knockback and respawn feel fair. No double hits were noticed.
- [ ] A retry after death feels instant (target 0.3–0.6 s).
- [ ] Each new weapon's purpose is clear from the room that gives it.
- [ ] Enemies feel like movement opportunities, not only obstacles.
- [ ] The boss telegraphs are readable in every phase, including the floor warning before the flood.
- [ ] No room felt like a softlock (stuck with no way forward or back).

## 3. Duration (MASTER-PLAN §13.3 hypotheses; record actual values)

| Run | Hypothesis | Actual time | Deaths | Notes |
|---|---|---|---|---|
| First-time, main path | 30–60 min | | | |
| Experienced (2nd–3rd run) | 15–25 min | | | |
| Mastered | 5–10 min | | | |
| Optimized | < 5 min | | | |

## 4. Switching modes (one short run each)
- [ ] Assisted: firing falls through to the next ready weapon as expected.
- [ ] Manual: no unintended weapon changes.
- [ ] Sequence: the order is learnable, and the boss is beatable.

## 5. Physical controller (pending; never done)
- [ ] All actions are reachable. Triggers fire and use the sword reliably.
- [ ] Weapon switching on LB/RB/Y works under pressure.
- [ ] Menus are fully navigable without a mouse.

## 6. Performance
- [ ] No hitches noticed (target 60 fps; also try a 144 Hz display if available).

## 7. Analytics
- [ ] Export play data produced `first-trial-analytics.json`, and it opens as JSON.
- [ ] With the network panel open: no requests during play.

## Overall
- Fun (1–5): ___  Difficulty (too easy / right / too hard): ___  Would play a longer chapter: yes / no
- Biggest problem:
- Best moment:
