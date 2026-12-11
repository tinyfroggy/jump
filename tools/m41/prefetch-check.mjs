// For every room: stand in a neighbour, let the prefetch worker bake it, walk in, hash its planes and
// compare with a synchronous build (tools/m41/plane-hash.mjs output). Expect "hit true same true" x 76.
// Usage: PLAYWRIGHT_CORE=... node tools/m41/prefetch-check.mjs sync-hashes.json [url]
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
const { chromium } = await import(join(process.env.PLAYWRIGHT_CORE, 'index.mjs'));
const ref = JSON.parse(readFileSync(process.argv[2], 'utf8')), base = process.argv[3] || 'http://127.0.0.1:8082/';
const NB = { r01:'r02', r02:'r01', r03:'r02', r04:'r03', r05:'r04', r06:'r05', r07:'r06', r08:'r07', r09:'r08', r10:'r09', r11:'r10', r12:'r11', r13:'r12', r14:'r13', r15:'r14', s1:'r03', s2:'r07', s3:'r14', arena:'r15' };
const b = await chromium.launch({ args: ['--use-gl=swiftshader'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(base + '?trial=new&room=r01');
await p.waitForFunction(() => window.JUMP && window.JUMP.world && window.JUMP.world.level);
let bad = 0, n = 0;
for (const [par, hc] of [['full', false], ['reduced', false], ['off', false], ['full', true]]) {
  for (const [id, nb] of Object.entries(NB)) {
    const r = await p.evaluate(async ([id, nb, par, hc]) => {
      const J = window.JUMP; J.manual = true; J.env.opts.parallax = par; J.env.opts.highContrast = hc;
      J.env.refresh(); J.enterRoom(nb); J.advance(0);
      const s0 = { ...J.env.sceneStats };
      for (let i = 0; i < 200 && J.env.sceneStats.built + J.env.sceneStats.errors === s0.built + s0.errors; i++) await new Promise(r => setTimeout(r, 20));
      await new Promise(r => setTimeout(r, 400));
      const h0 = J.env.sceneStats.hits;
      J.enterRoom(id); const t0 = performance.now(); J.advance(0); const ms = performance.now() - t0;
      const h = c => { if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let x = 2166136261 >>> 0; for (let i = 0; i < d.length; i++) { x ^= d[i]; x = Math.imul(x, 16777619) >>> 0; } return `${c.width}x${c.height}:${x.toString(16)}`; };
      const B = J.world.level.__env.built;
      return { hit: J.env.sceneStats.hits > h0, ms, stats: { ...J.env.sceneStats }, o: B ? { far: h(B.far), mid: h(B.mid), wall: h(B.wall), fg: h(B.fg), ov: Object.fromEntries(Object.entries(B.overlays).map(([k, c]) => [k, h(c)])) } : null };
    }, [id, nb, par, hc]);
    const k = `${id}|${par}|${hc}`, same = JSON.stringify(r.o) === JSON.stringify(ref[k]);
    n++; if (!same || !r.hit) bad++;
    if (par === 'full' && !hc || !same || !r.hit) console.log(k, 'from', nb, 'hit', r.hit, 'same', same, 'firstDraw', r.ms.toFixed(1), 'ms');
  }
}
console.log('checked', n, 'bad', bad, 'errors', errs.length, errs.slice(0, 3));
await b.close();
