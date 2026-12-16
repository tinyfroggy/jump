import { loopFrame, clampIndex } from './frames.js';
const ART_DEFAULTS = {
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
  // M3 chapter (The First Trial): js/sprites/chapter.js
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
  // The Unending Works (js/sprites/works.js)
  ui_zone_intake: [16, 16, 1, '#f6cf75'], ui_zone_vertebrae: [16, 16, 1, '#f6cf75'], ui_zone_registry: [16, 16, 1, '#f6cf75'],
  wk_salvager: [14, 10, 3, '#8a7f94'], wk_eye: [12, 12, 3, '#8a7f94'], wk_carrier: [16, 14, 3, '#8a7f94'], wk_piston: [18, 14, 6, '#8a7f94'], wk_tracker: [12, 12, 3, '#8a7f94'], wk_choir: [16, 18, 4, '#8a7f94'],
  wk_keeper: [18, 22, 2, '#8a7f94'], wk_attendant: [16, 24, 2, '#8a7f94'], wk_technician: [16, 20, 2, '#8a7f94'], wk_conduit: [20, 20, 2, '#8a7f94'],
  wk_rest: [16, 24, 2, '#e0a050'], wk_pickup: [16, 16, 2, '#f6cf75'], wk_module: [12, 12, 2, '#9fd0c0'], wk_hook_pickup: [16, 16, 2, '#d39953'], wk_lift: [32, 12, 2, '#6b5f74'], wk_shutter: [16, 48, 2, '#6b5f74'], wk_ladder: [16, 16, 1, '#8a6a3a'], wk_lever: [12, 16, 2, '#d39953'], wk_goal: [16, 18, 2, '#ffca42'],
  wk_icon_hook: [10, 10, 2, '#d39953'], wk_icon_module: [10, 10, 2, '#9fd0c0'], wk_mod_icons: [12, 12, 6, '#9fd0c0'], wk_map_icons: [7, 7, 7, '#e8dcc0'],
  wk_cw_body: [32, 36, 5, '#8a6a5a'], wk_cw_weight: [40, 28, 2, '#5a4a54'], wk_rivet: [6, 6, 2, '#d39953'], wk_reg_core: [48, 44, 5, '#8a7f94'], wk_reg_face: [16, 16, 2, '#e8dcc0'], wk_scan: [8, 8, 2, '#ff8a3c'], wk_title_mark: [96, 24, 1, '#e8dcc0'],
};

export const ART = {};

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const isCanvas = v => !!v && typeof v === 'object' && Number.isFinite(v.width) && Number.isFinite(v.height) && v.width > 0 && v.height > 0 && typeof v.getContext === 'function';
// Estimated backing-store bytes of every canvas reachable from v: a canvas itself, or a plain
// object/array/Map/Set holding canvases (room bake state). Every reachable canvas is counted
// exactly once (the seen set dedupes aliases and cycles), including a second canvas stored
// beside a .canvas and canvases held in a Map/Set, which Object.values() cannot see (R6-2).
// The one deliberate blind spot is a plane helper's frame/context refs: district plane helpers
// (js/works/art/districts/common.js) carry their canvas plus `f` (the frame, which references
// the whole world) and `g` (its 2d context, which points back at the same canvas), so those two
// keys are never walked into. Their canvas is still counted through the .canvas entry.
// Used to cap plate caches by bytes rather than by entry count.
export function canvasBytes(v, seen = new Set()) {
  if (!v || typeof v !== 'object' || seen.has(v)) return 0;
  seen.add(v);
  let n = isCanvas(v) ? v.width * v.height * 4 : 0;
  let children;
  if (Array.isArray(v)) children = v;
  else if (v instanceof Map) children = [...v.keys(), ...v.values()];
  else if (v instanceof Set) children = v.values();
  else {
    children = [];
    for (const [k, child] of Object.entries(v)) {
      if (k === 'f' || k === 'g') continue; // plane-helper frame/context refs: see above
      children.push(child);
    }
  }
  for (const child of children) n += canvasBytes(child, seen);
  return n;
}

function rowsToCanvas(rows, palette) {
  const h = rows.length, w = rows[0].length;
  const c = makeCanvas(w, h), g = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const color = palette[rows[y][x]];
      if (color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); }
    }
  }
  return c;
}

function placeholder(key, w, h, color) {
  const c = makeCanvas(w, h), g = c.getContext('2d');
  if (key.startsWith('tile_')) {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, 7, w, 1); g.fillRect(0, 15, w, 1); g.fillRect(7, 0, 1, 7); g.fillRect(15, 8, 1, 7);
    if (key === 'tile_wall') { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, 0, w, 1); }
  } else if (key.startsWith('fx_') || key.startsWith('proj_')) {
    g.fillStyle = color; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = '#1a1423'; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(1, 1, w - 2, h - 2);
  }
  return c;
}

// M4.1: the hero set overrides the M4 player sprites; ?hero=m4 shows the M4 hero (comparison only).
function heroSource(source) {
  if (typeof window === 'undefined') return source;
  if (window.SPRITES_HERO_TITLE) source = { ...source, ...window.SPRITES_HERO_TITLE }; // title-screen portrait (M4.1)
  if (!window.SPRITES_HERO) return source;
  if (typeof location !== 'undefined' && /[?&]hero=m4\b/.test(location.search)) {
    const m4 = { ...source };
    m4.player_dash = source.player_jump; // M4 had no dash pose
    return m4;
  }
  return { ...source, ...window.SPRITES_HERO };
}

export function bakeArt(source = window.SPRITES || {}) {
  source = heroSource(source);
  const missing = [];
  for (const [key, [w, h, count, color]] of Object.entries(ART_DEFAULTS)) {
    const def = source[key] || (key.startsWith('ui_zone_') && typeof window !== 'undefined' && window.SPRITES_ENV?.[key]);
    let frames = null;
    try {
      if (def && def.frames && def.frames.length) frames = def.frames.map(rows => rowsToCanvas(rows, def.palette));
    } catch (e) {
      console.warn('bad sprite', key, e);
    }
    if (!frames) {
      missing.push(key);
      frames = Array.from({ length: count }, () => placeholder(key, w, h, color));
    }
    ART[key] = frames;
  }
  if (missing.length) console.info('Using placeholders for:', missing.join(', '));
}

// Unknown keys and empty frame lists return undefined instead of throwing on
// frames.length (R6-1): callers that guard !img (Effects.render) stay safe, and a
// sprite removed from ART_DEFAULTS degrades to "draw nothing" here rather than
// crashing every frame that asks for it. A NaN progress/time indexes to undefined
// the same way. A timer or progress out of range (negative, NaN, Infinity, huge) always lands on a
// real frame (ANIM-4): frameOf wraps, frameAt clamps (js/core/frames.js).
export function frameOf(key, t, fps) {
  const frames = ART[key];
  if (!frames?.length) return undefined;
  return frames[loopFrame(t, fps, frames.length)];
}

export function frameAt(key, progress) {
  const frames = ART[key];
  if (!frames?.length) return undefined;
  return frames[clampIndex(progress * frames.length, frames.length)];
}

export function drawSprite(g, img, x, y, { flip = false, ang = 0 } = {}) {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (ang) g.rotate(ang);
  if (flip) g.scale(-1, 1);
  // Whole-pixel blit for odd and even sizes: never a half-pixel destination.
  g.drawImage(img, Math.round(-img.width / 2), Math.round(-img.height / 2));
  g.restore();
}

export function drawPivoted(g, img, x, y, ang, flipY, dx, dy) {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  g.rotate(ang);
  if (flipY) g.scale(1, -1);
  g.drawImage(img, Math.round(dx), Math.round(dy));
  g.restore();
}
