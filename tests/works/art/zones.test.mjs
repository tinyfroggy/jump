import test from 'node:test';
import assert from 'node:assert/strict';
import '../../support/harness.mjs';
import { ROOMS } from '../../../js/works/rooms.js';
import { roomEnv, zoneOfLevel } from '../../../js/env/env.js';
import { zoneOf, ZONES } from '../../../js/env/zones.js';
import { envArt, uiArt } from '../../../js/env/kit.js';
import { emblemFor } from '../../../js/ui/chrome.js';

globalThis.SPRITES = {};
await import('../../../js/sprites/works.js');
await import('../../../js/sprites/env-terrain.js');

test('Works room metadata, level bakes and world IDs agree on the district', () => {
  const districts = { A: 'intake', B: 'vertebrae', C: 'registry' };
  for (const [id, def] of Object.entries(ROOMS)) {
    const zone = districts[id[0]];
    const level = { def: { id }, glyph: def.map, rows: def.map.length, cols: def.map[0].length };
    assert.equal(zoneOfLevel(level), zone);
    assert.equal(zoneOf('works:' + id), zone);
    assert.equal(def.zoneId, zone);
    assert.equal(def.zone, ZONES[zone].name);
    const { comp, scene } = roomEnv(level);
    assert.equal(scene, null);
    assert.ok(comp.backReach.includes(0), id);
    assert.ok(comp.emitters.length, id);
  }
});

test('Works district kits supply complete terrain, parallax planes and fixed emblems', () => {
  for (const zone of ['intake', 'vertebrae', 'registry']) {
    const { name, emblem } = ZONES[zone];
    assert.equal(emblemFor(name), emblem);
    const seal = window.SPRITES_ENV[emblem];
    assert.equal(seal.frames[0].length, 16);
    assert.ok(seal.frames[0].every(row => row.length === 16));
    assert.equal(uiArt(emblem)[0].width, 16);
    for (const part of ['top', 'under', 'wall', 'back']) {
      const frames = envArt(`t_${zone}_${part}`, zone);
      assert.ok(frames.length && frames.every(f => f.width === 16 && f.height === 16));
    }
    for (const plane of ['far', 'mid']) {
      const [layer] = envArt(`p_${zone}_${plane}`, zone);
      assert.ok(layer.width >= 480 && layer.height >= 270);
    }
  }
});
