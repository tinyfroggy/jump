# JUMP audio: the Strudel sources

Every sound and every piece of music in JUMP · The Unending Works is generated from the
[Strudel](https://strudel.cc/learn/) programs in this folder. Strudel is used as an outside
production tool: it renders the programs to audio files once, and the game plays those files
(`audio/game/`, Opus in Ogg) through its own engine (`js/works/audio/`). The game does not run
Strudel.

- `prelude.strudel.js`: the shared instrument palette. It is put in front of every program, so all
  sounds come from one family of instruments (see *The palette*).
- `sfx/*.mjs`: sound effects. `spot/*.mjs`: ambient one-shots. `ambience/*.mjs`: room beds
  (seamless loops). `music/*.mjs`: music cues (stems and sections).
- `INVENTORY.md`: every sound the game can ask for, where it is heard, its level and variant count.
  Regenerate it with `node tools/audio/strudel/inventory.mjs --md`.

## Making the files

One-time setup, outside the repository (nothing is added to the project; the tools go to
`~/.cache/jump-strudel`, or `$STRUDEL_HOME`):

```sh
node tools/audio/strudel/setup.mjs          # installs pinned @strudel/web 1.4.0 and esbuild, bundles them
```

You also need a headless Chromium through `PLAYWRIGHT_CORE` (as for the browser tests, see
`DEVELOPMENT.md`) and `ffmpeg` with libopus.

```sh
node tools/audio/strudel/render.mjs                         # render what changed, encode, write the pack
node tools/audio/strudel/render.mjs --audit --only '^sfx:jump$'   # try one sound: levels + a preview WAV, nothing written in the repo
node tools/audio/strudel/inventory.mjs                      # coverage: which inventory entries have no source yet
node tools/audio/review.mjs                                 # rebuild the review dashboard (audio-review/index.html)
```

Renders are cached by content (`$STRUDEL_HOME/cache`), so a run re-renders only the programs that
changed. `render.mjs` writes `audio/game/**.ogg`, `audio/game/catalog.json` (names, where used,
code and measured levels) and `js/works/audio/pack.js` (what the engine loads). Never edit those by
hand.

## Source format

Each source file exports a default array of assets. A `code` value is a Strudel program (a string)
whose last expression is the pattern; the prelude's instruments are available.

### Effects (`sfx/`) and spots (`spot/`)

```js
export default [
  { id: 'jump', name: 'Jump', desc: 'A piston kick-off with a puff of steam.',
    len: 0.4,          // seconds: one Strudel cycle (events must start inside it)
    tail: 0.3,         // seconds rendered after it, for decays and reverb
    variants: 4,       // round-robin variants (match INVENTORY.md); code(v) gets 0..variants-1
    code: v => `stack(note("${['d3', 'e3', 'c3', 'f3'][v]}").piston(), s("white").bpf(2400).decay(0.09).sustain(0).gain(0.3))` },
];
```

- The renderer trims silence, removes DC, normalises to −1 dBFS, and the game plays it at the
  inventory's level (`g`, dB). Give `g: -12` only to change the level on purpose.
- `loop: true` (the wall slide): the cycle is a seamless loop of `len` seconds.
- Telegraphs marked *shaped* in the inventory: make them at least 3 s of rising, sustained
  tension. The game swells them from a whisper to full exactly as long as the attack's windup and
  cuts them 25 ms after; the attack itself has its own sound.
- Spots are dry and close (mono). The game sets their level and distance per room.

### Ambience beds (`ambience/`)

```js
{ id: 'A1', name: 'Wake Cradle', desc: '...', cps: 0.25, cycles: 4, tail: 5, code: `stack(...)` }
```

A stereo seamless loop of `cycles / cps` seconds (16 s by default; 16–32 s is good). Anything
ringing past the end is folded onto the start, so the loop has no seam. The level is matched
automatically to the room's old bed (beds sit far under the music).

### Music (`music/`)

```js
{ id: 'intake', name: 'The Intake', desc: '...',
  bpm: 84, beats: 4,          // one Strudel cycle = one bar
  bars: 16, phrase: 4,        // the loop is `bars` long, whole phrases; transitions land on phrases
  intro: { bars: 4, stems: { pad: `...`, bass: `...` } },   // optional, plays once before the loop
  mix: { calm: { pad: 1, bass: 0.6, perc: 0 }, alert: { ... }, combat: { ... } },  // stem levels per intensity
  stems: { pad: `...`, bass: `...`, perc: `...`, lead: `...` } }
```

- Each stem renders on its own and loops seamlessly at exactly `bars` bars; the game mixes the
  stems live by the intensity near the player (calm, alert, combat) and crossfades cues on
  phrase boundaries. Write each stem's pattern so it repeats after `bars` cycles (for example
  `"<a b c d>"` sequences, `.slow(bars)`, `arrange([bars, ...])`).
- `once: true` for stings (discovery, death, return): `bars` is their length; they play once.
- The renderer sets one gain for the whole cue from its full (combat) mix, so the stems keep
  their balance (full mix about −17 dBFS RMS, peaks under −1.5 dBFS).

## The palette

`prelude.strudel.js` registers chainable instruments, e.g. `note("d2").ironbass()`: `anvil`,
`toll`, `bell`, `scrape` (metal); `piston`, `hammer`, `steam`, `chain`, `latch` (percussion and
mechanism); `ironbass`, `drone`, `reed`, `choir`, `wire`, `alarm` (tone); `hall`, `shaft`,
`close` (space). Everything is synthesised (Strudel's oscillators, noise, FM, `sbd`): there
are no sample banks, nothing is downloaded.

The identity: a factory that has become an organism. Dark, industrial, mechanical, organic,
oppressive. Tonal centre D (Phrygian, with the tritone Ab for dread). Metal is inharmonic FM;
air is band-passed noise; voices are sawtooth through vowel formants; the floor is a distorted
sub. The player owns a cold, glassy register no foe uses.

## Licence

Strudel is AGPL-3.0. It is only used as a tool here: it is not part of the game and is not
distributed with it. The sounds are generated by our own programs.
