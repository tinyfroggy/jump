// JUMP · The Unending Works — 30 room ambience beds.
// Seamless stereo loops (cps 0.25 = 4 s per Strudel cycle): quiet dark industrial textures, no melody
// and no strong rhythm that could fight the music; slow filter and level drift across the loop.
const cyc = (...bars) => `"<${bars.map(b => `[${b}]`).join(' ')}>"`;

const bed = (id, name, desc, code, extra = {}) => ({ id, name, desc, cps: 0.25, cycles: 4, tail: 5, code, ...extra });

export default [
  // --- DISTRICT A · THE INTAKE ------------------------------------------------------------
  bed('A1', 'Wake Cradle', 'Almost nothing: low dark air, a far thin wind, sub rumble of a settling cradle.', `
    stack(
      s("pink").bpf(sine.range(140, 420).slow(4)).bpq(0.8).gain(0.3).attack(0.08).release(0.12).sustain(1),
      s("brown").lpf(70).gain(0.45).attack(0.08).release(0.12).sustain(1),
      s("white").bpf(sine.range(900, 1700).slow(4)).bpq(1.4).gain(0.03).pan(sine.range(-0.5, 0.5).slow(4)).attack(0.1).release(0.15).sustain(1)
    )`),

  bed('A2', 'Sorting Floor', 'Machine hall bed: slow rollers, low rumble, and a formant sorter trying to tell voices apart.', `
    stack(
      s("pink").bpf(sine.range(220, 950).slow(4)).bpq(1.1).gain(0.26).attack(0.08).release(0.12).sustain(1),
      s("brown").lpf(80).gain(0.35).attack(0.08).release(0.12).sustain(1),
      s("white").bpf(420).bpq(2.5).tremolo(3.2).tremolodepth(0.6).gain(0.05).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(650, 950).slow(4)).bpq(5).vowel("<o o a u>").gain(0.09).attack(0.15).release(0.2).sustain(1)
    )`),

  bed('A3', 'Split Shaft', 'Vertical gulf: a gliding howl in the shaft, wide air and a deep sub rumble of falling distance.', `
    stack(
      s("white").bpf(sine.range(220, 330).slow(8)).bpq(9).gain(0.12).pan(sine.range(-0.7, 0.7).slow(8)).attack(0.15).release(0.2).sustain(1),
      s("white").bpf(sine.range(340, 520).slow(8)).bpq(11).gain(0.06).pan(sine.range(0.6, -0.6).slow(8)).attack(0.15).release(0.2).sustain(1),
      s("pink").bpf(sine.range(300, 1400).slow(8)).bpq(0.9).gain(0.2).attack(0.1).release(0.15).sustain(1),
      s("brown").lpf(55).gain(0.4).attack(0.08).release(0.12).sustain(1)
    )`, { cycles: 8 }),

  bed('A4', "Keeper's Alcove", 'Enclosed and a little warmer: close low air, a soft warm hum, and the gulf muffled outside.', `
    stack(
      s("pink").bpf(sine.range(150, 430).slow(4)).bpq(0.8).gain(0.3).attack(0.08).release(0.12).sustain(1),
      s("brown").lpf(90).gain(0.35).attack(0.08).release(0.12).sustain(1),
      note("a2").s("sine").gain(0.05).attack(0.4).release(0.6).sustain(1).room(0.3),
      s("brown").bpf(sine.range(220, 300).slow(4)).bpq(3).lpf(500).gain(0.12).attack(0.1).release(0.15).sustain(1)
    )`),

  bed('A5', 'Proving Lane', 'Open to the outside: gusting wind, a far pylon singing a thin tone, and faint cooling ticks.', `
    stack(
      s("pink").bpf(sine.range(280, 1600).slow(4)).bpq(0.7).gain(sine.range(0.16, 0.34).slow(4)).attack(0.1).release(0.15).sustain(1),
      s("white").bpf(sine.range(900, 2200).slow(4)).bpq(1.6).gain(0.08).pan(sine.range(-0.6, 0.6).slow(4)).attack(0.1).release(0.15).sustain(1),
      note("a4").s("sine").fm(0.5).gain(0.04).tremolo(0.125).tremolodepth(0.6).attack(0.4).release(0.6).sustain(1).room(0.5),
      s("crackle").hpf(3600).lpf(7000).gain(0.018).room(0.2)
    )`),

  bed('A6', 'Hopper Gallery', 'Hoppers emptying somewhere below: low granular pour, sub rumble, and swaying chains low in the mix.', `
    stack(
      s("brown").lpf(85).gain(0.4).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(260, 800).slow(4)).bpq(1).gain(0.22).attack(0.1).release(0.15).sustain(1),
      s("white").bpf(550).bpq(2).tremolo(5).tremolodepth(0.7).gain(0.045).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(110, 220).slow(4)).bpq(1.5).gain(0.16).pan(sine.range(-0.5, 0.5).slow(4)).attack(0.12).release(0.18).sustain(1),
      s("white").bpf(sine.range(1400, 1900).slow(4)).bpq(7).gain(0.02).attack(0.1).release(0.15).sustain(1)
    )`),

  bed('A7', 'Freight Lift', 'Cable and motor hum in the shaft, low sub drive, and wind through the cage.', `
    stack(
      note("a1").s("sawtooth").lpf(240).lpq(2).gain(0.11).tremolo(0.25).tremolodepth(0.25).attack(0.15).release(0.25).sustain(1),
      s("brown").lpf(65).gain(0.32).attack(0.08).release(0.12).sustain(1),
      s("white").bpf(sine.range(360, 520).slow(4)).bpq(7).gain(0.05).attack(0.12).release(0.18).sustain(1),
      s("pink").bpf(sine.range(300, 850).slow(4)).bpq(1).gain(0.2).attack(0.1).release(0.15).sustain(1)
    )`),

  bed('A8', 'Sealed Bin', 'Close, pressurised and dark: heavy sub rumble, muffled low air and a tight filtered hiss.', `
    stack(
      s("brown").lpf(60).gain(0.5).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(120, 300).slow(4)).bpq(1.2).lpf(700).gain(0.25).attack(0.1).release(0.15).sustain(1),
      s("brown").bpf(sine.range(70, 120).slow(4)).bpq(3).gain(0.2).attack(0.12).release(0.18).sustain(1),
      s("white").hpf(1200).lpf(2400).gain(0.012).attack(0.1).release(0.15).sustain(1)
    )`),

  bed('A13', 'Weighing Hall', 'Bare stone hall: cool room air, a far lift-shaft hum, and sparse faint pan-chain ticks.', `
    stack(
      s("pink").bpf(sine.range(160, 700).slow(4)).bpq(0.8).gain(0.26).room(0.5).attack(0.1).release(0.15).sustain(1),
      s("brown").lpf(75).gain(0.3).attack(0.08).release(0.12).sustain(1),
      note("a1").s("sawtooth").lpf(180).gain(0.05).room(0.6).attack(0.2).release(0.3).sustain(1),
      note(${cyc('~@8', 'c7@1 ~@7', '~@8', 'a6@1 ~@7')}).s("sine").fm(3).fmh(4.1).fmdecay(0.3).fmsustain(0).decay(0.5).sustain(0).gain(0.03).room(0.6)
    )`),

  // --- DISTRICT B · THE VERTEBRAE ----------------------------------------------------------
  bed('B1', 'Overlook Spine', 'Hot draft and chimney roar over a sub rumble, with far hammers beating in threes below.', `
    stack(
      s("pink").bpf(sine.range(120, 420).slow(4)).bpq(0.7).gain(sine.range(0.24, 0.38).slow(4)).attack(0.1).release(0.15).sustain(1),
      s("white").bpf(280).bpq(1.6).tremolo(6).tremolodepth(0.4).gain(0.05).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(900, 1900).slow(4)).bpq(1).gain(0.08).attack(0.1).release(0.15).sustain(1),
      note(${cyc('d2@1 ~@1 d2@1 ~@1 d2@1 ~@3', '~@8', 'd2@1 ~@1 d2@1 ~@1 d2@1 ~@3', '~@8')}).hammer().lpf(650).gain(0.045).room(0.6)
    )`),

  bed('B2', 'Long Gallery', 'Pistons cycling softly in a steady period down a long airy gallery, with slow vents.', `
    stack(
      s("pink").bpf(sine.range(200, 900).slow(4)).bpq(0.8).gain(0.22).attack(0.1).release(0.15).sustain(1),
      s("brown").lpf(85).gain(0.32).attack(0.08).release(0.12).sustain(1),
      note("d2@1 ~@3 d2@1 ~@3").piston().lpf(500).gain(0.07).room(0.5),
      s("white").bpf(1800).bpq(1.3).gain(0.05).tremolo(0.25).tremolodepth(0.7).attack(0.1).release(0.15).sustain(1)
    )`),

  bed('B3', 'Repair Bay', 'Workshop bed: buzzing supply hum, rough grinding band, low rumble and faint sparks.', `
    stack(
      note("a1").s("sawtooth").lpf(320).lpq(4).gain(0.1).tremolo(0.25).tremolodepth(0.3).attack(0.1).release(0.15).sustain(1),
      s("white").bpf(sine.range(420, 900).slow(4)).bpq(2.5).gain(0.18).attack(0.1).release(0.15).sustain(1),
      s("brown").lpf(90).gain(0.22).attack(0.08).release(0.12).sustain(1),
      s("crackle").hpf(2200).gain(0.035).room(0.3)
    )`),

  bed('B4', 'Vertebral Lift', 'The spine strains and settles in slow cycles: sub rumble, low groaning saw, soft exhaust and a far knock.', `
    stack(
      s("brown").lpf(65).gain(0.4).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(150, 420).slow(4)).bpq(1.3).gain(0.22).attack(0.12).release(0.18).sustain(1),
      note(${cyc('a1@6 ~@2', 'a1@6 ~@2', 'a1@6 ~@2', 'a1@6 ~@2')}).s("sawtooth").lpf(220).gain(0.06).attack(0.4).release(0.5).sustain(0.8).room(0.5),
      s(${cyc('~@4 white@2 ~@2', '~@4 white@2 ~@2', '~@4 white@2 ~@2', '~@4 white@2 ~@2')}).bpf(1700).gain(0.035).room(0.5),
      note(${cyc('~@5 d2@1 ~@2', '~@5 d2@1 ~@2', '~@5 d2@1 ~@2', '~@5 d2@1 ~@2')}).hammer().lpf(600).gain(0.05).room(0.6)
    )`),

  bed('B5', 'Chute Sluice', 'Slurry rushing in the chute: low passed flow, granular mid band and distant gate slams on a slow schedule.', `
    stack(
      s("pink").lpf(sine.range(450, 900).slow(4)).gain(0.28).attack(0.08).release(0.12).sustain(1),
      s("brown").lpf(80).gain(0.35).attack(0.08).release(0.12).sustain(1),
      s("white").bpf(750).bpq(1.8).tremolo(8).tremolodepth(0.35).gain(0.06).attack(0.08).release(0.12).sustain(1),
      note(${cyc('~@8', 'd2@2 ~@6', '~@8', 'd2@2 ~@6')}).hammer().lpf(520).gain(0.055).room(0.6)
    )`),

  bed('B6', 'Counterweight Pit', 'Deep pit: heavy sub, the slow swing of the counterweight in dark air, and a distant metal creak.', `
    stack(
      s("brown").lpf(55).gain(0.45).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(120, 360).slow(8)).bpq(1.1).gain(sine.range(0.14, 0.3).slow(8)).pan(sine.range(-0.5, 0.5).slow(8)).attack(0.12).release(0.18).sustain(1),
      s("white").bpf(260).bpq(7).gain(sine.range(0.02, 0.06).slow(8)).attack(0.12).release(0.18).sustain(1),
      s("white").hpf(2500).lpf(5000).gain(0.01).attack(0.1).release(0.15).sustain(1)
    )`, { cycles: 8 }),

  bed('B7', 'Gear Teeth', 'Gears meshing at a quick quiet count under a thin whine, rough grind and low rumble.', `
    stack(
      s("white").bpf(sine.range(1000, 1320).slow(4)).bpq(10).gain(0.07).attack(0.1).release(0.15).sustain(1),
      s("pink").bpf(sine.range(340, 720).slow(4)).bpq(2).gain(0.2).attack(0.08).release(0.12).sustain(1),
      s("brown").lpf(85).gain(0.3).attack(0.08).release(0.12).sustain(1),
      note(${cyc('c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~', 'c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~', 'c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~', 'c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~ c7 ~')}).latch().lpf(2200).gain(0.028).room(0.3)
    )`),

  bed('B8', 'Shutter Works', 'Bellows pumping slowly over motor hum and a low rumble, with rattling plates in the haze.', `
    stack(
      s("pink").bpf(sine.range(350, 800).slow(4)).bpq(1.2).gain(0.22).attack(0.08).release(0.12).sustain(1),
      s("white").bpf(1100).bpq(1.8).tremolo(0.5).tremolodepth(0.75).gain(0.06).attack(0.08).release(0.12).sustain(1),
      note("a1").s("sawtooth").lpf(260).gain(0.07).attack(0.15).release(0.25).sustain(1),
      s("crackle").bpf(1800).bpq(2).gain(0.03).room(0.3)
    )`),

  bed('B13', 'Mending Loft', 'Quiet sewing floor: workshop hum through the wall, soft room air and a faint spool ticking.', `
    stack(
      s("brown").lpf(70).gain(0.28).attack(0.08).release(0.12).sustain(1),
      note("a1").s("sawtooth").lpf(180).gain(0.05).attack(0.2).release(0.3).sustain(1),
      s("pink").bpf(sine.range(240, 900).slow(4)).bpq(0.8).gain(0.18).attack(0.1).release(0.15).sustain(1),
      note(${cyc('c7 ~ c7 ~ c7 ~ c7 ~', 'c7 ~ c7 ~ c7 ~ c7 ~', 'c7 ~ c7 ~ c7 ~ c7 ~', 'c7 ~ c7 ~ c7 ~ c7 ~')}).latch().lpf(2500).gain(0.018).room(0.4)
    )`),

  bed('B14', 'Tolling Walk', 'Trap gallery: a soft metronome tick, faint chain creak, airy gallery and a far tolling bell once per loop.', `
    stack(
      s("pink").bpf(sine.range(200, 900).slow(4)).bpq(0.9).gain(0.2).attack(0.1).release(0.15).sustain(1),
      s("brown").lpf(60).gain(0.28).attack(0.08).release(0.12).sustain(1),
      note(${cyc('c7@2 a6@2 c7@2 a6@2', 'c7@2 a6@2 c7@2 a6@2', 'c7@2 a6@2 c7@2 a6@2', 'c7@2 a6@2 c7@2 a6@2')}).latch().lpf(2200).gain(0.024).room(0.4),
      note(${cyc('d4@2 ~@6', '~@8', '~@8', '~@8')}).bell().lpf(1700).gain(0.055).room(0.85),
      s("white").bpf(sine.range(260, 380).slow(4)).bpq(6).gain(0.02).attack(0.15).release(0.2).sustain(1)
    )`),

  bed('B15', 'Scriptorium', 'Reading floor hush: quiet room air, soft paper rustle and a low dark foundation.', `
    stack(
      s("brown").lpf(65).gain(0.22).attack(0.1).release(0.15).sustain(1),
      s("pink").bpf(sine.range(900, 2200).slow(4)).bpq(1).gain(0.18).attack(0.12).release(0.18).sustain(1),
      s("white").bpf(sine.range(2400, 3800).slow(4)).bpq(2).gain(sine.range(0.025, 0.055).slow(4)).attack(0.1).release(0.15).sustain(1),
      s("pink").bpf(500).bpq(3).gain(sine.range(0.03, 0.06).slow(4)).attack(0.12).release(0.18).sustain(1)
    )`),

  // --- DISTRICT C · THE REGISTRY -----------------------------------------------------------
  bed('C1', 'Rail Window', 'Wind through stretched membranes and lifting pages: pure friction with wide drifting airy bands.', `
    stack(
      s("white").bpf(sine.range(700, 1300).slow(4)).bpq(4).gain(0.13).pan(sine.range(-0.7, 0.7).slow(4)).attack(0.1).release(0.15).sustain(1),
      s("pink").bpf(sine.range(500, 2400).slow(4)).bpq(1).gain(0.2).attack(0.1).release(0.15).sustain(1),
      s("white").bpf(sine.range(2400, 3600).slow(4)).bpq(1.5).gain(sine.range(0.02, 0.05).slow(4)).pan(sine.range(0.6, -0.6).slow(4)).attack(0.1).release(0.15).sustain(1),
      s("brown").lpf(75).gain(0.22).attack(0.08).release(0.12).sustain(1)
    )`),

  bed('C2', "Technician's Post", 'Small supply hum, gentle room air, pages turned by hand and a faint half-voiced breath.', `
    stack(
      note("a2").s("sawtooth").lpf(420).lpq(3).gain(0.08).attack(0.15).release(0.25).sustain(1),
      s("pink").bpf(sine.range(300, 900).slow(4)).bpq(1.1).gain(0.2).attack(0.1).release(0.15).sustain(1),
      s("white").bpf(2600).bpq(2).gain(sine.range(0.015, 0.04).slow(4)).attack(0.1).release(0.15).sustain(1),
      s("pink").bpf(sine.range(700, 1000).slow(4)).bpq(6).vowel("e").gain(0.06).attack(0.18).release(0.25).sustain(1)
    )`),

  bed('C3', 'Hook Cradle', 'Hanging rails creak in low air over a sub rumble while a faint breath begins.', `
    stack(
      s("pink").bpf(sine.range(160, 600).slow(4)).bpq(1).gain(0.2).attack(0.15).release(0.2).sustain(1),
      s("brown").lpf(70).gain(0.3).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(720, 980).slow(4)).bpq(5).vowel("e").gain(sine.range(0.04, 0.1).slow(4)).attack(0.2).release(0.3).sustain(1),
      s("white").bpf(sine.range(260, 420).slow(4)).bpq(7).gain(sine.range(0.015, 0.05).slow(4)).attack(0.15).release(0.2).sustain(1)
    )`),

  bed('C4', 'Hanging Rail', 'Trolley rumble swelling low while sibilant wind turns toward ah.', `
    stack(
      s("brown").lpf(sine.range(90, 220).slow(4)).gain(sine.range(0.22, 0.38).slow(4)).attack(0.12).release(0.18).sustain(1),
      s("white").bpf(sine.range(1500, 3000).slow(4)).bpq(3).vowel("a").gain(0.11).pan(sine.range(-0.6, 0.6).slow(4)).attack(0.15).release(0.2).sustain(1),
      s("pink").bpf(sine.range(400, 1000).slow(4)).bpq(1).gain(0.18).attack(0.1).release(0.15).sustain(1),
      s("white").bpf(1200).bpq(1.4).gain(0.04).tremolo(0.25).tremolodepth(0.5).attack(0.1).release(0.15).sustain(1)
    )`),

  bed('C5', 'Ledger Stacks', 'Dense paper rustle, soft stamps at work in the distance and whispers in the shelves.', `
    stack(
      s("white").bpf(sine.range(1800, 3200).slow(4)).bpq(1.4).tremolo(8).tremolodepth(0.35).gain(0.055).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(500, 1400).slow(4)).bpq(1).gain(0.22).attack(0.1).release(0.15).sustain(1),
      s("brown").lpf(75).gain(0.25).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(700, 1100).slow(4)).bpq(5).vowel("<o a e a>").gain(0.08).attack(0.18).release(0.25).sustain(1),
      note(${cyc('~@8', 'd2@1 ~@7', '~@8', 'd2@1 ~@7')}).piston().lpf(600).gain(0.045).room(0.5)
    )`),

  bed('C6', 'Conduit Throat', 'Wet pulsing conduit: sub heart beats under a low breathing oh and a gurgling wet band.', `
    stack(
      s("pink").bpf(sine.range(250, 600).slow(4)).bpq(1.2).gain(0.2).tremolo(0.5).tremolodepth(0.5).attack(0.12).release(0.18).sustain(1),
      s("brown").lpf(60).gain(0.4).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(500, 800).slow(4)).bpq(6).vowel("o").gain(sine.range(0.07, 0.14).slow(2)).attack(0.2).release(0.3).sustain(1),
      s("white").bpf(sine.range(320, 520).slow(4)).bpq(4).tremolo(2).tremolodepth(0.6).gain(0.035).attack(0.1).release(0.15).sustain(1),
      note("d1@1 ~@3 d1@1 ~@3").piston().lpf(320).gain(0.055).room(0.4)
    )`),

  bed('C7', 'Archive Gate', 'The membrane gate breathes like an organ: sub, low saw drone, and voices held inside an ah vowel.', `
    stack(
      s("pink").bpf(sine.range(250, 700).slow(4)).bpq(1.2).gain(sine.range(0.16, 0.3).slow(4)).attack(0.15).release(0.2).sustain(1),
      s("brown").lpf(55).gain(0.4).attack(0.08).release(0.12).sustain(1),
      s("pink").bpf(sine.range(600, 900).slow(4)).bpq(6).vowel("a").gain(0.11).attack(0.2).release(0.3).sustain(1),
      note("[d3,a3]").s("sawtooth").lpf(520).gain(0.055).attack(0.5).release(0.7).sustain(1).room(0.5),
      s("white").bpf(sine.range(1000, 1600).slow(4)).bpq(5).gain(0.04).tremolo(0.25).tremolodepth(0.6).attack(0.12).release(0.18).sustain(1)
    )`),

  bed('C8', 'Registrar Hall', 'Vast choral hall: big reverberant ah voices, deep sub, low organ drone and a distant registry clock.', `
    stack(
      s("pink").bpf(sine.range(450, 850).slow(8)).bpq(5).vowel("a").gain(sine.range(0.08, 0.16).slow(8)).room(0.7).attack(0.2).release(0.3).sustain(1),
      s("brown").lpf(55).gain(0.38).room(0.5).attack(0.08).release(0.12).sustain(1),
      note("[d3,a3]").s("sawtooth").lpf(450).gain(0.055).room(0.75).attack(0.6).release(0.8).sustain(1),
      s("pink").bpf(sine.range(200, 600).slow(8)).bpq(0.9).gain(0.18).room(0.6).attack(0.12).release(0.18).sustain(1),
      note(${cyc('c7@2 a6@2 c7@2 a6@2', 'c7@2 a6@2 c7@2 a6@2', 'c7@2 a6@2 c7@2 a6@2', 'c7@2 a6@2 c7@2 a6@2')}).latch().lpf(2000).gain(0.016).room(0.65)
    )`, { cycles: 8 }),

  bed('C9', "Clerk's Office", 'Close, drier copy room: the copying clock near over paper air and a half-voiced ah.', `
    stack(
      s("pink").bpf(sine.range(500, 900).slow(4)).bpq(5).vowel("a").gain(sine.range(0.06, 0.12).slow(4)).room(0.25).attack(0.15).release(0.2).sustain(1),
      s("pink").bpf(sine.range(300, 900).slow(4)).bpq(1).gain(0.18).room(0.2).attack(0.1).release(0.15).sustain(1),
      s("brown").lpf(70).gain(0.25).attack(0.08).release(0.12).sustain(1),
      note("c7@2 a6@2 c7@2 a6@2").latch().lpf(2800).gain(0.03).room(0.25),
      s("white").bpf(2600).bpq(2).gain(sine.range(0.015, 0.035).slow(4)).room(0.2).attack(0.1).release(0.15).sustain(1)
    )`),

  bed('C13', 'Bell Chapel', 'Cold chapel: hall air and sub under a slow far tolling bell, with gear teeth ticking in the walls.', `
    stack(
      s("pink").bpf(sine.range(220, 850).slow(4)).bpq(0.9).gain(0.2).room(0.5).attack(0.15).release(0.2).sustain(1),
      s("brown").lpf(55).gain(0.35).room(0.4).attack(0.08).release(0.12).sustain(1),
      note(${cyc('d4@2 ~@6', '~@8', '~@8', '~@8')}).toll().lpf(1400).gain(0.05).room(0.85),
      note(${cyc('a6@2 ~@2 a6@2 ~@2', 'a6@2 ~@2 a6@2 ~@2', 'a6@2 ~@2 a6@2 ~@2', 'a6@2 ~@2 a6@2 ~@2')}).latch().lpf(1700).gain(0.016).room(0.4)
    )`),
];
