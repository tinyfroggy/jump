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
  there. In the Room editor, pressing `P` plays the room you are painting over the canvas.

## Home — start something

The big cards really start the thing they name, on the first click:

- **Make a level** — opens the Room editor with the new-room dialog already open.
- **New drawing / New enemy / New boss** — opens that editor with a fresh, empty form.
- **Reuse from the game** — the Library: every enemy, boss, block and item in the game,
  ready to place in your rooms or copy and change.
- **Redraw the hero**, **Write a sign** — jump straight to those editors.

Below are your work so far (rooms, drawings, enemies and bosses counts, in plain words)
and your recent rooms and drawings. **Share my work** downloads one file with everything
you made; **Open a shared map** lets you look inside a friend's file and add it to yours.

## Making a level (World › Rooms)

1. **New room**: pick the look (district), a name, and a size in screens — one screen is
   one camera view (30 × 17 tiles) — then **Place on the map** and click a free spot next
   to a room. A door to a neighbour is made for you when you place it.
2. The **“Make a level” checklist** is pinned at the top of the panel on the right. It
   always shows your next step. Steps a new room starts with (its floor, and the door made
   for you) are labelled **“(already fine)”** — they are done, but not by you, and the
   checklist does not pretend otherwise.
3. **Paint**: choose a brush on the left (rock, planks, spikes, enemies, items, your own
   drawings) and drag on the room. Right-drag erases, `Alt`-click picks up what is under
   the mouse. Brush tiles say what they paint; the room file keeps a short key for each
   (for example, your own enemies are painted with their number key — “press 2 to paint it”).
4. **Doors** are listed under Doors on the right; add one by clicking the wall your room
   shares with a neighbour.
5. **Art layers** (the tab at the top) places drawings and lights on the room's sky, back
   and front. How far away a picture sits is a named choice — *Fixed to the screen*,
   *Far away*, *Moves with the room*, *Close to the camera* — with the number only as
   small subtext.
6. **Play** (`P`) tries the room in the real game without touching your save. **Save**
   (or auto-save) puts the room into the game — the same checks run, and any problem is
   listed under Checks.

The first visit shows a short tour; **Help › Tour** plays it again. Its bubble now sits
beside what it describes instead of covering it.

## Drawings, enemies and bosses

- **Art**: “New drawing” (top) starts blank with size cards. Draw, use **Frames** to make
  it move, and Save. A drawing can become an enemy, a boss, a block, or a new look for a
  game picture.
- **Characters › Enemies**: pick a drawing, choose *how it moves* from the picture cards,
  set name and toughness, and Save. The number under its name is the key that paints it in
  the Room editor — your own enemies are limited only by the number keys.
- **Characters › Bosses**: phases and moves for a boss's fight. A boss fights in a room
  via Room › Boss in the Room editor (with a Boss anchor and Boss gates to paint).

Each of Art, Enemies and the Library shows a short welcome card the first time you open
it; **Got it** dismisses it for good.

## Writing (signs, lore plates, NPCs)

Everything written in the game is in one list, grouped by room, with a preview in the
game's own text box. Rooms of your own are editable directly. A room that ships with the
game is read-only *until* you press **“Make my own copy of these words”** right on the
panel: that copies the room's words (and map) into your work, leaving the shipped game
untouched, and the words become editable in the same sitting. NPC lines themselves always
come with the game and stay read-only, but you can read and search them.

## Can it be finished? (World › Progress)

This page walks the doors and locks with your saved rooms. You tick what the hero carries:
**the sword** (always carried) and **the hook** — those are the only two that open doors,
so they are the only tick-boxes. Guns and modules are listed under *Every item in the
world*; they help with jumps and fights, which this page does not check (use Play-test
for jumps). The verdict at the top says plainly whether the walk can finish the game.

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
- Everything you make lives in one file, `js/works/custom-data.js`, rebuilt and checked
  on every save. With it empty, the game is exactly as shipped.
- Press `?` in the Studio for the keyboard shortcuts.
