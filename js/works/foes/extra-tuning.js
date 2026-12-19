// The tuning table now lives in js/chapter/extra-tuning.js (a leaf the engine pose modules and
// the Works simulation can both import without an engine->Works dependency). Re-exported here
// under the same name for the Works foes and tools (tests/works/foes/wiring.test.mjs).
import { EXTRA as EXTRA_TUNING } from '../../chapter/extra-tuning.js';
export const EXTRA = EXTRA_TUNING;
