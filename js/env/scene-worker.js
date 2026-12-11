// M4.1: builds a room's scene planes off the main thread, ahead of the player (js/env/env.js asks
// for the rooms beside the current one). Presentation only: it never touches the simulation, and
// its bytes equal a synchronous build (buildSceneData is pure; tests/m41-worker check this).
import { buildSceneData, sceneFor, SCENE_OPTS } from './scene.js';
import { DIRECTIONS } from './direction.js';
import { zoneOf } from './zones.js';

self.onmessage = (e) => {
  const m = e.data;
  try {
    SCENE_OPTS.variant = m.variant || null;
    const scene = sceneFor(m.id);
    if (!scene) { self.postMessage({ key: m.key, gen: m.gen, none: true }); return; }
    const { map, cols, rows } = m;
    const grid = {
      id: m.id, cols, rows,
      solid: (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? true : m.solid[r * cols + c] === 1,
      glyph: (c, r) => (c < 0 || r < 0 || c >= cols || r >= rows) ? ' ' : map[r][c],
    };
    const d = buildSceneData(scene, grid, zoneOf(m.id), DIRECTIONS[m.dirId], { ...m.opts, rgba: true });
    const bufs = [d.far, d.mid, d.wall, d.fg, ...Object.values(d.overlays)].filter(Boolean).map(p => p.rgba.buffer);
    self.postMessage({ key: m.key, gen: m.gen, data: d }, bufs);
  } catch (err) {
    self.postMessage({ key: m.key, gen: m.gen, error: String(err && err.stack || err) });
  }
};
