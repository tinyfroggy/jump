// Browser smoke test of The First Trial's entry, menus and persistence, driven with real key
// presses in headless Chromium (the page as a player gets it, no developer hooks for the flow):
//   fresh title -> Begin -> pause -> Restart from checkpoint -> Return to title -> Continue
//   -> Export play data (download) -> title -> New run (confirm) -> corrupt save -> Tutorial
//   -> Sandbox -> developer room entry flagged. Fails on any page error.
//
//   npm start
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/chapter/browser-smoke.mjs [--json out.json]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.stack || e.message));
const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`); };
const st = () => page.evaluate(() => {
  const J = window.JUMP, r = J.world.chapter;
  return { menuOpen: J.menu.open, screen: J.menu.screen, cursor: J.menu.cursor, level: J.world.levelId, room: r && r.roomId, hp: r && r.hp, fade: r && r.fade && r.fade.kind, dev: !!(r && r.flags.has('dev')), saved: localStorage.getItem('jump.trial.v1') };
});
const key = async (k, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await page.waitForTimeout(90); } };
const ready = () => page.waitForFunction(() => window.JUMP && window.JUMP.menu && window.JUMP.world);

// 1. Fresh profile: title screen with "The First Trial: Begin" first.
await page.goto(BASE);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('jump.loadout', JSON.stringify(['rpg', 'pistol', 'sniper', 'hook', 'machinegun'])); localStorage.setItem('jump.switchMode', 'manual'); });
await page.reload(); await ready(); await page.waitForTimeout(300);
let s = await st();
check('fresh start opens the title screen', s.menuOpen && s.screen === 'title' && !s.room, JSON.stringify({ screen: s.screen }));

// 2. Begin.
await key('Enter'); await page.waitForTimeout(400);
s = await st();
check('Begin starts the chapter in the first room', !s.menuOpen && s.room === 'r01' && s.hp === 3 && !s.dev, `${s.room} hp ${s.hp}`);
await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyD');

// 3. Pause, Restart from checkpoint (4th item).
await key('Escape'); s = await st();
check('Escape pauses (pause menu open)', s.menuOpen && s.screen === 'main');
await key('ArrowDown', 3); await key('Enter'); await page.waitForTimeout(80);
s = await st();
check('Restart from checkpoint closes the menu and runs the retry fade', !s.menuOpen && (s.fade === 'retry' || s.fade === null), `fade ${s.fade}`);
await page.waitForTimeout(700);
const x0 = await page.evaluate(() => window.JUMP.world.player.x);
check('retry puts the player back at the room entry', x0 < 80, `x ${x0.toFixed(1)}`);

// 4. Return to title (last item), Continue.
await key('Escape'); await key('ArrowUp'); await key('Enter'); await page.waitForTimeout(300);
s = await st();
check('Return to title shows the title with a saved run', s.menuOpen && s.screen === 'title' && !s.room && !!s.saved);
const dl0 = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
await key('ArrowUp'); await key('Enter'); // last title item: Export play data (there is play data now)
const d0 = await dl0;
s = await st();
check('the title screen exports play data and stays open', d0 && d0.suggestedFilename() === 'first-trial-analytics.json' && s.menuOpen && s.screen === 'title', d0 ? d0.suggestedFilename() : 'no download');
await key('ArrowDown'); // wrap back to the first item (Continue)
await key('Enter'); await page.waitForTimeout(400);
s = await st();
check('Continue resumes the saved run', !s.menuOpen && s.room === 'r01');

// 5. Export play data (download).
await key('Escape'); await key('ArrowDown', 6);
const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
await key('Enter');
const d = await dl;
let exported = null;
if (d) { const p = await d.path(); try { exported = JSON.parse((await import('node:fs')).readFileSync(p, 'utf8')); } catch { exported = null; } }
check('Export play data downloads a local JSON file', d && d.suggestedFilename() === 'first-trial-analytics.json' && exported && Array.isArray(exported.events || (exported.session && exported.session.events) || exported.sessions), d ? d.suggestedFilename() : 'no download');

// 6. Title, New run (needs confirmation).
await key('Escape'); await key('ArrowUp'); await key('Enter'); await page.waitForTimeout(300);
await key('ArrowDown'); await key('Enter'); await page.waitForTimeout(150);
s = await st();
check('New run asks for confirmation', s.menuOpen && s.screen === 'confirm');
await key('ArrowUp'); await key('Enter'); await page.waitForTimeout(400);
s = await st();
check('confirming New run starts a fresh run in the first room', !s.menuOpen && s.room === 'r01');

// 7. Unrelated preferences untouched by all of the above.
const prefs = await page.evaluate(() => ({ loadout: localStorage.getItem('jump.loadout'), mode: localStorage.getItem('jump.switchMode') }));
check('loadout order and switching preference are untouched', prefs.loadout === JSON.stringify(['rpg', 'pistol', 'sniper', 'hook', 'machinegun']) && prefs.mode === 'manual', JSON.stringify(prefs));

// 8. Corrupt save: startup still reaches the title, offering Begin (fresh), no errors.
await page.evaluate(() => localStorage.setItem('jump.trial.v1', '{"v":1,"room":"r99",'));
const before = errors.length;
await page.goto(BASE); await ready(); await page.waitForTimeout(300);
s = await st();
check('a corrupt save does not break startup', s.menuOpen && s.screen === 'title' && errors.length === before);
await key('Enter'); await page.waitForTimeout(400);
s = await st();
check('after a corrupt save, the first title item starts a fresh run', s.room === 'r01' && s.hp === 3);

// 9. Tutorial and Sandbox still load from the title and carry no chapter state.
await page.goto(BASE); await ready(); await page.waitForTimeout(300);
const titleIdx = async label => page.evaluate(l => {
  const names = ['The First Trial: Continue', 'The First Trial: New run', 'Tutorial', 'Sandbox (test room)'];
  return names.indexOf(l);
}, label);
await key('ArrowDown', await titleIdx('Tutorial')); await key('Enter'); await page.waitForTimeout(400);
s = await st();
check('Tutorial loads from the title without chapter state', s.level === 'tutorial' && !s.room, s.level);
await page.goto(BASE); await ready(); await page.waitForTimeout(300);
await key('ArrowDown', await titleIdx('Sandbox (test room)')); await key('Enter'); await page.waitForTimeout(400);
s = await st();
check('Sandbox loads from the title without chapter state', s.level === 'test' && !s.room, s.level);

// 10. Developer room entry is flagged.
await page.goto(`${BASE}?trial=new&room=r10`); await ready(); await page.waitForTimeout(300);
s = await st();
check('developer room entry (?room=) is flagged dev', s.room === 'r10' && s.dev);

await browser.close();
check('no page errors', errors.length === 0, errors.join(' | '));
const ok = checks.every(c => c.ok);
console.log(`${ok ? 'PASS' : 'FAIL'}: ${checks.filter(c => c.ok).length}/${checks.length} browser checks`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ ok, checks, errors }, null, 1));
process.exit(ok ? 0 : 1);
