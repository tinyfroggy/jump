# JUMP M4: Art Direction, Environmental Storytelling and Complete UI/UX Identity

This archive is the full M4 delivery: the playable build, its source, the art direction, the
before/after evidence, videos and the validation record.

## 1. Play it (2 minutes)

```sh
cd playable
node tools/serve.mjs          # then open http://127.0.0.1:8080/
```

You need Node (tested with v26), and nothing else: no install and no build. Without Node, run
`python3 -m http.server 8080` in `playable/` instead. Opening index.html directly from disk does
not work, because browsers block ES modules on file://. More options are in
[playable/README.md](playable/README.md).

The title screen offers New Run, Continue, Training Room, Tutorial, Settings and Credits. For
controls, see [designer-review/CONTROLS.md](designer-review/CONTROLS.md).

## 2. Look at it (5 minutes)

- **[gallery/index.html](gallery/index.html)** is the offline before/after gallery. It opens
  straight from disk. Drag the gold line to compare M3 and M4, and double-click a pair to zoom
  to the pixel. Labelled side-by-side PNGs are in [gallery/comparisons/](gallery/comparisons/).
- **[media/overview/m4-overview.mp4](media/overview/m4-overview.mp4)** is a 54-second overview
  cut from real gameplay. There are also clips per zone (`media/environments/`), menus
  (`media/menus/`), the boss (`media/boss/`) and the full 100 % run (`media/gameplay/`). All
  recordings are **scripted input** (route bot or scripted menu input), not human play, and
  every clip says so on screen. The index is [media/media-index.json](media/media-index.json).

## 3. Read it

| Folder | What is in it |
|---|---|
| [EXECUTIVE-SUMMARY.md](EXECUTIVE-SUMMARY.md) | One-page summary: what changed, results, open items |
| [research/](research/RESEARCH.md) | Visual research and the principles taken from it |
| [art-direction/style-guide/](art-direction/style-guide/STYLE-GUIDE.md) | The chosen direction, "Ember Gothic": rules for values, colour, light, UI |
| [art-direction/palettes/](art-direction/palettes/PALETTES.md) | Zone palettes, reserved gameplay colours |
| [art-direction/concept-exploration/](art-direction/concept-exploration/CONCEPT-COMPETITION.md) | Three directions built in-engine, judged, one chosen |
| [art-direction/rejected-directions/](art-direction/rejected-directions/REJECTED-DIRECTIONS.md) | The two directions not chosen, and why |
| [art-direction/zone-identities/](art-direction/zone-identities/ZONE-IDENTITIES.md) | Six zones, per-room story beats and landmarks |
| [art-direction/asset-library/](art-direction/asset-library/ASSET-LIBRARY.md) | All 91 new sprites, as sheets |
| [validation/](validation/visual-review/VISUAL-REVIEW.md) | Visual review, performance, gameplay regressions, menu tests, save compatibility, known limitations |
| [designer-review/](designer-review/REVIEW-GUIDE.md) | What a human reviewer should check, and how |
| [licensing/](licensing/PROVENANCE.md) | Where every asset came from |
| [engineering/](engineering/ARCHITECTURE.md) | Architecture, audio, how to reproduce every result, commit history |
| `source/` | The committed source: code, tests and tools |

## 4. What has not been checked

No human has played or reviewed M4 yet. Physical controller testing is pending, and nobody has
listened to the audio. Details: [validation/known-limitations/KNOWN-LIMITATIONS.md](validation/known-limitations/KNOWN-LIMITATIONS.md).
