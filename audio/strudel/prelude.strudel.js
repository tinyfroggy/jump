// JUMP · The Unending Works — the shared Strudel palette.
// tools/audio/strudel/render.mjs prepends this file to every program, so every sound in the game
// is built from the same instruments. Plain Strudel (https://strudel.cc/learn/): register() adds
// chainable pattern methods, e.g. note("d2").ironbass().
//
// Identity: a factory that has become an organism. Tonal centre D; Phrygian (D Eb F G A Bb C)
// with the tritone Ab for dread. Metal is inharmonic FM (ratios 1.41, 2.76, 3.51); air is
// band-passed noise; voices are sawtooth through vowel formants; the floor is a distorted sub.
const KEY = 'D:phrygian';
const DREAD = 'D:locrian';

// --- metal -------------------------------------------------------------------------------------
// A struck anvil / plate: bright inharmonic FM, short.
register('anvil', (pat) => pat.s('sine').fm(5).fmh(2.76).fmdecay(0.18).fmsustain(0).attack(0.001).decay(0.7).sustain(0).release(0.05));
// A heavy cast-iron toll: slow, dark, long ring.
register('toll', (pat) => pat.s('sine').fm(2.2).fmh(1.41).fmdecay(1.2).fmsustain(0.1).attack(0.002).decay(4).sustain(0).release(0.5).lpf(2600));
// A small bell of the Registry (glassy, high).
register('bell', (pat) => pat.s('sine').fm(3).fmh(3.51).fmdecay(1.4).fmsustain(0).attack(0.001).decay(2.6).sustain(0).release(0.3));
// A metal rod scraped (rough, sustained FM with noise).
register('scrape', (pat) => pat.s('sawtooth').fm(1.5).fmh(4.13).noise(0.4).bpf(1800).bpq(3).attack(0.03).release(0.2));

// --- percussion ----------------------------------------------------------------------------------
// A piston strike: a pitched thump with grit.
register('piston', (pat) => pat.s('sbd').decay(0.45).pdecay(0.25).penv(30).distort(1.4).lpf(2400));
// A drop hammer: deeper, longer, saturated.
register('hammer', (pat) => pat.s('sbd').decay(0.9).pdecay(0.4).penv(40).distort(2.2).lpf(1500));
// Exhaust / steam: noise in a band, quick release.
register('steam', (pat) => pat.s('white').bpf(3200).bpq(1.2).attack(0.005).decay(0.25).sustain(0).release(0.05));
// A chain rattle: crackle through a comb.
register('chain', (pat) => pat.s('crackle').density(0.6).hpf(1400).comb(0.55).decay(0.35).sustain(0));
// A dead click / latch (UI and mechanisms).
register('latch', (pat) => pat.s('square').decay(0.025).sustain(0).hpf(900).lpf(5200));

// --- tone ----------------------------------------------------------------------------------------
// The floor: a sub that growls when pushed.
register('ironbass', (pat) => pat.s('sawtooth').lpf(240).lpq(6).lpenv(2.5).lpdecay(0.18).lpsustain(0.2).distort(1.6).attack(0.004).decay(0.4).sustain(0.5).release(0.25));
// A long industrial drone pad.
register('drone', (pat) => pat.s('supersaw').unison(5).detune(0.25).lpf(420).lpq(2).attack(2.5).release(3.5).gain(0.55));
// The reed organ of the Works: hollow pulse, breathing.
register('reed', (pat) => pat.s('pulse').pw(0.32).lpf(1500).attack(0.08).release(0.9).tremolo(4.5).tremolodepth(0.15));
// The choir the facility grows: sawtooth through vowels, slow.
register('choir', (pat) => pat.s('sawtooth').vowel('o').lpf(1700).attack(0.9).release(2.2).vib(4.5).vibmod(0.12).gain(0.7));
// A bowed wire (thin, high, uneasy).
register('wire', (pat) => pat.s('triangle').fm(0.5).fmh(7.02).attack(0.35).release(1.5).vib(5.5).vibmod(0.18).hpf(400));
// A detuned, ring-modulated lead for threats (bosses, alarms).
register('alarm', (pat) => pat.s('sawtooth').ring(1).ringf(113).lpf(2600).distort(1.1).attack(0.01).release(0.3));

// --- space ---------------------------------------------------------------------------------------
// Reverb presets (each also picks its own orbit so rooms never share a tail by accident).
register('hall', (pat) => pat.room(0.55).roomsize(7).roomlp(5000).roomdim(4000));
register('shaft', (pat) => pat.room(0.75).roomsize(10).roomlp(3000).roomdim(1500));
register('close', (pat) => pat.room(0.2).roomsize(1.5).roomlp(7000));
