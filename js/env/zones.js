// Zone identities (M4): which zone each room belongs to and how the zone presents itself.
export const ROOM_ZONE = {
  r01: 'gate', r02: 'gate', r03: 'gate', s1: 'gate',
  r04: 'bellows', r05: 'bellows', r06: 'bellows',
  r07: 'forge', r08: 'forge', r09: 'forge', s2: 'forge',
  r10: 'slag', r11: 'slag', r12: 'slag',
  r13: 'spire', r14: 'spire', r15: 'spire', s3: 'spire',
  arena: 'heart',
  // Non-chapter levels
  tutorial: 'gate', test: 'forge',
};

export const ZONES = {
  gate: {
    name: 'The Gatehouse', emblem: 'ui_zone_gate', motto: 'Where the candidates are counted',
    light: '#e0a050', fogTint: '#1c1a30', ambient: 'dust', sound: 'gate',
  },
  bellows: {
    name: 'The Bellows Shafts', emblem: 'ui_zone_bellows', motto: 'The machine still breathes',
    light: '#d08a38', fogTint: '#0e161e', wallFog: 0.05, ambient: 'steam', sound: 'bellows',
  },
  forge: {
    name: 'The Forge Halls', emblem: 'ui_zone_forge', motto: 'Every weapon was made here',
    light: '#f08a30', fogTint: '#24100c', wallFog: 0.32, ambient: 'embers', sound: 'forge',
  },
  slag: {
    name: 'The Slag Works', emblem: 'ui_zone_slag', motto: 'What failed was melted down',
    light: '#c8501c', fogTint: '#1c130f', wallFog: 0, ambient: 'ash', sound: 'slag',
  },
  spire: {
    name: 'The Crucible Spire', emblem: 'ui_zone_spire', motto: 'It has watched every step',
    light: '#9a70c8', fogTint: '#160f26', wallFog: 0.16, ambient: 'motes', sound: 'spire',
  },
  intake: {
    name: 'The Intake', emblem: 'ui_zone_intake', motto: 'Where material is received',
    light: '#df9953', fogTint: '#281914', wallFog: 0.06, ambient: 'dust', sound: 'forge',
  },
  vertebrae: {
    name: 'The Vertebrae', emblem: 'ui_zone_vertebrae', motto: 'The spine that carries the load',
    light: '#d9ad71', fogTint: '#101d24', wallFog: 0.04, ambient: 'steam', sound: 'bellows',
  },
  registry: {
    name: 'The Registry', emblem: 'ui_zone_registry', motto: 'Every body is written down',
    light: '#d7b15d', fogTint: '#151e19', wallFog: 0.08, ambient: 'motes', sound: 'gate',
  },
  heart: {
    name: 'The Crucible Heart', emblem: 'ui_zone_heart', motto: 'The Examiner waits',
    light: '#f07a28', fogTint: '#240a0c', wallFog: 0.18, ambient: 'embers', sound: 'heart',
  },
};

// WorksLevel.def.id is local (A1), while world.levelId is namespaced (works:A1).
export const WORKS_ZONES = { A: 'intake', B: 'vertebrae', C: 'registry' };
export function zoneOf(id) {
  const room = /^(?:works:)?([ABC])[1-9][0-9]?$/.exec(id);
  return room ? WORKS_ZONES[room[1]] : ROOM_ZONE[id] || 'gate';
}
