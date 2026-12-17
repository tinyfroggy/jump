// The one foe contract (editor/shared/foe-core.js, ENT-1/2/3/4/8/9/10): tiers and their health
// caps agree in the editors, the share gate and the runtime; a fight plan survives a tier change
// dormant; glyphs run past 9; deleting can never strand a placed glyph; a mini-boss reward drops
// where it falls and a beaten custom boss stays beaten.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../support/harness.mjs';
import { worksSim, works, col, FEET } from '../support/works-kit.mjs';
import { createEnemy, damageEnemy, enemyKindDef } from '../../js/entities/enemy.js';
import { registerCustomFoe, customFoeDef, FOE_OF } from '../../js/works/foes/roles.js';
import { foeTier, foeHpCap, foeReward, FOE_GLYPH_POOL } from '../../js/works/custom/custom.js';
import { ROOMS } from '../../js/works/rooms.js';
import { RECTS } from '../../js/works/world/layout.js';
import {
  normalizeFoe, foeToSave, clampHealth, nextFreeGlyph, freeGlyphs, isFoeGlyph,
  duplicateFoe, foePlacement, canDeleteFoe, deleteFoeWithErase, allFoeDescriptors,
} from '../../editor/shared/foe-core.js';
import { GAME_ENEMIES, HERO_INFO } from '../../editor/shared/game-things.js';
import { HEALTH } from '../../js/works/run.js';
import { SWORD } from '../../js/tuning.js';
import { validateShareData } from '../../editor/shared/share.js';

const FIGHT = { phases: [{ from: 1, moves: [{ move: 'shoot', n: 2, wait: 0.5 }, { move: 'charge' }] }] };

test('foe tiers: legacy boss means boss, tier wins when they agree, the boolean wins a stale pair', () => {
  assert.equal(foeTier({ boss: true }), 'boss');
  assert.equal(foeTier({}), 'enemy');
  assert.equal(foeTier({ tier: 'mini', boss: true }), 'mini');
  assert.equal(foeTier({ tier: 'boss', boss: true }), 'boss');
  assert.equal(foeTier({ tier: 'mini' }), 'mini');
  assert.equal(foeTier({ tier: 'mini', boss: false }), 'enemy', 'a patch that only unticked Boss means enemy');
  assert.equal(foeTier({ tier: 'enemy', boss: true }), 'boss', 'a patch that only ticked Boss means boss');
  assert.equal(foeTier({ tier: 'overlord' }), 'enemy', 'an unknown tier falls back to enemy');
  assert.equal(foeHpCap({ tier: 'enemy' }), 99);
  assert.equal(foeHpCap({ tier: 'mini' }), 999);
  assert.equal(foeHpCap({ boss: true }), 999);
  assert.equal(foeReward({ tier: 'mini', reward: 'vessel' }), 'vessel');
  assert.equal(foeReward({ tier: 'boss', reward: 'vessel' }), null, 'only a mini-boss keeps a reward');
  assert.equal(foeReward({ tier: 'mini', reward: 'gun' }), null);
});

test('ENT-1: saved health is the played health, for every tier (editor == runtime)', () => {
  for (const [tier, cap] of [['enemy', 99], ['mini', 999], ['boss', 999]]) {
    for (const hp of [1, 50, 99, 100, 500, 999, 5000]) {
      const saved = foeToSave({}, { name: 'T', base: 'crawler', hp, tier, boss: tier !== 'enemy' });
      assert.equal(saved.hp, Math.min(hp, cap), `${tier} hp ${hp} saves at the cap`);
      const def = customFoeDef({ name: 'T', base: 'crawler', ...saved });
      assert.equal(def.hp, saved.hp, `${tier} hp ${hp}: editor and game agree`);
      assert.equal(def.tier, tier);
      assert.equal(def.boss, tier !== 'enemy', 'mini and boss both show the bar');
    }
  }
  assert.equal(clampHealth(500, 'enemy'), 99);
  assert.equal(clampHealth(500, { boss: true }), 500);
});

test('ENT-2: toggling tier away from boss and back preserves the fight plan exactly', () => {
  const boss = foeToSave({}, { name: 'B', base: 'charger', hp: 80, tier: 'boss', boss: true });
  boss.fight = structuredClone(FIGHT);
  let cur = boss;
  for (const tier of ['enemy', 'mini', 'enemy', 'boss']) {
    cur = foeToSave(cur, { ...normalizeFoe(cur), tier, boss: tier !== 'enemy' });
    assert.deepEqual(cur.fight, FIGHT, `fight plan dormant-preserved as ${tier}`);
  }
  // The runtime runs it only as a boss; dormant tiers play their base behaviour.
  assert.ok(customFoeDef({ ...boss, tier: 'boss' }).init, 'boss def carries the fight runner');
  const miniDef = customFoeDef({ ...boss, tier: 'mini', boss: true });
  assert.equal(miniDef.tier, 'mini');
  assert.equal(miniDef.boss, true, 'mini still gets the health bar');
});

test('ENT-8: duplicate deep-clones the fight and takes a fresh glyph past 9 when needed', () => {
  const foes = {};
  for (const g of '123456789') foes[g] = { name: `F${g}`, base: 'crawler', hp: 3 };
  foes['5'].fight = structuredClone(FIGHT);
  foes['5'].tier = 'boss'; foes['5'].boss = true;
  const r = duplicateFoe(foes, '5');
  assert.equal(r.glyph, 'C', 'the tenth foe takes the first spare letter, not a refusal');
  assert.equal(r.foe.name, 'F5 copy');
  assert.deepEqual(r.foe.fight, FIGHT);
  r.foe.fight.phases[0].moves.push({ move: 'wait' });
  assert.equal(foes['5'].fight.phases[0].moves.length, 2, 'the copy\'s fight is its own (deep clone)');
  assert.equal(duplicateFoe(foes, 'nope'), null);
  const full = Object.fromEntries(FOE_GLYPH_POOL.split('').map(g => [g, { name: g, base: 'crawler', hp: 1 }]));
  assert.equal(nextFreeGlyph(full), null);
  assert.equal(freeGlyphs(full).length, 0);
  assert.ok(isFoeGlyph('C') && isFoeGlyph('9') && !isFoeGlyph('x') && !isFoeGlyph('0') && !isFoeGlyph('c'),
    'pool glyphs only: shipped glyphs (x, c) and 0 are never allocated');
});

test('ENT-3: the delete guard names placed rooms; erase-and-delete leaves nothing dangling', () => {
  const data = {
    rooms: { A9: { map: ['....', '.C..', '####'] }, B2: { map: ['CCCC'] } },
    overrides: { A2: { map: ['..C.'] } },
    foes: { C: { name: 'Letter', base: 'crawler', hp: 3 }, 1: { name: 'One', base: 'crawler', hp: 3 } },
  };
  const shipped = { A1: ['....', '.C..'], A2: ['....', '....'] };
  assert.deepEqual(foePlacement(data, 'C', shipped), ['A1', 'A2', 'A9', 'B2'], 'new room, repainted shipped rooms and an untouched shipped room');
  assert.equal(canDeleteFoe(data, 'C', shipped).ok, false);
  assert.equal(canDeleteFoe(data, '1', shipped).ok, true);
  const touched = deleteFoeWithErase(data, 'C', shipped);
  assert.deepEqual(touched, ['A1', 'A2', 'A9', 'B2']);
  assert.equal(data.overrides.A2.map[0], '....', 'erased in the existing repaint too');
  assert.equal(data.foes.C, undefined, 'definition gone');
  assert.equal(data.rooms.A9.map[1], '....', 'erased in the new room');
  assert.equal(data.rooms.B2.map[0], '....');
  assert.equal(data.overrides.A1.map[1], '....', 'a shipped room gains a repaint with the glyph erased');
  assert.deepEqual(foePlacement(data, 'C', shipped), [], 'nothing dangling: the gate can pass again');
});

test('ADR-1 descriptor contract: shipped and custom foes share one shape, data-only foes appear', () => {
  const data = { foes: {
    C: { name: 'Letter Mini', base: 'charger', hp: 120, tier: 'mini', boss: true, reward: 'vessel', sprite: 'blob', size: 2 },
    2: { name: 'Plain', base: 'pod', hp: 4 },
  }, sprites: { blob: { frames: [['aa']], palette: { a: '#fff' } } } };
  const all = allFoeDescriptors(data, GAME_ENEMIES);
  const keys = Object.keys(allFoeDescriptors({}, GAME_ENEMIES)[0]).sort();
  for (const d of all) assert.deepEqual(Object.keys(d).sort(), keys, `${d.id} carries the full contract`);
  const mini = all.find(d => d.glyph === 'C');
  assert.equal(mini.source, 'custom');
  assert.equal(mini.tier, 'mini');
  assert.equal(mini.reward, 'vessel');
  assert.equal(mini.sound, 'piston', 'sound follows the behaviour base, as shipped foes\' do');
  assert.equal(mini.hp, 120);
  const shipped = all.find(d => d.source === 'code');
  assert.equal(shipped.tier, 'enemy');
  assert.equal(shipped.behaviour, GAME_ENEMIES[shipped.glyph].base);
});

test('share gate agrees: tier caps, dormant fights and pool glyphs (ENT-1/2/4)', () => {
  const base = { version: 1, rooms: {}, overrides: {}, doors: [], sprites: { pic: { palette: { a: '#ffffff' }, frames: [['aa']] } }, scenery: {}, blocks: {}, reskins: {} };
  const withFoe = f => ({ ...base, foes: { C: f } });
  assert.deepEqual(validateShareData(withFoe({ name: 'M', base: 'crawler', hp: 150, tier: 'mini', boss: true, sprite: 'pic' })), [], 'a mini-boss at 150 health in the pool letter C passes');
  assert.ok(validateShareData(withFoe({ name: 'E', base: 'crawler', hp: 150, sprite: 'pic' })).some(e => /1 to 99/.test(e)), 'a plain enemy at 150 is refused with the cap named');
  assert.deepEqual(validateShareData(withFoe({ name: 'E', base: 'crawler', hp: 3, sprite: 'pic', fight: FIGHT })), [], 'a dormant fight plan passes');
  assert.ok(validateShareData({ ...base, foes: { x: { name: 'X', base: 'crawler', hp: 3, sprite: 'pic' } } }).length, 'a shipped glyph as a foe key is refused');
});

// --- a placed custom mini-boss in a real room (ENT-8 reward, ENT-10 stays beaten) --------------
function foeRoom(id, glyph) {
  const g = [];
  for (let r = 0; r < 17; r++) g.push((r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`).split(''));
  g[15][4] = 'P';
  g[15][30] = glyph;
  ROOMS[id] = { name: `Foe ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')) };
  RECTS[id] = [[1300, 40, 2, 1]];
}
registerCustomFoe('C', { name: 'Letter Mini', base: 'charger', hp: 5, tier: 'mini', boss: true, reward: 'vessel', size: 1 });
FOE_OF.C = 'wk_customC';
foeRoom('ZENT1', 'C');

test('ENT-10: a beaten placed custom boss/mini-boss stays beaten on re-entry (kill-key, no respawn)', () => {
  const s = worksSim('ZENT1'); s.idle();
  const e = s.world.enemies.find(x => x.kind === 'wk_customC');
  assert.ok(e, 'the letter-glyph mini-boss spawned from its painted tile');
  assert.equal(e.tier, 'mini');
  assert.equal(e.reward, 'vessel');
  damageEnemy(s.world, e, 99, 'sword'); s.step(2);
  assert.equal(e.dead, true);
  works.devEnterRoom(s.world, 'ZF');
  works.devEnterRoom(s.world, 'ZENT1');
  assert.ok(!s.world.enemies.some(x => x.kind === 'wk_customC'), 'beaten stays beaten on re-entry');
});

test('ENT-8: a mini-boss reward is a heart piece where it falls, once, and waits if left behind', () => {
  const s = worksSim('ZENT1'); s.idle();
  const e = s.world.enemies.find(x => x.kind === 'wk_customC');
  const pieces0 = s.run.pieces;
  damageEnemy(s.world, e, 99, 'sword'); s.step(2);
  const pk = s.run.props.pickups.find(p => p.item === 'vessel');
  assert.ok(pk, 'the heart piece appeared where the mini-boss fell');
  // Leave without collecting: walk away and back — the piece waits, the mini-boss does not return.
  works.devEnterRoom(s.world, 'ZF');
  works.devEnterRoom(s.world, 'ZENT1');
  assert.ok(!s.world.enemies.some(x => x.kind === 'wk_customC'));
  const pk2 = s.run.props.pickups.find(p => p.item === 'vessel');
  assert.ok(pk2 && !pk2.taken, 'the uncollected reward waits in the room');
  s.place(pk2.x, pk2.bottom); s.step(4);
  assert.equal(s.run.pieces, pieces0 + 1, 'collecting grants the heart piece');
  works.devEnterRoom(s.world, 'ZF');
  works.devEnterRoom(s.world, 'ZENT1');
  assert.ok(!s.run.props.pickups.some(p => p.item === 'vessel'), 'a taken reward never drops twice');
});

test('ENT-15: the hero card numbers match the game tuning (no silent drift)', () => {
  assert.equal(HERO_INFO.hearts, HEALTH.max);
  assert.equal(HERO_INFO.swordDamage, SWORD.damage);
});

test('runtime agreement: a data-only foe (no code registration) plays from its descriptor values', () => {
  const def = customFoeDef({ name: 'Ghost', base: 'drifter', hp: 10, speed: 1.5, damage: 2, tier: 'enemy' });
  assert.equal(def.hp, 10);
  assert.equal(def.speedMul, 1.5);
  assert.equal(def.damage, 2);
  assert.equal(def.boss, false);
  const e = createEnemy({ kind: 'wk_customC', x: col(20), bottom: FEET });
  assert.equal(e.tier, 'mini', 'the registered mini carries its tier onto the foe');
  assert.ok(enemyKindDef('wk_customC'));
});

// --- Wave 3 (V1 verifier findings) -------------------------------------------------------------

test('V1-entities-2: tier round trips keep authored hp above 99 and a mini reward (dormant, not lost)', () => {
  let cur = foeToSave({}, { name: 'Boss500', base: 'charger', hp: 500, tier: 'boss', boss: true, reward: undefined });
  cur = foeToSave(cur, { ...normalizeFoe(cur), tier: 'enemy', boss: false });
  assert.equal(cur.hp, 99, 'as a plain enemy it plays at the 99 cap');
  assert.equal(cur.hpDormant, 500, 'the authored 500 is kept dormant');
  cur = foeToSave(cur, { ...normalizeFoe(cur), tier: 'boss', boss: true });
  assert.equal(cur.hp, 500, 'back to boss, the authored health is its health again');
  assert.ok(!('hpDormant' in cur), 'and the dormant copy clears');
  // An explicit health edit replaces the authored value (and clears dormant).
  cur = foeToSave(cur, { ...normalizeFoe(cur), tier: 'enemy', boss: false });
  cur = foeToSave(cur, { ...normalizeFoe(cur), hp: 40 });
  assert.equal(cur.hp, 40);
  assert.ok(!('hpDormant' in cur), 'typing a new health clears the dormant 500');
  cur = foeToSave(cur, { ...normalizeFoe(cur), tier: 'boss', boss: true });
  assert.equal(cur.hp, 40, 'the explicit edit is what resurfaces');
  // Reward: dormant off-mini, restored on mini; explicit clear wins.
  let m = foeToSave({}, { name: 'Mini', base: 'crawler', hp: 30, tier: 'mini', boss: true, reward: 'vessel' });
  assert.equal(m.reward, 'vessel');
  m = foeToSave(m, { ...normalizeFoe(m), tier: 'enemy', boss: false });
  assert.equal(m.reward, 'vessel', 'reward kept dormant on a plain enemy');
  assert.equal(foeReward(m), null, 'but the runtime only grants it to a mini');
  m = foeToSave(m, { ...normalizeFoe(m), tier: 'mini', boss: true });
  assert.equal(m.reward, 'vessel', 'and it is back on a mini-boss');
  m = foeToSave(m, { ...normalizeFoe(m), reward: undefined });
  assert.ok(!('reward' in m), 'an explicit no-reward edit clears it');
});

test('V1-entities-1: the erase-delete save carries the erased rooms over the newest data as base', async () => {
  const { saveFoeEraseFromRooms } = await import('../../editor/shared/save-paths.js');
  const fresh = {
    rooms: { A9: { name: 'R', map: ['....', '.2..', '####'] } },
    overrides: {},
    foes: { 2: { name: 'Two', base: 'crawler', hp: 3 } },
  };
  let sent = null, sentOpts = null;
  const fakeSaver = { save: async (extra, opts) => { sent = extra; sentOpts = opts; return { ok: true, sections: { ...extra } }; } };
  const { r, where } = await saveFoeEraseFromRooms(fakeSaver, fresh, '2', {});
  assert.ok(r.ok);
  assert.deepEqual(where, ['A9']);
  assert.equal(sent.rooms.A9.map[1], '....', 'the erased room section is IN the save payload');
  assert.equal(sentOpts.extraBase.rooms.A9.map[1], '.2..', 'over the newest saved rooms as merge base');
  assert.equal(fresh.rooms.A9.map[1], '.2..', 'the caller\'s fresh snapshot was not mutated');
});

function foeRoom2(id, glyphCols, extra = {}) {
  const g = [];
  for (let r = 0; r < 17; r++) g.push((r === 0 || r === 16 ? '#'.repeat(60) : `#${'.'.repeat(58)}#`).split(''));
  g[15][4] = 'P';
  for (const [ch, c] of glyphCols) g[15][c] = ch;
  ROOMS[id] = { name: `Foe ${id}`, district: 'A', zone: 'Test', zoneId: 'wk_intake', map: g.map(r => r.join('')), ...extra };
  RECTS[id] = [[1300, 40, 2, 1]];
}
foeRoom2('ZENT2', [['C', 30], ['C', 38]]);

test('V1-entities-3: the same mini glyph placed twice drops ONE heart piece per save (not per placement)', () => {
  const s = worksSim('ZENT2'); s.idle();
  const minis = s.world.enemies.filter(x => x.kind === 'wk_customC');
  assert.equal(minis.length, 2, 'both placements spawn and fight');
  const pieces0 = s.run.pieces;
  for (const m of minis) damageEnemy(s.world, m, 99, 'sword');
  s.step(2);
  const vessels = s.run.props.pickups.filter(p => p.item === 'vessel');
  assert.equal(vessels.length, 1, 'one vessel for the kind, however many times it is painted');
  s.place(vessels[0].x, vessels[0].bottom); s.step(4);
  assert.equal(s.run.pieces, pieces0 + 1, 'exactly one heart piece granted');
  works.devEnterRoom(s.world, 'ZF'); works.devEnterRoom(s.world, 'ZENT2');
  assert.ok(!s.run.props.pickups.some(p => p.item === 'vessel'), 'and it never re-drops');
});

// --- ENT-7 data/runtime/validation half ---------------------------------------------------------
foeRoom2('ZENT3', [['C', 30], ['C', 38]], { foeParams: { C: [{ hp: 9, speed: 2, damage: 3 }, {}] } });

test('ENT-7: a per-placement tuning changes only that placed copy in the real game', () => {
  const s = worksSim('ZENT3'); s.idle();
  const minis = s.world.enemies.filter(x => x.kind === 'wk_customC').sort((a, b) => a.x - b.x);
  assert.equal(minis.length, 2);
  const [tuned, plain] = minis;
  assert.equal(tuned.hp, 9, 'first placement plays at its tuned health');
  assert.equal(tuned.speedMul, 2, 'and its tuned speed');
  assert.equal(tuned.damage, 3, 'and its tuned damage');
  assert.equal(plain.hp, 5, 'the second placement keeps the foe\'s own health');
  assert.equal(plain.speedMul, 1);
  assert.equal(plain.damage, 1);
});

test('ENT-7: syncFoeParams keeps one entry per placement in reading order', async () => {
  const { syncFoeParams, foeParamOk, tunedPlacements } = await import('../../editor/shared/foe-core.js');
  const map = ['.C..C.', '......', 'C.....'];
  const first = syncFoeParams({}, map, ['C']);
  assert.deepEqual(first.foeParams, { C: [{}, {}, {}] });
  assert.equal(first.changed, true);
  const chosen = { C: [{ hp: 9 }, {}, { speed: 1.5 }] };
  assert.equal(syncFoeParams(chosen, map, ['C']).changed, false, 'valid tunings stay put');
  const grown = syncFoeParams(chosen, [...map, 'C.....'], ['C']);
  assert.deepEqual(grown.foeParams.C, [{ hp: 9 }, {}, { speed: 1.5 }, {}], 'a new placement appends untuned');
  const shrunk = syncFoeParams(grown.foeParams, ['.C..C.'], ['C']);
  assert.deepEqual(shrunk.foeParams.C, [{ hp: 9 }, {}], 'removed placements drop their tunings');
  assert.ok(foeParamOk({ hp: 9, speed: 2, damage: 3 }) && foeParamOk({}) && !foeParamOk({ hp: 0 }) && !foeParamOk({ fly: 1 }) && !foeParamOk('x'));
  assert.equal(tunedPlacements({ A9: { foeParams: { C: [{ hp: 9 }, {}] } }, B2: { foeParams: { C: [{ speed: 2 }] } } }, 'C'), 2);
  assert.equal(tunedPlacements({}, 'C'), 0);
});

test('ENT-7: the author gate and share gate judge foeParams shape, ranges and counts', async () => {
  const { foeParamErrors } = await import('../../tools/works/custom-apply.mjs');
  const grid = { w: 4, h: 2, at: (c, r) => ['.C..', '.C..'][r][c] };
  assert.deepEqual(foeParamErrors('A9', { foeParams: { C: [{ hp: 9 }, {}] } }, grid), []);
  assert.ok(foeParamErrors('A9', { foeParams: { C: [{ hp: 9 }] } }, grid).some(e => /settings for 2 placed/.test(e)), 'count mismatch named');
  assert.ok(foeParamErrors('A9', { foeParams: { C: [{ hp: 0 }, { zzz: 1 }] } }, grid).length >= 2, 'bad ranges/keys named');
  assert.ok(foeParamErrors('A9', { foeParams: { x: [] } }, grid).some(e => /not an editor enemy glyph/.test(e)));
  assert.ok(foeParamErrors('A9', { foeParams: 'nope' }, grid).length);
  // Share gate mirrors it on raw maps.
  const shareBase = { version: 1, rooms: { A9: { name: 'R', rects: [[1, 11, 1, 1]], map: ['.C..', '.C..'], foeParams: { C: [{ hp: 9 }, {}] } } }, overrides: {}, doors: [], foes: { C: { name: 'M', base: 'charger', hp: 5, tier: 'mini', boss: true, reward: 'vessel' } }, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
  const errs = validateShareData(shareBase, { shippedRooms: [], knownRooms: ['A9'] });
  assert.ok(!errs.some(e => /foeParams|enemy C/.test(e)), `valid foeParams pass share (got ${errs.join('; ')})`);
  const bad = structuredClone(shareBase); bad.rooms.A9.foeParams.C = [{ hp: 0 }];
  assert.ok(validateShareData(bad, { shippedRooms: [], knownRooms: ['A9'] }).some(e => /enemy C/.test(e)), 'bad foeParam refused at share');
});
