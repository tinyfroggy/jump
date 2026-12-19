// Pure pose selection for the base Works foes (Salvager, Tracker, Lookout, Bell Hound). The
// implementation lives in js/entities/foe-motion.js so hitboxes.js can resolve every built-in
// kind without the Works actor modules importing first (R-ART-ACTORS-11); re-exported here for
// the actor drawings and tools.
export * from '../../../entities/foe-motion.js';
