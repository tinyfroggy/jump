// The Unending Works: modules. Found in the world, equipped only at a rest, capacity 3 (the sum of
// the equipped costs), no duplicates. Order of MODULE_IDS = icon order in wk_mod_icons.
export const CAPACITY = 3;

export const MODULES = {
  ring:   { name: 'Ringing Guard', room: 'A6', cost: 1, icon: 0,
    text: 'Deflections ring out: incoming shots show their deflect window and a parry flashes the room.' },
  sense:  { name: 'Survey Lens', room: 'A8', cost: 1, icon: 1,
    text: 'The map marks every exit you have seen but not yet walked through.' },
  gunjam: { name: 'Jamming Rounds', room: 'B3', cost: 2, icon: 2,
    text: 'Gun hits stagger what they strike for a moment.' },
  edge:   { name: 'Broken Edge', room: 'B7', cost: 2, icon: 3,
    text: 'Sword hits stagger what they strike for longer.' },
  plate:  { name: 'Ledger Plate', room: 'C4', cost: 3, icon: 4,
    text: 'Absorbs the first combat hit after each rest. Hazards are never absorbed.' },
  haste:  { name: 'Recoil Governor', room: 'C6', cost: 2, icon: 5,
    text: 'Each deflection makes your guns ready sooner.' },
};
export const MODULE_IDS = Object.keys(MODULES);

export const MODULE_TUNING = {
  gunStagger: 0.55,   // s of stun added by a gun hit (gunjam)
  swordStagger: 0.8,  // s of stun added by a sword hit (edge)
  hasteCut: 0.6,      // s taken off every gun cooldown per deflection (haste)
  ringRadius: 70,     // px: incoming deflectable shots inside this show a window ring (ring)
};

// Own-property lookups only (S5-6): '__proto__'/'constructor' are inherited values with
// no cost, and must never read as a module (an undefined cost would make the sum NaN).
export const loadoutCost = list => list.reduce((s, id) => s + (Object.hasOwn(MODULES, id) ? MODULES[id].cost : 0), 0);

// Returns { ok, reason } for equipping `id` on top of `equipped`.
export function canEquip(equipped, id, owned) {
  if (!Object.hasOwn(MODULES, id)) return { ok: false, reason: 'Unknown module' };
  if (!owned.includes(id)) return { ok: false, reason: 'Not found yet' };
  if (equipped.includes(id)) return { ok: false, reason: 'Already fitted' };
  const need = loadoutCost(equipped) + MODULES[id].cost;
  if (need > CAPACITY) return { ok: false, reason: `Needs ${MODULES[id].cost} capacity, ${CAPACITY - loadoutCost(equipped)} free` };
  return { ok: true, reason: '' };
}

// Survey Lens ('sense'): the exits the player has seen ('ROOM>TO', run.seenExits) that lead to a
// room never entered. Empty unless the module is fitted. The map screen draws these marks.
export function unexploredExits(run) {
  if (!run || !run.equipped.includes('sense')) return [];
  return [...run.seenExits].filter(k => !run.visited.has(k.slice(k.indexOf('>') + 1)));
}
