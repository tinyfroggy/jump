# MV-04 Audio: The Unending Works

The audio director's and engineer's report: sound design, ambience, original score, mix and the
engine.

> **Listening status.** No person has listened to any of this audio yet, and neither have I: I
> cannot hear. Every statement below about how something *sounds* (character, balance, clarity,
> mood) is design intent, **pending human listening**. What is *measured* (loudness, peaks, clicks,
> seams, determinism, timing, CPU, memory) is measured, and the numbers come from the tools listed
> under "Rebuild and review".

## Scope

- **The Unending Works only.** A Works run and the Works title, which is the game's home screen (`menu.root === 'works'`), use the new engine.
- **The original modes are unchanged.** Training, Tutorial, Sandbox and The First Trial keep the legacy sounds (`js/core/audio.js` SOUNDS) and the legacy score (`js/core/music.js`).
  - A test plays every legacy sound on a recording fake AudioContext and compares it call for call with the MV-04 baseline commit `048c2ca`. It also checks that `music.js` is byte-identical to the baseline.
- **Everything is original and synthesised locally.** There are no samples, downloads or recordings. The score is written note by note in `score.js`.

## Architecture

```
 simulation (120 Hz)                         presentation (read only)
 ───────────────────                         ─────────────────────────────────────────────────────
 play(name, opts) ──► js/core/audio.js ──router──► events.js route()  ──► Works events ─┐
                       (legacy SOUNDS if the                                              │
                        router declines)                                                  ▼
 world state ───────────────────────────────────► observer.js (per step) ──► events ─► sched.js
                                                  snapshot (per frame) ──► director.js    │ voices (plan)
                                                                           cue / intensity │ transport (notes)
                                                                           ambience / pause│ ambience (beds, spots)
                                                                                           ▼
                                            engine.js (Web Audio)    or    offline.js (Node, review renders)
                                            buffers from bank.js ◄── worker.js (module Workers, ≤ 2)
```

- **`events.js`: routing.** The simulation keeps calling `play(name, opts)` with its legacy names. In the Works, `route(name, opts)` turns a call into Works events, such as `salvager_hurt` at the foe's position or `cw_tele` lasting exactly the telegraph.
  - The call sites gained arguments only (`{ e }`, `{ boss, ev, kind, dur }`, `{ x, y }`). Simulation logic, state, timing and random draws are unchanged; see "Simulation safety".
- **`observer.js`: per-step observation.** It reads the world after each step and makes the sounds the simulation never asked for:
  - footsteps by surface, landings, slides;
  - doors, gates, lifts, crumbles;
  - UI pages, dialogue blips, map, save, banners.
  - Its snapshot (district, room, boss and phase, threat near the player, UI, fade, ending) drives the director once per frame. It never writes anything.
- **`director.js`: the music state machine.** It is pure, and identical for the game and the review renders. It produces cue / intensity / sting / ambience / pause commands (see "Transitions").
- **`sched.js`: pure planners shared by the two realisers.**
  - Voices: limits, stealing, rate limits, round robin, pitch variation, position.
  - The music transport: bar and phrase scheduling, stems, crossfades, stings.
  - The ambience: bed crossfades and seeded spot scheduling per room.
- **Realisers:**
  - `engine.js`: Web Audio, with buses `master → {music, ambience, effects, ui}`, a convolution hall per cue and a limiter.
  - `offline.js`: the same plans mixed sample-accurately in Node, used for review captures, reels and tests.
- **`bank.js`: buffers rendered by key.**
  - `sfx:<name>:<variant>`;
  - `zone:<instrument>:<root>` (pitched instruments every 3 semitones; sustained ones with a seamless loop);
  - `bed:<room>`, `spot:<room>:<i>:<variant>`, `hall:<name>`.
  - Everything is rendered from recipes (`sfx.js`, `instruments.js`, `ambience.js`, `halls.js`) with `dsp.js` and an audio-only seeded RNG (`rng.js`). Nothing calls `Math.random`; a test scans the code and spies on `Math.random` during renders.
- **`settings.js`:** the player's levels and mutes, and the menu rows.
- **`index.js`:** installs it all into `js/main.js`.

### Load-time rendering vs. pre-rendered files

All 646 buffers are rendered **in the browser at load time, in module Workers**. Nothing binary is committed. The alternative was an ffmpeg pre-render of every buffer into the repository.

| | load-time render (chosen) | pre-rendered files |
|---|---|---|
| repository size | 0 bytes of audio; 221 KB of JS recipes | ≈ 22 MB as Opus (96 kb/s) … ≈ 88 MB as FLAC; 335 MB as float32 |
| "no build step to play" | holds: open `index.html` | breaks unless the renders are committed and kept in sync |
| source of truth | recipes, seeds and the score: edit and reload | recipes plus a render step that must be re-run and re-committed |
| time to first sound | 433 ms from the first key to the title cue's first note; everything preloaded 1.5 s after (measured, 2 workers) | network fetch / decode of the same buffers |
| CPU at load | ≈ 5 s of worker CPU, spread over 2 workers in the background | none |
| determinism | bit-identical renders (tested), the same in Node and the browser | trivially identical |

**Load order:**
1. the UI sounds;
2. the current cue's instrument zones;
3. all effects;
4. stings;
5. the current room's bed and spots, and then the neighbours' beds.

Beds, spots and zones are evictable under a 64 MB budget; SFX and halls stay resident. If Workers are unavailable (e.g. a `file:` page), rendering falls back to idle-time slices on the main thread.

## Sound families (112 effects, 270 variants)

All effects are on the `effects` bus except the 13 interface sounds (`ui` bus). Each has round-robin variants with no immediate repeat, small pitch variation, a per-name rate limit and a per-name voice limit. Families share limits: footsteps 3, guns 6, explosions 4, blips 3.

- **Player:**
  - footsteps by surface (sheet, iron, folio, grate, crumble), jump, air jump, wall jump;
  - soft and hard landings, slide (loop), hurt, hazard, death, respawn, heal.
- **Weapons:** sword swing / hit, pogo, deflect, pistol, machine gun, RPG fire, blast, sniper, dry fire, swap, equip fail.
- **The Hook:** fire, latch, arrive, grab, spent.
- **Foes.** Each has an idle loop near the player plus hurt and death; their telegraphs are synced to the simulation's:
  - Salvager;
  - Eye: telegraph, fire;
  - Carrier: launch;
  - Piston: telegraph, charge, stun;
  - Tracker;
  - Choir: guard;
  - shots hitting.
- **The Counterweight:** wake, telegraph (3 kinds), sweep, rivet, lock, fall, crush, rise, hurt, clang, phase, burst, die.
- **The Registrar:** wake, telegraph (4 kinds), curtain, scan, face, tier, open, hurt, clang, phase, die.
- **World:** pickup, module, rest, lever (and dry), shutter, ladder, lift (and locked), hatch, crumble crack / fall / return, wall break, secret, gate open / close, door, travel, lore.
- **Interface:** dialogue blip, banner, map open / close, menu move / select / back, pause / unpause, save.

**Telegraphs:**
- The boss and foe telegraph sounds are *shaped*: the call site passes the simulation's own duration (`CW.*.tele[phase]`, `REG.*.tele[phase]`, the charger's `T.windup`).
- The sound swells from a whisper to full exactly `dur − 12 ms` after the start and is gone 25 ms after the attack.
- The attack itself is the simulation's next event, which has its own sound.
- A test pins the envelope to `dur`.

**Positional cues:**
- Inside the 480×270 view, sounds pan by screen x (±0.75).
- Off screen they fade with distance (e^(−d/140 px)) and are dropped below −48 dB.

## Ambience (24 rooms)

Each room has a bed of 2–4 synthesised layers and 2–4 kinds of spots (68 in all). The bed is a 16 s seamless loop, crossfaded over 2 s between rooms. The spots are seeded one-shots (3 variants each), placed at random intervals and pans per room and visit.

- **The Intake: abandonment and distance.** Thin high air, a far wind, a lamp, drips, settling metal, a pylon singing outside, emptying hoppers, a sealed bin with knocks from inside the walls.
- **The Vertebrae: labour, pressure, heat, rhythm.** Hot drafts, chimneys, pistons cycling in a steady period, hammers far below in threes, steam vents, a workshop's ratchets and sparks, a sluice slamming on a schedule.
- **The Registry: the facility becoming an organism.** Hums that beat like breathing, page rustles, stamps, a clock, wet sounds and exhalations from the walls; In C7 and C8 the hall itself breathes: an 8-second breath with voices in it, and the registry clock in C8.

During bosses the ambience is trimmed to 0.5, during death to 0.35, and during scenes and the ending to 0.6.

## The score

### One motif: "the Shift Call"

```
D4 (dotted quarter)  Bb4 (eighth)  A4 (half)  F4 (quarter)  E4 (quarter)
```

The call is a rising minor sixth that falls back a semitone, then steps down and stops on E, unresolved. Its answer (`D Bb A G | F E F D`) is the only phrase allowed to come home to D, and the score withholds it until the rest, the ending and the title.

Development across the cues (`js/works/audio/score.js`, where every cue is plain, editable data):

| cue | development of the call | form |
|---|---|---|
| `title` | the full statement, slow; i–VI–iv–V; the answer resolves in B (bell, bowed iron, reed organ, choir) | A B, loops |
| `intake` | fragments only: the first leap, shouted across a gulf; long silences; an open-fifth floor sinking D → Bb → A | A B, loops |
| `vertebrae` | the call in augmentation on reed organ over a piston ostinato; anvil on the downbeat, exhaust and a smaller knock; the 6 → 5 sigh (Eb → D) that never resolves | loops |
| `registry` | the call *inverted* (falls a sixth) in the choir over chromatic-mediant chords; a clock; in B the bowed iron remembers it upright in Eb minor | loops |
| `cw1` | Counterweight phase 1: a pendulum in 3/4, the call in the low horn, the bass walking down a tritone | loops |
| `cw2` | phase 2: sixteenths, the call in diminution sequenced up by minor thirds (D, F, Ab) | loops |
| `reg1` | Registrar RECORD: 5/4 (3+2), a clerk's tick, the inversion over sliding chords | loops |
| `reg2` | AUDIT: octatonic line, harmony circling a tritone | loops |
| `reg3` | FINAL ENTRY: a canon, the call upright in the horn and inverted in the choir a bar later, crossing the 5/4 bar lines | loops |
| `rest` | the answer at last, plucked on wire over a hummed chord, home to D major | loops |
| `discovery` | sting: the first leap rung on bells, opening onto Bb | once |
| `death` | the call falls instead of rising, low bowed iron, onto an open D, then silence | once |
| `return` | a soft rising bell D → A (the leap shortened to a fifth) | once |
| `ending0` | after the Registrar, choice 0: the held question resolves to a major third (F#) | once, then a coda loop |
| `ending1` | choice 1: everything collapses to a unison D | once, then a coda loop |

**Stems and intensity:**
- Each cue has up to five stems: `base`, `theme`, `air`, `pulse`, `danger`.
- Each intensity (`calm`, `alert`, `combat`) has its own stem levels, crossfaded in 1.5 s.
- Threat is computed from foes near the player (within 170 px, closer than 110 px, a recent hit).

**Instruments.** All are synthesised:
- bell, glass, wire (plucked);
- bowed iron (`ferrous`), reed organ, three choir vowels, bass, pad, low brass;
- anvil, drum, hiss, knock, tick, chain, boom.

Each cue is sent to its own hall (5 convolution IRs, also synthesised).

### Transitions (director + transport)

- **Danger never waits.** A boss waking or a phase change switches to the boss cue *now*, with a 0.35 s crossfade. A death stops the cue in 0.25 s and plays the death sting.
- **Hysteresis.** Any other change (a district border, the rest, leaving a boss room) must be wanted continuously for 2.5 s (`HYST`). A crossing straight back never switches.
- **Phrase-aware.** The switch then lands on the playing cue's next phrase boundary.
  - If that is more than 6 s away, it lands on the next bar instead; if even the bar is more than 6 s away, it switches at once.
  - At that point the old cue fades out over 2.5 s while the new one starts on its own first downbeat and swells in over 1.5 s.
  - A danger switch fades the old cue in 0.35 s and cuts the new one in over 0.35 s.
- **Intensity** rises at once and falls only after 4 s (`FALL`) of calm.
- **Stings** (discovery) play once over the score ducked by 9 dB. They are spaced at least 8 s apart and never play during a boss.
- **After a boss falls,** the music leaves 7 s of silence; the boss's death is the sound.
- **After a death,** the return sting plays and the district cue comes back 2.6 s later.
- **Pause** holds the world: music, ambience and effects fade out in 0.12 s and back in over 0.35 s, and the music clock freezes. The interface bus keeps playing.
- **Loops** are seamless: sections are whole bars, loops are whole phrases (tested), and the transport schedules the wrap sample-exactly. Sustained instrument loops are crossfaded inside the sample (see "Mix and measurements: clicks").

## Mix

**Targets:**
- **Gameplay loudness:** about **−20 LUFS integrated (±2)** at the default levels, BS.1770-4 gated.
- **Ceiling:** **true peak ≤ −1 dBTP** (4× oversampled).
- **Clean signal:** no NaN / Inf, |DC| < 0.001 in mixes, no clicks, seamless loops.

**Defaults** (player levels 0–10; gain = (v/10)²): master 10, music 8, ambience 9, effects 10, interface 8. The internal bus trims are music 0.62, ambience 0.8, effects 1, interface 0.7, master 0.9.

**Limiters:**
- **Offline renders:** a true-peak lookahead limiter (ceiling −1.2 dB). It finds peaks with the meter's own 4× windowed-sinc polyphase filter, so it holds exactly what the meter reads, and it moves the gain in 2 ms ramps (min-filter + box average: no steps).
- **Browser:** a `DynamicsCompressor` (threshold −3 dB, ratio 20, attack 2 ms) as a safety limiter. It is *not* true-peak aware. At the default levels every gameplay render (clips, the route) peaks at −3.4 dBTP or lower with the offline limiter never engaging, so in play it rarely works. The score alone can reach it: the Intake cue at combat intensity peaks at −1.07 dBTP before limiting (see below), and pushing every slider to 10 in a dense fight will make it work. Its overshoot is not measured.

### Measurements

All numbers are from the final renders (`dist/mv04/audio/*.log`, `cues.json`, `rooms.json`, `clips/*.json`, `route-C-first.json`, `analysis.json`), at the default levels, measured on the float mix before encoding. LUFS is BS.1770-4 integrated (gated); TP is 4× oversampled true peak.

**Gameplay** (`render-clip.mjs`: the real game, replayed with the recorder's seed, every bus live). The offline limiter engaged in none of them (`active 0`, min gain 1).

| clip | sec | LUFS | S-max | TP dBTP | clicks | voices started / dropped / stolen | peak voices |
|---|---|---|---|---|---|---|---|
| a1-sword-intro | 7.5 | −20.51 | −19.70 | −7.02 | 0 | 42 / 0 / 2 | 6 |
| a5-pistol | 16.7 | −21.50 | −20.00 | −9.45 | 0 | 79 / 0 / 0 | 4 |
| c3-hook | 8.7 | −18.83 | −18.05 | −7.98 | 0 | 28 / 0 / 0 | 5 |
| a8-hazard-return | 5.0 | −20.66 | −20.20 | −6.95 | 0 | 20 / 0 / 2 | 5 |
| a4-death-rest | 12.3 | −19.91 | −18.63 | −5.73 | 0 | 52 / 0 / 0 | 5 |
| b6-counterweight | 84.5 | −19.15 | −17.23 | −3.40 | 0 | 290 / 0 / 20 | 11 |
| c8-registrar | 117.5 | −18.32 | −16.64 | −4.35 | 0 | 419 / 0 / 8 | 8 |
| **route C-first** (11 rooms + the Registrar, won, 0 hits) | 185.5 | **−19.07** | −16.77 | **−4.02** | 0 | 669 / 0 / 10 | 9 |

The gameplay mix sits at −18.3 to −21.5 LUFS, inside the −20 ± 2 target. The long route reads −19.07 LUFS with momentary max −14.74 and DC 1.3e-4. All seven clip recordings hash identically to their recorded runs ("hash ok").

**Score** (`reels.mjs --cues`: each cue alone on the music bus at the default levels; district and boss cues climb calm → alert → combat by thirds and run past their loop point, so the seam is in the measurement).

| cue | sec | LUFS | TP dBTP | | cue | sec | LUFS | TP dBTP |
|---|---|---|---|---|---|---|---|---|
| title | 85.1 | −16.98 | −3.06 | | reg3 | 34.0 | −14.98 | −2.20 |
| intake | 90.8 | −16.27 | −1.34 ¹ | | rest | 46.0 | −22.07 | −10.35 |
| vertebrae | 59.7 | −19.27 | −4.22 | | discovery | 15.0 | −20.63 | −9.19 |
| registry | 72.2 | −16.85 | −4.60 | | death | 17.0 | −19.92 | −9.43 |
| cw1 | 38.0 | −16.27 | −2.56 | | return | 13.0 | −30.56 | −17.30 |
| cw2 | 34.0 | −15.84 | −2.28 | | ending0 | 60.2 | −20.91 | −6.37 |
| reg1 | 38.0 | −16.14 | −3.33 | | ending1 | 60.2 | −22.20 | −7.17 |
| reg2 | 36.2 | −15.28 | −3.15 | | | | | |

Every cue: 0 clicks, 0 non-finite samples. ¹ Intake is the only render in the whole set where the offline limiter worked: 26 activations, at most 0.27 dB of gain reduction, from −1.07 dBTP raw. The boss cues are loud *alone* (−15 to −16 LUFS) by design: in the fights they sit under the effects, and the fight mixes above land at −18 to −19 LUFS.

**Ambience** (`reels.mjs --rooms`: 30 s of each room's bed and spots on the ambience bus alone). Range −32.99 LUFS (C6) to −44.92 LUFS (A8); true peaks −15.59 (B2) to −25.08 dBTP (A7); 0 clicks in all 24 rooms. The room reel (every room in route order, 12 s each, through the game's 2 s crossfades): 289 s, −37.82 LUFS, −15.59 dBTP, 0 clicks. The ambience renders predate the final brass fix, which touches only the score's instrument bank.

**The bank** (`build.mjs`): 646 buffers (270 sfx, 143 instrument zones, 24 beds, 204 spots, 5 halls), 335 MB float32. Determinism is checked by building twice and comparing every buffer bit for bit. Result: no problems. That covers finite samples, SFX peak and DC, edges, no interior steps in looped buffers, seams no rougher than the loop's own interior, and DC under 0.001 in loops.

**The analyzer** (`analyze.mjs`: 107 files covering cues, stems, rooms and clips, FLAC/Opus/MP4 decoded through ffmpeg). **0 files with verdicts**; the highest true peak is −1.34 dBTP (intake.flac), under the −1 dBTP ceiling. The encoded MP4/Opus copies measure within 0.1 dB of their FLAC masters.

**Findings fixed during measurement:**
- **Sustained-loop fold.** The first version overwrote the sample's loop start with its folded tail. That left a step at the loop start on the *first* pass: the title cue measured 4 clicks (reed, bass, choir), and the tightened build check flagged most sustained zones. The fold now crossfades the loop's tail into the material just before the loop start, and both the wrap and the first pass are continuous. Result: 0 clicks, 0 flagged zones, and a test.
- **Brass DC.** The saturator's asymmetry left DC ≈ 0.0035 in brass zones. It summed across chord notes into 3.4e-4 to 1.2e-3 in the boss cues (an analyzer verdict on reg2). A DC blocker after the saturator brings brass to ≤ 1.4e-4. The build now holds loops to |DC| < 0.001, and the loop test asserts it.
- **Limiter overshoot.** The dense-fight test measured −0.71 dBTP through the old limiter (a cubic peak estimate with an instant attack). It is replaced by the true-peak lookahead limiter described above, which shares the meter's filter. The same test now holds ≤ −1 dBTP.

## Simulation safety

- **The simulation never hears the audio.** `tests/works-audio-sim.test.mjs` replays five scripted clips with the recorder's seed (pistol, death and rest, the Hook, both bosses) four ways:
  1. audio off;
  2. routed to the Works engine with the observer and director running (a full review capture);
  3. routed with every bus muted;
  4. with the legacy Web Audio path unlocked on a fake AudioContext.

  Per step it hashes the player, every foe (position, HP, dead), every bullet, the run (room, HP, hits, deaths, fade, UI) and the boss (state, phase, HP). The recording hash, the per-second trace, the final state and the marks are identical across all four. Muting changes no decision: the event logs are identical.
- **Legacy noise.** The legacy `noise()` used to fill its buffer from `Math.random`. That shares the simulation's random stream, so whether audio was unlocked could change gameplay; this was already true before MV-04. It now uses a private seeded generator; the graph it builds is unchanged (tested against the baseline).
- **The annotations.**
  - The `play(...)` call sites gained a second argument only. A mechanical comparison of the diff finds 54 changed lines and 0 differences outside `play()`'s arguments.
  - The arguments are pure reads (`{ e }`, `CW.sweep.tele[ph]`, …).
- **The golden replays** (`tests/`) pass unchanged.

## Settings

- **Location:** Settings → Audio, in the Works title and in the Works pause menu. The rows are:
  - Master volume, Music, Ambience, Effects, Interface (0–100% in 10% steps);
  - Mute all / music / ambience / effects / interface;
  - Restore audio defaults (with a confirmation).
- **Controls:** left/right changes a level; confirm or click steps up and wraps past 100% to 0, so the mouse reaches every level.
- **Storage:** one validated record, `works.audio.v1`, under the `jump-mv:` namespace. Invalid values fall back to the defaults. Outside the Works the page is the legacy one.
- **Verified in Chromium** (Playwright, keys and mouse only, no state poking):
  - title → Settings → Audio;
  - change Music and mute Effects;
  - reload → the values persist;
  - restore → defaults;
  - in a run: pause → Settings → Audio (11 rows);
  - mouse clicks on a level row and a mute row;
  - no page errors.
  - Screenshots: `dist/mv04/audio/browser/settings-audio-run.png` and `settings-audio-title.png`.
- **Controller:** uses the same menu actions as the keyboard; not tried on a physical pad.

## Lifecycle

- **Autoplay unlock:** the first key, mouse button or pad press creates or resumes the AudioContext.
  - **Pad limitation:** browsers do not count a gamepad button as a user activation. A context made on a pad press may stay *suspended* until the first key or click. The game then stays silent; it never errors.
- **Hidden tab or blurred window:** the context is suspended and later resumed (verified in Chromium: `suspended` → `running`).
- **Pause:** the world buses fade (above).
- **No AudioContext** (Node, old browsers, a blocked context): the router still routes and the director still runs; nothing is played and nothing throws.
- **Clicks:** every note has a 4 ms attack. Every stop or steal fades in 15–80 ms. Every bus change is a ramp.

## Performance

Measured in Chromium (Playwright) on this machine (12 threads), over 20 s of movement and combat in B2 (Vertebrae):
- **Main thread:** `step` (observer + routing) 2.1 ms/s and `frame` (director + scheduling) 2.0 ms/s, i.e. **≈ 0.4% of one core**. The worst single frame took 0.7 ms.
- **Score scheduling:** 0 notes dropped, 0 ms late, 0 missing voices. The voice peak was 4; 1 voice was dropped as inaudible (off-screen attenuation below −48 dB).
- **Memory:**
  - resident buffers 73 MB after the title preload, 107 MB in a room (cue + effects + current room + neighbours' beds), with a 64 MB eviction budget for beds, spots and zones;
  - JS heap 15 MB (buffers live in the audio engine's memory, not the JS heap).
- **Load:** first key → first title note **433 ms**; all title preloads done **1.5 s** after the first key (331 buffers, ≈ 5.0 s of worker CPU across 2 workers); a room page load → first note 1.4 s.
- **Node:**
  - full bank render 11–12 s single-threaded (646 buffers);
  - offline mixdown ≈ 18 s for a 185 s route; the cost is the hall convolution.

## Rebuild and review

All commands run from the repository root and need only Node (plus ffmpeg and ImageMagick for the review files).

| command | what it does |
|---|---|
| `node tools/works/audio/build.mjs [--quick] [--wav] [--only <prefix>]` | renders all 646 buffers, renders them again and checks they are bit-identical (unless `--quick`); checks NaN, peak > 1, silence, DC, loop seams (vs. the loop's own curvature), interior steps in loops, hard edges on one-shots; writes `dist/mv04/audio/build.json` (`--wav`: every buffer as WAV under `dist/mv04/audio/bank/`). Exit 1 on a problem. |
| `node tools/works/audio/reels.mjs [--cues] [--rooms] [--only <name>]` | every cue as a full mix (intensity climbing calm → alert → combat by thirds) plus a solo of each stem and a spectrogram; every room's ambience (30 s) and one reel of all rooms with crossfades. Under `dist/mv04/audio/cues/` and `rooms/`. |
| `node tools/works/audio/render-clip.mjs <clip>… \| --all` | replays a recorded clip headless (the recording hash must match the clip's), routes every event at its simulation time, renders the mix offline and muxes it onto the clip's mp4 (video copied). Under `dist/mv04/audio/clips/`, with a FLAC, a spectrogram and a JSON event log. |
| `node tools/works/audio/render-clip.mjs --route C-first [--no-boss]` | a long traversal: a whole route of `tools/works/routes.mjs` plus the Registrar, checked identical to the same route without audio. |
| `node tools/works/audio/analyze.mjs [paths…] [--png] [--loop s] [--target LUFS] [--json f]` | measures any audio files (default: everything rendered under `dist/mv04/audio/`): sample peak, 4× true peak, BS.1770-4 LUFS (integrated, momentary/short-term max), DC, clicks, NaN/Inf, a loop seam; spectrogram PNGs via `magick`. Exit 1 on a verdict. |
| `node --test tests/works-audio.test.mjs tests/works-audio-sim.test.mjs` | the audio tests (also part of `node --test tests/`). |

The meter (`tools/works/audio/measure.mjs`) was validated against known signals:
- the K-weighting coefficients equal the BS.1770 48 kHz values;
- a 997 Hz full-scale sine in one channel reads −3.01 LUFS;
- −20 dBFS in both channels reads −20.00 LUFS;
- fs/4 at 45° (sample peak 0.707) reads a true peak of 0.993;
- a WAV round-trip is exact.

## Listening limitations

- **Nothing has been heard.** No person has listened yet, and I cannot hear. Every adjective about timbre, mood, balance and "readability" is intent, **pending human listening**. That includes the claims that a telegraph "reads" as a warning, that the motif is recognisable, and that the districts sound distinct.
- **What the measurements cannot catch:**
  - The click detector catches discontinuities, not harshness.
  - LUFS does not judge balance between the score and effects.
  - The spectrograms show where energy is, not whether it is pleasant.
- **Untested environments:**
  - Not tried on hardware audio outputs, speakers or headphones, and not on a physical controller.
  - Only Chromium was automated; Firefox and Safari were not tried.
