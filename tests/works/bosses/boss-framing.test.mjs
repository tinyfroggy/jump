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

