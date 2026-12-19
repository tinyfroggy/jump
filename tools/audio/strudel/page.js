// Runs inside headless Chromium (tools/audio/strudel/render.mjs): evaluates one Strudel program
// and renders it offline with Strudel's own exporter (renderPatternAudio, an
// OfflineAudioContext), capturing the WAV it would have downloaded.
import * as S from '/strudel.mjs'; // served by browser.mjs next to this page

let ready = null;
async function init() {
  S.miniAllStrings();
  await S.evalScope(S, { hush() {} });
  await S.registerSynthSounds();
  S.registerZZFXSounds?.();
}
const repl = () => S.repl({ onSchedule: () => {}, transpiler: S.transpiler, getTime: () => 0 });

// Math.random seeded per program (Strudel's reverb impulses and noise draw from it), so a source
// renders the same way every time.
const realRandom = Math.random;
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

window.renderStrudel = async ({ code, cps, cycles, keep, seed = 1, sampleRate = 48000 }) => {
  ready ||= init();
  await ready;
  Math.random = seeded(seed);
  const r = repl();
  let pattern = await r.evaluate(code, false);
  if (!pattern || typeof pattern.queryArc !== 'function') throw new Error('the code did not end in a pattern');
  // Only onsets before `keep` cycles: the rest of the render is the tail (reverb, release).
  if (keep !== undefined) pattern = pattern.filterHaps(h => h.whole && h.whole.begin.valueOf() < keep - 1e-9);
  let blob = null;
  const real = URL.createObjectURL;
  URL.createObjectURL = b => { blob = b; return 'blob:captured'; };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {};
  try { await S.renderPatternAudio(pattern, cps, 0, cycles, sampleRate, 1024, false, 'x'); }
  finally { URL.createObjectURL = real; HTMLAnchorElement.prototype.click = click; Math.random = realRandom; }
  if (!blob) throw new Error('no audio was rendered');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
window.strudelReady = true;
