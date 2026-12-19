// Ambient spots: dry, close one-shots the game scatters through the rooms.
// The game sets level, distance and pan per room, so these are close and mostly dry.
const pick = (v, a) => a[v % a.length];

export default [
  { id: 'settle', name: 'Settle', desc: 'A sheet of metal groans and settles on its stack with a soft plate ring.',
    len: 1.4, tail: 0.5, variants: 3,
    code: v => `stack(
      note("${['d3', 'c3', 'eb3'][v]}").s("sine").fm(3.2).fmh(2.76).fmdecay(0.5).fmsustain(0).attack(0.002).decay(0.9).sustain(0).lpf(1800).gain(0.45),
      note("${['a2', 'g2', 'bb2'][v]}").s("sawtooth").bpf(${[360, 300, 420][v]}).bpq(4).attack(0.08).decay(0.5).sustain(0).vib(${[5, 7, 4][v]}).vibmod(0.08).gain(0.3).late(${[0.05, 0.15, 0.1][v]}),
      s("crackle").density(0.3).hpf(1500).decay(0.3).sustain(0).gain(0.25).late(${[0.55, 0.45, 0.6][v]})
    ).close()` },
  { id: 'far_fall', name: 'Distant fall', desc: 'Something falls a long way down a shaft and lands far below, swallowed by the hall.',
    len: 1.8, tail: 1.0, variants: 3,
    code: v => `stack(
      s("crackle").density(${[0.3, 0.45, 0.25][v]}).hpf(900).lpf(1400).decay(1.6).sustain(0).gain(0.35),
      s("sbd").decay(0.4).pdecay(0.2).penv(18).lpf(${[700, 600, 800][v]}).gain(0.55).late(${[0.55, 0.65, 0.5][v]}),
      s("sbd").decay(0.35).pdecay(0.18).penv(16).lpf(900).gain(0.4).late(${[0.78, 0.85, 0.72][v]}),
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").lpf(500).penv(-7).pdecay(1.2).attack(0.4).decay(1.0).sustain(0).gain(0.25)
    ).shaft()` },
  { id: 'drip', name: 'Drip', desc: 'A single water drop hits sheet metal in a hollow space, with a small echo.',
    len: 0.55, tail: 0.35, variants: 3,
    code: v => `stack(
      note("${['a4', 'd5', 'f4'][v]}").s("sine").penv(9).pdecay(0.03).attack(0.001).decay(0.16).sustain(0).gain(0.6),
      s("white").bpf(${[2600, 3000, 2200][v]}).bpq(3).decay(0.04).sustain(0).gain(0.25).late(${[0.018, 0.012, 0.024][v]}),
      note("${['a4', 'd5', 'f4'][v]}").s("sine").penv(7).pdecay(0.03).attack(0.001).decay(0.14).sustain(0).gain(0.2).late(${[0.34, 0.38, 0.32][v]})
    ).close()` },
  { id: 'pan_clink', name: 'Pan clink', desc: 'A weigh pan touches its chain: two bright inharmonic pings, the second softer.',
    len: 1.0, tail: 0.4, variants: 3,
    code: v => `stack(
      note("${['a4', 'c5', 'd4'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.45).fmsustain(0).attack(0.001).decay(0.7).sustain(0).gain(0.55),
      note("${['eb5', 'f5', 'a4'][v]}").s("sine").fm(4.5).fmh(2.76).fmdecay(0.3).fmsustain(0).attack(0.001).decay(0.5).sustain(0).gain(0.35).late(${[0.25, 0.35, 0.2][v]})
    ).close()` },
  { id: 'sorter', name: 'Sorter', desc: 'A machine tries to tell voices apart: a hollow vowel hums, trips and shifts to another.',
    len: 1.5, tail: 0.5, variants: 3,
    code: v => `stack(
      note("${['d3', 'c3', 'eb3'][v]}").s("sawtooth").vowel("${['a', 'o', 'e'][v]}").lpf(1200).vib(3).vibmod(0.06).attack(0.15).decay(0.4).sustain(0.4).release(0.25).distort(0.8).gain(0.4),
      note("${['a2', 'g2', 'bb2'][v]}").s("sawtooth").vowel("${['o', 'u', 'a'][v]}").lpf(800).vib(4).vibmod(0.08).attack(0.2).decay(0.3).sustain(0.3).release(0.3).gain(0.28).late(0.4),
      note("${['d4', 'f4', 'eb4'][v]}").latch().gain(0.18).late(${[0.62, 0.7, 0.55][v]})
    ).close()` },
  { id: 'fall', name: 'Fall', desc: 'Loose metal falls through the shaft, scraping and clanging all the way down.',
    len: 2.0, tail: 0.8, variants: 3,
    code: v => `stack(
      s("crackle").density(${[0.5, 0.65, 0.4][v]}).hpf(${[1100, 900, 1300][v]}).decay(1.4).sustain(0).gain(0.4),
      note("${['d3', 'c3', 'eb3'][v]}").s("sawtooth").lpf(600).penv(-12).pdecay(1.5).attack(0.08).decay(1.6).sustain(0).distort(1.2).gain(0.35),
      s("sbd").decay(0.35).pdecay(0.15).penv(20).lpf(${[900, 750, 1000][v]}).gain(0.55).late(${[0.68, 0.78, 0.6][v]}),
      s("sbd").decay(0.22).pdecay(0.1).penv(22).lpf(1100).gain(0.35).late(${[0.86, 0.9, 0.82][v]})
    )` },
  { id: 'gust', name: 'Gust', desc: 'A long wind pushes through the shaft and rises in pitch as it passes.',
    len: 2.2, tail: 0.5, variants: 3,
    code: v => `stack(
      s("pink").bpf(${[350, 420, 300][v]}).bpq(1.3).bpenv(${[1.5, 2, 1.2][v]}).bpdecay(1.5).attack(0.8).decay(0.5).sustain(0.5).release(0.5).gain(0.5),
      s("white").bpf(${[1800, 2200, 1500][v]}).bpq(2).attack(0.7).decay(0.5).sustain(0.2).release(0.5).gain(0.15)
    )` },
  { id: 'lamp', name: 'Lamp', desc: 'A small lamp flickers: a warm hum swells and its contact ticks twice.',
    len: 0.5, tail: 0.3, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'a4'][v]}").s("triangle").lpf(1400).attack(0.02).decay(0.25).sustain(0.2).release(0.1).gain(0.35),
      note("${['d5', 'f5', 'eb5'][v]}").latch().gain(0.25).late(${[0.1, 0.14, 0.08][v]}),
      note("${['a4', 'c5', 'g4'][v]}").latch().gain(0.18).late(${[0.3, 0.34, 0.26][v]})
    ).close()` },
  { id: 'pylon', name: 'Pylon', desc: 'A far pylon sings in the open air: two thin tonal columns wavering over each other.',
    len: 2.0, tail: 1.0, variants: 3,
    code: v => `stack(
      note("${['d4', 'a3', 'f4'][v]}").s("sine").fm(1).fmh(2).attack(0.5).decay(0.5).sustain(0.6).release(0.8).vib(${[3, 2.4, 4][v]}).vibmod(0.05).lpf(2500).gain(0.3),
      s("pink").bpf(${[640, 520, 760][v]}).bpq(8).attack(0.4).decay(0.5).sustain(0.6).release(0.8).gain(0.35),
      note("${['a4', 'd4', 'c5'][v]}").s("sine").fm(1).fmh(2).attack(0.6).decay(0.4).sustain(0.4).release(0.8).vib(2.7).vibmod(0.04).lpf(2200).gain(0.18).late(0.25)
    ).shaft()` },
  { id: 'rail_tick', name: 'Rail tick', desc: 'A cooling rail contracts: two thin metallic ticks, then quiet.',
    len: 0.75, tail: 0.35, variants: 3,
    code: v => `stack(
      note("${['d5', 'f5', 'eb5'][v]}").s("sine").fm(4).fmh(3.51).fmdecay(0.06).fmsustain(0).decay(0.2).sustain(0).gain(0.5),
      note("${['a4', 'c5', 'g4'][v]}").s("sine").fm(4).fmh(3.51).fmdecay(0.05).fmsustain(0).decay(0.18).sustain(0).gain(0.35).late(${[0.36, 0.46, 0.3][v]})
    ).close()` },
  { id: 'pour', name: 'Pour', desc: 'A hopper empties somewhere below: granular scrap pours over a low rumble.',
    len: 2.4, tail: 0.6, variants: 3,
    code: v => `stack(
      s("crackle").density(${[0.65, 0.5, 0.8][v]}).hpf(${[1200, 900, 1500][v]}).bpf(2200).bpq(1.2).attack(0.15).decay(0.3).sustain(0.7).release(0.3).gain(0.45),
      s("brown").lpf(${[240, 200, 280][v]}).attack(0.2).decay(0.4).sustain(0.6).release(0.4).gain(0.4)
    )` },
  { id: 'chain', name: 'Chain', desc: 'A hanging chain sways and knocks its links together in a dry rattle.',
    len: 0.9, tail: 0.4, variants: 3,
    code: v => `stack(
      s("crackle").density(${[0.6, 0.8, 0.45][v]}).hpf(${[1400, 1100, 1700][v]}).comb(0.55).decay(${[0.55, 0.7, 0.45][v]}).sustain(0).gain(0.5),
      note("${['d4', 'a3', 'f4'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.08).fmsustain(0).decay(0.2).sustain(0).gain(0.25).late(${[0.22, 0.35, 0.15][v]})
    ).close()` },
  { id: 'creak', name: 'Creak', desc: 'Old iron hinges and sheet metal complain in a slow stick-slip creak.',
    len: 1.4, tail: 0.4, variants: 3,
    code: v => `stack(
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").bpf(${[480, 380, 560][v]}).bpq(5).penv(${[5, 7, 4][v]}).pdecay(${[0.9, 1.1, 0.75][v]}).attack(0.1).decay(0.3).sustain(0.55).release(0.2).vib(${[7, 9, 5][v]}).vibmod(0.12).gain(0.45),
      s("pink").bpf(900).bpq(3).attack(0.15).decay(0.4).sustain(0.4).release(0.2).gain(0.2)
    ).close()` },
  { id: 'knock_wall', name: 'Knock in wall', desc: 'Something knocks from inside the wall: two or three muffled hollow blows.',
    len: 1.4, tail: 0.5, variants: 3,
    code: v => `stack(
      s("sbd").decay(0.22).pdecay(0.1).penv(22).lpf(520).gain(0.6),
      s("sbd").decay(0.2).pdecay(0.09).penv(20).lpf(480).gain(0.5).late(${[0.28, 0.34, 0.24][v]}),
      s("sbd").decay(0.2).pdecay(0.09).penv(20).lpf(460).gain(${[0.42, 0, 0.38][v]}).late(${[0.5, 0.6, 0.46][v]}),
      note("${['d3', 'c3', 'eb3'][v]}").s("triangle").fm(2.2).fmh(2.76).fmdecay(0.06).fmsustain(0).decay(0.12).sustain(0).gain(0.25).late(0.02)
    ).close()` },
  { id: 'wet', name: 'Wet', desc: 'A wet squelch: soaked matter shifts with a soft downward blup and a trailing suck.',
    len: 0.6, tail: 0.3, variants: 3,
    code: v => `stack(
      s("white").bpf(${[650, 520, 800][v]}).bpq(4).attack(0.01).decay(0.18).sustain(0).gain(0.45),
      note("${['d3', 'c3', 'eb3'][v]}").s("sine").penv(-5).pdecay(0.08).attack(0.005).decay(0.2).sustain(0).gain(0.5),
      s("crackle").density(0.45).hpf(1000).decay(0.12).sustain(0).gain(0.25).late(0.04),
      s("white").bpf(${[820, 680, 950][v]}).bpq(4).attack(0.02).decay(0.15).sustain(0).gain(0.2).late(${[0.32, 0.36, 0.28][v]})
    ).close()` },
  { id: 'hammer_far', name: 'Far hammer', desc: 'A drop hammer lands far below, its iron ring softened by distance and echo.',
    len: 0.9, tail: 0.8, variants: 3,
    code: v => `stack(
      s("sbd").decay(0.35).pdecay(0.16).penv(24).lpf(${[800, 700, 900][v]}).gain(0.7),
      note("${['d3', 'c3', 'eb3'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.25).fmsustain(0).decay(0.4).sustain(0).lpf(1500).gain(0.4)
    ).shaft()` },
  { id: 'steam_vent', name: 'Steam vent', desc: 'A vent opens: a long pressurised hiss that fades as the line empties.',
    len: 1.6, tail: 0.6, variants: 3,
    code: v => `stack(
      s("white").bpf(${[2600, 3200, 2200][v]}).bpq(1.2).attack(${[0.02, 0.05, 0.15][v]}).decay(${[0.6, 0.8, 0.5][v]}).sustain(0.25).release(0.3).gain(0.5),
      s("pink").bpf(${[700, 850, 600][v]}).bpq(1.5).attack(0.04).decay(0.7).sustain(0.15).release(0.3).gain(0.25)
    )` },
  { id: 'ratchet', name: 'Ratchet', desc: 'A ratchet clacks tooth by tooth in a quick dry run of ticks.',
    len: 0.8, tail: 0.35, variants: 3,
    code: v => `stack(
      note("${['d5 f5 d5 f5 d5 f5 d5', 'a4 c5 a4 c5 a4 c5 a4 c5', 'f5 d5 f5 d5 f5 d5'][v]}").latch().gain(0.55),
      s("crackle").density(0.35).hpf(1500).decay(0.5).sustain(0).gain(0.25),
      note("${['d3', 'c3', 'a2'][v]}").s("triangle").lpf(700).attack(0.05).decay(0.3).sustain(0.1).release(0.1).gain(0.2)
    )` },
  { id: 'grind', name: 'Grind', desc: 'Gears grind against each other: a rough, wavering metal shriek with grit.',
    len: 1.4, tail: 0.5, variants: 3,
    code: v => `stack(
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").bpf(${[900, 750, 1100][v]}).bpq(5).attack(0.15).decay(0.3).sustain(0.6).release(0.25).vib(${[11, 14, 9][v]}).vibmod(0.12).distort(1.3).gain(0.45),
      s("crackle").density(0.6).hpf(1400).comb(0.6).attack(0.1).decay(0.2).sustain(0.6).release(0.2).gain(0.3)
    )` },
  { id: 'spark', name: 'Spark', desc: 'A contact arcs: a sharp high crack and a brief fizzing snap with a small after-spit.',
    len: 0.55, tail: 0.3, variants: 3,
    code: v => `stack(
      s("crackle").density(0.9).hpf(${[2400, 2800, 2000][v]}).decay(0.12).sustain(0).gain(0.5),
      note("${['d5', 'f5', 'a4'][v]}").s("square").ring(1).ringf(${[113, 149, 97][v]}).lpf(3000).decay(0.1).sustain(0).gain(0.35),
      s("white").hpf(3000).decay(0.05).sustain(0).gain(0.3).late(${[0.03, 0.05, 0.02][v]}),
      s("crackle").density(0.5).hpf(2200).decay(0.16).sustain(0).gain(0.22).late(${[0.3, 0.34, 0.26][v]})
    ).close()` },
  { id: 'exhale', name: 'Exhale', desc: 'A great bellows breathes out a long steam sigh, then a small iron knock.',
    len: 1.4, tail: 0.5, variants: 3,
    code: v => `stack(
      s("white").bpf(${[1800, 2200, 1500][v]}).bpq(1.3).attack(${[0.05, 0.1, 0.03][v]}).decay(0.6).sustain(0.15).release(0.3).gain(0.45),
      note("${['d4', 'f4', 'c4'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.1).fmsustain(0).decay(0.22).sustain(0).gain(0.35).late(${[0.82, 0.86, 0.78][v]})
    )` },
  { id: 'groan', name: 'Groan', desc: 'The structure strains: a low metal groan bends slowly downward under load.',
    len: 2.1, tail: 0.6, variants: 3,
    code: v => `stack(
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").bpf(${[420, 340, 500][v]}).bpq(5).penv(${[-6, -9, -4][v]}).pdecay(${[1.6, 1.8, 1.3][v]}).attack(0.3).decay(0.3).sustain(0.55).release(0.3).vib(${[4, 5.5, 3][v]}).vibmod(0.1).distort(1.2).gain(0.45),
      note("${['d1', 'c1', 'eb1'][v]}").s("sine").attack(0.4).decay(0.6).sustain(0.5).release(0.4).gain(0.35)
    ).close()` },
  { id: 'sluice', name: 'Sluice', desc: 'A sluice gate slams up and slurry rushes through in a wet rattling torrent.',
    len: 1.7, tail: 0.5, variants: 3,
    code: v => `stack(
      s("sbd").decay(0.35).pdecay(0.15).penv(26).lpf(${[1100, 900, 1300][v]}).gain(0.6),
      s("pink").bpf(${[950, 750, 1150][v]}).bpq(1.4).attack(0.12).decay(0.4).sustain(0.5).release(0.35).gain(0.42),
      s("crackle").density(0.55).hpf(1300).comb(0.5).attack(0.1).decay(0.4).sustain(0.3).release(0.25).gain(0.3)
    )` },
  { id: 'page', name: 'Page', desc: 'A dry folio page lifts and turns with a soft papery rustle.',
    len: 0.6, tail: 0.3, variants: 3,
    code: v => `stack(
      s("white").bpf(${[2600, 2200, 3000][v]}).bpq(1.5).attack(0.03).decay(0.12).sustain(0.05).release(0.15).gain(0.4),
      s("crackle").density(0.45).hpf(2400).decay(0.22).sustain(0).gain(0.3).late(${[0.08, 0.12, 0.05][v]})
    ).close()` },
  { id: 'inkdrip', name: 'Ink drip', desc: 'A heavy drop of ink falls into a pool with a thick low blup and a slow ripple.',
    len: 0.55, tail: 0.3, variants: 3,
    code: v => `stack(
      note("${['d3', 'c3', 'eb3'][v]}").s("sine").penv(7).pdecay(0.04).attack(0.002).decay(0.2).sustain(0).gain(0.6),
      s("white").bpf(${[620, 500, 720][v]}).bpq(3).decay(0.1).sustain(0).gain(0.3).late(${[0.02, 0.015, 0.025][v]}),
      note("${['d3', 'c3', 'eb3'][v]}").s("sine").penv(5).pdecay(0.03).attack(0.002).decay(0.15).sustain(0).gain(0.2).late(${[0.32, 0.36, 0.28][v]})
    ).close()` },
  { id: 'membrane', name: 'Membrane', desc: 'A living membrane swells and relaxes with a slow, dark breathing pulse.',
    len: 1.9, tail: 0.6, variants: 3,
    code: v => `stack(
      s("pink").bpf(${[300, 240, 380][v]}).bpq(6).bpenv(${[1.2, 1.5, 1][v]}).bpdecay(0.8).attack(0.6).decay(0.3).sustain(0.5).release(0.6).gain(0.4),
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").vowel("${['o', 'u', 'a'][v]}").lpf(600).attack(0.5).decay(0.3).sustain(0.5).release(0.5).gain(0.3)
    ).close()` },
  { id: 'stamp', name: 'Stamp', desc: 'A registry stamp comes down hard on paper: a thick thump, a wooden knock and a paper rustle.',
    len: 0.55, tail: 0.3, variants: 3,
    code: v => `stack(
      s("sbd").decay(0.34).pdecay(0.13).penv(24).lpf(${[1300, 1100, 1500][v]}).gain(0.6),
      note("${['d3', 'c3', 'eb3'][v]}").s("triangle").fm(2.4).fmh(2.76).fmdecay(0.09).fmsustain(0).decay(0.18).sustain(0).gain(0.35),
      s("white").bpf(2600).bpq(1.5).attack(0.01).decay(0.22).sustain(0).gain(0.22).late(0.08)
    ).close()` },
  { id: 'trolley', name: 'Trolley', desc: 'A trolley rumbles past on hanging rails: low wheels swelling, passing and fading.',
    len: 2.7, tail: 0.6, variants: 3,
    code: v => `stack(
      s("brown").lpf(${[240, 200, 290][v]}).attack(0.7).decay(0.3).sustain(0.5).release(0.7).gain(0.55),
      s("crackle").density(${[0.35, 0.45, 0.28][v]}).bpf(1600).bpq(2).attack(0.5).decay(0.4).sustain(0.4).release(0.5).gain(0.25),
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").lpf(160).attack(0.6).decay(0.4).sustain(0.5).release(0.6).gain(0.25)
    )` },
  { id: 'whisper', name: 'Whisper', desc: 'A sibilant whisper passes through the shelves and briefly finds a vowel.',
    len: 1.4, tail: 0.5, variants: 3,
    code: v => `stack(
      s("white").hpf(${[900, 1100, 750][v]}).vowel("${['i', 'e', 'a'][v]}").lpf(3500).attack(0.3).decay(0.3).sustain(0.5).release(0.4).gain(0.4),
      s("pink").bpf(${[1500, 1300, 1700][v]}).bpq(3).attack(0.35).decay(0.3).sustain(0.4).release(0.4).gain(0.2)
    ).close()` },
  { id: 'choir_far', name: 'Far choir', desc: 'Voices far off in the hall hold a slow open chord that swells and passes.',
    len: 2.2, tail: 1.0, variants: 3,
    code: v => `stack(
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").vowel("${['o', 'a', 'u'][v]}").lpf(1100).attack(0.7).decay(0.4).sustain(0.6).release(0.8).vib(4).vibmod(0.06).gain(0.4),
      note("${['a2', 'g2', 'bb2'][v]}").s("sawtooth").vowel("a").lpf(1200).attack(0.8).decay(0.4).sustain(0.5).release(0.8).vib(4.5).vibmod(0.05).gain(0.3).late(0.2)
    ).shaft()` },
];
