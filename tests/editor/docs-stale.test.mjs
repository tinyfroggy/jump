// DEVX-10/11/14 + IMP-5/6/7: the docs/README lines verified in the devx audit stay fixed, and the
// tools index + tear proposal exist with their key promises.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const read = rel => readFileSync(join(ROOT, rel), 'utf8');

test('docs: stale/contradictory lines are fixed (DEVX-10, DEVX-11, IMP-6)', () => {
  const dev = read('DEVELOPMENT.md');
  assert.match(dev, /origin` is the public GitHub repository/);
  assert.doesNotMatch(dev, /origin` is the private GitHub repository/);
  assert.match(dev, /these use http:\/\/127\.0\.0\.1:8080\//);
  assert.match(dev, /B3 rollout \/ protected B3 art is Astra 6\.3 work/);
  assert.match(dev, /Any agent or contributor may draw new actors, reskins and Art editor drawings/);
  assert.match(dev, /npm run test:fast/);
  assert.match(dev, /tools\/README\.md/);
  assert.match(dev, /jump-enemy-art/);

  const t = read('tests/README.md');
  assert.match(t, /`foes\/hound\.test\.mjs`, not `foes\/foes\.test\.mjs`/);
  assert.match(t, /test:fast/);

  const art = read('js/works/art/README.md');
  assert.match(art, /\.\.\/view\/look\.js/);
  assert.doesNotMatch(art, /`\.\.\/look\.js`/);
  assert.match(art, /PORT=8080 node tools\/serve\.mjs/);
  assert.match(art, /http:\/\/127\.0\.0\.1:8080\/\?works=new&noscene&room=A2/);
  assert.doesNotMatch(art, /8081/);

  const b3 = read('js/works/b3/README.md');
  assert.doesNotMatch(b3, /other 23 backdrops|remaining four enemy kinds/);
  assert.match(b3, /No new B3 rollout artwork without a brief/);
  assert.match(b3, /not a ban on drawing elsewhere/);

  const wiring = read('.agents/skills/jump-enemy-art/references/wiring.md');
  assert.match(wiring, /editor\/shared\/common\.js/);
  assert.doesNotMatch(wiring, /`editor\/common\.js`/);
  assert.match(wiring, /spriteSheet/);

  const workshop = read('.agents/skills/jump-enemy-art/references/workshop.md');
  assert.doesNotMatch(workshop, /misspelling can silently draw/);
  assert.match(workshop, /named error with a non-zero exit/);
  assert.match(workshop, /needs no dev server, no browser and no `PLAYWRIGHT_CORE`/);

  const blank = read('blank.md');
  assert.match(blank.slice(0, 300), /historical proposal — not a current brief/i);

  const html = read('index.html');
  assert.match(html, /<title>JUMP · The Unending Works<\/title>/);
  assert.doesNotMatch(html, /weapon movement prototype/);

  const agents = read('AGENTS.md');
  assert.match(agents, /ffmpeg/);
  assert.match(agents, /jump-enemy-art\/SKILL\.md/);
});

test('docs: tools/README.md index and tear adoption proposal exist (DEVX-14, IMP-5, IMP-7)', () => {
  assert.ok(existsSync(join(ROOT, 'tools/README.md')));
  const idx = read('tools/README.md');
  assert.match(idx, /Current: `tools\/works\/`/);
  assert.match(idx, /Historical \/ archive trees/);
  assert.match(idx, /tools\/works\/art\/sprite-sheet\.mjs/);
  assert.match(idx, /browser-smoke\.mjs/);
  assert.match(idx, /pr-pictures\.mjs/);
  assert.match(idx, /tear-adoption\.md/);
  assert.match(idx, /not used by `main`|Not used by `main`/i);

  const tear = read('tools/tear-adoption.md');
  assert.match(tear, /proposal only/i);
  assert.match(tear, /not\*\* project dependencies|not\*\* project dependencies|not\*\*/i);
  assert.match(tear, /rule 5/);
  assert.doesNotMatch(tear, /\/home\/|@[a-z0-9.-]+\.[a-z]{2,}/i, 'no personal paths or emails in committed docs');
});


test('R-DEVX-11: enemy checklist, wiring test message and art README name the real tuning/pose modules', () => {
  const wiring = read('.agents/skills/jump-enemy-art/references/wiring.md');
  assert.match(wiring, /EXTRA\.<stem>[^\n]*js\/chapter\/extra-tuning\.js/);
  assert.doesNotMatch(wiring, /js\/works\/foes\/extra-tuning\.js`\./);
  assert.match(wiring, /js\/entities\/boss-pose\.js/);
  const art = read('js/works/art/README.md');
  assert.doesNotMatch(art, /`actors\/boss-pose\.js` register/);
  assert.match(art, /`actors\/\*\.js` register pose selectors/);
  assert.match(art, /entities\/boss-pose\.js/);
  const wiringTest = read('tests/works/foes/wiring.test.mjs');
  assert.match(wiringTest, /read\('js\/chapter\/extra-tuning\.js'\)/);
  assert.match(wiringTest, /EXTRA in js\/chapter\/extra-tuning\.js/);
  assert.doesNotMatch(wiringTest, /EXTRA in js\/works\/foes\/extra-tuning\.js/);
  const table = read('js/chapter/extra-tuning.js');
  assert.match(table, /export const EXTRA = \{/);
});


test('R-DEVX-12: the route bot comment names the restored per-goal death cap', () => {
  const src = read('tools/works/routes.mjs');
  const cap = /const MAX_GOAL_DEATHS = (\d+)/.exec(src)?.[1];
  assert.ok(cap, 'routes.mjs defines MAX_GOAL_DEATHS');
  const comment = src.split('\n').filter(l => /deaths-per-goal/i.test(l));
  assert.ok(comment.length > 0, 'routes.mjs documents the per-goal death cap');
  for (const line of comment) assert.match(line, new RegExp(`\\b${cap}-deaths-per-goal cap`), `comment matches MAX_GOAL_DEATHS=${cap}: ${line}`);
});
