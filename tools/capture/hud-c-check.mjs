// HUD C visibility check (M2.1 phase 1). Renders the REAL game page in headless Chromium and
// records, for every case of the validation matrix, which weapon icons the HUD actually drew on
// the screen canvas, plus a full screenshot and a nearest-neighbour enlarged HUD crop.
//
//   npm start
//   PLAYWRIGHT_CORE=/path/to/playwright-core [JUMP_QUERY='cam=D&hud=C'] \
//     node tools/capture/hud-c-check.mjs <outDir> [viewport WxH]
//
// Cases are set up by changing game state directly (ammo, cooldowns, hook, loadout order),
// not by human play. The debug overlay is OFF in every capture.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
const EXTRA = process.env.JUMP_QUERY ? `&${process.env.JUMP_QUERY}` : '';
const OUT = resolve(process.argv[2] || 'reports/m2.1-final-approval/media/hud-check');
const [VW, VH] = (process.argv[3] || '1920x1080').split('x').map(Number);
mkdirSync(OUT, { recursive: true });

const MODES = ['manual', 'assisted', 'sequence'];
// [id, description, setup(J, w)] - run inside the page after a refill at sandbox station B.
const CASES = [
  ['rpg', 'RPG selected, ready', 'sel("rpg")'],
  ['rpg-cooldown', 'RPG recovering (cooldown)', 'sel("rpg"); a.cd.rpg = 0.6'],
  ['hook', 'Hook selected, idle', 'sel("hook")'],
  ['pistol', 'Pistol loaded', 'sel("pistol")'],
  ['pistol-empty', 'Pistol empty', 'sel("pistol"); p.charges.pistol = 0'],
  ['sniper', 'Sniper loaded', 'sel("sniper")'],
  ['sniper-empty', 'Sniper empty', 'sel("sniper"); p.charges.sniper = 0'],
  ['mg-full', 'MG full magazine (last slot in the order)', 'sel("machinegun")'],
  ['mg-partial', 'MG partly used (20/50)', 'sel("machinegun"); p.charges.machinegun = 20'],
  ['mg-empty', 'MG empty', 'sel("machinegun"); p.charges.machinegun = 0'],
  ['next-empty', 'Pistol selected, the next weapons (sniper, MG) are empty', 'sel("pistol"); p.charges.sniper = 0; p.charges.machinegun = 0'],
  ['one-loaded', 'Sniper selected, every other magazine weapon empty, RPG/hook removed', 'only(["pistol","sniper","machinegun"]); sel("sniper"); p.charges.pistol = 0; p.charges.machinegun = 0'],
  ['single', 'Only one weapon owned', 'only(["pistol"]); sel("pistol")'],
  ['reordered', 'Reordered loadout (MG, sniper, RPG, pistol, hook), RPG selected', 'order(["machinegun","sniper","rpg","pistol","hook"]); sel("rpg")'],
];

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(() => { try { localStorage.clear(); } catch { /* ignore */ } });
await page.goto(`${BASE}?level=test${EXTRA}`);
await page.waitForFunction(() => window.JUMP && window.JUMP.world);

const results = [];
for (const mode of MODES) {
  for (const [id, desc, setup] of CASES) {
    const info = await page.evaluate(async ({ mode, setup }) => {
      const J = window.JUMP, w = J.world, { ART } = await import('/js/core/art.js');
      const arsenalMod = await import('/js/weapons/arsenal.js');
      const cfg = await import('/js/config.js');
      J.manual = true;
      w.debug.on = false;
      J.input.down.clear();
      J.input.justPressed.clear();
      J.goToStation(1);
      // Restore the default loadout and ownership before every case.
      const a = w.arsenal, all = ['rpg', 'hook', 'pistol', 'sniper', 'machinegun'];
      const order = ids => { a.order = [...ids]; a.owned = new Set(all); a.slots = ids.map(i => arsenalMod.WEAPONS.find(x => x.id === i)); };
      const only = ids => { a.owned = new Set(ids); a.slots = a.order.filter(i => a.owned.has(i)).map(i => arsenalMod.WEAPONS.find(x => x.id === i)); };
      order(all);
      J.setSwitchMode(mode);
      J.refill();
      J.advance(30);
      const p = w.player;
      const sel = wid => { a.index = a.slots.findIndex(s => s.id === wid); };
      // eslint-disable-next-line no-new-func
      new Function('a', 'p', 'sel', 'only', 'order', setup)(a, p, sel, only, order);
      // Record every icon the HUD draws on the screen canvas during one real render.
      const names = new Map();
      for (const [k, v] of Object.entries(ART)) if (k.startsWith('icon_')) names.set(v[0], k.slice(5));
      const ctx = J.screen.ctx, orig = ctx.drawImage, drawn = [];
      ctx.drawImage = function (img, ...rest) {
        if (names.has(img)) drawn.push({ icon: names.get(img), x: rest[0], y: rest[1], w: rest[2], h: rest[3], alpha: +ctx.globalAlpha.toFixed(2) });
        return orig.call(this, img, ...rest);
      };
      J.advance(0);
      ctx.drawImage = orig;
      const pr = arsenalMod.predictNext(w);
      // Enlarged crop of the HUD corner, nearest neighbour, from the actual screen canvas.
      const S = J.screen.scale, src = J.screen.canvas;
      const cw = 150 * S, ch = 46 * S, k = Math.max(1, Math.round(900 / cw));
      const crop = document.createElement('canvas');
      crop.width = cw * k;
      crop.height = ch * k;
      const g = crop.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(src, J.screen.offX, J.screen.offY, cw, ch, 0, 0, cw * k, ch * k);
      return {
        mode: arsenalMod.switchMode(w), hud: cfg.HUD.mode, camera: cfg.CAMERA.mode, view: `${cfg.VIEW_W}x${cfg.VIEW_H}`,
        scale: S, mgAir: J.tuning.MACHINEGUN.airMode, debugOverlay: w.debug.on,
        current: a.slots[a.index] && a.slots[a.index].id,
        predicted: { kind: pr.kind, weapon: pr.weapon && pr.weapon.id, auto: pr.auto },
        hudIcons: drawn.filter(d => d.icon !== 'sword').map(d => `${d.icon}@${Math.round(d.w)}px a${d.alpha}`),
        crop: crop.toDataURL('image/png'),
      };
    }, { mode, setup });
    const base = `${mode}-${id}`;
    await page.screenshot({ path: join(OUT, `${base}.png`) });
    writeFileSync(join(OUT, `${base}-hud.png`), Buffer.from(info.crop.split(',')[1], 'base64'));
    delete info.crop;
    const weapons = new Set(info.hudIcons.map(s => s.split('@')[0]));
    results.push({ case: id, description: desc, ...info, weaponIconsOnScreen: weapons.size, files: [`${base}.png`, `${base}-hud.png`] });
  }
}
writeFileSync(join(OUT, 'hud-c-check.json'), JSON.stringify({
  note: 'Rendered in headless Chromium from game state set by script (not human gameplay). Debug overlay off.',
  url: `${BASE}?level=test${EXTRA}`, viewport: `${VW}x${VH}`, results, pageErrors: errors,
}, null, 1));
await browser.close();
const rows = results.map(r => `${r.mode.padEnd(9)} ${r.case.padEnd(13)} cur ${String(r.current).padEnd(10)} next ${String(r.predicted.weapon).padEnd(10)} ${String(r.predicted.kind).padEnd(9)} icons ${r.weaponIconsOnScreen} [${r.hudIcons.join(', ')}]`);
console.log(`${results[0].camera} ${results[0].view} scale ${results[0].scale} hud ${results[0].hud} mg ${results[0].mgAir}`);
console.log(rows.join('\n'));
console.log(`page errors: ${errors.length}`);
