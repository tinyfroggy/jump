// The Vesper Regent's hurtbox (owner decision): the mask, robe, chest, arms and both folding
// stained-glass fans are hittable; the halo orbits, coronet, beams, eclipse, curtain, lanes, seeds
// and shards are not. The Regent is drawn live under rotations, so its hurt rectangles come from
// the measurement sheet 'vesper-regent' (js/works/art/actors/vesper.js), fitted by
// tools/works/art/fit-hitboxes.mjs. These tests draw the exact hittable parts of real fight poses
// and check the fitted rectangles cover every pixel, without growing far past the drawing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { worksSim, works } from '../../support/works-kit.mjs';
import { installDom } from '../../../tools/works/art/pixel-canvas.mjs';
import { damageEnemy } from '../../../js/entities/enemy.js';
import { hurtBoxes, shapeParts } from '../../../js/entities/hitboxes.js';
import { installShowMeArena, showMeRoster } from '../../../js/works/world/showme.js';
import { drawVesperBody } from '../../../js/works/art/actors/vesper.js';
import { affineTarget } from '../../../js/works/art/astra/affine-raster.js';

// Real pixels for the sprite bakes (the harness's canvas stub has none).
installDom();

const SIZE = 200, MID = SIZE / 2;
// Measured 2026-12-17: see the report in the commit; a guard against the hurtbox ballooning.
const RATIO_MAX = 2.4;

// A whole fight, all three phases (molt and dying included), sampled every few steps.
function fightSamples(every = 11) {
  const sim = worksSim(null);
  const item = showMeRoster().find(r => r.boss === 'vesper');
  works.devEnterRoom(sim.world, installShowMeArena(item), null);
  sim.run.showMe = item;
  sim.step(150);
  const { st, impl } = sim.run.boss;
  const world = sim.world;
  world.damagePlayer = () => {};
  const samples = [];
  for (const phase of [1, 2, 3]) {
    for (let i = 0; i < 2400; i++) {
      impl.update(world, st, 1 / 120);
      // Keep the Regent moving: the player wanders across the arena.
      if (i % 97 === 50) world.player.x = st.A.left + 30 + ((i * 37) % (st.A.width - 60));
      if (i % every === 0) samples.push(snapshot(world, st));
    }
    damageEnemy(world, st.body, st.max, 'sword');
    for (let i = 0; i < 160; i++) {
      impl.update(world, st, 1 / 120);
      if (i % 4 === 0) samples.push(snapshot(world, st));
    }
  }
  return samples;
}
// The boss state and the hurt rectangles at one moment (hurtBoxes reads the live state).
function snapshot(world, st) {
  return {
    s: structuredClone({ ...st, body: null, info: null, volley: null }),
    hurt: st.body.dead ? null : hurtBoxes(st.body, world).map(r => ({ ...r })),
    parts: st.body.dead ? [] : shapeParts(st.body, world),
  };
}

// The exact hittable pixels of a pose, in world space (pixel centres).
function bodyPixels(s) {
  const T = affineTarget(SIZE, SIZE);
  drawVesperBody(T, s, MID, MID);
  const ox = Math.round(s.x) - MID, oy = Math.round(s.y) - MID, out = [];
  for (let i = 0; i < SIZE * SIZE; i++) if (T.color[i]) out.push([ox + (i % SIZE) + 0.5, oy + Math.floor(i / SIZE) + 0.5]);
  return out;
}
const inside = (rects, x, y) => rects.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
// Area of a union of rectangles, on the pixel grid.
function unionArea(rects) {
  const cells = new Set();
  for (const r of rects) {
    for (let y = Math.floor(r.y); y < Math.ceil(r.y + r.h); y++)
      for (let x = Math.floor(r.x); x < Math.ceil(r.x + r.w); x++) cells.add(x + ',' + y);
  }
  return cells.size;
}

const SAMPLES = fightSamples();

test('Regent hurtbox covers every pixel of the mask, robe, chest, arms and both fans through a whole fight', () => {
  const states = new Set();
  let checked = 0, pixels = 0;
  for (const { s, hurt, parts } of SAMPLES) {
    if (!hurt) continue; // dying: the Regent is dead to hits
    assert.ok(parts.length >= 1 && parts.every(p => p.sheet === 'vesper-regent'), `${s.state}: measured parts`);
    const px = bodyPixels(s);
    assert.ok(px.length > 1000, `${s.state}: the body drew (${px.length} px)`);
    const missed = px.filter(([x, y]) => !inside(hurt, x, y));
    assert.equal(missed.length, 0, `${s.state}/${s.move} t=${s.t.toFixed(3)} bank=${s.bank.toFixed(3)}: ${missed.length} body pixels outside the hurtbox`);
    states.add(s.state === 'wind' || s.state === 'strike' ? `${s.state}:${s.move}` : s.state);
    checked++;
    pixels += px.length;
  }
  // Every cast was seen winding and striking, and the Regent hunted and molted.
  for (const move of ['fan', 'tide', 'bloom', 'eclipse', 'shears', 'rain', 'curtain', 'rush']) {
    assert.ok(states.has(`wind:${move}`), `wind:${move} sampled`);
    assert.ok(states.has(`strike:${move}`), `strike:${move} sampled`);
  }
  assert.ok(states.has('hunt') && states.has('molt'));
  assert.ok(checked > 600 && pixels > 1e6);
});

test('Regent hurtbox stays on the body: no halo, beam, curtain, lane or eclipse, and little past the drawing', () => {
  let body = 0, hurt = 0;
  for (const { s, hurt: rects } of SAMPLES) {
    if (!rects) continue;
    const px = bodyPixels(s);
    body += px.length;
    hurt += unionArea(rects);
    // Nothing reaches past the drawn parts' own reach: the arena-wide beams, lanes and the eclipse
    // line are never hit, and neither are the halo orbits around the mask.
    const xs = px.map(p => p[0]), ys = px.map(p => p[1]);
    const box = { x0: Math.min(...xs) - 40, x1: Math.max(...xs) + 40, y0: Math.min(...ys) - 40, y1: Math.max(...ys) + 40 };
    for (const r of rects) {
      assert.ok(r.x >= box.x0 && r.x + r.w <= box.x1 && r.y >= box.y0 && r.y + r.h <= box.y1,
        `${s.state}/${s.move}: hurt rect ${JSON.stringify(r)} strays from the body`);
    }
  }
  // The sheet frames are unions over small pose buckets (the fans flap and fold continuously), so
  // the hurtbox is somewhat larger than one drawn pose; it must stay close to it.
  const ratio = hurt / body;
  assert.ok(ratio < RATIO_MAX, `hurt area / drawn body area ${ratio.toFixed(2)} (max ${RATIO_MAX})`);
});

test('Regent attacks test the hero\'s visible hurtbox, not the movement box', () => {
  const src = readFileSync(new URL('../../../js/works/bosses/vesper.js', import.meta.url), 'utf8');
  assert.match(src, /import \{ playerOverlapsBox \} from '..\/..\/entities\/hitboxes.js'/);
  assert.doesNotMatch(src, /\boverlaps\(/, 'no movement-box overlap tests against the hero');
  for (const move of ['rush', 'shears', 'curtain', 'eclipse']) {
    assert.match(src, new RegExp(`s\\.move === '${move}'[\\s\\S]{0,240}playerOverlapsBox\\(p, world`), `${move} uses the visible hurtbox`);
  }
});
