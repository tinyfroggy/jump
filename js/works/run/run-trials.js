// Trials (the optional A8 room that shuts behind the player and sends foe waves).
import { TILE } from '../../config.js';
import { center } from '../../core/math.js';
import { play } from '../../core/audio.js';
import { T } from '../../chapter/room-level.js';
import { addPart, burst } from '../bosses/counterweight.js';
import { track } from '../playdata/analytics.js';
import { banner } from './run-banner.js';
import { persist } from './run-persist.js';

// --- trials -------------------------------------------------------------------------------------
// An optional room that shuts behind the player (its 'G' gate) once they are past `inside` (tile
// column the body center must be left of) and sends waves of foes; the room's gun and module
// appear when the last wave falls. A death ends the attempt (the room resets on the next visit).
// Foes come in at `spots` (tile cells in open air), never on top of the player.
export const TRIALS = {
  A8: {
    inside: 41,
    spots: [[12, 6], [30, 5], [38, 8], [27, 9], [14, 9], [35, 3], [6, 9], [22, 6]],
    waves: [[['wk_tracker', 3]], [['wk_flayer', 2], ['wk_tracker', 1]], [['wk_flayer', 2], ['wk_tracker', 2]]],
  },
};
export const trialLocked = (run) => !!(run.trial && !run.flags.has(`trial:${run.trial.id}`));

function spawnWave(world, st) {
  const p = world.player, pc = center(p), wave = st.def.waves[st.wave];
  const spots = st.def.spots.map(([c, r]) => ({ x: c * TILE + TILE / 2, y: (r + 1) * TILE }))
    .filter(s => Math.hypot(s.x - pc.x, s.y - pc.y) > 120);
  let i = st.wave * 3;
  for (const [kind, n] of wave) for (let k = 0; k < n; k++) {
    const s = spots[i++ % spots.length];
    const e = addPart(world, kind, s.x, s.y);
    e.trialAdd = st;
    burst(world, s.x, s.y - 8, 12, ['#ff5fa0', '#ffffff'], 90, 0.4);
  }
  play('portal');
}

export function updateTrial(world, st, dt) {
  const run = world.works, p = world.player, level = world.level;
  if (run.flags.has(`trial:${st.id}`)) return;
  if (!st.active) {
    if (center(p).x >= st.def.inside * TILE) return;
    if (!level.setGates(false, [p, ...world.enemies.filter(e => !e.dead)])) return;
    st.active = true;
    st.wave = -1;
    st.t = 0.9;
    run.attempt++;
    arenaFoothold(world);
    track('trial_start', { room: st.id, attempt: run.attempt });
    banner(run, 'TRIAL', `The way out is shut. ${st.def.waves.length} waves`, 2.2);
    return;
  }
  // Trial foes hunt: their home (the leash anchor of trackers and flayers) follows the player, so
  // none idles out of reach over the pits and stalls the wave.
  const pc = center(p);
  for (const e of world.enemies) {
    if (e.trialAdd !== st) continue;
    if (e.dead) e.respawnT = Infinity;
    else if ('homeX' in e) { e.homeX = pc.x - e.w / 2; e.homeY = pc.y - 40; }
  }
  if (world.enemies.some(e => e.trialAdd === st && !e.dead)) return;
  st.t -= dt;
  if (st.t > 0) return;
  if (st.wave + 1 < st.def.waves.length) {
    st.wave++;
    st.t = 1.2;
    if (st.wave > 0) banner(run, `WAVE ${st.wave + 1}`, `of ${st.def.waves.length}`, 1.4);
    spawnWave(world, st);
    return;
  }
  run.flags.add(`trial:${st.id}`);
  level.setGates(true);
  track('trial_clear', { room: st.id, attempt: run.attempt, hp: run.hp });
  banner(run, 'TRIAL CLEARED', 'The bin gives up what it kept', 3);
  play('checkpoint');
  persist(run);
}

// A boss attempt that began mid-air (no landing inside yet) would leave the last foothold outside
// the closed gates: a hazard return there is a softlock (doors stay locked while the fight runs).
// Keep the foothold if the player's open region (gates closed) still reaches it, else take the
// nearest stone floor in that region that is clear of hazards.
export function arenaFoothold(world) {
  const run = world.works, level = world.level, p = world.player, c = center(p);
  const cols = level.cols, rows = level.rows, open = (cc, rr) => cc >= 0 && rr >= 0 && cc < cols && rr < rows && !level.solid[rr * cols + cc];
  const c0 = Math.floor(c.x / TILE), r0 = Math.floor(c.y / TILE);
  if (!open(c0, r0)) return;
  const seen = new Uint8Array(cols * rows), stack = [r0 * cols + c0];
  seen[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop(), cc = i % cols, rr = (i - cc) / cols;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = cc + dc, nr = rr + dr, j = nr * cols + nc;
      if (open(nc, nr) && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
  }
  const s = run.safe, sc = s && Math.floor(s.x / TILE), sr = s && Math.floor((s.bottom - 1) / TILE);
  if (s && open(sc, sr) && seen[sr * cols + sc]) return;
  let best = null, bestD = Infinity;
  for (let r = 1; r < rows - 1; r++) for (let cc = 0; cc < cols; cc++) {
    if (!seen[r * cols + cc] || !open(cc, r - 1) || level.kindAt(cc, r + 1) !== T.SOLID) continue;
    const x = cc * TILE + TILE / 2, bottom = (r + 1) * TILE;
    if (level.hazardAt(x - p.w / 2 - 8, bottom - p.h - 4, p.w + 16, p.h + 4)) continue;
    const d = Math.hypot(x - c.x, bottom - (p.y + p.h));
    if (d < bestD) { bestD = d; best = { x, bottom }; }
  }
  if (best) run.safe = best;
}
