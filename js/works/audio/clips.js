// The Unending Works audio: music made of files. A Strudel cue (./pack.js PACK.cues, rendered by
// tools/audio/strudel/render.mjs) is a list of sections, one file per stem; loop sections loop
// seamlessly at exactly their length. compileClip() gives it the shape of a compiled score cue
// (./score.js compileCue), so the transport (./sched.js) plays it with the same rules: phrase and
// bar boundaries, intensity mixes per stem, stings, pause. Each section is one "clip" event per
// stem at its first unit, lasting the whole section (a unit is one beat).
import { PACK } from './pack.js';

export const clipKey = file => `clip:${file}`;

export function compileClip(name, P = PACK.cues[name]) {
  if (!P) throw new Error(`no clip cue ${name}`);
  const secPerUnit = 60 / P.bpm, unitsPerBar = P.beats || 4;
  const sections = {}, stems = new Set();
  for (const s of P.sections) {
    const units = s.bars * unitsPerBar;
    const events = Object.entries(s.stems).map(([stem, [file, sec]]) => {
      stems.add(stem);
      return { at: 0, dur: units, stem, clip: true, key: clipKey(file), lenU: sec / secPerUnit, inst: 'clip', midi: 0, vel: 1 };
    });
    sections[s.id] = { units, events };
  }
  const form = P.sections.map(s => s.id);
  const loopFrom = P.once ? 0 : Math.max(0, form.findIndex((id, i) => P.sections[i].loop));
  const length = form.reduce((n, id) => n + sections[id].units, 0);
  const loopStart = form.slice(0, loopFrom).reduce((n, id) => n + sections[id].units, 0);
  const cue = { bpm: P.bpm, meter: [unitsPerBar, 4], phrase: P.phrase || 4, hall: null, mix: P.mix || { calm: {} }, form, loopFrom, once: !!P.once, clip: true };
  return { name, cue, unitsPerBar, sections, length, loopStart, once: !!P.once, secPerUnit, stems: [...stems], clip: true };
}

export const hasClipCue = name => !!PACK.cues[name];
export const clipKeys = name => {
  const P = PACK.cues[name];
  return P ? P.sections.flatMap(s => Object.values(s.stems).map(([f]) => clipKey(f))) : [];
};
