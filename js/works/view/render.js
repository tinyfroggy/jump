// The Unending Works: drawing. World-space objects (rests, NPCs, pickups, levers, the lift, hatches,
// lore plates, shutters and ladders), the Hook rope, the boss, the HUD (hearts, Hook, guns, modules,
// plate), banners and district cards, fades, the dialog box, scenes, the rest menu, the explored
// map and the completion card.
//
// Pure presentation: everything here reads world.works and never writes simulation state. The only
// state kept is render-side (hit boxes for mouse input in UI_HITS, small caches in WeakMaps).
import { TILE, VIEW_W, VIEW_H } from '../../config.js';
import { blinkOn } from '../../core/flash.js';
import { wrapIndex } from '../../core/frames.js';
import { ART, drawSprite, makeCanvas } from '../../core/art.js';
import { FX } from '../../core/fx.js';
import { bindingOf, codeName } from '../../core/input.js';
import { setFont, fontSize, COLORS } from '../../ui/theme.js';
import { wrapText } from '../../ui/text.js';
import { frame, plate, headerBand, rule, selection, chevron, glyph, gu, footer, divider, emblem, emblemFor, shadowText, UI, SKINS, skin, useSkin, skinFor } from '../../ui/chrome.js';
import { ink, gold, milk, fire, ice, intake, vertebrae, registry } from '../art/palette.js';
import { ENV_OPTS } from '../../env/env.js';
import { drawBossBar } from '../bosses/counterweight.js';
import { enemyKindDef } from '../../entities/enemy.js';
import { drawSword } from '../../ui/hud.js';
import { nearbySign } from '../../world/props.js';
import { chargeProgress } from '../../entities/player.js';
import { cooldownFraction, isEmpty } from '../../weapons/arsenal.js';
import { isSolidChar } from '../../chapter/room-level.js';
import { renderHook, hookReady } from '../abilities/hook.js';
import { NPCS } from '../lore.js';
import { MODULES, CAPACITY, loadoutCost, MODULE_TUNING } from '../abilities/modules.js';
import { RECTS, CW, CH, SHAFT, DISTRICTS } from '../world/layout.js';
import { ROOMS, WORLDS, worldIdOf, bossFlag } from '../rooms.js';
import { MAPS } from '../room-maps.js';
const VESSEL_COUNT = Object.values(MAPS).reduce((n, m) => n + m.join('').split('o').length - 1, 0);
import { parseRoom, restOptions, typeDone, typeShown, objectives, trialLocked, PIECES_PER_HEART, PIECE_FX_TIME } from '../run.js';
import { drawLookBoss, drawLookProp } from './look.js';
import { drawTraps } from '../world/traps.js';

// Colours: the game's warm bone-and-ember UI, with one cold tint per district for the map.
const INK = UI.ink, DIM = UI.dim, GOLD = UI.gold, EMBER = UI.ember, DANGER = UI.danger;
const GLINT = '#dff4f4';       // pickups (art contract: pale cyan-white)
const COLD = '#9fb8c8';        // cold artificial light (the Works' lamps)
const WARM = '#f0b060';        // the only warm light: an activated rest
export const DISTRICT_TINT = {
  A: { room: '#1e262d', air: '#334049', edge: '#8fa2b0', name: '#a8bccb' }, // cold blue-grey
  B: { room: '#2a2119', air: '#4a3926', edge: '#c8a070', name: '#d8b080' }, // amber furnace
  C: { room: '#2a1b1e', air: '#4a3034', edge: '#c8a0a0', name: '#d8b8b0' }, // surgical crimson
};
export const MAP_ICON = { player: 0, rest: 1, npc: 2, blocked: 3, shortcut: 4, item: 5, boss: 6 };
// Opened-shortcut flags shown on the map (the lift and the arch are drawn as links).
export const SHORTCUT_FLAGS = ['shutter:B1', 'shutter:C2', 'ladder:A2', 'ladder:C1', 'lift:C7'];

// Mouse hit boxes of the open Works UI (canvas px), written while drawing, read by js/works/view/ui.js.
export const UI_HITS = { kind: null, list: [] };

const art = key => ART[key] && ART[key].length ? ART[key] : null;
const blink = (t, hz = 2) => blinkOn(t, hz * 2); // steady when flashes are reduced (ANIM-5)

// The key / button name of an action, for prompts ("S", "D-pad down", "Right click").
export function keyName(action, padActive) {
  const b = bindingOf(action);
  if (padActive) return codeName(b.pad.find(Boolean));
  return codeName(b.keys.find(Boolean) || b.mouse[0]);
}

// ================================================================================================
// World space (drawn into the low-res view, camera already applied)
// ================================================================================================

// Shutter ('H') and ladder (':') cells of the current room, grouped in vertical runs.
const runsCache = new WeakMap();
function cellRuns(info) {
  let r = runsCache.get(info);
  if (r) return r;
  const map = info.def.map, out = { H: [], ':': [] };
  for (const ch of ['H', ':']) {
    for (let c = 0; c < info.cols; c++) {
      let start = -1;
      for (let row = 0; row <= info.rows; row++) {
        const on = row < info.rows && map[row][c] === ch;
        if (on && start < 0) start = row;
        if (!on && start >= 0) { out[ch].push({ c, r0: start, r1: row - 1 }); start = -1; }
      }
    }
  }
  runsCache.set(info, out);
  return out;
}

function drawShortcuts(g, world, run, t) {
  const info = run.info, cond = info.def.cond || {}, runs = cellRuns(info);
  // MV-04 prop hooks draw a run themselves (true) or leave it to the art below.
  const H = cond.H ? runs.H.filter(s => !drawLookProp('shutter', g, world, s, t, { open: run.flags.has(cond.H) })) : [];
  const L = cond[':'] ? runs[':'].filter(s => !drawLookProp('ladder', g, world, s, t, { down: run.flags.has(cond[':']) })) : [];
  const shutter = art('wk_shutter'), ladder = art('wk_ladder');
  if (shutter && cond.H) {
    const open = run.flags.has(cond.H), img = shutter[open ? 1 : 0];
    for (const s of H) {
      const x = s.c * TILE, y = s.r0 * TILE, h = (s.r1 - s.r0 + 1) * TILE;
      if (open) { g.drawImage(img, 0, 0, img.width, Math.min(img.height, 16), x, y, TILE, 16); continue; }
      // Closed: the door art tiled down the opening (top frame first, then the body).
      for (let yy = 0; yy < h; yy += img.height) g.drawImage(img, 0, 0, img.width, Math.min(img.height, h - yy), x, y + yy, TILE, Math.min(img.height, h - yy));
    }
  }
  if (ladder && cond[':']) {
    const down = run.flags.has(cond[':']);
    for (const s of L) {
      if (down) { for (let r = s.r0; r <= s.r1; r++) g.drawImage(ladder[0], s.c * TILE, r * TILE); continue; }
      // Not lowered yet: the rolled ladder hangs at the top of its run, faint.
      g.globalAlpha = 0.45;
      g.drawImage(ladder[0], s.c * TILE, s.r0 * TILE);
      g.globalAlpha = 1;
    }
  }
}

function glow(g, x, y, r, color, a) {
  // Gradient-less contexts (the Node test harness's stub ctx) hand back undefined
  // instead of a gradient: skip the glow there, like drawVignette does (R5-5).
  const grad = g.createRadialGradient && g.createRadialGradient(x, y, 0, x, y, r);
  if (!grad || !grad.addColorStop) return;
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = a;
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}

function drawRestLamp(g, world, run, r, t) {
  const frames = art('wk_rest'), lit = run.rests.has(r.id), here = run.rest && run.rest.id === r.id;
  if (drawLookProp('rest', g, world, r, t, { lit, here })) return;
  if (lit) glow(g, r.x, r.bottom - 20, here ? 34 : 26, WARM, (here ? 0.22 : 0.14) * (FX.flashes < 1 ? 1 : 0.92 + 0.08 * Math.sin(t * 5.3)));
  else glow(g, r.x, r.bottom - 20, 18, COLD, 0.06);
  if (frames) {
    const img = frames[lit ? 1 : 0];
    drawSprite(g, img, r.x, r.bottom - img.height / 2);
  }
}

function drawNpc(g, world, n, t) {
  if (drawLookProp('npc', g, world, n, t)) return;
  const def = NPCS[n.npc], frames = def && art(def.sprite);
  if (!frames) return;
  const img = frames[wrapIndex(t * 1.3 + n.x * 0.01, frames.length)];
  const wall = n.npc === 'conduit'; // a grille in the wall faces the room, never turns
  const p = world.player, flip = !wall && p.x + p.w / 2 < n.x;
  if (wall) glow(g, n.x, n.bottom - 10, 16, '#c8d0d0', 0.08);
  drawSprite(g, img, n.x, n.bottom - img.height / 2, { flip });
}

function drawPickup(g, world, pk, t) {
  if (pk.item === 'vessel') return drawHeartPiece(g, pk, t, world.works ? world.works.pieces % PIECES_PER_HEART : 0);
  if (drawLookProp('pickup', g, world, pk, t)) return;
  const key = pk.item === 'hook' ? 'wk_hook_pickup' : pk.module ? 'wk_module' : 'wk_pickup';
  const frames = art(key);
  const bob = Math.round(Math.sin(t * 2.6 + pk.x * 0.05) * 2), y = pk.bottom - 10 + bob;
  const flash = ((t + pk.x * 0.013) % 1.8) < 0.18; // a short glint every ~2 s
  glow(g, pk.x, y, 14, GLINT, 0.12 + (flash ? 0.1 : 0));
  if (frames) drawSprite(g, frames[flash && frames.length > 1 ? 1 : 0], pk.x, y);
  if (pk.gun && ART[`icon_${pk.gun}`]) {
    // The bundle's contents glimmer above it.
    g.globalAlpha = 0.85;
    drawSprite(g, ART[`icon_${pk.gun}`][0], pk.x, y - 12 + Math.round(Math.sin(t * 2.6 + 1) * 1));
    g.globalAlpha = 1;
  }
  if (flash) { g.fillStyle = GLINT; g.fillRect(Math.round(pk.x + 4), Math.round(y - 7), 1, 3); g.fillRect(Math.round(pk.x + 3), Math.round(y - 6), 3, 1); }
}

// A heart piece (three make a new heart): the very piece of the HUD's heart that it fills next, a
// shard in its ink edge over a pale ghost of the whole heart, in a slow glow with a pale ring.
function drawHeartPiece(g, pk, t, seg) {
  const bob = Math.round(Math.sin(t * 2.2 + pk.x * 0.05) * 2), y = pk.bottom - 11 + bob;
  const pulse = still() ? 0.5 : 0.5 + 0.5 * Math.sin(t * 3);
  glow(g, pk.x, y, 18, '#88fffa', 0.1 + 0.08 * pulse);
  const ghost = flashArt(-1), shard = shardArt(seg);
  const w = ghost.width * 2, hh = ghost.height * 2, x0 = Math.round(pk.x - w / 2), y0 = Math.round(y - hh / 2);
  g.imageSmoothingEnabled = false;
  g.globalAlpha = 0.16 + 0.08 * pulse;
  g.drawImage(ghost, x0, y0, w, hh);
  g.globalAlpha = 1;
  g.drawImage(shard, x0, y0, w, hh);
  g.fillStyle = GLINT;
  g.globalAlpha = 0.35 + 0.4 * pulse;
  const r = 11;
  for (let a = 0; a < 16; a++) { const k = a / 16 * Math.PI * 2 + (still() ? 0 : t * 0.8); g.fillRect(Math.round(pk.x + Math.cos(k) * r), Math.round(y + Math.sin(k) * r), 1, 1); }
  g.globalAlpha = 1;
}

// The Goal (F) of a separate map: a gold flag on a pole, waving gently, in a warm glow.
function drawGoal(g, world, gt, t) {
  const frames = art('wk_goal');
  if (!frames) return;
  const img = frames[still() ? 0 : wrapIndex(t * 1.6, frames.length)];
  glow(g, gt.x, gt.bottom - img.height / 2, 24, '#ffca42', 0.16 + (still() ? 0 : 0.05 * Math.sin(t * 3)));
  drawSprite(g, img, gt.x, gt.bottom - img.height / 2);
}

function drawLift(g, world, run, j, t) {
  const frames = art('wk_lift'), open = run.flags.has('lift:C7');
  if (drawLookProp('lift', g, world, j, t, { open })) return;
  // Cables rise out of view: the lift is a long way from anywhere.
  g.fillStyle = '#3a3a44';
  g.fillRect(Math.round(j.x - 12), Math.round(j.bottom - 260), 1, 254);
  g.fillRect(Math.round(j.x + 11), Math.round(j.bottom - 260), 1, 254);
  if (frames) drawSprite(g, frames[open ? 1 : 0], j.x, j.bottom - 4);
  if (!open && blink(t, 0.5)) { g.fillStyle = '#c84a32'; g.fillRect(Math.round(j.x) - 1, Math.round(j.bottom - 10), 2, 2); }
}

function drawHatch(g, world, u, t) {
  if (drawLookProp('hatch', g, world, u, t)) return;
  const x = Math.round(u.x), b = Math.round(u.bottom);
  g.fillStyle = '#07060a';
  g.fillRect(x - 9, b - 13, 18, 13);
  g.fillRect(x - 7, b - 15, 14, 2);
  g.fillStyle = '#6a6070';
  g.fillRect(x - 10, b - 13, 1, 13);
  g.fillRect(x + 9, b - 13, 1, 13);
  g.fillRect(x - 8, b - 15, 1, 2);
  g.fillRect(x + 7, b - 15, 1, 2);
  g.fillRect(x - 6, b - 16, 12, 1);
  // A grille of ribs inside the duct mouth.
  g.fillStyle = '#2a2430';
  for (let i = -6; i <= 6; i += 3) g.fillRect(x + i, b - 12, 1, 12);
}

function drawLorePlate(g, world, l, near, t) {
  if (drawLookProp('lore', g, world, l, t, { near })) return;
  const x = Math.round(l.x), b = Math.round(l.bottom);
  g.fillStyle = '#2a2228';
  g.fillRect(x, b - 8, 1, 8);
  g.fillStyle = near ? '#c8a870' : '#8a7458';
  g.fillRect(x - 6, b - 17, 13, 9);
  g.fillStyle = '#1a1418';
  g.fillRect(x - 5, b - 16, 11, 7);
  g.fillStyle = near ? '#e8d8a8' : '#a89878';
  for (let i = 0; i < 3; i++) g.fillRect(x - 4, b - 15 + i * 2, i === 2 ? 6 : 9, 1);
}

// Under enemies and the player: the room's Works objects and the boss.
export function drawWorksWorld(g, world) {
  const run = world.works;
  if (!run || !run.props || !run.info) return;
  const t = world.t, P = run.props;
  // The room's trap machinery (js/works/world/traps.js), behind everything else.
  if (run.traps && !drawLookProp('trap', g, world, run.traps, t)) drawTraps(g, world, run.traps);
  drawShortcuts(g, world, run, t);
  for (const u of P.hatches) drawHatch(g, world, u, t);
  for (const l of P.lore) drawLorePlate(g, world, l, run.prompt && run.prompt.ent === l, t);
  for (const r of P.rests) drawRestLamp(g, world, run, r, t);
  for (const l of P.levers) { if (drawLookProp('lever', g, world, l, t)) continue; const f = art('wk_lever'); if (f) drawSprite(g, f[l.on ? 1 : 0], l.x, l.bottom - f[0].height / 2); }
  for (const j of P.lifts) drawLift(g, world, run, j, t);
  for (const n of P.npcs) drawNpc(g, world, n, t);
  const bossLocked = run.boss && !run.flags.has(run.boss.flag);
  const trialShut = trialLocked(run);
  for (const pk of P.pickups) if (!pk.taken && !(bossLocked && (pk.gun || pk.item === 'vessel')) && !(trialShut && (pk.gun || pk.module))) drawPickup(g, world, pk, t);
  for (const gt of P.goals || []) drawGoal(g, world, gt, t);
  if (run.boss && run.boss.impl.render && !drawLookBoss(g, world, run.boss)) run.boss.impl.render(g, world, run.boss.st);
}

// Over the player: the Hook rope and the Ringing Guard's deflect windows.
export function drawWorksFront(g, world) {
  const run = world.works;
  if (!run) return;
  renderHook(g, world, run.hook);
  if (run.equipped.includes('ring')) {
    const p = world.player, cx = p.x + p.w / 2, cy = p.y + p.h / 2, R = MODULE_TUNING.ringRadius;
    for (const o of world.hostiles || []) {
      if (o.dead || o.owner !== 'enemy' || o.deflectable === false) continue;
      const d = Math.hypot(o.x - cx, o.y - cy);
      if (d > R) continue;
      g.globalAlpha = 0.35 + 0.5 * (1 - d / R);
      g.strokeStyle = GLINT;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(Math.round(o.x) + 0.5, Math.round(o.y) + 0.5, (o.r || 3) + 3 + Math.round(3 * d / R), 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
  }
}

// The player is hidden while a death / retry / travel fade is dark.
export function worksHidePlayer(world) {
  const f = world.works && world.works.fade;
  return !!(f && f.hide && f.t > 0.04 && !f.done);
}

// ================================================================================================
// Screen space (full-resolution canvas, integer scale S)
// ================================================================================================
// MV-04 interface: every panel is a Works plate (js/ui/chrome.js) in the metal of the district the
// player stands in; type is cream, what can be chosen is gold, danger is fire, the player's own
// side is ice. HUD pieces carry a one-pixel ink edge so they read over the darkest and the
// brightest rooms without a backing plate (the HUD covers no more of the play field than before).
// Every blink and pulse is steady under reduced motion and scaled by the reduce-flashes setting.
import { dies, mapDies, docket } from '../art/astra/ui/records.js';
const toScreen = (screen, cam, x, y) => ({ x: screen.offX + Math.round((x - cam.x) * screen.scale), y: screen.offY + Math.round((y - cam.y) * screen.scale) });

function px(ctx, S, img, x, y, k = 1) { ctx.drawImage(img, x, y, img.width * S * k, img.height * S * k); }

const still = () => !!ENV_OPTS.reduceMotion;
const calm = () => still() || FX.flashes < 1; // no blinking cues: show them steady instead
// A blink that holds steady (on) when motion or flashes are reduced.
const cue = (t, hz) => calm() || blink(t, hz);

// The map's district colours (MV-04 palettes): solid rock, open air, the room edge and the name.
const MAP_TINT = {
  A: { room: '#121927', air: '#415c72', edge: '#9abdd0', name: '#c7dfec' },
  B: { room: '#211b24', air: '#705444', edge: '#d59766', name: '#efbd8d' },
  C: { room: '#101c25', air: '#38605d', edge: '#81b39c', name: '#b9dec4' },
};

// A sprite with a one-pixel ink silhouette around it (cached per frame). Drawn one pixel up and left.
const edgeMemo = new WeakMap();
function edged(img) {
  let c = edgeMemo.get(img);
  if (c) return c;
  const sil = makeCanvas(img.width, img.height), sg = sil.getContext('2d');
  sg.drawImage(img, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = ink;
  sg.fillRect(0, 0, img.width, img.height);
  c = makeCanvas(img.width + 2, img.height + 2);
  const g = c.getContext('2d');
  for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2], [0, 0], [2, 0], [0, 2], [2, 2]]) g.drawImage(sil, dx, dy);
  g.drawImage(img, 1, 1);
  edgeMemo.set(img, c);
  return c;
}
const pxEdged = (ctx, S, img, x, y) => px(ctx, S, edged(img), x - S, y - S);

// Pixel art from a mask: rows of characters, a colour per character ('.' clear).
const maskMemo = new Map();
function maskArt(key, rows, colors) {
  if (maskMemo.has(key)) return maskMemo.get(key);
  const c = makeCanvas(rows[0].length, rows.length), g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (colors[ch]) { g.fillStyle = colors[ch]; g.fillRect(x, y, 1, 1); } }));
  maskMemo.set(key, c);
  return c;
}

const enamel = { k: '#101321', w: milk, g: '#e8b97c', b: '#945852', i: ice, s: '#5099a0', f: fire };
let modules;
function moduleDies() {
  return modules ??= dies.map((rows, i) => maskArt('die'+i, rows, enamel));
}

// --- HUD ----------------------------------------------------------------------------------------
const hudMemo = new WeakMap();

// Layout of the HUD (view px, from the top-left corner). Exported for tests.
export function hudLayout(run, gunCount) {
  const hearts = { x: 6, y: 6, n: run.maxHp, w: 9, gap: 2 };
  // The heart being pieced together sits after the hearts while it has a piece (0 < pieces < 3).
  const piece = piecesHeld(run) > 0 ? { x: hearts.x + run.maxHp * (hearts.w + hearts.gap), y: hearts.y, have: piecesHeld(run) } : null;
  const modsX = hearts.x + (run.maxHp + (piece ? 1 : 0)) * (hearts.w + hearts.gap) + 4;
  const row2 = 18;
  const guns = gunCount > 0 ? { x: 6, y: row2, n: gunCount } : null;
  const swordX = guns ? 6 + 18 + Math.max(0, gunCount - 1) * 14 + 6 : 6;
  const hook = run.hook.owned ? { x: swordX + 12 + 12, y: row2 + 1 } : null;
  return { hearts, piece, mods: { x: modsX, y: 4, n: run.equipped.length }, guns, sword: { x: swordX, y: row2 + (guns ? 3 : 0) }, hook };
}

// Hearts: small enamel hearts in an ink edge (9 x 8 with the edge, the same footprint as
// the old heart sprites). A lost heart is an empty socket in the plate metal. The last heart, when it
// is the only one left, is ringed in fire and beats (4 Hz) unless motion or flashes are reduced; then
// it stays ringed (shape and size say "last heart" without the colour).
const HEART = [
  '.........',
  '..##.##..',
  '.#######.',
  '.#######.',
  '..#####..',
  '...###...',
  '....#....',
  '.........',
];
function heartArt(kind) {
  const inside = (x, y) => HEART[y] && HEART[y][x] === '#';
  const rows = HEART.map((r, y) => [...r].map((ch, x) => {
    if (ch === '#') {
      if (kind === 'full') {
        if (x === 2 && y === 2) return 'w';
        if (!inside(x, y - 1) || !inside(x - 1, y)) return 'h';
        if (!inside(x, y + 1) || !inside(x + 1, y)) return 's';
        return 'm';
      }
      if (!inside(x, y - 1) || !inside(x - 1, y)) return 'd';
      if (!inside(x, y + 1) || !inside(x + 1, y)) return 'l';
      return 'e';
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy)) return 'k';
    return '.';
  }).join(''));
  return maskArt(`heart:${kind}`, rows, {
    k: kind === 'low' ? fire : ink,
    m: '#60d2d0', h: '#caffe6', s: '#297082', w: milk,
    e: '#111627', d: '#728397', l: '#435268',             // an empty socket: recessed metal
  });
}
// Heart pieces. The heart splits into three: the left lobe, the right lobe and the point, with an
// ink crack down the middle of the lobes. piecesHeld: the pieces toward the next heart (0-2).
export const piecesHeld = (run) => (run.pieces || 0) % PIECES_PER_HEART;
function heartSeg(x, y) {
  if (!HEART[y] || HEART[y][x] !== '#') return -1;
  if (y >= 4) return 2;
  return x < 4 ? 0 : x > 4 ? 1 : 3; // 3: the crack
}
// The HUD's socket for the heart being pieced together: its first `have` pieces in enamel, the rest
// recessed metal, a crack between them.
function pieceSocketArt(have) {
  const inside = (x, y) => heartSeg(x, y) >= 0;
  const rows = HEART.map((r, y) => [...r].map((ch, x) => {
    const sg = heartSeg(x, y);
    if (sg === 3) return 'k';
    if (sg >= 0) {
      const own = (dx, dy) => heartSeg(x + dx, y + dy) === sg;
      if (sg < have) {
        if (!own(0, -1) || !own(-1, 0)) return 'h';
        if (!own(0, 1) || !own(1, 0)) return 's';
        return 'm';
      }
      if (!inside(x, y - 1) || !inside(x - 1, y)) return 'd';
      if (!inside(x, y + 1) || !inside(x + 1, y)) return 'l';
      return 'e';
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy)) return 'k';
    return '.';
  }).join(''));
  return maskArt(`heart:pieces${have}`, rows, { k: ink, m: '#60d2d0', h: '#caffe6', s: '#297082', e: '#111627', d: '#728397', l: '#435268' });
}
// One piece alone, in its own ink edge (the pickup in the world).
function shardArt(seg) {
  const own = (x, y) => heartSeg(x, y) === seg;
  const rows = HEART.map((r, y) => [...r].map((ch, x) => {
    if (own(x, y)) {
      if (!own(x, y - 1) || !own(x - 1, y)) return 'h';
      if (!own(x, y + 1) || !own(x + 1, y)) return 's';
      return 'm';
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (own(x + dx, y + dy)) return 'k';
    return '.';
  }).join(''));
  return maskArt(`heart:shard${seg}`, rows, { k: ink, m: '#60d2d0', h: '#caffe6', s: '#297082' });
}
// A flat silhouette of a heart piece (or of the whole heart, seg -1), for the pickup flash.
function flashArt(seg) {
  const rows = HEART.map((r, y) => [...r].map((ch, x) => {
    const sg = heartSeg(x, y);
    return sg >= 0 && (seg < 0 || sg === seg) ? 'w' : '.';
  }).join(''));
  return maskArt(`heart:flash${seg}`, rows, { w: milk });
}

const heartFor = (kind) => (kind === 'low' ? lowHeart() : heartArt(kind));
function lowHeart() {
  // The full heart ringed in fire outside its ink edge (11 x 10).
  if (maskMemo.has('heart:lowfull')) return maskMemo.get('heart:lowfull');
  const full = heartArt('full'), c = makeCanvas(HEART[0].length + 2, HEART.length + 2), g = c.getContext('2d');
  const ringed = maskArt('heart:ring', HEART.map((r, y) => [...r].map((ch, x) => {
    if (ch === '#') return '.';
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (HEART[y + dy] && HEART[y + dy][x + dx] === '#') return 'f';
    return '.';
  }).join('')), { f: fire });
  g.drawImage(edged(ringed), 0, 0);
  g.drawImage(full, 1, 1);
  g.drawImage(ringed, 1, 1);
  maskMemo.set('heart:lowfull', c);
  return c;
}

function drawHearts(ctx, S, ox, oy, run, t) {
  for (let i = 0; i < run.maxHp; i++) {
    const x = ox + (6 + i * 11) * S, y = oy + 6 * S, have = i < run.hp;
    const low = run.hp === 1 && i === 0;
    if (low) {
      ctx.globalAlpha = !calm() && Math.floor(t * 4) % 2 === 0 ? 0.75 : 1;
      px(ctx, S, heartFor('low'), x - S, y - S);
      ctx.globalAlpha = 1;
    } else px(ctx, S, heartFor(have ? 'full' : 'empty'), x, y);
  }
  const L = hudLayout(run, 0);
  if (L.piece) px(ctx, S, pieceSocketArt(L.piece.have), ox + L.piece.x * S, oy + L.piece.y * S);
  // A piece just taken: it (or the new heart it completed) flashes milk and throws a ring of sparks.
  const fx = run.pieceFx;
  if (fx) {
    const k = fx.t / PIECE_FX_TIME;
    const slot = fx.whole ? run.maxHp - 1 : run.maxHp;
    const x = ox + (6 + slot * 11) * S, y = oy + 6 * S;
    ctx.globalAlpha = calm() ? 0.5 * (1 - k) : (1 - k) * (0.6 + 0.4 * Math.abs(Math.cos(fx.t * 9)));
    px(ctx, S, flashArt(fx.whole ? -1 : fx.have - 1), x, y);
    if (!still()) {
      const cx = x + 4.5 * S, cy = y + 4 * S, r = (5 + k * (fx.whole ? 14 : 9)) * S;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = fx.whole ? milk : ice;
      for (let a = 0; a < 10; a++) {
        const q = a / 10 * Math.PI * 2;
        ctx.fillRect(Math.round(cx + Math.cos(q) * r), Math.round(cy + Math.sin(q) * r), S, S);
      }
    }
    ctx.globalAlpha = 1;
  }
}

// Capacity sockets (filled with ice = used), then the fitted modules, each in an ink edge. The
// Ledger Plate shows its state: a glint while it will take the next hit, a dull cracked plate once
// spent (it returns at a rest).
function socket(ctx, S, x, y, on) {
  ctx.fillStyle = ink;
  ctx.fillRect(x+S, y, 3*S, 5*S); ctx.fillRect(x, y+S, 5*S, 3*S);
  ctx.fillStyle = on ? ice : '#607183';
  ctx.fillRect(x + S, y + S, 3 * S, 3 * S);
  ctx.fillStyle = on ? milk : '#151829';
  ctx.fillRect(x + 2*S, y + 2*S, S, S);
}

function drawModulePips(ctx, S, x0, y0, run, t) {
  const icons = moduleDies();
  if (!icons || !run.equipped.length) return;
  let x = x0;
  const used = loadoutCost(run.equipped);
  for (let i = 0; i < CAPACITY; i++) { socket(ctx, S, x, y0 + 3 * S, i < used); x += 6 * S; }
  x += 2 * S;
  for (const id of run.equipped) {
    const m = Object.hasOwn(MODULES, id) ? MODULES[id] : null; // S5-6 sibling
    if (!m) continue;
    const spent = id === 'plate' && run.shieldUsed;
    ctx.globalAlpha = spent ? 0.45 : 1;
    pxEdged(ctx, S, icons[m.icon], x, y0);
    ctx.globalAlpha = 1;
    if (spent) { // a crack across the spent plate
      ctx.fillStyle = fire;
      for (let i = 0; i < 6; i++) ctx.fillRect(x + (3 + i) * S, y0 + (3 + (i % 2 ? i : i + 1)) * S, S, S);
    } else if (id === 'plate') {
      ctx.fillStyle = milk;
      if (cue(t, 0.4)) ctx.fillRect(x + 9 * S, y0 + S, S, S);
    }
    x += 13 * S;
  }
}

// A gun in a small recessed plate: the current one larger, rimmed in gold; the others rimmed in
// metal. Under it: readiness (gold), an empty gun's recharge (fire track, gold progress), and the
// machine gun's magazine (milk).
function drawGunBox(ctx, S, x, y, w, world, current) {
  const p = world.player, n = current ? 16 : 12, size = n * S, empty = isEmpty(p, w), k = skin();
  // Open brackets keep the carried tools distinct from the one in hand.
  ctx.fillStyle = current ? gold : k.metal[3];
  const arm = current ? 6*S : 3*S;
  for (const dx of [-1,1]) for (const dy of [-1,1]) {
    const cx = x+(dx<0 ? size : 0), cy = y+(dy<0 ? size : 0);
    ctx.fillRect(cx+dx*S,cy,dx*arm,dy*S);
    ctx.fillRect(cx,cy+dy*S,dx*S,dy*arm);
  }
  ctx.fillStyle = FX.contrast ? '#000000' : 'rgba(13,17,32,0.4)';
  ctx.fillRect(x + S, y + S, size - 2 * S, size - 2 * S);
  const icon = ART[w.icon] && ART[w.icon][0];
  ctx.globalAlpha = empty ? 0.4 : current ? 1 : 0.8;
  if (icon) ctx.drawImage(icon, x + (current ? 2 : 1) * S, y + (current ? 2 : 1) * S, (current ? 12 : 10) * S, (current ? 12 : 10) * S);
  ctx.globalAlpha = 1;
  const barY = y + size + S;
  if (empty) {
    ctx.fillStyle = fire;
    ctx.fillRect(x, barY, size, S);
    ctx.fillStyle = gold;
    ctx.fillRect(x, barY, Math.round(size * Math.min(1, chargeProgress(p, w.id))), S);
  } else {
    const f = cooldownFraction(world.arsenal, w);
    if (f > 0) { ctx.fillStyle = current ? gold : UI.dim; ctx.fillRect(x, barY, Math.round(size * f), S); }
  }
  if (current && w.rounds > 6) {
    const left = p.charges[w.id] || 0;
    ctx.fillStyle = ink;
    ctx.fillRect(x, barY + 2 * S, size, S);
    ctx.fillStyle = milk;
    ctx.fillRect(x, barY + 2 * S, Math.round(size * left / w.rounds), S);
  } else if (current && w.rounds > 1) {
    const left = p.charges[w.id] || 0;
    const gap = S, pipW = Math.floor((size - gap * (w.rounds - 1)) / w.rounds);
    for (let i = 0; i < w.rounds; i++) {
      ctx.fillStyle = i < left ? milk : ink;
      ctx.fillRect(x + i * (pipW + gap), barY + 2 * S, pipW, S);
    }
  }
}

// Owned guns: the current one large, the others small beside it. No guns: nothing at all.
function drawGuns(ctx, S, x0, y0, world) {
  const a = world.arsenal, slots = a.slots;
  if (!slots.length) return;
  const cur = slots[a.index] || slots[0];
  drawGunBox(ctx, S, x0, y0, cur, world, true);
  let x = x0 + 18 * S;
  slots.forEach(w => {
    if (w === cur) return;
    drawGunBox(ctx, S, x, y0 + 2 * S, w, world, false);
    x += 14 * S;
  });
}

function drawHookIcon(ctx, S, x, y, run, t) {
  if (!run.hook.owned) return;
  const ready = hookReady(run.hook);
  let m = hudMemo.get(run);
  if (!m) hudMemo.set(run, m = { ready, flashT: -1 });
  if (ready && !m.ready) m.flashT = t; // just recovered: a short pulse
  m.ready = ready;
  const pulse = m.flashT >= 0 && t - m.flashT < 0.35 && !calm();
  if (pulse) { ctx.fillStyle = `rgba(136,255,250,${(0.3 * FX.flashes).toFixed(3)})`; ctx.fillRect(x - S, y - S, 12 * S, 12 * S); }
  ctx.globalAlpha = ready ? 1 : 0.75;
  const hook = maskArt('hook:'+ready, [
    '...kkk....','..kiwik...','..kikik...','...kik....','...kik.kk.',
    '...kik.kik','..kiikkwik','..kiwwwik.','...kiisk..','....kkk...',
  ], ready ? enamel : { k: ink, i: '#69778d', s: ink, w: '#adbbc2' });
  px(ctx,S,hook,x,y);
  if (!ready) {
    ctx.fillStyle = milk;
    for (let i=1; i<9; i++) ctx.fillRect(x+i*S,y+(9-i)*S,S,S);
  }
  ctx.globalAlpha = 1;
}

// Interaction prompt over the object the player would use: a chip with the key (a key cap, or the
// controller button) and the action, gold-lipped (interactables are gold), with a tab pointing down.
function drawPrompt(ctx, screen, cam, run, padActive, size) {
  const pr = run.prompt;
  if (!pr || run.ui || run.fade) return;
  const S = screen.scale, e = pr.ent, key = keyName('interact', padActive);
  const at = toScreen(screen, cam, e.x, e.bottom - (pr.kind === 'npc' ? 34 : pr.kind === 'rest' ? 32 : 26));
  const fs = Math.max(10, Math.round(size * 0.9)), g = gu(fs), ch = fs + 2 * g, pd = S + 1;
  setFont(ctx, fs);
  const kw = glyph(ctx, S, key, 0, 0, fs, { pad: padActive, draw: false, h: ch }), lw = ctx.measureText(pr.label).width, gap = Math.round(fs * 0.35);
  const w = Math.round(pd + kw + gap + lw + pd + S), h = ch + 2 * pd, x = Math.max(screen.offX, Math.min(screen.offX + VIEW_W*S-w, Math.round(at.x-w/2))), y = Math.max(screen.offY, Math.round(at.y-h));
  ctx.fillStyle = ink;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = FX.contrast ? '#000000' : skin().core;
  ctx.fillRect(x + S, y + S, w - 2 * S, h - 2 * S);
  ctx.fillStyle = gold;
  ctx.fillRect(x, y+S, S, h-2*S);
  // The tab: a small ink-edged gold notch under the chip's centre.
  const cx = Math.round(at.x);
  ctx.fillStyle = ink;
  ctx.fillRect(cx - 2 * S, y + h, 4 * S, S);
  ctx.fillRect(cx - S, y + h + S, 2 * S, S);
  ctx.fillStyle = gold; ctx.fillRect(cx-S,y+h,2*S,S);
  glyph(ctx, S, key, x + pd, y + pd, fs, { pad: padActive, lit: true, h: ch });
  ctx.fillStyle = UI.ink;
  ctx.fillText(pr.label, x + pd + kw + gap, y + pd + Math.round((ch - fs) / 2));
  setFont(ctx, size);
}

// --- banners and district cards -----------------------------------------------------------------
const DISTRICT_BY_NAME = Object.fromEntries(Object.entries(DISTRICTS).map(([k, d]) => [d.name, k]));
const cardMemo = new WeakMap();
// The first room-entry banner of a district (only that room of the district visited so far) opens
// with a district card. Decided once per banner, so the card never flips mid-display.
export function isDistrictCard(run, b) {
  if (!b) return false;
  if (cardMemo.has(b)) return cardMemo.get(b);
  const d = DISTRICT_BY_NAME[b.sub];
  const card = !!d && [...run.visited].filter(id => districtOf(id) === d).length === 1 && run.roomId && districtOf(run.roomId) === d && b.title === ROOMS[run.roomId].name.toUpperCase();
  cardMemo.set(b, card);
  return card;
}

// A room or boss banner: a plate in the district's metal, the emblem at the left when the subtitle
// names a district, the title in gold, the subtitle in cream.
function drawBanner(screen, b, k, size) {
  const ctx = screen.ctx, S = screen.scale;
  const cx = screen.offX + VIEW_W * S / 2, y = screen.offY + 46 * S;
  ctx.globalAlpha = k;
  const big = Math.round(size * 1.4);
  setFont(ctx, big);
  const tw = ctx.measureText(b.title).width;
  setFont(ctx, size, 'normal');
  const maxW = 300 * S;
  const sub = b.sub ? wrapText(ctx, b.sub, maxW - 24 * S) : [];
  const sw = sub.length ? Math.max(...sub.map(l => ctx.measureText(l).width)) : 0;
  const d = DISTRICT_BY_NAME[b.sub];
  const ew = d ? 18 * S : b.pieces ? 24 * S : 0;
  const w = Math.max(tw, sw) + ew + 20 * S, h = big + sub.length * size * 1.3 + 12 * S;
  const x = Math.round(cx - w / 2), top = Math.round(y - 6 * S);
  plate(ctx, S, x, top, w, h, { skin: d ? SKINS[d] : skin() });
  ctx.fillStyle = skin().metal[2];
  for (let i=0;i<3;i++) for (const side of [-1,1]) {
    const ex = side<0 ? x : x+Math.round(w);
    ctx.fillRect(ex-side*3*S,top+Math.round(h/2)+(i-1)*4*S,-side*2*S,2*S);
  }
  if (d) emblem(ctx, S, emblemFor(b.sub), x + 9 * S, top + Math.round((h - 16 * S) / 2));
  // A heart piece banner shows the heart being pieced together, twice size: 1, 2 or all 3 pieces.
  else if (b.pieces) px(ctx, S, b.pieces >= PIECES_PER_HEART ? heartFor('full') : pieceSocketArt(b.pieces), x + 9 * S, top + Math.round((h - 16 * S) / 2), 2);
  const tx = x + 10 * S + ew, inner = w - 20 * S - ew;
  setFont(ctx, big);
  shadowText(ctx, S, b.title, tx + (inner - tw) / 2, y, gold);
  setFont(ctx, size, 'normal');
  sub.forEach((l, i) => shadowText(ctx, S, l, tx + (inner - ctx.measureText(l).width) / 2, y + big + 3 * S + i * size * 1.3, UI.ink));
  ctx.globalAlpha = 1;
  setFont(ctx, size);
}

// The district card: the first entry into a district. A taller plate in that district's metal with
// its emblem doubled, the district's name, its motto, a rule and the room's name. On a separate map
// (the editors' own) the map's name stands in for the district's.
function drawDistrictCard(screen, b, k, size, mapTitle = null) {
  const ctx = screen.ctx, S = screen.scale, key = DISTRICT_BY_NAME[b.sub], d = DISTRICTS[key], sk = SKINS[key] || skin();
  const cx = screen.offX + VIEW_W * S / 2, top = screen.offY + 30 * S;
  // Leave the pressure seals visible during the first release.
  if (b.title === ROOMS.A1.name.toUpperCase()) {
    const label = d.name.toUpperCase() + '  /  ' + b.title;
    setFont(ctx, size);
    const width = Math.max(ctx.measureText(label).width, ctx.measureText(d.motto).width) + 44 * S;
    const x = Math.round(cx - width / 2), y = screen.offY + 6 * S;
    ctx.globalAlpha = k;
    plate(ctx, S, x, y, width, 14 * S + size * 2, { skin: sk });
    emblem(ctx, S, emblemFor(d.name), x + 8 * S, y + size - S);
    shadowText(ctx, S, label, x + 30 * S, y + 5 * S, gold);
    setFont(ctx, size, 'normal');
    shadowText(ctx, S, d.motto, x + 30 * S, y + 8 * S + size, FX.contrast ? milk : sk.text);
    ctx.globalAlpha = 1;
    setFont(ctx, size);
    return;
  }
  ctx.globalAlpha = k;
  const big = Math.round(size * 1.8);
  setFont(ctx, big);
  const zt = (mapTitle || d.name).toUpperCase(), zw = ctx.measureText(zt).width;
  const motto = mapTitle ? 'A map of your own' : d.motto;
  setFont(ctx, size, 'normal');
  const mw = ctx.measureText(motto).width;
  setFont(ctx, size);
  const rw = ctx.measureText(b.title).width;
  const w = Math.max(zw, mw, rw) + 28 * S, h = 44 * S + big + size * 2.6 + 20 * S;
  const x = Math.round(cx - w / 2);
  plate(ctx, S, x, top, w, h, { skin: sk });
  // Twin foil impressions taper toward the district die.
  headerBand(ctx, S, x, top, w, 34 * S, sk);
  for (const side of [-1,1]) for (let i=0; i<7; i++) {
    const h = 13-2*i;
    ctx.fillStyle = sk.metal[2];
    ctx.fillRect(Math.round(cx+side*(20+i*5)*S),top+(21-h)*S,side*3*S,h*2*S);
    ctx.fillStyle = sk.lip;
    ctx.fillRect(Math.round(cx+side*(20+i*5)*S),top+(21-h)*S,side*2*S,S);
  }
  emblem(ctx, S, emblemFor(d.name), Math.round(cx - 16 * S), top + 6 * S, 2);
  let y = top + 44 * S;
  setFont(ctx, big);
  shadowText(ctx, S, zt, cx - zw / 2, y, gold);
  y += big + 2 * S;
  setFont(ctx, size, 'normal');
  shadowText(ctx, S, motto, cx - mw / 2, y, FX.contrast ? milk : sk.text);
  y += size * 1.4;
  divider(ctx, S, cx, y);
  y += 8 * S;
  setFont(ctx, size);
  shadowText(ctx, S, b.title, cx - rw / 2, y, FX.contrast ? milk : sk.text);
  ctx.globalAlpha = 1;
}

// --- fades ----------------------------------------------------------------------------------------
export function fadeAlpha(f) {
  if (!f) return 0;
  return f.t < f.mid ? f.t / f.mid : Math.max(0, 1 - (f.t - f.mid) / Math.max(1e-6, f.end - f.mid));
}

// Fades go to the world's ink. A hazard tints the dark with deep tissue red (scaled by the flash
// setting); a death closes in from the edges in the same red, then holds the ink.
function drawFade(screen, f) {
  const ctx = screen.ctx, S = screen.scale, W = VIEW_W * S, H = VIEW_H * S, x0 = screen.offX, y0 = screen.offY;
  const a = fadeAlpha(f);
  if (f.kind === 'hazard') ctx.fillStyle = `rgba(75,21,37,${(0.55 * a * FX.flashes).toFixed(3)})`;
  else if (f.kind === 'travel') ctx.fillStyle = `rgba(14,15,30,${Math.min(1, a * 1.1).toFixed(3)})`;
  else ctx.fillStyle = `rgba(12,10,22,${Math.min(1, a * 1.1).toFixed(3)})`;
  ctx.fillRect(x0, y0, W, H);
  if (f.kind === 'hazard' || calm()) return;
  // Inward rows of punch teeth. A reversed impression opens over the
  // destination; darkness at the midpoint stays complete.
  const death = f.kind === 'death';
  ctx.globalAlpha = a*(1-a)*3.5;
  for (let i=0; i<30; i++) {
    const d = Math.round((death ? 30 : 16)*a*(1+Math.abs(i-14.5)/8));
    for (const sign of [-1,1]) {
      const x = x0+i*16*S, y = sign>0 ? y0 : y0+H;
      ctx.fillStyle='#080a13';
      ctx.fillRect(x,y,16*S,sign*d*S);
      ctx.fillStyle=death ? '#764054' : '#45576a';
      ctx.fillRect(x+S,y+sign*(d-1)*S,14*S,sign*S);
      ctx.fillStyle='#080a13';
      ctx.fillRect(x+4*S,y+sign*d*S,8*S,sign*3*S);
    }
  }
  ctx.globalAlpha = 1;
}

// --- boss bar (default when a boss module brings none): the same hostile plate as B6 and C8 ------
function drawDefaultBossBar(screen, world, B) {
  const st = B.st;
  if (!st || !st.active || B.impl.defeated(st)) return;
  const hp = st.hp, max = st.maxHp || st.max;
  if (typeof hp !== 'number' || !max) return;
  const label = (B.impl.name || B.impl.title || B.name).toUpperCase();
  drawBossBar(screen, null, label, Math.max(0, hp) / max, st.phase || 1, st.phases || 1, !!st.open);
}

// ================================================================================================
// UI overlays
// ================================================================================================
function panelBox(screen, w, h, dy = 0) {
  const S = screen.scale;
  return { x: Math.round(screen.offX + (VIEW_W * S - w) / 2), y: Math.round(screen.offY + (VIEW_H * S - h) / 2 + dy * S) };
}

function footerHint(ctx, screen, text, size, padActive) {
  setFont(ctx, size, 'normal');
  footer(ctx, screen, text, size, padActive, VIEW_W, VIEW_H);
  setFont(ctx, size);
}

const hint = (padActive, keys, pad) => padActive ? pad : keys;

// A recessed well (portraits, the rest's detail column): ink edge, dark core, shadow at the top and
// left, the rim's light along the bottom.
function well(ctx, S, x, y, w, h) {
  const k = skin();
  ctx.fillStyle = ink;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = FX.contrast ? '#000000' : '#101222';
  ctx.fillRect(x + S, y + S, w - 2 * S, h - 2 * S);
  ctx.fillStyle = k.metal[2];
  ctx.fillRect(x + S, y + h - S, w - 2 * S, S);
  for (const end of [x+S,x+w-3*S]) {
    ctx.fillStyle = '#c59569';
    ctx.fillRect(end,y+S,2*S,2*S);
  }
}

// --- dialog -----------------------------------------------------------------------------------------
// Pages of an NPC (or a lore plate): name, portrait, text, page counter and a continue mark.
// Typewriter: the wrapped lines cut to the letters shown so far (wrapText joins words with one
// space, so a line break costs one letter of the budget).
export function typed(lines, shown) {
  if (shown === Infinity) return lines;
  const out = [];
  let left = shown;
  for (const l of lines) {
    if (left <= 0) break;
    out.push(l.slice(0, left));
    left -= l.length + 1;
  }
  return out;
}

export function dialogPage(ui) {
  const n = ui.lines.length, i = Math.min(ui.line, n - 1);
  return { text: ui.lines[i], index: i, count: n, last: i >= n - 1 };
}

export function drawDialog(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, t = world.t;
  const pg = dialogPage(ui);
  const W = 380 * S, portrait = 46 * S, pad = 10 * S;
  setFont(ctx, size, 'normal');
  const lines = wrapText(ctx, pg.text, W - portrait - pad * 3);
  const lh = Math.round(size * 1.4);
  const H = Math.max(portrait + pad * 2 - 4 * S, size * 1.6 + lines.length * lh + pad * 2 + 6 * S);
  const x = Math.round(screen.offX + (VIEW_W * S - W) / 2), y = Math.round(screen.offY + VIEW_H * S - H - size - 18 * S);
  plate(ctx, S, x, y, W, H);
  // Portrait: the speaker's own sprite in a recessed well, a pool of the district's lip light at its feet.
  const px0 = x + pad, py0 = y + pad - 2 * S, ph = H - pad * 2 + 4 * S;
  well(ctx, S, px0, py0, portrait, ph);
  ctx.fillStyle = skin().metal[1];
  for (let i=0; i<7; i++) {
    const inset = (i-3)**2;
    ctx.fillRect(px0+(4+6*i)*S,py0+(4+inset)*S,3*S,ph-(10+inset)*S);
  }
  const def = ui.npc && NPCS[ui.npc], frames = def && art(def.sprite);
  if (frames) {
    ctx.fillStyle = FX.contrast ? '#000000' : skin().metal[0];
    ctx.fillRect(px0 + S, py0 + ph - 5 * S, portrait - 2 * S, 4 * S);
    ctx.fillStyle = skin().lip;
    ctx.fillRect(px0 + 6 * S, py0 + ph - 5 * S, portrait - 12 * S, S);
    const img = frames[still() ? 0 : wrapIndex(t * 1.3, frames.length)], k = img.height * 2 * S > ph - 4 * S ? 1 : 2;
    ctx.drawImage(img, Math.round(px0 + (portrait - img.width * S * k) / 2), Math.round(py0 + ph - img.height * S * k - 4 * S), img.width * S * k, img.height * S * k);
  } else {
    // A lore plate: the plate itself, enlarged, in the district's metal.
    const cx = px0 + portrait / 2, cy = py0 + ph / 2, k = skin();
    ctx.fillStyle = ink; ctx.fillRect(cx - 15 * S, cy - 11 * S, 30 * S, 22 * S);
    ctx.fillStyle = k.metal[2]; ctx.fillRect(cx - 14 * S, cy - 10 * S, 28 * S, 20 * S);
    ctx.fillStyle = k.lip; ctx.fillRect(cx - 14 * S, cy - 10 * S, 28 * S, S);
    ctx.fillStyle = k.core; ctx.fillRect(cx - 12 * S, cy - 8 * S, 24 * S, 16 * S);
    ctx.fillStyle = k.metal[3];
    for (let i = 0; i < 4; i++) ctx.fillRect(cx - 9 * S, cy - 5 * S + i * 3 * S, (i === 3 ? 10 : 18) * S, S);
  }
  const tx = px0 + portrait + pad;
  setFont(ctx, size);
  shadowText(ctx, S, (ui.name || '').toUpperCase(), tx, y + pad - S, ui.lore ? UI.ember : gold);
  rule(ctx, S, tx, y + pad + Math.round(size * 1.15), x + W - pad - tx);
  setFont(ctx, size, 'normal');
  const done = typeDone(ui);
  typed(lines, done ? Infinity : typeShown(ui)).forEach((l, i) => shadowText(ctx, S, l, tx, y + pad + size * 1.6 + i * lh, UI.ink));
  // Page counter and continue mark (a down chevron: more; a square: the end). Steady when calm.
  const right = x + W - pad;
  if (pg.count > 1) { const s = `${pg.index + 1}/${pg.count}`; ctx.fillStyle = UI.dim; ctx.fillText(s, right - ctx.measureText(s).width, y + pad - S); }
  if (done && cue(t, 1.2)) {
    const mx = right - 5 * S, my = y + H - pad - 2 * S;
    ctx.fillStyle = ink;
    if (pg.last) ctx.fillRect(mx - 3 * S, my - 3 * S, 7 * S, 7 * S);
    else for (let i = 0; i < 3; i++) ctx.fillRect(mx - (3 - i) * S, my - 4 * S + i * S, (7 - i * 2) * S, 2 * S);
    ctx.fillStyle = gold;
    if (pg.last) ctx.fillRect(mx - 2 * S, my - 2 * S, 5 * S, 5 * S);
    else for (let i = 0; i < 3; i++) ctx.fillRect(mx - (2 - i) * S, my - 3 * S + i * S, (5 - i * 2) * S, S);
  }
  UI_HITS.kind = 'dialog';
  UI_HITS.list = [{ index: 0, x, y, w: W, h: H }];
  const act = !done ? 'show all' : pg.last ? 'close' : 'next';
  footerHint(ctx, screen, hint(padActive, `${keyName('interact', false)} / Space: ${act} · Esc: close`, `A: ${act} · B: close`), size, padActive);
}

// --- scenes -------------------------------------------------------------------------------------------
const pageMemo = new WeakMap();
function pageAge(ui) {
  let m = pageMemo.get(ui);
  if (!m || m.page !== ui.page) pageMemo.set(ui, m = { page: ui.page, t0: ui.t });
  return ui.t - m.t0;
}

// The record is hung by its neck between the two halves of a punch.
// The last page leaves a human-shaped hole, then the empty dies recur
// over the completed run.
function registration(ctx,S,cx,cy,released,small=false,impression='unit') {
  const put = (c,x,y,w=1,h=1) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(cx+x*S),Math.round(cy+y*S),w*S,h*S);
  };
  const brass = '#b68c65', bone = '#ebcb97', deep = '#0c1020', shade = '#495269';
  const gap = released ? 9 : 0;
  for (const d of [-1,1]) {
    const l = (c,x,y,w,h=1) => put(c,d*(x+gap),y,d*w,h);
    l(shade,12,0,small ? 50 : 115);
    l(shade,14,-3,small ? 31 : 82);
    l(brass,14,3,small ? 24 : 51);
    for (let i=0;i<6;i++) {
      const h = 2 + (5-i)*(small ? 1 : 2);
      l(shade,18+i*4,-h,2,h*2);
      l(brass,18+i*4,-h,2);
    }
    for (let i=0;i<=10;i++) {
      const dx = Math.round(Math.sqrt(121-i*i));
      l(bone,dx,-i,2); l(brass,dx,i,2);
    }
    if (!small) {
      for (let j=0;j<4;j++) {
        l(shade,8+j*3,-44,1,29-j*3);
        l(brass,7+j*3,-16-j*3,3,3);
      }
      for (let j=0;j<5;j++) l(brass,48+j*6,-7,2,2+j%2);
      l(shade,1,13,1,10); l(brass,1,22,2,2);
    }
  }
  if (impression === 'clock') {
    for (let i=0;i<12;i++) {
      const a = Math.PI*i/6;
      put(bone,Math.round(Math.cos(a)*7),Math.round(Math.sin(a)*7));
    }
    put(brass,-1,-1,3,3);
    for (let i=1;i<=5;i++) {
      put(bone,-i,-i); put(brass,i,Math.round(i*0.5));
    }
    return;
  }
  const figure = (dx,cast) => {
    put(cast,dx-2,-8,4,4); put(cast,dx-1,-4,2,3);
    put(cast,dx-4,-1,8,2); put(cast,dx-3,1,6,4); put(cast,dx-2,5,4,4);
    put(deep,dx,5,1,4); put(deep,dx-1,-6,3);
  };
  if (impression === 'ledger') {
    for (const d of [-1,1]) {
      put(brass,2*d,-8,6*d); put(brass,8*d,-8,d,15);
      for (let j=0;j<4;j++) put(bone,3*d,-5+j*3,(j===3 ? 2 : 4)*d);
      put(brass,d,7,8*d);
    }
    put(bone,0,-6,1,16);
  } else if (impression === 'pair') {
    figure(-5,bone); figure(5,'#8babab');
  } else {
    figure(0,released ? '#768394' : bone);
    if (released) { put(deep,-5,-1,10,2); put(brass,-7,-1,2); put(brass,5,-1,2); }
  }
}

function drawScene(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, x0 = screen.offX, y0 = screen.offY, W = VIEW_W * S, H = VIEW_H * S;
  const page = ui.pages[Math.min(ui.page, ui.pages.length - 1)] || {};
  const open = Math.min(1, ui.t / 0.5), age = pageAge(ui), k = Math.min(1, age / 0.6);
  ctx.fillStyle = `rgba(12,13,26,${(0.93 * open).toFixed(3)})`;
  ctx.fillRect(x0, y0, W, H);
  ctx.globalAlpha = open;
  const released = ui.id === 'registrar' && ui.page === ui.pages.length-1;
  const impression = ui.id === 'registrar'
    ? ['ledger','pair','pair','unit'][ui.page]
    : ui.page === 1 ? 'clock' : 'unit';
  registration(ctx,S,x0+W/2,y0+44*S,released,false,impression);
  ctx.globalAlpha = k * open;
  const maxW = 330 * S, lh = Math.round(size * 1.6);
  setFont(ctx, Math.round(size * 1.1), 'normal');
  const lines = wrapText(ctx, page.text || '', maxW), done = typeDone(ui);
  let y = Math.round(y0 + H * 0.42 - (lines.length * lh) / 2);
  // Typewriter: each line keeps its full-width centring, so the letters grow in place.
  const cut = typed(lines, done ? Infinity : typeShown(ui));
  lines.forEach((l, i) => { if (cut[i]) shadowText(ctx, S, cut[i], x0 + (W - ctx.measureText(l).width) / 2, y, UI.ink); y += lh; });
  if (page.mark && done) {
    // A stamp: hard capitals in a double ruled box, in the clay of a registry seal.
    y += 8 * S;
    setFont(ctx, size);
    const mw = ctx.measureText(page.mark).width + 16 * S, mh = size + 10 * S, mx = Math.round(x0 + (W - mw) / 2);
    ctx.fillStyle = '#b0755c';
    ctx.fillRect(mx, y, mw, S); ctx.fillRect(mx, y + mh - S, mw, S); ctx.fillRect(mx, y, S, mh); ctx.fillRect(mx + mw - S, y, S, mh);
    ctx.fillRect(mx + 2 * S, y + 2 * S, mw - 4 * S, S); ctx.fillRect(mx + 2 * S, y + mh - 3 * S, mw - 4 * S, S);
    ctx.fillRect(mx + 2 * S, y + 2 * S, S, mh - 4 * S); ctx.fillRect(mx + mw - 3 * S, y + 2 * S, S, mh - 4 * S);
    ctx.fillStyle = '#ffd293';
    ctx.fillText(page.mark, mx + 8 * S, y + 5 * S);
    y += mh;
  }
  UI_HITS.kind = 'scene';
  UI_HITS.list = [];
  if (page.choice && done) {
    y += 12 * S;
    setFont(ctx, size);
    const optH = Math.round(size * 1.9), ow = 220 * S, ox = Math.round(x0 + (W - ow) / 2), sel = ui.choice || 0;
    page.choice.forEach((label, i) => {
      const iy = y + i * optH, on = i === sel, top = iy - Math.round(size * 0.4);
      if (on) {
        selection(ctx, S, ox, top, ow, optH);
        chevron(ctx, S, ox + 4 * S, top + Math.round(optH / 2) - 3 * S - Math.round(S / 2));
      }
      shadowText(ctx, S, label, ox + 14 * S, iy, on ? gold : UI.ink);
      UI_HITS.list.push({ index: i, x: ox, y: top, w: ow, h: optH });
    });
  }
  ctx.globalAlpha = 1;
  // Index punched at the foot of the record.
  const n = ui.pages.length;
  for (let i = 0; i < n; i++) {
    const dx = Math.round(x0 + W / 2 + (i - (n - 1) / 2) * 8 * S - S), dy = y0 + H - 30 * S;
    ctx.fillStyle = i === ui.page ? gold : 'rgba(236,234,210,0.45)';
    ctx.fillRect(dx, dy, 3 * S, 3 * S);
    if (i === ui.page) ctx.fillRect(dx-S,dy+4*S,5*S,S);
    if (i !== ui.page) { ctx.fillStyle = 'rgba(12,13,26,1)'; ctx.fillRect(dx + S, dy + S, S, S); }
  }
  footerHint(ctx, screen, !done
    ? hint(padActive, 'Space / Enter: show all · Esc: skip', 'A: show all · B: skip')
    : page.choice
    ? hint(padActive, 'Up / Down: choose · Enter: answer · Esc: skip', 'D-pad: choose · A: answer · B: skip')
    : hint(padActive, 'Space / Enter: continue · Esc: skip', 'A: continue · B: skip'), size, padActive);
}

// --- rest menu ------------------------------------------------------------------------------------------
// Rows of the rest menu with everything the drawing needs (exported for tests).
export function restRows(world) {
  const run = world.works, used = loadoutCost(run.equipped);
  return restOptions(world).map(o => {
    if (o.kind !== 'module') return { ...o, label: o.name };
    const fits = o.on || used + o.cost <= CAPACITY;
    return { ...o, label: o.name, fitted: o.on, fits };
  });
}

// A module's cost as sockets, right-aligned at x (filled: the colour given; empty sockets never shown).
function costPips(ctx, S, x, y, cost, color) {
  for (let i = 0; i < cost; i++) {
    const cx = x - (cost - 1 - i) * 5 * S;
    ctx.fillStyle = ink; ctx.fillRect(cx - S, y - S, 5 * S, 5 * S);
    ctx.fillStyle = color; ctx.fillRect(cx, y, 3 * S, 3 * S);
  }
}

// The wrapped detail text of a rest row (shared by layout and drawing).
function restDetail(ctx, sel, dw, used) {
  if (sel.kind === 'module') {
    const act = sel.fitted ? 'Choose to remove it.' : sel.fits ? 'Choose to fit it.' : `Needs ${sel.cost}, ${CAPACITY - used} free. Remove another first.`;
    return { text: wrapText(ctx, sel.text, dw), act: wrapText(ctx, act, dw) };
  }
  return { text: wrapText(ctx, sel.kind === 'map' ? 'Look over the explored map.' : 'Stand and go on. Modules stay as fitted until the next rest.', dw), act: [] };
}

function drawRestMenu(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, run = world.works, t = world.t;
  ctx.fillStyle = 'rgba(12,13,26,0.6)';
  ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  const rows = restRows(world), mods = rows.filter(r => r.kind === 'module');
  const icons = moduleDies();
  // Text is large against the view at small window sizes: the plate widens to keep the detail
  // column readable, and grows to hold the longest explanation, so it never spills.
  const tv = size / S, grow = Math.max(0, Math.min(1, (tv - 4) / 7));
  const lh = Math.min(Math.round(size * 1.9), Math.floor((VIEW_H*S-132*S)/Math.max(1,mods.length+2))), rowH = Math.max(lh, 15 * S), W = Math.round((340 + 86 * grow) * S), listW = Math.round((196 + 14 * grow) * S);
  const used = loadoutCost(run.equipped);
  const headH = 9 * S + Math.max(Math.round(size * 2.6), Math.round(size * 1.35) + 7 * S) + 9 * S;
  const listH = Math.round(size * 1.6) + rowH * Math.max(1, mods.length) + 4 * S + lh * 2 + 10 * S;
  const dx0 = listW + 14 * S, dw = W - listW - 26 * S, tl = Math.round(size * (tv > 12 ? 1.1 : 1.3));
  setFont(ctx, size, 'normal');
  const detailH = Math.max(0, ...rows.map(r => {
    const d = restDetail(ctx, r, dw, used);
    return (r.kind === 'module' ? Math.round(size * 1.5) + Math.round(size * 1.6) + 4 * S : 0) + (d.text.length + d.act.length) * tl + 12 * S;
  }));
  const H = headH + Math.max(listH, detailH) + 6 * S;
  const { x, y } = panelBox(screen, W, H, -13);
  plate(ctx, S, x, y, W, H);
  // Header: the rest's room and what resting did, on a band ruled in the district colour.
  headerBand(ctx, S, x, y, W, headH - 8 * S);
  const room = ROOMS[ui.room || run.roomId];
  setFont(ctx, Math.round(size * 1.2));
  shadowText(ctx, S, `REST · ${(room ? room.name : '').toUpperCase()}`, x + 12 * S, y + 9 * S, gold);
  setFont(ctx, size, 'normal');
  ctx.fillStyle = ui.fresh ? ice : UI.ink;
  // A checked registration box acknowledges the rest without an audio cue.
  const ack = y + 9*S + Math.round(size*1.5);
  const unit = gu(size);
  for (let i=0; i<7; i++) ctx.fillRect(x+12*S+i*unit,ack+Math.round(size/2)+(2-Math.abs(i-2))*unit,unit,2*unit);
  ctx.fillText(ui.fresh ? 'A new rest. You will wake here.' : 'Health restored. The lamp remembers you.', x + 12 * S + 10*unit, y + 9 * S + Math.round(size * 1.5));
  // Capacity, top right: the number and a socket per point (ice: in use).
  setFont(ctx, size);
  const capLabel = `CAPACITY ${used}/${CAPACITY}`, cw = ctx.measureText(capLabel).width;
  ctx.fillStyle = used >= CAPACITY ? gold : UI.ink;
  ctx.fillText(capLabel, x + W - 12 * S - cw, y + 9 * S);
  for (let i = 0; i < CAPACITY; i++) socket(ctx, S, x + W - 12 * S - (CAPACITY - i) * 7 * S + 2 * S, y + 9 * S + Math.round(size * 1.35), i < used);
  // Module list (left column).
  let iy = y + headH + 4 * S;
  setFont(ctx, size);
  ctx.fillStyle = UI.ember;
  ctx.fillText('MODULES', x + 12 * S, iy);
  iy += Math.round(size * 1.6);
  UI_HITS.kind = 'rest';
  UI_HITS.list = [];
  if (!mods.length) {
    setFont(ctx, size, 'normal');
    ctx.fillStyle = UI.dim;
    ctx.fillText('None found yet.', x + 16 * S, iy + Math.round((rowH - size) / 2));
    setFont(ctx, size);
    iy += rowH;
  }
  rows.forEach((r, i) => {
    const h = r.kind === 'module' ? rowH : lh;
    if (r.kind !== 'module' && rows[i - 1] && rows[i - 1].kind === 'module') {
      rule(ctx, S, x + 10 * S, iy + S, listW - 10 * S);
      iy += 4 * S;
    }
    const selected = i === ui.sel, top = iy, ty = top + Math.round((h - size) / 2);
    if (selected) {
      selection(ctx, S, x + 5 * S, top, listW, h);
      chevron(ctx, S, x + 7 * S, top + Math.round(h / 2) - 3 * S - Math.round(S / 2));
    }
    let tx = x + 16 * S;
    if (r.kind === 'module') {
      const ix = tx, iyy = top + Math.round((h - 12 * S) / 2);
      if (r.fitted) { // a lit socket behind a fitted module
        ctx.fillStyle = gold;
        ctx.fillRect(ix - 2 * S, iyy - 2 * S, 16 * S, 16 * S);
        ctx.fillStyle = ink;
        ctx.fillRect(ix - S, iyy - S, 14 * S, 14 * S);
      }
      if (icons) { ctx.globalAlpha = r.fitted ? 1 : r.fits ? 0.8 : 0.4; px(ctx, S, icons[r.icon], ix, iyy); ctx.globalAlpha = 1; }
      tx += 17 * S;
      ctx.fillStyle = r.fitted ? gold : r.fits ? (selected ? gold : UI.ink) : UI.dim;
      ctx.fillText(r.label, tx, ty);
      costPips(ctx, S, x + listW - 18 * S, ty + Math.round(size * 0.3), r.cost, r.fitted ? gold : r.fits ? UI.ink : UI.dim);
    } else {
      ctx.fillStyle = selected ? gold : UI.ink;
      ctx.fillText(r.label, tx, ty);
    }
    UI_HITS.list.push({ index: i, x: x + 5 * S, y: top, w: listW, h });
    iy += h;
  });
  // Detail column (right): the selected row explained; rejection feedback in fire.
  const dx = x + dx0, sel = rows[ui.sel];
  let dy = y + headH + 6 * S;
  well(ctx, S, dx - 6 * S, dy - 4 * S, dw + 10 * S, H - headH - 10 * S);
  if (sel) {
    setFont(ctx, size, 'normal');
    const d = restDetail(ctx, sel, dw, used);
    setFont(ctx, size);
    if (sel.kind === 'module') {
      shadowText(ctx, S, sel.name, dx, dy, gold);
      dy += Math.round(size * 1.5);
      ctx.fillStyle = UI.dim;
      ctx.fillText(`Cost ${sel.cost}`, dx, dy);
      costPips(ctx, S, dx + ctx.measureText(`Cost ${sel.cost}`).width + 6 * S + (sel.cost - 1) * 5 * S, dy + Math.round(size * 0.3), sel.cost, UI.ink);
      // State as a word in a small chip: FITTED (gold) or NO ROOM (fire).
      const state = sel.fitted ? 'FITTED' : sel.fits ? '' : 'NO ROOM';
      if (state) {
        const sw = ctx.measureText(state).width, sx = dx + dw - sw;
        ctx.fillStyle = ink; ctx.fillRect(sx - 3 * S, dy - 2 * S, sw + 6 * S, size + 3 * S);
        ctx.fillStyle = sel.fitted ? gold : fire; ctx.fillRect(sx - 2 * S, dy - S, sw + 4 * S, size + S);
        ctx.fillStyle = ink; ctx.fillText(state, sx, dy);
      }
      dy += Math.round(size * 1.6);
    }
    setFont(ctx, size, 'normal');
    for (const l of d.text) { ctx.fillStyle = UI.ink; ctx.fillText(l, dx, dy); dy += tl; }
    if (d.act.length && !(ui.msg && ui.msgT > 0)) {
      dy += 4 * S;
      ctx.fillStyle = UI.dim;
      for (const l of d.act) { ctx.fillText(l, dx, dy); dy += tl; }
    }
  }
  if (ui.msg && ui.msgT > 0) {
    setFont(ctx, size);
    const lines = wrapText(ctx, ui.msg, dw);
    let my = y + H - 10 * S - lines.length * tl;
    ctx.globalAlpha = Math.min(1, ui.msgT * 2);
    ctx.fillStyle = ink;
    ctx.fillRect(dx - 5 * S, my - 3 * S, dw + 8 * S, lines.length * tl + 4 * S);
    ctx.fillStyle = fire;
    ctx.fillRect(dx - 5 * S, my - 3 * S, S, lines.length * tl + 4 * S);
    for (const l of lines) { shadowText(ctx, S, l, dx, my, UI.danger); my += tl; }
    ctx.globalAlpha = 1;
  }
  setFont(ctx, size);
  footerHint(ctx, screen, hint(padActive, 'Up / Down: move · Enter: fit / remove · Esc: rise', 'D-pad: move · A: fit / remove · B: rise'), size, padActive);
}

// --- map --------------------------------------------------------------------------------------------------
// World extent in cells and tiles (1 map pixel = 1 tile).
// Each map (The Unending Works, or one of the editors' separate maps) has its own grid.
const gridMemo = new Map();
export function mapGrid(map = 'main') {
  const w = worldIdOf(map);
  if (!gridMemo.has(w)) {
    const rs = WORLDS[w].rooms.filter(id => RECTS[id]).flatMap(id => RECTS[id]);
    const gw = Math.max(1, ...rs.map(r => r[0] + r[2])), gh = Math.max(1, ...rs.map(r => r[1] + r[3]));
    gridMemo.set(w, { cw: gw, ch: gh, w: gw * CW, h: gh * CH });
  }
  return gridMemo.get(w);
}
export const MAP_SIZE = (({ w, h }) => ({ w, h }))(mapGrid('main'));

const worldPos = (id, x, y) => { const b = parseRoom(id).box; return { x: b.ox + x / TILE, y: b.oy + y / TILE }; };
const doorPos = (id, d) => {
  const b = parseRoom(id).box, mid = (d.a + d.b + 1) / 2;
  return d.side === 'L' || d.side === 'R' ? { x: b.ox + d.wall + 0.5, y: b.oy + mid } : { x: b.ox + mid, y: b.oy + d.wall + 0.5 };
};

// Whether a door's opening is shut right now (a closed shutter in it).
function doorLocked(id, d, flags) {
  const info = parseRoom(id), cond = info.def.cond || {};
  if (!cond.H || flags.has(cond.H)) return false;
  const map = info.def.map;
  for (let k = d.a; k <= d.b; k++) {
    const ch = d.side === 'L' || d.side === 'R' ? map[k] && map[k][d.wall] : map[d.wall] && map[d.wall][k];
    if (ch === 'H') return true;
  }
  return false;
}

// Everything the map shows, as data (spoiler-safe: only visited rooms). Exported for tests.
// A room's district letter (from its definition; real room ids also start with it).
const districtOf = id => (ROOMS[id] && DISTRICT_TINT[ROOMS[id].district] ? ROOMS[id].district : DISTRICT_TINT[id[0]] ? id[0] : 'A');

export function mapModel(run) {
  const visited = [...run.visited].filter(id => RECTS[id]);
  const V = new Set(visited), flags = run.flags, sense = run.equipped.includes('sense');
  const rooms = visited.map(id => ({ id, district: districtOf(id), rects: RECTS[id], current: id === run.roomId }));
  const rests = [...run.rests].map(rid => {
    const room = rid.split(':')[1];
    if (!V.has(room)) return null;
    const e = parseRoom(room).ents.find(x => x.type === 'rest' && x.id === rid);
    return e ? { id: rid, room, ...worldPos(room, e.x, e.bottom - 8), active: !!(run.rest && run.rest.id === rid) } : null;
  }).filter(Boolean);
  const npcs = [];
  for (const id of visited) for (const e of parseRoom(id).ents) if (e.type === 'npc' && flags.has(`met:${e.npc}`)) npcs.push({ npc: e.npc, room: id, ...worldPos(id, e.x, e.bottom - 8) });
  const exits = [];
  for (const key of run.seenExits) {
    const [from, to] = key.split('>');
    if (!V.has(from) || !RECTS[to]) continue;
    const d = parseRoom(from).links[to];
    if (!d) continue;
    const locked = doorLocked(from, d, flags), unexplored = !V.has(to);
    if (!locked && !unexplored) continue;
    exits.push({ from, to, ...doorPos(from, d), side: d.side, locked, unexplored, sensed: unexplored && sense });
  }
  const shortcuts = [];
  for (const flag of SHORTCUT_FLAGS) {
    if (!flags.has(flag)) continue;
    for (const id of visited) {
      const info = parseRoom(id), cond = info.def.cond || {};
      const glyph = cond.H === flag ? 'H' : cond[':'] === flag ? ':' : null;
      if (glyph) {
        const runs = cellRuns(info)[glyph];
        if (runs.length) {
          const xs = runs.map(r => r.c), r0 = Math.min(...runs.map(r => r.r0)), r1 = Math.max(...runs.map(r => r.r1));
          shortcuts.push({ flag, room: id, x: info.box.ox + (Math.min(...xs) + Math.max(...xs) + 1) / 2, y: info.box.oy + (r0 + r1 + 1) / 2 });
        }
      }
    }
  }
  // Links that are not doors: the A7-C7 lift (open or seen locked) and the B3-C3 arch.
  const links = [];
  const liftEnt = id => parseRoom(id).ents.find(e => e.type === 'lift');
  const hatchEnt = id => parseRoom(id).ents.find(e => e.type === 'hatch');
  const liftOpen = flags.has('lift:C7');
  for (const id of ['A7', 'C7']) {
    if (!V.has(id) || !liftEnt(id)) continue;
    const e = liftEnt(id);
    links.push({ kind: 'lift', room: id, ...worldPos(id, e.x, e.bottom - 6), open: liftOpen });
  }
  if (liftOpen && V.has('A7') && V.has('C7')) {
    const a = liftEnt('A7'), c = liftEnt('C7');
    links.push({ kind: 'shaft', a: worldPos('A7', a.x, a.bottom - 6), b: worldPos('C7', c.x, c.bottom - 6) });
  }
  if (V.has('B3') && V.has('C3') && hatchEnt('B3') && hatchEnt('C3')) {
    const a = hatchEnt('B3'), c = hatchEnt('C3');
    links.push({ kind: 'arch', a: worldPos('B3', a.x, a.bottom - 6), b: worldPos('C3', c.x, c.bottom - 6) });
  }
  const bosses = visited.filter(id => ROOMS[id].boss && !flags.has(bossFlag(id, ROOMS[id]))).map(id => {
    const k = parseRoom(id).ents.find(e => e.type === 'boss');
    const b = parseRoom(id).box;
    return k ? { room: id, ...worldPos(id, k.x, k.y) } : { room: id, x: b.ox + b.cols / 2, y: b.oy + b.rows / 2 };
  });
  return { rooms, rests, npcs, exits, shortcuts, links, bosses, sense, districts: [...new Set(visited.map(districtOf))].sort() };
}

// Room shapes at one pixel per tile (solid rock dark, air lighter), cached per visited set + flags.
let mapCache = { key: '', canvas: null };
function mapCanvas(run) {
  const MAP_SIZE = mapGrid(run.world);
  const key = (run.world || 'main') + '|' + [...run.visited].sort().join(',') + '|' + [...run.flags].filter(f => f.startsWith('shutter:') || f.startsWith('ladder:') || f.startsWith('wall:')).sort().join(',');
  if (mapCache.key === key && mapCache.canvas) return mapCache.canvas;
  const c = makeCanvas(MAP_SIZE.w, MAP_SIZE.h), g = c.getContext('2d');
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  let img = null;
  try { img = g.createImageData(MAP_SIZE.w, MAP_SIZE.h); } catch { img = null; }
  for (const id of run.visited) {
    if (!RECTS[id]) continue;
    const info = parseRoom(id), T = MAP_TINT[districtOf(id)], rock = hex(T.room), air = hex(T.air);
    const cond = info.def.cond || {}, open = cond.H && run.flags.has(cond.H);
    for (const [cx, cy, cw, chh] of RECTS[id]) {
      for (let wr = cy * CH; wr < (cy + chh) * CH; wr++) for (let wc = cx * CW; wc < (cx + cw) * CW; wc++) {
        const lc = wc - info.box.ox, lr = wr - info.box.oy, ch = info.def.map[lr] && info.def.map[lr][lc];
        const solid = ch === undefined || (ch === 'H' ? !open : isSolidChar(ch) && !(ch === 'X' && run.flags.has(`wall:${id}:${lc},${lr}`)));
        const col = solid ? rock : air;
        if (img && img.data) { const i = (wr * MAP_SIZE.w + wc) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255; }
      }
    }
  }
  if (img && img.data) g.putImageData(img, 0, 0);
  mapCache = { key, canvas: c };
  return c;
}

function rectEdges(ctx, S, ox, oy, rects, color, w = 1) {
  // Outline of a union of cell rectangles: draw each rect edge segment not shared with another rect.
  ctx.fillStyle = color;
  const inside = (x, y) => rects.some(([rx, ry, rw, rh]) => x >= rx * CW && x < (rx + rw) * CW && y >= ry * CH && y < (ry + rh) * CH);
  for (const [rx, ry, rw, rh] of rects) {
    const x0 = rx * CW, y0 = ry * CH, x1 = (rx + rw) * CW, y1 = (ry + rh) * CH;
    for (let x = x0; x < x1; x++) {
      if (!inside(x, y0 - 1)) ctx.fillRect(ox + x * S, oy + y0 * S, S, w * S);
      if (!inside(x, y1)) ctx.fillRect(ox + x * S, oy + (y1 - w) * S, S, w * S);
    }
    for (let y = y0; y < y1; y++) {
      if (!inside(x0 - 1, y)) ctx.fillRect(ox + x0 * S, oy + y * S, w * S, S);
      if (!inside(x1, y)) ctx.fillRect(ox + (x1 - w) * S, oy + y * S, w * S, S);
    }
  }
}

function dashed(ctx, S, ox, oy, a, b, color) {
  const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 2));
  ctx.fillStyle = color;
  for (let i = 0; i <= n; i += 2) {
    const k = i / n;
    ctx.fillRect(Math.round(ox + (a.x + (b.x - a.x) * k) * S), Math.round(oy + (a.y + (b.y - a.y) * k) * S), S, S);
  }
}

// The map screen: the world map plus a readable side column and the objectives. The layout
// adapts to the window scale and the visited/objective text: the map never pushes the sidebar
// or the objective block off the view, every label wraps to its column, and no text sits under
// the footer hint or outside the 480x270 view (PLAY-1). Coordinates are screen (device) px.
function mapBadge(ctx, x, y, i, size, alpha = 1) {
  const die = maskArt('map:' + i, mapDies[i], enamel);
  ctx.globalAlpha = alpha;
  ctx.drawImage(die, Math.round(x), Math.round(y), size, size);
  ctx.globalAlpha = 1;
}

// Outline of a union of cell rects at map scale mx x my (screen px per map unit). Edges merge
// each contiguous run before filling, so a downscaled map still has unbroken room borders.
function rectEdgesMap(ctx, lw, ox, oy, mx, my, rects, color) {
  ctx.fillStyle = color;
  const inside = (x, y) => rects.some(([rx, ry, rw, rh]) => x >= rx * CW && x < (rx + rw) * CW && y >= ry * CH && y < (ry + rh) * CH);
  const px = (v, o, k) => Math.round(o + v * k);
  const run = (horiz, fixed, from, to) => {
    if (to <= from) return;
    if (horiz) ctx.fillRect(px(from, ox, mx), px(fixed, oy, my), Math.max(1, Math.round((to - from) * mx)), lw);
    else ctx.fillRect(px(fixed, ox, mx), px(from, oy, my), lw, Math.max(1, Math.round((to - from) * my)));
  };
  for (const [rx, ry, rw, rh] of rects) {
    const x0 = rx * CW, y0 = ry * CH, x1 = (rx + rw) * CW, y1 = (ry + rh) * CH;
    const edges = [
      ['h', y0 - 1, y0, x0, x1], ['h', y1, y1 - 1, x0, x1],
      ['v', x0 - 1, x0, y0, y1], ['v', x1, x1 - 1, y0, y1],
    ];
    for (const [dir, side, line, a, b] of edges) {
      let s0 = null;
      for (let v = a; v <= b; v++) {
        const test = dir === 'h' ? inside(v, side) : inside(side, v);
        if (!test && s0 === null) s0 = v;
        if ((test || v === b) && s0 !== null) {
          const e = test ? v : v + 1;
          if (dir === 'h') run(true, line, s0, e);
          else run(false, line, s0, e);
          s0 = null;
        }
      }
    }
  }
}

function dashedMap(ctx, u, ox, oy, mx, my, a, b, color) {
  const x0 = ox + a.x * mx, y0 = oy + a.y * my, x1 = ox + b.x * mx, y1 = oy + b.y * my;
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / (2 * u)));
  ctx.fillStyle = color;
  const sz = Math.max(1, Math.round(u));
  for (let i = 0; i <= n; i += 2) {
    const k = i / n;
    ctx.fillRect(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k), sz, sz);
  }
}

// Measure one wrapped line list in a font.
function mapLines(ctx, text, family, size, weight, width) {
  setFont(ctx, size, weight);
  return wrapText(ctx, String(text), Math.max(8, width));
}
function measureMax(ctx, lines) {
  let m = 0;
  for (const l of lines) m = Math.max(m, ctx.measureText(l).width);
  return m;
}

// Sidebar content blocks laid out at width sw (device px). Returns the blocks and total height.
function mapSidebarBlocks(ctx, m, room, district, sw, size, S) {
  const blocks = [], lineH = Math.max(size + 1, Math.round(size * 1.2));
  const icon = Math.max(4, Math.round(7 * S)), gapI = Math.max(2, Math.round(3 * S)), indent = icon + gapI;
  let h = 0;
  const add = (b, bh) => { b.y = h; b.h = bh; blocks.push(b); h += bh; };
  if (room) {
    const lines = mapLines(ctx, room.name, '', size, 'bold', sw);
    add({ kind: 'room', lines }, lines.length * lineH);
    h += Math.round(size * 0.2);
  }
  if (district) {
    const lines = mapLines(ctx, room.zone === '1v1' ? '1v1 Arena' : district.name, '', size, 'normal', sw);
    add({ kind: 'district', lines, color: (MAP_TINT[room.district] || MAP_TINT.A).name }, lines.length * lineH);
    h += Math.round(size * 0.5);
  }
  const colGap = Math.max(4, Math.round(6 * S)), colW = Math.floor((sw - colGap) / 2);
  const legend = [[MAP_ICON.player, 'You'], [MAP_ICON.rest, 'Rest'], [MAP_ICON.npc, 'Met'], [MAP_ICON.shortcut, 'Open'], [MAP_ICON.blocked, 'Shut']];
  if (m.bosses.length) legend.push([MAP_ICON.boss, 'Boss']);
  for (let i = 0; i < legend.length; i += 2) {
    const items = legend.slice(i, i + 2).map(([id, label], j) => ({
      id, col: j, lines: mapLines(ctx, label, '', size, 'normal', colW - indent),
    }));
    const maxL = Math.max(...items.map(it => it.lines.length));
    add({ kind: 'legend', items, colW, colGap, indent, icon }, maxL * lineH);
  }
  h += Math.round(size * 0.3);
  {
    const lines = mapLines(ctx, m.sense ? 'Unwalked exit' : 'Exit not taken', '', size, 'normal', sw - indent);
    add({ kind: 'exit', lines, indent, icon, dot: true }, lines.length * lineH);
    h += Math.round(size * 0.3);
  }
  for (const k of m.districts) {
    const name = (DISTRICTS[k] && DISTRICTS[k].name) || String(k).toUpperCase();
    const lines = mapLines(ctx, name, '', size, 'normal', sw - indent);
    add({ kind: 'districtItem', k, lines, indent, icon }, lines.length * lineH);
  }
  return { blocks, h, lineH };
}

// The objectives, wrapped with an inline gold label (NEXT / OPTIONAL) so a long goal takes as
// few lines as possible. Returns per-goal line arrays and total height at the given width.
function mapObjectiveBlocks(ctx, goals, width, size, S) {
  const objSize = Math.max(7, Math.round(size * (S < 1 ? 0.75 : 0.85)));
  const lineH = Math.max(objSize, Math.round(size * (S < 1 ? 0.8 : 0.95)));
  const gap = Math.max(2, Math.round(size * 0.35));
  setFont(ctx, objSize, 'normal');
  const space = Math.max(2, ctx.measureText(' ').width);
  const blocks = [];
  let h = 0;
  for (let gi = 0; gi < goals.length; gi++) {
    const o = goals[gi], label = o.optional ? 'OPTIONAL' : 'NEXT';
    setFont(ctx, objSize, 'bold');
    const lw = ctx.measureText(label).width + space;
    setFont(ctx, objSize, 'normal');
    const words = String(o.text).split(' '), lines = [];
    let line = '', first = true;
    const limit = () => first ? Math.max(8, width - lw) : width;
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (line && ctx.measureText(next).width > limit()) { lines.push(line); line = w; first = false; }
      else line = next;
    }
    if (line) lines.push(line);
    const bh = lines.length * lineH;
    blocks.push({ label, lines, y: h, h: bh, lineH });
    h += bh + (gi < goals.length - 1 ? gap : 0);
  }
  return { blocks, h, objSize, lineH, gap };
}

let mapPlanCache = { key: null, plan: null };
export function planMapScreen(ctx, screen, run, size, m, goals) {
  const S = screen.scale, ox = screen.offX, oy = screen.offY;
  const G = mapGrid(run.world), W = G.w, H = G.h;
  const VW = VIEW_W * S, VH = VIEW_H * S;
  const key = [ox, oy, S, W, H, run.roomId, run.world, size, run.equipped.includes('sense'),
    [...run.visited].sort().join(','), [...run.flags].filter(f => f.startsWith('shutter:') || f.startsWith('ladder:') || f.startsWith('wall:') || f.startsWith('boss:') || f.startsWith('met:')).sort().join(','),
    m.rooms.length, m.rests.length, m.npcs.length, m.exits.length, m.shortcuts.length, m.bosses.length, m.districts.join(''), goals.map(o => o.text).join('|')].join('¦');
  if (mapPlanCache.key === key) return mapPlanCache.plan;
  const room = run.roomId && ROOMS[run.roomId];
  const district = room && DISTRICTS[room.district];
  const padX = Math.max(2, Math.round(8 * S)), padY = Math.max(2, Math.round(6 * S));
  const gapX = Math.max(4, Math.round(10 * S)), gapY = Math.max(3, Math.round(6 * S));
  const mapX = Math.round(ox + 12 * S), mapTop = Math.round(oy + 30 * S);
  const right = Math.round(ox + VW - 12 * S);
  // Footer height exactly as chrome.footer lays it out, so no sidebar/objective text ever
  // sits under the M / Esc close hint.
  const guSize = Math.max(1, Math.round(size / 11));
  const footerTop = oy + VH - 4 * S - (size + 4 * guSize + 11 * S);
  const sideLimit = footerTop - Math.max(2, Math.round(4 * S));
  const bottomLimit = oy + VH - Math.max(4, Math.round(6 * S));
  const maxMapW = Math.max(Math.round(120 * S), Math.min(Math.round(VW * 0.66), Math.round(VH * 0.82 * (W / H))));
  const minMapW = Math.max(Math.round(90 * S), Math.round(VW * 0.24));
  let chosen = null;
  for (let mapW = maxMapW; mapW >= minMapW; mapW -= Math.max(1, Math.round(S))) {
    const mapH = Math.max(1, Math.round(mapW * H / W));
    const sideX = mapX + mapW + padX + gapX;
    const sideW = right - sideX;
    if (sideW < Math.round(82 * S)) continue;
    const side = mapSidebarBlocks(ctx, m, room, district, sideW, size, S);
    if (mapTop + side.h > sideLimit) continue;
    const obj = mapObjectiveBlocks(ctx, goals, mapW, size, S);
    const objTop = mapTop + mapH + padY + gapY;
    if (objTop + obj.h > bottomLimit) continue;
    chosen = { mapX, mapTop, mapW, mapH, sideX, sideW, side, obj, objTop, sideLimit, bottomLimit, size, S };
    break;
  }
  if (!chosen) {
    // Extremely small window: keep the smallest map and let the objectives shrink to fit.
    const mapW = minMapW, mapH = Math.max(1, Math.round(mapW * H / W));
    const sideX = mapX + mapW + padX + gapX, sideW = Math.max(40, right - sideX);
    const side = mapSidebarBlocks(ctx, m, room, district, sideW, size, S);
    const obj = mapObjectiveBlocks(ctx, goals, mapW, size, S);
    chosen = { mapX, mapTop, mapW, mapH, sideX, sideW, side, obj, objTop: mapTop + mapH + padY + gapY, sideLimit, bottomLimit, size, S };
  }
  mapPlanCache = { key, plan: chosen };
  return chosen;
}

function drawMap(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, run = world.works, t = world.t;
  ctx.fillStyle = 'rgba(12,13,26,0.96)';
  ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  const m = mapModel(run);
  // The 1v1 arena has no objectives (main, PR #88).
  const here = run.roomId && ROOMS[run.roomId];
  const goals = here && here.zone === '1v1' ? [] : objectives(run);
  const L = planMapScreen(ctx, screen, run, size, m, goals);
  const G = mapGrid(run.world), W = G.w, H = G.h, GRID_W = G.cw, GRID_H = G.ch;
  const { mapX, mapTop, mapW, mapH, sideX, sideW } = L;
  const mx = mapW / W, my = mapH / H;
  const padX = Math.max(2, Math.round(8 * S)), padY = Math.max(2, Math.round(6 * S));
  const fw = mapW + 2 * padX, fh = mapH + 2 * padY;
  plate(ctx, S, mapX - padX, mapTop - padY, fw, fh);
  ctx.fillStyle = '#0d0e1c';
  ctx.fillRect(mapX, mapTop, mapW, mapH);
  // Survey registration crosses on uncharted paper. They say nothing about whether a cell is occupied.
  const u = Math.max(1, Math.round(S));
  ctx.fillStyle = '#232b3c';
  for (let x = 1; x < GRID_W; x++) for (let y = 1; y < GRID_H; y++) {
    const px = Math.round(mapX + x * CW * mx), py = Math.round(mapTop + y * CH * my);
    ctx.fillRect(px - u, py, 3 * u, u); ctx.fillRect(px, py - u, u, 3 * u);
  }
  // Faint cell grid.
  ctx.fillStyle = 'rgba(236,234,210,0.04)';
  for (let x = 0; x <= GRID_W; x++) ctx.fillRect(Math.round(mapX + x * CW * mx), mapTop, u, mapH);
  for (let y = 0; y <= GRID_H; y++) ctx.fillRect(mapX, Math.round(mapTop + y * CH * my), mapW, u);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mapCanvas(run), mapX, mapTop, mapW, mapH);
  for (const r of m.rooms) rectEdgesMap(ctx, u, mapX, mapTop, mx, my, r.rects, r.current ? gold : MAP_TINT[r.district].edge);
  for (const l of m.links) {
    if (l.kind === 'shaft') dashedMap(ctx, u, mapX, mapTop, mx, my, l.a, l.b, UI.ink);
    else if (l.kind === 'arch') dashedMap(ctx, u, mapX, mapTop, mx, my, l.a, l.b, UI.dim);
  }
  const badge = Math.max(5, Math.round(7 * S));
  const bx = x => mapX + x * mx - badge / 2, by = y => mapTop + y * my - badge / 2;
  for (const l of m.links) if (l.kind === 'lift') mapBadge(ctx, bx(l.x), by(l.y), l.open ? MAP_ICON.shortcut : MAP_ICON.blocked, badge);
  for (const s of m.shortcuts) mapBadge(ctx, bx(s.x), by(s.y), MAP_ICON.shortcut, badge);
  for (const e of m.exits) {
    if (e.locked) { mapBadge(ctx, bx(e.x), by(e.y), MAP_ICON.blocked, badge); continue; }
    if (e.sensed) {
      const a = calm() ? 0.8 : 0.55 + 0.45 * Math.sin(t * 5);
      const ring = Math.max(4, Math.round(10 * S));
      ctx.fillStyle = `rgba(136,255,250,${(0.25 * a).toFixed(3)})`;
      ctx.fillRect(Math.round(mapX + e.x * mx) - Math.round(ring / 2), Math.round(mapTop + e.y * my) - Math.round(ring / 2), ring, ring);
      ctx.fillStyle = ice;
      const dot = Math.max(2, Math.round(3 * S));
      ctx.fillRect(Math.round(mapX + e.x * mx) - Math.round(dot / 2), Math.round(mapTop + e.y * my) - Math.round(dot / 2), dot, dot);
    } else {
      ctx.fillStyle = 'rgba(236,234,210,0.7)';
      const dot = Math.max(1, Math.round(2 * S));
      ctx.fillRect(Math.round(mapX + e.x * mx) - Math.round(dot / 2), Math.round(mapTop + e.y * my) - Math.round(dot / 2), dot, dot);
    }
  }
  // Where to go next: the objective's room pulses gold (only rooms already walked).
  for (const o of goals) {
    const r = o.room && m.rooms.find(q => q.id === o.room);
    if (!r) continue;
    const a = calm() ? 0.75 : 0.5 + 0.5 * Math.sin(t * 4);
    ctx.globalAlpha = o.optional ? a * 0.6 : a;
    rectEdgesMap(ctx, u, mapX, mapTop, mx, my, r.rects, gold);
    ctx.globalAlpha = 1;
  }
  for (const b of m.bosses) mapBadge(ctx, bx(b.x), by(b.y), MAP_ICON.boss, badge, 0.85);
  for (const n of m.npcs) mapBadge(ctx, bx(n.x), by(n.y), MAP_ICON.npc, badge);
  for (const r of m.rests) {
    if (r.active) {
      const ring = Math.max(4, Math.round(10 * S));
      ctx.fillStyle = 'rgba(255,202,66,0.3)';
      ctx.fillRect(Math.round(mapX + r.x * mx) - Math.round(ring / 2), Math.round(mapTop + r.y * my) - Math.round(ring / 2), ring, ring);
    }
    mapBadge(ctx, bx(r.x), by(r.y), MAP_ICON.rest, badge);
  }
  if (run.info) {
    const p = world.player, at = worldPos(run.roomId, p.x + p.w / 2, p.y + p.h / 2);
    mapBadge(ctx, bx(at.x), by(at.y), MAP_ICON.player, badge, cue(t, 1.5) ? 1 : 0.8);
  }

  // Side column: title, where you are, the key, and the districts walked.
  const titleY = screen.offY + 10 * S;
  const ruleY = screen.offY + 10 * S + Math.round(size * 1.35);
  setFont(ctx, Math.round(size * 1.2));
  shadowText(ctx, S, 'MAP', sideX, titleY, gold);
  const count = `${String(m.rooms.length).padStart(2, '0')}/${WORLDS[worldIdOf(run.world)].rooms.length}`;
  ctx.fillStyle = UI.dim;
  ctx.fillText(count, sideX + sideW - ctx.measureText(count).width, titleY);
  const keyX = Math.round(sideX + sideW - ctx.measureText(count).width - 10 * S);
  ctx.fillRect(keyX, titleY + 3 * S, 7 * S, 6 * S);
  ctx.fillStyle = ink;
  ctx.fillRect(keyX + S, titleY + 4 * S, 5 * S, 4 * S);
  rule(ctx, S, sideX, ruleY, sideW);
  let sy = mapTop;
  const icons = L.side.blocks;
  const iconSize = Math.max(4, Math.round(7 * S));
  for (const b of icons) {
    const y = sy + b.y;
    if (b.kind === 'room') {
      setFont(ctx, size);
      b.lines.forEach((l, i) => shadowText(ctx, S, l, sideX, y + i * L.side.lineH, UI.ink));
    } else if (b.kind === 'district') {
      setFont(ctx, size, 'normal');
      ctx.fillStyle = b.color;
      b.lines.forEach((l, i) => ctx.fillText(l, sideX, y + i * L.side.lineH));
    } else if (b.kind === 'legend') {
      for (const it of b.items) {
        const c0 = sideX + it.col * (b.colW + b.colGap);
        const iy = y + Math.max(0, Math.round((L.side.lineH - iconSize) / 2));
        mapBadge(ctx, c0, iy, it.id, iconSize);
        setFont(ctx, size, 'normal');
        ctx.fillStyle = UI.ink;
        it.lines.forEach((l, i) => ctx.fillText(l, c0 + b.indent, y + i * L.side.lineH));
      }
    } else if (b.kind === 'exit') {
      const iy = y + Math.max(0, Math.round((L.side.lineH - iconSize) / 2));
      ctx.fillStyle = 'rgba(236,234,210,0.7)';
      const mid = iy + Math.round(iconSize / 2) - Math.max(1, Math.round(S));
      ctx.fillRect(sideX + 2 * S, mid, Math.max(2, Math.round(2 * S)), Math.max(2, Math.round(2 * S)));
      if (m.sense) { ctx.fillStyle = ice; ctx.fillRect(sideX + S, mid - S, 3 * S, 3 * S); }
      setFont(ctx, size, 'normal');
      ctx.fillStyle = UI.ink;
      b.lines.forEach((l, i) => ctx.fillText(l, sideX + b.indent, y + i * L.side.lineH));
    } else if (b.kind === 'districtItem') {
      const iy = y + Math.max(0, Math.round((L.side.lineH - iconSize) / 2));
      const tint = MAP_TINT[b.k] || MAP_TINT.A;
      ctx.fillStyle = ink;
      ctx.fillRect(sideX, iy, iconSize, iconSize);
      const iu = Math.max(1, Math.round(S));
      if (iconSize > 4 * iu) {
        ctx.fillStyle = tint.edge; ctx.fillRect(sideX + iu, iy + iu, iconSize - 2 * iu, iconSize - 2 * iu);
        if (iconSize > 4 * iu) { ctx.fillStyle = tint.air; ctx.fillRect(sideX + 2 * iu, iy + 2 * iu, iconSize - 4 * iu, iconSize - 4 * iu); }
      }
      setFont(ctx, size, 'normal');
      ctx.fillStyle = tint.name;
      b.lines.forEach((l, i) => ctx.fillText(l, sideX + b.indent, y + i * L.side.lineH));
    }
  }
  // The objectives under the map, wrapped to the map's width so they never reach the footer.
  const objX = mapX;
  let oy = L.objTop;
  setFont(ctx, L.obj.objSize, 'normal');
  for (const b of L.obj.blocks) {
    setFont(ctx, L.obj.objSize, 'bold');
    ctx.fillStyle = gold;
    ctx.fillText(b.label, objX, oy);
    setFont(ctx, L.obj.objSize, 'normal');
    const lw = ctx.measureText(b.label).width;
    let textX = objX + lw + Math.max(2, ctx.measureText(' ').width);
    ctx.fillStyle = UI.ink;
    b.lines.forEach((l, i) => {
      ctx.fillText(l, i === 0 ? textX : objX, oy + i * L.obj.lineH);
    });
    oy += b.h + (b === L.obj.blocks[L.obj.blocks.length - 1] ? 0 : L.obj.gap);
  }
  setFont(ctx, size);
  UI_HITS.kind = 'map';
  UI_HITS.list = [];
  footerHint(ctx, screen, hint(padActive, `${keyName('map', false)} / Esc: close`, `${keyName('map', true)} / B: close`), size, padActive);
}

// --- a separate map finished (its Goal tile) -------------------------------------------------------------
// The results plate in the Works' own style: the map's name, Finished!, and the run's numbers.
// Enter (handled in run.js / ui.js) returns to the title. A play-test shows the same plate.
function drawFinished(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale;
  ctx.fillStyle = 'rgba(12,13,26,0.72)';
  ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  const rows = [
    ['Time', fmt(ui.time || 0)],
    ['Deaths', String(ui.deaths || 0)],
    ['Rooms walked', `${ui.rooms || 0} of ${ui.total || 0}`],
  ];
  if (ui.bestTime != null && !world.works.dev) rows.push(['Best time', fmt(ui.bestTime)]);
  const lh = Math.round(size * 1.5), big = Math.round(size * 1.7);
  setFont(ctx, size);
  setFont(ctx, big);
  const name = (ui.name || '').toUpperCase(), nameW = ctx.measureText(name).width;
  setFont(ctx, size, 'normal');
  const rowW = Math.max(ctx.measureText('Rooms walked').width + 90 * S, ...rows.map(([, v]) => ctx.measureText(v).width + 150 * S));
  const W = Math.round(Math.max(nameW, rowW) + 48 * S), H = 30 * S + big + Math.round(size * 1.5) + rows.length * lh + 34 * S;
  const { x, y } = panelBox(screen, W, H);
  plate(ctx, S, x, y, W, H);
  headerBand(ctx, S, x, y, W, 24 * S);
  let yy = y + 14 * S;
  setFont(ctx, big);
  shadowText(ctx, S, 'Finished!', x + (W - ctx.measureText('Finished!').width) / 2, yy, gold);
  yy += big + 4 * S;
  setFont(ctx, size);
  shadowText(ctx, S, name, x + (W - nameW) / 2, yy, UI.ink);
  yy += Math.round(size * 1.5) + 4 * S;
  divider(ctx, S, x + W / 2, yy);
  yy += 10 * S;
  for (const [label, value] of rows) {
    setFont(ctx, size, 'normal');
    shadowText(ctx, S, label, x + 20 * S, yy, UI.dim);
    setFont(ctx, size);
    shadowText(ctx, S, value, x + W - 20 * S - ctx.measureText(value).width, yy, UI.ink);
    yy += lh;
  }
  UI_HITS.kind = 'finished';
  UI_HITS.list = [{ index: 0, x, y, w: W, h: H }];
  footerHint(ctx, screen, hint(padActive, 'Enter: back to the title', 'A: back to the title'), size, padActive);
}

// --- 1v1 result screen (Victory / Defeat -> Play again or 1v1 menu) --------------------------------------
function drawShowMeResult(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, u = S;
  ctx.fillStyle = 'rgba(12,13,26,0.78)';
  ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  const won = !!ui.won;
  const heading = won ? 'VICTORY' : 'DEFEAT';
  const accent = won ? gold : '#ff4c26';
  const opp = ((ui.target && ui.target.label) || '1v1').toUpperCase();
  const rows = [
    ['Time', `${(ui.time || 0).toFixed(1)}s`],
    ['Hits taken', String(ui.hits || 0)],
  ];
  const big = Math.round(size * 1.8), lh = Math.round(size * 1.45);
  setFont(ctx, big);
  const headW = ctx.measureText(heading).width;
  setFont(ctx, size);
  const oppW = ctx.measureText(opp).width;
  const W = Math.round(Math.max(headW + 48 * S, oppW + 48 * S, 210 * S));
  const btnH = Math.max(18 * S, Math.round(size * 2.0)), btnGap = 6 * S;
  const H = 26 * S + big + Math.round(size * 1.5) + 14 * S + rows.length * lh + 10 * S + btnH * 2 + btnGap + 18 * S;
  const { x, y } = panelBox(screen, W, H);
  plate(ctx, S, x, y, W, H);
  headerBand(ctx, S, x, y, W, 24 * S);
  let yy = y + 14 * S;
  setFont(ctx, big);
  shadowText(ctx, S, heading, x + (W - headW) / 2, yy, accent);
  yy += big + 4 * S;
  setFont(ctx, size);
  shadowText(ctx, S, opp, x + (W - oppW) / 2, yy, won ? ice : UI.ink);
  yy += Math.round(size * 1.5) + 4 * S;
  divider(ctx, S, x + W / 2, yy);
  yy += 10 * S;
  for (const [label, value] of rows) {
    setFont(ctx, size, 'normal');
    shadowText(ctx, S, label, x + 20 * S, yy, UI.dim);
    setFont(ctx, size);
    shadowText(ctx, S, value, x + W - 20 * S - ctx.measureText(value).width, yy, UI.ink);
    yy += lh;
  }
  yy += 6 * S;
  const sel = ui.sel === 1 ? 1 : 0;
  const btns = ['Play again', '1v1 menu'];
  const bx = x + 16 * S, bw = W - 32 * S;
  UI_HITS.kind = 'showmeResult';
  UI_HITS.list = btns.map((label, i) => {
    const by = yy + i * (btnH + btnGap);
    const active = i === sel;
    ctx.fillStyle = active ? '#1b2038' : '#111322';
    ctx.fillRect(bx, by, bw, btnH);
    ctx.fillStyle = active ? accent : '#2e344e';
    ctx.fillRect(bx, by, bw, u);
    ctx.fillRect(bx, by + btnH - u, bw, u);
    ctx.fillRect(bx, by, u, btnH);
    ctx.fillRect(bx + bw - u, by, u, btnH);
    if (active) { ctx.fillStyle = accent; ctx.fillRect(bx, by, 3 * u, btnH); }
    setFont(ctx, size);
    const lw = ctx.measureText(label).width;
    shadowText(ctx, S, label, bx + Math.round((bw - lw) / 2), by + Math.round((btnH - size) / 2), active ? (won ? gold : UI.ink) : UI.dim);
    return { index: i, x: bx, y: by, w: bw, h: btnH };
  });
  footerHint(ctx, screen, hint(padActive, 'Enter: choose  ·  Arrows: select  ·  Esc: 1v1 menu', 'A: choose  ·  D-pad: select  ·  B: 1v1 menu'), size, padActive);
}

// --- completion -----------------------------------------------------------------------------------------
const doneMemo = new WeakMap();
const fmt = s => { const m = Math.floor(s / 60), h = Math.floor(m / 60); return h ? `${h}:${String(m % 60).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
export { fmt as fmtWorksTime };

// The card shown once after the Registrar's scene closes (this session), then the Works stay open.
function completionCard(screen, world, size) {
  const run = world.works;
  let m = doneMemo.get(run);
  if (!m) doneMemo.set(run, m = { sawScene: false, t0: null });
  if (run.ui && run.ui.kind === 'scene' && run.ui.id === 'registrar') { m.sawScene = true; return; }
  if (!m.sawScene || run.ui) return;
  if (m.t0 === null) m.t0 = world.t;
  const age = world.t - m.t0, LIFE = 9;
  if (age > LIFE) return;
  const ctx = screen.ctx, S = screen.scale, k = Math.min(1, age / 0.8, (LIFE - age) / 0.8);
  const rows = [
    ['Time', fmt(run.time)],
    ['Rooms walked', String(run.visited.size)],
    ['Rests lit', String(run.rests.size)],
    ['Heart pieces', `${[...run.taken].filter(t => t.startsWith('vessel:')).length} of ${VESSEL_COUNT}`],
    ['Tools', `${run.guns.size} gun${run.guns.size === 1 ? '' : 's'}${run.hook.owned ? ' · the Hook' : ''}`],
    ['Modules', String(run.modules.size)],
    ['Deaths', String(run.deaths)],
  ];
  const lh = Math.round(size * 1.45), big = Math.round(size * 1.6), W = Math.max(250*S,33*size), H = 66 * S + big + rows.length * lh + Math.round(size * 1.6);
  const { x, y } = panelBox(screen, W, H);
  ctx.globalAlpha = k;
  plate(ctx, S, x, y, W, H);
  headerBand(ctx, S, x, y, W, 28 * S);
  registration(ctx,S,x+W/2,y+18*S,true,true);
  let yy = y + 38 * S;
  setFont(ctx, big);
  const title = 'IT NO LONGER COUNTS YOU', tw = ctx.measureText(title).width;
  shadowText(ctx, S, title, x + (W - tw) / 2, yy, gold);
  yy += big + 6 * S;
  divider(ctx, S, x + W / 2, yy);
  yy += 8 * S;
  for (const [label, value] of rows) {
    setFont(ctx, size, 'normal');
    shadowText(ctx, S, label, x + 20 * S, yy, UI.dim);
    setFont(ctx, size);
    const valueX = x+W-20*S-ctx.measureText(value).width;
    ctx.fillStyle = skin().metal[1];
    for (let sx=x+24*S+Math.ceil(ctx.measureText(label).width);sx<valueX-5*S;sx+=5*S) ctx.fillRect(sx,yy+size-S,S,S);
    shadowText(ctx, S, value, valueX, yy, UI.ink);
    yy += lh;
  }
  setFont(ctx, size, 'normal');
  const tail = 'The Works stay open. Walk them as long as you like.';
  shadowText(ctx, S, tail, x + (W - ctx.measureText(tail).width) / 2, yy + 4 * S, UI.ember);
  ctx.globalAlpha = 1;
  setFont(ctx, size);
}

// ================================================================================================
// Entry point (after the base HUD): HUD, banners, prompt, boss bar, fades, UI overlays.
// cam: the camera of this frame (js/render/camera.js cameraView, computed once by the renderer).
// ================================================================================================
export function drawWorksHud(screen, world, cam, padActive, { menuOpen = false, noHud = false } = {}) {
  const run = world.works;
  if (!run) return;
  const ctx = screen.ctx, S = screen.scale, size = fontSize(screen), t = world.t;
  const ox = screen.offX, oy = screen.offY;
  ctx.imageSmoothingEnabled = false;
  useSkin(skinFor(world));
  setFont(ctx, size);
  const ui = run.ui, scene = ui && ui.kind === 'scene', mapOpen = ui && ui.kind === 'map';
  if (!noHud && !scene && !mapOpen) {
    const L = hudLayout(run, world.arsenal.slots.length);
    drawHearts(ctx, S, ox, oy, run, t);
    drawModulePips(ctx, S, ox + L.mods.x * S, oy + L.mods.y * S, run, t);
    if (L.guns) drawGuns(ctx, S, ox + L.guns.x * S, oy + L.guns.y * S, world);
    drawSword(ctx, S, ox + L.sword.x * S, oy + L.sword.y * S, world, false);
    if (L.hook) drawHookIcon(ctx, S, ox + L.hook.x * S, oy + L.hook.y * S, run, t);
    if (!menuOpen) drawPrompt(ctx, screen, cam, run, padActive, size);
    if (run.boss) {
      if (run.boss.impl.drawBar) {
        const st = run.boss.st;
        const view = run.roomId === 'B6'
          ? { ...screen, barSlot: (x,w,h) => docket(x,w,h,st,cam) }
          : screen;
        run.boss.impl.drawBar(screen,world,st,view);
      }
      else drawDefaultBossBar(screen, world, run.boss);
    } else {
      // An editor-made boss (js/works/custom/custom.js foes with boss) in or near the view.
      const b = world.enemies.find(e => !e.dead && enemyKindDef(e.kind)?.boss &&
        e.x + e.w > cam.x - 64 && e.x < cam.x + VIEW_W + 64 && e.y + e.h > cam.y - 64 && e.y < cam.y + VIEW_H + 64);
      if (b) { const k = enemyKindDef(b.kind); drawBossBar(screen, null, k.label, Math.max(0, b.hp) / k.hp, b.fightSt ? b.fightSt.phase + 1 : 1, b.fightPhases ? b.fightPhases.phases.length : 1, false); }
    }
    const b = run.banner;
    if (b && !ui && !(run.roomId === 'A1' && nearbySign(world))) {
      const k = Math.max(0, Math.min(1, (b.max - b.t) * 4, b.t * 2.5));
      if (isDistrictCard(run, b)) drawDistrictCard(screen, b, k, size, run.world && run.world !== 'main' ? WORLDS[worldIdOf(run.world)].name : null);
      else drawBanner(screen, b, k, size);
    }
  }
  // The Ringing Guard: a parry flashes the room in ice (scaled by the reduce-flashes setting).
  if (run.ringFlash > 0) {
    ctx.fillStyle = `rgba(200,255,252,${(0.18 * (run.ringFlash / 0.25) * FX.flashes).toFixed(3)})`;
    ctx.fillRect(ox, oy, VIEW_W * S, VIEW_H * S);
  }
  if (run.fade) drawFade(screen, run.fade);
  UI_HITS.kind = null;
  if (ui && !menuOpen) {
    if (ui.kind === 'dialog') drawDialog(screen, world, ui, size, padActive);
    else if (ui.kind === 'scene') drawScene(screen, world, ui, size, padActive);
    else if (ui.kind === 'rest') drawRestMenu(screen, world, ui, size, padActive);
    else if (ui.kind === 'map') drawMap(screen, world, ui, size, padActive);
    else if (ui.kind === 'finished') drawFinished(screen, world, ui, size, padActive);
    else if (ui.kind === 'showmeResult') drawShowMeResult(screen, world, ui, size, padActive);
  }
  if (run.complete) completionCard(screen, world, size);
  setFont(ctx, size);
}
