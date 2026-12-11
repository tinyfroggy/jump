# JUMP M3: The First Trial (start here)

This archive contains one complete experimental chapter of JUMP: the playable game, its source, the research, the design documents, the validation evidence, media and a review kit.

## 1. Read the summary (5 minutes)

[EXECUTIVE-SUMMARY.md](EXECUTIVE-SUMMARY.md) covers what was built, how it plays, what was validated and what still needs a human.

## 2. Play it first, without spoilers

```sh
cd playable
node tools/serve.mjs
```

Open **http://127.0.0.1:8080/** in a desktop browser (Chrome, Firefox or Edge). On the title screen, choose **The First Trial: Begin**.

- `npm start` (inside `playable/`) does the same thing. `PORT=9000 node tools/serve.mjs` picks another port.
- **No Node?** Run `python3 -m http.server 8080` inside `playable/`. Any static file server works. Opening `index.html` directly from disk does **not** work, because browsers block ES modules from `file://`.
- No install, build step or internet connection is needed. Nothing is ever sent anywhere.

Before playing, read only:
- [review/PLAYTEST-GUIDE.md](review/PLAYTEST-GUIDE.md) (spoiler-free).
- [review/CONTROLS.md](review/CONTROLS.md).

Avoid `design/`, `media/` and `review/SPOILERS.md` until after your first run: they show every room, secret and the boss.

## 3. After playing

1. Pause menu, or the title screen: **Export play data (local)**. This saves `first-trial-analytics.json` with your per-room times and deaths.
2. Fill in [review/HUMAN-VALIDATION-CHECKLIST.md](review/HUMAN-VALIDATION-CHECKLIST.md).
3. Then read [review/SPOILERS.md](review/SPOILERS.md), [review/OPEN-QUESTIONS.md](review/OPEN-QUESTIONS.md) and [review/RECOMMENDATIONS.md](review/RECOMMENDATIONS.md).

## What's in the box

| Folder | Contents |
|---|---|
| `playable/` | The runnable game: `index.html`, `js/`, the static server, `package.json` |
| `source/` | Full source snapshot with tests and tools (no Git history). Same code as `playable/`, plus `tests/` and `tools/` |
| `research/` | [RESEARCH.md](research/RESEARCH.md) (findings with sources), [SOURCES.md](research/SOURCES.md), [RESEARCH-TO-IMPLEMENTATION.md](research/RESEARCH-TO-IMPLEMENTATION.md) |
| `design/` | [OVERVIEW](design/OVERVIEW.md) (with the [world map](design/world-map.png)), [ROOMS](design/ROOMS.md), [WEAPONS](design/WEAPONS.md), [DIFFICULTY](design/DIFFICULTY.md), [MOVEMENT-REFERENCE](design/MOVEMENT-REFERENCE.md), [SECRETS-AND-SHORTCUTS](design/SECRETS-AND-SHORTCUTS.md), [ENEMIES](design/ENEMIES.md), [BOSS](design/BOSS.md), [DECISIONS](design/DECISIONS.md) — **spoilers** |
| `validation/` | [README](validation/README.md) (all results), [DEFECT-REGISTER](validation/DEFECT-REGISTER.md), [KNOWN-LIMITATIONS](validation/KNOWN-LIMITATIONS.md), raw logs in `node/` and `browser/` |
| `media/` | Screenshots and short clips by topic, plus three full scripted playthroughs ([media/README.md](media/README.md)) — **spoilers** |
| `review/` | Playtest guide, controls, checklist, open questions, recommendations, spoilers |
| `engineering/` | [IMPLEMENTATION](engineering/IMPLEMENTATION.md), [ARCHITECTURE](engineering/ARCHITECTURE.md), [REPRODUCE](engineering/REPRODUCE.md), [COMMITS](engineering/COMMITS.md), `MANIFEST.txt`, `SHA256SUMS.txt` |

> **About the videos.** Every recording was produced by a deterministic **scripted-input bot** running the real game in a browser, and each frame is labelled "SCRIPTED INPUT". None of it is human gameplay, and no human times, scores or ratings appear anywhere in this archive.
