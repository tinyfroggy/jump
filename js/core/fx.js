// Presentation scalars written by the player's settings (js/core/settings.js). Read only by
// drawing code. Changing them never changes the simulation: shake still draws the same random
// numbers (only the drawn offset is scaled) and particles still exist (only fewer are drawn).
export const FX = {
  shake: 1,        // 0..1 screen-shake strength
  particles: 1,    // 1 = all, 0.4 = reduced, 0 = none (gameplay effects such as muzzle flashes stay)
  flashes: 1,      // 1 = normal, 0.35 = reduced (hazard flash, hit flashes)
  textScale: 1,    // 1 or 1.25 (large text)
  contrast: false, // high-contrast panels
  fps: false,      // frame-rate counter
};
