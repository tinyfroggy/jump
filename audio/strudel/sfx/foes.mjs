// Enemies of the Works: one voice family per foe.
// Every foe is a factory-organism: metal struck or breathing, servos, wet throats, pressure.
// The player owns the cold glassy register; no foe uses it.
const pick = (v, a) => a[v % a.length];

export default [
  // --- Salvager: a scavenging scrap crawler (claws, tins, torn sheet metal) ---------------------
  { id: 'salvager_idle', name: 'Salvager idle', desc: 'Tiny scrap claw catches a tin edge and clicks; a dry rattle in the throat.',
    len: 0.5, tail: 0.2, variants: 4,
    code: v => `stack(
      s("crackle").density(${[0.5, 0.7, 0.4, 0.6][v]}).hpf(${[1800, 2100, 1600, 2400][v]}).comb(0.5).decay(0.12).sustain(0).gain(0.4),
      note("${['d4', 'f4', 'eb4', 'a3'][v]}").s("sine").fm(3.2).fmh(2.76).fmdecay(0.07).fmsustain(0).attack(0.001).decay(0.12).sustain(0).gain(0.35).late(0.3)
    ).close()` },
  { id: 'salvager_hurt', name: 'Salvager hurt', desc: 'A tin-plate knock with a short, indignant saw grunt through a narrow filter.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      note("${['d4', 'eb4', 'c4'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.05).fmsustain(0).decay(0.1).sustain(0).gain(0.7),
      note("${['d3', 'f3', 'a2'][v]}").s("sawtooth").lpf(900).lpenv(3).lpdecay(0.06).decay(0.14).sustain(0).distort(1.2).gain(0.5)
    )` },
  { id: 'salvager_death', name: 'Salvager death', desc: 'Scrap shell buckles, a clutch of bolts scatters, the little engine winds down.',
    len: 1.15, tail: 0.5, variants: 2,
    code: v => `stack(
      note("${['d4', 'eb4'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.12).fmsustain(0).decay(0.35).sustain(0).gain(0.7),
      s("crackle").density(${[0.6, 0.4][v]}).hpf(1500).comb(0.55).decay(0.5).sustain(0).gain(0.45).late(0.08),
      note("${['d3', 'c3'][v]}").s("sawtooth").lpf(700).lpenv(-2).lpdecay(0.5).decay(0.7).sustain(0).distort(1.4).gain(0.5).late(0.1),
      s("crackle").density(0.35).hpf(1700).decay(0.35).sustain(0).gain(0.35).late(0.58)
    )` },

  // --- Watching Eye: a lens turret (servo whine, optical shutter) --------------------------------
  { id: 'eye_idle', name: 'Watching Eye idle', desc: 'A slow glassy servo whine and the faint click of an iris adjusting.',
    len: 0.6, tail: 0.25, variants: 3,
    code: v => `stack(
      note("${['a3', 'bb3', 'g3'][v]}").s("triangle").hpf(500).lpf(1800).vib(${[5, 6, 4][v]}).vibmod(0.08).attack(0.08).decay(0.3).sustain(0.2).release(0.15).gain(0.14),
      note("${['d5', 'f5', 'eb5'][v]}").latch().gain(0.3).late(${[0.36, 0.42, 0.3][v]})
    ).close()` },
  { id: 'eye_tele', name: 'Watching Eye telegraph', desc: 'The lens winds up: a rising optical pitch and a tightening shutter click.',
    len: 0.6, tail: 0.15, variants: 2,
    code: v => `stack(
      note("${['d4 g4', 'f4 ab4'][v]}").s("sawtooth").lpf(2400).lpenv(2).vib(${[9, 11][v]}).vibmod(0.05).attack(0.05).decay(0.12).sustain(0.6).release(0.05).gain(0.4),
      s("white").bpf(900).bpq(4).hpf(600).attack(0.2).sustain(0.3).decay(0.1).gain(0.25),
      s("square").latch().gain(0.5).late(${[0.5, 0.52][v]})
    )` },
  { id: 'eye_fire', name: 'Watching Eye shot', desc: 'A hard lens snap: the shutter pops and a focused bolt hisses away.',
    len: 0.2, tail: 0.15, variants: 3,
    code: v => `stack(
      note("${['d5', 'eb5', 'c5'][v]}").s("sine").fm(6).fmh(3.51).fmdecay(0.03).fmsustain(0).decay(0.09).sustain(0).gain(0.6),
      s("white").bpf(${[1600, 1400, 1900][v]}).bpq(3).decay(0.08).sustain(0).gain(0.5),
      note("${['d2', 'c2', 'f2'][v]}").s("sawtooth").lpf(500).penv(12).pdecay(0.05).decay(0.1).sustain(0).gain(0.6)
    )` },
  { id: 'eye_hurt', name: 'Watching Eye hurt', desc: 'The lens casing rings and the servo skips a beat.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      note("${['f4', 'ab4', 'd4'][v]}").s("sine").fm(5).fmh(2.76).fmdecay(0.04).fmsustain(0).decay(0.1).sustain(0).gain(0.65),
      note("${['a3', 'c3', 'd3'][v]}").s("square").lpf(1200).decay(0.08).sustain(0).gain(0.3),
      s("white").hpf(2000).decay(0.04).sustain(0).gain(0.3)
    )` },
  { id: 'eye_death', name: 'Watching Eye death', desc: 'Glass cracks in a cascade, the iris flickers out with a falling whine.',
    len: 0.9, tail: 0.5, variants: 2,
    code: v => `stack(
      note("${['a4', 'g4'][v]}").s("sine").fm(4).fmh(3.51).fmdecay(0.08).fmsustain(0).decay(0.25).sustain(0).gain(0.6),
      note("${['d4 d3', 'eb4 d3'][v]}").s("sawtooth").lpf(1500).lpenv(-3).lpdecay(0.4).decay(0.5).sustain(0).release(0.2).gain(0.4).late(0.08),
      s("crackle").density(0.5).hpf(2200).comb(0.5).decay(0.45).sustain(0).gain(0.45),
      s("sbd").decay(0.25).gain(0.7).late(0.05)
    )` },

  // --- Carrier: a bouncing carrier (rubber bellows, leathery springs) ---------------------------
  { id: 'carrier_idle', name: 'Carrier idle', desc: 'A soft pneumatic hum with a leathery creak as the carrier breathes in place.',
    len: 0.55, tail: 0.25, variants: 3,
    code: v => `stack(
      note("${['d2', 'c2', 'eb2'][v]}").s("triangle").lpf(520).attack(0.08).decay(0.28).sustain(0.15).release(0.15).vib(3).vibmod(0.04).gain(0.3),
      s("pink").bpf(${[340, 300, 410][v]}).bpq(2).attack(0.12).decay(0.2).sustain(0).gain(0.28),
      note("${['a3', 'f3', 'g3'][v]}").s("sine").fm(1.5).fmh(4.13).fmdecay(0.1).fmsustain(0).decay(0.18).sustain(0).gain(0.18).late(0.3)
    ).close()` },
  { id: 'carrier_launch', name: 'Carrier launch', desc: 'A springy pneumatic punch that throws the player upward on a rising puff.',
    len: 0.45, tail: 0.25, variants: 3,
    code: v => `stack(
      s("sbd").piston().gain(0.8),
      note("${['a2', 'c3', 'eb3'][v]}").s("triangle").fm(2).fmh(1.5).fmdecay(0.18).fmsustain(0).penv(12).pdecay(0.14).attack(0.008).decay(0.3).sustain(0).release(0.1).gain(0.55),
      s("white").bpf(700).bpq(2).bpenv(2).bpdecay(0.18).attack(0.03).decay(0.25).sustain(0).gain(0.4)
    )` },
  { id: 'carrier_hurt', name: 'Carrier hurt', desc: 'A deflating rubber squeak over a soft body thump.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      note("${['f4', 'ab4', 'd4'][v]}").s("triangle").fm(2.2).fmh(1.5).fmdecay(0.05).fmsustain(0).penv(-10).pdecay(0.06).decay(0.12).sustain(0).gain(0.5),
      s("sbd").piston().gain(0.55),
      s("pink").bpf(900).bpq(2).decay(0.06).sustain(0).gain(0.3)
    )` },
  { id: 'carrier_death', name: 'Carrier death', desc: 'The bellows burst: air rushes out, the spring winds down and a last bounce settles.',
    len: 1.25, tail: 0.5, variants: 2,
    code: v => `stack(
      s("sbd").piston().gain(0.8),
      note("${['d3', 'c3'][v]}").s("sawtooth").lpf(900).lpenv(-3).lpdecay(0.6).penv(-12).pdecay(0.6).attack(0.01).decay(0.7).sustain(0).release(0.2).distort(1.3).gain(0.45),
      s("white").bpf(1400).bpq(1.5).attack(0.02).decay(0.5).sustain(0).gain(0.35),
      s("crackle").density(0.35).hpf(900).decay(0.6).sustain(0).gain(0.3).late(0.15),
      note("${['d2', 'eb2'][v]}").s("triangle").penv(-5).pdecay(0.2).decay(0.25).sustain(0).gain(0.3).late(0.62),
      s("white").bpf(1200).bpq(1.5).attack(0.02).decay(0.3).sustain(0).gain(0.25).late(0.7)
    )` },

  // --- Piston: a charging cast-iron brute (steam, pressure, heavy strokes) ----------------------
  { id: 'piston_idle', name: 'Piston idle', desc: 'A small iron chuff and a thin vent of steam, ending in a bored latch tick.',
    len: 0.55, tail: 0.25, variants: 3,
    code: v => `stack(
      s("sbd").piston().gain(0.45),
      s("white").bpf(${[2600, 3000, 2200][v]}).bpq(1.2).attack(0.04).decay(0.16).sustain(0).gain(0.22).late(0.05),
      note("${['d4', 'eb4', 'c4'][v]}").latch().gain(0.22).late(0.42)
    ).close()` },
  { id: 'piston_tele', name: 'Piston telegraph', desc: 'Pressure builds in the cylinder: a rising steam whine and a threatening valve click.',
    len: 0.7, tail: 0.15, variants: 2,
    code: v => `stack(
      note("${['d2', 'c2'][v]}").s("sawtooth").lpf(420).lpenv(4).lpdecay(0.5).attack(0.18).decay(0.1).sustain(0.55).release(0.05).distort(1.3).gain(0.5),
      s("white").bpf(600).bpq(2.5).bpenv(2.5).bpdecay(0.5).attack(0.15).decay(0.1).sustain(0.5).release(0.05).gain(0.38),
      note("${['d5', 'f5'][v]}").latch().gain(0.35).late(0.82)
    )` },
  { id: 'piston_charge', name: 'Piston charge', desc: 'A hard steam burst and a straining low gear as the piston throws its weight forward.',
    len: 0.5, tail: 0.3, variants: 2,
    code: v => `stack(
      s("white").bpf(2400).bpq(1.2).attack(0.006).decay(0.3).sustain(0).gain(0.5),
      s("sbd").piston().gain(0.85),
      note("${['d3', 'c3'][v]}").s("sawtooth").lpf(900).lpenv(-2).lpdecay(0.3).penv(9).pdecay(0.18).decay(0.35).sustain(0).distort(1.4).gain(0.35)
    )` },
  { id: 'piston_stun', name: 'Piston stun', desc: 'A brutal iron clang, then the machine sways dazed while its pressure hisses away.',
    len: 0.9, tail: 0.45, variants: 2,
    code: v => `stack(
      note("${['d4', 'c4'][v]}").s("sine").fm(5).fmh(2.76).fmdecay(0.3).fmsustain(0).decay(0.55).sustain(0).gain(0.65),
      s("sbd").hammer().gain(0.85),
      note("${['a3', 'g3'][v]}").s("sawtooth").lpf(1000).penv(-7).pdecay(0.4).attack(0.02).decay(0.55).sustain(0).vib(7).vibmod(0.12).distort(1.2).gain(0.35).late(0.12),
      s("white").bpf(2200).bpq(1.2).attack(0.03).decay(0.45).sustain(0).gain(0.3).late(0.18)
    )` },
  { id: 'piston_hurt', name: 'Piston hurt', desc: 'The iron casing clonks and a short puff escapes the seam.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'a3'][v]}").s("sine").fm(4.5).fmh(2.76).fmdecay(0.05).fmsustain(0).decay(0.1).sustain(0).gain(0.65),
      s("sbd").decay(0.18).pdecay(0.08).penv(26).distort(1.4).lpf(2200).gain(0.6),
      s("white").bpf(2800).bpq(1.3).attack(0.004).decay(0.08).sustain(0).gain(0.3)
    )` },
  { id: 'piston_death', name: 'Piston death', desc: 'The piston seizes, drops like a hammer and vents its last breath in a falling groan.',
    len: 1.15, tail: 0.5, variants: 2,
    code: v => `stack(
      s("sbd").hammer().gain(0.9),
      note("${['d3', 'c3'][v]}").s("sawtooth").lpf(700).penv(-12).pdecay(0.6).attack(0.02).decay(0.8).sustain(0).release(0.2).distort(1.5).gain(0.45).late(0.05),
      s("white").bpf(2000).bpq(1.1).attack(0.03).decay(0.6).sustain(0).gain(0.35).late(0.12),
      s("sbd").decay(0.2).pdecay(0.08).penv(24).lpf(1800).gain(0.55).late(0.42),
      note("${['d4', 'a3'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.2).fmsustain(0).decay(0.4).sustain(0).gain(0.4).late(0.42),
      s("white").bpf(1200).bpq(1.5).attack(0.05).decay(0.3).sustain(0).gain(0.2).late(0.74)
    )` },

  // --- Tracker: a pursuing hunter (ticking legs, servo flutter) ---------------------------------
  { id: 'tracker_idle', name: 'Tracker idle', desc: 'Quick dry ticks and a thin servo flutter: something hunting along the wall.',
    len: 0.5, tail: 0.2, variants: 3,
    code: v => `stack(
      s("crackle").density(${[0.7, 0.55, 0.85][v]}).bpf(950).bpq(1.4).decay(0.32).sustain(0).gain(0.4),
      note("${['a3', 'g3', 'bb3'][v]}").s("sine").fm(1.2).fmh(3.01).fmdecay(0.12).fmsustain(0).attack(0.04).decay(0.25).sustain(0).gain(0.2)
    ).close()` },
  { id: 'tracker_hurt', name: 'Tracker hurt', desc: 'A sharp relay tick and a short falling buzz as the hunter recoils.',
    len: 0.2, tail: 0.1, variants: 3,
    code: v => `stack(
      s("square").latch().gain(0.45),
      note("${['d5', 'f5', 'a4'][v]}").s("sawtooth").lpf(1800).penv(-8).pdecay(0.06).decay(0.1).sustain(0).distort(1.1).gain(0.45),
      s("crackle").density(0.7).hpf(1800).decay(0.07).sustain(0).gain(0.35)
    )` },
  { id: 'tracker_death', name: 'Tracker death', desc: 'Its legs clatter out of rhythm, the ticker runs down and the chassis hits the floor.',
    len: 1.1, tail: 0.45, variants: 2,
    code: v => `stack(
      note("${['d5 eb5 d5 c5 a4', 'c5 d5 c5 bb4 g4'][v]}").s("sawtooth").lpf(1500).decay(0.1).sustain(0).distort(1.1).gain(0.45),
      s("crackle").density(${[0.8, 0.6][v]}).bpf(1000).bpq(1.5).decay(0.7).sustain(0).gain(0.35),
      s("sbd").decay(0.2).pdecay(0.08).penv(24).lpf(1600).gain(0.5).late(0.68),
      s("crackle").density(0.35).hpf(1900).decay(0.3).sustain(0).gain(0.3).late(0.72)
    )` },

  // --- Choir: a singing guardian with a guard (closed vowels, brass-plate blocks) ---------------
  { id: 'choir_idle', name: 'Choir idle', desc: 'A low closed-mouth hum, breathing slowly in vowel darkness.',
    len: 0.8, tail: 0.3, variants: 3,
    code: v => `stack(
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").vowel("${['o', 'u', 'o'][v]}").lpf(750).attack(0.22).decay(0.35).sustain(0.15).release(0.2).vib(${[4, 5, 3.5][v]}).vibmod(0.05).gain(0.55),
      s("pink").bpf(500).bpq(1.5).attack(0.2).decay(0.3).sustain(0).gain(0.16)
    ).close()` },
  { id: 'choir_guard', name: 'Choir guard', desc: 'A struck brass plate rings over a short open vowel: the guardian turns the blow aside.',
    len: 0.45, tail: 0.35, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'a3'][v]}").s("sine").fm(3).fmh(3.51).fmdecay(0.22).fmsustain(0).decay(0.35).sustain(0).gain(0.6),
      note("${['d3', 'f3', 'a3'][v]}").s("sawtooth").vowel("a").lpf(1500).attack(0.008).decay(0.22).sustain(0).gain(0.35),
      s("sbd").decay(0.16).pdecay(0.07).penv(22).lpf(1800).gain(0.4)
    )` },
  { id: 'choir_hurt', name: 'Choir hurt', desc: 'The hum is cut off in a pained vowel and a hollow thump.',
    len: 0.24, tail: 0.14, variants: 3,
    code: v => `stack(
      note("${['d3', 'eb3', 'c3'][v]}").s("sawtooth").vowel("${['e', 'a', 'o'][v]}").lpf(1400).attack(0.006).decay(0.16).sustain(0).release(0.05).distort(1.3).gain(0.5),
      s("sbd").decay(0.15).pdecay(0.07).penv(20).lpf(1500).gain(0.4)
    )` },
  { id: 'choir_death', name: 'Choir death', desc: 'The voice breaks downward into a sigh while a low bell answers from the metal.',
    len: 1.25, tail: 0.6, variants: 2,
    code: v => `stack(
      note("${['d3', 'c3'][v]}").s("sawtooth").vowel("${['a', 'o'][v]}").lpf(1300).penv(-10).pdecay(0.7).attack(0.03).decay(0.9).sustain(0).release(0.25).vib(3.5).vibmod(0.08).distort(1.15).gain(0.5),
      note("${['a2', 'g2'][v]}").s("sawtooth").vowel("u").lpf(700).attack(0.15).decay(0.8).sustain(0).release(0.3).gain(0.35).late(0.1),
      s("pink").bpf(650).bpq(1.4).attack(0.05).decay(0.7).sustain(0).gain(0.25).late(0.15),
      note("${['d2', 'c2'][v]}").s("sine").fm(2.2).fmh(1.41).fmdecay(0.8).fmsustain(0.05).attack(0.005).decay(1.0).sustain(0).release(0.2).lpf(2200).gain(0.3).late(0.5)
    )` },

  // --- Hanged: a hanging body on a chain that drops (creak, chain, wet weight) ------------------
  { id: 'hanged_idle', name: 'Hanged idle', desc: 'A slow rope-and-iron creak with a loose chain link ticking.',
    len: 0.5, tail: 0.25, variants: 3,
    code: v => `stack(
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").bpf(${[420, 360, 470][v]}).bpq(4).attack(0.06).decay(0.26).sustain(0).vib(${[6, 8, 5][v]}).vibmod(0.1).gain(0.35),
      s("crackle").density(0.35).hpf(1600).comb(0.5).decay(0.18).sustain(0).gain(0.3).late(${[0.34, 0.3, 0.4][v]})
    ).close()` },
  { id: 'hanged_tele', name: 'Hanged telegraph', desc: 'The chain draws taut with a rising squeal while something heavy begins to lean down.',
    len: 0.55, tail: 0.2, variants: 2,
    code: v => `stack(
      note("${['d2', 'eb2'][v]}").s("sawtooth").bpf(520).bpq(5).penv(9).pdecay(0.4).attack(0.08).decay(0.15).sustain(0.55).release(0.05).vib(9).vibmod(0.14).gain(0.45),
      s("white").bpf(700).bpq(3).bpenv(2).bpdecay(0.4).attack(0.1).decay(0.1).sustain(0.4).release(0.05).gain(0.28),
      s("crackle").density(0.45).hpf(1500).comb(0.55).decay(0.22).sustain(0).gain(0.3).late(0.65)
    )` },
  { id: 'hanged_hurt', name: 'Hanged hurt', desc: 'A wet weight absorbs the blow and the chain jerks in a short rattle.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      s("sbd").decay(0.18).pdecay(0.08).penv(24).lpf(1400).gain(0.55),
      s("crackle").density(0.6).hpf(1700).comb(0.5).decay(0.09).sustain(0).gain(0.35),
      note("${['f3', 'ab3', 'd3'][v]}").s("sawtooth").bpf(600).bpq(3).decay(0.1).sustain(0).gain(0.3)
    )` },
  { id: 'hanged_death', name: 'Hanged death', desc: 'The chain pays out with a rattle, the body drops and lands with a heavy wet thud and a ring.',
    len: 1.1, tail: 0.5, variants: 2,
    code: v => `stack(
      s("crackle").density(0.7).hpf(1400).comb(0.55).decay(0.5).sustain(0).gain(0.45),
      s("sbd").hammer().decay(0.5).lpf(1200).gain(0.8).late(0.4),
      note("${['d3', 'c3'][v]}").s("sawtooth").bpf(500).bpq(4).penv(-8).pdecay(0.4).attack(0.05).decay(0.5).sustain(0).vib(7).vibmod(0.1).gain(0.35).late(0.05),
      note("${['d4', 'eb4'][v]}").s("sine").fm(5).fmh(2.76).fmdecay(0.12).fmsustain(0).decay(0.3).sustain(0).gain(0.35).late(0.75),
      s("crackle").density(0.35).hpf(1600).decay(0.3).sustain(0).gain(0.3).late(0.72)
    )` },

  // --- Flayer: a flaying flyer (paper-thin wings, leathery flaps, tearing) ----------------------
  { id: 'flayer_idle', name: 'Flayer idle', desc: 'A thin, fast wing flutter like torn paper beating in the dark.',
    len: 0.45, tail: 0.2, variants: 3,
    code: v => `stack(
      s("white").bpf(${[1200, 1500, 1000][v]}).bpq(3).tremolo(${[22, 26, 18][v]}).tremolodepth(0.95).attack(0.06).decay(0.28).sustain(0).gain(0.35),
      s("crackle").density(0.4).hpf(1800).decay(0.12).sustain(0).gain(0.25).late(0.1)
    ).close()` },
  { id: 'flayer_tele', name: 'Flayer telegraph', desc: 'The wings beat faster and a dry scraping rises: it is about to dive.',
    len: 0.55, tail: 0.2, variants: 2,
    code: v => `stack(
      s("white").bpf(900).bpq(3).bpenv(2.5).bpdecay(0.4).tremolo(${[28, 34][v]}).tremolodepth(0.95).attack(0.1).decay(0.1).sustain(0.55).release(0.05).gain(0.4),
      note("${['d3', 'eb3'][v]}").s("sawtooth").fm(1.5).fmh(4.13).bpf(1400).bpq(3).penv(7).pdecay(0.4).attack(0.06).decay(0.1).sustain(0.5).release(0.05).gain(0.35),
      s("pink").bpf(1900).bpq(2.5).tremolo(${[28, 34][v]}).tremolodepth(0.85).attack(0.1).decay(0.12).sustain(0.3).release(0.05).gain(0.2)
    )` },
  { id: 'flayer_hurt', name: 'Flayer hurt', desc: 'A papery tear and a sharp falling squawk.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      s("white").bpf(${[2400, 2800, 2000][v]}).bpq(2).decay(0.07).sustain(0).gain(0.4),
      note("${['f4', 'ab4', 'd5'][v]}").s("sawtooth").lpf(2200).penv(-8).pdecay(0.07).attack(0.005).decay(0.1).sustain(0).distort(1.1).gain(0.45)
    )` },
  { id: 'flayer_death', name: 'Flayer death', desc: 'The wings crumple into crumpling paper, the flutter dies and the body hits the floor.',
    len: 1.15, tail: 0.45, variants: 2,
    code: v => `stack(
      s("crackle").density(0.6).hpf(1700).bpf(2200).decay(0.6).sustain(0).gain(0.4),
      s("white").bpf(1200).bpq(3).tremolo(${[26, 18][v]}).tremolodepth(0.9).attack(0.02).decay(0.65).sustain(0).gain(0.35),
      note("${['d4', 'eb4'][v]}").s("sawtooth").lpf(1500).penv(-10).pdecay(0.5).decay(0.6).sustain(0).distort(1.1).gain(0.3).late(0.05),
      s("sbd").decay(0.18).pdecay(0.08).penv(22).lpf(1400).gain(0.45).late(0.68),
      s("crackle").density(0.35).hpf(1600).decay(0.35).sustain(0).gain(0.3).late(0.72)
    )` },

  // --- Crier: a shrieking shooter (pipe throat, eardrum shriek, spitting) -----------------------
  { id: 'crier_idle', name: 'Crier idle', desc: 'A hollow throat draws a low muffled breath through a pipe.',
    len: 0.55, tail: 0.25, variants: 3,
    code: v => `stack(
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").vowel("${['u', 'e', 'o'][v]}").lpf(1100).attack(0.14).decay(0.28).sustain(0.12).release(0.15).vib(4.5).vibmod(0.05).gain(0.5),
      s("pink").bpf(700).bpq(2).attack(0.1).decay(0.25).sustain(0).gain(0.18)
    ).close()` },
  { id: 'crier_tele', name: 'Crier telegraph', desc: 'An inhaling shriek winds up in the throat, climbing in vowel and air.',
    len: 0.65, tail: 0.2, variants: 2,
    code: v => `stack(
      note("${['d3', 'c3'][v]}").s("sawtooth").vowel("e").lpf(1600).penv(12).pdecay(0.55).attack(0.1).decay(0.15).sustain(0.65).release(0.05).vib(7).vibmod(0.1).distort(1.2).gain(0.5),
      s("white").bpf(600).bpq(2.5).bpenv(3).bpdecay(0.5).attack(0.12).decay(0.1).sustain(0.5).release(0.05).gain(0.3)
    )` },
  { id: 'crier_fire', name: 'Crier shot', desc: 'A needle shriek bursts from the pipe with a puff of spent air.',
    len: 0.28, tail: 0.18, variants: 3,
    code: v => `stack(
      note("${['f4', 'ab4', 'd4'][v]}").s("sawtooth").vowel("a").lpf(2200).penv(-7).pdecay(0.1).attack(0.005).decay(0.18).sustain(0).distort(1.4).gain(0.5),
      s("white").bpf(${[1300, 1100, 1600][v]}).bpq(3).decay(0.1).sustain(0).gain(0.45),
      s("sbd").decay(0.16).pdecay(0.07).penv(24).lpf(1800).gain(0.45)
    )` },
  { id: 'crier_hurt', name: 'Crier hurt', desc: 'The reed chokes on a squeezed, falling squawk.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      note("${['d3', 'eb3', 'c3'][v]}").s("sawtooth").vowel("${['e', 'i', 'a'][v]}").lpf(1500).penv(-6).pdecay(0.08).decay(0.12).sustain(0).distort(1.3).gain(0.5),
      s("square").latch().gain(0.3)
    )` },
  { id: 'crier_death', name: 'Crier death', desc: 'The shriek tears downward into a wet breath as the throat goes slack and falls.',
    len: 1.1, tail: 0.5, variants: 2,
    code: v => `stack(
      note("${['d3', 'c3'][v]}").s("sawtooth").vowel("${['e', 'a'][v]}").lpf(1400).penv(-14).pdecay(0.7).attack(0.02).decay(0.8).sustain(0).release(0.2).vib(6).vibmod(0.14).distort(1.3).gain(0.45),
      s("pink").bpf(800).bpq(1.5).attack(0.03).decay(0.6).sustain(0).gain(0.3).late(0.08),
      s("sbd").decay(0.2).pdecay(0.08).penv(22).lpf(1300).gain(0.5).late(0.45),
      s("pink").bpf(650).bpq(1.5).attack(0.05).decay(0.32).sustain(0).gain(0.22).late(0.72)
    )` },

  // --- generic projectile hit on a foe without a voice of its own -------------------------------
  { id: 'foe_shot_hit', name: 'Shot hits foe', desc: 'A small hard metallic chip and a dry sizzle where a stray shot strikes a foe.',
    len: 0.16, tail: 0.1, variants: 3,
    code: v => `stack(
      note("${['d5', 'f5', 'a4'][v]}").s("sine").fm(5).fmh(2.76).fmdecay(0.04).fmsustain(0).decay(0.08).sustain(0).gain(0.55),
      s("white").hpf(${[1800, 2200, 1500][v]}).decay(0.045).sustain(0).gain(0.4),
      s("sbd").decay(0.08).pdecay(0.04).penv(20).lpf(1500).gain(0.35)
    )` },

  // --- Cantor: a chanting caster (low sustained vowels, bell overtone) --------------------------
  { id: 'cantor_tele', name: 'Cantor telegraph', desc: 'A low chant swells in a dark vowel, trembling, capped by a small bell hint.',
    len: 0.8, tail: 0.25, variants: 2,
    code: v => `stack(
      note("${['d2', 'c2'][v]}").s("sawtooth").vowel("${['o', 'a'][v]}").lpf(950).attack(0.35).decay(0.25).sustain(0.65).release(0.08).vib(5).vibmod(0.06).tremolo(6).tremolodepth(0.28).gain(0.55),
      note("${['a2', 'g2'][v]}").s("sawtooth").vowel("u").lpf(600).attack(0.45).decay(0.2).sustain(0.5).release(0.08).gain(0.3),
      note("${['d5', 'c5'][v]}").s("sine").fm(3).fmh(3.51).fmdecay(0.18).fmsustain(0).decay(0.25).sustain(0).gain(0.22).late(0.86)
    )` },
  { id: 'cantor_hurt', name: 'Cantor hurt', desc: 'The chant is knocked into a choked downward vowel and a hollow thump.',
    len: 0.25, tail: 0.14, variants: 3,
    code: v => `stack(
      note("${['d3', 'eb3', 'c3'][v]}").s("sawtooth").vowel("${['o', 'a', 'u'][v]}").lpf(1100).penv(-5).pdecay(0.08).decay(0.14).sustain(0).distort(1.15).gain(0.45),
      s("sbd").decay(0.17).pdecay(0.07).penv(22).lpf(1500).gain(0.45)
    )` },
  { id: 'cantor_death', name: 'Cantor death', desc: 'The chant descends into a long breath and a low answering bell.',
    len: 1.25, tail: 0.55, variants: 2,
    code: v => `stack(
      note("${['d3', 'c3'][v]}").s("sawtooth").vowel("${['o', 'a'][v]}").lpf(900).penv(-11).pdecay(0.75).attack(0.03).decay(0.9).sustain(0).release(0.25).vib(3.8).vibmod(0.09).distort(1.15).gain(0.45),
      s("pink").bpf(600).bpq(1.6).attack(0.05).decay(0.7).sustain(0).gain(0.25).late(0.1),
      note("${['d2', 'c2'][v]}").s("sine").fm(2.2).fmh(1.41).fmdecay(0.6).fmsustain(0.05).decay(0.8).sustain(0).lpf(2000).gain(0.3).late(0.45)
    )` },

  // --- Veil Saint: a diving ghost of cloth and breath -------------------------------------------
  { id: 'veil_tele', name: 'Veil Saint telegraph', desc: 'A breathy rising wind of veil and a thin uneasy wire note: it marks its dive.',
    len: 0.7, tail: 0.25, variants: 2,
    code: v => `stack(
      s("pink").bpf(500).bpq(3).bpenv(2.5).bpdecay(0.55).attack(0.18).decay(0.1).sustain(0.6).release(0.06).gain(0.35),
      note("${['d4', 'eb4'][v]}").s("triangle").fm(0.5).fmh(7.02).attack(0.25).decay(0.15).sustain(0.45).release(0.12).vib(5.5).vibmod(0.12).hpf(450).gain(0.28),
      s("crackle").density(0.3).hpf(1900).decay(0.2).sustain(0).gain(0.2).late(0.82)
    )` },
  { id: 'veil_hurt', name: 'Veil Saint hurt', desc: 'Cloth tears and a muffled hollow moan escapes.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      s("white").bpf(${[1500, 1800, 1300][v]}).bpq(1.6).decay(0.1).sustain(0).gain(0.4),
      note("${['d3', 'f3', 'a2'][v]}").s("sawtooth").vowel("o").lpf(800).penv(-6).pdecay(0.08).decay(0.15).sustain(0).gain(0.4)
    )` },
  { id: 'veil_death', name: 'Veil Saint death', desc: 'The veil unravels on a falling wail of air and a thinning wire tone.',
    len: 1.3, tail: 0.55, variants: 2,
    code: v => `stack(
      note("${['d3', 'c3'][v]}").s("sawtooth").vowel("${['o', 'u'][v]}").lpf(1000).penv(-12).pdecay(0.9).attack(0.04).decay(1.0).sustain(0).release(0.25).vib(4.5).vibmod(0.14).gain(0.4),
      s("pink").bpf(700).bpq(2.5).attack(0.08).decay(0.8).sustain(0).gain(0.3).late(0.05),
      note("${['a4', 'g4'][v]}").s("triangle").fm(0.5).fmh(7.02).attack(0.1).decay(0.5).sustain(0).vib(6).vibmod(0.2).hpf(450).gain(0.18).late(0.2)
    )` },

  // --- Bell Hound: a rushing hound with a bell in its throat ------------------------------------
  { id: 'hound_tele', name: 'Bell Hound telegraph', desc: 'A rattling chain and a low growling vowel climb while a small bell gives a warning ting.',
    len: 0.5, tail: 0.2, variants: 2,
    code: v => `stack(
      note("${['d2', 'c2'][v]}").s("sawtooth").vowel("o").lpf(650).lpenv(3).lpdecay(0.35).distort(1.6).attack(0.04).decay(0.1).sustain(0.65).release(0.05).tremolo(${[18, 22][v]}).tremolodepth(0.5).gain(0.55),
      s("crackle").density(0.5).hpf(1600).comb(0.5).decay(0.28).sustain(0).gain(0.3).late(0.2),
      note("${['a4', 'f4'][v]}").s("sine").fm(3.5).fmh(2.76).fmdecay(0.12).fmsustain(0).decay(0.22).sustain(0).gain(0.35).late(0.78)
    )` },
  { id: 'hound_fire', name: 'Bell Hound lunge', desc: 'A double bark that drops in pitch, then the snap of jaws and a bell clank.',
    len: 0.32, tail: 0.2, variants: 2,
    code: v => `stack(
      note("${['d3 a2', 'eb3 c3'][v]}").s("sawtooth").vowel("a").lpf(1500).penv(-4).pdecay(0.12).attack(0.005).decay(0.12).sustain(0).distort(1.6).gain(0.5),
      s("white").bpf(1400).bpq(2).decay(0.09).sustain(0).gain(0.4).late(0.1),
      note("${['d4', 'f4'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.1).fmsustain(0).decay(0.22).sustain(0).gain(0.4).late(0.12)
    )` },
  { id: 'hound_hurt', name: 'Bell Hound hurt', desc: 'A bent yelp with a small bell jingling out of tune.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      note("${['f4', 'ab4', 'd4'][v]}").s("sawtooth").lpf(1700).penv(-9).pdecay(0.08).attack(0.004).decay(0.12).sustain(0).distort(1.3).gain(0.5),
      note("${['d5', 'f5', 'a5'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.05).fmsustain(0).decay(0.09).sustain(0).gain(0.3).late(0.05)
    )` },
  { id: 'hound_death', name: 'Bell Hound death', desc: 'A low bell begins to toll as the hound stumbles, its jaws rattle and whine falls.',
    len: 1.2, tail: 0.55, variants: 2,
    code: v => `stack(
      note("${['d2', 'c2'][v]}").s("sine").fm(2.4).fmh(1.41).fmdecay(0.8).fmsustain(0.05).attack(0.004).decay(1.0).sustain(0).release(0.2).lpf(2200).gain(0.45),
      s("crackle").density(0.6).hpf(1400).comb(0.55).decay(0.45).sustain(0).gain(0.4).late(0.05),
      note("${['d4', 'c4'][v]}").s("sawtooth").lpf(1200).penv(-12).pdecay(0.6).attack(0.02).decay(0.7).sustain(0).distort(1.2).gain(0.3).late(0.1)
    )` },

  // --- Ossuary Mimic: a bone-box ambusher (rattle of bones, wooden lid, bone blocks) ------------
  { id: 'mimic_tele', name: 'Ossuary Mimic telegraph', desc: 'The bone-box rattles faster, wooden knocks and loose bones clattering inside.',
    len: 0.8, tail: 0.2, variants: 2,
    code: v => `stack(
      note("${['d3 ~ d4 ~ eb3 d4 ~ d3', 'd3 eb3 ~ d4 d3 ~ d4 ~'][v]}").s("triangle").fm(2.2).fmh(2.76).fmdecay(0.05).fmsustain(0).decay(0.08).sustain(0).gain(0.5),
      s("crackle").density(${[0.45, 0.7][v]}).hpf(900).comb(0.35).decay(0.6).sustain(0).gain(0.35),
      note("${['d2', 'c2'][v]}").s("sawtooth").bpf(420).bpq(4).vib(8).vibmod(0.1).attack(0.1).decay(0.4).sustain(0).gain(0.3)
    )` },
  { id: 'mimic_hurt', name: 'Ossuary Mimic hurt', desc: 'A hollow box knock with a dry bone crack.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      s("sbd").decay(0.18).pdecay(0.08).penv(22).lpf(1300).gain(0.55),
      note("${['d3', 'eb3', 'a2'][v]}").s("triangle").fm(2.5).fmh(2.76).fmdecay(0.06).fmsustain(0).decay(0.11).sustain(0).gain(0.45),
      s("crackle").density(0.5).hpf(1500).decay(0.08).sustain(0).gain(0.3)
    )` },
  { id: 'mimic_guard', name: 'Ossuary Mimic guard', desc: 'The heavy lid snaps shut: a hard wooden-bone clack with a latch click.',
    len: 0.38, tail: 0.25, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'a3'][v]}").s("triangle").fm(2.6).fmh(2.76).fmdecay(0.12).fmsustain(0).decay(0.22).sustain(0).gain(0.55),
      s("sbd").decay(0.16).pdecay(0.07).penv(22).lpf(1500).gain(0.45),
      s("square").latch().gain(0.4)
    )` },
  { id: 'mimic_death', name: 'Ossuary Mimic death', desc: 'The lid bursts, bones spill and clatter across the floor as the box splits with a groan.',
    len: 1.15, tail: 0.5, variants: 2,
    code: v => `stack(
      s("sbd").decay(0.35).pdecay(0.15).penv(30).lpf(1400).distort(1.5).gain(0.7),
      s("crackle").density(0.75).hpf(1000).comb(0.35).decay(0.8).sustain(0).gain(0.45).late(0.04),
      note("${['d4 eb4 d3 a3 ~ d4', 'c4 d4 a3 ~ eb3'][v]}").s("triangle").fm(2.2).fmh(2.76).fmdecay(0.06).fmsustain(0).decay(0.1).sustain(0).gain(0.4).late(0.4),
      note("${['d2', 'c2'][v]}").s("sawtooth").bpf(400).bpq(4).penv(-8).pdecay(0.4).attack(0.04).decay(0.5).sustain(0).gain(0.35)
    )` },

  // --- Crucible: a molten furnace brute (bronze plate, slag, heavy slams) -----------------------
  { id: 'crucible_tele', name: 'Crucible telegraph', desc: 'The furnace door opens: a low molten rumble rises with crackling slag and hot breath.',
    len: 0.75, tail: 0.25, variants: 2,
    code: v => `stack(
      note("${['d1', 'c1'][v]}").s("sawtooth").lpf(380).lpenv(4).lpdecay(0.55).attack(0.15).decay(0.1).sustain(0.65).release(0.06).distort(1.8).gain(0.5),
      s("white").bpf(600).bpq(2.2).bpenv(2.8).bpdecay(0.55).attack(0.15).decay(0.1).sustain(0.55).release(0.06).gain(0.38),
      s("crackle").density(0.35).hpf(1200).decay(0.55).sustain(0).gain(0.25).late(0.1)
    )` },
  { id: 'crucible_fire', name: 'Crucible molten slam', desc: 'A furnace-hot smash: sub impact, bronze ring, and a gout of fire and slag.',
    len: 0.75, tail: 0.45, variants: 3,
    code: v => `stack(
      s("sbd").hammer().gain(0.9),
      s("white").bpf(${[900, 750, 1100][v]}).bpq(1.6).attack(0.008).decay(0.45).sustain(0).gain(0.5),
      note("${['d4', 'f4', 'ab3'][v]}").s("sine").fm(5).fmh(2.76).fmdecay(0.2).fmsustain(0).decay(0.35).sustain(0).gain(0.45),
      s("crackle").density(${[0.5, 0.65, 0.4][v]}).hpf(1400).decay(0.4).sustain(0).gain(0.35).late(0.06)
    )` },
  { id: 'crucible_hurt', name: 'Crucible hurt', desc: 'The bronze plate clangs and a sharp hiss of heat leaks out.',
    len: 0.25, tail: 0.15, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'a3'][v]}").s("sine").fm(5).fmh(2.76).fmdecay(0.06).fmsustain(0).decay(0.13).sustain(0).gain(0.55),
      s("sbd").decay(0.17).pdecay(0.08).penv(24).lpf(1700).gain(0.5),
      s("white").bpf(2600).bpq(1.4).decay(0.09).sustain(0).gain(0.3)
    )` },
  { id: 'crucible_death', name: 'Crucible death', desc: 'The furnace collapses in on itself: a heavy crash, a long dying groan, fire fading to slag.',
    len: 1.4, tail: 0.6, variants: 2,
    code: v => `stack(
      s("sbd").hammer().gain(0.95),
      note("${['d3', 'c3'][v]}").s("sawtooth").lpf(700).penv(-13).pdecay(0.8).attack(0.02).decay(1.0).sustain(0).release(0.2).distort(1.7).gain(0.45).late(0.05),
      s("white").bpf(1600).bpq(1.3).attack(0.02).decay(0.7).sustain(0).gain(0.35).late(0.15),
      s("crackle").density(0.6).hpf(1200).decay(0.8).sustain(0).gain(0.35).late(0.1),
      s("sbd").decay(0.25).pdecay(0.1).penv(26).lpf(1500).gain(0.5).late(0.65)
    )` },
  { id: 'crucible_slash', name: 'Crucible slash', desc: 'A great molten blade cuts the air: a hot whoosh with a screeching bronze edge.',
    len: 0.4, tail: 0.25, variants: 4,
    code: v => `stack(
      s("white").bpf(${[600, 750, 520, 900][v]}).bpq(2.2).bpenv(2.5).bpdecay(0.18).attack(0.03).decay(0.22).sustain(0).gain(0.45),
      note("${['d3', 'eb3', 'c3', 'f3'][v]}").s("sawtooth").fm(1.5).fmh(4.13).bpf(1300).bpq(2.5).penv(-5).pdecay(0.2).attack(0.02).decay(0.25).sustain(0).gain(0.4),
      s("crackle").density(0.4).hpf(1500).decay(0.18).sustain(0).gain(0.22).late(0.1)
    )` },
  { id: 'crucible_guard', name: 'Crucible guard', desc: 'The great shield rings like a struck furnace plate and shoves the blow back.',
    len: 0.42, tail: 0.32, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'a3'][v]}").s("sine").fm(5).fmh(2.76).fmdecay(0.28).fmsustain(0).decay(0.38).sustain(0).gain(0.65),
      s("sbd").decay(0.16).pdecay(0.07).penv(24).lpf(1600).gain(0.5),
      s("pink").bpf(1800).bpq(3).decay(0.12).sustain(0).gain(0.25)
    )` },

  // --- Revenant: a glitching blade-and-beam war machine -----------------------------------------
  { id: 'revenant_tele', name: 'Revenant telegraph', desc: 'A stuttering ring-modulated tone winds up over a rising lens hiss and a sharp click.',
    len: 0.5, tail: 0.2, variants: 2,
    code: v => `stack(
      note("${['d4 d4 ab4', 'c4 c4 g4'][v]}").s("sawtooth").ring(1).ringf(${[113, 149][v]}).lpf(2000).distort(1.2).decay(0.12).sustain(0).gain(0.45),
      s("white").bpf(1200).bpq(4).bpenv(2).bpdecay(0.4).attack(0.1).decay(0.1).sustain(0.55).release(0.05).gain(0.3),
      note("${['d5', 'f5'][v]}").latch().gain(0.3).late(0.88)
    )` },
  { id: 'revenant_fire', name: 'Revenant beam', desc: 'A hard ring-modulated beam ignites with a snap and a burning hiss.',
    len: 0.38, tail: 0.2, variants: 3,
    code: v => `stack(
      note("${['d4', 'ab4', 'f4'][v]}").s("sawtooth").ring(1).ringf(${[113, 149, 97][v]}).lpf(2400).distort(1.4).attack(0.006).decay(0.28).sustain(0).gain(0.5),
      s("white").hpf(${[1800, 2200, 1500][v]}).bpq(2.5).decay(0.16).sustain(0).gain(0.4),
      s("sbd").decay(0.15).pdecay(0.07).penv(24).lpf(1800).gain(0.45)
    )` },
  { id: 'revenant_hurt', name: 'Revenant hurt', desc: 'A short circuit bark of ring-modulation over a hard metal knock.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      note("${['d5', 'ab4', 'f4'][v]}").s("square").ring(1).ringf(${[113, 149, 97][v]}).lpf(2200).decay(0.1).sustain(0).gain(0.4),
      s("sbd").decay(0.17).pdecay(0.08).penv(22).lpf(1600).gain(0.5),
      s("white").hpf(2400).decay(0.05).sustain(0).gain(0.3)
    )` },
  { id: 'revenant_death', name: 'Revenant death', desc: 'The war machine glitches apart: a falling distorted tone, static, then its chassis hits the floor.',
    len: 1.2, tail: 0.55, variants: 2,
    code: v => `stack(
      note("${['d4', 'c4'][v]}").s("sawtooth").ring(1).ringf(${[113, 149][v]}).lpf(1800).penv(-14).pdecay(0.8).attack(0.01).decay(0.9).sustain(0).distort(1.4).gain(0.45),
      s("crackle").density(0.6).hpf(2000).decay(0.7).sustain(0).gain(0.35),
      s("sbd").hammer().decay(0.4).lpf(1400).gain(0.7).late(0.5),
      note("${['ab4', 'g4'][v]}").s("square").ring(1).ringf(97).lpf(2400).decay(0.15).sustain(0).gain(0.25).late(0.25)
    )` },
  { id: 'revenant_slash', name: 'Revenant slash', desc: 'A fast dry blade cut with a ringing edge and a tear of air.',
    len: 0.32, tail: 0.2, variants: 4,
    code: v => `stack(
      s("white").bpf(${[1100, 1400, 900, 1700][v]}).bpq(2.5).bpenv(2).bpdecay(0.15).attack(0.02).decay(0.18).sustain(0).gain(0.45),
      note("${['d4', 'eb4', 'c4', 'f4'][v]}").s("sawtooth").fm(1.5).fmh(4.13).bpf(1700).bpq(3).penv(-4).pdecay(0.15).attack(0.015).decay(0.2).sustain(0).gain(0.4)
    )` },

  // --- Oculist: an astrolabe lens-flyer (rings, lens tone, beam bursts) -------------------------
  { id: 'oculist_tele', name: 'Oculist telegraph', desc: 'Astrolabe rings wind up: a rising inharmonic tone, lens hiss and a soft crawl of clicks.',
    len: 0.55, tail: 0.2, variants: 2,
    code: v => `stack(
      note("${['d4', 'f4'][v]}").s("sine").fm(3).fmh(3.51).penv(7).pdecay(0.4).attack(0.15).decay(0.1).sustain(0.55).release(0.05).vib(${[10, 13][v]}).vibmod(0.06).gain(0.35),
      s("white").bpf(1500).bpq(4).bpenv(2).bpdecay(0.4).attack(0.12).decay(0.1).sustain(0.5).release(0.05).gain(0.3),
      s("crackle").density(0.35).hpf(2000).decay(0.3).sustain(0).gain(0.25).late(0.2)
    )` },
  { id: 'oculist_fire', name: 'Oculist burst', desc: 'An astrolabe ring strikes and a lens beam snaps out on a hiss.',
    len: 0.35, tail: 0.2, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'ab4'][v]}").s("sine").fm(4).fmh(3.51).fmdecay(0.15).fmsustain(0).decay(0.28).sustain(0).gain(0.5),
      s("white").bpf(${[1600, 1300, 1900][v]}).bpq(3).decay(0.16).sustain(0).gain(0.42),
      s("sbd").decay(0.14).pdecay(0.06).penv(22).lpf(1700).gain(0.4)
    )` },
  { id: 'oculist_hurt', name: 'Oculist hurt', desc: 'A bronze astrolabe ring is chipped with a short servo complaint.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      note("${['a4', 'f4', 'd4'][v]}").s("sine").fm(4).fmh(3.51).fmdecay(0.06).fmsustain(0).decay(0.12).sustain(0).gain(0.5),
      note("${['d3', 'eb3', 'c3'][v]}").s("square").lpf(1500).decay(0.08).sustain(0).gain(0.3),
      s("crackle").density(0.6).hpf(2000).decay(0.07).sustain(0).gain(0.3)
    )` },
  { id: 'oculist_death', name: 'Oculist death', desc: 'The rings scatter in clattering pings, the flyer whirs down and drops.',
    len: 1.15, tail: 0.5, variants: 2,
    code: v => `stack(
      note("${['d4', 'c4'][v]}").s("sawtooth").lpf(1600).penv(-13).pdecay(0.7).attack(0.02).decay(0.85).sustain(0).release(0.2).vib(9).vibmod(0.1).gain(0.35),
      note("${['f4 d4 a3', 'eb4 c4 g3'][v]}").s("sine").fm(3.5).fmh(3.51).fmdecay(0.12).fmsustain(0).decay(0.22).sustain(0).gain(0.4).late(0.1),
      s("crackle").density(0.45).hpf(1900).decay(0.6).sustain(0).gain(0.3),
      s("sbd").decay(0.22).pdecay(0.09).penv(24).lpf(1400).gain(0.5).late(0.4)
    )` },
  { id: 'oculist_guard', name: 'Oculist guard', desc: 'The astrolabe disk catches the blow: a ringing bronze clang with a scrape.',
    len: 0.4, tail: 0.3, variants: 3,
    code: v => `stack(
      note("${['f4', 'a4', 'd4'][v]}").s("sine").fm(4).fmh(3.51).fmdecay(0.24).fmsustain(0).decay(0.32).sustain(0).gain(0.6),
      s("pink").bpf(2400).bpq(3).decay(0.12).sustain(0).gain(0.3),
      s("sbd").decay(0.15).pdecay(0.07).penv(22).lpf(1600).gain(0.4)
    )` },

  // --- Spindle: a needle-throwing spinner (whirring spool, ratchet, thin metal ticks) ------------
  { id: 'spindle_tele', name: 'Spindle telegraph', desc: 'The spool whirs up to speed on a rising whine with a crawl of ratchet ticks.',
    len: 0.5, tail: 0.18, variants: 2,
    code: v => `stack(
      note("${['d4', 'eb4'][v]}").s("triangle").lpf(1600).penv(9).pdecay(0.35).attack(0.06).decay(0.1).sustain(0.6).release(0.05).vib(${[12, 15][v]}).vibmod(0.07).gain(0.4),
      s("crackle").density(0.6).hpf(2200).decay(0.25).sustain(0).gain(0.3).late(0.15)
    )` },
  { id: 'spindle_fire', name: 'Spindle volley', desc: 'A tight fan of needles leaves the spool: thin metallic zips and a sharp pop.',
    len: 0.32, tail: 0.18, variants: 2,
    code: v => `stack(
      note("${['d5 eb5 a5 d5', 'a5 d5 eb5 d5'][v]}").s("sine").fm(4).fmh(3.51).fmdecay(0.04).fmsustain(0).decay(0.08).sustain(0).gain(0.45),
      s("white").hpf(2200).bpq(2).attack(0.005).decay(0.12).sustain(0).gain(0.35),
      s("sbd").decay(0.13).pdecay(0.06).penv(22).lpf(1700).gain(0.4)
    )` },
  { id: 'spindle_hurt', name: 'Spindle hurt', desc: 'A thin needle casing twangs and a relay ticks in protest.',
    len: 0.2, tail: 0.1, variants: 3,
    code: v => `stack(
      note("${['f4', 'ab4', 'd4'][v]}").s("triangle").fm(3).fmh(2.76).penv(-7).pdecay(0.07).attack(0.004).decay(0.11).sustain(0).gain(0.5),
      s("square").latch().gain(0.3)
    )` },
  { id: 'spindle_death', name: 'Spindle death', desc: 'The spool unthreads: a cascade of falling ticks, rattling pins and the hub hitting the floor.',
    len: 1.05, tail: 0.4, variants: 2,
    code: v => `stack(
      note("${['d5 c5 a4 g4 d4', 'c5 bb4 a4 f4 d4'][v]}").s("triangle").penv(-4).pdecay(0.1).decay(0.12).sustain(0).gain(0.45),
      s("crackle").density(0.65).hpf(2000).decay(0.55).sustain(0).gain(0.35),
      s("sbd").decay(0.2).pdecay(0.08).penv(24).lpf(1500).gain(0.5).late(0.68),
      s("crackle").density(0.4).hpf(2200).decay(0.3).sustain(0).gain(0.3).late(0.74)
    )` },

  // --- Reaver: a cleaving crescent thrower (blade rings, sweeping whooshes) ---------------------
  { id: 'reaver_tele', name: 'Reaver telegraph', desc: 'A crescent blade scrapes and rings upward while the air pulls in.',
    len: 0.55, tail: 0.18, variants: 2,
    code: v => `stack(
      note("${['d3', 'eb3'][v]}").s("sawtooth").fm(1.5).fmh(4.13).bpf(1700).bpq(3).penv(8).pdecay(0.4).attack(0.06).decay(0.1).sustain(0.55).release(0.05).gain(0.4),
      s("crackle").density(0.4).hpf(1600).decay(0.3).sustain(0).gain(0.2),
      s("white").bpf(1100).bpq(3).bpenv(2.5).bpdecay(0.4).attack(0.08).decay(0.1).sustain(0.5).release(0.05).gain(0.3)
    )` },
  { id: 'reaver_fire', name: 'Reaver crescent', desc: 'A crescent blade is thrown: a wide metallic whoosh with a ringing edge.',
    len: 0.35, tail: 0.22, variants: 2,
    code: v => `stack(
      s("white").bpf(${[900, 1200][v]}).bpq(2.5).bpenv(2.2).bpdecay(0.16).attack(0.04).decay(0.2).sustain(0).gain(0.45),
      note("${['d4', 'f4'][v]}").s("sine").fm(5).fmh(2.76).fmdecay(0.14).fmsustain(0).decay(0.26).sustain(0).gain(0.45)
    )` },
  { id: 'reaver_hurt', name: 'Reaver hurt', desc: 'The reaver blade clanks against its housing and a saw grunt falls.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'a3'][v]}").s("sine").fm(5).fmh(2.76).fmdecay(0.06).fmsustain(0).decay(0.12).sustain(0).gain(0.55),
      note("${['d3', 'eb3', 'c3'][v]}").s("sawtooth").lpf(1400).penv(-5).pdecay(0.07).decay(0.12).sustain(0).distort(1.2).gain(0.4)
    )` },
  { id: 'reaver_death', name: 'Reaver death', desc: 'The crescent blades spin loose and clatter away while the hoist winds down.',
    len: 1.1, tail: 0.5, variants: 2,
    code: v => `stack(
      note("${['d5 c5 a4 d4', 'eb5 c5 a4 g4'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.08).fmsustain(0).decay(0.16).sustain(0).gain(0.4),
      s("white").bpf(1000).bpq(2.5).bpenv(-1).bpdecay(0.5).attack(0.03).decay(0.6).sustain(0).gain(0.32),
      s("sbd").decay(0.22).pdecay(0.09).penv(24).lpf(1400).gain(0.5).late(0.55)
    )` },

  // --- Moth (Nautilus): a spraying flyer (soft fluttering, wet globs, dust) ---------------------
  { id: 'moth_tele', name: 'Moth telegraph', desc: 'Soft wings flutter faster while a wet gurgling intake winds up in the throat.',
    len: 0.55, tail: 0.2, variants: 2,
    code: v => `stack(
      s("white").bpf(${[1300, 1000][v]}).bpq(3).tremolo(${[24, 20][v]}).tremolodepth(0.9).attack(0.08).decay(0.1).sustain(0.55).release(0.05).gain(0.35),
      note("${['d2', 'eb2'][v]}").s("sawtooth").vowel("o").lpf(700).penv(7).pdecay(0.4).attack(0.1).decay(0.12).sustain(0.5).release(0.06).vib(7).vibmod(0.1).gain(0.4)
    )` },
  { id: 'moth_fire', name: 'Moth glob', desc: 'A wet pop and a splattering glob of mucus leaves the moth with a small hiss of dust.',
    len: 0.35, tail: 0.2, variants: 2,
    code: v => `stack(
      s("sbd").decay(0.2).pdecay(0.1).penv(18).lpf(900).gain(0.6),
      s("white").bpf(${[800, 650][v]}).bpq(1.5).decay(0.18).sustain(0).gain(0.45),
      note("${['d3', 'c3'][v]}").s("triangle").penv(-10).pdecay(0.15).attack(0.006).decay(0.2).sustain(0).gain(0.35),
      s("crackle").density(0.45).hpf(1100).decay(0.15).sustain(0).gain(0.25).late(0.05)
    )` },
  { id: 'moth_hurt', name: 'Moth hurt', desc: 'A dusty wing burst and a thin falling squeak.',
    len: 0.22, tail: 0.12, variants: 3,
    code: v => `stack(
      s("white").bpf(${[1500, 1800, 1200][v]}).bpq(2.5).decay(0.08).sustain(0).gain(0.4),
      note("${['d5', 'f5', 'a4'][v]}").s("triangle").penv(-7).pdecay(0.07).attack(0.004).decay(0.1).sustain(0).gain(0.4)
    )` },
  { id: 'moth_death', name: 'Moth death', desc: 'The wings crumple, a puff of dust blooms, the squeak drops and the body settles.',
    len: 1.2, tail: 0.45, variants: 2,
    code: v => `stack(
      s("white").bpf(1200).bpq(3).tremolo(${[22, 16][v]}).tremolodepth(0.9).attack(0.02).decay(0.65).sustain(0).gain(0.32),
      note("${['d4', 'eb4'][v]}").s("triangle").penv(-12).pdecay(0.6).attack(0.02).decay(0.7).sustain(0).vib(5).vibmod(0.15).gain(0.35),
      s("pink").bpf(700).bpq(1.5).attack(0.03).decay(0.4).sustain(0).gain(0.3).late(0.08),
      s("sbd").decay(0.18).pdecay(0.08).penv(22).lpf(1200).gain(0.4).late(0.68),
      s("pink").bpf(600).bpq(1.5).attack(0.04).decay(0.35).sustain(0).gain(0.25).late(0.74)
    )` },

  // --- Lantern: a bell-lantern that fires bolts (small tolls, flare, flame bolts) ----------------
  { id: 'lantern_tele', name: 'Lantern telegraph', desc: 'A small bell begins to toll warm and a flame draws in with a rising hiss; a latch ticks.',
    len: 0.55, tail: 0.22, variants: 2,
    code: v => `stack(
      note("${['d4', 'a3'][v]}").s("sine").fm(3).fmh(3.51).fmdecay(0.35).fmsustain(0).decay(0.45).sustain(0).gain(0.45),
      s("white").bpf(1800).bpq(3).bpenv(2).bpdecay(0.4).attack(0.1).decay(0.1).sustain(0.5).release(0.05).gain(0.3),
      note("${['d5', 'f5'][v]}").latch().gain(0.3).late(0.84)
    )` },
  { id: 'lantern_fire', name: 'Lantern bolt', desc: 'A bell-like ping and a flare of flame as the lantern looses its bolt.',
    len: 0.34, tail: 0.22, variants: 2,
    code: v => `stack(
      note("${['d5', 'f5'][v]}").s("sine").fm(3.5).fmh(3.51).fmdecay(0.18).fmsustain(0).decay(0.28).sustain(0).gain(0.5),
      s("white").bpf(${[1900, 1500][v]}).bpq(2).decay(0.15).sustain(0).gain(0.4),
      s("sbd").decay(0.14).pdecay(0.06).penv(22).lpf(1600).gain(0.4)
    )` },
  { id: 'lantern_hurt', name: 'Lantern hurt', desc: 'The bell casing is dented: a short out-of-tune toll with a metallic knock.',
    len: 0.25, tail: 0.15, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'a4'][v]}").s("sine").fm(4).fmh(3.51).fmdecay(0.08).fmsustain(0).decay(0.14).sustain(0).gain(0.55),
      s("sbd").decay(0.16).pdecay(0.07).penv(22).lpf(1500).gain(0.45),
      s("white").bpf(2300).bpq(1.5).decay(0.07).sustain(0).gain(0.25)
    )` },
  { id: 'lantern_death', name: 'Lantern death', desc: 'The lantern tolls low and slow while its flame gutters out and the chain rings once.',
    len: 1.25, tail: 0.55, variants: 2,
    code: v => `stack(
      note("${['d2', 'c2'][v]}").s("sine").fm(2.2).fmh(1.41).fmdecay(0.9).fmsustain(0.05).attack(0.004).decay(1.1).sustain(0).release(0.2).lpf(2200).gain(0.5),
      s("white").bpf(1500).bpq(1.4).attack(0.02).decay(0.65).sustain(0).gain(0.3).late(0.05),
      note("${['a4', 'f4'][v]}").s("sine").fm(3).fmh(3.51).fmdecay(0.15).fmsustain(0).decay(0.3).sustain(0).gain(0.3).late(0.55)
    )` },

  // --- Kiln: an erupting kiln spitting slag (rumble, heat, debris) -------------------------------
  { id: 'kiln_tele', name: 'Kiln telegraph', desc: 'The kiln groans and rumbles from within while slag crackles and heat whines up.',
    len: 0.65, tail: 0.2, variants: 2,
    code: v => `stack(
      note("${['d1', 'c1'][v]}").s("sawtooth").lpf(340).lpenv(3.5).lpdecay(0.5).attack(0.14).decay(0.1).sustain(0.65).release(0.06).distort(1.8).gain(0.5),
      s("crackle").density(${[0.5, 0.65][v]}).hpf(1300).decay(0.5).sustain(0).gain(0.35),
      s("white").bpf(700).bpq(2.2).bpenv(2.5).bpdecay(0.5).attack(0.15).decay(0.1).sustain(0.5).release(0.05).gain(0.3)
    )` },
  { id: 'kiln_fire', name: 'Kiln eruption', desc: 'The kiln erupts: a low blast, a gout of flame and hot slag spitting outward.',
    len: 0.6, tail: 0.35, variants: 2,
    code: v => `stack(
      s("sbd").hammer().gain(0.85),
      s("white").bpf(${[1000, 800][v]}).bpq(1.5).attack(0.006).decay(0.35).sustain(0).gain(0.45),
      s("crackle").density(0.7).hpf(1400).decay(0.4).sustain(0).gain(0.4).late(0.05),
      note("${['d2', 'c2'][v]}").s("sawtooth").lpf(600).penv(-7).pdecay(0.25).decay(0.35).sustain(0).distort(1.5).gain(0.35)
    )` },
  { id: 'kiln_hurt', name: 'Kiln hurt', desc: 'A dull clay-and-iron thud with a short hiss and a bending grot.',
    len: 0.25, tail: 0.15, variants: 3,
    code: v => `stack(
      s("sbd").decay(0.17).pdecay(0.08).penv(24).lpf(1300).gain(0.55),
      s("white").bpf(2200).bpq(1.4).decay(0.1).sustain(0).gain(0.3),
      note("${['d3', 'eb3', 'c3'][v]}").s("sawtooth").lpf(800).penv(-5).pdecay(0.08).decay(0.12).sustain(0).gain(0.3)
    )` },
  { id: 'kiln_death', name: 'Kiln death', desc: 'The kiln cracks open with a heavy fall, its fire hisses out and hot rubble settles.',
    len: 1.4, tail: 0.6, variants: 3,
    code: v => `stack(
      s("sbd").hammer().gain(0.95),
      s("crackle").density(0.65).hpf(1200).decay(0.9).sustain(0).gain(0.4).late(0.05),
      s("white").bpf(1500).bpq(1.3).attack(0.02).decay(0.8).sustain(0).gain(0.35).late(0.12),
      note("${['d2', 'c2', 'eb2'][v]}").s("sawtooth").lpf(600).penv(-10).pdecay(0.8).attack(0.02).decay(1.0).sustain(0).distort(1.6).gain(0.4).late(0.1),
      s("sbd").decay(0.25).pdecay(0.1).penv(26).lpf(1400).gain(0.5).late(0.7)
    )` },

  // --- Censer: a swinging censer (chain, incense smoke, metal cup) ------------------------------
  { id: 'censer_tele', name: 'Censer telegraph', desc: 'The chain swings tight with a creak and rattle while a smoky hiss rises.',
    len: 0.55, tail: 0.2, variants: 2,
    code: v => `stack(
      s("crackle").density(${[0.45, 0.6][v]}).hpf(1500).comb(0.55).decay(0.4).sustain(0).gain(0.4),
      note("${['d2', 'c2'][v]}").s("sawtooth").bpf(450).bpq(4).penv(6).pdecay(0.35).attack(0.08).decay(0.1).sustain(0.5).release(0.05).vib(8).vibmod(0.1).gain(0.35),
      s("white").bpf(1600).bpq(3).bpenv(2).bpdecay(0.4).attack(0.1).decay(0.1).sustain(0.45).release(0.05).gain(0.25)
    )` },
  { id: 'censer_fire', name: 'Censer swing', desc: 'The incense cup sweeps through the air: a smoky whoosh, a chain rattle and a dull clank.',
    len: 0.4, tail: 0.25, variants: 2,
    code: v => `stack(
      s("white").bpf(${[700, 900][v]}).bpq(2.2).bpenv(2).bpdecay(0.2).attack(0.04).decay(0.26).sustain(0).gain(0.45),
      s("crackle").density(0.45).hpf(1500).comb(0.5).decay(0.26).sustain(0).gain(0.35).late(0.04),
      note("${['d4', 'f4'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.15).fmsustain(0).decay(0.24).sustain(0).gain(0.45)
    )` },
  { id: 'censer_hurt', name: 'Censer hurt', desc: 'The metal cup clinks and a small puff of incense escapes.',
    len: 0.22, tail: 0.13, variants: 3,
    code: v => `stack(
      note("${['d4', 'f4', 'a4'][v]}").s("sine").fm(4.5).fmh(2.76).fmdecay(0.07).fmsustain(0).decay(0.12).sustain(0).gain(0.55),
      s("pink").bpf(900).bpq(2).decay(0.08).sustain(0).gain(0.3),
      s("sbd").decay(0.15).pdecay(0.07).penv(22).lpf(1500).gain(0.4)
    )` },
  { id: 'censer_death', name: 'Censer death', desc: 'The chain snaps and runs out, the censer falls clanging to the floor and its smoke vents away.',
    len: 1.3, tail: 0.55, variants: 3,
    code: v => `stack(
      s("crackle").density(0.7).hpf(1400).comb(0.55).decay(0.55).sustain(0).gain(0.4),
      note("${['d5', 'f5', 'a4'][v]}").s("sine").fm(4).fmh(2.76).fmdecay(0.1).fmsustain(0).decay(0.18).sustain(0).gain(0.4).late(0.15),
      s("white").bpf(1500).bpq(1.4).attack(0.03).decay(0.65).sustain(0).gain(0.32).late(0.08),
      s("sbd").hammer().decay(0.45).lpf(1400).gain(0.75).late(0.55),
      note("${['d2', 'c2', 'eb2'][v]}").s("sine").fm(2.4).fmh(1.41).fmdecay(0.7).fmsustain(0).decay(0.85).sustain(0).lpf(2000).gain(0.3).late(0.55)
    )` },
];
