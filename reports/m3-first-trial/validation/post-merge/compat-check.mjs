// Post-merge settings/save compatibility: settings written by the real M2.1 build (d67ec75,
// served on OLD) are carried as-is into the merged main build (served on NEW) and must be read
// back unchanged, for each weapon-switching mode. Then The First Trial is started and must
// keep those settings, and a chapter checkpoint save must survive a reload (Continue).
// Headless Chromium, real pages. Settings are written through each build's own code.
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
const PW = process.env.PLAYWRIGHT_CORE;
const { chromium } = await import(join(PW, 'index.mjs'));
const OLD = 'http://127.0.0.1:8094/', NEW = 'http://127.0.0.1:8093/';
const out = process.argv[2];
const browser = await chromium.launch({ headless: true });
const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`); };
const ready = p => p.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.input);

for (const mode of ['assisted', 'manual', 'sequence']) {
  // 1. M2.1 writes the settings with its own code.
  const c1 = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const p1 = await c1.newPage(); const e1 = [];
  p1.on('pageerror', e => e1.push(e.message));
  await p1.goto(`${OLD}?level=test`); await ready(p1);
  const written = await p1.evaluate(async mode => {
    localStorage.clear();
    const ar = await import('/js/weapons/arsenal.js');
    const J = window.JUMP;
    J.setSwitchMode(mode);
    ar.swapSlots(J.world, 0, 2); // a non-default loadout order, saved by M2.1
    J.input.setStickCfg({ ...J.input.stick.cfg, deadzone: 0.2 }); // pad deadzone setting
    localStorage.setItem('jump.tutorialDone', '1'); // the value M2.1 writes on finishing the tutorial
    return Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]));
  }, mode);
  check(`[${mode}] M2.1 build saved its settings`, written['jump.switchMode'] === mode && written['jump.loadout'] && written['jump.stick'] && e1.length === 0, Object.keys(written).join(','));
  await c1.close();

  // 2. The merged build starts with exactly that storage.
  const c2 = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await c2.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, written);
  const p2 = await c2.newPage(); const e2 = [];
  p2.on('pageerror', e => e2.push(e.message));
  await p2.goto(NEW); await ready(p2); await p2.waitForTimeout(300);
  const st = () => p2.evaluate(async () => {
    const ar = await import('/js/weapons/arsenal.js');
    const J = window.JUMP, r = J.world.chapter;
    return { mode: ar.switchMode(J.world), order: JSON.stringify(J.world.arsenal.order), dead: J.input.stick.cfg.deadzone, level: J.world.levelId, menu: J.menu.open && J.menu.screen, room: r && r.roomId, saved: localStorage.getItem('jump.trial.v1'), store: Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])) };
  });
  let s = await st();
  check(`[${mode}] merged build reads the M2.1 switching mode`, s.mode === mode, s.mode);
  check(`[${mode}] merged build reads the M2.1 loadout order`, s.order === written['jump.loadout'], s.order);
  check(`[${mode}] merged build reads the M2.1 pad deadzone`, s.dead === 0.2, String(s.dead));
  check(`[${mode}] tutorial-done profile opens the title over the Sandbox`, s.menu === 'title' && s.level === 'test', `${s.menu} / ${s.level}`);
  // 3. Begin The First Trial from the title (Enter on the first item) and play a little.
  await p2.keyboard.press('Enter'); await p2.waitForTimeout(400);
  await p2.keyboard.down('KeyD'); await p2.waitForTimeout(700); await p2.keyboard.up('KeyD');
  s = await st();
  check(`[${mode}] The First Trial starts and keeps the switching mode`, s.room === 'r01' && s.mode === mode, `${s.room} ${s.mode}`);
  // 4. Checkpoint save survives a reload: return to title, reload, Continue.
  await p2.reload(); await ready(p2); await p2.waitForTimeout(300);
  s = await st();
  check(`[${mode}] chapter save written and the title offers it after reload`, s.menu === 'title' && !!s.saved, s.saved ? 'save present' : 'no save');
  await p2.keyboard.press('Enter'); await p2.waitForTimeout(400);
  s = await st();
  check(`[${mode}] Continue resumes the saved run`, s.room === 'r01', String(s.room));
  const keep = ['jump.switchMode', 'jump.loadout', 'jump.stick', 'jump.tutorialDone', 'jump.autoSwap'].filter(k => k in written);
  const changed = keep.filter(k => s.store[k] !== written[k]);
  check(`[${mode}] M2.1 settings left untouched by the chapter`, changed.length === 0, changed.join(',') || keep.join(','));
  check(`[${mode}] no page errors`, e2.length === 0, e2.join(' | '));
  await c2.close();
}
await browser.close();
const pass = checks.filter(c => c.ok).length;
console.log(`${pass === checks.length ? 'PASS' : 'FAIL'}: ${pass}/${checks.length} compatibility checks`);
if (out) writeFileSync(out, JSON.stringify({ old: 'd67ec75 (M2.1)', new: 'main (merged)', checks }, null, 2));
process.exit(pass === checks.length ? 0 : 1);
