// BEG-2: a no-terminal launch on every OS. The repo root ships START-EDITOR.bat/.sh/.command/
// .desktop, each checking for Node.js (with plain install instructions, not a silent failure),
// starting the dev server and opening the Studio; the share pack generates the same launchers
// beside JUMP-dev. The file:// game page names the three concrete options for a non-developer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const read = p => readFileSync(join(ROOT, p), 'utf8');

test('BEG-2: launchers exist for every OS at the repo root, scripts executable', () => {
  for (const f of ['START-EDITOR.bat', 'START-EDITOR.sh', 'START-EDITOR.command', 'START-EDITOR.desktop']) {
    assert.ok(existsSync(join(ROOT, f)), `${f} exists`);
  }
  for (const f of ['START-EDITOR.sh', 'START-EDITOR.command', 'START-EDITOR.desktop']) {
    assert.ok(statSync(join(ROOT, f)).mode & 0o111, `${f} is executable`);
  }
  const sh = read('START-EDITOR.sh');
  assert.match(sh, /^#!\/bin\/sh/, 'sh starts with a shebang');
  assert.match(sh, /command -v node/, 'sh checks for Node first');
  assert.match(sh, /https:\/\/nodejs\.org/, 'sh explains where Node comes from');
  assert.match(sh, /tools\/serve\.mjs/, 'sh runs the dev server');
  assert.match(sh, /127\.0\.0\.1/, 'sh opens the Studio URL');
  assert.equal(read('START-EDITOR.command'), sh, 'the macOS .command is the same script (double-click target)');
  const bat = read('START-EDITOR.bat');
  assert.match(bat, /where node/, 'bat checks for Node');
  assert.match(bat, /tools\\serve\.mjs/, 'bat runs the dev server');
  assert.match(bat, /%PORT%\/editor\//, 'bat opens the Studio on its port');
  assert.match(bat, /if not defined PORT set PORT=8080/, 'bat defaults to 8080 but honours a preset PORT');
  const desktop = read('START-EDITOR.desktop');
  assert.match(desktop, /\[Desktop Entry\]/);
  assert.match(desktop, /Type=Application/);
  assert.match(desktop, /START-EDITOR\.sh/, 'the desktop entry runs the sh launcher');
});

test('BEG-2: without Node the sh launcher explains itself and exits 1 (no silent failure)', () => {
  const emptyBin = join(ROOT, 'dist'); // exists in check copies? fall back to a path with no node lookup
  const r = spawnSync('/bin/sh', [join(ROOT, 'START-EDITOR.sh')], {
    env: { PATH: join(ROOT, '.no-node-bin') },
    encoding: 'utf8',
    timeout: 15000,
  });
  assert.equal(r.status, 1, `exit 1 without node (stdout: ${r.stdout})`);
  assert.match(r.stdout, /need Node\.js/);
  assert.match(r.stdout, /nodejs\.org/);
  assert.ok(emptyBin, 'placeholder keeps the env explicit');
});

test('BEG-2: the share pack generates .sh/.command/.desktop launchers too, executable for the ZIP', () => {
  const pack = read('tools/pack-windows.mjs');
  assert.match(pack, /START-EDITOR\.sh/, 'pack writes the sh launcher');
  assert.match(pack, /START-EDITOR\.command/, 'pack writes the macOS launcher');
  assert.match(pack, /START-EDITOR\.desktop/, 'pack writes the Linux desktop entry');
  assert.match(pack, /chmodSync\(join\(dir, 'START-EDITOR\.sh'\), 0o755\)/, 'exec bits set so the ZIP keeps them');
  assert.match(pack, /PORT=\$\{PORT:?-8080\}|PORT=\$\{PORT:-8080\}/, 'V1-studio-6: the packed sh honours a PORT override like the repo one');
  assert.match(pack, /127\.0\.0\.1:\$PORT\//, 'the packed sh opens the browser on the chosen port');
  assert.match(read('START-EDITOR.bat'), /if not defined PORT set PORT=8080/, 'the repo bat honours a preset PORT too');
  assert.match(pack, /JUMP_WORK/, 'the pack launchers keep work in Documents/JUMP-work like the bat');
});

test('BEG-2: the file:// notice names the three concrete ways in, not just npm start', () => {
  const html = read('index.html');
  assert.match(html, /JUMP\.html/, 'option 1: the one-file game to just play');
  assert.match(html, /START-EDITOR\.bat/, 'option 2: the double-click launchers (bat named)');
  assert.match(html, /START-EDITOR\.command/, 'option 2: macOS .command named');
  assert.match(html, /START-EDITOR\.sh/, 'option 2: Linux .sh named');
  assert.match(html, /npm start/, 'option 3: the terminal way for people who have the project');
  assert.match(html, /Ask whoever sent you the game|ask.*for the editors/i, 'and what to do with no dev build at all');
  assert.doesNotMatch(html.split('file-notice')[1].split('</div>')[0], /localhost:8080/, 'no hard-coded developer-only address');
});
