// Tests for the shared sculpt.js shading/banking primitives and the two dev-preview Bestiary foes:
//   - The Crucible Knight (wk_crucible, glyph ⚔): grounded 7-ability executioner built with sculpt.js
//   - The Astrolabe Oculist (wk_oculist, glyph ☉): relentless hovering construct with 2.5D banking
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { B3_RAMPS, mask, chamferDist, sculptLayer, bankSculpt, compositeSculpt } from '../../../js/works/art/astra/sculpt.js';
import { FOES } from '../../../js/works/art/actors.js';
import { crucibleSprite } from '../../../js/works/art/actors/crucible.js';
import { oculistSprite } from '../../../js/works/art/actors/oculist.js';
import { CRUCIBLE_GLYPH, CRUCIBLE } from '../../../js/works/foes/crucible.js';
import { OCULIST_GLYPH, OCULIST } from '../../../js/works/foes/oculist.js';
import { bestiaryPens, installBestiary } from '../../../js/works/world/bestiary.js';
import { enemyKindDef, createEnemy } from '../../../js/entities/enemy.js';
import { Level } from '../../../js/world/level.js';

function flatLevel(cols = 40, rows = 14) {
  return new Level({
    cols,
    rows,
    solids: [
      [0, 0, cols - 1, 0],
      [0, rows - 1, cols - 1, rows - 1],
      [0, 0, 0, rows - 1],
      [cols - 1, 0, cols - 1, rows - 1],
    ],
  });
}

function makeWorld(level, px = 180, py = 12 * 16 - 20) {
  const hits = [];
  const hostiles = [];
  return {
    level,
    player: { x: px, y: py, w: 12, h: 20, vx: 0, vy: 0, grounded: true, facing: 1 },
    sword: { slash: null },
    arsenal: { states: {} },
    hostiles,
    enemies: [],
    hits,
    effects: { particle() {}, line() {}, addShake() {} },
    damagePlayer(amt, x, y, src) { hits.push({ amt, x, y, src }); },
  };
}

test('sculpt.js: chamfer distance field, B3 shading, 2.5D banking and outline compositing', () => {
  const m = mask(24, 24, b => {
    b.oval(12, 12, 7, 9);
    b.mirrorX(12);
  });
  const dist = chamferDist(m.data, 24, 24);
  assert.ok(dist[12 * 24 + 12] >= 12, 'centre of dome has positive chamfer depth');
  assert.equal(dist[0], 0, 'outside pixels have zero distance');

  const layer = sculptLayer(m, 24, 24, B3_RAMPS.bronze);
  assert.ok(layer.px.some(Boolean), 'sculptLayer paints non-empty pixels');
  const banked = bankSculpt(layer, 0.35, 12, 6);
  assert.ok(banked.px.some(Boolean), 'bankSculpt preserves visible pixels under 2.5D tilt');

  const normal = compositeSculpt(24, 24, [banked], { underside: true });
  const flashed = compositeSculpt(24, 24, [banked], { underside: true, flash: true });
  assert.equal(normal.width, 24);
  assert.equal(flashed.height, 24);
});

test('Bestiary registers Crucible Knight (grounded) and Astrolabe Oculist (air) pens', () => {
  installBestiary();
  const pens = bestiaryPens();
  const crucible = pens.find(p => p.kind === 'wk_crucible');
  const oculist = pens.find(p => p.kind === 'wk_oculist');
  assert.ok(crucible, 'Crucible Knight has a Bestiary pen');
  assert.equal(crucible.glyph, CRUCIBLE_GLYPH);
  assert.equal(crucible.air, false);
  assert.ok(oculist, 'Astrolabe Oculist has a Bestiary pen');
  assert.equal(oculist.glyph, OCULIST_GLYPH);
  assert.equal(oculist.air, true);
});

test('Crucible Knight: art cache, frontal Aegis guard, bash riposte, uppercut, plunge and overclock', () => {
  const def = enemyKindDef('wk_crucible');
  assert.ok(def, 'wk_crucible is registered');
  assert.equal(def.hp, CRUCIBLE.hp);
  assert.equal(typeof FOES.wk_crucible, 'function');
  assert.equal(typeof FOES.wk_crucible.dead, 'function');

  // Sprite caching check across key states
  for (const st of ['patrol', 'guard', 'bash', 'cleaveWind', 'cleave', 'upperWind', 'upper', 'leapWind', 'leap', 'plunge', 'waveSlashWind', 'waveSlash', 'slamWind', 'slam', 'returnWind', 'returnCut', 'finishWind', 'finishCut', 'dead']) {
    const a = crucibleSprite(st, 0, false, false);
    const b = crucibleSprite(st, 0, false, false);
    assert.equal(a, b, `crucibleSprite caches ${st}`);
    assert.ok(a.width > 0 && a.height > 0);
  }

  const level = flatLevel();
  const world = makeWorld(level, 220, 13 * 16 - 20);
  const e = createEnemy({ kind: 'wk_crucible', x: 260, y: 13 * 16 - CRUCIBLE.h });
  world.enemies.push(e);

  // Guard blocks frontal hits, not hits from behind
  e.state = 'guard';
  e.dir = -1;
  world.player.x = 220;
  assert.equal(def.block(world, e), true, 'blocks frontal hit while guarding');
  world.player.x = 320;
  assert.equal(def.block(world, e), false, 'does not block hit from behind');

  // Blocking a frontal hit chains into shield-bash riposte on update
  world.player.x = 220;
  e.state = 'guard';
  e.stateT = 0;
  def.block(world, e);
  def.update(world, e, 1 / 60);
  assert.equal(e.state, 'bash', 'guard block triggers shield-bash riposte');

  // Overclock triggers at <= 50% HP
  e.hp = Math.floor(e.maxHp * 0.5);
  def.update(world, e, 1 / 60);
  assert.equal(e.hot, true, 'overclocks at <= 50% HP');
});

test('Astrolabe Oculist: art cache, relentless post-attack flow (no rest), volley and overclock', () => {
  const def = enemyKindDef('wk_oculist');
  assert.ok(def, 'wk_oculist is registered');
  assert.equal(def.hp, OCULIST.hp);
  assert.equal(typeof FOES.wk_oculist, 'function');
  assert.equal(typeof FOES.wk_oculist.dead, 'function');

  for (const st of ['hover', 'warn', 'attack', 'dash', 'volleyWind', 'volley', 'pulseWind', 'pulse']) {
    const a = oculistSprite(st, 3);
    const b = oculistSprite(st, 3);
    assert.equal(a, b, `oculistSprite caches ${st}`);
    assert.ok(a.width > 0 && a.height > 0);
  }

  const level = flatLevel();
  const world = makeWorld(level, 180, 13 * 16 - 20);
  const e = createEnemy({ kind: 'wk_oculist', x: 280, y: 120 });
  world.enemies.push(e);

  // After Slag Lance attack finishes, transitions straight back to hover (no resting pause)
  e.state = 'attack';
  e.stateT = OCULIST.attack;
  e.aimA = Math.PI;
  def.update(world, e, 1 / 60);
  assert.equal(e.state, 'hover', 'Slag Lance returns straight to hover with no rest state');

  // Astrolabe Volley fires sword-deflectable projectiles
  e.state = 'volleyWind';
  e.stateT = OCULIST.volleyWind;
  e.aimA = Math.PI;
  def.update(world, e, 1 / 60);
  assert.equal(e.state, 'volley');
  assert.equal(world.hostiles.length, 3, 'normal volley fires 3 deflectable orbs');
  assert.equal(world.hostiles[0].deflectable, true);

  // Overclock triggers at <= 50% HP
  e.hp = Math.floor(e.maxHp * 0.5);
  def.update(world, e, 1 / 60);
  assert.equal(e.hot, true, 'overclocks at <= 50% HP');
});

test('Forge Crown locks the warning, allows a dodge and hits at most once', () => {
  const def = enemyKindDef('wk_crucible');
  for (const dodge of [false, true]) {
    const world = makeWorld(flatLevel(), 140, 188);
    const e = createEnemy({ kind: 'wk_crucible', x: 260, bottom: 208 });
    world.enemies.push(e);
    e.grounded = true;
    e.cool = 0;
    const tick = () => def.update(world, e, 1 / 120);
    tick();
    assert.equal(e.state, 'crownWind');
    if (dodge) world.player.x -= 40;
    for (let i = 0; i < 85; i++) tick();
    assert.equal(e.crownX, 146);
    assert.equal(world.hits.length, 0);
    for (let i = 0; i < 48; i++) tick();
    assert.equal(e.state, 'patrol');
    assert.equal(world.hits.length, dodge ? 0 : 1);
  }
});

test('Forge Crown draws the locked warning and eruption at the damage location', () => {
  const def = enemyKindDef('wk_crucible');
  const world = makeWorld(flatLevel(), 140, 188);
  const e = createEnemy({ kind: 'wk_crucible', x: 260, bottom: 208 });
  world.enemies.push(e);
  e.grounded = true;
  e.cool = 0;
  const g = document.createElement('canvas').getContext('2d');
  const pixels = new Set();
  g.fillRect = (x, y) => pixels.add(x + ',' + y);
  def.update(world, e, 1 / 120);
  world.player.x -= 60;
  def.render(g, e, world);
  assert.ok(pixels.has('146,156'), 'warning marks the peak before the eruption');
  assert.ok(pixels.has('126,206') && pixels.has('166,206'), 'both edges are visible');
  pixels.clear();
  for (let i = 0; i < 100; i++) def.update(world, e, 1 / 120);
  def.render(g, e, world);
  assert.ok(pixels.has('146,156'), 'centre blade reaches the marked height');
  assert.ok(!pixels.has('86,156'), 'the effect did not follow the dodge');
});

test('Crucible combo shows distinct contact poses when damage starts', () => {
  const g = document.createElement('canvas').getContext('2d');
  const e = createEnemy({ kind: 'wk_crucible', x: 260, bottom: 208 });
  e.state = 'cleave';
  e.cleaveT = CRUCIBLE.cleaveDur;
  e.stateT = e.cleaveT * 0.14;
  e.hot = true;
  const frames = [];
  g.drawImage = image => frames.push(image);
  for (const combo of [0, 1, 2]) {
    e.combo = combo;
    FOES.wk_crucible(g, e, {}, 0);
  }
  assert.equal(new Set(frames).size, 3);
  for (const [i, pose] of ['cleave', 'returnCut', 'finishCut'].entries()) {
    assert.equal(frames[i], crucibleSprite(pose, 2, false, true));
  }
});

test('Crucible Knight resumes pursuit immediately after every former rest point', () => {
  const def = enemyKindDef('wk_crucible');
  for (const hot of [false, true]) {
    for (const state of ['cleave', 'plunge', 'slam', 'crown']) {
      const world = makeWorld(flatLevel(), 140, 188);
      const e = createEnemy({ kind: 'wk_crucible', x: 260, bottom: 208 });
      world.enemies.push(e);
      Object.assign(e, {
        state, hot, grounded: true, impact: true, hitDone: true,
        combo: hot ? 2 : 1, stateT: 0.36, plungeLandT: CRUCIBLE.plungeLandDur,
      });
      def.update(world, e, 1 / 120);
      assert.equal(e.state, 'patrol', state);
      assert.equal(e.cool, hot ? CRUCIBLE.hotCool : CRUCIBLE.cool);
      def.update(world, e, 1 / 120);
      assert.ok(e.vx < 0, state + ' should allow pursuit during cooldown');
    }
  }
});
