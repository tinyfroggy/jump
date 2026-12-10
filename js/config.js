export const VIEW_W = 384;
export const VIEW_H = 216;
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

export const CAMERA = { leadX: 24, leadY: 16, follow: 8, shakeDecay: 20 };
