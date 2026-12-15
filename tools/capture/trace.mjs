// Runs the §7.3 demonstration scripts headless against the real simulation and prints a trace
// (event, step, time, position, velocity, stats). Usage: node tools/capture/trace.mjs [--json] [id...]
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeSim, game } from '../../tests/support/harness.mjs';
import { SCENARIOS } from './scenarios.js';

const TILE = 16;

export function nodeApi(sim, log) {
  const w = sim.world;
  const api = {
    world: w,
    get p() { return w.player; },
    station(i) { game.goToStation(w, i); },
    place(col, row) { sim.place(col * TILE, row * TILE); },
    hold: a => sim.input.hold(a),
    release: a => sim.input.release(a),
    tap: a => sim.input.tap(a),
    aimDeg: d => sim.aimDeg(d),
    aimAt(x, y) { const p = w.player; sim.aim(x - (p.x + p.w / 2 + p.facing), y - (p.y + 6)); },
    select(id) {
      const i = w.arsenal.slots.findIndex(s => s.id === id);
      if (i < 0) throw new Error(`no ${id}`);
      sim.input.tap(`slot${i + 1}`);
    },
    caption: text => log('caption', text),
    mark: label => log('mark', label),
    *wait(n) { for (let i = 0; i < n; i++) yield; },
    *settle() {
      for (let i = 0; i < 600; i++) {
        const p = w.player;
        if (p.grounded && Math.abs(p.vx) < 0.01 && Math.abs(p.vy) < 0.01) return;
        yield;
      }
    },
  };
  return api;
}

export function trace(sc) {
  const sim = makeSim('test');
  const events = [];
  const log = (kind, text) => {
    const p = sim.world.player;
    events.push({
      kind, text, step: sim.steps, t: +(sim.steps / 120).toFixed(3),
      col: +((p.x + p.w / 2) / TILE).toFixed(2), row: +((p.y + p.h) / TILE).toFixed(2),
      vx: +p.vx.toFixed(1), vy: +p.vy.toFixed(1), grounded: p.grounded,
      weapon: sim.world.arsenal.slots[sim.world.arsenal.index]?.id,
    });
  };
  const gen = sc.run(nodeApi(sim, log));
  for (let i = 0; i < 120 * 30; i++) {
    if (gen.next().done) break;
    sim.step(1);
  }
  log('end', '');
  return { id: sc.id, title: sc.title, steps: sim.steps, seconds: +(sim.steps / 120).toFixed(2), stats: { ...sim.world.stats }, events };
}

// Real paths on both sides: a symlink or an encoded path must still run (D3-1).
const isMain = (() => {
  try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) {
  const args = process.argv.slice(2), json = args.includes('--json');
  const ids = args.filter(a => !a.startsWith('--'));
  const out = SCENARIOS.filter(s => !ids.length || ids.some(id => s.id.startsWith(id))).map(trace);
  if (json) console.log(JSON.stringify(out, null, 1));
  else for (const r of out) {
    console.log(`\n## ${r.id} — ${r.title} (${r.seconds}s) stats ${JSON.stringify(r.stats)}`);
    for (const e of r.events) console.log(`  ${String(e.t).padStart(6)}s ${e.kind.padEnd(7)} col ${String(e.col).padStart(6)} row ${String(e.row).padStart(6)} v(${e.vx},${e.vy}) ${e.grounded ? 'G' : ' '} ${e.weapon || ''}  ${e.text}`);
  }
}
