// M4 environment / UI sprite manifest: key -> [width, height, frames, file].
// tools/env/sprite-check.mjs validates js/sprites/env-*.js and js/sprites/ui.js against it.
// Ramp sprites (no `palette`) use the symbols of js/env/palettes.js; `fixed` sprites carry a palette.
const Z = ['gate', 'bellows', 'forge', 'slag', 'spire', 'heart'];
const M = {};
const add = (file, key, w, h, n, fixed = false) => { M[key] = { w, h, n, file, fixed }; };

// --- terrain (js/sprites/env-terrain.js): one material per zone -----------------------------
for (const z of Z) {
  add('terrain', `t_${z}_top`, 16, 16, 2); // solid block whose top is open (walkable surface)
  add('terrain', `t_${z}_wall`, 16, 16, 4); // solid block, interior
  add('terrain', `t_${z}_under`, 16, 16, 1); // solid block whose underside is open (ceiling)
  add('terrain', `t_${z}_back`, 16, 16, 4); // back wall behind the play space (never solid)
}

// --- parallax layers (js/sprites/env-layers.js) -----------------------------------------------
for (const z of Z) {
  add('layers', `p_${z}_far`, 128, 128, 1); // opaque, tiles in both directions
  add('layers', `p_${z}_mid`, 128, 128, 1); // transparent silhouettes, tiles in both directions
}

// --- architecture and machinery (js/sprites/env-arch.js) --------------------------------------
add('arch', 'pr_pillar', 16, 64, 1);
add('arch', 'pr_arch', 48, 32, 1);
add('arch', 'pr_window', 24, 40, 2);
add('arch', 'pr_girder', 32, 8, 1);
add('arch', 'pr_truss', 32, 32, 1);
add('arch', 'pr_pipe_h', 16, 8, 1);
add('arch', 'pr_pipe_v', 8, 16, 1);
add('arch', 'pr_pipe_elbow', 8, 8, 1);
add('arch', 'pr_pipe_valve', 16, 12, 1);
add('arch', 'pr_gear_l', 32, 32, 4);
add('arch', 'pr_gear_s', 16, 16, 4);
add('arch', 'pr_chain', 8, 16, 1);
add('arch', 'pr_chain_hook', 8, 12, 1);
add('arch', 'pr_cage', 16, 24, 1);
add('arch', 'pr_bellows', 32, 24, 4);
add('arch', 'pr_furnace', 32, 32, 4);
add('arch', 'pr_crucible', 32, 24, 1);
add('arch', 'pr_vent', 16, 8, 1);
add('arch', 'pr_gauge', 8, 8, 2);
add('arch', 'pr_cables', 32, 16, 1);
add('arch', 'pr_grate', 32, 16, 2);
add('arch', 'pr_smokestack', 16, 48, 1);
add('arch', 'pr_cart', 24, 16, 1);

// --- story and detail kit (js/sprites/env-story.js) -------------------------------------------
add('story', 'pr_banner', 12, 32, 3);
add('story', 'pr_torch', 8, 16, 4);
add('story', 'pr_lamp', 8, 12, 4);
add('story', 'pr_anvil', 24, 12, 1);
add('story', 'pr_mould', 24, 8, 1);
add('story', 'pr_rack', 24, 24, 1);
add('story', 'pr_helm', 10, 8, 1);
add('story', 'pr_rubble_a', 16, 8, 1);
add('story', 'pr_rubble_b', 24, 8, 1);
add('story', 'pr_ingots', 16, 8, 1);
add('story', 'pr_crate', 16, 16, 1);
add('story', 'pr_tally', 16, 16, 1);
add('story', 'pr_eye', 16, 16, 2);
add('story', 'pr_statue', 24, 48, 1);
add('story', 'pr_candles', 12, 8, 3);
add('story', 'pr_notes', 12, 10, 1);
add('story', 'pr_glass', 24, 40, 2);
add('story', 'pr_runes', 32, 32, 2);
add('story', 'pr_throne', 48, 48, 1);
add('story', 'pr_shrine', 32, 40, 1);

// --- UI (js/sprites/ui.js): fixed palettes --------------------------------------------------
add('ui', 'ui_logo', 128, 40, 2, true);
add('ui', 'ui_frame', 24, 24, 1, true);
add('ui', 'ui_cursor', 7, 7, 2, true);
for (const z of ['gate', 'bellows', 'forge', 'slag', 'spire', 'heart', 'secret']) add('ui', `ui_zone_${z}`, 16, 16, 1, true);
add('ui', 'ui_tower', 96, 128, 2, true);
add('ui', 'ui_divider', 64, 5, 1, true);

export const MANIFEST = M;
export const FILES = {
  terrain: 'js/sprites/env-terrain.js',
  layers: 'js/sprites/env-layers.js',
  arch: 'js/sprites/env-arch.js',
  story: 'js/sprites/env-story.js',
  ui: 'js/sprites/ui.js',
};
