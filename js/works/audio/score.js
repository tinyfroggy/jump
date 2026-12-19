// The Unending Works audio: the original score (§09), as editable data.
//
// One motif, "the Shift Call", runs through every cue:
//     D4 (dotted quarter)  Bb4 (eighth)  A4 (half)  F4 (quarter)  E4 (quarter)
// a rising minor sixth that falls back a semitone (a summons that sobs), then steps down and stops
// on E, unresolved: a shift that never ends. Its "answer" (D Bb A G | F E F D) is the only phrase
// allowed to come home to D, and the score withholds it until the rest, the ending and the title.
//
// Notation (one string per track; whitespace separated tokens):
//   D4:3        note D4 lasting 3 units          Bb4+D5:8   chord          r:4   rest
//   D4:3@0.6    velocity 0.6 (default 0.8)       |          bar line (checked against the meter)
// A unit is an eighth note (div 2) or a sixteenth (div 4). Every track of a section must add up to
// exactly bars * unitsPerBar (tests/works/audio/audio.test.mjs checks every cue).
// Tracks: [stem, instrument, notes, { rel, vel, oct }]. Stems are mixed by intensity per cue.
// `pat(pattern, roots)` writes repetitive figures (ostinati, arpeggios) from a pattern whose
// letters are scale steps above each bar's root: R root, m minor third, M major third, F fifth,
// O octave, b flat seventh, s second, d diminished fifth, Q the chord's third, Z its tenth
// (minor, or major when the root is written with a trailing ^).

const STEP = { R: 0, s: 2, m: 3, M: 4, f: 5, d: 6, F: 7, x: 8, b: 10, O: 12, N: 15, T: 19 };
// Q: the chord's third, Z: its tenth (a third an octave up); minor unless the root ends with '^'.
export function pat(pattern, roots) {
  return roots.split(/\s+/).filter(Boolean).map(r0 => {
    const major = r0.endsWith('^'), root = major ? r0.slice(0, -1) : r0;
    return pattern.replace(/\b([RsmMfdFxbONTQZ])(?=[:+])/g, (_, k) => shift(root, k === 'Q' ? (major ? 4 : 3) : k === 'Z' ? (major ? 16 : 15) : STEP[k]));
  }).join(' | ');
}
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midiOf(name) {
  const m = /^([A-G])(#|b|##|bb)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : m[2] === '##' ? 2 : m[2] === 'bb' ? -2 : 0;
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + acc;
}
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
export const nameOf = m => `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
const shift = (name, semis) => nameOf(midiOf(name) + semis);

// --- the cues ------------------------------------------------------------------------------------
// bpm, meter [beats, beatUnit], div (units per quarter: 2 eighths, 4 sixteenths), hall (reverb),
// phrase (bars: where a phrase-aware transition may land), form (section order; loops from loopFrom;
// once: plays through and stops), mix: stem levels per intensity (calm / alert / combat).
export const CUES = {
  // TITLE: the full statement, slow. i-VI-iv-V, then a development that finally lets the answer
  // resolve. Bell carries the call; bowed iron the answer; the reed organ breathes the harmony.
  title: {
    bpm: 54, meter: [4, 4], div: 2, hall: 'hall', phrase: 4,
    form: ['A', 'B'], loopFrom: 0,
    mix: { calm: { base: 1, theme: 1, air: 0.8, pulse: 0.6 } },
    sections: {
      A: { bars: 8, tracks: [
        ['base', 'reed', 'D3+F3+A3:8@0.55 | D3+F3+Bb3:8@0.55 | D3+G3+Bb3:8@0.6 | C#3+E3+A3:8@0.6 | D3+F3+A3:8@0.6 | D3+F3+Bb3:8@0.6 | D3+G3+Bb3:8@0.65 | D3+E3+A3:4@0.65 C#3+E3+A3:4@0.6', { rel: 1.2 }],
        ['base', 'bass', 'D2:8@0.7 | Bb1:8@0.7 | G1:8@0.7 | A1:8@0.7 | D2:8@0.7 | Bb1:8@0.7 | G1:8@0.75 | A1:8@0.75', { rel: 1.0 }],
        ['theme', 'bell', 'D5:3@0.8 Bb5:1@0.7 A5:4@0.75 | F5:2@0.7 E5:2@0.65 r:4 | D5:3@0.75 Bb5:1@0.65 A5:2@0.7 G5:2@0.65 | E5:4@0.7 r:4 | D5:3@0.8 Bb5:1@0.7 A5:4@0.75 | F5:2@0.7 E5:2@0.7 D5:2@0.65 F5:2@0.7 | G5:3@0.75 F5:1@0.65 E5:2@0.7 D5:2@0.65 | C#5:4@0.7 E5:2@0.6 A4:2@0.55'],
        ['air', 'glass', 'r:8 | r:4 A6:4@0.4 | r:8 | r:6 E6:2@0.35 | r:8 | r:4 D6:4@0.4 | r:8 | r:8'],
        ['pulse', 'drum', 'D2:8@0.45 | r:8 | D2:8@0.45 | r:8 | D2:8@0.5 | r:8 | D2:8@0.5 | r:8'],
      ] },
      B: { bars: 8, tracks: [
        ['base', 'reed', 'F3+A3+C4:8@0.6 | E3+G3+C4:8@0.6 | F3+A3+D4:8@0.65 | E3+A3+C#4:8@0.65 | F3+Bb3+D4:8@0.75 | G3+Bb3+D4:8@0.75 | D3+G3+A3:4@0.7 C#3+E3+A3:4@0.65 | D3+F3+A3:8@0.55', { rel: 1.2 }],
        ['base', 'bass', 'F2:8@0.7 | C2:8@0.7 | D2:8@0.75 | C#2:8@0.75 | Bb1:8@0.8 | G1:8@0.8 | A1:8@0.75 | D2:8@0.65', { rel: 1.0 }],
        ['base', 'choirO', 'r:8 | r:8 | r:8 | r:8 | Bb3+D4:8@0.5 | G3+D4:8@0.55 | A3+E4:8@0.5 | A3+D4:8@0.4', { rel: 2.0 }],
        ['theme', 'ferrous', 'F4:3@0.65 D5:1@0.6 C5:4@0.65 | A4:2@0.6 G4:2@0.6 r:4 | A4:3@0.7 F5:1@0.65 E5:4@0.7 | C#5:2@0.65 E5:2@0.65 A4:4@0.6 | D5:3@0.8 Bb5:1@0.75 A5:4@0.85 | G5:2@0.8 F5:2@0.75 E5:2@0.75 D5:2@0.7 | E5:4@0.7 C#5:4@0.65 | D5:8@0.6', { rel: 1.4 }],
        ['air', 'glass', 'r:8 | G6:4@0.35 r:4 | r:8 | E6:8@0.35 | r:8 | r:4 D6:4@0.4 | r:8 | A6:8@0.35'],
        ['pulse', 'drum', 'D2:8@0.45 | r:8 | D2:8@0.5 | r:8 | D2:4@0.55 D2:4@0.45 | r:8 | D2:4@0.55 D2:2@0.45 D2:2@0.4 | r:8'],
      ] },
    },
  },

  // THE INTAKE: abandonment, discarded bodies, impossible distance. Only fragments of the call
  // (its first leap, 0 -> 8, as if shouted across a gulf), long silences, an open-fifth floor that
  // sinks D -> Bb -> A. Alert adds a slow heartbeat and low iron pulses.
  intake: {
    bpm: 50, meter: [4, 4], div: 2, hall: 'void', phrase: 4,
    form: ['A', 'B'], loopFrom: 0,
    mix: { calm: { base: 1, theme: 0.9, air: 0.8, pulse: 0 }, alert: { base: 1, theme: 0.7, air: 0.5, pulse: 0.9 }, combat: { base: 1, theme: 0.6, air: 0.4, pulse: 1 } },
    sections: {
      A: { bars: 8, tracks: [
        ['base', 'bass', 'D2+A2:8@0.55 | D2+A2:8@0.5 | D2+A2:8@0.55 | D2+A2:8@0.5 | Bb1+F2:8@0.55 | Bb1+F2:8@0.5 | A1+E2:8@0.55 | A1+E2:8@0.5', { rel: 1.8 }],
        ['base', 'pad', 'D3+A3+E4:16@0.4 | D3+A3+F4:8@0.4 | D3+A3:8@0.35 | Bb2+F3+D4:8@0.4 | Bb2+F3+C4:8@0.4 | A2+E3+C#4:8@0.4 | A2+E3:8@0.35', { rel: 2.5 }],
        ['theme', 'bell', 'r:2 D5:3@0.6 Bb5:3@0.55 | r:8 | r:8 | r:4 A5:4@0.5 | r:8 | r:2 F5:3@0.5 E5:3@0.45 | r:8 | r:8'],
        ['air', 'glass', 'r:8 | r:6 A6:2@0.3 | r:8 | r:8 | r:8 | r:8 | r:3 E6:5@0.3 | r:8'],
        ['pulse', 'drum', pat('R:1@0.55 r:1 R:1@0.4 r:5', 'D2 D2 D2 D2 D2 D2 D2 D2')],
        ['pulse', 'ferrous', 'r:4 A2:4@0.4 | r:8 | r:4 A2:4@0.4 | r:8 | r:4 F2:4@0.4 | r:8 | r:4 E2:4@0.45 | r:8', { rel: 0.8 }],
      ] },
      B: { bars: 8, tracks: [
        ['base', 'bass', 'D2+A2:8@0.55 | D2+A2:8@0.5 | G1+D2:8@0.55 | G1+D2:8@0.5 | Bb1+F2:8@0.55 | Bb1+F2:8@0.5 | A1+E2:8@0.55 | A1+E2:8@0.5', { rel: 1.8 }],
        ['base', 'pad', 'D3+A3:16@0.35 | G2+D3+Bb3:16@0.4 | Bb2+F3+D4:16@0.4 | A2+E3+C#4:16@0.4', { rel: 2.5 }],
        ['theme', 'wire', 'D4:2@0.5 A4:2@0.45 Bb4:4@0.55 | r:8 | D4:2@0.5 G4:2@0.45 Bb4:2@0.5 A4:2@0.45 | r:8 | Bb3:2@0.5 F4:2@0.45 D5:4@0.55 | r:8 | A3:2@0.5 E4:2@0.45 C#5:2@0.5 E5:2@0.45 | r:8'],
        ['theme', 'ferrous', 'r:8 | D4:3@0.45 Bb4:1@0.4 A4:4@0.45 | r:8 | r:8 | r:8 | F4:2@0.45 E4:6@0.4 | r:8 | r:8', { rel: 1.6 }],
        ['air', 'glass', 'r:8 | r:8 | r:5 D7:3@0.25 | r:8 | r:8 | r:2 A6:6@0.3 | r:8 | r:8'],
        ['pulse', 'drum', pat('R:1@0.55 r:1 R:1@0.4 r:5', 'D2 D2 G1 G1 Bb1 Bb1 A1 A1')],
        ['pulse', 'ferrous', 'r:4 A2:4@0.4 | r:8 | r:4 G2:4@0.4 | r:8 | r:4 F2:4@0.4 | r:8 | r:4 E2:4@0.45 | r:8', { rel: 0.8 }],
      ] },
    },
  },

  // THE VERTEBRAE: labour, pressure, heat, compulsory rhythm. G minor. The machinery is the meter:
  // a piston ostinato in the bass, an anvil on the downbeat, exhaust on the off-beats followed by a
  // smaller knock (the bible's rule). The reed organ sings the call in augmentation, then the
  // repeated 6 -> 5 sigh (Eb -> D) that labour never lets resolve.
  vertebrae: {
    bpm: 84, meter: [4, 4], div: 2, hall: 'foundry', phrase: 4,
    form: ['A', 'B'], loopFrom: 0,
    mix: { calm: { base: 1, theme: 0.9, pulse: 0.55, danger: 0 }, alert: { base: 1, theme: 0.8, pulse: 0.9, danger: 0.5 }, combat: { base: 1, theme: 0.7, pulse: 1, danger: 1 } },
    sections: {
      A: { bars: 8, tracks: [
        ['base', 'bass', pat('R:1@0.75 r:1 R:1@0.55 F:1@0.6 R:1@0.7 r:1 b:1@0.55 R:1@0.65', 'G1 G1 Eb1 Eb1 C2 C2 D2 D2'), { rel: 0.12 }],
        ['base', 'reed', pat('R+Q+F:4@0.55 R+Q+F:4@0.42', 'G3 G3 Eb3^ Eb3^ C3 C3 D3^ D3^'), { rel: 0.4 }],
        ['theme', 'reed', 'G4:6@0.7 Eb5:2@0.65 | D5:8@0.75 | Bb4:4@0.7 A4:4@0.65 | r:8 | Eb5:4@0.75 D5:4@0.7 | Eb5:4@0.75 D5:4@0.7 | Eb5:2@0.75 D5:2@0.7 C5:2@0.65 Bb4:2@0.65 | A4:8@0.7', { rel: 0.6 }],
        ['pulse', 'anvil', pat('R:1@0.6 r:7', 'G5 G5 G5 G5 G5 G5 G5 G5')],
        ['pulse', 'hiss', pat('r:2 R:1@0.5 r:3 R:1@0.45 r:1', 'C7 C7 C7 C7 C7 C7 C7 C7')],
        ['pulse', 'knock', pat('r:3 R:1@0.5 r:3 R:1@0.45', 'D4 D4 D4 D4 D4 D4 D4 D4')],
        ['danger', 'drum', pat('R:2@0.8 r:1 R:1@0.6 R:2@0.75 R:1@0.5 R:1@0.55', 'G1 G1 Eb1 Eb1 C2 C2 D2 D2')],
        ['danger', 'brass', 'G2:2@0.7 r:6 | G2:2@0.65 r:4 F2:2@0.6 | Eb2:2@0.7 r:6 | Eb2:2@0.65 r:4 D2:2@0.6 | C2:2@0.7 r:6 | C2:2@0.65 r:4 Bb1:2@0.6 | D2:2@0.75 r:6 | D2:2@0.75 r:2 D2:2@0.7 r:2', { rel: 0.2 }],
      ] },
      B: { bars: 8, tracks: [
        ['base', 'bass', pat('R:1@0.75 r:1 R:1@0.55 F:1@0.6 R:1@0.7 r:1 b:1@0.55 R:1@0.65', 'Eb1 Bb1 C2 D2 G1 Eb1 A1 D2'), { rel: 0.12 }],
        ['base', 'reed', 'Eb3+G3+Bb3:4@0.55 Eb3+G3+Bb3:4@0.42 | D3+F3+Bb3:4@0.55 D3+F3+Bb3:4@0.42 | C3+Eb3+G3:4@0.55 C3+Eb3+G3:4@0.42 | D3+F#3+A3:4@0.6 D3+F#3+A3:4@0.45 | D3+G3+Bb3:4@0.55 D3+G3+Bb3:4@0.42 | Eb3+G3+Bb3:4@0.55 Eb3+G3+Bb3:4@0.42 | C3+Eb3+G3:4@0.6 C3+Eb3+A3:4@0.5 | D3+F#3+A3:4@0.6 C3+F#3+A3:4@0.55', { rel: 0.4 }],
        ['theme', 'reed', 'Bb4:3@0.7 G5:1@0.65 F5:4@0.7 | D5:2@0.65 C5:2@0.65 Bb4:4@0.6 | Eb5:3@0.75 C5:1@0.65 Bb4:4@0.7 | A4:2@0.65 F#4:2@0.65 D4:4@0.6 | G4:3@0.75 Eb5:1@0.7 D5:4@0.75 | Bb4:2@0.7 A4:2@0.7 G4:4@0.65 | C5:4@0.75 Eb5:4@0.8 | D5:8@0.75', { rel: 0.6 }],
        ['theme', 'ferrous', 'r:8 | r:8 | G3:8@0.45 | F#3:8@0.45 | r:8 | r:8 | Eb3:8@0.5 | D3:8@0.5', { rel: 1.0 }],
        ['pulse', 'anvil', pat('R:1@0.6 r:3 R:1@0.35 r:3', 'G5 G5 G5 G5 G5 G5 G5 G5')],
        ['pulse', 'hiss', pat('r:2 R:1@0.5 r:3 R:1@0.45 r:1', 'C7 C7 C7 C7 C7 C7 C7 C7')],
        ['pulse', 'knock', pat('r:3 R:1@0.5 r:3 R:1@0.45', 'D4 D4 D4 D4 D4 D4 D4 D4')],
        ['danger', 'drum', pat('R:2@0.8 r:1 R:1@0.6 R:2@0.75 R:1@0.5 R:1@0.55', 'Eb1 Bb1 C2 D2 G1 Eb1 A1 D2')],
        ['danger', 'chain', pat('r:6 R:1@0.5 R:1@0.4', 'C4 C4 C4 C4 C4 C4 C4 C4')],
      ] },
    },
  },

  // THE REGISTRY: the facility becoming an organism. The tonic slips a semitone, D -> Eb, as if
  // the building had grown past its own key. The choir sings the call inverted (it falls a sixth
  // instead of rising) over chromatic-mediant chords; a registry clock ticks; in B the bowed iron
  // remembers the call the right way up, in Eb minor, and the choir answers with the inversion.
  registry: {
    bpm: 66, meter: [4, 4], div: 2, hall: 'archive', phrase: 4,
    form: ['A', 'B'], loopFrom: 0,
    mix: { calm: { base: 1, theme: 0.9, air: 0.7, pulse: 0.35, danger: 0 }, alert: { base: 1, theme: 0.8, air: 0.5, pulse: 0.8, danger: 0.6 }, combat: { base: 1, theme: 0.7, air: 0.4, pulse: 1, danger: 1 } },
    sections: {
      A: { bars: 8, tracks: [
        ['base', 'choirM', 'C3+G3+Eb4:8@0.45 | Db3+Ab3+F4:8@0.45 | C3+G3+Eb4:8@0.45 | Ab2+Eb3+C4:8@0.5 | E3+B3+G#4:8@0.5 | Eb3+Bb3+Gb4:8@0.5 | B2+F#3+D#4:8@0.5 | Bb2+F3+D4:8@0.5', { rel: 1.6 }],
        ['base', 'bass', 'C2:8@0.6 | Db2:8@0.6 | C2:8@0.6 | Ab1:8@0.65 | E2:8@0.6 | Eb2:8@0.65 | B1:8@0.6 | Bb1:8@0.65', { rel: 1.2 }],
        ['theme', 'choirA', 'Eb5:3@0.65 G4:1@0.55 Ab4:4@0.6 | C5:2@0.6 Db5:2@0.6 r:4 | Eb5:3@0.65 G4:1@0.55 Ab4:2@0.6 Bb4:2@0.6 | C5:8@0.6 | B4:3@0.65 G#4:1@0.55 E4:4@0.6 | Gb4:2@0.6 F4:2@0.6 Eb4:4@0.55 | D#4:2@0.6 F#4:2@0.6 B4:4@0.65 | Bb4:8@0.6', { rel: 1.2 }],
        ['air', 'glass', 'r:6 G6:2@0.25 | r:8 | r:4 Eb6:4@0.3 | r:8 | r:2 G#6:6@0.25 | r:8 | r:6 F#6:2@0.25 | r:8'],
        ['pulse', 'tick', pat('R:2@0.45 R:2@0.25 R:2@0.35 R:2@0.25', 'C6 C6 C6 C6 C6 C6 C6 C6')],
        ['pulse', 'knock', pat('R:1@0.45 r:7', 'Eb4 Eb4 Eb4 Eb4 Eb4 Eb4 Eb4 Eb4')],
        ['danger', 'ferrous', 'C3:2@0.5 r:2 C3:2@0.45 r:2 | Db3:2@0.5 r:2 Db3:2@0.45 r:2 | C3:2@0.5 r:2 C3:2@0.45 r:2 | Ab2:2@0.5 r:2 Ab2:2@0.45 r:2 | E3:2@0.5 r:2 E3:2@0.45 r:2 | Eb3:2@0.5 r:2 Eb3:2@0.45 r:2 | B2:2@0.5 r:2 B2:2@0.45 r:2 | Bb2:2@0.55 r:2 Bb2:2@0.5 Bb2:2@0.5', { rel: 0.4 }],
        ['danger', 'drum', pat('R:2@0.6 r:2 R:1@0.45 R:1@0.4 r:2', 'C2 Db2 C2 Ab1 E2 Eb2 B1 Bb1')],
      ] },
      B: { bars: 8, tracks: [
        ['base', 'choirO', 'Eb3+Bb3+Gb4:8@0.45 | B2+F#3+D#4:8@0.45 | Ab2+Eb3+B3:8@0.45 | Bb2+F3+D4:8@0.5 | Eb3+Bb3+Gb4:8@0.45 | G2+D3+B3:8@0.5 | C3+G3+Eb4:8@0.5 | Bb2+F3+D4:8@0.5', { rel: 1.6 }],
        ['base', 'bass', 'Eb2:8@0.6 | B1:8@0.6 | Ab1:8@0.6 | Bb1:8@0.65 | Eb2:8@0.6 | G1:8@0.65 | C2:8@0.6 | Bb1:8@0.65', { rel: 1.2 }],
        ['base', 'wire', pat('R:1@0.4 F:1@0.3 O:1@0.35 Z:1@0.3 T:2@0.35 r:2', 'Eb3 B2^ Ab2 Bb2^ Eb3 G2^ C3 Bb2^')],
        ['theme', 'ferrous', 'Eb4:3@0.6 B4:1@0.55 Bb4:4@0.6 | Gb4:2@0.55 F4:2@0.55 r:4 | Eb4:3@0.6 B4:1@0.55 Bb4:2@0.6 Ab4:2@0.55 | F4:2@0.6 Eb4:1@0.5 F4:1@0.5 D4:4@0.55 | r:8 | D5:3@0.6 B4:1@0.5 G4:4@0.55 | Eb5:3@0.6 G4:1@0.5 Ab4:2@0.55 G4:2@0.5 | F4:8@0.55', { rel: 1.2 }],
        ['theme', 'choirA', 'r:8 | r:8 | r:8 | r:8 | Eb5:3@0.55 G4:1@0.45 Ab4:4@0.5 | r:8 | r:8 | r:8', { rel: 1.5 }],
        ['air', 'glass', 'r:8 | r:4 D#6:4@0.25 | r:8 | r:6 D6:2@0.25 | r:8 | r:4 B6:4@0.25 | r:8 | r:8'],
        ['pulse', 'tick', pat('R:2@0.45 R:2@0.25 R:1@0.35 R:1@0.2 R:2@0.25', 'C6 C6 C6 C6 C6 C6 C6 C6')],
        ['pulse', 'knock', pat('R:1@0.45 r:3 R:1@0.3 r:3', 'Eb4 Eb4 Eb4 Eb4 Eb4 Eb4 Eb4 Eb4')],
        ['danger', 'ferrous', pat('R:2@0.5 r:2 R:2@0.45 r:2', 'Eb3 B2 Ab2 Bb2 Eb3 G2 C3 Bb2'), { rel: 0.4 }],
        ['danger', 'drum', pat('R:2@0.6 r:2 R:1@0.45 R:1@0.4 r:2', 'Eb2 B1 Ab1 Bb1 Eb2 G1 C2 Bb1')],
      ] },
    },
  },

  // THE COUNTERWEIGHT, phase 1: a pendulum in 3/4. Anvil on one, the swing on three, the call in
  // the low horn, the bass walking down through a tritone (D -> Ab) like a chain under load.
  cw1: {
    bpm: 120, meter: [3, 4], div: 2, hall: 'foundry', phrase: 2,
    form: ['A', 'B'], loopFrom: 0,
    mix: { combat: { base: 1, theme: 1, pulse: 1, danger: 0.5 } },
    sections: {
      A: { bars: 8, tracks: [
        ['base', 'bass', 'D2:6@0.8 | D2:6@0.75 | Bb1:6@0.8 | E2:6@0.8 | D2:6@0.8 | D2:6@0.75 | Ab1:6@0.85 | A1:6@0.85', { rel: 0.3 }],
        ['base', 'pad', 'D3+F3+A3:6@0.5 | D3+F3+A3:6@0.45 | D3+F3+Bb3:6@0.5 | D3+E3+G#3:6@0.5 | D3+F3+A3:6@0.5 | D3+F3+A3:6@0.45 | D3+Ab3+C4:6@0.55 | C#3+E3+A3:6@0.55', { rel: 0.6 }],
        ['theme', 'brass', 'D3:3@0.8 Bb3:1@0.7 A3:2@0.75 | F3:3@0.75 E3:1@0.7 r:2 | D3:3@0.8 Bb3:1@0.7 A3:2@0.75 | G#3:3@0.75 A3:1@0.7 r:2 | D3:3@0.85 Bb3:1@0.75 A3:2@0.8 | F3:3@0.8 E3:1@0.75 D3:2@0.75 | Ab3:6@0.85 | A3:6@0.85', { rel: 0.3 }],
        ['pulse', 'anvil', pat('R:1@0.7 r:5', 'G5 G5 G5 G5 G5 G5 G5 G5')],
        ['pulse', 'drum', pat('R:2@0.8 r:2 R:1@0.5 R:1@0.65', 'D2 D2 Bb1 E2 D2 D2 Ab1 A1')],
        ['pulse', 'chain', pat('r:2 R:1@0.45 r:3', 'C4 C4 C4 C4 C4 C4 C4 C4')],
        ['danger', 'boom', 'D1:6@0.6 | r:6 | r:6 | r:6 | D1:6@0.6 | r:6 | r:6 | r:6'],
      ] },
      B: { bars: 8, tracks: [
        ['base', 'bass', 'F1:6@0.8 | G1:6@0.8 | Bb1:6@0.8 | A1:6@0.8 | Bb1:6@0.85 | G1:6@0.85 | D2:6@0.85 | A1:6@0.9', { rel: 0.3 }],
        ['base', 'pad', 'F3+A3+C4:6@0.5 | G3+Bb3+D4:6@0.5 | F3+Bb3+D4:6@0.5 | E3+A3+C#4:6@0.55 | F3+Bb3+D4:6@0.55 | G3+Bb3+E4:6@0.55 | F3+A3+D4:6@0.55 | E3+A3+C#4:6@0.6', { rel: 0.6 }],
        ['theme', 'ferrous', 'A3:3@0.75 F4:1@0.7 E4:2@0.7 | C4:3@0.7 B3:1@0.65 r:2 | Bb3:3@0.75 G4:1@0.7 F4:2@0.7 | D4:3@0.7 C#4:1@0.7 r:2 | D4:3@0.8 Bb4:1@0.75 A4:2@0.8 | G4:2@0.75 F4:2@0.75 E4:2@0.75 | F4:3@0.8 E4:1@0.75 D4:2@0.75 | C#4:6@0.8', { rel: 0.5 }],
        ['theme', 'brass', 'F2:6@0.6 | G2:6@0.6 | Bb2:6@0.6 | A2:6@0.65 | Bb2:6@0.65 | G2:6@0.65 | D3:6@0.7 | A2:6@0.75', { rel: 0.3 }],
        ['pulse', 'anvil', pat('R:1@0.7 r:5', 'G5 G5 G5 G5 G5 G5 G5 G5')],
        ['pulse', 'drum', pat('R:2@0.8 r:2 R:1@0.5 R:1@0.65', 'F1 G1 Bb1 A1 Bb1 G1 D2 A1')],
        ['pulse', 'chain', pat('r:2 R:1@0.45 r:3', 'C4 C4 C4 C4 C4 C4 C4 C4')],
        ['danger', 'boom', 'r:6 | r:6 | r:6 | r:6 | D1:6@0.6 | r:6 | r:6 | A0:6@0.6'],
      ] },
    },
  },

  // THE COUNTERWEIGHT, phase 2: faster, in sixteenths. The call in diminution, sequenced up by
  // minor thirds (D, F, Ab: the tritone the bass only walked past in phase 1), rivets ticking.
  cw2: {
    bpm: 144, meter: [3, 4], div: 4, hall: 'foundry', phrase: 2,
    form: ['A', 'B'], loopFrom: 0,
    mix: { combat: { base: 1, theme: 1, pulse: 1, danger: 1 } },
    sections: {
      A: { bars: 8, tracks: [
        ['base', 'bass', pat('R:2@0.85 r:1 R:1@0.6 r:2 R:2@0.8 F:2@0.65 R:2@0.75', 'D2 F2 Ab1 A1 Bb1 G1 E2 A1'), { rel: 0.1 }],
        ['base', 'pad', 'D3+F3+A3:12@0.5 | F3+A3+C4:12@0.5 | Ab3+C4+Eb4:12@0.55 | A3+C#4+E4:12@0.55 | Bb3+D4+F4:12@0.55 | G3+Bb3+D4:12@0.55 | G#3+B3+E4:12@0.55 | A3+C#4+E4:12@0.6', { rel: 0.4 }],
        ['theme', 'brass', 'D4:3@0.85 Bb4:1@0.75 A4:4@0.8 F4:2@0.75 E4:2@0.75 | F4:3@0.85 Db5:1@0.75 C5:4@0.8 Ab4:2@0.75 G4:2@0.75 | Ab4:3@0.85 E5:1@0.75 Eb5:4@0.85 B4:2@0.8 Bb4:2@0.8 | A4:6@0.85 r:6 | D5:3@0.9 Bb5:1@0.8 A5:4@0.85 F5:2@0.8 E5:2@0.8 | D5:3@0.85 Bb4:1@0.75 A4:4@0.8 F4:2@0.75 E4:2@0.75 | D4:6@0.8 E4:6@0.8 | A4:12@0.85', { rel: 0.25 }],
        ['pulse', 'anvil', pat('R:1@0.8 r:3 R:1@0.45 r:3 R:1@0.55 r:3', 'G5 G5 G5 G5 G5 G5 G5 G5')],
        ['pulse', 'drum', pat('R:2@0.85 r:2 R:2@0.6 r:2 R:2@0.7 R:2@0.6', 'D2 F2 Ab1 A1 Bb1 G1 E2 A1')],
        ['danger', 'tick', pat('R:1@0.5 R:1@0.25 R:1@0.35 R:1@0.25 R:1@0.45 R:1@0.25 R:1@0.35 R:1@0.25 R:1@0.45 R:1@0.25 R:1@0.35 R:1@0.3', 'C6 C6 C6 C6 C6 C6 C6 C6')],
        ['danger', 'hiss', pat('r:6 R:2@0.5 r:4', 'C7 C7 C7 C7 C7 C7 C7 C7')],
      ] },
      B: { bars: 8, tracks: [
        ['base', 'bass', pat('R:2@0.85 r:1 R:1@0.6 r:2 R:2@0.8 F:2@0.65 R:2@0.75', 'D2 B1 Ab1 F1 Bb1 Eb2 A1 A1'), { rel: 0.1 }],
        ['base', 'pad', 'D3+F3+A3:12@0.5 | B2+D#3+F#3:12@0.55 | Ab3+C4+Eb4:12@0.55 | F3+A3+C4:12@0.5 | Bb3+D4+F4:12@0.55 | Eb3+G3+Bb3:12@0.55 | A3+C#4+E4:12@0.6 | A3+C#4+E4:12@0.6', { rel: 0.4 }],
        ['theme', 'ferrous', 'A4:3@0.8 F5:1@0.7 E5:4@0.75 C5:2@0.7 B4:2@0.7 | B4:3@0.8 G5:1@0.7 F#5:4@0.75 D#5:2@0.7 D5:2@0.7 | Eb5:3@0.8 C5:1@0.7 B4:4@0.75 Ab4:2@0.7 G4:2@0.7 | F4:6@0.75 A4:6@0.75 | Bb4:3@0.85 F5:1@0.75 D5:4@0.8 Bb4:2@0.75 A4:2@0.75 | G4:3@0.8 Eb5:1@0.75 D5:4@0.8 Bb4:2@0.75 G4:2@0.75 | E4:6@0.8 G4:6@0.8 | C#5:12@0.85', { rel: 0.3 }],
        ['theme', 'brass', 'D3:12@0.6 | B2:12@0.6 | Ab2:12@0.65 | F2:12@0.6 | Bb2:12@0.65 | Eb3:12@0.65 | A2:12@0.7 | A2:12@0.75', { rel: 0.3 }],
        ['pulse', 'anvil', pat('R:1@0.8 r:3 R:1@0.45 r:3 R:1@0.55 r:3', 'G5 G5 G5 G5 G5 G5 G5 G5')],
        ['pulse', 'drum', pat('R:2@0.85 r:2 R:2@0.6 r:2 R:2@0.7 R:2@0.6', 'D2 B1 Ab1 F1 Bb1 Eb2 A1 A1')],
        ['danger', 'tick', pat('R:1@0.5 R:1@0.25 R:1@0.35 R:1@0.25 R:1@0.45 R:1@0.25 R:1@0.35 R:1@0.25 R:1@0.45 R:1@0.25 R:1@0.35 R:1@0.3', 'C6 C6 C6 C6 C6 C6 C6 C6')],
        ['danger', 'boom', 'D1:12@0.5 | r:12 | Ab0:12@0.5 | r:12 | Bb0:12@0.5 | r:12 | A0:12@0.55 | r:12'],
      ] },
    },
  },

  // THE REGISTRAR, phase 1 (RECORD): 5/4 (3 + 2), a clerk's tick, the choir's inversion over a
  // hummed chord that slides by chromatic mediants.
  reg1: {
    bpm: 100, meter: [5, 4], div: 2, hall: 'archive', phrase: 2,
    form: ['A', 'B'], loopFrom: 0,
    mix: { combat: { base: 1, theme: 1, pulse: 1, danger: 0.4 } },
    sections: {
      A: { bars: 4, tracks: [
        ['base', 'choirM', 'C3+G3+Eb4:10@0.5 | Db3+Ab3+F4:10@0.5 | E3+B3+G#4:10@0.55 | Eb3+Bb3+G4:10@0.55', { rel: 1.0 }],
        ['base', 'bass', 'C2:6@0.7 C2:4@0.6 | Db2:6@0.7 Db2:4@0.6 | E2:6@0.7 E2:4@0.6 | Eb2:6@0.7 D2:4@0.65', { rel: 0.4 }],
        ['theme', 'choirA', 'Eb5:3@0.7 G4:1@0.6 Ab4:4@0.65 C5:2@0.65 | Db5:4@0.65 r:6 | B4:3@0.7 Eb4:1@0.6 E4:4@0.65 G#4:2@0.65 | A4:4@0.65 G4:6@0.6', { rel: 0.8 }],
        ['pulse', 'tick', pat('R:2@0.7 R:2@0.3 R:2@0.35 R:2@0.6 R:2@0.3', 'C6 C6 C6 C6')],
        ['pulse', 'knock', pat('R:1@0.6 r:5 R:1@0.45 r:3', 'Eb4 Eb4 Eb4 Eb4')],
        ['danger', 'glass', 'r:6 Eb7:4@0.3 | r:10 | r:6 G#6:4@0.3 | r:10'],
      ] },
      B: { bars: 4, tracks: [
        ['base', 'choirM', 'Ab2+Eb3+C4:10@0.5 | E3+B3+G#4:10@0.55 | C3+G3+Eb4:10@0.55 | B2+F#3+D#4:10@0.6', { rel: 1.0 }],
        ['base', 'bass', 'Ab1:6@0.7 Ab1:4@0.6 | E2:6@0.7 E2:4@0.6 | C2:6@0.7 C2:4@0.6 | B1:6@0.75 Bb1:4@0.7', { rel: 0.4 }],
        ['theme', 'choirA', 'Eb5:3@0.7 G4:1@0.6 Ab4:2@0.65 Bb4:2@0.65 C5:2@0.65 | B4:4@0.65 G#4:6@0.6 | G4:3@0.7 Eb4:1@0.6 F4:2@0.65 G4:4@0.65 | F#4:4@0.65 D#4:6@0.6', { rel: 0.8 }],
        ['pulse', 'tick', pat('R:2@0.7 R:2@0.3 R:2@0.35 R:2@0.6 R:2@0.3', 'C6 C6 C6 C6')],
        ['pulse', 'knock', pat('R:1@0.6 r:5 R:1@0.45 r:3', 'Eb4 Eb4 Eb4 Eb4')],
        ['danger', 'glass', 'r:10 | r:6 B6:4@0.3 | r:10 | r:6 D#7:4@0.3'],
      ] },
    },
  },

  // THE REGISTRAR, phase 2 (AUDIT): a pulse bass and the anvil join; the line turns octatonic
  // (D Eb F F# G# A B C), the harmony circles a tritone (D minor, Ab, B, F).
  reg2: {
    bpm: 108, meter: [5, 4], div: 2, hall: 'archive', phrase: 2,
    form: ['A', 'B'], loopFrom: 0,
    mix: { combat: { base: 1, theme: 1, pulse: 1, danger: 0.8 } },
    sections: {
      A: { bars: 4, tracks: [
        ['base', 'choirO', 'D3+F3+A3:10@0.5 | Ab2+C3+Eb3:10@0.55 | B2+D#3+F#3:10@0.55 | F3+A3+C4:10@0.55', { rel: 0.8 }],
        ['base', 'bass', pat('R:2@0.85 r:1 R:1@0.6 R:2@0.7 F:2@0.6 R:2@0.7', 'D2 Ab1 B1 F1'), { rel: 0.12 }],
        ['theme', 'brass', 'D4:3@0.8 Eb4:1@0.7 F#4:2@0.75 A4:4@0.8 | G#4:2@0.75 F4:2@0.75 Eb4:2@0.75 D4:4@0.75 | B3:3@0.8 C4:1@0.7 D#4:2@0.75 F#4:4@0.8 | F4:2@0.75 Eb4:2@0.7 C4:2@0.7 A3:4@0.75', { rel: 0.25 }],
        ['theme', 'choirA', 'r:10 | Eb5:3@0.6 G4:1@0.5 Ab4:4@0.55 C5:2@0.55 | r:10 | D5:3@0.6 F#4:1@0.5 G4:4@0.55 B4:2@0.55', { rel: 0.8 }],
        ['pulse', 'anvil', pat('R:1@0.75 r:5 R:1@0.5 r:3', 'G5 G5 G5 G5')],
        ['pulse', 'tick', pat('R:2@0.6 R:2@0.3 R:2@0.35 R:2@0.55 R:2@0.3', 'C6 C6 C6 C6')],
        ['danger', 'drum', pat('R:2@0.8 r:2 R:2@0.6 R:2@0.75 R:1@0.5 R:1@0.55', 'D2 Ab1 B1 F1')],
      ] },
      B: { bars: 4, tracks: [
        ['base', 'choirO', 'D3+F3+A3:10@0.55 | Ab2+C3+Eb3:10@0.55 | B2+D#3+F#3:10@0.6 | A2+C#3+E3:10@0.6', { rel: 0.8 }],
        ['base', 'bass', pat('R:2@0.85 r:1 R:1@0.6 R:2@0.7 F:2@0.6 R:2@0.7', 'D2 Ab1 B1 A1'), { rel: 0.12 }],
        ['theme', 'brass', 'A4:3@0.85 C5:1@0.75 Eb5:2@0.8 F#5:4@0.85 | Eb5:2@0.8 C5:2@0.8 B4:2@0.75 Ab4:4@0.8 | F#4:3@0.85 A4:1@0.75 C5:2@0.8 D#5:4@0.85 | E5:4@0.85 C#5:6@0.8', { rel: 0.25 }],
        ['theme', 'ferrous', 'D3:10@0.55 | Eb3:10@0.55 | F#3:10@0.6 | E3:10@0.6', { rel: 0.6 }],
        ['pulse', 'anvil', pat('R:1@0.75 r:5 R:1@0.5 r:3', 'G5 G5 G5 G5')],
        ['pulse', 'tick', pat('R:2@0.6 R:2@0.3 R:2@0.35 R:2@0.55 R:2@0.3', 'C6 C6 C6 C6')],
        ['danger', 'drum', pat('R:2@0.8 r:2 R:2@0.6 R:2@0.75 R:1@0.5 R:1@0.55', 'D2 Ab1 B1 A1')],
      ] },
    },
  },

  // THE REGISTRAR, phase 3 (FINAL ENTRY): a canon. The horn states the call the right way up, the
  // choir enters a bar later with the inversion; the two lines cross the 5/4 bar lines at different
  // places, so the record and its audit never line up.
  reg3: {
    bpm: 120, meter: [5, 4], div: 2, hall: 'archive', phrase: 2,
    form: ['A'], loopFrom: 0,
    mix: { combat: { base: 1, theme: 1, pulse: 1, danger: 1 } },
    sections: {
      A: { bars: 8, tracks: [
        ['base', 'bass', pat('R:3@0.85 R:1@0.6 r:2 F:2@0.65 R:2@0.75', 'D2 Bb1 G1 A1 D2 Ab1 B1 A1'), { rel: 0.12 }],
        ['base', 'pad', 'D3+F3+A3:10@0.5 | D3+F3+Bb3:10@0.5 | D3+G3+Bb3:10@0.55 | C#3+E3+A3:10@0.55 | D3+F3+A3:10@0.55 | C3+Eb3+Ab3:10@0.55 | B2+D#3+F#3:10@0.6 | C#3+E3+A3:10@0.6', { rel: 0.4 }],
        ['theme', 'brass', 'D4:3@0.85 Bb4:1@0.75 A4:4@0.8 F4:2@0.75 E4:2@0.75 D4:3@0.85 Bb4:1@0.75 A4:2@0.8 G4:2@0.75 F4:2@0.75 E4:1@0.7 F4:1@0.7 D4:4@0.8 G4:3@0.85 Eb5:1@0.75 D5:4@0.8 Bb4:2@0.75 A4:2@0.75 D5:3@0.9 Bb5:1@0.85 A5:4@0.9 F5:2@0.85 E5:2@0.85 A4:8@0.85 G4:2@0.8 F4:2@0.8 E4:2@0.8 r:4 D4:10@0.8', { rel: 0.25 }],
        ['theme', 'choirA', 'r:10 D5:3@0.7 F#4:1@0.6 G4:4@0.65 B4:2@0.65 C5:2@0.65 D5:3@0.7 F#4:1@0.6 G4:2@0.65 A4:2@0.65 B4:2@0.65 C5:1@0.6 B4:1@0.6 D5:4@0.7 A4:3@0.7 C#4:1@0.6 D4:4@0.65 F#4:2@0.65 G4:2@0.65 A4:12@0.7 r:6 D5:12@0.65', { rel: 0.8 }],
        ['pulse', 'anvil', pat('R:1@0.85 r:5 R:1@0.6 r:3', 'G5 G5 G5 G5 G5 G5 G5 G5')],
        ['pulse', 'drum', pat('R:2@0.85 R:1@0.5 R:1@0.55 R:2@0.7 R:2@0.8 R:1@0.55 R:1@0.6', 'D2 Bb1 G1 A1 D2 Ab1 B1 A1')],
        ['danger', 'tick', pat('R:1@0.5 R:1@0.25 R:1@0.3 R:1@0.25 R:1@0.3 R:1@0.25 R:1@0.45 R:1@0.25 R:1@0.3 R:1@0.25', 'C6 C6 C6 C6 C6 C6 C6 C6')],
        ['danger', 'boom', 'D1:10@0.55 | r:10 | r:10 | A0:10@0.55 | D1:10@0.55 | r:10 | r:10 | A0:10@0.6'],
      ] },
    },
  },

  // REST: the answer at last, plucked on wire over a hummed chord, coming home to D major.
  rest: {
    bpm: 60, meter: [4, 4], div: 2, hall: 'alcove', phrase: 4,
    form: ['A'], loopFrom: 0,
    mix: { calm: { base: 1, theme: 1, air: 0.8 } },
    sections: {
      A: { bars: 8, tracks: [
        ['base', 'wire', pat('R:1@0.45 F:1@0.35 O:1@0.4 Z:1@0.35 T:2@0.4 O:2@0.35', 'D3 Bb2^ G2 A2^ D3 Bb2^ G2 D3^')],
        ['base', 'choirM', 'D3+A3:8@0.35 | Bb2+F3:8@0.35 | G2+D3:8@0.35 | A2+E3:8@0.35 | D3+A3:8@0.35 | Bb2+F3:8@0.35 | G2+D3:4@0.35 A2+E3:4@0.35 | D3+F#3+A3:8@0.4', { rel: 2.0 }],
        ['theme', 'glass', 'D5:3@0.55 Bb5:1@0.45 A5:4@0.5 | G5:2@0.45 F5:2@0.45 E5:4@0.45 | D5:3@0.5 Bb4:1@0.4 D5:2@0.45 G5:2@0.45 | E5:4@0.45 C#5:4@0.45 | D5:3@0.55 Bb5:1@0.45 A5:4@0.5 | F5:2@0.45 D5:2@0.45 F5:4@0.45 | G5:4@0.45 E5:4@0.45 | F#5:8@0.5'],
        ['air', 'bell', 'r:8 | r:8 | r:8 | r:8 | r:8 | r:8 | r:8 | D4:8@0.3'],
      ] },
    },
  },

  // DISCOVERY sting: the call's first leap rung on bells over wire, opening onto Bb (the VI: the
  // distance that keeps opening). Plays once over the ducked score.
  discovery: {
    bpm: 72, meter: [4, 4], div: 2, hall: 'hall', phrase: 1, once: true,
    form: ['A'], loopFrom: 0,
    mix: { calm: { base: 1, theme: 1, air: 1 } },
    sections: {
      A: { bars: 3, tracks: [
        ['theme', 'bell', 'D5:3@0.7 Bb5:1@0.6 A5:4@0.65 | F5:2@0.55 D6:6@0.6 | r:8'],
        ['base', 'wire', 'D4:1@0.5 F4:1@0.45 A4:1@0.5 D5:1@0.5 Bb4:4@0.5 | Bb3:1@0.45 D4:1@0.45 F4:1@0.45 Bb4:1@0.5 D5:4@0.5 | r:8'],
        ['base', 'choirM', 'D3+A3:8@0.4 | Bb2+F3+D4:8@0.45 | r:8', { rel: 2.4 }],
        ['air', 'glass', 'r:4 A6:4@0.35 | r:4 F6:4@0.3 | r:8'],
      ] },
    },
  },

  // DEATH: the call falls instead of rising, low in the bowed iron, onto an open D. Then silence.
  death: {
    bpm: 60, meter: [4, 4], div: 2, hall: 'void', phrase: 1, once: true,
    form: ['A'], loopFrom: 0,
    mix: { calm: { base: 1, theme: 1, air: 1 } },
    sections: {
      A: { bars: 3, tracks: [
        ['base', 'boom', 'D1:8@0.6 | r:8 | r:8'],
        ['theme', 'ferrous', 'A3:2@0.6 F3:2@0.55 E3:2@0.5 D3:2@0.5 | Bb2:4@0.45 A2:4@0.4 | r:8', { rel: 1.6 }],
        ['base', 'bass', 'r:8 | D2+A2:8@0.45 | r:8', { rel: 2.4 }],
      ] },
    },
  },
  // RETURN: after a death, a soft rising bell, D -> A, the call's leap shortened to a fifth.
  return: {
    bpm: 60, meter: [4, 4], div: 2, hall: 'alcove', phrase: 1, once: true,
    form: ['A'], loopFrom: 0,
    mix: { calm: { base: 1, theme: 1, air: 1 } },
    sections: {
      A: { bars: 2, tracks: [
        ['theme', 'bell', 'D5:2@0.45 A5:6@0.45 | r:8'],
        ['air', 'glass', 'r:2 D6:6@0.3 | r:8'],
      ] },
    },
  },

  // ENDING: after the Registrar, the choir holds the question (D minor, the call's own chord).
  // Choice 0 resolves it to a major third (F#: the shift ends, someone is let go). Choice 1 keeps
  // the record: everything collapses to a unison D, choir and bell. A quiet coda loops after.
  ending0: {
    bpm: 52, meter: [4, 4], div: 2, hall: 'hall', phrase: 4,
    form: ['intro', 'coda'], loopFrom: 1,
    mix: { calm: { base: 1, theme: 1, air: 0.8 } },
    sections: {
      intro: { bars: 6, tracks: [
        ['base', 'choirA', 'D3+A3+D4+F4:8@0.45 | Bb2+F3+D4+F4:8@0.5 | G2+D3+Bb3+D4:8@0.5 | A2+E3+A3+C#4:8@0.55 | D3+A3+D4+F#4:16@0.55', { rel: 3.0 }],
        ['base', 'bass', 'D2:8@0.5 | Bb1:8@0.5 | G1:8@0.5 | A1:8@0.55 | D2:16@0.5', { rel: 2.0 }],
        ['theme', 'bell', 'D5:3@0.55 Bb5:1@0.45 A5:4@0.5 | F5:2@0.45 E5:2@0.45 r:4 | D5:3@0.5 Bb4:1@0.4 A4:2@0.45 G4:2@0.45 | F4:2@0.45 E4:1@0.4 F4:1@0.4 D4:4@0.45 | F#5:16@0.55'],
      ] },
      coda: { bars: 4, tracks: [
        ['base', 'choirM', 'D3+A3+F#4:16@0.35 | G2+D3+B3:8@0.35 | D3+A3+F#4:8@0.35', { rel: 3.0 }],
        ['theme', 'glass', 'r:4 D6:4@0.3 | r:2 A5:6@0.3 | r:8 | F#6:8@0.25'],
        ['air', 'wire', 'r:8 | D4:1@0.3 F#4:1@0.25 A4:1@0.3 D5:5@0.3 | r:8 | r:8'],
      ] },
    },
  },
  ending1: {
    bpm: 52, meter: [4, 4], div: 2, hall: 'hall', phrase: 4,
    form: ['intro', 'coda'], loopFrom: 1,
    mix: { calm: { base: 1, theme: 1, air: 0.8 } },
    sections: {
      intro: { bars: 6, tracks: [
        ['base', 'choirA', 'D3+A3+D4+F4:8@0.45 | Bb2+F3+D4+F4:8@0.5 | G2+D3+Bb3+D4:8@0.5 | A2+E3+A3+C#4:8@0.55 | D3+D4:16@0.55', { rel: 3.0 }],
        ['base', 'bass', 'D2:8@0.5 | Bb1:8@0.5 | G1:8@0.5 | A1:8@0.55 | D2:16@0.5', { rel: 2.0 }],
        ['theme', 'bell', 'D5:3@0.55 Bb5:1@0.45 A5:4@0.5 | F5:2@0.45 E5:2@0.45 r:4 | D5:3@0.5 Bb4:1@0.4 A4:2@0.45 G4:2@0.45 | F4:2@0.45 E4:2@0.45 r:4 | D4:16@0.55'],
      ] },
      coda: { bars: 4, tracks: [
        ['base', 'choirM', 'D3+D4:32@0.35', { rel: 3.0 }],
        ['theme', 'bell', 'r:8 | D5:8@0.3 | r:8 | D4:8@0.3'],
        ['air', 'ferrous', 'D2:16@0.3 | r:16', { rel: 2.0 }],
      ] },
    },
  },
};

// --- parsing ---------------------------------------------------------------------------------------
// A compiled cue: per section, a sorted list of note events { at, dur, midi, vel, inst, stem, rel }
// with times in units, plus the section length. Bar lines are checked as the notes are read.
export function compileCue(name) {
  const cue = CUES[name];
  if (!cue) throw new Error(`no cue ${name}`);
  const unitsPerBar = cue.meter[0] * cue.div * 4 / cue.meter[1];
  const sections = {};
  for (const [sid, sec] of Object.entries(cue.sections)) {
    const total = sec.bars * unitsPerBar, events = [];
    for (const [stem, inst, text, opts = {}] of sec.tracks) {
      let at = 0;
      for (const tok of text.split(/\s+/).filter(Boolean)) {
        if (tok === '|') {
          if (at % unitsPerBar !== 0) throw new Error(`${name}.${sid} ${stem}/${inst}: bar line at unit ${at} (bar = ${unitsPerBar})`);
          continue;
        }
        const m = /^([^:]+):(\d+(?:\.\d+)?)(?:@([\d.]+))?$/.exec(tok);
        if (!m) throw new Error(`${name}.${sid} ${stem}/${inst}: bad token ${tok}`);
        const dur = Number(m[2]), vel = (m[3] !== undefined ? Number(m[3]) : 0.8) * (opts.vel || 1);
        if (m[1] !== 'r') for (const n of m[1].split('+')) events.push({ at, dur, midi: midiOf(n) + (opts.oct || 0) * 12, vel, inst, stem, rel: opts.rel });
        at += dur;
      }
      if (at !== total) throw new Error(`${name}.${sid} ${stem}/${inst}: ${at} units, section has ${total}`);
    }
    events.sort((a, b) => a.at - b.at || a.midi - b.midi);
    sections[sid] = { units: total, events };
  }
  const order = cue.form.map(s => sections[s]);
  const loopStart = cue.form.slice(0, cue.loopFrom).reduce((n, s) => n + sections[s].units, 0);
  const length = order.reduce((n, s) => n + s.units, 0);
  return {
    name, cue, unitsPerBar, sections, length, loopStart, once: !!cue.once,
    secPerUnit: 60 / cue.bpm / cue.div,
    stems: [...new Set(Object.values(cue.sections).flatMap(s => s.tracks.map(t => t[0])))],
  };
}

// Note events whose start falls in [u0, u1) units of cue time (loops unrolled). Each event gets its
// absolute unit time `u`.
export function eventsBetween(c, u0, u1) {
  const out = [];
  if (u1 <= u0) return out;
  const loopLen = c.length - c.loopStart;
  // Walk the form from the occurrence containing u0.
  let base = 0, idx = 0;
  if (u0 >= c.length) {
    if (c.once) return out;
    const k = Math.floor((u0 - c.loopStart) / loopLen);
    base = c.loopStart + k * loopLen;
    idx = c.cue.loopFrom;
  }
  const form = c.cue.form;
  for (let guard = 0; guard < 4096; guard++) {
    const sec = c.sections[form[idx]];
    if (base >= u1) break;
    if (base + sec.units > u0) {
      for (const e of sec.events) {
        const u = base + e.at;
        if (u >= u0 && u < u1) out.push({ ...e, u });
      }
    }
    base += sec.units;
    idx++;
    if (idx >= form.length) {
      if (c.once) break;
      idx = c.cue.loopFrom;
    }
  }
  return out;
}

// Cues of the Strudel overhaul (./pack.js plays their files): every boss its own theme, and a cue
// for the modes outside the Works (Tutorial, Training). Without a file, each keeps the score of the
// cue it stood in for before (`from`), so the offline renderer and the tests still have notes.
export const CUE_ALIAS = {
  clerk1: 'reg1', clerk2: 'reg2',
  weigh1: 'cw1', weigh2: 'cw2',
  matron1: 'cw1', matron2: 'cw2',
  abbess1: 'cw1', abbess2: 'cw2',
  vesper1: 'cw1', vesper2: 'cw2', vesper3: 'cw2',
  scriv1: 'reg1', scriv2: 'reg2',
  training: 'rest',
};
for (const [n, from] of Object.entries(CUE_ALIAS)) CUES[n] = { ...CUES[from], from };
export const CUE_NAMES = Object.keys(CUES);
// Instrument + root pairs a cue needs (for the sample bank to pre-render).
export function cueZones(c, zoneOf) {
  const set = new Map();
  for (const s of Object.values(c.sections)) for (const e of s.events) {
    const z = zoneOf(e.inst, e.midi);
    set.set(`${e.inst}:${z.root}`, [e.inst, z.root]);
  }
  return [...set.values()];
}
