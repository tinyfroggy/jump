// Approved gameplay defaults (M2.1 final designer decisions). Normal launches use exactly these;
// saved player settings, URL parameters and debug-overlay keys only override them as documented
// in reports/m2.1-final-approval/03-settings-and-save-migration.md.
export const DEFAULTS = Object.freeze({
  camera: 'D', // look-ahead camera with the wide 480x270 framing
  hud: 'C', // current weapon + next weapon
  mgAir: 'ground', // machine-gun proximity ground effect
  switching: 'assisted', // for new players; Manual / Assisted / Sequence are all player choices
  sequenceMg: 'release', // Sequence: the machine gun hands over when the trigger is released
});

// Live bindings: camera mode D uses a fixed wider framing (480x270 = exactly x4 on a 1080p
// screen, versus 384x216 = x5) through setViewSize. Never a fractional zoom. The other camera
// modes (developer comparison only) restore 384x216.
export let VIEW_W = 480;
export let VIEW_H = 270;
export const BASE_VIEW = Object.freeze({ w: 384, h: 216 });
export const WIDE_VIEW = Object.freeze({ w: 480, h: 270 });
export function setViewSize(w, h) {
  VIEW_W = w;
  VIEW_H = h;
}
export const TILE = 16;
export const STEP = 1 / 120;
export const MAX_SPEED = 900;

export const MOVE = {
  maxRun: 110,
  accelGround: 1400, accelAir: 900,
  frictionGround: 1600, frictionAir: 450,
  overspeedGround: 700, overspeedAir: 90,
  gravity: 900, maxFall: 430,
  jumpV: 290, jumpCut: 0.45, apexBand: 40, apexGravity: 0.6,
  coyote: 0.1, buffer: 0.12,
  airJumps: 1, airJumpV: 270,
  wallSlide: 70, wallJumpVX: 170, wallJumpVY: 275, wallLock: 0.14,
};

export const CHARGE = { time: 0.6, delay: 0.3 };

export const CAMERA = {
  leadX: 24, leadY: 16, follow: 8, shakeDecay: 20, // mode A (M1 baseline)
  // Modes A-E (M2 phase 5). D is the approved default (M2.1); the others stay available for
  // comparison through the debug overlay (V) or ?cam=A..E. See js/render/camera.js.
  mode: DEFAULTS.camera,
  deadX: 16, deadY: 12, // B/C/D: deadzone half-size around the view centre (px)
  rate: 10, // B/C/D/E: exponential follow rate (1/s), frame-rate independent
  maxOffX: 120, maxOffY: 72, // B/C/D: the player can never get further than this from centre
  lookTime: 0.35, lookMax: 72, lookRate: 3, // C/D: horizontal look-ahead = vx * lookTime, eased
  lookMin: 40, // C/D: below this |vx| the look-ahead eases back to 0
  fallLook: 48, fallFrom: 220, // C/D: look down while falling faster than fallFrom
  aimLead: 8, aimRate: 6, // C/D: small aim lead (travel has priority over aim)
  roomRate: 9, roomPan: 0.45, // E: follow rate inside a tall room (1/s); room-to-room pan length (s)
};
export const CAMERA_MODES = ['A', 'B', 'C', 'D', 'E'];

// HUD (M2 phase 6): A full weapon row (M1), B current weapon only, C current + next weapon.
// C is the approved default (M2.1); dev key U (debug overlay) or ?hud=A|B|C for comparison.
export const HUD = { mode: DEFAULTS.hud };
export const HUD_MODES = ['A', 'B', 'C'];
