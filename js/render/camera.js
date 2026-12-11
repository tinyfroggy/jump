import { VIEW_W, VIEW_H, CAMERA, TILE } from '../config.js';
import { center, rand } from '../core/math.js';
import { FX } from '../core/fx.js';

// Camera modes (M2 phase 5). All run inside the fixed 1/120 s simulation step and use
// exponential smoothing (1 - e^(-rate*dt)), so they are frame-rate independent.
//   A - M1 baseline: aim-led target (aim * 24/16 px), follow factor dt*8. Unchanged.
//   B - deadzone box + smooth follow, no aim lead; the player can never get further than
//       maxOffX/maxOffY from the centre (cannot outrun the camera).
//   C - B + velocity look-ahead: the view leads the direction of TRAVEL (vx * lookTime,
//       eased, capped), looks down during fast falls, and keeps only a small aim lead.
//   D - C with a fixed wider framing (480x270 world px instead of 384x216). Integer scale
//       only (x4 instead of x5 on 1080p): no fractional zoom, so no shimmer.
//   E - fixed-room demo: inside a level's `cameraRooms` the camera frames the room and pans
//       between rooms; outside any room it behaves like B.

function clampTo(level, x, y) {
  return {
    x: Math.max(0, Math.min(level.width - VIEW_W, x)),
    y: Math.max(0, Math.min(level.height - VIEW_H, y)),
  };
}

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

function camState(world) {
  return world.camState || (world.camState = { lookX: 0, lookY: 0, aimX: 0, aimY: 0, room: null });
}

export function snapCamera(world) {
  const c = center(world.player);
  const target = clampTo(world.level, c.x - VIEW_W / 2, c.y - VIEW_H / 2);
  world.cam.x = target.x;
  world.cam.y = target.y;
  world.camState = { lookX: 0, lookY: 0, aimX: 0, aimY: 0, room: null };
  if (CAMERA.mode === 'E') {
    const r = roomAt(world, c);
    world.camState.room = r;
    if (r) Object.assign(world.cam, roomTarget(world, r, c));
  }
}

// --- A: baseline ------------------------------------------------------------------------
function updateA(world, dt) {
  const p = world.player, c = center(p), cam = world.cam;
  const target = clampTo(world.level,
    c.x - VIEW_W / 2 + p.aim.x * CAMERA.leadX,
    c.y - VIEW_H / 2 + p.aim.y * CAMERA.leadY);
  const k = Math.min(1, dt * CAMERA.follow);
  cam.x += (target.x - cam.x) * k;
  cam.y += (target.y - cam.y) * k;
}

// Deadzone: move the desired view centre only as far as needed to keep `focus` inside the box.
function deadzone(cur, focus, half) {
  if (focus > cur + half) return focus - half;
  if (focus < cur - half) return focus + half;
  return cur;
}

// --- B / C / D ----------------------------------------------------------------------------
function updateFollow(world, dt, look) {
  const p = world.player, c = center(p), cam = world.cam, st = camState(world);
  let fx = c.x, fy = c.y;
  if (look) {
    const want = Math.abs(p.vx) > CAMERA.lookMin
      ? Math.max(-CAMERA.lookMax, Math.min(CAMERA.lookMax, p.vx * CAMERA.lookTime)) : 0;
    st.lookX += (want - st.lookX) * ease(CAMERA.lookRate, dt);
    const fall = p.vy > CAMERA.fallFrom ? Math.min(CAMERA.fallLook, (p.vy - CAMERA.fallFrom) * 0.25) : 0;
    st.lookY += (fall - st.lookY) * ease(CAMERA.lookRate, dt);
    // The small aim lead is eased too: flicking the aim never jerks the view.
    st.aimX += (p.aim.x * CAMERA.aimLead - st.aimX) * ease(CAMERA.aimRate, dt);
    st.aimY += (p.aim.y * CAMERA.aimLead * 0.5 - st.aimY) * ease(CAMERA.aimRate, dt);
    fx += st.lookX + st.aimX;
    fy += st.lookY + st.aimY;
  }
  const curX = cam.x + VIEW_W / 2, curY = cam.y + VIEW_H / 2;
  // Clamp the target (not just the result) to the level so the view eases into level edges
  // instead of stopping dead against them.
  const L = world.level;
  const tx = Math.max(VIEW_W / 2, Math.min(L.width - VIEW_W / 2, deadzone(curX, fx, CAMERA.deadX)));
  const ty = Math.max(VIEW_H / 2, Math.min(L.height - VIEW_H / 2, deadzone(curY, fy, CAMERA.deadY)));
  const k = ease(CAMERA.rate, dt);
  let nx = curX + (tx - curX) * k, ny = curY + (ty - curY) * k;
  // Never let the player outrun the view.
  nx = Math.max(c.x - CAMERA.maxOffX, Math.min(c.x + CAMERA.maxOffX, nx));
  ny = Math.max(c.y - CAMERA.maxOffY, Math.min(c.y + CAMERA.maxOffY, ny));
  const t = clampTo(world.level, nx - VIEW_W / 2, ny - VIEW_H / 2);
  cam.x = t.x;
  cam.y = t.y;
}

// --- E: fixed rooms -----------------------------------------------------------------------
function roomAt(world, c) {
  const rooms = world.level.def.cameraRooms || [];
  return rooms.find(r => c.x >= r[0] * TILE && c.x < (r[2] + 1) * TILE && c.y >= r[1] * TILE && c.y < (r[3] + 1) * TILE) || null;
}

// A room no bigger than the view is framed (centred); a larger room scrolls within its bounds.
function roomTarget(world, r, c) {
  const x0 = r[0] * TILE, y0 = r[1] * TILE, w = (r[2] - r[0] + 1) * TILE, h = (r[3] - r[1] + 1) * TILE;
  const x = w <= VIEW_W ? x0 + (w - VIEW_W) / 2 : Math.max(x0, Math.min(x0 + w - VIEW_W, c.x - VIEW_W / 2));
  const y = h <= VIEW_H ? y0 + (h - VIEW_H) / 2 : Math.max(y0, Math.min(y0 + h - VIEW_H, c.y - VIEW_H / 2));
  return clampTo(world.level, x, y);
}

// Entering a different room starts a fixed-length eased pan (smoothstep, CAMERA.roomPan s):
// it starts and ends at rest instead of the jolt of an exponential catch-up.
function updateE(world, dt) {
  const c = center(world.player), st = camState(world), r = roomAt(world, c), cam = world.cam;
  if (r !== st.room) {
    st.pan = { x: cam.x, y: cam.y, t: 0 };
    st.room = r;
  }
  if (!r) { st.pan = null; updateFollow(world, dt, false); return; }
  const t = roomTarget(world, r, c);
  if (st.pan) {
    st.pan.t = Math.min(1, st.pan.t + dt / CAMERA.roomPan);
    const u = st.pan.t * st.pan.t * (3 - 2 * st.pan.t);
    cam.x = st.pan.x + (t.x - st.pan.x) * u;
    cam.y = st.pan.y + (t.y - st.pan.y) * u;
    if (st.pan.t >= 1) st.pan = null;
    return;
  }
  // Inside a room larger than the view: follow the player within the room bounds.
  const k = ease(CAMERA.roomRate, dt);
  cam.x += (t.x - cam.x) * k;
  cam.y += (t.y - cam.y) * k;
}

export function updateCamera(world, dt) {
  switch (CAMERA.mode) {
    case 'B': updateFollow(world, dt, false); break;
    case 'C': case 'D': updateFollow(world, dt, true); break;
    case 'E': updateE(world, dt); break;
    default: updateA(world, dt);
  }
  if (world.camFocus) applyFocus(world, dt);
}

// A second point of interest (The Unending Works: a boss far above the fight). The view moves
// toward the midpoint of the player and the focus, but never so far that the player leaves a
// 56 px margin; eased, so it is frame-rate independent. Unset world.camFocus = camera unchanged.
const FOCUS = { margin: 56, rate: 5 };
function applyFocus(world, dt) {
  const f = world.camFocus, c = center(world.player), cam = world.cam, lv = world.level;
  const fit = (mid, pc, view, size) => {
    const lo = pc - view + FOCUS.margin, hi = pc - FOCUS.margin;
    return Math.max(0, Math.min(size - view, Math.max(lo, Math.min(hi, mid - view / 2))));
  };
  const k = ease(FOCUS.rate, dt);
  cam.x += (fit((c.x + f.x) / 2, c.x, VIEW_W, lv.width) - cam.x) * k;
  cam.y += (fit((c.y + f.y) / 2, c.y, VIEW_H, lv.height) - cam.y) * k;
}

// Integer-pixel view used for drawing (and the reticle): rounding plus screen shake.
export function cameraView(world) {
  const s = world.effects.shake;
  return {
    x: Math.round(world.cam.x + (s ? rand(-s, s) * FX.shake : 0)), // the rand() draw always happens
    y: Math.round(world.cam.y + (s ? rand(-s, s) * FX.shake : 0)),
  };
}
