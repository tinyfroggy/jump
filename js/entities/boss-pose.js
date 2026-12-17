// Boss pose selection shared by the actor drawings and hitboxes.js (same function, same tuning).
// Pure: no DOM, no canvas, no simulation imports.
import { ENV_OPTS } from '../env/env.js';
import { loopFrame, onceFrame, clampIndex, wrapIndex } from '../core/frames.js';
import { POSE_TUNING } from '../chapter/pose-tuning.js';

const PT = POSE_TUNING;
const posTime = v => (Number.isFinite(v) && v > 0 ? v : 0);

export function abbessPoseOf(st, t) {
  const ph = Math.max(0, Math.min(1, (st.phase || 1) - 1));
  const local = Number.isFinite(st.t) ? st.t : Number.isFinite(t) ? t : 0;
  const castT = Number.isFinite(st.castT) ? st.castT : local;
  switch (st.state) {
    case 'drift': return { pose: 'drift', i: loopFrame(local, 8, 8) };
    case 'halo_tele': case 'chime_tele': return { pose: 'toll', i: loopFrame(local, 12, 8) };
    case 'chime': return { pose: 'cast', i: onceFrame(castT, PT.abbess.chimeAfter, 8) };
    case 'censer_tele': case 'censer': return { pose: 'cast', i: onceFrame(castT, PT.abbess.censerTele[ph] + PT.abbess.censerHot + PT.abbess.censerAfter, 8) };
    case 'bare': return { pose: 'bare', i: loopFrame(local, 8, 8) };
    case 'dying': return { pose: 'spent', i: loopFrame(local, 8, 8) };
    case 'dead': return { pose: 'spent', i: 0 };
    default: return { pose: 'hover', i: loopFrame(local, 8, 8) };
  }
}
export function matronPoseOf(st, t) {
  const local = Number.isFinite(st.t) ? st.t : Number.isFinite(t) ? t : 0;
  const i = loopFrame(local, 10, 8);
  switch (st.state) {
    case 'creep': case 'lunge_tele': return { pose: 'creep', i: loopFrame(local, 9, 8) };
    case 'thread_tele': case 'thread_fire': case 'seam_tele': return { pose: 'thread', i };
    // The lunge is a 0.2 s lance: its 8 drawn frames play once across that state (Reduce Motion
    // keeps the old single steady frame 0).
    case 'lunge': return { pose: 'lunge', i: ENV_OPTS.reduceMotion ? 0 : onceFrame(local, PT.matron.lungeHot, 8) };
    case 'spent': case 'dying': return { pose: 'spent', i };
    case 'dead': return { pose: 'spent', i: 0 };
    default: return { pose: 'idle', i };
  }
}
export function weighmasterPoseOf(st, t) {
  const local = Number.isFinite(st.t) ? st.t : Number.isFinite(t) ? t : 0;
  switch (st.state) {
    case 'walk': return { pose: 'walk', i: loopFrame(local, 10, 8) };
    case 'tithe_tele': case 'skull_tele': return { pose: 'weigh', i: loopFrame(local, 10, 8) };
    case 'slam': return { pose: 'slam', i: onceFrame(local, PT.weighmaster.titheSlam, 8) };
    case 'spent': case 'dying': return { pose: 'spent', i: loopFrame(local, 10, 8) };
    case 'dead': return { pose: 'spent', i: 0 };
    case 'rise': case 'skull_fire': return { pose: 'idle', i: loopFrame(local, 10, 8) };
    case 'stomp_tele': return { pose: 'walk', i: 2 };
    case 'stomp': return { pose: 'slam', i: onceFrame(local, PT.weighmaster.stompHot, 8) };
    default: return { pose: 'idle', i: loopFrame(local, 10, 8) };
  }
}
export function scrivenerPoseOf(st, t) {
  const local = Number.isFinite(st.t) ? st.t : Number.isFinite(t) ? t : 0;
  const i = loopFrame(local, 8, 8), i10 = loopFrame(local, 10, 8);
  switch (st.state) {
    case 'walk': return { pose: 'walk', i };
    case 'write_tele': case 'write': return { pose: 'write', i };
    case 'cast': case 'blot_tele': case 'blot': return { pose: 'cast', i: i10 };
    case 'replay': return st.blotT !== undefined ? { pose: 'cast', i: i10 } : { pose: 'read', i };
    case 'reel': case 'dying': return { pose: 'hurt', i };
    case 'dead': return { pose: 'hurt', i: 0 };
    default: return { pose: 'read', i };
  }
}

// Registrar: wings/faces/core frame selection (shared by the Registrar drawing and hitboxes.js).
export function registrarPose(st, t = 0, opts = ENV_OPTS) {
  const tt = Number.isFinite(t) ? t : 0, local = posTime(st.t);
  const x = Math.round(st.cx), y = Math.min(Math.round(st.cy), st.A.floorY - 25);
  const s = st.state, p = st.phase, fallen = s === 'dead' || s === 'dying';
  const hot = s.endsWith('_tele') || ['faces_fire', 'curtain_on', 'tier_crush', 'tier_sweep', 'scan_go'].includes(s);
  const open = !!st.open && (st.windowDmg ?? 0) < PT.registrar.windowCap;
  const flex = opts.reduceMotion ? 1 : clampIndex(Math.round(1 + Math.sin(tt * (hot ? 8 : 3))), 3);
  const spread = s === 'transition' && !opts.reduceMotion ? Math.round(8 * Math.sin(local * Math.PI / PT.registrar.transition)) : 0;
  const visible = !fallen || (s === 'dying' && local < .65);
  const leaves = [], faces = [];
  for (const side of [-1, 1]) {
    const h = x + side * (21 + spread), crown = y - 33 - (p - 1) * 2;
    const leaf = p === 2 && side < 0 ? 1 : p;
    leaves.push({ side, leaf, flex, x: x + side * spread, y, flip: side < 0 });
    faces.push({ side, frame: side > 0 ? 1 : 0, x: h, y: crown + flex + 1, flip: side > 0 });
  }
  const mode = s === 'dead' ? 'dead' : fallen || s === 'dormant' ? 'shut' : open ? 'open' : hot ? 'hot' : 'look';
  const coreMode = { shut: 0, look: 1, hot: 2, open: 3, dead: 4 };
  const coreFrame = st.flash > 0 && !opts.reduceFlashes ? 5 : coreMode[mode];
  const coreKey = ['shut', 'look', 'hot', 'open', 'dead', 'flash'][coreFrame];
  const fade = fallen ? Math.max(0, 1 - local / .65) : 1;
  return { x, y, t: tt, s, p, ph: Math.max(1, Math.min(3, st.phase || 1)), fallen, hot, open, flex, spread, visible, leaves, faces, coreFrame, coreKey, fade };
}

// Clerk: phase/frame, shake with Reduce Motion/Flashes held still, quill frame, floor landing.
const CLERK_FOOT = 29; // BB - CY: the book's cover bottom below its core centre (clerk.js)
export function clerkPose(st, t = 0, opts = ENV_OPTS) {
  const tt = Number.isFinite(t) ? t : 0;
  const ph = Math.max(1, Math.min(3, st.phase || 1)), x = Math.round(st.cx), s = st.state;
  let y = Math.round(st.cy);
  const floor = st.A && st.A.floorY, landed = (s === 'dying' || s === 'dead') && !!floor && y > floor - CLERK_FOOT - 2;
  if (landed) y = floor - CLERK_FOOT - 2;
  if (s === 'dead') return { dead: true, x, y, landed, ph, s };
  let eye = 'look';
  if (!st.active && s === 'dormant') eye = 'shut';
  if (/_tele$/.test(s) || s === 'curtain_on' || s === 'scan_go' || s === 'faces_fire' || s === 'tier_crush' || s === 'tier_sweep') eye = 'hot';
  if (s === 'transition' || s === 'dying') eye = 'roll';
  const open = !!st.open || s === 'open_drop';
  let dx = 0;
  if (s === 'transition' || s === 'dying') {
    const calm = opts.reduceFlashes || opts.reduceMotion;
    if (!calm) dx = wrapIndex(tt * 30, 2) ? 1 : -1;
  }
  const X = x + dx;
  const base = (ph - 1) * 7;
  const eyeIdx = { shut: 0, look: 1, hot: 2, roll: 3 }[eye] ?? 1;
  const flash = st.flash > 0 && !opts.reduceFlashes;
  // Local index inside the phase's 7-frame sheet state (4 closed eyes, open, 2 flash frames).
  // The drawer picks its plate from the same eye/open/flash choice; the hitbox uses localFrame
  // so phase 2/3 never clamp a global frame index onto the open-book last frame (R-ART-ACTORS-8).
  const localFrame = flash ? (open ? 6 : 5) : (open ? 4 : eyeIdx);
  const frame = base + localFrame;
  const quill = !open && !landed;
  const qf = quill ? wrapIndex(tt * (eye === 'hot' ? 14 : 4), 3) : 0;
  return { dead: false, x: X, y, landed, ph, s, eye, open, dx, base, eyeIdx, localFrame, frame, quill, qf, flash };
}
