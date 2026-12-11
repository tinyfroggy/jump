// Save compatibility between the M3 build (before) and the M4 build (after), in real browsers.
//
//   PLAYWRIGHT_CORE=... BEFORE_URL=http://127.0.0.1:8080/ AFTER_URL=http://127.0.0.1:8081/ \
//     node tools/m4/save-compat.mjs [--json out.json]
//
// 1. The 100% scripted route (tools/chapter/record.mjs) is replayed in each build up to the R08
//    entry and then to the results screen; the save and records each build writes are read back.
// 2. M3 -> M4: the M3 save and records are planted in a fresh M4 profile. The M4 title must offer
//    Continue, and Continue (through the real menu, by key press) must resume the same room with
//    the same arsenal, relics, time and deaths.
// 3. M4 -> M3 (rollback): the M4-written save is planted in a fresh M3 profile and resumed with
//    ?trial=continue; M3 must also ignore the M4 settings record without errors.
// 4. The two builds must write byte-identical saves and records for the same input.
// Scripted input only; no human save data is read or written outside the throwaway profiles.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { recordRun, installReplay, ACTIONS, SEED } from '../chapter/record.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const BEFORE = process.env.BEFORE_URL || 'http://127.0.0.1:8080/';
const AFTER = process.env.AFTER_URL || 'http://127.0.0.1:8081/';
const jsonOut = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null;
const SAVE_KEY = 'jump.trial.v1', RECORDS_KEY = 'jump.trial.records.v1', SETTINGS_KEY = 'jump.settings.v1';

const R = recordRun({ mode: 'assisted', order: 'full100', tail: 240 });
const midStep = R.marks.find(m => m.type === 'room' && m.room === 'r08').step + 60;
console.log(`recorded full100: ${R.steps} steps, hash ${R.hash}; mid-run save taken at step ${midStep} (R08)`);

const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
const checks = [], errors = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); };
async function fresh() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${page.url()}: ${e.message}`));
  return { ctx, page };
}
const read = page => page.evaluate(k => k.map(x => localStorage.getItem(x)), [SAVE_KEY, RECORDS_KEY, SETTINGS_KEY]);

async function playAndRead(base) {
  const { ctx, page } = await fresh();
  await page.goto(`${base}?trial=new`);
  await page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.chapter);
  await page.evaluate(() => { window.JUMP.manual = true; });
  await page.evaluate(installReplay, { rec: R.rec, actions: ACTIONS, mode: 'assisted', seed: SEED });
  await page.evaluate(n => window.JUMP.advance(n), midStep);
  const [midSave] = await read(page);
  await page.evaluate(n => window.JUMP.advance(n), R.steps + 1 - midStep);
  const [endSave, records] = await read(page);
  const hash = await page.evaluate(() => window.__replay.finalHash);
  await ctx.close();
  return { midSave, endSave, records, hash };
}

const m3 = await playAndRead(BEFORE);
const m4 = await playAndRead(AFTER);
check('both builds replay the route identically', m3.hash === R.hash && m4.hash === R.hash, `M3 ${m3.hash}, M4 ${m4.hash}, recording ${R.hash}`);
check('M3 wrote a mid-run save and completion records', m3.midSave && m3.records, `records ${m3.records}`);
check('M4 writes a byte-identical mid-run save for the same input', m3.midSave === m4.midSave);
check('M4 writes byte-identical completion records', m3.records === m4.records);
check('M4 writes a byte-identical end-of-run save', m3.endSave === m4.endSave);
const saved = JSON.parse(m3.midSave);

// M3 save -> M4 title -> Continue (real menu, key press).
{
  const { ctx, page } = await fresh();
  await page.goto(AFTER);
  await page.evaluate(([s, r, ks, kr]) => { localStorage.clear(); localStorage.setItem(ks, s); localStorage.setItem(kr, r); }, [m3.midSave, m3.records, SAVE_KEY, RECORDS_KEY]);
  await page.reload();
  await page.waitForFunction(() => window.JUMP && window.JUMP.menu && window.JUMP.menu.open);
  const labels = await page.evaluate(() => window.JUMP.menuLabels());
  check('M4 title offers Continue for an M3 save (first row)', labels[0] === 'Continue', labels.join(' | '));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.JUMP.world.chapter && window.JUMP.world.chapter.roomId && !window.JUMP.menu.open, null, { timeout: 10000 });
  const run = await page.evaluate(() => { const c = window.JUMP.world.chapter; return { room: c.roomId, owned: [...c.owned].sort(), relics: [...c.relics].sort(), time: c.time, deaths: c.deaths }; });
  check('Continue resumes the saved room', run.room === saved.checkpoint.room, `${run.room} vs ${saved.checkpoint.room}`);
  check('Continue restores the arsenal, relics and deaths', JSON.stringify(run.owned) === JSON.stringify([...saved.owned].sort()) && JSON.stringify(run.relics) === JSON.stringify([...saved.relics].sort()) && run.deaths === saved.deaths, `owned ${run.owned.join(',')}; relics ${run.relics.length}`);
  check('Continue restores the run time', Math.abs(run.time - saved.time) < 0.5, `${run.time.toFixed(2)} vs ${saved.time.toFixed(2)}`);
  const [, recAfter] = await read(page);
  check('M4 keeps the M3 records untouched on load', recAfter === m3.records);
  await ctx.close();
}

// M4 save + M4 settings -> M3 (rollback).
{
  const { ctx, page } = await fresh();
  await page.goto(AFTER);
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload();
  await page.waitForFunction(() => window.JUMP && window.JUMP.menu);
  const settings = await page.evaluate(k => localStorage.getItem(k) || JSON.stringify({ v: 1, values: { parallax: 'reduced', largeText: true }, controls: {} }), SETTINGS_KEY);
  await ctx.close();
  const b = await fresh();
  await b.page.goto(BEFORE);
  await b.page.evaluate(([s, r, st, ks, kr, kst]) => { localStorage.clear(); localStorage.setItem(ks, s); localStorage.setItem(kr, r); localStorage.setItem(kst, st); }, [m4.midSave, m4.records, settings, SAVE_KEY, RECORDS_KEY, SETTINGS_KEY]);
  const before = errors.length;
  await b.page.goto(`${BEFORE}?trial=continue`);
  await b.page.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.chapter && window.JUMP.world.chapter.roomId, null, { timeout: 10000 });
  const run = await b.page.evaluate(() => { const c = window.JUMP.world.chapter; return { room: c.roomId, owned: [...c.owned].sort(), deaths: c.deaths }; });
  check('M3 resumes an M4-written save (rollback)', run.room === saved.checkpoint.room && JSON.stringify(run.owned) === JSON.stringify([...saved.owned].sort()), `${run.room}; owned ${run.owned.join(',')}`);
  check('M3 ignores the M4 settings record without errors', errors.length === before);
  await b.ctx.close();
}

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' / '));
const ok = checks.every(c => c.ok);
console.log(`${ok ? 'PASS' : 'FAIL'}: ${checks.filter(c => c.ok).length}/${checks.length} save-compatibility checks`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ ok, recordingHash: R.hash, midStep, checks, errors }, null, 1));
await browser.close();
process.exit(ok ? 0 : 1);
