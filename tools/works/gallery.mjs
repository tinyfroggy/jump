// The Unending Works: composed screenshots of every room and every menu / UI state, and the offline
// gallery page that shows them with the clips and the spoiler map.
//
//   PORT=8081 node tools/serve.mjs &
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/works/gallery.mjs [--only rooms,menus,play] [--html-only]
//
// Everything is drawn by the real game in headless Chromium (1440x810: integer scale 3, no letterbox),
// one fresh browser context per group (nothing is seeded or cleared outside it).
// - Rooms: every camera cell of every room (one cell = one 30x17-tile view). The hero is placed on a
//   safe floor tile in the cell, chosen from the tile map (clear headroom, away from pickups, foes,
//   hazards and doorways, near the cell's point of interest); a few steps run so foes and props
//   animate; the camera is pinned to frame the cell; the room-name banner is cleared. Developer room
//   entry (a dev run: never touches a save). The primary cell of each room (its items, NPC, rest,
//   boss or lever) is the room's headline shot; the others follow it.
// - Menus: real key presses (title, New Game, the awakening scene, pause, Continue, the New Game
//   confirmation, Training), the M4 options screens through JUMP.m4.scene (Settings, Controls,
//   Credits). Rest and dialog: the hero stands at the bench / NPC and presses the real interact key.
//   The two map screens use a visited set prepared by this tool (said in their captions).
// - Gameplay states (death fade, hazard return, the Hook, boss fights mid-attack, victory,
//   completion): the scripted-input clip recordings (tools/works/clip-scripts.mjs) replayed
//   step-exact in the page and stopped at chosen steps; the boss steps are picked from a per-step
//   probe of the Node run (most enemy projectiles in flight, per phase).
// Writes dist/works/gallery/img/**.png, shots.json and index.html (relative paths only; spoiler
// sections, the B and C districts, the bosses and the ending, are collapsed and load on open).
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, openPage, ready, BASE, DIST, out, ROOT } from './browser-kit.mjs';
import { guardCli } from './cli.mjs';

guardCli('gallery', ROOT);
import { recordWorks, installWorksReplay, ACTIONS } from './replay.mjs';
import { CLIPS } from './clip-scripts.mjs';
import { MAPS, DOOR_TABLE } from '../../js/works/room-maps.js';
import { ROOMS, ROOM_ORDER } from '../../js/works/rooms.js';
import { RECTS, CW, CH, roomBox, DISTRICTS } from '../../js/works/world/layout.js';

const args = process.argv.slice(2);
// --only=value reaches the spaced form (D5-14), never silently all groups.
for (let i = args.length - 1; i >= 0; i--) {
  const a = args[i];
  if (a.startsWith('--only=')) args.splice(i, 1, '--only', a.slice('--only='.length));
}
const opt = k => { const i = args.indexOf(`--${k}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
// Unknown flags and stray positionals are a usage error before any browser
// launch (D6-3 sibling).
let onlySeen = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--only') {
    if (onlySeen) {
      console.error('gallery: --only given more than once (usage: gallery [--only rooms,menus,play] [--html-only])');
      process.exit(2);
    }
    onlySeen = true;
    i++; continue;
  }
  if (a === '--html-only') continue;
  console.error(`gallery: unknown option "${a}" (usage: gallery [--only rooms,menus,play] [--html-only])`);
  process.exit(2);
}
// A valueless --only used to become the group "true": nothing matched, zero
// shots were taken and the run still succeeded (D4-12).
if (opt('only') === true) { console.error('gallery: --only needs a value (for example --only rooms,menus,play)'); process.exit(1); }
const ONLY = opt('only') ? String(opt('only')).split(',').map(s => s.trim()).filter(Boolean) : ['rooms', 'menus', 'play'];
// An empty selection (`--only ,`) shot nothing and exited 0 (D5-10).
if (opt('only') !== null && opt('only') !== true && !ONLY.length) {
  console.error('gallery: --only needs at least one group (rooms, menus, play)');
  process.exit(1);
}
for (const g of ONLY) if (!['rooms', 'menus', 'play'].includes(g)) {
  console.error(`gallery: --only "${g}" is not a group (groups: rooms, menus, play)`);
  process.exit(1);
}
const GAL = out('gallery'), IMG = join(GAL, 'img');
const VIEW = { width: 1440, height: 810 };
const T = 16;
const shotsPath = join(GAL, 'shots.json');
let shots = [];
if (existsSync(shotsPath)) {
  try { shots = JSON.parse(readFileSync(shotsPath, 'utf8')).shots.filter(s => !ONLY.includes(s.group)); }
  catch (e) { console.error(`gallery: dist/works/gallery/shots.json is not valid JSON (${e.message}); fix it or delete it and re-run`); process.exit(1); }
}
const problems = [];
const save = (group, file, buf, meta) => {
  const p = join(IMG, file);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, buf);
  shots.push({ group, file: `img/${file}`, ...meta });
  console.log(`  ${file}`);
};
const grab = async page => {
  const url = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
};
const step = (page, n) => page.evaluate(n => window.JUMP.advance(n), n);
const press = async (page, key, steps = 3) => { await page.keyboard.down(key); await step(page, 2); await page.keyboard.up(key); await step(page, steps); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const spoilerOf = id => id[0] !== 'A';

const C = await chromium();
const browser = await C.launch({ headless: true });

// ------------------------------------------------------------------------------------------------
// Rooms
// ------------------------------------------------------------------------------------------------
const SOLID = new Set(['#', 'X', 'Y', 'H', 'G']);
const FLOOR = new Set(['#', '=', 'X', 'Y']);
const HAZ = new Set(['^', 'v', '>', '<', '~']);
const ITEM = new Set(['g', 'm', 'k', 'i']);
const FOE = new Set(['c', 'e', 'a', 'p', 't', 'q']);
const INTEREST = { K: 6, g: 3, m: 3, k: 3, n: 3, r: 3, l: 2, j: 2, u: 2, i: 1 };

function cellsOf(id) {
  const box = roomBox(id), cells = [];
  for (const [rx, ry, rw, rh] of RECTS[id]) for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) cells.push({ cx: (x - box.x) * CW, cy: (y - box.y) * CH, gx: x, gy: y });
  return cells;
}
// A standing spot (feet on the top of floor row r, column c) in the cell, and the cell's interest.
function composeCell(id, cell) {
  const map = MAPS[id], rows = map.length, cols = map[0].length;
  const at = (c, r) => (r < 0 || r >= rows || c < 0 || c >= cols ? '#' : map[r][c]);
  const ents = [];
  for (let r = cell.cy; r < cell.cy + CH; r++) for (let c = cell.cx; c < cell.cx + CW; c++) { const ch = at(c, r); if (INTEREST[ch] || FOE.has(ch)) ents.push({ ch, c, r }); }
  const interest = ents.reduce((s, e) => s + (INTEREST[e.ch] || 0.3), 0);
  const focus = ents.filter(e => INTEREST[e.ch]).sort((a, b) => INTEREST[b.ch] - INTEREST[a.ch])[0];
  const target = focus ? { c: focus.c + (focus.c < cell.cx + CW / 2 ? 3 : -3), r: focus.r + 1 } : { c: cell.cx + CW / 2, r: cell.cy + CH - 3 };
  const doors = DOOR_TABLE[id] || [];
  const nearDoor = (c, r) => doors.some(d => (d.side === 'L' || d.side === 'R') ? Math.abs(c - d.wall) <= 2 && r >= d.a - 1 && r <= d.b + 2 : Math.abs(r - d.wall) <= 3 && c >= d.a - 1 && c <= d.b + 1);
  let best = null;
  for (let r = cell.cy + 3; r < cell.cy + CH; r++) for (let c = cell.cx + 2; c < cell.cx + CW - 2; c++) {
    if (!FLOOR.has(at(c, r))) continue;
    const clear = [1, 2, 3].every(k => { const ch = at(c, r - k); return !SOLID.has(ch) && !HAZ.has(ch) && ch !== '%' && ch !== '=' && ch !== 'A' && ch !== ':'; })
      && !SOLID.has(at(c - 1, r - 1)) && !SOLID.has(at(c + 1, r - 1));
    if (!clear || nearDoor(c, r - 1)) continue;
    let bad = false;
    for (let dr = -3; dr <= 2 && !bad; dr++) for (let dc = -2; dc <= 2; dc++) { const ch = at(c + dc, r + dr); if (HAZ.has(ch) && Math.abs(dc) <= 1) bad = true; if (ITEM.has(ch) && Math.abs(dc) <= 1 && dr < 0) bad = true; }
    for (const e of ents) if (FOE.has(e.ch) && Math.abs(e.c - c) < 6 && Math.abs(e.r - r) < 6) bad = true;
    if (bad) continue;
    const score = Math.abs(c - target.c) + 0.5 * Math.abs(r - target.r);
    if (!best || score < best.score) best = { c, r, score };
  }
  return { ...cell, interest, focus: focus && focus.ch, spot: best };
}

async function captureRooms() {
  console.log('rooms');
  const P = await openPage(browser, { viewport: VIEW, legacy: {} });
  const { page } = P;
  await page.goto(`${BASE}?works=new&noscene&room=A1`);
  await ready(page, 'window.JUMP && window.JUMP.world && window.JUMP.world.works');
  await page.evaluate(() => { window.JUMP.manual = true; });
  for (const id of ROOM_ORDER) {
    const cells = cellsOf(id).map(c => composeCell(id, c));
    const primary = cells.reduce((a, b) => (b.interest > a.interest ? b : a), cells[0]);
    const order = [primary, ...cells.filter(c => c !== primary)];
    for (const [k, cell] of order.entries()) {
      if (!cell.spot) problems.push(`${id} cell ${cell.gx},${cell.gy}: no safe standing spot found (hero left at the entry)`);
      const r = await page.evaluate(async ({ id, cell, k }) => {
        const J = window.JUMP, w = J.world, p = w.player;
        if (k === 0) J.works.enter(id);
        const run = w.works;
        if (cell.spot) {
          p.x = cell.spot.c * 16 + 8 - p.w / 2; p.y = cell.spot.r * 16 - p.h; p.vx = 0; p.vy = 0;
          p.facing = cell.spot.c < cell.cx + 15 ? 1 : -1;
        }
        J.advance(k === 0 ? 40 : 20);
        run.banner = null;
        // Frame the cell (clamped to the room, as the game's own camera is). A boss arena's main
        // shot is framed on the boss instead (its point: Counterweight bx/by, Registrar cx/cy), so the
        // boss is whole in the shot rather than cut by a cell edge.
        const L = w.level, vw = J.screen.view.width, vh = J.screen.view.height;
        const st = run.boss && run.boss.st, bossAt = st && k === 0 ? { x: st.bx ?? st.cx, y: st.by ?? st.cy } : null;
        const fx = bossAt ? bossAt.x - vw / 2 : cell.cx * 16 + (480 - vw) / 2, fy = bossAt ? bossAt.y - vh * 0.45 : cell.cy * 16 + (272 - vh) / 2;
        w.cam.x = Math.max(0, Math.min(L.width - vw, fx));
        w.cam.y = Math.max(0, Math.min(L.height - vh, fy));
        J.renderView();
        return { boss: !!bossAt, bossActive: !!(st && st.active), room: run.roomId, hp: run.hp, fade: run.fade && run.fade.kind, ui: run.ui && run.ui.kind, grounded: p.grounded, col: +((p.x + p.w / 2) / 16).toFixed(1), feet: +((p.y + p.h) / 16).toFixed(1) };
      }, { id, cell, k });
      if (r.room !== id || r.fade || r.ui) problems.push(`${id} cell ${cell.gx},${cell.gy}: state after placement room=${r.room} fade=${r.fade} ui=${r.ui}`);
      if (cell.spot && !r.grounded) problems.push(`${id} cell ${cell.gx},${cell.gy}: hero not grounded after placement (feet ${r.feet})`);
      const name = ROOMS[id].name;
      save('rooms', `rooms/${id}-${k === 0 ? 'main' : `cell${k}`}.png`, await grab(page), {
        room: id, district: id[0], primary: k === 0, spoiler: spoilerOf(id),
        title: `${id} ${name}${k === 0 ? '' : ` (cell ${k + 1}/${order.length})`}`,
        caption: `${DISTRICTS[id[0]].name}; ${r.boss ? 'framed on the boss' : `world cell ${cell.gx},${cell.gy}`}${cell.spot ? `; hero at col ${r.col}, feet row ${r.feet}` : ''}${r.bossActive ? '; the boss wakes as the hero steps into the arena (its bar shows)' : ''}`,
      });
      // Re-enter between cells so every cell starts from the same room state.
      if (k < order.length - 1) await page.evaluate(id => window.JUMP.works.enter(id), id);
    }
  }
  if (P.errors.length) problems.push(`rooms page errors: ${P.errors.join(' | ')}`);
  await P.ctx.close();
}

// ------------------------------------------------------------------------------------------------
// Menus and UI
// ------------------------------------------------------------------------------------------------
const label = (page) => page.evaluate(() => ({ labels: window.JUMP.menuLabels(), cursor: window.JUMP.menu.cursor, screen: window.JUMP.menu.screen, open: window.JUMP.menu.open }));
async function pick(page, want) {
  const { labels, cursor } = await label(page);
  const i = labels.indexOf(want);
  if (i < 0) throw new Error(`menu has no "${want}": ${labels.join(', ')}`);
  const n = labels.length, down = (i - cursor + n) % n;
  for (let k = 0; k < (down <= n - down ? down : n - down); k++) await press(page, down <= n - down ? 'ArrowDown' : 'ArrowUp', 1);
}
// The title is animated against the clock: JUMP.homeT pins it so shots are repeatable.
async function titleShot(page, file, title, caption, extra = {}) {
  await page.evaluate(() => { window.JUMP.homeT = 6.5; window.JUMP.renderView(); });
  save('menus', file, await grab(page), { title, caption, spoiler: false, ...extra });
}
// A scene page fades in over 0.6 s counted from the first frame that draws it (render.js pageAge);
// in manual mode nothing draws on its own, so draw once, let the fade run, then shoot.
const settleScene = page => page.evaluate(() => { window.JUMP.renderView(); window.JUMP.advance(100); });
// Works UI + pause-menu state, for sequencing by state instead of by fixed press counts (D6-1).
const worksState = page => page.evaluate(async () => {
  const run = window.JUMP.world.works, ui = run && run.ui;
  let done = true;
  if (ui && (ui.kind === 'scene' || ui.kind === 'dialog')) { const m = await import('/js/works/run.js'); done = m.typeDone(ui); }
  return { kind: ui && ui.kind, page: ui && ui.page, done, menuOpen: window.JUMP.menu.open, screen: window.JUMP.menu.screen };
});
// A press while the typewriter is still typing only shows the whole page; the
// press after that pages on. Finish the current page's text, never paging past it.
const finishTyping = async page => {
  for (let i = 0; i < 4; i++) { const s = await worksState(page); if (!s.kind || s.done) return s; await press(page, 'Enter', 6); }
  return worksState(page);
};
// Press until no Works UI is open (finish typing counts as one of the presses).
const closeWorksUi = async page => {
  for (let i = 0; i < 6; i++) { const s = await worksState(page); if (!s.kind) return s; await press(page, 'Enter', 6); }
  return worksState(page);
};
const inGame = async (page, file, title, caption, extra = {}) => { await page.evaluate(() => window.JUMP.renderView()); save('menus', file, await grab(page), { title, caption, spoiler: false, ...extra }); };

// Hero next to an entity of the current room (entity glyph), facing it.
async function standBy(page, glyph, dx = -1) {
  return page.evaluate(async ({ glyph, dx }) => {
    const J = window.JUMP, w = J.world, p = w.player, run = w.works;
    const m = await import('/js/works/run.js');
    const info = m.parseRoom(run.roomId);
    const type = { r: 'rest', n: 'npc' }[glyph];
    const e = info.ents.find(x => x.type === type);
    p.x = e.x + dx * 12 - p.w / 2; p.y = e.bottom - p.h; p.vx = p.vy = 0; p.facing = dx < 0 ? 1 : -1;
    J.advance(30);
    run.banner = null;
    return { x: e.x, bottom: e.bottom };
  }, { glyph, dx });
}

async function captureMenus() {
  console.log('menus');
  // 1. A fresh profile: title, New Game, the awakening scene, the first room, pause, map.
  {
    const P = await openPage(browser, { viewport: VIEW });
    const { page } = P;
    await page.goto(BASE);
    await ready(page, 'window.JUMP && window.JUMP.menu && window.JUMP.menu.open');
    await page.evaluate(() => { window.JUMP.manual = true; });
    await step(page, 2);
    await titleShot(page, 'menus/01-title.png', 'Title (no save)', 'First start: New Game, Training, Settings, Credits');
    await pick(page, 'New Game'); await press(page, 'Enter', 30); // a Works screen ignores input for its first 0.12 s
    await settleScene(page);
    await finishTyping(page); // page 1 fully shown (the opening Enter only opened the scene)
    await inGame(page, 'menus/10-scene-awakening-1.png', 'Scene: Awakening, page 1', 'New Game opens the awakening scene (Enter / A pages it)');
    await press(page, 'Enter', 30); // page 1 is fully shown, so this pages on
    await settleScene(page);
    await finishTyping(page);
    await inGame(page, 'menus/11-scene-awakening-2.png', 'Scene: Awakening, page 2', 'Second and last page');
    // The last page's Enter first finishes its text; press until the scene is really closed
    // (a fixed one Enter left it open, so the district shot was the scene and Escape closed
    // the scene instead of opening pause — D6-1).
    const closed = await closeWorksUi(page);
    if (closed.kind) throw new Error(`gallery: awakening scene did not close (ui ${closed.kind} page ${closed.page})`);
    await step(page, 80);
    await inGame(page, 'menus/12-district-card.png', 'District card: The Intake', 'Entering a district for the first time: its card over the first room');
    await step(page, 400);
    // Escape opens pause only when no Works UI is active (js/main.js): confirm it opened
    // before shooting/picking, retrying the press if a UI screen took the first one (D6-1).
    for (let i = 0; i < 3; i++) { const s = await worksState(page); if (s.menuOpen && s.screen === 'main') break; await press(page, 'Escape', 4); }
    const paused = await worksState(page);
    if (!paused.menuOpen || paused.screen !== 'main') throw new Error(`gallery: pause menu did not open (menu open=${paused.menuOpen} screen=${paused.screen} ui=${paused.kind})`);
    await inGame(page, 'menus/20-pause.png', 'Pause menu', 'Esc / Start in play');
    await pick(page, 'Map'); await press(page, 'Enter', 6);
    await inGame(page, 'menus/21-map-first-room.png', 'Map: first room', 'The map after waking: one room, its unexplored exit');
    await press(page, 'Escape', 4);
    if (P.errors.length) problems.push(`menus (fresh) page errors: ${P.errors.join(' | ')}`);
    // 2. Same profile, reloaded: the save made by the awakening scene shows Continue.
    await page.reload();
    await ready(page, 'window.JUMP && window.JUMP.menu && window.JUMP.menu.open');
    await page.evaluate(() => { window.JUMP.manual = true; });
    await step(page, 2);
    await titleShot(page, 'menus/02-title-continue.png', 'Title (with a save)', 'Continue first, with the save summary');
    await pick(page, 'New Game'); await press(page, 'Enter', 4);
    await titleShot(page, 'menus/03-new-game-confirm.png', 'New Game confirmation', 'Starting over asks first; the cursor rests on No');
    await press(page, 'Escape', 4);
    await pick(page, 'Training'); await press(page, 'Enter', 4);
    await titleShot(page, 'menus/04-training.png', 'Training', 'The earlier modes: Tutorial, Sandbox (the M3 chapter and more)');
    for (const [id, file, title] of [['settings', '05-settings', 'Settings'], ['controls', '06-controls', 'Settings: Controls'], ['credits', '07-credits', 'Credits']]) {
      await page.evaluate(id => window.JUMP.m4.scene(id), id);
      await step(page, 2);
      await titleShot(page, `menus/${file}.png`, title, `Opened through the title (${id})`);
    }
    if (P.errors.length) problems.push(`menus (continue) page errors: ${P.errors.join(' | ')}`);
    await P.ctx.close();
  }
  // 3. Rest, modules, dialog: developer entry into A4 (Keeper's Alcove), real interact presses.
  {
    const P = await openPage(browser, { viewport: VIEW, legacy: {} });
    const { page } = P;
    await page.goto(`${BASE}?works=new&noscene&room=A4`);
    await ready(page, 'window.JUMP && window.JUMP.world && window.JUMP.world.works');
    await page.evaluate(() => { window.JUMP.manual = true; const r = window.JUMP.world.works; for (const m of ['ring', 'sense']) r.modules.add(m); });
    await step(page, 30);
    await standBy(page, 'n', -1);
    await press(page, 's', 30);
    await inGame(page, 'menus/30-dialog.png', 'Dialog: the Keeper', 'Talking to an NPC (S / Down / D-pad down)', { room: 'A4' });
    for (let i = 0; i < 8 && await page.evaluate(() => !!window.JUMP.world.works.ui); i++) await press(page, 'Enter', 20);
    await standBy(page, 'r', 1);
    await press(page, 's', 30);
    await inGame(page, 'menus/31-rest.png', 'Rest menu', 'Resting: HP refilled, the respawn point set; modules fitted here (two found, for the shot)', { room: 'A4' });
    // Into the module rows (the first fittable row), then back out.
    await press(page, 'ArrowDown', 3);
    await inGame(page, 'menus/32-rest-modules.png', 'Rest menu: modules', 'Choosing a module to fit (capacity shown)', { room: 'A4' });
    await press(page, 'Escape', 6);
    if (P.errors.length) problems.push(`rest/dialog page errors: ${P.errors.join(' | ')}`);
    await P.ctx.close();
  }
  // 4. Map screens: partial (the Intake and the first rooms beyond) and full (everything, every
  //    shortcut open). The visited set is prepared by this tool on a developer run.
  {
    const P = await openPage(browser, { viewport: VIEW, legacy: {} });
    const { page } = P;
    await page.goto(`${BASE}?works=new&noscene&room=A4`);
    await ready(page, 'window.JUMP && window.JUMP.world && window.JUMP.world.works');
    await page.evaluate(() => { window.JUMP.manual = true; });
    await step(page, 30);
    for (const [file, rooms, flags, title, caption, spoiler] of [
      ['menus/22-map-partial.png', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'C1', 'B5'], ['met:keeper'], 'Map: partway', 'The Intake explored, two rooms beyond it; unexplored exits marked. Visited set prepared by the capture tool', false],
      ['menus/23-map-full.png', Object.keys(ROOMS), ['met:keeper', 'met:attendant', 'met:technician', 'met:conduit', 'shutter:B1', 'shutter:C2', 'ladder:A2', 'ladder:C1', 'lift:C7', 'boss:counterweight'], 'Map: complete', 'Every room visited, every shortcut open (the Registrar still marked). Visited set prepared by the capture tool', true],
    ]) {
      await page.evaluate(async ({ rooms, flags }) => {
        const J = window.JUMP, run = J.world.works, m = await import('/js/works/run.js');
        run.ui = null;
        run.visited = new Set(rooms); for (const f of flags) run.flags.add(f);
        run.rests = new Set(); run.seenExits = new Set();
        for (const id of rooms) {
          const info = m.parseRoom(id);
          for (const e of info.ents) if (e.type === 'rest') run.rests.add(e.id);
          for (const to of Object.keys(info.links || {})) run.seenExits.add(`${id}>${to}`);
        }
        J.works.openUi({ kind: 'map' });
        J.advance(4);
      }, { rooms, flags });
      await inGame(page, file, title, caption, { spoiler });
    }
    if (P.errors.length) problems.push(`map page errors: ${P.errors.join(' | ')}`);
    await P.ctx.close();
  }
}

// ------------------------------------------------------------------------------------------------
// Gameplay states from replayed recordings
// ------------------------------------------------------------------------------------------------
async function replayStills(clip, stops, probe) {
  const spec = CLIPS[clip];
  const R = recordWorks({ name: clip, start: spec.start, script: spec.script, tail: spec.tail ?? 60, probe });
  const P = await openPage(browser, { viewport: VIEW, legacy: {} });
  const { page } = P;
  await page.goto(`${BASE}?works=new&noscene`);
  await ready(page, 'window.JUMP && window.JUMP.world && window.JUMP.world.works');
  await page.evaluate(() => { window.JUMP.manual = true; });
  await page.evaluate(installWorksReplay, { rec: R.rec, actions: ACTIONS, start: R.start, seed: R.seed, switchMode: R.switchMode });
  let at = 0; // steps run so far (step 0 is the replay's own start)
  for (const s of [...stops].sort((a, b) => a.step - b.step)) {
    const want = Math.min(s.step + 1, R.steps + 1);
    if (want > at) { await step(page, want - at); at = want; }
    if (s.before) await page.evaluate(s.before);
    await page.evaluate(() => window.JUMP.renderView());
    save('play', s.file, await grab(page), { title: s.title, caption: `${s.caption} (scripted input: ${clip}, step ${s.step})`, spoiler: !!s.spoiler, clip, step: s.step });
  }
  if (P.errors.length) problems.push(`${clip} stills page errors: ${P.errors.join(' | ')}`);
  return { R, P, page, at };
}
const markStep = (clip, type, n = 1) => {
  const j = JSON.parse(readFileSync(join(DIST, 'clips', `${clip}.json`), 'utf8'));
  return j.marks.filter(m => m.type === type)[n - 1].step;
};
// The boss probe: per step, enemy projectiles in flight and the boss state.
function bossProbe() {
  const rows = [];
  return { rows, fn: (world, s) => {
    const B = world.works.boss, st = B && B.st, p = world.player;
    // The boss's own point (Counterweight body bx/by, Registrar cx/cy) near the hero, so it shares
    // the frame: the camera follows the hero (view 480x270; a margin for the body's size).
    const bx = st ? st.bx ?? st.cx : 0, by = st ? st.by ?? st.cy : 0;
    const near = !!st && Math.abs(bx - (p.x + p.w / 2)) < 190 && Math.abs(by - (p.y + p.h / 2)) < 105;
    rows.push({ s, n: world.hostiles.filter(o => !o.dead && o.owner !== 'player').length, near, state: st && st.state, t: st && st.t, phase: st && st.phase, hp: world.works.hp });
  } };
}
// Most projectiles in flight inside [a, b), away from the phase edges, not while the boss rests.
function busiest(rows, a, b) {
  const pool = rows.filter(r => r.s >= a + 240 && r.s < b - 240 && !['rest', 'intro', 'transition', 'recover', 'dormant'].includes(r.state));
  if (!pool.length) return Math.round((a + b) / 2);
  // The boss in frame first, then the most projectiles in flight.
  const score = r => (r.near ? 1000 : 0) + r.n;
  return pool.reduce((x, y) => (score(y) > score(x) ? y : x), pool[0]).s;
}

// Caption for a busiest() step: says whether the boss shares the frame at that step.
const bossCap = (rows, s, phase) => {
  const r = rows.find(x => x.s === s);
  return r && r.near ? `Boss in frame, most projectiles in flight in phase ${phase}`
    : `Most projectiles in flight in phase ${phase}; the boss is outside the hero-following view at every usable step of this phase (see composition notes)`;
};
async function capturePlay() {
  console.log('play');
  const hz = markStep('a8-hazard-return', 'fade:hazard');
  await (await replayStills('a8-hazard-return', [
    { step: hz + 12, file: 'play/40-hazard-return.png', title: 'Hazard return', caption: 'A fall onto the spike bed: a short freeze, then back on the last stable foothold, no HP lost' },
  ])).P.ctx.close();
  const d = markStep('a4-death-rest', 'death');
  await (await replayStills('a4-death-rest', [
    { step: d - 4, file: 'play/41-last-hit.png', title: 'The last hit', caption: 'Third hit from the eye in A3' },
    { step: d + 30, file: 'play/42-death-fade.png', title: 'Death fade', caption: 'Death: the fade, then the last rest' },
    { step: markStep('a4-death-rest', 'woke') + 20, file: 'play/43-woke-at-rest.png', title: 'Back at the rest', caption: 'Woken at the A4 rest with full HP' },
  ])).P.ctx.close();
  await (await replayStills('a5-pistol', [
    { step: markStep('a5-pistol', 'pickup') + 60, file: 'play/44-pistol-found.png', title: 'Pistol found', caption: 'A5: the pistol and its tip' },
    { step: markStep('a5-pistol', 'climb') + 14, file: 'play/45-pistol-climb.png', title: 'Pistol climb', caption: 'Shooting straight down mid-jump to climb' },
  ])).P.ctx.close();
  await (await replayStills('c3-hook', [
    { step: markStep('c3-hook', 'pickup') + 60, file: 'play/50-hook-found.png', title: 'The Hook', caption: 'C3: the Hook taken from its cradle', spoiler: true },
    { step: markStep('c3-hook', 'hook_latch', 2) + 8, file: 'play/51-hook-latch.png', title: 'Hook latch over the spike pit', caption: 'Latched to the far anchor, pulled across', spoiler: true },
  ])).P.ctx.close();
  // Bosses.
  {
    const pr = bossProbe();
    const c = JSON.parse(readFileSync(join(DIST, 'clips', 'b6-counterweight.json'), 'utf8'));
    const ph = c.marks.filter(m => m.type === 'boss_phase').map(m => m.step), st0 = c.marks.find(m => m.type === 'boss_start').step, end = c.marks.find(m => m.type === 'boss_defeated').step;
    // First pass records the probe only; the stills come from a second replay with the chosen steps.
    recordWorks({ name: 'b6', start: CLIPS['b6-counterweight'].start, script: CLIPS['b6-counterweight'].script, tail: 60, probe: pr.fn });
    const s1 = busiest(pr.rows, st0, ph[0]), s2 = busiest(pr.rows, ph[0], end);
    await (await replayStills('b6-counterweight', [
      { step: st0 + 60, file: 'play/60-b6-intro.png', title: 'B6: the Counterweight wakes', caption: 'The arena gates shut', spoiler: true },
      { step: s1, file: 'play/61-b6-phase1.png', title: 'B6: the Counterweight, phase 1, mid-attack', caption: bossCap(pr.rows, s1, 1), spoiler: true },
      { step: s2, file: 'play/62-b6-phase2.png', title: 'B6: the Counterweight, phase 2, mid-attack', caption: bossCap(pr.rows, s2, 2), spoiler: true },
      { step: end + 90, file: 'play/63-b6-victory.png', title: 'B6: victory', caption: 'The Counterweight beaten: banner, gates open', spoiler: true },
    ])).P.ctx.close();
  }
  {
    const pr = bossProbe();
    const c = JSON.parse(readFileSync(join(DIST, 'clips', 'c8-registrar.json'), 'utf8'));
    const ph = c.marks.filter(m => m.type === 'boss_phase').map(m => m.step), st0 = c.marks.find(m => m.type === 'boss_start').step, end = c.marks.find(m => m.type === 'boss_defeated').step;
    recordWorks({ name: 'c8', start: CLIPS['c8-registrar'].start, script: CLIPS['c8-registrar'].script, tail: 60, probe: pr.fn });
    const s1 = busiest(pr.rows, st0, ph[0]), s2 = busiest(pr.rows, ph[0], ph[1]), s3 = busiest(pr.rows, ph[1], end);
    const { P, page } = await replayStills('c8-registrar', [
      { step: st0 + 60, file: 'play/70-c8-intro.png', title: 'C8: the Registrar wakes', caption: 'The hall seals', spoiler: true },
      { step: s1, file: 'play/71-c8-phase1.png', title: 'C8: the Registrar, phase 1, mid-attack', caption: bossCap(pr.rows, s1, 1), spoiler: true },
      { step: s2, file: 'play/72-c8-phase2.png', title: 'C8: the Registrar, phase 2, mid-attack', caption: bossCap(pr.rows, s2, 2), spoiler: true },
      { step: s3, file: 'play/73-c8-phase3.png', title: 'C8: the Registrar, phase 3, mid-attack', caption: bossCap(pr.rows, s3, 3), spoiler: true },
      { step: end + 30, file: 'play/74-ending-scene-1.png', title: 'Ending scene, page 1', caption: 'The Registrar falls: the ending scene opens', spoiler: true, before: () => { window.JUMP.renderView(); window.JUMP.advance(100); } },
    ]);
    // The rest of the ending scene (page set directly), then the scene closed: the completion card.
    for (let k = 1; k < 4; k++) {
      await page.evaluate(k => { const u = window.JUMP.world.works.ui; if (u && u.kind === 'scene') u.page = k; window.JUMP.renderView(); window.JUMP.advance(100); window.JUMP.renderView(); }, k);
      save('play', `play/7${4 + k}-ending-scene-${k + 1}.png`, await grab(page), { title: `Ending scene, page ${k + 1}`, caption: 'Page set by the capture tool', spoiler: true });
    }
    await page.evaluate(async () => { const m = await import('/js/works/run.js'); m.closeUi(window.JUMP.world); window.JUMP.renderView(); window.JUMP.advance(120); window.JUMP.renderView(); }); // the card's fade counts from its first drawn frame
    save('play', 'play/78-completion.png', await grab(page), { title: 'Completion', caption: 'After the ending scene: the completion card over the hall', spoiler: true });
    if (P.errors.length) problems.push(`c8 page errors: ${P.errors.join(' | ')}`);
    await P.ctx.close();
  }
}

// ------------------------------------------------------------------------------------------------
if (!opt('html-only')) {
  if (ONLY.includes('menus')) await captureMenus();
  if (ONLY.includes('play')) await capturePlay();
  if (ONLY.includes('rooms')) await captureRooms();
}
await browser.close();
const order = s => [s.group === 'menus' ? 0 : s.group === 'play' ? 1 : 2, s.file];
shots.sort((a, b) => { const x = order(a), y = order(b); return x[0] - y[0] || x[1].localeCompare(y[1]); });
writeFileSync(shotsPath, JSON.stringify({ generated: new Date().toISOString(), viewport: VIEW, problems, shots }, null, 1));
if (problems.length) { console.log('PROBLEMS:'); for (const p of problems) console.log('  ' + p); }

// ------------------------------------------------------------------------------------------------
// index.html
// ------------------------------------------------------------------------------------------------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const fig = (s, lazy) => `<figure><a href="${s.file}" class="zoom"><img ${lazy ? 'data-src' : 'src'}="${s.file}" alt="${esc(s.title)}" loading="lazy"></a><figcaption><b>${esc(s.title)}</b><br><small>${esc(s.caption || '')}</small></figcaption></figure>`;
const grid = (list, lazy) => `<div class="grid">${list.map(s => fig(s, lazy)).join('\n')}</div>`;
const section = (title, body, { spoiler = false, note = '' } = {}) => spoiler
  ? `<details class="spoiler"><summary><span class="flag">SPOILERS</span> ${esc(title)}</summary>${note ? `<p class="note">${esc(note)}</p>` : ''}${body}</details>`
  : `<section><h2>${esc(title)}</h2>${note ? `<p class="note">${esc(note)}</p>` : ''}${body}</section>`;
const clipsIdx = existsSync(join(DIST, 'clips', 'index.json')) ? JSON.parse(readFileSync(join(DIST, 'clips', 'index.json'), 'utf8')).clips.filter(c => c.ok) : [];
const SPOILER_CLIPS = new Set(['c3-hook', 'b6-counterweight', 'c8-registrar']);
const video = (c, lazy) => `<figure class="clip"><video controls preload="none" ${lazy ? 'data-src' : 'src'}="../clips/${c.file}"></video><figcaption><b>${esc(c.title)}</b><br><small>${c.duration} s, scripted input, replay checksum ${c.hashMatch ? 'matches' : 'DIFFERS from'} the Node run</small></figcaption></figure>`;
const roomsOf = d => shots.filter(s => s.group === 'rooms' && s.district === d);
const roomBlock = (d, lazy) => {
  const ids = [...new Set(roomsOf(d).map(s => s.room))];
  return ids.map(id => {
    const list = roomsOf(d).filter(s => s.room === id);
    const main = list.find(s => s.primary), rest = list.filter(s => !s.primary);
    return `<h3 id="${id}">${esc(main ? main.title : id)}</h3>${grid([main], lazy)}${rest.length ? `<details class="cells"><summary>${rest.length} more cell${rest.length > 1 ? 's' : ''} of ${id}</summary>${grid(rest, true)}</details>` : ''}`;
  }).join('\n');
};
const menus = shots.filter(s => s.group === 'menus' && !s.spoiler), menusSp = shots.filter(s => s.group === 'menus' && s.spoiler);
const play = shots.filter(s => s.group === 'play' && !s.spoiler), playSp = shots.filter(s => s.group === 'play' && s.spoiler);
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>JUMP - The Unending Works: gallery</title>
<style>
body{margin:0;background:#101214;color:#e8dcc8;font:15px/1.45 system-ui,sans-serif}
header,main{max-width:1500px;margin:0 auto;padding:16px 24px}
h1{font-size:24px;margin:8px 0}h2{font-size:19px;margin:28px 0 10px;border-bottom:1px solid #333;padding-bottom:4px}h3{font-size:15px;margin:18px 0 6px;color:#d8b080}
.note{color:#a59d90;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(440px,1fr));gap:14px}
figure{margin:0;background:#181b1f;border:1px solid #2a2e33;border-radius:4px;overflow:hidden}
figure img,figure video{display:block;width:100%;height:auto;image-rendering:pixelated;background:#000}
figcaption{padding:6px 10px 8px;font-size:13px}figcaption small{color:#a59d90}
details.spoiler{margin:22px 0;border:1px solid #6a3030;border-radius:4px;padding:6px 12px;background:#161012}
details.spoiler>summary{cursor:pointer;font-size:18px;font-weight:600;padding:6px 0}
.flag{background:#a03030;color:#fff;font-size:12px;padding:2px 6px;border-radius:3px;margin-right:6px;vertical-align:2px}
details.cells{margin:8px 0}details.cells>summary{cursor:pointer;color:#a59d90;font-size:13px}
nav a{color:#d8b080;margin-right:12px}
#lb{position:fixed;inset:0;background:rgba(0,0,0,.92);display:none;align-items:center;justify-content:center;z-index:9}
#lb img{max-width:98vw;max-height:96vh;image-rendering:pixelated}
</style></head><body>
<header><h1>JUMP - The Unending Works: gallery</h1>
<p class="note">Offline page: every image and clip is a relative file next to it. All screenshots are drawn by the real game in headless Chromium (1440x810). Every clip and every gameplay still comes from scripted input (a bot or a fixed script), never human play; each clip carries a burned-in label. Sections marked SPOILERS (the later districts, the Hook, both bosses, the ending) stay closed and load nothing until opened. Click an image for full size.</p>
<nav><a href="#menus">Menus</a><a href="#ui">In play</a><a href="#intake">The Intake</a><a href="#clips">Clips</a><a href="#later">Later districts</a></nav></header>
<main>
${section('Title and menus', grid(menus.filter(s => /\/0\d-/.test(s.file)), false)).replace('<section>', '<section id="menus">')}
${section('In play: scenes, pause, map, rest, dialog', grid(menus.filter(s => !/\/0\d-/.test(s.file)), false)).replace('<section>', '<section id="ui">')}
${section('Gameplay moments', grid(play, false), { note: 'Stills from the scripted clips (step given in each caption).' })}
${section(`District A: ${DISTRICTS.A.name}`, roomBlock('A', false), { note: 'One headline shot per room (its items, NPC or rest), then its other camera cells.' }).replace('<section>', '<section id="intake">')}
${section('Clips (spoiler-free)', `<div class="grid">${clipsIdx.filter(c => !SPOILER_CLIPS.has(c.clip)).map(c => video(c, false)).join('\n')}</div>`).replace('<section>', '<section id="clips">')}
<div id="later"></div>
${section(`District B: ${DISTRICTS.B.name}`, roomBlock('B', true), { spoiler: true, note: 'Rooms of the Vertebrae, including the Counterweight Pit.' })}
${section(`District C: ${DISTRICTS.C.name}`, roomBlock('C', true), { spoiler: true, note: 'Rooms of the Registry, including the Hook Cradle and the Registrar Hall.' })}
${section('The Hook, the bosses and the ending', grid(playSp, true), { spoiler: true })}
${section('Full map', grid(menusSp, true) + (existsSync(join(DIST, 'map', 'spoiler-map.png')) ? `<div class="grid">${fig({ file: '../map/spoiler-map.png', title: 'Spoiler map', caption: 'Every room, item, gate and shortcut (tools/works/spoiler-map.mjs)' }, true)}${fig({ file: '../map/district-outline.png', title: 'District outline', caption: 'Spoiler-free: room outlines and doors only' }, true)}</div>` : ''), { spoiler: true })}
${section('Clips: the Hook and both boss wins', `<div class="grid">${clipsIdx.filter(c => SPOILER_CLIPS.has(c.clip)).map(c => video(c, true)).join('\n')}</div>`, { spoiler: true })}
</main>
<div id="lb"><img alt=""></div>
<script>
// Lazy sections: an element with data-src loads once every <details> around it is open.
const shown = el => { for (let d = el.parentElement.closest('details'); d; d = d.parentElement.closest('details')) if (!d.open) return false; return true; };
for (const d of document.querySelectorAll('details')) d.addEventListener('toggle', () => { if (d.open) for (const el of d.querySelectorAll('[data-src]')) if (shown(el)) { el.src = el.dataset.src; el.removeAttribute('data-src'); } });
const lb = document.getElementById('lb'), li = lb.querySelector('img');
document.addEventListener('click', e => { const a = e.target.closest('a.zoom'); if (a) { e.preventDefault(); li.src = a.getAttribute('href'); lb.style.display = 'flex'; } else if (e.target.closest('#lb')) lb.style.display = 'none'; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.style.display = 'none'; });
</script>
</body></html>
`;
writeFileSync(join(GAL, 'index.html'), html);
console.log(`wrote ${join(GAL, 'index.html')} (${shots.length} shots${problems.length ? `, ${problems.length} problems` : ''})`);
