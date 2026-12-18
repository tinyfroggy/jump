// Door audit (B3 door fix, promoted from the Art Lab, 5b6c381): every closable door in the Works,
// checked on the tile grid with its closers shut (boss gates 'G' shut, shutters 'H' rock).
//   node tools/works/door-audit.mjs [--json]
// A closer is sound when, while shut, the room's main space cannot reach the door opening or any
// pocket behind it (no walking, dashing, grappling or hiding behind a closed door), the closer is
// flush under solid wall (no perch on top of a closed door), and, opened, the door is traversable.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MAPS, DOOR_TABLE } from '../../js/works/room-maps.js';
import { ROOMS } from '../../js/works/rooms.js';
import { guardCli } from './cli.mjs';
import { auditRoom } from './door-rules.mjs';

export { auditRoom };

// Every room in the game is audited, shipped or editor-made, on the main map or on a
// separate map of your own: a boss gate that does not seal is the same defect in any
// of them, so it cannot reach `npm run check` green (DEC-1 reversed in wave 2). The
// editor saves an unsealed gate as work in progress and warns about it (the author
// tool's warning and the room checklist); sharing and the strict checks refuse it.
export function auditAll(ids = Object.keys(MAPS)) {
  const rooms = [];
  for (const id of ids) {
    const def = ROOMS[id] || {};
    const r = auditRoom(id, MAPS[id], DOOR_TABLE[id] || []);
    if (r) rooms.push({ ...r, cond: def.cond || null });
  }
  return rooms;
}

// Real paths on both sides (like tools/check.mjs): a symlink or a path needing
// URL encoding (spaces, #, %) must still run the audit, never exit 0 silently (D3-1).
const isMain = (() => {
  try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); }
  catch { return false; }
})();
if (isMain) {
  guardCli('door-audit', fileURLToPath(new URL('../..', import.meta.url)));
  // Unknown flags/positionals are a usage error, not a silent full audit (D6-3).
  for (const a of process.argv.slice(2)) {
    if (a === '--json') continue;
    console.error(`door-audit: unknown option "${a}" (usage: door-audit [--json])`);
    process.exit(2);
  }
  const rooms = auditAll();
  if (process.argv.includes('--json')) console.log(JSON.stringify(rooms, null, 2));
  else for (const r of rooms) { console.log(`${r.id}:`); for (const c of r.checks) console.log(`  ${c}`); for (const i of r.issues) console.log(`  ISSUE ${i.door}: ${i.what}${i.cells ? ' ' + JSON.stringify(i.cells) : ''}`); }
  process.exitCode = rooms.some(r => r.issues.length) ? 1 : 0;
}
