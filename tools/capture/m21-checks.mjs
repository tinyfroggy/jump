// M2.1 combined browser validation (reports/m2.1-final-approval/04 and 05).
//
//   npm start
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/capture/m21-checks.mjs <outDir>
//
// Every check loads the real game in headless Chromium. Launch checks use NO URL parameters
// unless the check is about a URL parameter. Keyboard menu navigation uses real browser key
// events (page.keyboard). Gamepad navigation uses a MOCKED navigator.getGamepads (software path
// only, not a physical controller). All input here is scripted, not human gameplay.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
const OUT = resolve(process.argv[2] || 'reports/m2.1-final-approval/media/checks');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];
const errors = [];
let failed = 0;

function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? `  ${JSON.stringify(detail)}` : ''}`);
}

// A context = a browser profile. `storage` pre-seeds localStorage before the game script runs.
async function open({ query = '', storage = null, viewport = { width: 1920, height: 1080 }, pad = false, context = null } = {}) {
  const ctx = context || await browser.newContext({ viewport, deviceScaleFactor: 1 });
  if (storage) {
    await ctx.addInitScript(s => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      localStorage.clear();
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    }, storage);
  }
  if (pad) {
    await ctx.addInitScript(() => {
      // MOCKED standard-mapping gamepad, driven by window.__pad.
      const pad = { id: 'Synthetic Pad (mock)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
        axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      window.__pad = pad;
      navigator.getGamepads = () => [pad];
    });
  }
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(`${BASE}${query}`);
  await page.waitForFunction(() => window.JUMP && window.JUMP.world);
  await page.waitForTimeout(300);
  return { ctx, page };
}

const state = page => page.evaluate(() => {
  const J = window.JUMP, w = J.world, a = w.arsenal;
  return {
    level: w.level.def.id, camera: J.tuning.CAMERA ? J.tuning.CAMERA.mode : undefined,
    view: [J.screen.view.width, J.screen.view.height], scale: J.screen.scale,
    hud: J.hud.mode, mgAir: J.tuning.MACHINEGUN.airMode, sequenceMg: J.tuning.ARSENAL.sequenceMg,
    switching: a.sequence ? 'sequence' : a.autoSwap ? 'assisted' : 'manual',
    saved: localStorage.getItem('jump.switchMode'), legacy: localStorage.getItem('jump.autoSwap'),
    weapon: a.slots[a.index] ? a.slots[a.index].id : null, menu: J.menu.open ? J.menu.screen : null,
  };
});

const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) });

const approved = s => s.view[0] === 480 && s.view[1] === 270 && s.hud === 'C' && s.mgAir === 'ground' && s.sequenceMg === 'release';

// 1. Normal launch, fresh profile, no URL parameters: the tutorial with every approved default.
{
  const { ctx, page } = await open({ storage: {} });
  const s = await state(page);
  check('normal launch (fresh profile, no URL): tutorial, D 480x270, HUD C, MG ground, Assisted, release', s.level === 'tutorial' && approved(s) && s.switching === 'assisted' && s.scale === 4, s);
  await shot(page, '01-normal-launch-tutorial');
  // Respawn, menu round trip.
  await page.evaluate(() => window.JUMP.respawn());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  const s2 = await state(page);
  check('respawn + pause menu round trip keep the approved defaults', approved(s2) && s2.menu === null, s2);
  await ctx.close();
}

// 2. Returning player (tutorial done), no URL: sandbox with the defaults; stations I-L.
{
  const { ctx, page } = await open({ storage: { 'jump.tutorialDone': '1' } });
  const s = await state(page);
  check('returning player, no URL: sandbox with the approved defaults', s.level === 'test' && approved(s) && s.switching === 'assisted', s);
  await shot(page, '02-sandbox-launch');
  for (const [i, id] of [[8, 'I'], [9, 'J'], [10, 'K'], [11, 'L']]) {
    await page.evaluate(k => { window.JUMP.goToStation(k); }, i);
    await page.waitForTimeout(700);
    const st = await state(page);
    check(`station ${id}: approved defaults intact`, approved(st), { view: st.view, hud: st.hud });
    await shot(page, `03-station-${id}`);
  }
  // Level change through the menu actions (tutorial and back).
  await page.evaluate(() => window.JUMP.loadLevel('tutorial'));
  await page.waitForTimeout(200);
  await page.evaluate(() => window.JUMP.loadLevel('test'));
  const s3 = await state(page);
  check('level changes keep the approved defaults', approved(s3), s3);
  await ctx.close();
}

// 3. Existing profiles: legacy auto-swap migration, saved modes, corrupt values.
for (const [label, storage, expect] of [
  ['legacy auto-swap OFF (M1/M2 profile)', { 'jump.tutorialDone': '1', 'jump.autoSwap': '0' }, 'manual'],
  ['legacy auto-swap ON', { 'jump.tutorialDone': '1', 'jump.autoSwap': '1' }, 'assisted'],
  ['saved sequence', { 'jump.tutorialDone': '1', 'jump.switchMode': 'sequence' }, 'sequence'],
  ['corrupt saved value', { 'jump.tutorialDone': '1', 'jump.switchMode': '{"oops":1}' }, 'assisted'],
  ['legacy garbage', { 'jump.tutorialDone': '1', 'jump.autoSwap': 'yes' }, 'assisted'],
]) {
  const { ctx, page } = await open({ storage });
  const s = await state(page);
  check(`existing profile, ${label} -> ${expect}`, s.switching === expect && approved(s), { switching: s.switching, saved: s.saved, legacy: s.legacy });
  if (label.startsWith('legacy auto-swap OFF')) {
    await page.reload();
    await page.waitForFunction(() => window.JUMP && window.JUMP.world);
    const r = await state(page);
    check('  ... after reload: still manual, migrated key written', r.switching === 'manual' && r.saved === 'manual', { switching: r.switching, saved: r.saved });
  }
  await ctx.close();
}

// 4. Settings menu with real keyboard events; persistence across a reload.
{
  const { ctx, page } = await open({ storage: { 'jump.tutorialDone': '1' } });
  const key = async k => { await page.keyboard.press(k); await page.waitForTimeout(60); };
  await key('Escape');
  await shot(page, '04-menu-main');
  for (let i = 0; i < 3; i++) await key('ArrowDown');
  await key('Enter');
  const m = await state(page);
  check('keyboard: Weapon switching opens the selector', m.menu === 'switching', m.menu);
  await key('ArrowDown');
  await shot(page, '04-menu-switching-selector');
  await key('Enter');
  const s = await state(page);
  check('keyboard: choosing SEQUENCE applies and saves it', s.switching === 'sequence' && s.saved === 'sequence' && s.menu === 'main', s);
  await key('Escape');
  await page.reload();
  await page.waitForFunction(() => window.JUMP && window.JUMP.world);
  const r = await state(page);
  check('reload: SEQUENCE persisted', r.switching === 'sequence', r);
  await page.evaluate(() => window.JUMP.goToStation(1));
  await page.waitForTimeout(500);
  await shot(page, '04-after-reload-sequence-hud');
  // Loadout screen at 480x270.
  await key('Escape');
  await key('ArrowDown');
  await key('Enter');
  await shot(page, '04-menu-loadout');
  await key('Escape');
  await key('Escape');
  await ctx.close();
}

// 5. Mocked gamepad: Start, D-pad down x3, A, D-pad down, A, B (software path only).
{
  const { ctx, page } = await open({ storage: { 'jump.tutorialDone': '1', 'jump.switchMode': 'manual' }, pad: true });
  const btn = async i => {
    await page.evaluate(k => { window.__pad.buttons[k] = { pressed: true, value: 1 }; window.__pad.timestamp++; }, i);
    await page.waitForTimeout(80);
    await page.evaluate(k => { window.__pad.buttons[k] = { pressed: false, value: 0 }; window.__pad.timestamp++; }, i);
    await page.waitForTimeout(80);
  };
  await btn(9); // Start
  const o = await state(page);
  check('mocked pad: Start opens the pause menu', o.menu === 'main', o.menu);
  for (let i = 0; i < 3; i++) await btn(13); // D-pad down
  await btn(0); // A
  const m = await state(page);
  check('mocked pad: A opens the switching selector on the current mode', m.menu === 'switching', m.menu);
  await btn(13);
  await btn(0);
  const s = await state(page);
  check('mocked pad: D-pad + A chooses ASSISTED (saved)', s.switching === 'assisted' && s.saved === 'assisted', { switching: s.switching, saved: s.saved });
  await btn(1); // B closes
  const c = await state(page);
  check('mocked pad: B closes the menu', c.menu === null, c.menu);
  await ctx.close();
}

// 6. URL / dev overrides never overwrite the saved preference.
{
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const seeded = await open({ context: ctx, storage: { 'jump.tutorialDone': '1', 'jump.switchMode': 'manual' }, query: '?switch=sequence' });
  const s = await state(seeded.page);
  check('?switch=sequence applies for the session only', s.switching === 'sequence' && s.saved === 'manual', { switching: s.switching, saved: s.saved });
  await seeded.page.goto(BASE);
  await seeded.page.waitForFunction(() => window.JUMP && window.JUMP.world);
  const r = await state(seeded.page);
  check('without the parameter the saved MANUAL is back', r.switching === 'manual', r.switching);
  await seeded.page.goto(`${BASE}?cam=A&hud=A&mg=current`);
  await seeded.page.waitForFunction(() => window.JUMP && window.JUMP.world);
  const d = await state(seeded.page);
  check('dev URL overrides (?cam=A&hud=A&mg=current) still work', d.view[0] === 384 && d.hud === 'A' && d.mgAir === 'current', d);
  await seeded.page.goto(BASE);
  await seeded.page.waitForFunction(() => window.JUMP && window.JUMP.world);
  const back = await state(seeded.page);
  check('... and are not remembered (next launch is D / C / ground again)', approved(back), back);
  await ctx.close();
}

// 7. Window sizes and live resize (integer scale only, HUD in the frame).
{
  const { ctx, page } = await open({ storage: { 'jump.tutorialDone': '1' }, viewport: { width: 1920, height: 1080 } });
  await page.evaluate(() => window.JUMP.goToStation(1));
  for (const [w, h, S] of [[1920, 1080, 4], [1280, 720, 2], [1366, 768, 2], [2560, 1440, 5], [1440, 900, 3], [960, 540, 2], [800, 600, 1]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    const s = await state(page);
    check(`resize ${w}x${h}: integer scale ${S}, view 480x270`, s.scale === S && s.view[0] === 480, { scale: s.scale });
    await shot(page, `05-resize-${w}x${h}`);
  }
  await ctx.close();
}

writeFileSync(join(OUT, 'm21-checks.json'), JSON.stringify({
  input: 'SCRIPTED: real browser keyboard events and a MOCKED gamepad; not human play, not a physical controller',
  results, errors,
}, null, 1));
console.log(`\n${results.length - failed}/${results.length} checks passed, page errors: ${errors.length}`);
for (const e of errors) console.log('  ' + e);
await browser.close();
process.exit(failed ? 1 : 0);
