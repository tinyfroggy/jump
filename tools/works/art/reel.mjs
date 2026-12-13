// MV-04 actors reel: every actor state drawn by the real hooks (js/works/art/actors.js) at native
// scale and x3, on the three district palettes plus a grey band, for review.
//
//   PORT=8081 node tools/serve.mjs &
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/works/art/reel.mjs [groups] [--out DIR]
//       groups: foes,boss,npcs,props,hero,rooms (default: all but rooms)
//       --only wk_choir,registrar   just these sheets
//
// Writes <out>/reel/<name>.png (native) and <name>@3x.png. `rooms` also writes the live game view
// centred on every foe / NPC of its rooms: <out>/rooms/<ROOM>-<kind>-<n>.png (+@3x, +-hud.png).
// Nothing is written to the game's storage beyond a dev run. Math.random is seeded (shots.mjs).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, openPage, ready, BASE, ROOT } from '../browser-kit.mjs';

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(`--${k}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const valued = new Set(['out', 'only']);
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.has(args[i - 1].slice(2))));
const GROUPS = pos.length ? pos.join(',').split(',') : ['foes', 'boss', 'npcs', 'props', 'hero'];
const ONLY = opt('only') ? String(opt('only')).split(',') : null;
const OUT = resolve(opt('out') || join(ROOT, 'dist/mv04/shots/actors'));
mkdirSync(join(OUT, 'reel'), { recursive: true });

// --- sheet specs ---------------------------------------------------------------------------------
// A row: `n` columns; column i draws the entity `e` (+ i * `step`) at time t0 + i * dt.
// `player`: the player's offset from the foe centre (foes that look at you).
const walk = (n, dt, extra = {}) => ({ n, dt, ...extra });
export const FOE_SHEETS = {
  wk_salvager: { w: 12, h: 9, cell: [44, 30], rows: [
    { label: 'crawl R', ...walk(8, 1 / 24), e: { dir: 1, vx: 34, grounded: true } },
    { label: 'crawl L', ...walk(8, 1 / 24), e: { dir: -1, vx: -34, grounded: true } },
    { label: 'idle/slow', ...walk(4, 1 / 6), e: { dir: 1, vx: 0, grounded: true } },
    { label: 'hurt', n: 5, dt: 0.05, e: { dir: 1, hurtT: 0.2, stunT: 0.3, grounded: true }, step: { hurtT: -0.05, stunT: -0.05 } },
    { label: 'stun', n: 4, dt: 0.05, e: { dir: 1, stunT: 0.25, hurtT: -1, grounded: true }, step: { stunT: -0.06 } },
    { label: 'knocked', n: 3, dt: 0.1, e: { dir: 1, grounded: false, vy: -80, vx: -40 }, step: { vy: 80 } },
  ] },
  wk_carrier: { w: 12, h: 12, cell: [44, 64], mid: true, ceiling: 40, rows: [
    { label: 'breathe', n: 8, dt: 1 / 6, e: {}, player: [90, 0] },
    { label: 'in reach', n: 6, dt: 1 / 6, e: {}, player: [20, 24] },
    { label: 'hurt', n: 3, dt: 0.06, e: { hurtT: 0.2 }, step: { hurtT: -0.07 }, player: [20, 24] },
  ] },
  wk_tracker: { w: 10, h: 10, cell: [40, 36], mid: true, rows: [
    { label: 'idle', n: 8, dt: 1 / 8, e: { dir: 1, vx: 0, vy: 0 }, player: [200, 0] },
    { label: 'chase R', n: 8, dt: 1 / 8, e: { dir: 1, vx: 28, vy: 4 }, player: [60, 10] },
    { label: 'chase up', n: 4, dt: 1 / 8, e: { dir: -1, vx: -12, vy: -26 }, player: [-30, -60] },
    { label: 'hurt', n: 3, dt: 0.06, e: { dir: 1, hurtT: 0.2, stunT: 0.3 }, step: { hurtT: -0.07 }, player: [60, 0] },
    { label: 'stun', n: 4, dt: 0.06, e: { dir: 1, stunT: 0.25, hurtT: -1 }, step: { stunT: -0.06 }, player: [60, 0] },
  ] },
  wk_choir: { w: 14, h: 17, cell: [48, 40], rows: [
    { label: 'stand', n: 6, dt: 1 / 6, e: { dir: 1, vx: 0, grounded: true }, player: [200, 0] },
    { label: 'advance', n: 8, dt: 1 / 8, e: { dir: 1, vx: 20, grounded: true }, player: [60, 0] },
    { label: 'turning', n: 6, dt: 0.12, e: { dir: 1, vx: 0, turnT: 0.0, grounded: true }, step: { turnT: 0.12 }, player: [-60, 0] },
    { label: 'clang', n: 4, dt: 0.03, e: { dir: 1, clangT: 0.12, grounded: true }, step: { clangT: -0.03 }, player: [16, 0] },
    { label: 'yanked', n: 6, dt: 0.2, e: { dir: -1, turnT: -1.2, stunT: 0.3, grounded: true }, step: { turnT: 0.2, stunT: -0.2 }, player: [-60, 0] },
    { label: 'hurt', n: 4, dt: 0.05, e: { dir: 1, hurtT: 0.2, stunT: 0.3, grounded: true }, step: { hurtT: -0.05 }, player: [-20, 0] },
  ] },
};

// --- page side -------------------------------------------------------------------------------------
async function pageFoeSheet({ kind, sheet }) {
  const A = await import('/js/works/art/actors.js');
  const PAL = await import('/js/works/art/palette.js');
  const bands = [['intake', PAL.intake], ['vertebrae', PAL.vertebrae], ['registry', PAL.registry], ['grey', PAL.intake]];
  const [cw, ch] = sheet.cell, cols = Math.max(...sheet.rows.map(r => r.n)), lab = 54;
  const W = lab + cols * cw, bandH = sheet.rows.length * ch, H = bands.length * bandH;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const ceilY = sheet.ceiling || 0;
  const level = { isSolidAt: (x, y) => y < ceilY, width: 4000, height: 4000 };
  bands.forEach(([name, pal], bi) => {
    const y0 = bi * bandH;
    g.fillStyle = pal.far[1]; g.fillRect(0, y0, W, bandH);
    sheet.rows.forEach((row, ri) => {
      const ry = y0 + ri * ch;
      // floor strip (feet line at ch - 6) and a ceiling for hanging things
      if (!sheet.mid) { g.fillStyle = pal.metal[1]; g.fillRect(lab, ry + ch - 6, W - lab, 6); g.fillStyle = pal.metal[3]; g.fillRect(lab, ry + ch - 6, W - lab, 1); }
      if (sheet.ceiling) { g.fillStyle = pal.metal[1]; g.fillRect(lab, ry, W - lab, 4); g.fillStyle = pal.metal[0]; g.fillRect(lab, ry + 3, W - lab, 1); }
      g.fillStyle = '#171931'; g.fillRect(0, ry, lab - 2, ch);
      g.fillStyle = '#fffbd5'; g.font = '8px monospace'; g.fillText(row.label, 2, ry + 10); g.fillText(name.slice(0, 4), 2, ry + 20);
      for (let i = 0; i < row.n; i++) {
        const cx = lab + i * cw + cw / 2;
        const e = { kind, w: sheet.w, h: sheet.h, dir: 1, vx: 0, vy: 0, hp: 3, hurtT: -1, stunT: -1, animT: 0, grounded: true, state: 'patrol', turnT: 0, clangT: -1, guardT: 0, spawnX: 0, spawnY: 0, ...row.e };
        for (const [k, v] of Object.entries(row.step || {})) e[k] += v * i;
        e.animT = (row.t0 || 0) + i * row.dt;
        const feet = sheet.mid ? ry + ch / 2 + sheet.h / 2 + (sheet.ceiling ? 8 : 0) : ry + ch - 6;
        e.x = Math.round(cx - sheet.w / 2); e.y = feet - sheet.h;
        e.spawnX = e.x; e.spawnY = e.y;
        const pl = row.player || [400, 0];
        // the ceiling for this row in world coordinates
        const lvl = { ...level, isSolidAt: (x, y) => sheet.ceiling ? y < ry + 4 : false };
        const world = { t: e.animT, works: {}, level: lvl, player: { x: cx + pl[0] - 4, y: e.y + sheet.h / 2 + pl[1] - 7, w: 8, h: 14 }, enemies: [], hostiles: [] };
        g.save();
        g.beginPath(); g.rect(lab + i * cw, ry, cw, ch); g.clip();
        const f = A.FOES[kind];
        if (!f || !f(g, e, world, e.animT)) { g.fillStyle = '#ff00ff'; g.fillRect(cx - 4, ry + 4, 8, 8); }
        g.restore();
        if (row.show !== false) { g.fillStyle = 'rgba(136,255,250,0.0)'; }
      }
    });
    if (name === 'grey') {
      const d = g.getImageData(0, y0, W, bandH), p = d.data;
      for (let k = 0; k < p.length; k += 4) { const L = Math.round(p[k] * 0.3 + p[k + 1] * 0.59 + p[k + 2] * 0.11); p[k] = p[k + 1] = p[k + 2] = L; }
      g.putImageData(d, 0, y0);
    }
  });
  return pack(c);
  function pack(cv) {
    const x3 = document.createElement('canvas'); x3.width = cv.width * 3; x3.height = cv.height * 3;
    const q = x3.getContext('2d'); q.imageSmoothingEnabled = false; q.drawImage(cv, 0, 0, x3.width, x3.height);
    return [cv.toDataURL('image/png'), x3.toDataURL('image/png')];
  }
}

// Generic sheet: the page module `/js/works/art/actors/reel-sheets.js` is not used; every other
// group draws through a function evaluated in the page with the actors module (see below).
async function pageSheet({ name, code }) {
  const A = await import('/js/works/art/actors.js');
  const PAL = await import('/js/works/art/palette.js');
  const J = window.JUMP;
  const fn = new Function('A', 'PAL', 'J', `return (async () => { ${code} })();`);
  const cv = await fn(A, PAL, J);
  const x3 = document.createElement('canvas'); x3.width = cv.width * 3; x3.height = cv.height * 3;
  const q = x3.getContext('2d'); q.imageSmoothingEnabled = false; q.drawImage(cv, 0, 0, x3.width, x3.height);
  return [cv.toDataURL('image/png'), x3.toDataURL('image/png')];
}

// Sheets drawn by code in the page (props, NPCs, boss, hero). Each returns a canvas.
const SHEETS = {
  npcs: `
    const npcs = ['keeper', 'attendant', 'technician', 'conduit'], cw = 64, ch = 52, n = 8, lab = 54;
    const bands = [['intake', PAL.intake], ['vertebrae', PAL.vertebrae], ['registry', PAL.registry]];
    const c = document.createElement('canvas'); c.width = lab + n * cw; c.height = bands.length * npcs.length * ch;
    const g = c.getContext('2d');
    bands.forEach(([bn, pal], bi) => npcs.forEach((id, k) => {
      const ry = (bi * npcs.length + k) * ch;
      g.fillStyle = pal.far[1]; g.fillRect(0, ry, c.width, ch);
      g.fillStyle = pal.metal[1]; g.fillRect(lab, ry + ch - 6, c.width, 6); g.fillStyle = pal.metal[3]; g.fillRect(lab, ry + ch - 6, c.width, 1);
      g.fillStyle = '#171931'; g.fillRect(0, ry, lab - 2, ch); g.fillStyle = '#fffbd5'; g.font = '8px monospace'; g.fillText(id, 2, ry + 10); g.fillText(bn.slice(0, 4), 2, ry + 20);
      for (let i = 0; i < n; i++) {
        // far right, far right, near right, near right, near left, near left, far left, far left;
        // the times are spread so each idle cycle shows (a tip, a nod, the bell, the murmur)
        const x = lab + i * cw + cw / 2, t = [0.2, 3.4, 1.1, 5.9, 2.3, 0.7, 6.1, 4.6][i];
        const off = [90, 90, 22, 22, -22, -22, -90, -90][i];
        const world = { t, works: { prompt: null }, player: { x: x + off - 4, y: ry + ch - 20, w: 8, h: 14 }, level: { isSolidAt: () => false } };
        g.save(); g.beginPath(); g.rect(lab + i * cw, ry, cw, ch); g.clip();
        const ok = A.PROPS.npc && A.PROPS.npc(g, world, { npc: id, x, bottom: ry + ch - 6 }, t);
        if (!ok) { g.fillStyle = '#f0f'; g.fillRect(x - 4, ry + 10, 8, 8); }
        g.restore();
      }
    }));
    return c;`,
};

// Props: every state of every prop, on each district's palette (the room id picks the district
// for the props that follow it: crumbles). Tile props get c/r in cell-local tiles.
SHEETS.props = `
  const cw = 56, ch = 84, lab = 54, F = ch - 10;
  const rows = [
    ['pickups', [['pistol', 'pickup', { item: 'gun:pistol', gun: 'pistol' }], ['sniper', 'pickup', { item: 'gun:sniper', gun: 'sniper' }], ['mgun', 'pickup', { item: 'gun:machinegun', gun: 'machinegun' }], ['rpg', 'pickup', { item: 'gun:rpg', gun: 'rpg' }], ['mod ring', 'pickup', { item: 'module:ring', module: 'ring' }], ['mod haste', 'pickup', { item: 'module:haste', module: 'haste' }], ['hook', 'pickup', { item: 'hook' }], ['glint', 'pickup', { item: 'hook' }, {}, 1.75]]],
    ['rest/lift', [['unlit', 'rest', {}, { lit: false }], ['lit', 'rest', {}, { lit: true }], ['here', 'rest', {}, { lit: true, here: true }], ['here+', 'rest', {}, { lit: true, here: true }, 0.9], ['locked', 'lift', {}, { open: false }], ['open', 'lift', {}, { open: true }], ['hatch', 'hatch', {}], ['hatch+', 'hatch', {}, {}, 0.6]]],
    ['plates', [['lore far', 'lore', {}, { near: false }], ['lore near', 'lore', {}, { near: true }], ['shut', 'shutter', { c: 1, r0: 1, r1: 3 }, { open: false }], ['shut open', 'shutter', { c: 1, r0: 1, r1: 3 }, { open: true }], ['rungs down', 'rungs', {}, { down: true }], ['rungs up', 'rungs', {}, { down: false }], ['gate', 'gate', { c: 1, r: 3 }, { open: false }], ['gate open', 'gate', { c: 1, r: 3 }, { open: true }]]],
    ['crumble', [['idle', 'crumble', { c: 1, r: 3, state: 'idle', t: 0 }], ['crack', 'crumble', { c: 1, r: 3, state: 'cracking', t: 0.4 }], ['crack 2', 'crumble', { c: 1, r: 3, state: 'cracking', t: 0.1 }], ['gone', 'crumble', { c: 1, r: 3, state: 'gone', t: 1.5 }], ['return', 'crumble', { c: 1, r: 3, state: 'gone', t: 0.15 }]]],
  ];
  const bands = [['A4', PAL.intake], ['B4', PAL.vertebrae], ['C2', PAL.registry]];
  const c = document.createElement('canvas'); c.width = lab + 8 * cw; c.height = bands.length * rows.length * ch;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  bands.forEach(([room, pal], bi) => rows.forEach(([rname, cells], ri) => {
    const ry = (bi * rows.length + ri) * ch;
    g.fillStyle = pal.far[1]; g.fillRect(0, ry, c.width, ch);
    g.fillStyle = pal.far[0]; for (let x = lab + 4; x < c.width; x += 28) g.fillRect(x, ry, 10, ch);
    g.fillStyle = pal.metal[1]; g.fillRect(lab, ry + F, c.width, ch - F); g.fillStyle = pal.lip; g.fillRect(lab, ry + F, c.width, 1);
    g.fillStyle = '#171931'; g.fillRect(0, ry, lab - 2, ch); g.fillStyle = '#fffbd5'; g.font = '8px monospace'; g.fillText(rname, 2, ry + 10); g.fillText(room, 2, ry + 20);
    cells.forEach(([label, name, ent, opts, t0], i) => {
      const x0 = lab + i * cw, t = 2 + (t0 || 0);
      g.save(); g.beginPath(); g.rect(x0, ry, cw, ch); g.clip(); g.translate(x0, ry);
      const world = { t, works: { info: { id: room }, roomId: room }, player: { x: 999, y: 0, w: 8, h: 14 }, level: { isSolidAt: () => false } };
      const e = { x: cw / 2, bottom: F, ...ent };
      let ok;
      if (name === 'rungs') { // a 3-wide arrangement of rung cells, rows 2 and 4, as in A2 / C1
        world.works.info.def = { map: ['....', '....', ':::.', '....', '....', ':::.'] };
        ok = true;
        for (const r of [2, 5]) for (let cc = 0; cc < 3; cc++) ok = A.PROPS.ladder(g, world, { c: cc, r0: r, r1: r }, t, opts) && ok;
      } else ok = A.PROPS[name] && A.PROPS[name](g, world, e, t, opts || {});
      if (!ok) { g.fillStyle = '#f0f'; g.fillRect(cw / 2 - 4, 20, 8, 8); }
      g.fillStyle = '#fffbd5'; g.font = '7px monospace'; g.fillText(label, 2, 8);
      g.restore();
    });
  }));
  return c;`;

// Hero: the new states next to B3's own poses for comparison (B3 idle, land, hit, fall).
SHEETS.hero = `
  const B3 = await import('/js/works/b3/b3.js');
  const cw = 40, ch = 40, lab = 54, F = ch - 6;
  const cells = [
    ['B3 idle', 'b3', { pose: 'idle' }], ['B3 land', 'b3', { pose: 'idle', landT: 0.05 }], ['B3 hit', 'b3', { pose: 'idle', hurt: 0.95 }], ['B3 fall', 'b3', { pose: 'fall' }],
    ['rest', 'rest', { t: 0.1 }], ['rest 2', 'rest', { t: 1.4 }], ['rest L', 'rest', { t: 0.1, lampLeft: true }],
    ['struck', 'hz', { ft: 0.02 }], ['struck 2', 'hz', { ft: 0.05 }], ['struck L', 'hz', { ft: 0.05, flip: true }],
  ];
  const bands = [['intake', PAL.intake], ['vertebrae', PAL.vertebrae], ['registry', PAL.registry]];
  const c = document.createElement('canvas'); c.width = lab + cells.length * cw; c.height = bands.length * ch;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  bands.forEach(([bn, pal], bi) => {
    const ry = bi * ch;
    g.fillStyle = pal.far[1]; g.fillRect(0, ry, c.width, ch);
    g.fillStyle = pal.metal[1]; g.fillRect(lab, ry + F, c.width, ch - F); g.fillStyle = pal.lip; g.fillRect(lab, ry + F, c.width, 1);
    g.fillStyle = '#171931'; g.fillRect(0, ry, lab - 2, ch); g.fillStyle = '#fffbd5'; g.font = '8px monospace'; g.fillText(bn, 2, ry + 10);
    cells.forEach(([label, kind, o], i) => {
      const x = lab + i * cw + cw / 2, bottom = ry + F;
      const h = { pose: 'idle', t: 0, x, bottom, w: 8, h: 14, flip: !!o.flip, facing: o.flip ? -1 : 1, landT: 9, airT: 0, speed: 0, vx: 0, vy: 0, grounded: true, hurt: 0, slash: null, aim: { x: 1, y: 0 }, dead: false, anim: 0, now: 2, ...o };
      g.save(); g.beginPath(); g.rect(lab + i * cw, ry, cw, ch); g.clip();
      let ok = false;
      if (kind === 'b3') ok = B3.drawHero(g, { works: {}, t: 2 }, h);
      else {
        const works = kind === 'rest' ? { ui: { kind: 'rest' }, rest: { room: 'A4', x: o.lampLeft ? x - 30 : x + 30 }, roomId: 'A4' } : { fade: { kind: 'hazard', t: o.ft, mid: 0.3 } };
        ok = A.HERO.draw && A.HERO.draw(g, { works, t: o.t || 2 }, h);
      }
      if (!ok) { g.fillStyle = '#f0f'; g.fillRect(x - 4, bottom - 14, 8, 8); }
      g.restore();
      g.fillStyle = '#fffbd5'; g.font = '6px monospace'; g.fillText(label, lab + i * cw + 1, ry + 7);
    });
  });
  return c;`;

SHEETS.registrar = `
  const ART = (await import('/js/core/art.js'));
  const cw = 320, ch = 240, cols = 5, lab = 54;
  const tiers = (fy) => [
    { floor: true, top: fy, low: fy, spans: [{ x0: 0, x1: cw, y: fy }] },
    { top: fy - 50, low: fy - 50, spans: [{ x0: 20, x1: 120, y: fy - 50 }, { x0: 200, x1: 300, y: fy - 50 }] },
    { top: fy - 100, low: fy - 100, spans: [{ x0: 110, x1: 210, y: fy - 100 }] },
  ];
  const R = (label, o, extra) => ({ label, o, extra });
  const rows = [
    ['wake / rest', [R('dormant', { active: false, state: 'dormant' }), R('intro', { state: 'intro' }), R('rest RECORD', {}), R('rest AUDIT', { phase: 2 }), R('rest FINAL', { phase: 3 })]],
    ['curtain', [R('tele 20%', { state: 'curtain_tele', t: 0.2 }), R('tele 90%', { state: 'curtain_tele', t: 0.9 }), R('on', { state: 'curtain_on', t: 0.1 }), R('fade', { state: 'curtain_fade', t: 0.12 }), R('tele shifted', { state: 'curtain_tele', t: 0.6, curtainShift: true, phase: 3 })]],
    ['scan', [R('tele (safe 1)', { state: 'scan_tele', t: 0.3, safe: 1, beamX: 0 }), R('tele blink', { state: 'scan_tele', t: 0.43, safe: 1, beamX: 0 }), R('go', { state: 'scan_go', t: 0.3, safe: 1, beamX: 120 }), R('go (safe 2)', { state: 'scan_go', t: 0.3, safe: 2, beamX: 230, phase: 3 }), R('go floor safe', { state: 'scan_go', t: 0.2, safe: 0, beamX: 70, phase: 2 })]],
    ['faces', [R('tele 10%', { state: 'faces_tele', t: 0.07 }), R('tele 90%', { state: 'faces_tele', t: 0.68 }), R('fire', { state: 'faces_fire', t: 0.1 }, 'faces'), R('wait', { state: 'faces_wait', t: 1 }, 'faces'), R('FINAL fire', { state: 'faces_fire', phase: 3, t: 0.1 }, 'faces')]],
    ['tier', [R('crush tele 30%', { phase: 2, state: 'tier_tele', tierKind: 'crush', t: 0.3, mark: 1 }), R('crush tele 95%', { phase: 2, state: 'tier_tele', tierKind: 'crush', t: 0.95, mark: 1 }), R('crush', { phase: 2, state: 'tier_crush', t: 0.1, mark: 1 }), R('sweep tele', { phase: 3, state: 'tier_tele', tierKind: 'sweep', t: 0.5, mark: 0 }), R('sweep', { phase: 3, state: 'tier_sweep', t: 0.2, mark: 0, beamX: 140 })]],
    ['open', [R('drop AUDIT', { phase: 2, state: 'open_drop', t: 0.3, cy: 150 }), R('open AUDIT', { phase: 2, state: 'open', open: true, t: 0.2, cy: 150 }), R('open FINAL late', { phase: 3, state: 'open', open: true, t: 1.6, cy: 150 }), R('hurt closed', { flash: 0.1, phase: 2 }), R('hurt open', { phase: 3, state: 'open', open: true, flash: 0.1, cy: 150, t: 0.3 })]],
    ['end', [R('transition AUDIT', { phase: 2, state: 'transition', t: 0.4 }), R('transition FINAL', { phase: 3, state: 'transition', t: 0.8 }), R('dying', { phase: 3, state: 'dying', active: false, t: 0.5 }), R('dying 2', { phase: 3, state: 'dying', active: false, t: 1.2 }), R('dead', { phase: 3, state: 'dead', active: false, cy: 214 })]],
  ];
  const c = document.createElement('canvas'); c.width = lab + cols * cw; c.height = rows.length * ch;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const pal = PAL.registry;
  rows.forEach(([name, cells], ri) => {
    const ry = ri * ch;
    g.fillStyle = '#171931'; g.fillRect(0, ry, lab - 2, ch); g.fillStyle = '#fffbd5'; g.font = '8px monospace'; g.fillText(name, 2, ry + 10);
    cells.forEach((cell, i) => {
      const x0 = lab + i * cw;
      g.save(); g.beginPath(); g.rect(x0, ry, cw, ch); g.clip(); g.translate(x0, ry);
      g.fillStyle = pal.far[1]; g.fillRect(0, 0, cw, ch);
      g.fillStyle = pal.far[0]; for (let x = 8; x < cw; x += 40) g.fillRect(x, 0, 14, ch);
      const fy = ch - 12, L = tiers(fy);
      g.fillStyle = pal.metal[1]; g.fillRect(0, fy, cw, 12); g.fillStyle = pal.metal[3]; g.fillRect(0, fy, cw, 1);
      for (const T of L.slice(1)) for (const s of T.spans) { g.fillStyle = pal.metal[2]; g.fillRect(s.x0, s.y, s.x1 - s.x0, 4); g.fillStyle = '#ffca42'; g.fillRect(s.x0, s.y, s.x1 - s.x0, 1); }
      const st = { name: 'registrar', A: { left: 0, right: cw, width: cw, floorY: fy, kx: 160, ky: 40 }, levels: L, ceilY: 0, cx: 160, cy: 64, phase: 1, active: true,
        state: 'rest', t: 0, time: 3, flash: 0, open: false, safe: null, mark: null, beamX: 0, beamDir: 1, curtainShift: false, tierKind: null, ...cell.o };
      if (typeof st.mark === 'number') st.mark = L[st.mark];
      st.core = { x: st.cx - 17, y: st.cy - 16, w: 34, h: 32 };
      const t = 2 + i * 0.13;
      const world = { t, works: {}, level: { isSolidAt: () => false }, player: { x: 150, y: fy - 14, w: 8, h: 14 }, hostiles: [] };
      const ok = A.BOSSES.registrar && A.BOSSES.registrar(g, world, st, t);
      if (!ok) { g.fillStyle = '#f0f'; g.fillRect(150, 50, 20, 20); }
      if (cell.extra === 'faces') [[90, 120, 1], [230, 150, -1], [200, 90, 1]].forEach(([fx, fy2, d], k) => ART.drawSprite(g, ART.frameOf('wk_reg_face', t + k * 0.1, 10), fx, fy2, { flip: d < 0 }));
      g.fillStyle = '#fffbd5'; g.fillRect(150, fy - 14, 8, 14); // the player, a placeholder block
      g.fillStyle = 'rgba(23,25,49,0.85)'; g.fillRect(0, 0, cw, 11); g.fillStyle = '#fffbd5'; g.fillText(cell.label, 3, 8);
      g.restore();
    });
  });
  return c;`;

SHEETS.regfaces = `
  const ART = (await import('/js/core/art.js'));
  const c = document.createElement('canvas'); c.width = 8 * 24 + 8; c.height = 3 * 28;
  const g = c.getContext('2d');
  [[PAL.registry.far[1]], [PAL.registry.far[0]], [PAL.registry.far[3]]].forEach(([bg], r) => {
    g.fillStyle = bg; g.fillRect(0, r * 28, c.width, 28);
    for (let i = 0; i < 8; i++) ART.drawSprite(g, ART.ART.wk_reg_face[i % 4], 16 + i * 24, r * 28 + 14, { flip: i >= 4 });
  });
  return c;`;

const SHEET_GROUP = { npcs: 'npcs', registrar: 'boss', regfaces: 'boss', props: 'props', hero: 'hero' };

// --- run ---------------------------------------------------------------------------------------------
const browser = await (await chromium()).launch();
function seedInit() { let s = 0x9e3779b9; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const P = await openPage(browser, { viewport: { width: 1440, height: 810 }, legacy: {}, init: [seedInit] });
const { page } = P;
await page.goto(`${BASE}?works=new&noscene&room=A2`);
await ready(page, 'window.JUMP.world.works');
await page.evaluate(() => { window.JUMP.manual = true; window.JUMP.noHud = true; window.JUMP.advance(2); window.JUMP.renderView(); });

const save = (name, [a, b]) => {
  const buf = u => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');
  writeFileSync(join(OUT, 'reel', `${name}.png`), buf(a));
  writeFileSync(join(OUT, 'reel', `${name}@3x.png`), buf(b));
  console.log(`reel/${name}.png`);
};
const want = n => !ONLY || ONLY.includes(n);

if (GROUPS.includes('foes'))
  for (const [kind, sheet] of Object.entries(FOE_SHEETS)) if (want(kind)) save(kind, await page.evaluate(pageFoeSheet, { kind, sheet }));
for (const [name, code] of Object.entries(SHEETS)) if (GROUPS.includes(SHEET_GROUP[name] || name) && want(name)) save(name, await page.evaluate(pageSheet, { name, code }));

if (P.errors.length) { console.error('PAGE ERRORS:\n' + P.errors.join('\n')); process.exitCode = 1; }
await browser.close();
