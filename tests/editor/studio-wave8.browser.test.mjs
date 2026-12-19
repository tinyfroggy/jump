// Wave 8, with real keys in a real browser: empty names on every save path (button, Ctrl+S,
// auto-save), and reload drafts in Texts, Art and Enemies that can still be finished and saved.
// Then the round 5 beginner findings in Enemies and Bosses (V5-beginner-3, 4, 7, 11, 12).
//
// Runs wherever a browser exists (PLAYWRIGHT_CORE set, as in studio-press.browser.test.mjs).
// Each test gets its own dev server on a throwaway copy of the game with its own editor data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { startServe, gameSandbox } from '../support/serve-kit.mjs';
import { BOSS_MOVE_IDS } from '../../js/works/bosses/moves.js';
import { SHARE_UNREADABLE_TEXT } from '../../editor/shared/share.js';
import { buildTemplate } from '../../editor/rooms/room-templates.js';
import { trapTemplate } from '../../editor/shared/game-things.js';
import { topInset, wholeZoom, centredAt } from '../../editor/rooms/fit-area.js';

// Finite, load-tolerant limits (the dev-server readiness scanner pins this shape).
const HTTP_TIMEOUT_MS = 180000; // R-ART-10
const SAVE_TRIES = 600; // x100 ms
const pw = process.env.PLAYWRIGHT_CORE;
const skip = !pw && 'needs PLAYWRIGHT_CORE pointing at a playwright-core install';

const DRAWING = {
  palette: { '.': null, a: '#171931', b: '#ffca42' }, kind: 'enemy', fps: 6,
  frames: [['aaaa', 'abba', 'abba', 'aaaa']],
};
const FOE = { base: 'bulwark', hp: 3, sprite: 'w8_seed', air: false, size: 1 };
const SEED = {
  version: 1, rooms: {}, overrides: {}, doors: [],
  foes: { 1: { ...FOE, name: 'Seed Foe' }, 2: { ...FOE, name: 'Seed Boss', tier: 'boss', boss: true, hp: 30 } },
  sprites: { w8_seed: DRAWING },
};

async function studio(t, path, { auto = false, seed = SEED } = {}) {
  const { chromium } = await import(pw.startsWith('/') ? join(pw, 'index.mjs') : pw);
  const dir = gameSandbox('jump-wave8-');
  const file = join(dir, 'js/works/custom-data.js');
  writeFileSync(file, `export default ${JSON.stringify(seed)};\n`);
  const started = await startServe({ cwd: dir });
  t.after(() => { started.srv?.kill(); rmSync(dir, { recursive: true, force: true }); });
  assert.ok(started.up, 'dev server starts');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable', args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const read = () => readFileSync(file, 'utf8');
  const saved = () => { const t = read(); return JSON.parse(t.slice(t.indexOf('{', t.search(/^export default/m)), t.lastIndexOf('}') + 1)); };
  const open = async (editor, ready) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await ctx.addInitScript(on => { localStorage.setItem('jump-editor-autosave', on ? 'on' : 'off'); }, auto);
    const page = await ctx.newPage();
    // One shared load-tolerant bound (R-ART-10) for every page/navigation wait: a smaller
    // Playwright default silently wins over the 180 s race around goto below and flaked at
    // load ~25 (V8-TST-3).
    page.setDefaultTimeout(HTTP_TIMEOUT_MS);
    page.setDefaultNavigationTimeout(HTTP_TIMEOUT_MS);
    page.on('dialog', d => d.accept());
    const url = `http://127.0.0.1:${started.port}/editor/${editor}/?solo`;
    await Promise.race([
      page.goto(url, { waitUntil: 'load' }),
      new Promise((_, rej) => globalThis.setTimeout(() => rej(new Error('editor page load timed out')), HTTP_TIMEOUT_MS).unref()),
    ]);
    await page.locator(ready).first().waitFor();
    await page.waitForTimeout(500);
    return page;
  };
  const reload = async (page, ready) => {
    await page.waitForTimeout(1200); // the draft is written shortly after the last edit
    await page.reload({ waitUntil: 'load' });
    await page.locator(ready).first().waitFor();
    await page.waitForTimeout(500);
  };
  // Run `act`, then wait for the specific save it made: `settled(savedData)` must hold, not just
  // "the file changed" (V6-PER-3: an auto-save landing a partial name, or any other save, used
  // to satisfy the wait and the assertions then ran against the wrong save). Every caller passes
  // the condition its following assertions check, so the wait is at least as strict as they are.
  const saving = async (page, act, settled) => {
    assert.equal(typeof settled, 'function', 'saving() needs the expected saved condition');
    const before = read();
    const isSettled = () => { try { return settled(saved()); } catch { return false; } };
    await act();
    for (let i = 0; i < SAVE_TRIES && (read() === before || !isSettled()); i++) await page.waitForTimeout(100);
    assert.notEqual(read(), before, 'the save reached the file');
    assert.ok(isSettled(), 'the expected save reached the file');
    await page.waitForTimeout(1500); // let the editor's answer (toast/state) arrive
  };
  const toast = page => page.evaluate(() => document.querySelector('#toast')?.textContent || '');
  return { page: await open(path[0], path[1]), open, reload, saving, saved, toast };
}

const EDITORS = [
  { editor: 'bosses', key: '2', label: 'Boss name', stand: 'Boss', ready: 'text=Seed Boss', noun: 'boss' },
  { editor: 'enemies', key: '1', label: 'Enemy name', stand: 'Enemy', ready: 'text=Seed Foe', noun: 'enemy' },
];
for (const e of EDITORS) {
  for (const how of ['Ctrl+S', 'the Save button', 'auto-save']) {
    test(`V5-content-4/5: ${e.editor}, empty name saved by ${how}: the box and file say “${e.stand}”, with the notice`, { skip }, async t => {
      const s = await studio(t, [e.editor, e.ready], { auto: how === 'auto-save' });
      const { page } = s;
      await page.getByText(e.ready.slice(5)).first().click();
      const name = page.getByRole('textbox', { name: e.label });
      await name.click();
      await s.saving(page, async () => {
        await page.keyboard.press('Control+A');
        await page.keyboard.type('Ta'); // a partial name must not be what gets saved
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Backspace');
        if (how === 'Ctrl+S') await page.keyboard.press('Control+s');
        else if (how === 'the Save button') await page.locator('#save').click();
      }, d => d.foes?.[e.key]?.name === e.stand);
      assert.equal(s.saved().foes[e.key].name, e.stand);
      assert.equal(await name.inputValue(), e.stand);
      assert.match(await s.toast(page), new RegExp(`this ${e.noun} is called “${e.stand}”`));
      if (how === 'auto-save') { // the box keeps the focus: typing on replaces the stand-in
        await s.saving(page, () => page.keyboard.type('Ogre'), d => d.foes?.[e.key]?.name === 'Ogre');
        assert.equal(await name.inputValue(), 'Ogre');
        assert.equal(s.saved().foes[e.key].name, 'Ogre');
      }
    });
  }
}

for (const e of EDITORS) {
  // V6-content-1: settling the empty name inside save() must not queue a second identical
  // auto-save for a change the current save already carries (it landed after typing resumed
  // and made saving() return on the wrong save under load).
  test(`V6-content-1: ${e.editor}, an empty name settled by auto-save is sent once, not twice the same`, { skip }, async t => {
    const s = await studio(t, [e.editor, e.ready], { auto: true });
    const { page } = s;
    const posts = [];
    page.on('request', r => { if (r.method() === 'POST' && r.url().includes('/__dev/custom')) posts.push(r.postData() || ''); });
    await page.getByText(e.ready.slice(5)).first().click();
    const name = page.getByRole('textbox', { name: e.label });
    await name.click();
    await s.saving(page, async () => {
      await page.keyboard.press('Control+A');
      await page.keyboard.type('Ta');
      await page.keyboard.press('Backspace');
      await page.keyboard.press('Backspace');
    }, d => d.foes?.[e.key]?.name === e.stand);
    await page.waitForTimeout(4500); // a queued duplicate auto-save fires within this window
    const same = posts.filter(p => p.includes(`"name":"${e.stand}"`));
    assert.equal(same.length, 1, `the settled name was posted ${same.length} times, expected once`);
    assert.equal(s.saved().foes[e.key].name, e.stand);
  });
}

for (const e of EDITORS) {
  // V5-coverage-5: the duplicate-name Heads up raised by a save must not be replaced by that
  // save's "Saved." — the warning and the saved confirmation arrive together.
  test(`V5-coverage-5: ${e.editor}, a duplicate name warned at save is still there with the Saved`, { skip }, async t => {
    const s = await studio(t, [e.editor, e.ready]);
    const { page } = s;
    const other = e.editor === 'enemies' ? 'Seed Boss' : 'Seed Foe';
    await page.getByText(e.ready.slice(5)).first().click();
    const name = page.getByRole('textbox', { name: e.label });
    await name.click();
    await s.saving(page, async () => {
      await page.keyboard.press('Control+A');
      await page.keyboard.type(other);
      await page.keyboard.press('Control+s');
    }, d => d.foes?.[e.key]?.name === other);
    const said = await s.toast(page);
    assert.match(said, /Saved/, `the save confirms: ${said}`);
    assert.match(said, /share one name/, `and the duplicate warning survives it: ${said}`);
  });
}

for (const e of EDITORS) {
  test(`V5-content-4/5: ${e.editor}, the empty-name notice outlasts a save slower than eight seconds`, { skip }, async t => {
    const s = await studio(t, [e.editor, e.ready]);
    const { page } = s;
    await page.route('**/*', async r => { // a busy machine: the save answers late
      if (r.request().method() === 'POST') await new Promise(done => globalThis.setTimeout(done, 9000));
      await r.continue();
    });
    await page.getByText(e.ready.slice(5)).first().click();
    const name = page.getByRole('textbox', { name: e.label });
    await name.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await s.saving(page, () => page.locator('#save').click(), d => d.foes?.[e.key]?.name === e.stand);
    assert.equal(s.saved().foes[e.key].name, e.stand);
    assert.match(await s.toast(page), new RegExp(`this ${e.noun} is called “${e.stand}”`));
  });
}

test('NEW-studio-4: the empty-name notice does not come back after a real name is typed', { skip }, async t => {
  const s = await studio(t, ['enemies', 'text=Seed Foe']);
  const { page } = s;
  await page.getByText('Seed Foe').first().click();
  const name = page.getByRole('textbox', { name: 'Enemy name' });
  await name.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  await name.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Ogre');
  await s.saving(page, () => page.keyboard.press('Control+s'), d => d.foes?.['1']?.name === 'Ogre');
  // V7-persistence-6: saving() waits for the file, which the server writes before the
  // editor processes the answer and toasts "Saved." — under full-suite load the stale
  // empty-name notice can still be the visible toast at that point. Wait (bounded) for
  // the save's own toast, then make the same assertion.
  for (let i = 0; i < SAVE_TRIES && (await s.toast(page)) !== 'Saved.'; i++) await page.waitForTimeout(100);
  assert.doesNotMatch(await s.toast(page), /is called “Enemy”/);
});

test('V5-content-3: Texts, a reload keeps your own copy of shipped words editable and savable', { skip }, async t => {
  const s = await studio(t, ['texts', '#list .txtItem']);
  const { page } = s;
  await page.locator('#list .txtItem', { hasText: 'Sign' }).filter({ hasText: 'shipped with the game' }).first().click();
  await page.getByRole('button', { name: 'Make my own copy of these words' }).click();
  const words = page.getByRole('textbox', { name: /^(Text|Words \(keyboard\))$/ });
  await words.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Wave eight words');
  await s.reload(page, '#list .txtItem');
  assert.equal(await words.inputValue(), 'Wave eight words');
  assert.equal(await words.getAttribute('readonly'), null);
  await s.saving(page, () => page.keyboard.press('Control+s'),
    d => JSON.stringify(d.overrides).includes('Wave eight words'));
  assert.ok(JSON.stringify(s.saved().overrides).includes('Wave eight words'), 'the copy and its words are saved');
});

const DRAWN = '.ae-drawing[title^="w8_seed"]';
test('NEW-studio-2: Art, a drawing deleted before a reload stays deleted', { skip }, async t => {
  const s = await studio(t, ['art', DRAWN]);
  const { page } = s;
  await page.locator('#dup').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('w8_spare');
  await page.keyboard.press('Enter');
  await s.saving(page, () => page.keyboard.press('Control+s'), d => !!d.sprites?.w8_spare);
  assert.ok(s.saved().sprites.w8_spare);
  await page.locator('#del').click();
  await page.locator('dialog[open] button', { hasText: 'Delete' }).click();
  await s.reload(page, DRAWN);
  await s.saving(page, () => page.keyboard.press('Control+s'),
    d => JSON.stringify(Object.keys(d.sprites || {})) === JSON.stringify(['w8_seed']));
  assert.deepEqual(Object.keys(s.saved().sprites), ['w8_seed']);
});

test('NEW-studio-3: Art, a drawing renamed before a reload is not saved twice', { skip }, async t => {
  const s = await studio(t, ['art', DRAWN]);
  const { page } = s;
  await page.locator('#rename').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('w8_renamed');
  await page.keyboard.press('Enter');
  await s.reload(page, '.ae-drawing[title^="w8_renamed"]');
  await s.saving(page, () => page.keyboard.press('Control+s'),
    d => JSON.stringify(Object.keys(d.sprites || {})) === JSON.stringify(['w8_renamed'])
      && Object.values(d.foes || {}).every(f => f.sprite === 'w8_renamed'));
  assert.deepEqual(Object.keys(s.saved().sprites), ['w8_renamed']);
  assert.deepEqual(Object.values(s.saved().foes).map(f => f.sprite), ['w8_renamed', 'w8_renamed']);
});

test('NEW-studio-1: Enemies, a copy whose save failed says so, and saves with its drawing after a reload', { skip }, async t => {
  const s = await studio(t, ['enemies', '#enemyList .item.game']);
  const { page } = s;
  await page.route('**/*', r => (r.request().method() === 'POST' ? r.abort() : r.continue()));
  await page.locator('#enemyList .item.game').first().click();
  await page.getByText(/is made but not saved yet/).waitFor();
  await s.reload(page, '#enemyList .item.game');
  await page.unroute('**/*');
  await s.saving(page, () => page.keyboard.press('Control+s'), d => {
    const copy = Object.values(d.foes || {}).find(f => !['Seed Foe', 'Seed Boss'].includes(f.name));
    return !!copy && !!d.sprites?.[copy.sprite];
  });
  const data = s.saved();
  const copy = Object.values(data.foes).find(f => !['Seed Foe', 'Seed Boss'].includes(f.name));
  assert.ok(copy, 'the copied enemy is saved');
  assert.ok(data.sprites[copy.sprite], `its drawing ${copy.sprite} is saved with it`);
});

test('NEW-studio-6: copying a game enemy keeps a drawing change another editor saved meanwhile', { skip }, async t => {
  const s = await studio(t, ['enemies', '#enemyList .item.game']);
  const { page } = s;
  const other = await s.open('enemies', '#enemyList .item.game');
  await s.saving(other, () => other.evaluate(async () => {
    const common = await import('/editor/shared/common.js');
    const data = await common.loadData();
    const sprites = structuredClone(data.sprites);
    sprites.w8_seed.fps = 9;
    await common.saveSections({ sprites }, { base: { sprites: data.sprites } });
  }), d => d.sprites?.w8_seed?.fps === 9);
  assert.equal(s.saved().sprites.w8_seed.fps, 9);
  await page.bringToFront();
  await s.saving(page, () => page.locator('#enemyList .item.game').first().click(),
    d => Object.keys(d.sprites || {}).length === 2 && d.sprites?.w8_seed?.fps === 9);
  assert.equal(Object.keys(s.saved().sprites).length, 2, 'the copy has its drawing');
  assert.equal(s.saved().sprites.w8_seed.fps, 9, 'the other drawing change is still there');
});

// --- round 5 beginner findings ----------------------------------------------------------------------
const block = n => ({ ...DRAWING, frames: [Array.from({ length: n }, () => 'a'.repeat(n))] });
const PLAN = { phases: [{ from: 1, moves: [{ move: 'shoot' }, { move: 'charge' }] }, { from: 0.5, moves: [{ move: 'fan' }] }] };
const RICH = {
  ...SEED,
  sprites: { ...SEED.sprites, w8_tiny: block(4), w8_huge: block(64) },
  foes: {
    ...SEED.foes,
    2: { ...SEED.foes[2], fight: PLAN },
    3: { ...FOE, name: 'Seed Mini', tier: 'mini', boss: true, hp: 20 },
  },
};
// V9-CON-2/V9-TST-3 scan seed: a custom room with every panel a beginner reaches —
// A9 west of shipped A1 (Name/Sounds/Music/Ambience/Width/Height/Boss, a sign, a
// placed own foe, a gun, a metronome trap, and drawing/light/effect pictures), and
// A10 two screens wide above shipped A2 (its door spans two screens and A3 next
// door is a free neighbour, so the Screen select and #addto exist).
const withTiles = (map, tiles) => map.map((row, r) => [...row].map((ch, c) => tiles[`${c},${r}`] || ch).join(''));
const SCAN = {
  ...RICH,
  rooms: {
    A9: {
      name: 'Scan Annex', rects: [[0, 10, 1, 1]],
      map: withTiles(buildTemplate('hub', { w: 1, h: 1, doors: [{ side: 'R', wall: 29, a: 12, b: 15, deep: true }] }), { '5,5': 'S', '7,5': '1', '9,5': 'g' }),
      params: {}, traps: [trapTemplate('metronome', 30, 17)],
    },
    A10: {
      name: 'Scan Wide', rects: [[2, 9, 2, 1]],
      map: buildTemplate('hub', { w: 2, h: 1, doors: [{ side: 'B', wall: 16, a: 44, b: 47, deep: true }] }),
      params: {},
    },
  },
  doors: [['A1', 'A9', {}], ['A2', 'A10', {}]],
  scenery: {
    A9: {
      items: [
        { art: 'w8_seed', layer: 'back', x: 40, y: 40 },
        { effect: 'candle', layer: 'front', x: 120, y: 80 },
        { effect: 'stoker', layer: 'back', x: 200, y: 120 },
      ],
      tiles: {},
    },
  },
};
// Client point at the centre of tile (c, r) of the open room, corrected against
// the footer's tile readout (the rooms-tools.browser.test.mjs approach).
async function tilePoint(page, c, r) {
  const meas = await page.evaluate(() => {
    const cv = document.querySelector('#view').getBoundingClientRect();
    const st = document.querySelector('#stage').getBoundingClientRect();
    const bar = document.querySelector('.viewbar')?.getBoundingClientRect();
    const m = /(\d+) × (\d+) tiles/.exec(document.querySelector('#mapSel')?.textContent || '');
    return { cv: { x: cv.x, y: cv.y }, st: { w: st.width, h: st.height, top: st.top, bottom: bar?.bottom }, cols: m ? +m[1] : 30, rows: m ? +m[2] : 17 };
  });
  const top = topInset(meas.st.top, meas.st.bottom);
  const zoom = Math.max(0.75, Math.min(4, wholeZoom(meas.st.w, meas.st.h, top, meas.cols * 16, meas.rows * 16)));
  const org = centredAt(meas.st.w, meas.st.h, top, meas.cols * 16 * zoom, meas.rows * 16 * zoom);
  const px = 16 * zoom;
  let x = meas.cv.x + org.x + (c + 0.5) * px, y = meas.cv.y + org.y + (r + 0.5) * px;
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(x, y);
    const m = /tile (\d+), (\d+)/.exec(await page.locator('#at').textContent() || '');
    if (!m) break;
    const dc = c - +m[1], dr = r - +m[2];
    if (!dc && !dr) break;
    x += dc * px; y += dr * px;
  }
  return { x, y };
}
const settingsText = page => page.locator('#settings').innerText();
const pick = async (page, name) => { await page.getByText(name).first().click(); };
const rename = async (page, label, to) => {
  await page.getByRole('textbox', { name: label }).click();
  await page.keyboard.press('Control+A');
  if (to) await page.keyboard.type(to); else await page.keyboard.press('Backspace');
};

test('V5-beginner-3: enemies, the lines that repeat the name follow it as it is typed', { skip }, async t => {
  const { page } = await studio(t, ['enemies', 'text=Seed Foe'], { seed: RICH });
  await pick(page, 'Seed Foe');
  await rename(page, 'Enemy name', 'Ash Warden');
  assert.match(await settingsText(page), /paints it in the Room editor — .*Ash Warden/);
  assert.match(await page.locator('#previewHint').innerText(), /^Ash Warden ·/);
  await rename(page, 'Enemy name', '');
  await page.keyboard.press('Tab');
  assert.match(await settingsText(page), /paints it in the Room editor — Enemy — press 1/);
  assert.match(await page.locator('#previewHint').innerText(), /^Enemy ·/);
});

test('V5-beginner-3: bosses, the mini-boss line under Fight phases follows the name', { skip }, async t => {
  const { page } = await studio(t, ['bosses', 'text=Seed Mini'], { seed: RICH });
  await pick(page, 'Seed Mini');
  await rename(page, 'Boss name', 'Ash Warden');
  assert.match(await page.locator('#phases').innerText(), /“Ash Warden” is a mini-boss/);
  await rename(page, 'Boss name', '');
  await page.keyboard.press('Tab');
  assert.match(await page.locator('#phases').innerText(), /“Boss” is a mini-boss/);
});

test('V5-beginner-4: every box and list in the Bosses form and timeline has a name of its own', { skip }, async t => {
  const { page } = await studio(t, ['bosses', 'text=Seed Boss'], { seed: RICH });
  await pick(page, 'Seed Boss');
  const unnamed = await page.evaluate(() => [...document.querySelectorAll('#settings input:not([type=checkbox]), #settings select, #phases input')]
    .filter(el => !el.getAttribute('aria-label') && !el.labels.length).map(el => el.outerHTML.slice(0, 120)));
  assert.deepEqual(unnamed, []);
  const numbers = await page.evaluate(() => [...document.querySelectorAll('input[type=number]')].map(el => el.getAttribute('aria-label')));
  assert.equal(new Set(numbers).size, numbers.length, `two boxes share a name: ${numbers}`);
  for (const name of ['Health', 'Phase 2 starts at this % of health', 'Phase 1 move 1 (Shoot orbs at you): Orbs', 'Phase 1 move 2 (Charge across the room): pause after it, in seconds']) {
    assert.equal(await page.getByRole('spinbutton', { name, exact: true }).count(), 1, name);
  }
});

test('V5-beginner-4: the phase % box can be clicked and typed into', { skip }, async t => {
  const { page } = await studio(t, ['bosses', 'text=Seed Boss'], { seed: RICH });
  await pick(page, 'Seed Boss');
  const pct = page.locator('#phases .phase h3 input[type=number]').first();
  await pct.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('30');
  await page.keyboard.press('Tab');
  assert.equal(await pct.inputValue(), '30');
});

test('V5-beginner-7: the size hint says bigger or smaller, not both, and reads as a sentence', { skip }, async t => {
  const { page } = await studio(t, ['enemies', 'text=Seed Foe'], { seed: RICH });
  await pick(page, 'Seed Foe');
  const hint = async drawing => { await page.locator(`.drawPick[title^="${drawing}"]`).click(); return settingsText(page); };
  const small = await hint('w8_tiny');
  assert.match(small, /will look about \d+(\.\d)?× smaller than its body/);
  assert.doesNotMatch(small, /bigger\/smaller/);
  assert.match(await hint('w8_huge'), /will look about \d+(\.\d)?× bigger than its body/);
  assert.doesNotMatch(await settingsText(page), /walks back and forth one/i);
});

// Hold every re-read of the saved work until the test lets it go: a busy machine.
async function holdLoads(page) {
  let release;
  const gate = new Promise(done => { release = done; });
  globalThis.setTimeout(release, 20000).unref(); // a failed test must not leave the browser waiting
  await page.route(/custom-data\.js/, async r => { await gate; await r.continue(); });
  return release;
}
for (const c of [
  { editor: 'enemies', old: 'Seed Foe', label: 'Enemy name', press: page => page.locator('#new').click(), made: 'New enemy', what: 'New enemy' },
  { editor: 'enemies', old: 'Seed Foe', label: 'Enemy name', press: page => page.locator('#enemyList .item.game').first().click(), made: /^My /, what: 'a copy of a game enemy' },
  { editor: 'bosses', old: 'Seed Boss', label: 'Boss name', press: page => page.locator('#new').click(), made: 'New boss', what: 'New boss' },
]) {
  test(`V5-beginner-11: ${c.editor}, typing while ${c.what} loads cannot rename the old one`, { skip }, async t => {
    const s = await studio(t, [c.editor, `text=${c.old}`], { seed: RICH });
    const { page } = s;
    await pick(page, c.old);
    const name = page.getByRole('textbox', { name: c.label });
    // The name box can sit far below the fold (Bosses: y≈2607 in an 820 px viewport). A raw
    // coordinate click there hit nothing, so this passed even with the form lock removed
    // (V6-tests-1). Scroll it into view first and prove the click point lands on the box —
    // checked before the press, because an inert (locked) box is skipped by elementFromPoint.
    await name.scrollIntoViewIfNeeded();
    const clickPoint = async () => {
      const box = await name.boundingBox();
      assert.ok(box, 'the name box is on the page');
      const x = box.x + box.width - 4, y = box.y + box.height / 2;
      const viewport = page.viewportSize();
      assert.ok(x >= 0 && y >= 0 && x < viewport.width && y < viewport.height,
        `the click point (${x}, ${y}) is inside the ${viewport.width}x${viewport.height} viewport`);
      return [x, y];
    };
    const [preX, preY] = await clickPoint();
    assert.equal(await name.evaluate((el, [px, py]) => document.elementFromPoint(px, py) === el, [preX, preY]), true,
      'before the press, the click point is on the name box, not empty page');
    const release = await holdLoads(page);
    await c.press(page);
    await page.waitForTimeout(200);
    const said = await s.toast(page);
    await name.scrollIntoViewIfNeeded();
    const [clickX, clickY] = await clickPoint();
    await page.mouse.click(clickX, clickY);
    await page.keyboard.type('XYZ');
    assert.equal(await name.inputValue(), c.old, 'typing while the new one loads did not reach the old name box');
    release();
    const list = page.locator(c.editor === 'bosses' ? '#list' : '#enemyList');
    await list.locator('.item.on', { hasText: c.made }).waitFor();
    assert.equal(await list.getByText('XYZ').count(), 0, 'nothing was renamed');
    assert.equal(await list.getByText(c.old, { exact: true }).count(), 1);
    assert.match(said, /^Making /, 'the press shows at once');
    // And it is unlocked again: the new one can be named.
    await rename(page, c.label, 'Ogre');
    assert.equal(await name.inputValue(), 'Ogre');
  });
}

// --- round 6 beginner finding V6-beginner-3 ---------------------------------------------------------
// The game runs a fight plan only for a Boss (js/works/foes/roles.js: tier === 'boss'); a plan saved
// on a mini-boss is dormant data. The editor must not offer moves for a mini-boss or claim they were
// added, and a plan already saved on one is kept (and runs again if it becomes a Boss), never lost.
const kindSelect = page => page.locator('#settings select[aria-label="Kind"]');

test('V6-beginner-3: bosses, a mini-boss is not offered moves and no fight plan is saved for it', { skip }, async t => {
  const s = await studio(t, ['bosses', 'text=Seed Mini'], { seed: RICH });
  const { page } = s;
  await pick(page, 'Seed Mini');
  assert.equal(await page.locator('#palette .move-card').count(), 0, 'no move cards for a mini-boss');
  assert.match(await page.locator('#palette').innerText(), /mini-boss/);
  assert.match(await page.locator('#palette').innerText(), /make it a Boss/i);
  assert.match(await page.locator('#phases').innerText(), /mini-boss/);
  assert.doesNotMatch(await page.locator('#phases').innerText(), /from when it was a boss/, 'no false history for a mini-boss that never was one');
  assert.equal(await page.locator('#phasePick button').count(), 0, 'no phase buttons for a mini-boss');
  assert.equal(await page.locator('#addPhase').isDisabled(), true, 'Add a phase stays off');
  assert.doesNotMatch(await s.toast(page), /added to Phase/);
  // A truthful edit still saves, and it saves no fight plan.
  const hp = page.getByRole('spinbutton', { name: 'Health' });
  await hp.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('21');
  await page.keyboard.press('Tab');
  await s.saving(page, () => page.locator('#save').click(), d => d.foes?.[3]?.hp === 21 && !d.foes?.[3]?.fight);
  assert.equal(s.saved().foes[3].hp, 21);
  assert.ok(!s.saved().foes[3].fight, 'no fight plan was saved on the mini-boss');
});

test('V6-beginner-3: bosses, a fight plan already saved on a mini-boss is kept, explained, and runs again as a Boss', { skip }, async t => {
  const seed = { ...RICH, foes: { ...RICH.foes, 3: { ...RICH.foes[3], fight: PLAN } } };
  const s = await studio(t, ['bosses', 'text=Seed Mini'], { seed });
  const { page } = s;
  await pick(page, 'Seed Mini');
  const explained = await page.locator('#phases').innerText();
  assert.match(explained, /mini-boss/);
  assert.doesNotMatch(explained, /from when it was a boss/);
  assert.match(explained, /kept|saved on it/i, 'the saved plan is explained, not hidden');
  assert.equal(await page.locator('#palette .move-card').count(), 0, 'still no move cards while it is a mini-boss');
  // Making it a Boss brings the kept plan back, and moves can be added for real.
  await kindSelect(page).selectOption('boss');
  await page.locator('#phases .move-row').first().waitFor();
  assert.equal(await page.locator('#phases .move-row').count(), 3, 'the kept plan shows its moves');
  assert.ok((await page.locator('#palette .move-card').count()) > 0, 'move cards are back for a Boss');
  await page.locator('#palette .move-card', { hasText: 'Shoot a fan of orbs' }).first().click();
  await page.waitForTimeout(400);
  assert.match(await s.toast(page), /added to Phase 1/);
  await s.saving(page, () => page.keyboard.press('Control+s'),
    d => d.foes?.[3]?.tier === 'boss' && JSON.stringify(d.foes?.[3]?.fight?.phases?.[0]?.moves?.map(m => m.move)) === JSON.stringify(['shoot', 'charge', 'fan']));
  const asBoss = s.saved().foes[3];
  assert.equal(asBoss.tier, 'boss');
  assert.deepEqual(asBoss.fight.phases[0].moves.map(m => m.move), ['shoot', 'charge', 'fan'], 'the kept moves plus the new one are saved');
  // Back to a mini-boss: the plan is kept dormant, not deleted.
  await kindSelect(page).selectOption('mini');
  assert.equal(await page.locator('#palette .move-card').count(), 0);
  await s.saving(page, () => page.locator('#save').click(),
    d => d.foes?.[3]?.tier === 'mini' && JSON.stringify(d.foes?.[3]?.fight?.phases?.[0]?.moves?.map(m => m.move)) === JSON.stringify(['shoot', 'charge', 'fan']));
  const asMini = s.saved().foes[3];
  assert.equal(asMini.tier, 'mini');
  assert.deepEqual(asMini.fight.phases[0].moves.map(m => m.move), ['shoot', 'charge', 'fan'], 'the plan survives the trip back to mini-boss');
});

test('V6-beginner-3: bosses, a Boss is still offered moves and they save', { skip }, async t => {
  const s = await studio(t, ['bosses', 'text=Seed Boss'], { seed: RICH });
  const { page } = s;
  await pick(page, 'Seed Boss');
  // Every move the game defines is offered — compared with the catalogue, not a pinned total,
  // so adding a ninth boss move later does not break this tier test, while the palette dropping
  // (or inventing) a card still fails it.
  assert.equal(await page.locator('#palette .move-card').count(), BOSS_MOVE_IDS.length, 'a Boss is offered every move in the catalogue');
  await page.locator('#palette .move-card', { hasText: 'Shoot a ring of orbs' }).first().click();
  await page.waitForTimeout(400);
  assert.match(await s.toast(page), /added to Phase 1/);
  await s.saving(page, () => page.keyboard.press('Control+s'),
    d => JSON.stringify(d.foes?.[2]?.fight?.phases?.[0]?.moves?.map(m => m.move)) === JSON.stringify(['shoot', 'charge', 'ring']));
  assert.deepEqual(s.saved().foes[2].fight.phases[0].moves.map(m => m.move), ['shoot', 'charge', 'ring']);
});

test('V5-beginner-12: bosses, a second “Boss” does not push the empty-name notice off the screen', { skip }, async t => {
  const seed = { ...RICH, foes: { ...RICH.foes, 4: { ...SEED.foes[2], name: 'Boss' } } };
  const { page } = await studio(t, ['bosses', 'text=Seed Boss'], { seed });
  await pick(page, 'Seed Boss');
  await rename(page, 'Boss name', '');
  await page.keyboard.press('Tab');
  assert.match(await page.locator('#toast').innerText(), /this boss is called “Boss”/);
  assert.match(await settingsText(page), /already called “Boss”/, 'the clash still shows, under the name');
});

// --- round 7 coverage findings V7-coverage-1/2 (Home Share; Rooms runs the same shareFlow) ---
const SHARE_SEED = {
  version: 1, rooms: {}, overrides: {}, doors: [], scenery: {}, blocks: {}, reskins: {},
  foes: { 1: { base: 'bulwark', hp: 3, sprite: 'w8_seed', air: false, size: 1, name: 'Seed Foe' } },
  sprites: { w8_seed: DRAWING },
};
const shareBtn = page => page.evaluate(() => {
  const b = document.querySelector('#shareWork');
  return b ? { disabled: b.disabled, text: b.textContent.trim(), busy: b.getAttribute('aria-busy') } : null;
});
const waitShareBound = page => page.waitForFunction(() => !!document.querySelector('#shareWork')?.onclick);

test('V7-coverage-1: home, a slow share check shows busy, a second press runs no second check, and the button comes back', { skip }, async t => {
  const s = await studio(t, ['home', '#shareWork'], { seed: SHARE_SEED });
  const { page } = s;
  await waitShareBound(page);
  let posts = 0;
  await page.route('**/__dev/custom', async r => {
    if ((r.request().postData() || '').includes('"check":true')) {
      posts++;
      await new Promise(done => globalThis.setTimeout(done, 4000));
    }
    await r.continue();
  });
  await page.locator('#shareWork').click();
  await page.waitForTimeout(900);
  const during = await shareBtn(page);
  assert.equal(during.disabled, true, 'the button is disabled while the check runs');
  assert.match(during.text, /Checking your map can be played… on a big map this can take a while/, 'the button says what is happening and that big maps take a while (V7BEGIN-5)');
  assert.equal(during.busy, 'true');
  await page.evaluate(() => document.querySelector('#shareWork').click());
  await page.waitForTimeout(300);
  await page.locator('.share-dlg').waitFor({ timeout: HTTP_TIMEOUT_MS });
  assert.equal(posts, 1, 'the second press started no second check');
  const atDialog = await shareBtn(page);
  assert.equal(atDialog.disabled, false, 'the busy face ends with the check');
  assert.match(atDialog.text, /Share my work/);
  await page.locator('.share-dlg button', { hasText: 'Cancel' }).click();
  await page.waitForTimeout(400);
  const after = await shareBtn(page);
  assert.equal(after.disabled, false, 'the button is back after the press settles');
  assert.match(after.text, /Share my work/);
  assert.equal(after.busy, null);
});

test('V7-coverage-2: home, when the check cannot run share refuses unchecked and downloads nothing', { skip }, async t => {
  const s = await studio(t, ['home', '#shareWork'], { seed: SHARE_SEED });
  const { page } = s;
  await waitShareBound(page);
  const downloads = [];
  page.on('download', d => downloads.push(d.suggestedFilename()));
  await page.route('**/__dev/custom', r => r.abort());
  await page.locator('#shareWork').click();
  await page.waitForFunction(() => /Start the editor/.test(document.querySelector('#toast')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
  assert.match(await s.toast(page), /Start the editor \(the JUMP launcher\) to check your map before sharing/);
  assert.match(await s.toast(page), /play checks could not run/, 'the refusal says the play checks did not run');
  assert.equal(await page.locator('.share-dlg').count(), 0, 'no download dialog for an unchecked map');
  assert.deepEqual(downloads, [], 'nothing was downloaded');
  const after = await shareBtn(page);
  assert.equal(after.disabled, false, 'the button is back after the refusal');
  assert.match(after.text, /Share my work/);
});

// --- round 8 beginner finding V8-beginner-1 -------------------------------------------------------
// With the server down, reading the saved work for Share fails (it is a dynamic
// import of custom-data.js) and the browser's error names the local address.
// The refusal behaved rightly (nothing downloaded, button back) but showed that
// raw error in the toast. Aborting the import route is the same failure; the
// toast must now be plain words with no URL or "module" jargon.
test('V8-beginner-1: home, when the saved work cannot be read share refuses in plain words and downloads nothing', { skip }, async t => {
  const s = await studio(t, ['home', '#shareWork'], { seed: SHARE_SEED });
  const { page } = s;
  await waitShareBound(page);
  const downloads = [];
  page.on('download', d => downloads.push(d.suggestedFilename()));
  await page.route(/custom-data\.js/, r => r.abort());
  await page.locator('#shareWork').click();
  await page.waitForFunction(() => /could not reach/.test(document.querySelector('#toast')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
  const said = await s.toast(page);
  assert.equal(said, SHARE_UNREADABLE_TEXT);
  assert.match(said, /could not reach the game’s helper/);
  assert.match(said, /Nothing was downloaded/);
  assert.doesNotMatch(said, /https?:\/\/|127\.0\.0\.1|module|custom-data|Failed to fetch/i, `no URL or module jargon in the toast: ${said}`);
  assert.equal(await page.locator('.share-dlg').count(), 0, 'no download dialog');
  assert.deepEqual(downloads, [], 'nothing was downloaded');
  const after = await shareBtn(page);
  assert.equal(after.disabled, false, 'the button is back after the refusal');
  assert.match(after.text, /Share my work/);
});

// --- round 8 content finding V8-CON-1 -------------------------------------------------------------
// The mini-boss Reward select in Enemies had only a title and an unassociated
// neighbouring label, so no screen reader or label-based automation could name
// it. This scan walks every content editor and the reachable Rooms panels and
// fails on any visible form control without an accessible name (aria-label,
// aria-labelledby, an associated <label>, or — for buttons — its own text; a
// title alone does not count, which is exactly how #foeReward slipped through).
const scanFields = page => page.evaluate(() => {
  const nameOf = el => {
    const labelledby = el.getAttribute('aria-labelledby');
    if (labelledby) {
      const t = labelledby.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim();
      if (t) return t;
    }
    const aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim();
    if (el.labels && el.labels.length) {
      const t = [...el.labels].map(l => l.textContent).join(' ').trim();
      if (t) return t;
    }
    if (el.tagName === 'BUTTON') return el.textContent.trim();
    if (el.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(el.type)) return el.value.trim();
    return '';
  };
  const visible = el => el.type !== 'hidden' && el.getClientRects().length > 0
    && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
  const controls = [...document.querySelectorAll('input,select,textarea,button')].filter(visible);
  return {
    total: controls.length,
    bad: controls.filter(el => !nameOf(el)).map(el =>
      `${el.tagName.toLowerCase()}#${el.id || '?'}${el.type ? ` type=${el.type}` : ''} ${el.outerHTML.slice(0, 110)}`),
  };
});

test('V8-CON-1/V9-CON-2/V9-TST-3: every field in Enemies, Bosses, Art, Texts, Progress and every Rooms panel state (custom room, selected door, light/effect/drawing inspectors) has an accessible name', { skip }, async t => {
  const s = await studio(t, ['enemies', 'text=Seed Mini'], { seed: SCAN });
  const bad = [];
  const check = async (label, page) => {
    const r = await scanFields(page);
    assert.ok(r.total > 0, `${label}: the scan saw form controls (not an empty page)`);
    for (const b of r.bad) bad.push(`${label}: ${b}`);
  };
  // The Room editor's right side is four tabs (Selected, Room, Doors, Checks) and only the
  // open one is visible, so a panel state is scanned once per tab, plus the More menu.
  const tab = async (page, id) => { await page.locator(`#rtabs [data-tab="${id}"]`).click(); await page.waitForTimeout(200); };
  const checkTabs = async (label, page) => {
    for (const id of ['sel', 'room', 'doors', 'checks']) { await tab(page, id); await check(`${label}, ${id} tab`, page); }
    await page.locator('#moreMenu > summary').click();
    await check(`${label}, More menu`, page);
    await page.locator('#moreMenu > summary').click();
  };

  // Enemies: a mini-boss selected, so the Reward select exists at all.
  let page = s.page;
  await pick(page, 'Seed Mini');
  await page.locator('#foeReward').waitFor();
  assert.equal(await page.getByRole('combobox', { name: 'Reward', exact: true }).count(), 1, 'the mini-boss Reward select is named “Reward”');
  await check('enemies (mini-boss)', page);
  await pick(page, 'Seed Foe');
  await page.waitForTimeout(500);
  await check('enemies (plain foe)', page);

  // Bosses: boss and mini-boss forms.
  page = await s.open('bosses', 'text=Seed Boss');
  await pick(page, 'Seed Boss');
  await page.waitForTimeout(600);
  await check('bosses (boss)', page);
  await pick(page, 'Seed Mini');
  await page.waitForTimeout(600);
  await check('bosses (mini-boss)', page);

  // Art: a drawing selected (RICH's w8_seed is used by three foes, so the
  // Preview-as select is built).
  page = await s.open('art', '.ae-drawing[title^="w8_seed"]');
  await page.locator('.ae-drawing[title^="w8_seed"]').first().click();
  await page.locator('#animFoe').waitFor();
  assert.equal(await page.getByRole('combobox', { name: 'Preview as', exact: true }).count(), 1, 'the Preview-as select has a name');
  await check('art (drawing selected)', page);

  // Texts: a shipped sign selected.
  page = await s.open('texts', '#list .txtItem');
  await page.locator('#list .txtItem', { hasText: 'Sign' }).filter({ hasText: 'shipped with the game' }).first().click();
  await page.waitForTimeout(600);
  await check('texts (sign selected)', page);

  // Progress: item tick-boxes rendered.
  page = await s.open('progress', '#worldPick');
  await page.locator('#items input').first().waitFor();
  await check('progress', page);

  // Rooms: tiles panel, then the art-layers panel and its Room look fields,
  // then the new-room dialog. #save is static HTML, so wait for boot's word.
  page = await s.open('rooms', '#save');
  await page.waitForFunction(() => /dev server/.test(document.querySelector('#server')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
  await page.waitForTimeout(800);
  await checkTabs('rooms (tiles panel)', page);
  await page.locator('#mArt').click();
  await page.waitForTimeout(800);
  await checkTabs('rooms (art layers panel)', page);
  await tab(page, 'room');
  // Borrow a wall: its fit select appears beside the wall select.
  await page.locator('#look select').first().selectOption({ index: 1 });
  await page.locator('#look select').nth(1).waitFor();
  await check('rooms (art layers, borrowed wall)', page);
  // Own sky colours: the two colour fields appear.
  await page.locator('#look label', { hasText: 'my own sky colours' }).click();
  await page.locator('#look input[type=color]').first().waitFor();
  await check('rooms (art layers, own sky colours)', page);

  // V9-CON-2: a custom room selected — the panel a beginner actually edits (room
  // Name, Sounds, Music/Ambience, Width/Height, Boss fight, trap Bands, sign and
  // piece settings, its door's From/Size). The shipped room above never builds
  // these fields, which is how nine unnamed controls hid here.
  await page.locator('#mTiles').click();
  await page.selectOption('#room', 'A9');
  await tab(page, 'room');
  await page.locator('#roomBoss').waitFor();
  await page.waitForTimeout(600);
  const named = async (pairs) => {
    for (const [role, name] of pairs) assert.equal(await page.getByRole(role, { name, exact: true }).count(), 1, `custom room A9: one control named “${name}”`);
  };
  await named([
    ['textbox', 'Room name'], ['combobox', 'Sounds'], ['combobox', 'Music'], ['combobox', 'Ambience'],
    ['spinbutton', 'Width in screens'], ['spinbutton', 'Height in screens'], ['combobox', 'Boss fight in this room'],
  ]);
  await tab(page, 'doors');
  await named([['spinbutton', 'Door from top'], ['spinbutton', 'Door size']]);
  await checkTabs('rooms (custom room A9)', page);
  await tab(page, 'doors');

  // The door selected: press on its wall tile (A9's east door, tile 29,14) and
  // hold — the door row is marked selected while the drag is live.
  const doorPt = await tilePoint(page, 29, 14);
  await page.mouse.move(doorPt.x, doorPt.y);
  await page.mouse.down();
  await page.locator('#doors .item.doorsel').waitFor();
  await check('rooms (custom room A9, door selected)', page);
  await page.mouse.up();
  await page.waitForTimeout(400);

  // V9-TST-3, the wide room: A10's door to A2 spans two screens (Screen select)
  // and A3 beside it is a free neighbour (#addto select).
  await page.selectOption('#room', 'A10');
  await page.locator('#addto').waitFor();
  await page.waitForTimeout(600);
  assert.equal(await page.getByRole('combobox', { name: 'Door screen', exact: true }).count(), 1, 'the spanning-screen door has a Screen select');
  assert.equal(await page.getByRole('combobox', { name: 'New door to this room', exact: true }).count(), 1, 'the free-neighbour add-door select is named');
  assert.equal(await page.getByRole('spinbutton', { name: 'Door from left', exact: true }).count(), 1, 'the wide room door position is named');
  await check('rooms (custom room A10, spanning door + free neighbour)', page);

  // V9-TST-3, the inspectors: back in A9's art layers, select each placed picture
  // in turn — a drawing, a light (Candle), a prop effect (Stoker) — and both at
  // once. Their inspector fields only exist while selected.
  await page.selectOption('#room', 'A9');
  await page.locator('#mArt').click();
  await tab(page, 'sel');
  await page.locator('#items .brush').first().waitFor();
  const pickItem = async (text, modifiers) => {
    await page.locator('#items .brush', { hasText: text }).locator('span').first().click({ modifiers });
    await page.waitForTimeout(500);
  };
  await pickItem('w8_seed');
  assert.equal(await page.getByRole('combobox', { name: 'Drawing', exact: true }).count(), 1, 'the drawing inspector names its Drawing select');
  await check('rooms (drawing picture selected)', page);
  await pickItem('Candle');
  await page.locator('#effectAlpha').waitFor();
  assert.equal(await page.getByRole('slider', { name: 'Intensity', exact: true }).count(), 1, 'the selected light names its Intensity slider');
  await check('rooms (light selected)', page);
  await pickItem('Stoker');
  await page.locator('#effectAlpha').waitFor();
  await page.waitForTimeout(300);
  assert.equal(await page.getByRole('slider', { name: 'Opacity', exact: true }).count(), 1, 'the selected effect names its Opacity slider');
  await check('rooms (effect selected)', page);
  await pickItem('Candle', ['Shift']);
  await page.waitForFunction(() => /2 pictures selected/.test(document.querySelector('#itemProps')?.textContent || ''), null, { timeout: HTTP_TIMEOUT_MS });
  await check('rooms (two pictures selected)', page);

  // The new-room dialog's fields.
  await page.locator('#new').click();
  await page.locator('#dlg[open]').waitFor();
  await check('rooms (new room dialog)', page);
  await page.locator('#dlg button', { hasText: 'Cancel' }).click();
  await page.waitForTimeout(400);

  assert.deepEqual(bad, [], `form controls without an accessible name:\n${bad.join('\n')}`);
});
