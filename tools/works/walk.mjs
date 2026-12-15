// Room check for designers: node tools/works/walk.mjs ROOM [ROOM...] | all
// Prints the room (doors marked with digits), then enters it in the real engine from every door
// and reports whether the entry spot is safe: standing still for one second does not hurt, fall
// into a hazard or leave the room.
import { fileURLToPath } from 'node:url';
import { makeSim } from '../../tests/support/harness.mjs';
import { ROOMS, ROOM_ORDER } from '../../js/works/rooms.js';
import { startWorks, devEnterRoom, parseRoom, entrySpawn } from '../../js/works/run.js';
import { guardCli } from './cli.mjs';

guardCli('walk', fileURLToPath(new URL('../..', import.meta.url)));
const ids = process.argv.slice(2).flatMap(a => (a === 'all' ? ROOM_ORDER : [a.toUpperCase()]));
if (!ids.length) { console.log('usage: node tools/works/walk.mjs A1 [B2 ...] | all'); process.exit(1); }
for (const id of ids) if (!ROOMS[id]) { console.error(`walk: unknown room ${id} (rooms: ${ROOM_ORDER.join(' ')})`); process.exit(1); }
let bad = 0;
for (const id of ids) {
  const info = parseRoom(id);
  const rows = ROOMS[id].map.map(l => l.split(''));
  info.doors.forEach((d, k) => {
    for (let t = d.a; t <= d.b; t++) {
      if (d.side === 'L' || d.side === 'R') rows[t][d.wall] = String(k);
      else rows[d.wall][t] = String(k);
    }
  });
  console.log(`\n== ${id} ${ROOMS[id].name}  ${info.cols}x${info.rows}`);
  if (!process.env.QUIET) console.log(rows.map(r => r.join('')).join('\n'));
  for (const [k, d] of info.doors.entries()) {
    const s = makeSim('flat');
    startWorks(s.world, 'new', { skipScene: true, noSave: true });
    const sp = entrySpawn(info, d.to);
    if (!sp) { console.log(`  door ${k} (${d.side} to ${d.to}): NO ENTRY SPOT`); bad++; continue; }
    devEnterRoom(s.world, id, d.to);
    const w = s.world, hp0 = w.works.hp, x0 = w.player.x, y0 = w.player.y;
    s.step(120);
    const moved = Math.hypot(w.player.x - x0, w.player.y - y0);
    const ok = w.works.roomId === id && w.works.hp === hp0 && moved < 24 && w.player.grounded;
    if (!ok) bad++;
    console.log(`  door ${k} (${d.side} to ${d.to}) rows/cols ${d.a}..${d.b}: entry ${Math.floor(sp.x / 16)},${Math.floor(sp.bottom / 16) - 1} ${ok ? 'ok' : `BAD room=${w.works.roomId} hp=${w.works.hp} moved=${moved | 0} grounded=${w.player.grounded}`}`);
  }
}
process.exit(bad ? 1 : 0);
