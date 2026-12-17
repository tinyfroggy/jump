// PLAY-2 / PLAY-6: every boss room frames its boss cleanly. At entry no boss part is a cropped
// sliver at a view edge: the Counterweight's foreman and weight are wholly in view (hanging low
// enough for a grounded hero), the dormant Registrar is wholly off-stage, and the other boss
// rooms show their boss fully. During the B6 floor fight both boss parts stay in frame for most
// of the grounded fight (camera focus follows the body and weight).
import test from 'node:test';
import assert from 'node:assert/strict';
import { worksSim } from '../../support/works-kit.mjs';
import { VIEW_W, VIEW_H } from '../../../js/config.js';
import { cameraView } from '../../../js/render/camera.js';
import { BOSSES, initActors } from '../../../js/works/art/actors.js';
import '../../../js/works/art/actors/index.js';

const inView = (e, cam, full = true) => full
  ? e.x >= cam.x && e.x + e.w <= cam.x + VIEW_W && e.y >= cam.y && e.y + e.h <= cam.y + VIEW_H
  : e.x + e.w > cam.x && e.x < cam.x + VIEW_W && e.y + e.h > cam.y && e.y < cam.y + VIEW_H;

function settle(s, n = 600) { s.idle(n); }

test('PLAY-2/6: at entry every boss part is wholly in view or wholly off-stage, never straddling an edge', () => {
  const seen = [];
  for (const room of ['B6', 'C8', 'C9', 'A13', 'B13', 'C13', 'B15']) {
    const s = worksSim(room), run = s.run, w = s.world;
    settle(s);
    const B = run.boss;
    assert.ok(B && B.st, `${room}: has a boss`);
    const cam = cameraView(w);
    const parts = w.enemies.filter(e => e.boss === B.st && !e.dead);
    assert.ok(parts.length > 0, `${room}: boss parts exist`);
    for (const e of parts) {
      const full = inView(e, cam, true), any = inView(e, cam, false);
      assert.ok(full || !any, `${room}: ${e.kind} straddles the view edge at entry (cam ${cam.x},${cam.y}, rect ${e.x},${e.y},${e.w},${e.h})`);
      seen.push(`${room}:${e.kind}:${full ? 'in' : 'out'}`);
    }
    if (room === 'B6') {
      for (const kind of ['cw_body', 'cw_weight']) {
        const e = parts.find(p => p.kind === kind);
        assert.ok(inView(e, cam, true), `B6: ${kind} is fully in view at the entry camera (${seen.filter(x => x.startsWith('B6'))})`);
      }
    }
    if (room === 'C8') {
      const core = parts.find(p => p.kind === 'reg_core');
      assert.ok(!inView(core, cam, false), 'C8: the dormant Registrar is wholly off-stage at entry (no red sliver)');
    }
  }
  assert.ok(seen.length >= 7, 'all boss rooms checked');
});

// A recording context: tracks save/restore/translate/scale and records the world-space bounding box
// of every drawImage/fillRect the boss art hook draws, so a framing test checks the sprites the
// player actually sees (including transparent margins) and not only the cached entity rects.
function recordDraws() {
  let m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack = [], calls = [];
  const mul = (n, k) => ({
    a: m.a * k.a + m.c * k.b, b: m.b * k.a + m.d * k.b,
    c: m.a * k.c + m.c * k.d, d: m.b * k.c + m.d * k.d,
    e: m.a * k.e + m.c * k.f + m.e, f: m.b * k.e + m.d * k.f + m.f,
  });
  const pt = (x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  const rect = (x, y, w, h) => {
    const p = [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)];
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    calls.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
  };
  const state = { fillStyle: '#000', globalAlpha: 1, imageSmoothingEnabled: false };
  const base = {
    save() { stack.push({ ...m }); }, restore() { m = stack.pop() || m; },
    translate(x, y) { m = mul(m, { a: 1, b: 0, c: 0, d: 1, e: x, f: y }); },
    scale(x, y) { m = mul(m, { a: x, b: 0, c: 0, d: y, e: 0, f: 0 }); },
    rotate() {}, beginPath() {}, rect() {}, clip() {}, closePath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {},
    fillRect(x, y, w, h) { rect(x, y, w, h); },
    clearRect() {},
    drawImage(img, ...a) {
      if (a.length >= 8) rect(a[4], a[5], a[6], a[7]);
      else if (a.length >= 4) rect(a[0], a[1], a[2], a[3]);
      else rect(a[0], a[1], img.width, img.height);
    },
  };
  const ctx = new Proxy(base, {
    get(t, k) { return k in t ? t[k] : state[k]; },
    set(t, k, v) { state[k] = v; return true; },
  });
  return { ctx, calls };
}

test('PLAY-6: C8 entry draws no Registrar sprite pixels inside the entry view', () => {
  const s = worksSim('C8'), run = s.run, w = s.world;
  settle(s);
  initActors();
  const st = run.boss.st;
  assert.ok(st && st.state === 'dormant', 'boss starts dormant at C8 entry');
  const cam = cameraView(w);
  const { ctx, calls } = recordDraws();
  const drew = BOSSES.registrar(ctx, w, st, 0.5);
  assert.equal(drew, true, 'Registrar art hook drew');
  assert.ok(calls.length > 0, 'Registrar art issued draw calls');
  const visible = calls.filter(c => c.x0 < cam.x + VIEW_W - 0.01 && c.x1 > cam.x + 0.01 && c.y0 < cam.y + VIEW_H - 0.01 && c.y1 > cam.y + 0.01);
  assert.equal(visible.length, 0,
    `C8 entry draws no Registrar sprite inside the view (cam ${cam.x},${cam.y}); first hit ${visible[0] && JSON.stringify(visible[0])}`);
});

test('PLAY-2: B6 foreman and weight stay in frame through the grounded floor fight', () => {
  const s = worksSim('B6'), run = s.run, w = s.world, st = run.boss.st;
  settle(s);
  // stand in the arena and stay alive; the camera follows the grounded hero
  s.place(st.A.kx - 60, st.A.floorY);
  s.p.grounded = false;
  s.step(2);
  let active = 0, grounded = 0, body = 0, weight = 0, both = 0;
  for (let i = 0; i < 3600 && !run.flags.has('boss:counterweight'); i++) {
    s.p.invulnT = 1;
    s.step(1);
    if (!st.active || st.defeated) continue;
    active++;
    if (!s.p.grounded) continue;
    grounded++;
    const cam = cameraView(w);
    const b = inView(st.body, cam, true), wt = inView(st.weight, cam, true);
    if (b) body++;
    if (wt) weight++;
    if (b && wt) both++;
  }
  assert.ok(active > 600, `fight ran (${active} active steps)`);
  assert.ok(grounded > 300, `hero was grounded (${grounded})`);
  assert.ok(body / grounded > 0.9, `foreman in view ${(100 * body / grounded).toFixed(1)}% of grounded fight`);
  assert.ok(weight / grounded > 0.6, `weight in view ${(100 * weight / grounded).toFixed(1)}% of grounded fight`);
  assert.ok(both / grounded > 0.6, `foreman and weight together ${(100 * both / grounded).toFixed(1)}%`);
});

