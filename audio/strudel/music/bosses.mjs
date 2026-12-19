// Boss music cues for JUMP · The Unending Works.
// 18 cues: each boss has its own motif, rhythm signature and sound world; phases escalate.
// Tonal centre D Phrygian with Ab/Bb for dread. Everything is synthesised from the shared prelude
// palette plus plain Strudel oscillators, noise and filters.

// --- small helpers ------------------------------------------------------------------------------
// A 16-bar (or n-bar) mini-notation slow-cat: each argument is one bar / one Strudel cycle.
const seqBars = (...bs) => `<${bs.map(b => `[${b}]`).join(' ')}>`;
const pad = (barsLen, b, fill = b) => Array.from({ length: barsLen }, (_, i) => (typeof fill === 'function' ? fill(i) : (b && i < b.length ? b[i] : fill)));
const repeat = (n, v) => Array.from({ length: n }, () => v);

// A dark distorted horn/brass voice used by the foundry bosses.
const HORN = `s("sawtooth").lpf(1150).lpq(3).lpenv(1.6).lpdecay(0.22).lpsustain(0.55).attack(0.045).decay(0.25).sustain(0.62).release(0.28).distort(1.4).vib(4.8).vibmod(0.14)`;

// -------------------------------------------------------------------------------------------------
// THE COUNTERWEIGHT (B6) — pit, huge swinging iron weight on chains.
// Pendulum in 3/4: heavy hammer on the downbeat, chain rattle at the middle, anvil on three.
// Shared motif: D->Bb / A->F / D Eb F / G Ab (the tritone swings at the top of the arc).
// -------------------------------------------------------------------------------------------------
const cwRoots = ['d2', 'd2', 'bb1', 'e2', 'd2', 'd2', 'ab1', 'a1', 'f2', 'g2', 'bb1', 'a1', 'bb1', 'g1', 'e2', 'a1'];
const cwChords = [
  'd3,a3,d4', 'd3,a3,d4', 'bb2,f3,bb3', 'e3,g3,bb3',
  'd3,a3,d4', 'd3,a3,d4', 'ab2,eb3,ab3', 'a2,e3,a3',
  'f2,c3,f3', 'g2,d3,g3', 'bb2,f3,bb3', 'a2,e3,a3',
  'bb2,f3,d4', 'g2,d3,bb3', 'e2,bb2,e3', 'a2,e3,a3',
];
const cw1Mel = [
  'd4@4 bb3@2', 'a3@2 f4@4', 'd4@3 eb4@1 f4@2', 'g4@2 ab4@4',
  'd4@4 bb3@2', 'a3@2 c4@2 f4@2', 'e4@2 d4@2 c4@2', 'd4@4 a3@2',
  'f4@4 e4@2', 'd4@2 bb4@4', 'a4@2 g4@2 f4@2', 'e4@2 eb4@2 d4@2',
  'ab4@2 g4@2 f4@2', 'e4@4 d4@2', 'c4@2 eb4@2 d4@2', 'a3@4 d4@2',
];
const cw2Mel = [
  'd4@2 bb3@1 d4@1 f4@1 a4@1', 'ab4@1 g4@1 f4@1 eb4@1 d4@1 c4@1',
  'f4@2 d4@1 f4@1 ab4@1 c5@1', 'bb4@1 a4@1 g4@1 f4@1 eb4@1 d4@1',
  'd4@2 bb3@1 d4@1 f4@1 a4@1', 'ab4@3 a4@1 bb4@1 a4@1 g4@1 f4@1',
  'ab4@1 c5@1 eb5@1 d5@1 c5@1 bb4@1', 'a4@2 ab4@1 g4@1 f4@1 eb4@1',
  'f4@2 ab4@1 c5@1 ab4@1 f4@1', 'g4@2 bb4@1 d5@1 bb4@1 g4@1',
  'ab4@2 c5@1 eb5@1 c5@1 ab4@1', 'a4@2 c5@1 eb5@1 c5@1 a4@1',
  'd5@1 bb4@1 d5@1 f5@1 eb5@1 d5@1', 'c5@1 bb4@1 ab4@1 g4@1 f4@1 eb4@1',
  'd4@2 bb3@1 a3@1 ab3@1 g3@1', 'a3@2 d4@1 d4@1 a4@1 d5@1',
];

const cw1 = {
  id: 'cw1', name: 'The Counterweight — Pendulum', desc: 'Slow 3/4 iron pendulum: dropped hammer, chain rattle, anvil on three; a dark horn call over a tritone-walking iron bass.',
  bpm: 114, beats: 3, bars: 16, phrase: 4,
  mix: {
    calm:   { weight: 0.72, iron: 0.42, call: 0.55, pit: 0.8 },
    alert:  { weight: 0.88, iron: 0.75, call: 0.82, pit: 0.9 },
    combat: { weight: 1,    iron: 1,    call: 1,    pit: 1 },
  },
  stems: {
    weight: `note(${JSON.stringify(seqBars(...cwRoots.map((r, i) =>
      i === 15 ? `${r}@4 d3@2` :
      i < 4 || (i >= 8 && i < 12) ? `${r}@3 ${r}@1 ${r}@2` : `${r}@2 ${r}@1 ${r}@1 ${r}@2`
    )))}).ironbass().gain(0.95).close()`,
    iron: `stack(
      note(${JSON.stringify(seqBars(...pad(16, null, i => i < 8 ? 'd1@4 ~@2' : (i % 2 ? 'd1@4 ~@2' : 'd1@4 d1@2'))))}).hammer().gain(0.85).close(),
      note(${JSON.stringify(seqBars(...pad(16, null, i => {
        const p = ['d5', 'g5', 'bb4', 'e5'][i % 4];
        return i < 8 ? `~@4 ${p}@2` : `${p}@2 ~@2 ${p}@2`;
      })))}).anvil().distort(1.2).gain(0.42).pan(-0.25).close(),
      note("~ ~ x x ~ ~").chain().gain(0.55).pan(0.3)
    ).hall()`,
    call: `note(${JSON.stringify(seqBars(...cw1Mel))}).${HORN}.gain(1.15).pan(-0.12).hall()`,
    pit: `stack(
      note(${JSON.stringify(seqBars(...cwChords))}).s("supersaw").unison(3).detune(0.18).lpf(520).lpq(2).attack(0.35).decay(0.3).sustain(0.7).release(0.5).gain(0.8).hall(),
      note("<d2 ~ ~ ~ ~ ~ ~ ~ ab2 ~ ~ ~ ~ ~ ~ ~>").toll().gain(0.7).shaft()
    )`,
  },
};

const cw2 = {
  id: 'cw2', name: 'The Counterweight — Broken Arc', desc: 'Phase 2 at 138 bpm: the pendulum call in driving eighths sequenced by thirds, over a six-pulse distorted iron ostinato, offbeat anvils, chains and rivet ticks.',
  bpm: 138, beats: 3, bars: 16, phrase: 4,
  mix: {
    calm:   { weight: 0.72, iron: 0.42, call: 0.55, pit: 0.75, rivets: 0.35 },
    alert:  { weight: 0.88, iron: 0.75, call: 0.82, pit: 0.88, rivets: 0.7 },
    combat: { weight: 1,    iron: 1,    call: 1,    pit: 1,    rivets: 1 },
  },
  stems: {
    weight: `note(${JSON.stringify(seqBars(...cwRoots.map((r, i) => i === 15 ? `${r} ${r} d2 d2 d3 d3` : `${r} ${r} ${r} ${r} ${r} ${r}`)))})
      .ironbass().distort(1.8).gain(1.0).close()`,
    iron: `stack(
      note(${JSON.stringify(seqBars(...pad(16, null, i => i < 8 ? (i % 2 ? 'd1@4 ~@2' : 'd1@4 ~@2') : (i % 2 ? 'd1@2 d1@2 ~@2' : 'd1@2 d1@4'))))}).hammer().distort(1.3).gain(0.85).close(),
      note(${JSON.stringify(seqBars(...pad(16, null, i => `~ ${['d5', 'g5', 'ab5', 'e5'][i % 4]} ~ ${['g5', 'bb5', 'a5', 'd5'][i % 4]} ~ ${['d5', 'g5', 'ab5', 'e5'][i % 4]}`)))})
        .anvil().distort(1.5).lpf(4200).gain(0.36).pan(0.3).close(),
      s("~ x ~ x ~ x").chain().gain(0.5).pan(-0.35)
    ).hall()`,
    call: `note(${JSON.stringify(seqBars(...cw2Mel))}).${HORN}.lpf(1350).distort(2.1).vib(6.2).vibmod(0.16).gain(1.1).pan(-0.1).hall()`,
    rivets: `note(${JSON.stringify(seqBars(...pad(16, null, i => i % 4 === 3
      ? 'c7 ~ c7 c7 ~ c7 ~ c7 c7 ~'
      : 'd7 c7 ~ c7 c7 ~ c7 c7 ~ c7 c7 ~')))}
      ).latch().decay(0.06).hpf(1400).lpf(4200).gain(4.0).pan("<0.45 -0.45>").delay(0.3).delaytime(0.16).delayfeedback(0.3)`,
    pit: `note(${JSON.stringify(seqBars(...cwChords))}).s("supersaw").unison(4).detune(0.28).lpf(680).lpq(3).attack(0.22).decay(0.25).sustain(0.75).release(0.4).distort(1.6).gain(0.7).hall()`,
  },
};

// --- shared transforms ---------------------------------------------------------------------------
const rotRight = (arr, k) => [...arr.slice(arr.length - (k % arr.length)), ...arr.slice(0, arr.length - (k % arr.length))];
const downOct = s => s.replace(/([a-g][#b]?)(\d)/g, (_, p, o) => p + (Number(o) - 1));
const upOct = s => s.replace(/([a-g][#b]?)(\d)/g, (_, p, o) => p + (Number(o) + 1));
const flatTokens = pat => Array.isArray(pat) ? pat.flatMap(flatTokens) : [pat];

// -------------------------------------------------------------------------------------------------
// THE REGISTRAR (C8) — vast choral hall; records, faces, scans. 5/4 (3 + 2).
// Motif: D Eb F Ab / G Ab G F Eb D — rises to the tritone and falls back. Choir, Registry clock
// ticks and stamps. Three phases: RECORD (measured), AUDIT (driving, octatonic), FINAL ENTRY
// (canon of the theme between horn and choir, distorted, overwhelming).
// -------------------------------------------------------------------------------------------------
const regChords1 = [
  'd3,a3,d4', 'g2,d3,bb3', 'a2,c3,eb3', 'd3,f3,a3',
  'd3,a3,d4', 'bb2,f3,bb3', 'eb3,bb3,eb4', 'd3,a3,d4',
  'd3,a3,f4', 'g2,d3,g3', 'a2,c3,f3', 'd3,f3,a3',
  'bb2,f3,d4', 'g2,d3,bb3', 'ab2,eb3,ab3', 'd3,a3,d4',
];
const regRoots1 = ['d2', 'g1', 'a1', 'd2', 'd2', 'bb1', 'eb2', 'd2', 'd2', 'g1', 'a1', 'd2', 'bb1', 'g1', 'ab1', 'd2'];
const reg1Mel = [
  'd4@4 eb4@1 f4@1 ab4@4', 'g4@2 ab4@1 g4@1 f4@2 eb4@2 d4@2',
  'a4@4 bb4@1 c5@1 eb5@4', 'd5@2 c5@1 bb4@1 a4@2 g4@2 f4@2',
  'd4@4 eb4@1 f4@1 ab4@4', 'g4@2 ab4@1 g4@1 f4@2 eb4@2 d4@2',
  'eb4@2 f4@2 g4@2 ab4@2 a4@2', 'f4@4 eb4@2 d4@4',
  'd5@4 eb5@1 f5@1 ab5@4', 'g5@2 ab5@1 g5@1 f5@2 eb5@2 d5@2',
  'a4@4 bb4@1 c5@1 eb5@4', 'd5@2 c5@1 bb4@1 a4@2 g4@2 f4@2',
  'f4@2 ab4@2 g4@2 f4@2 eb4@2', 'd4@4 eb4@2 f4@4',
  'ab4@3 a4@1 ab4@2 g4@2 f4@2', 'd4@10',
];
const regTicksA = 'd7 c7 d7 ~ c7 d7 c7 ~ d7 c7';
const regTicksB = 'd7 c7 ~ d7 c7 d7 ~ c7 d7 ~';
const regTicksC = 'd7 c7 d7 c7 ~ d7 c7 ~ d7 d7';
const reg1Ticks = Array.from({ length: 16 }, (_, i) => [regTicksA, regTicksA, regTicksB, regTicksA, regTicksC, regTicksA, regTicksB, regTicksA][i % 8]);
const regBellA = [
  '~ ~ d6 ~ ~ ~ ab6 ~ ~ ~', '~ ~ c6 ~ ~ ~ g6 ~ ~ ~', '~ ~ eb6 ~ ~ ~ a6 ~ ~ ~', '~ ~ d6 ~ ~ ~ f6 ~ ~ ~',
  '~ ~ d6 ~ ~ ~ ab6 ~ ~ ~', '~ ~ f6 ~ ~ ~ bb6 ~ ~ ~', '~ ~ g6 ~ ~ ~ eb6 ~ ~ ~', '~ ~ d6 ~ ~ ~ a6 ~ ~ ~',
  '~ ~ f6 ~ ~ ~ c7 ~ ~ ~', '~ ~ g6 ~ ~ ~ d7 ~ ~ ~', '~ ~ eb6 ~ ~ ~ bb6 ~ ~ ~', '~ ~ d6 ~ ~ ~ a6 ~ ~ ~',
  '~ ~ f6 ~ ~ ~ c7 ~ ~ ~', '~ ~ bb6 ~ ~ ~ f6 ~ ~ ~', '~ ~ ab6 ~ ~ ~ eb6 ~ ~ ~', '~ ~ d6 ~ ~ ~ a6 ~ ~ ~',
];
const reg1Wire = ['a5', 'a5', 'c6', 'a5', 'a5', 'd6', 'eb6', 'a5', 'f6', 'd6', 'f6', 'd6', 'a5', 'bb5', 'eb6', 'd6'];

const reg1 = {
  id: 'reg1', name: 'The Registrar — The Record', desc: 'Slow 5/4 Registry hall: measured ironbass 3+2 steps, a clerk clock and stamp on the 3+2, choir chords and a rising Phrygian-to-tritone choir theme over distant bell glints and wire.',
  bpm: 100, beats: 5, bars: 16, phrase: 4,
  mix: {
    calm:   { choir: 0.75, voice: 0.55, clock: 0.4, bass: 0.72, air: 0.75 },
    alert:  { choir: 0.9,  voice: 0.8,  clock: 0.72, bass: 0.88, air: 0.88 },
    combat: { choir: 1,    voice: 1,    clock: 1,    bass: 1,    air: 1 },
  },
  stems: {
    choir: `note(${JSON.stringify(seqBars(...regChords1))}).choir().lpf(1550).release(1.8).gain(0.85).hall()`,
    voice: `note(${JSON.stringify(seqBars(...reg1Mel))}).s("sawtooth").vowel("a").lpf(2000).lpq(2).attack(0.1).decay(0.2).sustain(0.72).release(0.5).vib(4.6).vibmod(0.13).distort(1.4).hall().gain(1.9).pan(-0.1)`,
    clock: `stack(
      note(${JSON.stringify(seqBars(...reg1Ticks))}).latch().decay(0.05).hpf(1300).lpf(6000).gain(1.1).pan(0.25).delay(0.2).delaytime(0.15).delayfeedback(0.3),
      note(${JSON.stringify(seqBars(...regRoots1.map(r => `${r}@6 ~@2 d1@2`)))}).piston().distort(1.5).gain(0.6),
      s(${JSON.stringify(seqBars(...repeat(16, 'white ~ ~ ~ ~ ~ ~ ~ white ~')))}).bpf(1900).bpq(2).attack(0.001).decay(0.11).sustain(0).gain(0.5).hall()
    )`,
    bass: `note(${JSON.stringify(seqBars(...regRoots1.map((r, i) => i < 8 ? `${r}@4 ${r}@2 ${r}@4` : `${r}@3 ${r}@1 ${r}@2 ${r}@4`)))}).ironbass().gain(0.72).close()`,
    air: `stack(
      note(${JSON.stringify(seqBars(...reg1Wire))}).wire().lpf(2600).gain(0.6).shaft().pan(0.2),
      note(${JSON.stringify(seqBars(...regBellA))}).bell().gain(0.65).hall().pan("<0.4 -0.4>")
    )`,
  },
};

// --- Registrar phase 2 (Audit) -------------------------------------------------------------------
const regChords2 = [
  'd3,f3,a3', 'ab2,eb3,ab3', 'b2,d3,f3', 'f3,a3,c4',
  'd3,f3,a3', 'eb3,g3,bb3', 'ab2,c3,eb3', 'd3,f3,a3',
  'f3,a3,c4', 'eb3,g3,bb3', 'b2,d3,f3', 'f3,ab3,b3',
  'd3,f3,a3', 'ab2,eb3,ab3', 'b2,d3,f3', 'd3,f3,ab3',
];
const regRoots2 = ['d2', 'ab1', 'b1', 'f1', 'd2', 'eb2', 'ab1', 'd2', 'f1', 'eb1', 'b1', 'f1', 'd2', 'ab1', 'b1', 'd2'];
const reg2Mel = [
  'd4@2 eb4@1 f4@1 ab4@2 a4@2 g4@2', 'f4@2 eb4@1 d4@1 c4@2 bb3@2 a3@2',
  'a4@2 bb4@1 c5@1 eb5@2 d5@2 c5@2', 'bb4@2 ab4@1 g4@1 f4@2 eb4@2 d4@2',
  'd4@2 eb4@1 f4@1 ab4@2 a4@2 bb4@2', 'c5@2 bb4@1 ab4@1 g4@2 f4@2 eb4@2',
  'ab4@2 g4@1 f4@1 eb4@2 d4@2 a3@2', 'd4@2 a3@1 d4@1 eb4@2 f4@2 ab4@2',
  'f4@2 g4@1 ab4@1 bb4@2 c5@2 bb4@2', 'ab4@2 g4@1 f4@1 eb4@2 d4@2 f4@2',
  'g4@2 a4@1 bb4@1 c5@2 d5@2 eb5@2', 'd5@2 c5@1 bb4@1 a4@2 g4@2 f4@2',
  'ab4@2 c5@1 eb5@1 ab5@2 a5@2 ab5@2', 'g5@2 f5@1 eb5@1 d5@2 c5@2 bb4@2',
  'ab4@2 g4@1 f4@1 eb4@2 d4@2 a3@2', 'd4@2 d4@1 eb4@1 f4@2 ab4@2 d4@2',
];
const reg2Ticks = Array.from({ length: 16 }, (_, i) => [regTicksC, regTicksA, regTicksB, regTicksA][i % 4]);
const reg2Anvils = Array.from({ length: 16 }, (_, i) => {
  const a = ['d5', 'g5', 'bb5', 'e5'][i % 4], b = ['g5', 'bb5', 'd6', 'a5'][i % 4];
  return `~ ~ ${a} ~ ${b} ~ ${a} ~ ${b} ~`;
});

const reg2 = {
  id: 'reg2', name: 'The Registrar — The Audit', desc: 'Phase 2 at 108 bpm: the Registry turns octatonic and driving — pulsing distorted ironbass in 3+2, doubled clock ticks, frequent stamps, grim saw-vowel line and pounding anvil.',
  bpm: 108, beats: 5, bars: 16, phrase: 4,
  mix: {
    calm:   { choir: 0.72, voice: 0.55, clock: 0.42, bass: 0.72, iron: 0.35 },
    alert:  { choir: 0.88, voice: 0.8,  clock: 0.75, bass: 0.88, iron: 0.72 },
    combat: { choir: 1,    voice: 1,    clock: 1,    bass: 1,    iron: 1 },
  },
  stems: {
    choir: `note(${JSON.stringify(seqBars(...regChords2))}).choir().lpf(1650).distort(1.3).release(1.4).gain(0.55).hall()`,
    voice: `note(${JSON.stringify(seqBars(...reg2Mel))}).s("sawtooth").lpf(1500).lpq(4).lpenv(1.2).lpdecay(0.2).lpsustain(0.5).attack(0.03).decay(0.2).sustain(0.66).release(0.25).distort(1.7).vib(5.2).vibmod(0.13).hall().gain(0.85).pan(-0.1)`,
    clock: `stack(
      note(${JSON.stringify(seqBars(...reg2Ticks))}).latch().decay(0.045).hpf(1300).lpf(6000).gain(1.6).pan(0.25).delay(0.18).delaytime(0.14).delayfeedback(0.28),
      note(${JSON.stringify(seqBars(...repeat(16, 'd7 c7 d7 c7 ~ d7 c7 ~ d7 c7')))}).latch().decay(0.04).hpf(1800).lpf(5200).gain(1.0).pan(-0.25),
      note(${JSON.stringify(seqBars(...repeat(16, 'd1@6 ~@4')))}).piston().distort(1.7).gain(0.8),
      note(${JSON.stringify(seqBars(...repeat(16, '~@4 d1@2 ~@4')))}).piston().distort(1.3).gain(0.55),
      s(${JSON.stringify(seqBars(...repeat(16, 'white ~ ~ ~ white ~ ~ ~ white ~')))}).bpf(1900).bpq(2).attack(0.001).decay(0.11).sustain(0).gain(0.65).hall()
    )`,
    bass: `note(${JSON.stringify(seqBars(...regRoots2.map(r => `${r} ${r} ~ ${r} ${r} ~ ${r} ${r} ~ ${r}`)))}).ironbass().distort(1.9).gain(0.85).close()`,
    iron: `stack(
      note(${JSON.stringify(seqBars(...reg2Anvils))}).anvil().distort(1.4).lpf(4500).gain(0.72).pan(0.28).hall(),
      note(${JSON.stringify(seqBars(...regRoots2.map((r, i) => `${r}@4 ~@6`)))}).hammer().distort(1.5).gain(0.9).close()
    )`,
  },
};

// --- Registrar phase 3 (Final Entry) -------------------------------------------------------------
const reg3Horn = [
  'd4@4 eb4@1 f4@1 ab4@4', 'g4@2 ab4@1 g4@1 f4@2 eb4@2 d4@2',
  'a4@4 bb4@1 c5@1 eb5@4', 'd5@2 c5@1 bb4@1 a4@2 g4@2 f4@2',
  'd4@3 eb4@1 f4@2 ab4@2 a4@2', 'bb4@2 a4@1 g4@1 f4@2 eb4@2 d4@2',
  'eb4@2 f4@2 g4@2 ab4@2 a4@2', 'bb4@4 ab4@2 g4@4',
  'f4@4 ab4@1 a4@1 c5@4', 'bb4@2 ab4@1 g4@1 f4@2 eb4@2 d4@2',
  'g4@4 a4@1 bb4@1 c5@4', 'd5@2 c5@1 bb4@1 a4@2 g4@2 f4@2',
  'ab4@3 a4@1 ab4@2 g4@2 f4@2', 'eb4@4 d4@2 c4@4',
  'd4@2 eb4@2 f4@2 ab4@2 a4@2', 'd4@10',
];
const reg3ChoirMel = rotRight(reg3Horn, 2).map(downOct);
const regChords3 = [
  'd3,a3,d4', 'g2,d3,bb3', 'a2,eb3,a3', 'd3,f3,a3',
  'd3,a3,f4', 'bb2,f3,d4', 'eb3,bb3,eb4', 'd3,a3,d4',
  'f3,a3,c4', 'bb2,f3,bb3', 'c3,g3,c4', 'd3,a3,d4',
  'ab2,eb3,ab3', 'f3,c4,f4', 'd3,eb3,a3', 'd3,a3,d4',
];
const regRoots3 = ['d2', 'g1', 'a1', 'd2', 'd2', 'bb1', 'eb2', 'd2', 'f1', 'bb1', 'c2', 'd2', 'ab1', 'f1', 'd1', 'd2'];
const reg3TickA = 'd7 ~ c7 d7 d7 ~ c7 d7 d7 ~ c7 d7 d7 ~ c7 d7 d7 ~ c7 d7';
const reg3TickB = 'd7 c7 d7 ~ c7 d7 d7 ~ c7 d7 ~ c7 d7 ~ d7 c7 d7 ~ c7 d7';
const reg3Ticks = Array.from({ length: 16 }, (_, i) => [reg3TickA, reg3TickB, reg3TickA, reg3TickB][i % 4]);
const reg3Boom = Array.from({ length: 16 }, (_, i) => i % 4 === 0 ? 'd1@4 ~@6' : '~@10');

const reg3 = {
  id: 'reg3', name: 'The Registrar — The Final Entry', desc: 'Phase 3 at 120 bpm: full canon — the dark horn states the Registry theme while a distorted choir answers two bars behind in the lower octave, over overwhelming 16th clock ticks, stamps, anvils and distorted bass.',
  bpm: 120, beats: 5, bars: 16, phrase: 4,
  mix: {
    calm:   { choir: 0.75, horn: 0.6, clock: 0.42, bass: 0.74, iron: 0.38 },
    alert:  { choir: 0.9,  horn: 0.82, clock: 0.74, bass: 0.9,  iron: 0.75 },
    combat: { choir: 1,    horn: 1,    clock: 1,    bass: 1,    iron: 1 },
  },
  stems: {
    choir: `stack(
      note(${JSON.stringify(seqBars(...regChords3))}).choir().lpf(1700).distort(1.5).release(1.2).gain(0.45).hall(),
      note(${JSON.stringify(seqBars(...reg3ChoirMel))}).s("sawtooth").vowel("a").lpf(1750).attack(0.055).decay(0.18).sustain(0.74).release(0.35).vib(5.4).vibmod(0.16).distort(1.4).hall().gain(0.55).pan(0.22)
    )`,
    horn: `note(${JSON.stringify(seqBars(...reg3Horn))}).${HORN}.lpf(1350).distort(1.9).vib(5.6).vibmod(0.15).gain(1.1).pan(-0.18).hall()`,
    clock: `stack(
      note(${JSON.stringify(seqBars(...reg3Ticks))}).latch().decay(0.04).hpf(1400).lpf(6000).gain(1.6).pan(0.28).delay(0.16).delaytime(0.125).delayfeedback(0.26),
      note(${JSON.stringify(seqBars(...repeat(16, 'd7 c7 d7 c7 ~ d7 c7 ~ d7 c7')))}).latch().decay(0.036).hpf(1900).lpf(5200).gain(1.0).pan(-0.26),
      note(${JSON.stringify(seqBars(...repeat(16, 'd1@6 ~@4')))}).piston().distort(1.8).gain(0.9),
      note(${JSON.stringify(seqBars(...repeat(16, '~@4 d1@2 ~@4')))}).piston().distort(1.4).gain(0.6),
      s(${JSON.stringify(seqBars(...repeat(16, 'white ~ ~ ~ white ~ ~ ~ white ~')))}).bpf(1900).bpq(2).attack(0.001).decay(0.11).sustain(0).gain(0.65).hall()
    )`,
    bass: `note(${JSON.stringify(seqBars(...regRoots3.map(r => `${r}@2 ${r}@1 ${r}@1 ${r}@2 ${r}@1 ${r}@1 ${r}@2`)))}).ironbass().distort(2.2).lpf(300).gain(0.9).close()`,
    iron: `stack(
      note(${JSON.stringify(seqBars(...repeat(16, '~ ~ d5 ~ g5 ~ d5 ~ g5 ~')))}).anvil().distort(1.6).lpf(4500).gain(0.75).pan(0.28).hall(),
      note(${JSON.stringify(seqBars(...reg3Boom))}).hammer().distort(1.8).gain(0.9).close(),
      s(${JSON.stringify(seqBars(...repeat(16, '~ x x ~ x x ~ x x ~')))}).chain().gain(0.8).pan(-0.3)
    )`,
  },
};

// -------------------------------------------------------------------------------------------------
// THE CLERK (C9) — cramped copy room off the Registry. Smaller, twitchier cousin: same Registry
// choir/clock/stamp colour, dry and close, different motif: a stuttering fifth D-Eb-D / D-F-D.
// 4/4, nervous staccato eighths, latches, clipping stamps and copying clocks.
// -------------------------------------------------------------------------------------------------
const CLERKLEAD = `s("square").lpf(1900).lpq(3).attack(0.004).decay(0.11).sustain(0.25).release(0.07).distort(1.2).vib(6).vibmod(0.09)`;
const clerkMel = [
  'd5 d5 eb5 d5 ~ d5 c5 d5', 'd5 f5 eb5 d5 ~ c5 bb4 a4',
  'f5 f5 g5 f5 ~ eb5 d5 c5', 'a4 bb4 c5 d5 eb5 d5 c5 d5',
  'd5 eb5 f5 eb5 d5 c5 bb4 a4', 'bb4 c5 d5 c5 bb4 a4 g4 a4',
  'ab4 a4 bb4 a4 g4 f4 eb4 d4', 'd5 ~ eb5 d5 ~ d5 c5 d5',
  'f5 f5 g5 a5 ~ g5 f5 eb5', 'd5 d5 eb5 d5 ~ f5 d5 c5',
  'bb4 bb4 c5 d5 ~ c5 bb4 a4', 'g4 a4 bb4 c5 d5 eb5 f5 d5',
  'ab5 ab5 g5 f5 ~ eb5 d5 c5', 'd5 eb5 d5 c5 bb4 a4 bb4 c5',
  'd5 d5 eb5 d5 ~ d5 c5 bb4', 'a4 bb4 a4 g4 f4 eb4 d4 ~',
];
const clerkRoots = ['d2', 'd2', 'f2', 'a1', 'd2', 'bb1', 'd2', 'd2', 'f2', 'd2', 'bb1', 'g1', 'ab1', 'd2', 'd2', 'd2'];
const clerkChords = [
  'd3,a3,d4', 'bb2,f3,bb3', 'f3,a3,c4', 'a2,c3,eb3',
  'd3,a3,d4', 'bb2,f3,bb3', 'g2,d3,bb3', 'd3,a3,d4',
  'f3,a3,c4', 'd3,a3,d4', 'bb2,f3,bb3', 'g2,d3,bb3',
  'ab2,eb3,ab3', 'd3,f3,a3', 'bb2,f3,bb3', 'd3,a3,d4',
];
const clerkStampA = 'd1 ~ d1 d1 ~ d1 ~ d1';
const clerkStampB = 'd1 ~ d1 ~ d1 d1 ~ d1';
const clerkLatchA = 'd7 ~ d7 d7 ~ d7 d7 ~ d7 ~ d7 d7 ~ d7 d7 ~';
const clerkLatchB = 'd7 d7 ~ d7 ~ d7 d7 ~ d7 d7 ~ d7 ~ d7 ~ d7';
const clerkTickA = 'c6 d6 c6 ~ c6 d6 ~ c6';
const clerkTickB = 'c6 d6 c6 d6 ~ c6 d6 c6';
const clerkStamp1 = Array.from({ length: 16 }, (_, i) => (i % 2 ? clerkStampB : clerkStampA));
const clerkLatch1 = Array.from({ length: 16 }, (_, i) => (i % 4 === 3 ? clerkLatchB : clerkLatchA));
const clerkTick1 = Array.from({ length: 16 }, (_, i) => (i % 4 === 3 ? clerkTickB : clerkTickA));
const clerkBell1 = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 'a6' : (i % 4 === 2 ? 'd7' : '~')));
const clerk2Stutter = Array.from({ length: 16 }, (_, i) => (i % 4 === 3
  ? 'd6 ~ d6 d6 ~ d6 d6 ~ d6 ~ d6 d6 ~ d6 d6 ~'
  : 'd6 ~ d6 ~ d6 d6 ~ d6 d6 ~ d6 ~ d6 d6 ~'));
const clerk2Stamp = Array.from({ length: 16 }, () => 'd1 ~ d1 ~ d1 ~ d1 d1');
const clerk2Noise = clerkLatch1.map(s => s.replaceAll('d7', 'white'));
const clerk2Tick = Array.from({ length: 16 }, (_, i) => (i % 4 === 3 ? clerkTickB : clerkTickA).concat(' ' + (i % 2 ? 'c6 d6' : 'c6 c6')));
const clerk2Bell = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 'a6' : (i % 4 === 2 ? 'eb7' : '~')));
const clerk1 = {
  id: 'clerk1', name: 'The Clerk — First Copy', desc: 'Cramped dry 4/4 copy room: twitchy nasal square-staccato melody over clipped bass, stuttering Registry stamps, 16th latch ticks and a thin nasal choir pad.',
  bpm: 128, beats: 4, bars: 16, phrase: 4,
  mix: {
    calm:   { theme: 0.55, stamp: 0.42, tick: 0.4, bass: 0.62, choir: 0.55 },
    alert:  { theme: 0.8,  stamp: 0.74, tick: 0.72, bass: 0.84, choir: 0.8 },
    combat: { theme: 1,    stamp: 1,    tick: 1,    bass: 1,    choir: 1 },
  },
  stems: {
    theme: `note(${JSON.stringify(seqBars(...clerkMel))}).${CLERKLEAD}.gain(0.9).pan(-0.15).delay(0.18).delaytime(0.117).delayfeedback(0.24).close()`,
    stamp: `stack(
      note(${JSON.stringify(seqBars(...clerkStamp1))}).piston().distort(1.4).lpf(1900).gain(0.55).close(),
      note(${JSON.stringify(seqBars(...clerkLatch1))}).latch().decay(0.04).hpf(1500).lpf(6200).gain(0.7).pan(0.2).delay(0.14).delaytime(0.09).delayfeedback(0.25),
      s("white ~ ~ ~ ~ ~ ~ ~").bpf(2300).bpq(2).attack(0.001).decay(0.09).sustain(0).gain(0.3).close()
    )`,
    tick: `stack(
      note(${JSON.stringify(seqBars(...clerkTick1))}).latch().decay(0.05).hpf(1400).lpf(5600).gain(1.8).pan(-0.3).delay(0.28).delaytime(0.117).delayfeedback(0.4),
      note(${JSON.stringify(seqBars(...clerkBell1))}).bell().gain(0.55).hall()
    )`,
    bass: `note(${JSON.stringify(seqBars(...clerkRoots.map(r => `${r} ${r} ~ ${r} ${r} ~ ${r} ${r}`)))}).ironbass().lpf(300).lpenv(2).lpdecay(0.1).lpsustain(0.2).decay(0.16).sustain(0.25).release(0.08).distort(1.7).gain(0.72).close()`,
    choir: `note(${JSON.stringify(seqBars(...clerkChords))}).s("sawtooth").vowel("e").lpf(1300).attack(0.06).decay(0.2).sustain(0.72).release(0.25).vib(4.8).vibmod(0.08).gain(0.55).close()`,
  },
};

const clerk2 = {
  id: 'clerk2', name: 'The Clerk — Stamping Frenzy', desc: 'Phase 2 at 152 bpm: the copy room erupts — distorting nasal staccato with 16th stutter ticks, frantic piston stamps, denser latches, churning clipped bass and detuned harsh choir.',
  bpm: 152, beats: 4, bars: 16, phrase: 4,
  mix: {
    calm:   { theme: 0.55, stamp: 0.45, tick: 0.42, bass: 0.64, choir: 0.55 },
    alert:  { theme: 0.8,  stamp: 0.76, tick: 0.74, bass: 0.85, choir: 0.8 },
    combat: { theme: 1,    stamp: 1,    tick: 1,    bass: 1,    choir: 1 },
  },
  stems: {
    theme: `stack(
      note(${JSON.stringify(seqBars(...clerkMel))}).${CLERKLEAD}.lpf(2300).distort(2.0).vib(7.4).vibmod(0.13).gain(0.95).pan(-0.15).delay(0.18).delaytime(0.098).delayfeedback(0.28).close(),
      note(${JSON.stringify(seqBars(...clerk2Stutter))}).latch().decay(0.04).hpf(1800).lpf(5200).gain(1.5).pan(0.3).close()
    )`,
    stamp: `stack(
      note(${JSON.stringify(seqBars(...clerk2Stamp))}).piston().distort(1.9).lpf(1700).gain(0.7).close(),
      note(${JSON.stringify(seqBars(...clerkLatch1))}).latch().decay(0.04).hpf(1600).lpf(6400).gain(0.7).pan(0.2).delay(0.14).delaytime(0.075).delayfeedback(0.28),
      s(${JSON.stringify(seqBars(...clerk2Noise))}).bpf(2400).bpq(2).attack(0.001).decay(0.08).sustain(0).gain(0.3).close()
    )`,
    tick: `stack(
      note(${JSON.stringify(seqBars(...clerk2Tick))}).latch().decay(0.04).hpf(1500).lpf(5600).gain(2.2).pan(-0.3).delay(0.22).delaytime(0.098).delayfeedback(0.36),
      note(${JSON.stringify(seqBars(...clerk2Bell))}).bell().detune(35).gain(0.6).hall()
    )`,
    bass: `note(${JSON.stringify(seqBars(...clerkRoots.map(r => `${r} ${r} ${r} ~ ${r} ${r} ~ ${r} ${r}`)))}).ironbass().lpf(260).lpenv(2.4).lpdecay(0.09).lpsustain(0.2).decay(0.14).sustain(0.24).release(0.08).distort(2.2).gain(0.78).close()`,
    choir: `note(${JSON.stringify(seqBars(...clerkChords))}).s("sawtooth").vowel("e").lpf(1450).attack(0.045).decay(0.18).sustain(0.72).release(0.22).vib(5.2).vibmod(0.1).distort(1.6).detune(25).gain(0.26).close()`,
  },
};

// -------------------------------------------------------------------------------------------------
// THE WEIGHMASTER (A13) — bare stone weighing hall; coal, scale pans. Lopsided 7 (beats: 7,
// 3+2+2), bpm 168 / 196. Motif: D-Bb-C-Ab-A / G-F-Eb-D-C-D in 7, balanced wrong.
// Signature: sheet-metal pan clinks, chain, coal rumble and dropped hammer, hollow scale lead.
// -------------------------------------------------------------------------------------------------
const SCALELEAD = `s("pulse").pw(0.4).lpf(1400).lpq(2).attack(0.03).decay(0.2).sustain(0.55).release(0.25).vib(4.2).vibmod(0.1).distort(1.2)`;
const CLINK = `s("sine").fm(4.5).fmh(3.51).fmdecay(0.12).fmsustain(0).attack(0.001).decay(0.28).sustain(0).release(0.05)`;
const weighRoots = ['d2', 'd2', 'bb1', 'eb2', 'd2', 'd2', 'f2', 'ab1', 'f2', 'd2', 'bb1', 'a1', 'd2', 'g1', 'eb2', 'a1'];
const weighChords = [
  'd3,a3,d4', 'd3,f3,a3', 'bb2,f3,bb3', 'eb3,g3,bb3',
  'd3,a3,d4', 'd3,f3,a3', 'f3,a3,c4', 'ab2,eb3,ab3',
  'f3,a3,c4', 'd3,a3,d4', 'bb2,f3,bb3', 'a2,c3,eb3',
  'd3,a3,d4', 'g2,d3,bb3', 'eb3,g3,bb3', 'a2,c3,eb3',
];
const weigh1Mel = [
  'd4@4 bb3@2 c4@2 ab4@4 a4@2', 'g4@2 f4@2 eb4@2 d4@4 c4@2 d4@2',
  'bb4@4 a4@2 g4@2 ab4@4 f4@2', 'eb4@4 d4@2 c4@2 bb3@4 a3@2',
  'd4@4 bb3@2 c4@2 ab4@4 bb4@2', 'a4@2 g4@2 f4@2 eb4@2 d4@2 c4@2 d4@2',
  'f4@4 g4@2 ab4@2 a4@4 bb4@2', 'ab4@2 g4@2 f4@2 eb4@2 d4@4 a3@2',
  'f4@4 g4@2 ab4@2 bb4@4 a4@2', 'ab4@2 g4@2 f4@2 eb4@2 d4@4 c4@2',
  'bb3@4 d4@2 f4@2 ab4@4 bb4@2', 'a4@2 ab4@2 g4@2 f4@2 eb4@4 d4@2',
  'd5@4 bb4@2 c5@2 ab4@4 a4@2', 'g4@2 f4@2 eb4@2 d4@2 c4@2 d4@4',
  'eb4@4 d4@2 c4@2 bb3@4 ab3@2', 'a3@2 bb3@2 a3@2 g3@2 f3@4 d4@2',
];
const weigh2Mel = [...weigh1Mel.slice(8), ...weigh1Mel.slice(0, 8)];
const weighPitches = ['c6', 'g5', 'eb6', 'd6', 'ab5', 'g5', 'c6', 'bb5'];
const clinkPatterns = (hits) => Array.from({ length: 16 }, (_, i) => {
  const slots = Array(14).fill('~');
  hits.forEach((pos, k) => { slots[pos] = weighPitches[(i + k * 3) % weighPitches.length]; });
  return slots.join(' ');
});
const weighClinks1 = clinkPatterns([3, 5, 9, 11]);
const weighClinks2 = clinkPatterns([1, 3, 5, 7, 8, 10, 12]);
const weighChain = (poss) => Array.from({ length: 16 }, (_, i) => {
  const slots = Array(14).fill('~');
  for (const p of poss) slots[(p + (i % 2)) % 14] = 'c4';
  return slots.join(' ');
});
const weighChain1 = weighChain([2, 6, 9, 13]);
const weighChain2 = weighChain([0, 2, 4, 6, 7, 9, 11, 13]);
const weighTick = Array.from({ length: 16 }, (_, i) => i % 2
  ? '~ d7 ~ c7 ~ ~ d7 ~ ~ c7 ~ ~ d7 ~'
  : '~ ~ d7 ~ c7 ~ ~ d7 ~ ~ c7 ~ ~ d7');

const weigh1 = {
  id: 'weigh1', name: 'The Weighmaster — The Inclined Scale', desc: 'Lopsided 7 at 168 bpm: hitching pulse-horn theme in 3+2+2 over sheet-metal pan clinks and chains, dropping hammer and coal rumble, hollow bass and a dark pad.',
  bpm: 168, beats: 7, bars: 16, phrase: 4,
  mix: {
    calm:   { theme: 0.6, pans: 0.45, coal: 0.55, bass: 0.64, air: 0.8 },
    alert:  { theme: 0.84, pans: 0.78, coal: 0.82, bass: 0.85, air: 0.9 },
    combat: { theme: 1,    pans: 1,    coal: 1,    bass: 1,    air: 1 },
  },
  stems: {
    theme: `note(${JSON.stringify(seqBars(...weigh1Mel))}).${SCALELEAD}.gain(0.95).pan(-0.12).hall()`,
    pans: `stack(
      note(${JSON.stringify(seqBars(...weighClinks1))}).${CLINK}.detune(15).gain(2.6).pan(0.3).hall().delay(0.2).delaytime(0.18).delayfeedback(0.3),
      note(${JSON.stringify(seqBars(...weighChain1))}).chain().gain(1.6).pan(-0.3).close()
    )`,
    coal: `stack(
      s("brown").lpf(130).lpq(2).attack(0.35).decay(0.2).sustain(0.85).release(0.4).gain(0.55),
      s("pink").bpf(260).bpq(1.6).attack(0.4).decay(0.2).sustain(0.7).release(0.5).gain(0.3),
      note(${JSON.stringify(seqBars(...weighRoots.map((r, i) => i < 8 ? `${r}@4 ~@3 ${r}@4 ~@3` : `${r}@3 ~@1 ${r}@3 ~@2 ${r}@3 ~@2`)))}).hammer().distort(1.5).lpf(1800).gain(0.8).close(),
      s("white ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~").steam().gain(0.5)
    )`,
    bass: `note(${JSON.stringify(seqBars(...weighRoots.map((r, i) => i < 8 ? `${r}@4 ${r}@2 ${r}@2 ${r}@2 ${r}@4` : `${r}@3 ${r}@1 ${r}@2 ${r}@2 ${r}@2 ${r}@4`)))}).ironbass().gain(0.78).close()`,
    air: `stack(
      note(${JSON.stringify(seqBars(...weighChords))}).s("supersaw").unison(3).detune(0.2).lpf(520).lpq(2).attack(0.4).decay(0.25).sustain(0.72).release(0.5).gain(0.78).hall(),
      note(${JSON.stringify(seqBars(...['d5', 'a5', 'bb5', 'eb5', 'd5', 'f5', 'c6', 'ab5', 'f5', 'd5', 'bb5', 'a5', 'd5', 'g5', 'eb5', 'c5']))}).wire().lpf(2500).gain(0.65).shaft().pan(0.25)
    )`,
  },
};

const weigh2 = {
  id: 'weigh2', name: 'The Weighmaster — Overbalance', desc: 'Phase 2 at 196 bpm: the 7-beat motif reordered and driven by a distorted scale horn, detuned 16th pan clinks, denser chains, doubled coal-hammer drops, churning bass and a warning latch.',
  bpm: 196, beats: 7, bars: 16, phrase: 4,
  mix: {
    calm:   { theme: 0.6, pans: 0.45, coal: 0.55, bass: 0.66, air: 0.75 },
    alert:  { theme: 0.84, pans: 0.78, coal: 0.82, bass: 0.86, air: 0.86 },
    combat: { theme: 1,    pans: 1,    coal: 1,    bass: 1,    air: 1 },
  },
  stems: {
    theme: `note(${JSON.stringify(seqBars(...weigh2Mel))}).${SCALELEAD}.lpf(1800).distort(2.0).vib(5.6).vibmod(0.14).gain(0.95).pan(-0.12).hall()`,
    pans: `stack(
      note(${JSON.stringify(seqBars(...weighClinks2))}).${CLINK}.detune(38).gain(2.8).pan(0.3).hall().delay(0.2).delaytime(0.153).delayfeedback(0.32),
      note(${JSON.stringify(seqBars(...weighChain2))}).chain().gain(1.7).pan(-0.3).close(),
      note(${JSON.stringify(seqBars(...weighTick))}).latch().decay(0.06).hpf(1500).lpf(6000).gain(6.0).pan(0.35).delay(0.25).delaytime(0.153).delayfeedback(0.35)
    )`,
    coal: `stack(
      s("brown").lpf(150).lpq(2.4).attack(0.3).decay(0.2).sustain(0.85).release(0.35).distort(1.2).gain(0.6),
      s("pink").bpf(310).bpq(1.8).attack(0.35).decay(0.2).sustain(0.7).release(0.4).gain(0.32),
      note(${JSON.stringify(seqBars(...weighRoots.map(r => `${r}@4 ${r}@2 ${r}@4 ${r}@4`)))}).hammer().distort(1.9).lpf(2000).gain(0.85).close(),
      s("white ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ white").steam().gain(0.55)
    )`,
    bass: `note(${JSON.stringify(seqBars(...weighRoots.map(r => `${r}@2 ${r}@2 ${r}@2 ${r}@2 ${r}@2 ${r}@2 ${r}@2`)))}).ironbass().lpf(280).distort(2.0).gain(0.8).close()`,
    air: `note(${JSON.stringify(seqBars(...weighChords))}).s("supersaw").unison(4).detune(0.32).lpf(700).lpq(3).attack(0.22).decay(0.22).sustain(0.75).release(0.35).distort(1.5).gain(0.78).hall()`,
  },
};

// -------------------------------------------------------------------------------------------------
// THE MATRON (B13) — mending loft; needles, spools, a cradle. Twisted lullaby in 3/4 on reed organ
// and music-box bells: D Eb F D / Bb C D ... climbing to Ab. Phase 2 is a sewing-machine frenzy.
// -------------------------------------------------------------------------------------------------
const matMel = [
  'd5@2 eb5@1 f5@2 d5@1', 'bb4@2 c5@1 d5@3', 'a4@2 bb4@1 c5@2 a4@1', 'f4@2 g4@1 ab4@3',
  'd5@2 eb5@1 f5@2 a5@1', 'g5@2 f5@1 eb5@3', 'd5@2 c5@1 bb4@2 ab4@1', 'a4@2 g4@1 f4@3',
  'f5@2 g5@1 a5@2 f5@1', 'eb5@2 d5@1 c5@3', 'bb4@2 c5@1 d5@2 eb5@1', 'd5@2 c5@1 a4@3',
  'bb4@2 d5@1 f5@2 ab5@1', 'g5@2 f5@1 eb5@3', 'd5@2 eb5@1 f5@2 ab5@1', 'a5@1 g5@1 f5@1 eb5@1 d5@2',
];
const matChords = [
  'd3,a3,d4', 'bb2,f3,bb3', 'f3,a3,c4', 'ab2,eb3,ab3',
  'd3,a3,d4', 'g2,d3,bb3', 'bb2,f3,bb3', 'd3,f3,a3',
  'f3,a3,c4', 'c3,g3,c4', 'bb2,f3,bb3', 'a2,c3,eb3',
  'g2,d3,bb3', 'c3,g3,c4', 'ab2,eb3,ab3', 'd3,a3,d4',
];
const matRoots = ['d2', 'bb1', 'f2', 'ab1', 'd2', 'g1', 'bb1', 'd2', 'f2', 'c2', 'bb1', 'a1', 'g1', 'c2', 'ab1', 'd2'];
const matFifths = { d2: 'a2', bb1: 'f2', f2: 'c3', ab1: 'eb2', g1: 'd2', c2: 'g2', a1: 'e2' };
const matBells = Array.from({ length: 16 }, (_, i) => i % 2 === 0 ? 'd6 ~ ~ ~ c7 ~ ~ ~' : '~ a6 ~ ~ ~ eb6 ~ ~');
const matNeedle1 = Array.from({ length: 16 }, (_, i) => i % 2
  ? 'd7 ~ c7 d7 ~ c7 d7 ~ c7 d7 ~ c7'
  : 'd7 ~ c7 ~ d7 c7 d7 ~ c7 ~ d7 c7');
const matNeedle2 = Array.from({ length: 16 }, (_, i) => i % 4 === 3
  ? 'd7 c7 d7 c7 d7 c7 d7 c7 d7 c7 d7 c7 d7 c7 d7 c7 d7 c7 d7 c7 d7 c7 d7 c7'
  : 'd7 c7 ~ d7 d7 c7 d7 ~ c7 d7 d7 c7 ~ d7 c7 d7 d7 c7 d7 ~ c7 d7 d7 c7');

const matron1 = {
  id: 'matron1', name: 'The Matron — Cradle Song', desc: 'Twisted 3/4 lullaby at 78 bpm: reed-organ chords, a music-box bell theme doubled by reed, ticking needle and spool with far bells, and a swaying root-fifth bass.',
  bpm: 78, beats: 3, bars: 16, phrase: 4,
  mix: {
    calm:   { organ: 0.72, lullaby: 0.58, needle: 0.38, bass: 0.66, bell: 0.6 },
    alert:  { organ: 0.88, lullaby: 0.82, needle: 0.72, bass: 0.86, bell: 0.82 },
    combat: { organ: 1,    lullaby: 1,    needle: 1,    bass: 1,    bell: 1 },
  },
  stems: {
    organ: `note(${JSON.stringify(seqBars(...matChords))}).reed().lpf(1250).gain(0.68).hall()`,
    lullaby: `stack(
      note(${JSON.stringify(seqBars(...matMel))}).s("sine").fm(3).fmh(3.51).fmdecay(0.9).fmsustain(0.05).attack(0.002).decay(1.2).sustain(0.06).release(0.4).gain(0.8).hall().delay(0.24).delaytime(0.29).delayfeedback(0.36).pan(-0.15),
      note(${JSON.stringify(seqBars(...matMel))}).reed().lpf(1450).gain(0.3).hall().pan(0.15)
    )`,
    needle: `stack(
      note(${JSON.stringify(seqBars(...matNeedle1))}).latch().decay(0.045).hpf(1500).lpf(6000).gain(1.8).pan(0.3).delay(0.3).delaytime(0.385).delayfeedback(0.42),
      note(${JSON.stringify(seqBars(...repeat(16, '~ c6 ~ ~ c6 ~')))}).chain().gain(0.9).pan(-0.3).close(),
      note(${JSON.stringify(seqBars(...repeat(16, '~ ~ c6 ~ ~ c6')))}).chain().gain(0.6).pan(-0.1).close()
    )`,
    bass: `note(${JSON.stringify(seqBars(...matRoots.map(r => `${r}@4 ${matFifths[r]}@2`)))}).ironbass().lpf(260).attack(0.02).decay(0.25).sustain(0.55).release(0.25).gain(0.64).close()`,
    bell: `note(${JSON.stringify(seqBars(...matBells))}).bell().lpf(3600).gain(1.0).shaft().pan("<0.35 -0.35>")`,
  },
};

const matron2 = {
  id: 'matron2', name: 'The Matron — The Machine Stitches', desc: 'Phase 2 at 126 bpm: the same lullaby over a sewing-machine frenzy of 16th needle ticks, clattering treadle motor, detuned distorted reed organ and warped music box.',
  bpm: 126, beats: 3, bars: 16, phrase: 4,
  mix: {
    calm:   { organ: 0.72, lullaby: 0.58, needle: 0.42, bass: 0.68, motor: 0.55 },
    alert:  { organ: 0.88, lullaby: 0.82, needle: 0.76, bass: 0.86, motor: 0.8 },
    combat: { organ: 1,    lullaby: 1,    needle: 1,    bass: 1,    motor: 1 },
  },
  stems: {
    organ: `note(${JSON.stringify(seqBars(...matChords))}).reed().lpf(1500).distort(1.6).detune(28).gain(0.6).hall()`,
    lullaby: `stack(
      note(${JSON.stringify(seqBars(...matMel))}).s("sine").fm(3).fmh(3.51).fmdecay(0.9).fmsustain(0.05).attack(0.002).decay(0.75).sustain(0.06).release(0.3).distort(1.5).detune(32).vib(7).vibmod(0.16).gain(0.85).hall().delay(0.2).delaytime(0.18).delayfeedback(0.34).pan(-0.15),
      note(${JSON.stringify(seqBars(...matMel))}).reed().lpf(1650).distort(1.4).gain(0.34).hall().pan(0.15)
    )`,
    needle: `stack(
      note(${JSON.stringify(seqBars(...matNeedle2))}).latch().decay(0.04).hpf(1600).lpf(6200).gain(2.6).pan(0.3).delay(0.25).delaytime(0.238).delayfeedback(0.45),
      note(${JSON.stringify(seqBars(...matNeedle1))}).latch().decay(0.04).hpf(2200).lpf(5600).gain(1.4).pan(-0.25).delay(0.2).delaytime(0.119).delayfeedback(0.3),
      note(${JSON.stringify(seqBars(...repeat(16, '~ c7 ~ ~ ~ c7')))}).chain().gain(1.0).pan(-0.35).close()
    )`,
    bass: `note(${JSON.stringify(seqBars(...matRoots.map(r => `${r}@2 ${r}@2 ${matFifths[r]}@2`)))}).ironbass().lpf(300).lpenv(2.2).distort(2.0).decay(0.25).sustain(0.55).release(0.18).gain(0.75).close()`,
    motor: `stack(
      note(${JSON.stringify(seqBars(...matRoots))}).s("sawtooth").lpf(260).lpq(3).tremolo(14).tremolodepth(0.72).attack(0.05).decay(0.1).sustain(0.8).release(0.2).distort(1.3).gain(0.55).close(),
      note(${JSON.stringify(seqBars(...repeat(16, 'd1 ~ d1 ~ d1 ~')))}).piston().distort(1.5).lpf(1600).gain(0.75).close()
    )`,
  },
};

// -------------------------------------------------------------------------------------------------
// THE ABBESS (C13) — Bell Chapel under the Registrar Hall. Bells and tolls; an iron hymn on reed
// organ and choir. 4/4, 80 / 112 bpm. Hymn: D A Bb A / F G A Bb / A C D C ... climbing to Ab.
// Phase 2 detunes the bells and turns the hymn violent.
// -------------------------------------------------------------------------------------------------
const abbessHymn = [
  'd4@4 a4@1 bb4@1 a4@2', 'f4@4 g4@1 a4@1 bb4@2', 'a4@4 c5@1 d5@1 c5@2', 'bb4@2 a4@2 g4@2 a4@2',
  'd5@4 c5@1 bb4@1 a4@2', 'g4@4 f4@1 eb4@1 f4@2', 'g4@2 a4@2 bb4@2 c5@2', 'ab4@4 g4@2 f4@2',
  'f4@4 a4@1 c5@1 ab4@2', 'g4@4 bb4@1 d5@1 bb4@2', 'c5@4 bb4@2 ab4@2', 'f4@2 g4@2 a4@2 bb4@2',
  'd5@2 c5@2 bb4@2 a4@2', 'g4@2 f4@2 eb4@2 d4@2', 'c4@2 eb4@2 g4@2 c5@2', 'a4@2 g4@2 f4@2 d4@2',
];
const abbessChords = [
  'd3,a3,d4', 'bb2,f3,bb3', 'f3,a3,c4', 'g2,d3,bb3',
  'd3,a3,f4', 'g2,d3,bb3', 'g2,d3,bb3', 'ab2,eb3,ab3',
  'f3,a3,c4', 'g2,d3,bb3', 'c3,g3,c4', 'bb2,f3,bb3',
  'd3,a3,d4', 'g2,d3,bb3', 'c3,g3,c4', 'd3,a3,d4',
];
const abbessRoots = ['d2', 'bb1', 'f2', 'g1', 'd2', 'g1', 'g1', 'ab1', 'f2', 'g1', 'c2', 'bb1', 'd2', 'g1', 'c2', 'd2'];
const abbessBells = [
  'd6 ~ a6 ~ ~ f6 ~ ~', 'g6 ~ bb6 ~ a6 ~ f6 ~', 'c7 ~ a6 ~ f6 ~ a6 ~', 'g6 ~ d6 ~ bb5 ~ g5 ~',
  'f6 ~ d6 ~ a5 ~ d6 ~', 'bb6 ~ g6 ~ d6 ~ g6 ~', 'd6 ~ g6 ~ bb6 ~ d6 ~', 'eb6 ~ ab6 ~ c6 ~ eb6 ~',
  'a6 ~ c7 ~ f6 ~ a6 ~', 'g6 ~ d6 ~ bb5 ~ d6 ~', 'c7 ~ g6 ~ eb6 ~ g6 ~', 'bb6 ~ f6 ~ d6 ~ f6 ~',
  'd7 ~ a6 ~ f6 ~ d6 ~', 'bb6 ~ g6 ~ d6 ~ g6 ~', 'c7 ~ g6 ~ eb6 ~ g6 ~', 'd6 ~ a6 ~ d6 ~ a6 ~',
];
const abbessTolls1 = Array.from({ length: 16 }, (_, i) => i % 2 === 0 ? abbessRoots[i] : '~');
const abbessAnv = Array.from({ length: 16 }, (_, i) => ['~ g5 ~ d5 ~ ~ g5 ~', '~ ~ d5 ~ ~ g5 ~ d5', '~ ab5 ~ d5 ~ ~ g5 ~', '~ ~ eb5 ~ ~ d5 ~ g5'][i % 4]);
const abbessBass1 = abbessRoots.map((r, i) => i % 4 === 2 ? `${r}@4 ${r}@2 ${r}@2` : `${r}@8`);

const abbess1 = {
  id: 'abbess1', name: 'The Abbess — Iron Hymn', desc: 'Solemn 4/4 chapel at 80 bpm: tolling cast-iron bells and glassy bell arpeggios, a reed-organ chorale under a chord-changing D Phrygian choir hymn, low pedal bass and sparse hammer/anvil.',
  bpm: 80, beats: 4, bars: 16, phrase: 4,
  mix: {
    calm:   { bells: 0.62, organ: 0.68, hymn: 0.55, bass: 0.68, iron: 0.38 },
    alert:  { bells: 0.84, organ: 0.86, hymn: 0.8,  bass: 0.86, iron: 0.72 },
    combat: { bells: 1,    organ: 1,    hymn: 1,    bass: 1,    iron: 1 },
  },
  stems: {
    bells: `stack(
      note(${JSON.stringify(seqBars(...abbessTolls1))}).toll().lpf(2800).gain(1.1).shaft(),
      note(${JSON.stringify(seqBars(...abbessBells))}).bell().lpf(4200).gain(1.0).hall().pan("<0.3 -0.3>")
    )`,
    organ: `note(${JSON.stringify(seqBars(...abbessChords))}).reed().lpf(1150).vib(3.4).vibmod(0.07).gain(0.85).hall()`,
    hymn: `note(${JSON.stringify(seqBars(...abbessHymn))}).s("sawtooth").vowel("o").lpf(1750).attack(0.12).decay(0.25).sustain(0.74).release(0.45).vib(4.4).vibmod(0.12).gain(1.25).hall().pan(-0.1)`,
    bass: `note(${JSON.stringify(seqBars(...abbessBass1))}).ironbass().lpf(250).attack(0.03).decay(0.3).sustain(0.85).release(0.35).gain(0.62).close()`,
    iron: `stack(
      note(${JSON.stringify(seqBars(...abbessRoots.map(r => `${r}@2 ~@6`)))}).hammer().distort(1.5).lpf(1700).gain(0.55).hall(),
      note(${JSON.stringify(seqBars(...abbessAnv))}).anvil().distort(1.3).lpf(4200).gain(0.4).pan(0.28).hall(),
      note(${JSON.stringify(seqBars(...Array.from({ length: 16 }, (_, i) => i % 4 === 0 ? 'd1@2 ~@6' : '~@8')))}).hammer().distort(1.8).gain(0.6).close()
    )`,
  },
};

const abbess2 = {
  id: 'abbess2', name: 'The Abbess — The Bells Detune', desc: 'Phase 2 at 112 bpm: the chapel turns violent — detuned clanging bells and tolls, distorted reed organ, harsh saw-vowel hymn, driving distorted ironbass and hammering anvils.',
  bpm: 112, beats: 4, bars: 16, phrase: 4,
  mix: {
    calm:   { bells: 0.62, organ: 0.68, hymn: 0.55, bass: 0.68, iron: 0.4 },
    alert:  { bells: 0.84, organ: 0.86, hymn: 0.8,  bass: 0.86, iron: 0.75 },
    combat: { bells: 1,    organ: 1,    hymn: 1,    bass: 1,    iron: 1 },
  },
  stems: {
    bells: `stack(
      note(${JSON.stringify(seqBars(...abbessTolls1))}).toll().detune(55).lpf(3400).distort(1.3).gain(1.0).shaft(),
      note(${JSON.stringify(seqBars(...abbessBells))}).bell().detune(48).vib(6.2).vibmod(0.2).gain(1.0).hall().pan("<0.35 -0.35>")
    )`,
    organ: `note(${JSON.stringify(seqBars(...abbessChords))}).reed().lpf(1550).distort(1.9).detune(25).vib(4.8).vibmod(0.12).gain(0.55).hall()`,
    hymn: `note(${JSON.stringify(seqBars(...abbessHymn))}).s("sawtooth").vowel("a").lpf(1900).attack(0.055).decay(0.2).sustain(0.74).release(0.3).vib(6).vibmod(0.17).distort(1.9).detune(18).gain(2.8).hall().pan(-0.1)`,
    bass: `note(${JSON.stringify(seqBars(...abbessRoots.map(r => `${r} ${r} ~ ${r} ${r} ~ ${r} ${r}`)))}).ironbass().lpf(290).lpenv(2.1).distort(2.1).gain(0.82).close()`,
    iron: `stack(
      note(${JSON.stringify(seqBars(...repeat(16, 'd1 ~ d1 ~ d1 ~ d1 ~')))}).hammer().distort(1.9).lpf(1800).gain(0.72).close(),
      note(${JSON.stringify(seqBars(...abbessAnv))}).anvil().distort(1.6).lpf(4500).detune(30).gain(0.45).pan(0.28).hall(),
      s(${JSON.stringify(seqBars(...repeat(16, '~ ~ c4 ~ ~ c4 ~ c4')))}).chain().gain(0.5).pan(-0.3)
    )`,
  },
};

// -------------------------------------------------------------------------------------------------
// THE VESPER REGENT — moth/hive regent. Ring-modulated swarms, glassy bells and high sine glass;
// three phases over one sinuous motif (D Eb F Ab A F Eb D ... climbing to Ab5):
//   vesper1 SILK (104 bpm): buzzing swarm, silk triangle-FM lead, dark hive pad.
//   vesper2 GLASS (116 bpm): brittle glassy bells multiply, sine-glass pad replaces the dark pad.
//   vesper3 CORONATION (96 bpm): regal terrible march — fanfare horn, tolls, stomping hammer,
//            ratchet/chain snare, crown bells and choir, with the hive swarm still droning.
// -------------------------------------------------------------------------------------------------
const vesperMel = [
  'd4@2 eb4@1 f4@1 ab4@2 a4@1 g4@1', 'f4@1 eb4@1 d4@2 c4@1 bb3@1 a3@2',
  'd4@1 f4@1 ab4@1 a4@1 bb4@1 ab4@1 g4@1 eb4@1', 'd4@2 f4@1 g4@1 a4@2 ab4@2',
  'd5@2 c5@1 bb4@1 ab4@2 a4@1 g4@1', 'f4@1 g4@1 ab4@1 a4@1 bb4@2 a4@2',
  'c5@1 bb4@1 ab4@1 g4@1 f4@2 eb4@2', 'd4@2 eb4@1 d4@1 c4@2 d4@2',
  'f4@2 ab4@1 a4@1 c5@2 bb4@2', 'ab4@1 g4@1 f4@2 eb4@1 d4@1 c4@2',
  'bb4@2 d5@1 f5@1 eb5@2 d5@2', 'c5@1 bb4@1 ab4@1 g4@1 f4@2 a4@2',
  'ab5@2 g5@1 f5@1 eb5@2 d5@2', 'c5@1 d5@1 eb5@1 f5@1 ab5@2 a5@2',
  'g5@1 f5@1 eb5@1 d5@1 c5@2 a4@2', 'ab4@2 g4@2 f4@2 d4@2',
];
const vesperRoots = ['d2', 'd2', 'd2', 'd2', 'd2', 'f2', 'c2', 'd2', 'f2', 'd2', 'bb1', 'f2', 'ab1', 'f2', 'c2', 'd2'];
const vesperChords = [
  'd3,a3,d4', 'd3,a3,d4', 'd3,f3,ab3', 'd3,f3,a3',
  'd3,a3,f4', 'f3,a3,c4', 'c3,g3,c4', 'd3,f3,a3',
  'f3,ab3,c4', 'd3,f3,a3', 'bb2,f3,d4', 'f3,a3,c4',
  'ab2,eb3,ab3', 'f3,a3,c4', 'c3,g3,c4', 'd3,a3,d4',
];
const highScale = ['d6', 'eb6', 'f6', 'g6', 'ab6', 'a6', 'bb6', 'c7'];
const bellArp = (density, trans) => Array.from({ length: 16 }, (_, i) => {
  const slots = Array(8).fill('~');
  const pos = density === 6 ? [0, 1, 3, 4, 6, 7] : [0, 2, 4, 6];
  pos.forEach((p, k) => { slots[p] = highScale[(i * 2 + k * 2 + trans) % highScale.length]; });
  return slots.join(' ');
});
const vGlass1 = bellArp(4, 0);
const vGlass2 = bellArp(6, 1);
const vGlass3 = bellArp(4, 2);
const vSwarmNote = ['d5', 'a5', 'd5', 'ab5', 'd5', 'f5', 'c6', 'd5', 'f5', 'd5', 'bb5', 'f5', 'ab5', 'f5', 'c6', 'd5'];
const vSwarm1 = vSwarmNote.map(n => `${n} ${n} eb5 ${n} ${n} ab5 ${n} ${n}`);
const vSwarm2 = vSwarmNote.map(n => `${upOct(n)} ${n} ~ ${n} ${upOct(n)} ~ ${n} ${n}`);
const vSwarm3 = Array.from({ length: 16 }, (_, i) => { const n = ['d5', 'a5', 'ab5', 'f5'][i % 4]; return `${n} ${n} ${n} eb5 ${n} ${n} ${n} ab5`; });
const vPad1 = ['d5', 'a5', 'd5', 'ab5', 'd5', 'a5', 'g5', 'd5', 'a5', 'f5', 'bb5', 'f5', 'ab5', 'a5', 'g5', 'd5'];
const vPad2 = ['d6', 'a6', 'd6', 'ab6', 'd6', 'a6', 'g6', 'd6', 'a6', 'f6', 'bb6', 'f6', 'ab6', 'a6', 'g6', 'd6'];

const vesper1 = {
  id: 'vesper1', name: 'The Vesper Regent — Silk', desc: 'Phase 1 at 104 bpm: sinuous silk triangle-FM lead over a buzzing ring-modulated saw swarm, glassy bell arpeggios, high wire glass and a dark unison hive pad with lurching bass.',
  bpm: 104, beats: 4, bars: 16, phrase: 4,
  mix: {
    calm:   { swarm: 0.55, glass: 0.55, theme: 0.6, bass: 0.66, hive: 0.78 },
    alert:  { swarm: 0.82, glass: 0.82, theme: 0.84, bass: 0.86, hive: 0.9 },
    combat: { swarm: 1,    glass: 1,    theme: 1,    bass: 1,    hive: 1 },
  },
  stems: {
    swarm: `note(${JSON.stringify(seqBars(...vSwarm1))}).s("sawtooth").ring(1).ringf(83).lpf(2600).lpq(2).attack(0.05).decay(0.15).sustain(0.55).release(0.25).vib(9).vibmod(0.25).distort(1.2).gain(0.9).pan(0.3).delay(0.3).delaytime(0.288).delayfeedback(0.38)`,
    glass: `stack(
      note(${JSON.stringify(seqBars(...vGlass1))}).bell().lpf(4200).gain(1.0).hall().pan("<0.35 -0.35>"),
      note(${JSON.stringify(seqBars(...vPad1))}).wire().lpf(2800).gain(0.7).shaft().pan(-0.2)
    )`,
    theme: `stack(
      note(${JSON.stringify(seqBars(...vesperMel))}).s("triangle").fm(1.5).fmh(7.02).lpf(2400).lpq(2).attack(0.03).decay(0.2).sustain(0.62).release(0.35).vib(5.5).vibmod(0.16).gain(1.25).pan(-0.12).delay(0.24).delaytime(0.288).delayfeedback(0.32).hall(),
      note(${JSON.stringify(seqBars(...vesperMel))}).reed().lpf(1300).gain(0.3).hall()
    )`,
    bass: `note(${JSON.stringify(seqBars(...vesperRoots.map(r => `${r} ~ ${r} ${r} ~ ${r} ~ ${r}`)))}).ironbass().gain(0.7).close()`,
    hive: `note(${JSON.stringify(seqBars(...vesperChords))}).s("supersaw").unison(4).detune(0.3).lpf(480).lpq(2).attack(0.5).decay(0.25).sustain(0.75).release(0.7).gain(0.9).hall()`,
  },
};

const vesper2 = {
  id: 'vesper2', name: 'The Vesper Regent — Glass', desc: 'Phase 2 at 116 bpm: glass takes over — brittle dense bell arpeggios and high sine-glass pad, a raised sharpened swarm, glass-edged lead with echo, tighter bass and trembling high harmony.',
  bpm: 116, beats: 4, bars: 16, phrase: 4,
  mix: {
    calm:   { swarm: 0.55, glass: 0.6, theme: 0.58, bass: 0.68, hive: 0.75 },
    alert:  { swarm: 0.82, glass: 0.85, theme: 0.84, bass: 0.86, hive: 0.88 },
    combat: { swarm: 1,    glass: 1,    theme: 1,    bass: 1,    hive: 1 },
  },
  stems: {
    swarm: `note(${JSON.stringify(seqBars(...vSwarm2))}).s("sawtooth").ring(1).ringf(131).ring(1).lpf(3000).lpq(3).attack(0.04).decay(0.12).sustain(0.55).release(0.2).vib(10.5).vibmod(0.28).distort(1.3).gain(0.95).pan(0.3).delay(0.28).delaytime(0.215).delayfeedback(0.4)`,
    glass: `stack(
      note(${JSON.stringify(seqBars(...vGlass2))}).bell().lpf(4800).vib(6).vibmod(0.12).gain(1.6).hall().pan("<0.4 -0.4>"),
      note(${JSON.stringify(seqBars(...vPad2))}).s("sine").fm(2).fmh(7.02).lpf(3600).attack(0.18).decay(0.25).sustain(0.7).release(0.9).gain(0.8).shaft().pan(-0.22)
    )`,
    theme: `stack(
      note(${JSON.stringify(seqBars(...vesperMel))}).s("triangle").fm(2.5).fmh(7.02).lpf(3200).lpq(3).attack(0.02).decay(0.16).sustain(0.58).release(0.3).vib(6.4).vibmod(0.18).gain(1.5).pan(-0.12).delay(0.22).delaytime(0.215).delayfeedback(0.36).hall(),
      note(${JSON.stringify(seqBars(...vesperMel.map(upOct)))}).s("sine").fm(3).fmh(3.51).fmdecay(0.5).fmsustain(0).attack(0.004).decay(0.5).sustain(0).gain(0.5).hall()
    )`,
    bass: `note(${JSON.stringify(seqBars(...vesperRoots.map(r => `${r} ${r} ~ ${r} ${r} ~ ${r} ${r}`)))}).ironbass().lpf(290).lpenv(2.2).distort(1.8).gain(0.65).close()`,
    hive: `note(${JSON.stringify(seqBars(...vesperChords))}).s("sine").fm(1.5).fmh(3.51).lpf(3000).attack(0.2).decay(0.25).sustain(0.72).release(0.8).tremolo(6).tremolodepth(0.3).gain(0.9).hall()`,
  },
};

// --- Vesper phase 3 (Coronation march) ----------------------------------------------------------
const v3Fanfare = [
  'd4@3 eb4@1 f4@2 ab4@2', 'a4@3 g4@1 f4@2 eb4@2',
  'd4@2 f4@1 ab4@1 a4@2 bb4@2', 'c5@2 bb4@2 a4@2 ab4@2',
  'g4@3 f4@1 eb4@2 d4@2', 'c4@2 d4@2 eb4@2 f4@2',
  'g4@2 ab4@2 a4@2 bb4@2', 'a4@2 g4@2 f4@2 d4@2',
  'd5@3 c5@1 bb4@2 ab4@2', 'a4@3 g4@1 f4@2 eb4@2',
  'd5@2 f5@1 ab5@1 a5@2 bb5@2', 'c6@2 bb5@2 a5@2 ab5@2',
  'g5@2 f5@2 eb5@2 d5@2', 'c5@2 d5@2 eb5@2 f5@2',
  'ab5@3 g5@1 f5@2 eb5@2', 'd5@4 ab4@2 d5@2',
];
const v3Chords = [
  'd3,a3,d4', 'd3,f3,a3', 'd3,ab3,d4', 'f3,a3,c4',
  'g2,d3,bb3', 'c3,g3,c4', 'bb2,f3,bb3', 'd3,a3,d4',
  'd3,a3,f4', 'f3,a3,c4', 'bb2,f3,d4', 'f3,ab3,c4',
  'g2,d3,bb3', 'c3,g3,c4', 'ab2,eb3,ab3', 'd3,a3,d4',
];
const v3Roots = ['d2', 'd2', 'd2', 'f2', 'g1', 'c2', 'bb1', 'd2', 'd2', 'f2', 'bb1', 'f2', 'g1', 'c2', 'ab1', 'd2'];

const vesper3 = {
  id: 'vesper3', name: 'The Vesper Regent — Coronation', desc: 'Phase 3 at 96 bpm: a regal, terrible coronation march — distorted fanfare horn states the hive motif, glassy crown bells and choir, stomping hammer and chain snare, tolling iron and the swarm droning in 16ths.',
  bpm: 96, beats: 4, bars: 16, phrase: 4,
  mix: {
    calm:   { swarm: 0.5, crown: 0.6, fanfare: 0.6, bass: 0.68, march: 0.4 },
    alert:  { swarm: 0.78, crown: 0.84, fanfare: 0.84, bass: 0.86, march: 0.75 },
    combat: { swarm: 1,    crown: 1,    fanfare: 1,    bass: 1,    march: 1 },
  },
  stems: {
    swarm: `note(${JSON.stringify(seqBars(...vSwarm3))}).s("sawtooth").ring(1).ringf(111).lpf(2400).lpq(2).attack(0.05).decay(0.12).sustain(0.5).release(0.2).vib(8).vibmod(0.22).distort(1.4).gain(1.0).pan(0.32).delay(0.25).delaytime(0.312).delayfeedback(0.35)`,
    crown: `stack(
      note(${JSON.stringify(seqBars(...vGlass3))}).bell().lpf(4200).gain(1.0).hall().pan("<0.35 -0.35>"),
      note(${JSON.stringify(seqBars(...v3Chords))}).choir().lpf(1700).gain(0.8).hall()
    )`,
    fanfare: `note(${JSON.stringify(seqBars(...v3Fanfare))}).${HORN}.lpf(1400).distort(1.8).vib(4.8).vibmod(0.12).gain(1.0).pan(-0.1).hall()`,
    bass: `note(${JSON.stringify(seqBars(...v3Roots.map(r => `${r}@4 ~@2 ${r}@2`)))}).ironbass().lpf(270).lpenv(2.3).distort(2.0).gain(0.9).close()`,
    march: `stack(
      note(${JSON.stringify(seqBars(...v3Roots.map(r => `${r}@4 ~@2 ${r}@2`)))}).hammer().distort(1.7).lpf(1800).gain(0.72).close(),
      note(${JSON.stringify(seqBars(...repeat(16, '~ d5 ~ g5 ~ d5 ~ g5')))}).anvil().distort(1.4).lpf(4300).gain(0.38).pan(0.3).hall(),
      note(${JSON.stringify(seqBars(...repeat(16, '~ c4 ~ c4 ~ c4 ~ c4')))}).chain().gain(0.62).pan(-0.32).close(),
      note(${JSON.stringify(seqBars(...Array.from({ length: 16 }, (_, i) => i % 2 === 0 ? v3Roots[i] : '~')))}).toll().gain(0.55).shaft()
    )`,
  },
};

// -------------------------------------------------------------------------------------------------
// THE SCRIVENER (B15) — scriptorium; pages, ink, quills. 4/4, 108 bpm / 124 bpm.
// Motif: a written, counting line (D F Eb D C / Bb C D Eb D ...). Signature: scratching quill
// noise 16ths, ledger counting ticks and book thuds, whispered vowel breaths, fast bowed-wire lead
// over a smeared ink bass. Phase 2 "the blot": smeared, detuned by slow vibrato wobble, heavier.
// -------------------------------------------------------------------------------------------------
const scrivMel = [
  'd4@2 f4@1 eb4@1 d4@2 c4@2', 'bb3@2 c4@1 d4@1 eb4@2 d4@2',
  'f4@2 ab4@1 a4@1 bb4@2 a4@2', 'g4@2 f4@1 eb4@1 d4@2 a3@2',
  'd4@2 f4@1 eb4@1 d4@1 c4@1 bb3@1 a3@1', 'bb3@1 c4@1 d4@1 eb4@1 f4@2 d4@2',
  'g4@1 a4@1 bb4@1 c5@1 d5@2 ab4@2', 'a4@2 g4@1 f4@1 eb4@2 d4@2',
  'd5@2 c5@1 bb4@1 ab4@2 a4@2', 'f4@1 g4@1 a4@1 bb4@1 c5@2 a4@2',
  'bb4@2 d5@1 c5@1 bb4@2 a4@2', 'g4@1 f4@1 eb4@1 d4@1 c4@2 a3@2',
  'f4@2 ab4@1 a4@1 c5@2 eb5@2', 'd5@1 c5@1 bb4@1 a4@1 g4@2 f4@2',
  'eb4@2 d4@1 c4@1 bb3@2 a3@2', 'd4@2 c4@1 bb3@1 a3@2 d4@2',
];
const scrivChords = [
  'd3,a3,d4', 'bb2,f3,bb3', 'f3,a3,c4', 'd3,f3,a3',
  'd3,a3,d4', 'bb2,f3,bb3', 'g2,d3,bb3', 'd3,f3,a3',
  'd3,a3,f4', 'f3,a3,c4', 'bb2,f3,d4', 'g2,d3,bb3',
  'f3,ab3,c4', 'd3,f3,a3', 'eb3,g3,bb3', 'd3,a3,d4',
];
const scrivRoots = ['d2', 'bb1', 'f2', 'd2', 'd2', 'bb1', 'g1', 'd2', 'd2', 'f2', 'bb1', 'g1', 'f2', 'd2', 'eb2', 'd2'];
const qA = 'white white ~ white white white ~ white white ~ white white white ~ white white';
const qB = 'white ~ white white ~ white white ~ white white white ~ white ~ white white';
const qC = 'white white white ~ white white ~ white ~ white white ~ white white ~ white';
const qD = 'white ~ white ~ white white white ~ white ~ white white ~ white white ~';
const quillPats = Array.from({ length: 16 }, (_, i) => [qA, qB, qA, qC, qB, qD, qA, qC][i % 8]);
const quillPats2 = Array.from({ length: 16 }, (_, i) => {
  const slots = Array(16).fill('~');
  for (const p of [1, 4, 7, 10, 12, 15]) slots[(p + (i % 3)) % 16] = 'white';
  return slots.join(' ');
});
const ledgerTicks = Array.from({ length: 16 }, (_, i) => i % 4 === 3
  ? 'd6 ~ d6 d6 ~ d6 d6 d6'
  : 'd6 ~ d6 d6 ~ d6 ~ d6');
const whisperPat = Array.from({ length: 16 }, (_, i) => {
  const n = ['d4', 'eb4', 'f4', 'ab4', 'a4'][i % 5];
  return `~@2 ${n}@2 ~@2 d4@2`;
});
const WIRELEAD = `s("triangle").fm(0.5).fmh(7.02).lpf(2400).lpq(2).attack(0.035).decay(0.22).sustain(0.6).release(0.35).vib(5.5).vibmod(0.16)`;
const WHISPER = `s("sawtooth").vowel("a").lpf(1150).lpq(3).attack(0.22).decay(0.18).sustain(0.45).release(0.5).vib(4.5).vibmod(0.1)`;

const scriv1 = {
  id: 'scriv1', name: 'The Scrivener — Quill and Ledger', desc: 'Scriptorium 4/4 at 108 bpm: scratching quill 16ths, ledger counting ticks and book thuds, whispered vowel breaths, a counting bowed-wire theme doubled by reed, and a smeared dark ink bass.',
  bpm: 108, beats: 4, bars: 16, phrase: 4,
  mix: {
    calm:   { quill: 0.42, ledger: 0.42, whisper: 0.55, theme: 0.58, ink: 0.68 },
    alert:  { quill: 0.78, ledger: 0.76, whisper: 0.82, theme: 0.84, ink: 0.86 },
    combat: { quill: 1,    ledger: 1,    whisper: 1,    theme: 1,    ink: 1 },
  },
  stems: {
    quill: `stack(
      s(${JSON.stringify(seqBars(...quillPats))}).bpf(4200).bpq(2.4).attack(0.005).decay(0.055).sustain(0).gain(4.0).pan(0.28).delay(0.14).delaytime(0.14).delayfeedback(0.25).close(),
      s(${JSON.stringify(seqBars(...quillPats2))}).bpf(2500).bpq(2.8).attack(0.008).decay(0.075).sustain(0).gain(3.0).pan(-0.3).close()
    )`,
    ledger: `stack(
      note(${JSON.stringify(seqBars(...ledgerTicks))}).latch().decay(0.045).hpf(1200).lpf(5800).gain(1.4).pan(0.15).delay(0.22).delaytime(0.139).delayfeedback(0.32),
      note(${JSON.stringify(seqBars(...scrivRoots.map(r => `${r}@2 ~@2 ${r}@2 ~@2`)))}).piston().lpf(1500).distort(1.3).gain(0.65).close()
    )`,
    whisper: `stack(
      note(${JSON.stringify(seqBars(...whisperPat))}).${WHISPER}.gain(4.2).pan(-0.28).hall().delay(0.22).delaytime(0.278).delayfeedback(0.35),
      s("pink").bpf(1050).bpq(5).attack(0.3).decay(0.25).sustain(0.45).release(0.5).gain(2.2).hall()
    )`,
    theme: `stack(
      note(${JSON.stringify(seqBars(...scrivMel))}).${WIRELEAD}.gain(1.5).pan(-0.1).delay(0.2).delaytime(0.278).delayfeedback(0.3).hall(),
      note(${JSON.stringify(seqBars(...scrivMel))}).reed().lpf(1400).gain(0.4).hall()
    )`,
    ink: `note(${JSON.stringify(seqBars(...scrivRoots.map((r, i) => i < 8 ? `${r}@4 ${r}@2 ${r}@2` : `${r}@3 ${r}@1 ${r}@2 ${r}@2`)))}).s("sawtooth").lpf(300).lpq(4).lpenv(2).lpdecay(0.2).lpsustain(0.35).distort(1.6).attack(0.02).decay(0.3).sustain(0.65).release(0.4).gain(0.55).close()`,
  },
};

const scriv2 = {
  id: 'scriv2', name: 'The Scrivener — The Blot', desc: 'Phase 2 at 124 bpm: the page smears — heavy wet ink-bass pulses and piston blot, scrawling distorted quill noise, faster ledger counts and hammer, wobbling detuned wire theme and darker louder whispers.',
  bpm: 124, beats: 4, bars: 16, phrase: 4,
  mix: {
    calm:   { quill: 0.45, ledger: 0.45, whisper: 0.58, theme: 0.58, ink: 0.7 },
    alert:  { quill: 0.8,  ledger: 0.78, whisper: 0.84, theme: 0.84, ink: 0.88 },
    combat: { quill: 1,    ledger: 1,    whisper: 1,    theme: 1,    ink: 1 },
  },
  stems: {
    quill: `stack(
      s(${JSON.stringify(seqBars(...quillPats))}).bpf(2300).bpq(2.2).attack(0.008).decay(0.075).sustain(0).distort(1.5).gain(3.5).pan(0.28).delay(0.16).delaytime(0.121).delayfeedback(0.3).close(),
      s(${JSON.stringify(seqBars(...quillPats2.map(p => p.replaceAll('white', 'white'))))}).bpf(1300).bpq(2.6).attack(0.02).decay(0.12).sustain(0.1).distort(1.6).gain(2.8).pan(-0.3).close(),
      s("brown").lpf(220).lpq(2).attack(0.15).decay(0.2).sustain(0.6).release(0.25).gain(1.2).close()
    )`,
    ledger: `stack(
      note(${JSON.stringify(seqBars(...ledgerTicks.map(t => t + ' d6 d6')))}).latch().decay(0.04).hpf(1200).lpf(5600).distort(1.4).gain(1.2).pan(0.15).delay(0.22).delaytime(0.121).delayfeedback(0.34),
      note(${JSON.stringify(seqBars(...scrivRoots.map(r => `${r}@2 ${r}@2 ~@1 ${r}@1 ${r}@2`)))}).hammer().lpf(1700).distort(1.7).gain(0.68).close()
    )`,
    whisper: `stack(
      note(${JSON.stringify(seqBars(...whisperPat))}).${WHISPER}.lpf(950).distort(1.4).gain(4.2).pan(-0.28).hall().delay(0.22).delaytime(0.242).delayfeedback(0.38),
      s("pink").bpf(820).bpq(4.5).attack(0.25).decay(0.25).sustain(0.5).release(0.45).distort(1.3).gain(2.0).hall()
    )`,
    theme: `stack(
      note(${JSON.stringify(seqBars(...scrivMel))}).s("triangle").fm(0.5).fmh(7.02).lpf(1750).lpq(3).attack(0.07).decay(0.25).sustain(0.62).release(0.45).vib(1.1).vibmod(0.55).distort(2.0).gain(1.0).pan(-0.1).delay(0.26).delaytime(0.242).delayfeedback(0.42).hall(),
      note(${JSON.stringify(seqBars(...scrivMel))}).reed().lpf(1250).distort(1.5).gain(0.3).hall()
    )`,
    ink: `note(${JSON.stringify(seqBars(...scrivRoots.map(r => `${r} ${r} ~ ${r} ${r} ~ ${r} ${r}`)))}).ironbass().lpf(230).lpenv(2.4).lpdecay(0.2).lpsustain(0.35).distort(2.2).decay(0.3).sustain(0.6).release(0.35).gain(0.95).close()`,
  },
};

// <<<MORE_CUES>>>

export default [cw1, cw2, reg1, reg2, reg3, clerk1, clerk2, weigh1, weigh2, matron1, matron2, abbess1, abbess2, vesper1, vesper2, vesper3, scriv1, scriv2];
