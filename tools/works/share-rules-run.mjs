// CLI for the playability rules: reads { rooms: [{ id, lines, doors }] } as JSON
// on stdin, prints the warnings as a JSON array on stdout. The map author runs
// this as a child process (author-works.mjs --check/--strict) so the builder
// itself never imports js/works/room-maps.js — the file it writes must stay
// rebuildable with a broken maps file beside it (tests/editor/author-imports
// .test.mjs walks the builder's import graph). The child's own stderr (Node's
// module warnings, with absolute paths) never reaches the author's output.
import { playabilityWarnings } from './share-rules.mjs';

// V7-persistence-5: this child must never outlive the builder that spawned it.
// The builder runs under caps (the dev server stops it at 150 s), and a stopped
// builder cannot kill a child it spawned synchronously. So the child watches
// itself: if its parent vanishes (a different ppid — on Windows the 120 s cap
// below is the bound), or the cap passes, it exits between rooms. Rooms are
// judged one at a time with a yield between them so the watchdogs can fire;
// a room's own simulation is one synchronous burst (well under a second).
const PARENT_PID = process.ppid;
const CAP_MS = 120000; // == the author's child timeout (author-works.mjs)
const gone = () => { if (process.ppid !== PARENT_PID) process.exit(0); };
const watch = setInterval(gone, 200);
const cap = setTimeout(() => process.exit(0), CAP_MS);

let text = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) text += chunk;
const { rooms } = JSON.parse(text);
const out = [];
for (const room of rooms || []) {
  gone();
  out.push(...playabilityWarnings([room]));
  await new Promise(r => setImmediate(r));
}
clearInterval(watch);
clearTimeout(cap);
process.stdout.write(JSON.stringify(out));
