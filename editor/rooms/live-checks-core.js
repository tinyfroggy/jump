// JUMP room editor: live checks, pure logic (no DOM, so node tests can use it).
//
// The dev server's author tool reports problems as lines like
//   "A9: opening at 29,5 is not a door"
//   "A9: rock behind door R->A1 at 3,4"
// This module turns those lines into problems { raw, room, col, row, kind, detail }
// (col/row are null when the line names no tile). A line about one picture
// ("scenery A9 #2: ...") also carries picture { index, x, y }: its place in the
// room's list and, when the line has them, its PIXEL position. Rewrites the common ones into
// short plain English, and groups them for the canvas marks, the world map and
// the status chip. The editor that draws them is editor/rooms/live-checks.js.

const ROOM_AT_START = /^([ABC]\d{1,2}):\s*(.+)$/;
const SCENERY_AT_START = /^scenery\s+([ABC]\d{1,2})\b(?:\s+#(\d+))?:\s*(.+)$/;
const DOOR_AT_START = /^door\s+([ABC]\d{1,2})-([ABC]\d{1,2}):\s*(.+)$/;
const COORD = /\bat\s+'?(-?\d+),(-?\d+)'?/;

// The friendly-wording table, checked in order against the part of a line after
// its room prefix. `id` is the problem kind; `text` gets the regex match and
// the parsed problem. Keep each text short and plain: it is shown to people
// who have never seen the build log.
const RULES = [
  { id: 'opening-not-door', match: /opening at .* is not a door/, text: () => 'There is a gap in the wall here, but it is not a door. Fill it with rock, or add a door here.' },
  { id: 'rock-behind-door', match: /rock behind door/, text: () => 'Rock is right behind a door. Clear the space just inside the door so the player can step through.' },
  // The author's own buried-door line (checkDoorLandings, V8-RM-3): the floor covers the
  // door, so the remedy is clearing the tiles in front of it — never "add a ledge" (the
  // ledge tile is the border rock of the floor that buries it). parseProblems dedupes this
  // against the reach/fairness pair below: one fault, one warning.
  { id: 'door-floor', match: /covered by the floor/, text: () => 'The floor covers this door, so the hero has nowhere to land inside. Clear the tiles in front of it, or move the door.' },
  // Reach and entry fairness both report a door buried under a raised floor (V7-rooms-3),
  // in near-identical words; both lines land here, and parseProblems keeps only the first.
  { id: 'door-buried', match: /no (?:spot to arrive on|arrival spot) from the door from (\S+)/, text: (m, p) => `The floor covers the door from ${m[1]}, so the hero has nowhere to land inside ${p.room || 'the room'}. Clear the tiles in front of the door, or move the door.` },
  // A door landing on slag/spikes just inside (V9-PER-1): not a drop — the floor tile is
  // a hazard that throws the hero back, so the remedy is painting over the hazard tile
  // the author names, never adding a ledge below the opening (already border rock there).
  { id: 'door-hazard', match: /lands on (slag|spikes)/, text: (m, p) => `This door lands on ${m[1]} just inside it${p.col != null ? ` at ${p.col},${p.row}` : ''}, so there is nowhere safe to land there and the hero cannot walk back through. Paint rock or air over the ${m[1]} there, or move the door.` },
  // A side door with no landing just inside (V7BEGIN-1): the hero falls past the opening
  // and cannot walk back through, which the game's door-crossing check refuses.
  { id: 'door-drop', match: /opens over a drop/, text: () => 'This door opens over a drop: there is nothing to land on just inside it, so the hero falls past and cannot walk back through. Add a ledge under the door (rock or a plank just inside it), or move the door down.' },
  { id: 'outside-cells', match: /non-rock outside its cells/, text: () => 'This tile is outside the room\'s shape. Paint it rock.' },
  { id: 'unknown-tile', match: /unknown tile '(.?)'/, text: m => `Tile '${m[1]}' cannot be used in a room. Paint something else here.` },
  { id: 'foe-not-on-air', match: /is not on air/, text: () => 'An enemy is sitting on a solid tile. Enemies need an air tile.' },
  { id: 'wrong-size', match: /the map must be (\d+) x (\d+) tiles/, text: m => `This room has the wrong size. It should be ${m[1]} x ${m[2]} tiles.` },
  { id: 'spawn', match: /wake spawn P belongs|spawn P must be/, text: () => 'The start marker (P) belongs only in room A1, or in your own map\'s start room. There should be exactly one, in A1 or in that start room.' },
  { id: 'missing-drawing', match: /no drawing called '([^']+)'/, text: m => `The drawing '${m[1]}' is missing. Draw it in the Art editor, or remove the thing that uses it.` },
  { id: 'missing-block', match: /no block called '([^']+)'/, text: m => `The block '${m[1]}' is missing. Draw it in the Art editor, or remove this block.` },
  { id: 'block-outside', match: /outside the room at/, text: () => 'This block is outside the room. Move it inside the room, or remove it.' },
  { id: 'picture-layer', match: /layer must be sky, back or front/, text: () => 'A picture is on a broken layer. Put it on sky, back or front.' },
  { id: 'picture-position', match: /needs a position/, text: () => 'A picture has no place in the room. Move it inside the room.' },
  { id: 'picture-sliver', match: /shows at most \d+ px/, text: () => 'A picture shows only a sliver on screen, so it is as good as lost. Click to find it, then Bring in to show it properly.' },
  { id: 'picture-outside', match: /the picture at .* is outside the room/, text: () => 'A picture is outside the room, so nobody will see it. Click to find it, then Bring in or delete it.' },
  { id: 'picture-unseen', match: /never shows on screen/, text: () => 'A picture never comes on screen at its depth. Click to find it, then Bring in or change its Depth.' },
  { id: 'unknown-room', match: /unknown room/, text: () => 'Something points to a room that does not exist. Remove it, or add that room.' },
  { id: 'id-taken', match: /a shipped room already has this id/, text: () => 'A shipped room already uses this id. Pick a different id for the new room.' },
  { id: 'bad-override', match: /an override needs a shipped room/, text: () => 'This change is for a room that is not in the game. Remove it, or turn it into a new room.' },
  { id: 'bad-room-id', match: /a new room id is/, text: () => 'This new room id does not look right. Use a letter A, B or C and a number, like A9.' },
  { id: 'enemy-size', match: /size must be 1 to 4/, text: () => 'A new enemy is the wrong size. Its size must be 1 to 4.' },
  { id: 'enemy-health', match: /health must be 1 to 999/, text: () => 'A new enemy has the wrong health. Its health must be 1 to 999.' },
  { id: 'block-behaviour', match: /unknown behaviour '([^']+)'/, text: m => `This block behaves like '${m[1]}', which is not a known behaviour. Pick rock, plank, spikes or another known kind.` },
  { id: 'bad-block', match: /not a block/, text: () => 'This block\'s settings are broken. Make the block again in the Art editor.' },
  { id: 'unknown-boss', match: /unknown boss '([^']*)'/, text: m => `'${m[1]}' is not one of the game's bosses. Pick the Counterweight, the Registrar or the Clerk in the room's Boss setting.` },
  { id: 'bad-reskin', match: /not a sprite or enemy name/, text: () => 'This reskin name does not look right. Use a game sprite or enemy name.' },
];

function ruleFor(detail) {
  for (const rule of RULES) {
    const m = rule.match.exec(detail);
    if (m) return { rule, m };
  }
  return null;
}

// One error line -> { raw, room, col, row, kind, detail }, or null for a blank
// line. `detail` is the line without its room prefix; `raw` keeps the line
// exactly as the build printed it.
export function parseProblem(line) {
  if (typeof line !== 'string') return null;
  const raw = line.trim();
  if (!raw) return null;
  let room = null, detail = raw, picture = null, m;
  if ((m = ROOM_AT_START.exec(raw))) { room = m[1]; detail = m[2]; }
  else if ((m = SCENERY_AT_START.exec(raw))) { room = m[1]; detail = m[3]; if (m[2]) picture = { index: +m[2] - 1, x: null, y: null }; }
  else if ((m = DOOR_AT_START.exec(raw))) { room = m[1]; detail = `door ${m[1]}-${m[2]}: ${m[3]}`; }
  // A picture's "at x,y" is in room pixels, never a tile to mark or centre on.
  if (picture) {
    const px = /\bat\s+(-?[\d.]+),(-?[\d.]+)/.exec(detail);
    if (px) { picture.x = +px[1]; picture.y = +px[2]; }
  }
  const at = picture ? null : COORD.exec(raw);
  const found = ruleFor(detail) || ruleFor(raw);
  return {
    raw,
    room,
    col: at ? +at[1] : null,
    row: at ? +at[2] : null,
    kind: found ? found.rule.id : 'other',
    detail,
    ...(picture ? { picture } : {}),
  };
}

// Error lines (as printed by the author tool) -> problems, in order.
export function parseProblems(lines) {
  const out = [];
  const seenFaults = new Set(); // precise fault keys (room|neighbour|side|kind|tile), plus generic buried keys
  const preciseNeighbours = new Set(); // room|neighbour with a precise (author) door fault kept
  const genericKept = new Map(); // room|neighbour|buried -> the kept generic problem in `out`
  for (const line of lines || []) {
    const p = parseProblem(line);
    if (!p) continue;
    if (p.kind === 'door-buried' || p.kind === 'door-floor' || p.kind === 'door-drop' || p.kind === 'door-hazard') {
      // Dedup on the fault, not the room pair (V9-RM-2): the reach check, the entry-
      // fairness check and the author's door-landing judge can all report the SAME door
      // ("no spot to arrive on…", "no arrival spot…", "covered by the floor…") — one
      // fault, one warning, the author's wording (V8-RM-3). But two different doors to
      // the same neighbour are two faults (buried on one side, a drop or slag landing on
      // the other), and the author lists both, so the editor must too: a precise line
      // keys on its door side, its fault kind and its remedy tile when it names one.
      // The reach/fairness lines name no side: they are generic reporters, kept once per
      // neighbour, and dropped when a precise fault for that neighbour already stands
      // (the author lines precede the child lines that report them again) — or removed
      // again if a precise line for that neighbour arrives after them.
      const family = p.kind === 'door-drop' ? 'drop' : p.kind === 'door-hazard' ? 'hazard' : 'buried';
      const m = /door (?:to|from) (\S+)/.exec(p.detail);
      const roomNb = `${p.room}|${m ? m[1] : ''}`;
      const side = /\((L|R)\)/.exec(p.detail)?.[1];
      if (side) {
        const key = `${roomNb}|${side}|${family}|${p.col != null ? `${p.col},${p.row}` : ''}`;
        if (seenFaults.has(key)) continue;
        seenFaults.add(key);
        const gk = `${roomNb}|buried`;
        if (genericKept.has(gk)) {
          const i = out.indexOf(genericKept.get(gk));
          if (i >= 0) out.splice(i, 1);
          genericKept.delete(gk);
        }
        preciseNeighbours.add(roomNb);
      } else {
        const gk = `${roomNb}|${family}`;
        if (seenFaults.has(gk) || preciseNeighbours.has(roomNb)) { seenFaults.add(gk); continue; }
        seenFaults.add(gk);
        genericKept.set(gk, p);
      }
    }
    out.push(p);
  }
  return out;
}

// Plain-English wording for one problem (a parsed problem, or a raw line).
// Lines with no table entry keep their build wording minus the room prefix.
export function friendlyMessage(problem) {
  const p = typeof problem === 'string' ? parseProblem(problem) : problem;
  if (!p) return '';
  const found = ruleFor(p.detail) || ruleFor(p.raw);
  if (found) return found.rule.text(found.m, p);
  const clean = p.detail.charAt(0).toUpperCase() + p.detail.slice(1);
  return clean.endsWith('.') ? clean : `${clean}.`;
}

// All problems in one room (their `room` is that room's id).
export const problemsForRoom = (problems, roomId) => (problems || []).filter(p => p.room === roomId);

// Problems to show as a banner on the room canvas: the current room's problems
// that name no tile, plus room-less problems (they are about the whole game). A
// picture with a position is marked on the canvas itself (its dashed ghost), so
// it needs no banner over the toolbar.
export function bannerProblems(problems, roomId) {
  return (problems || []).filter(p => p.col == null && (p.picture?.x ?? null) === null && (p.room === roomId || p.room == null));
}

// Tiles to mark on the room canvas: one entry per tile named by a problem in
// this room, with every problem that names it.
export function tileMarks(problems, roomId) {
  const byTile = new Map();
  for (const p of problemsForRoom(problems, roomId)) {
    if (p.col == null) continue;
    const key = `${p.col},${p.row}`;
    if (!byTile.has(key)) byTile.set(key, { col: p.col, row: p.row, problems: [] });
    byTile.get(key).problems.push(p);
  }
  return [...byTile.values()];
}

// Problem count per room id (room-less problems are counted for no room).
export function countByRoom(problems) {
  const out = {};
  for (const p of problems || []) if (p.room) out[p.room] = (out[p.room] || 0) + 1;
  return out;
}

// The status chip's short text for a finished check.
export const problemSummary = count => count <= 0
  ? '✓ No problems'
  : `⚠ ${count} problem${count === 1 ? '' : 's'}`;

// True when a failed result means "the check never ran" (no dev server, a
// failed send) rather than "the work has problems". Such a result must not be
// shown as a room problem.
const SERVER_PROBLEM = /dev server is not running|save failed|bad JSON|send JSON|loopback and same origin|too large/i;
export const isServerProblem = lines => (lines || []).some(l => typeof l === 'string' && SERVER_PROBLEM.test(l));

// A stable fingerprint of the editor sections about to be checked, with object
// keys sorted so key order alone never looks like a change. Two runs of the
// live check fingerprint their input and skip the server when it is unchanged.
function stable(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
}
export const fingerprint = sections => stable(sections || {});
