// The Unending Works: storage isolation (js/core/storage.js). The harness runs the legacy suites
// with JUMP_STORAGE_NS = '' (legacy key names); this file switches to the real namespace, seeds
// sentinel records of every earlier build and plays a Works session that writes the save, the
// settings, the controls remap, the gun order and mode, and the analytics. Afterwards every legacy
// record is byte-identical, every write is under 'jump-mv:', and nothing ever called clear().
import test from 'node:test';
import assert from 'node:assert/strict';
import { works, saveMod, analytics, col, FEET, spyStorage } from '../../support/works-kit.mjs';
import { makeSim } from '../../support/harness.mjs';
import { setStorageNs, storageNs, DEFAULT_NS, sget, sset, sremove } from '../../../js/core/storage.js';
import { loadSettings, saveSettings, setSetting, controlsChanged, SETTINGS, SETTINGS_KEY } from '../../../js/core/settings.js';
import { rebind, resetBindings, bindingOf } from '../../../js/core/input.js';
import { swapSlots, setSwitchMode, loadSwitchMode } from '../../../js/weapons/arsenal.js';
import * as trialAnalytics from '../../../js/chapter/analytics.js';

// Sentinel records of the earlier builds (exact bytes, deliberately odd so any rewrite shows).
const LEGACY = {
  'jump.trial.v1': '{"v":1,"room":"T3","sentinel":"trial-save é☃"}',
  'jump.trial.records.v1': '{"v":1,"best":123.456,"sentinel":true}',
  'jump.trial.analytics.v1': '{"v":1,"created":1,"events":[{"t":"sentinel"}]}',
  'jump.settings.v1': '{"v":1,"values":{"master":3,"music":2,"largeText":true},"controls":{}}',
  'jump.loadout': '["sniper","pistol","rpg","machinegun"]',
  'jump.switchMode': 'manual',
  'jump.autoSwap': '0',
  'jump.stick': '{"dead":0.31,"sentinel":1}',
  'jump.tutorialDone': '1',
  'unrelated.app.key': 'leave me alone',
};

function seed() {
  for (const [k, v] of Object.entries(LEGACY)) globalThis.localStorage.setItem(k, v);
}
const snapshotLegacy = () => Object.fromEntries(Object.keys(LEGACY).map(k => [k, globalThis.localStorage.getItem(k)]));

test('storage: the real build namespace is jump-mv: (the harness override is only for legacy suites)', () => {
  assert.equal(DEFAULT_NS, 'jump-mv:');
  assert.equal(storageNs(), '', 'harness sets the legacy-compatible namespace');
});

test('storage: a full Works session never touches the earlier builds\' records', () => {
  const sim = makeSim('flat'); // the harness resets FakeStorage here, before the spy
  setStorageNs(DEFAULT_NS);
  seed();
  const log = spyStorage();
  try {
    // Earlier settings carry over read-only (one-way seed).
    loadSettings();
    assert.equal(SETTINGS.master, 3);
    assert.equal(SETTINGS.largeText, true);

    // --- a Works session with real input ---
    const world = sim.world;
    works.startWorks(world, 'new', { skipScene: true });
    works.devEnterRoom(world, 'ZP');
    world.works.dev = false; world.works.flags.delete('dev');
    const run = world.works;
    sim.place(col(18), FEET); sim.p.grounded = false; sim.step(2);
    sim.input.hold('right');
    sim.until(x => x.world.works.guns.has('pistol') && x.world.works.modules.has('ring'), 900);
    sim.input.release('right');
    sim.step(4);
    assert.ok(run.guns.has('pistol') && run.modules.has('ring'), 'pickups collected');
    // A rest (real interact) saves and refreshes.
    const r = run.props.rests[0];
    sim.place(r.x, r.bottom); sim.p.grounded = false; sim.step(10);
    sim.input.tap('interact'); sim.step(1);
    assert.equal(run.ui && run.ui.kind, 'rest');
    sim.step(20); sim.input.tap('back'); sim.step(1);
    // Settings, a controls remap, the gun order and switch mode, the stick reset.
    setSetting('music', 9);
    rebind('interact', 'keys', 1, 'KeyY');
    controlsChanged();
    saveSettings();
    swapSlots(world, 0, 1);
    setSwitchMode(world, 'assisted');
    sremove('jump.stick');
    // Analytics of both builds.
    analytics.track('storage_test', {});
    analytics.flushAnalytics();
    trialAnalytics.track('storage_test', {});
    trialAnalytics.flushAnalytics();
    works.leaveWorks(world);
    // Continue, then a new game (clears the Works save through a tombstone, never a global clear).
    works.startWorks(world, 'continue', { skipScene: true });
    assert.ok(world.works.guns.has('pistol'), 'continue restored the namespaced save');
    works.leaveWorks(world);
    works.startWorks(world, 'new', { skipScene: true });
    assert.equal(world.works.guns.size, 0, 'new game starts clean');
    works.leaveWorks(world);
  } finally {
    log.restore();
  }

  // 1. Legacy records byte-identical.
  assert.deepEqual(snapshotLegacy(), LEGACY);
  // 2. Every write and remove was under the namespace.
  assert.ok(log.set.length > 10, `the session wrote (${log.set.length} writes)`);
  const stray = [...log.set, ...log.remove].filter(k => !k.startsWith(DEFAULT_NS));
  assert.deepEqual(stray, [], 'no write outside jump-mv:');
  for (const k of [saveMod.SAVE_KEY, analytics.ANALYTICS_KEY, SETTINGS_KEY, 'jump.loadout', 'jump.switchMode', 'jump.autoSwap', trialAnalytics.ANALYTICS_KEY]) {
    assert.ok(log.set.includes(DEFAULT_NS + k), `${k} written under the namespace`);
  }
  // 3. Never cleared.
  assert.equal(log.clear, 0, 'localStorage.clear() never called');

  // The namespaced copies win on read; the removed stick reads as gone while its legacy record stays.
  assert.equal(JSON.parse(sget(SETTINGS_KEY)).values.music, 9);
  assert.equal(JSON.parse(globalThis.localStorage.getItem('jump.settings.v1')).values.music, 2);
  assert.equal(sget('jump.stick'), null);
  assert.equal(globalThis.localStorage.getItem('jump.stick'), LEGACY['jump.stick']);
  assert.equal(loadSwitchMode(), 'assisted');
  assert.equal(globalThis.localStorage.getItem('jump.switchMode'), 'manual');
  assert.equal(bindingOf('interact').keys[1], 'KeyY');
  assert.equal(JSON.parse(sget(SETTINGS_KEY)).controls.interact.keys[1], 'KeyY', 'the remap is saved (namespaced)');

  resetBindings();
  setStorageNs('');
});

test('storage: the namespace layer (write, read-through, tombstone) never writes a bare key', () => {
  globalThis.localStorage.clear(); // harness-level reset, outside the spy
  setStorageNs(DEFAULT_NS);
  globalThis.localStorage.setItem('k.legacy', 'old');
  const log = spyStorage();
  try {
    assert.equal(sget('k.legacy'), 'old', 'reads fall through to the legacy record');
    assert.equal(sset('k.legacy', 'new'), true);
    assert.equal(sget('k.legacy'), 'new');
    sremove('k.legacy');
    assert.equal(sget('k.legacy'), null, 'a tombstone hides the legacy value');
    assert.equal(sget('k.never'), null);
  } finally { log.restore(); setStorageNs(''); }
  assert.equal(globalThis.localStorage.getItem('k.legacy'), 'old');
  assert.deepEqual(log.set, ['jump-mv:k.legacy', 'jump-mv:k.legacy']);
  assert.deepEqual(log.remove, []);
  assert.equal(log.clear, 0);
});

test('storage: no shipped module calls localStorage directly or clears it', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('../../../js/', import.meta.url));
  const files = [];
  const walk = async dir => {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      if (e.isDirectory()) await walk(join(dir, e.name));
      else if (e.name.endsWith('.js')) files.push(join(dir, e.name));
    }
  };
  await walk(root);
  const bad = [];
  for (const f of files) {
    const src = (await readFile(f, 'utf8')).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    if (/\.clear\s*\(\s*\)/.test(src) && /localStorage|sessionStorage|store\(\)/.test(src)) {
      if (/(localStorage|sessionStorage|store\(\))\s*\.clear\s*\(/.test(src)) bad.push(`${f}: clear()`);
    }
    if (!f.replace(/\\/g, '/').endsWith('core/storage.js') && /localStorage\s*\.\s*(setItem|removeItem|getItem|clear)/.test(src)) bad.push(`${f}: direct localStorage`);
  }
  assert.deepEqual(bad, []);
});
