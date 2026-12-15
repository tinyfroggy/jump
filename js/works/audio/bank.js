// The Unending Works audio: the buffer bank. Every buffer the game plays is rendered from a key by a
// deterministic recipe (no recorded audio, nothing downloaded):
//   sfx:<name>:<variant>     ./sfx.js           mono
//   bed:<room>               ./ambience.js      stereo loop (the whole buffer loops)
//   spot:<room>:<i>:<v>      ./ambience.js      mono
//   zone:<inst>:<root>       ./instruments.js   mono, sustained voices carry a loop region
//   hall:<name>              ./halls.js         stereo impulse response
// A rendered buffer: { ch: [Float32Array...], loop: bool, loopStart, loopEnd (samples), sec }.
import { SR } from './dsp.js';
import { SFX, renderSfx } from './sfx.js';
import { ROOMS, renderBed, renderSpot, SPOT_VARIANTS } from './ambience.js';
import { INSTRUMENTS, renderZone } from './instruments.js';
import { HALLS, renderHall } from './halls.js';
import { compileCue, CUE_NAMES } from './score.js';
import { sfxKey, bedKey, spotKey, zoneKey, hallKey } from './sched.js';
import { zoneOf } from './instruments.js';

export { SR };

export function renderKey(key) {
  const [kind, a, b, c] = key.split(':');
  if (kind === 'sfx') {
    const x = renderSfx(a, Number(b));
    return pack([x], !!SFX[a].loop, 0, x.length);
  }
  if (kind === 'bed') { const s = renderBed(a); return pack([s.L, s.R], true, 0, s.L.length); }
  if (kind === 'spot') { const x = renderSpot(a, Number(b), Number(c)); return pack([x], false); }
  if (kind === 'zone') {
    const z = renderZone(a, Number(b));
    const sus = INSTRUMENTS[a].kind === 'sus' && z.loopEnd > z.loopStart;
    // Instruments give their loop in seconds; the bank keeps samples.
    return pack([z.data], sus, Math.round(z.loopStart * SR), Math.round(z.loopEnd * SR));
  }
  if (kind === 'hall') { const h = renderHall(a); return pack([h.L, h.R], false); }
  throw new Error(`bank: unknown key ${key}`);
}
function pack(ch, loop, loopStart = 0, loopEnd = 0) {
  return { ch, loop, loopStart, loopEnd, sec: ch[0].length / SR };
}

// Key lists, in the order a session wants them.
export const sfxKeys = () => Object.entries(SFX).flatMap(([n, s]) => Array.from({ length: s.n || 1 }, (_, v) => sfxKey(n, v)));
// A room with no ambience entry (a runtime room that has not registered one) has no keys to
// load: the audio frame degrades to silence for it instead of throwing (W6-4).
export const roomKeys = room => { const def = ROOMS[room]; return def ? [bedKey(room), ...def.spots.flatMap((_, i) => Array.from({ length: SPOT_VARIANTS }, (_, v) => spotKey(room, i, v)))] : []; };
export function cueKeys(name) {
  const c = compileCue(name), m = new Set([hallKey(c.cue.hall)]);
  for (const s of Object.values(c.sections)) for (const e of s.events) m.add(zoneKey(e.inst, zoneOf(e.inst, e.midi).root));
  return [...m];
}
export const ALL_ROOMS = Object.keys(ROOMS);
export const ALL_CUES = CUE_NAMES;
export const ALL_HALLS = Object.keys(HALLS);

// A synchronous bank (Node, tests, the offline renderer): renders on first use and caches.
export function createBank() {
  const cache = new Map();
  let renderMs = 0;
  const get = key => {
    if (!cache.has(key)) { const t = now(); cache.set(key, renderKey(key)); renderMs += now() - t; }
    return cache.get(key);
  };
  return {
    get,
    info: key => { const b = get(key); return { sec: b.sec, loop: b.loop }; },
    has: key => cache.has(key),
    stats: () => ({ buffers: cache.size, bytes: [...cache.values()].reduce((n, b) => n + b.ch.reduce((m, c) => m + c.byteLength, 0), 0), renderMs }),
  };
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
