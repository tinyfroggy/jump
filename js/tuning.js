// Central gameplay tuning. Every value here is live-editable from the browser
// console through window.JUMP.tuning (e.g. JUMP.tuning.sniper.recoilX = 600).
// Times are seconds, speeds px/s, accelerations px/s^2, distances px.
// Values marked "experimental" are starting points from BIT-TASKS.md.
import { DEFAULTS } from './config.js';

// Cooldown model for firearms. 'independent' (default, experimental): every weapon
// owns its own firing cooldown. 'shared': the original single global cooldown,
// kept for comparison (toggle with C while the debug overlay is open).
export const ARSENAL = {
  cooldownMode: 'independent',
  sharedAutoSwapCooldown: 0.15, // shared mode only: original auto-swap clamp
  // Sequence mode: when the machine gun hands over to the next weapon. 'release' (approved
  // default, M2.1): when the trigger is released after at least one shot (each burst is one
  // step; the rest of the magazine is kept). 'empty': only once the magazine is empty (M2
  // experiment, ?mgseq=empty). See reports/m2-game-feel/09 and reports/m2.1-final-approval.
  sequenceMg: DEFAULTS.sequenceMg,
  kickTime: 0.06, kickPixels: 2,
};

export const SWORD = {
  // Dash (experimental full directional dash from ground and air)
  dashSpeed: 420, dashTime: 0.15, dashKeep: 0.45,
  // 'aware' keeps speed the player already had along the dash direction when it is
  // faster than dashSpeed (never adds to it). 'fixed' is the original behaviour.
  momentumMode: 'aware',
  dashCharges: 1, rechargeDelay: 0.3, recharge: 0.6,
  groundDashUsesCharge: true, // one shared charge for ground and air dashes
  groundDownProject: true, // grounded + aim below horizontal -> slide along the floor
  ghostChance: 0.5,
  // Slash
  cooldown: 0.4, slashTime: 0.18, reach: 22, arcDot: 0.15, sweep: 1.1,
  damage: 1, knock: 220, lift: 80,
  // Timing windows (from activation)
  deflectWindow: 0.1, invulnTime: 0.125,
  // Rewards
  rewardCooldown: 0.1, // remaining cooldown clamp after an airborne hit or a deflect
  pogoV: 320, pogoAimY: 0.5, pogoKeepX: 0.7, // pogoKeepX: horizontal speed kept when a pogo interrupts a dash
  buffer: 0.067, // ~8 steps: a press just before the cooldown ends still counts
};

export const DEFLECT = {
  speedScale: 1.25,
  radius: 3, // hostile projectile radius used for sword and body checks
};

export const HITSTOP = {
  hit: 0.025, pogo: 0.03, deflect: 0.05,
  max: 0.06, // never freeze longer than this, however many contacts stack up
};

export const PISTOL = {
  cooldown: 0.35, rounds: 2, reloadDelay: 0.6, reload: 1.4,
  speed: 720, life: 0.6,
  recoil: 300, perpKeep: 0.25, dashTime: 0.16, dashGravity: 0.12, wallLock: 0.08,
  knock: 140, lift: 40, damage: 3,
};

// Sniper movement is anisotropic: the recoil target is (recoilX * |aim.x|, recoilY * |aim.y|)
// opposite the aim, so a flat shot throws you far and a vertical shot barely lifts you.
export const SNIPER = {
  cooldown: 0.55, rounds: 1, reloadDelay: 0.6, reload: 2.0,
  speed: 1500, life: 0.5,
  recoilX: 550, recoilY: 100, perpKeep: 0.25, dashTime: 0.2, dashGravity: 0.12, wallLock: 0.14,
  knock: 260, lift: 60, damage: 5, tracerLife: 0.12,
};

// RPG self-push only comes from an explosion caused by terrain contact.
export const RPG = {
  cooldown: 1.4,
  speed: 300, life: 2.5,
  radius: 52, minPush: 230, maxPush: 560, upBias: 110,
  counterKeep: 0.3, wallLock: 0.12,
  enemyRange: 1.2, enemyPush: 420, enemyLift: 120, enemyDamage: 2,
};

// Machine gun: firing cadence and movement are decoupled. Movement is a continuous
// thrust applied every simulation step while the gun is actually firing.
export const MACHINEGUN = {
  cooldown: 1 / 30, rounds: 50, reloadDelay: 1.0, reload: 0.08,
  speed: 660, life: 0.5, spread: 0.07,
  airThrust: 480, airMaxPush: 210, // push away from the aim along the horizontal axis
  slowFall: 110, slowFallBrake: 1400, // target fall speed when aiming straight down
  downAimMin: 0.3, downAimFull: 0.85, // aim.y range that blends into the slow fall
  downThrust: 480, // aiming up pushes you down (fast fall)
  airLock: 0.1, groundSlow: 0.35, slowTime: 0.12,
  knock: 45, lift: 10, damage: 0.14,
  // Aerial mode (M2 phase 4; dev key N in the debug overlay, or ?mg=current|support|ground):
  //   'ground'  - APPROVED DEFAULT (M2.1): support + proximity ground effect near terrain below
  //   'current' - M1 behaviour, kept for comparison and baseline tests
  //   'support' - slightly stronger aerial support when firing down (comparison only)
  airMode: DEFAULTS.mgAir,
  support: { slowFall: 80, slowFallBrake: 1800 },
  // Ground effect: active only while airborne, firing the MG with ammo, aiming down and with
  // solid terrain straight below within `range` px of the feet (3 rays: left, centre, right).
  // Strength rises smoothly from 0 at `range` to 1 at `full`; aim scales it from 0 at
  // aim.y = aimMin to 1 at aimFull. Lift cancels gravity x `lift` x strength (hovers where
  // strength = 1/lift, ~37 px), damping (per second) removes bounce, and the effect can never
  // push the player up faster than `riseMax`.
  ground: { range: 60, full: 26, aimMin: 0.6, aimFull: 0.95, lift: 1.25, damp: 18, riseMax: 45, smooth: 30 },
};
export const MG_AIR_MODES = ['current', 'support', 'ground'];

export const HOOK = {
  cooldown: 0.35,
  speed: 700, range: 300, retract: 900, stowDist: 10, substep: 2,
  pullPlayer: 430, maxPullTime: 1.2, arriveDist: 8, stuckFrames: 2, stuckRatio: 0.3, slingshot: 0.8,
  snapSteps: 12, hugSteps: 4, lipReach: 16, lipStep: 8,
  grabPad: 2, grabFlash: 0.15, pullEnemy: 380, dropDist: 18, dropStun: 0.6, dropToss: 60,
  maxReelTime: 1.2, reelStuckFrames: 12, // enemy reel ends like the player pull: timeout or stuck (P6-2)
};

// Sandbox training turret (development-stage enemy).
export const TURRET = {
  interval: 1.4, speed: 150, life: 4, telegraph: 0.35, stun: 1.5, hp: Infinity,
};

export const PLAYER_HIT = { flash: 0.3 };
