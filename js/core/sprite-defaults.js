// One table for every sprite the game bakes: default size, frame count and placeholder colour.
// js/core/art.js bakes from ART_DEFAULTS; tools/sprite-sheet.mjs checks the chapter sprite
// script (js/sprites/chapter.js) against CHAPTER_SPRITE_DEFAULTS, so the two cannot drift.
const BASE_DEFAULTS = {
  // M4.1 hero (js/sprites/hero.js): 16x18, hitbox columns 4-11 / rows 4-17, bottom-centre anchor.
  player_idle: [16, 18, 4, '#5fb0ff'], player_run: [16, 18, 6, '#5fb0ff'],
  player_jump: [16, 18, 1, '#5fb0ff'], player_fall: [16, 18, 1, '#5fb0ff'],
  player_wall: [16, 18, 1, '#5fb0ff'], player_dash: [16, 18, 1, '#5fb0ff'], hero_title: [40, 56, 4, '#5fb0ff'],
  enemy_idle: [12, 14, 2, '#d0503c'], enemy_hurt: [12, 14, 1, '#ffffff'],
  weapon_rpg: [14, 6, 1, '#8a6a3a'], weapon_hook: [12, 6, 1, '#9aa4b0'],
  weapon_pistol: [9, 5, 1, '#6a6a7a'], weapon_sword: [14, 5, 1, '#d8e0ec'],
  weapon_machinegun: [14, 6, 1, '#6a6a7a'], weapon_sniper: [18, 5, 1, '#6a6a7a'],
  proj_rocket: [7, 3, 1, '#ffb347'], proj_hook: [5, 5, 1, '#c8d0dc'], proj_bullet: [3, 1, 1, '#fff2a0'],
  proj_sniper: [7, 1, 1, '#ffffff'], proj_orb: [6, 6, 2, '#ff5fa0'], proj_orb_reflected: [6, 6, 2, '#7fe8ff'],
  enemy_turret: [12, 12, 3, '#9a5a8a'], enemy_dummy: [12, 14, 2, '#c8a060'],
  enemy_training: [12, 20, 2, '#c8a060'], enemy_training_hang: [12, 16, 2, '#c8a060'],
  fx_deflect: [13, 13, 3, '#c8f0ff'], fx_pogo: [14, 6, 3, '#fff2a0'],
  tile_wall: [16, 16, 1, '#5a5068'], tile_bg: [16, 16, 1, '#1c1726'],
  fx_explosion: [24, 24, 5, '#ff8a3c'], fx_dust: [6, 4, 3, '#c8bca8'], fx_muzzle: [5, 5, 2, '#fff2a0'],
  fx_slash: [20, 24, 3, 'rgba(220,240,255,0.6)'],
  icon_rpg: [12, 12, 1, '#8a6a3a'], icon_hook: [12, 12, 1, '#9aa4b0'],
  icon_pistol: [12, 12, 1, '#6a6a7a'], icon_sword: [12, 12, 1, '#d8e0ec'],
  icon_machinegun: [12, 12, 1, '#6a6a7a'], icon_sniper: [12, 12, 1, '#6a6a7a'],
  obj_sign: [12, 12, 1, '#8a6a3a'], obj_flag_off: [8, 16, 1, '#6b5f74'], obj_flag_on: [8, 16, 2, '#f6cf75'],
  obj_portal: [16, 24, 4, '#7a5cff'], fx_sparkle: [5, 5, 3, '#fff2a0'],
};

// M3 chapter (The First Trial): js/sprites/chapter.js
export const CHAPTER_SPRITE_DEFAULTS = {
  ch_tile_wall: [16, 16, 4, '#4a3a44'], ch_tile_top: [16, 16, 1, '#57444e'], ch_tile_bg: [16, 16, 2, '#1c1726'],
  ch_bg_far: [64, 64, 1, '#15101c'], ch_spikes: [16, 16, 1, '#c8c8d0'], ch_slag: [16, 16, 2, '#ff6a20'],
  ch_crumble: [16, 16, 3, '#8a6a5a'], ch_cracked: [16, 16, 1, '#5a4a54'], ch_oneway: [16, 6, 1, '#8a6a3a'],
  ch_anchor: [12, 12, 2, '#d39953'], ch_pedestal: [16, 10, 1, '#6b5f74'], ch_relic: [12, 12, 2, '#f6cf75'],
  ch_gate: [16, 48, 2, '#d39953'], ch_bell: [12, 16, 2, '#d39953'],
  ch_heart_full: [9, 8, 1, '#f6cf75'], ch_heart_empty: [9, 8, 1, '#3a3046'],
  en_crawler: [14, 10, 3, '#c8a060'], en_drifter: [12, 12, 3, '#d39953'], en_sentry: [12, 12, 3, '#d39953'],
  en_charger: [18, 14, 6, '#c8a060'], en_bulwark: [16, 18, 4, '#c8a060'], en_puffer: [14, 14, 3, '#e0c890'],
  boss_head: [48, 40, 4, '#d39953'], boss_hand: [32, 24, 3, '#d39953'], boss_core: [16, 16, 3, '#ffb347'],
  boss_wave: [16, 12, 3, '#ff6a20'], boss_rune: [16, 16, 2, '#ff5fa0'],
};

const WORKS_DEFAULTS = {
  // The Unending Works (js/sprites/works.js)
  ui_zone_intake: [16, 16, 1, '#f6cf75'], ui_zone_vertebrae: [16, 16, 1, '#f6cf75'], ui_zone_registry: [16, 16, 1, '#f6cf75'],
  wk_salvager: [14, 10, 3, '#8a7f94'], wk_eye: [12, 12, 3, '#8a7f94'], wk_carrier: [16, 14, 3, '#8a7f94'], wk_piston: [18, 14, 6, '#8a7f94'], wk_tracker: [12, 12, 3, '#8a7f94'], wk_choir: [16, 18, 4, '#8a7f94'],
  wk_keeper: [18, 22, 2, '#8a7f94'], wk_attendant: [16, 24, 2, '#8a7f94'], wk_technician: [16, 20, 2, '#8a7f94'], wk_conduit: [20, 20, 2, '#8a7f94'],
  wk_rest: [16, 24, 2, '#e0a050'], wk_pickup: [16, 16, 2, '#f6cf75'], wk_module: [12, 12, 2, '#9fd0c0'], wk_hook_pickup: [16, 16, 2, '#d39953'], wk_lift: [32, 12, 2, '#6b5f74'], wk_shutter: [16, 48, 2, '#6b5f74'], wk_ladder: [16, 16, 1, '#8a6a3a'], wk_lever: [12, 16, 2, '#d39953'], wk_goal: [16, 18, 2, '#ffca42'],
  wk_icon_hook: [10, 10, 2, '#d39953'], wk_icon_module: [10, 10, 2, '#9fd0c0'], wk_mod_icons: [12, 12, 6, '#9fd0c0'], wk_map_icons: [7, 7, 7, '#e8dcc0'],
  wk_cw_body: [32, 36, 5, '#8a6a5a'], wk_cw_weight: [40, 28, 2, '#5a4a54'], wk_rivet: [6, 6, 2, '#d39953'], wk_reg_core: [48, 44, 5, '#8a7f94'], wk_reg_face: [16, 16, 2, '#e8dcc0'], wk_scan: [8, 8, 2, '#ff8a3c'], wk_title_mark: [96, 24, 1, '#e8dcc0'],
};

export const ART_DEFAULTS = { ...BASE_DEFAULTS, ...CHAPTER_SPRITE_DEFAULTS, ...WORKS_DEFAULTS };
