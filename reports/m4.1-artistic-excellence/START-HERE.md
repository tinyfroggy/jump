# JUMP M4.1: Artistic Excellence

This archive is the full M4.1 delivery:

- the playable build and its source;
- the before/after gallery and real-time videos;
- the research, decisions, review and defect register;
- the validation and performance records.

M4.1 refines the art of M4 "Ember Gothic". It does not change gameplay.

## 1. Play it (2 minutes)

```sh
cd playable
node tools/serve.mjs          # then open http://127.0.0.1:8080/
```

**Requirements**
- You need Node, and nothing else: no install and no build.
- Without Node, run `python3 -m http.server 8080` in `playable/` instead.
- Opening `index.html` directly from disk does not work, because browsers block ES modules on file://.

**Saves and options**
- M4 saves load unchanged.
- Comparison switches are listed in [playable/README.md](playable/README.md). For example, `?hero=m4`
  shows the old hero. They are presentation-only and never saved.

## 2. Look at it (5 minutes)

**[gallery/index.html](gallery/index.html)** is the offline before/after gallery. It opens straight
from disk.

| Action | How |
|---|---|
| Compare M4 and M4.1 | Drag across a pair, or press **T** / the Toggle button to flip it |
| Zoom to the pixel | Double-click a pair, or use Zoom |
| Move between rooms | **J** and **K** |

**Spoilers.** The entry page is spoiler-free. The secret rooms and the boss are in closed sections at
the bottom, and their images and videos load only when you open them.

**Videos** are in `gallery/video/`, listed in [gallery/video/index.json](gallery/video/index.json):

- the hero reel;
- the title scene (also with Reduce Motion);
- depth in motion (also with parallax off);
- fast gameplay;
- boss readability, with M4 | M4.1 side by side for traversal and the boss.

They are real-time (1 s of video = 1 s of game). Every clip is labelled on screen:

- **scripted input** for route-bot gameplay and scripted key presses;
- **scripted camera pan** for depth clips, which have no input.

None of them is human play.

## 3. Read it

| File | What is in it |
|---|---|
| [EXECUTIVE-SUMMARY.md](EXECUTIVE-SUMMARY.md) | One page: what changed, what was measured, what is still weak |
| [docs/research.md](docs/research.md) | Sources studied (Blasphemous, Hollow Knight, Dead Cells, Katana ZERO, Celeste), lessons, and where each was applied |
| [docs/COMPETITION.md](docs/COMPETITION.md) | Competing treatments for R08, R06 and the home screen; winners and rejected concepts |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Style decisions: scene planes, value structure, light, depth, hero, home, randomness |
| [docs/ROOMS.md](docs/ROOMS.md) | Room-by-room notes: function, landmark, key light, depth |
| [docs/REVIEW.md](docs/REVIEW.md) | Independent AI critique, blind A/B, blind room recognition, corrections |
| [docs/DEFECTS.md](docs/DEFECTS.md) | Defect register: fixed, open, won't fix |
| [docs/REGRESSIONS.md](docs/REGRESSIONS.md) | Gameplay, routes, saves, menus, training isolation, framerate identity: M4 vs M4.1 |
| [docs/PERFORMANCE.md](docs/PERFORMANCE.md) | Frame times and room entry, M4 vs M4.1; the entry-hitch investigation and fix |
| [docs/LIMITATIONS.md](docs/LIMITATIONS.md) | What is unvalidated or still weak |
| [docs/PROVENANCE.md](docs/PROVENANCE.md) | Where every asset came from, and the licences |
| [docs/REPRODUCE.md](docs/REPRODUCE.md) | Commands that regenerate every result here |
| `review/` | Raw reviewer outputs and the blind-test key |
| `validation/` | Raw logs: `node/` (tests and route bots), `browser/`, `performance/`, `baseline-m4/` (the same suite on M4) |
| `engineering/` | Commit history, file manifest, SHA-256 sums |
| `source/` | The committed source: code, tests and tools |

## 4. What has not been checked

- **No human has reviewed M4.1's art.** The critiques were AI reviewers.
- **No physical hardware or controller was tested.** All performance figures are from software
  rendering (SwiftShader).

Details: [docs/LIMITATIONS.md](docs/LIMITATIONS.md).
