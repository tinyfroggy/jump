// PLAY-1: the map screen never overflows the view. At every supported window size and device
// pixel ratio, in both scaling modes, every sidebar label and objective wraps inside the view,
// the sidebar and objectives never run under the footer hint or off the bottom/right edge, and
// the whole map (plate plus sidebar plus objectives) is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim, REAL_ROOMS } from '../../support/works-kit.mjs';
import { screenLayout } from '../../../js/render/screen.js';
import { fontSize } from '../../../js/ui/theme.js';
import { SETTINGS } from '../../../js/core/settings.js';
import { resetStorage } from '../../support/harness.mjs';
import { objectives } from '../../../js/works/run.js';
const render = await import('../../../js/works/view/render.js');

// 120x120 device px is the smallest canvas the game's screen layout supports (tests/works/view/
// screen-layout.test.mjs); also cover the small device canvases below ~320x240 from R-PLAY-3.
const SIZES = [[1280, 720], [1920, 1080], [800, 600], [390, 844], [844, 390], [480, 270], [320, 240], [300, 240], [200, 150], [120, 120], [1021, 574]];
const DPRS = [1, 1.25, 1.5, 2];

// A recording 2D context with deterministic monospace metrics (0.602 em per glyph).
function recCtx(calls) {
  const state = { font: '11px ui-monospace, monospace', fillStyle: '#000', globalAlpha: 1, imageSmoothingEnabled: false };
  const px = () => +(/(\d+(?:\.\d+)?)px/.exec(state.font) || [0, 11])[1];
  const width = t => [...String(t)].length * px() * 0.602;
  const target = {
    font: '', fillStyle: '', globalAlpha: 1, imageSmoothingEnabled: false, textBaseline: 'top', textAlign: 'left',
    measureText: t => ({ width: width(t) }),
    fillText: (t, x, y) => { calls.push({ type: 'text', text: String(t), x, y, px: px(), w: width(t), font: state.font }); },
    fillRect: (x, y, w, h) => { calls.push({ type: 'rect', x, y, w, h, style: state.fillStyle }); },
    drawImage: (img, ...a) => { calls.push({ type: 'image', args: a }); },
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(0, w * h * 4)), width: w, height: h }),
    putImageData: () => {}, save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, closePath() {},
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  return new Proxy(target, {
    get(t, k) { if (k in t) return t[k]; if (k === 'fillStyle' || k === 'font' || k === 'globalAlpha') return state[k]; return () => {}; },
    set(t, k, v) { if (k === 'font' || k === 'fillStyle' || k === 'globalAlpha' || k === 'imageSmoothingEnabled') { state[k] = v; if (k in t) t[k] = v; return true; } t[k] = v; return true; },
  });
}

function fullMapSim() {
  const s = worksSim('A1');
  const run = s.run;
  for (const id of REAL_ROOMS) run.visited.add(id);
  for (const f of ['shutter:B1', 'shutter:C2', 'ladder:A2', 'ladder:C1', 'lift:C7', 'met:keeper', 'met:attendant', 'met:technician']) run.flags.add(f);
  run.hook.owned = true;
  run.flags.delete('boss:registrar'); run.flags.delete('boss:abbess'); run.flags.delete('boss:matron'); run.flags.delete('boss:counterweight'); run.flags.delete('boss:weighmaster');
  run.ui = { kind: 'map' };
  return s;
}

test('PLAY-1: map text stays inside the view at every window size, DPR and scaling mode', () => {
  const s = fullMapSim(), run = s.run, world = s.world;
  const m = render.mapModel(run), goals = objectives(run);
  assert.ok(goals.length >= 2, 'the worst case has a main and an optional objective');
  for (const mode of ['fill', 'pixel']) for (const [w, h] of SIZES) for (const dpr of DPRS) {
    const L = screenLayout(Math.round(w * dpr), Math.round(h * dpr), mode);
    const S = L.scale, size = fontSize({ scale: S });
    const tag = `${mode} ${w}x${h}@${dpr} scale=${S}`;
    const calls = [];
    const ctx = recCtx(calls);
    const screen = { scale: S, offX: L.offX, offY: L.offY, ctx };
    const plan = render.planMapScreen(ctx, screen, run, size, m, goals);
    // Geometry from the exported plan.
    const vw = 480 * S, vh = 270 * S;
    const vx0 = L.offX, vy0 = L.offY, vx1 = L.offX + vw, vy1 = L.offY + vh;
    assert.ok(plan.mapX >= vx0 && plan.mapX + plan.mapW <= vx1, `${tag}: map fits horizontally`);
    assert.ok(plan.sideX >= plan.mapX + plan.mapW, `${tag}: sidebar is right of the map`);
    assert.ok(plan.sideX + plan.sideW <= vx1 + 0.01, `${tag}: sidebar fits horizontally`);
    assert.ok(plan.mapTop + plan.side.h <= plan.sideLimit + 0.01, `${tag}: sidebar ends above the footer`);
    assert.ok(plan.objTop + plan.obj.h <= plan.bottomLimit + 0.01, `${tag}: objectives fit the view`);
    assert.ok(plan.size >= 1 && plan.size <= size, `${tag}: map type never grows past the UI font (${plan.size} vs ${size})`);
    // Every wrapped line fits its column in the real metrics, using the plan's (possibly shrunken)
    // font size on tiny device canvases.
    for (const b of plan.side.blocks) {
      const limit = b.kind === 'legend' ? b.colW - b.indent : plan.sideW - (b.indent || 0);
      for (const lines of b.lines ? [b.lines] : b.items.map(it => it.lines)) for (const l of lines) {
        ctx.font = `normal ${plan.size}px ui-monospace, monospace`;
        assert.ok(ctx.measureText(l).width <= limit + 0.01, `${tag}: sidebar line "${l}" fits (${ctx.measureText(l).width.toFixed(1)} > ${limit.toFixed(1)})`);
      }
    }
    for (const b of plan.obj.blocks) for (const l of b.lines) {
      ctx.font = `normal ${plan.obj.objSize}px ui-monospace, monospace`;
      assert.ok(ctx.measureText(l).width <= plan.objW + 0.01, `${tag}: objective line fits its column`);
    }
    if (plan.objPlace === 'side') {
      assert.equal(plan.objX, plan.sideX, `${tag}: side objectives start at the side column`);
      assert.ok(plan.objTop >= plan.mapTop + plan.side.h, `${tag}: side objectives sit under the key`);
      assert.ok(plan.objTop + plan.obj.h <= plan.sideLimit + 0.01, `${tag}: side objectives end above the footer`);
    } else {
      assert.equal(plan.objPlace, 'under', `${tag}: objectives are placed`);
      assert.ok(plan.objTop >= plan.mapTop + plan.mapH, `${tag}: under-map objectives sit below the map`);
    }
    // Draw the whole map HUD and check every recorded glyph lies inside the view.
    try {
      SETTINGS.scaling = mode;
      render.drawWorksHud(screen, world, world.cam, false);
    } finally { SETTINGS.scaling = 'fill'; }
    const texts = calls.filter(c => c.type === 'text');
    assert.ok(texts.length > 10, `${tag}: the map drew its text`);
    for (const t of texts) {
      assert.ok(t.x >= vx0 - 0.01 && t.x + t.w <= vx1 + 0.01, `${tag}: text "${t.text}" x ${t.x.toFixed(1)}..${(t.x + t.w).toFixed(1)} outside ${vx0}..${vx1}`);
      assert.ok(t.y >= vy0 - 0.01 && t.y + t.px <= vy1 + 0.01, `${tag}: text "${t.text}" y ${t.y.toFixed(1)}..${(t.y + t.px).toFixed(1)} outside ${vy0}..${vy1}`);
    }
  }
  resetStorage();
});

// The map screen always takes the largest map that fits (the planner once kept shrinking the
// map after the first fit, so a 960x540 window got a small map in the top-left corner with
// half the screen empty). Normal and large windows keep the full-size map with the key and
// the objectives in the side column, as on main.
test('map screen: normal and large windows keep the full-size map', () => {
  const s = fullMapSim(), run = s.run;
  const m = render.mapModel(run), goals = objectives(run);
  for (const mode of ['fill', 'pixel']) for (const [w, h] of [[960, 540], [1280, 720], [1920, 1080], [1021, 574]]) for (const dpr of [1, 2]) {
    const L = screenLayout(Math.round(w * dpr), Math.round(h * dpr), mode);
    const S = L.scale, size = fontSize({ scale: S });
    const tag = `${mode} ${w}x${h}@${dpr} scale=${S}`;
    const ctx = recCtx([]);
    const plan = render.planMapScreen(ctx, { scale: S, offX: L.offX, offY: L.offY, ctx }, run, size, m, goals);
    assert.ok(plan.mapW >= 0.6 * 480 * S, `${tag}: map is full size (${plan.mapW} px of ${480 * S})`);
    assert.equal(plan.objPlace, 'side', `${tag}: objectives sit in the side column`);
    assert.equal(plan.size, size, `${tag}: map text keeps the UI font size`);
  }
  resetStorage();
});

// The planner keeps the largest map: fewer objectives can only leave it as big or bigger.
test('map screen: fewer objectives never shrink the map', () => {
  const s = fullMapSim(), run = s.run;
  const m = render.mapModel(run), goals = objectives(run);
  for (const [w, h] of SIZES) {
    const L = screenLayout(w, h, 'fill');
    const S = L.scale, size = fontSize({ scale: S });
    const ctx = recCtx([]);
    const screen = { scale: S, offX: L.offX, offY: L.offY, ctx };
    const plan = render.planMapScreen(ctx, screen, run, size, m, goals);
    const small = render.planMapScreen(ctx, screen, run, size, m, goals.slice(0, 1));
    assert.ok(small.mapW >= plan.mapW, `${w}x${h}: fewer objectives never shrink the map`);
  }
  resetStorage();
});
