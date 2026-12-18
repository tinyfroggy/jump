// V1-backdrops-3: a drawing saved outside the room saver (the Cut tool's cut-piece save) must
// not make the room editor's next save be refused as another editor's conflict. The room
// saver's generations follow the entries it actually holds (adoptHeldGens + saver.adoptGens and
// the adopt:false save path), never ones another editor replaced under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { adoptHeldGens } from '../../editor/shared/save-merge.js';
import { sectionSaver, setLoadedGens } from '../../editor/shared/common.js';

test('V1-backdrops-3: adoptHeldGens adopts only generations for entries held exactly as saved', () => {
  const current = { drawings: { mine: 1, replaced: 1 }, blocks: {} };
  const incoming = { drawings: { mine: 42, replaced: 7, absent: 3 }, blocks: { blk: 4 } };
  const held = { sprites: { mine: { v: 1 }, replaced: { v: 'old' } }, blocks: { blk: { art: 'mine' } } };
  const saved = { sprites: { mine: { v: 1 }, replaced: { v: 'new' }, absent: { v: 0 } }, blocks: { blk: { art: 'mine' } } };
  const out = adoptHeldGens(current, incoming, held, saved);
  assert.equal(out.drawings.mine, 42, 'held exactly as saved: bumped generation adopted');
  assert.equal(out.drawings.replaced, 1, 'held copy differs from saved: OUR generation kept, never theirs');
  assert.equal(out.drawings.absent, undefined, 'a name we do not hold gains nothing');
  assert.equal(out.blocks.blk, 4, 'blocks follow the same rule');
  assert.equal(current.drawings.mine, 1, 'inputs untouched');
});

test('V1-backdrops-3: a room saver (adopt:false) refreshes its generations from its own saves and cuts', async () => {
  const prevFetch = globalThis.fetch;
  const data = {
    version: 1, rooms: {}, overrides: {}, doors: [], scenery: {},
    sprites: { cutone: { v: 1 }, other: { v: 'mine' } }, blocks: {}, reskins: {}, foes: {},
  };
  setLoadedGens({ drawings: { cutone: 1, other: 1 }, blocks: {} });
  let seenGens = null;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes('/__dev/ping')) return { ok: true, json: async () => ({ ok: true }) };
    if (u.includes('/__dev/custom')) {
      const body = JSON.parse(opts.body);
      seenGens = body.gens || null;
      return {
        ok: true,
        json: async () => ({
          ok: true, sections: { rooms: {}, overrides: {}, doors: [], scenery: {}, sprites: { cutone: { v: 1 }, other: { v: 'theirs' } }, blocks: {} },
          gens: { drawings: { cutone: 42, other: 7 }, blocks: {} }, conflicts: [],
        }),
      };
    }
    return { ok: false, json: async () => ({}) };
  };
  try {
    const saver = sectionSaver(['rooms', 'overrides', 'doors', 'scenery'], () => data);
    assert.equal(saver.gens.drawings.cutone, 1, 'boot generations held');
    // Simulate the cut-piece save landing outside the saver, then the saver's adoption after it.
    saver.adoptGens({ gens: { drawings: { cutone: 42, other: 7 }, blocks: {} }, sections: { sprites: { cutone: { v: 1 }, other: { v: 'theirs' } }, blocks: {} } });
    assert.equal(saver.gens.drawings.cutone, 42, 'cut drawing generation adopted (we hold it exactly as saved)');
    assert.equal(saver.gens.drawings.other, 1, 'a drawing another editor replaced keeps our old generation');
    // And its own save (adopt:false) refreshes the same way from the response.
    const r = await saver.save({}, { adopt: false });
    assert.ok(r.ok, JSON.stringify(r));
    assert.equal(seenGens.drawings.cutone, 42, 'the next room save sends the cut generation, not the boot one');
    assert.equal(saver.gens.drawings.cutone, 42);
    assert.equal(saver.gens.drawings.other, 1, 'still not adopted: we do not hold the saved entry');
  } finally {
    globalThis.fetch = prevFetch;
    setLoadedGens(null);
  }
});
