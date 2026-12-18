// R-ART-10: editor tests start child dev servers (and tools/check.mjs) in parallel with the rest
// of the suite and other jobs. A fixed ~8 s (80 x 100 ms) readiness loop or a 5 s HTTP timeout
// flaked once under load, and so did 400 polls with a 30 s request timeout on a machine running
// several suites. So every such test must keep a finite but load-tolerant budget: at least 3000
// readiness polls and a 180 s request timeout. This guard catches the old pattern in any
// test file, including new ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanJs } from '../support/js-scan.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SERVE_KIT = join(ROOT, 'tests/support/serve-kit.mjs');
const MIN_READY_TRIES = 3000;
const MIN_REQUEST_TIMEOUT_MS = 180000;
const MAX_PING_TIMEOUT_MS = 30000;
// Deliberate listen-failure tests keep their direct spawns: a port held open (EADDRINUSE) and
// an invalid PORT. Every other test starts the server through tests/support/serve-kit.mjs.
const DIRECT_SERVE_ALLOWED = new Map([
  ['tests/editor/tools-qa3.test.mjs', 'deliberate EADDRINUSE test with a held port'],
  ['tests/editor/dev-tools.test.mjs', 'deliberate invalid PORT test'],
]);
// R-ART-ACTORS-2 (r8): a direct spawn is found from the code, not from one spelling of the path.
// Every path literal ending in `serve.mjs` is followed out through its enclosing
// calls: inside a process call (spawn, fork, exec...) it is a direct start; inside a call that
// only reads, writes or requests the file it is fine; anywhere else (a variable, an array, a
// joined path kept for later) it counts as a start when the file also starts processes.
const PROCESS_CALLS = new Set(['spawn', 'spawnSync', 'fork', 'exec', 'execSync', 'execFile', 'execFileSync']);
// `re.exec(...)` is a RegExp method, not child_process.exec.
const isProcessCall = (name, before) => PROCESS_CALLS.has(name) && !(name === 'exec' && before === '.');
const FILE_CALLS = new Set(['readFileSync', 'readFile', 'writeFileSync', 'writeFile', 'srcOf', 'httpReq', 'get', 'request', 'fetch', 'isServerProblem', 'existsSync']);
function enclosingCalls(code, at) {
  const names = [];
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    const ch = code[i];
    if (ch === ')' || ch === ']' || ch === '}') depth++;
    else if (ch === '(' || ch === '[' || ch === '{') {
      if (depth > 0) { depth--; continue; }
      if (ch !== '(') continue;
      const head = code.slice(Math.max(0, i - 64), i);
      const m = /([A-Za-z_$][\w$]*)\s*$/.exec(head);
      const name = m ? m[1] : '';
      const before = m ? head[m.index - 1] : '';
      names.push(PROCESS_CALLS.has(name) && !isProcessCall(name, before) ? '' : name);
    }
  }
  return names;
}
export function directServeStarts(src) {
  const { code, noComments } = scanJs(src);
  const startsProcesses = [...code.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)].some(m => isProcessCall(m[1], code[m.index - 1]));
  const found = [];
  // A path literal (or a template literal's last piece) that ends with serve.mjs; prose such as
  // an assertion message that only names the file is not a path.
  for (const m of noComments.matchAll(/(?<=['"`/}])serve\.mjs(?=['"`])/g)) {
    if (code[m.index] !== ' ') continue; // a code identifier, not a literal
    const line = noComments.slice(0, m.index).split('\n').length;
    const calls = enclosingCalls(code, m.index);
    const first = calls.find(n => PROCESS_CALLS.has(n) || FILE_CALLS.has(n));
    if (first && PROCESS_CALLS.has(first)) { found.push(`line ${line}: passed to ${first}()`); continue; }
    if (first || !startsProcesses) continue;
    // Kept for later: only a bare path counts, not a sentence that names the file.
    const open = Math.max(...["'", '"', '`', '}'].map(q => noComments.lastIndexOf(q, m.index - 1)));
    if (/\s/.test(noComments.slice(open + 1, m.index))) continue;
    found.push(`line ${line}: kept outside a file call in a file that starts processes`);
  }
  return found;
}

// V9-tests-2: an explicit Playwright timeout undercuts the page's 180 s default just as a
// smaller setDefaultTimeout did (V8-TST-3), and a non-literal value hid from the old
// digit-only scan. Every page timeout in a test file must resolve — literal, or a same-file
// const chain — to a finite bound >= MIN_REQUEST_TIMEOUT_MS: page.setDefaultTimeout /
// setDefaultNavigationTimeout arguments, and the `timeout:` option of explicit waits
// (waitForFunction/waitForSelector/waitForEvent/waitForResponse/goto/locator waitFor).
// A fixed sleep (waitForTimeout) is not a wait bound and is not flagged; neither is a
// child-process `timeout:` (spawnSync et al.), which is not a Playwright call.
// Returns { problems, sites } — sites counts the timeouts actually resolved (anti-vacuity).
const PAGE_WAIT_METHODS = /\b(waitForFunction|waitForSelector|waitForEvent|waitForResponse|goto|waitFor)\s*\(/g;
function callInnerText(code, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < code.length; i++) {
    const ch = code[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') {
      depth--;
      if (depth === 0) return code.slice(openIdx + 1, i);
    }
  }
  return code.slice(openIdx + 1);
}
export function pageTimeoutProblems(src, rel) {
  const { code } = scanJs(src);
  const consts = new Map();
  for (const m of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(\d[\d_]*|[A-Za-z_$][\w$]*)\s*;/g)) consts.set(m[1], m[2]);
  const resolve = (tok, seen = new Set()) => {
    tok = (tok || '').trim();
    if (/^\d[\d_]*$/.test(tok)) return Number(tok.replaceAll('_', ''));
    if (/^[A-Za-z_$][\w$]*$/.test(tok) && !seen.has(tok) && consts.has(tok)) {
      seen.add(tok);
      return resolve(consts.get(tok), seen);
    }
    return null;
  };
  const problems = [];
  let sites = 0;
  const check = (tok, where) => {
    sites++;
    const shown = (tok || '').trim();
    const v = resolve(shown);
    if (v === null) problems.push(`${rel}: ${where} timeout ${shown} cannot be resolved to a finite >= ${MIN_REQUEST_TIMEOUT_MS} ms bound in this file (use a named const like HTTP_TIMEOUT_MS)`);
    else if (!(v >= MIN_REQUEST_TIMEOUT_MS)) problems.push(`${rel}: ${where} timeout ${shown} (${v} ms) undercuts the ${MIN_REQUEST_TIMEOUT_MS} ms load-tolerant bound (use the file's shared HTTP_TIMEOUT_MS)`);
  };
  for (const m of code.matchAll(/\b(setDefault(?:Navigation)?Timeout)\s*\(/g)) {
    check(callInnerText(code, code.indexOf('(', m.index)).split(',')[0], m[1]);
  }
  for (const m of code.matchAll(PAGE_WAIT_METHODS)) {
    const inner = callInnerText(code, code.indexOf('(', m.index));
    // The options object is the last argument: take its timeout, not one a predicate mentions.
    const hits = [...inner.matchAll(/\btimeout\s*:\s*(\d[\d_]*|[A-Za-z_$][\w$]*)/g)];
    if (hits.length) check(hits[hits.length - 1][1], m[1]);
  }
  return { problems, sites };
}

function testFiles(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) testFiles(full, out);
    else if (name.endsWith('.test.mjs')) out.push(full);
  }
  return out;
}

test('R-ART-10: every dev-server test has load-tolerant, finite readiness and request limits', () => {
  const problems = [];
  let pageTimeoutSites = 0;
  for (const file of testFiles(join(ROOT, 'tests'))) {
    const rel = relative(ROOT, file);
    const src = readFileSync(file, 'utf8');
    const direct = directServeStarts(src);
    const spawnsServe = direct.length > 0;
    const usesServeKit = /from ['"][^'"]*support\/serve-kit\.mjs['"]/.test(src);
    // Catch any short readiness loop in any test, server or not.
    for (const m of src.matchAll(/for \(let i = 0; i < (\d+) && !up/g)) {
      if (Number(m[1]) < MIN_READY_TRIES) problems.push(`${rel}: readiness loop uses ${m[1]} tries (need >= ${MIN_READY_TRIES})`);
    }
    // V8-TST-3 + V9-tests-2: every explicit page timeout — literal or const-held, on the
    // page defaults or on an explicit wait — must resolve to the shared 180 s bound; a
    // smaller one silently wins over the harness's own race around goto and flakes under load.
    const pageTimeouts = pageTimeoutProblems(src, rel);
    problems.push(...pageTimeouts.problems);
    pageTimeoutSites += pageTimeouts.sites;
    if (spawnsServe && !DIRECT_SERVE_ALLOWED.has(rel)) {
      problems.push(`${rel}: spawns tools/serve.mjs directly with a pre-picked port (${direct.join('; ')}); use tests/support/serve-kit.mjs`);
    }
    if (!spawnsServe && !usesServeKit) continue;
    if (!/\.setTimeout\(/.test(src)) problems.push(`${rel}: dev-server HTTP requests have no finite timeout`);
    const tm = /const HTTP_TIMEOUT_MS = (\d+);/.exec(src);
    if (!tm || Number(tm[1]) < MIN_REQUEST_TIMEOUT_MS) {
      problems.push(`${rel}: HTTP_TIMEOUT_MS must be a finite limit >= ${MIN_REQUEST_TIMEOUT_MS} ms`);
    }
  }
  for (const [rel, why] of DIRECT_SERVE_ALLOWED) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    if (!directServeStarts(src).length) problems.push(`${rel}: expected a direct tools/serve.mjs spawn for ${why}`);
  }
  // The shared helper owns the retry loop; it must stay load-tolerant, finite and retry a lost port.
  const kit = readFileSync(SERVE_KIT, 'utf8');
  const ready = /const READY_TRIES = (\d+);/.exec(kit);
  if (!ready || Number(ready[1]) < MIN_READY_TRIES) {
    problems.push(`tests/support/serve-kit.mjs: READY_TRIES must be a finite limit >= ${MIN_READY_TRIES} (got ${ready ? ready[1] : 'none'})`);
  }
  if (!/for \(let i = 0; i < readyTries && !up/.test(kit)) {
    problems.push('tests/support/serve-kit.mjs: readiness loop must use the readyTries budget');
  }
  if (!/\.setTimeout\(/.test(kit)) problems.push('tests/support/serve-kit.mjs: ping requests have no finite timeout');
  const ping = /const PING_TIMEOUT_MS = (\d+);/.exec(kit);
  if (!ping || !(Number(ping[1]) > 0 && Number(ping[1]) <= MAX_PING_TIMEOUT_MS)) {
    problems.push(`tests/support/serve-kit.mjs: PING_TIMEOUT_MS must be a finite limit (got ${ping ? ping[1] : 'none'})`);
  }
  const attempts = /const MAX_ATTEMPTS = (\d+);/.exec(kit);
  if (!attempts || !(Number(attempts[1]) >= 2 && Number(attempts[1]) <= 32)) {
    problems.push(`tests/support/serve-kit.mjs: MAX_ATTEMPTS must be a small finite retry count (got ${attempts ? attempts[1] : 'none'})`);
  }
  for (const m of kit.matchAll(/for \(let i = 0; i < (\d+) && !up/g)) {
    if (Number(m[1]) < MIN_READY_TRIES) problems.push(`tests/support/serve-kit.mjs: readiness loop uses ${m[1]} tries (need >= ${MIN_READY_TRIES})`);
  }
  // The nested tools/check.mjs child in check-signal.test.mjs also needs a generous finite window
  // to register its temp worktree and to exit on a signal under CPU load. Its waits share one
  // named bound (V8-FLAKE-1: 180 s, the product's own worktree-add bound — the old literal
  // 120 s sat below it and expired while the nested check behaved correctly).
  const signal = readFileSync(join(ROOT, 'tests/editor/check-signal.test.mjs'), 'utf8');
  for (const m of signal.matchAll(/Date\.now\(\) \+ (\d+)/g)) {
    if (Number(m[1]) < 120000) problems.push(`tests/editor/check-signal.test.mjs: check worktree deadline ${m[1]} ms (need >= 120000)`);
  }
  for (const m of signal.matchAll(/res\('timeout'\)[^\n]*\}, (\d+)\)/g)) {
    if (Number(m[1]) < 60000) problems.push(`tests/editor/check-signal.test.mjs: signal exit timeout ${m[1]} ms (need >= 60000)`);
  }
  const signalBound = /const CHECK_DEADLINE_MS = (\d+);/.exec(signal);
  if (!signalBound || Number(signalBound[1]) < MIN_REQUEST_TIMEOUT_MS) {
    problems.push(`tests/editor/check-signal.test.mjs: CHECK_DEADLINE_MS must be a finite limit >= ${MIN_REQUEST_TIMEOUT_MS} ms (got ${signalBound ? signalBound[1] : 'none'})`);
  }
  const signalUses = (signal.match(/CHECK_DEADLINE_MS/g) || []).length - 1;
  if (signalUses < 4) problems.push(`tests/editor/check-signal.test.mjs: CHECK_DEADLINE_MS is used ${signalUses} times (the registration and exit waits must all share it)`);
  // QA3's output-flowing wait (V9-tests-5): it starts at worktree-add registration and
  // needs the add to COMPLETE, and a progressing add may legitimately take the product's
  // whole checkout cap (plus a stall+retry cycle) under load — its bound must cover the
  // product's own cap+stall defaults, read from tools/check.mjs below (checked after).
  const flowingBound = /const FLOWING_DEADLINE_MS = (\d+);/.exec(signal);
  const flowingMs = flowingBound ? Number(flowingBound[1]) : null;
  // The pr-pictures render spawns dev servers and a browser; its spawn/test limit follows the
  // same >= 180 s convention (it flaked at 120 s under full-suite load, DEVX-16).
  const prp = readFileSync(join(ROOT, 'tests/editor/pr-pictures.test.mjs'), 'utf8');
  const cliTimeout = /const CLI_TIMEOUT_MS = (\d+);/.exec(prp);
  if (!cliTimeout || Number(cliTimeout[1]) < MIN_REQUEST_TIMEOUT_MS) {
    problems.push(`tests/editor/pr-pictures.test.mjs: CLI_TIMEOUT_MS must be a finite limit >= ${MIN_REQUEST_TIMEOUT_MS} ms (got ${cliTimeout ? cliTimeout[1] : 'none'})`);
  }
  // tools/check.mjs's clean-copy add: a wide absolute cap with a no-progress stall bound
  // (V8-FLAKE-1: the old 180 s total expired three times in setup at load ~90 while the
  // checkout was still writing files; a manual add then took 15 s).
  const checkSrc = readFileSync(join(ROOT, 'tools/check.mjs'), 'utf8');
  // The defaults are what the pins judge (V9-tests-4): check.mjs reads test-scaled
  // overrides from the environment, so the pin parses the envBound fallback, and also
  // requires the override wiring itself to still be there.
  const wtTimeout = /const WORKTREE_TIMEOUT_MS = envBound\('JUMP_CHECK_WORKTREE_TIMEOUT_MS', (\d+)\);/.exec(checkSrc);
  if (!wtTimeout || Number(wtTimeout[1]) < MIN_REQUEST_TIMEOUT_MS) {
    problems.push(`tools/check.mjs: WORKTREE_TIMEOUT_MS default must be a finite limit >= ${MIN_REQUEST_TIMEOUT_MS} ms via its env override (got ${wtTimeout ? wtTimeout[1] : 'none'})`);
  }
  const wtStall = /const WORKTREE_STALL_MS = envBound\('JUMP_CHECK_WORKTREE_STALL_MS', (\d+)\);/.exec(checkSrc);
  if (!wtStall || !(Number(wtStall[1]) >= 60000)) {
    problems.push(`tools/check.mjs: WORKTREE_STALL_MS default must be a finite no-progress bound >= 60000 ms via its env override (got ${wtStall ? wtStall[1] : 'none'})`);
  }
  if (wtTimeout && wtStall) {
    const cover = Number(wtTimeout[1]) + Number(wtStall[1]);
    if (flowingMs === null || flowingMs < cover) {
      problems.push(`tests/editor/check-signal.test.mjs: FLOWING_DEADLINE_MS must cover a progressing checkout (product cap ${wtTimeout[1]} + stall ${wtStall[1]} = ${cover} ms; got ${flowingMs === null ? 'none' : flowingMs})`);
    }
  }
  // The packed-boot steps in pack-share.test.mjs follow the same convention (V8-FLAKE-1:
  // its old 120 s total sat below the sum of its own clone/pack/boot steps).
  const packShare = readFileSync(join(ROOT, 'tests/editor/pack-share.test.mjs'), 'utf8');
  const bootTimeout = /const BOOT_TIMEOUT_MS = (\d+);/.exec(packShare);
  if (!bootTimeout || Number(bootTimeout[1]) < MIN_REQUEST_TIMEOUT_MS) {
    problems.push(`tests/editor/pack-share.test.mjs: BOOT_TIMEOUT_MS must be a finite limit >= ${MIN_REQUEST_TIMEOUT_MS} ms (got ${bootTimeout ? bootTimeout[1] : 'none'})`);
  }
  if (pageTimeoutSites < 10) problems.push(`the page-timeout scan really resolved the tree's Playwright timeouts (only ${pageTimeoutSites} sites)`);
  assert.deepEqual(problems, []);
});

test('R-ART-ACTORS-2 (r8): a direct dev-server start is found however the path and loop are written', () => {
  const head = "import { spawn, fork, exec, execFile } from 'node:child_process';\nimport { join } from 'node:path';\n";
  const starts = {
    'template literal + while loop (the r8 bypass)':
      'const srv = spawn(process.execPath, [`tools/serve.mjs`], { stdio: "pipe" });\nwhile (!up && tries++ < 80) { await new Promise(r => setTimeout(r, 100)); }\n',
    'joined path': "spawn(process.execPath, [join(ROOT, 'tools', 'serve.mjs')]);\n",
    'interpolated path': 'spawn(process.execPath, [`${ROOT}/tools/serve.mjs`]);\n',
    'path in a variable': "const args = [join(ROOT, 'tools/serve.mjs')];\nspawn(process.execPath, args);\n",
    'path constant': "const SERVE = 'tools/serve.mjs';\nexecFile(process.execPath, [SERVE]);\n",
    'fork': "fork('tools/serve.mjs', [], { env });\n",
    'shell command': "exec(`node tools/serve.mjs`);\n",
    'namespaced call': "cp.spawn(process.execPath, ['tools/serve.mjs']);\n",
    'double quotes': 'spawn(process.execPath, ["./tools/serve.mjs"]);\n',
  };
  for (const [name, body] of Object.entries(starts)) {
    assert.notDeepEqual(directServeStarts(head + body), [], `${name}: found`);
  }
  const notStarts = {
    'reads the source': "spawn('git', ['status']);\nconst s = readFileSync(join(ROOT, 'tools/serve.mjs'), 'utf8');\n",
    'writes a sandbox copy': "spawn('git', ['init']);\nwriteFileSync(join(dir, 'tools/serve.mjs'), s);\n",
    'requests it over HTTP': "spawn('git', ['init']);\nawait httpReq(port, '/tools/serve.mjs');\n",
    'names it in a message': "spawn('git', ['init']);\nassert.ok(ok, 'serve.mjs still has authorInCopy');\nconst HEAD = '// written by the dev server (tools/serve.mjs, POST /__dev/custom)';\n",
    'names it in a comment': "// spawn(process.execPath, ['tools/serve.mjs'])\nspawn('git', ['init']);\n",
    'no processes at all': "const p = 'tools/serve.mjs';\n",
    'a RegExp exec only': "const m = /x/.exec(s);\nconst p = 'tools/serve.mjs';\n",
    'another script': "spawn(process.execPath, ['tools/preserve.mjs']);\n",
  };
  for (const [name, body] of Object.entries(notStarts)) {
    assert.deepEqual(directServeStarts(head + body), [], `${name}: not a start`);
  }
});

// V9-tests-2: the page-timeout scan must catch explicit waits and const-held values, not
// just digit literals on setDefaultTimeout — and must leave fixed sleeps and child-process
// timeouts alone.
test('page timeouts: explicit waits and variable-held bounds undercutting 180 s are caught (V9-tests-2)', () => {
  const caught = (src, why) => {
    const { problems } = pageTimeoutProblems(src, 'fixture.test.mjs');
    assert.ok(problems.length > 0, `${why} is flagged:\n${src}`);
  };
  const clean = (src, why) => {
    const { problems } = pageTimeoutProblems(src, 'fixture.test.mjs');
    assert.deepEqual(problems, [], `${why} is not flagged:\n${src}`);
  };
  caught('page.setDefaultTimeout(60000);', 'a literal page default');
  caught('const PAGE_T = 30000;\npage.setDefaultTimeout(PAGE_T);', 'a const-held page default');
  caught('page.setDefaultTimeout(SOMEWHERE_ELSE);', 'an unresolvable page default');
  caught("page.waitForFunction(() => ready(), null, { timeout: 30000 });", 'an explicit waitForFunction timeout');
  caught('const SHORT = 45000;\nawait page.goto(url, { timeout: SHORT });', 'a const-held goto timeout');
  caught('await page.locator(\'#view\').waitFor({ timeout: 30000 });', 'a locator wait timeout');
  caught('await page.waitForSelector(\'.ready\', { timeout: 60000 });', 'a waitForSelector timeout');
  caught('const A = 30000;\nconst B = A;\npage.waitForEvent(\'dialog\', { timeout: B });', 'a chained const timeout');
  clean('const HTTP_TIMEOUT_MS = 180000;\npage.setDefaultTimeout(HTTP_TIMEOUT_MS);\nawait page.waitForFunction(() => ready(), null, { timeout: HTTP_TIMEOUT_MS });', 'the shared 180 s const');
  clean('await page.waitForFunction(() => ready());', 'a wait with no explicit timeout (the page default governs)');
  clean('await page.waitForTimeout(30000);', 'a fixed sleep is not a wait bound');
  clean("spawnSync('git', ['status'], { timeout: 30000 });", 'a child-process timeout is not a Playwright wait');
});
