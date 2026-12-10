// Connectivity map of The First Trial, generated from js/chapter/rooms.js (DOORS, ROOMS) with
// graphviz: main path, secrets, the shortcut, weapon pickups and relics.
//   node tools/chapter/world-map.mjs [outDir]   -> world-map.dot / .svg / .png
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOMS, DOORS } from '../../js/chapter/rooms.js';

const OUT = resolve(process.argv[2] || 'reports/m3-first-trial/design');
mkdirSync(OUT, { recursive: true });
const WEAPON = { pistol: 'PISTOL', hook: 'HOOK', machinegun: 'MACHINE GUN', rpg: 'ROCKET', sniper: 'SNIPER' };
const RELIC = new Set(['s1', 's2', 's3']);
const ZONE_COLOR = {
  'The Gatehouse': '#e8d9b0', 'The Bellows Shafts': '#cfe0e8', 'The Forge Halls': '#f0c9a8',
  'The Slag Works': '#e8b8a8', 'The Crucible Spire': '#d8c8e8', 'The Examiner': '#ffb070', Secret: '#c8e8c0',
};
const label = (id, d) => {
  const lines = [`${id.toUpperCase()}  ${d.name}`];
  for (const w of (d.params && d.params.W) || []) lines.push(`+ ${WEAPON[w.weapon || w]}`);
  if (RELIC.has(id)) lines.push('+ relic');
  if (d.boss) lines.push('boss: THE EXAMINER');
  return lines.join('\\n');
};
let dot = 'digraph trial {\n  graph [rankdir=LR, bgcolor="white", fontname="Helvetica", nodesep=0.35, ranksep=0.45, label="The First Trial: room connectivity (generated from js/chapter/rooms.js)\\nsolid = main path   dashed green = secret (one-way drop in, side exit)   bold red = rocket shortcut (needs the early rocket from S2)", labelloc=t, fontsize=12];\n';
dot += '  node [shape=box, style="rounded,filled", fontname="Helvetica", fontsize=10];\n';
const zones = {};
for (const [id, d] of Object.entries(ROOMS)) (zones[d.zone] = zones[d.zone] || []).push(id);
for (const [zone, ids] of Object.entries(zones)) {
  if (zone === 'Secret') continue;
  dot += `  subgraph "cluster_${zone}" { label="${zone}"; fontsize=11; style="rounded"; color="#999999";\n`;
  for (const id of ids) dot += `    ${id} [label="${label(id, ROOMS[id])}", fillcolor="${ZONE_COLOR[zone]}"${ROOMS[id].boss ? ', penwidth=2' : ''}];\n`;
  dot += '  }\n';
}
for (const id of zones.Secret) dot += `  ${id} [label="${label(id, ROOMS[id])}", fillcolor="${ZONE_COLOR.Secret}", style="rounded,filled,dashed"];\n`;
dot += '  finish [label="EXIT\\n(chapter complete)", shape=oval, fillcolor="#ffffff"];\n  arena -> finish;\n';
for (const [a, b] of DOORS) {
  const [ra, ka] = a.split(':'), [rb, kb] = b.split(':');
  const secret = ROOMS[ra].secret || ROOMS[rb].secret;
  const shortcut = ra === 'r09' && ka === 'R0';
  const attrs = shortcut ? 'color="#c03030", penwidth=2.2, style=bold, label="rocket wall"'
    : secret ? `color="#3a9a3a", style=dashed${ka.startsWith('B') ? ', label="drop"' : ''}` : 'penwidth=1.4';
  dot += `  ${ra} -> ${rb} [${attrs}, fontsize=9, tooltip="${a} <-> ${b}"];\n`;
}
dot += '}\n';
writeFileSync(join(OUT, 'world-map.dot'), dot);
execFileSync('dot', ['-Tsvg', join(OUT, 'world-map.dot'), '-o', join(OUT, 'world-map.svg')]);
execFileSync('dot', ['-Tpng', '-Gdpi=130', join(OUT, 'world-map.dot'), '-o', join(OUT, 'world-map.png')]);
console.log(`wrote ${join(OUT, 'world-map.{dot,svg,png}')}`);
