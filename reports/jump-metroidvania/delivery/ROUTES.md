# Route evidence

Every run starts from a fresh save. The input is scripted keyboard (or gamepad) presses through
the real game loop: no teleports and no state edits. The engine runs at 120 Hz fixed steps and
the bot uses comfortable moves. Traces are in `media/routes/*.json`, with a summary in
`media/routes/summary.json`.

Reproduce:
```sh
node tools/works/run-routes.mjs     # all runs, about 15 s
node tools/works/reach.mjs          # reachability by inventory, about 45 s (media/reach.json)
```

## Discovery orders (both end with the Registrar beaten)

| Route | Path | Gear at the end | Game time before the fight | Moves | Deaths | Registrar |
|---|---|---|---|---|---|---|
| **C-first** | A1-A2-A3-A4-C1-C2-C3 (Hook)-C4-C5-C7-C8 | sword + Hook, no gun | 69.3 s | 57 | 0 | won in 113.6 s, 0 hits |
| **B-first** | A1-A2-A3-A5 (pistol)-A7-B1-B2-B4-B7-B8-C5-C7-C8 | sword + pistol, no Hook | 192.6 s | 173 | 1 | won in 113.9 s, 0 hits |
| **Completion missing optional guns** | A1-A2-A3-A5 (pistol)-A7-B1-B2-B3 (machine gun)-hatch-C3 (Hook)-C4-C5-C7-C8 | pistol, machine gun, Hook; **no sniper, no RPG** | 146.9 s | 131 | 0 | won in 113.6 s, 0 hits |

- The **B-first death** is in C5, against a choir unit. The run shows the rule working: the bot
  woke at the B4 rest with everything kept, then went back through B7-B8-C5 and finished.
- The **B6 Counterweight** is optional and on none of these routes. Its win is shown by
  `tests/works-bosses.test.mjs`: 80.6 s, 0 deaths, 1 hit, sword and reflected rivets. It is also
  in the clip `media/clips/b6-counterweight.webm`.

## Input devices and frame rates

| Run | Result |
|---|---|
| Gamepad segment A1 → A2 → A3 (standard pad mapping) | reached, 14 moves |
| C-first at 30 / 60 / 144 Hz and with 4–49 ms jitter, input set each step | identical to 120 Hz: same step count, position and every event |
| C-first at 30 / 60 / 144 Hz and jitter, bot deciding once per drawn frame | all reached C8 |

The browser frame loop gives the same result as Node for the recorded clips at native, 30, 60
and 144 Hz (`media/evidence/perf.md`).

## Reachability by inventory (summary of `media/reach.json`)

The analyser simulates real physics for each gear set: sword; +pistol; +Hook; +pistol +Hook; all
guns; all guns +Hook. It runs each set in two tiers, comfortable and advanced. It found:

- **All 24 rooms** are reachable from A1 with every gear set.
- **No softlocks:** 0 rooms you cannot leave in the 852 checks (every door entrance × gear set ×
  tier), including every room entered with only the sword.
- **No hard gates on guns.** A completion is possible without each gun in turn.
- **The Hook makes these comfortable:** C3→C4, A2→B5 before the lever, the C1→C4 high route and
  the A8 sniper path. Each also has a sword-only advanced line.
