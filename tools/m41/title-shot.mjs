// M4.1: title (home) screen captures at native 480x270 (x2 page), optional reduced motion and
// several times, for the home-screen competition and the gallery.
//   node tools/m41/title-shot.mjs <outPrefix> [--url U] [--q extra] [--times 0,1.5,3]
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const args = process.argv.slice(2), opt = (k, d) => args.includes(k) ? args[args.indexOf(k) + 1] : d;
const out = resolve(args[0]); mkdirSync(dirname(out), { recursive: true });
const BASE = opt('--url', 'http://127.0.0.1:8082/'), extra = opt('--q', ''), times = opt('--times', '0').split(',').map(Number);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', e => console.log('PAGE ERROR', e.message));
await page.goto(BASE + '?' + extra);
await page.evaluate(() => localStorage.clear());
await page.goto(BASE + '?' + extra);
await page.waitForFunction(() => window.JUMP && window.JUMP.menu && window.JUMP.menu.open);
await page.evaluate(() => { window.JUMP.manual = true; });
for (const t of times) {
  await page.evaluate(t => { const J = window.JUMP; J.homeT = t; J.renderView(); }, t);
  const url = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
  writeFileSync(`${out}-t${t}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
console.log('ok');
