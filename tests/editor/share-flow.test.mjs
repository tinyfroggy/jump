// Wave 11 (V7-coverage-1/2/3): the Share press itself.
// - V7-coverage-1: a slow playability check ran with no busy feedback, and a
//   second click started a second, parallel check (two downloads). The press
//   now shows the busy words on the button, refuses re-entry, and always
//   restores the button (success, refusal, error, timeout).
// - V7-coverage-2: with the dev server down, Share silently fell back to the
//   grid rules and downloaded worlds the full check refuses. The press now
//   refuses unchecked shares in plain words and never downloads them.
// - V7-coverage-3: the Enemies size hint called the preview outline "white";
//   it is drawn pale blue (#88fffa), and the words now say so.
// The browser proof for the two Share pages lives in
// studio-wave8.browser.test.mjs (delayed and aborted check routes on Home);
// Rooms runs the same shareFlow (wiring asserted here).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHARE_BUSY_TEXT, SHARE_DOWNLOAD_FAILED_TEXT, SHARE_STILL_BUSY_TEXT, SHARE_UNCHECKED_TEXT, SHARE_UNREADABLE_TEXT, shareCheck, shareProblems, shareFlow, runShareBusy } from '../../editor/shared/share.js';
import { sizeFit } from '../../editor/shared/foe-core.js';
import { levelChecklist } from '../../editor/rooms/level-checklist.js';

const EMPTY = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
const srcOf = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const roomMap = (w, h, tiles = []) => {
  const g = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => (r === 0 || c === 0 || c === w - 1 || r >= h - 2 ? '#' : '.')));
  for (const { c, r, ch } of tiles) g[r][c] = ch;
  return g.map(l => l.join(''));
};
const GATE_DATA = { ...EMPTY, rooms: { A30: { name: 'Gate Room', rects: [[30, 30, 1, 1]], map: roomMap(30, 17, [{ c: 5, r: 14, ch: 'G' }]), params: {} } } };

// A button-shaped stub with the bits real buttons have.
function fakeButton(label = 'Share my work') {
  const attrs = new Map();
  return {
    disabled: false, innerHTML: label, textContent: label,
    getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
    setAttribute: (k, v) => attrs.set(k, String(v)),
    removeAttribute: k => attrs.delete(k),
  };
}
const gate = () => { let release; const held = new Promise(done => { release = done; }); return { held, release }; };
const okFetcher = async () => ({ status: 200, json: async () => ({ ok: true, warnings: [] }) });
const downFetcher = async () => { throw new TypeError('fetch failed'); };

test('V7-coverage-2: shareCheck says whether the full server judgement ran', async () => {
  assert.deepEqual(await shareCheck(EMPTY, { fetcher: okFetcher }), { problems: [], checked: true }, 'a clean server answer is checked and clean');
  const refused = await shareCheck(EMPTY, { fetcher: async () => ({ status: 422, json: async () => ({ ok: false, errors: ['Room A1: a trap with no way back'], warnings: [] }) }) });
  assert.deepEqual(refused, { problems: ['Room A1: a trap with no way back'], checked: true }, 'a refusing server answer is checked, with its words');
  const down = await shareCheck(EMPTY, { fetcher: downFetcher });
  assert.equal(down.checked, false, 'no server: unchecked, never presented as checked');
  assert.deepEqual(down.problems, [], 'the grid rules alone find nothing in empty work');
  const downGate = await shareCheck(GATE_DATA, { fetcher: downFetcher });
  assert.equal(downGate.checked, false);
  assert.equal(downGate.problems.length, 1, 'offline, the grid rules still name the lone gate');
  assert.match(downGate.problems[0], /does not seal/);
  const fiveHundred = await shareCheck(EMPTY, { fetcher: async () => ({ status: 500, json: async () => ({}) }) });
  assert.equal(fiveHundred.checked, false, 'a server error answer is unchecked too');
});

test('V7-coverage-2: shareProblems keeps its list-only meaning (server words, else grid rules)', async () => {
  assert.deepEqual(await shareProblems(EMPTY, { fetcher: okFetcher }), []);
  assert.deepEqual(await shareProblems(EMPTY, { fetcher: downFetcher }), [], 'nothing to refuse, offline');
  const problems = await shareProblems(GATE_DATA, { fetcher: downFetcher });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /does not seal/);
});

test('V7-coverage-1: a check slower than the limit settles unchecked instead of hanging', async () => {
  const slow = () => new Promise(done => globalThis.setTimeout(() => done({ status: 200, json: async () => ({ ok: true, warnings: [] }) }), 250));
  const started = Date.now();
  const result = await shareCheck(EMPTY, { fetcher: slow, timeoutMs: 30 });
  assert.equal(result.checked, false, 'the slow answer is not taken as checked');
  assert.deepEqual(result.problems, []);
  assert.ok(Date.now() - started < 200, 'the press settled at the limit, not when the server answered');
});

test('V7-coverage-1: the busy button shows the words, ignores a second press, and always comes back', async () => {
  const btn = fakeButton();
  const { held, release } = gate();
  let runs = 0;
  const first = runShareBusy(btn, async () => { runs++; await held; return 'done'; });
  await new Promise(done => setTimeout(done, 10));
  assert.equal(btn.disabled, true, 'disabled while running');
  assert.equal(btn.innerHTML, SHARE_BUSY_TEXT);
  assert.match(btn.innerHTML, /Checking your map can be played/);
  assert.equal(btn.getAttribute('aria-busy'), 'true');
  assert.equal(await runShareBusy(btn, async () => { runs++; return 'second'; }), undefined, 'a second press behind the busy button is ignored');
  assert.equal(runs, 1);
  release();
  assert.equal(await first, 'done');
  assert.equal(btn.disabled, false, 'restored after success');
  assert.equal(btn.innerHTML, 'Share my work');
  assert.equal(btn.getAttribute('aria-busy'), null, 'aria-busy gone again');

  const failing = fakeButton();
  await assert.rejects(runShareBusy(failing, async () => { throw new Error('boom'); }), /boom/);
  assert.equal(failing.disabled, false, 'restored after an error too');
  assert.equal(failing.innerHTML, 'Share my work');
});

test('V7-coverage-2: shareFlow refuses an unchecked map and downloads nothing', async () => {
  const btn = fakeButton();
  const said = [];
  let proceeded = false;
  const result = await shareFlow(btn, {
    getData: async () => EMPTY,
    proceed: async () => { proceeded = true; return { header: {} }; },
    notify: (text, ms) => said.push(text),
    fetcher: downFetcher,
  });
  assert.equal(result.unchecked, true);
  assert.equal(proceeded, false, 'no download dialog for an unchecked map');
  assert.equal(said.length, 1);
  assert.match(said[0], /Start the editor \(the JUMP launcher\) to check your map before sharing/);
  assert.equal(said[0], SHARE_UNCHECKED_TEXT);
  assert.equal(btn.disabled, false, 'the button is back after the refusal');
  assert.equal(btn.innerHTML, 'Share my work');
});

test('V7-coverage-1/2: shareFlow refuses with the check words, proceeds only when checked clean, one press at a time', async () => {
  // Refused by the server: its words, no download.
  const saidA = [];
  let proceededA = false;
  const refused = await shareFlow(fakeButton(), {
    getData: async () => EMPTY,
    proceed: async () => { proceededA = true; },
    notify: text => saidA.push(text),
    fetcher: async () => ({ status: 422, json: async () => ({ ok: false, errors: ['Room A1: a trap with no way back.'], warnings: [] }) }),
  });
  assert.equal(refused.shared, false);
  assert.equal(proceededA, false);
  assert.match(saidA[0], /^Cannot share yet: Room A1: a trap with no way back\. Fix that, then share again\.$/);

  // Checked clean: exactly the checked data is handed to the download step.
  const btn = fakeButton();
  const { held, release } = gate();
  let fetches = 0, proceededWith = null;
  const slowOk = async () => { fetches++; await held; return { status: 200, json: async () => ({ ok: true, warnings: [] }) }; };
  const press = shareFlow(btn, {
    getData: async () => EMPTY,
    proceed: async data => { proceededWith = data; return { header: { roomCount: 0 } }; },
    notify: () => assert.fail('a clean checked share says no refusal'),
    fetcher: slowOk,
  });
  await new Promise(done => setTimeout(done, 20));
  assert.equal(btn.disabled, true, 'busy during the slow check');
  assert.equal(btn.innerHTML, SHARE_BUSY_TEXT);
  assert.equal(await shareFlow(btn, { getData: async () => EMPTY, proceed: async () => ({}), notify: () => {}, fetcher: slowOk }), undefined, 'a second press during the check is ignored');
  release();
  const donePress = await press;
  assert.equal(donePress.shared, true);
  assert.equal(fetches, 1, 'only one check ran');
  assert.equal(proceededWith, EMPTY, 'what was checked is what downloads');
  assert.equal(btn.disabled, false);
  assert.equal(btn.innerHTML, 'Share my work');

  // While the download step itself runs (the name dialog), a programmatic
  // second press is still ignored, though the button face is back.
  const btn2 = fakeButton();
  const dlg = gate();
  let proceeds = 0;
  const pressing = shareFlow(btn2, {
    getData: async () => EMPTY,
    proceed: async () => { proceeds++; await dlg.held; return { header: {} }; },
    notify: () => {},
    fetcher: okFetcher,
  });
  for (let i = 0; i < 200 && proceeds === 0; i++) await new Promise(done => setTimeout(done, 5));
  assert.equal(proceeds, 1);
  assert.equal(btn2.disabled, false, 'the busy face ends with the check, not the dialog');
  assert.equal(await shareFlow(btn2, { getData: async () => EMPTY, proceed: async () => { proceeds++; }, notify: () => {}, fetcher: okFetcher }), undefined, 'still one press at a time through the dialog');
  dlg.release();
  assert.equal((await pressing).shared, true);
  assert.equal(proceeds, 1);
});

test('V8-beginner-1: shareFlow says so plainly and restores the button when the work cannot be read', async () => {
  const btn = fakeButton();
  const said = [];
  // The real server-down failure: reading the saved work is a dynamic module
  // import, and Chromium names the local address it could not fetch. None of
  // that jargon may reach the toast (it goes to the console only).
  const jargon = new Error('Failed to fetch dynamically imported module: http://127.0.0.1:8359/js/works/custom-data.js?t=1797610964554');
  const logged = [];
  const realError = console.error;
  console.error = (...args) => logged.push(args);
  let result;
  try {
    result = await shareFlow(btn, {
      getData: async () => { throw jargon; },
      proceed: async () => assert.fail('nothing downloads'),
      notify: text => said.push(text),
      fetcher: okFetcher,
    });
  } finally { console.error = realError; }
  assert.ok(logged.flat().includes(jargon), 'the technical error went to the console, not the toast');
  assert.equal(result.shared, false);
  assert.equal(result.error, jargon, 'the technical error is kept for the console/caller');
  assert.equal(said.length, 1);
  assert.equal(said[0], SHARE_UNREADABLE_TEXT);
  assert.match(said[0], /could not reach the game’s helper/);
  assert.match(said[0], /Nothing was downloaded/);
  assert.doesNotMatch(said[0], /https?:\/\/|127\.0\.0\.1|module|custom-data|Failed to fetch|\?t=/, 'no URL or module jargon in the toast');
  assert.equal(btn.disabled, false);
  assert.equal(btn.innerHTML, 'Share my work');
});

test('V8-beginner-1: shareFlow keeps technical detail out of the toast when making the file fails too', async () => {
  const btn = fakeButton();
  const said = [];
  const logged = [];
  const realError = console.error;
  console.error = (...args) => logged.push(args);
  let result;
  try {
    result = await shareFlow(btn, {
      getData: async () => EMPTY,
      proceed: async () => { throw new Error('Failed to fetch dynamically imported module: http://127.0.0.1:8359/js/works/custom-data.js?t=1797610964554'); },
      notify: text => said.push(text),
      fetcher: okFetcher,
    });
  } finally { console.error = realError; }
  assert.match(String(logged.flat().map(String)), /Failed to fetch dynamically imported module/, 'the technical error went to the console, not the toast');
  assert.equal(result.shared, false);
  assert.equal(said.length, 1);
  assert.equal(said[0], SHARE_DOWNLOAD_FAILED_TEXT);
  assert.doesNotMatch(said[0], /https?:\/\/|127\.0\.0\.1|module|custom-data|Failed to fetch|\?t=/, 'no URL or module jargon in the toast');
  assert.equal(btn.disabled, false);
  assert.equal(btn.innerHTML, 'Share my work');
});

test('V7-coverage-1/2 wiring: both Share buttons run shareFlow; neither lists problems itself', () => {
  const rooms = srcOf('editor/rooms/rooms.js');
  const home = srcOf('editor/home/home.js');
  assert.match(rooms, /\$\('#share'\)\.onclick = \(\) => shareFlow\(\$\('#share'\), \{/);
  assert.match(home, /await shareFlow\(\$\('#shareWork'\), \{/);
  assert.doesNotMatch(rooms, /shareProblems\(/, 'Rooms does not run the check outside the flow');
  assert.doesNotMatch(home, /shareProblems\(/, 'Home does not run the check outside the flow');
});

test('V7BEGIN-5: a long-running share check changes its busy words instead of looking hung', async () => {
  const btn = fakeButton();
  const { held, release } = gate();
  const press = runShareBusy(btn, async () => { await held; return 'done'; }, { stillAfterMs: 30 });
  for (let i = 0; i < 200 && btn.innerHTML !== SHARE_STILL_BUSY_TEXT; i++) await new Promise(done => setTimeout(done, 5));
  assert.equal(btn.innerHTML, SHARE_STILL_BUSY_TEXT, 'after the wait runs long the button says it is still checking');
  assert.match(btn.innerHTML, /big maps take a while/);
  assert.match(btn.innerHTML, /has not hung/);
  assert.equal(btn.disabled, true, 'still disabled while it runs');
  release();
  assert.equal(await press, 'done');
  assert.equal(btn.disabled, false, 'restored afterwards');
  assert.equal(btn.innerHTML, 'Share my work');
  assert.match(SHARE_BUSY_TEXT, /on a big map this can take a while/, 'the first busy words warn about big maps up front');
});

test('V7BEGIN-5 wording: the room checks say what they are doing and that big rooms take a while', () => {
  const step = levelChecklist({ wayBack: 'checking' }).find(s => s.id === 'way-back');
  assert.match(step.label, /Checking the way back to a door/);
  assert.match(step.hint, /can take a while/, 'the way-back wait warns on big rooms');
  const live = srcOf('editor/rooms/live-checks.js');
  assert.match(live, /Still checking…/, 'the live chip escalates rather than sitting on Checking…');
  assert.match(live, /has not hung/, 'the escalation says it has not hung');
  assert.match(live, /On a big room this can take a while/, 'the chip title warns up front');
  const rooms = srcOf('editor/rooms/rooms.js');
  assert.match(rooms, /Checking the room with the game\\'s own rules… on a big room this can take a while/, 'Validate says what it is doing');
  assert.match(rooms, /Auto-saving… checking with the game\\'s own rules — on a big map this can take a while/, 'auto-save says the same');
});

test('V7-coverage-3: the size hint names the drawn colour, pale blue, never white', () => {
  const text = sizeFit([64, 64], [16, 16], 'Husk').text;
  assert.match(text, /The pale-blue outline in the preview is its body\./);
  assert.doesNotMatch(text, /white outline/, 'the outline is drawn #88fffa (pale blue), not white');
  assert.doesNotMatch(sizeFit([4, 4], [16, 8], 'Husk').text, /white/, 'the smaller case names the same outline');
});
