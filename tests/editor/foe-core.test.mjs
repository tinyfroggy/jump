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
  duplicateFoe, duplicateFoeNames, foePlacement, canDeleteFoe, deleteFoeWithErase, allFoeDescriptors,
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

test('V6-content-3: duplicating a foe twice gives the first free copy names, never two of one name', () => {
  const foes = { '1': { name: 'Gnat', base: 'crawler', hp: 3 } };
  const first = duplicateFoe(foes, '1');
  foes[first.glyph] = first.foe;
  const second = duplicateFoe(foes, '1');
  assert.equal(first.foe.name, 'Gnat copy');
  assert.equal(second.foe.name, 'Gnat copy 2', 'the second copy of the original does not reuse the first copy\'s name');
  foes[second.glyph] = second.foe;
  assert.deepEqual(duplicateFoeNames(foes), [], 'no shared name, so no duplicate-name toast on later saves');
  // A case-insensitive clash still counts, and a freed name is reused first.
  const mixed = { '1': { name: 'Gnat', base: 'crawler', hp: 3 }, '2': { name: ' gnat COPY ', base: 'crawler', hp: 3 } };
  assert.equal(duplicateFoe(mixed, '1').foe.name, 'Gnat copy 2');
  const gap = { '1': { name: 'Gnat', base: 'crawler', hp: 3 }, '2': { name: 'Gnat copy 2', base: 'crawler', hp: 3 } };
  assert.equal(duplicateFoe(gap, '1').foe.name, 'Gnat copy', 'the first free name wins, gaps included');
  const ofCopy = duplicateFoe(foes, first.glyph);
  assert.equal(ofCopy.foe.name, 'Gnat copy copy', 'duplicating a copy copies the copy\'s name');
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

// --- Wave 4 (V2-content verifier) ---------------------------------------------------------------

test('V2-content-1: erase-and-delete a TUNED foe clears its foeParams slots everywhere (gate stays clean)', async () => {
  const { deleteFoeWithErase: del, syncFoeParams: syncFP } = await import('../../editor/shared/foe-core.js');
  const data = {
    version: 1,
    rooms: { A9: { name: 'R', rects: [[0, 0, 1, 1]], map: ['....', '.2..', '####'], params: {}, foeParams: { '2': [{ hp: 9, speed: 1.5 }] } } },
    overrides: { A1: { map: ['....', '.2..', '####'], foeParams: { '2': [{ damage: 3 }] } } },
    doors: [], foes: { '2': { name: 'Tuned', base: 'crawler', hp: 5, size: 1 } },
    sprites: {}, scenery: {}, blocks: {}, reskins: {},
  };
  del(data, '2', { A1: ['....', '.2..', '####'] });
  assert.equal(data.foes['2'], undefined);
  for (const [id, def] of Object.entries({ ...data.rooms, ...data.overrides })) {
    assert.ok(!def.foeParams || !('2' in def.foeParams), `${id} foeParams cleared for the erased glyph`);
    assert.deepEqual(syncFP(def.foeParams, def.map, Object.keys(data.foes)).foeParams, def.foeParams || {}, `${id} foeParams in sync with its map`);
  }
  const errs = validateShareData(data, { knownRooms: ['A1', 'A9'], shippedRooms: ['A1'] });
  assert.deepEqual(errs.filter(e => /foeParam|places no|enemy 2/.test(e)), [], `gate clean: ${errs.join('; ')}`);
});

test('V2-content-2: legacy plain foes (saved hp 100-999 pre-contract) keep their authored health dormant', () => {
  const legacy = { name: 'Legacy', base: 'crawler', hp: 100, sprite: 'x', size: 1 };
  const n = normalizeFoe(legacy);
  assert.equal(n.hp, 99); assert.equal(n.hpDormant, 100);
  const saved = foeToSave(legacy, { ...n });
  assert.equal(saved.hp, 99);
  assert.equal(saved.hpDormant, 100, 'first editor save keeps the authored 100 dormant (was lost as 99)');
  const savedFresh = foeToSave({}, { ...n });
  assert.equal(savedFresh.hpDormant, 100, 'even with no old entry');
  const promoted = foeToSave(saved, { ...normalizeFoe(saved), tier: 'mini', boss: true });
  assert.equal(promoted.hp, 100, 'promoting to mini resurfaces the authored 100, not 99');
  // An explicit typed edit still replaces it.
  const edited = foeToSave(saved, { ...normalizeFoe(saved), hp: 40 });
  assert.equal(edited.hp, 40);
  assert.ok(!('hpDormant' in edited));
});

test('V2-content-1: resize remaps foeParams positionally (survivors keep theirs, cut slots go)', async () => {
  const { resizeRoom, remapFoeParams } = await import('../../editor/rooms/room-resize.js');
  const m = remapFoeParams(['C..C', '....'], ['C...'], { C: [{ hp: 9 }, { hp: 20 }] });
  assert.deepEqual(m.foeParams, { C: [{ hp: 9 }] }, 'first placement keeps its tuning, cut second goes');
  assert.deepEqual(m.dropped, { C: 1 });
  assert.deepEqual(remapFoeParams(['C...'], ['C..C'], { C: [{ hp: 9 }] }).foeParams, { C: [{ hp: 9 }, {}] }, 'grown placements start untuned');
  assert.deepEqual(remapFoeParams(['C...'], ['....'], { C: [{ hp: 9 }] }).foeParams, {}, 'glyph gone entirely: no slot left');
  // End to end through resizeRoom on a 1-screen room shrunk is impossible (min 1 screen), so grow/shrink
  // a 2-wide room to 1 wide: the C at col 40 is cut, its tuning must go with it.
  const row = inner => inner.padEnd(60, '.');
  const map = Array.from({ length: 34 }, (_, r) => '#'.repeat(60));
  map[5] = row('#.C' + '.'.repeat(37) + 'C'); // second C at col 40: cut by a 1-screen (30-col) resize
  const data = { rooms: { A9: { name: 'R', rects: [[0, 0, 2, 2]], map, foeParams: { C: [{ hp: 9 }, { hp: 20 }] } } }, overrides: {}, doors: [], scenery: {} };
  const r = resizeRoom(data, {}, 'A9', 1, 2);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(data.rooms.A9.foeParams, { C: [{ hp: 9 }] }, 'survivor keeps its tuning, cut slot gone');
  assert.deepEqual(r.droppedFoeTunings, { C: 1 });
});

test('V2-content-1: room duplicate carries foeParams validly; room delete removes them with the room', async () => {
  const { duplicateRoomData, nextRoomId } = await import('../../editor/rooms/room-duplicate.js');
  const { deleteRoomData } = await import('../../editor/rooms/room-move.js');
  const { syncFoeParams: syncFP } = await import('../../editor/shared/foe-core.js');
  const data = {
    rooms: { A9: { name: 'R', rects: [[0, 0, 1, 1]], map: ['.2..', '####'], foeParams: { '2': [{ hp: 9 }] } } },
    overrides: {}, scenery: {}, doors: [], foes: { '2': { name: 'T', base: 'crawler', hp: 3 } }, sprites: {},
  };
  // The copy's id is computed, never hard-coded: B9 is the first B id the editor hands out, so a
  // beginner's first District B room already owns it (V6-beginner-1).
  const copyId = nextRoomId(data, 'B');
  assert.ok(copyId && copyId !== 'A9', 'a free B id exists for the copy');
  const dup = duplicateRoomData(data, 'A9', copyId, { x: 3, y: 3 });
  assert.equal(dup.ok, true, JSON.stringify(dup));
  assert.deepEqual(data.rooms[copyId].foeParams, { '2': [{ hp: 9 }] }, 'copy carries the tunings with its identical map');
  assert.deepEqual(syncFP(data.rooms[copyId].foeParams, data.rooms[copyId].map, ['2']).foeParams, data.rooms[copyId].foeParams);
  deleteRoomData(data, 'A9');
  assert.equal(data.rooms.A9, undefined, 'deleted room (and its foeParams) gone');
  assert.deepEqual(syncFP(data.rooms[copyId].foeParams, data.rooms[copyId].map, ['2']).foeParams, data.rooms[copyId].foeParams, 'surviving copy still in sync');
});

test('V2-content-1 property: after any sequence of placement edits, foeParams is the sync fixed point', async () => {
  const { syncFoeParams: syncFP, deleteFoeWithErase: del } = await import('../../editor/shared/foe-core.js');
  const { remapFoeParams } = await import('../../editor/rooms/room-resize.js');
  // Deterministic mini-scene over ops mirroring commit/erase/cut/resize in foe-core terms:
  // paint/erase a tile or a rect (rows are strings, the real data shape), then sync (what
  // rooms.js commit does); erase a foe wholesale; resize-remap. Invariant after every op:
  // foeParams === syncFoeParams(foeParams, map, glyphs) — never a slot with no placement.
  let seed = 1234567;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const glyphs = ['1', '2', 'C'];
  const data = {
    rooms: { A9: { name: 'R', map: Array.from({ length: 8 }, () => '.'.repeat(12)) } },
    overrides: {}, foes: { '1': { name: 'a', base: 'crawler', hp: 3 }, '2': { name: 'b', base: 'crawler', hp: 3 }, C: { name: 'c', base: 'crawler', hp: 3 } },
  };
  const invariant = (step, op) => {
    const synced = syncFP(data.rooms.A9.foeParams, data.rooms.A9.map, Object.keys(data.foes)).foeParams;
    assert.deepEqual(data.rooms.A9.foeParams || {}, synced, `step ${step} after ${op}: foeParams in sync`);
  };
  const commit = () => {
    const fp = syncFP(data.rooms.A9.foeParams, data.rooms.A9.map, Object.keys(data.foes)).foeParams;
    if (Object.keys(fp).length) data.rooms.A9.foeParams = fp; else delete data.rooms.A9.foeParams;
  };
  const setTile = (r, c, ch) => { const row = data.rooms.A9.map[r]; data.rooms.A9.map[r] = row.slice(0, c) + ch + row.slice(c + 1); };
  for (let step = 0; step < 160; step++) {
    const g = glyphs[Math.floor(rnd() * glyphs.length)];
    const r = Math.floor(rnd() * 8), c = Math.floor(rnd() * 12), op = Math.floor(rnd() * 5);
    if (!data.foes[g] && op !== 4) continue;
    if (op === 0) setTile(r, c, g); // paint
    else if (op === 1) setTile(r, c, '.'); // erase one tile
    else if (op === 2) { for (let y = r; y < Math.min(8, r + 2); y++) for (let x = c; x < Math.min(12, c + 3); x++) setTile(y, x, '.'); } // cut a rect
    else if (op === 3) { const list = data.rooms.A9.foeParams?.[g]; if (list?.length) list[0] = { hp: 5 + Math.floor(rnd() * 90) }; } // tune
    else { // resize: crop to 9 cols (tunings remap positionally), then pad back with plain air
      const oldMap = data.rooms.A9.map;
      const cropped = oldMap.map(row => row.slice(0, 9));
      const remapped = remapFoeParams(oldMap, cropped, data.rooms.A9.foeParams || {});
      data.rooms.A9.map = cropped.map(row => row.padEnd(12, '.'));
      if (Object.keys(remapped.foeParams).length) data.rooms.A9.foeParams = remapped.foeParams; else delete data.rooms.A9.foeParams;
      invariant(step, 'resize-crop');
      continue;
    }
    commit();
    invariant(step, `op${op}`);
    if (rnd() < 0.06 && data.foes[g]) { del(data, g, {}); invariant(step, 'eraseDelete'); }
  }
});

test('V2-ROOMS-5: painting a foe before a tuned foe does not move the tuning (identity, not slot)', async () => {
  const { syncFoeParamsMapped } = await import('../../editor/shared/foe-core.js');
  const oldMap = Array.from({ length: 10 }, () => '.'.repeat(10));
  oldMap[8] = '.....2....'; // tuned foe at (5,8)
  const foeParams = { '2': [{}, { hp: 9 }] }; // wait: only one placement in oldMap — art below fixes the scene
  const scene = Array.from({ length: 10 }, () => '.'.repeat(10));
  scene[8] = '.....2....';
  const before = { '2': [{ hp: 9 }] };
  void foeParams;
  const newMap = scene.slice(); newMap[2] = '..2.......'; // paint another copy at (2,2), earlier in reading order
  const out = syncFoeParamsMapped(scene, newMap, before, ['2']).foeParams;
  assert.deepEqual(out, { '2': [{}, { hp: 9 }] }, 'the new copy is untuned; the tuned copy at (5,8) keeps hp 9');
  void oldMap;
});

test('V2-ROOMS-4/5 property: each tuned placement keeps exactly its own tuning through any edit sequence', async () => {
  const { syncFoeParamsMapped, deleteFoeWithErase: del } = await import('../../editor/shared/foe-core.js');
  const { remapFoeParams } = await import('../../editor/rooms/room-resize.js');
  // Identity model: a placement is (glyph, position). Its tuning survives an edit iff the same
  // glyph is still at the same position afterwards; overwritten/moved/new placements are untuned.
  let seed = 987654321;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const glyphs = ['1', '2', 'C'];
  const W = 12, H = 9;
  const data = { rooms: { A9: { name: 'R', map: Array.from({ length: H }, () => '.'.repeat(W)) } }, overrides: {}, foes: {} };
  for (const g of glyphs) data.foes[g] = { name: g, base: 'crawler', hp: 3 };
  const expected = new Map(); // `${g}@${c},${r}` -> hp (absent = untuned)
  const placements = map => {
    const out = [];
    map.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (glyphs.includes(row[c])) out.push([row[c], c, r]); });
    return out;
  };
  const applyNewMap = (newMap, viaResize = false) => {
    const oldMap = data.rooms.A9.map;
    const nextExpected = new Map();
    for (const [g, c, r] of placements(newMap)) {
      const was = oldMap[r]?.[c] === g ? expected.get(`${g}@${c},${r}`) : undefined;
      if (was) nextExpected.set(`${g}@${c},${r}`, was);
    }
    expected.clear(); for (const [k, v] of nextExpected) expected.set(k, v);
    const fp = viaResize
      ? remapFoeParams(oldMap, newMap, data.rooms.A9.foeParams || {}).foeParams
      : syncFoeParamsMapped(oldMap, newMap, data.rooms.A9.foeParams, Object.keys(data.foes)).foeParams;
    if (Object.keys(fp).length) data.rooms.A9.foeParams = fp; else delete data.rooms.A9.foeParams;
    data.rooms.A9.map = newMap;
  };
  const check = (step, op) => {
    const byGlyph = {};
    for (const [g, c, r] of placements(data.rooms.A9.map)) (byGlyph[g] ||= []).push(expected.get(`${g}@${c},${r}`) ? { hp: expected.get(`${g}@${c},${r}`) } : {});
    assert.deepEqual(data.rooms.A9.foeParams || {}, byGlyph, `step ${step} after ${op}: every placement carries exactly its own tuning`);
  };
  const setTile = (map, r, c, ch) => map.map((row, i) => i === r ? row.slice(0, c) + ch + row.slice(c + 1) : row);
  for (let step = 0; step < 180; step++) {
    const g = glyphs[Math.floor(rnd() * glyphs.length)];
    const r = Math.floor(rnd() * H), c = Math.floor(rnd() * W), op = Math.floor(rnd() * 6);
    if (!data.foes[g] && op !== 5) continue;
    if (op === 0) applyNewMap(setTile(data.rooms.A9.map, r, c, g)); // paint (maybe before a tuned foe)
    else if (op === 1) applyNewMap(setTile(data.rooms.A9.map, r, c, '.')); // erase one
    else if (op === 2) { // cut a rect
      let m = data.rooms.A9.map;
      for (let y = r; y < Math.min(H, r + 2); y++) for (let x = c; x < Math.min(W, c + 3); x++) m = setTile(m, y, x, '.');
      applyNewMap(m);
    } else if (op === 3) { // paste a copied 2x3 region over another spot (snapshot first)
      const src = data.rooms.A9.map.map(row => row.slice(c, c + 3));
      let m = data.rooms.A9.map;
      const dr = Math.floor(rnd() * (H - 2)), dc = Math.floor(rnd() * (W - 3));
      src.slice(0, 3).forEach((rowStr, i) => { for (let x = 0; x < rowStr.length; x++) m = setTile(m, dr + i, dc + x, rowStr[x]); });
      applyNewMap(m);
    } else if (op === 4) { // tune a random placement with a unique hp
      const pls = placements(data.rooms.A9.map).filter(([gg]) => gg === g);
      if (!pls.length) continue;
      const [, pc, pr] = pls[Math.floor(rnd() * pls.length)];
      const hp = 100 + step;
      expected.set(`${g}@${pc},${pr}`, hp);
      const list = (data.rooms.A9.foeParams ||= {})[g] ||= [];
      const idx = pls.findIndex(([, cc, rr]) => cc === pc && rr === pr);
      while (list.length <= idx) list.push({});
      list[idx] = { hp };
      check(step, 'tune');
      continue;
    } else { // resize-crop to 8 cols via the resize remap, then pad back with air
      const oldMap = data.rooms.A9.map;
      const cropped = oldMap.map(row => row.slice(0, 8));
      const remapped = remapFoeParams(oldMap, cropped, data.rooms.A9.foeParams || {}).foeParams;
      const padded = cropped.map(row => row.padEnd(W, '.'));
      const keep = new Map();
      for (const [gg, cc, rr] of placements(padded)) { const was = oldMap[rr]?.[cc] === gg ? expected.get(`${gg}@${cc},${rr}`) : undefined; if (was) keep.set(`${gg}@${cc},${rr}`, was); }
      expected.clear(); for (const [k, v] of keep) expected.set(k, v);
      data.rooms.A9.map = padded;
      if (Object.keys(remapped).length) data.rooms.A9.foeParams = remapped; else delete data.rooms.A9.foeParams;
      check(step, 'resize');
      continue;
    }
    check(step, `op${op}`);
    if (rnd() < 0.05 && data.foes[g]) {
      del(data, g, {});
      for (const k of [...expected.keys()]) if (k.startsWith(`${g}@`)) expected.delete(k);
      check(step, 'eraseDelete');
    }
  }
});

test('V3-content-4: merging two identical foes onto one glyph combines their tunings placement by placement', async () => {
  const { mergeWork } = await import('../../editor/shared/merge.js');
  const foe = { name: 'Twin', base: 'pod', hp: 4, sprite: 'aa', size: 1 };
  const spr = { palette: { '.': null, a: '#ff0000' }, frames: [['aa']] };
  const mine = { version: 1, rooms: {}, overrides: {}, doors: [], foes: { '2': structuredClone(foe) }, sprites: { aa: spr }, scenery: {}, blocks: {}, reskins: {} };
  for (const ch of '123456789CDEIJNOQTUVWZ') if (ch !== '2') mine.foes[ch] = { name: `Filler ${ch}`, base: 'crawler', hp: 1, sprite: 'aa', size: 1 };
  const bigMap = Array.from({ length: 17 }, (_, r) => r === 1 ? '2.3' + '.'.repeat(27) : '.'.repeat(30));
  const theirs = {
    version: 1, doors: [],
    rooms: { A9: { name: 'Twin room', rects: [[0, 0, 1, 1]], map: bigMap, foeParams: { '2': [{ hp: 11 }], '3': [{ hp: 22 }] } } },
    overrides: {},
    foes: { '2': structuredClone(foe), '3': structuredClone(foe) },
    sprites: { aa: spr }, scenery: {}, blocks: {}, reskins: {},
  };
  const { data, notes } = mergeWork(mine, theirs, { shipped: ['A1'] });
  const room = Object.values(data.rooms).find(r => r.name === 'Twin room');
  assert.equal(room.map[1].slice(0, 3), '2.2', 'both placements paint the shared glyph');
  assert.deepEqual(room.foeParams?.['2'], [{ hp: 11 }, { hp: 22 }], 'tunings follow their placements onto the shared glyph (not overwritten)');
  assert.ok(notes.some(n => /same foe/.test(n)), 'the merge says the tunings were combined');
  assert.deepEqual(validateShareData(data, { knownRooms: ['A1', ...Object.keys(data.rooms)], shippedRooms: ['A1'] }), [], 'merged work passes its own gate');
});

test('V2-beginner-2/6: fresh-foe adoption, name clashes, and brush/key helpers', async () => {
  const { adoptFreshFoes, foeNameClash, customFoeBrushGlyphs, foeBrushForKey } = await import('../../editor/shared/foe-core.js');
  const data = { foes: { '1': { name: 'One', base: 'crawler', hp: 3 } } };
  const added = adoptFreshFoes(data, { '1': { name: 'Changed', base: 'pod', hp: 9 }, '4': { name: 'Brute', base: 'charger', hp: 120, tier: 'mini', boss: true } });
  assert.equal(added, 1, 'only the missing glyph is adopted');
  assert.equal(data.foes['1'].name, 'One', 'local entries win');
  assert.equal(data.foes['4'].tier, 'mini');
  assert.equal(foeNameClash(data.foes, ' brute ', '4'), null, 'itself excluded');
  assert.equal(foeNameClash(data.foes, 'BRUTE', '1'), '4', 'case-insensitive clash found');
  assert.equal(foeNameClash(data.foes, 'Unique', null), null);
  assert.deepEqual(customFoeBrushGlyphs(data), ['1', '4'], 'every tier is brushable');
  assert.equal(foeBrushForKey(data, '4'), '4');
  assert.equal(foeBrushForKey(data, '9'), null);
});

test('V2-beginner-4: foe delete paths never use native confirm() (silently refused in Studio frames)', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const ROOT = fileURLToPath(new URL('../..', import.meta.url));
  for (const rel of ['editor/enemies/enemies.js', 'editor/bosses/bosses.js', 'editor/art/art.js']) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    assert.doesNotMatch(src, /(?<![A-Za-z])confirm\(/, `${rel} uses native confirm() on a foe path — use the shared custom dialog`);
  }
  assert.match(readFileSync(join(ROOT, 'editor/enemies/enemies.js'), 'utf8'), /confirmAction\(/, 'Enemies delete confirms via the shared dialog');
});

test('V3-coverage-4: boot selection prefers the resumed draft glyph over a stale hash', async () => {
  const { foeSelection } = await import('../../editor/shared/foe-core.js');
  assert.equal(foeSelection({ hashGlyph: '2', draftGlyph: '3', glyphs: ['2', '3'] }), '3', 'draft wins over a hash naming another foe');
  assert.equal(foeSelection({ hashGlyph: '3', draftGlyph: null, glyphs: ['2', '3'] }), '3', 'hash applies when there is no draft');
  assert.equal(foeSelection({ hashGlyph: '9', draftGlyph: 'gone', glyphs: ['2', '3'] }), '2', 'unknown glyphs fall back to the first');
  assert.equal(foeSelection({ glyphs: [] }), null);
});

test('V4-BEG-3: the floor checklist step advertises only keys that resolve (own foes win their digits)', async () => {
  const { levelChecklist } = await import('../../editor/rooms/level-checklist.js');
  const empty = Array.from({ length: 17 }, () => '.'.repeat(30));
  const withFoos = levelChecklist({ map: empty, foeGlyphs: ['1', '2'] }).find(x => x.id === 'floor');
  assert.ok(!withFoos.hint.includes('(1)'), `rock digit not advertised while own foe 1 exists: ${withFoos.hint}`);
  assert.ok(!withFoos.hint.includes('(2)'), `plank digit not advertised while own foe 2 exists: ${withFoos.hint}`);
  const plain = levelChecklist({ map: empty, foeGlyphs: [] }).find(x => x.id === 'floor');
  assert.match(plain.hint, /rock \(1\)/, 'without own foes on those digits, rock/planks advertise 1/2 as before');
  assert.match(plain.hint, /planks \(2\)/);
});

test('V4-BEG-7: duplicateFoeNames groups shared names', async () => {
  const { duplicateFoeNames } = await import('../../editor/shared/foe-core.js');
  assert.deepEqual(duplicateFoeNames({ '1': { name: 'Cogling' }, '2': { name: ' cogling ' }, '3': { name: 'Other' }, '4': { name: '' } }),
    [{ name: 'Cogling', glyphs: ['1', '2'] }]);
  assert.deepEqual(duplicateFoeNames({ '1': { name: 'Solo' } }), []);
});
