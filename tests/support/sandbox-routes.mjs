// Scripted routes through the sandbox stations. Used by tests/engine/levels.test.mjs and the benchmark report.
import { makeSim, TILE } from './harness.mjs';
import { SANDBOX } from '../../js/levels/test-room.js';

const { FLOOR, BAYS } = SANDBOX;
export { FLOOR, BAYS };

// Puts the player on the floor `run` tiles before `edgeCol`, runs right and jumps at the edge.
// plan(sim, t) runs every step after take-off. Returns the sim once the player lands (or times out).
export function runJump(edgeCol, plan = () => {}, { bottomRow = FLOOR, run = 5, maxSteps = 600 } = {}) {
  const s = makeSim('test');
  s.place((edgeCol - run) * TILE, bottomRow * TILE);
  s.settle();
  s.input.hold('right');
  s.until(sim => sim.p.x + sim.p.w >= (edgeCol + 1) * TILE - 1, 600);
  s.input.hold('jump');
  for (let t = 0; t < maxSteps; t++) {
    plan(s, t);
    s.step(1);
    if (t > 10 && s.p.grounded) break;
  }
  return s;
}

export const at = (k, f) => (s, t) => { if (t === k) f(s); };
export const all = (...fs) => (s, t) => fs.forEach(f => f(s, t));
export const fire = (id, deg) => s => { s.select(id); s.aimDeg(deg); s.input.tap('fire'); };
export const sword = deg => s => { s.aimDeg(deg); s.input.tap('sword'); };
export const dj = s => s.input.tap('jump');
export const feetRow = s => (s.p.y + s.p.h) / TILE;
export const col = s => (s.p.x + s.p.w / 2) / TILE;

// Stands at `startCol` on `bottomRow`, jumps straight up, runs plan(sim, t), and drifts `dir` from step `driftAt`.
export function climb(startCol, plan, { bottomRow = FLOOR, dir = 'right', driftAt = 50, maxSteps = 500 } = {}) {
  const s = makeSim('test');
  s.place(startCol * TILE + TILE / 2, bottomRow * TILE);
  s.settle();
  s.input.hold('jump');
  for (let t = 0; t < maxSteps; t++) {
    if (t === driftAt && dir) s.input.hold(dir);
    plan(s, t);
    s.step(1);
    if (t > 10 && s.p.grounded) break;
  }
  return s;
}
