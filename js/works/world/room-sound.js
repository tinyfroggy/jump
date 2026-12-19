// A new room's sound (the Room editor's Sound section): which music plays in the room and which
// room sound (ambience) fills it. Pure data and rules, no audio and no page code, so the game
// (./audio/observer.js, ./audio/director.js, ./audio/ambience.js), the editor
// (editor/rooms/sound-picker.js) and the save checks (tools/works/custom-apply.mjs) all read the same
// lists. A room's fields are optional: `music` names a cue in MUSIC_TRACKS, `ambience` names a
// shipped room in AMBIENCE_BEDS whose bed and spot sounds the new room borrows. Missing or
// unknown fields mean exactly the old behaviour (the district's music, and the room sound from
// `like` or the district default). tests/editor/sound.test.mjs pins these lists to the game's
// own cues (./audio/score.js) and room sounds (./audio/ambience.js).

// The district cues, by district letter: the same mapping the music director uses
// (./audio/director.js).
export const DISTRICT_MUSIC = { A: 'intake', B: 'vertebrae', C: 'registry' };
// The district-default room sounds, by district letter: the same defaults as LIKE in
// ./custom.js, which the older `like` choice also falls back to.
export const DISTRICT_AMBIENCE = { A: 'A2', B: 'B2', C: 'C5' };

// Every music track a room may use, by the cue name the game plays it by (./audio/score.js
// CUES) and a short friendly name for the editor. One-shot stings (discovery, the death and
// return sounds) are not rooms music and are left out.
export const MUSIC_TRACKS = [
  { id: 'intake', name: 'Intake — cold and empty' },
  { id: 'vertebrae', name: 'Vertebrae — factory rhythm' },
  { id: 'registry', name: 'Registry — choir and clocks' },
  { id: 'rest', name: 'Rest — soft and calm' },
  { id: 'title', name: 'Title — slow bells' },
  { id: 'cw1', name: 'Counterweight — slow boss beat' },
  { id: 'cw2', name: 'Counterweight — fast boss beat' },
  { id: 'reg1', name: 'Registrar — the record' },
  { id: 'reg2', name: 'Registrar — the audit' },
  { id: 'reg3', name: 'Registrar — the final entry' },
  { id: 'clerk1', name: 'Clerk — the stamp' },
  { id: 'clerk2', name: 'Clerk — the overrun' },
  { id: 'weigh1', name: 'Weighmaster — the scale' },
  { id: 'weigh2', name: 'Weighmaster — the tipping' },
  { id: 'matron1', name: 'Matron — the cradle song' },
  { id: 'matron2', name: 'Matron — the needles' },
  { id: 'abbess1', name: 'Abbess — the bells' },
  { id: 'abbess2', name: 'Abbess — the iron hymn' },
  { id: 'vesper1', name: 'Vesper Regent — silk' },
  { id: 'vesper2', name: 'Vesper Regent — glass' },
  { id: 'vesper3', name: 'Vesper Regent — coronation' },
  { id: 'scriv1', name: 'Scrivener — the ledger' },
  { id: 'scriv2', name: 'Scrivener — the blot' },
  { id: 'training', name: 'Training — the test floor' },
  { id: 'ending0', name: 'Ending — letting go' },
  { id: 'ending1', name: 'Ending — keeping the record' },
];

// Every room sound a room may use: the shipped rooms' ambience beds (./audio/ambience.js
// ROOMS), named after the room they come from (./rooms.js). Choosing one borrows that room's
// whole bed and spot sounds.
export const AMBIENCE_BEDS = [
  { id: 'A1', name: 'Wake Cradle' },
  { id: 'A2', name: 'Sorting Floor' },
  { id: 'A3', name: 'Split Shaft' },
  { id: 'A4', name: "Keeper's Alcove" },
  { id: 'A5', name: 'Proving Lane' },
  { id: 'A6', name: 'Hopper Gallery' },
  { id: 'A7', name: 'Freight Lift' },
  { id: 'A8', name: 'Sealed Bin' },
  { id: 'B1', name: 'Overlook Spine' },
  { id: 'B2', name: 'Long Gallery' },
  { id: 'B3', name: 'Repair Bay' },
  { id: 'B4', name: 'Vertebral Lift' },
  { id: 'B5', name: 'Chute Sluice' },
  { id: 'B6', name: 'Counterweight Pit' },
  { id: 'B7', name: 'Gear Teeth' },
  { id: 'B8', name: 'Shutter Works' },
  { id: 'C1', name: 'Rail Window' },
  { id: 'C2', name: "Technician's Post" },
  { id: 'C3', name: 'Hook Cradle' },
  { id: 'C4', name: 'Hanging Rail' },
  { id: 'C5', name: 'Ledger Stacks' },
  { id: 'C6', name: 'Conduit Throat' },
  { id: 'C7', name: 'Archive Gate' },
  { id: 'C8', name: 'Registrar Hall' },
  { id: 'C9', name: "Clerk's Office" },
  { id: 'A13', name: 'Weighing Hall' },
  { id: 'B13', name: 'Mending Loft' },
  { id: 'C13', name: 'Bell Chapel' },
  { id: 'B14', name: 'Tolling Walk' },
  { id: 'B15', name: 'Scriptorium' },
];

const MUSIC_IDS = new Set(MUSIC_TRACKS.map(t => t.id));
const BED_IDS = new Set(AMBIENCE_BEDS.map(b => b.id));

export const isMusicTrack = id => MUSIC_IDS.has(id);
export const isAmbienceBed = id => BED_IDS.has(id);
export const musicName = id => (MUSIC_TRACKS.find(t => t.id === id) || {}).name || String(id);
export const ambienceName = id => (AMBIENCE_BEDS.find(b => b.id === id) || {}).name || String(id);

// The district letter of a room id ('B12' -> 'B', 'C' -> 'C'); anything else is district A.
export function districtOf(roomId) {
  const d = String(roomId || '').charAt(0).toUpperCase();
  return DISTRICT_MUSIC[d] ? d : 'A';
}
export const districtMusic = roomId => DISTRICT_MUSIC[districtOf(roomId)];
export const districtAmbience = roomId => DISTRICT_AMBIENCE[districtOf(roomId)];

// The music a room actually gets: its own `music` when it names a real track, else its
// district's music. `def` is the room's editor data (or null for a shipped room).
export function resolveMusic(roomId, def) {
  return def && isMusicTrack(def.music) ? def.music : districtMusic(roomId);
}

// The room sound a new room actually gets: its own `ambience` when it names a real bed, else
// the room it is `like` (the older Sounds choice), else its district's default bed.
export function resolveAmbience(roomId, def, like) {
  if (def && isAmbienceBed(def.ambience)) return def.ambience;
  if (isAmbienceBed(like)) return like;
  return districtAmbience(roomId);
}

// Save-time validation, in the author tool's words (tools/works/custom-apply.mjs pushes these).
// An absent or empty field is fine; anything else must name a real track or bed (`like` too).
export function roomSoundErrors(id, def) {
  const errors = [];
  if (!def || typeof def !== 'object') return errors;
  if (def.music !== undefined && def.music !== null && def.music !== '' && !isMusicTrack(def.music)) {
    errors.push(`${id}: unknown music '${def.music}'. Pick a music track from the game's Sound choices, or remove the music.`);
  }
  if (def.ambience !== undefined && def.ambience !== null && def.ambience !== '' && !isAmbienceBed(def.ambience)) {
    errors.push(`${id}: unknown ambience '${def.ambience}'. Pick a room sound from the game's Sound choices, or remove the ambience.`);
  }
  // `like` (the older Sounds choice) borrows a game room's sound: it must name one of those
  // rooms too. Unchecked, a hand-made or shared `like` naming a room of your own passed every
  // gate and silently fell back to the district sound (NEW-rooms-data-2).
  if (def.like !== undefined && def.like !== null && def.like !== '' && !isAmbienceBed(def.like)) {
    errors.push(`${id}: unknown Sounds room '${def.like}' (like). Pick one of the game's rooms in Sounds, or remove it.`);
  }
  return errors;
}
