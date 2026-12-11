// M4 scripted-input videos of the menus, settings, Continue / New Run, Training Room and
// Tutorial, rendered by the real game in headless Chromium.
//
//   PLAYWRIGHT_CORE=... JUMP_URL=http://127.0.0.1:8081/ node tools/m4/capture-ui.mjs <outDir> [scene ...]
//
// Time is virtual: performance.now() and requestAnimationFrame are replaced (init script) by a
// clock the driver advances 1/30 s per video frame, then the game's own frame loop runs once and
// the canvas is saved. Playback is therefore real speed however slow the capture machine is, and
// the menus, home scene and simulation run exactly as they do for a player at 30 fps.
// Input is real keyboard events (Playwright), scripted below. Every frame of the encoded video
// carries a "SCRIPTED INPUT" label: none of this is human play.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const BASE = process.env.JUMP_URL || 'http://127.0.0.1:8081/';
const args = process.argv.slice(2);
const OUT = resolve(args[0] || 'reports/m4-visual-identity/media/menus');
const FPS = 30, W = 1440, H = 810; // 3x the 480x270 view: integer scale fills the frame
const LABEL = 'SCRIPTED INPUT - not human play';

const CLOCK = () => {
  let t = 1000;
  const cbs = [];
  Object.defineProperty(performance, 'now', { value: () => t, configurable: true });
  window.requestAnimationFrame = cb => { cbs.push(cb); return cbs.length; };
  window.__vt = { tick(ms) { t += ms; for (const cb of cbs.splice(0)) cb(t); } };
};

// --- scene driver -------------------------------------------------------------------------------
class Shot {
  constructor(page, dir) { this.page = page; this.dir = dir; this.n = 0; }
  async frame() {
    const url = await this.page.evaluate(ms => { window.__vt.tick(ms); return document.querySelector('canvas').toDataURL('image/png'); }, 1000 / FPS);
    writeFileSync(join(this.dir, `f${String(this.n++).padStart(6, '0')}.png`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  }
  async wait(s) { for (let i = 0, n = Math.round(s * FPS); i < n; i++) await this.frame(); }
  async tap(key, after = 0.22) { await this.page.keyboard.down(key); await this.frame(); await this.frame(); await this.page.keyboard.up(key); await this.wait(after); }
  async hold(keys, s) { for (const k of keys) await this.page.keyboard.down(k); await this.wait(s); for (const k of keys) await this.page.keyboard.up(k); }
  async down(k) { await this.page.keyboard.down(k); }
  async up(k) { await this.page.keyboard.up(k); }
  async state() { return this.page.evaluate(() => ({ labels: window.JUMP.menuLabels(), cursor: window.JUMP.menu.cursor, screen: window.JUMP.menu.screen, open: window.JUMP.menu.open })); }
  // Moves the cursor to a row by label with visible arrow presses.
  async pick(label, enter = true) {
    for (let i = 0; i < 24; i++) {
      const s = await this.state();
      if (s.labels[s.cursor] === label) { if (enter) await this.tap('Enter', 0.5); return; }
      const want = s.labels.indexOf(label);
      if (want < 0) throw new Error(`no row "${label}" on ${s.screen}: ${s.labels.join(' | ')}`);
      await this.tap(want > s.cursor ? 'ArrowDown' : 'ArrowUp', 0.18);
    }
    throw new Error(`could not reach "${label}"`);
  }
}

const SCENES = {
  // Title screen atmosphere, fresh profile (no save, so New Run is first and there is no Continue).
  'menu-atmosphere': async s => { await s.wait(10); },

  // Settings: every page, a few changes (restored before leaving), credits.
  'menu-settings': async s => {
    await s.wait(2);
    await s.pick('Settings');
    await s.wait(1);
    await s.pick('Video'); await s.wait(0.8);
    await s.pick('Background parallax', false);
    for (let i = 0; i < 3; i++) await s.tap('ArrowRight', 0.6);
    await s.tap('Escape', 0.6);
    await s.pick('Audio'); await s.wait(0.6);
    await s.pick('Music', false);
    for (let i = 0; i < 3; i++) await s.tap('ArrowLeft', 0.25);
    for (let i = 0; i < 3; i++) await s.tap('ArrowRight', 0.25);
    await s.tap('Escape', 0.6);
    await s.pick('Controls'); await s.wait(1);
    for (let i = 0; i < 6; i++) await s.tap('ArrowDown', 0.3);
    await s.tap('Escape', 0.6);
    await s.pick('Accessibility'); await s.wait(0.8);
    await s.pick('Large text', false);
    await s.tap('ArrowRight', 1.6);
    await s.tap('ArrowRight', 0.8);
    await s.pick('High contrast', false);
    await s.tap('ArrowRight', 1.6);
    await s.tap('ArrowRight', 0.8);
    await s.tap('Escape', 0.6);
    await s.tap('Escape', 0.8);
    await s.pick('Credits'); await s.wait(3);
    await s.tap('Escape', 1.5);
  },

  // New Run with no save starts directly; after some play, Continue appears with a save preview,
  // and New Run asks for confirmation with No selected. No keeps the save; Continue resumes.
  'menu-continue-newrun': async s => {
    await s.wait(1.5);
    await s.pick('New Run');
    await s.wait(2.5);
    await s.hold(['KeyD'], 1.2);
    await s.down('KeyD'); await s.tap('Space', 0.6); await s.up('KeyD');
    await s.hold(['KeyD'], 1.0);
    await s.wait(0.6);
    await s.tap('Escape', 1.0);
    await s.pick('Return to title');
    await s.wait(3);
    await s.pick('New Run');
    await s.wait(2.2);   // the confirmation, No highlighted
    await s.tap('Enter', 1.2); // No: back to the title, the save kept
    await s.pick('Continue');
    await s.wait(3);
  },

  // Training Room: weapons and movement, then Developer tools in the pause menu (hitboxes on,
  // then the approved tuning restored).
  'training-devtools': async s => {
    await s.wait(1.5);
    await s.pick('Training Room');
    await s.wait(1.5);
    await s.hold(['KeyD'], 1.0);
    await s.down('KeyD'); await s.tap('Space', 0.25); await s.tap('Space', 0.5); await s.up('KeyD');
    await s.tap('KeyF', 0.4); await s.tap('KeyF', 0.4);
    await s.tap('KeyE', 0.3); await s.tap('KeyF', 0.5);
    await s.tap('ShiftLeft', 0.5);
    await s.hold(['KeyA'], 0.8);
    await s.tap('Escape', 0.8);
    await s.pick('Developer tools'); await s.wait(1.2);
    await s.pick('Hitboxes', false); await s.tap('Enter', 0.8);
    await s.pick('Movement diagnostics', false); await s.wait(1.2);
    await s.tap('Escape', 0.4); await s.tap('Escape', 0.6);
    const st = await s.state();
    if (st.open) await s.tap('Escape', 0.5);
    await s.hold(['KeyD'], 1.0);
    await s.down('KeyD'); await s.tap('Space', 0.7); await s.up('KeyD');
    await s.tap('KeyF', 0.6);
    await s.tap('Escape', 0.8);
    await s.pick('Developer tools'); await s.wait(0.6);
    await s.pick('Hitboxes', false); await s.tap('Enter', 0.6);
    await s.pick('Restore tuning defaults', false); await s.tap('Enter', 1.2);
    await s.tap('Escape', 0.4); await s.tap('Escape', 0.6);
    const st2 = await s.state();
    if (st2.open) await s.tap('Escape', 0.5);
    await s.wait(1);
  },

  // Tutorial entry from the title.
  'tutorial': async s => {
    await s.wait(1.2);
    await s.pick('Tutorial');
    await s.wait(2);
    await s.hold(['KeyD'], 2.0);
    await s.down('KeyD'); await s.tap('Space', 0.8); await s.up('KeyD');
    await s.hold(['KeyD'], 1.5);
    await s.wait(1);
  },

  // Pause menu during the chapter (presses while paused never reach the game).
  'pause-menu': async s => {
    await s.wait(1.2);
    await s.pick('New Run');
    await s.wait(2);
    await s.hold(['KeyD'], 0.8);
    await s.tap('Escape', 1.5);
    for (let i = 0; i < 4; i++) await s.tap('ArrowDown', 0.35);
    await s.pick('Resume');
    await s.wait(1.5);
  },
};

const want = args.slice(1).length ? args.slice(1) : Object.keys(SCENES);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const index = [];
for (const name of want) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await ctx.addInitScript(CLOCK);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(BASE);
  await page.waitForFunction(() => window.JUMP && window.JUMP.menu && window.__vt);
  const dir = join(OUT, `.frames-${name}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const s = new Shot(page, dir);
  const t0 = Date.now();
  await SCENES[name](s);
  if (errors.length) throw new Error(`${name}: page errors: ${errors.join('; ')}`);
  const mp4 = join(OUT, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(dir, 'f%06d.png'),
    '-vf', `drawtext=text='${LABEL}':fontcolor=white@0.85:fontsize=18:box=1:boxcolor=black@0.55:boxborderw=6:x=w-tw-16:y=h-th-16`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  rmSync(dir, { recursive: true, force: true });
  index.push({ file: `${name}.mp4`, seconds: +(s.n / FPS).toFixed(2), frames: s.n, input: 'scripted keyboard (Playwright), virtual 30 fps clock', resolution: `${W}x${H}` });
  console.log(`${name}.mp4  ${(s.n / FPS).toFixed(1)} s  (${((Date.now() - t0) / 1000).toFixed(0)} s to capture)`);
  await ctx.close();
}
await browser.close();
writeFileSync(join(OUT, 'index.json'), JSON.stringify({ label: LABEL, clips: index }, null, 1));
