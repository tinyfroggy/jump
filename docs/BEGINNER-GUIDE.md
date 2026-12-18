# JUMP Studio — a beginner's guide

You do not need to be a programmer (or have ever made a game) to build rooms, drawings,
enemies, bosses and words for JUMP. Everything below is done by clicking, dragging and
typing in the editor pages. This guide describes the Studio as it is now.

## Starting the editors (no terminal needed)

You need Node.js once: install the LTS version from <https://nodejs.org> (the big button,
then Next, Next, Install). Then, in the folder with the game files:

- **Windows:** double-click `START-EDITOR.bat`
- **macOS:** double-click `START-EDITOR.command`
- **Linux:** double-click `START-EDITOR.desktop`, or run `./START-EDITOR.sh`

A window opens and stays open while you work — that window *is* the editor server; the
editors save through it. Your browser opens the game; choose **Editor** in its title menu,
or open <http://127.0.0.1:8080/editor/> directly. Close the window when you are done.
If port 8080 is already taken, the window says so — start it again with `PORT=8090`
(macOS/Linux: `PORT=8090 ./START-EDITOR.sh`; Windows: set `PORT` first).

(Developers can still run `npm start` in the project folder instead.)

If something goes wrong, the launcher window says so in plain words — including when
Node.js is missing and where to get it.

## The Studio window

- The **rail on the left** switches workspaces: Home, Library, World, Art, Characters,
  Writing, Play data. `Alt+1` … `Alt+7` do the same from the keyboard.
- **Find** (top centre, or `Ctrl+K`) searches everything — rooms by name or id, drawings,
  enemies, bosses — and also plain requests like “new enemy” or “new room”.
- The **save pill** (top right) is the one place that tells you whether everything is
  saved. A gold dot on a rail item means that editor has unsaved changes. Editors also
  save by themselves a few seconds after you change something (`Ctrl+S` saves at once).
- **Play** (top right) opens a small chooser — *where* (beside the editors, or in a new
  tab), *which room*, and *start with* (**Everything**: all guns and the Hook, or
  **Sword only**). Beside the editors is handy while building: every save reloads the game
  there. In the Room editor, pressing `P` plays the room you are painting over the canvas
  (see “Trying your room” below).

## Home — start something

The big cards really start the thing they name, on the first click:

- **Make a level** — opens the Room editor with the new-room dialog already open.
- **New drawing / New enemy / New boss** — opens that editor with a fresh form ready to
  shape (the enemy and boss forms start prefilled with a simple drawing and sensible
  numbers, so you can see them move at once — change anything you like).
- **Reuse from the game** — the Library: every enemy, boss, block and item in the game,
  ready to place in your rooms or copy and change.
- **Redraw the hero**, **Write a sign** — jump straight to those editors.

Below are your work so far (rooms, drawings, enemies and bosses counts, in plain words)
and your recent rooms and drawings. **Share my work** downloads one file with everything
you made; **Open a shared map** lets you look inside a friend's file and add it to yours.

## Making a level (World › Rooms)

1. **New room**: pick the look (district), a name, and a size in screens — one screen is
   one camera view (30 × 17 tiles) — then **Place on the map**. As you move the pointer
   over the world map, a ghost of the room follows it and says what clicking there would
   do (“New room here — door to B6”, or why not). Click a free spot; a door to each
   reachable neighbour is made for you, and the message at the bottom says which ones.
2. The **“Make a level” checklist** is pinned at the top of the panel on the right. It
   always shows your next step. Steps a new room starts with (its floor, and the door made
   for you) are labelled **“(already fine)”** — they are done, but not by you, and the
   checklist does not pretend otherwise.
3. **Paint**: choose a brush on the left (rock, planks, spikes, enemies, items, your own
   drawings) and drag on the room. Right-drag erases, `Alt`-click picks up what is under
   the mouse. Brush tiles say what they paint; your own enemies are painted with their
   paint key — a number (1–9) or a letter (press **C** to paint it, for example).
4. **Doors** are listed under Doors on the right, with the wall each sits in spelled out
   (“left wall”, “right wall”…); add one by clicking the wall your room shares with a
   neighbour, or with the “add a door” chooser under Doors.
5. **Undo and redo** are per room: `Ctrl+Z` / `Ctrl+Y`, or the Undo/Redo buttons at the top.
   The buttons are greyed out at the ends (“Nothing to undo”), their labels name the last
   step (“Undo: paint”), and the footer counts your steps (“undo 12 · redo 0”). A room
   remembers up to 400 steps; if it fills up, a message says the oldest steps were let go.
   Undo in one room never touches another room. Unsaved room work is also kept in this
   browser while you work, so an accidental reload does not lose it.
6. **Selecting several things**: with the Select tool (`S`), drag a rectangle of tiles
   (gold marching ants mark it); `Shift`-drag adds another area. `Ctrl+C`/`Ctrl+X` copy or
   cut, `Ctrl+V` pastes (the piece follows the mouse — click to drop, `H`/`V` flip it),
   `Delete` clears, `Esc` cancels. In Art layers, `Shift`-click pictures (or tick their
   boxes in the list) to select several at once, then drag, arrow-nudge, `Delete`, or
   `Ctrl+D` to duplicate them together.
7. **Save** (or auto-save) puts the room into the game — the same checks run, and any
   problem is listed under Checks. Door checks walk the hero through each door the way
   the game does, so a warning names the real problem: a door that opens over a drop, a
   door covered by the floor, or spikes or slag right where the hero lands. Each warning
   says what to paint and where. Warnings that come back from a save are shown in the
   save message itself, so you can read them before anything else replaces it.

The first visit shows a short tour; **Help › Tour** plays it again. Its bubble sits beside
what it describes instead of covering it, and it hides itself while a dialog (like the
new-room one) is open.

### Changing a room's size, name or story

In the Room panel (right side):

- **Size**: type the Width and Height in screens (the tile count is shown beside them).
  The same change can be made by dragging the room's right or bottom edge on the world
  map. Shrinking warns you first if anything you made would be cut off; `Ctrl+Z` brings
  it back either way.
- **Name**: rename what people see.
- **Rename…** gives the room a new short id (like `A9`) and moves every door, arrival
  spot and picture that names it, so nothing is left pointing at the old id.
- **Duplicate…** copies the whole room (tiles, sign texts, traps and pictures) to a new
  spot on the map. The copy starts with no doors — add them under Doors.
- **Move on the map** picks a new spot for the room.
- **Delete room** asks first and lists what goes with it (its doors, signs, traps,
  pictures, boss fight). Deleting cannot be undone with `Ctrl+Z`; the **History** button
  (saved copies kept in this browser) is the way back.

### Your placed enemies, tuned one copy at a time

Under **Texts and parameters** in the Room panel, each painted copy of one of *your*
enemies gets its own small row (“The Bell-Flayed 1 at 12, 11”) with **Health**, **Speed**
and **Damage** boxes. Blank means the enemy's own value (shown in grey). Changing one, or
pressing **Reset to defaults**, affects only that copy — the enemy everywhere else keeps
its values. **Show** centres that copy on the canvas.

### Trying your room (play-test and back)

Press `P` (or the Play button): the Room editor saves first, then the real game opens
over the canvas with a bar at the top — *Start with: Everything / Sword only*,
**Restart room**, **Open in a new tab**, and **Back to editing**. Press `Esc` twice
quickly (or the Back button) to return to painting. `Shift+P` opens the play-test in a
new browser tab instead. Your saved game is never touched by a play-test.

### Art layers (Tab): pictures, lights and layers

- **Room library** (left): click a light, room backdrop or prop, then click in the room
  to place it (move the pointer to preview; `Esc` cancels). **Place a drawing** puts one
  of your Art drawings on the Sky, Back or Front layer.
- Click a placed picture or light to select it. Its **Selected** panel is where the
  settings live:
  - **Depth** — how far away the picture sits, as named choices: *Fixed to the screen*,
    *Very far away*, *Far away*, *Middle distance*, *Moves with the room*, *Close to the
    camera* (the number is only small subtext). There is no Depth box until something is
    selected.
  - **Fit** (drawings only) — *As drawn (one place)* keeps the size you place it at;
    *Stretch to fill the room*, *Cover the room (crop)* and *Tile across the whole room*
    keep filling the room after any resize.
  - **Layer** — Sky (behind the walls), Back (behind the player), Front (over everything).
- **Lock** checkboxes (in the Show row) take a layer's pictures out of the way: locked
  pictures cannot be dragged on the canvas (the list below still selects them). **Lock
  doors** does the same for gold doors in Tiles mode.
- If a picture ends up outside the room, the **Art in this room** list says “outside the
  room” and offers **Bring in** to pull it back inside.
- **Room look**: platform shadows, your own sky colours, hide the painted back wall.

## Drawings, enemies and bosses

- **Art**: “New drawing” (top) starts blank with size cards. Draw, use **Frames** to make
  it move, and Save. A drawing can become an enemy, a boss, a block, or a new look for a
  game picture.
- **Characters › Enemies**: pick a drawing from the thumbnails, choose *how it moves* from
  the picture cards, set its name and toughness, and Save. Its **Number** is the paint key
  used in the Room editor — the explainer line under it says which key and how many you
  can have (numbers 1–9 first, then spare letters). Choose its **kind** with the three
  picture cards:
  - **Enemy** — no health bar, up to 99 health.
  - **Mini-boss** — health bar with its name, can keep a heart piece where it falls,
    up to 999 health.
  - **Boss** — health bar plus a fight plan (in the Boss editor), up to 999 health.
  
  Switching kind never loses a fight plan, extra health or a reward — they wait dormant
  until the kind needs them again.
- **Characters › Bosses**: phases and moves for a boss's fight. A boss fights in a room
  via **Boss fight in this room** in the Room panel (with a Boss anchor and Boss gates to
  paint). Paint the boss **past** its gate, on the far side from the door the hero comes
  in by: the gates shut once the hero and the boss are both past them. A boss painted
  between the door and its gate gets a plain warning when you save, and Share refuses it
  until it is moved. The editor will not paint an enemy onto a gate tile.

Each of Art, Hero, Enemies and the Library shows a short welcome card the first time you
open it; **Got it** dismisses it for good.

## Writing (signs, lore plates, NPCs)

Everything written in the game is in one list, grouped by room, with a preview in the
game's own text box. Rooms of your own are editable directly. A room that ships with the
game is read-only *until* you press **“Make my own copy of these words”** right on the
panel: that copies the room's words (and map) into your work, leaving the shipped game
untouched, and the words become editable in the same sitting. NPC lines themselves always
come with the game and stay read-only, but you can read and search them.

## Can it be finished? (World › Progress)

This page walks the doors and locks with your saved rooms. The **Map** picker at the top
chooses which map to judge — the game's own, or one of your separate maps, each judged on
its own from its own start room. You tick what the hero carries: **the sword** (always
carried) and **the hook** — those are the only two that open doors, so they are the only
tick-boxes. Guns and modules are listed under *Every item in the world*; they help with
jumps and fights, which this page does not check (use Play-test for jumps). The verdict
at the top says plainly whether the walk can finish the game.

## Play data

Testers' play logs (rooms visited, deaths, time, heatmaps) are read here — nothing is
uploaded anywhere. Open the files a tester sent, look at **this browser's own logs**, or
press **See a sample** to learn the page with a made-up example log. The files live in a
`play-data` folder inside the tester's `JUMP-work` folder (`game.json` for the game,
`editor.json` for the editors).

## Good to know

- Rooms are screens of 30 × 17 tiles; the hero is about one tile big. A jump rises about
  3 tiles, a double jump about 5, and a running jump clears about 4.
- Rooms need a closed rock border; only doors open it.
- Everything you make is kept in one work file inside the game folder, rebuilt and
  checked on every save. With nothing saved yet, the game is exactly as shipped.
- Press `?` in the Studio for the keyboard shortcuts.
