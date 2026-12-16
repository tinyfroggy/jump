// Presentation bookkeeping that must follow the simulation step by step (ANIM-3). Drawing code
// registers an observer here; js/game.js stepGame calls every observer once after each simulation
// step that advanced world.t. Observers only record when a pose or state began (render state kept
// off the simulation's objects): they must never change the simulation. So an animation's phase
// is a function of the simulation alone, identical at 30, 60 or 144 Hz, never of when a frame
// happened to be drawn.
const OBSERVERS = [];
export function onSimStep(fn) {
  if (!OBSERVERS.includes(fn)) OBSERVERS.push(fn);
}
export function simStepped(world) {
  for (const fn of OBSERVERS) fn(world);
}
