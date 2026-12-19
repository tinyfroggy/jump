// Runs the real-physics way-back check (way-back.js) off the page's thread.
import { loadWayBackGame, roomWayBack } from './way-back.js';

let game = null;
self.onmessage = async e => {
  let loaded;
  try { game ||= loadWayBackGame(); loaded = await game; }
  catch (err) { self.postMessage({ unavailable: String((err && err.message) || err) }); return; }
  // A room that cannot be judged says nothing about the next one.
  try { self.postMessage({ result: roomWayBack(loaded, e.data.room) }); }
  catch (err) { self.postMessage({ result: null, error: String((err && err.message) || err) }); }
};
