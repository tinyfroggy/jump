// Headless harness: runs the real game simulation (js/game.js) with tiny DOM
// stubs, the real sprite data and a scriptable input device. The tests run it in
// Node (tests/support/harness.mjs re-exports this module); the Room editor's
// way-back check (editor/rooms/way-back-worker.js) runs it in a browser worker;
// the author/share playability rules (share-rules.mjs) run it in the map author's
// check/strict pass — which is why the implementation lives in tools/ (the
// author's sandboxes copy js/ + tools/ only, never tests/).
const NODE = typeof process !== 'undefined' && !!process.versions?.node;
const ROOT = new URL('../..', import.meta.url);

const noopCtx = new Proxy({
  // A real canvas context always answers an ImageData; spriteCanvas (custom enemy
  // drawings) reads .data from it, so the stub must too, or drawing a room with an
  // editor-made foe throws where a browser draws it (V2-BEG-12).
  createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4) }),
}, {
  get: (t, k) => (k in t ? t[k] : () => {}),
  set: (t, k, v) => { t[k] = v; return true; },
});

class FakeStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

globalThis.document = {
  createElement: () => ({ width: 0, height: 0, getContext: () => noopCtx }),
};
globalThis.localStorage = new FakeStorage();
// Pre-existing tests read the legacy key names: no storage namespace here (js/core/storage.js).
// Isolation tests (tests/works/**/*.test.mjs) switch the namespace on explicitly.
globalThis.JUMP_STORAGE_NS = '';
globalThis.window = globalThis;

const sandbox = { window: {} };
// base, chapter and works sprites, then the M4.1 hero sets, loaded like index.html does
// (art.js reads them from window).
const SCRIPTS = [
  'js/sprites/base.js', 'js/sprites/chapter.js', 'js/sprites/works.js',
  'js/sprites/hero.js', 'js/sprites/hero-title.js',
].map(p => new URL(p, ROOT));
if (NODE) {
  const [{ readFileSync }, { runInNewContext }] = await Promise.all([import('node:fs'), import('node:vm')]);
  for (const url of SCRIPTS) runInNewContext(readFileSync(url, 'utf8'), sandbox);
} else {
  for (const url of SCRIPTS) new Function('window', await (await fetch(url)).text())(sandbox.window);
}
globalThis.SPRITES_HERO = sandbox.window.SPRITES_HERO;
globalThis.SPRITES_HERO_TITLE = sandbox.window.SPRITES_HERO_TITLE;
export const SPRITES = sandbox.window.SPRITES;

const { bakeArt } = await import('../../js/core/art.js');
bakeArt({ ...SPRITES, ...sandbox.window.SPRITES_ENV });

export const game = await import('../../js/game.js');
export const config = await import('../../js/config.js');
export const arsenal = await import('../../js/weapons/arsenal.js');
export const playerMod = await import('../../js/entities/player.js');
export const STEP = config.STEP;

// Scriptable input with the same surface as js/core/input.js.
export class ScriptInput {
  constructor() {
    this.down = new Set();
    this.justPressed = new Set();
    this.wheel = 0;
  }
  hold(action) { if (!this.down.has(action)) this.justPressed.add(action); this.down.add(action); }
  release(action) { this.down.delete(action); }
  tap(action) { this.justPressed.add(action); }
  held(action) { return this.down.has(action); }
  pressed(action) { return this.justPressed.has(action); }
  takeWheel() { const w = this.wheel; this.wheel = 0; return w; }
  endStep() { this.justPressed.clear(); }
}

export function resetStorage() {
  globalThis.localStorage.clear();
}

// A small custom level for controlled measurements.
export function defineLevel(id, def) {
  game.LEVELS[id] = {
    id, name: id, enemies: [], weapons: 'all', showHelp: false, ...def,
  };
  return id;
}

// Builds a world, loads a level and returns a driver for stepping it.
export function makeSim(levelId = 'flat', opts = {}) {
  const world = game.createWorld();
  game.loadLevel(world, levelId);
  const input = new ScriptInput();
  const sim = {
    world, input, p: world.player, steps: 0,
    aim(x, y) {
      const l = Math.hypot(x, y) || 1;
      world.player.aim = { x: x / l, y: y / l };
    },
    aimDeg(deg) {
      // 0 = right, 90 = down (screen space), -90 = up.
      const r = deg * Math.PI / 180;
      world.player.aim = { x: Math.cos(r), y: Math.sin(r) };
    },
    step(n = 1, each) {
      for (let i = 0; i < n; i++) {
        game.stepGame(world, input, STEP);
        input.endStep();
        sim.steps++;
        if (each) each(sim, i);
      }
      return sim;
    },
    until(pred, max = 2400, each) {
      for (let i = 0; i < max; i++) {
        if (pred(sim)) return i;
        sim.step(1, each);
      }
      return -1;
    },
    settle(max = 600) {
      return sim.until(s => s.p.grounded && Math.abs(s.p.vx) < 0.01 && Math.abs(s.p.vy) < 0.01, max);
    },
    place(x, bottom) {
      const p = world.player;
      p.x = x - p.w / 2;
      p.y = bottom - p.h;
      p.vx = 0;
      p.vy = 0;
    },
    select(id) {
      const a = world.arsenal, i = a.slots.findIndex(w => w.id === id);
      if (i < 0) throw new Error(`weapon ${id} not owned`);
      arsenal.switchWeapon(world, i);
    },
    center() {
      const p = world.player;
      return { x: p.x + p.w / 2, y: p.y + p.h / 2 };
    },
    ...opts,
  };
  return sim;
}

const TILE = 16;
// Flat open room: 120 x 40 tiles, floor at row 36.
defineLevel('flat', {
  cols: 120, rows: 40,
  solids: [[0, 0, 119, 0], [0, 0, 0, 39], [119, 0, 119, 39], [0, 36, 119, 39]],
  spawn: { x: 20 * TILE, bottom: 36 * TILE },
});
// Same room with a wall at column 40 (for wall jumps / wall collision).
defineLevel('wall', {
  cols: 120, rows: 40,
  solids: [[0, 0, 119, 0], [0, 0, 0, 39], [119, 0, 119, 39], [0, 36, 119, 39], [40, 10, 40, 35]],
  spawn: { x: 36 * TILE, bottom: 36 * TILE },
});
// Very tall open room for falls: 60 x 200 tiles.
defineLevel('tall', {
  cols: 60, rows: 200,
  solids: [[0, 0, 59, 0], [0, 0, 0, 199], [59, 0, 59, 199], [0, 196, 59, 199]],
  spawn: { x: 30 * TILE, bottom: 196 * TILE },
});
export { TILE };
