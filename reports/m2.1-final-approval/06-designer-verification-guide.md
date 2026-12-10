# 06: Final Designer Verification Guide (5–10 minutes)

**Setup:** run `node tools/serve.mjs` in the repo, then open `http://127.0.0.1:8080/` in a **private window**, so the profile is fresh. Use a window at least 1440×900 so HUD C shows its 3× / 4× sizes. Keyboard + mouse is enough; repeat steps 6–7 with a controller if you have one, because **that is the pending physical-pad check**.

Controls: move A/D, jump Space, sword Shift, fire mouse / F, next E, previous Q, pause Esc, debug overlay `` ` ``.

| # | Time | Do | Expect | ✓ |
|---|---|---|---|---|
| 1 | 1 min | Launch (fresh profile) | The tutorial starts. Wider view (Camera D), crisp pixels, HUD C in the top-left: current weapon box → chevron → smaller next box → sword box. No debug text. | ☐ |
| 2 | 1 min | Esc > **Test room**. Look at the HUD with the RPG selected. | Next shows the hook with a **dim** border and chevron, and no "NO AUTO-SWAP" text. In fbe298b nothing was shown here. | ☐ |
| 3 | 1 min | Press E a few times, then Q. Select the pistol (3). | The next box always shows what E would select, never the current weapon and never the sword. With the pistol: **bright** chevron and border plus "NEXT IF EMPTY". Fire once → the game swaps to exactly the weapon that was shown. | ☐ |
| 4 | 1 min | Esc > **Weapon switching** → MANUAL. | A selector with three modes and a description box. After choosing, you are back on the pause list and the item reads MANUAL. In play: the next box is always a dim preview, and firing the pistol empty does **not** swap. | ☐ |
| 5 | 1.5 min | Esc > Weapon switching → SEQUENCE. Fire through the loadout. Select the MG when it comes up, hold fire, then release. | The next box shows the real next weapon with its rule ("NEXT AFTER SHOT", "NEXT ON RELEASE", …). Releasing the MG trigger hands over to the next weapon and the MG keeps its rounds. An empty next weapon is dimmed and says "NEXT RELOADS ON LANDING". | ☐ |
| 6 | 1 min | **Reload the page** (F5). | Sequence is still selected: the choice was saved. Change it back to ASSISTED from the menu. | ☐ |
| 7 | 1 min | Menu with a **controller**: Start → D-pad to Weapon switching → A → D-pad → A → B. | Same behaviour as the keyboard. *(Physical pad: please confirm. It was tested only with a mocked pad.)* | ☐ |
| 8 | 1 min | Esc > Go to station > **J**. Drop off the ledge holding fire, aiming down with the MG. | MG ground effect (default): a slow cushioned fall about 2 tiles above the floor while the magazine lasts. Firing does not lift you, and it stops when the magazine is empty. | ☐ |
| 9 | 1 min | Free play: movement, sword, hook, dummy. | Feels exactly like M2. Movement, sword, controller and aim constants are byte-identical. | ☐ |
| 10 | optional | Esc > **Loadout**: reorder the weapons, return to play. | HUD C next follows the new order in all modes. | ☐ |

## Developer comparison tools (still available, never saved)

Open the debug overlay with `` ` ``, then:

| Key | Cycles |
|---|---|
| V | Camera A–E |
| U | HUD A–C |
| N | MG current / support / ground |
| O | Switching mode, session only (a toast says "not saved") |

URL equivalents: `?cam=`, `?hud=`, `?mg=`, `?mgseq=release|empty`, `?switch=`. A normal launch without them always returns to D / C / ground and your saved switching mode.

## Things to judge (not decidable by tests)

- Does the **dim preview** (Manual, and Assisted with RPG/hook) read clearly as "this is what E selects", and not as a promise that the game will switch for you?
- Is the next box readable at your real play resolution? At window sizes that give pixel scale 2 (e.g. 1280×720), the next icon uses the same art size as the current one.
- MG `ground`: in open air, away from the floor, the slow fall settles at 80 px/s instead of the old `current` 110 px/s. This is the approved ground mode, but please confirm it in play.

Please report any step that fails, with its number.
