// Menu and HUD stills of The First Trial from the real page in headless Chromium:
// title screen (chapter entry), the first room with the HUD (hearts, weapon, timer), the pause
// menu during a run, and the title screen again with a saved run (Continue / New run).
//
//   npm start
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/chapter/stills.mjs <outDir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const OUT = resolve(process.argv[2] || 'reports/m3-first-trial/media/overview');
mkdirSync(OUT, { recursive: true });
const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.stack || e.message));
const shot = async name => {
  const url = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
  writeFileSync(join(OUT, name), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  console.log('wrote', name);
};

// Fresh profile: the title screen offers "The First Trial: Begin".
await page.goto(BASE);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForFunction(() => window.JUMP && window.JUMP.menu);
await page.waitForTimeout(600);
await shot('title-fresh.png');

// Begin: first room, banner, HUD hearts.
await page.goto(`${BASE}?trial=new`);
await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.chapter);
await page.waitForTimeout(900);
await shot('first-room-hud.png');
await page.waitForTimeout(3000);
await shot('first-room-play.png');

// Pause menu inside the chapter.
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
await shot('pause-menu.png');
await page.keyboard.press('Escape');

// With a saved run the title offers Continue and New run.
await page.goto(BASE);
await page.waitForFunction(() => window.JUMP && window.JUMP.menu);
await page.waitForTimeout(600);
await shot('title-saved-run.png');

await browser.close();
console.log(`page errors: ${errors.length}${errors.length ? ' ' + errors.join(' | ') : ''}`);
process.exit(errors.length ? 1 : 0);
