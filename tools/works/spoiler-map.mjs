// The Unending Works: spoiler map (every room, every item, every gate) and a spoiler-free outline.
//
//   PORT=8081 node tools/serve.mjs &   (only used as a canvas: nothing is loaded from the game)
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/works/spoiler-map.mjs [--scale 6]
//
// Drawn from the game's own data, nothing hand-placed: the tile maps (js/works/room-maps.js MAPS)
// at their world-grid positions (js/works/world/layout.js RECTS, one map pixel block per tile), district
// colours (js/works/view/render.js DISTRICT_TINT), door openings (DOOR_GEOM), shutters / ladders and the
// flag that opens them (rooms.js cond), levers and the flag each sets, the A7-C7 lift and the
// B3-C3 maintenance arch, items (weapons, modules, the Hook), rests, NPCs, lore, bosses.
// Writes dist/works/map/spoiler-map.png, spoiler-map.json (the same facts as data) and
// district-outline.png (no tiles, no items: room outlines and district names only).
import { writeFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, out } from './browser-kit.mjs';
import { MAPS, DOOR_GEOM } from '../../js/works/room-maps.js';
import { ROOMS, ROOM_ORDER } from '../../js/works/rooms.js';
import { RECTS, SHAFT, CW, CH, DISTRICTS, roomBox } from '../../js/works/world/layout.js';
import { DISTRICT_TINT } from '../../js/works/view/render.js';
import { MODULES } from '../../js/works/abilities/modules.js';
import { FOE_OF } from '../../js/works/foes/roles.js';
import { guardCli } from './cli.mjs';

const args = process.argv.slice(2);
// --scale=value reaches the spaced form (D6-3), never silently the default scale.
for (let i = args.length - 1; i >= 0; i--) {
  if (args[i].startsWith('--scale=')) args.splice(i, 1, '--scale', args[i].slice('--scale='.length));
}
const S = +(args[args.indexOf('--scale') + 1] || 6) || 6;
const DIR = out('map');

// ---- data ----
// Every foe glyph comes from FOE_OF (js/works/foes/roles.js): the six base roles and every
// extra kind, plus editor-made foes, so a new foe joins the spoiler map with no edit here.
export const FOE = Object.fromEntries(Object.entries(FOE_OF).map(([g, kind]) => [g, kind.replace(/^wk_/, '')]));
export const GLYPH = { P: 'spawn', r: 'rest', n: 'npc', g: 'gun', m: 'module', k: 'hook', l: 'lever', j: 'lift', u: 'hatch', i: 'lore', S: 'sign', K: 'boss', ...Object.fromEntries(Object.keys(FOE).map(g => [g, 'foe'])) };
const TILE = { '#': 'solid', '%': 'crumble', X: 'cracked', Y: 'reinforced', '=': 'plank', '^': 'spike', v: 'spike', '>': 'spike', '<': 'spike', '~': 'slag', A: 'anchor', G: 'gate', H: 'shutter', ':': 'ladder' };
const GUN = { pistol: 'Pistol', sniper: 'Sniper', machinegun: 'Machine gun', rpg: 'RPG' };
const rooms = ROOM_ORDER.map(id => {
  const def = ROOMS[id], box = roomBox(id), map = MAPS[id], params = def.params || {}, used = {};
  const ents = [], tiles = {};
  map.forEach((line, r) => [...line].forEach((ch, c) => {
    if (TILE[ch]) (tiles[TILE[ch]] ||= []).push([box.ox + c, box.oy + r]);
    const type = GLYPH[ch];
    if (!type || type === 'spawn' || type === 'sign') return;
    const k = used[ch] = (used[ch] || 0) + 1;
    const p = params[ch] ? params[ch][k - 1] : undefined;
    const e = { type, x: box.ox + c + 0.5, y: box.oy + r + 0.5 };
    if (type === 'foe') e.foe = FOE[ch];
    if (type === 'gun') e.label = GUN[p] || p;
    if (type === 'module') e.label = MODULES[p] ? MODULES[p].name : p;
    if (type === 'hook') e.label = 'The Hook';
    if (type === 'npc') e.label = p;
    if (type === 'lever') e.label = p;
    if (type === 'lift' || type === 'hatch') e.to = p && p.to;
    if (type === 'lore') e.label = p;
    if (type === 'boss') e.label = def.boss === 'counterweight' ? 'The Counterweight' : 'The Registrar';
    ents.push(e);
  }));
  return { id, name: def.name, district: def.district, rects: RECTS[id], box, cond: def.cond || {}, boss: def.boss || null, map, ents, tiles };
});
// Levers: which flag they set, and which rooms that flag changes.
const opens = flag => rooms.filter(r => r.cond.H === flag || r.cond[':'] === flag).map(r => r.id);
export const facts = {
  rooms: rooms.map(r => ({ id: r.id, name: r.name, district: r.district, cells: r.rects, tiles: `${r.box.cols}x${r.box.rows}`,
    items: r.ents.filter(e => ['gun', 'module', 'hook'].includes(e.type)).map(e => e.label),
    rest: r.ents.some(e => e.type === 'rest'), npcs: r.ents.filter(e => e.type === 'npc').map(e => e.label),
    levers: r.ents.filter(e => e.type === 'lever').map(e => ({ flag: e.label, opens: e.label === 'lift:C7' ? ['A7', 'C7'] : opens(e.label) })),
    gates: { cracked: (r.tiles.cracked || []).length, reinforced: (r.tiles.reinforced || []).length, shutter: (r.tiles.shutter || []).length ? r.cond.H : null, ladder: (r.tiles.ladder || []).length ? r.cond[':'] : null, arena: (r.tiles.gate || []).length ? r.boss : null, anchors: (r.tiles.anchor || []).length },
    foes: Object.entries(r.ents.filter(e => e.type === 'foe').reduce((a, e) => (a[e.foe] = (a[e.foe] || 0) + 1, a), {})).map(([k, v]) => `${k} x${v}`),
    boss: r.boss })),
  doors: DOOR_GEOM.map(d => ({ a: d.a, b: d.b, shutter: d.shutter })),
  links: [{ kind: 'lift', a: 'A7', b: 'C7', flag: 'lift:C7' }, { kind: 'arch (hatch)', a: 'B3', b: 'C3' }],
};

// ---- drawing (in the page, from the data) ----
function draw({ rooms, doors, shaft, tint, S, CW, CH, W, H, spoiler, districts }) {
  const LEG = spoiler ? 470 : 0, PAD = 24, TOP = 66;
  const cv = document.createElement('canvas');
  cv.width = W * S + PAD * 2 + LEG; cv.height = H * S + PAD + TOP + 20;
  const placed = []; // label boxes already drawn (collision avoidance)
  const g = cv.getContext('2d');
  g.fillStyle = '#0d0f12'; g.fillRect(0, 0, cv.width, cv.height);
  const X = x => PAD + x * S, Y = y => TOP + y * S;
  g.fillStyle = '#e8dcc8'; g.font = 'bold 22px monospace'; g.textBaseline = 'top';
  g.fillText(spoiler ? 'JUMP - The Unending Works: full spoiler map' : 'JUMP - The Unending Works: districts', PAD, 16);
  g.font = '13px monospace'; g.fillStyle = '#8a8478';
  g.fillText(spoiler ? 'every room, item, gate and shortcut (generated from the room data: tools/works/spoiler-map.mjs)' : 'room outlines, ids and doors only: no names, items, gates or bosses (spoiler-free)', PAD, 42);
  const inside = (rects, x, y) => rects.some(([rx, ry, rw, rh]) => x >= rx * CW && x < (rx + rw) * CW && y >= ry * CH && y < (ry + rh) * CH);
  const outline = (rects, color, w) => {
    g.fillStyle = color;
    for (const [rx, ry, rw, rh] of rects) {
      const x0 = rx * CW, y0 = ry * CH, x1 = (rx + rw) * CW, y1 = (ry + rh) * CH;
      for (let x = x0; x < x1; x++) { if (!inside(rects, x, y0 - 1)) g.fillRect(X(x), Y(y0), S, w); if (!inside(rects, x, y1)) g.fillRect(X(x), Y(y1) - w, S, w); }
      for (let y = y0; y < y1; y++) { if (!inside(rects, x0 - 1, y)) g.fillRect(X(x0), Y(y), w, S); if (!inside(rects, x1, y)) g.fillRect(X(x1) - w, Y(y), w, S); }
    }
  };
  // Lift shaft cells.
  for (const [sx, sy, sw, sh] of shaft) { g.fillStyle = '#16191d'; g.fillRect(X(sx * CW), Y(sy * CH), sw * CW * S, sh * CH * S); }
  for (const r of rooms) {
    const T = tint[r.district];
    if (spoiler) {
      for (let row = 0; row < r.box.rows; row++) for (let col = 0; col < r.box.cols; col++) {
        const wx = r.box.ox + col, wy = r.box.oy + row;
        if (!inside(r.rects, wx, wy)) continue;
        const ch = r.map[row][col];
        let c = T.air;
        if (ch === '#' || ch === undefined) c = T.room;
        else if (ch === '%') c = '#6b5a48';
        else if (ch === 'X') c = '#b9a27a';
        else if (ch === 'Y') c = '#d9c040';
        else if ('^v<>'.includes(ch)) c = '#e0445a';
        else if (ch === '~') c = '#ff7a20';
        else if (ch === 'G') c = '#c03030';
        else if (ch === 'H') c = '#d050d0';
        else if (ch === ':') c = '#50c070';
        g.fillStyle = c; g.fillRect(X(wx), Y(wy), S, S);
        if (ch === '=') { g.fillStyle = '#a89070'; g.fillRect(X(wx), Y(wy), S, Math.max(1, S / 3)); }
        if (ch === 'A') { g.fillStyle = '#60e0ff'; g.beginPath(); g.arc(X(wx) + S / 2, Y(wy) + S / 2, S * 0.45, 0, 7); g.fill(); }
      }
    } else {
      g.fillStyle = T.air; for (const [rx, ry, rw, rh] of r.rects) g.fillRect(X(rx * CW), Y(ry * CH), rw * CW * S, rh * CH * S);
    }
    outline(r.rects, T.edge, 2);
  }
  // Doors: a bright bar across the shared wall.
  for (const d of doors) {
    g.fillStyle = spoiler && d.shutter ? '#ff60ff' : '#f4ecd8';
    if (d.orient === 'V') g.fillRect(X(d.line) - 3, Y(d.from), 6, (d.to - d.from + 1) * S);
    else g.fillRect(X(d.from), Y(d.line) - 3, (d.to - d.from + 1) * S, 6);
  }
  const ents = rooms.flatMap(r => r.ents.map(e => ({ ...e, room: r.id })));
  const dashed = (a, b, color, label) => {
    g.save(); g.strokeStyle = color; g.lineWidth = 3; g.setLineDash([8, 6]);
    g.beginPath(); g.moveTo(X(a.x), Y(a.y)); g.lineTo(X(b.x), Y(b.y)); g.stroke(); g.restore();
    if (label) place(label, (X(a.x) + X(b.x)) / 2 + 8, (Y(a.y) + Y(b.y)) / 2, color);
  };
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  // A label near (x, y): the first of several candidate spots that overlaps no earlier label.
  // The same text already placed nearby (a shutter seen from both of its rooms) is drawn once.
  function place(text, x, y, color, size = 12, anchorX = x) {
    g.font = `bold ${size}px monospace`; const w = g.measureText(text).width, h = size + 4;
    if (placed.some(p => p.text === text && Math.abs(p.x - x) < 260 && Math.abs(p.y - y) < 60)) return;
    const cands = [[x, y], [anchorX - 24 - w, y], [x, y - h - 2], [x, y + h + 2], [anchorX - 24 - w, y - h - 2], [anchorX - 24 - w, y + h + 2], [x, y + 2 * (h + 2)], [x, y - 2 * (h + 2)]];
    for (const [cx, cy] of cands) {
      const box = { x: cx - 2, y: cy - size / 2 - 2, w: w + 4, h };
      if (!placed.some(p => hit(p, box))) { placed.push({ ...box, text }); return tag(text, cx, cy, color, size); }
    }
    placed.push({ x: x - 2, y: y - size / 2 - 2, w: w + 4, h, text }); tag(text, x, y, color, size);
  }
  function tag(text, x, y, color = '#f4ecd8', size = 12) {
    g.font = `bold ${size}px monospace`; const w = g.measureText(text).width;
    g.fillStyle = 'rgba(8,9,11,0.82)'; g.fillRect(x - 2, y - size / 2 - 2, w + 4, size + 4);
    g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, x, y);
  }
  if (spoiler) {
    const lift = rooms.filter(r => ['A7', 'C7'].includes(r.id)).map(r => r.ents.find(e => e.type === 'lift'));
    if (lift[0] && lift[1]) dashed(lift[0], lift[1], '#60e0ff', 'LIFT A7-C7 (lever C7: lift:C7)');
    const hatch = rooms.filter(r => ['B3', 'C3'].includes(r.id)).map(r => r.ents.find(e => e.type === 'hatch'));
    if (hatch[0] && hatch[1]) dashed(hatch[0], hatch[1], '#ffd070', 'ARCH B3-C3 (hatches)');
  }
  // Room labels.
  for (const r of rooms) {
    const [rx, ry] = r.rects[0];
    const x = X(rx * CW) + 5, y = Y(ry * CH) + 5;
    g.textBaseline = 'top';
    g.font = 'bold 14px monospace'; const idw = g.measureText(r.id).width;
    g.fillStyle = 'rgba(8,9,11,0.75)'; g.fillRect(x - 2, y - 2, idw + 4, 18);
    g.font = '11px monospace'; placed.push({ x: x - 2, y: y - 2, w: idw + g.measureText(r.name).width + 12, h: 18, text: r.id }); g.font = 'bold 14px monospace';
    g.fillStyle = tint[r.district].name; g.fillText(r.id, x, y);
    if (spoiler) { g.font = '11px monospace'; const nw = g.measureText(r.name).width; g.fillStyle = 'rgba(8,9,11,0.75)'; g.fillRect(x + idw + 4, y, nw + 4, 14); g.fillStyle = '#d8d0c0'; g.fillText(r.name, x + idw + 6, y + 1); }
  }
  if (!spoiler) {
    // District names over each district's centre of mass.
    for (const [d, info] of Object.entries(districts)) {
      const rs = rooms.filter(r => r.district === d).flatMap(r => r.rects);
      let sx = 0, sy = 0, n = 0;
      for (const [rx, ry, rw, rh] of rs) { const a = rw * rh; sx += (rx + rw / 2) * a; sy += (ry + rh / 2) * a; n += a; }
      tag(`${d}: ${info.name.toUpperCase()}`, X(sx / n * CW) - 60, Y(sy / n * CH), tint[d].name, 18);
    }
    return cv.toDataURL('image/png');
  }
  // Icons.
  const icon = (e) => {
    const x = X(e.x), y = Y(e.y), s = Math.max(7, S * 1.4);
    g.lineWidth = 2;
    switch (e.type) {
      case 'gun': case 'module': case 'hook': {
        g.fillStyle = e.type === 'hook' ? '#60e0ff' : e.type === 'gun' ? '#ffd040' : '#c8a0ff';
        g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.fill();
        g.strokeStyle = '#000'; g.stroke(); break;
      }
      case 'rest': g.fillStyle = '#f0b060'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); g.strokeStyle = '#fff3d0'; g.stroke(); break;
      case 'npc': g.fillStyle = '#9fe0a0'; g.beginPath(); g.arc(x, y - s * 0.4, s * 0.5, 0, 7); g.fill(); g.fillRect(x - s * 0.5, y, s, s * 0.8); break;
      case 'lever': g.strokeStyle = '#50ff90'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - s * 0.6, y + s * 0.7); g.lineTo(x + s * 0.6, y - s * 0.7); g.stroke(); g.fillStyle = '#50ff90'; g.fillRect(x - s * 0.8, y + s * 0.5, s * 1.6, 4); break;
      case 'lift': case 'hatch': g.fillStyle = e.type === 'lift' ? '#60e0ff' : '#ffd070'; g.fillRect(x - s, y - s * 0.5, s * 2, s); g.strokeStyle = '#000'; g.strokeRect(x - s, y - s * 0.5, s * 2, s); break;
      case 'lore': g.fillStyle = '#b0c8ff'; g.fillRect(x - s * 0.6, y - s * 0.8, s * 1.2, s * 1.6); break;
      case 'boss': g.fillStyle = '#ff3040'; g.beginPath(); g.arc(x, y, s * 1.8, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); break;
      case 'foe': g.fillStyle = '#ff8090'; g.beginPath(); g.moveTo(x, y - s * 0.6); g.lineTo(x + s * 0.6, y + s * 0.5); g.lineTo(x - s * 0.6, y + s * 0.5); g.closePath(); g.fill(); break;
    }
  };
  for (const e of ents) icon(e);
  // Icons (not foes) are obstacles for the labels.
  for (const e of ents) if (e.type !== 'foe') { const r = e.type === 'boss' ? 2.6 * S : 1.5 * S; placed.push({ x: X(e.x) - r, y: Y(e.y) - r, w: 2 * r, h: 2 * r, text: '' }); }
  // Labels: items, levers, bosses, NPCs (offset right, clamped to the map).
  for (const e of ents) {
    let text = null, color = '#f4ecd8';
    if (e.type === 'gun') { text = e.label; color = '#ffd040'; }
    else if (e.type === 'module') { text = e.label; color = '#c8a0ff'; }
    else if (e.type === 'hook') { text = 'THE HOOK'; color = '#60e0ff'; }
    else if (e.type === 'lever') { text = `lever: ${e.label}`; color = '#50ff90'; }
    else if (e.type === 'boss') { text = e.label.toUpperCase(); color = '#ff6070'; }
    else if (e.type === 'npc') { text = e.label; color = '#9fe0a0'; }
    else if (e.type === 'rest') { text = 'rest'; color = '#f0b060'; }
    if (!text) continue;
    g.font = 'bold 12px monospace';
    let x = X(e.x) + 12, w = g.measureText(text).width;
    if (x + w > X(W) - 4) x = X(e.x) - 12 - w;
    place(text, x, Y(e.y) + (e.type === 'boss' ? 18 : 0), color, 12, X(e.x));
  }
  // Gate annotations: shutters and ladders (with their flag), reinforced and cracked walls, arena gates.
  for (const r of rooms) {
    const groups = [['shutter', `shutter ${r.cond.H}`, '#ff80ff'], ['ladder', `ladder ${r.cond[':']}`, '#70e090'], ['reinforced', 'RPG wall', '#e8d060'], ['gate', 'arena gate', '#ff6060']];
    for (const [k, text, color] of groups) {
      const t = r.tiles[k]; if (!t || !t.length) continue;
      const xs = t.map(p => p[0]), ys = t.map(p => p[1]);
      const cx = (Math.min(...xs) + Math.max(...xs) + 1) / 2, cy = Math.max(...ys) + 1;
      g.font = 'bold 11px monospace';
      place(text, Math.min(X(cx) - 10, X(r.box.ox + r.box.cols) - g.measureText(text).width - 8), Y(cy) + 8, color, 11, X(cx));
    }
  }
  // Legend.
  const lx = PAD + W * S + 28; let ly = TOP;
  g.textBaseline = 'middle';
  const row = (draw, text, sub) => {
    draw(lx + 12, ly + 10);
    g.font = '13px monospace'; g.fillStyle = '#e8dcc8'; g.fillText(text, lx + 34, ly + 10);
    if (sub) { g.font = '11px monospace'; g.fillStyle = '#8a8478'; g.fillText(sub, lx + 34, ly + 25); ly += 14; }
    ly += 26;
  };
  const sw = c => (x, y) => { g.fillStyle = c; g.fillRect(x - 8, y - 8, 16, 16); };
  g.font = 'bold 15px monospace'; g.fillStyle = '#e8dcc8'; g.fillText('DISTRICTS', lx, ly + 8); ly += 26;
  for (const [d, info] of Object.entries(districts)) row(sw(tint[d].air), `${d}: ${info.name}`, info.motto);
  ly += 6; g.font = 'bold 15px monospace'; g.fillStyle = '#e8dcc8'; g.fillText('TILES', lx, ly + 8); ly += 26;
  row(sw('#e0445a'), 'spikes (hazard return)'); row(sw('#ff7a20'), 'slag (hazard return)');
  row(sw('#b9a27a'), 'cracked wall: any attack'); row(sw('#e8d060'), 'reinforced wall: the RPG');
  row(sw('#6b5a48'), 'crumbling floor'); row(sw('#d050d0'), 'shutter: lever flag opens it');
  row(sw('#50c070'), 'ladder rungs: lowered by a lever'); row(sw('#c03030'), 'arena gate: shut while a boss lives');
  row((x, y) => { g.fillStyle = '#60e0ff'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }, 'Hook anchor');
  row((x, y) => { g.fillStyle = '#f4ecd8'; g.fillRect(x - 3, y - 9, 6, 18); }, 'door', 'magenta: behind a shutter');
  ly += 6; g.font = 'bold 15px monospace'; g.fillStyle = '#e8dcc8'; g.fillText('MARKERS', lx, ly + 8); ly += 26;
  for (const [type, text, sub] of [['gun', 'weapon'], ['module', 'module'], ['hook', 'the Hook (C3)'], ['rest', 'rest (respawn point)'], ['npc', 'NPC'], ['lever', 'lever (sets a flag)'], ['lift', 'lift (A7 <-> C7)'], ['hatch', 'arch hatch (B3 <-> C3)'], ['lore', 'lore plate'], ['foe', 'foe'], ['boss', 'boss']]) {
    row((x, y) => icon({ type, x: (x - PAD) / S, y: (y - TOP) / S }), text, sub);
  }
  ly += 6; g.font = 'bold 15px monospace'; g.fillStyle = '#e8dcc8'; g.fillText('SHORTCUTS', lx, ly + 8); ly += 24;
  g.font = '12px monospace'; g.fillStyle = '#c8c0b0';
  for (const t of ['ladder:A2  lever B5 lowers the A2 ladder', 'shutter:B1  lever B8 opens B8 <-> B1', 'ladder:C1  lever C4 lowers the C1 ladder', 'shutter:C2  lever C7 opens C7 <-> C2', 'lift:C7     lever C7 runs the A7 lift']) { g.fillText(t, lx, ly + 8); ly += 18; }
  return cv.toDataURL('image/png');
}

// The drawing run itself, only when executed as the tool (tests import the data tables above).
// Real paths on both sides: a symlink or an encoded path must still run (D3-1).
const isMain = (() => {
  try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) {
  guardCli('spoiler-map', fileURLToPath(new URL('../..', import.meta.url)));
  // Unknown flags and stray positionals are a usage error before any browser launch (D6-3).
  let scaleSeen = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--scale') {
      if (scaleSeen) {
        console.error('spoiler-map: --scale given more than once (usage: spoiler-map [--scale n])');
        process.exit(2);
      }
      scaleSeen = true;
      i++; continue;
    }
    console.error(`spoiler-map: unknown option "${a}" (usage: spoiler-map [--scale n])`);
    process.exit(2);
  }
  // --scale -3 used to reach the canvas and fail there with an IndexSizeError stack (D3-11).
  const scaleAt = args.indexOf('--scale');
  if (scaleAt >= 0) {
    const raw = args[scaleAt + 1];
    if (raw === undefined || !Number.isFinite(+raw) || +raw <= 0 || +raw > 50) {
      console.error(`spoiler-map: --scale needs a number bigger than 0 and at most 50 (got ${JSON.stringify(raw ?? 'no value')})`);
      process.exit(1);
    }
  }
  const C = await chromium();
  const browser = await C.launch();
  const page = await (await browser.newContext({ viewport: { width: 800, height: 600 } })).newPage();
  await page.setContent('<!doctype html><title>map</title>');
  const W = Math.max(...Object.values(RECTS).flat().map(r => r[0] + r[2])) * CW, H = Math.max(...Object.values(RECTS).flat().map(r => r[1] + r[3])) * CH;
  const base = { rooms, doors: DOOR_GEOM, shaft: SHAFT, tint: DISTRICT_TINT, S, CW, CH, W, H, districts: DISTRICTS };
  const files = [['spoiler-map.png', true], ['district-outline.png', false]];
  for (const [name, spoiler] of files) {
    const url = await page.evaluate(draw, { ...base, spoiler });
    writeFileSync(join(DIR, name), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    console.log(`wrote ${join(DIR, name)}`);
  }
  writeFileSync(join(DIR, 'spoiler-map.json'), JSON.stringify(facts, null, 1));
  console.log(`wrote ${join(DIR, 'spoiler-map.json')}`);
  await browser.close();
}
