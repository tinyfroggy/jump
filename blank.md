> **Status: historical proposal — not a current brief.** This visual review/redesign plan is kept for reference; current art direction is `js/works/b3/README.md` and the rules in `AGENTS.md`.

# JUMP · The Unending Works — visual review and redesign plan

**Start with A1, Wake Cradle.** Make the player feel they have just escaped a machine that still has a job to do. Build one convincing room, compare it with the current version in motion, then decide what deserves to carry into A2–A4.

This is a proposal. The review draws on fresh room captures from the local build and the drawing code. The observations about composition are visual judgments. Pacing, combat feel and the first five minutes still need a continuous play-test. The opening rooms are the proposed scope, not a measured five-minute route.

## What feels boring, and why

The strongest images already belong to JUMP. A human outline inside a mechanical cradle, a conveyor running out of a mouth and a scale holding a folded blanket all suggest a factory with a terrible purpose. Keep them. The problem is what happens after the player has seen each image once.

- **The big objects feel frozen.** A1 has falling droplets, A2 has a blinking eye, A3 has falling streaks and A4 has a moving needle. At playing size those details are easy to miss. Give the largest object in each active room one readable action with a cause and a consequence.
- **Different illustrations share a familiar frame.** Dark rectangular terrain encloses a detailed central picture. Thin platforms cross the picture. Vary how much sky is visible, where the eye settles and which direction the architecture pulls the player.
- **The scenery sometimes wins the player's attention.** In A2 the face, tongue and wheels have much more visual weight than the small figure on the platform. The face should be memorable, but the next landing must remain obvious while the player is moving.
- **The factory looks too orderly in places.** Show where chains scrape, oil runs, workers patched a leak or something tried to get out. Put wear where a machine would cause it. Random cracks on every tile will make the scene harder to read.
- **Constant intensity makes surprises less effective.** Save the biggest movement for an arrival, a discovery or a change in the world. Leave some rooms quiet enough for the player to notice the difference.

Keep the hard pixel silhouettes, industrial body horror, small surveyor against enormous structures and the contrast between machinery and human traces. Pause expansion into more rooms, bosses and abilities while testing the opening direction.

## The opening, room by room

### A1 · Wake Cradle — escape

**Current anchor.** The central cast has an empty human shape, tally marks, clamps and exposed tubing. The first screen also has to teach movement. A player reading a prompt can miss the most important image.

**Proposed sequence**

1. Begin with the outline visible in cold light. Keep the player and the first safe floor readable immediately.
2. Release the clamps in sequence. Let one catch briefly before it snaps loose. Two cables drop, swing with different weights and settle. A short mechanical sound marks the release.
3. Vent cold vapor along the base, behind the player's feet. Bring the work lights on from the cradle toward the exit. Use a gradual change in brightness.
4. Let the player move throughout. If they leave quickly, let them go. The empty cast and tally marks should explain the event even to someone who missed it.
5. On a return visit, show the open cradle, an occasional drip and one loose cable. Avoid repeating the introduction on death or re-entry. Use existing run state where possible and preserve old saves.

**Composition.** Give the outline a quiet patch of background. Reduce detail behind the player. Break up the outer stair faces with exposed supports while preserving the exact landing edges. Keep the prompt clear of the release action. Present one movement instruction at a time, with the correct controls for keyboard or gamepad.

**Review.** Test a slow first visit, an immediate sprint, a death, a return and a loaded save. Can a new player find the hero, identify an exit and describe what just happened without reading lore?

### A2 · Sorting Floor — the factory is working

**Current anchor.** The first view shows suspended figures on a line. The second reveals the giant face and the belt running out of its mouth. Treat the two views as one machine.

- Establish a slow conveyor rhythm before revealing the face. Move the hangers along the rail, with a slight delayed sway as each passes a joint. Carry the same rhythm into the belt and rollers.
- Let the eye track the player through a limited arc. Keep the blink. Have the jaw contract as a load passes. Move a soft shadow over the rear wall in time with the mechanism.
- Once the face is visible, let one load snag. The belt draws taut, the jaw catches, the hangers jerk and the machine resumes. Use a brief metallic knock and movement of the machinery to sell the weight. Avoid shaking the camera during a jump.
- Mute the highlights on the tongue where it meets the playable ledge. Keep moving shadows off the player, enemies and platform lips. Avoid attack colors on harmless motion.

**Review.** Cross in both directions and stop at the camera boundary. The line should stay continuous. If players dodge the jaw as though it deals damage, soften the action or move it deeper into the scene.

### A3 · Split Shaft — look up

**Current anchor.** The tall shaft contains a diverter, a snagged sling and a long diagonal mechanism. Use the full height to change the rhythm after A2.

- Frame the first view around a strong upward diagonal and a visible first landing. Let a distant load rise through a gap, briefly revealing light from above.
- Allow the sling to tug against the jammed diverter. A little dust falls, then the machinery goes still. Keep the player free to climb at their own pace.
- Open a band of skyline between heavy supports. Group cables into a few legible runs. Keep the moving shapes behind the route and away from enemy silhouettes.
- Make the upper view explain the lower one. The player should be able to see what caught the sling when they reach the top.

**Review.** Climb, fall and climb again. Check that camera movement never hides the next platform and that distant machinery cannot be mistaken for a moving platform.

### A4 · Keeper's Alcove — let the player breathe

**Current anchor.** A warm window, a large scale, a folded blanket and the Keeper already make this room feel personal. Preserve the quiet.

- Frame the Keeper against a simple, warm patch of light. Keep the scale as the second thing the player notices.
- Let the pan settle under the blanket's weight and the needle respond. Keep the movement small. A single warm lamp and a distant factory hum are enough.
- Give the space evidence of care, such as a repaired chair or a neatly patched cable. Remove incidental clutter around the interaction prompt.
- Let conversation hold the focus. Avoid a large background event while the player reads.

**Review.** Enter from the shaft and pause. Is the change in mood obvious with sound muted? Can a player locate the Keeper and the interaction prompt immediately?

## District direction

| District | Shape, light and material | Movement and sound | Intended feeling |
| --- | --- | --- | --- |
| A | Pale daylight, exposed skyline, worn steel, long rails and isolated warm windows | Slow conveyors, loose cables, distant motors and occasional jams | Isolation in a factory that still runs |
| B | Compressed spaces, heavy load-bearing ribs, hot seams, furnace light and deep shadows | Counterweights, pistons, heat pulses and heavy impacts separated by silence | Oppression and physical weight |
| C | Curved conduits, archive drawers overtaken by tissue, cool green cavities and translucent membranes | Uneven breathing, fluid pulses, paper rustle and muffled machinery | Dread as the building starts to feel alive |

Give each district a room that breaks its pattern. Try an open sunset over the city, a forgotten garden growing through idle machinery or a silent observation chamber. First look for places in existing rooms where the reveal can fit. A quiet stretch should make the next disturbance more effective.

## What to add, reduce and update across the game

| Area | Add or update | Reduce or remove |
| --- | --- | --- |
| Terrain | Distinct platform undersides, broken outer corners, braces, drainage and localized repairs | Repeated square outlines and decoration that suggests false footholds |
| Depth | Distant skyline, middle-distance machinery and sparse foreground framing that moves at different rates | Foreground objects crossing the hero, exits, hazards or landing zones |
| Light | Local pools of light, moving shadows tied to machinery and a clear silhouette behind the hero | Bright background edges competing with pickups, enemies and the route |
| Atmosphere | Steam at vents, leaks at joints, dust after impacts and sparks at failed contacts | Permanent particle clouds, constant flicker and effects with no visible source |
| World reactions | A machine settling after a lever pull, lit routes after a shortcut opens and a few breakable cosmetic props | Identical loops in every room and scenery that falsely promises interaction |
| Movement | Clear takeoff, airborne and landing poses, a restrained dash trail and material-specific footfalls | Trails or dust that hide the landing point |
| Combat | Distinct enemy anticipation, hit reactions, recovery and death silhouettes. Match impact sounds and debris to the enemy material | Overlapping flashes, excessive shake and death effects that hide the next attack |
| Camera and transitions | Frame entrances around a landmark, reveal the next route and check tall bosses from floor level | Forced pauses on repeat visits, abrupt reframing and dramatic pans during precise movement |
| HUD and teaching | Compact contextual prompts, clear selection feedback and consistent keyboard and controller hints | Long instruction strips over important art and decorative borders competing with play |
| Title and menus | Carry the factory's materials, typography and restrained motion into the title, pause screen, map and settings | Busy backdrops behind text and inconsistent focus indicators |

The first pass should leave collision, damage, enemy timing, movement physics, progression and saves unchanged. Treat destructible objects that affect traversal or rewards as a separate gameplay proposal.

## Visual rules for the first prototype

- Work at the game's 480 × 270 view. Judge the room at normal playing size before zooming in on sprite details.
- Keep the ink outline `#171931`. Use gold `#ffca42` and milk `#fffbd5` sparingly. Reserve fire `#ff4c26` for threats and ice `#88fffa` for the player's side. Pair color with shape and motion.
- During a jump, the player, immediate danger and landing edge have priority. When the player stops, the environment can draw their eye.
- Give each active room one dominant motion. Let smaller reactions follow it, then settle. Quiet rooms can stay almost still.
- Honor reduced motion, reduced flashes, particle, parallax, detail and high-contrast settings. Preserve essential information with static poses and value contrast. Check the game muted.
- Reuse baked scenery for static detail. Draw moving parts separately. Measure frame cost before and after on the same machine and settings. Simplify expensive layers before expanding the approach.
- Use original, locally drawn assets. Keep the Counterweight chamber's approved art intact during the opening experiment.

## Order of work

| Priority | Work | Evidence to collect before moving on |
| --- | --- | --- |
| 1 | Prototype A1, then apply the lessons to A2–A4 | Matched before and after views plus a continuous opening play-through showing escape, production, ascent and rest |
| 2 | Refine shared lighting, depth and animation | Check a bright room, a dark room and a busy room with normal and reduced effects. Compare frame costs |
| 3 | Improve player movement feedback and combat readability | Review a jump, dash, hit and enemy defeat at full speed with the HUD visible |
| 4 | Vary terrain silhouettes and materials | Compare the same route before and after. Verify that visible edges still match collision |
| 5 | Give enemies distinct motion and personality | Check whether players can tell an idle motion from an attack and recognize when danger ends |
| 6 | Revise HUD, title, map, menus and tutorial prompts | Check keyboard, controller, large text and small-window readability |
| 7 | Extend the strongest ideas district by district | Review rooms together for repeated compositions, then play each changed route in both directions |

## How to judge the first pass

Capture the same camera positions, HUD state and display scale before and after. Include motion clips because a still image cannot show timing. Keep review media outside the repository. Use a fresh test profile for first-entry checks.

Ask a first-time player to play without coaching. Observe where they hesitate, miss a platform, follow a background object or stop voluntarily to look. Afterwards ask what they remember, where they thought they could go and which objects seemed dangerous. Distinguish curiosity from confusion.

For implementation, start in `js/works/art/rooms/A1.js`. Inspect `js/works/art/astra/world.js` and `js/works/view/look.js` before adding shared rendering work. Keep room-specific details local until another room needs them. Add tests for new behavior, including repeat visits and presentation settings. Run `npm test`, `node tools/works/door-audit.mjs` and the local performance check in `tools/works/perf.mjs` for rendering changes.

**Decision after A1.** Keep the release sequence if players notice the escape and can still move confidently. If they lose the hero, miss a prompt or wait for control, simplify the sequence first. If the room still feels lifeless, improve the weight and timing of the clamps before adding more effects.
