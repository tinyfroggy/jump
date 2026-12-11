# M4 audio: buses, generated music and ambience

## Buses (`js/core/audio.js`)

The audio context is created on the first user gesture (key, click or pad). It has four gain
buses:

```
master ─┬─ sfx      (every M1–M3 sound effect, unchanged in content)
        ├─ music    (title theme, zone motifs)
        └─ ambient  (zone beds: drones, filtered noise, machinery clanks)
```

- **Volumes:** Settings › Audio holds levels 0–10 for master, music, sfx and ambient, plus a
  mute switch. They are applied through `setVolumes`, persisted in `jump.settings.v1`, and the
  defaults are 8/6/10/7.
- **Mute:** silences master without changing the stored levels.
- **The sfx path is unchanged.** The existing `noise()` effect keeps its M3 behaviour. It still
  draws from `Math.random`, exactly as before, so the shared gameplay random sequence is
  unchanged.

## Generated music (`js/core/music.js`)

All music is synthesised live with oscillators and filtered noise. There are no recordings and
nothing is transcribed. Variation comes from a private seeded generator (mulberry32) that never
touches `Math.random`.

| Scene | Content |
|---|---|
| Title | A slow minor-key organ figure (i, VI, iv, VII) over a low drone |
| Zone bed (ambient bus) | Drone plus filtered noise, with each zone's own character (table below) |
| Zone motif (music bus) | A sparse phrase every few bars, drawn from the zone's scale |
| Pause | The bed continues and the motif stops |

| Zone | Root | Character |
|---|---|---|
| Gatehouse | A2 | Triangle drone, airy noise |
| Bellows | G2 | Saw drone, a breathing noise swell, metal clanks |
| Forge | E2 | Phrygian, saw drone, hammer clanks |
| Slag | D2 | Low rumble noise, sparse |
| Spire | B2 | Sine drone, harmonic-minor bells |
| Heart | C2 | Dark saw drone, clanks |

- **Scheduler:** a 200 ms interval with look-ahead scheduling on the audio clock, so frame-rate
  hitches don't disturb the timing.
- **Scene changes:** they crossfade.
- **Scene selection:** `main.js` picks the scene each frame. That is `title` while the title is
  open, otherwise `zone` with the zone of the current room and the pause state.

## Limits

- No dynamic boss music. The Heart bed plays throughout the boss.
- Audio was checked by code review and by running in Chromium (no errors). Its musical quality
  has not been judged by a human listener in this milestone.
