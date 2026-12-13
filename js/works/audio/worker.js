// The Unending Works audio: the render worker. Renders bank keys (./bank.js renderKey) off the main
// thread and transfers the samples back. One key per message, so the engine can reprioritise
// between keys (a room change moves its bed to the front).
import { renderKey } from './bank.js';

self.onmessage = e => {
  const { id, key } = e.data;
  try {
    const t = performance.now();
    const b = renderKey(key);
    self.postMessage({ id, key, ch: b.ch, loop: b.loop, loopStart: b.loopStart, loopEnd: b.loopEnd, ms: performance.now() - t }, b.ch.map(c => c.buffer));
  } catch (err) {
    self.postMessage({ id, key, error: String(err && err.message || err) });
  }
};
