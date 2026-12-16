# Drawing workshop

Use the actor files under `js/works/art/actors/` as working examples. These [four encounters](https://github.com/tinyfroggy/jump/pull/36) show the same rooms before and after placement. The animations below are review references. You can also reproduce every frame locally.

## Study one motion

| Actor and example | Look at these frames | What to borrow |
|---|---|---|
| [Veil Saint · A5](https://raw.githubusercontent.com/tinyfroggy/jump/pr-pictures/feat/works-enemies/A5-poses.gif) | watch 0, mark 2, dive 2, spent 2 | In `veil.js`, trace the eyes on the two wings through `canopy`. The wings rise into a wide V, fold into a narrow diving shape and hang beside the spent body. The central face stays readable. |
| [Bell Hound · A7](https://raw.githubusercontent.com/tinyfroggy/jump/pr-pictures/feat/works-enemies/A7-poses.gif) | watch 0, crouch 2, rush 6, recover 1 | In `hound.js`, compare `leg`, `skull` and `bell`. The jaw drops almost to the floor before the rush. Let the shoulders drive the stride while the crown tilts over a seated rim. Leave sky between antlers and bell. |
| [Marrow Cantor · B2](https://raw.githubusercontent.com/tinyfroggy/jump/pr-pictures/feat/works-enemies/B2-poses.gif) | watch 0, chant 2, release 3, rest 1 | In `cantor.js`, the hands lift above the head and fall away while the hem stays planted. Read `note` against the red room. Dark backing and bright marks at the feet keep the spell legible among the pipes. |
| [Ossuary Mimic · B7](https://raw.githubusercontent.com/tinyfroggy/jump/pr-pictures/feat/works-enemies/B7-poses.gif) | sealed 0, rattle 2, burst 3, open 2 | In `mimic.js`, follow `leaf` and `maw`. The skull splits with the doors. The candles stay in front. The hot eye cools when exposed. The last 0.2 seconds of open play the closing frames in reverse travel without adding an AI state. |

## Carve a readable head

Start with the space around the head. At normal size, leave a notch where the jaw clears the neck. Draw a stepped brow, a deep socket, a narrow bridge, a flared cheek and an offset bite. Open the mouth by moving the jaw about its hinge. Carry the teeth with it. For a face viewed head-on, use a small hand-authored stamp like the Saint's mask. For profile, follow the Hound's faceted skull.

Pick one unsettling connection and show how it bears weight. Thread tendon through a brass eyelet, pull the skin tight at the ring and gather it into folds on the slack side. Continue the tendon behind the next plate. A few pixels of occlusion explain which part pulls which. Keep nearby surfaces quiet so the join is visible.

## Borrow a material, then change its shape

Use the Hound's actual palette as a starting study.

| Material | Shadow to light | Pixel placement |
|---|---|---|
| Fur | `#140f23` → `#292135` → `#47415a` → `#82768b` | Join dark masses. Break the lit contour into small tapered tufts pointing along the limb. |
| Bell | `#633039` → `#ad633a` → `#ebac52` → `#ffdf89` | Curve the bands around the volume. Interrupt the strongest rim at a crack. Keep the hollow lip dark. |
| Bone | `#936054` → `#e4c194` | Widen the joint and narrow the shaft. Place short pale ridges over deep gaps. Vary the rib lengths. |
| Tissue | `#a72a39` → `#e64a42` | Lay a thin wet streak along a stretched edge. Let it disappear under bone. Save the brightest point for the active organ. |

Use shared ink `#171931` or a close dark violet. Reserve fire `#ff4c26` for danger, ice `#88fffa` for a friendly return or opening, and gold `#ffca42` and milk `#fffbd5` for small bright accents. Test against the actual wall. If bright brass blends into a lit arch, widen the dark separation locally before brightening anything.

## Diagnose a weak pose

- **Looks like a tiny icon when enlarged.** Check that the full actor is registered. Add planes to the face, articulate fingers and vary the widths of overlapping plates on the native canvas.
- **Everything sparkles.** Hold the frame still. Attach each highlight to a ridge. Remove scattered flecks, then restore one cluster near the focal point.
- **Looks like a sliding cutout.** Pin a supporting foot. Bend the knee as the pelvis moves. Let a chain or cloth tail follow a frame later. Compare the last frame with the first.
- **Danger disappears in the room.** Hide the color mentally. Check that the warning changes shape and indicates the real direction or lane. Check it with a replacement drawing and reduced motion.
- **Player cannot tell when it is safe.** Compare warning and recovery side by side. Drop the raised limbs, open the shell or visibly relax the tension before adding effects.

## Reproduce the reference frames

Run these from the repository root. The exporter bakes the actor in Node on the software canvas: it needs no dev server, no browser and no `PLAYWRIGHT_CORE`. Point `p` at the installed script when using a checkout without the skill.

```sh
p=.agents/skills/jump-enemy-art/scripts/export.mjs
node "$p" veil watch:8:6 stalk:8:12 mark:8:12 dive:8:12 spent:8:12
node "$p" hound watch:4:6 stalk:6:12 crouch:8:12 rush:4:20 recover:4:12
node "$p" cantor watch:8:6 chant:8:12 release:8:12 rest:8:12
node "$p" mimic sealed:8:7 rattle:8:18 burst:8:32 open:8:7 closing:8:40
node "$p" carrier          # no state specs: every state, all its frames
```

Each argument gives the state, frame count and review fps (count and fps are optional; omitted count = all frames of that state, fps = 12). Hound's documented aliases `watch`, `stalk` and `rush` are accepted alongside the canonical `idle`, `walk` and `gallop`. An unknown actor, state, frame count or malformed frame is a named error with a non-zero exit — a misspelling can no longer silently export the idle pose. Use `--out DIR` to choose another output folder (default `dist/review/<stem>`). The exporter replaces matching files there, writes individual PNGs and an Art Editor import named `<stem>.json`, and checks pixel equality through the editor's `frameCanvas`, consistent dimensions, at most 62 colours per state and binary/alpha colours (translucent glass is kept as `#rrggbbaa`). A state with more than 62 colours (the Stitch Matron's `thread`/`lunge` frames have 64) keeps its 62 most-used colours and merges the rest into the nearest kept colour; the exporter reports how many were merged, so every actor still exports to an Art Editor import. Inspect motion and pose selection separately: the JSON contains drawings and playback rates, while the game owns targeting, timing and world-space warnings.
