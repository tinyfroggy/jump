// Right-stick aim processing (pure, no DOM): raw axes in, aim direction out.
//
// Design (M2 phase 3):
//   - Direct 360° aim: the output direction IS the stick direction. No interpolation,
//     no acceleration, no rotation-speed limit, no angle snapping.
//   - Radial deadzone (default 0.15) with a small hysteresis band so a stick resting on
//     the edge does not flicker between "aiming" and "neutral".
//   - At neutral the last direction is kept (sticky aim), so letting go never snaps the
//     aim anywhere.
//   - Snap-back guard: when a stick is released it springs past the centre and can
//     briefly read a small value in the OPPOSITE direction. A reversed direction (more
//     than 90° away) that appears while aiming or within `guardMs` of a release must
//     exceed `guard` magnitude to count. A deliberate flick passes that magnitude within
//     a few milliseconds, so it costs at most one sample.
//
// `legacy` reproduces the pre-M2 pipeline exactly (0.35 deadzone, no hysteresis, no
// guard, aim lost at neutral) for before/after measurements.

export const STICK_DEFAULTS = Object.freeze({ deadzone: 0.15, hysteresis: 0.03, outer: 0.95, guard: 0.3, guardMs: 60 });
export const STICK_LEGACY = Object.freeze({ deadzone: 0.35, hysteresis: 0, outer: 1, guard: 0, guardMs: 0, legacy: true });

// Field-by-field validation of a saved stick config (the storage boundary): each
// numeric field must be finite and in the range the pipeline assumes, else that
// field alone falls back to its default. Ranges: deadzone [0,1), hysteresis
// [0, deadzone] (beyond it a resting stick never leaves "active"), outer
// (deadzone, 1], guard [0,1] (a magnitude), guardMs [0,1000]. Without this a
// corrupt digit (deadzone 999 / -5) kills stick aim or yields a NaN direction.
export function sanitizeStickCfg(saved) {
  const cfg = { ...STICK_DEFAULTS };
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return cfg;
  const inRange = (v, lo, hi, hiOpen = false) =>
    typeof v === 'number' && Number.isFinite(v) && v >= lo && (hiOpen ? v < hi : v <= hi) ? v : null;
  const dz = inRange(saved.deadzone, 0, 1, true);
  if (dz !== null) cfg.deadzone = dz;
  const hy = inRange(saved.hysteresis, 0, cfg.deadzone);
  if (hy !== null) cfg.hysteresis = hy;
  const outer = inRange(saved.outer, 0, 1);
  if (outer !== null && outer > cfg.deadzone) cfg.outer = outer;
  const guard = inRange(saved.guard, 0, 1);
  if (guard !== null) cfg.guard = guard;
  const guardMs = inRange(saved.guardMs, 0, 1000);
  if (guardMs !== null) cfg.guardMs = guardMs;
  if (saved.legacy === true) cfg.legacy = true;
  return cfg;
}

export function createStick(cfg = STICK_DEFAULTS) {
  return {
    cfg: { ...cfg },
    active: false, // stick outside the deadzone right now
    dir: null, // last accepted direction (unit vector), kept at neutral
    mag: 0, // rescaled magnitude 0..1 (0 inside the deadzone)
    raw: { x: 0, y: 0, mag: 0, ang: 0 },
    releasedAt: -Infinity, // time (ms) the stick last went neutral
    engagedAt: -Infinity, // time (ms) the stick last left neutral
    rejected: 0, // snap-back samples ignored (diagnostics)
  };
}

const dot = (a, b) => a.x * b.x + a.y * b.y;

// Feeds one raw sample (axes in -1..1, time in ms). Returns true when the stick is
// actively aiming this sample.
export function feedStick(st, rx, ry, now = 0) {
  const c = st.cfg, mag = Math.hypot(rx, ry);
  st.raw = { x: rx, y: ry, mag, ang: Math.atan2(ry, rx) };
  // Enter at the deadzone, leave only below deadzone - hysteresis.
  const threshold = st.active ? c.deadzone - c.hysteresis : c.deadzone;
  if (!(mag > threshold)) {
    if (st.active) st.releasedAt = now;
    st.active = false;
    st.mag = 0;
    if (c.legacy) st.dir = null; // legacy: aim direction is lost at neutral
    return false;
  }
  const d = { x: rx / mag, y: ry / mag };
  // Spring-back: a weak reading pointing away from the held direction, either right after a
  // release or straight from an active sample (the stick crossed the centre between two
  // samples), is the overshoot of a released stick. Treat it as neutral.
  const recent = st.active || now - st.releasedAt < c.guardMs;
  if (c.guard > 0 && st.dir && recent && dot(d, st.dir) < 0 && mag < c.guard) {
    st.rejected++;
    if (st.active) st.releasedAt = now;
    st.active = false;
    st.mag = 0;
    return false;
  }
  if (!st.active) st.engagedAt = now;
  st.active = true;
  st.dir = d;
  st.mag = Math.min(1, (mag - c.deadzone) / Math.max(1e-6, c.outer - c.deadzone));
  return true;
}

// Which axes hold the right stick (and which hold analog triggers) for a pad.
// Standard mapping (Chrome/Edge/Safari, most Firefox): RX=2, RY=3, triggers are buttons 6/7.
// Non-standard layouts (e.g. Firefox on Linux with XInput-style pads) commonly report
// LX LY LT RX RY RT [dpadX dpadY]: the right stick is 3/4 and the triggers are axes 2/5
// resting at -1. Reading 2/3 there aims with a trigger, which was a pre-M2 bug.
export function padLayout(gp, override) {
  if (override) return override;
  if (!gp || gp.mapping === 'standard' || (gp.axes && gp.axes.length < 6)) {
    return { name: 'standard', rx: 2, ry: 3, triggers: null };
  }
  return { name: 'xinput-raw', rx: 3, ry: 4, triggers: [2, 5] };
}

export const LAYOUT_OVERRIDES = [
  null,
  { name: 'force 2/3', rx: 2, ry: 3, triggers: null },
  { name: 'force 3/4 (+trig 2/5)', rx: 3, ry: 4, triggers: [2, 5] },
  { name: 'force 2/5', rx: 2, ry: 5, triggers: null },
];

export const angleDeg = v => (v ? Math.atan2(v.y, v.x) * 180 / Math.PI : NaN);
