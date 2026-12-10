import { HITSTOP } from '../tuning.js';

// Centralised hitstop. Gameplay simulation freezes for `world.hitstop` seconds of
// fixed steps; the render loop keeps running and input keeps being captured
// (see js/game.js). Contacts take the max, never the sum, and the total is capped,
// so multiple simultaneous contacts cannot stack into a long freeze.
export function addHitstop(world, seconds) {
  if (!(seconds > 0)) return;
  world.hitstop = Math.min(HITSTOP.max, Math.max(world.hitstop || 0, seconds));
}
