// R5-4: A2's hall painter and A4's chapel painter fill the whole wall canvas with an
// opaque background first, so the parallax far plate baked under them can never show —
// yet it was painted on every entry (A2 had the most expensive repeat entry of the
// small rooms) and slice-blitted every frame. Such rooms declare their opaque wall
// size to the Astra bake, which then skips the far plate entirely — unless the wall
// is hidden by the room editor's scenery, where the far plate lazily paints on demand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, works } from '../../support/works-kit.mjs';
import { SCENES, sceneFrame } from '../../../js/works/view/look.js';
import { CUSTOM } from '../../../js/works/custom/custom.js';

function bakeOf(id) {
  const s = worksSim(id);
  try { return { s, st: SCENES[id].bake(sceneFrame(s.world, { x: 0, y: 0 })) }; }
  catch (e) { works.leaveWorks(s.world); throw e; }
}

test('R5-4: A2 and A4 bakes skip the far plate their opaque walls always cover', () => {
  for (const id of ['A2', 'A4']) {
    const { s, st } = bakeOf(id);
    try {
      assert.equal(st.far, null, `${id}: no far plate baked under a 100% opaque wall`);
      assert.ok(st.wall && st.wall.width > 0, `${id}: wall plate still baked`);
    } finally { works.leaveWorks(s.world); }
  }
});

test('R5-4: rooms whose walls have openings keep their far plate (A1, A5)', () => {
  for (const id of ['A1', 'A5']) {
    const { s, st } = bakeOf(id);
    try { assert.ok(st.far && st.far.width > 0, `${id}: far plate baked for the openings in its wall`); }
    finally { works.leaveWorks(s.world); }
  }
});

test('R5-4: hiding the wall in the editor scenery lazily paints the far plate on demand', () => {
  const prev = CUSTOM.scenery.A2;
  CUSTOM.scenery.A2 = { ...(prev || {}), hideWall: true };
  const { s, st } = bakeOf('A2');
  try {
    assert.equal(st.far, null, 'skipped at bake time');
    const drawn = [];
    const deep = () => new Proxy(function () {}, {
      get: (t, k) => (k === 'width' || k === 'height' ? 64 : k === Symbol.toPrimitive ? () => 0 : deep()),
      apply: () => deep(), set: () => true,
    });
    const g = new Proxy(deep(), { get: (t, k) => (k === 'drawImage' ? (...a) => drawn.push(a) : t[k]), set: () => true });
    const f = sceneFrame(s.world, { x: 0, y: 0 });
    SCENES.A2.back(g, f, st);
    assert.ok(st.far && st.far.width > 0, 'far plate painted lazily once the wall is hidden');
    assert.ok(drawn.some(a => a[0] === st.far), 'the lazily painted far plate is drawn');
  } finally {
    if (prev === undefined) delete CUSTOM.scenery.A2; else CUSTOM.scenery.A2 = prev;
    works.leaveWorks(s.world);
  }
});
