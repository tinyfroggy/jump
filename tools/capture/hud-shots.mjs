// HUD comparison screenshots (M2 phase 6). SCRIPTED INPUT, not human gameplay.
//
//   npm start
//   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/capture/hud-shots.mjs [outDir]
//
// Each situation is replayed from the same start with identical inputs, once per HUD mode
// (A full row, B current only, C current + next) and switching mode, and the full game canvas
// (HUD included) is captured at the same simulation step. 1152x648 = 3x pixel scale.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PW = process.env.PLAYWRIGHT_CORE || 'playwright-core';
const { chromium } = await import(PW.startsWith('/') ? join(PW, 'index.mjs') : PW);
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8080/';
const OUT = resolve(process.argv[2] || 'reports/m2-game-feel/media/hud');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1152, height: 648 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(`${BASE}?level=test`);
await page.waitForFunction(() => window.JUMP && window.JUMP.world);

// Situations: a list of [steps, action] run through the real input path (key codes).
const SITUATIONS = {
  // Station B: pistol selected, running jump, pistol fired backwards; captured in the air.
  'pistol-air': { station: 1, select: 'pistol', script: [[0, 'down', 'KeyD'], [40, 'down', 'Space'], [55, 'aim', 165], [55, 'tap', 'Mouse0'], [95, 'shot']] },
  // Station D: machine gun, walk off the ledge, fire down; captured mid-magazine.
  'mg-mid': { station: 3, select: 'machinegun', script: [[0, 'down', 'KeyD'], [30, 'aim', 90], [30, 'down', 'Mouse0'], [80, 'shot']] },
  // Station B: RPG selected on the ground (no magazine: assisted auto-swap never triggers).
  'rpg-ground': { station: 1, select: 'rpg', script: [[30, 'shot']] },
};
const SWITCHES = ['assisted', 'sequence', 'manual'];
const HUDS = ['A', 'B', 'C'];

const shots = [];
for (const [name, sit] of Object.entries(SITUATIONS)) {
  for (const sw of SWITCHES) {
    for (const hud of HUDS) {
      const info = await page.evaluate(({ sit, sw, hud }) => {
        const J = window.JUMP, w = J.world;
        J.manual = true;
        J.hud.mode = hud;
        J.input.down.clear();
        J.input.justPressed.clear();
        J.goToStation(sit.station);
        // The switching mode is set for this run only and restored afterwards (assisted is
        // the stored default here; manual is passed explicitly and put back below).
        J.setSwitchMode(sw);
        const i = w.arsenal.slots.findIndex(s => s.id === sit.select);
        J.switchWeapon(i);
        J.advance(60);
        let aim = null;
        const point = () => {
          if (!aim) return;
          const p = w.player, s = J.screen, cam = w.viewCam || w.cam;
          const wx = p.x + p.w / 2 + p.facing + aim.x * 60, wy = p.y + 6 + aim.y * 60;
          J.input.padActive = false;
          J.input.mouseX = ((wx - cam.x) * s.scale + s.offX) / devicePixelRatio;
          J.input.mouseY = ((wy - cam.y) * s.scale + s.offY) / devicePixelRatio;
        };
        const end = sit.script[sit.script.length - 1][0];
        for (let t = 0; t <= end; t++) {
          const taps = [];
          for (const [at, op, arg] of sit.script) {
            if (at !== t) continue;
            if (op === 'down') J.input.press(arg);
            if (op === 'tap') { J.input.press(arg); taps.push(arg); }
            if (op === 'aim') { const r = arg * Math.PI / 180; aim = { x: Math.cos(r), y: Math.sin(r) }; }
          }
          point();
          J.advance(1);
          for (const c of taps) J.input.down.delete(c);
        }
        const cur = w.arsenal.slots[w.arsenal.index].id;
        J.input.down.clear();
        return { current: cur, grounded: w.player.grounded };
      }, { sit, sw, hud });
      const file = `hud-${name}-${sw}-${hud}.png`;
      await page.screenshot({ path: join(OUT, file) });
      shots.push({ file, situation: name, switching: sw, hud, ...info });
    }
  }
}
await page.evaluate(() => {
  const J = window.JUMP;
  J.setSwitchMode('assisted');
  J.hud.mode = 'A';
});
writeFileSync(join(OUT, 'hud-shots.json'), JSON.stringify({ note: 'SCRIPTED INPUT screenshots (not human gameplay)', shots, pageErrors: errors }, null, 1));
await browser.close();
console.log(`${shots.length} screenshots, page errors: ${errors.length}`);
