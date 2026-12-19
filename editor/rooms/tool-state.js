// JUMP room editor: which tool is active, and who wins a press on a door —
// the pure tool-state decisions (no DOM, no editor state), so they can be
// tested without a browser (tests/editor/tool-state.test.mjs).
//
// Two beginner traps live here (V7BEGIN-3 / V7BEGIN-4):
// - The Select tool and a paste ghost used to survive a room switch, so the
//   next drag that looked like painting silently became a selection (or
//   dropped a paste). Switching rooms ends the paste and goes back to the
//   tool the user last painted with; picking a brush likewise leaves Select
//   (rooms.js applies these decisions).
// - A door's drawn frame is two tiles wide (the wall tile plus the tile just
//   inside), and the whole frame used to grab the door, so a paint stroke
//   could not START on the inside tile — the tile a beginner raising a floor
//   up to the wall aims at first. With a paint tool active only the wall
//   tile (the door's own marker) and its handles/x grab the door; a press on
//   the inside tile paints. The grab cursor and footer hint stay on the
//   marker, so door dragging remains discoverable.

// The tools that put tiles down. Select/pick/pan are ways of looking at or
// choosing tiles, not painting them.
export const PAINT_TOOLS = new Set(['pencil', 'rect', 'box', 'line', 'fill']);
export const isPaintTool = tool => PAINT_TOOLS.has(tool);

// The tool to be on after switching rooms. A paste in progress ends (the
// clipboard itself carries over — Ctrl+V in the new room pastes it again),
// and Select ends too: both go back to the last painting tool, or Pencil
// when the user has not painted yet this visit. Any other tool (a paint
// tool, pick, pan) stays as it is.
export function toolOnRoomChange({ tool, pasting = false, lastPaintTool = 'pencil' } = {}) {
  const paint = isPaintTool(lastPaintTool) ? lastPaintTool : 'pencil';
  if (pasting || tool === 'select') return paint;
  return PAINT_TOOLS.has(tool) || tool === 'pick' || tool === 'pan' ? tool : paint;
}

// Does a press on a door grab the door (true) or fall through to painting
// (false)? `type` is the doorHitAt hit kind ('x' | 'a' | 'b' | 'body'),
// `onMarker` says the press is on the door's wall tile itself.
export function doorPressGrabsDoor({ type, onMarker = false, tool } = {}) {
  if (type === 'x' || type === 'a' || type === 'b') return true; // the door's own controls, always
  if (type !== 'body') return false;
  // The frame's body: with a paint tool, only the wall tile grabs the door —
  // the tile just inside the frame is a tile like any other and paints.
  if (isPaintTool(tool) && !onMarker) return false;
  return true;
}
