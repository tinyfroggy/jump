// MV-04 interface shots: every player-facing screen and overlay of The Unending Works, drawn by the
// real game in headless Chromium, at native resolution (480x270, scale 1) and at x3 (1440x810), each
// with the keyboard glyphs and with the controller glyphs.
//
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/works/art/ui-shots.mjs --round r1
//       [--base http://127.0.0.1:8181/]   the frozen baseline export, for the "before" set
//       [--only menus,game,rest,map,play,hud,chapter,b6,access]
//       [--quick]                          x3 keyboard only (fast critique passes)
//
// Writes dist/mv04/shots/ui/<round>/<state>@1x-kb.png, @1x-pad, @3x-kb, @3x-pad and index.json.
// Every flow opens a fresh browser profile. States come from real key presses where the game has
// them (title, New Game, scenes, pause, rest, dialog), from developer room entry plus a prepared
// visited set (map), and from scripted-input clip recordings replayed step-exact (deaths, hazard,
// pickups, the Hook, both bosses, the ending), as tools/works/gallery.mjs does.
//
// One render per variant: the viewport is resized (Screen.resize) and the aim device set (keyboard
// glyphs = mouse, controller glyphs = pad), the view redrawn without stepping, then the device and
// size are restored, so no variant changes the simulation.
//
// b6: the Counterweight bar proof. For each phase at chosen fight steps, the camera is pinned at a
// grid of positions across the whole room and drawn with and without the HUD; the pixels the HUD
// changes are compared with the protected face boxes (B3 masonry geometry, parallax 0.75, mirrored,
// plus the boss's own two faces from the live boss state). Writes b6/*.png and b6/proof.json.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, openPage, ready, BASE, DIST, ROOT } from '../browser-kit.mjs';
import { recordWorks, installWorksReplay, ACTIONS } from '../replay.mjs';
import { CLIPS } from '../clip-scripts.mjs';
import { docket } from '../../../js/works/art/astra/ui/records.js';
import { ROOMS } from '../../../js/works/rooms.js';

const args = process.argv.slice(2);
// --flag=value reaches the spaced form (D6-3 sibling), never silently the default.
for (let i = args.length - 1; i >= 0; i--) {
  const a = args[i], eq = a.indexOf('=');
  if (eq > 0 && ['--round', '--base', '--only'].includes(a.slice(0, eq))) args.splice(i, 1, a.slice(0, eq), a.slice(eq + 1));
}
// Unknown flags and stray positionals are a usage error before any browser launch (D6-3).
{
  const valued = new Set(['--round', '--base', '--only']);
  const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (valued.has(a)) {
      if (seen.has(a)) {
        console.error(`ui-shots: ${a} given more than once (usage: ui-shots [--round r1] [--base url] [--only menus,...] [--quick] [--extra])`);
        process.exit(2);
      }
      seen.add(a);
      i++; continue;
    }
    if (a === '--quick' || a === '--extra') continue;
    console.error(`ui-shots: unknown option "${a}" (usage: ui-shots [--round r1] [--base url] [--only menus,...] [--quick] [--extra])`);
    process.exit(2);
  }
}
const opt = k => { const i = args.indexOf(`--${k}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const ROUND = String(opt('round') || 'r0');
const URL0 = String(opt('base') || BASE);
const ALL = ['menus', 'game', 'rest', 'map', 'play', 'hud', 'chapter', 'access', 'b6'];
const ONLY = opt('only') ? String(opt('only')).split(',') : ALL;
const QUICK = !!opt('quick');
const OUT = join(ROOT, 'dist/mv04/shots/ui', ROUND);
mkdirSync(OUT, { recursive: true });
const VARIANTS = QUICK ? [{ s: 3, dev: 'kb' }] : [{ s: 1, dev: 'kb' }, { s: 1, dev: 'pad' }, { s: 3, dev: 'kb' }, { s: 3, dev: 'pad' }];
const SIZE = { 1: { width: 480, height: 270 }, 3: { width: 1440, height: 810 } };
const index = [];
const problems = [];

const C = await chromium();
const browser = await C.launch({ headless: true });

const step = (page, n) => page.evaluate(n => window.JUMP.advance(n), n);
const press = async (page, key, steps = 3) => { await page.keyboard.down(key); await step(page, 2); await page.keyboard.up(key); await step(page, steps); };
const label = page => page.evaluate(() => ({ labels: window.JUMP.menuLabels(), cursor: window.JUMP.menu.cursor }));
async function pick(page, want) {
  const { labels, cursor } = await label(page);
  const i = labels.indexOf(want);
  if (i < 0) throw new Error(`menu has no "${want}": ${labels.join(', ')}`);
  const n = labels.length, down = (i - cursor + n) % n;
  for (let k = 0; k < (down <= n - down ? down : n - down); k++) await press(page, down <= n - down ? 'ArrowDown' : 'ArrowUp', 1);
}
const settleScene = page => page.evaluate(() => { window.JUMP.renderView(); window.JUMP.advance(100); });

// Draw the current state in every variant and save it. `before` runs in the page before each draw
// (e.g. pin the title clock).
async function shoot(page, name, caption, { before = null, variants = VARIANTS } = {}) {
  const files = [];
  for (const v of variants) {
    await page.setViewportSize(SIZE[v.s]);
    const png = await page.evaluate(({ dev, before }) => {
      const J = window.JUMP, inp = J.input, was = inp.aimDevice;
      J.screen.resize();
      // The replay pins padActive with an own getter. Only replace it for
      // the unstepped render so the keyboard capture really uses keys.
      const pinned = Object.getOwnPropertyDescriptor(inp,'padActive');
      if (pinned?.configurable) Object.defineProperty(inp,'padActive',{configurable:true,value:dev==='pad'});
      inp.aimDevice = dev === 'pad' ? 'pad' : 'mouse';
      if (before) (0, eval)(before)();
      J.renderView();
      const url = document.querySelector('canvas').toDataURL('image/png');
      inp.aimDevice = was;
      if (pinned?.configurable) Object.defineProperty(inp,'padActive',pinned);
      return url;
    }, { dev: v.dev, before: before ? String(before) : null });
    const file = `${name}@${v.s}x-${v.dev}.png`;
    writeFileSync(join(OUT, file), Buffer.from(png.slice(png.indexOf(',') + 1), 'base64'));
    files.push(file);
  }
  await page.setViewportSize(SIZE[3]);
  await page.evaluate(() => { window.JUMP.screen.resize(); window.JUMP.renderView(); });
  index.push({ name, caption, files });
  console.log(`  ${name}`);
}
const pinTitle = () => { window.JUMP.homeT = 6.5; };

async function open(url, { legacy = {}, pred = 'window.JUMP && window.JUMP.menu' } = {}) {
  const P = await openPage(browser, { viewport: SIZE[3], legacy, pad: true });
  await P.page.goto(url);
  await ready(P.page, pred);
  await P.page.evaluate(() => { window.JUMP.manual = true; });
  await step(P.page, 2);
  return P;
}
const done = async (P, what) => { if (P.errors.length) problems.push(`${what}: ${P.errors.join(' | ')}`); await P.ctx.close(); };

// Hero next to an entity of the current room, facing it.
async function standBy(page, type, dx = -1) {
  return page.evaluate(async ({ type, dx }) => {
    const J = window.JUMP, w = J.world, p = w.player, run = w.works;
    const m = await import('/js/works/run.js');
    const e = m.parseRoom(run.roomId).ents.find(x => x.type === type);
    p.x = e.x + dx * 12 - p.w / 2; p.y = e.bottom - p.h; p.vx = p.vy = 0; p.facing = dx < 0 ? 1 : -1;
    J.advance(30);
    run.banner = null;
  }, { type, dx });
}

// ------------------------------------------------------------------------------------------------
async function menus() {
  console.log('menus');
  // A fresh profile: title, New Game, the awakening scene, the first room, pause, in-game settings, map.
  let P = await open(URL0, { pred: 'window.JUMP && window.JUMP.menu && window.JUMP.menu.open' });
  let { page } = P;
  await shoot(page, 'title-new', 'Title, no save', { before: pinTitle });
  await pick(page, 'Settings');
  await shoot(page, 'title-new-settings-sel', 'Title, cursor on Settings', { before: pinTitle });
  await pick(page, 'New Game'); await press(page, 'Enter', 30);
  await settleScene(page);
  await shoot(page, 'scene-awakening-1', 'Awakening scene, page 1');
  await press(page, 'Enter', 30); await settleScene(page);
  await shoot(page, 'scene-awakening-2', 'Awakening scene, page 2');
  await press(page, 'Enter', 4); await step(page, 80);
  await shoot(page, 'district-card', 'District card: the Intake (first entry)');
  await step(page, 400);
  await shoot(page, 'hud-first-room', 'Play HUD in the first room (no gun, no Hook)');
  await press(page, 'Escape', 4);
  await shoot(page, 'pause', 'Pause menu');
  await pick(page, 'Settings'); await press(page, 'Enter', 4);
  await shoot(page, 'pause-settings', 'Settings opened from pause (over the game)');
  await pick(page, 'Audio'); await press(page, 'Enter', 4);
  await shoot(page, 'pause-audio', 'Audio settings from pause (Works audio rows)');
  await press(page, 'Escape', 4); await press(page, 'Escape', 4);
  await pick(page, 'Map'); await press(page, 'Enter', 6);
  await shoot(page, 'map-first-room', 'Map after waking: one room, its unexplored exits');
  await press(page, 'Escape', 4);
  // Reloaded: Continue, the New Game confirmation, Training, every settings page, rebinding, credits.
  await page.reload();
  await ready(page, 'window.JUMP && window.JUMP.menu && window.JUMP.menu.open');
  await page.evaluate(() => { window.JUMP.manual = true; });
  await step(page, 2);
  await shoot(page, 'title-continue', 'Title with a save: Continue and the save card', { before: pinTitle });
  if (opt('extra')) {
    await page.evaluate(async () => { (await import('/js/core/fx.js')).FX.textScale=1.25; });
    await shoot(page,'large-continue','Continue at large text',{before:pinTitle});
    await page.evaluate(async () => { (await import('/js/core/fx.js')).FX.textScale=1; });
  }
  await pick(page, 'New Game'); await press(page, 'Enter', 4);
  await shoot(page, 'confirm-new-game', 'New Game confirmation (cursor on No)', { before: pinTitle });
  await press(page, 'Escape', 4);
  await pick(page, 'Training'); await press(page, 'Enter', 4);
  await shoot(page, 'training', 'Training: the earlier modes', { before: pinTitle });
  await press(page, 'Escape', 4);
  for (const id of ['settings', 'video', 'audio', 'gameplay', 'controls', 'access', 'credits']) {
    await page.evaluate(id => window.JUMP.m4.scene(id), id);
    await step(page, 2);
    await shoot(page, `opts-${id}`, `Settings page: ${id} (from the title)`, { before: pinTitle });
    if (id === 'audio') {
      await press(page, 'ArrowDown', 1); await press(page, 'ArrowLeft', 1);
      await shoot(page, 'opts-audio-adjusted', 'Audio: second row selected and turned down one step', { before: pinTitle });
      await press(page, 'ArrowRight', 1);
    }
    if (id === 'controls') {
      await press(page, 'ArrowDown', 1);
      await shoot(page, 'opts-controls-sel', 'Controls: a binding row selected', { before: pinTitle });
      const { labels } = await label(page);
      const at = labels.findIndex(l => /jump/i.test(l));
      if (at >= 0) {
        await pick(page, labels[at]); await press(page, 'Enter', 2);
        await shoot(page, 'opts-rebind', 'Rebinding: waiting for a key', { before: pinTitle });
        await press(page, 'Escape', 4);
      }
    }
  }
  await page.evaluate(() => window.JUMP.m4.scene('settings'));
  await step(page, 2);
  await pick(page, 'Restore all defaults'); await press(page, 'Enter', 4);
  await shoot(page, 'opts-confirm-restore', 'Settings confirmation (Restore all defaults)', { before: pinTitle });
  await done(P, 'menus');
}

// Developer entry: the A4 rest and the Keeper, with two modules found.
async function rest() {
  console.log('rest');
  const P = await open(`${URL0}?works=new&noscene&room=A4`, { pred: 'window.JUMP && window.JUMP.world && window.JUMP.world.works' });
  const { page } = P;
  await page.evaluate(() => { const r = window.JUMP.world.works; for (const m of ['ring', 'sense']) r.modules.add(m); });
  await step(page, 30);
  await standBy(page, 'npc', -1);
  await shoot(page, 'prompt-npc', 'Interaction prompt at an NPC');
  await press(page, 's', 30);
  await shoot(page, 'dialog', 'Dialog: the Keeper, first page');
  await press(page, 'Enter', 20);
  await shoot(page, 'dialog-2', 'Dialog: the Keeper, second page');
  for (let i = 0; i < 8 && await page.evaluate(() => !!window.JUMP.world.works.ui); i++) await press(page, 'Enter', 20);
  await standBy(page, 'rest', 1);
  await shoot(page, 'prompt-rest', 'Interaction prompt at a rest');
  await press(page, 's', 30);
  await shoot(page, 'rest', 'Rest menu: the save feedback line, capacity, modules');
  await press(page, 'ArrowDown', 3);
  await shoot(page, 'rest-modules', 'Rest menu: choosing a module');
  await press(page, 'Enter', 6);
  await shoot(page, 'rest-fitted', 'Rest menu: a module fitted');
  await press(page, 'Escape', 6);
  await step(page, 30);
  await shoot(page, 'hud-modules', 'Play HUD with a fitted module');
  if (opt('extra')) {
    await page.evaluate(()=>{ const r=window.JUMP.world.works; r.modules.add('plate'); r.equipped=['plate']; });
    await shoot(page,'plate-ready','Ledger Plate ready');
    await page.evaluate(()=>{ window.JUMP.world.works.shieldUsed=true; });
    await shoot(page,'plate-spent','Ledger Plate spent');
  }
  await done(P, 'rest');
}

async function map() {
  console.log('map');
  const P = await open(`${URL0}?works=new&noscene&room=A4`, { pred: 'window.JUMP && window.JUMP.world && window.JUMP.world.works' });
  const { page } = P;
  await step(page, 30);
  for (const [name, rooms, flags, caption] of [
    ['map-partial', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'C1', 'B5'], ['met:keeper'], 'Map partway: the Intake and two rooms beyond (prepared visited set)'],
    ['map-full', Object.keys(ROOMS), ['met:keeper', 'met:attendant', 'met:technician', 'met:conduit', 'shutter:B1', 'shutter:C2', 'ladder:A2', 'ladder:C1', 'lift:C7', 'boss:counterweight'], 'Map complete (prepared visited set)'],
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
    await shoot(page, name, caption);
  }
  await done(P, 'map');
}

// HUD footprint: the view pixels the HUD changes (HUD drawn vs JUMP.noHud), and how many of them it
// hides outright (colour moved by more than 96 of 765). Saved in index.json under "coverage".
const coverage = [];
async function measureHud(page, name, before) {
  for (const scale of QUICK ? [3] : [1, 3]) {
    await page.setViewportSize(SIZE[scale]);
    const r = await page.evaluate(({ before }) => {
      const J = window.JUMP, cv = document.querySelector('canvas'), g = cv.getContext('2d');
      J.screen.resize();
      if (before) (0, eval)(before)();
      const S = J.screen.scale, ox = J.screen.offX, oy = J.screen.offY;
      J.noHud = true; J.renderView();
      const a = g.getImageData(0, 0, cv.width, cv.height).data.slice();
      J.noHud = false; J.renderView();
      const b = g.getImageData(0, 0, cv.width, cv.height).data;
      const touched = new Uint8Array(480 * 270), hidden = new Uint8Array(480 * 270);
      for (let y = oy; y < oy + 270 * S; y++) for (let x = ox; x < ox + 480 * S; x++) {
        const i = (y * cv.width + x) * 4, d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        const v = Math.floor((y - oy) / S) * 480 + Math.floor((x - ox) / S);
        if (d) touched[v] = 1;
        if (d > 96) hidden[v] = 1;
      }
      const n = m => m.reduce((s, x) => s + x, 0);
      // The hidden mask as a picture (white: hidden, grey: touched), for reading where the HUD sits.
      const mc = document.createElement('canvas'); mc.width = 480; mc.height = 270;
      const mg = mc.getContext('2d'), md = mg.createImageData(480, 270);
      for (let i = 0; i < touched.length; i++) { const v = hidden[i] ? 255 : touched[i] ? 110 : 0; md.data.set([v, v, v, 255], i * 4); }
      mg.putImageData(md, 0, 0);
      return { touched: n(touched), hidden: n(hidden), mask: mc.toDataURL('image/png') };
    }, { before: before ? String(before) : null });
    writeFileSync(join(OUT, `${name}@${scale}x-hudmask.png`), Buffer.from(r.mask.slice(r.mask.indexOf(',') + 1), 'base64'));
    delete r.mask;
    coverage.push({ name, scale, ...r, ofView: +(r.touched / (480 * 270) * 100).toFixed(2) });
    console.log(`    HUD @${scale}x touches ${r.touched} view px, hides ${r.hidden}`);
  }
  await page.setViewportSize(SIZE[3]);
}

// HUD legibility: the full HUD (three guns, the Hook, two modules) over the darkest and brightest
// MV-04 views (B1 cell 2,6 and B6 cell 0,1 by mean luminance of the top band; A2 for reference).
async function hud() {
  console.log('hud');
  for (const [room, cx, cy, tag] of [['B1', 2, 6, 'darkest'], ['B6', 0, 1, 'brightest'], ['A2', 0, 0, 'first']]) {
    const P = await open(`${URL0}?works=new&noscene&room=${room}`, { pred: 'window.JUMP && window.JUMP.world && window.JUMP.world.works' });
    const { page } = P;
    await page.evaluate(() => {
      const J = window.JUMP, w = J.world;
      J.works.enter(w.works.roomId, null, { guns: ['pistol', 'machinegun', 'rpg'], hook: true });
      for (const m of ['ring', 'sense']) w.works.modules.add(m);
      J.advance(40); w.works.banner = null; w.works.card = null;
    });
    const pin = `() => { const w = window.JUMP.world; w.cam.x = Math.min(${cx} * 480, w.level.width - 480); w.cam.y = Math.min(${cy} * 270, w.level.height - 270); w.effects.shake = 0; }`;
    await shoot(page, `hud-${tag}-${room}`, `Full HUD over ${room} (${tag})`, { before: pin });
    await measureHud(page, `hud-${tag}-${room}`, pin);
    await page.evaluate(() => { const w = window.JUMP.world; w.works.hp = 1; });
    await shoot(page, `hud-${tag}-${room}-lowhp`, `Full HUD over ${room}, one heart left`, { before: pin });
    await done(P, `hud ${room}`);
  }
}

// ------------------------------------------------------------------------------------------------
async function replay(clip) {
  const spec = CLIPS[clip];
  const R = recordWorks({ name: clip, start: spec.start, script: spec.script, tail: spec.tail ?? 60 });
  const P = await open(`${URL0}?works=new&noscene`, { pred: 'window.JUMP && window.JUMP.world && window.JUMP.world.works' });
  await P.page.evaluate(installWorksReplay, { rec: R.rec, actions: ACTIONS, start: R.start, seed: R.seed, switchMode: R.switchMode });
  const r = { R, P, page: P.page, at: 0 };
  r.to = async s => { const want = Math.min(s + 1, R.steps + 1); if (want > r.at) { await step(P.page, want - r.at); r.at = want; } };
  // Step until the page predicate holds (at most `lim` steps); returns whether it did.
  r.until = async (pred, lim) => {
    const n = await P.page.evaluate(({ pred, lim }) => { const f = (0, eval)(pred); for (let i = 0; i < lim; i++) { if (f(window.JUMP.world)) return i; window.JUMP.advance(1); } return -1; }, { pred: String(pred), lim });
    r.at += n < 0 ? lim : n;
    return n >= 0;
  };
  return r;
}
const marks = clip => JSON.parse(readFileSync(join(DIST, 'clips', `${clip}.json`), 'utf8')).marks;
const mark = (clip, type, n = 1) => marks(clip).filter(m => m.type === type)[n - 1].step;

async function play() {
  console.log('play');
  let r = await replay('a8-hazard-return');
  const hz = mark('a8-hazard-return', 'fade:hazard');
  await r.to(hz + 6); await shoot(r.page, 'fade-hazard', 'Hazard return: the fade');
  await done(r.P, 'hazard');
  r = await replay('a4-death-rest');
  const d = mark('a4-death-rest', 'death');
  await r.to(d - 4); await shoot(r.page, 'hud-last-hit', 'The last hit (one heart, low-HP warning)');
  await r.to(d + 12); await shoot(r.page, 'fade-death-early', 'Death fade, first half');
  await r.to(d + 30); await shoot(r.page, 'fade-death', 'Death fade');
  const w = mark('a4-death-rest', 'woke');
  if (opt('extra')) {
    await r.to(w-12);
    if (!await r.page.evaluate(()=>window.JUMP.world.works.fade?.kind==='death')) throw Error('missed respawn fade');
    await shoot(r.page,'respawn-mid','Death return halfway through fade-in');
  }
  await r.to(w + 4); await shoot(r.page, 'fade-respawn', 'Waking at the rest (respawn fade-in)');
  await r.to(w + 20); await shoot(r.page, 'hud-woke', 'Back at the rest');
  await done(r.P, 'death');
  r = await replay('a5-pistol');
  await r.to(mark('a5-pistol', 'pickup') + 60); await shoot(r.page, 'pickup-pistol', 'Pistol found: the tip and the gun HUD');
  await r.to(mark('a5-pistol', 'climb') + 14); await shoot(r.page, 'hud-pistol-climb', 'Shooting down mid-jump (gun cooldown)');
  await done(r.P, 'pistol');
  r = await replay('c3-hook');
  await r.to(mark('c3-hook', 'pickup') + 60); await shoot(r.page, 'pickup-hook', 'The Hook found');
  await r.to(mark('c3-hook', 'hook_latch', 2) + 8); await shoot(r.page, 'hud-hook-latch', 'Hook latched (charge spent)');
  await done(r.P, 'hook');
  // The original comparison frame is an edge crossing. Only the lift
  // and the hatch have a travel fade, so include a real ride as well.
  if (opt('extra')) {
    const P = await open(URL0+'?works=new&noscene&room=A7',{pred:'window.JUMP?.world?.works'});
    await P.page.evaluate(()=>window.JUMP.world.works.flags.add('lift:C7'));
    await standBy(P.page,'lift',1);
    await press(P.page,'s',13);
    if (!await P.page.evaluate(()=>window.JUMP.world.works.fade?.kind==='travel')) throw Error('missed lift fade');
    await shoot(P.page,'lift-out','Lift closing');
    await step(P.page,30);
    await shoot(P.page,'lift-in','Lift arriving');
    await done(P,'lift');
  }
  const rooms = marks('c3-hook').filter(m => m.type === 'fade:travel' || m.type === 'room');
  if (rooms.length) {
    r = await replay('c3-hook');
    const s = rooms[0].step;
    await r.to(s + 3); await shoot(r.page, 'fade-travel', 'Travel between rooms: the fade');
    await r.to(s + 40); await shoot(r.page, 'banner-room', 'A room entered: its name banner');
    await done(r.P, 'travel');
  }
  for (const [clip, n, pre] of [['b6-counterweight', 2, 'b6'], ['c8-registrar', 3, 'c8']]) {
    const M = marks(clip), ph = M.filter(m => m.type === 'boss_phase').map(m => m.step);
    const st0 = M.find(m => m.type === 'boss_start').step, end = M.find(m => m.type === 'boss_defeated').step;
    r = await replay(clip);
    await r.to(st0 + 60); await shoot(r.page, `${pre}-intro`, `${pre.toUpperCase()}: the boss wakes (bar appears)`);
    const edges = [st0, ...ph, end];
    for (let k = 0; k < n; k++) {
      const s = Math.round(edges[k] + (edges[k + 1] - edges[k]) * 0.45);
      await r.to(s); await shoot(r.page, `${pre}-phase${k + 1}`, `${pre.toUpperCase()}: phase ${k + 1}`);
      // The open window (the boss exposed) if one comes within the phase.
      if (await r.until(w => { const st = w.works.boss && w.works.boss.st; return !!(st && st.open); }, Math.max(0, edges[k + 1] - s - 30)))
        await shoot(r.page, `${pre}-phase${k + 1}-open`, `${pre.toUpperCase()}: phase ${k + 1}, the open window`);
    }
    if (pre === 'b6') { await r.to(end + 90); await shoot(r.page, 'b6-victory', 'B6: victory banner'); }
    await done(r.P, pre);
  }
  // The ending: scene pages and the completion card.
  r = await replay('c8-registrar');
  const end = mark('c8-registrar', 'boss_defeated');
  await r.to(end + 30); await settleScene(r.page);
  await shoot(r.page, 'ending-scene-1', 'Ending scene, page 1');
  for (let k = 1; k < 4; k++) {
    await r.page.evaluate(k => { const u = window.JUMP.world.works.ui; if (u && u.kind === 'scene') u.page = k; window.JUMP.renderView(); window.JUMP.advance(100); }, k);
    await shoot(r.page, `ending-scene-${k + 1}`, `Ending scene, page ${k + 1} (page set by the tool)`);
  }
  await r.page.evaluate(async () => { const m = await import('/js/works/run.js'); m.closeUi(window.JUMP.world); window.JUMP.renderView(); window.JUMP.advance(120); });
  await shoot(r.page, 'completion', 'Completion card');
  await done(r.P, 'ending');
}

// Chapter mode (The First Trial) still draws with the shared chrome: its zone card and HUD.
async function chapter() {
  console.log('chapter');
  const P = await open(`${URL0}?trial=new`, { pred: 'window.JUMP && window.JUMP.world' });
  const { page } = P;
  await step(page, 60);
  await shoot(page, 'chapter-card', 'Chapter mode: zone card');
  await step(page, 400);
  await shoot(page, 'chapter-hud', 'Chapter mode: HUD');
  await press(page, 'Escape', 4);
  await shoot(page, 'chapter-pause', 'Chapter mode: pause');
  await done(P, 'chapter');
}

// Accessibility settings on: large text, high contrast, reduce motion/flashes.
async function access() {
  console.log('access');
  const legacy = { 'jump.settings.v1': JSON.stringify({ v: 1, values: { largeText: true, highContrast: true, reduceMotion: true, reduceFlashes: true }, controls: {} }) };
  let P = await open(URL0, { legacy, pred: 'window.JUMP && window.JUMP.menu && window.JUMP.menu.open' });
  await shoot(P.page, 'access-title', 'Title with large text, high contrast, reduced motion', { before: pinTitle });
  await P.page.evaluate(() => window.JUMP.m4.scene('access')); await step(P.page, 2);
  await shoot(P.page, 'access-opts', 'Accessibility page with those settings on', { before: pinTitle });
  if (opt('extra')) {
    for (const id of ['controls','audio','credits']) {
      await P.page.evaluate(id=>window.JUMP.m4.scene(id),id); await step(P.page,2);
      await shoot(P.page,'large-'+id,'Large text '+id,{before:pinTitle});
    }
  }
  await done(P, 'access title');
  P = await open(`${URL0}?works=new&noscene&room=A4`, { legacy, pred: 'window.JUMP && window.JUMP.world && window.JUMP.world.works' });
  const { page } = P;
  await page.evaluate(() => { const J = window.JUMP, w = J.world; J.works.enter('A4', null, { guns: ['pistol', 'machinegun', 'rpg'], hook: true }); w.works.modules.add('ring'); J.advance(30); });
  await standBy(page, 'rest', 1);
  await shoot(page, 'access-hud', 'HUD and prompt with large text and high contrast');
  await press(page, 's', 30);
  await shoot(page, 'access-rest', 'Rest menu with large text');
  if (opt('extra')) {
    await page.evaluate(async () => {
      const { MODULE_IDS } = await import('/js/works/abilities/modules.js');
      const r = window.JUMP.world.works;
      for (const id of MODULE_IDS) r.modules.add(id);
      r.equipped = ['plate'];
    });
    await step(page,2);
    await shoot(page,'large-full-rest','All six modules, full capacity');
    await press(page,'Enter',3);
    await shoot(page,'large-rejection','Rejection at full capacity');
    await page.evaluate(() => { const r=window.JUMP.world.works; r.ui.sel=4; r.ui.msg=''; });
    await shoot(page,'large-plate','Fitted plate');
  }
  await press(page, 'Escape', 6);
  await page.evaluate(() => window.JUMP.works.openUi({ kind: 'map' })); await step(page, 4);
  await shoot(page, 'access-map', 'Map with large text and high contrast');
  await done(P, 'access game');
}

// ------------------------------------------------------------------------------------------------
// B6 bar proof.
// Protected faces in view pixels for a camera (cx, cy): B3 masonry close plane (parallax 0.75,
// mirrored for B6: x' = 480 - (px - round(0.75 * (W - 480 - cx)))), bearers at plate x 56 and 726
// (skull to jaw: x c-19..c+19, y 92..248), the arcade heads at 422 +- {54, 82, 110} (x +-15, y
// 304..363). The boss's two faces: its weight block (36x24 at wx, wy) and the worker (22x30 at bx, by).
function staticFaces(cx, cy, W = 960) {
  const sx = Math.round(0.75 * (W - 480 - cx)), sy = Math.round(0.75 * cy), out = [];
  const add = (px0, px1, py0, py1, what) => out.push({ x0: 480 - (px1 - sx), x1: 480 - (px0 - sx), y0: py0 - sy, y1: py1 - sy, what });
  for (const c of [56, 726]) add(c - 19, c + 19, 92, 248, `bearer ${c}`);
  for (const d of [54, 82, 110]) for (const s of [-1, 1]) { const c = 422 + s * d; add(c - 15, c + 15, 304, 363, `arcade head ${c}`); }
  return out;
}
const BAR_X0 = 140;
const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const inView = f => f.x1 > 0 && f.x0 < 480 && f.y1 > 0 && f.y0 < 270;

async function b6() {
  console.log('b6 proof');
  const dir = join(OUT, 'b6'); mkdirSync(dir, { recursive: true });
  const M = marks('b6-counterweight'), ph = M.filter(m => m.type === 'boss_phase').map(m => m.step);
  const st0 = M.find(m => m.type === 'boss_start').step, end = M.find(m => m.type === 'boss_defeated').step;
  // Per-step boss positions over the whole recorded fight (Node), for the moving faces.
  const rows = [];
  const spec = CLIPS['b6-counterweight'];
  recordWorks({ name: 'b6p', start: spec.start, script: spec.script, tail: 60, probe: (w, s) => {
    const st = w.works.boss && w.works.boss.st; if (!st || !st.active) return;
    rows.push({ s, ph: st.phase, cx: Math.round(w.cam.x), cy: Math.round(w.cam.y), wx: st.wx, wy: st.wy, bx: st.bx, by: st.by, open: !!st.open });
  } });
  const r = await replay('b6-counterweight');
  const proof = { round: ROUND, base: URL0, phases: [], bar: {}, static: {}, moving: {} };
  const grid = [];
  for (const cy of [0, 92, 183, 274]) for (const cx of [0, 120, 240, 360, 480]) grid.push([cx, cy]);
  const stops = [[1, Math.round(st0 + (ph[0] - st0) * 0.45)], [1, ph[0] - 300], [2, Math.round(ph[0] + (end - ph[0]) * 0.45)], [2, end - 200]];
  for (const [phase, s] of stops) {
    await r.to(s);
    for (const scale of QUICK ? [3] : [1, 3]) {
      await r.page.setViewportSize(SIZE[scale]);
      const res = await r.page.evaluate(({ grid, scale }) => {
        const J = window.JUMP, w = J.world, cam = { x: w.cam.x, y: w.cam.y }, sh = w.effects.shake;
        J.screen.resize();
        const S = J.screen.scale, cv = document.querySelector('canvas');
        const g2 = cv.getContext('2d');
        const shots = [];
        for (const [cx, cy] of grid) {
          w.cam.x = cx; w.cam.y = cy; w.effects.shake = 0;
          J.noHud = true; J.renderView();
          const a = g2.getImageData(0, 0, cv.width, cv.height).data.slice();
          J.noHud = false; J.renderView();
          const b = g2.getImageData(0, 0, cv.width, cv.height).data;
          // HUD footprint in view pixels: any changed device pixel marks its view pixel.
          const fw = 480, fh = 270, mask = new Uint8Array(fw * fh);
          for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
            const i = (y * cv.width + x) * 4;
            if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) mask[Math.floor(y / S) * fw + Math.floor(x / S)] = 1;
          }
          const rle = []; for (let i = 0; i < mask.length; i++) if (mask[i]) rle.push(i);
          shots.push({ cx, cy, url: cv.toDataURL('image/png'), mask: rle });
        }
        w.cam.x = cam.x; w.cam.y = cam.y; w.effects.shake = sh;
        const st = w.works.boss.st;
        return { shots, boss: { wx: st.wx, wy: st.wy, bx: st.bx, by: st.by, open: st.open, phase: st.phase } };
      }, { grid, scale });
      const P = { phase, step: s, scale, boss: res.boss, cams: [] };
      // The bar is fixed to the screen: its pixels change at every camera position. Pixels that
      // change at only some (the aim reticle, the hero's marker) are the rest of the HUD.
      const count = new Uint8Array(480 * 270);
      for (const sh of res.shots) for (const i of sh.mask) count[i]++;
      const fixed = i => count[i] === res.shots.length;
      for (let i = 0; i < count.length; i++) if (fixed(i) && i % 480 >= BAR_X0) { const x = i % 480, y = Math.floor(i / 480), b = proof.bar[scale] ??= { x0: 480, y0: 270, x1: 0, y1: 0 }; b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x + 1); b.y1 = Math.max(b.y1, y + 1); }
      for (const sh of res.shots) {
        const file = `b6/p${phase}-s${s}-c${sh.cx}x${sh.cy}@${scale}x.png`;
        writeFileSync(join(OUT, file), Buffer.from(sh.url.slice(sh.url.indexOf(',') + 1), 'base64'));
        const set = new Set(sh.mask);
        const faces = [...staticFaces(sh.cx, sh.cy).filter(inView),
          { x0: res.boss.wx - 18 - sh.cx, x1: res.boss.wx + 18 - sh.cx, y0: res.boss.wy - 12 - sh.cy, y1: res.boss.wy + 12 - sh.cy, what: 'weight faces' },
          { x0: res.boss.bx - 11 - sh.cx, x1: res.boss.bx + 11 - sh.cx, y0: res.boss.by - 15 - sh.cy, y1: res.boss.by + 15 - sh.cy, what: 'worker' }].filter(inView);
        const bar = [], hud = [];
        for (const f of faces) {
          let nb = 0, nh = 0;
          for (let y = Math.max(0, Math.floor(f.y0)); y < Math.min(270, Math.ceil(f.y1)); y++) for (let x = Math.max(0, Math.floor(f.x0)); x < Math.min(480, Math.ceil(f.x1)); x++) { const i = y * 480 + x; if (set.has(i)) { if (x >= BAR_X0 && fixed(i)) nb++; else nh++; } }
          if (nb) bar.push({ what: f.what, px: nb });
          if (nh) hud.push({ what: f.what, px: nh });
        }
        P.cams.push({ cx: sh.cx, cy: sh.cy, file, faces: faces.map(f => f.what), bar, hud });
      }
      proof.phases.push(P);
      console.log(`  phase ${phase} step ${s} @${scale}x: face under the boss bar at ${P.cams.filter(c => c.bar.length).length}/${P.cams.length} camera positions; under the left HUD at ${P.cams.filter(c => c.hud.length).length}`);
    }
  }
  // Static faces against the bar at every whole camera position of the room (481 x 275).
  for (const [scale, b] of Object.entries(proof.bar)) {
    let n = 0, cams = 0; const what = new Set();
    for (let cy = 0; cy <= 274; cy++) for (let cx = 0; cx <= 480; cx++) {
      cams++;
      const f = staticFaces(cx, cy).filter(inView).filter(f => hit(f, b));
      if (f.length) { n++; for (const x of f) what.add(x.what); }
    }
    proof.static[scale] = { cameras: cams, withFaceUnderBar: n, faces: [...what] };
    // The boss's moving faces over every step of the recorded fight (its camera at that step).
    const per = { 1: { steps: 0, weight: 0, worker: 0 }, 2: { steps: 0, weight: 0, worker: 0 } };
    for (const q of rows) {
      const c = per[q.ph]; if (!c) continue; c.steps++;
      if (hit({ x0: q.wx - 18 - q.cx, x1: q.wx + 18 - q.cx, y0: q.wy - 12 - q.cy, y1: q.wy + 12 - q.cy }, b)) c.weight++;
      if (hit({ x0: q.bx - 11 - q.cx, x1: q.bx + 11 - q.cx, y0: q.by - 15 - q.cy, y1: q.by + 15 - q.cy }, b)) c.worker++;
    }
    proof.moving[scale] = per;
    console.log(`  bar @${scale}x ${JSON.stringify(b)}: static faces under it at ${n}/${cams} cameras ${[...what].join(', ')}; fight steps with the weight / worker under it: ${JSON.stringify(per)}`);
  }
  // Keep the original fixed-slot proof above as a counterfactual. The
  // actual strip can dock below a moving face. Measure its rendered alpha
  // bounds on a transparent canvas using the real callback, including
  // large text. Then check the boxes independently against every replay row.
  proof.docked = {};
  const profiles = await r.page.evaluate(async () => {
    const { FX } = await import('/js/core/fx.js');
    const old = FX.textScale, out = [];
    const { impl, st } = window.JUMP.world.works.boss;
    try {
      for (const scale of [1, 2, 3]) for (const textScale of [1, 1.25]) for (const phase of [1, 2]) {
        FX.textScale = textScale;
        const canvas = document.createElement('canvas');
        canvas.width = 480*scale; canvas.height = 100*scale;
        const ctx = canvas.getContext('2d'), screen = { ctx, scale, offX:0, offY:0 };
        let dims;
        for (const open of [false,true]) {
          impl.drawBar(screen,null,{ ...st, phase, active:true, defeated:false, open }, {
            barSlot(x,w,h) { dims = { x, w, h }; return { x,w,y:2 }; },
          });
        }
        if (!dims) continue;
        const img = ctx.getImageData(0,0,canvas.width,canvas.height).data;
        let pixels = 0;
        for (let i=3;i<img.length;i+=4) if (img[i]) {
          const x = (i>>2)%canvas.width/scale, y = Math.floor((i>>2)/canvas.width)/scale;
          if (x<dims.x || x>=dims.x+dims.w || y<2 || y>=2+dims.h) throw Error('bar drew outside its box');
          pixels++;
        }
        if (!pixels) throw Error('no boss bar');
        out.push({ scale,textScale,phase,...dims });
      }
    } finally { FX.textScale = old; }
    return out;
  });
  for (const p of profiles) {
    const key = p.scale+'x-'+p.textScale+'-p'+p.phase;
    const stats = proof.docked[key] = { ...p, steps:0, displaced:0, maxTop:0, overlaps:0, gridOverlaps:0 };
    function check(st,cx,cy) {
      const {x,w,y:top} = docket(p.x,p.w,p.h,st,{x:cx,y:cy});
      const b = { x0:x,x1:x+w,y0:top,y1:top+p.h };
      const faces = [...staticFaces(cx,cy),
        {x0:st.wx-18-cx,x1:st.wx+18-cx,y0:st.wy-12-cy,y1:st.wy+12-cy},
        {x0:st.bx-11-cx,x1:st.bx+11-cx,y0:st.by-15-cy,y1:st.by+15-cy}];
      return { top, overlap:faces.some(f=>hit(f,b)) };
    }
    for (const q of rows) if (q.ph===p.phase) {
      const { top, overlap } = check(q,q.cx,q.cy);
      stats.steps++;
      if (top!==2) stats.displaced++;
      stats.maxTop = Math.max(stats.maxTop,top);
      if (overlap) stats.overlaps++;
    }
    for (const stop of proof.phases) if (stop.phase===p.phase && stop.scale===1) {
      for (const [cx,cy] of grid) if (check(stop.boss,cx,cy).overlap) stats.gridOverlaps++;
    }
    console.log('  actual placement',key,JSON.stringify(stats));
    if (stats.gridOverlaps || stats.overlaps) problems.push('protected face overlap '+key);
  }
  await r.page.setViewportSize(SIZE[3]);
  await done(r.P, 'b6 proof');
  writeFileSync(join(dir, 'proof.json'), JSON.stringify(proof, null, 1));
}

// ------------------------------------------------------------------------------------------------
for (const [k, f] of [['menus', menus], ['rest', rest], ['map', map], ['hud', hud], ['play', play], ['chapter', chapter], ['access', access], ['b6', b6]]) {
  if (!ONLY.includes(k)) continue;
  try { await f(); } catch (e) { problems.push(`${k}: ${e.stack || e}`); console.log(`  FAILED ${k}: ${e.message}`); }
}
await browser.close();
const idxPath = join(OUT, 'index.json');
let prev = [], prevCov = [];
try {
  const old = JSON.parse(readFileSync(idxPath, 'utf8'));
  prev = old.states.filter(s => !index.some(n => n.name === s.name));
  prevCov = (old.coverage || []).filter(c => !coverage.some(n => n.name === c.name && n.scale === c.scale));
} catch {}
writeFileSync(idxPath, JSON.stringify({ round: ROUND, base: URL0, generated: new Date().toISOString(), problems, coverage: [...prevCov, ...coverage], states: [...prev, ...index] }, null, 1));
if (problems.length) { console.log('PROBLEMS:'); for (const p of problems) console.log('  ' + p); }
