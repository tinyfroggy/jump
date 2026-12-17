// The Unending Works map screen: map model, map grid, sidebar and objectives, drawer.
import { TILE, VIEW_W, VIEW_H } from '../../config.js';
import { makeCanvas } from '../../core/art.js';
import { setFont } from '../../ui/theme.js';
import { wrapText } from '../../ui/text.js';
import { plate, rule, glyph, shadowText, UI } from '../../ui/chrome.js';
import { ink, gold, ice } from '../art/palette.js';
import { isSolidChar } from '../../chapter/room-level.js';
import { RECTS, CW, CH, DISTRICTS } from '../world/layout.js';
import { ROOMS, WORLDS, worldIdOf, bossFlag } from '../rooms.js';
import { parseRoom, objectives } from '../run.js';
import { mapDies } from '../art/astra/ui/records.js';
import { DISTRICT_TINT, MAP_ICON, SHORTCUT_FLAGS, UI_HITS, keyName, cellRuns, px, calm, cue, MAP_TINT, maskArt, enamel, footerHint, hint } from './render-kit.js';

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
export const districtOf = id => (ROOMS[id] && DISTRICT_TINT[ROOMS[id].district] ? ROOMS[id].district : DISTRICT_TINT[id[0]] ? id[0] : 'A');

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
  return wrapText(ctx, String(text), Math.max(2, width));
}
function measureMax(ctx, lines) {
  let m = 0;
  for (const l of lines) m = Math.max(m, ctx.measureText(l).width);
  return m;
}

// Sidebar content blocks laid out at width sw (device px). Returns the blocks and total height.
function mapSidebarBlocks(ctx, m, room, district, sw, size, S) {
  const blocks = [], lineH = Math.max(size + 1, Math.round(size * 1.2));
  const icon = Math.max(size < 7 ? 2 : 4, Math.round(7 * S)), gapI = Math.max(size < 7 ? 1 : 2, Math.round(3 * S)), indent = icon + gapI;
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
  const objSize = Math.max(size < 7 ? 2 : 7, Math.round(size * (S < 1 ? 0.75 : 0.85)));
  const lineH = Math.max(objSize, Math.round(size * (S < 1 ? 0.8 : 0.95)));
  const gap = Math.max(size < 7 ? 1 : 2, Math.round(size * 0.35));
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
  const bottomLimit = oy + VH - Math.max(4, Math.round(6 * S));
  const maxMapW = Math.max(Math.round(120 * S), Math.min(Math.round(VW * 0.66), Math.round(VH * 0.82 * (W / H))));
  const minMapW = Math.max(Math.round(90 * S), Math.round(VW * 0.24));
  const fits = (lines, limit, fs) => {
    setFont(ctx, fs, 'normal');
    let mx = 0;
    for (const l of lines) mx = Math.max(mx, ctx.measureText(l).width);
    return mx <= limit + 0.01;
  };
  // On small device canvases the global UI font floor (11 px) is simply larger than the view:
  // shrink the map screen's own type in whole-pixel steps (down to 1 px) until the title, sidebar,
  // objectives and footer all fit inside the 480x270 view (R-PLAY-3). Normal sizes keep the
  // caller's size unchanged on the first try.
  const minFont = 1;
  let chosen = null;
  for (let fs = Math.max(minFont, Math.round(size)); fs >= minFont && !chosen; fs--) {
    // Footer height exactly as chrome.footer lays it out, so no sidebar/objective text ever
    // sits under the M / Esc close hint.
    const guSize = Math.max(1, Math.round(fs / 11));
    const footerTop = oy + VH - 4 * S - (fs + 4 * guSize + 11 * S);
    const sideLimit = footerTop - Math.max(2, Math.round(4 * S));
    // Two placements for the objectives: in the side column under the key (the classic look,
    // which leaves the map its full size) or under the map, wrapped to the map's width (what
    // small windows need). Each placement takes its largest map that fits; the larger map wins,
    // the side column on a tie.
    let best = null;
    for (const place of ['side', 'under']) {
      for (let mapW = maxMapW; mapW >= minMapW; mapW -= Math.max(1, Math.round(S))) {
        if (best && mapW <= best.mapW) break;
        const mapH = Math.max(1, Math.round(mapW * H / W));
        const sideX = mapX + mapW + padX + gapX;
        const sideW = right - sideX;
        if (sideW < (fs < 7 ? Math.max(8, fs * 4) : Math.round(82 * S))) continue;
        const side = mapSidebarBlocks(ctx, m, room, district, sideW, fs, S);
        if (mapTop + side.h > sideLimit) continue;
        // Every sidebar line must fit its own column (no long word clipped outside the view).
        let sideFits = true;
        for (const b of side.blocks) {
          if (b.kind === 'legend') {
            for (const it of b.items) if (!fits(it.lines, b.colW - b.indent, fs)) { sideFits = false; break; }
          } else if (!fits(b.lines, sideW - (b.indent || 0), fs)) { sideFits = false; }
          if (!sideFits) break;
        }
        if (!sideFits) continue;
        const objW = place === 'side' ? sideW : mapW, objX = place === 'side' ? sideX : mapX;
        const obj = mapObjectiveBlocks(ctx, goals, objW, fs, S);
        const objTop = place === 'side' ? mapTop + side.h + (obj.blocks.length ? gapY : 0) : mapTop + mapH + padY + gapY;
        if (objTop + obj.h > (place === 'side' ? sideLimit : bottomLimit)) continue;
        setFont(ctx, obj.objSize, 'normal');
        if (obj.blocks.some(b => b.lines.some(l => ctx.measureText(l).width > objW + 0.01))) continue;
        const titleSize = Math.round(fs * 1.2);
        setFont(ctx, titleSize);
        const titleFits = ctx.measureText('MAP').width <= sideW + 0.01;
        if (!titleFits) continue;
        best = { mapX, mapTop, mapW, mapH, sideX, sideW, side, obj, objX, objW, objTop, objPlace: place, sideLimit, bottomLimit, size: fs, S };
        break;
      }
    }
    chosen = best;
  }
  if (!chosen) {
    // Last resort for impossibly tiny canvases: the 1 px layout, still clamped to the view.
    const fs = 1, mapW = minMapW, mapH = Math.max(1, Math.round(mapW * H / W));
    const sideX = mapX + mapW + padX + gapX, sideW = Math.max(8, right - sideX);
    const side = mapSidebarBlocks(ctx, m, room, district, sideW, fs, S);
    const obj = mapObjectiveBlocks(ctx, goals, mapW, fs, S);
    chosen = { mapX, mapTop, mapW, mapH, sideX, sideW, side, obj, objX: mapX, objW: mapW, objTop: mapTop + mapH + padY + gapY, objPlace: 'under', sideLimit: bottomLimit, bottomLimit, size: fs, S };
  }
  mapPlanCache = { key, plan: chosen };
  return chosen;
}

export function drawMap(screen, world, ui, size, padActive) {
  const ctx = screen.ctx, S = screen.scale, run = world.works, t = world.t;
  ctx.fillStyle = 'rgba(12,13,26,0.96)';
  ctx.fillRect(screen.offX, screen.offY, VIEW_W * S, VIEW_H * S);
  const m = mapModel(run);
  // The 1v1 arena has no objectives (main, PR #88).
  const here = run.roomId && ROOMS[run.roomId];
  const goals = here && here.zone === '1v1' ? [] : objectives(run);
  const L = planMapScreen(ctx, screen, run, size, m, goals);
  size = L.size; // the plan may have shrunk the map type to fit a tiny device canvas (R-PLAY-3)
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
  const iconSize = Math.max(size < 7 ? 2 : 4, Math.round(7 * S));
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
  // The objectives, in the side column under the key or under the map (see planMapScreen),
  // wrapped to their column so they never reach the footer.
  const objX = L.objX;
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

