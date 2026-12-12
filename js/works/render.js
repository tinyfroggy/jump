// The Unending Works: drawing. World-space objects (rests, NPCs, pickups, levers, the lift, hatches,
// lore plates, shutters and ladders), the Hook rope, the boss, the HUD (hearts, Hook, guns, modules,
// plate), banners and district cards, fades, the dialog box, scenes, the rest menu, the explored
// map and the completion card.
//
// Pure presentation: everything here reads world.works and never writes simulation state. The only
// state kept is render-side (hit boxes for mouse input in UI_HITS, small caches in WeakMaps).
import { TILE, VIEW_W, VIEW_H } from '../config.js';
import { ART, drawSprite, makeCanvas } from '../core/art.js';
import { FX } from '../core/fx.js';
import { bindingOf, codeName } from '../core/input.js';
import { setFont, fontSize, COLORS } from '../ui/theme.js';
import { wrapText } from '../ui/text.js';
import { frame, cursor, divider, emblem, emblemFor, shadowText, UI } from '../ui/chrome.js';
import { drawSword } from '../ui/hud.js';
import { chargeProgress } from '../entities/player.js';
import { cooldownFraction, isEmpty } from '../weapons/arsenal.js';
import { isSolidChar } from '../chapter/room-level.js';
import { renderHook, hookReady } from './hook-ability.js';
import { NPCS } from './lore.js';
import { MODULES, CAPACITY, loadoutCost, MODULE_TUNING } from './modules.js';
import { RECTS, CW, CH, SHAFT, DISTRICTS } from './layout.js';
import { ROOMS } from './rooms.js';
import { parseRoom, restOptions } from './run.js';
import { drawLookBoss, drawLookProp } from './look.js';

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

// Mouse hit boxes of the open Works UI (canvas px), written while drawing, read by js/works/ui.js.
export const UI_HITS = { kind: null, list: [] };

const art = key => ART[key] && ART[key].length ? ART[key] : null;
const blink = (t, hz = 2) => Math.floor(t * hz * 2) % 2 === 0;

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
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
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
  const img = frames[Math.floor(t * 1.3 + n.x * 0.01) % frames.length];
  const wall = n.npc === 'conduit'; // a grille in the wall faces the room, never turns
  const p = world.player, flip = !wall && p.x + p.w / 2 < n.x;
  if (wall) glow(g, n.x, n.bottom - 10, 16, '#c8d0d0', 0.08);
  drawSprite(g, img, n.x, n.bottom - img.height / 2, { flip });
}

function drawPickup(g, world, pk, t) {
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
  drawShortcuts(g, world, run, t);
  for (const u of P.hatches) drawHatch(g, world, u, t);
  for (const l of P.lore) drawLorePlate(g, world, l, run.prompt && run.prompt.ent === l, t);
  for (const r of P.rests) drawRestLamp(g, world, run, r, t);
  for (const l of P.levers) { if (drawLookProp('lever', g, world, l, t)) continue; const f = art('wk_lever'); if (f) drawSprite(g, f[l.on ? 1 : 0], l.x, l.bottom - f[0].height / 2); }
  for (const j of P.lifts) drawLift(g, world, run, j, t);
  for (const n of P.npcs) drawNpc(g, world, n, t);
  const bossLocked = run.boss && !run.flags.has(`boss:${run.boss.name}`);
  for (const pk of P.pickups) if (!pk.taken && !(bossLocked && pk.gun)) drawPickup(g, world, pk, t);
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
const toScreen = (screen, cam, x, y) => ({ x: screen.offX + Math.round((x - cam.x) * screen.scale), y: screen.offY + Math.round((y - cam.y) * screen.scale) });

function px(ctx, S, img, x, y, k = 1) { ctx.drawImage(img, x, y, img.width * S * k, img.height * S * k); }

// --- HUD ----------------------------------------------------------------------------------------
const hudMemo = new WeakMap();

// Layout of the HUD (view px, from the top-left corner). Exported for tests.
export function hudLayout(run, gunCount) {
  const hearts = { x: 6, y: 6, n: run.maxHp, w: 9, gap: 2 };
  const modsX = hearts.x + run.maxHp * (hearts.w + hearts.gap) + 4;
  const row2 = 18;
  const guns = gunCount > 0 ? { x: 6, y: row2, n: gunCount } : null;
  const swordX = guns ? 6 + 18 + Math.max(0, gunCount - 1) * 14 + 6 : 6;
  const hook = run.hook.owned ? { x: swordX + 12 + 12, y: row2 + 1 } : null;
  return { hearts, mods: { x: modsX, y: 4, n: run.equipped.length }, guns, sword: { x: swordX, y: row2 + (guns ? 3 : 0) }, hook };
}

function drawHearts(ctx, S, ox, oy, run, t) {
  const full = art('ch_heart_full'), empty = art('ch_heart_empty');
  for (let i = 0; i < run.maxHp; i++) {
    const x = ox + (6 + i * 11) * S, y = oy + 6 * S;
    const low = run.hp === 1 && i === 0 && Math.floor(t * 4) % 2 === 0;
    ctx.globalAlpha = low ? 0.55 : 1;
    if (full && empty) px(ctx, S, (i < run.hp ? full : empty)[0], x, y);
    else { ctx.fillStyle = i < run.hp ? DANGER : COLORS.border; ctx.fillRect(x, y, 8 * S, 7 * S); }
  }
  ctx.globalAlpha = 1;
}

// Equipped module icons beside the hearts. The Ledger Plate shows its state: bright while it will
// take the next hit, a dull cracked plate once spent (it returns at a rest).
function drawModulePips(ctx, S, x0, y0, run, t) {
  const icons = art('wk_mod_icons');
  if (!icons || !run.equipped.length) return;
  let x = x0;
  // Capacity pips (filled = used), then the fitted modules.
  const pip = art('wk_icon_module');
  const used = loadoutCost(run.equipped);
  for (let i = 0; i < CAPACITY; i++) {
    if (pip) { ctx.globalAlpha = 0.9; ctx.drawImage(pip[i < used ? 1 : 0], x, y0 + 3 * S + i * 0, 5 * S, 5 * S); }
    x += 6 * S;
  }
  ctx.globalAlpha = 1;
  x += 2 * S;
  for (const id of run.equipped) {
    const m = MODULES[id];
    if (!m) continue;
    const spent = id === 'plate' && run.shieldUsed;
    ctx.globalAlpha = spent ? 0.3 : 0.95;
    px(ctx, S, icons[m.icon], x, y0);
    ctx.globalAlpha = 1;
    if (spent) { // a crack across the spent plate
      ctx.fillStyle = DANGER;
      for (let i = 0; i < 6; i++) ctx.fillRect(x + (3 + i) * S, y0 + (3 + (i % 2 ? i : i + 1)) * S, S, S);
    } else if (id === 'plate') {
      ctx.fillStyle = GLINT;
      if (blink(t, 0.4)) ctx.fillRect(x + 9 * S, y0 + S, S, S);
    }
    x += 13 * S;
  }
}

function drawGunBox(ctx, S, x, y, w, world, current) {
  const p = world.player, size = (current ? 16 : 12) * S, empty = isEmpty(p, w);
  ctx.fillStyle = current ? COLORS.active : COLORS.panel;
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = current ? COLORS.accent : COLORS.border;
  ctx.lineWidth = Math.max(1, S / 2);
  ctx.strokeRect(x, y, size, size);
  const icon = ART[w.icon] && ART[w.icon][0];
  ctx.globalAlpha = empty ? 0.4 : current ? 1 : 0.75;
  if (icon) ctx.drawImage(icon, x + (current ? 2 : 1) * S, y + (current ? 2 : 1) * S, (current ? 12 : 10) * S, (current ? 12 : 10) * S);
  ctx.globalAlpha = 1;
  const barY = y + size + S;
  if (empty) {
    ctx.fillStyle = COLORS.empty;
    ctx.fillRect(x, barY, size, S);
    ctx.fillStyle = COLORS.reload;
    ctx.fillRect(x, barY, Math.round(size * Math.min(1, chargeProgress(p, w.id))), S);
  } else {
    const k = cooldownFraction(world.arsenal, w);
    if (k > 0) { ctx.fillStyle = current ? COLORS.accent : COLORS.dim; ctx.fillRect(x, barY, Math.round(size * k), S); }
  }
  // Multi-round magazine (machine gun): a thin bar under the readiness bar.
  if (current && w.rounds > 6) {
    const left = p.charges[w.id] || 0;
    ctx.fillStyle = COLORS.border;
    ctx.fillRect(x, barY + 2 * S, size, S);
    ctx.fillStyle = COLORS.accent;
    ctx.fillRect(x, barY + 2 * S, Math.round(size * left / w.rounds), S);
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
  const f = art('wk_icon_hook');
  if (!f || !run.hook.owned) return;
  const ready = hookReady(run.hook);
  let m = hudMemo.get(run);
  if (!m) hudMemo.set(run, m = { ready, flashT: -1 });
  if (ready && !m.ready) m.flashT = t; // just recovered: a short pulse
  m.ready = ready;
  const pulse = m.flashT >= 0 && t - m.flashT < 0.35;
  if (pulse) { ctx.fillStyle = 'rgba(223,244,244,0.25)'; ctx.fillRect(x - S, y - S, 12 * S, 12 * S); }
  ctx.globalAlpha = ready ? 1 : 0.8;
  px(ctx, S, f[ready ? 0 : 1], x, y);
  ctx.globalAlpha = 1;
}

// Interaction prompt over the object the player would use: "[S] Rest".
function drawPrompt(ctx, screen, cam, run, padActive, size) {
  const pr = run.prompt;
  if (!pr || run.ui || run.fade) return;
  const S = screen.scale, e = pr.ent, key = keyName('interact', padActive);
  const at = toScreen(screen, cam, e.x, e.bottom - (pr.kind === 'npc' ? 34 : pr.kind === 'rest' ? 32 : 26));
  const fs = Math.max(10, Math.round(size * 0.9));
  setFont(ctx, fs);
  const kw = ctx.measureText(key).width, lw = ctx.measureText(pr.label).width;
  const w = kw + lw + 12 * S, h = fs + 5 * S, x = Math.round(at.x - w / 2), y = Math.round(at.y - h);
  ctx.fillStyle = 'rgba(8,6,10,0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(232,220,192,0.35)';
  ctx.fillRect(x, y + h - S, w, S);
  // Key cap.
  ctx.fillStyle = '#2a2228';
  ctx.fillRect(x + 2 * S, y + 2 * S, kw + 4 * S, h - 4 * S);
  ctx.fillStyle = GOLD;
  ctx.fillText(key, x + 4 * S, y + Math.round(2.5 * S));
  ctx.fillStyle = INK;
  ctx.fillText(pr.label, x + kw + 9 * S, y + Math.round(2.5 * S));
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
  const ew = d ? 18 * S : 0;
  const w = Math.max(tw, sw) + ew + 20 * S, h = big + sub.length * size * 1.3 + 12 * S;
  const x = Math.round(cx - w / 2), top = Math.round(y - 6 * S);
  frame(ctx, S, x, top, w, h);
  if (d) emblem(ctx, S, emblemFor(b.sub), x + 9 * S, top + Math.round((h - 16 * S) / 2));
  const tx = x + 10 * S + ew, inner = w - 20 * S - ew;
  setFont(ctx, big);
  shadowText(ctx, S, b.title, tx + (inner - tw) / 2, y, GOLD);
  setFont(ctx, size, 'normal');
  sub.forEach((l, i) => shadowText(ctx, S, l, tx + (inner - ctx.measureText(l).width) / 2, y + big + 3 * S + i * size * 1.3, INK));
  ctx.globalAlpha = 1;
  setFont(ctx, size);
}

function drawDistrictCard(screen, b, k, size) {
  const ctx = screen.ctx, S = screen.scale, d = DISTRICTS[DISTRICT_BY_NAME[b.sub]];
  const cx = screen.offX + VIEW_W * S / 2, top = screen.offY + 30 * S;
  ctx.globalAlpha = k;
  const big = Math.round(size * 1.8);
  setFont(ctx, big);
  const zt = d.name.toUpperCase(), zw = ctx.measureText(zt).width;
  setFont(ctx, size, 'normal');
  const mw = ctx.measureText(d.motto).width;
  setFont(ctx, size);
  const rw = ctx.measureText(b.title).width;
  const w = Math.max(zw, mw, rw) + 28 * S, h = 44 * S + big + size * 2.6 + 20 * S;
  const x = Math.round(cx - w / 2);
  frame(ctx, S, x, top, w, h);
  emblem(ctx, S, emblemFor(d.name), Math.round(cx - 16 * S), top + 8 * S, 2);
  let y = top + 44 * S;
  setFont(ctx, big);
  shadowText(ctx, S, zt, cx - zw / 2, y, GOLD);
  y += big + 2 * S;
  setFont(ctx, size, 'normal');
  shadowText(ctx, S, d.motto, cx - mw / 2, y, INK);
  y += size * 1.4;
  divider(ctx, S, cx, y);
  y += 8 * S;
  setFont(ctx, size);
  shadowText(ctx, S, b.title, cx - rw / 2, y, INK);
  ctx.globalAlpha = 1;
}

// --- fades ----------------------------------------------------------------------------------------
export function fadeAlpha(f) {
  if (!f) return 0;
  return f.t < f.mid ? f.t / f.mid : Math.max(0, 1 - (f.t - f.mid) / Math.max(1e-6, f.end - f.mid));
}

function drawFade(screen, f) {
  const ctx = screen.ctx, S = screen.scale, W = VIEW_W * S, H = VIEW_H * S, x0 = screen.offX, y0 = screen.offY;
  const a = fadeAlpha(f);
  if (f.kind === 'hazard') ctx.fillStyle = `rgba(40,0,10,${(0.55 * a * FX.flashes).toFixed(3)})`;
  else if (f.kind === 'travel') ctx.fillStyle = `rgba(4,5,8,${Math.min(1, a * 1.1).toFixed(3)})`;
  else ctx.fillStyle = `rgba(5,3,8,${Math.min(1, a * 1.1).toFixed(3)})`;
  ctx.fillRect(x0, y0, W, H);
  if (f.kind === 'death' && f.t < f.mid) {
    const p = f.t / f.mid;
    const g = ctx.createRadialGradient(x0 + W / 2, y0 + H / 2, Math.min(W, H) * (0.6 - 0.3 * p), x0 + W / 2, y0 + H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(120,20,10,0)');
    g.addColorStop(1, `rgba(150,30,12,${(0.5 * (1 - p * 0.5) * FX.flashes).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, W, H);
  }
}

// --- boss bar (default when a boss module brings none) --------------------------------------------
function drawDefaultBossBar(screen, world, B) {
  const st = B.st;
  if (!st || !st.active || B.impl.defeated(st)) return;
  const hp = st.hp, max = st.maxHp || st.max;
  if (typeof hp !== 'number' || !max) return;
  const ctx = screen.ctx, S = screen.scale, size = fontSize(screen);
  const w = 180 * S, h = 4 * S, x = screen.offX + (VIEW_W * S - w) / 2, y = screen.offY + (VIEW_H - 16) * S;
  setFont(ctx, size);
  const label = (B.impl.name || B.impl.title || B.name).toUpperCase();
  ctx.fillStyle = COLORS.panelSolid;
  ctx.fillRect(x - 3 * S, y - size - 5 * S, w + 6 * S, h + size + 8 * S);
  ctx.fillStyle = GOLD;
  ctx.fillText(label, x, y - size - 3 * S);
  ctx.fillStyle = COLORS.border;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#c8503a';
  ctx.fillRect(x, y, Math.round(w * Math.max(0, hp) / max), h);
}

// ================================================================================================
// UI overlays
// ================================================================================================
function panelBox(screen, w, h, dy = 0) {
  const S = screen.scale;
  return { x: Math.round(screen.offX + (VIEW_W * S - w) / 2), y: Math.round(screen.offY + (VIEW_H * S - h) / 2 + dy * S) };
}

function footerHint(ctx, screen, text, size) {
  const S = screen.scale;
  setFont(ctx, size, 'normal');
  const w = ctx.measureText(text).width, x = Math.round(screen.offX + VIEW_W * S - w - 12 * S), y = Math.round(screen.offY + VIEW_H * S - size * 1.9);
  ctx.fillStyle = 'rgba(8,6,10,0.78)';
  ctx.fillRect(x - 5 * S, y - Math.round(size * 0.35), w + 10 * S, Math.round(size * 1.5));
  ctx.fillStyle = INK;
  ctx.fillText(text, x, y);
  setFont(ctx, size);
}

const hint = (padActive, keys, pad) => padActive ? pad : keys;

// --- dialog -----------------------------------------------------------------------------------------
// Pages of an NPC (or a lore plate): name, portrait, text, page counter and a continue mark.
export function dialogPage(ui) {
  const n = ui.lines.length, i = Math.min(ui.line, n - 1);
  return { text: ui.lines[i], index: i, count: n, last: i >= n - 1 };
}

function drawDialog(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, t = world.t;
  const pg = dialogPage(ui);
  const W = 380 * S, portrait = 46 * S, pad = 10 * S;
  setFont(ctx, size, 'normal');
  const lines = wrapText(ctx, pg.text, W - portrait - pad * 3);
  const lh = Math.round(size * 1.4);
  const H = Math.max(portrait + pad * 2 - 4 * S, size * 1.6 + lines.length * lh + pad * 2 + 6 * S);
  const x = Math.round(screen.offX + (VIEW_W * S - W) / 2), y = Math.round(screen.offY + VIEW_H * S - H - 14 * S);
  frame(ctx, S, x, y, W, H);
  // Portrait well.
  const px0 = x + pad, py0 = y + pad - 2 * S, ph = H - pad * 2 + 4 * S;
  ctx.fillStyle = '#08060a';
  ctx.fillRect(px0, py0, portrait, ph);
  ctx.strokeStyle = 'rgba(232,220,192,0.18)';
  ctx.lineWidth = Math.max(1, S / 2);
  ctx.strokeRect(px0, py0, portrait, ph);
  const def = ui.npc && NPCS[ui.npc], frames = def && art(def.sprite);
  if (frames) {
    const img = frames[Math.floor(t * 1.3) % frames.length], k = img.height * 2 * S > ph - 4 * S ? 1 : 2;
    ctx.drawImage(img, Math.round(px0 + (portrait - img.width * S * k) / 2), Math.round(py0 + ph - img.height * S * k - 2 * S), img.width * S * k, img.height * S * k);
  } else {
    // A lore plate: the plate itself, enlarged.
    const cx = px0 + portrait / 2, cy = py0 + ph / 2;
    ctx.fillStyle = '#8a7458'; ctx.fillRect(cx - 14 * S, cy - 10 * S, 28 * S, 20 * S);
    ctx.fillStyle = '#1a1418'; ctx.fillRect(cx - 12 * S, cy - 8 * S, 24 * S, 16 * S);
    ctx.fillStyle = '#a89878';
    for (let i = 0; i < 4; i++) ctx.fillRect(cx - 9 * S, cy - 5 * S + i * 3 * S, (i === 3 ? 10 : 18) * S, S);
  }
  const tx = px0 + portrait + pad;
  setFont(ctx, size);
  shadowText(ctx, S, (ui.name || '').toUpperCase(), tx, y + pad - S, ui.lore ? EMBER : GOLD);
  setFont(ctx, size, 'normal');
  lines.forEach((l, i) => shadowText(ctx, S, l, tx, y + pad + size * 1.6 + i * lh, INK));
  // Page counter and continue mark.
  const right = x + W - pad;
  if (pg.count > 1) { const s = `${pg.index + 1}/${pg.count}`; ctx.fillStyle = DIM; ctx.fillText(s, right - ctx.measureText(s).width, y + pad - S); }
  if (blink(t, 1.2)) {
    ctx.fillStyle = GOLD;
    const mx = right - 5 * S, my = y + H - pad - 2 * S;
    if (pg.last) ctx.fillRect(mx - 2 * S, my - 2 * S, 5 * S, 5 * S);
    else for (let i = 0; i < 3; i++) ctx.fillRect(mx - (2 - i) * S, my - 3 * S + i * S, (5 - i * 2) * S, S);
  }
  UI_HITS.kind = 'dialog';
  UI_HITS.list = [{ index: 0, x, y, w: W, h: H }];
  footerHint(ctx, screen, hint(padActive, `${keyName('interact', false)} / Space: ${pg.last ? 'close' : 'next'} · Esc: close`, `A: ${pg.last ? 'close' : 'next'} · B: close`), size);
}

// --- scenes -------------------------------------------------------------------------------------------
const pageMemo = new WeakMap();
function pageAge(ui) {
  let m = pageMemo.get(ui);
  if (!m || m.page !== ui.page) pageMemo.set(ui, m = { page: ui.page, t0: ui.t });
  return ui.t - m.t0;
}

function drawScene(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, x0 = screen.offX, y0 = screen.offY, W = VIEW_W * S, H = VIEW_H * S;
  const page = ui.pages[Math.min(ui.page, ui.pages.length - 1)] || {};
  const open = Math.min(1, ui.t / 0.5), age = pageAge(ui), k = Math.min(1, age / 0.6);
  ctx.fillStyle = `rgba(4,3,6,${(0.92 * open).toFixed(3)})`;
  ctx.fillRect(x0, y0, W, H);
  // A pool of cold light from far above: the only light in the scene.
  const g = ctx.createRadialGradient(x0 + W / 2, y0 - H * 0.2, 0, x0 + W / 2, y0 - H * 0.2, H * 1.1);
  g.addColorStop(0, `rgba(159,184,200,${(0.10 * open).toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, W, H);
  const mark = art('wk_title_mark');
  if (mark) { ctx.globalAlpha = 0.35 * open; px(ctx, S, mark[0], Math.round(x0 + (W - mark[0].width * S) / 2), y0 + 34 * S); ctx.globalAlpha = 1; }
  ctx.globalAlpha = k * open;
  const maxW = 330 * S, lh = Math.round(size * 1.6);
  setFont(ctx, Math.round(size * 1.1), 'normal');
  const lines = wrapText(ctx, page.text || '', maxW);
  let y = Math.round(y0 + H * 0.42 - (lines.length * lh) / 2);
  for (const l of lines) { shadowText(ctx, S, l, x0 + (W - ctx.measureText(l).width) / 2, y, INK); y += lh; }
  if (page.mark) {
    // A stamp: hard capitals in a ruled box, the colour of old ink.
    y += 8 * S;
    setFont(ctx, size);
    const mw = ctx.measureText(page.mark).width + 16 * S, mh = size + 10 * S, mx = Math.round(x0 + (W - mw) / 2);
    ctx.strokeStyle = '#a0503c';
    ctx.lineWidth = S;
    ctx.strokeRect(mx, y, mw, mh);
    ctx.strokeRect(mx + 2 * S, y + 2 * S, mw - 4 * S, mh - 4 * S);
    ctx.fillStyle = '#c06048';
    ctx.fillText(page.mark, mx + 8 * S, y + 5 * S);
    y += mh;
  }
  UI_HITS.kind = 'scene';
  UI_HITS.list = [];
  if (page.choice) {
    y += 12 * S;
    setFont(ctx, size);
    const optH = Math.round(size * 1.9), ow = 220 * S, ox = Math.round(x0 + (W - ow) / 2), sel = ui.choice || 0;
    page.choice.forEach((label, i) => {
      const iy = y + i * optH, on = i === sel;
      if (on) {
        ctx.fillStyle = UI.sel;
        ctx.fillRect(ox, iy - Math.round(size * 0.4), ow, optH);
        cursor(ctx, S, ox + S, iy + Math.round(size * 0.5) - 3.5 * S, world.t);
      }
      shadowText(ctx, S, label, ox + 14 * S, iy, on ? GOLD : INK);
      UI_HITS.list.push({ index: i, x: ox, y: iy - Math.round(size * 0.4), w: ow, h: optH });
    });
  }
  ctx.globalAlpha = 1;
  // Page dots.
  const n = ui.pages.length;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i === ui.page ? GOLD : 'rgba(232,220,192,0.25)';
    ctx.fillRect(Math.round(x0 + W / 2 + (i - (n - 1) / 2) * 8 * S - S), y0 + H - 30 * S, 3 * S, 3 * S);
  }
  footerHint(ctx, screen, page.choice
    ? hint(padActive, 'Up / Down: choose · Enter: answer · Esc: skip', 'D-pad: choose · A: answer · B: skip')
    : hint(padActive, 'Space / Enter: continue · Esc: skip', 'A: continue · B: skip'), size);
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

function costPips(ctx, S, x, y, cost, color) {
  for (let i = 0; i < cost; i++) { ctx.fillStyle = color; ctx.fillRect(x - (cost - 1 - i) * 5 * S, y, 3 * S, 3 * S); }
}

function drawRestMenu(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, run = world.works, t = world.t;
  ctx.fillStyle = 'rgba(5,3,8,0.55)';
  ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  const rows = restRows(world), mods = rows.filter(r => r.kind === 'module');
  const icons = art('wk_mod_icons'), pip = art('wk_icon_module');
  // Rows are tall enough for a module icon (12 px) at any text size.
  const lh = Math.round(size * 1.9), rowH = Math.max(lh, 15 * S), W = 340 * S, listW = 196 * S;
  const pipH = pip ? pip[0].height * S : 8 * S;
  const headH = 9 * S + Math.max(Math.round(size * 2.6), Math.round(size * 1.35) + pipH) + 9 * S;
  const listH = Math.round(size * 1.6) + rowH * Math.max(1, mods.length) + 4 * S + lh * 2 + 10 * S;
  const H = headH + listH + 6 * S;
  const { x, y } = panelBox(screen, W, H, -6);
  frame(ctx, S, x, y, W, H);
  // Header: the rest's room and what resting did.
  const room = ROOMS[ui.room || run.roomId];
  setFont(ctx, Math.round(size * 1.2));
  shadowText(ctx, S, `REST · ${(room ? room.name : '').toUpperCase()}`, x + 12 * S, y + 9 * S, GOLD);
  setFont(ctx, size, 'normal');
  ctx.fillStyle = DIM;
  ctx.fillText(ui.fresh ? 'A new rest. You will wake here.' : 'Health restored. The lamp remembers you.', x + 12 * S, y + 9 * S + Math.round(size * 1.5));
  // Capacity, top right.
  const used = loadoutCost(run.equipped);
  setFont(ctx, size);
  const capLabel = `CAPACITY ${used}/${CAPACITY}`, cw = ctx.measureText(capLabel).width;
  ctx.fillStyle = used >= CAPACITY ? GOLD : INK;
  ctx.fillText(capLabel, x + W - 12 * S - cw, y + 9 * S);
  for (let i = 0; i < CAPACITY; i++) {
    const pw = pip ? pip[0].width * S + 2 * S : 10 * S;
    const ix = x + W - 12 * S - (CAPACITY - i) * pw + 2 * S, iy = y + 9 * S + Math.round(size * 1.35);
    if (pip) { ctx.globalAlpha = i < used ? 1 : 0.55; px(ctx, S, pip[i < used ? 1 : 0], ix, iy); ctx.globalAlpha = 1; }
  }
  ctx.fillStyle = 'rgba(232,220,192,0.14)';
  ctx.fillRect(x + 10 * S, y + headH - 3 * S, W - 20 * S, S);
  // Module list (left column).
  let iy = y + headH + 4 * S;
  setFont(ctx, size);
  ctx.fillStyle = EMBER;
  ctx.fillText('MODULES', x + 12 * S, iy);
  iy += Math.round(size * 1.6);
  UI_HITS.kind = 'rest';
  UI_HITS.list = [];
  if (!mods.length) {
    setFont(ctx, size, 'normal');
    ctx.fillStyle = DIM;
    ctx.fillText('None found yet.', x + 16 * S, iy + Math.round((rowH - size) / 2));
    setFont(ctx, size);
    iy += rowH;
  }
  rows.forEach((r, i) => {
    const h = r.kind === 'module' ? rowH : lh;
    if (r.kind !== 'module' && rows[i - 1] && rows[i - 1].kind === 'module') iy += 4 * S;
    const selected = i === ui.sel, top = iy, ty = top + Math.round((h - size) / 2);
    if (selected) {
      ctx.fillStyle = UI.sel;
      ctx.fillRect(x + 5 * S, top, listW, h);
      cursor(ctx, S, x + 6 * S, top + Math.round(h / 2 - 3.5 * S), t);
    }
    let tx = x + 16 * S;
    if (r.kind === 'module') {
      const ix = tx, iyy = top + Math.round((h - 12 * S) / 2);
      if (r.fitted) { // a lit socket behind a fitted module
        ctx.fillStyle = 'rgba(240,192,96,0.22)';
        ctx.fillRect(ix - S, iyy - S, 14 * S, 14 * S);
        ctx.fillStyle = GOLD;
        ctx.fillRect(ix - S, iyy + 13 * S, 14 * S, S);
      }
      if (icons) { ctx.globalAlpha = r.fitted ? 1 : r.fits ? 0.75 : 0.4; px(ctx, S, icons[r.icon], ix, iyy); ctx.globalAlpha = 1; }
      tx += 17 * S;
      ctx.fillStyle = r.fitted ? GOLD : r.fits ? (selected ? GOLD : INK) : DIM;
      ctx.fillText(r.label, tx, ty);
      costPips(ctx, S, x + listW - 18 * S, ty + Math.round(size * 0.3), r.cost, r.fitted ? GOLD : r.fits ? INK : DIM);
    } else {
      ctx.fillStyle = selected ? GOLD : INK;
      ctx.fillText(r.label, tx, ty);
    }
    UI_HITS.list.push({ index: i, x: x + 5 * S, y: top, w: listW, h });
    iy += h;
  });
  // Detail column (right): the selected row explained; rejection feedback in red.
  const dx = x + listW + 14 * S, dw = W - listW - 26 * S, sel = rows[ui.sel];
  let dy = y + headH + 6 * S;
  ctx.fillStyle = 'rgba(232,220,192,0.06)';
  ctx.fillRect(dx - 6 * S, dy - 4 * S, dw + 10 * S, H - headH - 10 * S);
  if (sel) {
    setFont(ctx, size);
    if (sel.kind === 'module') {
      shadowText(ctx, S, sel.name, dx, dy, GOLD);
      dy += Math.round(size * 1.5);
      ctx.fillStyle = DIM;
      ctx.fillText(`Cost ${sel.cost}`, dx, dy);
      costPips(ctx, S, dx + ctx.measureText(`Cost ${sel.cost}`).width + 5 * S + (sel.cost - 1) * 5 * S, dy + Math.round(size * 0.3), sel.cost, INK);
      ctx.fillStyle = sel.fitted ? GOLD : DIM;
      const state = sel.fitted ? 'FITTED' : sel.fits ? '' : 'NO ROOM';
      if (state) ctx.fillText(state, dx + dw - ctx.measureText(state).width, dy);
      dy += Math.round(size * 1.6);
      setFont(ctx, size, 'normal');
      for (const l of wrapText(ctx, sel.text, dw)) { ctx.fillStyle = INK; ctx.fillText(l, dx, dy); dy += Math.round(size * 1.3); }
      dy += 4 * S;
      ctx.fillStyle = DIM;
      const act = sel.fitted ? 'Choose to remove it.' : sel.fits ? 'Choose to fit it.' : `Needs ${sel.cost}, ${CAPACITY - used} free. Remove another first.`;
      for (const l of wrapText(ctx, act, dw)) { ctx.fillText(l, dx, dy); dy += Math.round(size * 1.3); }
    } else {
      setFont(ctx, size, 'normal');
      const text = sel.kind === 'map' ? 'Look over the explored map.' : 'Stand and go on. Modules stay as fitted until the next rest.';
      for (const l of wrapText(ctx, text, dw)) { ctx.fillStyle = INK; ctx.fillText(l, dx, dy); dy += Math.round(size * 1.3); }
    }
  }
  if (ui.msg && ui.msgT > 0) {
    setFont(ctx, size);
    const lines = wrapText(ctx, ui.msg, dw);
    let my = y + H - 10 * S - lines.length * Math.round(size * 1.3);
    ctx.globalAlpha = Math.min(1, ui.msgT * 2);
    for (const l of lines) { shadowText(ctx, S, l, dx, my, DANGER); my += Math.round(size * 1.3); }
    ctx.globalAlpha = 1;
  }
  setFont(ctx, size);
  footerHint(ctx, screen, hint(padActive, 'Up / Down: move · Enter: fit / remove · Esc: rise', 'D-pad: move · A: fit / remove · B: rise'), size);
}

// --- map --------------------------------------------------------------------------------------------------
// World extent in cells and tiles (1 map pixel = 1 tile).
const GRID_W = Math.max(...Object.values(RECTS).flat().map(r => r[0] + r[2]));
const GRID_H = Math.max(...Object.values(RECTS).flat().map(r => r[1] + r[3]));
export const MAP_SIZE = { w: GRID_W * CW, h: GRID_H * CH };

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
  const bosses = visited.filter(id => ROOMS[id].boss && !flags.has(`boss:${ROOMS[id].boss}`)).map(id => {
    const k = parseRoom(id).ents.find(e => e.type === 'boss');
    const b = parseRoom(id).box;
    return k ? { room: id, ...worldPos(id, k.x, k.y) } : { room: id, x: b.ox + b.cols / 2, y: b.oy + b.rows / 2 };
  });
  return { rooms, rests, npcs, exits, shortcuts, links, bosses, sense, districts: [...new Set(visited.map(districtOf))].sort() };
}

// Room shapes at one pixel per tile (solid rock dark, air lighter), cached per visited set + flags.
let mapCache = { key: '', canvas: null };
function mapCanvas(run) {
  const key = [...run.visited].sort().join(',') + '|' + [...run.flags].filter(f => f.startsWith('shutter:') || f.startsWith('ladder:') || f.startsWith('wall:')).sort().join(',');
  if (mapCache.key === key && mapCache.canvas) return mapCache.canvas;
  const c = makeCanvas(MAP_SIZE.w, MAP_SIZE.h), g = c.getContext('2d');
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  let img = null;
  try { img = g.createImageData(MAP_SIZE.w, MAP_SIZE.h); } catch { img = null; }
  for (const id of run.visited) {
    if (!RECTS[id]) continue;
    const info = parseRoom(id), T = DISTRICT_TINT[districtOf(id)], rock = hex(T.room), air = hex(T.air);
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

function mapIcon(ctx, S, ox, oy, i, x, y, alpha = 1) {
  const f = art('wk_map_icons');
  if (!f) return;
  ctx.globalAlpha = alpha;
  ctx.drawImage(f[i], Math.round(ox + (x - 3.5) * S), Math.round(oy + (y - 3.5) * S), 7 * S, 7 * S);
  ctx.globalAlpha = 1;
}

function drawMap(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, run = world.works, t = world.t;
  ctx.fillStyle = 'rgba(4,3,6,0.95)';
  ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  const m = mapModel(run);
  // Frame the explored part (the map never shows the full grid's extent: no spoilers by outline).
  const W = MAP_SIZE.w, H = MAP_SIZE.h;
  const px0 = Math.round(screen.offX + 12 * S), py0 = Math.round(screen.offY + 30 * S);
  const fw = W + 16, fh = H + 12;
  frame(ctx, S, px0 - 8 * S, py0 - 6 * S, fw * S, fh * S);
  ctx.fillStyle = '#060508';
  ctx.fillRect(px0, py0, W * S, H * S);
  // Faint cell grid.
  ctx.fillStyle = 'rgba(232,220,192,0.035)';
  for (let x = 0; x <= GRID_W; x++) ctx.fillRect(px0 + x * CW * S, py0, S, H * S);
  for (let y = 0; y <= GRID_H; y++) ctx.fillRect(px0, py0 + y * CH * S, W * S, S);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mapCanvas(run), px0, py0, W * S, H * S);
  for (const r of m.rooms) rectEdges(ctx, S, px0, py0, r.rects, r.current ? GOLD : DISTRICT_TINT[r.district].edge, 1);
  for (const l of m.links) {
    if (l.kind === 'shaft') dashed(ctx, S, px0, py0, l.a, l.b, '#c8bca8');
    else if (l.kind === 'arch') dashed(ctx, S, px0, py0, l.a, l.b, DIM);
  }
  for (const l of m.links) if (l.kind === 'lift') mapIcon(ctx, S, px0, py0, l.open ? MAP_ICON.shortcut : MAP_ICON.blocked, l.x, l.y);
  for (const s of m.shortcuts) mapIcon(ctx, S, px0, py0, MAP_ICON.shortcut, s.x, s.y);
  for (const e of m.exits) {
    if (e.locked) { mapIcon(ctx, S, px0, py0, MAP_ICON.blocked, e.x, e.y); continue; }
    if (e.sensed) {
      // Survey Lens: unexplored exits pulse.
      const a = 0.55 + 0.45 * Math.sin(t * 5);
      ctx.fillStyle = `rgba(223,244,244,${(0.25 * a).toFixed(3)})`;
      ctx.fillRect(Math.round(px0 + (e.x - 5) * S), Math.round(py0 + (e.y - 5) * S), 10 * S, 10 * S);
      ctx.fillStyle = GLINT;
      ctx.fillRect(Math.round(px0 + (e.x - 1.5) * S), Math.round(py0 + (e.y - 1.5) * S), 3 * S, 3 * S);
    } else {
      ctx.fillStyle = 'rgba(232,220,192,0.55)';
      ctx.fillRect(Math.round(px0 + (e.x - 1) * S), Math.round(py0 + (e.y - 1) * S), 2 * S, 2 * S);
    }
  }
  for (const b of m.bosses) mapIcon(ctx, S, px0, py0, MAP_ICON.boss, b.x, b.y, 0.85);
  for (const n of m.npcs) mapIcon(ctx, S, px0, py0, MAP_ICON.npc, n.x, n.y);
  for (const r of m.rests) {
    if (r.active) { ctx.fillStyle = 'rgba(240,176,96,0.3)'; ctx.fillRect(Math.round(px0 + (r.x - 5) * S), Math.round(py0 + (r.y - 5) * S), 10 * S, 10 * S); }
    mapIcon(ctx, S, px0, py0, MAP_ICON.rest, r.x, r.y);
  }
  if (run.info) {
    const p = world.player, at = worldPos(run.roomId, p.x + p.w / 2, p.y + p.h / 2);
    if (blink(t, 1.5) || run.ui !== ui) mapIcon(ctx, S, px0, py0, MAP_ICON.player, at.x, at.y);
  }
  // Side column: where you are, the key, the districts you have walked.
  const sx = px0 + (W + 18) * S, sw = Math.round(screen.offX + VIEW_W * S - 10 * S - sx);
  let sy = py0;
  const room = run.roomId && ROOMS[run.roomId];
  setFont(ctx, Math.round(size * 1.2));
  shadowText(ctx, S, 'MAP', sx, screen.offY + 10 * S, GOLD);
  setFont(ctx, size);
  if (room) {
    const d = DISTRICTS[room.district];
    for (const l of wrapText(ctx, room.name, sw)) { shadowText(ctx, S, l, sx, sy, INK); sy += Math.round(size * 1.25); }
    setFont(ctx, size, 'normal');
    ctx.fillStyle = DISTRICT_TINT[room.district].name;
    ctx.fillText(d.name, sx, sy);
    sy += Math.round(size * 1.8);
  }
  setFont(ctx, size, 'normal');
  const legend = [[MAP_ICON.player, 'You'], [MAP_ICON.rest, 'Rest'], [MAP_ICON.npc, 'Someone met'], [MAP_ICON.shortcut, 'Opened way'], [MAP_ICON.blocked, 'Shut']];
  if (m.bosses.length) legend.push([MAP_ICON.boss, 'Danger']);
  for (const [i, label] of legend) {
    mapIcon(ctx, S, sx + 4 * S, screen.offY, i, 0, (sy - screen.offY) / S + Math.round(size * 0.5) / S);
    ctx.fillStyle = INK;
    ctx.fillText(label, sx + 12 * S, sy);
    sy += Math.round(size * 1.35);
  }
  ctx.fillStyle = 'rgba(232,220,192,0.55)';
  ctx.fillRect(sx + 3 * S, sy + Math.round(size * 0.4), 2 * S, 2 * S);
  ctx.fillStyle = INK;
  ctx.fillText(m.sense ? 'Unwalked exit' : 'Exit not taken', sx + 12 * S, sy);
  if (m.sense) { ctx.fillStyle = GLINT; ctx.fillRect(sx + 2 * S, sy + Math.round(size * 0.25), 3 * S, 3 * S); }
  sy += Math.round(size * 1.9);
  for (const k of m.districts) {
    ctx.fillStyle = DISTRICT_TINT[k].air;
    ctx.fillRect(sx, sy + Math.round(size * 0.1), 7 * S, 7 * S);
    ctx.strokeStyle = DISTRICT_TINT[k].edge;
    ctx.lineWidth = Math.max(1, S / 2);
    ctx.strokeRect(sx, sy + Math.round(size * 0.1), 7 * S, 7 * S);
    ctx.fillStyle = DISTRICT_TINT[k].name;
    ctx.fillText(DISTRICTS[k].name, sx + 12 * S, sy);
    sy += Math.round(size * 1.35);
  }
  setFont(ctx, size);
  UI_HITS.kind = 'map';
  UI_HITS.list = [];
  footerHint(ctx, screen, hint(padActive, `${keyName('map', false)} / Esc: close`, `${keyName('map', true)} / B: close`), size);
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
    ['Tools', `${run.guns.size} gun${run.guns.size === 1 ? '' : 's'}${run.hook.owned ? ' · the Hook' : ''}`],
    ['Modules', String(run.modules.size)],
    ['Deaths', String(run.deaths)],
  ];
  const lh = Math.round(size * 1.45), big = Math.round(size * 1.6), W = 230 * S, H = 66 * S + big + rows.length * lh + Math.round(size * 1.6);
  const { x, y } = panelBox(screen, W, H);
  ctx.globalAlpha = k;
  frame(ctx, S, x, y, W, H);
  const mark = art('wk_title_mark');
  if (mark) px(ctx, S, mark[0], Math.round(x + (W - mark[0].width * S) / 2), y + 8 * S);
  let yy = y + 36 * S;
  setFont(ctx, big);
  const title = 'IT NO LONGER COUNTS YOU', tw = ctx.measureText(title).width;
  shadowText(ctx, S, title, x + (W - tw) / 2, yy, GOLD);
  yy += big + 6 * S;
  divider(ctx, S, x + W / 2, yy);
  yy += 8 * S;
  for (const [label, value] of rows) {
    setFont(ctx, size, 'normal');
    shadowText(ctx, S, label, x + 20 * S, yy, DIM);
    setFont(ctx, size);
    shadowText(ctx, S, value, x + W - 20 * S - ctx.measureText(value).width, yy, INK);
    yy += lh;
  }
  setFont(ctx, size, 'normal');
  const tail = 'The Works stay open. Walk them as long as you like.';
  shadowText(ctx, S, tail, x + (W - ctx.measureText(tail).width) / 2, yy + 4 * S, EMBER);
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
      if (run.boss.impl.drawBar) run.boss.impl.drawBar(screen, world, run.boss.st, screen);
      else drawDefaultBossBar(screen, world, run.boss);
    }
    const b = run.banner;
    if (b && !ui) {
      const k = Math.max(0, Math.min(1, (b.max - b.t) * 4, b.t * 2.5));
      if (isDistrictCard(run, b)) drawDistrictCard(screen, b, k, size);
      else drawBanner(screen, b, k, size);
    }
  }
  // The Ringing Guard: a parry flashes the room (scaled by the reduce-flashes setting).
  if (run.ringFlash > 0) {
    ctx.fillStyle = `rgba(223,244,244,${(0.18 * (run.ringFlash / 0.25) * FX.flashes).toFixed(3)})`;
    ctx.fillRect(ox, oy, VIEW_W * S, VIEW_H * S);
  }
  if (run.fade) drawFade(screen, run.fade);
  UI_HITS.kind = null;
  if (ui && !menuOpen) {
    if (ui.kind === 'dialog') drawDialog(screen, world, ui, size, padActive);
    else if (ui.kind === 'scene') drawScene(screen, world, ui, size, padActive);
    else if (ui.kind === 'rest') drawRestMenu(screen, world, ui, size, padActive);
    else if (ui.kind === 'map') drawMap(screen, world, ui, size, padActive);
  }
  if (run.complete) completionCard(screen, world, size);
  setFont(ctx, size);
}
