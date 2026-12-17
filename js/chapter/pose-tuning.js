// The few boss timing values the drawing/pose selectors read, in a leaf module (no imports) so the
// actors and hitboxes share them without importing the boss simulations (and their hitbox cycle).
// Kept under js/chapter so the engine pose module (js/entities/boss-pose.js) can read it.
export const POSE_TUNING = {
  abbess: { chimeAfter: 0.5, censerTele: [0.65, 0.55], censerHot: 0.35, censerAfter: 0.4 },
  matron: { lungeHot: 0.2 },
  weighmaster: { titheSlam: 0.16, stompHot: 0.16 },
  registrar: { windowCap: Infinity, transition: 1.6 },
};
