// M4 browser checks on the real page, driven with real key presses (Playwright):
//   settings persist across a reload and invalid settings never break startup; the Training Room
//   and its Developer tools never write the chapter save, records or analytics and never carry
//   tuning into the chapter; the open menu never fires or moves the player; pause freezes the
//   simulation; reduced effects keep the title and chapter rendering.
//
//   npm start (or any static server on JUMP_URL)
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/m4/browser-m4.mjs [--json out.json]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
const jsonOut = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null;

const checks = [], errors = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); };

const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const ready = () => page.waitForFunction(() => window.JUMP && window.JUMP.menu && window.JUMP.world);
const key = async (k, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(k); await page.waitForTimeout(80); } };
const pick = async label => {
  const { labels, cursor } = await page.evaluate(() => ({ labels: window.JUMP.menuLabels(), cursor: window.JUMP.menu.cursor }));
  const i = labels.indexOf(label);
  if (i < 0) { check(`menu offers "${label}"`, false, labels.join(', ')); return; }
  const n = labels.length, down = (i - cursor + n) % n;
  if (down <= n - down) await key('ArrowDown', down); else await key('ArrowUp', n - down);
};
const store = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));

// 1. Settings persist across a reload (changed through the real menu).
await page.goto(BASE);
await page.evaluate(() => localStorage.clear());
await page.reload(); await ready(); await page.waitForTimeout(250);
await pick('Settings'); await key('Enter');
await pick('Video'); await key('Enter');
await pick('Background parallax'); await key('ArrowRight');
await key('Escape'); await pick('Accessibility'); await key('Enter');
await pick('Screen shake'); await key('ArrowLeft', 3);
await key('Escape'); await key('Escape');
await page.reload(); await ready(); await page.waitForTimeout(250);
let st = await page.evaluate(() => JSON.parse(localStorage.getItem('jump.settings.v1') || 'null'));
const opts = await page.evaluate(() => ({ parallax: window.JUMP.env.opts.parallax }));
check('video and accessibility settings persist across a reload', st && st.values.parallax === 'reduced' && st.values.shake === 7 && opts.parallax === 'reduced', JSON.stringify(st && { p: st.values.parallax, s: st.values.shake }));

// 2. Invalid settings never break startup.
await page.evaluate(() => localStorage.setItem('jump.settings.v1', '{"v":1,"values":{"parallax":42'));
const e0 = errors.length;
await page.reload(); await ready(); await page.waitForTimeout(250);
st = await page.evaluate(() => ({ screen: window.JUMP.menu.screen, parallax: window.JUMP.env.opts.parallax }));
check('a corrupt settings record falls back to defaults without errors', st.screen === 'title' && st.parallax === 'full' && errors.length === e0, JSON.stringify(st));

// 3. Training Room + Developer tools: no save, records or analytics writes; tuning stays in training.
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('jump.trial.v1', JSON.stringify({ marker: 'untouched' })); });
await page.reload(); await ready(); await page.waitForTimeout(250);
const before = await store();
const tune0 = await page.evaluate(() => ({ cd: window.JUMP.tuning.ARSENAL.cooldownMode, mg: window.JUMP.tuning.MACHINEGUN.airMode, mom: window.JUMP.tuning.SWORD.momentumMode }));
await pick('Training Room'); await key('Enter'); await page.waitForTimeout(300);
st = await page.evaluate(() => ({ level: window.JUMP.world.levelId, chapter: !!window.JUMP.world.chapter }));
check('Training Room opens the training level without chapter state', st.level === 'test' && !st.chapter, JSON.stringify(st));
await key('Escape'); await pick('Developer tools'); await key('Enter');
for (const label of ['Refill weapons, dash, cooldowns', 'Reset dummies and targets', 'Weapon cooldowns', 'Sword dash momentum', 'Machine gun in the air', 'Turret emitters']) { await pick(label); await key('Enter'); }
const tuneT = await page.evaluate(() => ({ cd: window.JUMP.tuning.ARSENAL.cooldownMode, mg: window.JUMP.tuning.MACHINEGUN.airMode, mom: window.JUMP.tuning.SWORD.momentumMode }));
check('developer tools change tuning inside the Training Room', tuneT.cd !== tune0.cd && tuneT.mom !== tune0.mom, JSON.stringify(tuneT));
await key('Escape'); await key('Escape');
await page.keyboard.down('KeyD'); await page.waitForTimeout(400); await page.keyboard.up('KeyD');
await page.keyboard.press('KeyF'); await page.waitForTimeout(200);
const after = await store();
const changed = Object.keys({ ...before, ...after }).filter(k => before[k] !== after[k]);
check('training and developer tools write no save, records, analytics or settings', changed.length === 0, changed.join(', ') || 'no keys changed');
await key('Escape'); await pick('Return to title'); await key('Enter'); await page.waitForTimeout(250);
await pick('Tutorial'); await key('Enter'); await page.waitForTimeout(300);
const tune1 = await page.evaluate(() => ({ cd: window.JUMP.tuning.ARSENAL.cooldownMode, mg: window.JUMP.tuning.MACHINEGUN.airMode, mom: window.JUMP.tuning.SWORD.momentumMode }));
check('leaving training restores the approved tuning (nothing carried into play)', JSON.stringify(tune1) === JSON.stringify(tune0), JSON.stringify(tune1));
await page.reload(); await ready(); await page.waitForTimeout(250);
const tune2 = await page.evaluate(() => ({ cd: window.JUMP.tuning.ARSENAL.cooldownMode, mg: window.JUMP.tuning.MACHINEGUN.airMode, mom: window.JUMP.tuning.SWORD.momentumMode }));
check('developer tuning is never persisted', JSON.stringify(tune2) === JSON.stringify(tune0));

// 4. The open pause menu never fires, moves or steps the simulation (real key presses).
await page.evaluate(() => localStorage.clear());
await page.goto(`${BASE}?trial=new&room=r01`); await ready(); await page.waitForTimeout(300);
await key('Escape');
const s0 = await page.evaluate(() => { const J = window.JUMP, p = J.world.player; return { x: p.x, y: p.y, t: J.world.t, shots: JSON.stringify(J.world.stats && J.world.stats.fired), proj: (J.world.projectiles || []).length }; });
await page.keyboard.down('KeyF'); await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyD');
await page.mouse.click(900, 300);
await page.waitForTimeout(500);
await page.keyboard.up('KeyF'); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyD');
const s1 = await page.evaluate(() => { const J = window.JUMP, p = J.world.player; return { open: J.menu.open, x: p.x, y: p.y, t: J.world.t, shots: JSON.stringify(J.world.stats && J.world.stats.fired), proj: (J.world.projectiles || []).length }; });
check('the pause menu freezes the simulation and never fires or dashes', s1.open && s1.x === s0.x && s1.y === s0.y && s1.t === s0.t && s1.shots === s0.shots && s1.proj === s0.proj, JSON.stringify({ dt: s1.t - s0.t, dx: s1.x - s0.x }));

// 5. Reduced effects: everything still renders.
await page.evaluate(() => localStorage.setItem('jump.settings.v1', JSON.stringify({ v: 1, values: { parallax: 'off', detail: 'low', vignette: false, particles: 'off', reduceMotion: true, reduceFlashes: true, shake: 0, highContrast: true, largeText: true, fpsCounter: true } })));
const e1 = errors.length;
await page.goto(`${BASE}?trial=new&room=r07`); await ready();
await page.evaluate(() => { window.JUMP.manual = true; window.JUMP.advance(240); });
await page.goto(BASE); await ready(); await page.waitForTimeout(400);
check('reduced effects, high contrast and large text render the chapter and title without errors', errors.length === e1);

await browser.close();
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
const ok = checks.every(c => c.ok);
console.log(`${ok ? 'PASS' : 'FAIL'}: ${checks.filter(c => c.ok).length}/${checks.length} M4 browser checks`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ ok, checks, errors }, null, 1));
process.exit(ok ? 0 : 1);
