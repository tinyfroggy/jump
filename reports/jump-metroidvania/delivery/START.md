# JUMP — The Unending Works: how to start

Requirements: Node.js 18 or newer (tested on 26.15) and a current Chromium, Firefox or Safari.
No install step and no dependencies; the game is plain ES modules.

```sh
cd JUMP-THE-UNENDING-WORKS          # the extracted folder
PORT=8081 node tools/serve.mjs      # serves the game
# open http://localhost:8081/       -> title menu: Continue / New Game / Training / Settings / Credits
```

Saves, settings, controls and analytics for this build live under their own `jump-mv:` browser
storage namespace, so an older JUMP build on another port keeps its records untouched.

Tests (Node only, no browser needed):

```sh
npm test                                   # whole suite (rules, rooms, bosses, UI, original game)
node tools/works/walk.mjs all              # every door entry of every room is safe
node tools/works/author-works.mjs          # rebuild js/works/room-maps.js from tools/works/rooms-*.mjs
```

Developer shortcuts (never needed to play): `?works=new&noscene` starts straight in the Works,
`&room=C3` enters a room (marked as a developer session, not counted as a real run); the backquote
key opens the debug overlay.
