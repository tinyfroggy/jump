// R-DEVX-10 (editor half): the editors' server-off messages name the real default port 8080
// (tools/serve.mjs uses 8080 when PORT is not set), never the stale 8081.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const srcOf = rel => readFileSync(join(ROOT, rel), 'utf8');

test('R-DEVX-10: editor server-off messages name the real default port 8080 and never 8081', () => {
  for (const rel of ['editor/shared/common.js', 'editor/bosses/bosses.js']) {
    const src = srcOf(rel);
    assert.doesNotMatch(src, /8081/, `${rel} has no stale 8081`);
    assert.match(src, /PORT=8080 node tools\/serve\.mjs/, `${rel} names the default 8080`);
  }
  assert.match(srcOf('tools/serve.mjs'), /if \(raw == null \|\| raw === ''\) return 8080;/, 'tools/serve.mjs default matches 8080');
});
