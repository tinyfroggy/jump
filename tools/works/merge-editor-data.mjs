// Add someone's editor work to the editor data in this copy, without a browser: the same safe merge
// as Room editor › Import › "Add it to my work" (editor/shared/merge.js), for agents and for git conflicts.
//
//   node tools/works/merge-editor-data.mjs <work>                  add <work> on top of this copy's data
//   node tools/works/merge-editor-data.mjs <work> --prefer-added   rooms changed on both sides: take <work>'s
//   node tools/works/merge-editor-data.mjs <work> --dry-run        only report what would happen
//
// <work> is any of: a custom-data.js (for example `git show my-branch:js/works/custom-data.js > ../mine.js`),
// a my-work.json from Documents\JUMP-work, or an editor export (jump-editor-data.json).
//
// The data already in js/works/custom-data.js is the base and is never lost. New things from <work>
// are added. A clashing drawing name, enemy digit or new room id from <work> is renamed, and
// everything that refers to it follows. A room changed on both sides keeps the base version unless
// --prefer-added (listed either way). Then tools/works/author-works.mjs checks the result and
// regenerates js/works/room-maps.js. If the check fails, both files are put back as they were, and
// the exit code is 1.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeWork } from '../../editor/shared/merge.js';
import { RECTS } from '../../js/works/world/layout.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = join(ROOT, 'js/works/custom-data.js'), MAPS = join(ROOT, 'js/works/room-maps.js');
// The exact layout tools/serve.mjs writes, so the editors and this tool produce identical files.
const HEAD = '// The developer editors\' data (editor/). Written by the dev server (tools/serve.mjs, POST /__dev/custom)\n' +
  '// as plain JSON after `export default`; edit with the editors, not by hand. Empty = the shipped game.\n';
const KEYS = ['version', 'rooms', 'overrides', 'doors', 'foes', 'sprites', 'scenery', 'blocks', 'reskins'];

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
if (!file || args.includes('--help')) {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
  process.exit(file ? 0 : 2);
}
const parse = text => {
  const t = text.trim();
  if (t.startsWith('{')) return JSON.parse(t);
  const at = t.indexOf('export default');
  if (at < 0) throw new Error('neither JSON nor a custom-data.js');
  return JSON.parse(t.slice(t.indexOf('{', at), t.lastIndexOf('}') + 1));
};

const beforeData = readFileSync(DATA, 'utf8'), beforeMaps = readFileSync(MAPS, 'utf8');
const base = parse(beforeData);
let added;
try { added = parse(readFileSync(file, 'utf8')); } catch (e) { console.error(`Cannot read ${file}: ${e.message}`); process.exit(2); }

const shipped = Object.keys(RECTS).filter(id => !(base.rooms || {})[id]);
const m = mergeWork(base, added, { shipped, takeTheirs: args.includes('--prefer-added') });
for (const n of m.notes) console.log(`- ${n}`);
if (m.conflicts.length) console.log(`Rooms changed on both sides (${args.includes('--prefer-added') ? 'took the added work' : 'kept the base'}): ${m.conflicts.join(', ')}`);
if (args.includes('--dry-run')) { console.log('Dry run: nothing written.'); process.exit(0); }

const full = { version: 1, rooms: {}, overrides: {}, doors: [], foes: {}, sprites: {}, scenery: {}, blocks: {}, reskins: {} };
for (const k of KEYS) if (k in m.data) full[k] = m.data[k];
writeFileSync(DATA, `${HEAD}export default ${JSON.stringify(full, null, 1)};\n`);
try {
  execFileSync(process.execPath, [join(ROOT, 'tools/works/author-works.mjs')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
} catch (e) {
  writeFileSync(DATA, beforeData); writeFileSync(MAPS, beforeMaps);
  console.error(String(e.stderr || e.message).trim());
  console.error('The combined work does not pass the checks, so nothing was changed.');
  process.exit(1);
}
console.log('Merged and checked: js/works/custom-data.js and js/works/room-maps.js are updated. Commit both together.');
