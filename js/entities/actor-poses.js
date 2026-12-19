// Pure pose/frame selection for the built-in Works foes, shared by the actor drawings and
// hitboxes.js (one source of truth, no copied timings). Lives under js/entities so hitboxes.js
// resolves every built-in kind regardless of import order (R-ART-ACTORS-11): the Works actor
// modules import these functions for their drawing hooks instead of only registering them by
// side effect. No DOM, no canvas.
import { ENV_OPTS } from '../env/env.js';
import { wrapIndex, onceFrame, clampIndex, loopFrame } from '../core/frames.js';
import { FOES } from '../chapter/enemy-tuning.js';
import { EXTRA } from '../chapter/extra-tuning.js';
import { showHit, posTime, anim, poseFrame, FOE_FRAMES } from './pose-clock.js';
import { salvagerPose, trackerPose } from './foe-motion.js';

// --- base Works foes: the sheet state/frame each drawing selects --------------------------------
export function salvagerSheetPose(e, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const i = salvagerPose(e, opts.reduceMotion);
  if (i < 8) return { state: 'crawl', frame: i };
  if (i === 8) return { state: 'hurt', frame: 0 };
  if (i === 9) return { state: 'air', frame: 0 };
  if (i === 10) return { state: 'alert', frame: 0 };
  if (i === 11 || i === 12) return { state: 'windup', frame: i - 11 };
  return { state: 'idle', frame: i === 13 ? 1 : 0 };
}

export function trackerSheetPose(e, world, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const i = trackerPose(e, world && world.player, opts.reduceMotion);
  return i === 16 ? { state: 'shut', frame: 0 } : i >= 8 ? { state: 'chase', frame: i - 8 } : { state: 'idle', frame: i };
}

export function choirPose(e, world, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const t = world && Number.isFinite(world.t) ? world.t : 0;
  let i;
  if (e.clangT > 0) i = 10;
  else if (e.turnT < 0) i = 11;
  else if (e.stunT > 0) i = 9;
  else if (e.turnT > FOES.bulwark.turnDelay * .55) i = 9;
  else if (e.turnT > 0) i = 8;
  else if (Math.abs(e.vx) > 1) i = wrapIndex(posTime(e.animT) * 20, 8);
  else i = wrapIndex(t * 2, 2);
  if (i < 8) return { state: 'advance', frame: i };
  if (i === 8 || i === 9) return { state: 'look', frame: i - 8 };
  if (i === 10) return { state: 'clang', frame: 0 };
  return { state: 'yank', frame: 0 };
}

export function carrierPose(e, world, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const x = e.x + e.w / 2, y = e.y + e.h / 2, p = world && world.player;
  const near = p && Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y) <= FOES.pod.reach;
  const i = opts.reduceMotion ? 0 : clampIndex(Math.round(1.5 + 1.5 * Math.sin(posTime(e.animT) * 2.4)), 4);
  return { state: near ? 'ready' : 'breathe', frame: i };
}

// The frame index the Piston draws (shared with the combat hurtbox); Reduce Motion/Reduce Flashes
// hold the wind-up key frame steady.
export function pistonPose(e, opts = ENV_OPTS) {
  if (e.stunT > 0 && e.state !== 'stunned') return 7;
  if (e.state === 'stunned') return 7;
  if (e.sm === 'up') return (e.smT || 0) > 0.42 ? 9 : 8;
  if (e.sm === 'upRec') return (e.smT || 0) < 0.18 ? 9 : 8;
  if (e.state === 'charge') return 6;
  if (e.state === 'windup') return opts.reduceMotion || opts.reduceFlashes ? 4 : 4 + wrapIndex(posTime(e.animT) * 14, 2);
  if (Math.abs(e.vx || 0) > 2) return wrapIndex(posTime(e.animT) * 8, 4);
  return 0;
}
export function pistonSheetPose(e, world, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  const i = pistonPose(e, opts);
  if (i < 4) return { state: 'walk', frame: i };
  if (i <= 5) return { state: 'windup', frame: i - 4 };
  if (i === 6) return { state: 'charge', frame: 0 };
  if (i === 7) return { state: 'stunned', frame: 0 };
  return { state: 'up', frame: i - 8 };
}

// The Revenant's cut frame tables (the drawing and the hitbox read the same frames).
export const SWING_FIRST = 16, SWING_N = 5, RAISE = SWING_FIRST + SWING_N;   // 16-20 swing, 21 mid-raise
const R0 = 22, T0 = 30, S0 = 35, D0 = 40;
// Every cut: its windup frames, its swing frames and its follow-through frames.
export const CUT_FRAMES = {
  cleave: { wind: [13, RAISE, 8], swing: [16, 17, 18, 19, 20], after: [14, 15] },
  rise: { wind: [R0, R0 + 1], swing: [R0 + 2, R0 + 3, R0 + 4, R0 + 5, R0 + 6], after: [R0 + 7, 15] },
  thrust: { wind: [T0, T0 + 1], swing: [T0 + 2, T0 + 3], after: [T0 + 4, 15] },
  sweep: { wind: [S0], swing: [S0 + 1, S0 + 2, S0 + 3, S0 + 4, S0 + 1], after: [S0 + 1, 15] },
  rend: { wind: [13, D0], swing: [D0 + 1, D0 + 2], after: [D0 + 3, 15] },
};
export function revenantPose(e) {
  if (e.stunT > 0) return 12;
  const t = posTime(e.stateT);
  switch (e.state) {
    case 'blinkOut': return t < posTime(e.blinkT) * 0.5 ? 5 : 6;
    case 'phase': return 5;
    case 'blinkIn': return 7;
    case 'slashWind': {
      const f = (CUT_FRAMES[e.cut] || CUT_FRAMES.cleave).wind, k = t / (posTime(e.windT) || (e.hot ? 0.2 : 0.26));
      if (f === CUT_FRAMES.cleave.wind) return k < 0.3 ? 13 : k < 0.55 ? RAISE : 8;
      return f[clampIndex(Math.floor(k * f.length), f.length)];
    }
    case 'slash': { const f = (CUT_FRAMES[e.cut] || CUT_FRAMES.cleave).swing; return f[clampIndex(Math.floor((t / (posTime(e.slashT) || 0.2)) * f.length), f.length)]; }
    case 'aim': return 10;
    case 'beam': return 11;
    case 'recover': { const f = (CUT_FRAMES[e.cut] || CUT_FRAMES.cleave).after; return e.after === 'slash' && t < 0.14 ? f[0] : t < 0.3 ? 15 : 4; }
    default: return Math.abs(e.vx || 0) > 2 ? wrapIndex(posTime(e.animT) * 7, 4) : 4;
  }
}
export function revenantSheetPose(e, opts = ENV_OPTS) {
  if (showHit(e, opts)) return { state: 'hit', frame: 0 };
  return { state: 'all', frame: revenantPose(e) };
}

// --- bespoke extra foes: anim-driven sheet state/frame ------------------------------------------
// The chant and the release play once over EXTRA.cantor.chant / .release from their first frame.
export const CANTOR_ANIM = anim('cantor', { fps: { watch: 6, _: 12 }, once: { chant: 'chant', release: 'release' } });
export function cantorPose(e) {
  const state = e.stunT > 0 ? 'rest' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, CANTOR_ANIM) };
}

// The wind-up hoists the censer over EXTRA.censer.windup and the swing sweeps over its swing time,
// both from their first frame (pose-clock.js); stalking and swaying loop on animT.
export const CENSER_ANIM = anim('censer', { fps: { watch: 6, _: 11 }, once: { windup: 'windup', swing: 'swing' } });
export function censerPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'recover' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, CENSER_ANIM) };
}

// The rattle and the burst play once over EXTRA.mimic.rattle / .burst from their first frame; the
// shell closes over the last CLOSE seconds of EXTRA.mimic.open.
export const MIMIC_ANIM = anim('mimic', { fps: { _: 7 }, once: { rattle: 'rattle', burst: 'burst' } });
const CLOSE = 0.2;
export function mimicPose(e, opts = ENV_OPTS) {
  let state = e.state || 'sealed';
  let frame = poseFrame(e, state, MIMIC_ANIM);
  const closeAt = EXTRA.mimic.open - CLOSE;
  if (state === 'open' && (e.t || 0) >= closeAt && !opts.reduceMotion) {
    state = 'closing';
    frame = onceFrame((e.t || 0) - closeAt, CLOSE, FOE_FRAMES);
  }
  return { state, frame };
}

// The mark plays once over EXTRA.veil.mark from its first frame; the dive (it ends where it lands)
// loops on its own clock from its first frame.
export const VEIL_ANIM = anim('veil', { fps: { watch: 6, _: 12 }, once: { mark: 'mark' }, local: { dive: 12 } });
export function veilPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'spent' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, VEIL_ANIM) };
}

// The aim and the volley play once over EXTRA.spindle.aim / .volley from their first frame.
export const SPINDLE_ANIM = anim('spindle', { fps: { watch: 6, _: 11 }, once: { aim: 'aim', volley: 'volley' } });
export function spindlePose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'spent' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, SPINDLE_ANIM) };
}

// The poise and the cleave play once over EXTRA.reaver.poise / .cleave from their first frame.
export const REAVER_ANIM = anim('reaver', { fps: { stalk: 13, _: 7 }, once: { poise: 'poise', cleave: 'cleave' } });
export function reaverPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'recover' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, REAVER_ANIM) };
}

// The seal and the burst play once over EXTRA.moth.seal / .burst from their first frame.
export const MOTH_ANIM = anim('moth', { fps: { watch: 7, _: 13 }, once: { seal: 'seal', burst: 'burst' } });
export function mothPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'spent' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, MOTH_ANIM) };
}

// The stoking and the eruption play once over EXTRA.kiln.stoker / .erupt from their first frame.
export const KILN_ANIM = anim('kiln', { fps: { scuttle: 11, _: 7 }, once: { stoker: 'stoker', erupt: 'erupt' } });
export function kilnPose(e) {
  const s = e.stunT > 0 || e.grabbed ? 'vent' : (e.state || 'watch');
  return { state: s, frame: poseFrame(e, s, KILN_ANIM) };
}

// The toll and the flare play once over EXTRA.lantern.toll / .flare from their first frame.
export const LANTERN_ANIM = anim('lantern', { fps: { watch: 6, _: 12 }, once: { toll: 'toll', flare: 'flare' } });
export function lanternPose(e) {
  const state = e.stunT > 0 || e.grabbed ? 'dim' : (e.state || 'watch');
  return { state, frame: poseFrame(e, state, LANTERN_ANIM) };
}

// --- Oculist: body pose family (hover/warn/attack/recover) and the banked frame 0..6 -----------
const BANK_COUNT = 7;
const clamp = (v, a, b) => (v < a ? a : (v > b ? b : v));
export function normalizeState(state) {
  if (state === 'warn' || state === 'warning' || state === 'dash' || state === 'pulseWind') return 'warn';
  if (state === 'attack' || state === 'commit' || state === 'volleyWind' || state === 'volley' || state === 'pulse') return 'attack';
  if (state === 'recover' || state === 'recovery') return 'recover';
  return 'hover';
}
export function oculistPose(e) {
  const rawState = e.stunT > 0 || e.grabbed ? 'recover' : (e.state || 'hover');
  const bank = Number.isFinite(e.bank) ? clamp(e.bank, -1, 1) : 0;
  return { rawState, state: normalizeState(rawState), bank, frame: clampIndex(Math.round(3 + bank * 3), BANK_COUNT) };
}

// --- Crucible: frame counts and state/frame picker ---------------------------------------------
// The cleave combo has its own sheet poses (returnWind/returnCut, finishWind/finishCut), picked by
// e.combo; the Forge Crown reuses the slam poses. cruciblePose returns the sheet pose in `state`
// (what the drawing blits and the hurtboxes measure) and the Knight's own state in `logical`.
export const FRAME_COUNTS = {
  patrol: 6,
  guard: 4,
  bash: 4,
  cleaveWind: 4,
  cleave: 6,
  returnWind: 4,
  returnCut: 6,
  finishWind: 4,
  finishCut: 6,
  upperWind: 3,
  upper: 5,
  leapWind: 3,
  leap: 4,
  plunge: 4,
  waveSlashWind: 4,
  waveSlash: 5,
  slamWind: 5,
  slam: 5,
  dead: 6,
};
// Strike timing: a short anticipation, the cut held on its hit frames, then the follow-through.
function strikeFrame(k) {
  if (k < 0.065) return 0;
  if (k < 0.14) return 1;
  if (k < 0.25) return 2;
  if (k < 0.52) return 3;
  return k < 0.74 ? 4 : 5;
}
function frameIndex(e, state, still) {
  if (still) {
    switch (state) {
      case 'guard': return 2;
      case 'bash': return 2;
      case 'cleaveWind': return 3;
      case 'cleave': return 2;
      case 'upperWind': return 2;
      case 'upper': return 2;
      case 'leapWind': return 2;
      case 'leap': return 2;
      case 'plunge': return e.impact ? 2 : 0;
      case 'waveSlashWind': return 3;
      case 'waveSlash': return 2;
      case 'slamWind': return 4;
      case 'slam': return 2;
      default: return 0;
    }
  }
  const t = posTime(e.stateT), d = (v, fallback) => posTime(v) || fallback;
  switch (state) {
    case 'guard': return clampIndex(Math.floor(t * 10), 4);
    case 'bash': return clampIndex(Math.floor((t / d(e.bashT, 0.24)) * 4), 4);
    case 'cleaveWind': return clampIndex(Math.floor((t / d(e.windT, 0.26)) * 4), 4);
    case 'cleave': return strikeFrame(t / d(e.cleaveT, 0.23));
    case 'upperWind': return clampIndex(Math.floor((t / d(e.windT, 0.22)) * 3), 3);
    case 'upper': return clampIndex(strikeFrame(t / d(e.upperT, 0.28)), 5);
    case 'leapWind': return clampIndex(Math.floor((t / d(e.windT, 0.24)) * 3), 3);
    case 'leap': return clampIndex(Math.floor(t * 10), 4);
    case 'plunge': return !e.impact ? 0 : clampIndex(1 + Math.floor((posTime(e.plungeLandT) / 0.20) * 3), 4);
    case 'waveSlashWind': return clampIndex(Math.floor((t / d(e.windT, 0.34)) * 4), 4);
    case 'waveSlash': return clampIndex(strikeFrame(t / d(e.waveT, 0.30)), 5);
    case 'slamWind': return clampIndex(Math.floor((t / d(e.windT, 0.40)) * 5), 5);
    case 'slam': return clampIndex(Math.floor((t / d(e.slamT, 0.28)) * 5), 5);
    default: return Math.abs(e.vx || 0) > 4 ? wrapIndex(posTime(e.animT) * 9, 6) : 0;
  }
}
export function cruciblePose(e, opts = ENV_OPTS) {
  const logical = e.state === 'crownWind' ? 'slamWind'
    : e.state === 'crown' ? 'slam'
      : FRAME_COUNTS[e.state] && e.state !== 'dead' ? e.state : 'patrol';
  let state = logical;
  if (logical === 'cleave' && e.combo) state = e.combo === 1 ? 'returnCut' : 'finishCut';
  if (logical === 'cleaveWind' && e.combo) state = e.combo === 1 ? 'returnWind' : 'finishWind';
  return { state, logical, frame: frameIndex(e, logical, !!opts.reduceMotion) };
}

// --- Pallbearer ---------------------------------------------------------------------------------
export const STATES = { rest: 6, awaken: 10, cry: 10, sink: 10 };
export function pallbearerPose(e) {
  if (e.hurtT > 0) return { state: 'cry', frame: 3 };
  const pb = e.pb || { state: 'rest', t: 0 };
  const state = pb.state || 'rest', fps = STATES[state] || 6;
  const n = Math.floor(posTime(pb.t) * fps);
  const frame = state === 'awaken' || state === 'sink' ? clampIndex(n, 8) : wrapIndex(n, 8);
  return { state, frame };
}

// --- Claude extras (Crier, Flayer, Hanged) ----------------------------------------------------
export function crierPose(e, opts = ENV_OPTS) {
  if (e.hurtT > 0 && !opts.reduceFlashes) return { state: 'hurt', frame: 0 };
  const tele = EXTRA.crier.telegraph;
  const warn = Number.isFinite(e.fireT) && e.fireT < tele && !(e.stunT > 0);
  const wt = warn ? posTime(tele - e.fireT) : 0;
  const at = posTime(e.animT);
  const ph = (Number.isFinite(e.spawnX) ? e.spawnX : Number.isFinite(e.x) ? e.x : 0) * 0.013;
  const m = warn ? loopFrame(wt, 14, 4) : loopFrame(at + ph / 2.5, 2.5, 4);
  const h = warn ? 1 : loopFrame(at + ph / 0.5, 0.5, 2);
  const bub = loopFrame(at + ph / 3, 3, 6);
  return { state: 'all', frame: m * 12 + h * 6 + bub, warn, wt };
}
export function flayerPose(e, opts = ENV_OPTS) {
  if (e.hurtT > 0 && !opts.reduceFlashes) return { state: 'hurt', frame: 0 };
  const t = posTime(e.animT);
  if (e.sm === 'needles') return { state: 'needles', frame: wrapIndex(t * 12, 2) };
  if (e.stunT > 0 || e.state === 'spent') return { state: 'spent', frame: 0 };
  if (e.state === 'lunge') return { state: 'lunge', frame: 0 };
  if (e.state === 'stare') return { state: 'stare', frame: wrapIndex(t * 16, 2) };
  return { state: 'beat', frame: wrapIndex(t * 8, 4) };
}
export function hangedPose(e, opts = ENV_OPTS) {
  if (e.hurtT > 0 && !opts.reduceFlashes) return { state: 'hurt', frame: 0 };
  const s = Math.sin(posTime(e.animT) * 2.4), k = clampIndex(Math.round((s + 1) * 1.5), 4);
  const ready = e.state === 'shiver' || e.state === 'fall' || e.state === 'low';
  return ready ? { state: 'ready', frame: k } : { state: 'idle', frame: k };
}

// --- Vesper Regent: the drawing's inputs and the hurtbox sheet's pose buckets --------------------
// The Regent is drawn live under rotations (renderVesper in js/works/art/actors/vesper.js), so its
// sheet 'vesper-regent' is a measurement sheet. Its hittable parts are the mask, robe, chest, arms
// and both stained-glass fans (owner decision); the halo orbits, beams, eclipse, curtain, lanes,
// coronet, seeds, shards, stars and the dive's trailing silk are not. Each sheet frame is the union
// of those parts over one small bucket of the drawing's continuous inputs, so the fitted hurt
// rectangles cover every pose the bucket stands for:
//   glide            hunting/dormant: |bank| bucket x beat-phase bucket (arms at rest included)
//   molt             intro/molt (the fans unfold; the Regent cannot be hurt then): fold x beat phase
//   wind, strike     a cast gathering (fold = k^2) / firing (k): |bank| x progress x beat phase
//   dive, diveWind, diveStrike   the side-on dive: tilt bucket (x beat phase while gliding)
//   arm0..arm2       the right arm in a cast, by signed bank bucket x arm-angle bucket; the left
//                    arm is the mirror of the right arm at the opposite bank
// vesperDraw() reads the inputs exactly as the drawing does (renderVesper uses it), vesperPose()
// picks the buckets, and vesperBucket() gives the ranges the sheet bakes.
export const VESPER_FRAME = { w: 160, h: 160, x: 80, y: 80 }; // the boss's (x, y) in a frame
export const VESPER_PHI = 4;
export const VESPER_BANK = [0, 0.09, 0.18, 0.27];
export const VESPER_CAST_BANK = [0, 0.03, 0.09, 0.27]; // a cast holds still: its bank decays fast
export const VESPER_WIND = [0, 0.16, 0.32, 0.48, 0.64, 0.82, 1];
export const VESPER_MOLT = [0, 0.25, 0.5, 0.75, 1];
export const VESPER_STRIKE = [0, 0.125, 0.25, 0.5, 0.75, 1];
export const VESPER_TILT = [-0.35, -0.175, 0, 0.175, 0.35];
export const VESPER_ARM_BANK = [-0.27, -0.09, 0.09, 0.27];
export const VESPER_ARM = { from: -1.6, step: 0.2, n: 16 };
export const VESPER_STATES = {
  glide: (VESPER_BANK.length - 1) * VESPER_PHI,
  molt: (VESPER_MOLT.length - 1) * VESPER_PHI,
  wind: (VESPER_CAST_BANK.length - 1) * (VESPER_WIND.length - 1) * VESPER_PHI,
  strike: (VESPER_CAST_BANK.length - 1) * (VESPER_STRIKE.length - 1) * VESPER_PHI,
  dive: (VESPER_TILT.length - 1) * VESPER_PHI,
  diveWind: VESPER_TILT.length - 1,
  diveStrike: VESPER_TILT.length - 1,
  arm0: VESPER_ARM.n,
  arm1: VESPER_ARM.n,
  arm2: VESPER_ARM.n,
};
const VESPER_REACH = { tide: -0.65, bloom: 0.3, eclipse: 0.2, shears: 1.45 };
// How far a cast raises the arm on side d (the fan cast follows the Regent's facing).
export function vesperReach(move, face, d) {
  return move === 'fan' ? 0.6 * face * d : VESPER_REACH[move] ?? 1;
}
export function vesperDraw(s, opts = ENV_OPTS) {
  const still = !!opts.reduceMotion, t = still ? 0 : s.time;
  const wind = s.state === 'wind', strike = s.state === 'strike';
  const dying = s.state === 'dying', molt = s.state === 'molt' || s.state === 'intro';
  const k = Math.min(1, s.t / (wind ? s.wind : strike ? s.duration : 1));
  const bank = still ? 0 : s.bank, face = s.facing;
  const beat = Math.sin(t * 9 + 0.45 * Math.sin(t * 9));
  const gather = wind ? k * k : strike ? Math.max(0, 1 - k * 4) : 0;
  const fold = dying ? 1 : molt ? Math.max(0, 1 - k * 1.5) : gather;
  const rush = s.move === 'rush' && (strike || k > 0.66);
  const diving = rush || Math.abs(bank) > 0.27;
  const turn = Math.min(1, Math.abs(bank) / 0.27);
  const direction = rush ? Math.sign(s.end - s.from) : Math.sign(bank);
  const tilt = rush ? (wind ? 0.28 : -0.09) : -0.35 * Math.cos(s.t * 5);
  return { still, t, wind, strike, dying, molt, k, bank, face, beat, gather, fold, rush, diving, turn, direction, tilt };
}
const bucketOf = (edges, v) => {
  for (let i = 1; i < edges.length - 1; i++) if (v < edges[i]) return i - 1;
  return edges.length - 2;
};
const phiBucket = t => {
  const tau = Math.PI * 2, phi = ((t * 9) % tau + tau) % tau;
  return Math.min(VESPER_PHI - 1, Math.floor(phi / (tau / VESPER_PHI)));
};
export function vesperArmFrame(angle) {
  return Math.max(0, Math.min(VESPER_ARM.n - 1, Math.floor((angle - VESPER_ARM.from) / VESPER_ARM.step)));
}
export function vesperPose(s, opts = ENV_OPTS) {
  if (!s) return { visible: false, x: 0, y: 0, arms: [] };
  const x = Math.round(s.x), y = Math.round(s.y);
  // Dying, the Regent is dead to hits (its fans fly apart); dead, it is gone.
  if (s.state === 'dead' || s.state === 'dying') return { visible: false, x, y, arms: [] };
  const q = vesperDraw(s, opts);
  const ph = phiBucket(q.t);
  if (q.diving) {
    const tb = bucketOf(VESPER_TILT, q.tilt);
    const state = q.wind ? 'diveWind' : q.strike ? 'diveStrike' : 'dive';
    return { visible: true, x, y, state, frame: state === 'dive' ? tb * VESPER_PHI + ph : tb, flip: q.direction < 0, arms: [] };
  }
  const flip = q.bank < 0;
  if (q.molt) return { visible: true, x, y, state: 'molt', frame: bucketOf(VESPER_MOLT, q.fold) * VESPER_PHI + ph, flip, arms: [] };
  if (!q.wind && !q.strike) {
    return { visible: true, x, y, state: 'glide', frame: bucketOf(VESPER_BANK, Math.abs(q.bank)) * VESPER_PHI + ph, flip, arms: [] };
  }
  const state = q.wind ? 'wind' : 'strike';
  const levels = (q.wind ? VESPER_WIND : VESPER_STRIKE).length - 1;
  const level = bucketOf(VESPER_CAST_BANK, Math.abs(q.bank)) * levels + (q.wind ? bucketOf(VESPER_WIND, q.fold) : bucketOf(VESPER_STRIKE, q.k));
  const lift = q.gather + (q.strike ? Math.sin(q.k * Math.PI) : 0);
  const arms = [-1, 1].map(d => {
    const angle = 0.42 + 0.19 * Math.sin(q.t * 5 + d) - lift * vesperReach(s.move, q.face, d) * 1.25;
    // The left arm is the right arm mirrored at the opposite bank.
    const b = bucketOf(VESPER_ARM_BANK, d > 0 ? q.bank : -q.bank);
    return { state: `arm${b}`, frame: vesperArmFrame(angle), flip: d < 0 };
  });
  return { visible: true, x, y, state, frame: level * VESPER_PHI + ph, flip, arms };
}
// The input ranges one sheet frame stands for (what the sheet unions over).
export function vesperBucket(state, frame) {
  const tau = Math.PI * 2, w = tau / VESPER_PHI;
  const ph = i => [(i % VESPER_PHI) * w, (i % VESPER_PHI + 1) * w];
  const pair = (edges, i) => [edges[i], edges[i + 1]];
  if (state === 'glide') return { phi: ph(frame), bank: pair(VESPER_BANK, Math.floor(frame / VESPER_PHI)), fold: [0, 0], gather: [0, 0] };
  if (state === 'molt') return { phi: ph(frame), bank: [0, 0.27], fold: pair(VESPER_MOLT, Math.floor(frame / VESPER_PHI)), gather: [0, 0] };
  if (state === 'wind' || state === 'strike') {
    const edges = state === 'wind' ? VESPER_WIND : VESPER_STRIKE, levels = edges.length - 1;
    const j = Math.floor(frame / VESPER_PHI), bank = pair(VESPER_CAST_BANK, Math.floor(j / levels)), r = pair(edges, j % levels);
    return state === 'wind' ? { phi: ph(frame), bank, fold: r, gather: r } : { phi: ph(frame), bank, k: r };
  }
  if (state === 'dive') return { phi: ph(frame), tilt: pair(VESPER_TILT, Math.floor(frame / VESPER_PHI)) };
  if (state === 'diveWind' || state === 'diveStrike') return { tilt: pair(VESPER_TILT, frame) };
  if (/^arm\d$/.test(state)) {
    const a = VESPER_ARM.from + frame * VESPER_ARM.step;
    return { bank: pair(VESPER_ARM_BANK, Number(state.slice(3))), angle: [a, a + VESPER_ARM.step] };
  }
  return null;
}
