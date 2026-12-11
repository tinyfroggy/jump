// Hash every baked scene plane (far, mid, wall, fg, overlays) for every room, under each parallax /
// high-contrast setting, synchronously built (?prefetch=0 is not needed: rooms are entered directly).
// Usage: PLAYWRIGHT_CORE=... node tools/m41/plane-hash.mjs out.json [url]   (compare two runs with cmp)
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
const { chromium } = await import(join(process.env.PLAYWRIGHT_CORE, 'index.mjs'));
const out = process.argv[2], base = process.argv[3] || 'http://127.0.0.1:8082/';
const ROOMS = ['r01','r02','r03','r04','r05','r06','r07','r08','r09','r10','r11','r12','r13','r14','r15','s1','s2','s3','arena'];
const b = await chromium.launch({ args: ['--use-gl=swiftshader'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const res = {};
for (const variant of ['', 'monolith', 'vista', 'bays', 'tank', 'lift']) {
  await p.goto(base + '?trial=new&room=r01' + (variant ? '&scene=' + variant : ''));
  await p.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.level);
  const rooms = variant ? (['tank', 'lift'].includes(variant) ? ['r06'] : ['r08']) : ROOMS;
  const r = await p.evaluate(async rooms => {
    const J = window.JUMP; J.manual = true;
    const h = c => { if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x = 2166136261 >>> 0; for (let i = 0; i < d.length; i++) { x ^= d[i]; x = Math.imul(x, 16777619) >>> 0; } return `${c.width}x${c.height}:${x.toString(16)}`; };
    const o = {}, times = {};
    for (const [par, hc] of [['full', false], ['reduced', false], ['off', false], ['full', true]]) {
      J.env.opts.parallax = par; J.env.opts.highContrast = hc;
      for (const id of rooms) {
        J.env.refresh(); J.enterRoom(id);
        const t0 = performance.now(); J.advance(0); times[`${id}|${par}|${hc}`] = performance.now() - t0;
        const B = J.world.level.__env.built;
        o[`${id}|${par}|${hc}`] = B ? { far: h(B.far), mid: h(B.mid), wall: h(B.wall), fg: h(B.fg), ov: Object.fromEntries(Object.entries(B.overlays).map(([k, c]) => [k, h(c)])) } : null;
      }
    }
    return { o, times };
  }, rooms);
  for (const [k, v] of Object.entries(r.o)) res[(variant ? variant + ':' : '') + k] = v;
  const tt = Object.entries(r.times).filter(([k]) => k.endsWith('|full|false'));
  console.log(variant || 'default', 'firstDraw ms (full):', tt.map(([k, v]) => `${k.split('|')[0]} ${v.toFixed(0)}`).join(', '));
}
writeFileSync(out, JSON.stringify(res, null, 1));
console.log(Object.keys(res).length, 'room-setting keys ->', out);
await b.close();
