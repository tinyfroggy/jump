// JUMP · The Unending Works — world music cues.
// Every cue is a set of stems rendered separately and mixed live by the game (calm / alert / combat).
// Tonal centre D (Phrygian / aeolian) with the tritone Ab for dread; metal is inharmonic FM,
// voices are sawtooth through vowels, the floor is a distorted sub.

// One bar per cycle: `<[bar1] [bar2] ...>` alternates one bar group per Strudel cycle.
const cyc = (...bars) => `"<${bars.map(b => `[${b}]`).join(' ')}>"`;
const rep = (n, s) => Array.from({ length: n }, () => s);

// --- TITLE: the main theme statement, slow and memorable --------------------------------
// The Shift Call motif: D - Bb - A ... F - E, then developed and finally answered home to D.
const titleChords = [
  'd3,f3,a3', 'd3,f3,bb3', 'bb2,d3,g3', 'a2,c#3,e3',
  'd3,f3,a3', 'd3,f3,bb3', 'g2,d3,bb3', 'a2,c#3,e3',
  'f3,a3,c4', 'c3,e3,g3', 'g2,d3,bb3', 'a2,c#3,e3',
  'bb2,d3,f3', 'f3,a3,c4', 'ab2,c3,eb3', 'd3,f3,a3',
];
const titleRoots = ['d2', 'bb1', 'g1', 'a1', 'd2', 'bb1', 'g1', 'a1', 'f2', 'c2', 'g1', 'a1', 'bb1', 'f2', 'ab1', 'd2'];
const titleTheme = [
  'd5@6 bb5@2', 'a5@4 ~@4', 'f5@2 e5@2 ~@4', '~@8',
  'd5@6 bb5@2', 'a5@2 g5@2 f5@4', 'e5@2 f5@2 d5@4', '~@8',
  'f5@3 a5@3 c6@2', 'bb5@4 a5@4', 'g5@2 f5@2 e5@2 d5@2', 'e5@4 ~@4',
  'd5@6 bb5@2', 'a5@2 g5@2 f5@2 e5@2', 'e5@2 f5@2 e5@2 c#5@2', 'd5@8',
];
const titleAir = [
  '~@8', 'a6@4 ~@4', '~@8', 'f6@2 ~@6',
  '~@8', 'd6@4 ~@4', '~@8', '~@8',
  '~@8', 'c6@4 ~@4', '~@8', 'e6@2 ~@6',
  '~@8', '~@8', 'bb6@4 ~@4', '~@8',
];

export default [
  {
    id: 'title', name: 'Title · The Unending Works',
    desc: 'Slow, dark theme statement on glassy bell over reed-dark pad, sub bass, airy wire and distant tolls.',
    bpm: 54, beats: 4, bars: 16, phrase: 4,
    mix: {
      calm: { pad: 0.85, bass: 0.62, theme: 1, air: 0.62, pulse: 0.4 },
      alert: { pad: 0.85, bass: 0.62, theme: 1, air: 0.62, pulse: 0.4 },
      combat: { pad: 0.85, bass: 0.62, theme: 1, air: 0.62, pulse: 0.4 },
    },
    stems: {
      pad: `note(${cyc(...titleChords)}).s("supersaw").unison(4).detune(0.18).lpf(650).lpq(1.2).attack(0.9).decay(0.6).sustain(0.85).release(2.4).gain(0.5).hall()`,
      bass: `note(${cyc(...titleRoots)}).ironbass().lpf(300).gain(0.22).hall()`,
      theme: `note(${cyc(...titleTheme)}).bell().gain(0.72).room(0.35).hall()`,
      air: `stack(note(${cyc(...titleAir)}).s("triangle").fm(0.5).fmh(7.02).attack(0.35).release(1.5).vib(5.5).vibmod(0.18).hpf(400).gain(0.75).hall(), note(${cyc(...titleChords.map((_, i) => ['a5', 'a5', 'g5', 'e5', 'a5', 'a5', 'g5', 'e5', 'c6', 'g5', 'bb5', 'a5', 'd6', 'a5', 'c6', 'a5'][i]))}).s("sine").gain(0.09).attack(0.5).release(1.5).hall())`,
      pulse: `stack(note(${cyc('d3@2 ~@6', '~@8', '~@8', '~@8', 'f3@2 ~@6', '~@8', '~@8', '~@8', 'bb2@2 ~@6', '~@8', '~@8', '~@8', 'a2@2 ~@6', '~@8', '~@8', 'd3@2 ~@6')}).toll().lpf(1100).gain(0.8).shaft(), s("brown").lpf(70).gain(0.2).attack(0.05).release(0.15).sustain(1).hall())`,
    },
  },

  // --- INTAKE: District A. Abandonment, impossible distance, sheet metal and open fifths sinking D->Bb->A.
  {
    id: 'intake', name: 'The Intake',
    desc: 'Vast, slow open-fifth drones sinking D to Bb to A with distant sheet-metal tolls, far bell fragments and long silences.',
    bpm: 50, beats: 4, bars: 16, phrase: 4,
    mix: {
      calm: { pad: 0.9, tolls: 0.9, theme: 0.85, air: 0.9, pulse: 0 },
      alert: { pad: 0.8, tolls: 0.65, theme: 0.6, air: 0.6, pulse: 0.85 },
      combat: { pad: 0.7, tolls: 0.5, theme: 0.5, air: 0.5, pulse: 1 },
    },
    stems: {
      pad: `stack(
        note(${cyc('d3,a3,e4', 'd3,a3', 'd3,a3,e4', 'd3,a3', 'd3,a3', 'd3,a3', 'bb2,f3,d4', 'bb2,f3', 'bb2,f3,d4', 'bb2,f3', 'a2,e3,c#4', 'a2,e3', 'a2,e3,c#4', 'a2,e3', 'd3,a3,e4', 'd3,a3')}).s("supersaw").unison(4).detune(0.22).lpf(420).lpq(1.5).attack(1.8).decay(1).sustain(0.8).release(3.2).gain(0.11).shaft(),
        note(${cyc('d2,a2', 'd2,a2', 'd2,a2', 'd2,a2', 'd2,a2', 'd2,a2', 'bb1,f2', 'bb1,f2', 'bb1,f2', 'bb1,f2', 'a1,e2', 'a1,e2', 'a1,e2', 'a1,e2', 'd2,a2', 'd2,a2')}).ironbass().lpf(260).gain(0.2).shaft()
      )`,
      tolls: `stack(note(${cyc('d3@2 ~@6', '~@8', '~@8', 'a2@2 ~@6', '~@8', '~@8', '~@8', 'f2@2 ~@6', 'bb2@4 ~@4', '~@8', '~@8', '~@8', 'a2@2 ~@6', '~@8', 'd3@2 ~@6', '~@8')}).toll().lpf(1300).gain(2.0).pan(sine.range(-0.7, 0.7).slow(8)).shaft(), s("pink").bpf(900).bpq(1.2).gain(0.04).attack(0.05).release(0.15).sustain(1).shaft())`,
      theme: `stack(note(${cyc('~@8', 'd5@2 ~@2 d6@4', '~@8', '~@8', '~@8', 'bb5@2 ~@2 a5@4', '~@8', '~@8', 'f5@2 ~@2 e5@2 ~@2', '~@8', '~@8', '~@8', 'd5@2 ~@6', '~@8', '~@4 a4@2 ~@2', '~@8')}).bell().lpf(3600).gain(1.8).room(0.5).shaft(), note(${cyc('d6', 'd6', 'a6', 'd6', 'd6', 'd6', 'a6', 'd6', 'd6', 'a6', 'd6', 'd6', 'd6', 'a6', 'd6', 'd6')}).s("sine").gain(0.07).attack(0.6).release(1).sustain(1).shaft())`,
      air: `stack(s("white").hpf(3600).lpf(7000).gain(0.09).attack(0.05).release(0.15).sustain(1).shaft(), note(${cyc('~@8', 'd6@4 ~@4', '~@8', '~@8', 'a6@2 ~@6', '~@8', '~@8', '~@8', '~@8', 'd7@2 ~@6', '~@8', '~@8', '~@8', '~@8', 'f6@4 ~@4', '~@8')}).s("triangle").fm(0.5).fmh(7.02).attack(0.35).release(1.5).vib(5.5).vibmod(0.18).hpf(1200).gain(1.1).shaft())`,
      pulse: `stack(note(${cyc(...[...rep(6, 'd2@2 ~@1 d2@1 ~@4'), ...rep(4, 'bb1@2 ~@1 bb1@1 ~@4'), ...rep(4, 'a1@2 ~@1 a1@1 ~@4'), ...rep(2, 'd2@2 ~@1 d2@1 ~@4')])}).piston().lpf(400).gain(0.85).shaft(), s("pink").bpf(300).bpq(3).gain(0.08).attack(0.05).release(0.15).sustain(1).shaft())`,
    },
  },

  // --- VERTEBRAE: District B. Cast iron, steam, load, pistons. Heavy mechanical groove in D.
  {
    id: 'vertebrae', name: 'The Vertebrae',
    desc: 'Cast-iron piston groove at 88 bpm: sub ostinato, reed organ chords and tune, anvil, chain and steam.',
    bpm: 88, beats: 4, bars: 16, phrase: 4,
    mix: {
      calm: { bass: 0.5, organ: 0.8, theme: 0.9, pulse: 0, air: 0.65 },
      alert: { bass: 0.8, organ: 0.75, theme: 0.8, pulse: 0.8, air: 0.5 },
      combat: { bass: 1, organ: 0.7, theme: 0.75, pulse: 1, air: 0.45 },
    },
    stems: {
      bass: `note(${cyc(
        'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1', 'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1', 'd2@2 ~@2 d2@2 ~@1 d2@1', 'eb2@2 ~@1 eb2@1 eb2@2 ~@1 eb2@1',
        'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1', 'd2@2 ~@2 d2@2 ~@2', 'bb1@2 ~@1 bb1@1 bb1@2 ~@1 f2@1', 'a1@2 ~@1 a1@1 a1@2 ~@1 a1@1',
        'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1', 'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1', 'g1@2 ~@1 g1@1 g1@2 ~@1 d2@1', 'bb1@2 ~@1 bb1@1 bb1@2 ~@1 f2@1',
        'eb2@2 ~@1 eb2@1 eb2@2 ~@1 eb2@1', 'eb2@2 ~@2 eb2@2 ~@1 d2@1', 'ab1@2 ~@1 ab1@1 ab1@2 ~@1 ab1@1', 'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1')}).ironbass().lpf(260).gain(0.42).room(0.25).hall()`,
      organ: `note(${cyc(
        'd3,f3,a3', 'd3,f3,a3', 'd3,f3,a3', 'eb3,g3,bb3',
        'd3,f3,a3', 'd3,f3,a3', 'bb2,d3,f3', 'a2,c#3,e3',
        'd3,f3,a3', 'd3,f3,a3', 'g2,bb2,d3', 'bb2,d3,f3',
        'eb3,g3,bb3', 'eb3,g3,bb3', 'ab2,c3,eb3', 'd3,f3,a3')}).reed().lpf(1300).gain(0.7).hall()`,
      theme: `note(${cyc(
        'd4@6 f4@2', 'e4@4 d4@4', 'g4@4 f4@2 eb4@2', 'd4@6 ~@2',
        'd4@6 f4@2', 'g4@2 f4@2 eb4@4', 'd4@4 bb4@4', 'ab4@4 a4@4',
        'd5@4 c5@4', 'bb4@2 a4@2 g4@4', 'f4@4 eb4@4', 'd4@8',
        'eb4@4 g4@4', 'bb4@4 a4@2 g4@2', 'ab4@4 d4@4', 'd4@4 eb4@4')}).reed().lpf(1700).gain(1.2).room(0.3).hall()`,
      pulse: `stack(
        note(${cyc(
          'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1', 'd2@2 ~@2 d2@2 ~@2', 'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1', 'eb2@2 ~@2 eb2@2 ~@1 d2@1',
          'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1', 'd2@2 ~@2 d2@2 ~@2', 'bb1@2 ~@1 bb1@1 bb1@2 ~@1 f2@1', 'a1@2 ~@1 a1@1 a1@2 ~@1 a1@1',
          'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1', 'd2@2 ~@2 d2@2 ~@2', 'g1@2 ~@1 g1@1 g1@2 ~@1 d2@1', 'bb1@2 ~@1 bb1@1 bb1@2 ~@1 f2@1',
          'eb2@2 ~@1 eb2@1 eb2@2 ~@1 eb2@1', 'eb2@2 ~@2 eb2@2 ~@1 d2@1', 'ab1@2 ~@2 ab1@2 ~@1 ab1@1', 'd2@2 ~@1 d2@1 d2@2 ~@1 d2@1')}).piston().lpf(900).gain(0.38).hall(),
        note(${cyc('d6@2 ~@6', 'd6@2 ~@6', 'd6@2 ~@2 d6@2 ~@2', 'd6@2 ~@6', 'd6@2 ~@6', 'f6@2 ~@6', 'bb5@2 ~@6', 'a5@2 ~@6', 'd6@2 ~@6', 'd6@2 ~@2 d6@2 ~@2', 'g5@2 ~@6', 'bb5@2 ~@6', 'eb6@2 ~@6', 'eb6@2 ~@6', 'ab5@2 ~@6', 'd6@2 ~@2 d6@2 ~@2')}).anvil().lpf(4200).gain(0.25).hall(),
        s(${cyc('~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~', '~ ~ white ~ ~ white ~ ~')}).steam().gain(0.2).hall(),
        s("pink").bpf(620).bpq(1.6).gain(0.06).attack(0.05).release(0.15).sustain(1).hall()
      )`,
      air: `stack(
        s("pink").bpf(sine.range(700, 1600).slow(16)).bpq(1.6).gain(3.5).attack(0.1).release(0.2).sustain(1).hall(),
        s("crackle").hpf(2200).lpf(5200).gain(1.4).hall(),
        note(${cyc('~@8', '~@8', '~@8', 'd4@2 ~@6', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8', 'a4@2 ~@6', '~@8', '~@8', '~@8', '~@8')}).scrape().lpf(1600).gain(4.5).hall()
      )`,
    },
  },

  // --- REGISTRY: District C. Clockwork ticking, paper, whispers turning into a choir, uneasy.
  {
    id: 'registry', name: 'The Registry',
    desc: 'Uneasy clockwork at 66 bpm: quiet choir chords and sub, bells that become a choir, ticking and paper, whispers.',
    bpm: 66, beats: 4, bars: 16, phrase: 4,
    mix: {
      calm: { pad: 0.85, theme: 0.85, clock: 0.5, air: 0.75, pulse: 0 },
      alert: { pad: 0.8, theme: 0.75, clock: 0.75, air: 0.55, pulse: 0.75 },
      combat: { pad: 0.75, theme: 0.7, clock: 0.9, air: 0.5, pulse: 1 },
    },
    stems: {
      pad: `stack(
        note(${cyc(
          'd3,f3,a3', 'd3,f3,a3', 'bb2,d3,f3', 'a2,c#3,e3',
          'd3,f3,a3', 'db3,f3,ab3', 'eb3,g3,bb3', 'a2,c#3,e3',
          'f3,a3,c4', 'ab2,c3,eb3', 'g2,bb2,d3', 'a2,c#3,e3',
          'bb2,d3,f3', 'eb3,g3,bb3', 'ab2,d3,a3', 'd3,f3,a3')}).choir().vowel("o").lpf(1400).gain(0.2).room(0.4).hall(),
        note(${cyc('d2', 'd2', 'bb1', 'a1', 'd2', 'db2', 'eb2', 'a1', 'f2', 'ab1', 'g1', 'a1', 'bb1', 'eb2', 'ab1', 'd2')}).ironbass().lpf(280).gain(0.36).hall()
      )`,
      theme: `stack(
        note(${cyc('d5@3 ab4@1 a4@4', '~@8', 'f5@2 e5@2 d5@4', '~@8', 'd5@2 ab4@2 a4@4', '~@8', 'bb4@2 c5@2 d5@4', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8')}).bell().gain(0.7).room(0.35).hall(),
        note(${cyc('~@8', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8', 'eb5@4 d5@4', 'c5@2 bb4@2 ab4@4', 'g4@2 ab4@2 bb4@4', 'a4@8', 'bb4@4 eb5@4', 'd5@2 c5@2 bb4@4', 'ab4@2 d5@2 bb4@2 a4@2', 'd5@8')}).choir().vowel("o").lpf(1600).gain(0.85).room(0.4).hall()
      )`,
      clock: `stack(
        note(${cyc(
          'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7@3 ~@3',
          'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7@3 ~@3',
          'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7@3 ~@3',
          'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7 a6 c7 a6', 'c7 a6 c7 a6 c7@1 a6@1 c7@3 a6@3')}).latch().lpf(3600).gain(1.8).room(0.25),
        s("pink").bpf(sine.range(1900, 3200).slow(16)).bpq(1.8).tremolo(7).tremolodepth(0.45).gain(0.75).attack(0.1).release(0.2).sustain(1).room(0.3)
      )`,
      air: `stack(
        s("pink").bpf(sine.range(850, 1650).slow(16)).bpq(4).vowel("<o o a e o o a e o o a e o o a e>").gain(0.35).attack(0.4).release(0.4).sustain(1).room(0.5).hall(),
        note(${cyc('~@8', '~@8', 'a6@2 ~@6', '~@8', '~@8', 'f6@2 ~@6', '~@8', '~@8', 'e6@2 ~@6', '~@8', '~@8', 'c6@2 ~@6', '~@8', '~@8', 'bb6@2 ~@6', '~@8')}).s("triangle").fm(0.5).fmh(7.02).attack(0.35).release(1.5).vib(5.5).vibmod(0.18).hpf(900).gain(0.75).hall()
      )`,
      pulse: `stack(
        note(${cyc(...rep(16, 'd1@2 ~@3 d1@2 ~@1'))}).piston().lpf(320).gain(0.45).hall(),
        note(${cyc('~@8', '~@8', '~@8', 'd2@4 ~@4', '~@8', '~@8', '~@8', 'd2@4 ~@4', '~@8', '~@8', '~@8', 'd2@4 ~@4', '~@8', '~@8', '~@8', 'd2@4 ~@4')}).hammer().lpf(500).gain(0.28).hall(),
        s("brown").lpf(70).gain(0.14).attack(0.05).release(0.15).sustain(1).hall()
      )`,
    },
  },

  // --- REST: warm-ish but still dark, a safe place. The theme answers home to D.
  {
    id: 'rest', name: 'Rest · The Alcove',
    desc: 'Warm, low-lit safe-place loop: soft dark pad and sub, gentle wire melody hinting the theme, quiet glass halo.',
    bpm: 58, beats: 4, bars: 16, phrase: 4,
    mix: {
      calm: { pad: 0.85, theme: 0.9, air: 0.55 },
      alert: { pad: 0.85, theme: 0.9, air: 0.55 },
      combat: { pad: 0.85, theme: 0.9, air: 0.55 },
    },
    stems: {
      pad: `stack(
        note(${cyc('d3,f3,a3', 'f3,a3,c4', 'bb2,d3,f3', 'f3,a3,c4', 'd3,f3,a3', 'bb2,d3,f3', 'g2,bb2,d3', 'c3,e3,g3', 'f3,a3,c4', 'c3,e3,g3', 'g2,bb2,d3', 'd3,f3,a3', 'bb2,d3,f3', 'f3,a3,c4', 'c3,e3,g3', 'd3,f#3,a3')}).choir().vowel("o").lpf(1500).gain(0.14).room(0.35).hall(),
        note(${cyc('d2', 'f2', 'bb1', 'f2', 'd2', 'bb1', 'g1', 'c2', 'f2', 'c2', 'g1', 'd2', 'bb1', 'f2', 'c2', 'd2')}).ironbass().lpf(280).gain(0.25).hall()
      )`,
      theme: `note(${cyc(
        'd5@6 bb5@2', 'a5@4 ~@4', 'f5@2 e5@2 d5@4', '~@8',
        'd5@6 bb5@2', 'a5@2 g5@2 f5@4', 'e5@2 f5@2 g5@4', '~@8',
        'f5@2 e5@2 d5@4', 'g5@2 f5@2 e5@4', 'd5@2 c5@2 bb4@4', 'a4@4 c5@4',
        'd5@6 bb5@2', 'a5@2 g5@2 f5@2 e5@2', 'f5@2 e5@2 f#5@2 g5@2', 'd5@8')}).wire().lpf(3200).gain(0.75).room(0.4).hall()`,
      air: `stack(
        note(${cyc('a5', 'd6', 'f6', 'c6', 'a5', 'd6', 'bb5', 'g5', 'a5', 'c6', 'd6', 'a5', 'bb5', 'a5', 'c6', 'd6')}).s("sine").attack(0.8).release(1.8).sustain(0.85).gain(0.27).room(0.5).hall(),
        s("pink").bpf(3600).bpq(1.2).gain(0.055).attack(0.3).release(0.4).sustain(1).hall()
      )`,
    },
  },

  // --- TRAINING: test-floor loop for Tutorial/Training. Mechanical but not threatening.
  {
    id: 'training', name: 'Training Floor',
    desc: 'Even, methodical test-floor loop at 76 bpm: warm pad and sub, friendly reed exercise, light ticks and soft air.',
    bpm: 76, beats: 4, bars: 16, phrase: 4,
    mix: {
      calm: { pad: 0.8, theme: 0.85, pulse: 0.35, air: 0.55 },
      alert: { pad: 0.8, theme: 0.85, pulse: 0.65, air: 0.45 },
      combat: { pad: 0.75, theme: 0.85, pulse: 0.9, air: 0.4 },
    },
    stems: {
      pad: `stack(
        note(${cyc('d3,f3,a3', 'd3,f3,a3', 'bb2,d3,f3', 'c3,e3,g3', 'd3,f3,a3', 'd3,f3,a3', 'g2,bb2,d3', 'd3,f3,a3', 'f3,a3,c4', 'c3,e3,g3', 'd3,f3,a3', 'c3,e3,g3', 'bb2,d3,f3', 'c3,e3,g3', 'd3,f3,a3', 'd3,f3,a3')}).s("supersaw").unison(3).detune(0.12).lpf(820).lpq(1).attack(0.5).decay(0.4).sustain(0.85).release(1.5).gain(0.11).hall(),
        note(${cyc('d2@2 ~@2 d2@2 ~@2', 'd2@2 ~@2 d2@2 ~@2', 'bb1@2 ~@2 bb1@2 ~@2', 'c2@2 ~@2 c2@2 ~@2', 'd2@2 ~@2 d2@2 ~@2', 'd2@2 ~@2 d2@2 ~@2', 'g1@2 ~@2 g1@2 ~@2', 'd2@2 ~@2 d2@2 ~@2', 'f2@2 ~@2 f2@2 ~@2', 'c2@2 ~@2 c2@2 ~@2', 'd2@2 ~@2 d2@2 ~@2', 'c2@2 ~@2 c2@2 ~@2', 'bb1@2 ~@2 bb1@2 ~@2', 'c2@2 ~@2 c2@2 ~@2', 'd2@2 ~@2 d2@2 ~@2', 'd2@2 ~@2 d2@2 ~@2')}).ironbass().lpf(300).gain(0.27).hall()
      )`,
      theme: `note(${cyc(
        'd4@4 f4@2 e4@2', 'd4@4 a4@4', 'g4@2 f4@2 e4@2 d4@2', 'c4@4 d4@4',
        'd4@4 f4@2 e4@2', 'd4@4 bb4@4', 'a4@2 g4@2 f4@2 e4@2', 'd4@8',
        'f4@2 a4@2 c5@2 a4@2', 'g4@2 e4@2 c4@4', 'd4@2 f4@2 a4@2 f4@2', 'e4@2 g4@2 c5@4',
        'd4@2 e4@2 f4@2 g4@2', 'a4@2 g4@2 f4@2 e4@2', 'd4@6 ~@2', 'd4@8')}).reed().lpf(1900).gain(0.95).room(0.3).hall()`,
      pulse: `stack(
        note(${cyc(...rep(16, 'd2@2 ~@2 d2@2 ~@2'))}).piston().lpf(700).gain(0.3).hall(),
        note(${cyc('~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7', '~ a6 ~ c7 ~ a6 ~ c7')}).latch().lpf(3800).gain(0.2).room(0.2),
        note(${cyc('d5@2 ~@6', '~@8', '~@8', '~@8', 'd5@2 ~@6', '~@8', '~@8', '~@8', 'a5@2 ~@6', '~@8', '~@8', '~@8', 'd5@2 ~@6', '~@8', '~@8', '~@8')}).anvil().lpf(3600).gain(0.15).hall(),
        s("pink").bpf(1300).bpq(1.2).gain(0.05).attack(0.1).release(0.2).sustain(1).hall()
      )`,
      air: `stack(
        s("pink").bpf(sine.range(1600, 3000).slow(16)).bpq(1.4).gain(0.35).attack(0.2).release(0.3).sustain(1).hall(),
        note(${cyc('~@8', '~@8', 'a5@4 ~@4', '~@8', '~@8', '~@8', 'd6@4 ~@4', '~@8', '~@8', '~@8', 'c6@4 ~@4', '~@8', '~@8', '~@8', 'a5@4 ~@4', '~@8')}).s("triangle").fm(0.5).fmh(7.02).attack(0.35).release(1.5).vib(5.5).vibmod(0.18).hpf(900).gain(0.5).hall()
      )`,
    },
  },

  // --- ENDING 0: letting go. The motif releases into D major (F#) and a gentle coda.
  {
    id: 'ending0', name: 'Ending 0 · Letting Go',
    desc: 'The main motif slowly releases into a warm D major choir, glassy bell line and high airy halo.',
    bpm: 54, beats: 4, bars: 16, phrase: 4,
    mix: {
      calm: { pad: 0.85, theme: 0.9, air: 0.6 },
      alert: { pad: 0.85, theme: 0.9, air: 0.6 },
      combat: { pad: 0.85, theme: 0.9, air: 0.6 },
    },
    stems: {
      pad: `stack(
        note(${cyc('d3,f3,a3', 'bb2,d3,f3', 'g2,d3,bb3', 'a2,c#3,e3', 'bb2,d3,f3', 'f3,a3,c4', 'g2,d3,bb3', 'a2,c#3,e3', 'f3,a3,c4', 'c3,e3,g3', 'bb2,d3,f3', 'a2,c#3,e3', 'd3,f#3,a3', 'g2,d3,b3', 'a2,e3,a3', 'd3,f#3,a3,d4')}).choir().vowel("o").lpf(1700).gain(0.14).room(0.4).hall(),
        note(${cyc('d2', 'bb1', 'g1', 'a1', 'bb1', 'f2', 'g1', 'a1', 'f2', 'c2', 'bb1', 'a1', 'd2', 'g1', 'a1', 'd2')}).ironbass().lpf(290).gain(0.22).hall()
      )`,
      theme: `note(${cyc(
        'd5@6 bb5@2', 'a5@4 ~@4', 'f5@2 e5@2 d5@4', '~@8',
        'd5@6 bb5@2', 'a5@2 g5@2 f5@4', 'e5@2 g5@2 f5@4', 'e5@4 ~@4',
        'f5@3 a5@3 c6@2', 'bb5@4 a5@4', 'g5@2 f5@2 e5@4', 'c#5@4 e5@4',
        'd5@3 f#5@1 a5@4', 'g5@2 b5@2 a5@4', 'a5@2 g5@2 f#5@2 e5@2', 'd5@8')}).bell().gain(1.0).room(0.4).hall()`,
      air: `stack(
        note(${cyc('a5', 'd6', 'f#6', 'e6', 'a5', 'd6', 'b5', 'e6', 'a5', 'f#6', 'd6', 'e6', 'a5', 'b5', 'a5', 'd6')}).s("sine").attack(0.8).release(1.8).sustain(0.85).gain(0.28).room(0.5).hall(),
        note(${cyc('~@8', 'a6@4 ~@4', '~@8', '~@8', 'd6@4 ~@4', '~@8', 'f#6@2 ~@6', '~@8', '~@8', 'e6@2 ~@6', '~@8', '~@8', 'f#6@4 ~@4', '~@8', 'd6@4 ~@4', '~@8')}).s("triangle").fm(0.5).fmh(7.02).attack(0.35).release(1.5).vib(5.5).vibmod(0.18).hpf(900).gain(0.65).hall(),
        s("pink").bpf(4200).bpq(1.2).gain(0.04).attack(0.3).release(0.4).sustain(1).hall()
      )`,
    },
  },

  // --- ENDING 1: keeping the record. Heavy and resolute, the motif collapsing to a unison D.
  {
    id: 'ending1', name: 'Ending 1 · Keeping the Record',
    desc: 'Heavy, resolute statement of the motif in bell over heavy choir and sub, tolls and hammers, collapsing to a unison D.',
    bpm: 50, beats: 4, bars: 16, phrase: 4,
    mix: {
      calm: { pad: 0.85, theme: 0.95, pulse: 0.45, air: 0.5 },
      alert: { pad: 0.85, theme: 0.95, pulse: 0.45, air: 0.5 },
      combat: { pad: 0.85, theme: 0.95, pulse: 0.45, air: 0.5 },
    },
    stems: {
      pad: `stack(
        note(${cyc('d3,f3,a3', 'd3,f3,a3', 'bb2,d3,f3', 'ab2,d3,a3', 'd3,f3,a3', 'd3,g3,bb3', 'bb2,d3,f3', 'ab2,d3,a3', 'd3,f3,a3', 'd3,f3,bb3', 'g2,d3,bb3', 'a2,c#3,e3', 'bb2,d3,f3', 'ab2,c3,eb3', 'd3,d4', 'd3,d4')}).choir().vowel("o").lpf(1350).gain(0.15).room(0.4).hall(),
        note(${cyc('d2', 'd2', 'bb1', 'ab1', 'd2', 'g1', 'bb1', 'ab1', 'd2', 'bb1', 'g1', 'a1', 'bb1', 'ab1', 'd2', 'd2')}).ironbass().lpf(240).gain(0.26).hall()
      )`,
      theme: `note(${cyc(
        'd5@6 bb5@2', 'a5@4 ~@4', 'f5@2 e5@2 d5@4', 'ab4@2 a4@2 d5@4',
        'd5@6 bb5@2', 'a5@2 g5@2 f5@4', 'e5@2 f5@2 d5@4', 'a4@4 ab4@4',
        'd5@4 f5@4', 'e5@2 d5@2 c5@4', 'bb4@2 c5@2 d5@4', 'c#5@4 e5@4',
        'd5@3 bb5@1 a5@4', 'ab5@2 g5@2 f5@2 eb5@2', 'd5@8', 'd4@8')}).bell().gain(1.25).room(0.4).hall()`,
      pulse: `stack(
        note(${cyc(...rep(16, 'd1@2 ~@2 d1@2 ~@2'))}).hammer().lpf(500).gain(0.3).hall(),
        note(${cyc('d3@2 ~@6', '~@8', '~@8', '~@8', 'd3@2 ~@6', '~@8', '~@8', '~@8', 'd3@2 ~@6', '~@8', '~@8', '~@8', 'd3@2 ~@6', '~@8', '~@8', 'd3@2 ~@6')}).toll().lpf(900).gain(0.28).shaft(),
        s("brown").lpf(60).gain(0.1).attack(0.05).release(0.15).sustain(1).hall()
      )`,
      air: `stack(
        s("pink").bpf(sine.range(320, 800).slow(16)).bpq(1.2).gain(0.4).attack(0.1).release(0.2).sustain(1).hall(),
        note(${cyc('~@8', '~@8', '~@8', 'd5@2 ~@6', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8', '~@8', 'a5@2 ~@6', '~@8', '~@8', '~@4 d5@4', '~@8')}).s("triangle").fm(0.5).fmh(7.02).attack(0.35).release(1.5).vib(5.5).vibmod(0.18).hpf(700).gain(0.8).hall()
      )`,
    },
  },

  // --- STINGS ------------------------------------------------------------------------------
  {
    id: 'discovery', name: 'Discovery',
    desc: 'Uncanny reveal sting: tritone metallic bell shimmer over a low rising swell.',
    bpm: 60, beats: 4, bars: 1, phrase: 1, once: true,
    mix: { calm: { shimmer: 1, swell: 0.9 } },
    stems: {
      shimmer: `stack(
        note("[d6,a6]@4 [e6,bb6]@2 [a6,f7]@2 [ab6,a6]@2 ~@6").s("sine").fm(3).fmh(3.51).fmdecay(0.5).fmsustain(0).attack(0.001).decay(0.9).sustain(0).release(0.15).gain(0.32).room(0.25),
        note("[d6,ab6]@2 [a6,e7]@2 ~@12").s("sine").fm(2).fmh(2.76).fmdecay(0.3).fmsustain(0).attack(0.001).decay(0.4).sustain(0).gain(0.22).room(0.25)
      )`,
      swell: `stack(
        note("d3@8 ~@8").s("sawtooth").lpf(500).lpq(2).attack(0.8).release(1.4).sustain(0.9).gain(0.4).room(0.25),
        note("ab3@8 ~@8").s("sawtooth").lpf(700).lpq(1.5).attack(1.0).release(1.4).sustain(0.8).gain(0.2).room(0.25),
        note("d2@8 ~@8").s("sine").attack(0.6).release(1.5).sustain(0.9).gain(0.28).room(0.25)
      )`,
    },
  },
  {
    id: 'death', name: 'Death',
    desc: 'Death sting: falling distorted descent and heavy sub collapse settling to low D.',
    bpm: 60, beats: 4, bars: 2, phrase: 1, once: true,
    mix: { calm: { fall: 1, weight: 1 } },
    stems: {
      fall: `note(${cyc('a4@1 ab4@1 g4@1 f#4@1 f4@1 e4@1 eb4@1 d4@1 d2@2 ~@2', '~@8')}).s("sawtooth").lpf(1300).lpq(2).distort(1.2).attack(0.01).release(0.7).sustain(0.7).gain(0.5).room(0.2)`,
      weight: `stack(
        note(${cyc('d1@2 ~@6', '~@8')}).hammer().gain(0.8).hall(),
        note(${cyc('[d2,a2]@6 ~@2', '~@8')}).s("sawtooth").lpf(280).lpq(1.5).attack(0.1).release(2.2).sustain(0.8).gain(0.38).hall(),
        s(${cyc('brown@8', '~@8')}).lpf(60).gain(0.28).attack(0.05).release(1.4).sustain(1).hall()
      )`,
    },
  },
  {
    id: 'return', name: 'Return',
    desc: 'Return sting: an ascending glassy bell figure rising out of a soft dark swell.',
    bpm: 60, beats: 4, bars: 1, phrase: 1, once: true,
    mix: { calm: { glass: 1, riser: 0.75 } },
    stems: {
      glass: `note("d5@2 a5@2 d6@2 e6@2 a6@2 ~@6").s("sine").fm(2.5).fmh(3.51).fmdecay(0.5).fmsustain(0).attack(0.002).decay(1.4).sustain(0).release(0.25).gain(0.42).room(0.35).hall()`,
      riser: `stack(
        note("d3@6 ~@10").s("sawtooth").lpf(450).lpq(1.5).attack(0.7).release(1.2).sustain(0.85).gain(0.32).room(0.25),
        s("pink@6 ~@10").bpf(900).bpq(1.5).gain(0.12).attack(0.4).release(0.8).sustain(0.8).room(0.25)
      )`,
    },
  },
];
