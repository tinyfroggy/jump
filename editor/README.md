# JUMP Studio: how the editors are built

`npm start`, then open http://127.0.0.1:8080/editor/. Everything here is plain HTML, CSS and JS
modules: no framework, no build step. The editors save through the dev server (`tools/serve.mjs`).

## The folders

```
editor/
  index.html          JUMP Studio: the one window around every editor
  studio/             the Studio itself
    workspaces.js       the rail (workspaces) and the views in each, and the address (#view/inner). Pure.
    search.js           Ctrl+K: actions, rooms, drawings, enemies, bosses, texts in one ranked list. Pure.
    studio.js           frames, rail, tabs, finder, keys, save light
    play-dock.js        Play: the game in a panel beside the editors, reloaded on every save
    play-options.js     the one Play vocabulary (where / which room / Everything or Sword only), and the Play popover's choices (BEG-16). Pure.
    studio.css
  shared/             used by every editor
    theme.css           colours, type and the base look (the design tokens are at the top)
    common.js           data loading and saving, KINDS (drawing sizes), small DOM helpers
    embed.js            makes a page work inside the Studio (and sends it there when opened alone)
    press-ready.js      press-on-ready queue: a Studio press waits until the page's boot bound its handlers (BEG-1). Pure.
    words.js            plain words first: room names before ids, named depths, paint keys (BEG-6). Pure.
    icons.js            the icon set, automatic button icons (data-noicon turns them off), tips
    game-things.js      the game's enemies, bosses, people, guns, modules and lore, in plain words. Pure.
    inspector.js        the "About it" card: picture, numbers, where it is used, what you can do
    history*.js, recent.js, share.js, merge.js, track.js, play-data-logic.js
    room-refs.js        every place in the editor data that names a room; the merge renames rooms through it
  home/               Home: what to make, your work, recent, sharing
  library/            Library: everything in the game and everything you made, to place, copy or redraw
    catalog.js          the list of it all, where each thing is used, and its actions. Pure, tested.
  rooms/              World › Rooms: the Room editor and its helpers (map, doors, art layers, …)
    level-checklist.js  "Make a level": the steps from an empty room to one worth playing. Pure.
  progress/           World › Can it be finished?
  art/                Art: the Art editor, and Characters › Hero (its hero kit)
    art-logic.js        the drawing logic (tools, selection, outline, ramps, tags, …). Pure, tested.
  enemies/            Characters › Enemies
  bosses/             Characters › Bosses
  texts/              Writing
  play-data/          Play data
```

One rule keeps it tidy: **an editor's own files live in its folder; anything two editors use goes in
`shared/`.** Logic that needs no DOM goes in its own `*-logic.js` or `*-core.js` module so `tests/`
can import it under Node.

## How the Studio works

- **One frame per editor page.** The Studio loads each page in its own `<iframe>` the first time it
  is opened, and keeps it alive, so switching back is instant and nothing is lost. A page is never
  loaded twice: Characters › Hero is the Art editor's hero kit, in the Art editor's frame.
- **The address says where you are:** `#<view>` or `#<view>/<the page's own hash>`, for example
  `#rooms/room=A4&mode=art` or `#art/sprite=hero_run`. Every place can be bookmarked, linked and
  reloaded. A workspace name (`#cast`) opens its first view. Unknown addresses open Home.
- **The pages talk to the Studio with `postMessage`,** same origin only, through `shared/embed.js`:

  | Message | From | Meaning |
  |---|---|---|
  | `studio:hello` | page | the page frame is up (the Studio then sends anything it queued) |
  | `studio:ready` | page | the page's boot bound its handlers (`markBooted()` in embed.js); queued presses flush then, never onto a handler-less button |
  | `studio:hash` | page | the page's own hash changed; the Studio updates its address and view |
  | `studio:dirty` | page | unsaved changes or not (read from the page's `#state` line) |
  | `studio:saved` | page | a save reached the game; the other frames reload when next shown |
  | `studio:open` | page | open another view (a link to another editor, `openView()`) |
  | `studio:find`, `studio:workspace` | page | Ctrl+K and Alt+1..7 pressed inside the page |
  | `studio:go` | Studio | go to this place inside the page (sets its hash) |
  | `studio:press` | Studio | click this button (for example `#new` for "New room") |

- **Pages still work alone.** A page opened directly goes to the Studio at the same place. Add
  `?solo` to keep it alone (`/editor/art/?solo`). Inside the Studio a page hides its own title and
  its links to the other editors (`html.in-studio` in `shared/theme.css`).
- **Pages ask each other for things through the hash.** The Library's buttons open another view
  with a request in its hash; the page does it once and puts its plain address back:

  | Hash | Page | Does |
  |---|---|---|
  | `#brush=c` | Rooms | picks that brush (a glyph, `blk:<name>`) in the room open now |
  | `#boss=clerk` | Rooms | sets that game boss in the room open now if it is yours, else makes a new room for it |
  | `#copy=<sprite>`, `#redraw=<sprite>` | Art | copies a game drawing as yours, or redraws it in the game (a reskin) |
  | `#copy=<glyph>` | Enemies | a new enemy of yours made from a game enemy (look, movement, health) |
  | `#cat=bosses&item=boss:clerk` | Library | that kind and that thing |

- **Play** (one concept, `studio/play-options.js`) opens a popover — where (beside the editors
  or a new tab), which room, and start with (Everything / Sword only) — then plays in the dock
  (`studio/play-dock.js`) at that room, or the room open in Rooms, or the room you last opened.
  The dock reloads after every `studio:saved`, and the game's "Back to the editor" button (it
  runs with `embed=1`) closes it. The Room editor's own `P` still plays the room being painted.
- **Saving stays per editor,** exactly as before: each editor posts its sections to
  `/__dev/custom`. The Studio only shows the result: the save light and the dots on the rail.

## Adding an editor

1. Make `editor/<name>/index.html` and `<name>.js`. Link `../shared/theme.css` and load
   `../shared/embed.js` as a module in `<head>`.
2. Keep an element with `id="state"` that says "unsaved" while there are unsaved changes.
3. Add a view to a workspace in `studio/workspaces.js` (or a new workspace with an icon from
   `shared/icons.js`). If it has things to find, add them to `buildIndex` in `studio/search.js`.
4. If the page has places worth linking, keep them in `location.hash` and listen for `hashchange`.
5. Add a test in `tests/editor/studio.test.mjs` if you changed the address or the search.

## Animation by state (Art editor ↔ game)

A drawing may carry `tags` (`idle`, `move`, `windup`, `attack`, `hurt`: inclusive frame ranges) and
`durations` (ms per frame, `null` = use `fps`). The editor writes them; the game reads them in
`js/works/custom/art-anim.js`, which picks the run from what an enemy or boss is doing. Without tags a
drawing plays exactly as it always did. `tools/works/custom-apply.mjs` checks them on every save.
