// CLI for the playability rules: reads { rooms: [{ id, lines, doors }] } as JSON
// on stdin, prints the warnings as a JSON array on stdout. The map author runs
// this as a child process (author-works.mjs --check/--strict) so the builder
// itself never imports js/works/room-maps.js — the file it writes must stay
// rebuildable with a broken maps file beside it (tests/editor/author-imports
// .test.mjs walks the builder's import graph). The child's own stderr (Node's
// module warnings, with absolute paths) never reaches the author's output.
import { playabilityWarnings } from './share-rules.mjs';

let text = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) text += chunk;
const { rooms } = JSON.parse(text);
process.stdout.write(JSON.stringify(playabilityWarnings(rooms)));
