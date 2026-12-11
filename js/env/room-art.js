// Per-room environmental storytelling (M4). Each room gets a story beat and one or two landmarks
// that the composer places on the best free spot ('floor' = widest free walkable top, 'wall' =
// largest clear back-wall area, 'ceiling' = longest ceiling). Purely decorative: landmarks sit on
// the back plane and are kept clear of gameplay objects like every other decoration. 'ground'
// machines (furnace, bellows) follow the machine rule: deep plane, ground floor only, and away from
// gameplay objects, so a lit furnace or a bellows wedge never reads as a hazard, crate or ramp.
export const ROOM_ART = {
  // The Gatehouse: where candidates arrive and are counted.
  r01: { story: 'The gate the candidates walked through. Banners of the foundry still hang.', landmarks: [{ key: 'pr_statue', on: 'floor', plane: 'deep' }, { key: 'pr_arch', on: 'wall', plane: 'deep' }] },
  r02: { story: 'A courtyard of bells that rang for every arrival. Tally marks cover the walls.', landmarks: [{ key: 'pr_tally', on: 'wall' }, { key: 'pr_tally', on: 'wall' }] },
  r03: { story: 'Ramparts where earlier candidates fell. Their helms lie where they dropped.', landmarks: [{ key: 'pr_helm', on: 'floor', plane: 'front' }, { key: 'pr_banner', on: 'ceiling' }] },
  s1: { story: 'Beneath the ramparts: a crypt of the ones who did not pass.', landmarks: [{ key: 'pr_candles', on: 'floor', plane: 'deep' }, { key: 'pr_statue', on: 'floor', plane: 'deep' }] },
  // The Bellows Shafts: the machine still breathes.
  r04: { story: 'The great bellows that fed the furnaces, still heaving on their own.', landmarks: [{ key: 'pr_bellows', on: 'floor', plane: 'deep', ground: true }, { key: 'pr_gear_l', on: 'wall', plane: 'deep' }] },
  r05: { story: 'A gallery of chains once used to haul ore up the shafts.', landmarks: [{ key: 'pr_cage', on: 'ceiling' }, { key: 'pr_gauge', on: 'wall', plane: 'deep' }] },
  r06: { story: 'Pressure lines and gauges, needles still twitching.', landmarks: [{ key: 'pr_pipe_valve', on: 'wall' }, { key: 'pr_gauge', on: 'wall', plane: 'deep' }] },
  // The Forge Halls: every weapon was made here.
  r07: { story: 'The forge floor: moulds, racks and the anvils where the weapons were struck.', landmarks: [{ key: 'pr_anvil', on: 'floor', plane: 'deep' }, { key: 'pr_rack', on: 'wall' }] },
  s2: { story: 'A storeroom forgotten when the forge went cold, one weapon left on its rack.', landmarks: [{ key: 'pr_rack', on: 'wall' }, { key: 'pr_mould', on: 'floor', plane: 'front' }] },
  r08: { story: 'Quench pools where hot iron hissed. Ingots stacked and never collected.', landmarks: [{ key: 'pr_ingots', on: 'floor', plane: 'front' }, { key: 'pr_crucible', on: 'ceiling' }] },
  r09: { story: 'The hall of anvils, where candidates were tested against the forge\'s guardians.', landmarks: [{ key: 'pr_anvil', on: 'floor', plane: 'deep' }, { key: 'pr_furnace', on: 'floor', plane: 'deep', ground: true }] },
  // The Slag Works: what failed was melted down.
  r10: { story: 'A vault of ash. Everything that failed the trial ended here.', landmarks: [{ key: 'pr_rubble_b', on: 'floor', plane: 'front' }, { key: 'pr_helm', on: 'floor', plane: 'front' }] },
  r11: { story: 'The kiln chimney, black with a century of smoke.', landmarks: [{ key: 'pr_smokestack', on: 'floor' }, { key: 'pr_cables', on: 'ceiling' }] },
  r12: { story: 'Sluices that carried the slag away, still running.', landmarks: [{ key: 'pr_cables', on: 'ceiling' }, { key: 'pr_vent', on: 'wall' }] },
  // The Crucible Spire: it has watched every step.
  r13: { story: 'Stained glass of the Examiner. Its eye follows the climb.', landmarks: [{ key: 'pr_glass', on: 'wall' }, { key: 'pr_eye', on: 'wall', plane: 'deep' }] },
  r14: { story: 'The gauntlet: candles lit for each candidate who reached this far.', landmarks: [{ key: 'pr_candles', on: 'floor', plane: 'deep' }, { key: 'pr_glass', on: 'wall' }] },
  s3: { story: 'The Examiner\'s own notes, pinned beside the record of every attempt.', landmarks: [{ key: 'pr_notes', on: 'wall' }, { key: 'pr_tally', on: 'wall' }, { key: 'pr_candles', on: 'floor', plane: 'deep' }] },
  r15: { story: 'The door to the heart. Statues of the Examiner flank the way.', landmarks: [{ key: 'pr_statue', on: 'floor', plane: 'deep' }, { key: 'pr_eye', on: 'wall', plane: 'deep' }] },
  // The Crucible Heart.
  arena: { story: 'The crucible at the centre of everything, and the throne the Examiner left empty.', landmarks: [{ key: 'pr_throne', on: 'floor', where: 'center', plane: 'deep' }, { key: 'pr_runes', on: 'wall', plane: 'deep', dark: true, still: true }] },
  // Outside the trial.
  tutorial: { story: 'The foundry yard before the trial: the first lessons.', landmarks: [{ key: 'pr_statue', on: 'floor', plane: 'deep' }] },
  test: { story: 'A testing hall for weapons and movement.', landmarks: [{ key: 'pr_rack', on: 'wall' }, { key: 'pr_anvil', on: 'floor', plane: 'deep' }] },
};
