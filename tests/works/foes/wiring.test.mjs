// DEVX-12: one enemy wiring check. Every foe kind must be registered in every place the
// enemies are wired (actor file + index import, foe registry, roles, editor FOE_KINDS/GLYPHS,
// custom-apply lists, AUTHORED room placements where applicable). A missing registration fails
// here with one line naming the file and line to add. See .agents/skills/jump-enemy-art/references/wiring.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOE_OF, BASE_OF, AIR_FOES } from '../../../js/works/foes/roles.js';
import { GAME_FOE_GLYPHS } from '../../../js/works/foes/glyphs.js';
import { EXTRA } from '../../../js/works/foes/extra.js';
import { enemyKindDef } from '../../../js/entities/enemy.js';
import { FOE_KINDS, GLYPHS } from '../../../editor/shared/common.js';
import { AIR_BODIES, GROUND_BODIES, allowedGlyphs } from '../../../tools/works/custom-apply.mjs';
const MAP_GLYPHS = allowedGlyphs();

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const read = f => readFileSync(join(ROOT, f), 'utf8');
const walk = (dir, out = []) => {
  for (const name of readdirSync(join(ROOT, dir)).sort()) {
    const rel = `${dir}/${name}`;
    statSync(join(ROOT, rel)).isDirectory() ? walk(rel, out) : out.push(rel);
  }
  return out;
};
const lineOf = (source, needle) => {
  const i = source.split('\n').findIndex(l => l.includes(needle));
  return i < 0 ? '?' : i + 1;
};
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

// Dev-preview foes live in the Foe Lab / Bestiary only, under a glyph no real map uses, so the
// room-facing registrations (FOE_OF/GLYPHS/BASE_GLYPHS/bodies/AUTHORED) do not apply to them.
// None now: the Revenant, the Crucible Knight and the Oculist are room pieces (js/works/foes/glyphs.js).
const PREVIEW_FOES = new Set([]);
// The Foe Lab's foes are room pieces with a module of their own (js/works/foes/<stem>.js holds their
// tuning and registers them), not "extra" foes built in roles.js: no EXTRA tuning, no EXTRA_KINDS, and
// their look is drawn by their module, so they are not on the redraw list (FOE_KINDS).
const OWN_MODULE_FOES = new Set(['wk_oculist', 'wk_crucible', 'wk_revenant']);

const actorsDir = 'js/works/art/actors';
const actorFiles = walk(actorsDir).filter(f => f.endsWith('.js') && f !== `${actorsDir}/index.js`);
const actorSource = new Map(actorFiles.map(f => [f, read(f)]));
const actorIndex = read(`${actorsDir}/index.js`);
const actorImportLine = lineOf(actorIndex, "import './");
const foesFiles = walk('js/works/foes').filter(f => f.endsWith('.js'));
const foesSource = new Map(foesFiles.map(f => [f, read(f)]));
const rolesSource = read('js/works/foes/roles.js');
const glyphsSource = read('js/works/foes/glyphs.js'); // FOE_OF and AIR_FOES live here (roles.js re-exports them)
const extraTuningSource = read('js/chapter/extra-tuning.js');
const commonSource = read('editor/shared/common.js');
const customApplySource = read('tools/works/custom-apply.mjs');
const authorWorksSource = read('tools/works/author-works.mjs');
const hitboxesSource = read('js/entities/hitboxes.js');
const poseFiles = new Map([...walk('js/works/art'), ...walk('js/works/b3')]
  .filter(f => f.endsWith('.js')).map(f => [f, read(f)]));
const bossFiles = walk('js/works/bosses').filter(f => f.endsWith('.js'));
const bossSource = new Map(bossFiles.map(f => [f, read(f)]));

// All the kinds the repository knows about, from every table that should agree.
const kinds = new Set();
for (const [ch, kind] of Object.entries(FOE_OF)) if (!/^[0-9]$/.test(ch) && !kind.startsWith('wk_custom')) kinds.add(kind);
for (const kind of Object.keys(FOE_KINDS)) kinds.add(kind);
for (const kind of Object.keys(BASE_OF)) kinds.add(kind);
for (const key of Object.keys(EXTRA)) kinds.add(`wk_${key}`);
for (const src of actorSource.values()) {
  for (const m of src.matchAll(/\bFOES\.(wk_[a-z0-9_]+)\b|\bFOES\[['"](wk_[a-z0-9_]+)['"]\]/g)) {
    const kind = m[1] || m[2];
    if (!PREVIEW_FOES.has(kind)) kinds.add(kind);
  }
}
for (const src of foesSource.values()) {
  for (const m of src.matchAll(/registerEnemyKind\(\s*['"](wk_[a-z0-9_]+)['"]/g)) {
    if (!PREVIEW_FOES.has(m[1])) kinds.add(m[1]);
  }
}

function actorFileFor(kind) {
  const re = new RegExp(`\\bFOES\\.${kind}\\b|\\bFOES\\[['"]${kind}['"]\\]`);
  for (const [file, src] of actorSource) if (re.test(src)) return file;
  return null;
}
function registeredIn(kind) {
  const re = new RegExp(`registerEnemyKind\\(\\s*['"]${kind}['"]`);
  for (const [file, src] of foesSource) if (re.test(src)) return file;
  return null;
}
function checkActorWiring(kind, problems) {
  const stem = kind.replace(/^wk_/, '');
  const file = actorFileFor(kind);
  if (file) {
    const rel = file.slice(actorsDir.length + 1);
    if (!actorIndex.includes(`'./${rel}'`)) {
      problems.push(`${kind}: import: add \`import './${rel}';\` to ${actorsDir}/index.js:${actorImportLine}`);
    }
  } else if (kind === 'wk_eye') {
    // The Lookout is protected B3 art (js/works/b3/b3.js, b3/README.md), not an actor module.
    const b3 = read('js/works/b3/b3.js');
    if (!/\bwk_eye\b/.test(b3)) problems.push(`${kind}: actor art: add wk_eye to js/works/b3/b3.js:${lineOf(b3, 'wk_eye')}`);
  } else {
    problems.push(`${kind}: actor file: add ${actorsDir}/${stem}.js defining \`FOES.${kind} = ...\`, then import it in ${actorsDir}/index.js:${actorImportLine}`);
  }
  if (!has(BASE_OF, kind) && !registeredIn(kind)) {
    problems.push(`${kind}: foes registry: add \`registerEnemyKind('${kind}', { ... })\` to js/works/foes/${stem}.js (or its BASE entry in js/works/foes/roles.js:${lineOf(rolesSource, 'const BASE =')})`);
  }
}

const problems = [];
for (const kind of [...kinds].sort()) {
  const stem = kind.replace(/^wk_/, '');
  const entries = Object.entries(FOE_OF).filter(([ch, k]) => GAME_FOE_GLYPHS.includes(ch) && k === kind);
  const glyph = entries.length === 1 ? entries[0][0] : null;

  checkActorWiring(kind, problems);
  if (entries.length === 0) {
    problems.push(`${kind}: roles: add \`<letter>: '${kind}'\` to FOE_OF in js/works/foes/glyphs.js:${lineOf(glyphsSource, 'export const FOE_OF')} (plus EXTRA_KINDS for an extra foe, or BASE for a base foe)`);
  } else if (entries.length > 1) {
    problems.push(`${kind}: roles: FOE_OF has more than one glyph (${entries.map(([ch]) => ch).join(', ')}) in js/works/foes/glyphs.js:${lineOf(glyphsSource, 'export const FOE_OF')}`);
  }

  const extra = !has(BASE_OF, kind) && !OWN_MODULE_FOES.has(kind);
  if (extra) {
    if (!has(EXTRA, stem)) {
      problems.push(`${kind}: tuning: add \`${stem}: { w, h, hp, ... }\` to EXTRA in js/chapter/extra-tuning.js:${lineOf(extraTuningSource, 'export const EXTRA')}`);
    }
    const extraRe = new RegExp(`const EXTRA_KINDS = new Set\\(\\[[^\\]]*'${kind}'`);
    if (!extraRe.test(rolesSource)) {
      problems.push(`${kind}: roles: add '${kind}' to EXTRA_KINDS in js/works/foes/roles.js:${lineOf(rolesSource, 'const EXTRA_KINDS')}`);
    }
  }

  if (!has(FOE_KINDS, kind) && !OWN_MODULE_FOES.has(kind)) {
    problems.push(`${kind}: editor list: add \`${kind}: '<Display Name>'\` to FOE_KINDS in editor/shared/common.js:${lineOf(commonSource, 'export const FOE_KINDS')}`);
  }
  if (!glyph) continue;

  const g = GLYPHS[glyph];
  const glyphLine = lineOf(commonSource, 'export const GLYPHS');
  if (!g) {
    problems.push(`${kind}: editor glyph: add \`${glyph}: { name: '...', group: 'foe', sprite: '${kind}', ... }\` to GLYPHS in editor/shared/common.js:${glyphLine}`);
  } else {
    if (g.group !== 'foe') problems.push(`${kind}: editor glyph: GLYPHS['${glyph}'].group must be 'foe' in editor/shared/common.js:${glyphLine}`);
    if (g.sprite !== undefined && g.sprite !== kind) {
      problems.push(`${kind}: editor glyph: GLYPHS['${glyph}'].sprite is '${g.sprite}', should be '${kind}' in editor/shared/common.js:${glyphLine}`);
    }
    if (!!g.air !== AIR_FOES.has(glyph)) {
      problems.push(`${kind}: roles air set: ${g.air ? "add" : "remove"} '${glyph}' ${g.air ? 'to' : 'from'} AIR_FOES in js/works/foes/glyphs.js:${lineOf(glyphsSource, 'export const AIR_FOES')} (matches GLYPHS['${glyph}'].air)`);
    }
  }

  // BASE_GLYPHS takes every game enemy glyph from js/works/foes/glyphs.js; the gate's own set is read.
  if (!MAP_GLYPHS.has(glyph)) {
    problems.push(`${kind}: custom-apply: add '${glyph}' to BASE_GLYPHS in tools/works/custom-apply.mjs:${lineOf(customApplySource, 'const BASE_GLYPHS')}`);
  }
  const def = enemyKindDef(kind);
  // A body bigger than one tile in EITHER dimension needs a check entry, including tall narrow
  // grounded foes (Crier 16x26, Choir 14x17) whose width alone would miss the old w > 16 test.
  if (def && (def.w > 16 || def.h > 16)) {
    const air = AIR_FOES.has(glyph);
    const bodies = air ? AIR_BODIES : GROUND_BODIES;
    const listName = air ? 'AIR_BODIES' : 'GROUND_BODIES';
    const body = bodies[glyph];
    if (!body || body[0] !== def.w || body[1] !== def.h) {
      problems.push(`${kind}: custom-apply: ${body ? 'fix' : 'add'} \`${glyph}: [${def.w}, ${def.h}]\` in ${listName} in tools/works/custom-apply.mjs:${lineOf(customApplySource, `const ${listName}`)}`);
    }
  }
}

// R-DEVX-9: every built-in foe and boss kind must also go through the shared hitbox pipeline:
// a pose provider registered with registerActorPose(kind, ...), a visualParts case in
// js/entities/hitboxes.js, and SHAPE_DATA generated by tools/works/art/fit-hitboxes.mjs. Without
// the provider a hurtbox query throws; without the case it silently falls back to the movement box.
const visualPartsSource = hitboxesSource.slice(
  hitboxesSource.indexOf('function visualParts('),
  hitboxesSource.indexOf('// ---- bosses'),
);
const shapeBlock = hitboxesSource.slice(
  hitboxesSource.indexOf('// ---- generated shape data'),
  hitboxesSource.indexOf('// ---- end shape data'),
);
const shapeSheets = new Map();
{
  let current = null;
  for (const line of shapeBlock.split('\n')) {
    const key = /^  "([^"]+)": \{$/.exec(line);
    if (key) { current = key[1]; shapeSheets.set(current, []); continue; }
    const state = /^    "([^"]+)": \[(.*)\],?$/.exec(line);
    if (state && current) shapeSheets.get(current).push([state[1], state[2]]);
  }
}
const poseProviders = new Set();
for (const src of poseFiles.values()) {
  for (const m of src.matchAll(/registerActorPose\(\s*['"]([^'"]+)['"]/g)) poseProviders.add(m[1]);
  for (const m of src.matchAll(/registerActorPose\(\s*`([^`]+)`/g)) poseProviders.add(m[1]);
}
const registeredBossKinds = new Set();
for (const src of bossSource.values()) {
  for (const m of src.matchAll(/registerEnemyKind\(\s*['"]([a-z0-9_]+)['"]/g)) registeredBossKinds.add(m[1]);
  for (const m of src.matchAll(/addPart\(\s*world\s*,\s*['"]([a-z0-9_]+)['"]/g)) registeredBossKinds.add(m[1]);
}
const combatKinds = new Set([...kinds, ...PREVIEW_FOES]);
for (const file of walk('js/works').filter(f => f.endsWith('.js'))) {
  for (const m of read(file).matchAll(/registerEnemyKind\(\s*['"](wk_[a-z0-9_]+)['"]/g)) combatKinds.add(m[1]);
}
function fnBody(source, name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) return '';
  const end = source.indexOf('\n}', start);
  return end < 0 ? source.slice(start) : source.slice(start, end + 2);
}
function poseKeysForCase(caseBody, kind) {
  const keys = new Set();
  if (/actorPose\(\s*e\.kind\b/.test(caseBody)) keys.add(kind);
  for (const m of caseBody.matchAll(/actorPose\(\s*['"]([^'"]+)['"]/g)) keys.add(m[1]);
  for (const name of new Set([...caseBody.matchAll(/\b(boss[A-Za-z]+)\s*\(/g)].map(m => m[1]))) {
    const body = fnBody(hitboxesSource, name);
    if (!body) continue;
    if (/actorPose\(\s*e\.kind\b/.test(body)) keys.add(kind);
    for (const m of body.matchAll(/actorPose\(\s*['"]([^'"]+)['"]/g)) keys.add(m[1]);
  }
  return [...keys];
}
function checkCombatWiring(kind, problems) {
  const caseRe = new RegExp(`case\\s+'${kind}'\\s*:`);
  const caseMatch = caseRe.exec(visualPartsSource);
  let caseBody = '';
  if (caseMatch) {
    const from = caseMatch.index;
    const rest = visualPartsSource.slice(from + caseMatch[0].length);
    const next = /\n\s*(?:case\s+|default\s*:)/.exec(rest);
    caseBody = visualPartsSource.slice(from, next ? from + caseMatch[0].length + next.index : undefined);
  } else {
    problems.push(`${kind}: hitboxes: add \`case '${kind}': return [part('<sheet>', f.state, f.frame, ...)];\` to visualParts in js/entities/hitboxes.js:${lineOf(hitboxesSource, 'function visualParts')} (and registerActorPose('${kind}', ...) in its actor/boss module)`);
  }
  if (caseMatch) {
    const keys = poseKeysForCase(caseBody, kind);
    if (!keys.length) {
      problems.push(`${kind}: pose provider: call actorPose('${kind}', e, world) (or the boss's shared pose helper) in its visualParts case in js/entities/hitboxes.js:${lineOf(hitboxesSource, `case '${kind}'`)}`);
    }
    for (const key of keys) {
      if (!poseProviders.has(key)) {
        problems.push(`${kind}: pose provider: add \`registerActorPose('${key}', (e, world) => ...)\` to its actor or boss module (same pose function the drawing calls)`);
      }
    }
  }
  const sheetId = kind.startsWith('wk_') ? kind : null;
  if (sheetId) {
    const states = shapeSheets.get(sheetId);
    if (!states || !states.some(([, frames]) => frames.includes('"'))) {
      problems.push(`${kind}: shape data: register the sheet and run \`node tools/works/art/fit-hitboxes.mjs\` so SHAPE_DATA in js/entities/hitboxes.js has '${sheetId}' (then \`--check\` must pass)`);
    }
  }
}
const combatProblems = [];
for (const kind of [...combatKinds].sort()) checkCombatWiring(kind, combatProblems);
for (const kind of [...registeredBossKinds].sort()) checkCombatWiring(kind, combatProblems);
// Every sheet id referenced by a visualParts case must have generated shape data.
for (const m of hitboxesSource.matchAll(/\bpart\(\s*'([^']+)'/g)) {
  if (!shapeSheets.has(m[1])) {
    combatProblems.push(`hitboxes: part('${m[1]}', ...) has no SHAPE_DATA entry; add its sheet and run \`node tools/works/art/fit-hitboxes.mjs\` (js/entities/hitboxes.js:${lineOf(hitboxesSource, `part('${m[1]}'`)})`);
  }
}

// Every AUTHORED room placement names a registered foe glyph.
const authoredBlock = /const AUTHORED = \{([\s\S]*?)\n\};/.exec(authorWorksSource)?.[1] ?? '';
const authoredLine = lineOf(authorWorksSource, 'const AUTHORED =');
for (const m of authoredBlock.matchAll(/\[\s*\d+\s*,\s*\d+\s*,\s*'([^']+)'\s*\]/g)) {
  const ch = m[1];
  const glyphs = Object.keys(GLYPHS).filter(k => GLYPHS[k].group === 'foe');
  if (!Object.values(FOE_OF).includes(FOE_OF[ch]) || !glyphs.includes(ch)) {
    problems.push(`AUTHORED: glyph '${ch}' in tools/works/author-works.mjs:${authoredLine} is not a registered foe (add it to FOE_OF/GLYPHS or fix the AUTHORED entry)`);
  }
}

// Dev-preview foes still need their actor module + index import + registry entry.
for (const kind of PREVIEW_FOES) {
  const stem = kind.replace(/^wk_/, '');
  checkActorWiring(kind, problems);
  if (!rolesSource.includes(`import './${stem}.js'`) && !rolesSource.includes(`from './${stem}.js'`)) {
    problems.push(`${kind}: roles: add the ./${stem}.js module to the imports in js/works/foes/roles.js so the preview foe registers`);
  }
}

test('every foe kind is wired everywhere an enemy must be registered (DEVX-12)', () => {
  assert.equal(problems.length, 0, `enemy wiring is incomplete:\n${problems.join('\n')}`);
});

test('every foe and boss kind has a pose provider, a visualParts case and fit-hitboxes shape data (R-DEVX-9)', () => {
  assert.equal(combatProblems.length, 0, `combat hitbox wiring is incomplete:\n${combatProblems.join('\n')}`);
});
