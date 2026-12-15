// The moves an editor-made boss can use (editor/bosses/), and the numbers that belong to each.
// Pure data, no game code: the boss fight runner (./boss-fight.js), the Boss editor and the data
// checks (tools/works/custom-apply.mjs) all read this one catalogue, so the editor can only offer
// moves the game can really run.
//
// Each move maps to attack code the shipped bosses and foes already use:
//   shoot   aimed orbs, one by one (the Eye sentry and the Examiner's volley: fireHostile aimed)
//   fan     aimed orbs in a spread (the same aimed shot, fanned like the Examiner's orb ring angles)
//   ring    orbs bursting out all around (the Examiner's phase-3 ring)
//   rain    orbs falling from above (the Registrar's curtain, as falling orbs)
//   charge  wind up, then charge (the Piston charger)
//   slam    leap onto the hero and slam down (the Examiner's dive / the Counterweight's crush)
//   hunt    chase the hero (the Tracker's pursuit speeds)
//   wait    stand still (every boss rests between attacks)
//
// `n` is the move's count or seconds, when it has one; `wait` in the saved data is the pause after
// the move, in seconds (the field name in js/works/custom/custom.js / custom-apply.mjs).

export const BOSS_MOVES = {
  wait: { label: 'Wait', plain: 'Stand still and rest.', nLabel: 'Seconds', min: 0.5, max: 4, step: 0.5, def: 1, integer: false, pause: 0.4 },
  shoot: { label: 'Shoot orbs at you', plain: 'Fires orbs at you, one by one.', nLabel: 'Orbs', min: 1, max: 6, step: 1, def: 3, integer: true, pause: 0.6 },
  fan: { label: 'Shoot a fan of orbs', plain: 'Fires orbs in a spread at you.', nLabel: 'Orbs', min: 1, max: 5, step: 1, def: 3, integer: true, pause: 0.6 },
  ring: { label: 'Shoot a ring of orbs', plain: 'Orbs burst out all around the boss.', nLabel: 'Orbs', min: 4, max: 10, step: 1, def: 6, integer: true, pause: 0.8 },
  rain: { label: 'Rain orbs from above', plain: 'Orbs fall from the sky over you. Move!', nLabel: 'Orbs', min: 2, max: 8, step: 1, def: 4, integer: true, pause: 0.5 },
  charge: { label: 'Charge across the room', plain: 'Warns you, then charges at you.', nLabel: null, pause: 0.8 },
  slam: { label: 'Jump and slam down', plain: 'Leaps onto where you stand and slams the floor.', nLabel: null, pause: 0.8 },
  hunt: { label: 'Hunt you down', plain: 'Chases you for a few seconds.', nLabel: 'Seconds', min: 1, max: 4, step: 0.5, def: 2, integer: false, pause: 0.5 },
};

export const BOSS_MOVE_IDS = Object.keys(BOSS_MOVES);

// Sane-number limits for a boss's fight plan (enforced by tools/works/custom-apply.mjs).
export const BOSS_FIGHT_LIMITS = { maxPhases: 3, maxMoves: 12, maxPause: 3, minFrom: 0.05, maxFrom: 0.95 };

// One move, with its usual numbers filled in (a fresh, valid object every time).
export function makeMove(id) {
  // Own-property lookup only (see sanitizeFight): prototype names are not catalogue moves.
  const known = Object.hasOwn(BOSS_MOVES, id);
  const spec = known ? BOSS_MOVES[id] : BOSS_MOVES.wait;
  const m = { move: known ? id : 'wait' };
  if (spec.nLabel) m.n = spec.def;
  if (spec.pause) m.wait = spec.pause;
  return m;
}

// The starter plan a new boss (or a boss with no fight yet) begins with.
export function starterFight() {
  return { phases: [{ from: 1, moves: [makeMove('shoot'), makeMove('charge'), makeMove('wait')] }] };
}
